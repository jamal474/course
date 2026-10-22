# Course Library

A local video tracker for the course files in `../Data`. Built with Next.js, Tailwind, and shadcn/ui.

## It's always running

The app runs continuously under [pm2](https://pm2.keymetrics.io/), a production process manager — it survives crashes (auto-restart) and comes back after you log in (via a macOS LaunchAgent that runs `pm2 resurrect`). You don't need to start anything by hand; just open **http://localhost:3000** (or **http://course.localhost:3000** — see below) whenever you want to watch.

Useful commands, from `webapp/`:

```bash
npx pm2 status              # is it running?
npx pm2 logs course-library # tail its logs
npx pm2 restart course-library
npx pm2 stop course-library
```

If you change the code, rebuild and restart it to pick up the changes:

```bash
npm run build
npx pm2 restart course-library
```

Auto-start-on-login is registered as `~/Library/LaunchAgents/com.courselibrary.pm2resurrect.plist`. To remove it entirely:

```bash
launchctl bootout gui/$(id -u)/com.courselibrary.pm2resurrect
rm ~/Library/LaunchAgents/com.courselibrary.pm2resurrect.plist
npx pm2 delete course-library && npx pm2 save
```

## A friendlier local address

`http://course.localhost:3000` works right now with zero setup — browsers automatically resolve any `*.localhost` name to your own machine. It's the same app, just a nicer name than `localhost:3000`.

If you want a URL with **no port** (e.g. `https://course.local`), that requires steps that touch system config (editing `/etc/hosts` and/or binding a privileged port), which needs your password — so this isn't done automatically. The straightforward way:

```bash
brew install caddy
```

Create `webapp/Caddyfile`:

```
course.localhost {
    reverse_proxy localhost:3000
}
```

Then run once (asks for your password, since binding port 443 requires it):

```bash
sudo caddy run --config Caddyfile
```

That gives you `https://course.localhost` with a browser-trusted local certificate, no port in the URL. To make Caddy itself always-on too, run `sudo caddy add-package` isn't needed — instead register it as its own LaunchDaemon (`sudo brew services start caddy` after pointing `/opt/homebrew/etc/Caddyfile` at this config) — ask if you'd like help wiring that up.

## Development

```bash
npm run dev
```

Runs a hot-reloading dev server on port 3000 — stop the pm2 instance first (`npx pm2 stop course-library`) so they don't fight over the port.

## How it works

- The sidebar mirrors the folder structure under `Data/` (course → subject → topic → ... → video), with a progress bar and `completed/total` count at every level.
- Videos stream directly from disk via `/api/video/[...path]` (HTTP range requests, so seeking is instant and nothing gets copied into the app).
- Playback progress (position, duration, completed) is stored in `.data/progress.json` next to this project — not inside `Data/`, so it won't get mixed up with the course files. Delete that file to reset all progress.
- Videos resume from where you left off, auto-mark as completed when they finish playing, and auto-advance to the next video in the list.
- Click the refresh icon in the sidebar to rescan `Data/` after adding new course files, without restarting the server.

## Config

Set `DATA_DIR` in a `.env.local` file if the course library ever moves somewhere other than `../Data` relative to this folder.
