from __future__ import annotations

import bleach

ALLOWED_TAGS: list[str] = ["b", "i", "u", "strong", "em", "a", "code", "br"]
ALLOWED_ATTRIBUTES: dict[str, list[str]] = {"a": ["href", "title", "rel", "target"]}


def sanitize_message(content: str) -> str:
    return bleach.clean(
        content,
        tags=ALLOWED_TAGS,
        attributes=ALLOWED_ATTRIBUTES,
        strip=True,
    )
