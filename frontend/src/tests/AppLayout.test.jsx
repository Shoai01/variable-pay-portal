import React from "react";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { AppLayout } from "../components/layout/AppLayout.jsx";
import { PageHeader } from "../components/layout/PageHeader.jsx";

const mockAdminUser = {
  id: 1,
  username: "admin_super",
  full_name: "Admin Superuser",
  email: "admin@example.com",
  role: "Admin",
};

let currentUser = mockAdminUser;
let mockAlerts = [];

vi.mock("../lib/auth/AuthContext.jsx", () => ({
  useAuth: () => ({
    user: currentUser,
    logout: vi.fn(),
  }),
}));

vi.mock("../features/notifications/hooks/useNotifications.js", () => ({
  useNotifications: () => ({
    alerts: mockAlerts,
    pendingManagers: [],
    dispatchReminder: vi.fn(),
  }),
}));

describe("AppLayout Profile Menu & Navigation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    currentUser = mockAdminUser;
    mockAlerts = [];
    localStorage.clear();
  });

  it("limits the Admin sidebar to User Management", () => {
    const handleNavigate = vi.fn();
    render(
      <AppLayout activeTab="users" onNavigate={handleNavigate}>
        <div>Child Content</div>
      </AppLayout>,
    );

    // The top bar also names the current screen, so look in the sidebar.
    const sidebar = within(screen.getByRole("complementary"));
    fireEvent.click(sidebar.getByText("User Management"));
    expect(handleNavigate).toHaveBeenCalledWith("users");

    for (const label of [
      "Dashboard",
      "Employee Management",
      "Quarterly Grading",
      "Salary Increment",
      "Grading Windows",
      "Company Performance",
      "Policy Management",
      "Calculations",
      "Reports",
    ]) {
      expect(screen.queryByText(label)).not.toBeInTheDocument();
    }
  });

  it("shows Payroll only the grading workflow pages", () => {
    currentUser = {
      id: 3,
      username: "pay",
      full_name: "Pat Payroll",
      email: "pat@example.com",
      role: "Payroll",
    };
    render(
      <AppLayout activeTab="dashboard" onNavigate={vi.fn()}>
        <div>Child Content</div>
      </AppLayout>,
    );

    const sidebar = within(screen.getByRole("complementary"));
    for (const label of [
      "Dashboard",
      "Employee Management",
      "Quarterly Grading",
      "Grading Windows",
    ]) {
      expect(sidebar.getByText(label)).toBeInTheDocument();
    }

    for (const label of [
      "Salary Increment",
      "Company Performance",
      "Policy Management",
      "Calculations",
      "Reports",
      "User Management",
    ]) {
      expect(screen.queryByText(label)).not.toBeInTheDocument();
    }
  });

  it("shows Managers only their grading pages", () => {
    currentUser = {
      id: 2,
      username: "manager_mark",
      full_name: "Mark Manager",
      email: "mark@example.com",
      role: "Manager",
    };
    render(
      <AppLayout activeTab="dashboard" onNavigate={vi.fn()}>
        <div>Child Content</div>
      </AppLayout>,
    );

    expect(screen.getByText("Quarterly Grading")).toBeInTheDocument();
    expect(screen.queryByText("Grading Windows")).not.toBeInTheDocument();
    expect(screen.queryByText("Salary Increment")).not.toBeInTheDocument();
    for (const label of ["Policy Management", "Calculations", "Reports"]) {
      expect(screen.queryByText(label)).not.toBeInTheDocument();
    }
  });

  it("keeps User Management out of the profile menu", () => {
    currentUser = {
      id: 2,
      username: "manager_mark",
      full_name: "Mark Manager",
      email: "mark@example.com",
      role: "Manager",
    };

    render(
      <AppLayout activeTab="dashboard" onNavigate={vi.fn()}>
        <div>Child Content</div>
      </AppLayout>,
    );

    // The name also appears in the sidebar profile card; the menu trigger is the one inside a button.
    const profileBtn = screen
      .getAllByText("Mark Manager")
      .map((el) => el.closest("button"))
      .find(Boolean);
    fireEvent.click(profileBtn);

    // Non-admin does not have User Management in their account profile menu
    expect(screen.queryByText("User Management")).not.toBeInTheDocument();
    expect(screen.getAllByText("Privacy Policy").length).toBeGreaterThanOrEqual(
      1,
    );
    expect(screen.getByText("Terms and Conditions")).toBeInTheDocument();
  });

  describe("notification bell badge", () => {
    const alert = {
      quarter_id: 3,
      financial_year: "FY27",
      quarter: "Q3",
      window_status: "Open",
      grading_start_date: "2026-12-09",
      grading_end_date: "2026-12-28",
      days_remaining: 15,
      is_urgent: false,
      pending_count: 18,
      message: "FY27 Q3 grading is open.",
      action_url: "/grading",
    };
    const renderLayout = () =>
      render(
        <AppLayout activeTab="dashboard" onNavigate={vi.fn()}>
          <div>Child Content</div>
        </AppLayout>,
      );

    it("shows the unseen count and clears it once the bell has been opened", () => {
      mockAlerts = [alert];
      const { unmount } = renderLayout();
      expect(screen.getByTestId("notification-badge")).toHaveTextContent("1");

      fireEvent.click(screen.getByRole("button", { name: "Notifications" }));
      expect(screen.getByText("FY27 Q3")).toBeInTheDocument(); // still listed
      expect(
        screen.queryByTestId("notification-badge"),
      ).not.toBeInTheDocument();
      unmount();

      // Seen state survives a reload, and the alert is still in the list.
      renderLayout();
      expect(
        screen.queryByTestId("notification-badge"),
      ).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Notifications" }));
      expect(screen.getByText("FY27 Q3")).toBeInTheDocument();
    });

    it("ignores the daily countdown but flags a re-dated or newly urgent window as new", () => {
      mockAlerts = [alert];
      const { unmount } = renderLayout();
      fireEvent.click(screen.getByRole("button", { name: "Notifications" }));
      unmount();

      mockAlerts = [{ ...alert, days_remaining: 14, pending_count: 9 }];
      const second = renderLayout();
      expect(
        screen.queryByTestId("notification-badge"),
      ).not.toBeInTheDocument();
      second.unmount();

      mockAlerts = [{ ...alert, days_remaining: 2, is_urgent: true }];
      renderLayout();
      expect(screen.getByTestId("notification-badge")).toHaveTextContent("1");
    });
  });

  describe("page header in the top bar", () => {
    const payroll = {
      id: 3,
      username: "pay",
      full_name: "Pat Payroll",
      email: "pat@example.com",
      role: "Payroll",
    };

    it("moves the screen's title, status and actions into the top bar", () => {
      currentUser = payroll;
      render(
        <AppLayout activeTab="employees" onNavigate={vi.fn()}>
          <PageHeader title="Employee Management" status={<span>Live</span>}>
            <button type="button">Refresh data</button>
          </PageHeader>
          <div>Page body</div>
        </AppLayout>,
      );

      const topBar = screen.getByRole("banner");
      expect(
        within(topBar).getByRole("heading", { name: "Employee Management" }),
      ).toBeInTheDocument();
      expect(within(topBar).getByText("Live")).toBeInTheDocument();
      expect(
        within(topBar).getByRole("button", { name: "Refresh data" }),
      ).toBeInTheDocument();
      // No title row is left behind in the page body.
      const main = screen.getByRole("main");
      expect(within(main).queryByRole("heading")).not.toBeInTheDocument();
      expect(within(main).getByText("Page body")).toBeInTheDocument();
    });

    it("shows the navigation label in the top bar until a screen provides its header", () => {
      currentUser = payroll;
      render(
        <AppLayout activeTab="grading-windows" onNavigate={vi.fn()}>
          <div>Loading...</div>
        </AppLayout>,
      );

      expect(
        within(screen.getByRole("banner")).getByText("Grading Windows"),
      ).toBeInTheDocument();
    });

    it("renders an inline row when used outside the layout", () => {
      render(
        <PageHeader title="Standalone">
          <button type="button">Action</button>
        </PageHeader>,
      );
      expect(
        screen.getByRole("heading", { name: "Standalone" }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "Action" }),
      ).toBeInTheDocument();
    });
  });

  it.each([
    ["no theme saved", null],
    ["a legacy Dark value", "dark"],
  ])("defaults to Light with %s", (_, legacyTheme) => {
    if (legacyTheme) localStorage.setItem("vp_theme", legacyTheme);
    render(<AppLayout />);

    expect(screen.getByRole("radio", { name: "Light theme" })).toBeChecked();
    expect(document.documentElement).toHaveAttribute("data-theme", "light");
    expect(localStorage.getItem("vp_theme_preference")).toBeNull();
  });

  it("switches theme from the sidebar and restores the selected theme", () => {
    const { unmount } = render(<AppLayout />);

    expect(
      screen.queryByRole("button", { name: /switch to/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /^logout$/i }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("radio", { name: "Dark theme" }));
    expect(document.documentElement).toHaveAttribute("data-theme", "dark");
    expect(localStorage.getItem("vp_theme_preference")).toBe("dark");
    unmount();

    render(<AppLayout />);
    expect(screen.getByRole("radio", { name: "Dark theme" })).toBeChecked();

    fireEvent.click(screen.getByRole("radio", { name: "Light theme" }));

    expect(screen.getByRole("radio", { name: "Light theme" })).toBeChecked();
    expect(document.documentElement).toHaveAttribute("data-theme", "light");
    expect(localStorage.getItem("vp_theme_preference")).toBe("light");
  });

  it("shows the portal title under the logo with no status dot while healthy", () => {
    render(
      <AppLayout activeTab="dashboard" onNavigate={vi.fn()}>
        <div>Child Content</div>
      </AppLayout>,
    );

    expect(screen.getByText("Variable Pay Portal")).toBeInTheDocument();
    expect(screen.queryByLabelText("Engine Active")).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText("Backend Disconnected"),
    ).not.toBeInTheDocument();
  });
});
