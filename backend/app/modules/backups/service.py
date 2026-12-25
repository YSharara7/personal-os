"""Encrypted copies of the whole database. The password is never stored, only the key made from it."""

import base64
import logging
import os
import re
import secrets
import sqlite3
import tempfile
import threading
import winreg
from contextlib import closing
from datetime import UTC, date, datetime
from pathlib import Path

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.scrypt import Scrypt
from fastapi import FastAPI
from keyring.backends.Windows import WinVaultKeyring
from sqlalchemy import Engine

from app.core.db import data_dir, make_engine, migrate, utcnow

# File layout: MAGIC, 16-byte salt, 12-byte nonce, then the AES-256-GCM encrypted database.
MAGIC = b"PersonalOS backup 1\n"
SALT_END = len(MAGIC) + 16
HEADER_END = SALT_END + 12
STAMP = "%Y%m%dT%H%M%SZ"
NAME = re.compile(r"personalos-(\d{8}T\d{6}Z)\.backup")
KEEP_DAYS = 30
CREDENTIAL = "PersonalOS backups"

vault = WinVaultKeyring()
lock = threading.Lock()


class BackupError(Exception):
    """The message is shown to the user."""


def backup_folder() -> Path:
    # Development and tests must never write to, or prune, the real backups.
    if os.environ.get("PERSONALOS_DATA_DIR"):
        return data_dir() / "backups"
    onedrive = os.environ.get("OneDrive")
    if not onedrive:
        raise BackupError("This laptop has no OneDrive folder")
    return Path(onedrive) / "PersonalOS Backups"


def onedrive_signed_in() -> bool:
    for account in ("Personal", "Business1"):
        try:
            with winreg.OpenKey(winreg.HKEY_CURRENT_USER, rf"Software\Microsoft\OneDrive\Accounts\{account}") as key:
                if winreg.QueryValueEx(key, "UserFolder")[0]:
                    return True
        except OSError:
            continue
    return False


def derive_key(password: str, salt: bytes) -> bytes:
    # Same result as hashlib.scrypt, but about six times faster on Windows.
    return Scrypt(salt=salt, length=32, n=2**17, r=8, p=1).derive(password.encode())


def set_password(password: str) -> None:
    salt = secrets.token_bytes(16)
    stored = base64.b64encode(salt + derive_key(password, salt)).decode()
    vault.set_password(CREDENTIAL, str(data_dir()), stored)


def stored_key() -> tuple[bytes, bytes] | None:
    """The salt and key, or None before a password is chosen."""
    stored = vault.get_password(CREDENTIAL, str(data_dir()))
    if stored is None:
        return None
    raw = base64.b64decode(stored)
    return raw[:16], raw[16:]


def encrypt(data: bytes, salt: bytes, key: bytes) -> bytes:
    nonce = secrets.token_bytes(12)
    header = MAGIC + salt + nonce
    return header + AESGCM(key).encrypt(nonce, data, header)


def decrypt(blob: bytes, key: bytes) -> bytes:
    header = blob[:HEADER_END]
    try:
        return AESGCM(key).decrypt(header[SALT_END:], blob[HEADER_END:], header)
    except InvalidTag as e:
        raise BackupError("Wrong password, or the backup file is damaged") from e


def list_backups() -> list[tuple[datetime, Path]]:
    """Newest first."""
    found = []
    for path in backup_folder().glob("personalos-*.backup"):
        if match := NAME.fullmatch(path.name):
            found.append((datetime.strptime(match[1], STAMP).replace(tzinfo=UTC), path))
    return sorted(found, reverse=True)


def snapshot(engine: Engine) -> bytes:
    with closing(sqlite3.connect(":memory:")) as copy, closing(engine.raw_connection()) as live:
        live.driver_connection.backup(copy)
        return copy.serialize()


def prune() -> None:
    """Keep every backup from the last KEEP_DAYS days that have one."""
    backups = list_backups()
    days = sorted({created.astimezone().date() for created, _ in backups}, reverse=True)[:KEEP_DAYS]
    for created, path in backups:
        if created.astimezone().date() not in days:
            path.unlink()


def create_backup(engine: Engine) -> None:
    stored = stored_key()
    if stored is None:
        raise BackupError("Choose a backup password first")
    salt, key = stored
    with lock:
        try:
            folder = backup_folder()
            folder.mkdir(parents=True, exist_ok=True)
            path = folder / f"personalos-{utcnow().strftime(STAMP)}.backup"
            temp = path.with_suffix(".tmp")
            data = snapshot(engine)
            try:
                temp.write_bytes(encrypt(data, salt, key))
                if decrypt(temp.read_bytes(), key) != data:
                    raise BackupError("The backup did not match the data after saving")
                temp.replace(path)
            finally:
                temp.unlink(missing_ok=True)
            prune()
        except OSError as e:
            raise BackupError("Could not write to the backup folder") from e


def back_up(app: FastAPI) -> None:
    """Create a backup and remember a failure, so the interface can warn about it."""
    try:
        create_backup(app.state.engine)
    except Exception as e:
        app.state.backup_error = str(e) if isinstance(e, BackupError) else "The backup failed"
        raise
    app.state.backup_error = None


def back_up_if_due(app: FastAPI) -> None:
    """Called every hour. A failure is logged and tried again an hour later."""
    try:
        if stored_key() is None:
            return
        backups = list_backups()
        if not backups or backups[0][0].astimezone().date() != date.today():
            back_up(app)
    except Exception:
        logging.exception("Automatic backup failed")


def restore(engine: Engine, name: str, password: str) -> None:
    path = next((path for _, path in list_backups() if path.name == name), None)
    if path is None:
        raise BackupError("Backup not found")
    try:
        blob = path.read_bytes()
    except OSError as e:
        raise BackupError("Could not read the backup file") from e
    if not blob.startswith(MAGIC) or len(blob) < HEADER_END:
        raise BackupError("This is not a PersonalOS backup, or it is damaged")
    data = decrypt(blob, derive_key(password, blob[len(MAGIC) : SALT_END]))

    # Update and check the restored copy first, so a bad backup never touches the live data.
    with lock, tempfile.TemporaryDirectory(dir=data_dir()) as temp:
        restored = make_engine(Path(temp) / "restored.db")
        try:
            (Path(temp) / "restored.db").write_bytes(data)
            try:
                migrate(restored)
            except Exception as e:
                raise BackupError("This version of PersonalOS cannot open that backup") from e
            (data_dir() / f"before-restore-{utcnow().strftime(STAMP)}.db").write_bytes(snapshot(engine))
            with closing(restored.raw_connection()) as source, closing(engine.raw_connection()) as live:
                source.driver_connection.backup(live.driver_connection)
        finally:
            restored.dispose()
