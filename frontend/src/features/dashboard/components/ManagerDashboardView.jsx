import React from "react";
import {
  Users,
  CheckCircle2,
  Clock,
  Calendar,
  AlertCircle,
  ArrowRight,
  RefreshCw,
  FileEdit,
  Award,
  ChevronRight,
  UserCheck,
} from "lucide-react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
} from "../../../components/ui/Card.jsx";
import { Button } from "../../../components/ui/Button.jsx";
import { Pagination } from "../../../components/data-table/Pagination.jsx";
import { formatDate } from "../../../lib/formatters.js";
import { GradeDistributionChart } from "./GradeDistributionChart.jsx";
import { useManagerDashboard } from "../hooks/useManagerDashboard.js";

/**
 * Manager Dashboard View
 * Focused workspace for managers to track grading progress of direct reports,
 * review deadlines, filter pending submissions, and monitor historical performance.
 */
export function ManagerDashboardView({ onNavigate }) {
  const {
    overview,
    isLoading,
    error,
    selectedQuarterId,
    changeQuarter,
    statusFilter,
    changeStatusFilter,
    pending,
    refetch,
  } = useManagerDashboard();

  if (isLoading && !overview) {
    return (
      <div
        className="flex flex-col items-center justify-center min-h-[420px] p-8"
        role="status"
        aria-label="Loading dashboard"
      >
        <RefreshCw className="w-8 h-8 text-[var(--color-brand-orange)] animate-spin mb-3" />
        <p className="text-sm font-medium text-[var(--color-text-secondary)]">
          Loading your team dashboard...
        </p>
      </div>
    );
  }

  if (error && !overview) {
    return (
      <div className="p-6 max-w-2xl mx-auto mt-8">
        <div className="rounded-lg border border-[var(--color-status-error)]/30 bg-[var(--color-status-error-bg)]/20 p-6 text-center">
          <AlertCircle className="w-10 h-10 text-[var(--color-status-error)] mx-auto mb-3" />
          <h2 className="text-lg font-semibold text-[var(--color-text-primary)] mb-2">
            Unable to Load Team Dashboard
          </h2>
          <p className="text-sm text-[var(--color-text-secondary)] mb-5">
            {error}
          </p>
          <Button
            onClick={refetch}
            aria-label="Retry loading"
            className="bg-[var(--color-brand-orange)] hover:bg-[#d95314] text-white text-xs font-semibold px-4 py-2 rounded-md inline-flex items-center gap-2"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry loading
          </Button>
        </div>
      </div>
    );
  }

  const {
    manager_name = "Manager",
    quarter = {},
    available_quarters = [],
    team = {
      total: 0,
      submitted: 0,
      draft: 0,
      not_started: 0,
      not_payable: 0,
      completion_percentage: 0,
    },
    grade_distribution = {},
    trend = [],
    quarter_windows = [],
  } = overview || {};

  const isWindowOpen = Boolean(quarter?.is_window_open);
  const daysRemaining = quarter?.days_remaining ?? 0;
  const windowStatus = quarter?.status;
  const windowBadgeText = isWindowOpen
    ? `${daysRemaining} days left`
    : windowStatus === "Scheduled"
      ? `Opens ${formatDate(quarter?.grading_start_date)}`
      : windowStatus === "Not Opened" || windowStatus === "Upcoming"
        ? "Window not opened"
        : "Window closed";
  const windowNoticeTitle =
    windowStatus === "Scheduled"
      ? "Evaluation window opens soon:"
      : windowStatus === "Not Opened" || windowStatus === "Upcoming"
        ? "Evaluation window not opened:"
        : "Evaluation window closed:";
  const windowNoticeBody =
    windowStatus === "Scheduled"
      ? `Grading opens on ${formatDate(quarter?.grading_start_date)}. Until then this quarter is read-only.`
      : windowStatus === "Not Opened" || windowStatus === "Upcoming"
        ? "Payroll has not opened grading for this quarter yet. You will be notified as soon as it opens."
        : "This quarter is read-only. Grading cannot be edited. You can inspect submitted ratings and review previous team outcomes.";
  const quarterLabel = quarter?.quarter
    ? `${quarter?.financial_year || ""} ${quarter?.quarter}`
    : "Active Quarter";

  return (
    <div className="space-y-6 pb-12">
      {/* Header and Operational Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[var(--color-border)] pb-5">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--color-text-primary)]">
              My Team Dashboard
            </h1>
            <span
              className={`text-xs font-semibold px-2.5 py-0.5 rounded border ${
                isWindowOpen
                  ? "bg-[var(--color-status-success-bg)] text-[var(--color-status-success)] border-[var(--color-status-success)]/30"
                  : "bg-[var(--color-bg-app)] text-[var(--color-text-muted)] border-[var(--color-border)]"
              }`}
            >
              {windowBadgeText}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-[var(--color-text-secondary)] mt-1">
            Welcome back, <strong className="text-[var(--color-text-primary)]">{manager_name}</strong>. Track evaluation progress and submit ratings for your direct reports.
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          {/* Quarter Switcher */}
          <div className="flex items-center gap-2">
            <label htmlFor="mgr-quarter-select" className="sr-only">
              Select Financial Quarter
            </label>
            <select
              id="mgr-quarter-select"
              aria-label="Select Financial Quarter"
              value={selectedQuarterId || quarter?.id || ""}
              onChange={(e) => {
                const targetId = Number(e.target.value);
                const targetQ = available_quarters.find((q) => q.id === targetId);
                if (targetQ?.is_future) {
                  return;
                }
                changeQuarter(targetId);
              }}
              className="px-3 py-1.5 text-xs font-semibold rounded-md border border-[var(--color-border)] bg-[var(--color-bg-panel)] text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-brand-orange)] cursor-pointer"
            >
              {available_quarters.map((q) => {
                const isFuture = Boolean(q.is_future || q.status === "Upcoming");
                return (
                  <option
                    key={q.id}
                    value={q.id}
                    disabled={isFuture}
                    className={
                      isFuture
                        ? "text-[var(--color-text-muted)] bg-[var(--color-bg-app)] italic"
                        : ""
                    }
                  >
                    {q.label} {isFuture ? "(Upcoming - Not Available)" : (q.status ? `(${q.status})` : "")}
                  </option>
                );
              })}
            </select>
          </div>

          {/* Grade Now CTA (Open window only) */}
          {isWindowOpen && (
            <Button
              onClick={() => onNavigate && onNavigate("grading")}
              className="bg-[var(--color-brand-orange)] hover:bg-[#d95314] text-white text-xs font-semibold px-4 py-1.5 rounded-md flex items-center gap-1.5 shadow-sm transition-colors"
            >
              <span>Grade now</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          )}
        </div>
      </div>

      {/* Read-only Notification Banner */}
      {!isWindowOpen && (
        <div
          role="alert"
          className="rounded-lg border border-[var(--color-status-info)]/30 bg-[var(--color-status-info-bg)]/20 p-4 text-xs sm:text-sm text-[var(--color-text-primary)] flex items-start gap-3"
        >
          <AlertCircle className="w-5 h-5 text-[var(--color-status-info)] shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold text-[var(--color-status-info)]">
              {windowNoticeTitle}
            </span>{" "}
            {windowNoticeBody}
          </div>
        </div>
      )}

      {/* Key Metric Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Direct Reports */}
        <Card className="bg-[var(--color-bg-panel)] border-[var(--color-border)] p-5 relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-secondary)]">
              Direct Reports
            </span>
            <div className="p-2 rounded-md bg-[var(--color-border)]/20 text-[var(--color-text-primary)]">
              <Users className="w-4 h-4 text-[var(--color-brand-orange)]" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-[var(--color-text-primary)]">
              {team.total}
            </div>
            <p className="text-xs text-[var(--color-text-muted)] mt-1">
              {team.submitted} of {team.total} submitted
            </p>
          </div>
          <div className="mt-3 w-full bg-[var(--color-border)]/30 h-1.5 rounded-full overflow-hidden">
            <div
              className="bg-[var(--color-brand-orange)] h-full transition-all duration-300"
              style={{
                width: `${team.total > 0 ? (team.submitted / team.total) * 100 : 0}%`,
              }}
            />
          </div>
        </Card>

        {/* Card 2: Completion Progress */}
        <Card className="bg-[var(--color-bg-panel)] border-[var(--color-border)] p-5 relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-secondary)]">
              Completion Rate
            </span>
            <div className="p-2 rounded-md bg-[var(--color-border)]/20 text-[var(--color-status-success)]">
              <CheckCircle2 className="w-4 h-4 text-[var(--color-status-success)]" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-[var(--color-text-primary)]">
              {team.completion_percentage}% complete
            </div>
            <p className="text-xs text-[var(--color-text-muted)] mt-1">
              {team.submitted} grades finalized
            </p>
          </div>
          <div className="mt-3 w-full bg-[var(--color-border)]/30 h-1.5 rounded-full overflow-hidden">
            <div
              className="bg-[var(--color-status-success)] h-full transition-all duration-300"
              style={{ width: `${team.completion_percentage}%` }}
            />
          </div>
        </Card>

        {/* Card 3: In Draft */}
        <Card className="bg-[var(--color-bg-panel)] border-[var(--color-border)] p-5 relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-secondary)]">
              In Draft
            </span>
            <div className="p-2 rounded-md bg-[var(--color-border)]/20 text-[var(--color-status-warning)]">
              <FileEdit className="w-4 h-4 text-[var(--color-status-warning)]" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-[var(--color-text-primary)]">
              {team.draft}
            </div>
            <p className="text-xs text-[var(--color-text-muted)] mt-1">
              Saved, pending final submission
            </p>
          </div>
          <div className="mt-3 w-full bg-[var(--color-border)]/30 h-1.5 rounded-full overflow-hidden">
            <div
              className="bg-[var(--color-status-warning)] h-full transition-all duration-300"
              style={{
                width: `${team.total > 0 ? (team.draft / team.total) * 100 : 0}%`,
              }}
            />
          </div>
        </Card>

        {/* Card 4: Not Started */}
        <Card className="bg-[var(--color-bg-panel)] border-[var(--color-border)] p-5 relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-secondary)]">
              Not Started
            </span>
            <div className="p-2 rounded-md bg-[var(--color-border)]/20 text-[var(--color-status-error)]">
              <Clock className="w-4 h-4 text-[var(--color-status-error)]" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-[var(--color-text-primary)]">
              {team.not_started}
            </div>
            <p className="text-xs text-[var(--color-text-muted)] mt-1">
              No rating recorded yet
            </p>
          </div>
          <div className="mt-3 w-full bg-[var(--color-border)]/30 h-1.5 rounded-full overflow-hidden">
            <div
              className="bg-[var(--color-status-error)] h-full transition-all duration-300"
              style={{
                width: `${team.total > 0 ? (team.not_started / team.total) * 100 : 0}%`,
              }}
            />
          </div>
        </Card>
      </div>

      {/* Middle Row: Pending Employees List & Grade Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Pending Submissions Table (2 Columns) */}
        <Card className="lg:col-span-2 bg-[var(--color-bg-panel)] border-[var(--color-border)] flex flex-col p-0 overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-[var(--color-border)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <CardTitle className="text-base font-bold text-[var(--color-text-primary)]">
                Pending Direct Reports
              </CardTitle>
              <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">
                Employees awaiting grade input or final submission for {quarterLabel}
              </p>
            </div>

            {/* Status Filter */}
            <div className="flex items-center gap-2">
              <label htmlFor="filter-pending" className="sr-only">
                Filter pending employees
              </label>
              <select
                id="filter-pending"
                aria-label="Filter pending employees"
                value={statusFilter}
                onChange={(e) => changeStatusFilter(e.target.value)}
                className="px-2.5 py-1 text-xs font-semibold rounded-md border border-[var(--color-border)] bg-[var(--color-bg-app)] text-[var(--color-text-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--color-brand-orange)]"
              >
                <option value="all">All Statuses</option>
                <option value="draft">Draft</option>
                <option value="not_started">Unstarted</option>
              </select>
            </div>
          </div>

          <div className="flex-1 overflow-x-auto">
            {team.total === 0 ? (
              <div className="py-12 px-4 text-center">
                <Users className="w-10 h-10 text-[var(--color-text-muted)] mx-auto mb-2 opacity-50" />
                <p className="text-sm font-semibold text-[var(--color-text-primary)]">
                  No employees assigned to you
                </p>
                <p className="text-xs text-[var(--color-text-secondary)] mt-1 max-w-sm mx-auto">
                  You do not have any direct reports allocated for this evaluation cycle. Contact HR or an Administrator if this is unexpected.
                </p>
              </div>
            ) : pending.items.length === 0 ? (
              <div className="py-12 px-4 text-center">
                <UserCheck className="w-10 h-10 text-[var(--color-status-success)] mx-auto mb-2 opacity-80" />
                <p className="text-sm font-semibold text-[var(--color-text-primary)]">
                  All caught up
                </p>
                <p className="text-xs text-[var(--color-text-secondary)] mt-1 max-w-sm mx-auto">
                  All direct reports for this quarter have been graded and submitted. No pending evaluations require your action.
                </p>
              </div>
            ) : (
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[var(--color-border)] bg-[var(--color-bg-app)]/40 text-[var(--color-text-secondary)] font-semibold">
                    <th className="py-2.5 px-3">Employee ID</th>
                    <th className="py-2.5 px-3">Full Name</th>
                    <th className="py-2.5 px-3">Joining Date</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Draft Grade</th>
                    {isWindowOpen && <th className="py-2.5 px-3 text-right">Action</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]/50">
                  {pending.items.map((emp) => {
                    const isDraft = emp.status === "Draft";
                    return (
                      <tr
                        key={emp.employee_id || emp.eid}
                        className="hover:bg-[var(--color-bg-app)]/30 transition-colors"
                      >
                        <td className="py-2 px-3 font-mono font-medium text-[var(--color-text-primary)]">
                          {emp.eid}
                        </td>
                        <td className="py-2 px-3 font-semibold text-[var(--color-text-primary)]">
                          {emp.employee_name}
                        </td>
                        <td className="py-2 px-3 text-[var(--color-text-secondary)]">
                          {formatDate(emp.joining_date, "N/A")}
                        </td>
                        <td className="py-2 px-3">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold border ${
                              isDraft
                                ? "bg-[var(--color-status-warning-bg)] text-[var(--color-status-warning)] border-[var(--color-status-warning)]/30"
                                : "bg-[var(--color-status-error-bg)] text-[var(--color-status-error)] border-[var(--color-status-error)]/30"
                            }`}
                          >
                            {emp.status}
                          </span>
                        </td>
                        <td className="py-2 px-3 font-medium text-[var(--color-text-primary)]">
                          {emp.draft_grade ? (
                            <span className="px-2 py-0.5 rounded bg-[var(--color-border)]/30 text-[var(--color-brand-orange)] font-semibold text-[11px]">
                              {emp.draft_grade}
                            </span>
                          ) : (
                            <span className="text-[var(--color-text-muted)]">-</span>
                          )}
                        </td>
                        {isWindowOpen && (
                          <td className="py-2 px-3 text-right">
                            <button
                              type="button"
                              onClick={() => onNavigate && onNavigate("grading")}
                              className="text-xs font-semibold text-[var(--color-brand-orange)] hover:underline inline-flex items-center gap-1"
                            >
                              Grade <ChevronRight className="w-3 h-3" />
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          {/* Pagination Footer */}
          {pending.total > 0 && (
            <div className="border-t border-[var(--color-border)] p-3">
              <Pagination
                page={pending.page}
                pageSize={pending.pageSize}
                total={pending.total}
                totalPages={pending.totalPages}
                onPageChange={pending.setPage}
                isLoading={pending.isLoading}
                compact
              />
            </div>
          )}
        </Card>

        {/* Grade Distribution Chart (1 Column) */}
        <Card className="bg-[var(--color-bg-panel)] border-[var(--color-border)] flex flex-col p-4 sm:p-5">
          <CardHeader className="p-0 pb-3 border-b border-[var(--color-border)]/60">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-base font-bold text-[var(--color-text-primary)]">
                  Grade Distribution
                </CardTitle>
                <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">
                  Breakdown for {quarterLabel}
                </p>
              </div>
              <Award className="w-4 h-4 text-[var(--color-brand-orange)]" />
            </div>
          </CardHeader>

          <CardContent className="p-0 pt-3 flex-1 flex flex-col justify-between">
            <GradeDistributionChart distribution={grade_distribution} />

            <div className="mt-4 pt-3 border-t border-[var(--color-border)]/50 grid grid-cols-2 gap-2 text-xs">
              <div className="p-2 rounded bg-[var(--color-bg-app)]/50 border border-[var(--color-border)]/50">
                <span className="text-[11px] text-[var(--color-text-muted)] block">Submitted</span>
                <span className="text-sm font-bold text-[var(--color-text-primary)]">
                  {team.submitted}
                </span>
              </div>
              <div className="p-2 rounded bg-[var(--color-bg-app)]/50 border border-[var(--color-border)]/50">
                <span className="text-[11px] text-[var(--color-text-muted)] block">Not Payable</span>
                <span className="text-sm font-bold text-[var(--color-status-error)]">
                  {grade_distribution?.not_payable ?? 0}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Bottom Row: Trend History & Important Dates */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Trend Table (2 Columns) */}
        <Card className="lg:col-span-2 bg-[var(--color-bg-panel)] border-[var(--color-border)] flex flex-col p-0 overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-[var(--color-border)]">
            <CardTitle className="text-base font-bold text-[var(--color-text-primary)]">
              Quarterly Grading Trend
            </CardTitle>
            <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">
              Historical performance across previous review cycles
            </p>
          </div>

          <div className="flex-1 overflow-x-auto">
            {trend.length === 0 ? (
              <div className="py-10 text-center text-xs text-[var(--color-text-muted)]">
                No quarter history available.
              </div>
            ) : (
              <table
                className="w-full text-left text-xs border-collapse"
                aria-label="Team grading completion and grades"
              >
                <thead>
                  <tr className="border-b border-[var(--color-border)] bg-[var(--color-bg-app)]/40 text-[var(--color-text-secondary)] font-semibold">
                    <th className="py-2.5 px-3">Quarter</th>
                    <th className="py-2.5 px-3">Completion</th>
                    <th className="py-2.5 px-2 text-center">A</th>
                    <th className="py-2.5 px-2 text-center">B</th>
                    <th className="py-2.5 px-2 text-center">C</th>
                    <th className="py-2.5 px-2 text-center">D</th>
                    <th className="py-2.5 px-2 text-center">Not Payable</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]/50">
                  {trend.map((t) => (
                    <tr
                      key={t.quarter_id}
                      className="hover:bg-[var(--color-bg-app)]/30 transition-colors"
                    >
                      <td className="py-2 px-3 font-semibold text-[var(--color-text-primary)]">
                        {t.label}
                      </td>
                      <td className="py-2 px-3 font-medium text-[var(--color-text-primary)]">
                        {t.submitted}/{t.total} ({t.completion_percentage}%)
                      </td>
                      <td className="py-2 px-2 text-center font-medium text-[var(--color-status-success)]">
                        {t.grade_distribution?.grade_a ?? 0}
                      </td>
                      <td className="py-2 px-2 text-center font-medium text-[var(--color-status-info)]">
                        {t.grade_distribution?.grade_b ?? 0}
                      </td>
                      <td className="py-2 px-2 text-center font-medium text-[var(--color-status-warning)]">
                        {t.grade_distribution?.grade_c ?? 0}
                      </td>
                      <td className="py-2 px-2 text-center font-medium text-[var(--color-brand-orange)]">
                        {t.grade_distribution?.grade_d ?? 0}
                      </td>
                      <td className="py-2 px-2 text-center font-medium text-[var(--color-status-error)]">
                        {t.grade_distribution?.not_payable ?? 0}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </Card>

        {/* Important Dates (1 Column) */}
        <Card className="bg-[var(--color-bg-panel)] border-[var(--color-border)] p-4 sm:p-5">
          <CardHeader className="p-0 pb-3 border-b border-[var(--color-border)]/60 flex flex-row items-center gap-2">
            <Calendar className="w-4 h-4 text-[var(--color-brand-orange)] shrink-0" />
            <CardTitle className="text-base font-bold text-[var(--color-text-primary)]">
              Important Dates
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0 pt-3 space-y-3">
            {quarter_windows && quarter_windows.length > 0 ? (
              quarter_windows.map((win) => {
                const isOpen = win.status === "Open";
                const isUpcoming = win.status === "Upcoming";

                const badgeClass = isOpen
                  ? "bg-[var(--color-status-success-bg)] text-[var(--color-status-success)] border-[var(--color-status-success)]/30"
                  : isUpcoming
                    ? "bg-[var(--color-bg-app)] text-[var(--color-text-muted)] border-[var(--color-border)]/60"
                    : "bg-[var(--color-bg-app)] text-[var(--color-text-muted)] border-[var(--color-border)]";

                return (
                  <div
                    key={win.quarter_name}
                    className={`p-3 rounded-lg border transition-colors flex items-center justify-between gap-3 ${
                      isOpen
                        ? "border-l-4 border-l-[var(--color-brand-orange)] border-[var(--color-border)] bg-[var(--color-brand-orange)]/5"
                        : isUpcoming
                          ? "border-dashed border-[var(--color-border)]/60 bg-[var(--color-bg-app)]/20 opacity-60"
                          : "border-[var(--color-border)] bg-[var(--color-bg-app)]/30"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={`p-2 rounded-md ${
                          isUpcoming
                            ? "bg-[var(--color-border)]/10 text-[var(--color-text-muted)]"
                            : "bg-[var(--color-border)]/30 text-[var(--color-text-secondary)]"
                        }`}
                      >
                        <Calendar className="w-4 h-4" />
                      </div>
                      <div>
                        <p
                          className={`text-xs font-semibold ${
                            isUpcoming
                              ? "text-[var(--color-text-muted)] italic"
                              : "text-[var(--color-text-primary)]"
                          }`}
                        >
                          {win.quarter_name}
                        </p>
                        <p className="text-[11px] text-[var(--color-text-muted)] mt-0.5">
                          {win.period_label}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${badgeClass}`}
                    >
                      {win.status}
                    </span>
                  </div>
                );
              })
            ) : (
              <div className="py-6 text-center text-xs text-[var(--color-text-muted)]">
                No quarter schedules available.
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
