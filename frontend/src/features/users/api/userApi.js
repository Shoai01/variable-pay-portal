import { apiFetch } from "../../../lib/api/client.js";

export const userApi = {
  /**
   * Fetch paginated users list with search, role, and active status filters
   */
  async getUsers({
    search = "",
    role = "",
    isActive = null,
    page = 1,
    pageSize = 20,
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
};
