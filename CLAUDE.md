# Minigame Shorts - project plan and handover

A web app: a TikTok-style swipe feed of tiny minigames, a profile/home page, and in-browser game creators (a Phaser level creator for platformers and mazes). Player data (scores, likes, comments, drafts, published games) is stored by a small Node server in `server/` in a SQLite database, through a JSON API (since 2026-12-08). The server also handles accounts (email + password, public username), live leaderboards, player search and friends. When no server is reachable (the Claude artifact, or the file opened on its own), the app falls back to the browser's localStorage, as it did before.

The source lives in `src/` as ES modules and webpack builds it into ONE self-contained file, `dist/index.html` (CSS, JS and Phaser inlined, about 1.2 MB minified). That file is what gets published (the Claude artifact "Minigame Shorts", private) or opened directly.

- `index.html` in the root is the last single-file version from before the webpack split (2026-12-07). It is kept only for reference/comparison; do not edit it. `src/` was generated from it mechanically and behaves the same (verified headless: same text on every screen, creators, drafts, published games).
- `minigame-shorts.html`, if present, is an older emailed copy; do not edit it.

## How to work on it

- **Build:** `npm install` once, then `npm run build` (minified, for publishing; also opens the result in the default browser via `scripts/open-dist.js`; `npm run build:only` skips that) or `npm run build:dev` (readable, for debugging) or `npm run watch`. Output: `dist/index.html`. Open it directly (file://); there is no dev server.
- **Webpack setup** (`webpack.config.js`): entry `src/js/main.js`, template `src/index.html` (markup only), `src/styles.css` imported from `main.js`. A small `InlineAssetsPlugin` in the config inlines the JS and CSS into the HTML and deletes the separate files.
- **Phaser is bundled** (since 2026-12-07; before that it came from cdnjs). npm dependency `phaser`, pinned to exactly 3.55.0 (full build, includes Matter physics). `creator/phaser.js` imports the prebuilt `phaser/dist/phaser.min.js` (webpack `noParse`), and `loadPhaser()` assigns it to `window.Phaser`, which the scene code and `published.js` use as a global. `loadPhaser()` still returns a promise so callers did not change. The app now needs no network at all; the cost is file size (about 1.2 MB, Phaser is about 1 MB of it). `scripts/ascii-loader.js` escapes the few non-ASCII characters in phaser.min.js (all inside strings) so even the unminified dev build passes the ASCII check.
- **Sizes follow the screen shape** (`src/styles.css`, top of the home section): media queries on aspect ratio set CSS variables on `:root`. The home start buttons use `--sb-*`. The creator's toolbar, menus and dialogs write every size as `calc(Npx*var(--cz))`: 1 on wide screens, .85 portrait, .75 tall phones, .72 short landscape. Write new creator CSS the same way. Text fields stay at 16px or more, or phones zoom in on focus.
- **Keep the output ASCII-only.** Raw Unicode showed up as "?" when the file was opened from an email attachment. Write non-ASCII characters in JS as `\uXXXX` escapes (for example the menu arrow is `\u203a`). Terser is set to `ascii_only`, and the build fails if `dist/index.html` contains any non-ASCII byte.
- **Shared mutable state:** ES module imports are read-only, so top-level variables that more than one module assigns live on one object, `shared` (from `src/js/state.js`): for example `shared.view`, `shared.curDraft`, `shared.curPub`, `shared.scrollMode`, `shared.pscene`, `shared.editState`, `shared.cur`, `shared.idx`, and the toolbar's dialog elements (`shared.winEl`, `shared.cmenuEl`, ...). Variables only assigned inside their own module stay plain `let` exports (live bindings). If you make a module assign another module's variable, move that variable to `shared`.
- **Module load order:** modules form import cycles, which is fine as long as module top-level code only reads other modules' values inside functions. The only top-level cross-module reads are `games/index.js` (reads the game objects) and `main.js` (boots the app, runs last). Keep new top-level code free of cross-module reads, or a TDZ "Cannot access X before initialization" error appears at load.
- **Server** (`server/`, its own package, Express 5): `npm start` builds the page and serves page and API at http://localhost:3000. `npm run server`, `npm run server:dev` (restarts on change) and `npm run server:test` (node:test API tests) also exist. `npm run server:seed` fills the database with 20 fake players for testing search, friends and leaderboards (`-- --with <username>` connects them to your account, `-- --reset` removes them; they log in as `<name>@seed.mgs.test` / `password123`; script `server/scripts/seed.js`). The root `npm install` also installs the server's packages (postinstall). Code: `src/app.js` (routes, CORS, caller identity: Bearer token for accounts, `X-Player-Id` for guests), `src/db.js` (SQLite via built-in `node:sqlite`, file `server/data/mgs.db`, which git ignores; tables players, sessions, kv, records, boards, scores, friendships; imports the older JSON files once), `src/auth.js` (scrypt password hashing, login rate limiter), `src/scores.js` (score plausibility checks), `src/index.js` (env config). Needs Node 22.13+. API reference and a deploy checklist: `server/README.md`.
- **Test in a real browser:** build, then open `dist/index.html`. Headless testing works with puppeteer-core and Chrome (`C:/Program Files/Google/Chrome/Application/chrome.exe`; headless reports no hover, so touch code paths run). The app has no global debug hook any more. To get the creator's Phaser.Game, wrap the constructor before the page loads: `page.evaluateOnNewDocument(() => { let P; Object.defineProperty(window, 'Phaser', { configurable: true, get() { return P; }, set(v) { const G = v.Game; v.Game = class extends G { constructor(c) { super(c); window.__g = this; } }; P = v; } }); })`. Then `__g.scene.scenes[0].api` is the scene API (see below). Note that `page.goto` to the same file with only a different hash does not reload, so the in-memory `store` cache keeps old data; call `page.reload()` after writing localStorage. With a server running, seed data through the API (`X-Player-Id` = the page's `localStorage['mgs:player']`) instead of through localStorage, and wait for startup to finish (`initStore` is async) before touching storage.

