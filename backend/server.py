#!/usr/bin/env python3
"""Planner — run it on your own computer.

    python3 backend/server.py          then open http://127.0.0.1:2027

Serves the built app from frontend/dist/ and keeps your data in the SQLite file data/planner.db.
Build the app once first:  cd frontend && npm install && npm run build
The same backend (backend/app.py) runs on Vercel through api/index.py; see README.md.

Options:  --no-browser   --verbose
Settings (environment variables):
    PLANNER_PORT, PLANNER_HOST, PLANNER_DB   where to listen and which SQLite file to use
    PLANNER_PASSWORD                         turn on the login screen (opens the owner's planner)
    GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET   turn on "Continue with Google": each Google account gets its own planner
    OWNER_EMAIL                              the Google account that owns the planner already stored here
    DATABASE_URL                             use Postgres instead of SQLite (needs: pip install "psycopg[binary]")
"""
import os
import sys
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parent.parent   # the project folder
sys.path.insert(0, str(ROOT))
from backend.app import describe, handle  # noqa: E402

PUBLIC = ROOT / "frontend" / "dist"   # made by `npm run build` in frontend/
HOST = os.environ.get("PLANNER_HOST", "127.0.0.1")
PORT = int(os.environ.get("PLANNER_PORT", "2027"))
# Keep in step with the headers in vercel.json.
SECURITY_HEADERS = {
    "Content-Security-Policy": "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'self'; base-uri 'self'; form-action 'self'",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "same-origin",
}


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=str(PUBLIC), **kw)

    def log_message(self, fmt, *args):
        if "--verbose" in sys.argv:
            super().log_message(fmt, *args)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        for k, v in SECURITY_HEADERS.items():
            self.send_header(k, v)
        super().end_headers()

    def is_api(self):
        return urlparse(self.path).path.split("/")[1:2] == ["api"]

    def api(self):
        n = int(self.headers.get("Content-Length") or 0)
        status, headers, payload = handle(self.command, self.path, self.headers, self.rfile.read(n) if n else b"")
        self.send_response(status)
        for k, v in headers:
            if k != "Cache-Control":
                self.send_header(k, v)
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def do_GET(self):
        return self.api() if self.is_api() else super().do_GET()

    def write(self):
        return self.api() if self.is_api() else self.send_error(404)

    do_POST = do_PUT = do_PATCH = do_DELETE = write


def main():
    if not (PUBLIC / "index.html").exists():
        sys.exit("The app has not been built yet. Run:\n\n    cd frontend\n    npm install\n    npm run build\n\nthen start the planner again. (Needs Node.js: https://nodejs.org)")
    url = "http://%s:%d" % (HOST, PORT)
    server = ThreadingHTTPServer((HOST, PORT), Handler)
    print("Planner running at %s" % url)
    print("Data: %s" % describe())
    print("Press Ctrl+C to stop.")
    if "--no-browser" not in sys.argv:
        webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")


if __name__ == "__main__":
    main()
