import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { GradingReminderBanner } from "../features/dashboard/components/GradingReminderBanner.jsx";
import { notificationsApi } from "../features/notifications/api/notificationsApi.js";

vi.mock("../features/notifications/api/notificationsApi.js", () => ({
  notificationsApi: {
    getAlerts: vi.fn(),
    getPendingManagers: vi.fn(),
    sendReminders: vi.fn(),
  },
}));

describe("Grading Reminder Banner & Notification Features", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
  });

  const mockAlerts = [
    {
      quarter_id: 2,
      financial_year: "FY27",
      quarter: "Q2",
      grading_end_date: "2026-11-20",
      days_remaining: 15,
      is_urgent: false,
      pending_count: 4,
      message:
        "FY27 Q2 grading closes in 15 days (20 Nov 2026). You have 4 employee grades awaiting submission.",
      action_url: "/grading",
    },
  ];

  it("renders active grading window reminder banner with days remaining", () => {
    const handleNavigate = vi.fn();
    render(
      <GradingReminderBanner alerts={mockAlerts} onNavigate={handleNavigate} />,
    );

    expect(
      screen.getByText(/FY27 Q2 Grading Window Active/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/15 days left/i)).toBeInTheDocument();
    expect(
      screen.getByText(/4 employee grades awaiting submission/i),
    ).toBeInTheDocument();

    const actionBtn = screen.getByRole("button", {
      name: /Go to Grading Sheet/i,
    });
    fireEvent.click(actionBtn);
    expect(handleNavigate).toHaveBeenCalledWith("grading");
  });

  it("renders urgent banner styling when window closes soon", () => {
    const urgentAlerts = [
      {
        ...mockAlerts[0],
        days_remaining: 3,
        is_urgent: true,
        message:
          "FY27 Q2 grading closes in 3 days. You have 4 employee grades awaiting submission.",
      },
    ];

    render(<GradingReminderBanner alerts={urgentAlerts} />);

    expect(screen.getByText(/Closing Soon/i)).toBeInTheDocument();
    expect(screen.getByText(/3 days left/i)).toBeInTheDocument();
  });

  it("remembers a dismissal for the session, so the banner stays hidden after remounting", () => {
    const { unmount } = render(<GradingReminderBanner alerts={mockAlerts} />);
    fireEvent.click(screen.getByRole("button", { name: /dismiss alert/i }));
    expect(
      screen.queryByText(/FY27 Q2 Grading Window Active/i),
    ).not.toBeInTheDocument();
    unmount();

    const { container } = render(<GradingReminderBanner alerts={mockAlerts} />);
    expect(container.firstChild).toBeNull();
  });

  it("does not let an urgent alert be dismissed, even if the quarter was dismissed earlier", () => {
    sessionStorage.setItem("vp_dismissed_grading_alerts", JSON.stringify([2]));
    const urgentAlerts = [
      { ...mockAlerts[0], days_remaining: 2, is_urgent: true },
    ];

    render(<GradingReminderBanner alerts={urgentAlerts} />);

    expect(screen.getByText(/Closing Soon/i)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /dismiss alert/i }),
    ).not.toBeInTheDocument();
  });

  it("does not render when alerts list is empty", () => {
    const { container } = render(<GradingReminderBanner alerts={[]} />);
    expect(container.firstChild).toBeNull();
  });
});
