import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { ResetPasswordPage } from "../routes/ResetPasswordPage.jsx";
import { authApi, apiFetch } from "../lib/api/index.js";

vi.mock("../lib/api/index.js", () => ({
  authApi: {
    verifyResetToken: vi.fn(),
    resetPassword: vi.fn(),
  },
  apiFetch: vi.fn(),
}));

describe("ResetPasswordPage Component", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiFetch.mockResolvedValue({ status: "ok" });
  });

  it("shows error alert when token is missing or invalid", async () => {
    authApi.verifyResetToken.mockResolvedValueOnce({
      valid: false,
      message: "This activation link is invalid or has expired.",
    });

    render(<ResetPasswordPage initialToken="bad-token" onDone={vi.fn()} />);

    await waitFor(() => {
      expect(
        screen.getByText("This activation link is invalid or has expired."),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: /return to sign in/i }),
      ).toBeInTheDocument();
    });
  });

  it("renders valid token details, validates password matching, and completes reset", async () => {
    authApi.verifyResetToken.mockResolvedValueOnce({
      valid: true,
      full_name: "Sarah Connor",
      username: "sconnor",
      email: "s***r@acme.com",
      purpose: "activation",
    });
    authApi.resetPassword.mockResolvedValueOnce({
      status: "ok",
      message: "Your password has been successfully updated.",
    });

    const onDone = vi.fn();
    render(
      <ResetPasswordPage initialToken="valid-token-123" onDone={onDone} />,
    );

    await waitFor(() => {
      expect(screen.getByText("Sarah Connor")).toBeInTheDocument();
      expect(screen.getByText("sconnor")).toBeInTheDocument();
    });

    const passwordInput = screen.getByLabelText(/^new password$/i);
    const confirmInput = screen.getByLabelText(/^confirm new password$/i);

    fireEvent.change(passwordInput, { target: { value: "Short" } });
    fireEvent.change(confirmInput, { target: { value: "Short" } });

    // Submit button disabled when length < 8
    const submitBtn = screen.getByRole("button", {
      name: /save password & activate/i,
    });
    expect(submitBtn).toBeDisabled();

    // Enter valid matching password >= 8 characters
    fireEvent.change(passwordInput, {
      target: { value: "ValidSecurePass123!" },
    });
    fireEvent.change(confirmInput, {
      target: { value: "ValidSecurePass123!" },
    });

    expect(submitBtn).not.toBeDisabled();
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(authApi.resetPassword).toHaveBeenCalledWith(
        "valid-token-123",
        "ValidSecurePass123!",
      );
      expect(screen.getByText("Account Ready")).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: /proceed to sign in/i }),
      ).toBeInTheDocument();
    });

    fireEvent.click(
      screen.getByRole("button", { name: /proceed to sign in/i }),
    );
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});
