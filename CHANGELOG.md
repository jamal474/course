# Changelog

All notable changes to Course Library are listed here. Versions follow [Semantic Versioning](https://semver.org) (`major.minor.patch`), and each release is tagged `vX.Y.Z`.

When releasing, update `VERSION`, the `version` in `package.json` and this file together, then tag the commit.

## [v0.1.1] - 2026-12-26

### Added
- App icon for browser tabs and phone home screens, also shown in the README ([#19](https://github.com/jamal474/course/pull/19))

### Changed
- The app header and the browser-only welcome screen show the new logo instead of a graduation cap ([#19](https://github.com/jamal474/course/pull/19))

## [v0.1.0] - 2026-12-21

First public release.

### Added
- Browser-only version, hosted at [sabo.sh/course](https://sabo.sh/course): pick your course folder and videos play straight from disk with nothing uploaded. Chrome and Edge remember the folder; progress stays in the browser, with export and import ([#16](https://github.com/jamal474/course/pull/16), [#17](https://github.com/jamal474/course/pull/17))
- Docker image, `.env.example`, contributor and security docs ([#10](https://github.com/jamal474/course/pull/10))
- Continue watching, previous/next with an "Up next" countdown, and subtitles from `.srt` or `.vtt` files ([#9](https://github.com/jamal474/course/pull/9))
- Phone layout, global keyboard shortcuts, light theme and remembered player settings ([#7](https://github.com/jamal474/course/pull/7))
- Optional password (`APP_PASSWORD`) for watching from other devices, and a message for videos the browser can't play ([#4](https://github.com/jamal474/course/pull/4))
- Tests with Vitest, CI and an MIT license ([#2](https://github.com/jamal474/course/pull/2), [#3](https://github.com/jamal474/course/pull/3))
- README for open source users ([#1](https://github.com/jamal474/course/pull/1))

### Changed
- The server listens on localhost only by default ([#4](https://github.com/jamal474/course/pull/4))
- The library scan is cached and progress writes are batched ([#6](https://github.com/jamal474/course/pull/6))
- Dependency updates: React 19.3.1, ESLint 10 ([#11](https://github.com/jamal474/course/pull/11), [#12](https://github.com/jamal474/course/pull/12))

### Fixed
- Clean installs from the lockfile ([#2](https://github.com/jamal474/course/pull/2))
- Suffix range requests, and symlinks that pointed outside the video folder ([#3](https://github.com/jamal474/course/pull/3))

[v0.1.1]: https://github.com/jamal474/course/releases/tag/v0.1.1
[v0.1.0]: https://github.com/jamal474/course/releases/tag/v0.1.0
