# paste

Serverless, dead-simple pastebin for text and binary blobs. Runs on Cloudflare Workers + KV.

- **Web editor** on the landing page: paste, pick expiry, save
- **Ctrl/Cmd+V pastes images** (screenshots, copied pictures) — they get their own link and render inline; dropping an image file works too
- **curl-friendly:** raw text back for scripts, a rendered page in a browser
- **Syntax highlighting** and **markdown rendering** via the URL extension, a hint, or auto-detection
- **Binary safe:** image pastes render inline; other non-text pastes download
- Pastes expire after 30 days by default
- Memorable ids: four random words (`quiet-otter-lamp-river`, 44 bits). Old UUID links still work

## Usage

Paste with the `ppaste` script (or plain curl):

```bash
echo "hello world" | ppaste
# https://paste.jrcichra.dev/<four-words>

ppaste main.py   # the file extension becomes the language hint

cat main.py | curl --data-binary @- 'https://paste.jrcichra.dev/?ttl=3600'
```

| Request | Result |
|---|---|
| `POST /` | Create a paste, returns its URL. `?ttl=<seconds>` sets expiry (min 60, default 30 days), `?name=main.py` saves a language hint. Max body 25 MiB |
| `GET /<id>` | Rendered page in a browser, raw text for curl |
| `GET /<id>.py` | Syntax highlighting (any [highlight.js](https://highlightjs.org) language: `.go`, `.sh`, `.yaml`, ...) |
| `GET /<id>.md` | Rendered markdown (switch to source with the language dropdown) |
| `GET /<id>/raw` or `/<id>?raw` | Always raw |
| `DELETE /<id>` | Delete a paste |

**Language** is picked in this order: URL extension, then the `?name=` hint saved at POST, then sniffing (shebang, JSON, HTML/XML, markdown), then highlight.js auto-detect. Auto-detect only applies on confident matches, so short snippets can stay plain; use the dropdown in the header to override.

**Limits:** 25 MiB per paste. Cloudflare's KV free tier allows about 1,000 writes a day, so that's roughly the most new pastes per day; after that saving returns a 503 until 00:00 UTC. Ids are checked for collisions on write (up to 3 tries).

Browsers are detected by `Accept: text/html`, not user agent. A paste that isn't valid UTF-8 is always served as a download.

## Development

```bash
npm install
npx wrangler dev   # run locally
npm test           # unit tests (node:test via tsx, in-memory fake KV, no Cloudflare needed)
```

## Deployment

Deploys automatically on push to `main` via the Cloudflare GitHub App
(Workers & Pages → your worker → Settings → Git).

### Self-host

```bash
npx wrangler login
npx wrangler kv namespace create PASTE
# put the returned id in kv_namespaces in wrangler.jsonc
npx wrangler deploy
```
