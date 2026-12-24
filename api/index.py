"""Vercel entry point. Every /api/* request is rewritten here (see vercel.json).

Vercel only looks for functions in a top-level api/ folder, which is why this one small file
lives outside backend/. All of the real work happens in backend/app.py.
"""
import os
import sys
from http.server import BaseHTTPRequestHandler

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from backend.app import handle  # noqa: E402


class handler(BaseHTTPRequestHandler):
    def _run(self):
        n = int(self.headers.get("Content-Length") or 0)
        status, headers, payload = handle(self.command, self.path, self.headers, self.rfile.read(n) if n else b"")
        self.send_response(status)
        for k, v in headers:
            self.send_header(k, v)
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    do_GET = do_POST = do_PUT = do_PATCH = do_DELETE = _run

    def log_message(self, *args):
        pass
