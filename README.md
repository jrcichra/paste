# paste

Serverless, dead-simple pastebin for text and binary blobs. Runs on Cloudflare Workers + KV.

- **curl-friendly:** raw text back for scripts, a rendered page in a browser
- **Syntax highlighting** and **markdown rendering** via the URL extension
- **Binary safe:** non-text pastes download instead of rendering
- Pastes expire after 30 days by default

## Usage

Paste with the `ppaste` script (or plain curl):

```bash
echo "hello world" | ppaste
# https://paste.jrcichra.dev/<id>

cat main.py | curl --data-binary @- 'https://paste.jrcichra.dev/?ttl=3600'
```

| Request | Result |
|---|---|
| `POST /` | Create a paste, returns its URL. `?ttl=<seconds>` sets expiry (min 60, default 30 days). Max body 25 MiB |
| `GET /<id>` | Rendered page in a browser, raw text for curl |
| `GET /<id>.py` | Syntax highlighting (any [highlight.js](https://highlightjs.org) language: `.go`, `.sh`, `.yaml`, ...) |
| `GET /<id>.md` | Rendered markdown, with a Source toggle |
| `GET /raw/<id>` or `/<id>?raw` | Always raw |
| `DELETE /<id>` | Delete a paste |

Browsers are detected by `Accept: text/html`, not user agent. A paste that isn't valid UTF-8 is always served as a download.

## Development

```bash
npm install
npx wrangler dev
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
