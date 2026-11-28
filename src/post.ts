import type { Env } from "./index";
import { extOf, json } from "./util";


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

  const id = crypto.randomUUID();
  const ext = extOf(url.searchParams.get("name"));
  await env.PASTE.put(id, body, {
    expirationTtl: ttl,
    metadata: ext ? { ext } : undefined,
  });
  return new Response(`${url.origin}/${id}\n`, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
