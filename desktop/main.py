"""Starts the backend on this computer and shows the interface in a window."""

import ctypes
import hashlib
import logging
import secrets
import socket
import sys
import threading
from logging.handlers import RotatingFileHandler
from pathlib import Path

import uvicorn
import webview

from app.core.db import data_dir
from app.main import create_app

BUNDLE = getattr(sys, "_MEIPASS", None)
WEB_DIR = Path(BUNDLE) / "web" if BUNDLE else Path(__file__).parents[1] / "web" / "dist"


ALREADY_EXISTS = 183
kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
kernel32.CreateEventW.restype = ctypes.c_void_p
user32 = ctypes.windll.user32


def claim() -> int | None:
    """Only one window at a time, because two could overwrite each other's notes. None when there is one already, which
    is then asked to come to the front."""
    name = "PersonalOS-" + hashlib.sha256(str(data_dir()).lower().encode()).hexdigest()[:16]
    event = kernel32.CreateEventW(None, False, False, name)
    if ctypes.get_last_error() != ALREADY_EXISTS:
        return event
    user32.AllowSetForegroundWindow(-1)  # Windows only lets the program the user just started pass this on
    kernel32.SetEvent(ctypes.c_void_p(event))
    return None


def come_forward_when_asked(event: int, window: webview.Window) -> None:
    window.events.shown.wait()
    handle = ctypes.c_void_p(window.native.Handle.ToInt64())
    while kernel32.WaitForSingleObject(ctypes.c_void_p(event), 0xFFFFFFFF) == 0:
        if user32.IsIconic(handle):
            user32.ShowWindow(handle, 9)  # SW_RESTORE, which also brings back a maximized window
        user32.SetForegroundWindow(handle)


def main() -> None:
    event = claim()
    if event is None:
        return
    log_file = RotatingFileHandler(data_dir() / "personalos.log", maxBytes=1_000_000, backupCount=2, encoding="utf-8")
    logging.basicConfig(handlers=[log_file], level=logging.WARNING, format="%(asctime)s %(levelname)s %(name)s %(message)s")

    token = secrets.token_urlsafe(32)
    app = create_app(token, WEB_DIR)

    # Listening before the window opens means its first request waits instead of failing.
    listener = socket.create_server(("127.0.0.1", 0))
    port = listener.getsockname()[1]
    # log_config=None: uvicorn's own logging needs a console, which the packaged app doesn't have.
    server = uvicorn.Server(uvicorn.Config(app, log_config=None, access_log=False))
    thread = threading.Thread(target=server.run, kwargs={"sockets": [listener]}, daemon=True)
    thread.start()

    window = webview.create_window(
        "PersonalOS",
        f"http://127.0.0.1:{port}/#token={token}",
        width=1200,  # the size when it is not maximized
        height=800,
        min_size=(640, 480),
        maximized=True,
    )
    threading.Thread(target=come_forward_when_asked, args=(event, window), daemon=True).start()
    webview.start()
    kernel32.CloseHandle(ctypes.c_void_p(event))

    server.should_exit = True
    thread.join(timeout=5)


if __name__ == "__main__":
    try:
        main()
    except Exception:
        logging.exception("PersonalOS could not start")
        ctypes.windll.user32.MessageBoxW(
            None, "PersonalOS could not start. Details are in personalos.log in its data folder.", "PersonalOS", 0x10
        )
        sys.exit(1)
