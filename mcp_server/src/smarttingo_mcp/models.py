from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from pydantic import BaseModel, Field, field_validator


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class TaskCategoryModel(BaseModel):
    id: str = Field(min_length=1, max_length=128)
    name: str = Field(min_length=1, max_length=120)
    iconCodePoint: int = Field(ge=0, le=0x10FFFF)
    iconFontFamily: str | None = Field(default="MaterialIcons", max_length=120)
    iconFontPackage: str | None = Field(default=None, max_length=120)
    colorValue: int = Field(ge=0, le=0xFFFFFFFF)


DEFAULT_TASK_CATEGORIES: list[TaskCategoryModel] = [
    TaskCategoryModel(id="personal", name="Personal", iconCodePoint=0xE491, colorValue=0xFF5C6BC0),
    TaskCategoryModel(id="work", name="Work", iconCodePoint=0xE6F4, colorValue=0xFFEF5350),
    TaskCategoryModel(id="shopping", name="Shopping", iconCodePoint=0xE59C, colorValue=0xFFAB47BC),
    TaskCategoryModel(id="finance", name="Finance", iconCodePoint=0xE227, colorValue=0xFF43A047),
    TaskCategoryModel(id="family", name="Family", iconCodePoint=0xF068, colorValue=0xFFEC407A),
    TaskCategoryModel(id="education", name="Education", iconCodePoint=0xE559, colorValue=0xFFFFA726),
    TaskCategoryModel(id="goals", name="Goals", iconCodePoint=0xE293, colorValue=0xFF0F5257),
    TaskCategoryModel(id="projects", name="Projects", iconCodePoint=0xE0B0, colorValue=0xFF78909C),
    TaskCategoryModel(id="health", name="Health", iconCodePoint=0xE25B, colorValue=0xFF26A69A),
    TaskCategoryModel(id="hobbies", name="Hobbies & Fun", iconCodePoint=0xE62A, colorValue=0xFF8D6E63),
]

TODAY_CATEGORY = TaskCategoryModel(
    id="today",
    name="Today",
    iconCodePoint=0xE123,
    colorValue=0xFF0F5257,
)


class SubTaskModel(BaseModel):
    id: str = Field(min_length=1, max_length=128)
    title: str = Field(min_length=1, max_length=300)
    isCompleted: bool = False


class RepeatConfigModel(BaseModel):
    frequency: int = Field(default=0, ge=0, le=3)  # 0=daily, 1=weekly, 2=monthly, 3=yearly
    repeatOn: list[int] = Field(default_factory=list, max_length=7)
    repeatMonths: list[int] = Field(default_factory=list, max_length=12)
    interval: int = Field(default=1, ge=1, le=365)
    endDate: str | None = Field(default=None, max_length=64)
    occurrences: int | None = Field(default=None, ge=1, le=10_000)


class TaskModel(BaseModel):
    id: str = Field(min_length=1, max_length=128)
    title: str = Field(min_length=1, max_length=300)
    description: str = Field(default="", max_length=10_000)
    priority: int = Field(default=0, ge=0, le=3)  # 0=none, 1=low, 2=medium, 3=high
    category: TaskCategoryModel = Field(default_factory=lambda: TODAY_CATEGORY)
    isCompleted: bool = False
    date: str = Field(min_length=1, max_length=64)
    createdAt: str = Field(default_factory=utc_now_iso, max_length=64)
    endTime: str | None = Field(default=None, max_length=64)
    completedAt: str | None = Field(default=None, max_length=64)
    mediaPaths: list[str] = Field(default_factory=list, max_length=20)
    subtasks: list[SubTaskModel] = Field(default_factory=list, max_length=100)
    repeatConfig: RepeatConfigModel | None = None
    isPinned: bool = False


class HabitModel(BaseModel):
    id: str = Field(min_length=1, max_length=128)
    name: str = Field(min_length=1, max_length=200)
    category: str | None = Field(default=None, max_length=120)
    dailyTarget: int = Field(default=1, ge=1, le=1000)
    frequency: int = Field(default=0, ge=0, le=1)  # 0=daily, 1=weekly
    selectedDays: list[int] = Field(default_factory=lambda: [1, 2, 3, 4, 5, 6, 7], max_length=7)
    colorValue: int = Field(default=0xFF0F5257, ge=0, le=0xFFFFFFFF)
    iconCodePoint: int = Field(default=0xE5CA, ge=0, le=0x10FFFF)
    createdAt: str = Field(default_factory=utc_now_iso, max_length=64)


