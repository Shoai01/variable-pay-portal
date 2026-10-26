import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { CompanyPerformanceView } from "../features/company-performance/components/CompanyPerformanceView.jsx";
import { companyPerformanceApi } from "../features/company-performance/api/companyPerformanceApi.js";

vi.mock("../features/company-performance/api/companyPerformanceApi.js", () => ({
  companyPerformanceApi: {
    getCompanyPerformance: vi.fn(),
    getQuarters: vi.fn(),
    createCompanyPerformance: vi.fn(),
    updateCompanyPerformance: vi.fn(),
    deleteCompanyPerformance: vi.fn(),
  },
}));

describe("CompanyPerformanceView Component", () => {
  const mockQuarters = [
    {
      id: 1,
      financial_year: "FY27",
      quarter: "Q1",
      start_date: "2026-04-01",
      end_date: "2026-06-30",
      is_current: false,
      today: "2026-10-26",
    },
    {
      id: 2,
      financial_year: "FY27",
      quarter: "Q2",
      start_date: "2026-07-01",
      end_date: "2026-09-30",
      is_current: true,
      today: "2026-10-26",
    },
  ];

  const mockPerfData = {
    items: [
      {
        id: 1,
        quarter_id: 1,
        financial_year: "FY27",
        quarter: "Q1",
        quarter_start_date: "2026-04-01",
        quarter_end_date: "2026-06-30",
        is_current_quarter: false,
        performance_percentage: "98.50",
        effective_date: "2026-06-30",
        remarks: "Q1 corporate target achievement",
        created_at: "2026-07-01T10:00:00Z",
        updated_at: "2026-07-01T10:00:00Z",
      },
      {
        id: 2,
        quarter_id: 2,
        financial_year: "FY27",
        quarter: "Q2",
        quarter_start_date: "2026-07-01",
        quarter_end_date: "2026-09-30",
        is_current_quarter: true,
        performance_percentage: "104.20",
        effective_date: "2026-09-30",
        remarks: "Q2 target exceeded",
        created_at: "2026-10-01T10:00:00Z",
        updated_at: "2026-10-01T10:00:00Z",
      },
    ],
    summary: {
      total_entries: 2,
      average_performance: "101.35",
      latest_performance: "104.20",
      current_quarter_performance: "104.20",
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    companyPerformanceApi.getQuarters.mockResolvedValue(mockQuarters);
    companyPerformanceApi.getCompanyPerformance.mockResolvedValue(mockPerfData);
  });

  it("renders KPI cards and quarter achievement table rows", async () => {
    render(<CompanyPerformanceView />);

    expect(
      screen.getByText(/Loading company performance records/i),
    ).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText(/Company Performance/i)).toBeInTheDocument();
      expect(screen.getByText(/Average Achievement/i)).toBeInTheDocument();
      expect(screen.getByText("101.3%")).toBeInTheDocument();
      expect(screen.getAllByText("104.2%")).toHaveLength(2);
    });

    expect(screen.getByText("FY27 Q1")).toBeInTheDocument();
    expect(screen.getByText("FY27 Q2")).toBeInTheDocument();
    expect(screen.getByText("98.50%")).toBeInTheDocument();
    expect(screen.getByText("104.20%")).toBeInTheDocument();
    expect(
      screen.getByText("Q1 corporate target achievement"),
    ).toBeInTheDocument();
  });

  it("opens modal and allows submitting a new company performance entry", async () => {
    companyPerformanceApi.createCompanyPerformance.mockResolvedValueOnce({
      id: 3,
      quarter_id: 2,
      financial_year: "FY27",
      quarter: "Q2",
      performance_percentage: "105.00",
      effective_date: "2026-09-30",
      remarks: "New performance entry",
    });

    render(<CompanyPerformanceView />);

    await waitFor(() => {
      expect(screen.getByText("Record Performance")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("Record Performance"));

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByLabelText(/Target Achievement %/i)).toBeInTheDocument();

    const remarksInput = screen.getByLabelText(/Auditable Remarks/i);
    fireEvent.change(remarksInput, { target: { value: "Approved milestone" } });

    fireEvent.click(screen.getByRole("button", { name: /Save Record/i }));

    await waitFor(() => {
      expect(
        companyPerformanceApi.createCompanyPerformance,
      ).toHaveBeenCalledWith(
        expect.objectContaining({
          remarks: "Approved milestone",
        }),
      );
    });
  });

  it("handles deletion with confirmation modal", async () => {
    companyPerformanceApi.deleteCompanyPerformance.mockResolvedValueOnce({});

    render(<CompanyPerformanceView />);

    await waitFor(() => {
      expect(screen.getByText("FY27 Q1")).toBeInTheDocument();
    });

    const deleteBtns = screen.getAllByTitle("Delete Record");
    fireEvent.click(deleteBtns[0]);

    expect(
      screen.getByText(/Delete Company Performance\?/i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Delete Record/i }));

    await waitFor(() => {
      expect(
        companyPerformanceApi.deleteCompanyPerformance,
      ).toHaveBeenCalledWith(1);
    });
  });
});
