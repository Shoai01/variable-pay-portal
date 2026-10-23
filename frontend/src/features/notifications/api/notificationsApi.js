import { apiFetch } from "../../../lib/api/client.js";

export const notificationsApi = {
  /**
   * Fetch active grading deadline alerts for the logged-in user.
   */
  async getAlerts() {
    return apiFetch("/api/v1/notifications/alerts");
  },

  /**
   * Fetch list of managers with unsubmitted grades for a quarter.
   * Restricted to Payroll and Administrator roles.
   */
  async getPendingManagers({ quarterId = null } = {}) {
    const params = new URLSearchParams();
    if (quarterId) params.append("quarter_id", String(quarterId));
    const qs = params.toString() ? `?${params.toString()}` : "";
    return apiFetch(`/api/v1/notifications/pending-managers${qs}`);
  },

  /**
   * Dispatch in-portal grading reminders.
   * Restricted to Payroll and Administrator roles.
   */
  async sendReminders({ quarterId = null, managerId = null } = {}) {
    return apiFetch("/api/v1/notifications/send-reminders", {
      method: "POST",
      body: JSON.stringify({
        quarter_id: quarterId,
        manager_id: managerId,
      }),
    });
  },
};
