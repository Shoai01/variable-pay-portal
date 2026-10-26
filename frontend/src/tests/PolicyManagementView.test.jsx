import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { PolicyManagementView } from "../features/policies/components/PolicyManagementView.jsx";
import { policyApi } from "../features/policies/api/policyApi.js";
import { ToastProvider } from "../components/ui/Toast.jsx";

vi.mock("../features/policies/api/policyApi.js", () => ({
  policyApi: {
    listPolicies: vi.fn(),
    getActivePolicy: vi.fn(),
    createPolicy: vi.fn(),
    updatePolicy: vi.fn(),
    activatePolicy: vi.fn(),
  },
}));

describe("PolicyManagementView Component", () => {
  const mockActivePolicy = {
    id: 1,
    version: "FY27-V1.0",
    name: "FY27 Corporate Variable Pay Policy",
    description: "Standard corporate variable pay policy with 80/20 split",
    effective_from: "2026-04-01",
    effective_to: null,
    status: "Active",
    individual_weight_percentage: "80.00",
    company_weight_percentage: "20.00",
    target_variable_percentage: "10.00",
    proration_method: "calendar_days",
    resigned_employee_eligible: false,
    created_by: 1,
    creator_name: "System Admin",
    created_at: "2026-10-26T10:00:00Z",
    updated_at: "2026-10-26T10:00:00Z",
    grade_rules: [
      { id: 1, grade: "Grade A", payout_percentage: "100.00", is_active: true },
      { id: 2, grade: "Grade B", payout_percentage: "80.00", is_active: true },
      { id: 3, grade: "Grade C", payout_percentage: "60.00", is_active: true },
      { id: 4, grade: "Grade D", payout_percentage: "40.00", is_active: true },
      { id: 5, grade: "Not Payable", payout_percentage: "0.00", is_active: true },
    ],
  };

  const mockDraftPolicy = {
    id: 2,
    version: "FY27-V2.0",
    name: "Draft Policy V2",
    description: "Proposed 85/15 model",
    effective_from: "2026-10-01",
    effective_to: null,
    status: "Draft",
    individual_weight_percentage: "85.00",
    company_weight_percentage: "15.00",
    target_variable_percentage: "12.00",
    proration_method: "calendar_days",
    resigned_employee_eligible: false,
    created_by: 2,
    creator_name: "Payroll Officer",
    created_at: "2026-10-26T11:00:00Z",
    updated_at: "2026-10-26T11:00:00Z",
    grade_rules: [],
  };

  const mockListResponse = {
    items: [mockDraftPolicy, mockActivePolicy],
    total: 2,
    active_policy: mockActivePolicy,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    policyApi.listPolicies.mockResolvedValue(mockListResponse);
  });

  it("renders active policy KPIs, grade multipliers, and version history", async () => {
    render(
      <ToastProvider>
        <PolicyManagementView />
      </ToastProvider>,
    );

    expect(
      await screen.findByText("Policy Management"),
    ).toBeInTheDocument();

    expect(
      screen.getByText("FY27 Corporate Variable Pay Policy (FY27-V1.0)"),
    ).toBeInTheDocument();

    // Check KPI weights
    expect(screen.getAllByText("80%").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("20%").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("10.0%").length).toBeGreaterThanOrEqual(1);

    // Check version table
    expect(screen.getByText("FY27-V2.0")).toBeInTheDocument();
    expect(screen.getByText("Draft Policy V2")).toBeInTheDocument();
  });

  it("opens modal and allows drafting a new policy version", async () => {
    policyApi.createPolicy.mockResolvedValue({
      id: 3,
      version: "FY27-V3.0",
      name: "Draft Policy V3",
      status: "Draft",
    });

    render(
      <ToastProvider>
        <PolicyManagementView />
      </ToastProvider>,
    );

    await screen.findByText("Policy Management");

    const draftBtn = screen.getByRole("button", { name: /draft new version/i });
    fireEvent.click(draftBtn);

    expect(
      screen.getByRole("heading", { name: "Draft New Policy Version" }),
    ).toBeInTheDocument();

    // Enter version
    const versionInput = screen.getByLabelText(/version code/i);
    fireEvent.change(versionInput, { target: { value: "FY27-V3.0" } });

    const submitBtn = screen.getByRole("button", { name: /create draft policy/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(policyApi.createPolicy).toHaveBeenCalledWith(
        expect.objectContaining({
          version: "FY27-V3.0",
          individual_weight_percentage: "80.00",
          company_weight_percentage: "20.00",
        }),
      );
    });
  });

  it("opens confirmation modal and activates a draft policy", async () => {
    policyApi.activatePolicy.mockResolvedValue({
      id: 2,
      version: "FY27-V2.0",
      status: "Active",
    });

    render(
      <ToastProvider>
        <PolicyManagementView />
      </ToastProvider>,
    );

    await screen.findByText("FY27-V2.0");

    const activateBtn = screen.getByRole("button", { name: "Activate" });
    fireEvent.click(activateBtn);

    expect(
      screen.getByRole("heading", { name: "Activate Variable Pay Policy" }),
    ).toBeInTheDocument();

    const confirmBtn = screen.getByRole("button", {
      name: /confirm activation/i,
    });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(policyApi.activatePolicy).toHaveBeenCalledWith(2);
    });
  });
});