## Source layout (`src/js/`)

| File | Contents |
|---|---|
| `main.js` | `fromHash` hash router, `hashchange` listener, boot (`syncPubGames`, first `show`) |
| `state.js` | `shared` object for cross-module mutable state |
| `util.js` | `rnd`, `shuffle` |
| `games/*.js` | `canvasSetup` (`canvas.js`), one file per built-in game, `index.js` (sample leaderboards and `GAMES`) |
| `store.js` | player data layer: `initStore` (startup: server or local mode), `store.get/set` (key/value), `records('drafts'|'published')`, write queue, guest id and login token, `getAccount`, `signUp/logIn/logOut` (each reloads the page), `submitScore`, `api()` |
| `social.js` | server leaderboards (`fetchBoard`/`cachedBoard`, 30 s cache), `backfillScores` (uploads existing bests once per load), player search and friend calls |
| `account.js` | `openAccount('login'|'signup')`: the log in / sign up dialog |
| `feed.js` | feed: `addSlide`, `go`, `activate`, desktop arrows, keys, wheel |
| `home/helpers.js` | home helpers: `view`, scores, tiles, sample friends, `toast`, `section` |
| `storage.js` | `okRec`, `getDrafts/saveDraft/deleteDraft`, `getPubs/savePub/deletePub` |
| `published.js` | `pubDef`, `syncPubGames` |
| `home/page.js` | `curPub`, `curDraft`, `draftThumb`, `pubTile`, `draftTile`, `renderHome` |
| `view.js` | `teardownFeed`, `buildFeed`, `show` |
| `picker.js` | create pickers: `KINDS`, `PUZZLES`, `TILE_TYPES`, `DIRS`, `STARTS`, `render*`, `MODES` |
| `creator/phaser.js` | `loadPhaser`, `startCreate`, `stopCreate` |
| `creator/data.js` | data tables (`SKINS`, `ADDABLE`, `ENEMIES`, `COLLECTS`, `BALLS`, `LIQUIDS`, `MATS`, `SIZES`...), art helpers, previews |
| `creator/toolbar.js` | menus, dialogs, `buildToolbar` |
| `creator/scene.js` | `createScene` (the shared platformer/maze scene) |
| `creator/update.js` | `updateScene` |

The function and data names below are unchanged; search for them across `src/js/`.

## App structure (function and data names to search for)

