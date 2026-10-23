import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { AppLayout } from "../components/layout/AppLayout.jsx";

const mockAdminUser = {
  id: 1,
  username: "admin_super",
  full_name: "Admin Superuser",
  email: "admin@example.com",
  role: "Admin",
};

let currentUser = mockAdminUser;

vi.mock("../lib/auth/AuthContext.jsx", () => ({
  useAuth: () => ({
    user: currentUser,
    logout: vi.fn(),
  }),
}));

vi.mock("../features/notifications/hooks/useNotifications.js", () => ({
  useNotifications: () => ({
    alerts: [],
    pendingManagers: [],
    dispatchReminder: vi.fn(),
  }),
}));

describe("AppLayout Profile Menu & Navigation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    currentUser = mockAdminUser;
  });

  it("does not display User Management in the sidebar navigation items", () => {
    render(
      <AppLayout activeTab="dashboard" onNavigate={vi.fn()}>
        <div>Child Content</div>
      </AppLayout>,
    );

    // Sidebar navigation should contain operational tabs
    expect(screen.getByText("Dashboard")).toBeInTheDocument();
    expect(screen.getByText("Employee Management")).toBeInTheDocument();
    expect(screen.getByText("Quarterly Grading")).toBeInTheDocument();

    // "Users & Roles" should NOT be in the sidebar nav items
    expect(screen.queryByText("Users & Roles")).not.toBeInTheDocument();
  });

  it("expands account profile menu on click and navigates to User Management for Admin", () => {
    const handleNavigate = vi.fn();
    render(
      <AppLayout activeTab="dashboard" onNavigate={handleNavigate}>
        <div>Child Content</div>
      </AppLayout>,
    );

    // Profile dropdown is closed initially
    expect(screen.queryByText("User Management")).not.toBeInTheDocument();

    // Click profile avatar / user button to expand
    const profileBtn = screen.getByText("Admin Superuser").closest("button");
    expect(profileBtn).toBeInTheDocument();
    fireEvent.click(profileBtn);

    // User Management option appears in expanded profile window
    const userMgmtBtn = screen.getByRole("button", {
      name: /user management/i,
    });
    expect(userMgmtBtn).toBeInTheDocument();

    // Clicking User Management triggers onNavigate("users")
    fireEvent.click(userMgmtBtn);
    expect(handleNavigate).toHaveBeenCalledWith("users");

    // Menu closes after selection
    expect(screen.queryByText("User Management")).not.toBeInTheDocument();
  });

  it("hides User Management in profile menu for non-admin roles", () => {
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

    const profileBtn = screen.getByText("Mark Manager").closest("button");
    fireEvent.click(profileBtn);

    // Non-admin does not have User Management in their account profile menu
    expect(screen.queryByText("User Management")).not.toBeInTheDocument();
    expect(screen.getAllByText("Privacy Policy").length).toBeGreaterThanOrEqual(
      1,
    );
    expect(screen.getByText("Terms and Conditions")).toBeInTheDocument();
  });

  it("renders live backend engine status indicator when active", () => {
    render(
      <AppLayout activeTab="dashboard" onNavigate={vi.fn()}>
        <div>Child Content</div>
      </AppLayout>,
    );

    expect(screen.getByText("Variable Pay Portal")).toBeInTheDocument();
    expect(screen.queryByText("Online")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Engine Active")).toBeInTheDocument();
  });
});
