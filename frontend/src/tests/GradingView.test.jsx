import React from "react";
import {
  render,
  screen,
  fireEvent,
  waitFor,
  within,
} from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { ToastProvider } from "../components/ui/Toast.jsx";
import { GradingView } from "../features/grading/components/GradingView.jsx";
import { gradingApi } from "../features/grading/api/gradingApi.js";

// Mock AuthContext
vi.mock("../lib/auth/AuthContext.jsx", () => ({
  useAuth: () => ({
    user: { id: 10, username: "manager_tech", role: "Manager" },
  }),
}));

// Mock gradingApi
vi.mock("../features/grading/api/gradingApi.js", () => ({
  gradingApi: {
    getQuarters: vi.fn(),
    getGradingSheet: vi.fn(),
    saveGrades: vi.fn(),
  },
}));

describe("GradingView Component", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    gradingApi.getGradingSheet.mockResolvedValue(mockSheetData);
  });

  const mockSheetData = {
    quarter: {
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
    },
    employees: [
      {
        employee_id: 101,
        eid: "EMP001",
        employee_name: "Aarav Sharma",
        joining_date: "2023-04-10",
        manager_id: 10,
        manager_name: "Manager Tech",
        current_grade_id: 1,
        grade: "Grade A",
        not_payable_reason: null,
        status: "Draft",
        history: [
          { quarter_label: "FY26 Q3", grade: "Grade B" },
          { quarter_label: "FY26 Q4", grade: "Grade A" },
          { quarter_label: "FY27 Q1", grade: "Grade A" },
        ],
      },
      {
        employee_id: 102,
        eid: "EMP002",
        employee_name: "Priya Nair",
        joining_date: "2023-06-15",
        manager_id: 10,
        manager_name: "Manager Tech",
        current_grade_id: null,
        grade: null,
        not_payable_reason: null,
        status: "Unassigned",
        history: [
          { quarter_label: "FY26 Q3", grade: "Grade C" },
          { quarter_label: "FY26 Q4", grade: "Grade B" },
          { quarter_label: "FY27 Q1", grade: "Grade B" },
        ],
      },
    ],
    stats: {
      total_employees: 2,
      submitted_count: 0,
      draft_count: 1,
      unassigned_count: 1,
    },
    can_submit: true,
    available_quarters: [
      {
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
      },
    ],
  };

  it("fetches and renders grading sheet with quarter details, KPIs, and employees", async () => {
    gradingApi.getGradingSheet.mockResolvedValueOnce(mockSheetData);

    render(<GradingView />);

    expect(
      await screen.findByText("Quarterly Performance Grading"),
    ).toBeInTheDocument();
    expect(screen.getByText("Aarav Sharma")).toBeInTheDocument();
    expect(screen.getByText("EMP001")).toBeInTheDocument();
    expect(screen.getByText("Priya Nair")).toBeInTheDocument();
    expect(screen.getByText("EMP002")).toBeInTheDocument();

    // Check window banner
    expect(screen.getByText(/18 days left/i)).toBeInTheDocument();

    // Check historical badges
    expect(screen.getAllByText("Grade B").length).toBeGreaterThan(0);
  });

  it("reveals mandatory reason input when 'Not Payable' is selected", async () => {
    gradingApi.getGradingSheet.mockResolvedValueOnce(mockSheetData);

    render(<GradingView />);

    await screen.findByText("Aarav Sharma");

    // Select "Not Payable" for Priya Nair
    const priyaSelect = screen.getByLabelText("Grade for Priya Nair");
    fireEvent.change(priyaSelect, { target: { value: "Not Payable" } });

    // The mandatory reason input should now be in the document
    expect(
      screen.getByPlaceholderText("State specific reason for Not Payable..."),
    ).toBeInTheDocument();
  });

  it("opens the Not Payable popup, appends quick tags and saves the reason", async () => {
    gradingApi.getGradingSheet.mockResolvedValueOnce(mockSheetData);
    render(<GradingView />);
    await screen.findByText("Priya Nair");

    const priyaSelect = screen.getByLabelText("Grade for Priya Nair");
    fireEvent.change(priyaSelect, { target: { value: "Not Payable" } });

    expect(
      screen.getByText("Mandatory Reason Required: Not Payable"),
    ).toBeInTheDocument();
    const saveBtn = screen.getByRole("button", { name: "Save Grade" });
    expect(saveBtn).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "SLA Breach" }));
    fireEvent.click(screen.getByRole("button", { name: "PIP Issued" }));
    const textarea = screen.getByLabelText(/Detailed Justification/i);
    expect(textarea).toHaveValue("SLA Breach, PIP Issued");
    expect(saveBtn).toBeEnabled();

    fireEvent.click(saveBtn);
    expect(screen.queryByText(/Mandatory Reason Required: Not Payable/)).toBeNull();
    expect(
      screen.getByPlaceholderText("State specific reason for Not Payable..."),
    ).toHaveValue("SLA Breach, PIP Issued");
  });

  it("reverts the grade when the Not Payable popup is cancelled without a reason", async () => {
    gradingApi.getGradingSheet.mockResolvedValueOnce(mockSheetData);
    render(<GradingView />);
    await screen.findByText("Priya Nair");

    const priyaSelect = screen.getByLabelText("Grade for Priya Nair");
    fireEvent.change(priyaSelect, { target: { value: "Not Payable" } });
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(priyaSelect).toHaveValue("");
    expect(
      screen.queryByPlaceholderText("State specific reason for Not Payable..."),
    ).toBeNull();
  });

  it("validates that 'Not Payable' requires a non-empty reason when saving", async () => {
    gradingApi.getGradingSheet.mockResolvedValueOnce(mockSheetData);

    render(
      <ToastProvider>
        <GradingView />
      </ToastProvider>,
    );

    await screen.findByText("Priya Nair");

    const priyaSelect = screen.getByLabelText("Grade for Priya Nair");
    fireEvent.change(priyaSelect, { target: { value: "Not Payable" } });

    // Click "Save as Draft" without filling reason
    const draftBtn = screen.getByRole("button", { name: /Save as Draft/i });
    fireEvent.click(draftBtn);

    expect(
      await screen.findByText(/A non-empty reason is mandatory/i),
    ).toBeInTheDocument();
    expect(gradingApi.saveGrades).not.toHaveBeenCalled();
  });

  it("calls gradingApi.saveGrades when inputs are valid", async () => {
    gradingApi.getGradingSheet.mockResolvedValue(mockSheetData);
    gradingApi.saveGrades.mockResolvedValueOnce({
      quarter_id: 6,
      saved_count: 1,
      status: "Submitted",
      message: "Successfully submitted 1 employee grade for FY27 Q2.",
    });

    render(
      <ToastProvider>
        <GradingView />
      </ToastProvider>,
    );

    await screen.findByText("Aarav Sharma");

    const submitBtn = screen.getByRole("button", { name: /Submit Grades/i });
    fireEvent.click(submitBtn);
    fireEvent.click(screen.getByRole("button", { name: "Confirm Submission" }));

    // The outcome is a toast, not a banner at the top of the page.
    expect(
      await screen.findByText(/Successfully submitted 1 employee grade/i),
    ).toBeInTheDocument();
    expect(screen.getByText("Grades submitted")).toBeInTheDocument();

    await waitFor(() => {
      expect(gradingApi.saveGrades).toHaveBeenCalledWith(
        expect.objectContaining({
          quarterId: 6,
          status: "Submitted",
          items: expect.arrayContaining([
            expect.objectContaining({
              employee_id: 101,
              grade: "Grade A",
            }),
          ]),
        }),
      );
    });
  });

  it("asks for confirmation before submitting and sends nothing yet", async () => {
    render(<GradingView />);
    await screen.findByText("Aarav Sharma");

    fireEvent.click(screen.getByRole("button", { name: /Submit Grades/i }));

    const dialog = screen.getByRole("dialog");
    const warning = within(dialog).getByRole("alert");
    expect(warning).toHaveTextContent("Submitted grades will be locked");
    expect(warning).toHaveTextContent("Review your grades before confirming.");
    expect(dialog).toHaveTextContent("You are submitting 1 grade for FY27 Q2.");
    expect(dialog).not.toHaveTextContent(/Payroll|reopen/i);
    expect(dialog).toHaveTextContent(
      "1 employee has no grade and will stay pending.",
    );
    expect(gradingApi.saveGrades).not.toHaveBeenCalled();
  });

  it.each([
    [
      "the Cancel button",
      () => fireEvent.click(screen.getByRole("button", { name: "Cancel" })),
    ],
    ["the Escape key", () => fireEvent.keyDown(document, { key: "Escape" })],
  ])(
    "keeps edits and sends nothing when closed with %s",
    async (_label, close) => {
      render(<GradingView />);
      await screen.findByText("Priya Nair");

      const priyaSelect = screen.getByLabelText("Grade for Priya Nair");
      fireEvent.change(priyaSelect, { target: { value: "Grade C" } });
      fireEvent.click(screen.getByRole("button", { name: /Submit Grades/i }));
      close();

      expect(screen.queryByRole("dialog")).toBeNull();
      expect(priyaSelect).toHaveValue("Grade C");
      expect(gradingApi.saveGrades).not.toHaveBeenCalled();
    },
  );

  it("submits exactly once when confirmed", async () => {
    gradingApi.saveGrades.mockResolvedValue({ message: "Saved." });
    render(<GradingView />);
    await screen.findByText("Aarav Sharma");

    fireEvent.click(screen.getByRole("button", { name: /Submit Grades/i }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm Submission" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    // Wait for the reload that follows a successful save.
    await waitFor(() =>
      expect(gradingApi.getGradingSheet).toHaveBeenCalledTimes(2),
    );
    expect(gradingApi.saveGrades).toHaveBeenCalledTimes(1);
  });

  it("submits only the grades shown when confirmation opened", async () => {
    gradingApi.saveGrades.mockResolvedValue({ message: "Saved." });
    render(<GradingView />);
    await screen.findByText("Priya Nair");

    fireEvent.click(screen.getByRole("button", { name: /Submit Grades/i }));
    expect(screen.getByRole("dialog")).toHaveTextContent("1 grade for FY27 Q2");

    fireEvent.change(screen.getByLabelText("Grade for Priya Nair"), {
      target: { value: "Grade C" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Confirm Submission" }));

    await waitFor(() =>
      expect(gradingApi.getGradingSheet).toHaveBeenCalledTimes(2),
    );
    expect(gradingApi.saveGrades).toHaveBeenCalledWith({
      quarterId: 6,
      status: "Submitted",
      items: [{ employee_id: 101, grade: "Grade A", not_payable_reason: null }],
    });
  });

  it("does not open the confirmation when a Not Payable reason is missing", async () => {
    render(
      <ToastProvider>
        <GradingView />
      </ToastProvider>,
    );
    await screen.findByText("Priya Nair");

    fireEvent.change(screen.getByLabelText("Grade for Priya Nair"), {
      target: { value: "Not Payable" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Submit Grades/i }));

    expect(
      await screen.findByText(/A non-empty reason is mandatory/i),
    ).toBeInTheDocument();
    expect(screen.queryByText("Submit grades?")).toBeNull();
    expect(gradingApi.saveGrades).not.toHaveBeenCalled();
  });

  it("saves a draft without asking for confirmation", async () => {
    gradingApi.saveGrades.mockResolvedValue({ message: "Draft saved." });
    render(<GradingView />);
    await screen.findByText("Aarav Sharma");

    fireEvent.click(screen.getByRole("button", { name: /Save as Draft/i }));

    expect(screen.queryByRole("dialog")).toBeNull();
    await waitFor(() =>
      expect(gradingApi.saveGrades).toHaveBeenCalledWith(
        expect.objectContaining({ status: "Draft" }),
      ),
    );
  });

  it("disables grade controls when the grading window is closed", async () => {
    const closedData = {
      ...mockSheetData,
      quarter: {
        ...mockSheetData.quarter,
        is_window_open: false,
        days_remaining: 0,
      },
      can_submit: false,
    };
    gradingApi.getGradingSheet.mockResolvedValueOnce(closedData);

    render(<GradingView />);

    await screen.findByText("Aarav Sharma");

    const chip = screen.getByText(/FY27 Q2 · Window Closed/);
    expect(chip).toBeInTheDocument();
    // The explanation is in the chip's hover text and read out by screen readers.
    expect(chip).toHaveAttribute(
      "title",
      expect.stringMatching(/Grading window closed. Entries are read-only./i),
    );
    expect(
      screen.getByText(/Grading window closed. Entries are read-only./i),
    ).toBeInTheDocument();

    const aaravSelect = screen.getByLabelText("Grade for Aarav Sharma");
    expect(aaravSelect).toBeDisabled();
  });

  it("locks and disables grade inputs for employees whose grade is already submitted", async () => {
    const submittedData = {
      ...mockSheetData,
      employees: [
        {
          employee_id: 101,
          eid: "EMP001",
          employee_name: "Aarav Sharma",
          joining_date: "2023-04-10",
          manager_id: 10,
          manager_name: "Manager Tech",
          current_grade_id: 1,
          grade: "Grade A",
          not_payable_reason: null,
          status: "Submitted",
          history: [],
        },
        {
          employee_id: 102,
          eid: "EMP002",
          employee_name: "Priya Nair",
          joining_date: "2023-06-15",
          manager_id: 10,
          manager_name: "Manager Tech",
          current_grade_id: null,
          grade: null,
          not_payable_reason: null,
          status: "Unassigned",
          history: [],
        },
      ],
      stats: {
        total_employees: 2,
        submitted_count: 1,
        draft_count: 0,
        unassigned_count: 1,
      },
    };
    gradingApi.getGradingSheet.mockResolvedValueOnce(submittedData);

    render(<GradingView />);

    await screen.findByText("Aarav Sharma");

    // Aarav (Submitted) must be disabled and show Locked indicator
    const aaravSelect = screen.getByLabelText("Grade for Aarav Sharma");
    expect(aaravSelect).toBeDisabled();
    expect(screen.getByText("Locked")).toBeInTheDocument();

    // Priya (Unassigned) must still be editable
    const priyaSelect = screen.getByLabelText("Grade for Priya Nair");
    expect(priyaSelect).not.toBeDisabled();
  });

  it("disables submit buttons and shows finalized status when all employees are submitted", async () => {
    const allSubmittedData = {
      ...mockSheetData,
      employees: [
        {
          employee_id: 101,
          eid: "EMP001",
          employee_name: "Aarav Sharma",
          joining_date: "2023-04-10",
          manager_id: 10,
          manager_name: "Manager Tech",
          current_grade_id: 1,
          grade: "Grade A",
          not_payable_reason: null,
          status: "Submitted",
          history: [],
        },
      ],
      stats: {
        total_employees: 1,
        submitted_count: 1,
        draft_count: 0,
        unassigned_count: 0,
      },
    };
    gradingApi.getGradingSheet.mockResolvedValueOnce(allSubmittedData);

    render(<GradingView />);

    await screen.findByText("Aarav Sharma");

    expect(
      screen.getByText(
        /All employee grades for FY27 Q2 have been submitted and finalized/i,
      ),
    ).toBeInTheDocument();

    const draftBtn = screen.getByRole("button", { name: /Save as Draft/i });
    const submitBtn = screen.getByRole("button", { name: /Submit Grades/i });
    expect(draftBtn).toBeDisabled();
    expect(submitBtn).toBeDisabled();
  });
});