- **Feed:** `GAMES` (built-in minigames), `addSlide`, `buildFeed`, `go`, `canvasSetup`. Each game has `make(ctx)` and uses `ctx.setScore`, `ctx.setInfo`, `ctx.finish`, with `onTick/onWin/onLose` callbacks.
- **Home/profile:** `renderHome`, `section`, `pubTile`, `draftTile`, `draftThumb(dr)` (SVG thumbnails; maze-aware).
- **Navigation:** `show(view, def, silent, draftId, pubId, blank, scroll)` and the hash router `fromHash()` / `hashchange`. Views and hashes: `#play` (feed), `#home`, `#create` (type picker), `#create-puzzle`, `#create-tiles`, `#create-platformer` (scroll direction), `#create-static` and `#create-maze` (template/blank), `#setup-<dir>`, `#build-<mode>[-blank]`. Picker screens (create, puzzle, tiles, platformer directions, template, setup) get a back arrow automatically inside `show()`.
- **Picker data:** `KINDS` (Platformer, Puzzle...), `PUZZLES` (Maze, Tiles, Match), `TILE_TYPES` (Sliding, Count), `DIRS`, `STARTS`. `renderPicker`, `renderPuzzles`, `renderTiles`, `renderDirections`, `renderTemplates(mode)`, `renderSetup`.
- **Accounts and social (server mode only):** a guest (anonymous `mgs:player` id) can play and create; signing up turns that guest into an account and keeps its data (the client then makes a fresh guest id for after logging out); logging in elsewhere uses the token (`mgs:token`). The profile page (`home/page.js`) shows Log in / Sign up or Log out, real friends (search, requests with Accept / Decline, Remove with a second tap, online = seen in the last 3 minutes) and "Games friends have played" from friends' scores. Feed leaderboards (`addSlide` in `feed.js`) show the server's top 5 (accounts only; friends highlighted) plus the viewer's own row; new bests go to `submitScore`. Without a server the sample friends and sample leaderboards stay, exactly as before.
- **Storage:** `store.js`. Server mode: `GET /api/me` at startup loads everything into memory, so reads stay synchronous. Writes update memory, then go to the server through an ordered queue that retries every 4 s while the server is down ("Can't reach the server" toast); several unsent writes to the same resource collapse into the latest one. The first time a server sees an empty player, the browser's old `mgs:*` localStorage data is imported (`POST /api/import`). Local mode (no server answered `/api/health` within 1.5 s): localStorage keys `mgs:<key>`, `mgs:drafts` and `mgs:published`, as before. Changes made in local mode are not synced to the server later. The only thing kept in localStorage in server mode is the anonymous player id, `mgs:player`. API address: `MGS_API=https://host/api npm run build` bakes one in; otherwise http(s) pages use `/api` on their own host and file:// pages use `http://localhost:3000/api`. `main.js` waits for `initStore()` before the first render. `getDrafts/saveDraft/getPubs/savePub`; `okRec` filters out old-format records (the earlier grid-based maze build left records with `kind:'maze'` and no `level`, which crashed the app until filtered).
- **Level record:** `{id, mode, scroll, W, H, updated, name, player:{fx,fy,skin,jump,speed}, level:[{kind, fx, fy, w, h, ang, tex, plain, stat, ctype, pts, btype, flip, type, skin, axis, ...}]}`. `mode` is a scroll direction, `'static'`, or `'maze'`. Maze records use a fixed 720 x 720 world.
- **Published games in the feed:** `pubDef(rec)` builds a feed game that creates its own `Phaser.Game` (FIT scale at rec.W x rec.H; gravity 0 for mazes). `syncPubGames()` adds them.
- **Creator:** `startCreate()` / `stopCreate()` open the Phaser editor. `buildToolbar(hint, playHint)` builds the toolbar, add menu (`ADDABLE` categories, `openSub`, `openMats`, `openCollectTypes`, ...), right-click object menu (Style / Properties / Duplicate / Delete) and the publish/verify/name/win dialogs. `createScene()` and `updateScene()` are the Phaser scene.
- **createScene model:** each object is `{kind, x, y, w, h, ang, tex, stat, flip, ctype, pts, btype, type/skin, axis, spr, body, grass, wave}`. Kinds: `floor`, `wall`, `triangle` (slope), `spring`, `collectable`, `finish`, `enemy`, `liquid`, `ball`. Collision categories `CAT = {S:1, P:2, E:4, G:8, D:16}`. Helpers: `makeObj`, `mkBody`, `mkSpr`, `place`, `clampObj`, `gsnap` (maze grid snap), `cellC`, `snap()/save()`. Scene `api`: `props`, `setProp`, `restyle`, `addObject`, `duplicateSelected`, `removeSelected`, `screenRect`, `check`, `snapshot`, `restart`, `freeze`, `setVerify`, `setEditing`, `setTool`.
- **Data tables:** `COLLECTS` (coin, star, gem; ruby, crown locked, 100 points default), `BALLS` (soccer, basketball, baseball; bowling, tennis locked), `LIQUIDS`/`LQ` (water, slime; oil locked), `MATS` (materials per kind), `SIZES` and `MAZE_SIZES`, `SKINS`, `ENEMY_SKINS`, `ENEMIES`, `MAZE_ENEMIES`.

## Maze mode (TD = true inside createScene)

