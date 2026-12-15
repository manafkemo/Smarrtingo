from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from pydantic import BaseModel, Field


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class TaskCategoryModel(BaseModel):
    id: str
    name: str
    iconCodePoint: int
    iconFontFamily: str | None = "MaterialIcons"
    iconFontPackage: str | None = None
    colorValue: int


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
    id: str
    title: str
    isCompleted: bool = False


class RepeatConfigModel(BaseModel):
    frequency: int = 0  # 0=daily, 1=weekly, 2=monthly, 3=yearly
    repeatOn: list[int] = Field(default_factory=list)
    repeatMonths: list[int] = Field(default_factory=list)
    interval: int = 1
    endDate: str | None = None
    occurrences: int | None = None


class TaskModel(BaseModel):
    id: str
    title: str
    description: str = ""
    priority: int = 0  # 0=none, 1=low, 2=medium, 3=high
    category: TaskCategoryModel = Field(default_factory=lambda: TODAY_CATEGORY)
    isCompleted: bool = False
    date: str
    createdAt: str = Field(default_factory=utc_now_iso)
    endTime: str | None = None
    completedAt: str | None = None
    mediaPaths: list[str] = Field(default_factory=list)
    subtasks: list[SubTaskModel] = Field(default_factory=list)
    repeatConfig: RepeatConfigModel | None = None
    isPinned: bool = False


class HabitModel(BaseModel):
    id: str
    name: str
    category: str | None = None
    dailyTarget: int = 1
    frequency: int = 0  # 0=daily, 1=weekly
    selectedDays: list[int] = Field(default_factory=lambda: [1, 2, 3, 4, 5, 6, 7])
    colorValue: int = 0xFF0F5257
    iconCodePoint: int = 0xE5CA
    createdAt: str = Field(default_factory=utc_now_iso)


class HabitCompletionModel(BaseModel):
    habitId: str
    date: str
    currentValue: int = 1
    status: int = 0  # 0=completed, 1=skipped


class HabitCategoryModel(BaseModel):
    id: str
    name: str
    iconCodePoint: int = 0xE148


class UserSnapshotModel(BaseModel):
    tasks: list[TaskModel] = Field(default_factory=list)
    taskCategories: list[TaskCategoryModel] = Field(default_factory=list)
    habits: list[HabitModel] = Field(default_factory=list)
    habitCategories: list[HabitCategoryModel] = Field(default_factory=list)
    habitCompletions: list[HabitCompletionModel] = Field(default_factory=list)
    updatedAt: str = Field(default_factory=utc_now_iso)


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
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=6, max_length=256)
    deviceId: str | None = None


class LoginRequest(BaseModel):
    email: str
    password: str


class GuestProvisionRequest(BaseModel):
    deviceId: str = Field(min_length=3, max_length=128)
    fullName: str = "Smarttingo User"


class UpdateProfileRequest(BaseModel):
    fullName: str | None = None
    email: str | None = None


class RotateMcpRequest(BaseModel):
    rotateSlug: bool = True
    rotateToken: bool = True


class BetterAuthExchangeRequest(BaseModel):
    sessionToken: str | None = None
    deviceId: str | None = None


class BetterAuthWebhookPayload(BaseModel):
    event: str  # "user.created" | "user.updated" | "user.deleted"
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
