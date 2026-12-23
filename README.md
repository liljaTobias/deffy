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

## Optional Gemini estimates

Set `GEMINI_API_KEY` in the project's ignored `.env` file or server environment and restart the server or recreate the Docker container. All accounts share this key and its quota. Manual logging works without it. Set `GEMINI_MODEL` to override the default `gemini-3.1-flash-lite`.

Choose **Estimate with Gemini** to send the description and estimation instructions to Google. Check [Gemini pricing and data use](https://ai.google.dev/gemini-api/docs/pricing#gemini-3.1-flash-lite) before enabling estimates. Paid projects may incur charges. Review portions and nutrition before saving. Editing a saved meal recalculates totals locally.

On upgrade, Deffy stops using personal OpenAI keys. Existing encrypted entries remain in the database. Revoke unused keys with OpenAI.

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
