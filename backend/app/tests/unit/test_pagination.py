from app.core.pagination import MAX_PAGE_SIZE, escape_like, resolve_page


def test_resolve_page_computes_offset_and_total_pages() -> None:
    window = resolve_page(total=45, page=2, page_size=20)
    assert (window.page, window.page_size, window.total_pages, window.offset) == (2, 20, 3, 20)


def test_resolve_page_empty_result_is_single_page() -> None:
    window = resolve_page(total=0, page=1, page_size=20)
    assert (window.page, window.total_pages, window.offset) == (1, 1, 0)


def test_resolve_page_clamps_page_past_the_end_to_last_page() -> None:
    window = resolve_page(total=45, page=99, page_size=20)
    assert window.page == 3
    assert window.offset == 40


def test_resolve_page_clamps_invalid_inputs() -> None:
    window = resolve_page(total=10, page=-5, page_size=10_000)
    assert window.page == 1
    assert window.page_size == MAX_PAGE_SIZE
    assert resolve_page(total=10, page=1, page_size=0).page_size == 1


def test_escape_like_neutralises_wildcards() -> None:
    assert escape_like("100%_done") == "100\\%\\_done"
    assert escape_like("a\\b") == "a\\\\b"
    assert escape_like("plain") == "plain"
