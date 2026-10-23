import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { DataTable } from "../components/data-table/DataTable.jsx";

describe("DataTable Primitive Component", () => {
  const columns = [
    { key: "eid", label: "EID", sortable: true },
    { key: "name", label: "Employee Name", sortable: true },
    { key: "role", label: "Role" },
  ];

  const mockData = [
    { eid: "AE001", name: "Alice", role: "Engineer" },
    { eid: "AE002", name: "Bob", role: "Manager" },
  ];

  it("renders table headers and row cells correctly", () => {
    render(<DataTable columns={columns} data={mockData} />);

    expect(screen.getByText("EID")).toBeInTheDocument();
    expect(screen.getByText("Employee Name")).toBeInTheDocument();
    expect(screen.getByText("Role")).toBeInTheDocument();

    expect(screen.getByText("AE001")).toBeInTheDocument();
    expect(screen.getByText("Alice")).toBeInTheDocument();
    expect(screen.getByText("AE002")).toBeInTheDocument();
    expect(screen.getByText("Bob")).toBeInTheDocument();
  });

  it("triggers onSort callback when sortable column header is clicked", () => {
    const onSort = vi.fn();
    render(
      <DataTable
        columns={columns}
        data={mockData}
        sort={{ key: "name", direction: "asc", onSort }}
      />,
    );

    fireEvent.click(screen.getByText("Employee Name"));
    expect(onSort).toHaveBeenCalledWith("name", "desc");
  });

  it("renders empty state when data array is empty", () => {
    render(
      <DataTable
        columns={columns}
        data={[]}
        emptyState={{
          title: "Custom Empty Title",
          description: "Custom empty message description",
        }}
      />,
    );

    expect(screen.getByText("Custom Empty Title")).toBeInTheDocument();
    expect(
      screen.getByText("Custom empty message description"),
    ).toBeInTheDocument();
  });

  it("renders pagination controls and triggers onPageChange", () => {
    const onPageChange = vi.fn();
    render(
      <DataTable
        columns={columns}
        data={mockData}
        pagination={{
          page: 1,
          pageSize: 10,
          total: 25,
          totalPages: 3,
          onPageChange,
        }}
      />,
    );

    expect(screen.getByText(/Showing/)).toBeInTheDocument();
    expect(screen.getByText("10")).toBeInTheDocument();
    expect(screen.getByText("25")).toBeInTheDocument();
    expect(screen.getByText(/Page 1 of 3/)).toBeInTheDocument();
    expect(screen.getByLabelText("Go to page 1")).toHaveAttribute(
      "aria-current",
      "page",
    );

    const nextButton = screen.getByLabelText("Next page");
    fireEvent.click(nextButton);
    expect(onPageChange).toHaveBeenCalledWith(2);
  });
});
