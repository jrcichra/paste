import { esc } from "./util";

const CDN = "https://cdn.jsdelivr.net";
const HLJS = `${CDN}/npm/@highlightjs/cdn-assets@11.11.1`;
const MD = ["md", "markdown"];
const PLAIN = ["txt", "text", ""];

const CSS = `
:root{color-scheme:light dark;--bg:#fff;--fg:#1f2328;--mut:#656d76;--bd:#d0d7de;--bar:#f6f8fa}
@media(prefers-color-scheme:dark){:root{--bg:#0d1117;--fg:#e6edf3;--mut:#8d96a0;--bd:#30363d;--bar:#161b22}}
body{margin:0;background:var(--bg);color:var(--fg);font:14px system-ui,sans-serif}
header{display:flex;gap:12px;align-items:center;padding:8px 16px;background:var(--bar);border-bottom:1px solid var(--bd);position:sticky;top:0}
header span{color:var(--mut);flex:1}
header a,header button{color:inherit;font:inherit;background:none;border:1px solid var(--bd);border-radius:6px;padding:3px 10px;cursor:pointer;text-decoration:none}
.code{display:flex;overflow:auto;padding:12px 0}
pre{margin:0;font:13px/1.5 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;tab-size:4}
.g{color:var(--mut);text-align:right;padding:0 12px 0 16px;user-select:none;position:sticky;left:0;background:var(--bg)}
.code pre code.hljs{background:transparent;padding:0 16px 0 0;overflow:visible}
#md{max-width:860px;margin:0 auto;padding:16px 24px;line-height:1.6;overflow-wrap:anywhere}
#md img{max-width:100%}#md pre{overflow:auto;padding:12px;background:var(--bar);border-radius:6px}
#md code{font-family:ui-monospace,Menlo,monospace}#md table{border-collapse:collapse}
#md td,#md th{border:1px solid var(--bd);padding:4px 10px}#md blockquote{margin:0;padding-left:1em;border-left:3px solid var(--bd);color:var(--mut)}
[hidden]{display:none!important}`;

function shell(title: string, body: string, nonce: string, head = "", script = "", status = 200) {
  const csp =
    `default-src 'none'; style-src 'unsafe-inline' ${CDN}; img-src https: data:; ` +
    `script-src 'nonce-${nonce}' ${CDN}; base-uri 'none'; form-action 'none'`;
  return new Response(
    `<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1">` +
      `<title>${esc(title)}</title><style>${CSS}</style>${head}${body}` +
      (script ? `<script nonce="${nonce}">${script}</script>` : ""),
    {
      status,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Content-Security-Policy": csp,
      },
    }
  );
}

export function pasteView(text: string, id: string, ext: string, bytes: number) {
  const nonce = btoa(crypto.randomUUID());
  const isMd = MD.includes(ext);
  const lines = text.replace(/\n$/, "").split("\n").length;
  const gutter = Array.from({ length: lines }, (_, i) => i + 1).join("\n");
  const lang = PLAIN.includes(ext) ? "nohighlight" : `language-${ext}`;

  const head =
    `<link rel=stylesheet media="(prefers-color-scheme:light)" href="${HLJS}/styles/github.min.css">` +
    `<link rel=stylesheet media="(prefers-color-scheme:dark)" href="${HLJS}/styles/github-dark.min.css">` +
    `<script src="${HLJS}/highlight.min.js"></script>` +
    (isMd
      ? `<script src="${CDN}/npm/marked@15/marked.min.js"></script><script src="${CDN}/npm/dompurify@3/dist/purify.min.js"></script>`
      : "");

  const body =
    `<header><span>${id.slice(0, 8)}${ext ? "." + ext : ""} · ${bytes.toLocaleString("en-US")} bytes · ${lines} lines</span>` +
    (isMd ? `<button id=t>Source</button>` : "") +
    `<button id=c>Copy</button><a href="/raw/${id}">Raw</a></header>` +
    (isMd ? `<article id=md></article>` : "") +
    `<div class=code id=s${isMd ? " hidden" : ""}><pre class=g aria-hidden=true>${gutter}</pre>` +
    `<pre><code id=k class="${lang}">${esc(text)}</code></pre></div>`;

  const script = `
const k=document.getElementById('k'),src=k.textContent;
try{hljs.highlightElement(k)}catch(e){}
document.getElementById('c').onclick=e=>{navigator.clipboard.writeText(src);e.target.textContent='Copied';setTimeout(()=>e.target.textContent='Copy',1200)};
${
  isMd
    ? `const md=document.getElementById('md'),s=document.getElementById('s'),t=document.getElementById('t');
md.innerHTML=DOMPurify.sanitize(marked.parse(src));md.querySelectorAll('pre code').forEach(b=>{try{hljs.highlightElement(b)}catch(e){}});
t.onclick=()=>{const m=!md.hidden;md.hidden=m;s.hidden=!m;t.textContent=m?'Rendered':'Source'};`
    : ""
}`;
  return shell(`paste ${id.slice(0, 8)}`, body, nonce, head, script);
}

export function landing(origin: string) {
  const nonce = btoa(crypto.randomUUID());
  const body = `<div id=md style="padding-top:32px"><h1>paste</h1>
<p>Dead-simple pastebin. Pastes expire after 30 days.</p>
<pre>echo "hello" | curl --data-binary @- ${esc(origin)}
echo "hello" | curl --data-binary @- '${esc(origin)}/?ttl=3600'   # seconds, min 60</pre>
<ul><li><code>/&lt;id&gt;</code> – rendered in a browser, raw for curl</li>
<li><code>/&lt;id&gt;.py</code> – syntax highlighting (any highlight.js language); <code>.md</code> renders markdown</li>
<li><code>/raw/&lt;id&gt;</code> or <code>?raw</code> – always raw</li>
<li><code>curl -X DELETE ${esc(origin)}/&lt;id&gt;</code> – delete</li></ul></div>`;
  return shell("paste", body, nonce);
}

export const notFoundPage = (msg: string) =>
  shell("not found", `<div id=md><h1>404</h1><p>${esc(msg)}</p></div>`, "", "", "", 404);
