import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { LoginForm } from "../features/auth/components/LoginForm.jsx";
import { AuthProvider } from "../lib/auth/AuthContext.jsx";
import { authApi } from "../lib/api/client.js";

vi.mock("../lib/api/client.js", () => ({
  authApi: {
    login: vi.fn(),
    getSession: vi.fn().mockResolvedValue(null),
    logout: vi.fn().mockResolvedValue({ status: "ok" }),
  },
  setCsrfToken: vi.fn(),
  getCsrfToken: vi.fn(),
}));

function renderWithAuth(ui) {
  return render(<AuthProvider>{ui}</AuthProvider>);
}

describe("LoginForm Component", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders username, password inputs and sign-in button", async () => {
    const { container } = renderWithAuth(<LoginForm />);

    expect(screen.getByLabelText(/username/i)).toBeInTheDocument();
    expect(
      container.querySelector('input[name="password"]'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /sign in/i }),
    ).toBeInTheDocument();
  });

  it("validates empty username and prevents API call", async () => {
    renderWithAuth(<LoginForm />);

    fireEvent.click(screen.getByRole("button", { name: /sign in/i }));

    expect(
      await screen.findByText(/username is required/i),
    ).toBeInTheDocument();
    expect(authApi.login).not.toHaveBeenCalled();
  });

  it("toggles password visibility with accessible icon button", async () => {
    const { container } = renderWithAuth(<LoginForm />);

    const passwordInput = container.querySelector('input[name="password"]');
    expect(passwordInput).toHaveAttribute("type", "password");

    const toggleButton = screen.getByLabelText(/show password/i);
    fireEvent.click(toggleButton);

    expect(passwordInput).toHaveAttribute("type", "text");
    expect(screen.getByLabelText(/hide password/i)).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText(/hide password/i));
    expect(passwordInput).toHaveAttribute("type", "password");
  });

  it("calls authApi.login and invokes onSuccess callback on successful submission", async () => {
    const mockUser = {
      id: 1,
      username: "admin",
      full_name: "Admin User",
      role: "admin",
    };
    authApi.login.mockResolvedValueOnce({
      user: mockUser,
      csrf_token: "csrf-test-token",
    });

    const onSuccess = vi.fn();
    const { container } = renderWithAuth(<LoginForm onSuccess={onSuccess} />);

    fireEvent.change(screen.getByLabelText(/username/i), {
      target: { value: "admin" },
    });
    fireEvent.change(container.querySelector('input[name="password"]'), {
      target: { value: "secret123" },
    });

    fireEvent.click(screen.getByRole("button", { name: /sign in/i }));

    await waitFor(() => {
      expect(authApi.login).toHaveBeenCalledWith("admin", "secret123");
      expect(onSuccess).toHaveBeenCalled();
    });
  });

  it("displays server error message when login rejects", async () => {
    authApi.login.mockRejectedValueOnce(
      new Error("Invalid username or password."),
    );

    const { container } = renderWithAuth(<LoginForm />);

    fireEvent.change(screen.getByLabelText(/username/i), {
      target: { value: "admin" },
    });
    fireEvent.change(container.querySelector('input[name="password"]'), {
      target: { value: "wrongpass" },
    });

    fireEvent.click(screen.getByRole("button", { name: /sign in/i }));

    expect(
      await screen.findByText(/invalid username or password/i),
    ).toBeInTheDocument();
  });
});
