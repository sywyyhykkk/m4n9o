# M4N9O

M4N9O is a minimal personal terminal for the web.

## Setup

Use Node.js 24 LTS and pnpm.

```bash
pnpm install
cp .env.example .env
```

The terminal version is controlled by `NUXT_PUBLIC_APP_VERSION` in `.env`.

## UIgly gallery

`/project/uigly` displays templates from the separate [UIgly repository](https://github.com/sywyyhykkk/uigly). Before development or a production build, `scripts/sync-uigly.mjs` reads the approved catalog and standalone HTML files from `uigly/main` into an ignored local server route. The sync accepts inline CSS and optional classic inline JavaScript, checks script syntax, and rejects external scripts and inline event attributes. The gallery previews each file with `sandbox="allow-scripts"`, without same-origin access or form submission permissions, and shows its source. Interactive demos must use local button handlers rather than native form submission.

To verify unpublished UIgly changes in the actual gallery, point the sync at a local checkout (the default remains `uigly/main`):

```bash
UIGLY_SOURCE_DIR=/absolute/path/to/uigly pnpm dev
UIGLY_SOURCE_DIR=/absolute/path/to/uigly pnpm build
```

Merging a UIgly pull request triggers the M4N9O Vercel Deploy Hook through the UIgly repository's `M4N9O_DEPLOY_HOOK` Actions secret. A successful M4N9O build publishes the refreshed gallery.

## Clipboard lab

`/c` saves text to one shared clipboard, `/c/<url-encoded text>` saves the path text when opened in a browser, and `/p` reads it and attempts to copy it. The text expires 10 minutes after each save. Browser clipboard restrictions may require pressing the visible Copy button.

The Nuxt API forwards requests to the small Python service in `deploy/clipboard-service.py`. Set `NUXT_CLIPBOARD_SERVICE_URL` and `NUXT_CLIPBOARD_SERVICE_TOKEN` on the Nuxt server; set the same token as `CLIPBOARD_SERVICE_TOKEN` on the Python service. The service keeps only the latest text in memory and clears it on expiry or restart. The production server runs the included systemd unit and Caddy configuration.

## Home design lab

`/lab/home` embeds the standalone Three.js C2 interior design viewer. `/lab` links to it alongside the existing clipboard tools. The iframe isolates the viewer's global styles and animation lifecycle from Nuxt navigation, and allows fullscreen viewing.

The static export lives in `public/lab/home-viewer/`: `index.html`, `style.css`, and `app.js` are the runtime; `assets/` contains the downloaded CC0 textures and `reference/floor-plans/` contains the original floor plan; `SOURCES.json` and `licenses/` preserve provenance. The bundle includes Three.js 0.180.0 and embeds its color textures and floor plan, so it requires no third-party runtime requests. To update the model, rebuild the standalone [Maison source project](https://github.com/sywyyhykkk/maison-c2) with `npm run build` and replace the export files together. No additional Nuxt dependencies or environment variables are required.

## Development Server

Start the development server on `http://localhost:3000`:

```bash
pnpm dev
```

## Quality checks

```bash
pnpm lint
pnpm typecheck
node --test scripts/*.test.mjs
pnpm build
```

## Production preview

```bash
pnpm build
pnpm preview
```

## Sunset Crossing

Open the game from Projects or at `/project/sunset-crossing`. The pixel-art game is inspired by [Hunor Márton’s Crossy Road](https://codepen.io/HunorMarton/pen/JwWLJo). The board shows the ten highest scores. Each nickname keeps its furthest lane, with ties sorted by nickname. Anyone can play under a nickname.

A hop lasts 160 ms. A fresh press in the last 60 ms queues one more hop. The latest direction wins. Holding a key never chains hops. Longer roads and tighter traffic appear as the player advances, with occasional wider rest stops. Red arrows warn of oncoming express traffic.

The server issues a signed map seed and run ID at the start of each ranked game. It replays the input timestamps using the same 10 ms simulation as the browser and computes the score on collision. Ranked tickets expire after two hours. If the start request fails, the player can still practice offline. The current board uses `scores_v2` and the Classic tab reads the original `scores` table. Deploy the Python service and Nuxt together for this version.

The game uses the same service URL and token as the clipboard. For local play with a shared board, copy `.env.example` to `.env`, set a matching token, and run the service alongside Nuxt:

```sh
CLIPBOARD_SERVICE_TOKEN=replace-with-a-long-random-secret python3 deploy/clipboard-service.py
```

Scores persist in `.data/crossing.sqlite3` locally. On the existing host, install the updated service script and systemd unit, reload systemd and restart the service. The unit supplies a writable state directory at `/var/lib/m4n9o`. Deploy the Nuxt change with the existing service settings.
