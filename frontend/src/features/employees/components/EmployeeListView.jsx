import React, { useState } from "react";
import {
  Users,
  UserCheck,
  UserX,
  Upload,
  UserPlus,
  RefreshCw,
  Search,
  CheckCircle2,
  XCircle,
} from "lucide-react";
import { Button } from "../../../components/ui/Button.jsx";
import { Input } from "../../../components/ui/Input.jsx";
import { Alert } from "../../../components/ui/Alert.jsx";
import { Badge } from "../../../components/ui/Badge.jsx";
import { StatCard } from "../../../components/ui/StatCard.jsx";
import { DataTable } from "../../../components/data-table/DataTable.jsx";
import { EmployeeImportModal } from "./EmployeeImportModal.jsx";
import { CreateEmployeeModal } from "./CreateEmployeeModal.jsx";
import { formatDate } from "../../../lib/formatters.js";
import { useEmployees } from "../hooks/useEmployees.js";
import { useAuth } from "../../../lib/auth/AuthContext.jsx";
import { PageHeader } from "../../../components/layout/PageHeader.jsx";

export function EmployeeListView() {
  const { user } = useAuth();
  const isManager = user?.role === "Manager";
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);

  const {
    employees,
    summary,
    isLoading,
    errorMsg,
    search,
    statusFilter,
    page,
    pageSize,
    totalPages,
    totalCount,
    isImportModalOpen,
    setIsImportModalOpen,
    setPage,
    setPageSize,
    handleSearchChange,
    handleStatusFilterChange,
    refetch,
  } = useEmployees(10);

  const columns = [
    {
      key: "eid",
      label: "EID",
      sortable: true,
      className: "font-mono font-semibold text-slate-900 dark:text-slate-100",
    },
    {
      key: "employee_name",
      label: "Employee Name",
      sortable: true,
      className: "font-medium text-slate-900 dark:text-slate-100",
    },
    {
      key: "joining_date",
      label: "Joining Date",
      sortable: true,
      render: (val) => formatDate(val),
      className: "text-slate-600 dark:text-slate-400 text-xs",
    },
    {
      key: "manager_name",
      label: "Reporting Manager",
      render: (val, row) => (
        <span className="text-slate-700 dark:text-slate-300">
          {val || (
            <span className="text-slate-400 italic">
              {row.raw_manager_name
                ? `${row.raw_manager_name} (Pending)`
                : "Unassigned"}
            </span>
          )}
        </span>
      ),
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
    },
    {
      key: "resignation_date",
      label: "Resignation Date",
      render: (val) => formatDate(val),
      className: "text-slate-500 text-xs hidden lg:table-cell",
      headerClassName: "hidden lg:table-cell",
    },
    {
      key: "exit_date",
      label: "Exit Date",
      render: (val) => formatDate(val),
      className: "text-slate-500 text-xs hidden lg:table-cell",
      headerClassName: "hidden lg:table-cell",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <PageHeader
        title={isManager ? "My Team Directory" : "Employee Management"}
        description={
          isManager
            ? "View and monitor direct reports currently assigned to your team."
            : "Maintain employee records, manager alignments, and import payroll master data."
        }
      />

      {/* Summary KPI Badges using StatCard */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          title={isManager ? "My Team Members" : "Total Directory"}
          value={summary.total}
          icon={Users}
          variant="orange"
        />
        <StatCard
          title="Active Employees"
          value={summary.active}
          icon={UserCheck}
          variant="green"
        />
        <StatCard
          title="Inactive / Exited"
          value={summary.inactive}
          icon={UserX}
          variant="slate"
        />
      </div>

      {/* Error alert */}
      {errorMsg && (
        <Alert variant="error" title="Directory Error">
          {errorMsg}
        </Alert>
      )}

      {/* Search and Filters */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Input
            icon={Search}
            placeholder="Search by EID or name..."
            value={search}
            onChange={(e) => handleSearchChange(e.target.value)}
          />
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2">
          <label
            htmlFor="emp-status-filter"
            className="text-xs font-medium text-slate-500 whitespace-nowrap"
          >
            Filter Status:
          </label>
          <select
            id="emp-status-filter"
            value={statusFilter}
            onChange={(e) => handleStatusFilterChange(e.target.value)}
            className="h-10 px-3 rounded-md border border-[var(--color-border)] bg-[var(--color-bg-panel)] text-sm text-[var(--color-text-primary)] focus-ring"
          >
            <option value="all">All Employees</option>
            <option value="active">Active Only</option>
            <option value="inactive">Inactive Only</option>
          </select>
          <Button
            variant="outline"
            size="sm"
            className="h-10"
            onClick={refetch}
            disabled={isLoading}
            icon={RefreshCw}
          >
            Refresh
          </Button>
          {!isManager && (
            <>
              <Button
                variant="outline"
                size="sm"
                className="h-10"
                onClick={() => setIsImportModalOpen(true)}
                icon={Upload}
              >
                Import Employees
              </Button>
              <Button
                variant="primary"
                size="sm"
                className="h-10"
                onClick={() => setIsCreateModalOpen(true)}
                icon={UserPlus}
              >
                Enroll Employee
              </Button>
            </>
          )}
        </div>
      </div>

      {/* DataTable */}
      <DataTable
        columns={columns}
        data={employees}
        isLoading={isLoading}
        emptyMessage={
          isManager
            ? "No employees are currently assigned to your team."
            : "No employees found matching the specified criteria."
        }
        pagination={{
          page,
          pageSize,
          total: totalCount,
          totalPages,
          onPageChange: setPage,
          onPageSizeChange: setPageSize,
        }}
      />

      {/* Excel / CSV Import Modal */}
      {!isManager && (
        <>
          <EmployeeImportModal
            isOpen={isImportModalOpen}
            onClose={() => setIsImportModalOpen(false)}
            onSuccess={() => {
              refetch();
            }}
          />
          <CreateEmployeeModal
            isOpen={isCreateModalOpen}
            onClose={() => setIsCreateModalOpen(false)}
            onSuccess={() => {
              refetch();
            }}
          />
        </>
      )}
    </div>
  );
}
