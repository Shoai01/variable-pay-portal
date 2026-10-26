import React, { useState } from "react";
import {
  TrendingUp,
  Users,
  Percent,
  RefreshCw,
  Search,
  DollarSign,
  ShieldAlert,
  ArrowUpRight,
  Upload,
  Download,
} from "lucide-react";
import { Button } from "../../../components/ui/Button.jsx";
import { Input } from "../../../components/ui/Input.jsx";
import { Alert } from "../../../components/ui/Alert.jsx";
import { Badge } from "../../../components/ui/Badge.jsx";
import { StatCard } from "../../../components/ui/StatCard.jsx";
import { DataTable } from "../../../components/data-table/DataTable.jsx";
import { useAuth } from "../../../lib/auth/AuthContext.jsx";
import {
  formatDate,
  formatCurrency,
  formatPercentage,
} from "../../../lib/formatters.js";
import { useSalaryHistory } from "../hooks/useSalaryHistory.js";
import { SalaryImportModal } from "./SalaryImportModal.jsx";
import { salaryHistoryApi } from "../api/salaryHistoryApi.js";

export function SalaryHistoryView() {
  const { user } = useAuth();
  const isAuthorized = user?.role === "Payroll";

  const {
    items,
    summary,
    isLoading,
    errorMsg,
    search,
    page,
    pageSize,
    totalPages,
    totalCount,
    setPage,
    setPageSize,
    handleSearchChange,
    refetch,
  } = useSalaryHistory({ enabled: isAuthorized });

  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isDownloadingTemplate, setIsDownloadingTemplate] = useState(false);
  const [downloadError, setDownloadError] = useState("");

  const handleDownloadTemplate = async () => {
    try {
      setIsDownloadingTemplate(true);
      setDownloadError("");
      await salaryHistoryApi.downloadSalaryTemplate();
    } catch (err) {
      setDownloadError(err.message || "Failed to download sample salary template.");
    } finally {
      setIsDownloadingTemplate(false);
    }
  };

  if (!isAuthorized) {
    return (
      <div className="py-12">
        <Alert
          variant="error"
          title="Access Restricted"
          className="max-w-2xl mx-auto"
        >
          <div className="flex items-start gap-3 mt-1">
            <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <p className="text-xs text-rose-900 leading-relaxed">
              Compensation and salary increment history records are strictly
              restricted to <strong>Payroll</strong> roles. Your current account (
              {user?.role || "User"}) does not possess the required clearance.
            </p>
          </div>
        </Alert>
      </div>
    );
  }

  const columns = [
    {
      key: "eid",
      label: "EID",
      sortable: true,
      className:
        "font-mono font-semibold text-slate-900 dark:text-slate-100 w-28",
    },
    {
      key: "employee_name",
      label: "Employee Name",
      sortable: true,
      className: "font-medium text-slate-900 dark:text-slate-100 min-w-[160px]",
    },
    {
      key: "joining_date",
      label: "Joined",
      sortable: true,
      render: (val) => formatDate(val),
      className: "text-slate-500 whitespace-nowrap text-xs",
    },
    {
      key: "fy24_salary",
      label: "FY24 Salary",
      render: (val, row) => (
        <div>
          <div className="font-semibold text-slate-800 dark:text-slate-200">
            {val ? formatCurrency(val) : <span className="text-slate-400 font-normal">-</span>}
          </div>
          {row.fy24_increment !== null && row.fy24_increment !== undefined && (
            <Badge variant="neutral" size="sm" className="mt-0.5">
              +{formatPercentage(row.fy24_increment, 1)}
            </Badge>
          )}
        </div>
      ),
      className: "whitespace-nowrap",
    },
    {
      key: "fy25_salary",
      label: "FY25 Salary",
      render: (val, row) => (
        <div>
          <div className="font-semibold text-slate-800 dark:text-slate-200">
            {val ? formatCurrency(val) : <span className="text-slate-400 font-normal">-</span>}
          </div>
          {row.fy25_increment !== null && row.fy25_increment !== undefined && (
            <Badge variant="info" size="sm" className="mt-0.5">
              +{formatPercentage(row.fy25_increment, 1)}
            </Badge>
          )}
        </div>
      ),
      className: "whitespace-nowrap",
    },
    {
      key: "fy26_salary",
      label: "FY26 Salary (Latest)",
      render: (val, row) => (
        <div>
          <div className="font-bold text-slate-900 dark:text-slate-100">
            {val ? formatCurrency(val) : <span className="text-slate-400 font-normal">-</span>}
          </div>
          {row.fy26_increment !== null && row.fy26_increment !== undefined && (
            <Badge variant="success" size="sm" className="mt-0.5">
              +{formatPercentage(row.fy26_increment, 1)}
            </Badge>
          )}
        </div>
      ),
      className: "whitespace-nowrap",
    },
    {
      key: "cumulative_growth_percentage",
      label: "3-Yr Growth",
      render: (val) =>
        val !== null && val !== undefined ? (
          <Badge
            variant="orange"
            size="sm"
            icon={ArrowUpRight}
            title="3-year cumulative salary increase"
          >
            +{formatPercentage(val, 1)}
          </Badge>
        ) : (
          <span className="text-xs text-slate-400">-</span>
        ),
      className: "w-28 whitespace-nowrap",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--color-text-primary)]">
            Salary Increment History
          </h1>
          <p className="text-xs text-[var(--color-text-muted)] mt-1">
            Displaying employee salary progression and annual increment
            percentages for the last three financial years.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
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
            onClick={handleDownloadTemplate}
            disabled={isDownloadingTemplate}
            icon={Download}
          >
            {isDownloadingTemplate ? "Downloading..." : "Template"}
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => setIsImportModalOpen(true)}
            icon={Upload}
          >
            Import Salaries
          </Button>
        </div>
      </div>

      {/* KPI Cards using StatCard */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Recorded Personnel"
          value={summary.total_employees_recorded}
          icon={Users}
          variant="slate"
        />
        <StatCard
          title={`Avg Increment (${summary.latest_financial_year})`}
          value={
            summary.average_increment_percentage !== null
              ? `+${formatPercentage(summary.average_increment_percentage, 1)}`
              : "0%"
          }
          icon={Percent}
          variant="green"
        />
        <StatCard
          title="Annual Payroll Base"
          value={formatCurrency(summary.total_payroll_base)}
          icon={DollarSign}
          variant="orange"
        />
        <StatCard
          title="History Period"
          value="3 FYs"
          badge="FY24, FY25, FY26"
          icon={TrendingUp}
          variant="blue"
        />
      </div>

      {/* Error alerts */}
      {errorMsg && (
        <Alert variant="error" title="Compensation Directory Error">
          {errorMsg}
        </Alert>
      )}

      {downloadError && (
        <Alert variant="error" title="Template Download Error">
          {downloadError}
        </Alert>
      )}

      {/* Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Input
            icon={Search}
            placeholder="Search by employee name or EID..."
            value={search}
            onChange={(e) => handleSearchChange(e.target.value)}
          />
        </div>
      </div>

      {/* DataTable */}
      <DataTable
        columns={columns}
        data={items}
        isLoading={isLoading}
        emptyMessage="No historical salary increment records found. Upload an Excel workbook using 'Import Salaries' above."
        pagination={{
          page,
          pageSize,
          total: totalCount,
          totalPages,
          onPageChange: setPage,
          onPageSizeChange: setPageSize,
        }}
      />

      {/* Excel / CSV Salary Import Modal */}
      <SalaryImportModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        onSuccess={() => {
          refetch();
        }}
      />
    </div>
  );
}
