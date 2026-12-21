# M4N9O

M4N9O is a minimal personal terminal for the web.

## Setup

Use Node.js 24 LTS and pnpm.

```bash
pnpm install
cp .env.example .env
python3 deploy/prepare-ridt.py
```

The terminal version is controlled by `NUXT_PUBLIC_APP_VERSION` in `.env`.

## UIgly gallery

`/project/uigly` displays templates from the separate [UIgly repository](https://github.com/sywyyhykkk/uigly). Each sync resolves the current UIgly `main` commit once. The catalog, HTML and source links all use that SHA. A new build can pick up new templates even if M4N9O has not changed. Check `/uigly-release.txt` alongside `/m4n9o-release.txt` or see the Actions summary for the exact pair. Review changes in UIgly before merging, especially scripts and navigation.

The sync accepts up to 200 templates in batches of five. It limits the catalog and each HTML file to 256 KiB, each template to 32 scripts totaling 64 KiB, all downloads to 5 MiB and the generated route to 6 MiB. Previews run in a sandbox without same-origin or form permissions. The preview policy allows inline styles and the template’s hashed inline scripts. It blocks network fetches and external resources. Keep demos self-contained and use sample data.

To verify unpublished UIgly changes in the actual gallery, point the sync at a local checkout (the default remains `uigly/main`):

```bash
UIGLY_SOURCE_DIR=/absolute/path/to/uigly pnpm dev
UIGLY_SOURCE_DIR=/absolute/path/to/uigly pnpm build
```

Local previews write `local` to the UIgly marker. Release checks require a full SHA. The UIgly repository has a separate Vercel hook. To refresh the self-hosted gallery after a UIgly change, run the M4N9O deployment from `main` once production is enabled.

## RIDT

[RIDT](https://github.com/preenet/RIDT) was my undergraduate project in 2019. The new dashboard at `/project/ridt` uses Vue, Nuxt and the existing Python service. It keeps the original seven heatmap hotels and English sentiment scoring. TextBlob polarity cutoffs of −0.7, 0, 0.4 and 0.7 give scores of 1 through 5. Scores below 3 count as negative and scores above 3 count as positive. A word’s frequency includes every occurrence after common English stop words are removed.

The three-column gallery, comments and charts follow the screenshots in the [2019 design document](https://github.com/preenet/RIDT/blob/d183f15081f54bab7851812b14bc0c5bc6c0679f/FinalProgress/done/Project-SDD_v4.docx). The [background and 13 covers](https://github.com/preenet/RIDT/tree/d183f15081f54bab7851812b14bc0c5bc6c0679f/Product/public/image) are the original files. These are illustrative photos. The gallery assigns one per hotel and lists hotels in ascending order of review count. On smaller screens it switches to two columns and then one. Open Dashboard to see the summary, word cloud and annual heatmap. Select a hotel, word or heatmap cell to read matching comments.

The original MongoDB data was unavailable. On first startup, Python inserts fictional reviews for the preceding 365 days into `$STATE_DIRECTORY/ridt.sqlite3` (locally `.data/ridt.sqlite3`). Migration 2 adds 1,000 simulated comments across 13 hotels and 17 calendar years, leaving existing comments intact. Each seed and migration record share a transaction. Restarts keep the existing rows. Keep this database outside the release directory alongside the scoreboard. A rollback leaves it in place.

Visitors can browse simulated reviews and try the scoring tool. The server scores previews without saving them. A reload clears the preview. Registration requires approval for a seven-day trial. Active members and the administrator share saved reviews. The page refreshes member data every 30 seconds while visible. Signing in replaces the account’s previous session. The service accepts up to 1,000 accounts plus the administrator, 5,000 member reviews and 200 characters per review. It keeps the last 10,000 audit events and shows the most recent 200 to the administrator.

Run `python3 deploy/prepare-ridt.py` before starting the shared Python service or running its tests. This extracts the English sentiment engine and license from a SHA-256 pinned TextBlob wheel. Then use the service command under Sunset Crossing, with matching settings in `.env`. Run `python3 deploy/test_ridt.py` to test with temporary storage.

To provision the first administrator, generate a verifier from a unique password and set `RIDT_ADMIN_HASH` for the Python process. For the first production deployment only, set the same variable as a GitHub Production environment secret. Actions appends the verifier after downloading the verified artifact. The service creates `admin` only if absent. Remove the secret after verifying sign-in. Change the password under Edit Profile.

```sh
(cd deploy && python3 -c 'import getpass, ridt; print(ridt.password_hash(getpass.getpass()))')
```

## Clipboard lab

`/c` saves text to one shared clipboard, `/c/<url-encoded text>` saves the path text when opened in a browser, and `/p` displays the latest public text. Check the text before pressing **Copy text**. If the browser blocks the copy, copy the selected text manually. The text expires 10 minutes after each save.

The Nuxt API forwards requests to the small Python service in `deploy/clipboard-service.py`. Set `NUXT_CLIPBOARD_SERVICE_URL` and `NUXT_CLIPBOARD_SERVICE_TOKEN` on the Nuxt server; set the same token as `CLIPBOARD_SERVICE_TOKEN` on the Python service. The service keeps only the latest text in memory and clears it on expiry or restart. The self-hosted release setup uses systemd and the existing reverse proxy.

### Home screen app

M4N9O can be added to a phone's home screen. The web app manifest starts the installed app at `/c` in a standalone window, and its scope includes the whole site so internal navigation stays in the app. The home screen icons use the supplied puppy artwork, with a separate maskable icon for Android.

After deploying over HTTPS, open `https://m4n9o.com/c`:

- **iPhone / iPad:** In Safari, tap Share, then Add to Home Screen. Keep Open as Web App enabled if that option appears.
- **Android:** In Chrome, open the menu and choose Install app or Add to Home screen.

The clipboard requires an internet connection. No service worker caches pages or clipboard responses, so reads and writes keep using the live server. The Nuxt rendering mode is unchanged; home screen installation is configured by the manifest and mobile metadata.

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

Only positive scores add new names. The current board accepts up to 100,000 names. Existing players can still improve their scores at capacity. Startup adds ranking and expiration indexes without dropping either board. Each minute the service clears up to 500 receipts that expired over a minute ago. It limits receipts to 50,000 and keeps accepted runs available for retries until expiry.

The start and submit endpoints each allow 30 requests per client and 300 total per minute in one Nuxt process. A 429 response includes `Retry-After`. Keep Nuxt on loopback behind a proxy that overwrites `X-Forwarded-For` with the client IP. The shared Python service handles at most 32 concurrent requests.

The game uses the same service URL and token as the clipboard. For local play with a shared board, copy `.env.example` to `.env`, set a matching token, and run the service alongside Nuxt:

```sh
CLIPBOARD_SERVICE_TOKEN=replace-with-a-long-random-secret python3 deploy/clipboard-service.py
```

Scores persist in `.data/crossing.sqlite3` locally. The included clipboard unit uses `/var/lib/m4n9o` for persistent state. Keep the existing SQLite database and both environment files outside the release tree.

## Self-hosted website

The site runs on Tencent Cloud. Nginx serves HTTPS for `m4n9o.com` and directs requests to Nuxt on `127.0.0.1:3001`. The Nuxt API calls the Python service on `127.0.0.1:8765`. Browsers use the same-origin API. Both application ports stay on loopback.

- `deploy/nginx-web.conf` handles the domain and redirects HTTP to HTTPS except for ACME challenges. The system Certbot timer renews the domain certificate.
- `deploy/nginx-clipboard.conf` covers the separate IP endpoint used by earlier clients. Substitute the host's public IP for the documentation address `192.0.2.1` everywhere in this example. The IP endpoint sends only `/clipboard` directly to Python. Other HTTPS paths use Nuxt.
- The IP certificate uses the dedicated Certbot installation in `/opt/m4n9o-certbot` and the state directory `/etc/m4n9o-letsencrypt`. The included timer checks renewal every six hours. Keep the HTTP-01 webroot at `/var/lib/m4n9o-acme` and configure the renewal hook to run `nginx -t && systemctl reload nginx`.

The original hand-installed releases under `/opt/m4n9o-web/releases/` contain the contents of Nuxt's `.output` directory. Keep the original `current` link and `/opt/m4n9o-clipboard/clipboard-service.py` for administrator recovery. The Actions release tree uses the layout below. Regular releases leave Nginx, certificates and systemd unit files in place.

## GitHub Actions

[CI and release](.github/workflows/ci.yml) checks pull requests targeting `main` and pushes to `main`. It installs the locked dependencies, runs lint, type and test checks, builds Nuxt and starts both services with a temporary scoreboard. The default manual action is `check`. CI needs no server credentials.

Production stays disabled until the **repository variable** `PRODUCTION_DEPLOY_ENABLED` equals `true`. That switch enables both automatic releases on pushes to `main` and manual `deploy` and `rollback` runs from `main`. Remove the variable to pause future releases. A manual rollback skips the build and switches to the previous working version. A later push builds and releases the latest code again.

### One-time production setup

Use the existing administrator connection from a trusted computer. Verify the installed Node 24 path, web process, reverse proxy port, Python service, SQLite location and environment files before switching services. The example assumes Linux with systemd, Python 3.12+, Node 24, and HTTPS for `m4n9o.com` routed to Nuxt.

1. Take a consistent SQLite backup outside the releases directory. Verify its integrity and save the existing service units and active release path. Create the unprivileged `m4n9o-deploy` SSH account. Give it control of `/srv/m4n9o` and `/srv/m4n9o/releases`. The service users need read and traverse access. Keep its home and SSH authorization under administrator control.
2. Copy the full contents of the original Web release into `/srv/m4n9o/releases/baseline/.output/`, including `server/` and `public/`. Put the corresponding Python script at `baseline/deploy/clipboard-service.py`. Set `/srv/m4n9o/current` to a symlink to this baseline. Preserve its exact name because the original build has no version marker.
3. Check the installed Node path and proxy port against [the web unit](deploy/m4n9o-web.service). Install it together with [the clipboard unit](deploy/m4n9o-clipboard.service). Both services follow the same `current` link. Keep `/etc/m4n9o-web.env` and `/etc/m4n9o-clipboard.env` root-only. Reuse `/var/lib/m4n9o/crossing.sqlite3` for all releases, including rollbacks. The Python service owns the state directory.
4. Reload systemd, switch both services to the baseline, and confirm the game and scores still load. The names must be `m4n9o-web.service` and `m4n9o-clipboard.service`. Restarting the Python service clears the temporary clipboard. The SQLite scores persist. Check both the current board and the Classic board at `/api/crossing/scores` and `/api/crossing/scores?season=classic`.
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

### After a release

Check the full commit ID in `/m4n9o-release.txt`, the home page, the game, the home screen manifest and icons, and both leaderboard GET endpoints. Use an isolated database for write tests. The release archive contains the Nuxt output, the Python service, the RIDT module and its sentiment engine. Changes to the SSH entry point, systemd units or proxy require separate administrator installation.

For rollback, verify the `previous` target and run `rollback` on the latest `main`. A successful rollback swaps the two release links and restarts both services. Leave the shared database in place. Restarting Python clears temporary clipboard text. Keep the hand-installed recovery files and the baseline available if an Actions rollback cannot run.
