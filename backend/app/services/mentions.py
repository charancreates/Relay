import re
from collections.abc import Iterable

from app.models.user import User


def find_mentioned_user_ids(body: str, users: Iterable[User]) -> set[int]:
    """Return the ids of users written as `@Full Name` in the text.

    Longer names are tried first, so `@Ann Leeson` does not also match "Ann Lee".
    An @ in the middle of a word, as in an email address, is not a mention.
    """
    ids_by_name: dict[str, set[int]] = {}
    for user in users:
        ids_by_name.setdefault(user.full_name.casefold(), set()).add(user.id)
    if not ids_by_name:
        return set()

    names = "|".join(re.escape(name) for name in sorted(ids_by_name, key=len, reverse=True))
    matches = re.findall(rf"(?<!\w)@({names})(?!\w)", body.casefold())
    return {user_id for name in matches for user_id in ids_by_name[name]}
