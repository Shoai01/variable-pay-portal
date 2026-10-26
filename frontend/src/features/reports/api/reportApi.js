import {
  apiDownload,
  apiFetch,
  triggerBlobDownload,
} from "../../../lib/api/client.js";

export const reportApi = {
  /**
   * Fetch all configured quarters.
   */
  async getQuarters() {
    return apiFetch("/api/v1/grading/quarters");
  },

  /**
   * Fetch line-by-line payout calculations and summary KPIs for a quarter.
   */
  async getPayoutReport(quarterId) {
    return apiFetch(`/api/v1/reports/payouts?quarter_id=${quarterId}`);
  },

  /**
   * Download styled Excel spreadsheet for payroll disbursement.
   */
  async downloadPayoutExcel(quarterId, quarterLabel = "") {
    const filename = quarterLabel
      ? `Variable_Pay_Disbursement_${quarterLabel.replace(/\s+/g, "_")}.xlsx`
      : `Variable_Pay_Disbursement_Quarter_${quarterId}.xlsx`;
    const blob = await apiDownload(
      `/api/v1/reports/payouts/export/excel?quarter_id=${quarterId}`
    );
    triggerBlobDownload(blob, filename);
  },

  /**
   * Download sanitized CSV file for bank and HRMS integrations.
   */
  async downloadPayoutCsv(quarterId, quarterLabel = "") {
    const filename = quarterLabel
      ? `Variable_Pay_Disbursement_${quarterLabel.replace(/\s+/g, "_")}.csv`
      : `Variable_Pay_Disbursement_Quarter_${quarterId}.csv`;
    const blob = await apiDownload(
      `/api/v1/reports/payouts/export/csv?quarter_id=${quarterId}`
    );
    triggerBlobDownload(blob, filename);
  },

  /**
   * Fetch manager grading compliance metrics and distributions.
   */
  async getManagerCompliance(quarterId) {
    return apiFetch(`/api/v1/reports/managers?quarter_id=${quarterId}`);
  },

  /**
   * Fetch system audit trail events.
   */
  async getAuditTrail({ entityType = "", action = "", limit = 200 } = {}) {
    const params = new URLSearchParams();
    if (entityType) params.append("entity_type", entityType);
    if (action) params.append("action", action);
    if (limit) params.append("limit", String(limit));
    const qs = params.toString();
    return apiFetch(`/api/v1/reports/audit${qs ? `?${qs}` : ""}`);
  },

  /**
   * Download system audit trail log as CSV.
   */
  async downloadAuditCsv({ entityType = "", action = "" } = {}) {
    const params = new URLSearchParams();
    if (entityType) params.append("entity_type", entityType);
    if (action) params.append("action", action);
    const qs = params.toString();
    const blob = await apiDownload(
      `/api/v1/reports/audit/export/csv${qs ? `?${qs}` : ""}`
    );
    triggerBlobDownload(blob, "System_Audit_Trail.csv");
  },
};
