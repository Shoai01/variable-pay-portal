import { useState } from "react";
import { salaryHistoryApi } from "../api/salaryHistoryApi.js";
import { usePaginatedQuery } from "../../../lib/hooks/usePaginatedQuery.js";

const EMPTY_SUMMARY = {
  total_employees_recorded: 0,
  average_increment_percentage: null,
  latest_financial_year: "FY26",
  total_payroll_base: "0",
};
const DEFAULT_YEARS = ["FY24", "FY25", "FY26"];

/**
 * Custom hook encapsulating Salary Increment History data fetching and state.
 */
export function useSalaryHistory({
  initialPageSize = 10,
  enabled = true,
} = {}) {
  const [search, setSearch] = useState("");
  const [financialYear, setFinancialYear] = useState("");

  const query = usePaginatedQuery({
    fetchPage: ({ search: term, page, pageSize, financialYear: fy }) =>
      salaryHistoryApi.getSalaryHistory({
        search: term,
        financialYear: fy,
        page,
        pageSize,
      }),
    search,
    filters: { financialYear },
    initialPageSize,
    enabled,
    errorMessage: "Failed to load salary increment history.",
  });

  return {
    items: query.items,
    summary: query.data?.summary || EMPTY_SUMMARY,
    availableYears: query.data?.available_financial_years || DEFAULT_YEARS,
    isLoading: query.isLoading,
    errorMsg: query.errorMsg,
    search,
    financialYear,
    page: query.page,
    pageSize: query.pageSize,
    totalPages: query.totalPages,
    totalCount: query.total,
    setPage: query.setPage,
    setPageSize: query.setPageSize,
    handleSearchChange: setSearch,
    handleYearFilterChange: setFinancialYear,
    refetch: query.refetch,
  };
}
