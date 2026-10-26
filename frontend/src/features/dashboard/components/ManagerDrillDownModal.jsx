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
            <RefreshCw className="w-7 h-7 text-[var(--color-brand-orange)] animate-spin mb-3" />
            <p className="text-xs text-[var(--color-text-secondary)]">
              Loading direct reports and submission status...
            </p>
          </div>
        )}

        {error && (
          <div className="p-4 rounded-md border border-[var(--color-status-error)]/30 bg-[var(--color-status-error-bg)]/20 text-xs space-y-3">
            <div className="flex items-center gap-2 text-[var(--color-status-error)] font-semibold">
              <AlertCircle className="w-4 h-4" />
              <span>Failed to load direct reports</span>
            </div>
            <p className="text-[var(--color-text-secondary)]">{error}</p>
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
              <div className="p-3.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-app)]/50">
                <div className="flex items-center justify-between text-xs text-[var(--color-text-secondary)]">
                  <span>Assigned Direct Reports</span>
                  <Users className="w-3.5 h-3.5 text-[var(--color-text-muted)]" />
                </div>
                <div className="mt-1 text-2xl font-bold text-[var(--color-text-primary)]">
                  {data.total_employees}
                </div>
                <div className="mt-0.5 text-[11px] text-[var(--color-text-muted)]">
                  Active in directory
                </div>
              </div>

              <div className="p-3.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-app)]/50">
                <div className="flex items-center justify-between text-xs text-[var(--color-text-secondary)]">
                  <span>Graded (Submitted)</span>
                  <CheckCircle2 className="w-3.5 h-3.5 text-[var(--color-status-success)]" />
                </div>
                <div className="mt-1 text-2xl font-bold text-[var(--color-status-success)]">
                  {data.graded_count}
                </div>
                <div className="mt-0.5 text-[11px] text-[var(--color-text-muted)]">
                  {data.completion_percentage}% completion rate
                </div>
              </div>

              <div className="p-3.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-app)]/50">
                <div className="flex items-center justify-between text-xs text-[var(--color-text-secondary)]">
                  <span>Pending Evaluations</span>
                  <Clock className="w-3.5 h-3.5 text-[var(--color-status-warning)]" />
                </div>
                <div className="mt-1 text-2xl font-bold text-[var(--color-status-warning)]">
                  {data.draft_count + data.not_started_count}
                </div>
                <div className="mt-0.5 text-[11px] text-[var(--color-text-muted)]">
                  {data.draft_count} draft, {data.not_started_count} not started
                </div>
              </div>
            </div>

            {/* Grade Distribution Summary Strip */}
            <div className="p-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-app)]/30 flex flex-wrap items-center justify-between gap-3 text-xs">
              <span className="font-semibold text-[var(--color-text-secondary)]">
                Submitted Grade Distribution:
              </span>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2 py-0.5 rounded bg-[var(--color-status-success-bg)] text-[var(--color-status-success)] font-medium border border-[var(--color-status-success)]/30">
                  Grade A: {data.grade_distribution?.grade_a ?? 0}
                </span>
                <span className="px-2 py-0.5 rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 font-medium border border-blue-500/30">
                  Grade B: {data.grade_distribution?.grade_b ?? 0}
                </span>
                <span className="px-2 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 font-medium border border-amber-500/30">
                  Grade C: {data.grade_distribution?.grade_c ?? 0}
                </span>
                <span className="px-2 py-0.5 rounded bg-orange-500/10 text-orange-600 dark:text-orange-400 font-medium border border-orange-500/30">
                  Grade D: {data.grade_distribution?.grade_d ?? 0}
                </span>
                <span className="px-2 py-0.5 rounded bg-[var(--color-status-error-bg)] text-[var(--color-status-error)] font-medium border border-[var(--color-status-error)]/30">
                  Not Payable: {data.grade_distribution?.not_payable ?? 0}
                </span>
              </div>
            </div>

            {/* Filter and Search Bar */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-sm">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[var(--color-text-muted)]" />
                <input
                  type="text"
                  placeholder="Search by name or EID..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-md border border-[var(--color-border)] bg-[var(--color-bg-panel)] text-[var(--color-text-primary)] focus-ring"
                />
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => setStatusFilter("all")}
                  className={`px-2.5 py-1 text-xs rounded-md border transition-colors ${
                    statusFilter === "all"
                      ? "bg-[var(--color-brand-orange)] text-white border-[var(--color-brand-orange)]"
                      : "border-[var(--color-border)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-app)]"
                  }`}
                >
                  All ({data.total_employees})
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter("Submitted")}
                  className={`px-2.5 py-1 text-xs rounded-md border transition-colors ${
                    statusFilter === "Submitted"
                      ? "bg-[var(--color-status-success)] text-white border-[var(--color-status-success)]"
                      : "border-[var(--color-border)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-app)]"
                  }`}
                >
                  Submitted ({data.graded_count})
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter("Draft")}
                  className={`px-2.5 py-1 text-xs rounded-md border transition-colors ${
                    statusFilter === "Draft"
                      ? "bg-[var(--color-status-warning)] text-white border-[var(--color-status-warning)]"
                      : "border-[var(--color-border)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-app)]"
                  }`}
                >
                  Draft ({data.draft_count})
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter("Not Started")}
                  className={`px-2.5 py-1 text-xs rounded-md border transition-colors ${
                    statusFilter === "Not Started"
                      ? "bg-[var(--color-text-muted)] text-white border-[var(--color-text-muted)]"
                      : "border-[var(--color-border)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-app)]"
                  }`}
                >
                  Not Started ({data.not_started_count})
                </button>
              </div>
            </div>

            {/* Direct Reports Table */}
            <div className="border border-[var(--color-border)] rounded-md overflow-hidden max-h-80 overflow-y-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--color-border)] bg-[var(--color-bg-app)] text-[var(--color-text-secondary)] sticky top-0 z-10">
                    <th className="py-2.5 px-3 font-semibold">Employee</th>
                    <th className="py-2.5 px-2 font-semibold">EID</th>
                    <th className="py-2.5 px-2 font-semibold text-center">Status</th>
                    <th className="py-2.5 px-2 font-semibold text-center">Grade</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Graded At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]/50">
                  {filteredEmployees.length > 0 ? (
                    filteredEmployees.map((emp) => {
                      const isSubmitted = emp.status === "Submitted";
                      const isDraft = emp.status === "Draft";

                      return (
                        <tr
                          key={emp.employee_id}
                          className="hover:bg-[var(--color-bg-app)]/30 transition-colors"
                        >
                          <td className="py-2 px-3 font-medium text-[var(--color-text-primary)]">
                            <div>{emp.employee_name}</div>
                            {emp.not_payable_reason && (
                              <div className="text-[10px] text-[var(--color-status-error)] mt-0.5">
                                Reason: {emp.not_payable_reason}
                              </div>
                            )}
                          </td>
                          <td className="py-2 px-2 font-mono text-[var(--color-text-secondary)]">
                            {emp.eid}
                          </td>
                          <td className="py-2 px-2 text-center">
                            {isSubmitted ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-[var(--color-status-success-bg)] text-[var(--color-status-success)] border border-[var(--color-status-success)]/30">
                                <CheckCircle2 className="w-3 h-3" />
                                Submitted
                              </span>
                            ) : isDraft ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-[var(--color-status-warning-bg)] text-[var(--color-status-warning)] border border-[var(--color-status-warning)]/30">
                                <Clock className="w-3 h-3" />
                                Draft
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-[var(--color-bg-app)] text-[var(--color-text-muted)] border border-[var(--color-border)]">
                                Not Started
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-2 text-center font-medium text-[var(--color-text-primary)]">
                            {emp.grade ? (
                              <span
                                className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                                  emp.grade === "Not Payable"
                                    ? "bg-[var(--color-status-error-bg)] text-[var(--color-status-error)]"
                                    : "bg-[var(--color-bg-app)] text-[var(--color-text-primary)] border border-[var(--color-border)]"
                                }`}
                              >
                                {emp.grade}
                              </span>
                            ) : (
                              <span className="text-[var(--color-text-muted)]">-</span>
                            )}
                          </td>
                          <td className="py-2 px-3 text-right text-[var(--color-text-muted)] font-mono text-[11px]">
                            {emp.graded_at ? formatDate(emp.graded_at) : "-"}
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td
                        colSpan={5}
                        className="py-8 px-4 text-center text-xs text-[var(--color-text-muted)]"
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
            <div className="pt-3 border-t border-[var(--color-border)] flex items-center justify-between gap-3">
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
                          ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                          : "bg-[var(--color-brand-orange)] hover:bg-[#d95314] text-white"
                      }`}
                    >
                      {isReminding
                        ? "Sending Reminder..."
                        : isReminded
                          ? "Reminded (Send Again)"
                          : "Remind Manager"}
                    </Button>
                    {isReminded && lastRemindedAt && (
                      <p className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-1 flex items-center gap-1 font-medium">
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
