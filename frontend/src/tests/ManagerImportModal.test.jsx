import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { ManagerImportModal } from "../features/users/components/ManagerImportModal.jsx";
import { userApi } from "../features/users/api/userApi.js";

vi.mock("../features/users/api/userApi.js", () => ({
  userApi: {
    downloadManagerTemplate: vi.fn(),
    previewManagerImport: vi.fn(),
    commitManagerImport: vi.fn(),
    exportManagerCredentials: vi.fn(),
  },
}));

describe("ManagerImportModal Component", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const mockPreviewResponse = {
    filename: "managers.xlsx",
    total_rows: 2,
    valid_rows: 2,
    error_rows: 0,
    new_managers_count: 2,
    existing_managers_count: 0,
    rows: [
      {
        row_number: 2,
        full_name: "Sarah Connor",
        email: "sarah@acme.com",
        username: "sconnor",
        eid: "MGR100",
        assigned_eids: ["EMP001", "EMP002"],
        is_valid: true,
        errors: [],
        action: "CREATE",
      },
      {
        row_number: 3,
        full_name: "John Connor",
        email: "john@acme.com",
        username: "jconnor",
        eid: "MGR101",
        assigned_eids: [],
        is_valid: true,
        errors: [],
        action: "CREATE",
      },
    ],
  };

  const mockCommitResponse = {
    total_processed: 2,
    created_count: 2,
    updated_count: 0,
    linked_employees_total: 2,
    smtp_dispatched: false,
    message:
      "Successfully provisioned 2 managers (2 created, 0 updated) and linked 2 employee records.",
    managers: [
      {
        id: 10,
        full_name: "Sarah Connor",
        email: "sarah@acme.com",
        username: "sconnor",
        temporary_password: "TempPassword123!",
        activation_link: "http://localhost:5173/reset-password?token=token123",
        linked_employees_count: 2,
        action_taken: "Account Created",
      },
      {
        id: 11,
        full_name: "John Connor",
        email: "john@acme.com",
        username: "jconnor",
        temporary_password: "TempPassword456!",
        activation_link: "http://localhost:5173/reset-password?token=token456",
        linked_employees_count: 0,
        action_taken: "Account Created",
      },
    ],
  };

  it("renders upload stage and triggers sample template download", async () => {
    userApi.downloadManagerTemplate.mockResolvedValueOnce();

    render(
      <ManagerImportModal
        isOpen={true}
        onClose={vi.fn()}
        onImportSuccess={vi.fn()}
      />,
    );

    expect(screen.getByText("Bulk Manager Provisioning")).toBeInTheDocument();
    expect(
      screen.getByText(/Development Credential Notice/i),
    ).toBeInTheDocument();

    const templateBtn = screen.getByRole("button", {
      name: /download sample template/i,
    });
    fireEvent.click(templateBtn);
    expect(userApi.downloadManagerTemplate).toHaveBeenCalledTimes(1);
  });

  it("handles file selection, parses preview data, and shows summary metrics", async () => {
    userApi.previewManagerImport.mockResolvedValueOnce(mockPreviewResponse);

    render(
      <ManagerImportModal
        isOpen={true}
        onClose={vi.fn()}
        onImportSuccess={vi.fn()}
      />,
    );

    const testFile = new File(["dummy content"], "managers.xlsx", {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });

    const dropzone = screen.getByText(/Click to choose file/i).closest("div");
    fireEvent.drop(dropzone, {
      dataTransfer: { files: [testFile] },
    });

    expect(screen.getByText("managers.xlsx")).toBeInTheDocument();

    const parseBtn = screen.getByRole("button", { name: /parse spreadsheet/i });
    fireEvent.click(parseBtn);

    await waitFor(() => {
      expect(userApi.previewManagerImport).toHaveBeenCalledWith(testFile);
      expect(screen.getByText("Sarah Connor")).toBeInTheDocument();
      expect(screen.getByText("John Connor")).toBeInTheDocument();
      expect(screen.getByText("sconnor")).toBeInTheDocument();
    });
  });

  it("commits manager import and displays credentials with workbook export option", async () => {
    userApi.previewManagerImport.mockResolvedValueOnce(mockPreviewResponse);
    userApi.commitManagerImport.mockResolvedValueOnce(mockCommitResponse);
    userApi.exportManagerCredentials.mockResolvedValueOnce();

    const onImportSuccess = vi.fn();
    render(
      <ManagerImportModal
        isOpen={true}
        onClose={vi.fn()}
        onImportSuccess={onImportSuccess}
      />,
    );

    const testFile = new File(["dummy content"], "managers.xlsx", {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });

    const dropzone = screen.getByText(/Click to choose file/i).closest("div");
    fireEvent.drop(dropzone, {
      dataTransfer: { files: [testFile] },
    });

    fireEvent.click(screen.getByRole("button", { name: /parse spreadsheet/i }));

    await waitFor(() => {
      expect(screen.getByText("Sarah Connor")).toBeInTheDocument();
    });

    const commitBtn = screen.getByRole("button", {
      name: /confirm & provision/i,
    });
    fireEvent.click(commitBtn);

    await waitFor(() => {
      expect(userApi.commitManagerImport).toHaveBeenCalledWith(
        mockPreviewResponse.rows,
      );
      expect(onImportSuccess).toHaveBeenCalledTimes(1);
      expect(
        screen.getByText(/Successfully provisioned 2 managers/i),
      ).toBeInTheDocument();
    });

    const exportBtn = screen.getByRole("button", {
      name: /download credentials workbook/i,
    });
    fireEvent.click(exportBtn);

    expect(userApi.exportManagerCredentials).toHaveBeenCalledWith(
      mockCommitResponse.managers,
    );
  });
});
