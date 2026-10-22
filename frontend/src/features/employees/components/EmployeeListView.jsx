import React, { useState, useEffect, useCallback } from "react";
import {
  Users,
  UserCheck,
  UserX,
  Upload,
  RefreshCw,
  Search,
  Filter,
  CheckCircle2,
  XCircle,
} from "lucide-react";
import { Card, CardContent } from "../../../components/ui/Card.jsx";
import { Button } from "../../../components/ui/Button.jsx";
import { Input } from "../../../components/ui/Input.jsx";
import { Alert } from "../../../components/ui/Alert.jsx";
import { DataTable } from "../../../components/data-table/DataTable.jsx";
import { EmployeeImportModal } from "./EmployeeImportModal.jsx";
import { employeeApi } from "../api/employeeApi.js";

function formatDate(dateStr) {
  if (!dateStr) return "-";
  if (typeof dateStr === "string" && dateStr.includes("-")) {
    const parts = dateStr.split("-");
    if (parts.length === 3) {
      const year = parts[0];
      const monthIdx = parseInt(parts[1], 10) - 1;
      const day = parts[2].padStart(2, "0");
      const months = [
        "Jan",
        "Feb",
        "Mar",
        "Apr",
        "May",
        "Jun",
        "Jul",
        "Aug",
        "Sep",
        "Oct",
        "Nov",
        "Dec",
      ];
      if (monthIdx >= 0 && monthIdx < 12) {
        return `${day} ${months[monthIdx]} ${year}`;
      }
    }
  }
  return dateStr;
}

export function EmployeeListView() {
  const [employees, setEmployees] = useState([]);
  const [summary, setSummary] = useState({ total: 0, active: 0, inactive: 0 });
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all"); // 'all' | 'active' | 'inactive'
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);

  const fetchEmployees = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg("");
    try {
      const isActive =
        statusFilter === "active"
          ? true
          : statusFilter === "inactive"
            ? false
            : null;

      const data = await employeeApi.getEmployees({
        search,
        isActive,
        page,
        pageSize,
      });

      setEmployees(data.items || []);
      setTotalCount(data.total || 0);
      setTotalPages(data.total_pages || 1);
      if (data.summary) {
        setSummary(data.summary);
      }
    } catch (err) {
      setErrorMsg(err.message || "Failed to load employee directory.");
    } finally {
      setIsLoading(false);
    }
  }, [search, statusFilter, page, pageSize]);

  useEffect(() => {
    fetchEmployees();
  }, [fetchEmployees]);

  const handleSearchChange = (e) => {
    setSearch(e.target.value);
    setPage(1); // Reset to first page on search
  };

  const handleStatusFilterChange = (e) => {
    setStatusFilter(e.target.value);
    setPage(1);
  };

  const columns = [
    {
      key: "eid",
      label: "EID",
      sortable: true,
      className: "font-mono font-semibold text-slate-900 w-28",
    },
    {
      key: "employee_name",
      label: "Employee Name",
      sortable: true,
      className: "font-medium text-slate-900",
    },
    {
      key: "joining_date",
      label: "Joining Date",
      sortable: true,
      render: (val) => formatDate(val),
      className: "text-slate-600 whitespace-nowrap",
    },
    {
      key: "manager_name",
      label: "Manager",
      render: (val) =>
        val || <span className="text-slate-400 italic">Unassigned</span>,
      className: "text-slate-700",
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
      key: "resignation_date",
      label: "Resignation Date",
      render: (val) => formatDate(val),
      className: "text-slate-500 whitespace-nowrap hidden lg:table-cell",
      headerClassName: "hidden lg:table-cell",
    },
    {
      key: "exit_date",
      label: "Exit Date",
      render: (val) => formatDate(val),
      className: "text-slate-500 whitespace-nowrap hidden lg:table-cell",
      headerClassName: "hidden lg:table-cell",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--color-text-primary)]">
            Employee Management
          </h1>
          <p className="text-xs text-[var(--color-text-muted)] mt-1">
            Maintain employee records, manager alignments, and import payroll
            master data.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            variant="outline"
            size="sm"
            onClick={fetchEmployees}
            disabled={isLoading}
            icon={RefreshCw}
          >
            Refresh
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => setIsImportModalOpen(true)}
            icon={Upload}
          >
            Import Employees
          </Button>
        </div>
      </div>

      {/* Summary KPI Badges */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-4 sm:p-5 flex items-center gap-4">
          <div className="w-10 h-10 rounded-md bg-[var(--color-brand-orange-tint)] text-[var(--color-brand-orange)] flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">
              Total Headcount
            </p>
            <p className="text-2xl font-bold text-slate-900 mt-0.5">
              {summary.total}
            </p>
          </div>
        </Card>

        <Card className="p-4 sm:p-5 flex items-center gap-4">
          <div className="w-10 h-10 rounded-md bg-green-50 text-green-600 flex items-center justify-center shrink-0 border border-green-100">
            <UserCheck className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">
              Active Employees
            </p>
            <p className="text-2xl font-bold text-slate-900 mt-0.5">
              {summary.active}
            </p>
          </div>
        </Card>

        <Card className="p-4 sm:p-5 flex items-center gap-4">
          <div className="w-10 h-10 rounded-md bg-slate-100 text-slate-600 flex items-center justify-center shrink-0 border border-slate-200">
            <UserX className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">
              Exited / Inactive
            </p>
            <p className="text-2xl font-bold text-slate-900 mt-0.5">
              {summary.inactive}
            </p>
          </div>
        </Card>
      </div>

      {errorMsg && (
        <Alert variant="error" title="Failed to load employees">
          {errorMsg}
        </Alert>
      )}

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-panel)] shadow-sm">
        <div className="w-full sm:w-80">
          <Input
            placeholder="Search by EID or Name..."
            value={search}
            onChange={handleSearchChange}
            leftIcon={Search}
            className="h-10 text-xs"
          />
        </div>

        <div className="flex items-center gap-2.5 w-full sm:w-auto">
          <label
            htmlFor="status-filter"
            className="text-xs font-medium text-slate-600 shrink-0"
          >
            Status:
          </label>
          <select
            id="status-filter"
            value={statusFilter}
            onChange={handleStatusFilterChange}
            className="h-10 rounded-md border border-slate-300 bg-white px-3 text-xs text-slate-800 focus-ring"
          >
            <option value="all">All Employees</option>
            <option value="active">Active Only</option>
            <option value="inactive">Inactive Only</option>
          </select>
        </div>
      </div>

      {/* Main Employee Data Table */}
      <DataTable
        columns={columns}
        data={employees}
        isLoading={isLoading}
        caption="Employee Directory Master Data"
        pagination={{
          page,
          pageSize,
          total: totalCount,
          totalPages,
          onPageChange: (newPage) => setPage(newPage),
        }}
        emptyState={{
          icon: Users,
          title: "No employees found",
          description: search
            ? "No employees matched your search query. Try clearing your filters."
            : "No employee master records have been imported yet.",
          action: (
            <Button
              variant="primary"
              size="sm"
              onClick={() => setIsImportModalOpen(true)}
              icon={Upload}
            >
              Import Employee File
            </Button>
          ),
        }}
      />

      {/* Import Modal */}
      <EmployeeImportModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        onSuccess={() => {
          fetchEmployees();
        }}
      />
    </div>
  );
}
