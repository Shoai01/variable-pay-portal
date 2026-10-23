"""Shared helpers for paginated list endpoints."""

import math
from dataclasses import dataclass

MAX_PAGE_SIZE = 100


@dataclass(frozen=True)
class PageWindow:
    """Resolved pagination window for a result set of known size."""

    page: int
    page_size: int
    total_pages: int
    offset: int


def resolve_page(total: int, page: int, page_size: int) -> PageWindow:
    """Clamp page/page_size to valid bounds and compute the SQL offset.

    A page past the end (e.g. rows were removed since the client last looked)
    resolves to the last page instead of returning an empty result, and the
    returned ``page`` tells the client which page it actually received.
    """
    page_size = max(1, min(page_size, MAX_PAGE_SIZE))
    total_pages = max(1, math.ceil(total / page_size))
    page = min(max(1, page), total_pages)
    return PageWindow(
        page=page,
        page_size=page_size,
        total_pages=total_pages,
        offset=(page - 1) * page_size,
    )


def escape_like(term: str) -> str:
    """Escape LIKE wildcards so user search text is matched literally.

    Use together with ``column.ilike(pattern, escape="\\\\")``.
    """
    return term.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
