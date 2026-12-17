from __future__ import annotations

from abc import ABC, abstractmethod

from ..models import (
    HabitCategoryModel,
    HabitCompletionModel,
    HabitModel,
    ProductivitySummaryModel,
    TaskCategoryModel,
    TaskModel,
    UserProfileModel,
    UserSnapshotModel,
)


class DuplicateEmailError(ValueError):
    pass


class NotFoundError(LookupError):
    pass


class SmarttingoRepository(ABC):
    """Persistence contract for Smarttingo multi-tenant data.

    Implementations (SQLite now, Supabase/Postgres later) must enforce strict
    ``user_id`` tenant isolation on every operation.
    """

    @abstractmethod
    def register_user(
        self,
        *,
        full_name: str,
        email: str,
        password: str,
        device_id: str | None = None,
        guest_token: str | None = None,
    ) -> tuple[UserProfileModel, str]:
        """Create (or upgrade verified guest) user and return ``(profile, raw_mcp_token)``."""

    @abstractmethod
    def authenticate_user(self, *, email: str, password: str) -> UserProfileModel | None:
        """Verify email + password and return the user profile if valid."""

    @abstractmethod
    def provision_guest_user(
        self, *, device_id: str, full_name: str = "Smarttingo User"
    ) -> tuple[UserProfileModel, str | None]:
        """Return existing guest user for device_id (token=None) or create new (with raw token)."""

    @abstractmethod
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
        """Provision or update an account authenticated by Better Auth and ensure a unique MCP."""

    @abstractmethod
    def get_user(self, user_id: str) -> UserProfileModel | None:
        pass

    @abstractmethod
    def update_user_profile(
        self, user_id: str, *, full_name: str | None = None, email: str | None = None
    ) -> UserProfileModel:
        pass

    @abstractmethod
    def delete_user(self, user_id: str) -> None:
        pass

    @abstractmethod
    def resolve_mcp_token(self, token: str) -> UserProfileModel | None:
        pass

    @abstractmethod
    def resolve_mcp_slug(self, mcp_slug: str) -> UserProfileModel | None:
        pass

    @abstractmethod
    def rotate_mcp_credentials(
        self, user_id: str, *, rotate_slug: bool = True, rotate_token: bool = True
    ) -> tuple[UserProfileModel, str | None]:
        """Rotate per-user MCP URL slug and/or Bearer token."""

    # --- Task Categories ---

    @abstractmethod
    def list_task_categories(self, user_id: str) -> list[TaskCategoryModel]:
        pass

    @abstractmethod
    def upsert_task_category(self, user_id: str, category: TaskCategoryModel) -> TaskCategoryModel:
        pass

    @abstractmethod
    def delete_task_category(self, user_id: str, category_id: str) -> bool:
        pass

    # --- Tasks ---

    @abstractmethod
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
        pass

    @abstractmethod
    def get_task(self, user_id: str, task_id: str) -> TaskModel | None:
        pass

    @abstractmethod
    def upsert_task(self, user_id: str, task: TaskModel) -> TaskModel:
        pass

    @abstractmethod
    def delete_task(self, user_id: str, task_id: str) -> bool:
        pass

    @abstractmethod
    def set_task_completion(
        self, user_id: str, task_id: str, *, completed: bool
    ) -> tuple[TaskModel, TaskModel | None]:
        """Set completion state; returns ``(updated_task, next_recurring_task)``."""

    # --- Habits ---

    @abstractmethod
    def list_habits(self, user_id: str, *, category: str | None = None) -> list[HabitModel]:
        pass

    @abstractmethod
    def get_habit(self, user_id: str, habit_id: str) -> HabitModel | None:
        pass

    @abstractmethod
    def upsert_habit(self, user_id: str, habit: HabitModel) -> HabitModel:
        pass

    @abstractmethod
    def delete_habit(self, user_id: str, habit_id: str) -> bool:
        pass

    @abstractmethod
    def list_habit_categories(self, user_id: str) -> list[HabitCategoryModel]:
        pass

    @abstractmethod
    def upsert_habit_category(
        self, user_id: str, category: HabitCategoryModel
    ) -> HabitCategoryModel:
        pass

    @abstractmethod
    def delete_habit_category(self, user_id: str, category_id: str) -> bool:
        pass

    @abstractmethod
    def list_habit_completions(
        self, user_id: str, *, habit_id: str | None = None
    ) -> list[HabitCompletionModel]:
        pass

    @abstractmethod
    def log_habit_progress(
        self,
        user_id: str,
        habit_id: str,
        *,
        date_iso: str | None = None,
        delta: int = 1,
    ) -> HabitCompletionModel | None:
        pass

    # --- Sync & Analytics ---

    @abstractmethod
    def export_snapshot(self, user_id: str) -> UserSnapshotModel:
        pass

    @abstractmethod
    def replace_snapshot(self, user_id: str, snapshot: UserSnapshotModel) -> UserSnapshotModel:
        pass

    @abstractmethod
    def get_productivity_summary(self, user_id: str) -> ProductivitySummaryModel:
        pass
