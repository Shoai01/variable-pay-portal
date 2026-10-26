import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { SalaryHistoryView } from "../features/salary-history/components/SalaryHistoryView.jsx";
import { salaryHistoryApi } from "../features/salary-history/api/salaryHistoryApi.js";

let mockUser = { id: 1, username: "payroll_specialist", role: "Payroll" };

vi.mock("../lib/auth/AuthContext.jsx", () => ({
  useAuth: () => ({
    user: mockUser,
  }),
}));

vi.mock("../features/salary-history/api/salaryHistoryApi.js", () => ({
  salaryHistoryApi: {
    getSalaryHistory: vi.fn(),
    downloadSalaryTemplate: vi.fn(),
    previewSalaryImport: vi.fn(),
    commitSalaryImport: vi.fn(),
  },
}));

describe("SalaryHistoryView Component", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUser = { id: 1, username: "payroll_specialist", role: "Payroll" };
  });

  const mockResponse = {
    items: [
      {
        employee_id: 1,
        eid: "AE100",
        employee_name: "Aarav Sharma",
        joining_date: "2023-04-10",
        manager_name: "Vikram Tech",
        fy24_salary: "800000.00",
        fy24_increment: "8.50",
        fy25_salary: "880000.00",
        fy25_increment: "10.00",
        fy26_salary: "985600.00",
        fy26_increment: "12.00",
        latest_salary: "985600.00",
        cumulative_growth_percentage: "23.20",
      },
    ],
    total: 1,
    page: 1,
    page_size: 10,
    total_pages: 1,
    summary: {
      total_employees_recorded: 1,
      average_increment_percentage: "12.00",
      latest_financial_year: "FY26",
      total_payroll_base: "985600.00",
    },
    available_financial_years: ["FY24", "FY25", "FY26"],
  };

  it("renders 3-year salary progression and KPIs for authorized Payroll role", async () => {
    salaryHistoryApi.getSalaryHistory.mockResolvedValueOnce(mockResponse);

    render(<SalaryHistoryView />);

    expect(
      await screen.findByText("Salary Increment History"),
    ).toBeInTheDocument();
    expect(screen.getByText("Aarav Sharma")).toBeInTheDocument();
    expect(screen.getByText("AE100")).toBeInTheDocument();

    // Check FY headers and increment percentages
    expect(screen.getByText("FY24 Salary")).toBeInTheDocument();
    expect(screen.getByText("FY25 Salary")).toBeInTheDocument();
    expect(screen.getByText("FY26 Salary (Latest)")).toBeInTheDocument();
    expect(screen.getByText("+8.5%")).toBeInTheDocument();
    expect(screen.getByText("+10.0%")).toBeInTheDocument();
    expect(screen.getAllByText("+12.0%").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("+23.2%")).toBeInTheDocument();
  });

  it("triggers search on input query change", async () => {
    salaryHistoryApi.getSalaryHistory.mockResolvedValue(mockResponse);

    render(<SalaryHistoryView />);

    await screen.findByText("Aarav Sharma");

    const searchInput = screen.getByPlaceholderText(
      /search by employee name or eid/i,
    );
    fireEvent.change(searchInput, { target: { value: "Aarav" } });

    await waitFor(() => {
      expect(salaryHistoryApi.getSalaryHistory).toHaveBeenCalledWith(
        expect.objectContaining({ search: "Aarav" }),
      );
    });
  });

  it("renders access restricted alert when user is Manager role", () => {
    mockUser = { id: 2, username: "manager_john", role: "Manager" };

    render(<SalaryHistoryView />);

    expect(screen.getByText("Access Restricted")).toBeInTheDocument();
    expect(screen.getByText(/restricted to/i)).toBeInTheDocument();
    expect(salaryHistoryApi.getSalaryHistory).not.toHaveBeenCalled();
  });

  it("opens salary import modal when 'Import Salaries' button is clicked", async () => {
    salaryHistoryApi.getSalaryHistory.mockResolvedValueOnce(mockResponse);

    render(<SalaryHistoryView />);

    await screen.findByText("Aarav Sharma");

    fireEvent.click(screen.getByRole("button", { name: /import salaries/i }));

    expect(
      screen.getByText("Import Salary Increment History"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Click to browse or drag and drop your salary file here/i),
    ).toBeInTheDocument();
  });

  it("triggers template download when 'Template' button is clicked", async () => {
    salaryHistoryApi.getSalaryHistory.mockResolvedValueOnce(mockResponse);
    salaryHistoryApi.downloadSalaryTemplate.mockResolvedValueOnce();

    render(<SalaryHistoryView />);

    await screen.findByText("Aarav Sharma");

    fireEvent.click(screen.getByRole("button", { name: /template/i }));

    expect(salaryHistoryApi.downloadSalaryTemplate).toHaveBeenCalled();
  });
});
