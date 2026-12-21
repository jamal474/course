# Contributing

Thanks for helping improve Course Library. Bug reports, ideas and pull requests are all welcome.

## Set up

Requires Node.js 22.12 or newer.

```bash
npm ci
cp .env.example .env.local   # then set DATA_DIR to a folder with a few test videos
npm run dev
```

## Before you open a pull request

Run the same checks as CI:

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

- Keep each pull request to one change, and describe what changed and how you checked it.
- Add or update tests in `tests/` for changes to the server code in `src/lib` or `src/app/api`.
- For UI changes, include a screenshot.

## Project layout

- `src/app/api/` – route handlers: the library tree, progress, video and subtitle streaming
- `src/lib/` – folder scanning, the progress store, path safety, range parsing
- `src/components/` – the course grid, sidebar and video player
- `tests/` – Vitest tests

This project uses a recent Next.js version whose APIs can differ from older guides. Check the docs in `node_modules/next/dist/docs/` when in doubt.
