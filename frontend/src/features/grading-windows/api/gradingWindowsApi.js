import { apiFetch } from "../../../lib/api/client.js";

export const gradingWindowsApi = {
  /** All quarters with their grading window state. */
  async getQuarters() {
    return apiFetch("/api/v1/grading/quarters");
  },

  /**
   * Open (or re-date) a quarter's grading window. Omit both dates for the
   * default 20 day window starting today.
   */
  async openWindow({ quarterId, startDate = null, endDate = null }) {
    return apiFetch(`/api/v1/grading/quarters/${quarterId}/window/open`, {
      method: "POST",
      body: JSON.stringify({ start_date: startDate, end_date: endDate }),
    });
  },

  async closeWindow({ quarterId }) {
    return apiFetch(`/api/v1/grading/quarters/${quarterId}/window/close`, {
      method: "POST",
    });
  },
};
