import { useState } from "react";
import { employeeApi } from "../api/employeeApi.js";
import { usePaginatedQuery } from "../../../lib/hooks/usePaginatedQuery.js";

const EMPTY_SUMMARY = { total: 0, active: 0, inactive: 0 };

/**
 * Custom hook encapsulating Employee Directory data fetching, pagination, and filter state.
 */
export function useEmployees(initialPageSize = 10) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all"); // 'all' | 'active' | 'inactive'
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);

  const isActive =
    statusFilter === "active"
      ? true
      : statusFilter === "inactive"
        ? false
        : null;

  const query = usePaginatedQuery({
    fetchPage: ({ search: term, page, pageSize, isActive: active }) =>
      employeeApi.getEmployees({
        search: term,
        isActive: active,
        page,
        pageSize,
      }),
    search,
    filters: { isActive },
    initialPageSize,
    errorMessage: "Failed to load employee directory.",
  });

  return {
    employees: query.items,
    summary: query.data?.summary || EMPTY_SUMMARY,
    isLoading: query.isLoading,
    errorMsg: query.errorMsg,
    search,
    statusFilter,
    page: query.page,
    pageSize: query.pageSize,
    totalPages: query.totalPages,
    totalCount: query.total,
    isImportModalOpen,
    setIsImportModalOpen,
    setPage: query.setPage,
    setPageSize: query.setPageSize,
    handleSearchChange: setSearch,
    handleStatusFilterChange: setStatusFilter,
    refetch: query.refetch,
  };
}
