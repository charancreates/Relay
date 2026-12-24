from typing import Annotated, Generic, TypeVar

from pydantic import BaseModel, Field, StringConstraints

T = TypeVar("T")

OrgNameStr = Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=120)]
PersonNameStr = Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=120)]
ProjectNameStr = Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=150)]
TaskTitleStr = Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=200)]


class PaginatedResponse(BaseModel, Generic[T]):
    items: list[T]
    total: int = Field(ge=0)
    limit: int = Field(ge=1)
    offset: int = Field(ge=0)
