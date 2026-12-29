import { test, mock, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { handleRequest } from "../src/handler";
import { bytes, fakeKV, ID, ORIGIN, UUID } from "./kv";

const HTML = { Accept: "text/html" };
let errMock: ReturnType<typeof mock.method>;
beforeEach(() => { errMock = mock.method(console, "error", () => {}); });
afterEach(() => errMock.mock.restore());

const req = (path: string, init: RequestInit = {}) => new Request(ORIGIN + path, init);
const text = async (r: Response) => await r.text();

async function create(env: any, body: BodyInit, qs = "") {
  const r = await handleRequest(req("/" + qs, { method: "POST", body }), env);
  assert.equal(r.status, 200, await r.clone().text());
  const url = (await r.text()).trim();
  return url.slice(ORIGIN.length + 1);
}

// ---------- POST ----------

test("POST stores the exact bytes and returns origin/<four-words>", async () => {
  const { env, store } = fakeKV();
  const body = new Uint8Array([0, 1, 2, 250, 255]);
  const r = await handleRequest(req("/", { method: "POST", body }), env);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("Content-Type"), "text/plain; charset=utf-8");
  const out = await r.text();
  assert.match(out, new RegExp(`^${ORIGIN}/[a-z]+(-[a-z]+){3}\\n$`));
  const id = out.trim().slice(ORIGIN.length + 1);
  assert.deepEqual(new Uint8Array(store.get(id)!.value), body);
});

test("POST url ignores the query string and request path", async () => {
  const { env } = fakeKV();
  const q = await (await handleRequest(req("/?ttl=3600&name=x.py", { method: "POST", body: "hi" }), env)).text();
  assert.match(q, new RegExp(`^${ORIGIN}/[a-z]+(-[a-z]+){3}\\n$`));
  const p = await (await handleRequest(req("/some/path", { method: "POST", body: "hi" }), env)).text();
  assert.match(p, new RegExp(`^${ORIGIN}/[a-z]+(-[a-z]+){3}\\n$`));
});

test("POST ttl defaults to 30 days and honors ?ttl", async () => {
  const { env, store } = fakeKV();
  const a = await create(env, "x");
  assert.equal(store.get(a)!.ttl, 60 * 60 * 24 * 30);
  const b = await create(env, "x", "?ttl=3600");
  assert.equal(store.get(b)!.ttl, 3600);
  const c = await create(env, "x", "?ttl=60");
  assert.equal(store.get(c)!.ttl, 60);
});

test("POST rejects bad ttl values with 400 and stores nothing", async () => {
  const { env, store } = fakeKV();
  for (const ttl of ["abc", "5", "59", "-1", "1.5", "", "NaN"]) {
    const r = await handleRequest(req(`/?ttl=${ttl}`, { method: "POST", body: "x" }), env);
    assert.equal(r.status, 400, `ttl=${ttl}`);
    assert.match((await r.json() as any).error, /ttl/);
  }
  assert.equal(store.size, 0);
});

test("POST rejects an empty body", async () => {
  const { env, store } = fakeKV();
  const r = await handleRequest(req("/", { method: "POST", body: "" }), env);
  assert.equal(r.status, 400);
  assert.match((await r.json() as any).error, /empty/);
  assert.equal(store.size, 0);
});

test("POST rejects bodies over 25 MiB with 413", async () => {
  const { env, store } = fakeKV();
  const big = new Uint8Array(25 * 1024 * 1024 + 1);
  const r = await handleRequest(req("/", { method: "POST", body: big }), env);
  assert.equal(r.status, 413);
  assert.equal(store.size, 0);
  const ok = await handleRequest(req("/", { method: "POST", body: new Uint8Array(25 * 1024 * 1024) }), env);
  assert.equal(ok.status, 200); // exactly the limit is fine
});

