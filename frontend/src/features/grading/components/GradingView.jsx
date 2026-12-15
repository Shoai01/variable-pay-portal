import React, { useState } from "react";
import {
  Calendar,
  Clock,
  AlertCircle,
  Save,
  Send,
  RefreshCw,
  Search,
  Filter,
  Info,
  ChevronDown,
  Lock,
  Unlock,
  CheckCircle2,
} from "lucide-react";
import {
  tableBase,
  tableBody,
  tableCard,
  tableFooter,
  tableHeadRow,
  tableRow,
  tableScroll,
  tableTh,
} from "../../../components/data-table/tableStyles.js";
import { Button } from "../../../components/ui/Button.jsx";
import { Alert } from "../../../components/ui/Alert.jsx";
import { Badge } from "../../../components/ui/Badge.jsx";
import { StatCard } from "../../../components/ui/StatCard.jsx";
import { Pagination } from "../../../components/data-table/Pagination.jsx";
import { useClientPagination } from "../../../lib/hooks/useClientPagination.js";
import { useAuth } from "../../../lib/auth/AuthContext.jsx";
import { formatDate } from "../../../lib/formatters.js";
import { useGradingSheet } from "../hooks/useGradingSheet.js";
import { NotPayableReasonModal } from "./NotPayableReasonModal.jsx";
import { ReopenGradeModal } from "./ReopenGradeModal.jsx";
import { PastQuartersPopover } from "./PastQuartersPopover.jsx";
import { ReopenCommentHint } from "./ReopenCommentHint.jsx";
import { SubmitGradesModal } from "./SubmitGradesModal.jsx";
import { ExportGradesButton } from "./ExportGradesButton.jsx";
import { PageHeader } from "../../../components/layout/PageHeader.jsx";

const GRADE_OPTIONS = ["Grade A", "Grade B", "Grade C", "Not Payable"];
const STATUS_VARIANTS = {
  Submitted: "success",
  Draft: "warning",
  Reopened: "info",
};

function getGradeBadgeVariant(grade) {
  switch (grade) {
    case "Grade A":
      return "success";
    case "Grade B":
      return "info";
    case "Grade C":
      return "warning";
    case "Not Payable":
      return "error";
    default:
      return "neutral";
  }
}

