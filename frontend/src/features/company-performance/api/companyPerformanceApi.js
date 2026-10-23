import { apiFetch } from "../../../lib/api/client.js";

export const companyPerformanceApi = {
  /**
   * Fetch company performance entries and summary statistics.
   * Restricted to Payroll and Administrator roles.
   */
  async getCompanyPerformance({ financialYear = "" } = {}) {
    const params = new URLSearchParams();
    if (financialYear) params.append("financial_year", financialYear);
    const queryString = params.toString() ? `?${params.toString()}` : "";
    return apiFetch(`/api/v1/company-performance${queryString}`);
  },

  /**
   * Fetch active quarters for selection dropdowns.
   */
  async getQuarters() {
    return apiFetch("/api/v1/grading/quarters");
  },

  /**
   * Create a new quarterly company performance entry.
   */
  async createCompanyPerformance(payload) {
    return apiFetch("/api/v1/company-performance", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  /**
   * Update an existing company performance entry.
   */
  async updateCompanyPerformance(id, payload) {
    return apiFetch(`/api/v1/company-performance/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },

  /**
   * Delete an unlinked company performance entry.
   */
  async deleteCompanyPerformance(id) {
    return apiFetch(`/api/v1/company-performance/${id}`, {
      method: "DELETE",
    });
  },
};
