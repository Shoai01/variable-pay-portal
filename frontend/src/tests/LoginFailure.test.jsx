import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { App } from "../app/App.jsx";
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

describe("Failed sign-in", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("keeps the form, shows the error and preserves the username", async () => {
    authApi.getSession.mockRejectedValue(new Error("Unauthorized"));
    authApi.login.mockRejectedValue(new Error("Invalid username or password."));

    render(<App />);

    const username = await screen.findByLabelText(/username/i);
    fireEvent.change(username, { target: { value: "someone" } });
    fireEvent.change(screen.getByLabelText(/^password/i), {
      target: { value: "wrong-password" },
    });
    fireEvent.click(screen.getByRole("button", { name: /sign in/i }));

    expect(
      await screen.findByText("Invalid username or password."),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByLabelText(/username/i)).toHaveValue("someone");
    });
    expect(screen.queryByText(/initializing portal/i)).not.toBeInTheDocument();
  });
});
