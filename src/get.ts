import type { Env } from "./index";
import { json, parsePath, wantsHtml } from "./util";
import { notFoundPage, pasteView } from "./view";


// no extension: treat as markdown if it opens with a heading and has another markdown tell.
// ponytail: heuristic, `.txt` forces plain; a script starting "# x" plus a "- " line would misfire.
const looksMd = (t: string) =>
  /^\s*#{1,6} \S/.test(t) && /^(#{2,6} |[-*] |\d+\. |\|.+\||```)/m.test(t.replace(/^\s*[^\n]*\n/, ""));

export async function get(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const p = parsePath(url.pathname);
  const buf = p && (await env.PASTE.get(p.id, "arrayBuffer"));
  const html = wantsHtml(request);
  if (!p || !buf) {
    const msg = "not found or expired";
    return html ? notFoundPage(msg) : json({ error: msg }, 404);
  }

  let text: string | null = null;
  try {
    text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: false }).decode(buf);
    if (text.includes("\0")) text = null;
  } catch {}

  if (text === null) {
    return new Response(buf, {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename="${p.id}.bin"`,
      },
    });
  }
  if (html && !p.raw && !url.searchParams.has("raw")) {
    return pasteView(text, p.id, p.ext || (looksMd(text) ? "md" : ""), buf.byteLength);
  }
  return new Response(buf, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