Maze reuses the platformer creator, seen from above:
- Gravity 0, fixed 720 x 720 world, scale FIT. The arena is a 640 x 640 square at (40, 40): 16 x 16 cells of 40 px, gold border. Scrolling is off.
- **Everything snaps to the 40 px grid** (`gsnap`, called on drag, nudge, add, scale and property edits, not on rotation). Sizes are in cells: Small 1x1, Medium 2x2, Large 3x3. Scale tool and Properties Scale x / Scale y work in whole cells (integers, 1 to 16). Properties show Column / Row (counted from 1) instead of x / y; no Static or Rotation fields. Rotation goes in 45 degree steps and never moves the object. Platformer Properties also have Scale x / Scale y but accept decimals (relative to the default size).
- **Add menu:** Geometry (Walls only), Liquids, Objectives (Collectable, Finish tile), Enemies (Spikes, Patrol left-right, Patrol up-down). No floors, slopes or interactables.
- **Player movement is grid based** (`updateScene` topdown branch): arrow keys or WASD, or hold a finger/mouse in a direction. One cell per step, steps chain while a key is held, blocked by solids (`s.cellFree`). Step time scales with sand and slime slowdown.
- **Liquids:** drawn above the floor and below the player; top-down art (ripple rings for water, bubbles for slime). Water sinks the player into the tile's centre and loses; slime only slows.
- **Finish** is a 1 x 1 checkerboard tile (`finish_tile` texture). A maze must have one to be published (`api.check`). Patrol enemies turn at walls (`tickEnemies` topdown branch). Default template is a snake maze (`mazeLevel()`), blank is an empty arena.

## What is done

- Feed with six built-in minigames, home/profile page, create flow for platformers (scroll directions, template/blank) and mazes, publishing with a verify-by-playing step, drafts, thumbnails and tiles.
- Platformer: Matter physics with rotation, slopes both directions (flip), springs, balls, liquids (water, slime, oil locked) with ripples and floating, collectable types with per-type HUD counters and point values, enemies with skins, wall materials and skins with premium ones locked, Select / Rotate / Scale tools, Duplicate in the right-click menu, jump height +20%.
- Maze creator and player as described above, including template/blank screen and maze-style card art.
- Picker flow: Create -> Puzzle (Maze, Tiles, Match) -> Tiles (Sliding, Count). Maze is fully working. Tiles, Sliding, Count and Match are placeholder cards marked "Coming soon".

## Next steps / ideas

1. **Tiles builders.** Sliding tiles and Count creators plus their feed games (follow how Maze plugs in: a creator view, a `mode`/`kind` on the record, `draftThumb`, `pubTile/draftTile`, `pubDef`, hash routing, `stopCreate`). Then Match.
2. Maze polish: timer/score display in play, more template mazes, maybe move counter.
3. Real premium unlocks (currently premium items just show a lock).
4. Backend: `server/` with SQLite, accounts, leaderboards, search and friends (2026-12-08). Still to do: email verification and password reset (need an email service), stronger score checks (only plausibility checks so far, `server/src/scores.js`; built-in game names are board keys, so a published level named like a built-in game gets that game's rules), comments and likes shared between players (still per player), friends' created games, a shared feed of everyone's published games (`GET /api/feed`), shareable links, and a persistent volume or managed database for deployment (see `server/README.md`).
5. Done 2026-12-07: moved to a multi-file webpack project (see above). Next refactor candidate: `creator/scene.js` (`createScene`, about 770 lines) could be split further.

## Known gotchas

- Old drafts/published records from earlier builds can be incompatible; `okRec` drops unusable ones silently.
- Maze objects added from the menu land near the middle of the arena and can overlap until dragged.
- Diagonal (45 degree) maze objects keep their position as-is, so they may sit between grid lines.
- Sideways auto-scroll (`s.autoStep` in `creator/scene.js`): the screen moves at a fixed 175 px/s in real time, tracked in `s.vcam`, which keeps going past the level's end so the character can run to the finish. The character is held at its place on screen (`s.off`) by setting its sideways speed each frame, so jumps and landings are vertical only. Only a wall (`s.side`) or a sideways spring changes `s.off`. Don't set the character's x speed for these levels in `updateScene`.
- Platformer and maze share `createScene`, so every change needs a quick test in both modes (`TD` flag).
- Phaser decides at boot whether to listen for touch. Both `Phaser.Game` configs (`creator/phaser.js`, `published.js`) set `input: { touch: true }`, so touch dragging also works when DevTools device mode is switched on after the page loaded, and on touch laptops. Other touch-vs-mouse choices are still made once at load (`TOUCH` in `toolbar.js`: hint texts and hover-opened submenus; `touch` in `startCreate`: play hints), so reload after toggling device mode to test touch fully. Puppeteer's `page.emulate` with a phone reloads the page; to mimic toggling device mode without a reload, use CDP `Emulation.setDeviceMetricsOverride` + `Emulation.setTouchEmulationEnabled` and `Input.dispatchTouchEvent`.
- The preview artifact is hosted by Claude; when working locally run `npm run build` and open `dist/index.html` in a browser. Publish `dist/index.html`, never the root `index.html` (old snapshot) or `src/index.html` (template without CSS/JS).
