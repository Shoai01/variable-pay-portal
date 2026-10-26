import { apiFetch } from "../../../lib/api/client.js";

export const calculationApi = {
  /**
   * Fetch all configured quarters.
   */
  async getQuarters() {
    return apiFetch("/api/v1/grading/quarters");
  },

  /**
   * Fetch dry-run preview for a selected quarter.
   */
  async getPreview(quarterId) {
    return apiFetch(`/api/v1/calculations/preview?quarter_id=${quarterId}`);
  },

  /**
   * Commit and save calculations for a quarter.
   */
  async executeRun({ quarterId, notes = null }) {
    return apiFetch("/api/v1/calculations/run", {
      method: "POST",
      body: JSON.stringify({
        quarter_id: quarterId,
        notes,
      }),
    });
  },

  /**
   * Retrieve saved calculation records for a quarter.
   */
  async getCalculations(quarterId) {
    return apiFetch(`/api/v1/calculations?quarter_id=${quarterId}`);
  },
};
