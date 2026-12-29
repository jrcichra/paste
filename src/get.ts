import type { Env } from "./index";
import { detect, json, parsePath, wantsHtml } from "./util";
import { notFoundPage, pasteView } from "./view";

// Image magic bytes → MIME, so image pastes render inline (browser navigation and
// <img> tags alike) instead of downloading. Same heuristics image sniffers use.
function imageType(buf: ArrayBuffer): string | null {
  const b = new Uint8Array(buf, 0, Math.min(12, buf.byteLength));
  const sig = (...bytes: number[]) => bytes.every((v, i) => b[i] === v);
  const ascii = (start: number, len: number) => String.fromCharCode(...b.slice(start, start + len));
  if (sig(0x89, 0x50, 0x4e, 0x47)) return "image/png";
  if (sig(0xff, 0xd8, 0xff)) return "image/jpeg";
  if (sig(0x47, 0x49, 0x46)) return "image/gif";
  if (sig(0x42, 0x4d)) return "image/bmp";
  if (ascii(0, 4) === "RIFF" && ascii(8, 4) === "WEBP") return "image/webp";
  return null;
}

export async function get(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const p = parsePath(url.pathname);
  const hit = p && (await env.PASTE.getWithMetadata<{ ext?: string }>(p.id, "arrayBuffer"));
  const buf = hit && hit.value;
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
    const mime = imageType(buf);
    if (mime) return new Response(buf, { headers: { "Content-Type": mime } });
    return new Response(buf, {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename="${p.id}.bin"`,
      },
    });
  }
  if (html && !p.raw && !url.searchParams.has("raw")) {
    return pasteView(
      text,
      p.id,
      // URL extension > hint saved at POST > sniffing > "" (client-side auto)
      p.ext || hit.metadata?.ext || detect(text),
      buf.byteLength
    );
  }
  return new Response(buf, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
