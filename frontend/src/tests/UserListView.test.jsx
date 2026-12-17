import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { UserListView } from "../features/users/components/UserListView.jsx";
import { userApi } from "../features/users/api/userApi.js";

vi.mock("../features/users/api/userApi.js", () => ({
  userApi: {
    getUsers: vi.fn(),
    createUser: vi.fn(),
    updateUser: vi.fn(),
    resetPassword: vi.fn(),
  },
}));

describe("UserListView Component", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const mockUsersResponse = {
    items: [
      {
        id: 1,
        username: "admin_user",
        full_name: "Admin Person",
        email: "admin@example.com",
        role: "Admin",
        is_active: true,
        created_at: "2026-01-01T00:00:00Z",
      },
      {
        id: 2,
        username: "manager_dev",
        full_name: "Engineering Lead",
        email: "eng@example.com",
        role: "Manager",
        is_active: true,
        created_at: "2026-02-01T00:00:00Z",
      },
    ],
    total: 2,
    page: 1,
    page_size: 10,
    total_pages: 1,
    summary: {
      total: 2,
      admins: 1,
      payroll: 0,
      managers: 1,
      active: 2,
      inactive: 0,
    },
  };

  it("fetches and renders users and summary statistics", async () => {
    userApi.getUsers.mockResolvedValueOnce(mockUsersResponse);

    render(<UserListView />);

    expect(await screen.findByText("admin_user")).toBeInTheDocument();
    expect(screen.getByText("Admin Person")).toBeInTheDocument();
    expect(screen.getByText("manager_dev")).toBeInTheDocument();
    expect(screen.getByText("Engineering Lead")).toBeInTheDocument();
    expect(screen.getByText("Total Users")).toBeInTheDocument();
  });

  it("opens create user modal when 'Add User' button is clicked", async () => {
    userApi.getUsers.mockResolvedValueOnce(mockUsersResponse);

    render(<UserListView />);

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /add user/i }),
      ).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /add user/i }));

    const dialog = screen.getByRole("dialog", { name: "Create User Account" });
    expect(dialog.parentElement).toBe(document.body);
    expect(screen.getByLabelText(/role assignment/i)).toBeInTheDocument();
  });

  it("opens Manager Import outside the page layout", async () => {
    userApi.getUsers.mockResolvedValueOnce(mockUsersResponse);
    render(<UserListView />);
    await screen.findByText("admin_user");

    fireEvent.click(screen.getByRole("button", { name: "Import Managers" }));

    const dialog = screen.getByRole("dialog", {
      name: "Bulk Manager Provisioning",
    });
    expect(dialog.parentElement).toBe(document.body);

    fireEvent.click(screen.getByRole("button", { name: "Close dialog" }));
    expect(dialog).not.toBeInTheDocument();
  });

  it("opens edit user modal when 'Edit' is clicked on a user row", async () => {
    userApi.getUsers.mockResolvedValueOnce(mockUsersResponse);

    render(<UserListView />);

    await waitFor(() => {
      expect(screen.getByText("admin_user")).toBeInTheDocument();
    });

    const editButtons = screen.getAllByRole("button", { name: /edit/i });
    fireEvent.click(editButtons[0]);

    expect(screen.getByText(/manage user: admin_user/i)).toBeInTheDocument();
    expect(screen.getByText("Profile & Permissions")).toBeInTheDocument();
    expect(screen.getByText("Reset Password")).toBeInTheDocument();
  });
});
