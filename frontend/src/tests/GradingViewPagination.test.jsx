import React from "react";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { GradingView } from "../features/grading/components/GradingView.jsx";
import { gradingApi } from "../features/grading/api/gradingApi.js";

vi.mock("../lib/auth/AuthContext.jsx", () => ({
  useAuth: () => ({
    user: { id: 10, username: "manager_tech", role: "Manager" },
  }),
}));

vi.mock("../features/grading/api/gradingApi.js", () => ({
  gradingApi: {
    getQuarters: vi.fn(),
    getGradingSheet: vi.fn(),
    saveGrades: vi.fn(),
  },
}));

const quarter = {
  id: 6,
  financial_year: "FY27",
  quarter: "Q2",
  start_date: "2026-07-01",
  end_date: "2026-09-30",
  grading_start_date: "2026-10-01",
  grading_end_date: "2026-11-20",
  is_current: true,
  is_window_open: true,
  days_remaining: 18,
};

const makeSheet = (count) => ({
  quarter,
  employees: Array.from({ length: count }, (_, i) => {
    const n = String(i + 1).padStart(3, "0");
    return {
      employee_id: 100 + i,
      eid: `EMP${n}`,
      employee_name: `Person ${n}`,
      joining_date: "2023-04-10",
      manager_id: 10,
      manager_name: "Manager Tech",
      current_grade_id: null,
      grade: null,
      not_payable_reason: null,
      status: "Unassigned",
      history: [],
    };
  }),
  stats: {
    total_employees: count,
    submitted_count: 0,
    draft_count: 0,
    unassigned_count: count,
  },
  can_submit: true,
  available_quarters: [quarter],
});

describe("GradingView pagination", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    gradingApi.getGradingSheet.mockResolvedValue(makeSheet(45));
  });

  it("renders only one page of employees instead of the whole sheet", async () => {
    render(<GradingView />);

    expect(await screen.findByText("Person 001")).toBeInTheDocument();
    expect(screen.getByText("Person 010")).toBeInTheDocument();
    expect(screen.queryByText("Person 011")).not.toBeInTheDocument();
    expect(screen.getByText(/Page 1 of 5/)).toBeInTheDocument();
  });

  it("moves between pages and shows the matching rows", async () => {
    render(<GradingView />);
    await screen.findByText("Person 001");

    fireEvent.click(screen.getByLabelText("Next page"));
    expect(await screen.findByText("Person 011")).toBeInTheDocument();
    expect(screen.queryByText("Person 001")).not.toBeInTheDocument();

    fireEvent.click(screen.getByLabelText("Last page"));
    expect(await screen.findByText("Person 045")).toBeInTheDocument();
    expect(screen.queryByText("Person 040")).not.toBeInTheDocument();
  });

  it("keeps unsaved grade edits when paging away and back", async () => {
    render(<GradingView />);
    await screen.findByText("Person 001");

    fireEvent.change(screen.getByLabelText("Grade for Person 001"), {
      target: { value: "Grade B" },
    });

    fireEvent.click(screen.getByLabelText("Next page"));
    await screen.findByText("Person 011");
    fireEvent.click(screen.getByLabelText("Previous page"));

    const select = await screen.findByLabelText("Grade for Person 001");
    expect(select).toHaveValue("Grade B");
  });

  it("returns to page 1 when the search changes and paginates the matches", async () => {
    render(<GradingView />);
    await screen.findByText("Person 001");
    fireEvent.click(screen.getByLabelText("Next page"));
    await screen.findByText("Person 011");

    fireEvent.change(screen.getByPlaceholderText(/search employee/i), {
      target: { value: "Person 04" },
    });

    // EMP040..EMP045 = 6 matches, all on a single page.
    expect(await screen.findByText("Person 040")).toBeInTheDocument();
    expect(screen.queryByText("Person 021")).not.toBeInTheDocument();
    expect(screen.getByText(/Page 1 of 1/)).toBeInTheDocument();
    const rows = screen.getAllByRole("row");
    // header + 6 matches
    expect(rows).toHaveLength(7);
    expect(within(rows[1]).getByText("Person 040")).toBeInTheDocument();
  });

  it("changes the number of rows per page", async () => {
    render(<GradingView />);
    await screen.findByText("Person 001");

    fireEvent.change(screen.getByLabelText("Rows per page"), {
      target: { value: "50" },
    });

    expect(await screen.findByText("Person 045")).toBeInTheDocument();
    expect(screen.getByText(/Page 1 of 1/)).toBeInTheDocument();
  });
});
