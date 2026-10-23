import React from "react";
import {
  render,
  screen,
  fireEvent,
  renderHook,
  act,
  waitFor,
} from "@testing-library/react";
import { describe, it, expect, vi, afterEach } from "vitest";
import {
  Pagination,
  getPageWindow,
} from "../components/data-table/Pagination.jsx";
import { useClientPagination } from "../lib/hooks/useClientPagination.js";
import { usePaginatedQuery } from "../lib/hooks/usePaginatedQuery.js";

describe("getPageWindow", () => {
  it("shows every page when there are few", () => {
    expect(getPageWindow(1, 3)).toEqual([1, 2, 3]);
  });

  it("collapses distant pages into ellipses around the current page", () => {
    expect(getPageWindow(6, 12)).toEqual([1, "…", 5, 6, 7, "…", 12]);
  });

  it("does not render an ellipsis for a single skipped page", () => {
    expect(getPageWindow(1, 4)).toEqual([1, 2, 3, 4]);
    expect(getPageWindow(4, 6)).toEqual([1, 2, 3, 4, 5, 6]);
  });
});

describe("Pagination component", () => {
  const baseProps = { page: 3, pageSize: 10, total: 95, totalPages: 10 };

  it("shows the visible range and current page", () => {
    render(<Pagination {...baseProps} onPageChange={vi.fn()} />);
    expect(screen.getByText(/Page 3 of 10/)).toBeInTheDocument();
    expect(screen.getByText("21")).toBeInTheDocument();
    expect(screen.getByText("30")).toBeInTheDocument();
    expect(screen.getByText("95")).toBeInTheDocument();
  });

  it("navigates with first, previous, numbered, next and last controls", () => {
    const onPageChange = vi.fn();
    render(<Pagination {...baseProps} onPageChange={onPageChange} />);

    fireEvent.click(screen.getByLabelText("First page"));
    fireEvent.click(screen.getByLabelText("Previous page"));
    fireEvent.click(screen.getByLabelText("Go to page 4"));
    fireEvent.click(screen.getByLabelText("Next page"));
    fireEvent.click(screen.getByLabelText("Last page"));

    expect(onPageChange.mock.calls.map(([p]) => p)).toEqual([1, 2, 4, 4, 10]);
  });

  it("disables backward controls on the first page and forward on the last", () => {
    const { rerender } = render(
      <Pagination {...baseProps} page={1} onPageChange={vi.fn()} />,
    );
    expect(screen.getByLabelText("First page")).toBeDisabled();
    expect(screen.getByLabelText("Previous page")).toBeDisabled();
    expect(screen.getByLabelText("Next page")).toBeEnabled();

    rerender(<Pagination {...baseProps} page={10} onPageChange={vi.fn()} />);
    expect(screen.getByLabelText("Next page")).toBeDisabled();
    expect(screen.getByLabelText("Last page")).toBeDisabled();
  });

  it("does not navigate while loading", () => {
    const onPageChange = vi.fn();
    render(<Pagination {...baseProps} isLoading onPageChange={onPageChange} />);
    expect(screen.getByLabelText("Next page")).toBeDisabled();
    fireEvent.click(screen.getByLabelText("Next page"));
    expect(onPageChange).not.toHaveBeenCalled();
  });

  it("reports page size changes", () => {
    const onPageSizeChange = vi.fn();
    render(
      <Pagination
        {...baseProps}
        onPageChange={vi.fn()}
        onPageSizeChange={onPageSizeChange}
      />,
    );
    fireEvent.change(screen.getByLabelText("Rows per page"), {
      target: { value: "50" },
    });
    expect(onPageSizeChange).toHaveBeenCalledWith(50);
  });

  it("can hide itself when everything fits on one page", () => {
    const { container } = render(
      <Pagination
        page={1}
        pageSize={10}
        total={7}
        totalPages={1}
        hideIfSinglePage
        onPageChange={vi.fn()}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("renders an empty state summary", () => {
    render(
      <Pagination
        page={1}
        pageSize={10}
        total={0}
        totalPages={1}
        onPageChange={vi.fn()}
      />,
    );
    expect(screen.getByText("0 results")).toBeInTheDocument();
  });
});

describe("useClientPagination", () => {
  const makeItems = (n) => Array.from({ length: n }, (_, i) => ({ id: i + 1 }));

  it("slices items into pages", () => {
    const items = makeItems(25);
    const { result } = renderHook(() =>
      useClientPagination(items, { initialPageSize: 10 }),
    );

    expect(result.current.pageItems.map((i) => i.id)).toEqual(
      makeItems(10).map((i) => i.id),
    );
    expect(result.current.totalPages).toBe(3);

    act(() => result.current.setPage(3));
    expect(result.current.pageItems.map((i) => i.id)).toEqual([
      21, 22, 23, 24, 25,
    ]);
  });

  it("returns to page 1 when the page size changes", () => {
    const items = makeItems(25);
    const { result } = renderHook(() =>
      useClientPagination(items, { initialPageSize: 10 }),
    );
    act(() => result.current.setPage(3));
    act(() => result.current.setPageSize(5));
    expect(result.current.page).toBe(1);
    expect(result.current.totalPages).toBe(5);
  });

  it("clamps the page when the list shrinks", () => {
    const { result, rerender } = renderHook(
      ({ items }) => useClientPagination(items, { initialPageSize: 10 }),
      { initialProps: { items: makeItems(25) } },
    );
    act(() => result.current.setPage(3));
    rerender({ items: makeItems(12) });
    expect(result.current.page).toBe(2);
    expect(result.current.pageItems).toHaveLength(2);
  });

  it("resets to page 1 when resetKey changes", () => {
    const items = makeItems(25);
    const { result, rerender } = renderHook(
      ({ resetKey }) =>
        useClientPagination(items, { initialPageSize: 10, resetKey }),
      { initialProps: { resetKey: "a" } },
    );
    act(() => result.current.setPage(2));
    rerender({ resetKey: "b" });
    expect(result.current.page).toBe(1);
  });
});

describe("usePaginatedQuery", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  const envelope = (page, extra = {}) => ({
    items: [{ id: page }],
    total: 30,
    page,
    page_size: 10,
    total_pages: 3,
    ...extra,
  });

  it("fetches the requested page and exposes the envelope", async () => {
    const fetchPage = vi.fn(async ({ page }) => envelope(page));
    const { result } = renderHook(() =>
      usePaginatedQuery({ fetchPage, initialPageSize: 10 }),
    );

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(fetchPage).toHaveBeenCalledWith(
      expect.objectContaining({ page: 1, pageSize: 10 }),
    );
    expect(result.current.total).toBe(30);
    expect(result.current.totalPages).toBe(3);

    act(() => result.current.setPage(2));
    await waitFor(() => expect(result.current.items).toEqual([{ id: 2 }]));
    expect(result.current.page).toBe(2);
  });

  it("returns to page 1 when a filter changes", async () => {
    const fetchPage = vi.fn(async ({ page }) => envelope(page));
    const { result, rerender } = renderHook(
      ({ filters }) => usePaginatedQuery({ fetchPage, filters }),
      { initialProps: { filters: { role: "" } } },
    );
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    act(() => result.current.setPage(3));
    await waitFor(() => expect(result.current.page).toBe(3));

    rerender({ filters: { role: "Admin" } });
    expect(result.current.page).toBe(1);
    await waitFor(() =>
      expect(fetchPage).toHaveBeenLastCalledWith(
        expect.objectContaining({ page: 1, role: "Admin" }),
      ),
    );
  });

  it("debounces search so typing does not fire a request per keystroke", async () => {
    const fetchPage = vi.fn(async ({ page }) => envelope(page));
    const { result, rerender } = renderHook(
      ({ search }) => usePaginatedQuery({ fetchPage, search }),
      { initialProps: { search: "" } },
    );
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    fetchPage.mockClear();

    rerender({ search: "s" });
    rerender({ search: "sa" });
    rerender({ search: "sar" });
    expect(fetchPage).not.toHaveBeenCalled();

    await waitFor(() => expect(fetchPage).toHaveBeenCalledTimes(1));
    expect(fetchPage).toHaveBeenCalledWith(
      expect.objectContaining({ search: "sar" }),
    );
  });

  it("ignores a slow response that was superseded by a newer request", async () => {
    let resolveSlow;
    const slow = new Promise((resolve) => {
      resolveSlow = resolve;
    });
    const fetchPage = vi.fn(({ page }) =>
      page === 1 ? slow : Promise.resolve(envelope(page)),
    );
    const { result } = renderHook(() => usePaginatedQuery({ fetchPage }));

    act(() => result.current.setPage(2));
    await waitFor(() => expect(result.current.items).toEqual([{ id: 2 }]));

    await act(async () => {
      resolveSlow(envelope(1));
    });
    expect(result.current.items).toEqual([{ id: 2 }]);
    expect(result.current.page).toBe(2);
  });

  it("follows the page the server clamps to", async () => {
    const fetchPage = vi.fn(async ({ page }) =>
      page > 2
        ? envelope(2, { total: 15, total_pages: 2 })
        : envelope(page, { total: 15, total_pages: 2 }),
    );
    const { result } = renderHook(() => usePaginatedQuery({ fetchPage }));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    act(() => result.current.setPage(3));
    await waitFor(() => expect(result.current.page).toBe(2));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.items).toEqual([{ id: 2 }]);
  });

  it("does not fetch while disabled", async () => {
    const fetchPage = vi.fn(async ({ page }) => envelope(page));
    const { result } = renderHook(() =>
      usePaginatedQuery({ fetchPage, enabled: false }),
    );
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(fetchPage).not.toHaveBeenCalled();
  });

  it("surfaces request errors", async () => {
    const fetchPage = vi.fn(async () => {
      throw new Error("boom");
    });
    const { result } = renderHook(() => usePaginatedQuery({ fetchPage }));
    await waitFor(() => expect(result.current.errorMsg).toBe("boom"));
  });
});
