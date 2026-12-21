# Course Library

A self-hosted video course player for the folders of videos you already have on disk. Point it at a folder, and it turns the folder tree into a course sidebar, streams each video in the browser, and remembers how far you got.

Built with Next.js, Tailwind CSS and shadcn/ui.

## Features

- Sidebar that mirrors your folder tree, with a progress bar and `completed/total` count at every level
- Videos stream straight from disk with range requests, so seeking is instant and nothing is copied
- Resumes where you left off, marks a video complete when it ends, and auto-plays the next one
- Rescan button to pick up new files without restarting
- Supports `.mp4`, `.m4v`, `.mov`, `.webm`, `.mkv` and `.avi` (playback depends on what your browser can decode; `.mp4` and `.webm` work everywhere)

## Organize your videos

Any folder of videos works. Folders become sections, nested as deep as you like. Names are sorted naturally, so a numeric prefix sets the order (`2_…` comes before `10_…`). Hidden files, empty folders and symlinks are skipped, and the server never serves a file whose real location is outside your video folder.

```
Data/
├── 01_Web Development/
│   ├── 01_HTML Basics/
│   │   ├── 01_Introduction.mp4
│   │   └── 02_Tags and Elements.mp4
│   └── 02_CSS/
│       └── 01_Selectors.mp4
└── 02_Python/
    └── 01_Getting Started.mp4
```

## Getting started

Requires Node.js 22.12 or newer.

```bash
git clone https://github.com/jamal474/course.git
cd course
npm install
```

Tell the app where your videos are by creating a `.env.local` file:

```bash
DATA_DIR=/path/to/your/videos
```

If `DATA_DIR` is not set, the app looks for a `Data` folder next to the project folder (`../Data`).

Then build and start it:

```bash
npm run build
npm start
```

Open the address printed in the terminal (port 3000 by default; use `npm start -- -p 4000` to change it).

For development with hot reload, run `npm run dev` instead. Run the tests with `npm test`.

## Where progress is stored

Watch progress is saved to `.data/progress.json` inside the project folder, never inside your video folder. Delete that file to reset all progress.


## License

[MIT](LICENSE)