class HabitCompletionModel(BaseModel):
    habitId: str = Field(min_length=1, max_length=128)
    date: str = Field(min_length=1, max_length=64)
    currentValue: int = Field(default=1, ge=0, le=10_000)
    status: int = Field(default=0, ge=0, le=2)  # 0=completed, 1=skipped


class HabitCategoryModel(BaseModel):
    id: str = Field(min_length=1, max_length=128)
    name: str = Field(min_length=1, max_length=120)
    iconCodePoint: int = Field(default=0xE148, ge=0, le=0x10FFFF)


class UserSnapshotModel(BaseModel):
    tasks: list[TaskModel] = Field(default_factory=list, max_length=2000)
    taskCategories: list[TaskCategoryModel] = Field(default_factory=list, max_length=100)
    habits: list[HabitModel] = Field(default_factory=list, max_length=200)
    habitCategories: list[HabitCategoryModel] = Field(default_factory=list, max_length=50)
    habitCompletions: list[HabitCompletionModel] = Field(default_factory=list, max_length=20_000)
    updatedAt: str = Field(default_factory=utc_now_iso, max_length=64)


class UserProfileModel(BaseModel):
    id: str
    fullName: str
    email: str | None = None
    isGuest: bool = True
    deviceId: str | None = None
    mcpSlug: str
    mcpTokenPrefix: str
    createdAt: str


class McpClientConfigBundle(BaseModel):
    mcpUrl: str
    bearerMcpUrl: str
    tokenPrefix: str
    token: str | None = None
    claudeDesktopConfig: dict[str, Any]
    cursorConfig: dict[str, Any]
    genericHttpConfig: dict[str, Any]


class AuthResponseModel(BaseModel):
    user: UserProfileModel
    mcp: McpClientConfigBundle


class RegisterRequest(BaseModel):
    fullName: str = Field(min_length=1, max_length=120)
    email: str = Field(min_length=5, max_length=254)
    password: str = Field(min_length=8, max_length=256)
    deviceId: str | None = Field(default=None, max_length=128)
    guestToken: str | None = Field(default=None, max_length=256)

    @field_validator("email")
    @classmethod
    def _validate_email(cls, v: str) -> str:
        cleaned = v.strip().lower()
        if "@" not in cleaned or "." not in cleaned.split("@", 1)[-1]:
            raise ValueError("Invalid email address.")
        return cleaned


class LoginRequest(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=1, max_length=256)


class GuestProvisionRequest(BaseModel):
    deviceId: str = Field(min_length=3, max_length=128)
    fullName: str = Field(default="Smarttingo User", min_length=1, max_length=120)


class UpdateProfileRequest(BaseModel):
    fullName: str | None = Field(default=None, min_length=1, max_length=120)
    email: str | None = Field(default=None, min_length=5, max_length=254)


class RotateMcpRequest(BaseModel):
    rotateSlug: bool = True
    rotateToken: bool = True


class BetterAuthExchangeRequest(BaseModel):
    sessionToken: str | None = Field(default=None, max_length=4096)
    deviceId: str | None = Field(default=None, max_length=128)
    guestToken: str | None = Field(default=None, max_length=256)


class BetterAuthWebhookPayload(BaseModel):
    event: str = Field(min_length=1, max_length=64)
    user: dict[str, Any]


class AuthConfigModel(BaseModel):
    authMode: str
    betterAuthUrl: str | None = None
    endpoints: dict[str, str]


class ProductivitySummaryModel(BaseModel):
    totalTasks: int
    completedTasks: int
    pendingTasks: int
    overdueTasks: int
    completionRatePercent: float
    currentTaskStreakDays: int
    completionRateByPriority: dict[str, float]
    completionRateByCategory: dict[str, float]
    totalHabits: int
    habitsCompletedToday: int
    insights: list[str]
