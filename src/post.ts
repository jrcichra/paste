import type { Env } from "./index";
import { extOf, json } from "./util";
import { newId } from "./words";


const DEFAULT_TTL = 60 * 60 * 24 * 30; // 30 days
const MAX_BYTES = 25 * 1024 * 1024; // KV value limit

export async function post(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const ttl = Number(url.searchParams.get("ttl") ?? DEFAULT_TTL);
  if (!Number.isInteger(ttl) || ttl < 60) {
    return json({ error: "ttl must be an integer >= 60 (seconds)" }, 400);
  }
  if (Number(request.headers.get("Content-Length")) > MAX_BYTES) {
    return json({ error: "paste too large (max 25MiB)" }, 413);
  }
  const body = await request.arrayBuffer();
  if (body.byteLength === 0) return json({ error: "empty paste" }, 400);
  if (body.byteLength > MAX_BYTES) {
    return json({ error: "paste too large (max 25MiB)" }, 413);
  }

  // KV has no conditional put: check-then-write, best effort (KV reads can lag ~60s).
  let id = "";
  for (let i = 0; i < 3 && !id; i++) {
    const c = newId();
    if (!(await env.PASTE.get(c, "stream"))) id = c;
  }
  if (!id) return json({ error: "could not allocate an id, try again" }, 503);
  const ext = extOf(url.searchParams.get("name"));
  await env.PASTE.put(id, body, {
    expirationTtl: ttl,
    metadata: ext ? { ext } : undefined,
  });
  return new Response(`${url.origin}/${id}\n`, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
