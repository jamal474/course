# Security

Course Library is meant to run on your own computer or home network.

- By default the server only listens on `127.0.0.1`, so other devices can't reach it.
- If you expose it to your network (`npm start -- -H 0.0.0.0`, or the Docker image), set `APP_PASSWORD`. Without it, anyone who can reach the port can watch your videos and change your progress.
- Basic auth sends the password with every request. Don't expose the app to the internet without HTTPS in front of it (for example a reverse proxy such as Caddy).
- The server only serves video and subtitle files whose real location is inside `DATA_DIR`.

## Reporting a vulnerability

Please report security issues privately through [GitHub's private vulnerability reporting](https://github.com/jamal474/course/security/advisories/new) rather than in a public issue. Include steps to reproduce and the version or commit you tested.
