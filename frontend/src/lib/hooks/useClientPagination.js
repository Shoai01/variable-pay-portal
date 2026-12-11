import { useCallback, useMemo, useState } from "react";

/**
 * Client-side pagination for lists that are already fully loaded in memory
 * (grading sheet, import previews, dashboard tables).
 *
 * - The current page is clamped whenever the list shrinks, so the table never
 *   lands on an empty out-of-range page.
 * - `resetKey` jumps back to page 1 when filters/search change.
 *
 * `paginationProps` can be spread straight into <Pagination />.
 */
export function useClientPagination(
  items,
  { initialPageSize = 10, resetKey = "" } = {},
) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSizeState] = useState(initialPageSize);
  const [previousResetKey, setPreviousResetKey] = useState(resetKey);

  // Reset before the new results are shown, so a pending effect cannot undo a page click.
  if (!Object.is(previousResetKey, resetKey)) {
    setPreviousResetKey(resetKey);
    setPage(1);
  }

  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const currentPage = Math.min(page, totalPages);

  const pageItems = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return items.slice(start, start + pageSize);
  }, [items, currentPage, pageSize]);

  const setPageSize = useCallback((size) => {
    setPageSizeState(size);
    setPage(1);
  }, []);

  return {
    pageItems,
    page: currentPage,
    pageSize,
    total,
    totalPages,
    setPage,
    setPageSize,
    paginationProps: {
      page: currentPage,
      pageSize,
      total,
      totalPages,
      onPageChange: setPage,
      onPageSizeChange: setPageSize,
    },
  };
}
