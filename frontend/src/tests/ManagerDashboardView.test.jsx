import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { DashboardView } from "../features/dashboard/components/DashboardView.jsx";
import { dashboardApi } from "../features/dashboard/api/dashboardApi.js";

let mockRole = "Manager";

vi.mock("../lib/auth/AuthContext.jsx", () => ({
  useAuth: () => ({
    user: { id: 10, username: "mgr", full_name: "Mira Rao", role: mockRole },
  }),
}));

vi.mock("../features/dashboard/api/dashboardApi.js", () => ({
  dashboardApi: {
    getSummary: vi.fn(),
    getManagerDashboard: vi.fn(),
    getPendingEmployees: vi.fn(),
  },
}));

vi.mock("../features/notifications/api/notificationsApi.js", () => ({
  notificationsApi: {
    getAlerts: vi.fn().mockResolvedValue([]),
    getPendingManagers: vi.fn().mockResolvedValue([]),
    sendReminders: vi.fn(),
  },
}));

const quarterOpen = {
  id: 2,
  financial_year: "FY27",
  quarter: "Q2",
  start_date: "2026-07-01",
  end_date: "2026-09-30",
  grading_start_date: "2026-10-01",
  grading_end_date: "2026-10-20",
  is_current: true,
  is_window_open: true,
  days_remaining: 3,
};

const quarterClosed = {
  ...quarterOpen,
  id: 1,
  quarter: "Q1",
  is_current: false,
  is_window_open: false,
  days_remaining: 0,
  grading_start_date: "2026-07-01",
  grading_end_date: "2026-07-20",
};

const dist = (a = 0, b = 0, c = 0, d = 0, np = 0) => ({
  grade_a: a,
  grade_b: b,
  grade_c: c,
  grade_d: d,
  not_payable: np,
});

const overview = (quarter, overrides = {}) => ({
  manager_name: "Mira Rao",
  quarter,
  available_quarters: [
    { id: 2, label: "FY27 Q2", status: "Open", is_current: true },
    { id: 1, label: "FY27 Q1", status: "Closed", is_current: false },
  ],
  team: {
    total: 10,
    submitted: 6,
    draft: 1,
    not_started: 3,
    not_payable: 1,
    completion_percentage: 60.0,
  },
  grade_distribution: dist(3, 2, 0, 0, 1),
  trend: [
    {
      quarter_id: 1,
      label: "FY27 Q1",
      total: 10,
      submitted: 10,
      completion_percentage: 100.0,
      grade_distribution: dist(5, 4, 1),
    },
    {
      quarter_id: 2,
      label: "FY27 Q2",
      total: 10,
      submitted: 6,
      completion_percentage: 60.0,
      grade_distribution: dist(3, 2, 0, 0, 1),
    },
  ],
  quarter_windows: [
    {
      quarter_name: "Q2 Grading Window",
      period_label: "01 Oct 2026 - 20 Oct 2026",
      status: "Open",
    },
  ],
  ...overrides,
});

const pendingPage = (items, total = items.length) => ({
  items,
  total,
  page: 1,
  page_size: 10,
  total_pages: Math.max(1, Math.ceil(total / 10)),
});

const pendingItems = [
  {
    employee_id: 1,
    eid: "AE101",
    employee_name: "Kyle Reese",
    joining_date: "2024-03-15",
    status: "Draft",
    draft_grade: "Grade B",
  },
  {
    employee_id: 2,
    eid: "AE102",
    employee_name: "Sarah Connor",
    joining_date: "2024-01-10",
    status: "Not Started",
    draft_grade: null,
  },
];

