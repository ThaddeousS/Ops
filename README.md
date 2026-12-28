# Minigame Shorts

A TikTok-style swipe feed of tiny minigames, a profile page, and in-browser level creators (platformers and mazes). The page builds into one self-contained file, `dist/index.html`. A small Node server in `server/` stores player data (accounts, saved games, leaderboards, friends) in SQLite and serves the page.

Without a server the page still works on its own. It saves to the browser's localStorage and shows sample friends and leaderboards.

More detail:
- [CLAUDE.md](CLAUDE.md): how the code is organised and the conventions to follow.
- [server/README.md](server/README.md): the API reference and a deploy checklist.

## Requirements

- **Node.js 22.13 or later.** The server uses the built-in `node:sqlite`.
- **npm**, which comes with Node.
- **Chrome** or another modern browser, for testing.
- **cloudflared**, only if you want to share your local server over the internet (see [Share it over the internet](#share-it-over-the-internet-cloudflare-tunnel)).

## Setup

```
npm install
```

This installs the build tools and Phaser, then the server's packages (a `postinstall` step runs `npm install` in `server/`).

## npm commands

Run these from the repo root.

### Build the page

| Command | What it does |
|---|---|
| `npm run build` | Production build (minified) into `dist/index.html`, then opens it in your default browser. |
| `npm run build:only` | The same build without opening the browser. Use this before restarting the server or publishing. |
| `npm run build:dev` | Readable, unminified build, for debugging in the browser's DevTools. |
| `npm run watch` | Development build that rebuilds whenever a file in `src/` changes. Reload the page to see changes. |

The build fails if `dist/index.html` contains any non-ASCII character. Write characters like `\u2019` as escapes in the source (see CLAUDE.md).

`dist/index.html` can be opened directly as a file. It then looks for a server at `http://localhost:3000`, and falls back to localStorage if none answers.

### Run the server

| Command | What it does |
|---|---|
| `npm start` | Starts the server with the page as it was last built. App and API are at http://localhost:3000. |
| `npm start -- --build_server` | Builds the server's page (`dist-server/`) first, then starts the server. Use it the first time and after changing anything in `src/`. |
| `npm run server` | Starts the server without rebuilding the page. |
| `npm run server:dev` | Starts the server and restarts it whenever a file in `server/` changes. |

**When to restart:**
- **After changing server code** (`server/`): restart the server, or use `server:dev`, which restarts on its own.
- **After changing page code** (`src/`): run `npm run build:only` and reload the browser. The server picks up the new `dist/index.html` without a restart.

If a server is already running on the port, a second start prints "already running" and exits.

### Test data

| Command | What it does |
|---|---|
| `npm run server:seed` | Adds 20 fake players with scores, play history, friendships, profile looks (a few have Premium and use premium looks) and recorded runs (short sample clips, some public, some friends-only, a few private), so search, friends, leaderboards, profiles and Watch runs have something to show. Running it again also gives looks to fake players from an earlier seed. |
| `npm run server:seed -- --with <username>` | Also connects the fake players to your account: three become your friends and three send you friend requests. Sign up in the app first. |
| `npm run server:samples` | Remakes the sample recorded-run clips the seed uses (`server/scripts/sample-runs`), recording them in headless Chrome. Needs Chrome installed (set `CHROME_PATH` if it isn't found). Only needed to change the clips. |
| `npm run server:review` | Lists recorded runs held for review and players with moderation strikes. Add `-- --approve <id>`, `-- --reject <id>` or `-- --unban <username>`. See server/README.md, Moderation. |
| `npm run server:seed -- --reset` | Removes all fake players and the test account, with their scores and friendships. |

To log in as a fake player, use `<name in lower case>@seed.mgs.test` with the password `password123`, for example `novafox@seed.mgs.test`. The seed also makes a **Premium test account**: `test@gmail.com` / `12345678` (username PremiumTester), already friends with NovaFox, Mochi and LunaByte. Use it to try premium looks and the 3-recording limit. Seeding works while the server is running. Never seed a real deployment.

### Server tests

| Command | What it does |
|---|---|
| `npm run server:test` | Runs the API tests (accounts, saving, leaderboards, score checks, friends, profiles, recordings, moderation). Each test run uses its own temporary database, so your data is not touched. |

### Settings (environment variables)

The server reads these when it starts:

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `3000` | Port to listen on. |
| `HOST` | `0.0.0.0` | Network interface. The default lets phones on your Wi-Fi connect; `127.0.0.1` allows this PC only. |
| `DATA_DIR` | `server/data` | Folder for the database file `mgs.db`. Git ignores it. |
| `STATIC_DIR` | `dist` | Folder served at `/`. Set it to an empty string to serve the API only. |
| `CORS_ORIGIN` | `*` | Which website may call the API from a browser. |

The build reads one variable. `MGS_API` sets a fixed API address in the built page, for when the page is hosted somewhere other than the server. Without it, a page served over http(s) calls `/api` on its own host. A page opened as a file calls `http://localhost:3000/api`.

To set a variable, put it in front of the command:

```
# PowerShell
$env:HOST = "127.0.0.1"; npm run server

# Git Bash, macOS, Linux
HOST=127.0.0.1 npm run server
```

## Testing

### In a browser on this PC

1. Run `npm start -- --build_server` and open http://localhost:3000.
2. Sign up for an account in the app (Profile, then Sign up).
3. Optionally run `npm run server:seed -- --with <your username>` to get friends, friend requests and full leaderboards.

To test without a server, stop it and open `dist/index.html` as a file. The app shows a "saving on this device only" message and uses sample data.

### On a phone

- **Same Wi-Fi:** run `npm start`, then open `http://<this PC's IP address>:3000` on the phone. Find the IP with `ipconfig` (Windows) or `ip addr` (Linux). Windows may ask whether to allow Node through the firewall; allow it on private networks.
- **Phone emulation in Chrome:** open DevTools (F12) and turn on the device toolbar (Ctrl+Shift+M). After switching it on or off, reload the page (F5): a few touch-or-mouse choices are made once when the page loads.
- **Anywhere else:** use a tunnel, as in the next section.
- **Recording runs** needs the camera, which browsers only allow on HTTPS pages and on `localhost`. On the same Wi-Fi (`http://<IP>:3000`) Recorded play can't get the camera; use the tunnel's HTTPS address to test recording on a phone.

### Recording runs

Log in, open a game in the feed and tap **Recorded play** under Tap to play. Allow the camera and microphone, then choose who can watch the run: **Only me**, **Friends** or **Public**. The run starts with a round camera preview and is recorded until it ends, at most 30 seconds. A dialog then plays the video back with Save to profile and Throw away. Free accounts keep 1 recording and Premium accounts keep 3 (`npm run server:seed` makes some fake players Premium); at the limit, Save asks which one to replace. Saved runs are listed on your profile, where you can change who can watch each one, and on your friends' view of it (except private ones). **Watch runs**, between Start playing and Start creating on the home page, is a swipe feed of public runs and your friends' runs. Guests can watch public ones. Videos are stored as files in `server/data/videos`.

A saved run shows **Checking...** on your profile while the server checks it for nudity (a few seconds), then **Approved** or **Rejected**. Nobody else sees it until it's approved. Each rejection is a strike; after 3, the account can't record any more. Logged-in players can report a run with the flag in Watch runs or the Report button in a friend's player. The first server start after installing loads the moderation model (about 5 seconds, "moderation: ready"). `MODERATION=off npm run server` skips the check.

In headless Chrome, start the browser with `--use-fake-ui-for-media-stream --use-fake-device-for-media-stream` to get a fake camera and microphone without a permission prompt.

### Automated checks

`npm run server:test` covers the API, recordings included. The page has no automated test suite. CLAUDE.md explains how to drive it headless with puppeteer-core and Chrome, including how to reach the level editor's game object and how to emulate phones without a reload.

## Share it over the internet (Cloudflare Tunnel)

A tunnel lets testers outside your network reach the server running on your PC. Nothing is uploaded to Cloudflare. Requests pass through to your PC, so they see your live data. Your PC must stay on and awake, with the server running.

### Install cloudflared

On Windows:

```
winget install --id Cloudflare.cloudflared
```

Open a new terminal afterwards so `cloudflared` is on the PATH. Other systems: see Cloudflare's cloudflared downloads page.

### Quick tunnel: free, no account, no password

1. Start the app: `npm start -- --build_server`.
2. In a second terminal:

   ```
   cloudflared tunnel --url http://localhost:3000
   ```

3. cloudflared prints an address like `https://some-random-words.trycloudflare.com`. Share it with your testers.

Things to know:
- **No password.** Anyone with the link can use the app, so share it only with testers.
- **The address changes every time cloudflared starts.** It stays the same while cloudflared keeps running, including when you restart the app server.
- **Testing only.** Quick tunnels have no uptime guarantee and allow at most 200 requests at once, which is plenty for a small group.
- **Testers need to reload** to get a new build of the page.

### Named tunnel with a login: a fixed address behind a password

This needs a domain added to a free Cloudflare account. Cloudflare doesn't give out free domains; a cheap one costs a few dollars a year.

1. In the Cloudflare Zero Trust dashboard (one.dash.cloudflare.com), go to **Networks > Tunnels** and create a tunnel.
2. The dashboard shows a command like `cloudflared service install <token>`. Run it in an **administrator** terminal. cloudflared is then installed as a Windows service that starts with Windows.
3. Back in the dashboard, add a **public hostname** to the tunnel, for example `test.yourdomain.com`, pointing to `http://localhost:3000`.
4. Under **Access > Applications**, add that hostname with a policy listing the testers' email addresses. Testers then log in with a one-time code sent to their email. Access is free for up to 50 users; Cloudflare may ask for a payment method when you turn it on.
5. Start the server so it accepts only local connections and calls from your hostname. Without these settings, people on your network could get around the login at `http://<your PC>:3000`.

   ```
   # PowerShell
   $env:HOST = "127.0.0.1"; $env:CORS_ORIGIN = "https://test.yourdomain.com"; npm start
   ```

Don't put a plain username/password prompt (HTTP basic auth) in front of the app. The app sends its own `Authorization` header for logged-in players, and basic auth would reject those requests. Cloudflare Access uses a cookie, so the two don't clash.

### Before inviting testers

- **Fake players:** run `npm run server:seed -- --reset` unless you want testers to see them.
- **Backups:** back up `server/data/mgs.db` if the test data matters.
- **No password reset:** there's no email verification or password reset yet. A tester who forgets their password needs their account removed from the database.
- **Score checks:** scores only get plausibility checks; see `server/src/scores.js`.
