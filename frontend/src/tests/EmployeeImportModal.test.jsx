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
});
