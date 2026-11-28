export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

export const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// /<id>[.ext][/raw]; id = 4 words (new) or a UUID (old pastes)
export function parsePath(pathname: string) {
  const m = pathname.match(
    /^\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[a-z]{3,8}(?:-[a-z]{3,8}){3})(?:\.(\w{1,10}))?(\/raw)?\/?$/i
  );
  return m && { raw: !!m[3], id: m[1].toLowerCase(), ext: (m[2] || "").toLowerCase() };
}

export const wantsHtml = (request: Request) =>
  (request.headers.get("Accept") || "").includes("text/html");

const SHEBANG: Record<string, string> = {
  python: "py", node: "js", bash: "sh", sh: "sh", zsh: "sh", ruby: "rb", perl: "pl", php: "php",
};

// Deterministic checks only; "" means unknown (the page then tries highlight.js auto-detect).
export function detect(t: string): string {
  const sb = t.match(/^#!\s*(?:\S*\/)?(?:env\s+(?:-\S+\s+)*)?([a-z]+)/);
  if (sb && SHEBANG[sb[1]]) return SHEBANG[sb[1]];
  if (/^\s*[\[{]/.test(t)) {
    try {
      JSON.parse(t);
      return "json";
    } catch {}
  }
  if (/^\s*<!doctype html|^\s*<html/i.test(t)) return "html";
  if (/^\s*<\?xml/.test(t)) return "xml";
  // markdown: opens with a heading plus another tell. `.txt` forces plain.
  // ponytail: heuristic; a script starting "# x" followed by a "- " line would misfire.
  if (
    /^\s*#{1,6} \S/.test(t) &&
    /^(#{2,6} |[-*] |\d+\. |\|.+\||```)/m.test(t.replace(/^\s*[^\n]*\n/, ""))
  )
    return "md";
  return "";
}

// "main.py" -> "py"; anything without a dotted extension -> ""
export const extOf = (name: string | null) =>
  (name?.match(/\.(\w{1,10})$/)?.[1] || "").toLowerCase();
