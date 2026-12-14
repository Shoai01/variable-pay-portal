import React from "react";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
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
  quarter: "Q2",
  is_window_open: true,
};
const target = {
  employee_id: 101,
  eid: "TEST001",
  employee_name: "Test Employee One",
  joining_date: "2023-04-10",
  grade: "Grade A",
  status: "Submitted",
  grade_revision: 3,
};
const other = {
  ...target,
  employee_id: 102,
  eid: "TEST002",
  employee_name: "Test Employee Two",
};
const sheet = {
  quarter,
  employees: [target, other],
  available_quarters: [quarter],
  can_submit: false,
};
const reopened = {
  ...target,
  status: "Reopened",
  reopen_comment: "Please confirm the rating.",
};

describe("Individual grade reopening", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    useAuth.mockReturnValue({ user: { role: "Payroll" } });
    gradingApi.getGradingSheet.mockResolvedValue(sheet);
  });

  it("requires a comment and reopens only the selected row", async () => {
    gradingApi.reopenGrade.mockResolvedValue({ message: "Grade reopened." });
    gradingApi.getGradingSheet
      .mockResolvedValueOnce(sheet)
      .mockResolvedValueOnce({ ...sheet, employees: [reopened, other] });
    render(<GradingView />);

    const opener = await screen.findByRole("button", {
      name: `Reopen grade for ${target.employee_name}`,
    });
    fireEvent.click(opener);
    const dialog = within(screen.getByRole("dialog"));
    expect(
      dialog.getByText(`${target.employee_name} (${target.eid}) · FY27 Q2`),
    ).toBeInTheDocument();
    const comment = dialog.getByRole("textbox", {
      name: "Payroll comment (required)",
    });
    const confirm = dialog.getByRole("button", { name: "Confirm reopening" });
    expect(confirm).toBeDisabled();
    fireEvent.change(comment, { target: { value: "   " } });
    expect(confirm).toBeDisabled();
    fireEvent.click(dialog.getByRole("button", { name: "Cancel" }));
    expect(gradingApi.reopenGrade).not.toHaveBeenCalled();

    fireEvent.click(opener);
    fireEvent.change(
      screen.getByRole("textbox", { name: "Payroll comment (required)" }),
      {
        target: { value: `  ${reopened.reopen_comment}  ` },
      },
    );
    fireEvent.click(screen.getByRole("button", { name: "Confirm reopening" }));

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(gradingApi.reopenGrade).toHaveBeenCalledTimes(1);
    expect(gradingApi.reopenGrade).toHaveBeenCalledWith({
      quarterId: quarter.id,
      employeeId: target.employee_id,
      revision: target.grade_revision,
      comment: reopened.reopen_comment,
    });
    expect(gradingApi.getGradingSheet).toHaveBeenLastCalledWith(quarter.id);
    // The comment is not printed in the table; it shows on hover.
    expect(screen.queryByText(reopened.reopen_comment)).not.toBeInTheDocument();
    fireEvent.mouseEnter(
      screen.getByRole("button", {
        name: `View the Payroll comment for ${target.employee_name}`,
      }),
    );
    expect(screen.getByRole("tooltip")).toHaveTextContent(
      reopened.reopen_comment,
    );
    expect(
      screen.getByRole("button", {
        name: `Reopen grade for ${other.employee_name}`,
      }),
    ).toBeEnabled();
    expect(
      screen.queryByRole("button", {
        name: `Reopen grade for ${target.employee_name}`,
      }),
    ).not.toBeInTheDocument();
  });

  it("keeps the comment available when reopening fails", async () => {
    gradingApi.reopenGrade.mockRejectedValue(
      new Error("The grade has changed. Refresh the sheet."),
    );
    render(<GradingView />);
    fireEvent.click(
      await screen.findByRole("button", {
        name: `Reopen grade for ${target.employee_name}`,
      }),
    );
    const comment = screen.getByRole("textbox", {
      name: "Payroll comment (required)",
    });
    fireEvent.change(comment, { target: { value: reopened.reopen_comment } });
    fireEvent.click(screen.getByRole("button", { name: "Confirm reopening" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The grade has changed.",
    );
    expect(comment).toHaveValue(reopened.reopen_comment);
  });

  it("allows the manager to correct the reopened grade while other submitted rows stay locked", async () => {
    useAuth.mockReturnValue({ user: { role: "Manager" } });
    gradingApi.getGradingSheet.mockResolvedValue({
      ...sheet,
      employees: [reopened, other],
      can_submit: true,
    });
    gradingApi.saveGrades.mockResolvedValue({ message: "Grade submitted." });
    render(<GradingView />);

    fireEvent.focus(
      await screen.findByRole("button", {
        name: `View the Payroll comment for ${target.employee_name}`,
      }),
    );
    expect(screen.getByRole("tooltip")).toHaveTextContent(
      reopened.reopen_comment,
    );
    expect(
      screen.queryByRole("button", { name: /Reopen grade for/ }),
    ).not.toBeInTheDocument();
    const grade = screen.getByLabelText(`Grade for ${target.employee_name}`);
    expect(grade).toBeEnabled();
    expect(
      screen.getByLabelText(`Grade for ${other.employee_name}`),
    ).toBeDisabled();
    fireEvent.change(grade, { target: { value: "Grade C" } });
    fireEvent.click(screen.getByRole("button", { name: "Submit Grades" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm Submission" }));

    await waitFor(() =>
      expect(gradingApi.saveGrades).toHaveBeenCalledWith({
        quarterId: quarter.id,
        status: "Submitted",
        items: [
          {
            employee_id: target.employee_id,
            grade: "Grade C",
            not_payable_reason: null,
          },
        ],
      }),
    );
  });

  it("hides the reopen action in a closed window", async () => {
    gradingApi.getGradingSheet.mockResolvedValue({
      ...sheet,
      quarter: { ...quarter, is_window_open: false, status: "Closed" },
    });
    render(<GradingView />);
    await screen.findByText(target.employee_name);
    expect(
      screen.queryByRole("button", { name: /Reopen grade for/ }),
    ).not.toBeInTheDocument();
  });
});
