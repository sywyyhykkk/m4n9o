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

The UIgly repository has a separate Vercel hook. To refresh the self-hosted gallery after a UIgly change, run the M4N9O deployment from `main` once production is enabled.

## Clipboard lab

`/c` saves text to one shared clipboard, `/c/<url-encoded text>` saves the path text when opened in a browser, and `/p` reads it and attempts to copy it. The text expires 10 minutes after each save. Browser clipboard restrictions may require pressing the visible Copy button.

The Nuxt API forwards requests to the small Python service in `deploy/clipboard-service.py`. Set `NUXT_CLIPBOARD_SERVICE_URL` and `NUXT_CLIPBOARD_SERVICE_TOKEN` on the Nuxt server; set the same token as `CLIPBOARD_SERVICE_TOKEN` on the Python service. The service keeps only the latest text in memory and clears it on expiry or restart. The self-hosted release setup uses systemd and the existing reverse proxy.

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

Scores persist in `.data/crossing.sqlite3` locally. The included clipboard unit uses `/var/lib/m4n9o` for persistent state. Keep the existing SQLite database and both environment files outside the release tree.

## GitHub Actions

[CI and release](.github/workflows/ci.yml) checks pull requests targeting `main` and pushes to `main`. It installs the locked dependencies, runs lint, type and test checks, builds Nuxt and starts both services with a temporary scoreboard. The default manual action is `check`. CI needs no server credentials.

Production stays disabled until the **repository variable** `PRODUCTION_DEPLOY_ENABLED` equals `true`. That switch enables both automatic releases on pushes to `main` and manual `deploy` and `rollback` runs from `main`. Remove the variable to pause future releases. A manual rollback skips the build and switches to the previous working version. A later push builds and releases the latest code again.

### One-time production setup

Use the existing administrator connection from a trusted computer. Verify the installed Node 24 path, web process, reverse proxy port, Python service, SQLite location and environment files before switching services. The example assumes Linux with systemd, Python 3.12+, Node 24, and HTTPS for `m4n9o.com` routed to Nuxt.

1. Create a dedicated unprivileged `m4n9o-deploy` SSH account. Give it ownership of `/srv/m4n9o` and `/srv/m4n9o/releases`. Allow the web and Python service users to read and traverse these directories. Keep the account's SSH configuration outside this tree.
2. Copy the running website's complete `.output` and the running Python script into `releases/baseline/.output` and `releases/baseline/deploy/clipboard-service.py`. Set `/srv/m4n9o/current` to a symlink to that baseline. Keep the original services available for recovery during setup.
3. Match [the web unit](deploy/m4n9o-web.service) to the installed Node binary and existing proxy port. Supply the existing Nuxt settings in `/etc/m4n9o-web.env`, including `NITRO_HOST=127.0.0.1`, `NITRO_PORT`, `NUXT_CLIPBOARD_SERVICE_URL` and `NUXT_CLIPBOARD_SERVICE_TOKEN`. Keep the Python token in `/etc/m4n9o-clipboard.env`. Use the existing database directory as the Python unit's state directory. Apply the following systemd override to [the clipboard unit](deploy/m4n9o-clipboard.service) with `systemctl edit m4n9o-clipboard.service`.

   ```ini
   [Service]
   ExecStart=
   ExecStart=/usr/bin/python3 /srv/m4n9o/current/deploy/clipboard-service.py
   ```

4. Reload systemd, switch both services to the baseline, and confirm the game and scores still load. The names must be `m4n9o-web.service` and `m4n9o-clipboard.service`. Restarting the Python service clears the temporary clipboard. The SQLite scores persist.
5. Install [release.py](deploy/release.py) as root-owned `/usr/local/libexec/m4n9o-release` with mode `0755`. Grant the deployment account only the following sudo command via `visudo`.

   ```sudoers
   m4n9o-deploy ALL=(root) NOPASSWD: /usr/bin/systemctl restart m4n9o-clipboard.service m4n9o-web.service
   ```

6. Generate a separate Ed25519 key for GitHub Actions. Limit its public key in the deployment account's `authorized_keys` to the release command.

   ```text
   restrict,command="/usr/local/libexec/m4n9o-release" ssh-ed25519 PUBLIC_KEY m4n9o-actions
   ```

7. Restrict the GitHub **Production** environment to `main`. Add its secrets `DEPLOY_HOST`, `DEPLOY_USER` (`m4n9o-deploy`), `DEPLOY_KEY` (the dedicated private key) and `DEPLOY_KNOWN_HOSTS` (a known_hosts line verified from the trusted server connection). For a custom SSH port, set `DEPLOY_PORT` and use `[host]:port` in known_hosts. The administrator key stays on the trusted computer.
8. Run `check` on `main`. After it passes and the baseline is serving traffic, enable the repository variable and run `deploy`. The server checks the public build marker, game and scores API. A failed health check restores the old symlink, restarts both services and reports a failed workflow. Inspect the Actions log for the active release. Keep the targets of both `current` and `previous` when pruning older release directories.
