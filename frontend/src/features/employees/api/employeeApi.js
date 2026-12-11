import { apiFetch, getCsrfToken } from "../../../lib/api/client.js";

export const employeeApi = {
  /**
   * Fetch paginated employees list with optional search query and active status filter
   */
  async getEmployees({
    search = "",
    isActive = null,
    page = 1,
    pageSize = 10,
  } = {}) {
    const params = new URLSearchParams();
    if (search.trim()) params.set("search", search.trim());
    if (isActive !== null && isActive !== undefined)
      params.set("is_active", String(isActive));
    params.set("page", String(page));
    params.set("page_size", String(pageSize));

    return apiFetch(`/api/v1/employees?${params.toString()}`);
  },

  /**
   * Fetch active managers for reporting assignment
   */
  async getActiveManagers() {
    return apiFetch("/api/v1/employees/managers");
  },

  /**
   * Directly enroll a single employee into the portal
   */
  async createEmployee(data) {
    return apiFetch("/api/v1/employees", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },

  /**
   * Upload an Excel (.xlsx) or CSV file to get a row validation preview
   */
  async previewImport(file) {
    const formData = new FormData();
    formData.append("file", file);

    const headers = new Headers();
    headers.set("Accept", "application/json");

    const csrfToken = getCsrfToken();
    if (csrfToken) {
      headers.set("X-CSRF-Token", csrfToken);
    }

    const response = await fetch("/api/v1/imports/preview", {
      method: "POST",
      body: formData,
      headers,
      credentials: "include",
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(
        data?.detail || data?.message || "Failed to parse import file.",
      );
    }

    return data;
  },

  /**
   * Commit verified employee records to database
   */
  async commitImport(rows) {
    return apiFetch("/api/v1/imports/commit", {
      method: "POST",
      body: JSON.stringify({ rows }),
    });
  },
};
