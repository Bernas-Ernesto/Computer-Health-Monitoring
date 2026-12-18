"""HealthMoni desktop launcher (entry point of HealthMoni.exe).

* Starts the FastAPI server on 127.0.0.1 (port 8000, or the next free port).
* Opens the dashboard in the default browser.
* Shows a system-tray icon: Open dashboard / Open reports folder / Quit.
* If HealthMoni is already running, it just opens the existing dashboard.

Run from source with:  python desktop.py
"""

from __future__ import annotations

import json
import os
import socket
import sys
import threading
import time
import urllib.request
import webbrowser
from pathlib import Path

APP_NAME = "HealthMoni"
PREFERRED_PORT = 8000


# --- Windowed (no console) builds have no stdout/stderr: send output to a log file.
def _user_dir() -> Path:
    base = Path(os.getenv("LOCALAPPDATA") or Path.home()) / APP_NAME
    base.mkdir(parents=True, exist_ok=True)
    return base


if sys.stdout is None or sys.stderr is None:
    _log = open(_user_dir() / "healthmoni.log", "a", encoding="utf-8", buffering=1)  # noqa: SIM115
    sys.stdout = sys.stdout or _log
    sys.stderr = sys.stderr or _log


def _running_healthmoni(port: int) -> bool:
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/status", timeout=1) as response:
            return json.loads(response.read()).get("name") == APP_NAME
    except (OSError, ValueError):
        return False


def _port_free(port: int) -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        return sock.connect_ex(("127.0.0.1", port)) != 0


def _choose_port() -> int | None:
    """Return a free port, or None if HealthMoni already runs on the preferred one."""
    if _running_healthmoni(PREFERRED_PORT):
        return None
    for port in range(PREFERRED_PORT, PREFERRED_PORT + 20):
        if _port_free(port):
            return port
    raise RuntimeError("No free port between 8000 and 8019")


def _tray_image():
    from PIL import Image, ImageDraw

    size = 64
    image = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    draw.rounded_rectangle((0, 0, size - 1, size - 1), radius=14, fill=(139, 92, 246, 255))
    draw.line([(10, 35), (22, 35), (28, 20), (37, 46), (43, 32), (54, 32)], fill="white", width=6, joint="curve")
    return image


def main() -> None:
    port = _choose_port()
    if port is None:
        webbrowser.open(f"http://127.0.0.1:{PREFERRED_PORT}")
        return

    os.environ.setdefault("CHM_PORT", str(port))
    import uvicorn

    from app.config import config
    from app.main import app

    config.port = port
    url = f"http://127.0.0.1:{port}"

    server = uvicorn.Server(
        uvicorn.Config(app, host="127.0.0.1", port=port, log_config=None, log_level="info", access_log=False)
    )
    server_thread = threading.Thread(target=server.run, name="healthmoni-server", daemon=True)
    server_thread.start()

    for _ in range(100):  # wait up to ~10 s for startup
        if server.started:
            break
        time.sleep(0.1)
    webbrowser.open(url)

    try:
        import pystray
    except ImportError:  # running from source without pystray: keep serving until Ctrl+C
        print(f"{APP_NAME} running at {url} (Ctrl+C to stop)")
        try:
            server_thread.join()
        except KeyboardInterrupt:
            server.should_exit = True
        return

    def open_dashboard(icon=None, item=None) -> None:
        webbrowser.open(url)

    def open_reports(icon=None, item=None) -> None:
        config.reports_dir.mkdir(parents=True, exist_ok=True)
        os.startfile(config.reports_dir)  # type: ignore[attr-defined]  # Windows only

    def quit_app(icon, item=None) -> None:
        server.should_exit = True
        icon.stop()

    menu_items = [pystray.MenuItem("Open dashboard", open_dashboard, default=True)]
    if sys.platform == "win32":
        menu_items.append(pystray.MenuItem("Open reports folder", open_reports))
    menu_items += [pystray.Menu.SEPARATOR, pystray.MenuItem(f"Quit {APP_NAME}", quit_app)]

    icon = pystray.Icon(APP_NAME, _tray_image(), f"{APP_NAME} · {url}", pystray.Menu(*menu_items))
    icon.run()
    server_thread.join(timeout=5)


if __name__ == "__main__":
    main()
