import {
  apiDownload,
  apiFetch,
  triggerBlobDownload,
} from "../../../lib/api/client.js";

export const gradingApi = {
  /**
   * Fetch all configured quarters with grading window status.
   */
  async getQuarters() {
    return apiFetch("/api/v1/grading/quarters");
  },

  /**
   * Fetch the grading sheet for a selected quarter with employee list,
   * past 4 quarters history, and current draft/submitted grades.
   */
  async getGradingSheet(quarterId = null, managerId = null) {
    const params = new URLSearchParams();
    if (quarterId) params.append("quarter_id", quarterId);
    if (managerId) params.append("manager_id", managerId);
    const qs = params.toString() ? `?${params.toString()}` : "";
    return apiFetch(`/api/v1/grading/sheet${qs}`);
  },

  async reopenGrade({ quarterId, employeeId, revision, comment }) {
    return apiFetch(
      `/api/v1/grading/quarters/${quarterId}/employees/${employeeId}/reopen`,
      { method: "POST", body: JSON.stringify({ revision, comment }) },
    );
  },

  /**
   * Download a quarter's submitted grades as an Excel file (Payroll only).
   */
  async downloadGradeExport(quarterId, quarterLabel) {
    const blob = await apiDownload(
      `/api/v1/reports/grades/export?quarter_id=${quarterId}`,
    );
    triggerBlobDownload(
      blob,
      `Grades_${quarterLabel.replace(/\s+/g, "_")}.xlsx`,
    );
  },

  /**
   * Save or submit employee quarterly grades.
   * @param {Object} payload
   * @param {number} payload.quarterId
   * @param {"Draft" | "Submitted"} payload.status
   * @param {Array<{employee_id: number, grade: string, not_payable_reason?: string}>} payload.items
   */
  async saveGrades({ quarterId, status = "Draft", items = [] }) {
    return apiFetch("/api/v1/grading/save", {
      method: "POST",
      body: JSON.stringify({
        quarter_id: quarterId,
        status,
        items,
      }),
    });
  },
};
