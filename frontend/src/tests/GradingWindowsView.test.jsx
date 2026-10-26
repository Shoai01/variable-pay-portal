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
import { GradingWindowsView } from "../features/grading-windows/components/GradingWindowsView.jsx";
import { gradingWindowsApi } from "../features/grading-windows/api/gradingWindowsApi.js";
import {
  addDays,
  buildMonthGrid,
  inclusiveDayCount,
  shiftMonth,
} from "../lib/dateUtils.js";

vi.mock("../features/grading-windows/api/gradingWindowsApi.js", () => ({
  gradingWindowsApi: {
    getQuarters: vi.fn(),
    openWindow: vi.fn(),
    closeWindow: vi.fn(),
  },
}));

const TODAY = "2026-10-26";

function quarter(overrides) {
  return {
    id: 1,
    financial_year: "FY27",
    quarter: "Q1",
    start_date: "2026-04-01",
    end_date: "2026-06-30",
    grading_start_date: null,
    grading_end_date: null,
    today: TODAY,
    is_current: false,
    is_window_open: false,
    days_remaining: null,
    status: "Not Opened",
    is_future: false,
    default_window_days: 20,
    ...overrides,
  };
}

const QUARTERS = [
  quarter({
    id: 1,
    quarter: "Q1",
    status: "Closed",
    grading_start_date: "2026-07-01",
    grading_end_date: "2026-07-20",
  }),
  quarter({
    id: 2,
    quarter: "Q2",
    start_date: "2026-07-01",
    end_date: "2026-09-30",
  }),
  quarter({
    id: 3,
    quarter: "Q3",
    start_date: "2026-10-01",
    end_date: "2026-12-31",
    is_current: true,
  }),
  quarter({
    id: 4,
    quarter: "Q4",
    start_date: "2027-01-01",
    end_date: "2027-03-31",
    status: "Upcoming",
    is_future: true,
  }),
];

describe("date utils", () => {
  it("counts days inclusively and adds days without drifting", () => {
    expect(inclusiveDayCount("2026-10-26", "2026-11-14")).toBe(20);
    expect(addDays("2026-10-26", 19)).toBe("2026-11-14");
    expect(addDays("2026-12-25", 10)).toBe("2027-01-04");
  });

  it("builds a Monday-first month grid", () => {
    const weeks = buildMonthGrid(2026, 10); // 1 Oct 2026 is a Thursday
    expect(weeks[0].slice(0, 4)).toEqual([null, null, null, "2026-10-01"]);
    expect(weeks.flat().filter(Boolean)).toHaveLength(31);
    expect(shiftMonth({ year: 2026, month: 12 }, 1)).toEqual({
      year: 2027,
      month: 1,
    });
  });
});