export function GradingView() {
  const { user } = useAuth();
  const {
    quarters,
    selectedQuarterId,
    sheetData,
    employees,
    quarter,
    isWindowOpen,
    daysLeft,
    canEdit,
    isLoading,
    isSaving,
    errorMsg,
    gradeEdits,
    changeQuarter,
    updateGrade,
    updateReason,
    collectGrades,
    saveGrades,
    reopenGrade,
    reload,
  } = useGradingSheet();

  const windowStatus = quarter?.status;
  const windowBadgeLabel =
    windowStatus === "Scheduled"
      ? `Opens ${formatDate(quarter.grading_start_date)}`
      : windowStatus === "Not Opened"
        ? "Window Not Opened"
        : windowStatus === "Upcoming"
          ? "Quarter Not Started"
          : "Window Closed";
  const windowReadOnlyNote =
    windowStatus === "Scheduled"
      ? "Grading has not started yet. Entries are read-only until the window opens."
      : windowStatus === "Not Opened" || windowStatus === "Upcoming"
        ? "Payroll has not opened grading for this quarter. Entries are read-only."
        : "Grading window closed. Entries are read-only.";

  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");
  // Employee awaiting a Not Payable justification, plus the grade to restore on cancel.
  const [pendingNotPayable, setPendingNotPayable] = useState(null);
  // Counts shown in the confirmation popup; null while it is closed.
  const [pendingSubmission, setPendingSubmission] = useState(null);
  const [pendingReopen, setPendingReopen] = useState(null);

  const requestSubmission = () => {
    const items = collectGrades();
    if (!items) return;
    const openCount = employees.filter((e) => e.status !== "Submitted").length;
    setPendingSubmission({
      quarterId: quarter.id,
      quarterLabel: `${quarter.financial_year} ${quarter.quarter}`,
      items,
      pendingCount: Math.max(openCount - items.length, 0),
    });
  };

  const confirmSubmission = () => {
    setPendingSubmission(null);
    saveGrades("Submitted", pendingSubmission);
  };

  const handleGradeChange = (emp, value, previousGrade) => {
    updateGrade(emp.employee_id, value);
    if (value === "Not Payable") {
      setPendingNotPayable({ emp, previousGrade: previousGrade || "" });
    }
  };

  const closeNotPayableModal = () => {
    // Cancelling without a saved reason must not leave a reason-less Not Payable grade behind.
    if (pendingNotPayable) {
      const { emp, previousGrade } = pendingNotPayable;
      const edit = gradeEdits[emp.employee_id];
      if (!edit?.not_payable_reason?.trim()) {
        updateGrade(emp.employee_id, previousGrade);
      }
    }
    setPendingNotPayable(null);
  };

  const saveNotPayableReason = (reason) => {
    updateReason(pendingNotPayable.emp.employee_id, reason);
    setPendingNotPayable(null);
  };

  const isManagerRole = user?.role === "Manager";
  const isPayrollRole = user?.role === "Payroll";
  // EID, Employee, Joined, [Manager], [Past quarters], Grade, Status, [Action]
  const hasHistory = employees.some((emp) => emp.history?.length);
  const columnCount =
    5 +
    (hasHistory ? 1 : 0) +
    (isManagerRole ? 0 : 1) +
    (isPayrollRole ? 1 : 0);

  const filteredEmployees = employees.filter((emp) => {
    const edit = gradeEdits[emp.employee_id];
    const currentGrade = edit?.grade || emp.grade;

    if (search) {
      const query = search.toLowerCase();
      const matchEid = emp.eid?.toLowerCase().includes(query);
      const matchName = emp.employee_name?.toLowerCase().includes(query);
      if (!matchEid && !matchName) return false;
    }

    if (filterStatus === "unassigned") return !currentGrade;
    if (filterStatus === "draft")
      return emp.status === "Draft" || (edit?.touched && currentGrade);
    if (filterStatus === "reopened") return emp.status === "Reopened";
    if (filterStatus === "submitted") return emp.status === "Submitted";

    return true;
  });

  // Edits live in the hook (keyed by employee), so they survive page changes.
  const { pageItems: pagedEmployees, paginationProps } = useClientPagination(
    filteredEmployees,
    {
      initialPageSize: 10,
      resetKey: `${search}|${filterStatus}|${selectedQuarterId}`,
    },
  );

  // Small status chip for the top bar; the detail lives in its hover text.
  const windowDetail = quarter
    ? [
        quarter.grading_start_date
          ? `Window period: ${formatDate(quarter.grading_start_date)} to ${formatDate(quarter.grading_end_date)}`
          : "Payroll has not opened a grading window for this quarter.",
        !isWindowOpen && windowReadOnlyNote,
      ]
        .filter(Boolean)
        .join(". ")
    : "";
  const windowChip = quarter && (
    <span
      title={windowDetail}
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-[11px] font-semibold whitespace-nowrap ${
        isWindowOpen
          ? "bg-[var(--color-status-success-bg)] text-[var(--color-status-success)] border-[var(--color-status-success)]/30"
          : "bg-[var(--color-bg-panel)] text-[var(--color-text-muted)] border-[var(--color-border)]"
      }`}
    >
      {isWindowOpen ? (
        <Clock className="w-3 h-3" aria-hidden="true" />
      ) : (
        <Calendar className="w-3 h-3" aria-hidden="true" />
      )}
      {quarter.financial_year} {quarter.quarter} ·{" "}
      {isWindowOpen
        ? daysLeft !== null && daysLeft !== undefined
          ? `${daysLeft} day${daysLeft === 1 ? "" : "s"} left`
          : "Window Open"
        : windowBadgeLabel}
      <span className="sr-only">. {windowDetail}</span>
    </span>
  );

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <PageHeader
        title="Quarterly Performance Grading"
        description="Assign quarterly grades for your assigned team members within the 20-day review period."
        status={windowChip}
      />

      {/* Load failures stay on the page; save results appear as toasts. */}
      {errorMsg && (
        <Alert variant="error" title="Could not load grading sheet">
          {errorMsg}
        </Alert>
      )}

      {/* KPI Cards using reusable StatCard */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <StatCard
          title="Assigned Team"
          value={sheetData?.stats?.total_employees ?? 0}
          variant="blue"
        />
        <StatCard
          title="Submitted"
          value={sheetData?.stats?.submitted_count ?? 0}
          variant="green"
        />
        <StatCard
          title="Draft / Reopened"
          value={sheetData?.stats?.draft_count ?? 0}
          variant="amber"
        />
        <StatCard
          title="Pending / Unassigned"
          value={sheetData?.stats?.unassigned_count ?? 0}
          variant="slate"
        />
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
          <input
            type="text"
            placeholder="Search employee name or EID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full h-10 pl-9 pr-3 rounded-md border border-[var(--color-border)] bg-[var(--color-bg-panel)] text-sm text-[var(--color-text-primary)] focus-ring"
          />
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2">
          <Filter className="w-4 h-4 text-slate-400" />
          <span className="text-xs font-medium text-[var(--color-text-secondary)]">
            Status:
          </span>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="h-10 px-3 rounded-md border border-[var(--color-border)] bg-[var(--color-bg-panel)] text-sm font-medium text-[var(--color-text-primary)] focus-ring"
          >
            <option value="all">All Employees</option>
            <option value="unassigned">Unassigned Only</option>
            <option value="draft">In Draft</option>
            <option value="reopened">Reopened</option>
            <option value="submitted">Submitted</option>
          </select>

          {/* Quarter Selector */}
          <div className="relative">
            <select
              aria-label="Select Financial Quarter"
              value={selectedQuarterId || ""}
              onChange={(e) => {
                const qId = parseInt(e.target.value, 10);
                const targetQ = quarters.find((q) => q.id === qId);
                if (!targetQ?.is_future) {
                  changeQuarter(qId);
                }
              }}
              className="h-10 pl-3.5 pr-8 rounded-md border border-[var(--color-border)] bg-[var(--color-bg-panel)] text-sm font-semibold text-[var(--color-text-primary)] focus-ring appearance-none cursor-pointer"
            >
              {quarters.map((q) => {
                const isFuture = Boolean(q.is_future);
                return (
                  <option
                    key={q.id}
                    value={q.id}
                    disabled={isFuture}
                    className={
                      isFuture
                        ? "text-[var(--color-text-muted)] bg-[var(--color-bg-app)] italic"
                        : "text-[var(--color-text-primary)]"
                    }
                  >
                    {q.financial_year} {q.quarter}
                    {q.is_current
                      ? " (Current)"
                      : isFuture
                        ? " (Upcoming - Not Open)"
                        : ""}
                  </option>
                );
              })}
            </select>
            <ChevronDown className="w-4 h-4 text-slate-400 absolute right-2.5 top-3 pointer-events-none" />
          </div>

          <Button
            variant="outline"
            size="sm"
            className="h-10"
            onClick={reload}
            isLoading={isLoading}
            icon={RefreshCw}
          >
            Refresh
          </Button>

          {user?.role === "Payroll" && (
            <ExportGradesButton
              quarter={quarter}
              disabled={isLoading}
              className="h-10"
            />
          )}
        </div>
      </div>

      {/* Grading Table */}
      <div className={tableCard}>
        <div className={tableScroll}>
          <table className={tableBase}>
            <thead>
              <tr className={tableHeadRow}>
                <th className={tableTh}>EID</th>
                <th className={tableTh}>Employee</th>
                <th className={tableTh}>Joined</th>
                {!isManagerRole && <th className={tableTh}>Manager</th>}
                {hasHistory && (
                  <th scope="col" className={tableTh}>
                    Past quarters
                  </th>
                )}
                <th className={`${tableTh} min-w-[200px]`}>
                  {quarter
                    ? `${quarter.financial_year} ${quarter.quarter} Grade`
                    : "Quarter Grade"}
                </th>
                <th className={`${tableTh} pr-2`}>Status</th>
                {isPayrollRole && <th className={tableTh}>Action</th>}
              </tr>
            </thead>
            <tbody className={tableBody}>
              {isLoading ? (
                <tr>
                  <td
                    colSpan={columnCount}
                    className="py-12 text-center text-slate-500"
                  >
                    <div className="flex flex-col items-center justify-center gap-2">
                      <div className="w-6 h-6 border-2 border-slate-300 border-t-[#F26522] rounded-full animate-spin" />
                      <span className="text-xs font-medium">
                        Loading quarterly grading sheet...
                      </span>
                    </div>
                  </td>
                </tr>
              ) : filteredEmployees.length === 0 ? (
                <tr>
                  <td
                    colSpan={columnCount}
                    className="py-12 text-center text-slate-500 text-sm"
                  >
                    No assigned employees found matching the filter criteria.
                  </td>
                </tr>
              ) : (
                pagedEmployees.map((emp) => {
                  const edit = gradeEdits[emp.employee_id] || {
                    grade: emp.grade || "",
                    not_payable_reason: emp.not_payable_reason || "",
                  };
                  const currentGrade = edit.grade;
                  const isNotPayable = currentGrade === "Not Payable";
                  const isReasonEmpty =
                    isNotPayable && !edit.not_payable_reason?.trim();
                  const isSubmitted = emp.status === "Submitted";
                  const canReopen =
                    user?.role === "Payroll" && isWindowOpen && isSubmitted;
                  const isRowLocked =
                    !canEdit || (user?.role === "Manager" && isSubmitted);

                  return (
                    <tr key={emp.employee_id} className={tableRow}>
                      {/* Employee ID and name get a column each */}
                      <td className="py-3.5 px-4 align-top font-mono text-xs text-[var(--color-brand-orange)] whitespace-nowrap">
                        {emp.eid}
                      </td>
                      <td className="py-3.5 px-4 align-top font-semibold text-[var(--color-text-primary)] whitespace-nowrap">
                        {emp.employee_name}
                      </td>

                      {/* Joined On */}
                      <td className="py-3.5 px-4 align-top text-xs text-[var(--color-text-secondary)] whitespace-nowrap">
                        {formatDate(emp.joining_date)}
                      </td>

                      {/* Manager Name (if Admin/Payroll view) */}
                      {user?.role !== "Manager" && (
                        <td className="py-3.5 px-4 align-top text-xs text-[var(--color-text-secondary)] whitespace-nowrap">
                          {emp.manager_name || "Unassigned"}
                        </td>
                      )}

                      {/* Past quarters: latest grade, click for all of them */}
                      {hasHistory && (
                        <td className="py-3.5 px-4 align-top whitespace-nowrap">
                          <PastQuartersPopover
                            employeeName={emp.employee_name}
                            history={emp.history || []}
                            gradeVariant={getGradeBadgeVariant}
                          />
                        </td>
                      )}

                      {/* Grade Input & Reason */}
                      <td className="py-3.5 px-4 align-top">
                        <div className="space-y-2">
                          <select
                            aria-label={`Grade for ${emp.employee_name}`}
                            disabled={isRowLocked}
                            value={currentGrade || ""}
                            onChange={(e) =>
                              handleGradeChange(
                                emp,
                                e.target.value,
                                currentGrade,
                              )
                            }
                            className={`h-9 w-full rounded-md border text-xs font-semibold px-2.5 focus-ring bg-[var(--color-bg-panel)] ${
                              currentGrade
                                ? ""
                                : "border-[var(--color-border)] text-slate-500"
                            } ${isRowLocked ? "opacity-60 cursor-not-allowed bg-slate-50 dark:bg-slate-900" : ""}`}
                          >
                            <option value="">-- Select Grade --</option>
                            {GRADE_OPTIONS.map((g) => (
                              <option key={g} value={g}>
                                {g}
                              </option>
                            ))}
                          </select>

                          {/* Mandatory Reason for Not Payable */}
                          {isNotPayable && (
                            <div className="space-y-1">
                              <label
                                htmlFor={`reason-${emp.employee_id}`}
                                className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 flex items-center gap-1"
                              >
                                <AlertCircle className="w-3.5 h-3.5" />
                                <span>Mandatory Reason Required:</span>
                              </label>
                              <input
                                id={`reason-${emp.employee_id}`}
                                type="text"
                                disabled={isRowLocked}
                                maxLength={255}
                                placeholder="State specific reason for Not Payable..."
                                value={edit.not_payable_reason}
                                onChange={(e) =>
                                  updateReason(emp.employee_id, e.target.value)
                                }
                                className={`w-full h-8 px-2.5 text-xs rounded border bg-[var(--color-bg-panel)] text-[var(--color-text-primary)] focus-ring ${
                                  isReasonEmpty
                                    ? "border-rose-400 bg-rose-50/20"
                                    : "border-[var(--color-border)]"
                                } ${isRowLocked ? "opacity-60 cursor-not-allowed bg-slate-50 dark:bg-slate-900" : ""}`}
                              />
                            </div>
                          )}
                        </div>
                      </td>

                      {/* Status Badge */}
                      <td className="py-3.5 pl-4 pr-2 align-top whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          {emp.reopen_comment ? (
                            <ReopenCommentHint
                              comment={emp.reopen_comment}
                              employeeName={emp.employee_name}
                            >
                              <Badge
                                variant={
                                  STATUS_VARIANTS[emp.status] ?? "neutral"
                                }
                                size="sm"
                              >
                                {emp.status}
                              </Badge>
                            </ReopenCommentHint>
                          ) : (
                            <Badge
                              variant={STATUS_VARIANTS[emp.status] ?? "neutral"}
                              size="sm"
                            >
                              {emp.status}
                            </Badge>
                          )}
                          {isSubmitted && user?.role === "Manager" && (
                            <span
                              className="inline-flex items-center gap-1 text-[11px] text-slate-500 font-medium"
                              title="Grade submitted and locked"
                            >
                              <Lock
                                className="w-3 h-3 text-slate-400 shrink-0"
                                aria-hidden="true"
                              />
                              <span>Locked</span>
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Payroll actions */}
                      {isPayrollRole && (
                        <td className="py-3.5 px-4 align-top whitespace-nowrap">
                          {canReopen && (
                            <Button
                              variant="accent"
                              size="sm"
                              icon={Unlock}
                              aria-label={`Reopen grade for ${emp.employee_name}`}
                              onClick={() =>
                                setPendingReopen({
                                  employee: emp,
                                  quarterId: quarter.id,
                                  quarterLabel: `${quarter.financial_year} ${quarter.quarter}`,
                                })
                              }
                            >
                              Reopen grade
                            </Button>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className={tableFooter}>
          <Pagination {...paginationProps} isLoading={isLoading} />
        </div>

        {/* Footer Actions */}
        {canEdit && (
          <div className="p-4 border-t border-[var(--color-border)] bg-slate-50/50 dark:bg-slate-900/40 flex flex-col sm:flex-row items-center justify-between gap-3">
            {user?.role === "Manager" &&
            employees.length > 0 &&
            employees.every((e) => e.status === "Submitted") ? (
              <div className="text-xs font-medium text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  All employee grades for {quarter?.financial_year}{" "}
                  {quarter?.quarter} have been submitted and finalized.
                </span>
              </div>
            ) : (
              <div className="text-xs text-[var(--color-text-secondary)] flex items-center gap-1.5">
                <Info className="w-4 h-4 text-blue-500 shrink-0" />
                <span>
                  "Save as Draft" stores progress. "Submit Grades" confirms and
                  finalizes quarter ratings.
                </span>
              </div>
            )}

            <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
              <Button
                variant="outline"
                size="sm"
                disabled={
                  (user?.role === "Manager" &&
                    employees.length > 0 &&
                    employees.every((e) => e.status === "Submitted")) ||
                  isSaving
                }
                onClick={() => saveGrades("Draft")}
                isLoading={isSaving}
                icon={Save}
              >
                Save as Draft
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={
                  (user?.role === "Manager" &&
                    employees.length > 0 &&
                    employees.every((e) => e.status === "Submitted")) ||
                  isSaving
                }
                onClick={requestSubmission}
                isLoading={isSaving}
                icon={Send}
              >
                Submit Grades
              </Button>
            </div>
          </div>
        )}
      </div>

      <NotPayableReasonModal
        key={pendingNotPayable?.emp.employee_id ?? "closed"}
        employee={pendingNotPayable?.emp ?? null}
        quarterLabel={
          quarter ? `${quarter.financial_year} ${quarter.quarter}` : ""
        }
        initialReason={
          gradeEdits[pendingNotPayable?.emp.employee_id]?.not_payable_reason ||
          ""
        }
        onSave={saveNotPayableReason}
        onCancel={closeNotPayableModal}
      />

      <SubmitGradesModal
        isOpen={Boolean(pendingSubmission)}
        gradeCount={pendingSubmission?.items.length}
        pendingCount={pendingSubmission?.pendingCount}
        quarterLabel={pendingSubmission?.quarterLabel}
        onConfirm={confirmSubmission}
        onCancel={() => setPendingSubmission(null)}
      />
      {pendingReopen && (
        <ReopenGradeModal
          employee={pendingReopen.employee}
          quarterLabel={pendingReopen.quarterLabel}
          onClose={() => setPendingReopen(null)}
          onReopen={(comment) =>
            reopenGrade(
              pendingReopen.quarterId,
              pendingReopen.employee,
              comment,
            )
          }
        />
      )}
    </div>
  );
}
