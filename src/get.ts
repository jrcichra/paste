import type { Env } from "./index";
import { json, parsePath, wantsHtml } from "./util";
import { notFoundPage, pasteView } from "./view";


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
    return pasteView(text, p.id, p.ext, buf.byteLength);
  }
  return new Response(buf, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
