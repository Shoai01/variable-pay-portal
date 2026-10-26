import { apiFetch } from "../../../lib/api/client.js";

export const policyApi = {
  async getActivePolicy() {
    return apiFetch("/api/v1/policies/active");
  },

  async listPolicies() {
    return apiFetch("/api/v1/policies");
  },

  async getPolicy(id) {
    return apiFetch(`/api/v1/policies/${id}`);
  },

  async createPolicy(data) {
    return apiFetch("/api/v1/policies", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },

  async updatePolicy(id, data) {
    return apiFetch(`/api/v1/policies/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    });
  },

  async activatePolicy(id) {
    return apiFetch(`/api/v1/policies/${id}/activate`, {
      method: "POST",
    });
  },
};
