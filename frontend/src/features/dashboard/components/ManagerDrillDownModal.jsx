import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  Users,
  CheckCircle2,
  Clock,
  AlertCircle,
  Search,
  Bell,
  Check,
  RefreshCw,
  ExternalLink,
  ChevronRight,
} from "lucide-react";
import { Modal } from "../../../components/ui/Modal.jsx";
import { Button } from "../../../components/ui/Button.jsx";
import { formatDate, formatDateTime } from "../../../lib/formatters.js";
import { dashboardApi } from "../api/dashboardApi.js";
import { tableHeadRow, tableTh, tableBody, tableRow } from "../../../components/data-table/tableStyles.js";

/**
 * Manager-wise Grading Status Drill-Down Modal
 * Allows inspection of direct reports, submission progress, and grade distribution for a selected manager.
 */
export function ManagerDrillDownModal({
  isOpen,
  onClose,
  manager,
  quarterId,
  onRemind,
  onNavigate,
  isReminding = false,
  pendingManagerInfo = null,
  wasRecentlyReminded = false,
}) {
  const [data, setData] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const managerId = manager?.manager_id ?? 0;
  const managerName = manager?.manager_name || "Manager";

  const fetchDrillDown = useCallback(async () => {
    if (!isOpen || manager == null) return;
    setIsLoading(true);
    setError(null);
    try {
      const res = await dashboardApi.getManagerDrillDown(managerId, quarterId);
      setData(res);
    } catch (err) {
      setError(err?.message || "Failed to load manager direct report details.");
    } finally {
      setIsLoading(false);
    }
  }, [isOpen, manager, managerId, quarterId]);

  useEffect(() => {
    if (isOpen) {
      setSearchQuery("");
      setStatusFilter("all");
      fetchDrillDown();
    } else {
      setData(null);
      setError(null);
    }
  }, [isOpen, fetchDrillDown]);

  // Client-side filtering by search query & status
  const filteredEmployees = useMemo(() => {
    if (!data?.employees) return [];
    return data.employees.filter((emp) => {
      const matchesSearch =
        searchQuery.trim() === "" ||
        emp.employee_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        emp.eid?.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesStatus =
        statusFilter === "all" || emp.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [data?.employees, searchQuery, statusFilter]);

  const hasPending = (data?.draft_count ?? 0) + (data?.not_started_count ?? 0) > 0;
  const canRemind = Boolean(onRemind && data?.manager_id && hasPending);
  const lastRemindedAt =
    data?.last_reminded_at ||
    pendingManagerInfo?.last_reminded_at ||
    manager?.last_reminded_at;
  const isReminded = Boolean(lastRemindedAt || wasRecentlyReminded);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={managerName}
      description={
        data?.quarter_label
          ? `Direct report grading telemetry for ${data.quarter_label}`
          : "Direct report grading telemetry"
      }
      maxWidth="max-w-4xl"
    >
      <div className="space-y-5">
        {isLoading && !data && (
          <div
            className="flex flex-col items-center justify-center py-12"
            role="status"
            aria-label="Loading direct reports"
          >
            <RefreshCw className="w-7 h-7 text-brand-fg animate-spin mb-3" />
            <p className="text-xs text-content-secondary">
              Loading direct reports and submission status...
            </p>
          </div>
        )}

        {error && (
          <div className="p-4 rounded-md border border-status-error/30 bg-status-error/10 text-xs space-y-3">
            <div className="flex items-center gap-2 text-status-error-fg font-semibold">
              <AlertCircle className="w-4 h-4" />
              <span>Failed to load direct reports</span>
            </div>
            <p className="text-content-secondary">{error}</p>
            <Button
              size="sm"
              variant="outline"
              onClick={fetchDrillDown}
              icon={RefreshCw}
              className="text-xs"
            >
              Retry
            </Button>
          </div>
        )}

        {data && (
          <>
            {/* Top KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3.5 rounded-lg border border-line bg-surface-sunken/50">
                <div className="flex items-center justify-between text-xs text-content-secondary">
                  <span>Assigned Direct Reports</span>
                  <Users className="w-3.5 h-3.5 text-content-muted" />
                </div>
                <div className="mt-1 text-2xl font-bold text-content-primary">
                  {data.total_employees}
                </div>
                <div className="mt-0.5 text-xs text-content-muted">
                  Active in directory
                </div>
              </div>

              <div className="p-3.5 rounded-lg border border-line bg-surface-sunken/50">
                <div className="flex items-center justify-between text-xs text-content-secondary">
                  <span>Graded (Submitted)</span>
                  <CheckCircle2 className="w-3.5 h-3.5 text-status-success-fg" />
                </div>
                <div className="mt-1 text-2xl font-bold text-status-success-fg">
                  {data.graded_count}
                </div>
                <div className="mt-0.5 text-xs text-content-muted">
                  {data.completion_percentage}% completion rate
                </div>
              </div>

              <div className="p-3.5 rounded-lg border border-line bg-surface-sunken/50">
                <div className="flex items-center justify-between text-xs text-content-secondary">
                  <span>Pending Evaluations</span>
                  <Clock className="w-3.5 h-3.5 text-status-warning-fg" />
                </div>
                <div className="mt-1 text-2xl font-bold text-status-warning-fg">
                  {data.draft_count + data.not_started_count}
                </div>
                <div className="mt-0.5 text-xs text-content-muted">
                  {data.draft_count} draft, {data.not_started_count} not started
                </div>
              </div>
            </div>

            {/* Grade Distribution Summary Strip */}
            <div className="p-3 rounded-lg border border-line bg-surface-sunken/30 flex flex-wrap items-center justify-between gap-3 text-xs">
              <span className="font-semibold text-content-secondary">
                Submitted Grade Distribution:
              </span>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2 py-0.5 rounded bg-status-success/10 text-status-success-fg font-medium border border-status-success/30">
                  Grade A: {data.grade_distribution?.grade_a ?? 0}
                </span>
                <span className="px-2 py-0.5 rounded bg-status-info/10 text-status-info-fg font-medium border border-status-info/30">
                  Grade B: {data.grade_distribution?.grade_b ?? 0}
                </span>
                <span className="px-2 py-0.5 rounded bg-status-warning/10 text-status-warning-fg font-medium border border-status-warning/30">
                  Grade C: {data.grade_distribution?.grade_c ?? 0}
                </span>
                <span className="px-2 py-0.5 rounded bg-brand/10 text-brand-fg font-medium border border-brand/30">
                  Grade D: {data.grade_distribution?.grade_d ?? 0}
                </span>
                <span className="px-2 py-0.5 rounded bg-status-error/10 text-status-error-fg font-medium border border-status-error/30">
                  Not Payable: {data.grade_distribution?.not_payable ?? 0}
                </span>
              </div>
            </div>

            {/* Filter and Search Bar */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-sm">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-content-muted" />
                <input
                  type="text"
                  placeholder="Search by name or EID..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-md border border-line-strong bg-surface-input text-content-primary focus-ring"
                />
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => setStatusFilter("all")}
                  className={`px-2.5 py-1 text-xs rounded-md border transition-colors ${
                    statusFilter === "all"
                      ? "bg-brand text-white border-brand"
                      : "border-line text-content-secondary hover:bg-surface-sunken"
                  }`}
                >
                  All ({data.total_employees})
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter("Submitted")}
                  className={`px-2.5 py-1 text-xs rounded-md border transition-colors ${
                    statusFilter === "Submitted"
                      ? "bg-status-success text-white border-status-success"
                      : "border-line text-content-secondary hover:bg-surface-sunken"
                  }`}
                >
                  Submitted ({data.graded_count})
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter("Draft")}
                  className={`px-2.5 py-1 text-xs rounded-md border transition-colors ${
                    statusFilter === "Draft"
                      ? "bg-status-warning text-white border-status-warning"
                      : "border-line text-content-secondary hover:bg-surface-sunken"
                  }`}
                >
                  Draft ({data.draft_count})
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter("Not Started")}
                  className={`px-2.5 py-1 text-xs rounded-md border transition-colors ${
                    statusFilter === "Not Started"
                      ? "bg-content-muted text-white border-content-muted"
                      : "border-line text-content-secondary hover:bg-surface-sunken"
                  }`}
                >
                  Not Started ({data.not_started_count})
                </button>
              </div>
            </div>

            {/* Direct Reports Table */}
            <div className="border border-line rounded-md overflow-hidden max-h-80 overflow-y-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className={tableHeadRow}>
                    <th className={`${tableTh}`}>Employee</th>
                    <th className={`${tableTh}`}>EID</th>
                    <th className={`${tableTh} text-center`}>Status</th>
                    <th className={`${tableTh} text-center`}>Grade</th>
                    <th className={`${tableTh} text-right`}>Graded At</th>
                  </tr>
                </thead>
                <tbody className={tableBody}>
                  {filteredEmployees.length > 0 ? (
                    filteredEmployees.map((emp) => {
                      const isSubmitted = emp.status === "Submitted";
                      const isDraft = emp.status === "Draft";

                      return (
                        <tr
                          key={emp.employee_id}
                          className={tableRow}
                        >
                          <td className="py-2 px-3 font-medium text-content-primary">
                            <div>{emp.employee_name}</div>
                            {emp.not_payable_reason && (
                              <div className="text-xs text-status-error-fg mt-0.5">
                                Reason: {emp.not_payable_reason}
                              </div>
                            )}
                          </td>
                          <td className="py-2 px-2 font-mono text-content-secondary">
                            {emp.eid}
                          </td>
                          <td className="py-2 px-2 text-center">
                            {isSubmitted ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold bg-status-success/10 text-status-success-fg border border-status-success/30">
                                <CheckCircle2 className="w-3 h-3" />
                                Submitted
                              </span>
                            ) : isDraft ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold bg-status-warning/10 text-status-warning-fg border border-status-warning/30">
                                <Clock className="w-3 h-3" />
                                Draft
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-surface-sunken text-content-muted border border-line">
                                Not Started
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-2 text-center font-medium text-content-primary">
                            {emp.grade ? (
                              <span
                                className={`px-2 py-0.5 rounded text-xs font-semibold ${
                                  emp.grade === "Not Payable"
                                    ? "bg-status-error/10 text-status-error-fg"
                                    : "bg-surface-sunken text-content-primary border border-line"
                                }`}
                              >
                                {emp.grade}
                              </span>
                            ) : (
                              <span className="text-content-muted">-</span>
                            )}
                          </td>
                          <td className="py-2 px-3 text-right text-content-muted font-mono text-xs">
                            {emp.graded_at ? formatDate(emp.graded_at) : "-"}
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td
                        colSpan={5}
                        className="py-8 px-4 text-center text-xs text-content-muted"
                      >
                        {searchQuery || statusFilter !== "all"
                          ? "No direct reports match the current filter criteria."
                          : "No direct reports assigned to this manager."}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Modal Actions Footer */}
            <div className="pt-3 border-t border-line flex items-center justify-between gap-3">
              <div>
                {canRemind && (
                  <div>
                    <Button
                      size="sm"
                      onClick={() => {
                        onRemind({
                          quarterId,
                          managerId: data.manager_id,
                        });
                      }}
                      disabled={isReminding}
                      icon={isReminded ? Check : Bell}
                      className={`text-xs ${
                        isReminded
                          ? "bg-status-success hover:bg-status-success text-white"
                          : "bg-brand hover:bg-brand-hover text-white"
                      }`}
                    >
                      {isReminding
                        ? "Sending Reminder..."
                        : isReminded
                          ? "Reminded (Send Again)"
                          : "Remind Manager"}
                    </Button>
                    {isReminded && lastRemindedAt && (
                      <p className="text-xs text-status-success-fg mt-1 flex items-center gap-1 font-medium">
                        <Check className="w-3 h-3" />
                        <span>Last reminded {formatDateTime(lastRemindedAt)}</span>
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2">
                {onNavigate && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      onClose();
                      onNavigate("grading");
                    }}
                    icon={ChevronRight}
                    className="text-xs"
                  >
                    Open Grading Sheet
                  </Button>
                )}
                <Button size="sm" variant="outline" onClick={onClose} className="text-xs">
                  Close
                </Button>
              </div>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