test("POST saves the ?name= extension as metadata, only when valid", async () => {
  const { env, store } = fakeKV();
  const a = await create(env, "x", "?name=main.py");
  assert.deepEqual(store.get(a)!.metadata, { ext: "py" });
  const b = await create(env, "x", "?name=Makefile");
  assert.equal(store.get(b)!.metadata, undefined);
  const c = await create(env, "x");
  assert.equal(store.get(c)!.metadata, undefined);
});

test("POST retries on an id collision and gives up with 503 after 3", async () => {
  let n = 0;
  const two = fakeKV({ onGet: () => ++n <= 2 });
  const r = await handleRequest(req("/", { method: "POST", body: "x" }), two.env);
  assert.equal(r.status, 200);
  assert.equal(two.calls.get, 3);
  assert.equal(two.calls.put, 1);

  const all = fakeKV({ onGet: () => true });
  const f = await handleRequest(req("/", { method: "POST", body: "x" }), all.env);
  assert.equal(f.status, 503);
  assert.equal(all.calls.get, 3);
  assert.equal(all.calls.put, 0); // never overwrites
});

test("KV daily-limit errors become a 503; other errors a 500", async () => {
  const limit = fakeKV({ onPut: () => { throw new Error("KV put() limit exceeded for the day."); } });
  const r = await handleRequest(req("/", { method: "POST", body: "x" }), limit.env);
  assert.equal(r.status, 503);
  assert.match((await r.json() as any).error, /limit/);

  const tooMany = fakeKV({ onPut: () => { throw new Error("KV PUT failed: 429 Too Many Requests"); } });
  assert.equal((await handleRequest(req("/", { method: "POST", body: "x" }), tooMany.env)).status, 503);

  const boom = fakeKV({ onPut: () => { throw new Error("something else"); } });
  const b = await handleRequest(req("/", { method: "POST", body: "x" }), boom.env);
  assert.equal(b.status, 500);
  assert.deepEqual(await b.json(), { error: "Internal error" }); // never leaks the message
});

test("limit errors on reads are a 503 too", async () => {
  const { env, kv } = fakeKV();
  kv.getWithMetadata = async () => { throw new Error("KV GET failed: 429 Too Many Requests"); };
  const r = await handleRequest(req(`/${ID}`), env);
  assert.equal(r.status, 503);
});

// ---------- GET ----------

test("GET without Accept: html returns raw text, byte for byte", async () => {
  const { env } = fakeKV();
  const body = "héllo 🌍\n# not rendered\n";
  const id = await create(env, body);
  const r = await handleRequest(req("/" + id), env);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("Content-Type"), "text/plain; charset=utf-8");
  assert.equal(await r.text(), body);
});

test("GET /<id>/raw and ?raw are raw even for browsers", async () => {
  const { env } = fakeKV();
  const id = await create(env, "# T\n\n## S\n- x\n");
  for (const path of [`/${id}/raw`, `/${id}?raw`, `/${id}.md/raw`]) {
    const r = await handleRequest(req(path, { headers: HTML }), env);
    assert.equal(r.headers.get("Content-Type"), "text/plain; charset=utf-8", path);
  }
});

test("GET with Accept: html renders the page with a nonce-based CSP", async () => {
  const { env } = fakeKV();
  const id = await create(env, "print(1)\n");
  const r = await handleRequest(req(`/${id}.py`, { headers: HTML }), env);
  assert.equal(r.headers.get("Content-Type"), "text/html; charset=utf-8");
  const csp = r.headers.get("Content-Security-Policy")!;
  assert.match(csp, /default-src 'none'/);
  assert.match(csp, /connect-src 'self'/);
  const nonce = csp.match(/'nonce-([^']+)'/)![1];
  const html = await r.text();
  assert.ok(html.includes(`<script nonce="${nonce}">`));
  assert.ok(html.includes(`href="/${id}/raw"`));
  assert.ok(html.includes('const init="py"'));
});

