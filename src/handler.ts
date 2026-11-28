import type { Env } from "./index";
import { del } from "./del";
import { get } from "./get";
import { post } from "./post";
import { json } from "./util";
import { landing } from "./view";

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
      if (url.pathname === "/favicon.ico") return new Response(null, { status: 204 });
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
    res = json({ error: "Internal error" }, 500);
  }
  res = new Response(res.body, res);
  res.headers.set("X-Content-Type-Options", "nosniff");
  return res;
}
