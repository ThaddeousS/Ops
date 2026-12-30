# Minigame Shorts server

Keeps every player's data in a SQLite database: guests and accounts, saved games, leaderboards and friends. It also serves the built page (`../dist-server/`, where art and music are separate files that load when needed), so the app and the API share one origin.

Requires Node 22.13 or later. It uses the built-in `node:sqlite`, so there is nothing native to compile. The npm scripts hide Node's "SQLite is experimental" warning.

## Run

From the repo root: `npm install` (also installs the server's packages), then:

- `npm start`: starts the server at http://localhost:3000 with the page as it was last built
- `npm start -- --build_server`: builds the page (`dist-server/`) first, then starts the server; use it after changing anything in `src/`
- `npm run server`: starts the server only (run `npm run build:server` first if `dist-server/` is stale or missing)
- `npm run server:dev`: starts the server and restarts it when its code changes
- `npm run server:test`: runs the API tests

To try it on a phone on the same network, open `http://<this-PC's-IP>:3000`. It listens on all interfaces by default. If a server is already running on the port, a second start prints "already running" and exits.

## Test data

`npm run server:seed` (from the repo root) adds 20 fake players: NovaFox, Mochi, LunaByte, Zed and others. Each has scores on the feed's seeded games (`src/js/games/seeded.json`), play history, friendships with the other fake players, a mix of online and offline times, and a random profile look (card background and avatar badge). NovaFox, LunaByte, Rocket_Rae, Nimbus, Comet and Jinx have Premium, so their looks can use premium items. Running the seed again gives a look to fake players from an earlier seed that don't have one. That gives search, friends and leaderboards something to show.

- `npm run server:seed -- --with <your username>`: also makes NovaFox, Mochi and LunaByte your friends, and has Zed, Ghosty and Kiwi send you friend requests. Sign up in the app first.
- `npm run server:seed -- --reset`: removes every fake player, with their scores and friendships.
- Logging in as a fake player: `<name in lower case>@seed.mgs.test` with the password `password123`, for example `novafox@seed.mgs.test`.
- Running it again adds only players that are missing. It works while the server is running. Fake players are recognised by their `@seed.mgs.test` email; never seed a real deployment.

## Configuration (environment variables)

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `3000` | port to listen on |
| `HOST` | `0.0.0.0` | network interface to listen on |
| `DATA_DIR` | `server/data` | folder for the database file `mgs.db` |
| `STATIC_DIR` | `../dist-server`, or `../dist` if that isn't built | folder served at `/`; set it to an empty string to serve the API only |
| `CORS_ORIGIN` | `*` | browser origin allowed to call the API |
| `MODERATION` | on | `off` approves recorded runs without the nudity check (see Moderation) |
| `MOD_REJECT` | `0.6` | nudity score (0 to 1) at which a recording is rejected |
| `MOD_REVIEW` | `0.3` | score at which it's held for a person to look at |
| `MOD_AUDIO` | on | `off` skips the speech check (Whisper) |
| `MOD_LANG_REJECT` | `2` | bad words heard in a run's speech at which it's rejected; fewer (but at least 1) hold it for review |
| `PICTURE_SEARCH` | on | `off` turns off the Premium picture search (see Picture search). It's also off when `MODERATION=off`, because every picture it finds must pass the nudity check |
| `WHISPER_MODEL` | `onnx-community/whisper-base.en` | Hugging Face id of the Whisper model (ONNX); e.g. `onnx-community/whisper-small.en` is more accurate but about 3 times slower |
| `BILLING_FAKE` | off | `on` sells plans with pretend payments (see Plans and payments). Ignored with a `STRIPE_SECRET_KEY` or `NODE_ENV=production` |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | none | turn on selling plans (see Plans and payments) |
| `PUBLIC_URL` | `http://localhost:PORT` | the site's own address, where players come back to after paying |
| `BILLING_LIVE` | off | must be `on` before a live Stripe key is accepted |

`npm start` and `npm run dev` also read these from `server/.env` (copy `.env.example`; git ignores it).

## Plans and payments

`src/plans.js` holds every plan's limits and price; the app reads them from `GET /api/plans`.

| Plan | Price | Recorded runs | Longest recording | Published games |
|---|---|---|---|---|
| Free | $0 | 1 | 30 s | 1 |
| Plus | $5.99 a month | 3 | 1 min | 5 |
| Pro | $7.99 a month | 6 | 2 min | 15 |
| Max | $9.99 a month, or $100 once | 10 | 3 min | 30 |

Players pay on Stripe's own pages, so card details never reach this server. It stores Stripe's customer id (`billing_customers`) and a copy of what the customer holds (`entitlements`); `players.plan` is the best plan among those, and `players.premium` is 1 on any paid plan. `src/billing.js` has the rules and knows nothing about Stripe; `src/stripe.js` is the Stripe side. On every event it asks Stripe for the customer's current state instead of trusting the event's contents, so repeated or out-of-order events do no harm.

- Every paid plan unlocks all Premium options: the level creators' premium materials, objects and enemy skins, puzzle pictures and Use Images, music tracks, profile looks and the profile picture. The tiers differ only in the limits above.
- Publishing a game with premium things (level materials and objects, a premium or searched picture in a Pictured puzzle, a premium music track, Use Images) needs a paid plan (`src/premium.js`). A game that's already published keeps the ones it has, also when it's published again after the plan ended.
- A subscriber picking another tier goes to Stripe's page that confirms the change, so nobody pays for two subscriptions.
- Buying Max for life cancels a running subscription at once (the rest of that month isn't refunded).
- A cancelled plan lasts until the paid month ends; a failed renewal keeps it while Stripe retries. A full refund or a bank dispute on the one-time purchase takes it back; if you win the dispute, it isn't given back by itself.
- On a smaller plan nothing is deleted: games and runs over the limit stay, but no new ones can be added.

**Without a Stripe account:** `BILLING_FAKE=on` in `server/.env` makes every purchase succeed at once, with no payment page and no money (`src/fakepay.js`; the rest of the code is what Stripe uses). "End your test plan" on the Plans page puts you back on Free. The pretend purchases are taken back the first time the server starts without it.

**Set up the sandbox:**

1. Make a Stripe account and copy the sandbox secret key (`sk_test_...`) into `server/.env`.
2. `npm run billing:setup` (from the repo root) makes the products, prices and customer portal. Run it again after changing a price.
3. Install the Stripe CLI, `stripe login`, then keep `stripe listen --forward-to localhost:3000/api/billing/webhook` running and copy its `whsec_...` into `server/.env`.
4. `npm start`, log in, Get Premium, and pay with card `4242 4242 4242 4242`, any future date and any CVC. Test clocks in the Stripe dashboard skip ahead to renewals.

**Going live:** the same with the live key (`npm run billing:setup -- --live`), a webhook endpoint in the Stripe dashboard for `https://<site>/api/billing/webhook` with the events `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `charge.refunded` and `charge.dispute.created`, then `PUBLIC_URL` and `BILLING_LIVE=on`. Sales tax isn't handled yet.

## Players, guests and accounts

- **Guest:** the browser makes an anonymous id once (localStorage `mgs:player`) and sends it as `X-Player-Id`. A guest can play, create and save. Guests aren't listed on leaderboards or in search, and can't have friends.
- **Account:** made with email + username + password. Signing up turns the calling guest into the account, so everything it made comes along. Logging in returns a session token (valid 30 days) that the browser sends as `Authorization: Bearer <token>`.
  - The username is public: it's shown in search, friend lists and leaderboards. The email is private and never sent to other players.
  - Once a guest id has become an account, it's refused as a guest (`401`, code `not_guest`). The client then makes a new guest id.
- **Passwords:** hashed with scrypt and a random salt (`src/auth.js`). Session tokens are stored hashed (SHA-256).
- **Rate limit:** login and sign-up allow 20 attempts per IP address per 15 minutes.

## API

Every route except `/api/health` and `/api/auth/login` needs either `X-Player-Id` (8 to 64 characters from `A-Z a-z 0-9 _ -`) or `Authorization: Bearer <token>`. Errors come back as `{error, code?, field?}`.

**Accounts**

| Method and path | Body | Result |
|---|---|---|
| `POST /api/auth/register` | `{email, username, password}` | 201 `{token, account}`. Must be called as a guest. Username: 3 to 20 letters, numbers or `_`. Password: at least 8 characters. 409 with `field` if the email or username is taken |
| `POST /api/auth/login` | `{email, password}` | 200 `{token, account}` or 401 |
| `POST /api/auth/logout` | | 204; ends the session |
| `GET /api/plans` | | `{plans, offers, currency, open}`; `open` is false when nothing can be bought |
| `GET /api/billing` | `?refresh=1` asks Stripe first | accounts only: `{plan, lifetime, hasCustomer, subscription: {plan, status, ends, cancelAtEnd} or null}` |
| `POST /api/billing/checkout` | `{offer}`: `plus`, `pro`, `max` or `lifetime` | accounts only: `{url}`, Stripe's page to go to. 409 `already` |
| `POST /api/billing/portal` | | accounts only: `{url}`, Stripe's page to change the card, cancel or see receipts |
| `POST /api/billing/webhook` | | payment events from Stripe (signature checked) |
| `GET /api/me` | | `{playerId, account, limits (the plan), kv, drafts, published, empty}`: everything for the caller, loaded once at startup. `account` is `{username, email, color, premium, strikes, canRecord}`, or `null` for a guest |

**Saved data** (guests and accounts)

| Method and path | Body | Result |
|---|---|---|
| `PUT /api/kv/:key` | `{value}` | 204. Small values: a best score (key = game name or metric key), `runs:<game>`, `last:<game>`, `react:<game>`, `comments:<game>`. A `null` value deletes the key |
| `DELETE /api/kv/:key` | | 204 |
| `GET /api/drafts`, `GET /api/published` | | level records, newest first |
| `PUT /api/drafts/:id`, `PUT /api/published/:id` | level record (`id` must match, and it needs a `level` array) | 204 (a published name with bad words: 400 `bad_name`; taken, as in check-name: 409 `name_taken`; over the plan's games: 403 `plan_limit`; a game with premium things on the free plan: 403 `premium_required`, with `items`). Inserts or replaces it and moves it to the front. Each list keeps at most 30 records. A published record whose `name` has cursing or slurs gets 400 `bad_name` (`src/badwords.js`) |
| `POST /api/check-name` | `{name}` | `{ok}`, and when false a `reason`: `bad_name` (cursing or slurs) or `taken` (a seeded game's name, or another player's published game has it, any case). The creator's name dialog asks this before it enables Publish |
| `GET /api/feed` | | The shared feed: every account's published games (guests' stay private), newest first, at most 150, each record with `by` (the maker's username); not the caller's own. The app adds them to its feed after its own and the seeded games |
| `POST /api/pictures/search` | `{q, from?, shown?}` (`q` 1 to 80 characters) | Premium accounts only (403 `premium_required`). `{pictures: [{id, title, credit, license, source}], next}`: at most 3 web pictures; to load more, send the same `q` with `from`: the answer's `next` (null: no more results) and `shown`: the ids so far, and no picture comes twice; safe-searched and passed by the nudity check (see Picture search). 400 `bad_words` for a search with cursing or slurs, 429 after 20 searches in 10 minutes, 503 `no_search` when it's turned off. Takes a few seconds (about 10 s for the first one after a start, while the model loads) |
| `POST /api/avatar/check` | the photo as the body (`image/jpeg`, `png` or `webp`, up to 6 MB) | Premium accounts only (403 `premium_required`). Made a 320 x 320 JPEG and checked by the nudity check like searched pictures: `{ok: true, id}` (kept as pending for an hour) or `{ok: false, reason}` (`nudity`, `suggestive`, `unreadable`; not kept). 429 after 20 in 10 minutes, 503 `avatars_off` when moderation is off |
| `POST /api/avatar` | `{id}` | Premium accounts only. Your pending photo that passed the check becomes your profile picture (the old one is deleted): `{avatar}`. 400 `not_checked` for any other id |
| `DELETE /api/avatar` | | Removes your profile picture. 204 |
| `GET /api/avatars/:id` | | A published profile picture, for anyone (no player id). Accounts, profiles, friends and search results carry `avatar` (an id, or null; null while the player has no Premium) |
| `GET /api/pictures/:id` | | the picture, a 960 x 720 JPEG. Needs no player id (an `<img>` can't send one; puzzles that use it are played by others); ids are random. 404 for unknown ids |
| `DELETE /api/pictures/:id` | `?draft=<id>` (optional) | accounts only. Deletes a searched picture now: only the player who searched it (403 `not_owner`), and only while no saved record uses it apart from the named draft of the caller's (409 `in_use`, the message says whether a published game or another puzzle has it). `{ok: true}`; 404 `not_found` when it's already gone. Premium isn't needed |
| `DELETE /api/drafts/:id`, `DELETE /api/published/:id` | | 204, or 404 |
| `POST /api/import` | `{kv, drafts, published}` | 200, or 409 if the player already has data. A one-time move of a browser's old localStorage data |

**Leaderboards**

| Method and path | Body | Result |
|---|---|---|
| `POST /api/scores` | `{scores: [{board, value, lower}]}` | `{improved, rejected: [{board, value, reason}]}`. Keeps only better scores. Implausible scores are left out one by one (see below). Built-in games have a fixed direction; for other boards the first score fixes it (`lower: true` means lower is better) |
| `GET /api/leaderboard/:board?limit=10&scope=friends` | | `{board, lower, top: [{rank, username, color, value, you, friend}], you: {value, rank} or null}`. Accounts only; tied scores share a rank. For a guest, `you` is where they would place. `scope=friends` (accounts only) limits it to you and your friends |
| `POST /api/leaderboards` | `{boards: [names], limit}` | the same for up to 200 boards at once, as an array in the same order |

**Players and friends** (accounts only, otherwise 403 with code `login_required`)

| Method and path | Result |
|---|---|
| `GET /api/players?q=text` | up to 20 accounts whose username contains `text` (at least 2 characters), prefix matches first: `[{username, color, lastSeen, look, premium, relation}]`. `look` is their profile card background and badge ids (or null). `relation` is `none`, `pending-out`, `pending-in` or `friends`. |
| `GET /api/friends` | `{friends: [{username, color, lastSeen, look, premium, scores: {board: value}}], incoming: [...], outgoing: [...]}` |
| `GET /api/players/:username` | `{username, color, lastSeen, relation, look: {bg, badge} or null, premium, stats: {gamesTried, totalRuns, top5, firsts}, runs: {game: n}, scores: {board: {value, rank, lower}}, published: [level records], recordings: [{id, game, score, duration, created, size, visibility}]}` (private recordings only when it's your own profile). Only for that player's friends and themselves (`403 not_friends` otherwise). Drafts are never included |
| `POST /api/friends/:username` | `{relation}`. Sends a request; if they had already asked you, it accepts theirs instead |
| `POST /api/friends/:username/accept` | `{relation: 'friends'}`, or 404 if there's no request |
| `DELETE /api/friends/:username` | 204: declines a request, cancels your own, or unfriends |

**Challenges** (accounts only). A player challenges a friend to beat a score on one feed game. The app sends one from the feed's end card after a run with a score (a failed platformer or maze run has none), and lists them in the Challenges tab on the profile. A challenge lasts 48 hours from when it was sent (`CHALLENGE_MS` in `db.js`): if it hasn't been sent back by then it's removed for both players, beaten or not. Sending it back starts a new one with its own 48 hours.

| Method and path | Result |
|---|---|
| `GET /api/challenges` | `{incoming: [...], outgoing: [...]}`, newest first. Each is `{id, game, board, lower, score, status, best, tries, created, played, left}` plus `from` (incoming) or `to` (outgoing) as a player (`{username, color, lastSeen, look, premium, avatar}`). `left` is the time it has left in ms. `status` is `open` or `beaten`; `best` and `tries` are the challenged player's. An incoming challenge on a game that isn't seeded also has `rec` (the published record) and `by` (its maker), so the app can play it when it isn't in that player's feed |
| `POST /api/challenges` | body `{to, game, board, lower, score, reply?}`: `board` is the game's name (a time) or `<name>\|score`, `score` the number to beat. `201 {id}`. Friends only (`403 not_friends`). A newer challenge to the same friend on the same board replaces the older one; `reply` (the id of a challenge you got) removes that one, for sending it back (`410 challenge_over` when it has run out or was taken back). A player keeps their newest 50 incoming |
| `POST /api/challenges/:id/try` | body `{score}`, the challenged player's finished try: `{beaten, best}`. Keeps their best, and marks it `beaten` once a try beats the score. 404 if it isn't a challenge to you |
| `DELETE /api/challenges/:id` | 204: the sender takes it back or the challenged player drops it; 404 otherwise |

**Recorded runs.** A video of the player playing a game, filmed in the browser (camera bubble plus game, or camera only), as long and as many as the player's plan allows (see Plans and payments). Each has a `visibility`: `private` (only its owner), `friends` (the owner's friends too) or `public` (anyone, guests included). Recording, listing your own and changing them need an account; the feed and public videos don't.

| Method and path | Result |
|---|---|
| `GET /api/recordings` | your own: `{recordings: [{id, game, score, duration, created, size, visibility, status, reason}], limit, strikes, maxStrikes, canRecord}`, newest first. `status` is `pending`, `review`, `approved` or `rejected` (see Moderation); rejected ones stay listed (without their video) and don't count towards the limit |
| `GET /api/recordings/feed?before=&limit=` | the Watch runs feed: other players' recordings you may watch (public ones, and your friends' `friends` ones; guests get public only), newest first, at most 20 (default 10). Each has `by: {username, color, lastSeen, look, premium, friend}`. For the next page pass the last one's `created` as `before` |
| `POST /api/recordings?game=&score=&duration=[&replace=id]` | the body is the video itself, `Content-Type: video/webm` or `video/mp4` (checked against the file's first bytes), at most 20 MB on Free, and 0.5 MB per allowed second on the paid plans. `game` (up to 60 characters) and `score` (display text, up to 40) lose any markup characters; `duration` is in seconds, at most the plan's length (as reported by the browser; a video that turns out longer is rejected as `too_long` when it's checked, without a strike). `visibility` is `private`, `friends` (the default) or `public`. `201 {recording, recordings, limit, strikes, maxStrikes, canRecord}`; the new recording is `pending` until the check has run. `403 recording_banned` once the account has 3 strikes. At the limit: `409` with code `limit`, plus `limit` and your `recordings`, unless `replace` names one of yours, which is deleted in the same step (`404 no_such_recording` if it isn't yours or is gone) |
| `GET /api/recordings/:id/video` | the video file (range requests work): for its owner (unless rejected), and, once approved, for their friends unless it's private and for anyone if it's public; 404 otherwise |
| `POST /api/recordings/:id/report` | body `{reason}`: `nudity`, `violence`, `hate` or `other`. Accounts only, not your own run. 204; reporting the same run twice counts once. At 3 reports the run is hidden (status `review`, reason `reported`) until someone approves it with the review script |
| `PUT /api/recordings/:id` | body `{visibility}`: change who can watch one of yours. 204, or 404 if it isn't yours |
| `DELETE /api/recordings/:id` | 204, or 404 if it isn't yours |

## Database

`src/db.js` creates `DATA_DIR/mgs.db` (WAL mode, foreign keys on) with these tables:

| Table | Holds |
|---|---|
| `players` | every player: `kind` guest/user, email, username, password hash, avatar colour, created, last seen |
| `sessions` | login sessions (hashed token, expiry) |
| `kv` | small saved values, one row per key |
| `records` | drafts and published levels (JSON), ordered by `seq` |
| `boards` | each leaderboard and its direction |
| `scores` | the best score per player per board |
| `friendships` | requester, addressee, `pending` or `accepted` |
| `recordings` | recorded runs: owner, game, score text, duration, file type and size, visibility (`private`, `friends`, `public`), moderation `status`, `reason`, `mod_score` and `mod_heard` (the speech check's transcript, only for runs it held or rejected). The videos themselves are files in `DATA_DIR/videos/<id>.webm` (or `.mp4`), not in the database; deleting a recording or a player deletes the files |
| `reports` | one row per player per reported recording, with the reason |
| `challenges` | a friend challenged to beat a score: sender, receiver, game, board, direction, score, `open` / `beaten`, the receiver's best try and number of tries |

`players` also has `strikes` (recordings rejected by moderation) and `rec_banned` (set at 3 strikes; the account can't record any more).

## Moderation

Every recorded run is checked for nudity and bad language on this server before anyone else can see it (`src/moderation.js`). Nothing is sent to an outside service. (The Whisper model is downloaded once from Hugging Face into `DATA_DIR/models`; no player data goes with it.)

- **How:** ffmpeg (`ffmpeg-static`) takes one frame per second (at most 40), and the open-source NSFWJS model (`nsfwjs`, MobileNetV2, on TensorFlow.js with the WebAssembly backend) scores each one. The model loads once at startup, in about 5 seconds ("moderation: ready" in the console); a 30 s run takes about 2 seconds to check. Runs are checked one at a time in the order they arrive. Pending ones left by a restart are checked when the server starts again. If the check itself fails, it's retried a minute later.
- **Outcome:** a frame's score is Porn + Hentai. Any frame at `MOD_REJECT` (0.6) or more, or 2 frames scored 0.85 or more as "Sexy", rejects the run: its video file is deleted and the owner gets a strike. A score at `MOD_REVIEW` (0.3) or more holds it as `review` (only the owner sees it). Below that it's `approved`. A file ffmpeg can't read is rejected without a strike.
- **Speech:** if the run wasn't already rejected for nudity, ffmpeg takes its sound (16 kHz mono, at most 60 s) and Whisper (`@huggingface/transformers`, `whisper-base.en` 8-bit on ONNX Runtime, about 80 MB, loads in about 3 s) writes down what was said; `src/badwords.js` (the same check as level names) counts cursing and slurs. `MOD_LANG_REJECT` (2) or more rejects it with a strike (reason `language`); one holds it as `review`, since Whisper can mishear game noise. Runs with no sound track or near silence skip this. A 30 s run takes about 1 to 3 s. For held and rejected runs the transcript is kept in `recordings.mod_heard` (only for reviewers; never sent to players) and printed in the server log.
- **Strikes:** 3 rejections set `players.rec_banned`. The account (`GET /api/me` gives `strikes` and `canRecord`) can't upload recordings any more (`403 recording_banned`), and the app says why when Recorded play is tapped.
- **Reports:** players can report a run from Watch runs or from a friend's profile. 3 reports hide it for review.
- **Review script:** `npm run server:review` lists runs held for review and players with strikes. `-- --approve <id>` publishes a held run, `-- --reject <id>` rejects it (with a strike), `-- --unban <username>` clears a player's strikes. It works while the server is running.
- **Limits:** the models catch nudity and spoken English bad words, not violence, other languages or other harm, and it makes mistakes both ways; reports and the review script cover the rest. Tune it with `MOD_REJECT` / `MOD_REVIEW` / `MOD_LANG_REJECT`.
- **Size:** these packages add about 700 MB to `node_modules` (TensorFlow.js about 290 MB, ONNX Runtime for Whisper about 290 MB, ffmpeg 80 MB, the NSFW model 40 MB), plus the Whisper model, about 76 MB in `DATA_DIR/models`. With `MODERATION=off` they aren't loaded and runs are approved at once; `MOD_AUDIO=off` leaves out Whisper only.

## Picture search

Premium players can search the web for a picture to break apart in a Pictured puzzle (`src/pictures.js`, `POST /api/pictures/search`).

- **Search:** [Openverse](https://openverse.org) (`api.openverse.org`, no API key), an index of openly licensed pictures from Flickr, Wikimedia Commons and others. It's asked for public domain pictures only (`license=cc0,pdm`: CC0 and the Public Domain Mark), and any other license in its answer is dropped, so puzzles never use a copyrighted picture (Creative Commons licenses like CC BY keep the copyright; NC and ND ones also forbid commercial use or changes, and a puzzle changes the picture). The licenses are as Openverse's sources report them, so a mislabelled picture can't be ruled out completely; players can report a run, and a picture can be deleted from `DATA_DIR/pictures`. It's also asked with `mature=false`, its safe search, and results its sources mark as sensitive or that are under 400 x 300 px are skipped. The search words are checked for cursing and slurs first (`src/badwords.js`). A search Openverse hasn't seen lately can take it about 9 s (20 s limit). Openverse limits anonymous use (a few hundred searches a day); for more, register an Openverse API client and add its token to the request in `openverse()`.
- **Checking:** up to 12 results are downloaded, 4 at a time (http and https only, public addresses only, so a result can't point the server at itself or the local network; at most 12 MB and 10 s each, 3 redirects). ffmpeg makes each a 960 x 720 JPEG (scaled to cover, centre cropped), and the same NSFWJS model as recorded runs scores it, more strictly than a video: Porn + Hentai at `MOD_REVIEW` (0.3) or more, or Sexy at 0.4 or more, and it's not used. The first 3 that pass (in Openverse's order) are kept in `DATA_DIR/pictures/<id>.jpg` with `<id>.json` (who searched, the words, title, author, license, source page) and returned. The model errs on the cautious side: some ordinary photos (animals with skin-coloured fur, for example) are refused.
- **Credit:** the app shows each picture's author and license, and a puzzle saves them (`picBy`) for its feed card.
- **Cleanup:** once an hour, kept pictures more than a day old that no saved draft or published record uses are deleted.

If the old JSON-file storage (`DATA_DIR/players/*.json`) exists, it's imported once at startup and the folder is renamed to `players.migrated`. All database access goes through `createDb()`, so moving to Postgres later means writing another module with the same methods.

**Backups:** copy `mgs.db` while the server is stopped, or use SQLite's `.backup` command while it runs. Copy the `videos` and `pictures` folders with it.

## Before deploying publicly

- **Page:** `dist-server/` isn't in git: run `npm run build:server` as part of the deploy. Keep the folder between deploys if you can: it holds the previous builds' files for a week, for players who still have the page open. Without it, their page needs a reload to load games it hasn't used yet.
- **Email:** there's no email verification and no password reset yet; both need an email-sending service.
- **Cheating:** scores only get plausibility checks (`src/scores.js`). Every board belongs to a published game (the built-in minigames were removed): a bare name is a time, 0.1 s to 1 hour, lower is better (levels, Pictured, Match); `<name>|score` is a whole number, higher is better (level points, Stack floors, Target hits). A level's points can't exceed what the level gives (1000 for finishing plus every collectable) when the player submitting owns it, and 2,001,000 otherwise. Rejected scores are logged in the server console. These checks stop impossible values, not a careful cheater: the game runs in the browser, so real validation would mean replaying runs on the server.
- **CORS:** set `CORS_ORIGIN` to the site's real origin.
- **HTTPS:** serve over HTTPS, or tokens and passwords cross the network in plain text.
- **Storage:** put `DATA_DIR` on a persistent volume and back it up. Many hosts wipe local disk when they redeploy. Videos are the bulk of it (a 30 s recording is about 3 to 6 MB); for many players, move `DATA_DIR/videos` to object storage (S3, R2) by changing the recording methods in `db.js` and the video route.
- **Camera:** every response carries `Permissions-Policy: camera=(self), microphone=(self), autoplay=(self), fullscreen=(self)`, so recording is allowed on this site. If a proxy or host in front adds its own `Permissions-Policy`, it must allow `camera` and `microphone` too (a header that leaves them out of an allow-list, or sets `microphone=()`, turns the mic off). Browsers only allow the camera on HTTPS pages and `localhost`. A phone opening `http://<your PC's IP>:3000` can play but not record; the Cloudflare tunnel is HTTPS, so recording works there.
- **Rate limits:** the login limiter is in memory, per process. Behind a proxy, set Express's `trust proxy` to match it so the client IP is right.
- **Shared feed:** published games are still per player. A shared feed of everyone's levels would need a new route, for example `GET /api/feed`.
