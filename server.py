#!/usr/bin/env python3
"""Статический сервер демки с запретом кэширования (чтобы браузер всегда брал свежие файлы)."""
import http.server
import os

os.chdir(os.path.dirname(os.path.abspath(__file__)))


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store, must-revalidate')
        self.send_header('Expires', '0')
        super().end_headers()

    def log_message(self, *args):
        pass


if __name__ == '__main__':
    server = http.server.ThreadingHTTPServer(('0.0.0.0', 8000), NoCacheHandler)
    print('Serving on http://0.0.0.0:8000 (no-store)')
    server.serve_forever()
