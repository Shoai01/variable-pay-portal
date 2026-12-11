import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { ToastProvider } from "../components/ui/Toast.jsx";
import { GradingView } from "../features/grading/components/GradingView.jsx";
import { gradingApi } from "../features/grading/api/gradingApi.js";

let currentRole = "Payroll";

vi.mock("../lib/auth/AuthContext.jsx", () => ({
  useAuth: () => ({
    user: { id: 1, username: "someone", role: currentRole },
  }),
}));

vi.mock("../features/grading/api/gradingApi.js", () => ({
  gradingApi: {
    getGradingSheet: vi.fn(),
    saveGrades: vi.fn(),
    downloadGradeExport: vi.fn(),
  },
}));

const quarter = {
  id: 6,
  financial_year: "FY27",
  quarter: "Q2",
  is_window_open: false,
};

function renderView() {
  render(
    <ToastProvider>
      <GradingView />
    </ToastProvider>,
  );
}

describe("Grading export", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    currentRole = "Payroll";
    gradingApi.getGradingSheet.mockResolvedValue({
      quarter,
      employees: [],
      stats: {},
      can_submit: false,
      available_quarters: [quarter],
    });
  });

  it("lets Payroll download the selected quarter", async () => {
    gradingApi.downloadGradeExport.mockResolvedValue();
    renderView();

    const button = await screen.findByRole("button", { name: "Export Grades" });
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);

    expect(gradingApi.downloadGradeExport).toHaveBeenCalledWith(6, "FY27 Q2");
    await waitFor(() => expect(button).toBeEnabled());
  });

  it("tells Payroll when the download fails", async () => {
    gradingApi.downloadGradeExport.mockRejectedValue(
      new Error("Quarter not found."),
    );
    renderView();

    const button = await screen.findByRole("button", { name: "Export Grades" });
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);

    expect(await screen.findByText("Export failed")).toBeInTheDocument();
    expect(screen.getByText("Quarter not found.")).toBeInTheDocument();
  });

  it("does not offer the export to Managers", async () => {
    currentRole = "Manager";
    renderView();

    await screen.findByText(/No assigned employees found/i);
    expect(
      screen.queryByRole("button", { name: "Export Grades" }),
    ).not.toBeInTheDocument();
  });
});
