import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { PayoutCalculatorView } from "../features/calculations/components/PayoutCalculatorView.jsx";
import { calculationApi } from "../features/calculations/api/calculationApi.js";
import { ToastProvider } from "../components/ui/Toast.jsx";

vi.mock("../features/calculations/api/calculationApi.js", () => ({
  calculationApi: {
    getQuarters: vi.fn(),
    getPreview: vi.fn(),
    executeRun: vi.fn(),
    getCalculations: vi.fn(),
  },
}));

describe("PayoutCalculatorView Component", () => {
  const mockQuarters = [
    {
      id: 5,
      financial_year: "FY27",
      quarter: "Q1",
      start_date: "2026-04-01",
      end_date: "2026-06-30",
      status: "Closed",
      is_active: false,
      today: "2026-10-26",
    },
    {
      id: 6,
      financial_year: "FY27",
      quarter: "Q2",
      start_date: "2026-07-01",
      end_date: "2026-09-30",
      status: "Closed",
      is_active: false,
      today: "2026-10-26",
    },
    {
      id: 7,
      financial_year: "FY27",
      quarter: "Q3",
      start_date: "2026-10-01",
      end_date: "2026-12-31",
      status: "Active",
      is_active: true,
      today: "2026-10-26",
    },
    {
      id: 8,
      financial_year: "FY27",
      quarter: "Q4",
      start_date: "2027-01-01",
      end_date: "2027-03-31",
      status: "Upcoming",
      is_future: true,
      is_active: false,
      today: "2026-10-26",
    },
  ];

  const mockPreviewResponse = {
    summary: {
      quarter_id: 6,
      quarter_label: "FY27 Q2",
      policy_version: "FY27-V1.0",
      individual_weight_percentage: "80.00",
      company_weight_percentage: "20.00",
      target_variable_percentage: "10.00",
      proration_method: "calendar_days",
      company_performance_percentage: "104.20",
      has_company_performance: true,
      total_employees: 3,
      calculated_count: 2,
      excluded_count: 1,
      pending_count: 0,
      total_payout_amount: "51000.00",
      average_payout_amount: "25500.00",
    },
    items: [
      {
        employee_id: 1,
        eid: "EMP001",
        employee_name: "Aarav Sharma",
        quarter_id: 6,
        quarter_label: "FY27 Q2",
        policy_version_id: 1,
        policy_version: "FY27-V1.0",
        base_salary: "1200000.00",
        eligible_amount: "30000.00",
        grade: "Grade A",
        grade_factor: "1.0000",
        company_factor: "1.0420",
        performance_factor: "1.0084",
        proration_factor: "1.0000",
        active_days: 92,
        total_quarter_days: 92,
        calculated_amount: "30252.00",
        status: "Calculated",
        reason: null,
        warnings: [],
      },
      {
        employee_id: 2,
        eid: "EMP002",
        employee_name: "Bhavna Patel",
        quarter_id: 6,
        quarter_label: "FY27 Q2",
        policy_version_id: 1,
        policy_version: "FY27-V1.0",
        base_salary: "1000000.00",
        eligible_amount: "25000.00",
        grade: "Grade B",
        grade_factor: "0.8000",
        company_factor: "1.0420",
        performance_factor: "0.8484",
        proration_factor: "1.0000",
        active_days: 92,
        total_quarter_days: 92,
        calculated_amount: "21210.00",
        status: "Calculated",
        reason: null,
        warnings: [],
      },
      {
        employee_id: 3,
        eid: "EMP003",
        employee_name: "Divya Rao",
        quarter_id: 6,
        quarter_label: "FY27 Q2",
        policy_version_id: 1,
        policy_version: "FY27-V1.0",
        base_salary: "800000.00",
        eligible_amount: "20000.00",
        grade: "Not Payable",
        grade_factor: "0.0000",
        company_factor: "1.0420",
        performance_factor: "0.0000",
        proration_factor: "1.0000",
        active_days: 92,
        total_quarter_days: 92,
        calculated_amount: "0.00",
        status: "Excluded",
        reason: "Not Payable: PIP in progress",
        warnings: [],
      },
    ],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    calculationApi.getQuarters.mockResolvedValue(mockQuarters);
    calculationApi.getPreview.mockResolvedValue(mockPreviewResponse);
    calculationApi.getCalculations.mockResolvedValue({ records: [] });
  });

  it("renders calculation summary KPIs, policy banner, and employee breakdown", async () => {
    render(
      <ToastProvider>
        <PayoutCalculatorView />
      </ToastProvider>
    );

    // Wait for async calculation data to load
    expect(await screen.findByText("Total Outflow")).toBeInTheDocument();

    // Operational heading
    expect(
      screen.getByRole("heading", { name: "Variable Pay Calculations" })
    ).toBeInTheDocument();

    // Summary cards
    expect(screen.getByText("Employees Calculated")).toBeInTheDocument();
    expect(screen.getByText("Average Payout")).toBeInTheDocument();
    expect(screen.getByText("Excluded / Pending")).toBeInTheDocument();

    // Policy banner
    expect(screen.getByText("FY27-V1.0")).toBeInTheDocument();
    expect(screen.getByText("104.20%")).toBeInTheDocument();

    // Employee items
    expect(screen.getByText("Aarav Sharma")).toBeInTheDocument();
    expect(screen.getByText("EMP001")).toBeInTheDocument();
    expect(screen.getByText("Bhavna Patel")).toBeInTheDocument();
    expect(screen.getByText("Divya Rao")).toBeInTheDocument();
    expect(screen.getByText("Not Payable: PIP in progress")).toBeInTheDocument();
  });

  it("filters calculation table rows using the search input", async () => {
    render(
      <ToastProvider>
        <PayoutCalculatorView />
      </ToastProvider>
    );

    expect(await screen.findByText("Aarav Sharma")).toBeInTheDocument();
    expect(screen.getByText("Bhavna Patel")).toBeInTheDocument();

    const searchInput = screen.getByPlaceholderText("Search by name or EID...");
    fireEvent.change(searchInput, { target: { value: "Bhavna" } });

    expect(screen.queryByText("Aarav Sharma")).not.toBeInTheDocument();
    expect(screen.getByText("Bhavna Patel")).toBeInTheDocument();
  });

  it("filters calculation table rows using the status dropdown", async () => {
    render(
      <ToastProvider>
        <PayoutCalculatorView />
      </ToastProvider>
    );

    expect(await screen.findByText("Aarav Sharma")).toBeInTheDocument();
    expect(screen.getByText("Divya Rao")).toBeInTheDocument();

    const statusSelect = screen.getByLabelText(/Filter by calculation status/i);
    expect(statusSelect).toBeInTheDocument();

    // Select EXCLUDED
    fireEvent.change(statusSelect, { target: { value: "EXCLUDED" } });

    // Only Divya Rao (Not Payable/Excluded) should remain
    expect(screen.queryByText("Aarav Sharma")).not.toBeInTheDocument();
    expect(screen.queryByText("Bhavna Patel")).not.toBeInTheDocument();
    expect(screen.getByText("Divya Rao")).toBeInTheDocument();

    // Select CALCULATED
    fireEvent.change(statusSelect, { target: { value: "CALCULATED" } });
    expect(screen.getByText("Aarav Sharma")).toBeInTheDocument();
    expect(screen.getByText("Bhavna Patel")).toBeInTheDocument();
    expect(screen.queryByText("Divya Rao")).not.toBeInTheDocument();
  });

  it("opens commit modal and commits calculations with audit notes", async () => {
    calculationApi.executeRun.mockResolvedValue({
      message: "Calculated and saved payouts for 3 employees in FY27 Q2.",
      quarter_id: 6,
      records_committed: 3,
      total_payout_amount: "51462.00",
      summary: mockPreviewResponse.summary,
    });

    render(
      <ToastProvider>
        <PayoutCalculatorView />
      </ToastProvider>
    );

    expect(await screen.findByText("Aarav Sharma")).toBeInTheDocument();

    const commitBtn = screen.getByRole("button", { name: /Commit Payouts/i });
    fireEvent.click(commitBtn);

    // Modal opens
    expect(
      await screen.findByRole("heading", { name: "Commit Variable Pay Calculations" })
    ).toBeInTheDocument();
    expect(screen.getByText(/Audit Record Commitment:/i)).toBeInTheDocument();

    // Fill notes
    const notesInput = screen.getByLabelText(/Audit Notes/i);
    fireEvent.change(notesInput, { target: { value: "Final Q2 approved payroll" } });

    // Confirm commit
    const confirmBtn = screen.getByRole("button", { name: /Confirm and Commit/i });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(calculationApi.executeRun).toHaveBeenCalledWith({
        quarterId: 6,
        notes: "Final Q2 approved payroll",
      });
    });
  });

  it("paginates calculation items and supports moving across pages", async () => {
    // Generate 15 employee items
    const manyItems = Array.from({ length: 15 }, (_, i) => ({
      employee_id: i + 1,
      eid: `EMP${String(i + 1).padStart(3, "0")}`,
      employee_name: `Employee ${i + 1}`,
      quarter_id: 6,
      quarter_label: "FY27 Q2",
      policy_version_id: 1,
      policy_version: "FY27-V1.0",
      base_salary: "1200000.00",
      eligible_amount: "30000.00",
      grade: "Grade A",
      grade_factor: "1.0000",
      company_factor: "1.0420",
      performance_factor: "1.0084",
      proration_factor: "1.0000",
      active_days: 92,
      total_quarter_days: 92,
      calculated_amount: "30252.00",
      status: "Calculated",
      reason: null,
      warnings: [],
    }));

    calculationApi.getPreview.mockResolvedValue({
      summary: {
        ...mockPreviewResponse.summary,
        total_employees: 15,
        calculated_count: 15,
      },
      items: manyItems,
    });

    render(
      <ToastProvider>
        <PayoutCalculatorView />
      </ToastProvider>
    );

    // Initial page shows Employee 1 through Employee 10
    expect(await screen.findByText("Employee 1")).toBeInTheDocument();
    expect(screen.getByText("Employee 10")).toBeInTheDocument();
    expect(screen.queryByText("Employee 11")).not.toBeInTheDocument();

    // Check pagination status text
    expect(screen.getByText(/Page 1 of 2/i)).toBeInTheDocument();

    // Click next page
    const nextBtn = screen.getByRole("button", { name: /Next page/i });
    fireEvent.click(nextBtn);

    // Page 2 shows Employee 11 through Employee 15
    expect(await screen.findByText("Employee 11")).toBeInTheDocument();
    expect(screen.getByText("Employee 15")).toBeInTheDocument();
    expect(screen.queryByText("Employee 1")).not.toBeInTheDocument();
    expect(screen.getByText(/Page 2 of 2/i)).toBeInTheDocument();
  });

  it("disables ongoing and upcoming quarters in the dropdown selector", async () => {
    render(
      <ToastProvider>
        <PayoutCalculatorView />
      </ToastProvider>
    );

    expect(await screen.findByText("Total Outflow")).toBeInTheDocument();

    const quarterSelect = screen.getByLabelText(/Quarter:/i);
    const options = Array.from(quarterSelect.querySelectorAll("option"));

    // Ended quarters should be enabled
    const q1Option = options.find((opt) => opt.value === "5");
    expect(q1Option).toBeDefined();
    expect(q1Option).not.toBeDisabled();

    const q2Option = options.find((opt) => opt.value === "6");
    expect(q2Option).toBeDefined();
    expect(q2Option).not.toBeDisabled();

    // Ongoing quarter (FY27 Q3) should be disabled
    const ongoingOption = options.find((opt) => opt.value === "7");
    expect(ongoingOption).toBeDefined();
    expect(ongoingOption).toBeDisabled();
    expect(ongoingOption.textContent).toContain("Ongoing - Ends");

    // Upcoming quarter (FY27 Q4) should be disabled
    const upcomingOption = options.find((opt) => opt.value === "8");
    expect(upcomingOption).toBeDefined();
    expect(upcomingOption).toBeDisabled();
    expect(upcomingOption.textContent).toContain("Upcoming - Not Started");
  });
});
