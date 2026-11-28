import { ID_WORDS } from "./words";

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

export const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const WORD_ID = `[a-z]+(?:-[a-z]+){${ID_WORDS - 1}}`;
const PATH = new RegExp(`^/(${UUID}|${WORD_ID})(?:\\.(\\w{1,10}))?(/raw)?/?$`, "i");

// /<id>[.ext][/raw]; id = ID_WORDS words (new) or a UUID (old pastes)
export function parsePath(pathname: string) {
  const m = pathname.match(PATH);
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
