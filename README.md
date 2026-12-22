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

## Optional OpenAI estimates

Set `DEFFY_SECRET` once in the project's ignored `.env` file before starting the server or Docker Compose. Use a random 32-byte value encoded as 64 hex characters. To generate a line for a new file, run

```sh
node -e "console.log('DEFFY_SECRET=' + require('node:crypto').randomBytes(32).toString('hex'))"
```

Keep a private backup of this secret separate from the database. Changing or losing it requires re-entering saved API keys. Manual logging works without it. Set `OPENAI_MODEL` to override the default `gpt-5.4-mini`. Restart after changing configuration.

In Settings, expand **OpenAI API key** and save your own key. Each account can replace or remove its key. Deffy encrypts stored keys with AES-256-GCM. Saving a key checks its format. The first estimate checks it with OpenAI.

Enter a description, open the meal sheet and choose **Estimate with OpenAI**. This sends the description and estimation instructions to OpenAI using the account's API key and may incur charges. Check the portions and nutrition, then save the meal. Editing a saved meal recalculates totals locally.

## Docker

```sh
docker compose up -d --build
docker compose exec app npm run user:create -- tobias
```

Open [Deffy](http://localhost:3000). Docker uses a separate database in the named volume mounted at `/data`. Recreating the container retains this volume. Removing the volume erases the accounts and meals.

To reset a password and invalidate that account's sessions, run the following command.

```sh
docker compose exec app npm run user:reset-password -- tobias
```

For local development omit `docker compose exec app`.

## Serving over HTTPS

The default Compose port binds to the loopback interface. For remote use, terminate HTTPS at a reverse proxy on the same host and forward traffic to the loopback port. Use `.env.example` as a reference and set `APP_ORIGIN` to the exact public origin, including the scheme and any nonstandard port. Compose reads this setting when you recreate the service. An HTTPS origin enables secure cookies. Login throttling applies to the connecting IP, so users behind one proxy share the limit.

## Database backups

Stop the service with `docker compose stop app` and copy the entire data directory with `docker compose cp app:/data/. ./backup` into a fresh private directory. Restart with `docker compose start app`. To restore, stop the service and preserve a separate copy of the current data. Restore the complete backup into a clean volume with the files owned by the container's node user. Start the service and verify the journal before discarding the previous copy.
