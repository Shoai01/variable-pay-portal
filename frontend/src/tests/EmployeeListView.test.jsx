import React from "react";
import {
  render,
  screen,
  fireEvent,
  waitFor,
  within,
} from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { EmployeeListView } from "../features/employees/components/EmployeeListView.jsx";
import { employeeApi } from "../features/employees/api/employeeApi.js";

vi.mock("../lib/auth/AuthContext.jsx", () => ({
  useAuth: () => ({
    user: { id: 1, username: "admin", role: "Payroll" },
  }),
}));

vi.mock("../features/employees/api/employeeApi.js", () => ({
  employeeApi: {
    getEmployees: vi.fn(),
    previewImport: vi.fn(),
    commitImport: vi.fn(),
    getActiveManagers: vi.fn(),
    createEmployee: vi.fn(),
  },
}));

vi.mock("../components/ui/Toast.jsx", () => ({
  useToast: () => ({
    success: vi.fn(),
    error: vi.fn(),
  }),
}));

describe("EmployeeListView Component", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    employeeApi.getActiveManagers.mockResolvedValue([
      { id: 10, name: "Anita Sharma", email: "anita@example.com" },
    ]);
  });

  const mockResponse = {
    items: [
      {
        id: 1,
        eid: "AE100",
        employee_name: "Sarah Connor",
        joining_date: "2024-01-10",
        manager_name: "John Miller",
        is_active: true,
      },
      {
        id: 2,
        eid: "AE101",
        employee_name: "Kyle Reese",
        joining_date: "2024-03-15",
        manager_name: null,
        is_active: false,
      },
    ],
    total: 2,
    page: 1,
    page_size: 10,
    total_pages: 1,
    summary: {
      total: 2,
      active: 1,
      inactive: 1,
    },
  };

  it("fetches and renders employees list and summary KPIs", async () => {
    employeeApi.getEmployees.mockResolvedValueOnce(mockResponse);

    render(<EmployeeListView />);

    expect(await screen.findByText("Sarah Connor")).toBeInTheDocument();
    expect(screen.getByText("AE100")).toBeInTheDocument();
    expect(screen.getByText("Kyle Reese")).toBeInTheDocument();
    expect(screen.getByText("AE101")).toBeInTheDocument();
    expect(screen.getByText("Active")).toBeInTheDocument();
    expect(screen.getByText("Inactive")).toBeInTheDocument();
  });

  it("triggers search on input query change", async () => {
    employeeApi.getEmployees.mockResolvedValue(mockResponse);

    render(<EmployeeListView />);

    await waitFor(() => {
      expect(screen.getByText("Sarah Connor")).toBeInTheDocument();
    });

    const searchInput = screen.getByPlaceholderText(/search by eid or name/i);
    fireEvent.change(searchInput, { target: { value: "Sarah" } });

    await waitFor(() => {
      expect(employeeApi.getEmployees).toHaveBeenCalledWith(
        expect.objectContaining({ search: "Sarah" }),
      );
    });
  });

  it("opens import modal when 'Import Employees' button is clicked", async () => {
    employeeApi.getEmployees.mockResolvedValueOnce(mockResponse);

    render(<EmployeeListView />);

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /import employees/i }),
      ).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /import employees/i }));

    expect(screen.getByText("Import Employee Master")).toBeInTheDocument();
    expect(
      screen.getByText(/Click to browse or drag and drop/i),
    ).toBeInTheDocument();
  });

  it("opens enroll modal and creates a single employee", async () => {
    employeeApi.getEmployees.mockResolvedValue(mockResponse);
    employeeApi.createEmployee.mockResolvedValueOnce({
      id: 3,
      eid: "AE-1026",
      employee_name: "Vikram Malhotra",
      joining_date: "2024-05-01",
      manager_id: 10,
      is_active: true,
    });

    render(<EmployeeListView />);

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /enroll employee/i }),
      ).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /enroll employee/i }));

    expect(screen.getByText("Enroll Single Employee")).toBeInTheDocument();

    const eidInput = screen.getByPlaceholderText(/e\.g\. AE-1026/i);
    const nameInput = screen.getByPlaceholderText(/e\.g\. Rahul Deshmukh/i);
    const dateInput = screen.getByLabelText(/joining date/i);

    fireEvent.change(eidInput, { target: { value: "AE-1026" } });
    fireEvent.change(nameInput, { target: { value: "Vikram Malhotra" } });
    fireEvent.change(dateInput, { target: { value: "2024-05-01" } });

    const dialog = screen.getByRole("dialog");
    const submitBtn = within(dialog).getByRole("button", {
      name: /enroll employee/i,
    });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(employeeApi.createEmployee).toHaveBeenCalledWith({
        eid: "AE-1026",
        employee_name: "Vikram Malhotra",
        joining_date: "2024-05-01",
        manager_id: null,
        is_active: true,
      });
    });
  });
});
