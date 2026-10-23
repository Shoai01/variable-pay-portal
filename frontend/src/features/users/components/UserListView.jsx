import React, { useState } from "react";
import {
  Users,
  ShieldCheck,
  Calculator,
  UserCheck,
  UserPlus,
  RefreshCw,
  Search,
  CheckCircle2,
  XCircle,
  Edit2,
  FileSpreadsheet,
} from "lucide-react";
import { Button } from "../../../components/ui/Button.jsx";
import { Input } from "../../../components/ui/Input.jsx";
import { Alert } from "../../../components/ui/Alert.jsx";
import { Badge } from "../../../components/ui/Badge.jsx";
import { StatCard } from "../../../components/ui/StatCard.jsx";
import { DataTable } from "../../../components/data-table/DataTable.jsx";
import { CreateUserModal } from "./CreateUserModal.jsx";
import { EditUserModal } from "./EditUserModal.jsx";
import { ManagerImportModal } from "./ManagerImportModal.jsx";
import { formatDate } from "../../../lib/formatters.js";
import { useUsers } from "../hooks/useUsers.js";

function getRoleBadgeVariant(role) {
  switch (role) {
    case "Admin":
      return "orange";
    case "Payroll":
      return "info";
    case "Manager":
      return "success";
    default:
      return "neutral";
  }
}

export function UserListView() {
  const {
    users,
    summary,
    isLoading,
    errorMsg,
    search,
    roleFilter,
    statusFilter,
    page,
    pageSize,
    totalPages,
    totalCount,
    isCreateOpen,
    setIsCreateOpen,
    editingUser,
    setEditingUser,
    setPage,
    setPageSize,
    handleSearchChange,
    handleRoleFilterChange,
    handleStatusFilterChange,
    refetch,
  } = useUsers(10);

  const [isImportOpen, setIsImportOpen] = useState(false);

  const columns = [
    {
      key: "username",
      label: "Username",
      sortable: true,
      className:
        "font-mono font-semibold text-slate-900 dark:text-slate-100 w-32",
    },
    {
      key: "full_name",
      label: "Full Name",
      sortable: true,
      className: "font-medium text-slate-900 dark:text-slate-100",
    },
    {
      key: "email",
      label: "Email",
      className: "text-slate-600 dark:text-slate-400 font-mono text-xs",
    },
    {
      key: "role",
      label: "Role",
      render: (val) => (
        <Badge variant={getRoleBadgeVariant(val)} size="sm">
          {val}
        </Badge>
      ),
      className: "w-28",
    },
    {
      key: "is_active",
      label: "Status",
      render: (val) => (
        <Badge
          variant={val ? "success" : "neutral"}
          size="sm"
          icon={val ? CheckCircle2 : XCircle}
        >
          {val ? "Active" : "Inactive"}
        </Badge>
      ),
      className: "w-28",
    },
    {
      key: "created_at",
      label: "Created",
      render: (val) => formatDate(val),
      className: "text-slate-500 text-xs hidden md:table-cell",
      headerClassName: "hidden md:table-cell",
    },
    {
      key: "actions",
      label: "Actions",
      render: (_, row) => (
        <Button
          variant="outline"
          size="sm"
          onClick={() => setEditingUser(row)}
          className="h-8 px-2.5 text-xs gap-1"
          icon={Edit2}
        >
          Edit
        </Button>
      ),
      className: "w-24 text-right",
      headerClassName: "text-right",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--color-text-primary)]">
            Users & Role Management
          </h1>
          <p className="text-xs text-[var(--color-text-muted)] mt-1">
            Manage system access, assign operational roles, and maintain
            authentication security.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            variant="outline"
            size="sm"
            onClick={refetch}
            disabled={isLoading}
            icon={RefreshCw}
          >
            Refresh
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsImportOpen(true)}
            icon={FileSpreadsheet}
          >
            Import Managers
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => setIsCreateOpen(true)}
            icon={UserPlus}
          >
            Add User
          </Button>
        </div>
      </div>

      {/* Summary KPI Badges using StatCard */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <StatCard
          title="Total Users"
          value={summary.total}
          icon={Users}
          variant="slate"
        />
        <StatCard
          title="Admins"
          value={summary.admins}
          icon={ShieldCheck}
          variant="orange"
        />
        <StatCard
          title="Payroll Specialists"
          value={summary.payroll}
          icon={Calculator}
          variant="blue"
        />
        <StatCard
          title="Managers"
          value={summary.managers}
          icon={UserCheck}
          variant="green"
        />
      </div>

      {/* Error alert */}
      {errorMsg && (
        <Alert variant="error" title="User Management Error">
          {errorMsg}
        </Alert>
      )}

      {/* Search and Filters */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Input
            icon={Search}
            placeholder="Search by name, username or email..."
            value={search}
            onChange={(e) => handleSearchChange(e.target.value)}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Role Filter */}
          <div className="flex items-center gap-1.5">
            <label
              htmlFor="user-role-filter"
              className="text-xs font-medium text-slate-500 whitespace-nowrap"
            >
              Role:
            </label>
            <select
              id="user-role-filter"
              value={roleFilter}
              onChange={(e) => handleRoleFilterChange(e.target.value)}
              className="h-10 px-3 rounded-md border border-[var(--color-border)] bg-[var(--color-bg-panel)] text-sm text-[var(--color-text-primary)] focus-ring"
            >
              <option value="">All Roles</option>
              <option value="Admin">Admin</option>
              <option value="Payroll">Payroll</option>
              <option value="Manager">Manager</option>
            </select>
          </div>

          {/* Status Filter */}
          <div className="flex items-center gap-1.5">
            <label
              htmlFor="user-status-filter"
              className="text-xs font-medium text-slate-500 whitespace-nowrap"
            >
              Status:
            </label>
            <select
              id="user-status-filter"
              value={statusFilter}
              onChange={(e) => handleStatusFilterChange(e.target.value)}
              className="h-10 px-3 rounded-md border border-[var(--color-border)] bg-[var(--color-bg-panel)] text-sm text-[var(--color-text-primary)] focus-ring"
            >
              <option value="all">All</option>
              <option value="active">Active Only</option>
              <option value="inactive">Inactive Only</option>
            </select>
          </div>
        </div>
      </div>

      {/* DataTable */}
      <DataTable
        columns={columns}
        data={users}
        isLoading={isLoading}
        emptyMessage="No users found matching the specified criteria."
        pagination={{
          page,
          pageSize,
          total: totalCount,
          totalPages,
          onPageChange: setPage,
          onPageSizeChange: setPageSize,
        }}
      />

      {/* Create User Modal */}
      <CreateUserModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onCreated={() => {
          setIsCreateOpen(false);
          refetch();
        }}
      />

      {/* Bulk Manager Import Modal */}
      <ManagerImportModal
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        onImportSuccess={() => {
          refetch();
        }}
      />

      {/* Edit User Modal */}
      {editingUser && (
        <EditUserModal
          isOpen={Boolean(editingUser)}
          user={editingUser}
          onClose={() => setEditingUser(null)}
          onUpdated={() => {
            setEditingUser(null);
            refetch();
          }}
        />
      )}
    </div>
  );
}
