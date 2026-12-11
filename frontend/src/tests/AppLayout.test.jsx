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

  it("limits the Admin sidebar to User Management", () => {
    const handleNavigate = vi.fn();
    render(
      <AppLayout activeTab="users" onNavigate={handleNavigate}>
        <div>Child Content</div>
      </AppLayout>,
    );

    fireEvent.click(screen.getByText("User Management"));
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

    for (const label of [
      "Dashboard",
      "Employee Management",
      "Quarterly Grading",
      "Grading Windows",
    ]) {
      expect(screen.getByText(label)).toBeInTheDocument();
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
