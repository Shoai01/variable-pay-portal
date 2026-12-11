import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ManagerSso } from "../features/auth/components/ManagerSso.jsx";
import { apiFetch } from "../lib/api/client.js";

vi.mock("../lib/api/client.js", () => ({ apiFetch: vi.fn() }));

describe("Manager SSO", () => {
  beforeEach(() => vi.resetAllMocks());

  it("keeps both providers disabled if configuration is unavailable", async () => {
    apiFetch.mockRejectedValue(new Error("offline"));
    render(<ManagerSso />);
    await screen.findByText("Work account sign-in is unavailable.");
    for (const name of ["Continue with Google", "Continue with Microsoft"]) {
      expect(screen.getByRole("button", { name })).toBeDisabled();
    }
  });

  it.each(["google", "microsoft"])(
    "starts only the configured %s provider with the invitation",
    async (provider) => {
      apiFetch
        .mockResolvedValueOnce({ [provider]: true })
        .mockRejectedValueOnce(new Error("offline"));
      render(<ManagerSso />);
      const button = screen.getByRole("button", {
        name: new RegExp(provider, "i"),
      });
      await waitFor(() => expect(button).toBeEnabled());
      fireEvent.click(screen.getByText(/link a work account/i));
      fireEvent.change(screen.getByLabelText("Invitation code"), {
        target: { value: "one-time-code" },
      });
      fireEvent.click(button);
      await screen.findByRole("alert");
      expect(apiFetch).toHaveBeenCalledWith(
        `/api/v1/auth/sso/${provider}/start`,
        {
          method: "POST",
          body: JSON.stringify({ invitation: "one-time-code" }),
        },
      );
      expect(button).toBeEnabled();
    },
  );
});
