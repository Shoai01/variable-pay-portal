import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { LoginPage } from "../routes/LoginPage.jsx";
import { AuthProvider } from "../lib/auth/AuthContext.jsx";
import { authApi } from "../lib/api/client.js";

vi.mock("../lib/api/client.js", () => ({
  authApi: {
    login: vi.fn(),
    getSession: vi.fn(),
    logout: vi.fn().mockResolvedValue({ status: "ok" }),
  },
  apiFetch: vi.fn().mockResolvedValue({ status: "ok" }),
  setCsrfToken: vi.fn(),
  getCsrfToken: vi.fn(),
}));

describe("LoginPage Integration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("navigates to Privacy Policy and back to Login", async () => {
    authApi.getSession.mockResolvedValueOnce(null);

    render(
      <AuthProvider>
        <LoginPage />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /privacy policy/i }),
      ).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /privacy policy/i }));

    expect(
      screen.getByRole("heading", { name: /privacy policy/i }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /back to login/i }));

    expect(
      screen.getByRole("heading", { name: /variable pay portal/i }),
    ).toBeInTheDocument();
  });

  it("navigates to Terms and Conditions and back to Login", async () => {
    authApi.getSession.mockResolvedValueOnce(null);

    render(
      <AuthProvider>
        <LoginPage />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /terms and conditions/i }),
      ).toBeInTheDocument();
    });

    fireEvent.click(
      screen.getByRole("button", { name: /terms and conditions/i }),
    );

    expect(
      screen.getByRole("heading", { name: /terms and conditions/i }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /back to login/i }));

    expect(
      screen.getByRole("heading", { name: /variable pay portal/i }),
    ).toBeInTheDocument();
  });

  it("displays active session info when already authenticated", async () => {
    authApi.getSession.mockResolvedValueOnce({
      user: {
        id: 1,
        username: "hr_director",
        full_name: "Eleanor Vance",
        email: "eleanor@example.com",
        role: "hr_admin",
      },
      csrf_token: "csrf-token-123",
      idle_expires_at: new Date().toISOString(),
      absolute_expires_at: new Date().toISOString(),
    });

    render(
      <AuthProvider>
        <LoginPage />
      </AuthProvider>,
    );

    expect(await screen.findByText(/Eleanor Vance/i)).toBeInTheDocument();
    expect(screen.getByText(/hr_admin/i)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /sign out/i }),
    ).toBeInTheDocument();
  });
});
