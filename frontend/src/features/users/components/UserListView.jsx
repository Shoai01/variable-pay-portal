import React, { useState, useEffect, useCallback } from "react";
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
} from "lucide-react";
import { Card } from "../../../components/ui/Card.jsx";
import { Button } from "../../../components/ui/Button.jsx";
import { Input } from "../../../components/ui/Input.jsx";
import { Alert } from "../../../components/ui/Alert.jsx";
import { DataTable } from "../../../components/data-table/DataTable.jsx";
import { CreateUserModal } from "./CreateUserModal.jsx";
import { EditUserModal } from "./EditUserModal.jsx";
import { userApi } from "../api/userApi.js";

function formatDate(dateStr) {
  if (!dateStr) return "-";
  try {
    const d = new Date(dateStr);
    return d.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  } catch {
    return dateStr;
  }
}

export function UserListView() {
  const [users, setUsers] = useState([]);
  const [summary, setSummary] = useState({
    total: 0,
    admins: 0,
    payroll: 0,
    managers: 0,
    active: 0,
    inactive: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);

  const fetchUsers = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg("");
    try {
      const isActive =
        statusFilter === "active"
          ? true
          : statusFilter === "inactive"
            ? false
            : null;

      const data = await userApi.getUsers({
        search,
        role: roleFilter,
        isActive,
        page,
        pageSize,
      });

      setUsers(data.items || []);
      setTotalCount(data.total || 0);
      setTotalPages(data.total_pages || 1);
      if (data.summary) {
        setSummary(data.summary);
      }
    } catch (err) {
      setErrorMsg(err.message || "Failed to load user accounts.");
    } finally {
      setIsLoading(false);
    }
  }, [search, roleFilter, statusFilter, page, pageSize]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const handleSearchChange = (e) => {
    setSearch(e.target.value);
    setPage(1);
  };

  const handleRoleFilterChange = (e) => {
    setRoleFilter(e.target.value);
    setPage(1);
  };

  const handleStatusFilterChange = (e) => {
    setStatusFilter(e.target.value);
    setPage(1);
  };

  const getRoleBadge = (role) => {
    switch (role) {
      case "Admin":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-purple-100 text-purple-800 border border-purple-200">
            Admin
          </span>
        );
      case "Payroll":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-sky-100 text-sky-800 border border-sky-200">
            Payroll
          </span>
        );
      case "Manager":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
            Manager
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-700">
            {role}
          </span>
        );
    }
  };

  const columns = [
    {
      key: "username",
      label: "Username",
      sortable: true,
      className: "font-mono font-semibold text-slate-900 w-32",
    },
    {
      key: "full_name",
      label: "Full Name",
      sortable: true,
      className: "font-medium text-slate-900",
    },
    {
      key: "email",
      label: "Email",
      className: "text-slate-600 font-mono text-xs",
    },
    {
      key: "role",
      label: "Role",
      render: (val) => getRoleBadge(val),
      className: "w-28",
    },
    {
      key: "is_active",
      label: "Status",
      render: (val) => (
        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded text-[11px] font-semibold ${
            val
              ? "bg-green-100/80 text-green-800 border border-green-200"
              : "bg-slate-100 text-slate-600 border border-slate-200"
          }`}
        >
          {val ? (
            <>
              <CheckCircle2 className="w-3 h-3 text-green-600" />
              <span>Active</span>
            </>
          ) : (
            <>
              <XCircle className="w-3 h-3 text-slate-400" />
              <span>Inactive</span>
            </>
          )}
        </span>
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
            onClick={fetchUsers}
            disabled={isLoading}
            icon={RefreshCw}
          >
            Refresh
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

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
        <Card className="p-4 flex items-center gap-3.5">
          <div className="w-9 h-9 rounded-md bg-[var(--color-brand-orange-tint)] text-[var(--color-brand-orange)] flex items-center justify-center shrink-0">
            <Users className="w-4 h-4" />
          </div>
          <div>
            <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">
              Total Users
            </p>
            <p className="text-xl font-bold text-slate-900 mt-0.5">
              {summary.total}
            </p>
          </div>
        </Card>

        <Card className="p-4 flex items-center gap-3.5">
          <div className="w-9 h-9 rounded-md bg-purple-50 text-purple-700 flex items-center justify-center shrink-0 border border-purple-100">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div>
            <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">
              Admins
            </p>
            <p className="text-xl font-bold text-slate-900 mt-0.5">
              {summary.admins}
            </p>
          </div>
        </Card>

        <Card className="p-4 flex items-center gap-3.5">
          <div className="w-9 h-9 rounded-md bg-sky-50 text-sky-700 flex items-center justify-center shrink-0 border border-sky-100">
            <Calculator className="w-4 h-4" />
          </div>
          <div>
            <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">
              Payroll
            </p>
            <p className="text-xl font-bold text-slate-900 mt-0.5">
              {summary.payroll}
            </p>
          </div>
        </Card>

        <Card className="p-4 flex items-center gap-3.5">
          <div className="w-9 h-9 rounded-md bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0 border border-emerald-100">
            <UserCheck className="w-4 h-4" />
          </div>
          <div>
            <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">
              Managers
            </p>
            <p className="text-xl font-bold text-slate-900 mt-0.5">
              {summary.managers}
            </p>
          </div>
        </Card>
      </div>

      {errorMsg && (
        <Alert variant="error" title="Failed to load users">
          {errorMsg}
        </Alert>
      )}

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-panel)] shadow-sm">
        <div className="w-full sm:w-80">
          <Input
            placeholder="Search by username, name, or email..."
            value={search}
            onChange={handleSearchChange}
            leftIcon={Search}
            className="h-10 text-xs"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
          <div className="flex items-center gap-2">
            <label
              htmlFor="user-role-filter"
              className="text-xs font-medium text-slate-600 shrink-0"
            >
              Role:
            </label>
            <select
              id="user-role-filter"
              value={roleFilter}
              onChange={handleRoleFilterChange}
              className="h-10 rounded-md border border-slate-300 bg-white px-3 text-xs text-slate-800 focus-ring"
            >
              <option value="">All Roles</option>
              <option value="Admin">Admin</option>
              <option value="Payroll">Payroll</option>
              <option value="Manager">Manager</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label
              htmlFor="user-status-filter"
              className="text-xs font-medium text-slate-600 shrink-0"
            >
              Status:
            </label>
            <select
              id="user-status-filter"
              value={statusFilter}
              onChange={handleStatusFilterChange}
              className="h-10 rounded-md border border-slate-300 bg-white px-3 text-xs text-slate-800 focus-ring"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active Only</option>
              <option value="inactive">Inactive Only</option>
            </select>
          </div>
        </div>
      </div>

      {/* Users DataTable */}
      <DataTable
        columns={columns}
        data={users}
        isLoading={isLoading}
        caption="Authorized Portal Users Directory"
        pagination={{
          page,
          pageSize,
          total: totalCount,
          totalPages,
          onPageChange: (newPage) => setPage(newPage),
        }}
        emptyState={{
          icon: Users,
          title: "No users found",
          description: search
            ? "No user accounts matched your search criteria."
            : "No user accounts have been registered yet.",
          action: (
            <Button
              variant="primary"
              size="sm"
              onClick={() => setIsCreateOpen(true)}
              icon={UserPlus}
            >
              Add User Account
            </Button>
          ),
        }}
      />

      {/* Create User Modal */}
      <CreateUserModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onSuccess={() => {
          fetchUsers();
        }}
      />

      {/* Edit User Modal */}
      <EditUserModal
        isOpen={Boolean(editingUser)}
        onClose={() => setEditingUser(null)}
        user={editingUser}
        onSuccess={() => {
          fetchUsers();
        }}
      />
    </div>
  );
}
