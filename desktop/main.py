"""Starts the backend on this computer and shows the interface in a window."""

import ctypes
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


def main() -> None:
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

    webview.create_window(
        "PersonalOS",
        f"http://127.0.0.1:{port}/#token={token}",
        width=1200,  # the size when it is not maximized
        height=800,
        min_size=(640, 480),
        maximized=True,
    )
    webview.start()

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
