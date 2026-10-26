import {
  apiFetch,
  apiDownload,
  triggerBlobDownload,
} from "../../../lib/api/client.js";

export const salaryHistoryApi = {
  /**
   * Fetch 3-year salary progression history with search, pagination, and KPI summaries.
   * Restricted to Payroll role.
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

  /**
   * Download sample Excel template for bulk salary history import.
   */
  async downloadSalaryTemplate() {
    const blob = await apiDownload("/api/v1/salary-history/template");
    triggerBlobDownload(blob, "salary_history_template.xlsx");
  },

  /**
   * Parse and validate an uploaded salary spreadsheet file.
   */
  async previewSalaryImport(file) {
    const formData = new FormData();
    formData.append("file", file);
    return apiFetch("/api/v1/salary-history/import/preview", {
      method: "POST",
      body: formData,
    });
  },

  /**
   * Commit verified salary history rows to the database.
   */
  async commitSalaryImport(rows) {
    return apiFetch("/api/v1/salary-history/import/commit", {
      method: "POST",
      body: JSON.stringify({ rows }),
    });
  },
};
