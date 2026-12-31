import enum


class UserRole(str, enum.Enum):
    ADMIN = "admin"
    MANAGER = "manager"
    EMPLOYEE = "employee"


class ProjectStatus(str, enum.Enum):
    ACTIVE = "active"
    COMPLETED = "completed"
    ARCHIVED = "archived"


class TaskStatus(str, enum.Enum):
    TODO = "todo"
    IN_PROGRESS = "in_progress"
    REVIEW = "review"
    DONE = "done"


class TaskPriority(str, enum.Enum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    URGENT = "urgent"


class TaskSortBy(str, enum.Enum):
    CREATED_AT = "created_at"
    PRIORITY = "priority"
    DUE_DATE = "due_date"
    ESTIMATED_HOURS = "estimated_hours"


class SortOrder(str, enum.Enum):
    ASC = "asc"
    DESC = "desc"


class TaskActivityAction(str, enum.Enum):
    CREATED = "created"
    UPDATED = "updated"
    STATUS_CHANGED = "status_changed"
    ASSIGNED = "assigned"
    UNASSIGNED = "unassigned"


class AuditCategory(str, enum.Enum):
    PROJECT = "project"
    TASK = "task"
    ISSUE = "issue"
    FILE = "file"
    TEAM = "team"


class NotificationType(str, enum.Enum):
    TASK_ASSIGNED = "task_assigned"
    TASK_STATUS_CHANGED = "task_status_changed"
    MENTIONED = "mentioned"
    ISSUE_RAISED = "issue_raised"
    ISSUE_ASSIGNED = "issue_assigned"
    COMMENT_REPLY = "comment_reply"
    PROJECT_ARCHIVED = "project_archived"
    FILE_UPLOADED = "file_uploaded"


class IssueSeverity(str, enum.Enum):
    CRITICAL = "critical"
    HIGH = "high"
    MEDIUM = "medium"
    LOW = "low"


class IssueStatus(str, enum.Enum):
    OPEN = "open"
    IN_PROGRESS = "in_progress"
    RESOLVED = "resolved"
    CLOSED = "closed"
