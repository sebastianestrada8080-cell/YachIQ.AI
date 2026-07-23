"""Persistencia SQLite para cuentas y chats de Yachiq AI."""

from __future__ import annotations

import hashlib
import json
import secrets
import sqlite3
import threading
from datetime import datetime, timedelta, timezone
from pathlib import Path

DB_PATH = Path(__file__).resolve().parent / "data" / "yachiq.db"
_db_lock = threading.Lock()
SESSION_DAYS = 30


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _connect() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def init_db() -> None:
    with _db_lock:
        conn = _connect()
        try:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS users (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
                    password_hash TEXT NOT NULL,
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS sessions (
                    token TEXT PRIMARY KEY,
                    user_id INTEGER NOT NULL,
                    expires_at TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS chats (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    user_id INTEGER NOT NULL,
                    title TEXT NOT NULL,
                    messages TEXT NOT NULL DEFAULT '[]',
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL,
                    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
                );

                CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
                CREATE INDEX IF NOT EXISTS idx_chats_user ON chats(user_id, updated_at DESC);
                """
            )
            conn.commit()
        finally:
            conn.close()


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), 120_000)
    return f"{salt}${digest.hex()}"


def verify_password(password: str, stored: str) -> bool:
    salt, digest = stored.split("$", 1)
    check = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), 120_000)
    return secrets.compare_digest(check.hex(), digest)


def create_user(username: str, password: str) -> dict | None:
    username = username.strip()
    if len(username) < 3 or len(password) < 6:
        return None

    with _db_lock:
        conn = _connect()
        try:
            cur = conn.execute(
                "INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)",
                (username, hash_password(password), _now()),
            )
            conn.commit()
            return {"id": cur.lastrowid, "username": username}
        except sqlite3.IntegrityError:
            return None
        finally:
            conn.close()


def authenticate_user(username: str, password: str) -> dict | None:
    with _db_lock:
        conn = _connect()
        try:
            row = conn.execute(
                "SELECT id, username, password_hash FROM users WHERE username = ? COLLATE NOCASE",
                (username.strip(),),
            ).fetchone()
            if not row or not verify_password(password, row["password_hash"]):
                return None
            return {"id": row["id"], "username": row["username"]}
        finally:
            conn.close()


def create_session(user_id: int) -> str:
    token = secrets.token_urlsafe(32)
    expires = (datetime.now(timezone.utc) + timedelta(days=SESSION_DAYS)).isoformat()
    with _db_lock:
        conn = _connect()
        try:
            conn.execute(
                "INSERT INTO sessions (token, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)",
                (token, user_id, expires, _now()),
            )
            conn.commit()
            return token
        finally:
            conn.close()


def delete_session(token: str) -> None:
    with _db_lock:
        conn = _connect()
        try:
            conn.execute("DELETE FROM sessions WHERE token = ?", (token,))
            conn.commit()
        finally:
            conn.close()


def get_user_by_token(token: str) -> dict | None:
    if not token:
        return None

    with _db_lock:
        conn = _connect()
        try:
            row = conn.execute(
                """
                SELECT u.id, u.username, s.expires_at
                FROM sessions s
                JOIN users u ON u.id = s.user_id
                WHERE s.token = ?
                """,
                (token,),
            ).fetchone()
            if not row:
                return None

            expires = datetime.fromisoformat(row["expires_at"])
            if expires.tzinfo is None:
                expires = expires.replace(tzinfo=timezone.utc)
            if expires < datetime.now(timezone.utc):
                conn.execute("DELETE FROM sessions WHERE token = ?", (token,))
                conn.commit()
                return None

            return {"id": row["id"], "username": row["username"]}
        finally:
            conn.close()


def list_chats(user_id: int) -> list[dict]:
    with _db_lock:
        conn = _connect()
        try:
            rows = conn.execute(
                """
                SELECT id, title, updated_at
                FROM chats
                WHERE user_id = ?
                ORDER BY updated_at DESC
                """,
                (user_id,),
            ).fetchall()
            return [dict(row) for row in rows]
        finally:
            conn.close()


def get_chat(user_id: int, chat_id: int) -> dict | None:
    with _db_lock:
        conn = _connect()
        try:
            row = conn.execute(
                "SELECT id, title, messages, created_at, updated_at FROM chats WHERE id = ? AND user_id = ?",
                (chat_id, user_id),
            ).fetchone()
            if not row:
                return None
            data = dict(row)
            data["messages"] = json.loads(data["messages"])
            return data
        finally:
            conn.close()


def create_chat(user_id: int, title: str, messages: list) -> dict:
    now = _now()
    payload = json.dumps(messages, ensure_ascii=False)
    with _db_lock:
        conn = _connect()
        try:
            cur = conn.execute(
                """
                INSERT INTO chats (user_id, title, messages, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?)
                """,
                (user_id, title, payload, now, now),
            )
            conn.commit()
            return {
                "id": cur.lastrowid,
                "title": title,
                "messages": messages,
                "created_at": now,
                "updated_at": now,
            }
        finally:
            conn.close()


def update_chat(user_id: int, chat_id: int, title: str | None, messages: list) -> dict | None:
    now = _now()
    payload = json.dumps(messages, ensure_ascii=False)
    with _db_lock:
        conn = _connect()
        try:
            if title:
                conn.execute(
                    """
                    UPDATE chats SET title = ?, messages = ?, updated_at = ?
                    WHERE id = ? AND user_id = ?
                    """,
                    (title, payload, now, chat_id, user_id),
                )
            else:
                conn.execute(
                    """
                    UPDATE chats SET messages = ?, updated_at = ?
                    WHERE id = ? AND user_id = ?
                    """,
                    (payload, now, chat_id, user_id),
                )
            conn.commit()
            return get_chat(user_id, chat_id)
        finally:
            conn.close()


def delete_chat(user_id: int, chat_id: int) -> bool:
    with _db_lock:
        conn = _connect()
        try:
            cur = conn.execute("DELETE FROM chats WHERE id = ? AND user_id = ?", (chat_id, user_id))
            conn.commit()
            return cur.rowcount > 0
        finally:
            conn.close()


def delete_all_chats(user_id: int) -> None:
    with _db_lock:
        conn = _connect()
        try:
            conn.execute("DELETE FROM chats WHERE user_id = ?", (user_id,))
            conn.commit()
        finally:
            conn.close()
