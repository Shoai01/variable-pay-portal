import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { EmployeeImportModal } from "../features/employees/components/EmployeeImportModal.jsx";
import { employeeApi } from "../features/employees/api/employeeApi.js";

vi.mock("../features/employees/api/employeeApi.js", () => ({
  employeeApi: {
    previewImport: vi.fn(),
    commitImport: vi.fn(),
  },
}));

describe("EmployeeImportModal Component", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("does not render when isOpen is false", () => {
    const { container } = render(
      <EmployeeImportModal isOpen={false} onClose={vi.fn()} />,
    );
    expect(container.firstChild).toBeNull();
  });

  it("renders upload zone when isOpen is true", () => {
    render(<EmployeeImportModal isOpen={true} onClose={vi.fn()} />);

    expect(screen.getByText("Import Employee Master")).toBeInTheDocument();
    expect(
      screen.getByText(/Click to browse or drag and drop your file here/i),
    ).toBeInTheDocument();
  });

  it("displays preview data after successful file parse", async () => {
    const mockPreview = {
      filename: "test.xlsx",
      total_rows: 2,
      valid_rows: 2,
      invalid_rows: 0,
      creates_count: 1,
      updates_count: 1,
      rows: [
        {
          row_number: 2,
          eid: "AE001",
          employee_name: "Bruce Wayne",
          joining_date: "2024-01-01",
          manager: "Alfred",
          is_valid: true,
          errors: [],
          action: "create",
        },
        {
          row_number: 3,
          eid: "AE002",
          employee_name: "Clark Kent",
          joining_date: "2024-02-01",
          manager: null,
          is_valid: true,
          errors: [],
          action: "update",
        },
      ],
    };

    employeeApi.previewImport.mockResolvedValueOnce(mockPreview);

    render(<EmployeeImportModal isOpen={true} onClose={vi.fn()} />);

    const file = new File(["dummy"], "test.xlsx", {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });

    const fileInput = document.querySelector('input[type="file"]');
    fireEvent.change(fileInput, { target: { files: [file] } });

    expect(await screen.findByText("Bruce Wayne")).toBeInTheDocument();
    expect(screen.getByText("Clark Kent")).toBeInTheDocument();
    expect(screen.getByText("Total Rows")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /commit 2 valid records/i }),
    ).toBeInTheDocument();
  });

  it("paginates a large preview but still commits every valid row", async () => {
    const rows = Array.from({ length: 25 }, (_, i) => {
      const n = String(i + 1).padStart(3, "0");
      return {
        row_number: i + 2,
        eid: `AE${n}`,
        employee_name: `Import Person ${n}`,
        joining_date: "2024-01-01",
        manager: null,
        manager_email: "lead@example.com",
        is_valid: true,
        errors: [],
        action: "create",
      };
    });
    employeeApi.previewImport.mockResolvedValueOnce({
      filename: "big.xlsx",
      total_rows: 25,
      valid_rows: 25,
      invalid_rows: 0,
      creates_count: 25,
      updates_count: 0,
      rows,
    });
    employeeApi.commitImport.mockResolvedValueOnce({
      status: "ok",
      total_processed: 25,
      inserted_count: 25,
      updated_count: 0,
      audit_log_id: 1,
      message: "done",
    });

    render(<EmployeeImportModal isOpen={true} onClose={vi.fn()} />);
    const file = new File(["dummy"], "big.xlsx", {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    fireEvent.change(document.querySelector('input[type="file"]'), {
      target: { files: [file] },
    });

    expect(await screen.findByText("Import Person 001")).toBeInTheDocument();
    expect(screen.getByText("Import Person 010")).toBeInTheDocument();
    expect(screen.queryByText("Import Person 011")).not.toBeInTheDocument();
    expect(screen.getByText(/Page 1 of 3/)).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText("Next page"));
    expect(await screen.findByText("Import Person 011")).toBeInTheDocument();
    expect(screen.queryByText("Import Person 001")).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /commit 25 valid records/i }),
    );
    await waitFor(() => expect(employeeApi.commitImport).toHaveBeenCalled());
    expect(employeeApi.commitImport.mock.calls[0][0]).toHaveLength(25);
    expect(employeeApi.commitImport.mock.calls[0][0][0].manager_email).toBe(
      "lead@example.com",
    );
  });
});
