<img src="src/app/icon.svg" alt="Course Library icon" width="80" height="80">

# Course Library

A self-hosted video course player for the folders of videos you already have on disk. Point it at a folder, and it turns the folder tree into a course sidebar, streams each video in the browser, and remembers how far you got.

Built with Next.js, Tailwind CSS and shadcn/ui.

**Try it without installing anything at [sabo.sh/course](https://sabo.sh/course).** Pick your course folder and the videos play straight from your computer: nothing is uploaded, there is no account, and your progress is saved in your browser. Or [self-host it](#run-with-docker) to keep progress on your own server and watch from any device on your network.

## Features

- Sidebar that mirrors your folder tree, with a progress bar and `completed/total` count at every level
- Videos stream straight from disk with range requests, so seeking is instant and nothing is copied
- Resumes where you left off, marks a video complete when it ends, and counts down to the next one
- "Continue watching" on the home page, and previous/next buttons in the player
- Subtitles: put `Video name.srt` or `Video name.vtt` next to the video (add a language code for more than one, like `Video name.en.srt`)
- Rescan button to pick up new files without restarting
- Keyboard shortcuts (press `?` in the player), remembered speed and volume, light and dark themes, and a phone-friendly layout
- Supports `.mp4`, `.m4v`, `.mov`, `.webm`, `.mkv` and `.avi` (playback depends on what your browser can decode; `.mp4` and `.webm` work everywhere, and the player explains when a file can't be played)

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

## Use it in the browser

The hosted version is the same player built as a static site. The first time, click **Choose course folder** and pick the folder that holds your courses (or a single course folder).

- **Chrome and Edge** remember the folder. On later visits it opens straight away, or after one click to allow access again.
- **Firefox and Safari** can't remember folders, so you pick it again each visit. Your progress is still kept.
- Progress lives in this browser on this device, and is lost if you clear the site's data. Use the export button on the course list to back it up, and import it on another browser. Import also accepts a self-hosted `.data/progress.json`.

To build it yourself, run `npm run build:static` and serve the `out/` folder from any static host (`npm run dev:static` for development). Set `COURSE_BASE_PATH=/course` to serve it from a sub-path. `netlify.toml` has the settings for Netlify.

## Run with Docker

```bash
docker run -d --name course-library \
  -p 127.0.0.1:3000:3000 \
  -v /path/to/your/videos:/data:ro \
  -v course-library-progress:/config \
  ghcr.io/jamal474/course:latest
```

Open http://127.0.0.1:3000. Your videos are mounted read-only at `/data`, and progress is kept in the `course-library-progress` volume. To watch from other devices, publish the port on all interfaces (`-p 3000:3000`) and add `-e APP_PASSWORD=choose-a-password`.

To build the image yourself: `docker build -t course-library .`

## Getting started

Requires Node.js 22.12 or newer.

```bash
git clone https://github.com/jamal474/course.git
cd course
npm install
```

Tell the app where your videos are: copy `.env.example` to `.env.local` and set `DATA_DIR`:

```bash
DATA_DIR=/path/to/your/videos
```

If `DATA_DIR` is not set, the app looks for a `Data` folder next to the project folder (`../Data`).

Then build and start it:

```bash
npm run build
npm start
```

Open http://127.0.0.1:3000 (use `npm start -- -p 4000` to change the port).

For development with hot reload, run `npm run dev` instead. Run the tests with `npm test`.

## Watch from other devices

By default the server only accepts connections from the same computer. To watch from a phone or another computer on your network, set a password in `.env.local` and listen on all interfaces:

```bash
APP_PASSWORD=choose-a-password
```

```bash
npm start -- -H 0.0.0.0
```

Then open `http://<your-computer's-IP>:3000`. The browser asks for the password once (any user name works). Without `APP_PASSWORD`, anyone on the same network could watch your videos and change your progress.

## Where progress is stored

Watch progress is saved to `.data/progress.json` inside the project folder (or `PROGRESS_DIR` if set), never inside your video folder. Delete that file to reset all progress.


## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). To report a security issue, see [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE)
