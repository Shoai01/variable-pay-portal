import { apiFetch } from "../../../lib/api/client.js";

export const dashboardApi = {
  /**
   * Fetch role-scoped operational summary metrics.
   * @returns {Promise<import('./types').DashboardSummary>}
   */
  async getSummary() {
    return apiFetch("/api/v1/dashboard/summary");
  },
};
