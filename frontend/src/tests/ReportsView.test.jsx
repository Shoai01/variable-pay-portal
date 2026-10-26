import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { ReportsView } from "../features/reports/components/ReportsView.jsx";
import { reportApi } from "../features/reports/api/reportApi.js";
import { ToastProvider } from "../components/ui/Toast.jsx";

vi.mock("../features/reports/api/reportApi.js", () => ({
  reportApi: {
    getQuarters: vi.fn(),
    getPayoutReport: vi.fn(),
    downloadPayoutExcel: vi.fn(),
    downloadPayoutCsv: vi.fn(),
    getManagerCompliance: vi.fn(),
    getAuditTrail: vi.fn(),
    downloadAuditCsv: vi.fn(),
  },
}));

describe("ReportsView Component", () => {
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
  ];

  const mockPayoutReport = {
    summary: {
      quarter_id: 6,
      quarter_label: "FY27 Q2",
      policy_version: "FY27-V1.0",
      total_employees: 3,
      paid_employees_count: 2,
      excluded_employees_count: 1,
      total_payout_amount: "55000.00",
      average_payout_amount: "27500.00",
      max_payout_amount: "30000.00",
      min_payout_amount: "25000.00",
    },
    items: [
      {
        calculation_id: 101,
        employee_id: 1,
        eid: "EMP001",
        employee_name: "Aarav Sharma",
        manager_name: "Vikram Malhotra",
        quarter_label: "FY27 Q2",
        policy_version: "FY27-V1.0",
        base_salary: "1200000.00",
        eligible_amount: "30000.00",
        grade: "Grade A",
        grade_factor: "1.0000",
        company_factor: "1.0000",
        performance_factor: "1.0000",
        proration_factor: "1.0000",
        calculated_amount: "30000.00",
        status: "Calculated",
        reason: null,
        calculated_at: "2026-10-26T10:00:00Z",
      },
      {
        calculation_id: 102,
        employee_id: 2,
        eid: "EMP002",
        employee_name: "Bhavna Patel",
        manager_name: "Vikram Malhotra",
        quarter_label: "FY27 Q2",
        policy_version: "FY27-V1.0",
        base_salary: "1000000.00",
        eligible_amount: "25000.00",
        grade: "Grade B",
        grade_factor: "0.8000",
        company_factor: "1.0000",
        performance_factor: "0.8400",
        proration_factor: "1.0000",
        calculated_amount: "25000.00",
        status: "Calculated",
        reason: null,
        calculated_at: "2026-10-26T10:00:00Z",
      },
      {
        calculation_id: 103,
        employee_id: 3,
        eid: "EMP003",
        employee_name: "Chetan Verma",
        manager_name: "Rohit Deshmukh",
        quarter_label: "FY27 Q2",
        policy_version: "FY27-V1.0",
        base_salary: "800000.00",
        eligible_amount: "20000.00",
        grade: "Not Payable",
        grade_factor: "0.0000",
        company_factor: "1.0000",
        performance_factor: "0.2000",
        proration_factor: "1.0000",
        calculated_amount: "0.00",
        status: "Excluded",
        reason: "Performance Grade is Not Payable",
        calculated_at: "2026-10-26T10:00:00Z",
      },
    ],
  };

  const mockComplianceReport = {
    quarter_label: "FY27 Q2",
    total_managers: 2,
    total_employees: 3,
    total_graded: 3,
    overall_completion_percentage: "100.0",
    items: [
      {
        manager_id: 11,
        manager_name: "Vikram Malhotra",
        total_reports: 2,
        graded_count: 2,
        pending_count: 0,
        completion_percentage: "100.0",
        grade_a_count: 1,
        grade_b_count: 1,
        grade_c_count: 0,
        grade_d_count: 0,
        not_payable_count: 0,
      },
      {
        manager_id: 12,
        manager_name: "Rohit Deshmukh",
        total_reports: 1,
        graded_count: 1,
        pending_count: 0,
        completion_percentage: "100.0",
        grade_a_count: 0,
        grade_b_count: 0,
        grade_c_count: 0,
        grade_d_count: 0,
        not_payable_count: 1,
      },
    ],
  };

  const mockAuditReport = {
    total_events: 2,
    events: [
      {
        id: 1,
        action: "CALCULATION_COMMIT",
        entity_type: "PayoutCalculation",
        entity_id: 101,
        username: "payroll_admin",
        user_role: "Payroll",
        details: { count: 3, total_payout: "55000.00" },
        created_at: "2026-10-26T10:00:00Z",
      },
      {
        id: 2,
        action: "POLICY_PUBLISH",
        entity_type: "PolicyVersion",
        entity_id: 1,
        username: "payroll_admin",
        user_role: "Payroll",
        details: { version: "FY27-V1.0" },
        created_at: "2026-10-25T14:30:00Z",
      },
    ],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    reportApi.getQuarters.mockResolvedValue(mockQuarters);
    reportApi.getPayoutReport.mockResolvedValue(mockPayoutReport);
    reportApi.getManagerCompliance.mockResolvedValue(mockComplianceReport);
    reportApi.getAuditTrail.mockResolvedValue(mockAuditReport);
    reportApi.downloadPayoutExcel.mockResolvedValue();
    reportApi.downloadPayoutCsv.mockResolvedValue();
    reportApi.downloadAuditCsv.mockResolvedValue();
  });

  it("renders reports heading and default payout disbursement view", async () => {
    render(
      <ToastProvider>
        <ReportsView />
      </ToastProvider>
    );

    expect(await screen.findByText("Reports & Payroll Exports")).toBeInTheDocument();
    expect(screen.getByText("Payout Disbursement Report")).toBeInTheDocument();
    expect(screen.getByText("Manager Grading Compliance")).toBeInTheDocument();
    expect(screen.getByText("System Audit Trail")).toBeInTheDocument();

    // Verify summary metrics
    await waitFor(() => {
      expect(screen.getByText("Aarav Sharma")).toBeInTheDocument();
      expect(screen.getByText("Bhavna Patel")).toBeInTheDocument();
      expect(screen.getByText("Chetan Verma")).toBeInTheDocument();
    });

    expect(screen.getByText("Total Payout Disbursement")).toBeInTheDocument();
    expect(screen.getByText("Employees Paid")).toBeInTheDocument();
  });

  it("filters payout table by search and status dropdown", async () => {
    render(
      <ToastProvider>
        <ReportsView />
      </ToastProvider>
    );

    await screen.findByText("Aarav Sharma");

    // Search for Bhavna
    const searchInput = screen.getByPlaceholderText("Search by EID, Name, or Manager...");
    fireEvent.change(searchInput, { target: { value: "Bhavna" } });

    expect(screen.getByText("Bhavna Patel")).toBeInTheDocument();
    expect(screen.queryByText("Aarav Sharma")).not.toBeInTheDocument();

    // Clear search
    fireEvent.change(searchInput, { target: { value: "" } });

    // Filter by Excluded
    const statusSelect = screen.getByLabelText(/Status:/i);
    fireEvent.change(statusSelect, { target: { value: "EXCLUDED" } });

    expect(screen.getByText("Chetan Verma")).toBeInTheDocument();
    expect(screen.queryByText("Aarav Sharma")).not.toBeInTheDocument();
    expect(screen.queryByText("Bhavna Patel")).not.toBeInTheDocument();
  });

  it("triggers Excel and CSV disbursement downloads", async () => {
    render(
      <ToastProvider>
        <ReportsView />
      </ToastProvider>
    );

    await screen.findByText("Aarav Sharma");

    const excelBtn = screen.getByRole("button", { name: /Export Excel/i });
    fireEvent.click(excelBtn);
    await waitFor(() => {
      expect(reportApi.downloadPayoutExcel).toHaveBeenCalledWith(6, "FY27_Q2");
    });

    const csvBtn = screen.getByRole("button", { name: /Export CSV/i });
    fireEvent.click(csvBtn);
    await waitFor(() => {
      expect(reportApi.downloadPayoutCsv).toHaveBeenCalledWith(6, "FY27_Q2");
    });
  });

  it("switches to Manager Grading Compliance tab", async () => {
    render(
      <ToastProvider>
        <ReportsView />
      </ToastProvider>
    );

    const complianceTab = await screen.findByRole("button", { name: /Manager Grading Compliance/i });
    fireEvent.click(complianceTab);

    expect(await screen.findByText("Reporting Managers")).toBeInTheDocument();
    expect(screen.getByText("Graded Submissions")).toBeInTheDocument();
    expect(screen.getByText("Vikram Malhotra")).toBeInTheDocument();
    expect(screen.getByText("Rohit Deshmukh")).toBeInTheDocument();
  });

  it("switches to System Audit Trail tab and triggers audit export", async () => {
    render(
      <ToastProvider>
        <ReportsView />
      </ToastProvider>
    );

    const auditTab = await screen.findByRole("button", { name: /System Audit Trail/i });
    fireEvent.click(auditTab);

    expect(await screen.findByText("CALCULATION_COMMIT")).toBeInTheDocument();
    expect(screen.getByText("POLICY_PUBLISH")).toBeInTheDocument();

    const exportAuditBtn = screen.getByRole("button", { name: /Export Audit CSV/i });
    fireEvent.click(exportAuditBtn);
    await waitFor(() => {
      expect(reportApi.downloadAuditCsv).toHaveBeenCalled();
    });
  });
});
