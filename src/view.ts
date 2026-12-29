import { esc } from "./util";

const CDN = "https://cdn.jsdelivr.net";
const HLJS = `${CDN}/npm/@highlightjs/cdn-assets@11.11.1`;
const MD = ["md", "markdown"];
const PLAIN = ["txt", "text", ""];

export const ICON =
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="#0969da"/>` +
  `<path d="M9 10h14M9 16h14M9 22h8" stroke="#fff" stroke-width="3" stroke-linecap="round"/></svg>`;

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
header select,textarea{color:inherit;font:inherit;background:var(--bg);border:1px solid var(--bd);border-radius:6px;padding:3px 6px}
textarea{width:100%;box-sizing:border-box;min-height:45vh;padding:10px;font:13px/1.5 ui-monospace,Menlo,Consolas,monospace;resize:vertical}
.row{display:flex;gap:8px;align-items:center;margin:8px 0}.row button{padding:6px 16px;border:1px solid var(--bd);border-radius:6px;background:var(--bar);color:inherit;font:inherit;cursor:pointer}
#err{color:#d1242f}
[hidden]{display:none!important}`;

function shell(title: string, body: string, nonce: string, head = "", script = "", status = 200) {
  const csp =
    `default-src 'none'; style-src 'unsafe-inline' ${CDN}; img-src https: data:; ` +
    `script-src 'nonce-${nonce}' ${CDN}; base-uri 'none'; form-action 'none'; connect-src 'self'`;
  return new Response(
    `<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1">` +
      `<title>${esc(title)}</title><link rel=icon href="data:image/svg+xml,${encodeURIComponent(ICON)}"><style>${CSS}</style>${head}${body}` +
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
  const lines = text.replace(/\n$/, "").split("\n").length;
  const gutter = Array.from({ length: lines }, (_, i) => i + 1).join("\n");
  // what the language dropdown starts on
  const init = MD.includes(ext) ? "markdown" : PLAIN.includes(ext) ? (ext ? "plain" : "auto") : ext;

  const head =
    `<link rel=stylesheet media="(prefers-color-scheme:light)" href="${HLJS}/styles/github.min.css">` +
    `<link rel=stylesheet media="(prefers-color-scheme:dark)" href="${HLJS}/styles/github-dark.min.css">` +
    `<script src="${HLJS}/highlight.min.js"></script>` +
    `<script src="${CDN}/npm/marked@15/marked.min.js"></script><script src="${CDN}/npm/dompurify@3/dist/purify.min.js"></script>`;

  const body =
    `<header><span>${id.slice(0, 8)}${ext ? "." + ext : ""} · ${bytes.toLocaleString("en-US")} bytes · ${lines} lines</span>` +
    `<select id=l title=Language></select>` +
    `<button id=c>Copy</button><a href="/${id}/raw">Raw</a></header>` +
    `<article id=md hidden></article>` +
    `<div class=code id=s><pre class=g aria-hidden=true>${gutter}</pre>` +
    `<pre><code id=k>${esc(text)}</code></pre></div>`;

  // ponytail: highlightAuto is unreliable on short input (measured: 20-line python=18 correct, short go=css:7 wrong, yaml=5 right, prose=1).
  // Cutoff 10 keeps short snippets plain rather than wrong; upgrade path is Guesslang (ML) if that's too conservative.
  const script = `
const k=document.getElementById('k'),src=k.textContent,md=document.getElementById('md'),s=document.getElementById('s'),sel=document.getElementById('l');
const T=10,hl=e=>{try{delete e.dataset.highlighted;hljs.highlightElement(e)}catch(_){}};
const names=hljs.listLanguages().sort();
sel.innerHTML=['auto','plain','markdown',...names].map(n=>'<option>'+n+'</option>').join('');
const canon=l=>names.find(n=>hljs.getLanguage(n)===hljs.getLanguage(l))||l;
function show(lang){
  const isMd=lang==='markdown';
  md.hidden=!isMd;s.hidden=isMd;
  if(isMd){md.innerHTML=DOMPurify.sanitize(marked.parse(src));md.querySelectorAll('pre code').forEach(hl);return}
  k.textContent=src;k.className='';
  if(lang==='plain')return;
  if(lang==='auto'){const r=hljs.highlightAuto(src);if(r.relevance<T)return;lang=r.language}
  k.className='language-'+lang;hl(k);
}
const init=${JSON.stringify(init)},start=['auto','plain','markdown'].includes(init)?init:canon(init);
if(![...sel.options].some(o=>o.value===start)){sel.add(new Option(start))}
sel.value=start;sel.onchange=()=>show(sel.value);show(start);
document.getElementById('c').onclick=e=>{navigator.clipboard.writeText(src);e.target.textContent='Copied';setTimeout(()=>e.target.textContent='Copy',1200)};`;
  return shell(`paste ${id.slice(0, 8)}`, body, nonce, head, script);
}

const LANGS = ["py","js","ts","sh","json","yaml","md","html","css","go","rs","java","c","cpp","sql","txt"];

export function landing(origin: string) {
  const nonce = btoa(crypto.randomUUID());
  const o = esc(origin);
  const body = `<div id=md style="padding-top:24px;max-width:960px"><h1>paste</h1>
<textarea id=t placeholder="Paste text, or an image with Ctrl/Cmd+V (or drop a file)…" autofocus spellcheck=false></textarea>
<div class=row>
<select id=l title=Language><option value="">auto-detect</option>${LANGS.map((l) => `<option>${l}</option>`).join("")}</select>
<select id=x title=Expires><option value=3600>1 hour</option><option value=86400>1 day</option><option value=604800>1 week</option><option value=2592000 selected>30 days</option></select>
<button id=b>Save</button><span style="color:var(--mut)">Ctrl/Cmd+Enter</span><span id=s style="color:var(--mut)"></span><span id=err></span></div>
<div id=img hidden style="margin:12px 0"></div>
<h2>From the command line</h2>
<pre>echo "hello" | ppaste           # or: curl --data-binary @- ${o}
ppaste main.py                   # file extension sets the language
curl --data-binary @- '${o}/?ttl=3600&amp;name=x.py'</pre>
<ul><li><code>/&lt;id&gt;</code> – rendered in a browser, raw for curl; language is auto-detected, with a dropdown to override</li>
<li><code>/&lt;id&gt;.py</code> – force a language; <code>.md</code> renders markdown</li>
<li><code>/&lt;id&gt;/raw</code> or <code>?raw</code> – always raw</li>
<li><code>curl -X DELETE ${o}/&lt;id&gt;</code> – delete</li></ul>
<h2>Limits</h2>
<ul><li>25 MiB per paste; expiry is 30 days unless you set <code>?ttl=</code> (minimum 60 seconds)</li>
<li>About 1,000 new pastes a day in total (Cloudflare KV free-tier write limit); after that, saving returns a 503 until 00:00 UTC</li>
<li>Ids are four random words, like <code>quiet-otter-lamp-river</code>; anyone with the link can read or delete</li></ul></div>`;
  const script = `
const t=document.getElementById('t'),err=document.getElementById('err'),st=document.getElementById('s'),box=document.getElementById('img');let fname='';
async function save(){
  if(!t.value)return;err.textContent='';
  const lang=document.getElementById('l').value,name=lang?'x.'+lang:fname;
  const r=await fetch('/?ttl='+document.getElementById('x').value+(name?'&name='+encodeURIComponent(name):''),{method:'POST',body:t.value});
  if(!r.ok){err.textContent=(await r.json()).error;return}
  location=(await r.text()).trim();
}
document.getElementById('b').onclick=save;
t.onkeydown=e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();save()}};
t.ondragover=e=>e.preventDefault();
t.ondrop=async e=>{const f=e.dataTransfer.files[0];if(!f)return;e.preventDefault();if(await saveImage(f))return;t.value=await f.text();fname=f.name};
// images (clipboard or drop): sniff magic bytes so the paste gets a sane extension
const SIG=[[[0x89,0x50,0x4e,0x47],'png'],[[0xff,0xd8,0xff],'jpg'],[[0x47,0x49,0x46],'gif'],[[0x42,0x4d],'bmp']];
async function imgExt(f){
  const b=new Uint8Array(await f.slice(0,12).arrayBuffer());
  for(const [sig,e] of SIG)if(sig.every((v,i)=>b[i]===v))return e;
  const s=(o,n)=>String.fromCharCode(...b.subarray(o,o+n));
  if(s(0,4)==='RIFF'&&s(8,4)==='WEBP')return'webp';
  return f.type.startsWith('image/')?(f.type.split('/')[1]||'png'):null;
}
async function saveImage(f){
  const ext=await imgExt(f);if(!ext)return false;
  err.textContent='';st.textContent='Uploading…';
  try{
    const r=await fetch('/?ttl='+document.getElementById('x').value+'&name=img.'+ext,{method:'POST',body:f});
    st.textContent='';
    if(!r.ok){err.textContent=(await r.json()).error;return true}
    const url=(await r.text()).trim();
    box.innerHTML='<a href="'+url+'">'+url+'</a><br><img src="'+url+'" alt="pasted image" style="max-width:100%;margin-top:8px;border:1px solid var(--bd);border-radius:6px">';
    box.hidden=false;
  }catch(e){st.textContent='';err.textContent='upload failed'}
  return true;
}
document.addEventListener('paste',async e=>{
  const f=[...((e.clipboardData&&e.clipboardData.files)||[])].find(g=>g.type.startsWith('image/'));
  if(f){e.preventDefault();await saveImage(f)}
});`;
  return shell("paste", body, nonce, "", script);
}

export const notFoundPage = (msg: string) =>
  shell("not found", `<div id=md><h1>404</h1><p>${esc(msg)}</p></div>`, "", "", "", 404);
