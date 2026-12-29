import { test } from "node:test";
import assert from "node:assert/strict";
import { ICON, landing, notFoundPage, pasteView } from "../src/view";
import { ID } from "./kv";

test("notFoundPage is a 404 and escapes its message", async () => {
  const r = notFoundPage("<b>x</b>");
  assert.equal(r.status, 404);
  const html = await r.text();
  assert.ok(html.includes("&#60;b&#62;x"));
  assert.ok(!html.includes("<b>x</b>"));
});

test("landing escapes the origin it prints", async () => {
  const html = await landing('https://x"><script>1</script>').text();
  assert.ok(!html.includes("<script>1</script>"));
});

test("landing offers expiry choices and a save button", async () => {
  const html = await landing("https://paste.test").text();
  for (const s of ["<textarea", "id=b>Save", "30 days", "1 hour", "Limits"]) assert.ok(html.includes(s), s);
});

test("landing accepts pasted and dropped images", async () => {
  const html = await landing("https://paste.test").text();
  assert.ok(html.includes("addEventListener('paste'"), "paste listener");
  assert.ok(html.includes("saveImage"), "image upload path");
  assert.ok(html.includes("id=img"), "preview box");
  assert.ok(html.includes("image with Ctrl/Cmd+V"), "placeholder hint");
});

test("pasteView counts lines, ignoring one trailing newline", async () => {
  const a = await pasteView("a\nb\n", ID, "", 4).text();
  assert.ok(a.includes("2 lines"));
  const b = await pasteView("a\nb", ID, "", 3).text();
  assert.ok(b.includes("2 lines"));
  const gutter = (await pasteView("a\nb\nc", ID, "", 5).text()).match(/class=g aria-hidden=true>([^<]*)</)![1];
  assert.equal(gutter, "1\n2\n3");
});

test("pasteView picks the starting language from the extension", async () => {
  const init = async (ext: string) => (await pasteView("x", ID, ext, 1).text()).match(/const init=("[^"]*")/)![1];
  assert.equal(await init(""), '"auto"');
  assert.equal(await init("md"), '"markdown"');
  assert.equal(await init("markdown"), '"markdown"');
  assert.equal(await init("txt"), '"plain"');
  assert.equal(await init("text"), '"plain"');
  assert.equal(await init("py"), '"py"');
});

test("pasteView pins its CDN assets and sets the favicon", async () => {
  const html = await pasteView("x", ID, "py", 1).text();
  assert.match(html, /cdn\.jsdelivr\.net\/npm\/@highlightjs\/cdn-assets@\d+\.\d+\.\d+/);
  assert.ok(html.includes("rel=icon"));
  assert.ok(html.includes(encodeURIComponent(ICON)));
});
