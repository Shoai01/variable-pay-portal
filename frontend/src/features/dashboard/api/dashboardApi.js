import { apiFetch } from "../../../lib/api/client.js";

export const dashboardApi = {
  /**
   * Fetch role-scoped operational summary metrics.
   * @returns {Promise<import('./types').DashboardSummary>}
   */
  async getSummary() {
    return apiFetch("/api/v1/dashboard/summary");
  },

  /**
   * Fetch the signed-in manager's team dashboard for a quarter
   * (defaults to the active quarter when no id is given).
   */
  async getManagerDashboard(quarterId = null) {
    const params = new URLSearchParams();
    if (quarterId) params.set("quarter_id", String(quarterId));
    const qs = params.toString() ? `?${params.toString()}` : "";
    return apiFetch(`/api/v1/dashboard/manager${qs}`);
  },

  /**
   * Fetch a page of the manager's direct reports who still need a submitted grade.
   * @param {{quarterId?: number|null, status?: "all"|"draft"|"not_started", page?: number, pageSize?: number}} options
   */
  async getPendingEmployees({
    quarterId = null,
    status = "all",
    page = 1,
    pageSize = 10,
  } = {}) {
    const params = new URLSearchParams();
    if (quarterId) params.set("quarter_id", String(quarterId));
    params.set("status", status);
    params.set("page", String(page));
    params.set("page_size", String(pageSize));
    return apiFetch(
      `/api/v1/dashboard/manager/pending-employees?${params.toString()}`,
    );
  },

  /**
   * Fetch detailed direct report grading status for a manager drill-down (or unassigned if managerId=0).
   * @param {number|null} managerId
   * @param {number|null} quarterId
   */
  async getManagerDrillDown(managerId, quarterId = null) {
    const params = new URLSearchParams();
    if (quarterId) params.set("quarter_id", String(quarterId));
    const qs = params.toString() ? `?${params.toString()}` : "";
    const mid = managerId ?? 0;
    return apiFetch(`/api/v1/dashboard/managers/${mid}/drilldown${qs}`);
  },
};
