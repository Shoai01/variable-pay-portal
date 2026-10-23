import { useCallback, useEffect, useRef, useState } from "react";
import { dashboardApi } from "../api/dashboardApi.js";
import { usePaginatedQuery } from "../../../lib/hooks/usePaginatedQuery.js";

/**
 * Data for the Manager dashboard: team overview for a selectable quarter, plus a
 * paginated, filterable list of employees who still need a submitted grade.
 */
export function useManagerDashboard() {
  const [selectedQuarterId, setSelectedQuarterId] = useState(null);
  const [overview, setOverview] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [statusFilter, setStatusFilter] = useState("all");
  const latestRequest = useRef(0);

  const loadOverview = useCallback(async () => {
    const requestId = ++latestRequest.current;
    setIsLoading(true);
    setError(null);
    try {
      const data = await dashboardApi.getManagerDashboard(selectedQuarterId);
      if (requestId !== latestRequest.current) return;
      setOverview(data);
    } catch (err) {
      if (requestId !== latestRequest.current) return;
      setError(err.message || "Failed to load your team dashboard.");
    } finally {
      if (requestId === latestRequest.current) setIsLoading(false);
    }
  }, [selectedQuarterId]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  // The pending list follows the quarter the overview resolved (which may be the
  // server's default), and waits until the overview is available.
  const resolvedQuarterId = overview?.quarter?.id ?? null;
  const pending = usePaginatedQuery({
    fetchPage: ({ page, pageSize, status, quarterId }) =>
      dashboardApi.getPendingEmployees({
        quarterId,
        status,
        page,
        pageSize,
      }),
    filters: { status: statusFilter, quarterId: resolvedQuarterId },
    initialPageSize: 10,
    enabled: overview !== null,
    errorMessage: "Failed to load employees awaiting grades.",
  });

  const refetchPending = pending.refetch;
  const refetch = useCallback(() => {
    loadOverview();
    refetchPending();
  }, [loadOverview, refetchPending]);

  return {
    overview,
    isLoading,
    error,
    selectedQuarterId: resolvedQuarterId,
    changeQuarter: setSelectedQuarterId,
    statusFilter,
    changeStatusFilter: setStatusFilter,
    pending,
    refetch,
  };
}