describe("GradingWindowsView", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    gradingWindowsApi.getQuarters.mockResolvedValue(QUARTERS);
  });

  it("lists quarters with their window state and disables upcoming quarters", async () => {
    render(<GradingWindowsView />);

    expect(
      await screen.findByRole("button", { name: /open grading window for FY27 Q3/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/No grading window is open right now/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: /reopen grading window for FY27 Q1/i,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("Quarter not started")).toBeInTheDocument();
  });

  it("shows the current financial year and the quarter before it, with the rest behind a toggle", async () => {
    const older = quarter({
      id: 10,
      financial_year: "FY26",
      quarter: "Q3",
      start_date: "2025-10-01",
      end_date: "2025-12-31",
      status: "Closed",
    });
    const lastOfPrevYear = quarter({
      id: 11,
      financial_year: "FY26",
      quarter: "Q4",
      start_date: "2026-01-01",
      end_date: "2026-03-31",
      status: "Closed",
    });
    const nextYear = quarter({
      id: 12,
      financial_year: "FY28",
      quarter: "Q1",
      start_date: "2027-04-01",
      end_date: "2027-06-30",
      status: "Upcoming",
      is_future: true,
    });
    gradingWindowsApi.getQuarters.mockResolvedValue([
      older,
      lastOfPrevYear,
      ...QUARTERS,
      nextYear,
    ]);
    render(<GradingWindowsView />);

    await screen.findByText("FY26 Q4");
    expect(screen.queryByText("FY26 Q3")).not.toBeInTheDocument();
    expect(screen.queryByText("FY28 Q1")).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", {
        name: /show other financial years \(2 more quarters\)/i,
      }),
    );
    expect(await screen.findByText("FY26 Q3")).toBeInTheDocument();
    expect(screen.getByText("FY28 Q1")).toBeInTheDocument();
  });

  it("opens the default 20 day window without sending dates", async () => {
    gradingWindowsApi.openWindow.mockResolvedValue({
      message: "Grading window opened for FY27 Q3.",
    });
    render(
      <ToastProvider>
        <GradingWindowsView />
      </ToastProvider>,
    );

    fireEvent.click(
      await screen.findByRole("button", {
        name: /open grading window for FY27 Q3/i,
      }),
    );
    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByText(/Default: 20 days from today/i),
    ).toBeInTheDocument();
    expect(
      within(dialog).getAllByText(/26 Oct 2026 to 14 Nov 2026/i),
    ).toHaveLength(2); // option hint and live summary

    fireEvent.click(
      within(dialog).getByRole("button", {
        name: /open window and notify managers/i,
      }),
    );

    await waitFor(() =>
      expect(gradingWindowsApi.openWindow).toHaveBeenCalledWith({
        quarterId: 3,
      }),
    );
    expect(
      await screen.findByText(/Grading window opened for FY27 Q3/i),
    ).toBeInTheDocument();
  });

  it("opens a custom window picked on the calendar", async () => {
    gradingWindowsApi.openWindow.mockResolvedValue({ message: "ok" });
    render(<GradingWindowsView />);

    fireEvent.click(
      await screen.findByRole("button", {
        name: /open grading window for FY27 Q3/i,
      }),
    );
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByLabelText(/Custom dates/i));

    const submit = within(dialog).getByRole("button", {
      name: /open window and notify managers/i,
    });
    expect(submit).toBeDisabled();

    // Dates before today cannot be picked.
    expect(
      within(dialog).getByRole("button", { name: "25 October 2026" }),
    ).toBeDisabled();

    fireEvent.click(
      within(dialog).getByRole("button", { name: "28 October 2026" }),
    );
    fireEvent.click(within(dialog).getByRole("button", { name: "Next month" }));
    fireEvent.click(
      within(dialog).getByRole("button", { name: "10 November 2026" }),
    );

    expect(
      within(dialog).getByText(/28 Oct 2026 to 10 Nov 2026/i),
    ).toBeInTheDocument();
    expect(within(dialog).getByText(/14 days/i)).toBeInTheDocument();
    fireEvent.click(submit);

    await waitFor(() =>
      expect(gradingWindowsApi.openWindow).toHaveBeenCalledWith({
        quarterId: 3,
        startDate: "2026-10-28",
        endDate: "2026-11-10",
      }),
    );
  });

  it("shows the server error inside the dialog when opening fails", async () => {
    gradingWindowsApi.openWindow.mockRejectedValue(
      new Error("Close it before opening another."),
    );
    render(<GradingWindowsView />);

    fireEvent.click(
      await screen.findByRole("button", {
        name: /open grading window for FY27 Q3/i,
      }),
    );
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(
      within(dialog).getByRole("button", {
        name: /open window and notify managers/i,
      }),
    );

    expect(
      await within(dialog).findByText(/Close it before opening another/i),
    ).toBeInTheDocument();
  });

  it("closes an open window after confirmation", async () => {
    gradingWindowsApi.getQuarters.mockResolvedValue([
      quarter({
        id: 3,
        quarter: "Q3",
        status: "Open",
        is_window_open: true,
        days_remaining: 12,
        grading_start_date: "2026-10-20",
        grading_end_date: "2026-11-08",
      }),
    ]);
    gradingWindowsApi.closeWindow.mockResolvedValue({
      message: "Grading window closed for FY27 Q3.",
    });
    render(<GradingWindowsView />);

    expect(
      await screen.findByText(/is open for grading until 08 Nov 2026/i),
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: /close grading window for FY27 Q3/i }),
    );
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(
      within(dialog).getByRole("button", { name: /^close window$/i }),
    );

    await waitFor(() =>
      expect(gradingWindowsApi.closeWindow).toHaveBeenCalledWith({
        quarterId: 3,
      }),
    );
  });
});
