"""HealthMoni desktop application (entry point of HealthMoni.exe).

Opens HealthMoni in its own native window (Microsoft Edge WebView2 via pywebview):
no browser tab, no address bar, no console. Closing the window quits the app.

Internally the dashboard still talks to the bundled FastAPI service, which listens
on a random loopback port (127.0.0.1) that only this app uses.

Run from source with:  python desktop.py
"""

from __future__ import annotations

import ctypes
import logging
import os
import socket
import sys
import threading
import time
import webbrowser
from pathlib import Path

APP_NAME = "HealthMoni"
WINDOW_TITLE = "HealthMoni"
_MUTEX_NAME = "Local\\HealthMoni.SingleInstance"


def _user_dir() -> Path:
    base = Path(os.getenv("LOCALAPPDATA") or Path.home()) / APP_NAME
    base.mkdir(parents=True, exist_ok=True)
    return base


# Windowed (no console) builds have no stdout/stderr: send output to a log file.
if sys.stdout is None or sys.stderr is None:
    _log = open(_user_dir() / "healthmoni.log", "a", encoding="utf-8", buffering=1)  # noqa: SIM115
    sys.stdout = sys.stdout or _log
    sys.stderr = sys.stderr or _log

log = logging.getLogger("healthmoni.desktop")


# ----------------------------------------------------------------- single instance


def _acquire_single_instance() -> object | None:
    """Return a mutex handle, or None if HealthMoni is already running (Windows)."""
    if sys.platform != "win32":
        return object()
    kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
    kernel32.CreateMutexW.restype = ctypes.c_void_p
    handle = kernel32.CreateMutexW(None, False, _MUTEX_NAME)
    if ctypes.get_last_error() == 183:  # ERROR_ALREADY_EXISTS
        return None
    return handle


def _focus_existing_window() -> None:
    if sys.platform != "win32":
        return
    user32 = ctypes.WinDLL("user32")
    hwnd = user32.FindWindowW(None, WINDOW_TITLE)
    if hwnd:
        user32.ShowWindow(hwnd, 9)  # SW_RESTORE
        user32.SetForegroundWindow(hwnd)


def _message_box(text: str, title: str = APP_NAME, flags: int = 0x40) -> None:
    if sys.platform == "win32":
        ctypes.WinDLL("user32").MessageBoxW(None, text, title, flags)
    else:
        print(f"{title}: {text}")


# ------------------------------------------------------------------------ server


def _port_available(port: int) -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        try:
            sock.bind(("127.0.0.1", port))
            return True
        except OSError:
            return False


def _app_port() -> int:
    """A port that stays the same between launches.

    The app window keeps its storage (terms acceptance, theme) per origin, i.e.
    per port, so the port is chosen once and remembered for this installation.
    """
    port_file = _user_dir() / "port"
    try:
        saved = int(port_file.read_text(encoding="utf-8").strip())
        if 1024 < saved < 65536 and _port_available(saved):
            return saved
    except (OSError, ValueError):
        pass
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    try:
        port_file.write_text(str(port), encoding="utf-8")
    except OSError:
        pass
    return port


def _start_server():
    import uvicorn

    from app.config import config
    from app.main import app

    port = _app_port()
    config.port = port
    server = uvicorn.Server(
        uvicorn.Config(app, host="127.0.0.1", port=port, log_config=None, log_level="info", access_log=False)
    )
    thread = threading.Thread(target=server.run, name="healthmoni-service", daemon=True)
    thread.start()
    for _ in range(150):  # wait up to ~15 s
        if server.started:
            break
        if not thread.is_alive():
            raise RuntimeError("The monitoring service failed to start")
        time.sleep(0.1)
    return server, thread, f"http://127.0.0.1:{port}"


# -------------------------------------------------------------------------- main


def main() -> None:
    instance = _acquire_single_instance()
    if instance is None:
        _focus_existing_window()
        return

    try:
        server, thread, url = _start_server()
    except Exception as exc:  # noqa: BLE001
        log.exception("Startup failed")
        _message_box(f"HealthMoni could not start its monitoring service.\n\n{exc}", flags=0x10)
        return

    try:
        import webview

        webview.settings["ALLOW_DOWNLOADS"] = True  # PDF / CSV report downloads
        webview.settings["OPEN_EXTERNAL_LINKS_IN_BROWSER"] = True  # e.g. the bernas.dev link
        webview.settings["SHOW_DEFAULT_MENUS"] = False  # no "Reload / Inspect" context menu

        webview.create_window(
            WINDOW_TITLE,
            url,
            width=1440,
            height=900,
            min_size=(1024, 680),
            background_color="#09090B",
            text_select=True,
        )
        storage = _user_dir() / "webview"
        storage.mkdir(parents=True, exist_ok=True)
        # private_mode=False keeps localStorage (terms acceptance, theme) between launches.
        webview.start(gui="edgechromium" if sys.platform == "win32" else None, private_mode=False, storage_path=str(storage))
    except Exception:  # noqa: BLE001 - e.g. WebView2 runtime missing
        log.exception("Native window unavailable; falling back to the default browser")
        webbrowser.open(url)
        _message_box(
            "HealthMoni's app window needs the Microsoft Edge WebView2 Runtime, which was not found, "
            "so the dashboard was opened in your browser instead.\n\n"
            "Install WebView2 from https://go.microsoft.com/fwlink/p/?LinkId=2124703 for the app window.\n\n"
            "Click OK to quit HealthMoni."
        )
    finally:
        server.should_exit = True
        thread.join(timeout=5)


if __name__ == "__main__":
    main()
