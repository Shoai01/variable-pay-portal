import {
  apiFetch,
  apiDownload,
  triggerBlobDownload,
} from "../../../lib/api/client.js";

export const userApi = {
  /**
   * Fetch paginated users list with search, role, and active status filters
   */
  async getUsers({
    search = "",
    role = "",
    isActive = null,
    page = 1,
    pageSize = 10,
  } = {}) {
    const params = new URLSearchParams();
    if (search.trim()) params.set("search", search.trim());
    if (role) params.set("role", role);
    if (isActive !== null && isActive !== undefined)
      params.set("is_active", String(isActive));
    params.set("page", String(page));
    params.set("page_size", String(pageSize));

    return apiFetch(`/api/v1/users?${params.toString()}`);
  },

  /**
   * Create a new portal user with initial credentials
   */
  async createUser(payload) {
    return apiFetch("/api/v1/users", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  /**
   * Update user details (name, email, role, or active status)
   */
  async updateUser(userId, payload) {
    return apiFetch(`/api/v1/users/${userId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  /**
   * Reset user password and revoke active sessions
   */
  async resetPassword(userId, newPassword) {
    return apiFetch(`/api/v1/users/${userId}/reset-password`, {
      method: "POST",
      body: JSON.stringify({ new_password: newPassword }),
    });
  },

  /**
   * Download a sample spreadsheet template for bulk manager onboarding
   */
  async downloadManagerTemplate() {
    const blob = await apiDownload("/api/v1/users/import-managers/template");
    triggerBlobDownload(blob, "manager_import_template.xlsx");
  },

  /**
   * Parse and validate an uploaded manager spreadsheet file
   */
  async previewManagerImport(file) {
    const formData = new FormData();
    formData.append("file", file);
    return apiFetch("/api/v1/users/import-managers/preview", {
      method: "POST",
      body: formData,
    });
  },

  /**
   * Commit verified manager rows to DB and generate credentials
   */
  async commitManagerImport(rows) {
    return apiFetch("/api/v1/users/import-managers/commit", {
      method: "POST",
      body: JSON.stringify({ rows }),
    });
  },

  /**
   * Generate and download an Excel workbook containing newly provisioned manager credentials
   */
  async exportManagerCredentials(managers) {
    const blob = await apiDownload(
      "/api/v1/users/import-managers/export-credentials",
      {
        method: "POST",
        body: JSON.stringify({ managers }),
      },
    );
    const filename = `manager_credentials_${new Date().toISOString().slice(0, 10)}.xlsx`;
    triggerBlobDownload(blob, filename);
  },
};
