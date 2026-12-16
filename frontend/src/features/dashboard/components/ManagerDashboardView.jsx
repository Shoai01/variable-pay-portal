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
import { KpiCard } from "../../../components/ui/KpiCard.jsx";
import { Pagination } from "../../../components/data-table/Pagination.jsx";
import { formatDate } from "../../../lib/formatters.js";
import { GradeDistributionChart } from "./GradeDistributionChart.jsx";
import { useManagerDashboard } from "../hooks/useManagerDashboard.js";
import { PageHeader } from "../../../components/layout/PageHeader.jsx";
import { tableHeadRow, tableTh, tableBody, tableRow } from "../../../components/data-table/tableStyles.js";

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
        <RefreshCw className="w-8 h-8 text-brand-fg animate-spin mb-3" />
        <p className="text-sm font-medium text-content-secondary">
          Loading your team dashboard...
        </p>
      </div>
    );
  }

  if (error && !overview) {
    return (
      <div className="p-6 max-w-2xl mx-auto mt-8">
        <div className="rounded-lg border border-status-error/30 bg-status-error/10 p-6 text-center">
          <AlertCircle className="w-10 h-10 text-status-error-fg mx-auto mb-3" />
          <h2 className="text-lg font-semibold text-content-primary mb-2">
            Unable to Load Team Dashboard
          </h2>
          <p className="text-sm text-content-secondary mb-5">
            {error}
          </p>
          <Button
            onClick={refetch}
            aria-label="Retry loading"
            className="bg-brand hover:bg-brand-hover text-white text-xs font-semibold px-4 py-2 rounded-md inline-flex items-center gap-2"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry loading
          </Button>
        </div>
      </div>
    );
  }

  const {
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
      <PageHeader
        title="My Team Dashboard"
        description="Track evaluation progress and submit ratings for your direct reports."
        status={
          <span
            className={`text-xs font-semibold px-2 py-0.5 rounded border ${
              isWindowOpen
                ? "bg-status-success/10 text-status-success-fg border-status-success/30"
                : "bg-surface-sunken text-content-muted border-line"
            }`}
          >
            {windowBadgeText}
          </span>
        }
      />

      {/* Read-only Notification Banner */}
      {!isWindowOpen && (
        <div
          role="alert"
          className="rounded-lg border border-status-info/30 bg-status-info/10 p-4 text-xs sm:text-sm text-content-primary flex items-start gap-3"
        >
          <AlertCircle className="w-5 h-5 text-status-info-fg shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold text-status-info-fg">
              {windowNoticeTitle}
            </span>{" "}
            {windowNoticeBody}
          </div>
        </div>
      )}

      {/* Quarter switcher and Grade Now CTA, placed above the stat cards */}
      <div className="flex flex-wrap items-center justify-end gap-2">
        {/* Quarter Switcher */}
        <div className="flex items-center">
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
            className="h-8 px-3 text-xs font-semibold rounded-md border border-line bg-surface-panel text-content-primary focus:outline-none focus:ring-2 focus:ring-brand cursor-pointer"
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
                      ? "text-content-muted bg-surface-sunken italic"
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
            size="sm"
            icon={ArrowRight}
            iconPosition="right"
            onClick={() => onNavigate && onNavigate("grading")}
            className="w-auto shrink-0 whitespace-nowrap font-semibold"
          >
            Grade now
          </Button>
        )}
      </div>

      {/* Key Metric Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Direct Reports"
          tone="brand"
          icon={Users}
          value={team.total}
          caption={`${team.submitted} of ${team.total} submitted`}
        />

        <KpiCard
          label="Completion Rate"
          tone="success"
          icon={CheckCircle2}
          value={`${team.completion_percentage}% complete`}
          valueClassName="text-3xl"
          caption={`${team.submitted} grades finalized`}
        />

        <KpiCard
          label="In Draft"
          tone="warning"
          icon={FileEdit}
          value={team.draft}
          caption="Saved, pending final submission"
        />

        <KpiCard
          label="Not Started"
          tone="error"
          icon={Clock}
          value={team.not_started}
          caption="No rating recorded yet"
        />
      </div>

      {/* Middle Row: Pending Employees List & Grade Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Pending Submissions Table (2 Columns) */}
        <Card hoverable="soft" className="lg:col-span-2 bg-surface-panel border-line flex flex-col p-0 overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-line flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <CardTitle className="text-base font-bold text-content-primary">
                Pending Direct Reports
              </CardTitle>
              <p className="text-xs text-content-secondary mt-0.5">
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
                className="px-2.5 py-1 text-xs font-semibold rounded-md border border-line bg-surface-sunken text-content-primary focus:outline-none focus:ring-1 focus:ring-brand"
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
                <Users className="w-10 h-10 text-content-muted mx-auto mb-2 opacity-50" />
                <p className="text-sm font-semibold text-content-primary">
                  No employees assigned to you
                </p>
                <p className="text-xs text-content-secondary mt-1 max-w-sm mx-auto">
                  You do not have any direct reports allocated for this evaluation cycle. Contact HR or an Administrator if this is unexpected.
                </p>
              </div>
            ) : pending.items.length === 0 ? (
              <div className="py-12 px-4 text-center">
                <UserCheck className="w-10 h-10 text-status-success-fg mx-auto mb-2 opacity-80" />
                <p className="text-sm font-semibold text-content-primary">
                  All caught up
                </p>
                <p className="text-xs text-content-secondary mt-1 max-w-sm mx-auto">
                  All direct reports for this quarter have been graded and submitted. No pending evaluations require your action.
                </p>
              </div>
            ) : (
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className={tableHeadRow}>
                    <th className={`${tableTh}`}>Employee ID</th>
                    <th className={`${tableTh}`}>Full Name</th>
                    <th className={`${tableTh}`}>Joining Date</th>
                    <th className={`${tableTh}`}>Status</th>
                    <th className={`${tableTh}`}>Draft Grade</th>
                    {isWindowOpen && <th className={`${tableTh} text-right`}>Action</th>}
                  </tr>
                </thead>
                <tbody className={tableBody}>
                  {pending.items.map((emp) => {
                    const isDraft = emp.status === "Draft";
                    return (
                      <tr
                        key={emp.employee_id || emp.eid}
                        className={tableRow}
                      >
                        <td className="py-3.5 px-4 font-mono font-medium text-content-primary">
                          {emp.eid}
                        </td>
                        <td className="py-3.5 px-4 font-semibold text-content-primary">
                          {emp.employee_name}
                        </td>
                        <td className="py-3.5 px-4 text-content-secondary">
                          {formatDate(emp.joining_date, "N/A")}
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold border ${
                              isDraft
                                ? "bg-status-warning/10 text-status-warning-fg border-status-warning/30"
                                : "bg-status-error/10 text-status-error-fg border-status-error/30"
                            }`}
                          >
                            {emp.status}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 font-medium text-content-primary">
                          {emp.draft_grade ? (
                            <span className="px-2 py-0.5 rounded bg-line/30 text-brand-fg font-semibold text-xs">
                              {emp.draft_grade}
                            </span>
                          ) : (
                            <span className="text-content-muted">-</span>
                          )}
                        </td>
                        {isWindowOpen && (
                          <td className="py-3.5 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => onNavigate && onNavigate("grading")}
                              className="text-xs font-semibold text-brand-fg hover:underline inline-flex items-center gap-1"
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
            <div className="border-t border-line p-3">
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
        <Card hoverable="soft" className="bg-surface-panel border-line flex flex-col p-4 sm:p-5">
          <CardHeader className="p-0 pb-3 border-b border-line/60">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-base font-bold text-content-primary">
                  Grade Distribution
                </CardTitle>
                <p className="text-xs text-content-secondary mt-0.5">
                  Breakdown for {quarterLabel}
                </p>
              </div>
              <Award className="w-4 h-4 text-brand-fg" />
            </div>
          </CardHeader>

          <CardContent className="p-0 pt-3 flex-1 flex flex-col justify-between">
            <GradeDistributionChart distribution={grade_distribution} />

            <div className="mt-4 pt-3 border-t border-line/50 grid grid-cols-2 gap-2 text-xs">
              <div className="p-2.5 rounded-md bg-surface-sunken/60 border border-line hover:border-line-strong transition-colors">
                <span className="text-xs text-content-muted block">Submitted</span>
                <span className="text-sm font-bold text-content-primary">
                  {team.submitted}
                </span>
              </div>
              <div className="p-2.5 rounded-md bg-surface-sunken/60 border border-line hover:border-line-strong transition-colors">
                <span className="text-xs text-content-muted block">Not Payable</span>
                <span className="text-sm font-bold text-status-error-fg">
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
        <Card hoverable="soft" className="lg:col-span-2 bg-surface-panel border-line flex flex-col p-0 overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-line">
            <CardTitle className="text-base font-bold text-content-primary">
              Quarterly Grading Trend
            </CardTitle>
            <p className="text-xs text-content-secondary mt-0.5">
              Historical performance across previous review cycles
            </p>
          </div>

          <div className="flex-1 overflow-x-auto">
            {trend.length === 0 ? (
              <div className="py-10 text-center text-xs text-content-muted">
                No quarter history available.
              </div>
            ) : (
              <table
                className="w-full text-left text-xs border-collapse"
                aria-label="Team grading completion and grades"
              >
                <thead>
                  <tr className={tableHeadRow}>
                    <th className={`${tableTh}`}>Quarter</th>
                    <th className={`${tableTh}`}>Completion</th>
                    <th className={`${tableTh} text-center`}>A</th>
                    <th className={`${tableTh} text-center`}>B</th>
                    <th className={`${tableTh} text-center`}>C</th>
                    <th className={`${tableTh} text-center`}>D</th>
                    <th className={`${tableTh} text-center`}>Not Payable</th>
                  </tr>
                </thead>
                <tbody className={tableBody}>
                  {trend.map((t) => (
                    <tr
                      key={t.quarter_id}
                      className={tableRow}
                    >
                      <td className="py-3.5 px-4 font-semibold text-content-primary">
                        {t.label}
                      </td>
                      <td className="py-3.5 px-4 font-medium text-content-primary">
                        {t.submitted}/{t.total} ({t.completion_percentage}%)
                      </td>
                      <td className="py-3.5 px-4 text-center font-medium text-status-success-fg">
                        {t.grade_distribution?.grade_a ?? 0}
                      </td>
                      <td className="py-3.5 px-4 text-center font-medium text-status-info-fg">
                        {t.grade_distribution?.grade_b ?? 0}
                      </td>
                      <td className="py-3.5 px-4 text-center font-medium text-status-warning-fg">
                        {t.grade_distribution?.grade_c ?? 0}
                      </td>
                      <td className="py-3.5 px-4 text-center font-medium text-brand-fg">
                        {t.grade_distribution?.grade_d ?? 0}
                      </td>
                      <td className="py-3.5 px-4 text-center font-medium text-status-error-fg">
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
        <Card hoverable="soft" className="bg-surface-panel border-line p-4 sm:p-5">
          <CardHeader className="p-0 pb-3 border-b border-line/60 flex flex-row items-center gap-2">
            <Calendar className="w-4 h-4 text-brand-fg shrink-0" />
            <CardTitle className="text-base font-bold text-content-primary">
              Important Dates
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0 pt-3 space-y-3">
            {quarter_windows && quarter_windows.length > 0 ? (
              quarter_windows.map((win) => {
                const isOpen = win.status === "Open";
                const isUpcoming = win.status === "Upcoming";

                const badgeClass = isOpen
                  ? "bg-status-success/10 text-status-success-fg border-status-success/30"
                  : isUpcoming
                    ? "bg-surface-sunken text-content-muted border-line/60"
                    : "bg-surface-sunken text-content-muted border-line";

                return (
                  <div
                    key={win.quarter_name}
                    className={`p-3 rounded-lg border transition-all duration-200 hover:shadow-raised hover:border-line-strong flex items-center justify-between gap-3 ${
                      isOpen
                        ? "border-l-4 border-l-brand border-line bg-brand/5"
                        : isUpcoming
                          ? "border-dashed border-line/60 bg-surface-sunken/20 opacity-60"
                          : "border-line bg-surface-sunken/30"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={`p-2 rounded-md ${
                          isUpcoming
                            ? "bg-line/10 text-content-muted"
                            : "bg-line/30 text-content-secondary"
                        }`}
                      >
                        <Calendar className="w-4 h-4" />
                      </div>
                      <div>
                        <p
                          className={`text-xs font-semibold ${
                            isUpcoming
                              ? "text-content-muted italic"
                              : "text-content-primary"
                          }`}
                        >
                          {win.quarter_name}
                        </p>
                        <p className="text-xs text-content-muted mt-0.5">
                          {win.period_label}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`text-xs font-semibold px-2 py-0.5 rounded border ${badgeClass}`}
                    >
                      {win.status}
                    </span>
                  </div>
                );
              })
            ) : (
              <div className="py-6 text-center text-xs text-content-muted">
                No quarter schedules available.
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