describe("Manager dashboard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRole = "Manager";
    dashboardApi.getManagerDashboard.mockResolvedValue(overview(quarterOpen));
    dashboardApi.getPendingEmployees.mockResolvedValue(
      pendingPage(pendingItems),
    );
  });

  it("is shown to managers instead of the organisation dashboard", async () => {
    render(<DashboardView onNavigate={vi.fn()} />);

    expect(await screen.findByText("My Team Dashboard")).toBeInTheDocument();
    expect(dashboardApi.getSummary).not.toHaveBeenCalled();
  });

  it("shows team status, deadline, pending employees and quarter history", async () => {
    render(<DashboardView onNavigate={vi.fn()} />);

    expect(await screen.findByText("My Team Dashboard")).toBeInTheDocument();
    expect(screen.getByText("3 days left")).toBeInTheDocument();
    expect(screen.getByText("60% complete")).toBeInTheDocument();
    expect(screen.getByText("In Draft")).toBeInTheDocument();
    expect(screen.getByText("Not Started")).toBeInTheDocument();

    // Pending employees with their status
    expect(await screen.findByText("Kyle Reese")).toBeInTheDocument();
    expect(screen.getByText("Sarah Connor")).toBeInTheDocument();
    expect(screen.getByText("Grade B")).toBeInTheDocument();

    // Trend table and important dates
    expect(
      screen.getByRole("table", {
        name: /team grading completion and grades/i,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("10/10 (100%)")).toBeInTheDocument();
    expect(screen.getByText("Q2 Grading Window")).toBeInTheDocument();
  });

  it("jumps to the grading sheet from Grade now", async () => {
    const onNavigate = vi.fn();
    render(<DashboardView onNavigate={onNavigate} />);

    fireEvent.click(await screen.findByRole("button", { name: /grade now/i }));
    expect(onNavigate).toHaveBeenCalledWith("grading");
  });

  it("filters the pending list by status", async () => {
    render(<DashboardView onNavigate={vi.fn()} />);
    await screen.findByText("Kyle Reese");

    dashboardApi.getPendingEmployees.mockResolvedValueOnce(
      pendingPage([pendingItems[0]]),
    );
    fireEvent.change(screen.getByLabelText("Filter pending employees"), {
      target: { value: "draft" },
    });

    await waitFor(() =>
      expect(dashboardApi.getPendingEmployees).toHaveBeenLastCalledWith(
        expect.objectContaining({ status: "draft", quarterId: 2, page: 1 }),
      ),
    );
    await waitFor(() =>
      expect(screen.queryByText("Sarah Connor")).not.toBeInTheDocument(),
    );
  });

  it("switches to a past quarter and becomes read-only", async () => {
    render(<DashboardView onNavigate={vi.fn()} />);
    await screen.findByText("Kyle Reese");

    dashboardApi.getManagerDashboard.mockResolvedValueOnce(
      overview(quarterClosed, {
        team: {
          total: 10,
          submitted: 10,
          draft: 0,
          not_started: 0,
          not_payable: 0,
          completion_percentage: 100.0,
        },
      }),
    );
    dashboardApi.getPendingEmployees.mockResolvedValue(pendingPage([]));
    fireEvent.change(screen.getByLabelText("Select Financial Quarter"), {
      target: { value: "1" },
    });

    await waitFor(() =>
      expect(dashboardApi.getManagerDashboard).toHaveBeenLastCalledWith(1),
    );
    expect(
      await screen.findByText(/this quarter is read-only/i),
    ).toBeInTheDocument();
    expect(screen.getByText("Window closed")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /grade now/i }),
    ).not.toBeInTheDocument();
    await waitFor(() =>
      expect(dashboardApi.getPendingEmployees).toHaveBeenLastCalledWith(
        expect.objectContaining({ quarterId: 1 }),
      ),
    );
  });

  it("shows an all-caught-up state when nothing is pending", async () => {
    dashboardApi.getManagerDashboard.mockResolvedValue(
      overview(quarterOpen, {
        team: {
          total: 10,
          submitted: 10,
          draft: 0,
          not_started: 0,
          not_payable: 0,
          completion_percentage: 100.0,
        },
      }),
    );
    dashboardApi.getPendingEmployees.mockResolvedValue(pendingPage([]));

    render(<DashboardView onNavigate={vi.fn()} />);

    expect(await screen.findByText("All caught up")).toBeInTheDocument();
  });

  it("explains when no employees are assigned yet", async () => {
    dashboardApi.getManagerDashboard.mockResolvedValue(
      overview(quarterOpen, {
        team: {
          total: 0,
          submitted: 0,
          draft: 0,
          not_started: 0,
          not_payable: 0,
          completion_percentage: 0,
        },
        trend: [],
      }),
    );
    dashboardApi.getPendingEmployees.mockResolvedValue(pendingPage([]));

    render(<DashboardView onNavigate={vi.fn()} />);

    expect(
      await screen.findByText("No employees assigned to you"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/no quarter history available/i),
    ).toBeInTheDocument();
  });

  it("shows an error with retry when the dashboard cannot load", async () => {
    dashboardApi.getManagerDashboard.mockRejectedValueOnce(
      new Error("Server unavailable"),
    );

    render(<DashboardView onNavigate={vi.fn()} />);

    expect(await screen.findByText("Server unavailable")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /retry loading/i }));
    expect(await screen.findByText("My Team Dashboard")).toBeInTheDocument();
  });

  it("keeps the organisation dashboard for Payroll", async () => {
    mockRole = "Payroll";
    dashboardApi.getSummary.mockResolvedValue({
      role: "Payroll",
      user_full_name: "Payroll User",
      total_employees: 5,
      active_quarter: null,
      graded_count: 0,
      pending_grade_count: 5,
      not_payable_count: 0,
      completion_percentage: 0,
      pending_percentage: 100,
      grade_distribution: dist(),
      manager_progress: [],
      quarter_windows: [],
      recent_activity: [],
    });

    render(<DashboardView onNavigate={vi.fn()} />);

    expect(await screen.findByText("Total Employees")).toBeInTheDocument();
    expect(dashboardApi.getManagerDashboard).not.toHaveBeenCalled();
  });
});
