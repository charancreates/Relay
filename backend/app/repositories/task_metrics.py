"""Shared SQL columns for counting tasks, so every TaskStatus is always included."""

from sqlalchemy import ColumnElement, Row, case, func

from app.models.enums import TaskStatus
from app.models.task import Task


def status_count_columns() -> list[ColumnElement[int]]:
    """One labelled count per status, for example `status_todo`."""
    return [
        func.count(case((Task.status == status, Task.id))).label(f"status_{status.value}")
        for status in TaskStatus
    ]


def read_status_counts(row: Row) -> dict[str, int]:
    return {
        status.value: int(getattr(row, f"status_{status.value}")) for status in TaskStatus
    }


def estimated_hours_columns() -> list[ColumnElement]:
    """Total and unfinished estimates, as `total_estimated` and `remaining_estimated`."""
    remaining = case((Task.status != TaskStatus.DONE, Task.estimated_hours))
    return [
        func.coalesce(func.sum(Task.estimated_hours), 0).label("total_estimated"),
        func.coalesce(func.sum(remaining), 0).label("remaining_estimated"),
    ]
