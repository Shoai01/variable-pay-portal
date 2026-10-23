import { useCallback, useEffect, useRef, useState } from "react";
import { useDebouncedValue } from "./useDebouncedValue.js";

/**
 * Shared state machine for server-side paginated tables.
 *
 * - Search is debounced; other filters apply immediately.
 * - Changing search/filters/page size always returns to page 1 (no wasted
 *   request for the old page).
 * - Responses from superseded requests are discarded, so a slow earlier
 *   request can never overwrite a newer one.
 * - If the server clamps the page (e.g. rows were removed and the requested
 *   page no longer exists) the hook follows the page the server returns.
 *
 * `fetchPage({ search, page, pageSize, ...filters })` must resolve to the
 * API envelope `{ items, total, page, page_size, total_pages, ... }`.
 */
export function usePaginatedQuery({
  fetchPage,
  search = "",
  filters = {},
  initialPageSize = 10,
  enabled = true,
  errorMessage = "Failed to load records.",
}) {
  const debouncedSearch = useDebouncedValue(search, 300);
  const [pageSize, setPageSizeState] = useState(initialPageSize);
  const [data, setData] = useState(null);
  const [isLoading, setIsLoading] = useState(enabled);
  const [errorMsg, setErrorMsg] = useState("");

  // The page is stored together with the query it belongs to, so that any
  // change to search/filters/page size implicitly resets it to 1.
  const queryKey = JSON.stringify([debouncedSearch, filters, pageSize]);
  const [pageState, setPageState] = useState({ key: queryKey, page: 1 });
  const page = pageState.key === queryKey ? pageState.page : 1;

  const setPage = useCallback(
    (next) => setPageState({ key: queryKey, page: Math.max(1, next) }),
    [queryKey],
  );

  const setPageSize = useCallback((size) => setPageSizeState(size), []);

  const latestRequest = useRef(0);
  const fetchRef = useRef(fetchPage);
  fetchRef.current = fetchPage;
  const filtersRef = useRef(filters);
  filtersRef.current = filters;

  const load = useCallback(async () => {
    if (!enabled) {
      setIsLoading(false);
      return;
    }
    const requestId = ++latestRequest.current;
    setIsLoading(true);
    setErrorMsg("");
    try {
      const result = await fetchRef.current({
        search: debouncedSearch,
        page,
        pageSize,
        ...filtersRef.current,
      });
      if (requestId !== latestRequest.current) return;
      setData(result);
      if (result.page && result.page !== page) {
        setPageState({ key: queryKey, page: result.page });
      }
    } catch (err) {
      if (requestId !== latestRequest.current) return;
      setErrorMsg(err.message || errorMessage);
    } finally {
      if (requestId === latestRequest.current) setIsLoading(false);
    }
  }, [enabled, debouncedSearch, page, pageSize, queryKey, errorMessage]);

  useEffect(() => {
    load();
    return () => {
      // Invalidate any in-flight request when the query changes or unmounts.
      latestRequest.current += 1;
    };
  }, [load]);

  return {
    data,
    items: data?.items || [],
    total: data?.total || 0,
    totalPages: data?.total_pages || 1,
    page,
    pageSize,
    isLoading,
    errorMsg,
    setPage,
    setPageSize,
    refetch: load,
  };
}
