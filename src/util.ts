export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

export const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// /<uuid>[.ext] or /raw/<uuid>[.ext]
export function parsePath(pathname: string) {
  const m = pathname.match(
    /^\/(raw\/)?([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:\.(\w{1,10}))?\/?$/i
  );
  return m && { raw: !!m[1], id: m[2].toLowerCase(), ext: (m[3] || "").toLowerCase() };
}

export const wantsHtml = (request: Request) =>
  (request.headers.get("Accept") || "").includes("text/html");
