# Deffy

A Swedish-first food journal with private accounts, saved manual meals and an English interface. Expand a meal to edit or delete it. Set optional daily targets in Settings. Leave any target blank to track intake alone.

## Local development

Use Node.js 24 LTS and npm. Replace `tobias` with your username. The account command prompts twice for a password of 12–256 characters.

```sh
npm ci
npm run user:create -- tobias
npm run dev
```

Open [the dashboard](http://localhost:5173). Vite proxies API requests to Express on port 3000. The database lives at `data/deffy.sqlite`. Run `npm test` for the API integration test and `npm run build` for type checks and a production client build. Use `npm start` after building to serve both client and API on port 3000.

For admin development, run `npm run admin:create -- operator` and open [Deffy Admin](http://admin.localhost:5173) with `npm run dev` running. If the browser cannot resolve `admin.localhost`, add entries for both `127.0.0.1 admin.localhost` and `::1 admin.localhost` in your hosts file so it follows the loopback address Vite uses. For a local production build, use `ADMIN_ORIGIN=http://admin.localhost:3000 npm start`. Use the exact hostnames in these URLs. The server rejects unknown hosts.

## Optional Gemini estimates

Set `GEMINI_API_KEY` in the project's ignored `.env` file or server environment and restart the server or recreate the Docker container. All accounts share this key and its quota. Manual logging works without it. Set `GEMINI_MODEL` to override the default `gemini-3.1-flash-lite`.

Choose **Estimate with Gemini** to send the description and estimation instructions to Google. Check [Gemini pricing and data use](https://ai.google.dev/gemini-api/docs/pricing#gemini-3.1-flash-lite) before enabling estimates. Paid projects may incur charges. Review portions and nutrition before saving. Editing a saved meal recalculates totals locally.

On upgrade, Deffy stops using personal OpenAI keys. Existing encrypted entries remain in the database. Revoke unused keys with OpenAI.

## Recipes in My meals

Open **Add meal → My meals → New recipe**. Paste up to 12,000 characters, enter a dish name, paste a public recipe link or start manually. Review up to 30 ingredients. Editing the number of servings divides the same batch differently. **Double recipe** doubles amounts and servings and clears the measured finished weight. You can save without a yield and add it later. **Save & log 1 serving** also records an independent copy on the selected day.

**Create recipe** can send text to Gemini for interpretation. For links, the server fetches a public HTTP(S) page on a standard port and reads Recipe JSON-LD from UTF-8 HTML (up to 2 MiB). Only ingredient lines may need interpretation. If import fails, paste the text instead. Saved links stay private and reopening never fetches the page.

**Estimate missing nutrition** and recipe creation reuse your saved package values and compatible generic estimates, then request unresolved foods in one batch. Only estimates for a limited vocabulary of generic foods can be shared across accounts. Typing, adjusting amounts, saving and logging never call Gemini.

The SQLite table `ai_usage` records provider requests by `kind` with reported `inputTokens` and `outputTokens` (NULL when unavailable). Rows with `kind = 'cache'` count successful suggestion searches and reused ingredient matches in `hits`. The table contains no prompts, URLs or account identifiers.

## Docker

Before upgrading an existing deployment to database version 8, [back up the database](#database-backups). The migration preserves existing account types and journal data. Creation dates and last sign-ins from before version 8 are unavailable. Older releases require restoring the pre-upgrade backup, which discards later changes.

```sh
docker compose up -d --build
docker compose exec app npm run user:create -- tobias
```

Open [Deffy](http://localhost:3000). Docker uses a separate database in the named volume mounted at `/data`. Recreating the container retains this volume. Removing the volume erases the accounts and meals.

To create a separate admin account, choose an unused username. The command prompts for a password and rejects existing usernames without changing the account. Admins cannot sign in to the journal. To enable admin sign-in locally, set `ADMIN_ORIGIN=http://admin.localhost:3000` in `.env` and run `docker compose up -d`. Leave it empty to disable the admin host. If you change `DEFFY_PORT`, update both public origins to match.

```sh
docker compose exec app npm run admin:create -- operator
```

To reset a password for either account type and invalidate that account's sessions, run the following command with its username.

```sh
docker compose exec app npm run user:reset-password -- tobias
```

For local development omit `docker compose exec app`.

## Managing regular accounts

Sign in on the admin host to create a regular account or manage an existing one. The account list shows access status. Open an account to see its creation date and last successful sign-in. Admin accounts remain separate and can only be managed from the command line.

Creating an account or resetting its password displays a temporary password once. Copy it before closing and share it privately with the user. If it is lost, reset the password again. The user must choose a different password of 12–256 characters on the journal sign-in page before opening the journal.

Resetting a password, disabling an account or signing it out ends all its sessions. Disabling also blocks new sign-ins and keeps the journal intact. Reactivating allows a fresh sign-in.

## Serving over HTTPS

Point the journal and admin DNS records at the reverse proxy. Configure TLS certificates for both names and redirect HTTP to HTTPS. In the Compose `.env`, set the exact public origins including any nonstandard port. Use distinct hostnames.

```dotenv
APP_ORIGIN=https://deffy.ing
ADMIN_ORIGIN=https://admin.deffy.ing
```

Run `docker compose up -d --build`. Keep the Compose port on loopback. Forward both sites to `http://127.0.0.1:3000` on the same machine. Reject unknown hosts at the proxy. Preserve the public `Host` including any nonstandard port and leave the browser’s `Origin` unchanged. Deffy ignores `X-Forwarded-Host`. Login throttling uses the connecting IP, so users behind one proxy share a limit per sign-in endpoint.

Verify that each site shows its own sign-in page after refresh. In the browser’s network panel, check that sign-in sets a host-only cookie with `Secure`, `HttpOnly` and `SameSite=Lax`. The journal must return 404 for `/api/admin/auth/me` and the admin host must return 404 for `/api/auth/me`.

## Database backups

Stop the service with `docker compose stop app` and copy the entire data directory with `docker compose cp app:/data/. ./backup` into a fresh private directory. Restart with `docker compose start app`. To restore, stop the service and preserve a separate copy of the current data. Restore the complete backup into a clean volume with the files owned by the container's node user. Start the service and verify the journal before discarding the previous copy.
