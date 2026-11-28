import type { Env } from "./index";
import { json, parsePath } from "./util";


export async function del(request: Request, env: Env): Promise<Response> {
  const p = parsePath(new URL(request.url).pathname);
  if (!p || !(await env.PASTE.get(p.id, "stream"))) {
    return json({ error: "Not found" }, 404);
  }
  await env.PASTE.delete(p.id);
  return json({ success: true });
}
