import { apiFetch } from "../../../lib/api/client.js";

export const salaryHistoryApi = {
  /**
   * Fetch 3-year salary progression history with search, pagination, and KPI summaries.
   * Restricted to Payroll and Administrator roles.
   */
  async getSalaryHistory({
    search = "",
    financialYear = "",
    page = 1,
    pageSize = 10,
  } = {}) {
    const params = new URLSearchParams();
    if (search) params.append("search", search);
    if (financialYear) params.append("financial_year", financialYear);
    params.append("page", String(page));
    params.append("page_size", String(pageSize));

    return apiFetch(`/api/v1/salary-history?${params.toString()}`);
  },
};
