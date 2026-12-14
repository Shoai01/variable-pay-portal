import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { gradingApi } from "../features/grading/api/gradingApi.js";
import { GradingView } from "../features/grading/components/GradingView.jsx";
import { useAuth } from "../lib/auth/AuthContext.jsx";

vi.mock("../lib/auth/AuthContext.jsx", () => ({ useAuth: vi.fn() }));
vi.mock("../features/grading/api/gradingApi.js", () => ({
  gradingApi: {
    getGradingSheet: vi.fn(),
    reopenGrade: vi.fn(),
    saveGrades: vi.fn(),
  },
}));

const quarter = {
  id: 6,
  financial_year: "FY27",
  quarter: "Q3",
  is_window_open: true,
};
const history = (grades) =>
  ["FY26 Q3", "FY26 Q4", "FY27 Q1", "FY27 Q2"].map((quarter_label, i) => ({
    quarter_label,
    grade: grades[i],
  }));
const longComment =
  "Please re-check this rating against the signed-off calibration notes and resubmit with a short justification for the change.";
const employees = [
  {
    employee_id: 101,
    eid: "EMP001",
    employee_name: "Aarav Sharma",
    joining_date: "2023-04-10",
    manager_name: "Manager Tech",
    grade: "Grade A",
    status: "Submitted",
    grade_revision: 1,
    history: history(["Grade A", "Grade B", null, "Grade C"]),
  },
  {
    employee_id: 102,
    eid: "EMP002",
    employee_name: "Priya Nair",
    joining_date: "2023-06-15",
    manager_name: "Manager Tech",
    grade: "Grade B",
    status: "Reopened",
    reopen_comment: longComment,
    grade_revision: 2,
    history: history(["Grade B", "Grade B", "Grade A", "Not Payable"]),
  },
];
const sheet = {
  quarter,
  employees,
  available_quarters: [quarter],
  can_submit: true,
};

const headers = () =>
  screen.getAllByRole("columnheader").map((th) => th.textContent);

