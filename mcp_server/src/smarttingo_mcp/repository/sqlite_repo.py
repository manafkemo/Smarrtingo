from __future__ import annotations

import json
import sqlite3
import threading
import time
from contextlib import contextmanager
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Iterator

from ..models import (
    DEFAULT_TASK_CATEGORIES,
    HabitCategoryModel,
    HabitCompletionModel,
    HabitModel,
    ProductivitySummaryModel,
    RepeatConfigModel,
    TaskCategoryModel,
    TaskModel,
    UserProfileModel,
    UserSnapshotModel,
    utc_now_iso,
)
from ..recurrence import get_next_occurrence, parse_iso_datetime
from ..security import (
    constant_time_equals,
    generate_mcp_slug,
    generate_mcp_token,
    generate_user_id,
    hash_password,
    hash_secret,
    token_prefix,
    verify_password,
)
from .base import DuplicateEmailError, NotFoundError, SmarttingoRepository


class SqliteSmarttingoRepository(SmarttingoRepository):
    def __init__(self, db_path: str) -> None:
        self._db_path = db_path
        self._lock = threading.RLock()
        Path(db_path).parent.mkdir(parents=True, exist_ok=True)
        self._init_schema()

    @contextmanager
    def _conn(self) -> Iterator[sqlite3.Connection]:
        with self._lock:
            conn = sqlite3.connect(self._db_path, timeout=30.0, check_same_thread=False)
            conn.row_factory = sqlite3.Row
            conn.execute("PRAGMA foreign_keys = ON;")
            conn.execute("PRAGMA busy_timeout = 5000;")
            conn.execute("PRAGMA journal_mode = WAL;")
            try:
                yield conn
                conn.commit()
            except Exception:
                conn.rollback()
                raise
            finally:
                conn.close()

    def _init_schema(self) -> None:
        with self._conn() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS users (
                    id TEXT PRIMARY KEY,
                    full_name TEXT NOT NULL,
                    email TEXT UNIQUE,
                    password_hash TEXT,
                    is_guest INTEGER NOT NULL DEFAULT 1,
                    device_id TEXT UNIQUE,
                    mcp_slug TEXT NOT NULL UNIQUE,
                    mcp_token_hash TEXT NOT NULL UNIQUE,
                    mcp_token_prefix TEXT NOT NULL,
                    active INTEGER NOT NULL DEFAULT 1,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS task_categories (
                    user_id TEXT NOT NULL,
                    id TEXT NOT NULL,
                    name TEXT NOT NULL,
                    icon_code_point INTEGER NOT NULL,
                    icon_font_family TEXT,
                    icon_font_package TEXT,
                    color_value INTEGER NOT NULL,
                    position INTEGER NOT NULL DEFAULT 0,
                    PRIMARY KEY (user_id, id),
                    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS tasks (
                    user_id TEXT NOT NULL,
                    id TEXT NOT NULL,
                    title TEXT NOT NULL,
                    description TEXT NOT NULL DEFAULT '',
                    priority INTEGER NOT NULL DEFAULT 0,
                    category_json TEXT NOT NULL,
                    is_completed INTEGER NOT NULL DEFAULT 0,
                    due_date TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    end_time TEXT,
                    completed_at TEXT,
                    media_paths_json TEXT NOT NULL DEFAULT '[]',
                    subtasks_json TEXT NOT NULL DEFAULT '[]',
                    repeat_config_json TEXT,
                    is_pinned INTEGER NOT NULL DEFAULT 0,
                    PRIMARY KEY (user_id, id),
                    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
                );

                CREATE INDEX IF NOT EXISTS idx_tasks_user_completed
                    ON tasks(user_id, is_completed, is_pinned);

                CREATE TABLE IF NOT EXISTS habits (
                    user_id TEXT NOT NULL,
                    id TEXT NOT NULL,
                    name TEXT NOT NULL,
                    category TEXT,
                    daily_target INTEGER NOT NULL DEFAULT 1,
                    frequency INTEGER NOT NULL DEFAULT 0,
                    selected_days_json TEXT NOT NULL DEFAULT '[1,2,3,4,5,6,7]',
                    color_value INTEGER NOT NULL,
                    icon_code_point INTEGER NOT NULL,
                    created_at TEXT NOT NULL,
                    PRIMARY KEY (user_id, id),
                    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS habit_categories (
                    user_id TEXT NOT NULL,
                    id TEXT NOT NULL,
                    name TEXT NOT NULL,
                    icon_code_point INTEGER NOT NULL,
                    PRIMARY KEY (user_id, id),
                    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS habit_completions (
                    user_id TEXT NOT NULL,
                    habit_id TEXT NOT NULL,
                    completion_date TEXT NOT NULL,
                    current_value INTEGER NOT NULL DEFAULT 1,
                    status INTEGER NOT NULL DEFAULT 0,
                    PRIMARY KEY (user_id, habit_id, completion_date),
                    FOREIGN KEY (user_id, habit_id) REFERENCES habits(user_id, id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS user_tokens (
                    token_hash TEXT PRIMARY KEY,
                    user_id TEXT NOT NULL,
                    device_id TEXT,
                    created_at TEXT NOT NULL,
                    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
                );

                CREATE INDEX IF NOT EXISTS idx_user_tokens_user
                    ON user_tokens(user_id);
                """
            )

    @staticmethod
    def _row_to_user(row: sqlite3.Row) -> UserProfileModel:
        return UserProfileModel(
            id=row["id"],
            fullName=row["full_name"],
            email=row["email"],
            isGuest=bool(row["is_guest"]),
            deviceId=row["device_id"],
            mcpSlug=row["mcp_slug"],
            mcpTokenPrefix=row["mcp_token_prefix"],
            createdAt=row["created_at"],
        )

    def _seed_default_categories(self, conn: sqlite3.Connection, user_id: str) -> None:
        for pos, cat in enumerate(DEFAULT_TASK_CATEGORIES):
            conn.execute(
                """
                INSERT OR IGNORE INTO task_categories
                    (user_id, id, name, icon_code_point, icon_font_family, icon_font_package, color_value, position)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    user_id,
                    cat.id,
                    cat.name,
                    cat.iconCodePoint,
                    cat.iconFontFamily,
                    cat.iconFontPackage,
                    cat.colorValue,
                    pos,
                ),
            )

    def _find_verified_guest(
        self, conn: sqlite3.Connection, device_id: str | None, guest_token: str | None
    ) -> sqlite3.Row | None:
        if not device_id or not guest_token:
            return None
        cleaned_token = guest_token.strip()
        if not cleaned_token.startswith("smt_tok_"):
            return None
        guest_row = conn.execute(
            "SELECT * FROM users WHERE device_id = ? AND is_guest = 1 AND active = 1",
            (device_id.strip(),),
        ).fetchone()
        if guest_row is None:
            return None
        if not constant_time_equals(guest_row["mcp_token_hash"], hash_secret(cleaned_token)):
            return None
        return guest_row

    def register_user(
        self,
        *,
        full_name: str,
        email: str,
        password: str,
        device_id: str | None = None,
        guest_token: str | None = None,
    ) -> tuple[UserProfileModel, str]:
        normalized_email = email.strip().lower()
        now = utc_now_iso()
        pwd_hash = hash_password(password)

        with self._conn() as conn:
            existing_email = conn.execute(
                "SELECT id FROM users WHERE lower(email) = ?",
                (normalized_email,),
            ).fetchone()
            if existing_email is not None:
                raise DuplicateEmailError("An account with this email already exists.")

            # Upgrade guest account ONLY when caller proves ownership via the guest's active token.
            guest_row = self._find_verified_guest(conn, device_id, guest_token)
            if guest_row is not None:
                raw_token = generate_mcp_token()
                conn.execute(
                    """
                    UPDATE users
                    SET full_name = ?, email = ?, password_hash = ?, is_guest = 0,
                        mcp_token_hash = ?, mcp_token_prefix = ?, updated_at = ?
                    WHERE id = ?
                    """,
                    (
                        full_name.strip(),
                        normalized_email,
                        pwd_hash,
                        hash_secret(raw_token),
                        token_prefix(raw_token),
                        now,
                        guest_row["id"],
                    ),
                )
                updated = conn.execute(
                    "SELECT * FROM users WHERE id = ?",
                    (guest_row["id"],),
                ).fetchone()
                assert updated is not None
                return self._row_to_user(updated), raw_token

            # Never claim another guest's device_id column if unverified
            bind_device_id = (
                device_id.strip()
                if device_id
                and conn.execute(
                    "SELECT 1 FROM users WHERE device_id = ?", (device_id.strip(),)
                ).fetchone()
                is None
                else None
            )

            user_id = generate_user_id()
            slug = generate_mcp_slug()
            raw_token = generate_mcp_token()
            conn.execute(
                """
                INSERT INTO users
                    (id, full_name, email, password_hash, is_guest, device_id,
                     mcp_slug, mcp_token_hash, mcp_token_prefix, active, created_at, updated_at)
                VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?, 1, ?, ?)
                """,
                (
                    user_id,
                    full_name.strip(),
                    normalized_email,
                    pwd_hash,
                    bind_device_id,
                    slug,
                    hash_secret(raw_token),
                    token_prefix(raw_token),
                    now,
                    now,
                ),
            )
            self._seed_default_categories(conn, user_id)
            row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
            assert row is not None
            return self._row_to_user(row), raw_token

    def authenticate_user(self, *, email: str, password: str) -> UserProfileModel | None:
        normalized_email = email.strip().lower()
        with self._conn() as conn:
            row = conn.execute(
                "SELECT * FROM users WHERE lower(email) = ? AND active = 1",
                (normalized_email,),
            ).fetchone()
            if row is None or not row["password_hash"]:
                return None
            if not verify_password(password, row["password_hash"]):
                return None
            return self._row_to_user(row)

    def provision_guest_user(
        self, *, device_id: str, full_name: str = "Smarttingo User"
    ) -> tuple[UserProfileModel, str | None]:
        cleaned_device = device_id.strip()
        with self._conn() as conn:
            existing = conn.execute(
                "SELECT * FROM users WHERE device_id = ? AND active = 1",
                (cleaned_device,),
            ).fetchone()
            if existing is not None:
                return self._row_to_user(existing), None

            user_id = generate_user_id()
            slug = generate_mcp_slug()
            raw_token = generate_mcp_token()
            now = utc_now_iso()
            conn.execute(
                """
                INSERT INTO users
                    (id, full_name, email, password_hash, is_guest, device_id,
                     mcp_slug, mcp_token_hash, mcp_token_prefix, active, created_at, updated_at)
                VALUES (?, ?, NULL, NULL, 1, ?, ?, ?, ?, 1, ?, ?)
                """,
                (
                    user_id,
                    full_name.strip() or "Smarttingo User",
                    cleaned_device,
                    slug,
                    hash_secret(raw_token),
                    token_prefix(raw_token),
                    now,
                    now,
                ),
            )
            self._seed_default_categories(conn, user_id)
            row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
            assert row is not None
            return self._row_to_user(row), raw_token

    def ensure_external_user(
        self,
        *,
        external_id: str,
        full_name: str,
        email: str | None = None,
        device_id: str | None = None,
        guest_token: str | None = None,
        issue_fresh_token: bool = True,
    ) -> tuple[UserProfileModel, str | None]:
        ext_id = external_id.strip()
        norm_email = email.strip().lower() if email else None
        clean_name = full_name.strip() or "Smarttingo User"
        now = utc_now_iso()

        with self._conn() as conn:
            existing = conn.execute(
                "SELECT * FROM users WHERE id = ?",
                (ext_id,),
            ).fetchone()

            if existing is not None:
                raw_token = generate_mcp_token() if issue_fresh_token else None
                conn.execute(
                    """
                    UPDATE users
                    SET full_name = ?,
                        email = COALESCE(?, email),
                        is_guest = 0,
                        active = 1,
                        updated_at = ?
                    WHERE id = ?
                    """,
                    (
                        clean_name,
                        norm_email,
                        now,
                        ext_id,
                    ),
                )
                if raw_token is not None:
                    cleaned_dev = device_id.strip() if device_id and device_id.strip() else None
                    if cleaned_dev is not None:
                        conn.execute(
                            "DELETE FROM user_tokens WHERE user_id = ? AND device_id = ?",
                            (ext_id, cleaned_dev),
                        )
                    conn.execute(
                        """
                        INSERT INTO user_tokens (token_hash, user_id, device_id, created_at)
                        VALUES (?, ?, ?, ?)
                        """,
                        (hash_secret(raw_token), ext_id, cleaned_dev, now),
                    )
                updated = conn.execute("SELECT * FROM users WHERE id = ?", (ext_id,)).fetchone()
                assert updated is not None
                return self._row_to_user(updated), raw_token

            # Upgrade guest workspace ONLY if valid guest_token proves ownership
            guest_row = self._find_verified_guest(conn, device_id, guest_token)
            if guest_row is not None:
                old_id = guest_row["id"]
                preserved_slug = guest_row["mcp_slug"]
                raw_token = generate_mcp_token()
                conn.execute(
                    "UPDATE users SET mcp_slug = ?, mcp_token_hash = ? WHERE id = ?",
                    (f"__migrating_{old_id}", f"__migrating_{old_id}", old_id),
                )
                conn.execute(
                    """
                    INSERT INTO users
                        (id, full_name, email, password_hash, is_guest, device_id,
                         mcp_slug, mcp_token_hash, mcp_token_prefix, active, created_at, updated_at)
                    VALUES (?, ?, ?, NULL, 0, NULL, ?, ?, ?, 1, ?, ?)
                    """,
                    (
                        ext_id,
                        clean_name,
                        norm_email,
                        preserved_slug,
                        hash_secret(raw_token),
                        token_prefix(raw_token),
                        guest_row["created_at"],
                        now,
                    ),
                )
                conn.execute("UPDATE task_categories SET user_id = ? WHERE user_id = ?", (ext_id, old_id))
                conn.execute("UPDATE tasks SET user_id = ? WHERE user_id = ?", (ext_id, old_id))
                conn.execute("UPDATE habits SET user_id = ? WHERE user_id = ?", (ext_id, old_id))
                conn.execute("UPDATE habit_categories SET user_id = ? WHERE user_id = ?", (ext_id, old_id))
                conn.execute("UPDATE habit_completions SET user_id = ? WHERE user_id = ?", (ext_id, old_id))
                conn.execute("DELETE FROM users WHERE id = ?", (old_id,))
                row = conn.execute("SELECT * FROM users WHERE id = ?", (ext_id,)).fetchone()
                assert row is not None
                return self._row_to_user(row), raw_token

            bind_device_id = (
                device_id.strip()
                if device_id
                and conn.execute(
                    "SELECT 1 FROM users WHERE device_id = ?", (device_id.strip(),)
                ).fetchone()
                is None
                else None
            )

            slug = generate_mcp_slug()
            raw_token = generate_mcp_token()
            conn.execute(
                """
                INSERT INTO users
                    (id, full_name, email, password_hash, is_guest, device_id,
                     mcp_slug, mcp_token_hash, mcp_token_prefix, active, created_at, updated_at)
                VALUES (?, ?, ?, NULL, 0, ?, ?, ?, ?, 1, ?, ?)
                """,
                (
                    ext_id,
                    clean_name,
                    norm_email,
                    bind_device_id,
                    slug,
                    hash_secret(raw_token),
                    token_prefix(raw_token),
                    now,
                    now,
                ),
            )
            self._seed_default_categories(conn, ext_id)
            row = conn.execute("SELECT * FROM users WHERE id = ?", (ext_id,)).fetchone()
            assert row is not None
            return self._row_to_user(row), raw_token

    def get_user(self, user_id: str) -> UserProfileModel | None:
        with self._conn() as conn:
            row = conn.execute(
                "SELECT * FROM users WHERE id = ? AND active = 1",
                (user_id,),
            ).fetchone()
            return self._row_to_user(row) if row is not None else None

    def update_user_profile(
        self, user_id: str, *, full_name: str | None = None, email: str | None = None
    ) -> UserProfileModel:
        with self._conn() as conn:
            row = conn.execute(
                "SELECT * FROM users WHERE id = ? AND active = 1",
                (user_id,),
            ).fetchone()
            if row is None:
                raise NotFoundError("User not found.")

            new_name = full_name.strip() if full_name is not None else row["full_name"]
            new_email = email.strip().lower() if email is not None else row["email"]
            if new_email and new_email != row["email"]:
                dup = conn.execute(
                    "SELECT id FROM users WHERE lower(email) = ? AND id != ?",
                    (new_email, user_id),
                ).fetchone()
                if dup is not None:
                    raise DuplicateEmailError("An account with this email already exists.")

            conn.execute(
                "UPDATE users SET full_name = ?, email = ?, updated_at = ? WHERE id = ?",
                (new_name, new_email, utc_now_iso(), user_id),
            )
            updated = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
            assert updated is not None
            return self._row_to_user(updated)

    def delete_user(self, user_id: str) -> None:
        with self._conn() as conn:
            conn.execute("DELETE FROM users WHERE id = ?", (user_id,))

    def resolve_mcp_token(self, token: str) -> UserProfileModel | None:
        cleaned = token.strip()
        if not cleaned or not cleaned.startswith("smt_tok_"):
            return None
        digest = hash_secret(cleaned)
        with self._conn() as conn:
            row = conn.execute(
                "SELECT * FROM users WHERE mcp_token_hash = ? AND active = 1",
                (digest,),
            ).fetchone()
            if row is not None and constant_time_equals(row["mcp_token_hash"], digest):
                return self._row_to_user(row)

            tok_row = conn.execute(
                """
                SELECT u.*, ut.token_hash AS tok_hash
                FROM user_tokens ut
                JOIN users u ON u.id = ut.user_id
                WHERE ut.token_hash = ? AND u.active = 1
                """,
                (digest,),
            ).fetchone()
            if tok_row is not None and constant_time_equals(tok_row["tok_hash"], digest):
                return self._row_to_user(tok_row)
            return None

    def resolve_mcp_slug(self, mcp_slug: str) -> UserProfileModel | None:
        cleaned = mcp_slug.strip()
        if not cleaned or not cleaned.startswith("smt_u_"):
            return None
        with self._conn() as conn:
            row = conn.execute(
                "SELECT * FROM users WHERE mcp_slug = ? AND active = 1",
                (cleaned,),
            ).fetchone()
            if row is None or not constant_time_equals(row["mcp_slug"], cleaned):
                return None
            return self._row_to_user(row)

    def rotate_mcp_credentials(
        self, user_id: str, *, rotate_slug: bool = True, rotate_token: bool = True
    ) -> tuple[UserProfileModel, str | None]:
        with self._conn() as conn:
            row = conn.execute(
                "SELECT * FROM users WHERE id = ? AND active = 1",
                (user_id,),
            ).fetchone()
            if row is None:
                raise NotFoundError("User not found.")

            new_slug = generate_mcp_slug() if rotate_slug else row["mcp_slug"]
            raw_token = generate_mcp_token() if rotate_token else None
            new_token_hash = hash_secret(raw_token) if raw_token else row["mcp_token_hash"]
            new_token_prefix = token_prefix(raw_token) if raw_token else row["mcp_token_prefix"]

            if rotate_token:
                conn.execute("DELETE FROM user_tokens WHERE user_id = ?", (user_id,))
            conn.execute(
                """
                UPDATE users
                SET mcp_slug = ?, mcp_token_hash = ?, mcp_token_prefix = ?, updated_at = ?
                WHERE id = ?
                """,
                (new_slug, new_token_hash, new_token_prefix, utc_now_iso(), user_id),
            )
            updated = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
            assert updated is not None
            return self._row_to_user(updated), raw_token

    # --- Task Categories ---

    @staticmethod
    def _row_to_task_category(row: sqlite3.Row) -> TaskCategoryModel:
        return TaskCategoryModel(
            id=row["id"],
            name=row["name"],
            iconCodePoint=row["icon_code_point"],
            iconFontFamily=row["icon_font_family"],
            iconFontPackage=row["icon_font_package"],
            colorValue=row["color_value"],
        )

    def list_task_categories(self, user_id: str) -> list[TaskCategoryModel]:
        with self._conn() as conn:
            rows = conn.execute(
                "SELECT * FROM task_categories WHERE user_id = ? ORDER BY position ASC, name ASC",
                (user_id,),
            ).fetchall()
            return [self._row_to_task_category(r) for r in rows]

    def upsert_task_category(self, user_id: str, category: TaskCategoryModel) -> TaskCategoryModel:
        with self._conn() as conn:
            max_pos_row = conn.execute(
                "SELECT COALESCE(MAX(position), -1) AS max_pos FROM task_categories WHERE user_id = ?",
                (user_id,),
            ).fetchone()
            next_pos = (max_pos_row["max_pos"] if max_pos_row else -1) + 1
            conn.execute(
                """
                INSERT INTO task_categories
                    (user_id, id, name, icon_code_point, icon_font_family, icon_font_package, color_value, position)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(user_id, id) DO UPDATE SET
                    name = excluded.name,
                    icon_code_point = excluded.icon_code_point,
                    icon_font_family = excluded.icon_font_family,
                    icon_font_package = excluded.icon_font_package,
                    color_value = excluded.color_value
                """,
                (
                    user_id,
                    category.id,
                    category.name,
                    category.iconCodePoint,
                    category.iconFontFamily,
                    category.iconFontPackage,
                    category.colorValue,
                    next_pos,
                ),
            )
            return category

    def delete_task_category(self, user_id: str, category_id: str) -> bool:
        with self._conn() as conn:
            cur = conn.execute(
                "DELETE FROM task_categories WHERE user_id = ? AND id = ?",
                (user_id, category_id),
            )
            return cur.rowcount > 0

    # --- Tasks ---

    @staticmethod
    def _row_to_task(row: sqlite3.Row) -> TaskModel:
        repeat_raw = row["repeat_config_json"]
        return TaskModel(
            id=row["id"],
            title=row["title"],
            description=row["description"],
            priority=row["priority"],
            category=TaskCategoryModel.model_validate(json.loads(row["category_json"])),
            isCompleted=bool(row["is_completed"]),
            date=row["due_date"],
            createdAt=row["created_at"],
            endTime=row["end_time"],
            completedAt=row["completed_at"],
            mediaPaths=json.loads(row["media_paths_json"]),
            subtasks=json.loads(row["subtasks_json"]),
            repeatConfig=json.loads(repeat_raw) if repeat_raw else None,
            isPinned=bool(row["is_pinned"]),
        )

    @staticmethod
    def _task_status(task: TaskModel, now: datetime) -> str:
        if task.isCompleted:
            return "completed"
        due = parse_iso_datetime(task.date)
        due_local_day = (due.year, due.month, due.day)
        now_day = (now.year, now.month, now.day)
        if due.replace(tzinfo=None) < now.replace(tzinfo=None) and due_local_day != now_day:
            return "overdue"
        return "pending"

    def list_tasks(
        self,
        user_id: str,
        *,
        status: str | None = None,
        category_id: str | None = None,
        priority: int | None = None,
        search: str | None = None,
        pinned_only: bool = False,
    ) -> list[TaskModel]:
        with self._conn() as conn:
            rows = conn.execute(
                "SELECT * FROM tasks WHERE user_id = ? ORDER BY is_pinned DESC, due_date ASC",
                (user_id,),
            ).fetchall()
            tasks = [self._row_to_task(r) for r in rows]

        now = datetime.now(timezone.utc)
        filtered: list[TaskModel] = []
        search_lower = search.strip().lower() if search else None

        for task in tasks:
            if pinned_only and not task.isPinned:
                continue
            if priority is not None and task.priority != priority:
                continue
            if category_id:
                if category_id == "today":
                    due = parse_iso_datetime(task.date)
                    if (due.year, due.month, due.day) != (now.year, now.month, now.day) or task.isCompleted:
                        continue
                elif category_id == "completed":
                    if not task.isCompleted:
                        continue
                elif task.category.id != category_id:
                    continue
            if status:
                task_stat = self._task_status(task, now)
                if status == "today":
                    due = parse_iso_datetime(task.date)
                    if (due.year, due.month, due.day) != (now.year, now.month, now.day) or task.isCompleted:
                        continue
                elif task_stat != status:
                    continue
            if search_lower:
                if search_lower not in task.title.lower() and search_lower not in task.description.lower():
                    continue
            filtered.append(task)

        return filtered

    def get_task(self, user_id: str, task_id: str) -> TaskModel | None:
        with self._conn() as conn:
            row = conn.execute(
                "SELECT * FROM tasks WHERE user_id = ? AND id = ?",
                (user_id, task_id),
            ).fetchone()
            return self._row_to_task(row) if row is not None else None

    def _upsert_task_conn(self, conn: sqlite3.Connection, user_id: str, task: TaskModel) -> TaskModel:
        conn.execute(
            """
            INSERT INTO tasks (
                user_id, id, title, description, priority, category_json,
                is_completed, due_date, created_at, end_time, completed_at,
                media_paths_json, subtasks_json, repeat_config_json, is_pinned
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(user_id, id) DO UPDATE SET
                title = excluded.title,
                description = excluded.description,
                priority = excluded.priority,
                category_json = excluded.category_json,
                is_completed = excluded.is_completed,
                due_date = excluded.due_date,
                end_time = excluded.end_time,
                completed_at = excluded.completed_at,
                media_paths_json = excluded.media_paths_json,
                subtasks_json = excluded.subtasks_json,
                repeat_config_json = excluded.repeat_config_json,
                is_pinned = excluded.is_pinned
            """,
            (
                user_id,
                task.id,
                task.title,
                task.description,
                task.priority,
                json.dumps(task.category.model_dump()),
                int(task.isCompleted),
                task.date,
                task.createdAt,
                task.endTime,
                task.completedAt,
                json.dumps(task.mediaPaths),
                json.dumps([s.model_dump() for s in task.subtasks]),
                json.dumps(task.repeatConfig.model_dump()) if task.repeatConfig else None,
                int(task.isPinned),
            ),
        )
        return task

    def upsert_task(self, user_id: str, task: TaskModel) -> TaskModel:
        with self._conn() as conn:
            return self._upsert_task_conn(conn, user_id, task)

    def delete_task(self, user_id: str, task_id: str) -> bool:
        with self._conn() as conn:
            cur = conn.execute(
                "DELETE FROM tasks WHERE user_id = ? AND id = ?",
                (user_id, task_id),
            )
            return cur.rowcount > 0

    def set_task_completion(
        self, user_id: str, task_id: str, *, completed: bool
    ) -> tuple[TaskModel, TaskModel | None]:
        with self._conn() as conn:
            row = conn.execute(
                "SELECT * FROM tasks WHERE user_id = ? AND id = ?",
                (user_id, task_id),
            ).fetchone()
            if row is None:
                raise NotFoundError(f"Task '{task_id}' not found.")
            task = self._row_to_task(row)
            now_iso = utc_now_iso()

            next_task: TaskModel | None = None
            updated_repeat = task.repeatConfig

            if completed and not task.isCompleted and task.repeatConfig is not None:
                next_due = get_next_occurrence(task)
                if next_due is not None:
                    new_end_time: str | None = None
                    if task.endTime:
                        delta = parse_iso_datetime(task.endTime) - parse_iso_datetime(task.date)
                        new_end_time = (parse_iso_datetime(next_due) + delta).isoformat()

                    next_cfg = task.repeatConfig
                    if next_cfg.occurrences is not None:
                        next_cfg = RepeatConfigModel(
                            frequency=next_cfg.frequency,
                            repeatOn=next_cfg.repeatOn,
                            repeatMonths=next_cfg.repeatMonths,
                            interval=next_cfg.interval,
                            endDate=next_cfg.endDate,
                            occurrences=next_cfg.occurrences - 1,
                        )

                    next_task = TaskModel(
                        id=f"{int(time.time() * 1000)}_repeat",
                        title=task.title,
                        description=task.description,
                        priority=task.priority,
                        category=task.category,
                        isCompleted=False,
                        date=next_due,
                        createdAt=now_iso,
                        endTime=new_end_time,
                        completedAt=None,
                        mediaPaths=task.mediaPaths,
                        subtasks=[s.model_copy(update={"isCompleted": False}) for s in task.subtasks],
                        repeatConfig=next_cfg,
                        isPinned=task.isPinned,
                    )
                    self._upsert_task_conn(conn, user_id, next_task)
                    updated_repeat = None

            updated = task.model_copy(
                update={
                    "isCompleted": completed,
                    "completedAt": now_iso if completed else None,
                    "repeatConfig": updated_repeat,
                }
            )
            self._upsert_task_conn(conn, user_id, updated)
            return updated, next_task

    # --- Habits ---

    @staticmethod
    def _row_to_habit(row: sqlite3.Row) -> HabitModel:
        return HabitModel(
            id=row["id"],
            name=row["name"],
            category=row["category"],
            dailyTarget=row["daily_target"],
            frequency=row["frequency"],
            selectedDays=json.loads(row["selected_days_json"]),
            colorValue=row["color_value"],
            iconCodePoint=row["icon_code_point"],
            createdAt=row["created_at"],
        )

    def list_habits(self, user_id: str, *, category: str | None = None) -> list[HabitModel]:
        with self._conn() as conn:
            if category is not None:
                rows = conn.execute(
                    "SELECT * FROM habits WHERE user_id = ? AND lower(category) = lower(?) ORDER BY created_at ASC",
                    (user_id, category),
                ).fetchall()
            else:
                rows = conn.execute(
                    "SELECT * FROM habits WHERE user_id = ? ORDER BY created_at ASC",
                    (user_id,),
                ).fetchall()
            return [self._row_to_habit(r) for r in rows]

    def get_habit(self, user_id: str, habit_id: str) -> HabitModel | None:
        with self._conn() as conn:
            row = conn.execute(
                "SELECT * FROM habits WHERE user_id = ? AND id = ?",
                (user_id, habit_id),
            ).fetchone()
            return self._row_to_habit(row) if row is not None else None

    def upsert_habit(self, user_id: str, habit: HabitModel) -> HabitModel:
        with self._conn() as conn:
            conn.execute(
                """
                INSERT INTO habits (
                    user_id, id, name, category, daily_target, frequency,
                    selected_days_json, color_value, icon_code_point, created_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(user_id, id) DO UPDATE SET
                    name = excluded.name,
                    category = excluded.category,
                    daily_target = excluded.daily_target,
                    frequency = excluded.frequency,
                    selected_days_json = excluded.selected_days_json,
                    color_value = excluded.color_value,
                    icon_code_point = excluded.icon_code_point
                """,
                (
                    user_id,
                    habit.id,
                    habit.name,
                    habit.category,
                    habit.dailyTarget,
                    habit.frequency,
                    json.dumps(habit.selectedDays),
                    habit.colorValue,
                    habit.iconCodePoint,
                    habit.createdAt,
                ),
            )
            return habit

    def delete_habit(self, user_id: str, habit_id: str) -> bool:
        with self._conn() as conn:
            cur = conn.execute(
                "DELETE FROM habits WHERE user_id = ? AND id = ?",
                (user_id, habit_id),
            )
            return cur.rowcount > 0

    def list_habit_categories(self, user_id: str) -> list[HabitCategoryModel]:
        with self._conn() as conn:
            rows = conn.execute(
                "SELECT * FROM habit_categories WHERE user_id = ? ORDER BY name ASC",
                (user_id,),
            ).fetchall()
            return [
                HabitCategoryModel(
                    id=r["id"],
                    name=r["name"],
                    iconCodePoint=r["icon_code_point"],
                )
                for r in rows
            ]

    def upsert_habit_category(
        self, user_id: str, category: HabitCategoryModel
    ) -> HabitCategoryModel:
        with self._conn() as conn:
            conn.execute(
                """
                INSERT INTO habit_categories (user_id, id, name, icon_code_point)
                VALUES (?, ?, ?, ?)
                ON CONFLICT(user_id, id) DO UPDATE SET
                    name = excluded.name,
                    icon_code_point = excluded.icon_code_point
                """,
                (user_id, category.id, category.name, category.iconCodePoint),
            )
            return category

    def delete_habit_category(self, user_id: str, category_id: str) -> bool:
        with self._conn() as conn:
            cur = conn.execute(
                "DELETE FROM habit_categories WHERE user_id = ? AND id = ?",
                (user_id, category_id),
            )
            return cur.rowcount > 0

    def list_habit_completions(
        self, user_id: str, *, habit_id: str | None = None
    ) -> list[HabitCompletionModel]:
        with self._conn() as conn:
            if habit_id:
                rows = conn.execute(
                    "SELECT * FROM habit_completions WHERE user_id = ? AND habit_id = ? ORDER BY completion_date DESC",
                    (user_id, habit_id),
                ).fetchall()
            else:
                rows = conn.execute(
                    "SELECT * FROM habit_completions WHERE user_id = ? ORDER BY completion_date DESC",
                    (user_id,),
                ).fetchall()
            return [
                HabitCompletionModel(
                    habitId=r["habit_id"],
                    date=r["completion_date"],
                    currentValue=r["current_value"],
                    status=r["status"],
                )
                for r in rows
            ]

    @staticmethod
    def _normalize_day_iso(date_iso: str | None) -> str:
        if not date_iso:
            d = datetime.now(timezone.utc).date()
        else:
            d = parse_iso_datetime(date_iso).date()
        return datetime(d.year, d.month, d.day).isoformat()

    def log_habit_progress(
        self,
        user_id: str,
        habit_id: str,
        *,
        date_iso: str | None = None,
        delta: int = 1,
    ) -> HabitCompletionModel | None:
        day_iso = self._normalize_day_iso(date_iso)
        with self._conn() as conn:
            habit_row = conn.execute(
                "SELECT * FROM habits WHERE user_id = ? AND id = ?",
                (user_id, habit_id),
            ).fetchone()
            if habit_row is None:
                raise NotFoundError(f"Habit '{habit_id}' not found.")

            existing = conn.execute(
                """
                SELECT * FROM habit_completions
                WHERE user_id = ? AND habit_id = ? AND completion_date = ?
                """,
                (user_id, habit_id, day_iso),
            ).fetchone()

            current_val = existing["current_value"] if existing is not None else 0
            new_val = current_val + delta
            if new_val <= 0:
                conn.execute(
                    """
                    DELETE FROM habit_completions
                    WHERE user_id = ? AND habit_id = ? AND completion_date = ?
                    """,
                    (user_id, habit_id, day_iso),
                )
                return None

            capped = min(new_val, max(1, habit_row["daily_target"]))
            conn.execute(
                """
                INSERT INTO habit_completions (user_id, habit_id, completion_date, current_value, status)
                VALUES (?, ?, ?, ?, 0)
                ON CONFLICT(user_id, habit_id, completion_date) DO UPDATE SET
                    current_value = excluded.current_value,
                    status = excluded.status
                """,
                (user_id, habit_id, day_iso, capped),
            )
            return HabitCompletionModel(
                habitId=habit_id,
                date=day_iso,
                currentValue=capped,
                status=0,
            )

    # --- Snapshot Sync & Analytics ---

    def export_snapshot(self, user_id: str) -> UserSnapshotModel:
        return UserSnapshotModel(
            tasks=self.list_tasks(user_id),
            taskCategories=self.list_task_categories(user_id),
            habits=self.list_habits(user_id),
            habitCategories=self.list_habit_categories(user_id),
            habitCompletions=self.list_habit_completions(user_id),
            updatedAt=utc_now_iso(),
        )

    def replace_snapshot(self, user_id: str, snapshot: UserSnapshotModel) -> UserSnapshotModel:
        with self._conn() as conn:
            user_exists = conn.execute(
                "SELECT 1 FROM users WHERE id = ? AND active = 1",
                (user_id,),
            ).fetchone()
            if user_exists is None:
                raise NotFoundError("User not found.")

            conn.execute("DELETE FROM task_categories WHERE user_id = ?", (user_id,))
            for pos, cat in enumerate(snapshot.taskCategories):
                conn.execute(
                    """
                    INSERT INTO task_categories
                        (user_id, id, name, icon_code_point, icon_font_family, icon_font_package, color_value, position)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        user_id,
                        cat.id,
                        cat.name,
                        cat.iconCodePoint,
                        cat.iconFontFamily,
                        cat.iconFontPackage,
                        cat.colorValue,
                        pos,
                    ),
                )

            conn.execute("DELETE FROM tasks WHERE user_id = ?", (user_id,))
            for task in snapshot.tasks:
                self._upsert_task_conn(conn, user_id, task)

            conn.execute("DELETE FROM habit_completions WHERE user_id = ?", (user_id,))
            conn.execute("DELETE FROM habit_categories WHERE user_id = ?", (user_id,))
            conn.execute("DELETE FROM habits WHERE user_id = ?", (user_id,))

            for hcat in snapshot.habitCategories:
                conn.execute(
                    """
                    INSERT INTO habit_categories (user_id, id, name, icon_code_point)
                    VALUES (?, ?, ?, ?)
                    """,
                    (user_id, hcat.id, hcat.name, hcat.iconCodePoint),
                )

            habit_ids = set()
            for habit in snapshot.habits:
                habit_ids.add(habit.id)
                conn.execute(
                    """
                    INSERT INTO habits (
                        user_id, id, name, category, daily_target, frequency,
                        selected_days_json, color_value, icon_code_point, created_at
                    )
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        user_id,
                        habit.id,
                        habit.name,
                        habit.category,
                        habit.dailyTarget,
                        habit.frequency,
                        json.dumps(habit.selectedDays),
                        habit.colorValue,
                        habit.iconCodePoint,
                        habit.createdAt,
                    ),
                )

            for comp in snapshot.habitCompletions:
                if comp.habitId not in habit_ids:
                    continue
                day_iso = self._normalize_day_iso(comp.date)
                conn.execute(
                    """
                    INSERT OR REPLACE INTO habit_completions
                        (user_id, habit_id, completion_date, current_value, status)
                    VALUES (?, ?, ?, ?, ?)
                    """,
                    (user_id, comp.habitId, day_iso, comp.currentValue, comp.status),
                )

        return self.export_snapshot(user_id)

    def get_productivity_summary(self, user_id: str) -> ProductivitySummaryModel:
        tasks = self.list_tasks(user_id)
        habits = self.list_habits(user_id)
        completions = self.list_habit_completions(user_id)
        now = datetime.now(timezone.utc)
        today = date(now.year, now.month, now.day)

        total_tasks = len(tasks)
        completed_tasks = sum(1 for t in tasks if t.isCompleted)
        overdue_tasks = sum(1 for t in tasks if self._task_status(t, now) == "overdue")
        pending_tasks = total_tasks - completed_tasks
        completion_rate = round((completed_tasks / total_tasks) * 100, 1) if total_tasks else 0.0

        # Streak calculation matching TaskProvider.currentStreak
        completed_days = {
            parse_iso_datetime(t.completedAt).date()
            for t in tasks
            if t.isCompleted and t.completedAt
        }
        streak = 0
        if today in completed_days or (today - timedelta(days=1)) in completed_days:
            check = today if today in completed_days else (today - timedelta(days=1))
            while check in completed_days:
                streak += 1
                check -= timedelta(days=1)

        priority_names = {0: "None", 1: "Low", 2: "Medium", 3: "High"}
        by_priority: dict[str, float] = {}
        for idx, pname in priority_names.items():
            group = [t for t in tasks if t.priority == idx]
            by_priority[pname] = (
                round((sum(1 for t in group if t.isCompleted) / len(group)) * 100, 1)
                if group
                else 0.0
            )

        by_category: dict[str, float] = {}
        seen_cats: dict[str, list[TaskModel]] = {}
        for t in tasks:
            seen_cats.setdefault(t.category.name, []).append(t)
        for cname, ctasks in seen_cats.items():
            by_category[cname] = round(
                (sum(1 for t in ctasks if t.isCompleted) / len(ctasks)) * 100, 1
            )

        today_prefix = datetime(today.year, today.month, today.day).isoformat()
        comp_today = {c.habitId: c.currentValue for c in completions if c.date == today_prefix}
        habits_completed_today = sum(
            1 for h in habits if comp_today.get(h.id, 0) >= h.dailyTarget
        )

        insights: list[str] = []
        if by_priority.get("High", 0.0) < by_priority.get("Low", 0.0):
            insights.append("High-priority tasks are completed less often than low-priority ones.")
        if by_category:
            lowest_cat = min(by_category.items(), key=lambda kv: kv[1])[0]
            insights.append(f"{lowest_cat} has the lowest completion rate.")
        high_overdue = sum(
            1 for t in tasks if t.priority == 3 and self._task_status(t, now) == "overdue"
        )
        if high_overdue > 0:
            insights.append(f"You have {high_overdue} high-priority tasks overdue.")
        if not insights:
            insights.append("You're doing great! Keep it up.")

        return ProductivitySummaryModel(
            totalTasks=total_tasks,
            completedTasks=completed_tasks,
            pendingTasks=pending_tasks,
            overdueTasks=overdue_tasks,
            completionRatePercent=completion_rate,
            currentTaskStreakDays=streak,
            completionRateByPriority=by_priority,
            completionRateByCategory=by_category,
            totalHabits=len(habits),
            habitsCompletedToday=habits_completed_today,
            insights=insights[:3],
        )