test("each page gets a fresh nonce", async () => {
  const { env } = fakeKV();
  const id = await create(env, "x");
  const n = async () => (await handleRequest(req("/" + id, { headers: HTML }), env)).headers.get("Content-Security-Policy")!.match(/nonce-([^']+)/)![1];
  assert.notEqual(await n(), await n());
});

test("pastes are html-escaped in the page (no injection)", async () => {
  const { env } = fakeKV();
  const evil = `</code></pre><script>alert(1)</script><img src=x onerror=alert(2)>`;
  const id = await create(env, evil);
  const html = await (await handleRequest(req("/" + id, { headers: HTML }), env)).text();
  assert.ok(!html.includes("<script>alert(1)"));
  assert.ok(!html.includes("<img src=x"));
  assert.ok(html.includes("&#60;script&#62;alert(1)"));
});

test("language: URL ext beats stored hint beats sniffing beats auto", async () => {
  const { env } = fakeKV();
  const page = async (id: string, path = "") => (await handleRequest(req(`/${id}${path}`, { headers: HTML }), env)).text();
  const md = await create(env, "# T\n\n## S\n- x\n");
  assert.ok((await page(md)).includes('const init="markdown"')); // sniffed
  assert.ok((await page(md, ".go")).includes('const init="go"')); // URL ext wins
  const hinted = await create(env, "# T\n\n## S\n- x\n", "?name=a.rs");
  assert.ok((await page(hinted)).includes('const init="rs"')); // hint beats sniff
  assert.ok((await page(hinted, ".txt")).includes('const init="plain"')); // URL wins over hint
  const plain = await create(env, "just words\n");
  assert.ok((await page(plain)).includes('const init="auto"'));
  const sh = await create(env, "#!/bin/bash\necho hi\n");
  assert.ok((await page(sh)).includes('const init="sh"'));
});

test("page header shows size and line count", async () => {
  const { env } = fakeKV();
  const id = await create(env, "a\nb\nc\n");
  const html = await (await handleRequest(req("/" + id, { headers: HTML }), env)).text();
  assert.ok(html.includes("6 bytes · 3 lines"));
});

test("binary pastes download as octet-stream in every mode", async () => {
  const { env } = fakeKV();
  for (const body of [new Uint8Array([0xff, 0xfe, 0xfd]), new TextEncoder().encode("a\0b")]) {
    const id = await create(env, body);
    for (const [path, headers] of [[`/${id}`, {}], [`/${id}`, HTML], [`/${id}/raw`, HTML]] as const) {
      const r = await handleRequest(req(path, { headers }), env);
      assert.equal(r.headers.get("Content-Type"), "application/octet-stream");
      assert.equal(r.headers.get("Content-Disposition"), `attachment; filename="${id}.bin"`);
      assert.deepEqual(new Uint8Array(await r.arrayBuffer()), body);
    }
  }
});

test("image pastes render inline with the sniffed type, whatever the name hint", async () => {
  const { env } = fakeKV();
  const cases: [number[], string, string][] = [
    [[0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0xff], "image/png", "?name=whatever.png"],
    [[0xff, 0xd8, 0xff, 0xe0, 0x00], "image/jpeg", ""],
    [[0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0xff], "image/gif", "?name=x.png"],
    [[0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0xff], "image/webp", ""],
    [[0x42, 0x4d, 0x36, 0x00, 0xff], "image/bmp", ""],
  ];
  for (const [bytes, mime, qs] of cases) {
    const id = await create(env, new Uint8Array(bytes), qs);
    // no Accept header at all (like an <img> tag), browser, and raw alike
    for (const [path, headers] of [[`/${id}`, {}], [`/${id}`, HTML], [`/${id}/raw`, HTML]] as const) {
      const r = await handleRequest(req(path, { headers }), env);
      assert.equal(r.status, 200, path);
      assert.equal(r.headers.get("Content-Type"), mime, mime);
      assert.equal(r.headers.get("Content-Disposition"), null);
      assert.deepEqual(Array.from(new Uint8Array(await r.arrayBuffer())), bytes);
    }
  }
});

test("old uuid pastes still resolve", async () => {
  const { env, store } = fakeKV();
  store.set(UUID, { value: bytes("legacy\n") });
  const r = await handleRequest(req("/" + UUID), env);
  assert.equal(await r.text(), "legacy\n");
});

test("GET misses: JSON 404 for tools, HTML 404 for browsers", async () => {
  const { env } = fakeKV();
  const a = await handleRequest(req("/" + ID), env);
  assert.equal(a.status, 404);
  assert.equal(a.headers.get("Content-Type"), "application/json");
  const b = await handleRequest(req("/" + ID, { headers: HTML }), env);
  assert.equal(b.status, 404);
  assert.match(b.headers.get("Content-Type")!, /text\/html/);
  assert.equal((await handleRequest(req("/not-an-id"), env)).status, 404);
  assert.equal((await handleRequest(req(`/raw/${ID}`), env)).status, 404); // old /raw/<id> prefix is gone
});

test("HEAD behaves like GET", async () => {
  const { env } = fakeKV();
  const id = await create(env, "x");
  const r = await handleRequest(req("/" + id, { method: "HEAD" }), env);
  assert.equal(r.status, 200);
});

// ---------- DELETE ----------

test("DELETE removes an existing paste, then 404s", async () => {
  const { env, store } = fakeKV();
  const id = await create(env, "x");
  const a = await handleRequest(req("/" + id, { method: "DELETE" }), env);
  assert.equal(a.status, 200);
  assert.deepEqual(await a.json(), { success: true });
  assert.equal(store.size, 0);
  assert.equal((await handleRequest(req("/" + id, { method: "DELETE" }), env)).status, 404);
  assert.equal((await handleRequest(req("/" + id), env)).status, 404);
});

test("DELETE with an invalid id is a 404 and touches nothing", async () => {
  const { env, calls } = fakeKV();
  const r = await handleRequest(req("/", { method: "DELETE" }), env);
  assert.equal(r.status, 404);
  assert.equal(calls.delete, 0);
});

// ---------- misc routes & headers ----------

test("landing page and favicon", async () => {
  const { env } = fakeKV();
  const l = await handleRequest(req("/"), env);
  assert.equal(l.status, 200);
  const html = await l.text();
  assert.ok(html.includes("<textarea"));
  assert.ok(html.includes(ORIGIN));
  assert.ok(html.includes("Limits"));
  const f = await handleRequest(req("/favicon.ico"), env);
  assert.equal(f.headers.get("Content-Type"), "image/svg+xml");
  assert.match(await f.text(), /^<svg /);
});

test("unsupported methods get 405", async () => {
  const { env } = fakeKV();
  for (const method of ["PUT", "PATCH"]) {
    const r = await handleRequest(req("/", { method, body: "x" }), env);
    assert.equal(r.status, 405, method);
  }
});

test("every response carries nosniff", async () => {
  const { env } = fakeKV();
  const id = await create(env, "x");
  const rs = [
    await handleRequest(req("/"), env),
    await handleRequest(req("/favicon.ico"), env),
    await handleRequest(req("/" + id), env),
    await handleRequest(req("/" + id, { headers: HTML }), env),
    await handleRequest(req("/nope"), env),
    await handleRequest(req("/", { method: "POST", body: "" }), env),
    await handleRequest(req("/", { method: "PUT" }), env),
  ];
  for (const r of rs) assert.equal(r.headers.get("X-Content-Type-Options"), "nosniff");
});

test("create -> view -> delete round trip", async () => {
  const { env } = fakeKV();
  const id = await create(env, "round trip\n", "?name=notes.txt&ttl=120");
  assert.equal(await text(await handleRequest(req("/" + id), env)), "round trip\n");
  const html = await text(await handleRequest(req("/" + id, { headers: HTML }), env));
  assert.ok(html.includes('const init="plain"'));
  assert.equal((await handleRequest(req("/" + id, { method: "DELETE" }), env)).status, 200);
});
