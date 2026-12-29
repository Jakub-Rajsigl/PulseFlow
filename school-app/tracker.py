"""
PulseFlow — Zero-Node Active Window Tracker (čistý Python 3 bez externích pip balíčků).
Použití:
  python tracker.py --serve     (spustí lokální HTTP API na http://127.0.0.1:8765/active-window pro school-app)
  python tracker.py             (vypíše aktivní okno každé 3 sekundy do konzole)
"""

import ctypes
import ctypes.wintypes
import http.server
import json
import re
import sys
import time

BROWSERS = {"chrome", "msedge", "brave", "firefox", "opera", "vivaldi", "arc"}

KNOWN_SITES = [
    (re.compile(r"\byoutube\b", re.I), "YouTube"),
    (re.compile(r"\bgithub\b", re.I), "GitHub"),
    (re.compile(r"\bchatgpt\b", re.I), "ChatGPT"),
    (re.compile(r"\bclaude\b", re.I), "Claude"),
    (re.compile(r"\binstagram\b", re.I), "Instagram"),
    (re.compile(r"\breddit\b", re.I), "Reddit"),
    (re.compile(r"\bdiscord\b", re.I), "Discord"),
    (re.compile(r"\bstackoverflow\b", re.I), "Stack Overflow"),
    (re.compile(r"\bfigma\b", re.I), "Figma"),
    (re.compile(r"\bnotion\b", re.I), "Notion"),
]

user32 = ctypes.windll.user32 if sys.platform == "win32" else None
kernel32 = ctypes.windll.kernel32 if sys.platform == "win32" else None
psapi = ctypes.windll.psapi if sys.platform == "win32" else None


def get_active_window_win32():
    if not user32:
        return {"appName": "Browser", "windowTitle": "", "isWebsite": False}

    hwnd = user32.GetForegroundWindow()
    if not hwnd:
        return {"appName": "", "windowTitle": "", "isWebsite": False}

    length = user32.GetWindowTextLengthW(hwnd)
    buf = ctypes.create_unicode_buffer(length + 1)
    user32.GetWindowTextW(hwnd, buf, length + 1)
    title = buf.value.strip()

    pid = ctypes.wintypes.DWORD()
    user32.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))

    proc_name = "Unknown"
    h_proc = kernel32.OpenProcess(0x0400 | 0x0010, False, pid.value)
    if h_proc:
        try:
            exe_buf = ctypes.create_unicode_buffer(260)
            if psapi.GetModuleBaseNameW(h_proc, None, exe_buf, 260):
                proc_name = exe_buf.value.replace(".exe", "")
        finally:
            kernel32.CloseHandle(h_proc)

    is_website = False
    app_name = proc_name
    if proc_name.lower() in BROWSERS and title:
        cleaned = re.sub(
            r"\s[-–—]\s*(Google Chrome|Microsoft\s*Edge|Brave|Mozilla Firefox|Opera|Vivaldi|Arc).*$",
            "",
            title,
            flags=re.I,
        ).strip()
        for pattern, site_name in KNOWN_SITES:
            if pattern.search(cleaned):
                app_name = site_name
                is_website = True
                break
        else:
            cleaned = cleaned.replace("\ufffd", "")
            if re.match(r"^(nov.?(\s+)karta|new\s+tab|nov.?\s+list)$", cleaned, re.I):
                app_name = "Nová karta"
                is_website = True
            elif cleaned:
                app_name = cleaned[:36]
                is_website = True

    return {"appName": app_name, "windowTitle": title, "isWebsite": is_website}


class Handler(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path == "/active-window":
            payload = json.dumps(get_active_window_win32(), ensure_ascii=False).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.end_headers()
            self.wfile.write(payload)
        else:
            self.send_response(404)
            self.end_headers()

    def log_message(self, format, *args):
        pass


if __name__ == "__main__":
    if "--serve" in sys.argv:
        server = http.server.ThreadingHTTPServer(("127.0.0.1", 8765), Handler)
        print("PulseFlow Python Tracker naslouchá na http://127.0.0.1:8765/active-window (Ctrl+C pro ukončení)")
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            server.server_close()
    else:
        print("PulseFlow Python Tracker (konzolový režim, Ctrl+C pro ukončení)")
        while True:
            print(get_active_window_win32())
            time.sleep(3)
