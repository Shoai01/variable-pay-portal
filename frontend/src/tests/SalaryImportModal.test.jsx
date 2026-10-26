import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { SalaryImportModal } from "../features/salary-history/components/SalaryImportModal.jsx";
import { salaryHistoryApi } from "../features/salary-history/api/salaryHistoryApi.js";

vi.mock("../features/salary-history/api/salaryHistoryApi.js", () => ({
  salaryHistoryApi: {
    downloadSalaryTemplate: vi.fn(),
    previewSalaryImport: vi.fn(),
    commitSalaryImport: vi.fn(),
  },
}));

describe("SalaryImportModal Component", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("does not render when isOpen is false", () => {
    const { container } = render(
      <SalaryImportModal isOpen={false} onClose={vi.fn()} />,
    );
    expect(container.firstChild).toBeNull();
  });

  it("renders upload zone when isOpen is true", () => {
    render(<SalaryImportModal isOpen={true} onClose={vi.fn()} />);

    expect(
      screen.getByText("Import Salary Increment History"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Click to browse or drag and drop your salary file here/i),
    ).toBeInTheDocument();
  });

  it("displays preview data after successful file parse", async () => {
    const mockPreview = {
      filename: "salaries.xlsx",
      total_rows: 2,
      valid_rows: 2,
      invalid_rows: 0,
      creates_count: 1,
      updates_count: 1,
      rows: [
        {
          row_number: 2,
          eid: "EMP001",
          employee_name: "Aarav Sharma",
          financial_year: "FY25",
          salary_amount: "850000.00",
          increment_percentage: "10.00",
          effective_date: "2024-04-01",
          is_valid: true,
          errors: [],
          action: "create",
        },
        {
          row_number: 3,
          eid: "EMP002",
          employee_name: "Priya Nair",
          financial_year: "FY25",
          salary_amount: "950000.00",
          increment_percentage: "12.00",
          effective_date: "2024-04-01",
          is_valid: true,
          errors: [],
          action: "update",
        },
      ],
    };

    salaryHistoryApi.previewSalaryImport.mockResolvedValueOnce(mockPreview);

    render(<SalaryImportModal isOpen={true} onClose={vi.fn()} />);

    const file = new File(["dummy"], "salaries.xlsx", {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });

    const fileInput = document.querySelector('input[type="file"]');
    fireEvent.change(fileInput, { target: { files: [file] } });

    expect(await screen.findByText("Aarav Sharma")).toBeInTheDocument();
    expect(screen.getByText("Priya Nair")).toBeInTheDocument();
    expect(screen.getByText("Total Rows")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /commit 2 valid records/i }),
    ).toBeInTheDocument();
  });

  it("commits valid records and calls onSuccess", async () => {
    const mockPreview = {
      filename: "salaries.xlsx",
      total_rows: 1,
      valid_rows: 1,
      invalid_rows: 0,
      creates_count: 1,
      updates_count: 0,
      rows: [
        {
          row_number: 2,
          eid: "EMP001",
          employee_name: "Aarav Sharma",
          financial_year: "FY25",
          salary_amount: "850000.00",
          increment_percentage: "10.00",
          effective_date: "2024-04-01",
          is_valid: true,
          errors: [],
          action: "create",
        },
      ],
    };

    salaryHistoryApi.previewSalaryImport.mockResolvedValueOnce(mockPreview);
    salaryHistoryApi.commitSalaryImport.mockResolvedValueOnce({
      status: "ok",
      total_processed: 1,
      inserted_count: 1,
      updated_count: 0,
      audit_log_id: 10,
      message: "Successfully imported 1 salary record.",
    });

    const onSuccess = vi.fn();
    render(
      <SalaryImportModal
        isOpen={true}
        onClose={vi.fn()}
        onSuccess={onSuccess}
      />,
    );

    const file = new File(["dummy"], "salaries.xlsx", {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    fireEvent.change(document.querySelector('input[type="file"]'), {
      target: { files: [file] },
    });

    expect(await screen.findByText("Aarav Sharma")).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /commit 1 valid records/i }),
    );

    await waitFor(() => {
      expect(salaryHistoryApi.commitSalaryImport).toHaveBeenCalledWith([
        expect.objectContaining({
          eid: "EMP001",
          financial_year: "FY25",
          salary_amount: "850000.00",
        }),
      ]);
      expect(onSuccess).toHaveBeenCalled();
    });

    expect(
      screen.getByText("Salary History Imported Successfully"),
    ).toBeInTheDocument();
  });
});