describe("Grading table layout", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    useAuth.mockReturnValue({ user: { role: "Payroll" } });
    gradingApi.getGradingSheet.mockResolvedValue(sheet);
  });

  it("gives the employee ID and the name a column each, and folds past quarters into one button", async () => {
    render(<GradingView />);
    await screen.findByText("Aarav Sharma");

    expect(headers()).toEqual([
      "EID",
      "Employee",
      "Joined",
      "Manager",
      "Past quarters",
      "FY27 Q3 Grade",
      "Status",
      "Action",
    ]);

    const cells = within(
      screen.getByText("Aarav Sharma").closest("tr"),
    ).getAllByRole("cell");
    expect(cells[0]).toHaveTextContent("EMP001");
    expect(cells[0]).not.toHaveTextContent("Aarav");
    expect(cells[1]).toHaveTextContent("Aarav Sharma");
    // Past quarters collapse to the latest grade and a chevron button.
    const trigger = within(cells[4]).getByRole("button", {
      name: "Past quarters for Aarav Sharma",
    });
    expect(trigger).toHaveTextContent("C");
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("opens the past quarters as a list, newest first, with the year and grade", async () => {
    render(<GradingView />);
    await screen.findByText("Aarav Sharma");

    fireEvent.click(
      screen.getByRole("button", { name: "Past quarters for Aarav Sharma" }),
    );
    const list = within(
      screen.getByRole("dialog", { name: "Past quarters for Aarav Sharma" }),
    );
    expect(list.getAllByRole("listitem").map((li) => li.textContent)).toEqual([
      "FY27 Q2Grade C",
      "FY27 Q1No grade",
      "FY26 Q4Grade B",
      "FY26 Q3Grade A",
    ]);
    expect(
      screen.getByRole("button", { name: "Past quarters for Aarav Sharma" }),
    ).toHaveAttribute("aria-expanded", "true");
  });

  it("closes the list on Escape, on an outside click and when another row opens", async () => {
    render(<GradingView />);
    await screen.findByText("Aarav Sharma");
    const first = screen.getByRole("button", {
      name: "Past quarters for Aarav Sharma",
    });
    const second = screen.getByRole("button", {
      name: "Past quarters for Priya Nair",
    });

    fireEvent.click(first);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    fireEvent.click(first);
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    fireEvent.click(first);
    fireEvent.mouseDown(second);
    fireEvent.click(second);
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    expect(
      screen.getByRole("dialog", { name: "Past quarters for Priya Nair" }),
    ).toBeInTheDocument();
  });

  it("shows a single past grade directly and only offers a dropdown for several", async () => {
    gradingApi.getGradingSheet.mockResolvedValue({
      ...sheet,
      employees: [
        { ...employees[0], history: history(["Grade B", null, null, null]) },
        { ...employees[1], history: history([null, null, null, null]) },
        {
          ...employees[1],
          employee_id: 103,
          eid: "EMP003",
          employee_name: "Rohan Mehta",
          reopen_comment: null,
          status: "Draft",
          history: history([null, "Grade A", null, "Grade C"]),
        },
      ],
    });
    render(<GradingView />);
    await screen.findByText("Aarav Sharma");

    // One graded quarter: the grade and its quarter, no button.
    const single = screen.getByText("Aarav Sharma").closest("tr");
    expect(within(single).getByText("B")).toBeInTheDocument();
    expect(within(single).getByText("FY26 Q3")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: "Past quarters for Aarav Sharma",
      }),
    ).not.toBeInTheDocument();

    // No graded quarters: just a dash.
    const none = screen.getByText("Priya Nair").closest("tr");
    expect(
      within(none).getByTitle("No grades in the past quarters"),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Past quarters for Priya Nair" }),
    ).not.toBeInTheDocument();

    // Two graded quarters: the dropdown, listing every quarter.
    fireEvent.click(
      screen.getByRole("button", { name: "Past quarters for Rohan Mehta" }),
    );
    expect(screen.getAllByRole("listitem")).toHaveLength(4);
  });

  it("keeps the Payroll comment out of the table and shows it on hover or focus", async () => {
    render(<GradingView />);
    await screen.findByText("Priya Nair");

    // Nothing is printed in the Status cell, so the row stays one line tall.
    expect(screen.queryByText(longComment)).not.toBeInTheDocument();
    const row = screen.getByText("Priya Nair").closest("tr");
    const statusCell = within(row).getByText("Reopened").closest("td");
    expect(statusCell).not.toHaveTextContent("Payroll comment");

    const trigger = screen.getByRole("button", {
      name: "View the Payroll comment for Priya Nair",
    });
    fireEvent.mouseEnter(trigger);
    const tooltip = screen.getByRole("tooltip");
    expect(tooltip).toHaveTextContent("Payroll comment");
    expect(tooltip).toHaveTextContent(longComment);
    expect(trigger).toHaveAttribute("aria-describedby", tooltip.id);

    fireEvent.mouseLeave(trigger);
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();

    fireEvent.focus(trigger);
    expect(screen.getByRole("tooltip")).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });

  it("only offers the comment on rows that have one", async () => {
    render(<GradingView />);
    await screen.findByText("Aarav Sharma");
    expect(
      screen.queryByRole("button", {
        name: "View the Payroll comment for Aarav Sharma",
      }),
    ).not.toBeInTheDocument();
  });

  it("puts the reopen button in its own Action column for Payroll only", async () => {
    render(<GradingView />);
    const button = await screen.findByRole("button", {
      name: "Reopen grade for Aarav Sharma",
    });
    const row = button.closest("tr");
    const cells = within(row).getAllByRole("cell");
    expect(cells[cells.length - 1]).toContainElement(button);
    expect(within(cells[cells.length - 2]).queryByRole("button")).toBeNull();
    // Soft orange with an unlock icon, so it reads as "unlock this grade".
    expect(button).toHaveClass("text-orange-700", "bg-orange-50");
    expect(button.querySelector("svg")).not.toBeNull();
  });

  it("omits the Manager and Action columns for a manager", async () => {
    useAuth.mockReturnValue({ user: { role: "Manager" } });
    render(<GradingView />);
    await screen.findByText("Aarav Sharma");

    expect(headers()).not.toContain("Manager");
    expect(headers()).not.toContain("Action");
    expect(headers()).toHaveLength(6);
  });

  it("shows no history columns when there are no earlier quarters", async () => {
    gradingApi.getGradingSheet.mockResolvedValue({
      ...sheet,
      employees: employees.map((e) => ({ ...e, history: [] })),
    });
    render(<GradingView />);
    await screen.findByText("Aarav Sharma");

    expect(headers()).toEqual([
      "EID",
      "Employee",
      "Joined",
      "Manager",
      "FY27 Q3 Grade",
      "Status",
      "Action",
    ]);
  });
});
