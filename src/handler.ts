import type { Env } from "./index";
import { del } from "./del";
import { get } from "./get";
import { post } from "./post";
import { json } from "./util";
import { ICON, landing } from "./view";

async function route(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  switch (request.method) {
    case "POST":
      return post(request, env);
    case "DELETE":
      return del(request, env);
    case "GET":
    case "HEAD":
      if (url.pathname === "/") return landing(url.origin);
      if (url.pathname === "/favicon.ico") return new Response(ICON, {
          headers: { "Content-Type": "image/svg+xml", "Cache-Control": "public, max-age=86400" },
        });
      return get(request, env);
    default:
      return json({ error: "Invalid request method" }, 405);
  }
}

export async function handleRequest(request: Request, env: Env): Promise<Response> {
  let res: Response;
  try {
    res = await route(request, env);
  } catch (e) {
    console.error(e);
    // KV free tier: 1,000 writes/day, 100,000 reads/day
    res = /limit|429/i.test(String(e))
      ? json({ error: "daily storage limit reached, try again after 00:00 UTC" }, 503)
      : json({ error: "Internal error" }, 500);
  }
  res = new Response(res.body, res);
  res.headers.set("X-Content-Type-Options", "nosniff");
  return res;
}
