import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { DashboardView } from "../features/dashboard/components/DashboardView.jsx";
import { dashboardApi } from "../features/dashboard/api/dashboardApi.js";
import { AuthProvider } from "../lib/auth/AuthContext.jsx";
import { authApi } from "../lib/api/client.js";

vi.mock("../features/dashboard/api/dashboardApi.js", () => ({
  dashboardApi: {
    getSummary: vi.fn(),
  },
}));

vi.mock("../lib/api/client.js", () => ({
  authApi: {
    login: vi.fn(),
    getSession: vi.fn(),
    logout: vi.fn().mockResolvedValue({ status: "ok" }),
  },
  apiFetch: vi.fn(),
  setCsrfToken: vi.fn(),
  getCsrfToken: vi.fn(),
}));

describe("DashboardView Component", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders wireframe Screen 1 elements when metrics are loaded", async () => {
    authApi.getSession.mockResolvedValueOnce({
      user: {
        id: 1,
        username: "admin",
        full_name: "Admin User",
        role: "Admin",
      },
    });

    dashboardApi.getSummary.mockResolvedValueOnce({
      role: "Admin",
      user_full_name: "Admin User",
      total_employees: 250,
      active_quarter: {
        id: 1,
        financial_year: "FY27",
        quarter: "Q1",
        start_date: "2026-04-01",
        end_date: "2026-06-30",
        grading_start_date: "2026-07-01",
        grading_end_date: "2026-07-20",
        is_grading_open: true,
        days_remaining: 4,
      },
      graded_count: 180,
      pending_grade_count: 60,
      not_payable_count: 10,
      completion_percentage: 72.0,
      pending_percentage: 24.0,
      active_policy_version: "v1.0",
      grade_distribution: {
        grade_a: 80,
        grade_b: 60,
        grade_c: 30,
        grade_d: 10,
        not_payable: 10,
      },
      manager_progress: [
        {
          manager_name: "Manager 1",
          total_employees: 40,
          graded: 36,
          pending: 4,
          completion_percentage: 90.0,
        },
        {
          manager_name: "Manager 2",
          total_employees: 35,
          graded: 20,
          pending: 15,
          completion_percentage: 57.1,
        },
      ],
      quarter_windows: [
        {
          quarter_name: "Q1 Grading Window",
          period_label: "01 Jul 2026 - 20 Jul 2026",
          status: "Open",
        },
        {
          quarter_name: "Q2 Grading Window",
          period_label: "01 Oct 2026 - 20 Oct 2026",
          status: "Upcoming",
        },
      ],
      recent_activity: [],
    });

    render(
      <AuthProvider>
        <DashboardView />
      </AuthProvider>,
    );

    expect(
      screen.getByText(/loading operational metrics/i),
    ).toBeInTheDocument();

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: /^Dashboard$/i }),
      ).toBeInTheDocument();
    });

    // Top 4 Stat Cards
    expect(screen.getAllByText("250").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Total Employees")).toBeInTheDocument();
    expect(screen.getByText("View Details")).toBeInTheDocument();

    expect(screen.getAllByText("180").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Graded").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("72% Completed")).toBeInTheDocument();

    expect(screen.getAllByText("60").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Pending").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("24% Pending")).toBeInTheDocument();

    expect(screen.getAllByText("4").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Days Left")).toBeInTheDocument();
    expect(
      screen.getByText("Grading closes on 20 Jul 2026"),
    ).toBeInTheDocument();

    // Middle Charts
    expect(screen.getByText("Grading Progress (FY27 Q1)")).toBeInTheDocument();
    expect(
      screen.getByText("Grade Distribution (FY27 Q1)"),
    ).toBeInTheDocument();
    expect(screen.getByText("80")).toBeInTheDocument(); // Grade A bar count
    expect(screen.getByText("30")).toBeInTheDocument(); // Grade C bar count

    // Bottom Tables & Panels
    expect(screen.getByText("Manager-wise Grading Status")).toBeInTheDocument();
    expect(screen.getByText("Manager 1")).toBeInTheDocument();
    expect(screen.getByText("Manager 2")).toBeInTheDocument();
    expect(screen.getByText("90%")).toBeInTheDocument();

    expect(screen.getByText("Important Dates")).toBeInTheDocument();
    expect(screen.getByText("Q1 Grading Window")).toBeInTheDocument();
    expect(screen.getByText("01 Jul 2026 - 20 Jul 2026")).toBeInTheDocument();
    expect(screen.getByText("Open")).toBeInTheDocument();
    expect(screen.getByText("Upcoming")).toBeInTheDocument();
  });

  it("renders empty state gracefully when no active quarter is configured", async () => {
    authApi.getSession.mockResolvedValueOnce({
      user: {
        id: 1,
        username: "admin",
        full_name: "Admin User",
        role: "Admin",
      },
    });

    dashboardApi.getSummary.mockResolvedValueOnce({
      role: "Admin",
      user_full_name: "Admin User",
      total_employees: 0,
      active_quarter: null,
      graded_count: 0,
      pending_grade_count: 0,
      not_payable_count: 0,
      completion_percentage: 0.0,
      pending_percentage: 0.0,
      active_policy_version: null,
      grade_distribution: {
        grade_a: 0,
        grade_b: 0,
        grade_c: 0,
        grade_d: 0,
        not_payable: 0,
      },
      manager_progress: [],
      quarter_windows: [],
      recent_activity: [],
    });

    render(
      <AuthProvider>
        <DashboardView />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(
        screen.getByText(/No Active Financial Quarter Configured/i),
      ).toBeInTheDocument();
    });

    expect(
      screen.getByText("No manager grading records available."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("No quarter schedules available."),
    ).toBeInTheDocument();
  });
});
