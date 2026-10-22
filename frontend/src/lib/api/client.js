/**
 * HTTP client for backend REST API.
 * Uses native fetch with credentials: 'include' for HttpOnly cookie sessions.
 * Manages CSRF tokens strictly in memory (never localStorage).
 */

let inMemoryCsrfToken = null;

export function setCsrfToken(token) {
  inMemoryCsrfToken = token || null;
}

export function getCsrfToken() {
  return inMemoryCsrfToken;
}

export class ApiError extends Error {
  constructor(message, status = 500, details = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
}

/**
 * Universal API fetch wrapper
 * @param {string} path - URL path (e.g., '/api/v1/auth/login')
 * @param {RequestInit} [options={}] - Fetch configuration
 */
export async function apiFetch(path, options = {}) {
  const method = (options.method || "GET").toUpperCase();
  const headers = new Headers(options.headers || {});

  if (!headers.has("Accept")) {
    headers.set("Accept", "application/json");
  }

  // Include CSRF token on mutating requests if present
  if (!["GET", "HEAD", "OPTIONS"].includes(method) && inMemoryCsrfToken) {
    headers.set("X-CSRF-Token", inMemoryCsrfToken);
  }

  // Set default JSON Content-Type if body is a string and not FormData
  if (
    options.body &&
    typeof options.body === "string" &&
    !headers.has("Content-Type")
  ) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(path, {
    ...options,
    headers,
    credentials: "include", // Required for HttpOnly session cookies
  });

  // Handle empty responses (e.g. 204 No Content)
  if (response.status === 204) {
    return null;
  }

  let data = null;
  const contentType = response.headers.get("content-type");
  if (contentType && contentType.includes("application/json")) {
    try {
      data = await response.json();
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    let errorMessage = "An unexpected error occurred. Please try again.";
    if (data && typeof data === "object") {
      if (typeof data.detail === "string") {
        errorMessage = data.detail;
      } else if (Array.isArray(data.detail) && data.detail.length > 0) {
        // FastAPI validation error list
        errorMessage = data.detail
          .map((err) => err.msg || err.message)
          .join(", ");
      } else if (typeof data.message === "string") {
        errorMessage = data.message;
      }
    }
    throw new ApiError(errorMessage, response.status, data);
  }

  return data;
}

export const authApi = {
  /**
   * Submit credentials to authenticate and establish cookie session
   */
  async login(username, password) {
    const data = await apiFetch("/api/v1/auth/login", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    });
    if (data?.csrf_token) {
      setCsrfToken(data.csrf_token);
    }
    return data;
  },

  /**
   * Query existing session via cookie
   */
  async getSession() {
    const data = await apiFetch("/api/v1/auth/session", {
      method: "GET",
    });
    if (data?.csrf_token) {
      setCsrfToken(data.csrf_token);
    }
    return data;
  },

  /**
   * Terminate active session and clear cookie
   */
  async logout() {
    try {
      await apiFetch("/api/v1/auth/logout", {
        method: "POST",
      });
    } finally {
      setCsrfToken(null);
    }
  },
};
