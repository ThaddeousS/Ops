# Minigame Shorts server

Stores each player's data so it no longer lives only in one browser's localStorage. It also serves the built page (`../dist/index.html`), so the app and the API share one origin.

## Run

From the repo root: `npm install` (also installs the server's packages), then:

- `npm start`: builds the page and starts the server at http://localhost:3000
- `npm run server`: starts the server only (run `npm run build:only` first if `dist/` is stale)
- `npm run server:dev`: starts the server and restarts it when its code changes
- `npm run server:test`: runs the API tests

To try it on a phone on the same network, open `http://<this-PC's-IP>:3000`. It listens on all interfaces by default.

## Configuration (environment variables)

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `3000` | port to listen on |
| `HOST` | `0.0.0.0` | network interface to listen on |
| `DATA_DIR` | `server/data` | where player files are written |
| `STATIC_DIR` | `../dist` | folder served at `/`; set it to an empty string to serve the API only |
| `CORS_ORIGIN` | `*` | browser origin allowed to call the API |

## API

Every route except `/api/health` needs an `X-Player-Id` header (8 to 64 characters from `A-Z a-z 0-9 _ -`). The browser makes this id once and keeps it in localStorage under `mgs:player`. There are no accounts yet, so anyone who knows an id can use that player's data.

| Method and path | Body | Result |
|---|---|---|
| `GET /api/health` | | `{ok:true}` |
| `GET /api/me` | | `{playerId, kv, drafts, published, empty}`: everything for the player, loaded once at startup |
| `PUT /api/kv/:key` | `{value}` | 204. Sets a small value: a best score (key = game name or metric key), `runs:<game>`, `last:<game>`, `react:<game>`, `comments:<game>`. A `null` value deletes the key |
| `DELETE /api/kv/:key` | | 204 |
| `GET /api/drafts`, `GET /api/published` | | list of level records, newest first |
| `PUT /api/drafts/:id`, `PUT /api/published/:id` | level record (`id` must match, and it needs a `level` array) | 204. Inserts or replaces it and moves it to the front. Each list keeps at most 30 records |
| `DELETE /api/drafts/:id`, `DELETE /api/published/:id` | | 204, or 404 if it isn't there |
| `POST /api/import` | `{kv, drafts, published}` | 200 `{imported:true}`, or 409 if the player already has data. A one-time move of a browser's old localStorage data |

## Storage

`src/db.js` writes one JSON file per player (`DATA_DIR/players/<id>.json`). Each write replaces the whole file atomically (it writes a temporary file, then renames it), and writes for one player happen one at a time. All storage goes through `createDb()`, so moving to a real database (SQLite, Postgres, a key/value service) means writing another module with the same methods.

## Before deploying publicly

- **Accounts:** add real sign-in. Today the player id is the only key.
- **CORS:** set `CORS_ORIGIN` to the site's real origin.
- **Abuse limits:** add rate limiting and request size limits per player. The JSON body limit is 2 MB.
- **Storage:** use a database or a persistent volume for `DATA_DIR`. Many hosts wipe local disk when they redeploy.
- **Shared feed:** published games are still per player, as before. A shared feed of everyone's games would need a new route, for example `GET /api/feed`.
