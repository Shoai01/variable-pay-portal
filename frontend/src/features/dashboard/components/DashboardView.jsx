import React, { useState, useEffect, useCallback } from "react";
import {
  Users,
  CheckCircle2,
  Clock,
  Calendar,
  RefreshCw,
  ArrowRight,
  AlertCircle,
  Bell,
  Send,
  X,
} from "lucide-react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
} from "../../../components/ui/Card.jsx";
import { Button } from "../../../components/ui/Button.jsx";
import { Alert } from "../../../components/ui/Alert.jsx";
import { Pagination } from "../../../components/data-table/Pagination.jsx";
import { useClientPagination } from "../../../lib/hooks/useClientPagination.js";
import { useAuth } from "../../../lib/auth/AuthContext.jsx";
import { formatDate } from "../../../lib/formatters.js";
import { useDashboard } from "../hooks/useDashboard.js";
import { useNotifications } from "../../notifications/hooks/useNotifications.js";
import { GradingReminderBanner } from "./GradingReminderBanner.jsx";

function formatDisplayDate(dateStr) {
  return formatDate(dateStr, "N/A");
}

function DonutProgressChart({
  graded = 0,
  pending = 0,
  notPayable = 0,
  total = 0,
  completionPercentage = 0,
}) {
  const size = 160;
  const strokeWidth = 18;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  const safeTotal = total > 0 ? total : graded + pending + notPayable;

  if (safeTotal === 0) {
    return (
      <div
        className="relative w-40 h-40 flex items-center justify-center"
        aria-label="Grading progress: 0% completed"
      >
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="rotate-[-90deg]"
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="var(--color-border)"
            strokeWidth={strokeWidth}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-2xl font-bold text-[var(--color-text-primary)]">
            0%
          </span>
          <span className="text-xs text-[var(--color-text-muted)]">
            Completed
          </span>
        </div>
      </div>
    );
  }

  const gradedRatio = graded / safeTotal;
  const pendingRatio = pending / safeTotal;
  const notPayableRatio = notPayable / safeTotal;

  const gradedLength = gradedRatio * circumference;
  const pendingLength = pendingRatio * circumference;
  const notPayableLength = notPayableRatio * circumference;

  const gradedOffset = 0;
  const pendingOffset = -gradedLength;
  const notPayableOffset = -(gradedLength + pendingLength);

  return (
    <div
      className="relative w-40 h-40 flex items-center justify-center"
      role="img"
      aria-label={`Grading progress: ${completionPercentage}% completed`}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="rotate-[-90deg]"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--color-border)"
          strokeWidth={strokeWidth}
          opacity="0.3"
        />
        {gradedLength > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="var(--color-status-success)"
            strokeWidth={strokeWidth}
            strokeDasharray={`${gradedLength} ${circumference}`}
            strokeDashoffset={gradedOffset}
          />
        )}
        {pendingLength > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="var(--color-status-warning)"
            strokeWidth={strokeWidth}
            strokeDasharray={`${pendingLength} ${circumference}`}
            strokeDashoffset={pendingOffset}
          />
        )}
        {notPayableLength > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="var(--color-status-error)"
            strokeWidth={strokeWidth}
            strokeDasharray={`${notPayableLength} ${circumference}`}
            strokeDashoffset={notPayableOffset}
          />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-3xl font-extrabold tracking-tight text-[var(--color-text-primary)]">
          {completionPercentage}%
        </span>
        <span className="text-xs font-medium text-[var(--color-text-secondary)]">
          Completed
        </span>
      </div>
    </div>
  );
}

function GradeDistributionChart({ distribution }) {
  const categories = [
    {
      key: "grade_a",
      label: "A",
      count: distribution?.grade_a ?? 0,
      color: "var(--color-status-success)",
    },
    {
      key: "grade_b",
      label: "B",
      count: distribution?.grade_b ?? 0,
      color: "var(--color-status-info)",
    },
    {
      key: "grade_c",
      label: "C",
      count: distribution?.grade_c ?? 0,
      color: "var(--color-status-warning)",
    },
    {
      key: "grade_d",
      label: "D",
      count: distribution?.grade_d ?? 0,
      color: "var(--color-brand-orange)",
    },
    {
      key: "not_payable",
      label: "Not Payable",
      count: distribution?.not_payable ?? 0,
      color: "var(--color-status-error)",
    },
  ];

  const maxVal = Math.max(...categories.map((c) => c.count), 1);

  return (
    <div
      className="h-44 flex items-end justify-between gap-2 sm:gap-4 pt-4 pb-1 px-1 sm:px-2"
      role="img"
      aria-label="Grade distribution bar chart"
    >
      {categories.map((cat) => {
        const heightPct = Math.max(
          Math.round((cat.count / maxVal) * 100),
          cat.count > 0 ? 10 : 3,
        );
        return (
          <div
            key={cat.key}
            className="flex-1 flex flex-col items-center justify-end h-full"
          >
            <span className="text-xs font-semibold text-[var(--color-text-primary)] mb-1">
              {cat.count}
            </span>
            <div className="w-full max-w-[44px] bg-[var(--color-border)]/20 rounded-t flex items-end h-28 overflow-hidden">
              <div
                style={{
                  height: `${heightPct}%`,
                  backgroundColor: cat.color,
                }}
                className="w-full transition-all duration-300 rounded-t"
              />
            </div>
            <span
              className="text-[11px] font-medium text-[var(--color-text-secondary)] mt-2 text-center truncate max-w-[68px]"
              title={cat.label}
            >
              {cat.label}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function DashboardView({ onNavigate }) {
  const { user } = useAuth();
  const { summary, isLoading, error, refetch: fetchSummary } = useDashboard();
  const {
    alerts,
    pendingManagers,
    dispatchReminder,
    feedbackMessage,
    clearFeedback,
    isSending,
  } = useNotifications();

  const { pageItems: pagedManagers, paginationProps: managerPagination } =
    useClientPagination(summary?.manager_progress || [], {
      initialPageSize: 5,
    });

  if (isLoading) {
    return (
      <div className="py-20 flex flex-col items-center justify-center gap-3 text-[var(--color-text-secondary)]">
        <div className="w-8 h-8 border-2 border-[var(--color-border)] border-t-[var(--color-brand-orange)] rounded-full animate-spin" />
        <span className="text-sm font-medium">
          Loading operational metrics...
        </span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="py-8 max-w-xl mx-auto space-y-4">
        <Alert variant="error" title="Dashboard Error">
          {error}
        </Alert>
        <div className="flex justify-center">
          <Button
            variant="outline"
            size="sm"
            onClick={fetchSummary}
            icon={RefreshCw}
          >
            Retry loading
          </Button>
        </div>
      </div>
    );
  }

  const activeQuarter = summary?.active_quarter;
  const isManager = user?.role === "Manager";
  const quarterLabel = activeQuarter
    ? `${activeQuarter.financial_year} ${activeQuarter.quarter}`
    : "Current Quarter";

  return (
    <div className="space-y-6">
      {/* Top Header Row / Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-2 border-b border-[var(--color-border)]">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--color-text-primary)]">
            Dashboard
          </h1>
          <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">
            Operational status for {user?.full_name || user?.username} (
            {user?.role})
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={fetchSummary}
            icon={RefreshCw}
          >
            Refresh
          </Button>
        </div>
      </div>

      {/* Reminder Dispatch Feedback Message */}
      {feedbackMessage && (
        <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-lg flex items-center justify-between text-xs text-emerald-600 dark:text-emerald-400">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{feedbackMessage}</span>
          </div>
          <button
            type="button"
            onClick={clearFeedback}
            className="text-emerald-700 dark:text-emerald-300 hover:opacity-75 focus-ring"
            aria-label="Dismiss feedback"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Active 20-Day Grading Window In-Portal Banner */}
      <GradingReminderBanner alerts={alerts} onNavigate={onNavigate} />

      {/* No Active Quarter Alert banner if not configured */}
      {!activeQuarter && (
        <div className="p-3.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-panel)] text-sm flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-[var(--color-status-warning)] shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-xs text-[var(--color-text-primary)]">
              No Active Financial Quarter Configured
            </p>
            <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">
              Financial quarters have not been activated. Contact an
              administrator to initialize quarter windows.
            </p>
          </div>
        </div>
      )}

      {/* SECTION 1: Top 4 Metric Cards (Wireframe Screen 1) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Total Employees */}
        <Card className="bg-[var(--color-bg-panel)] border-[var(--color-border)] flex flex-col justify-between">
          <CardContent className="p-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-blue-500/10 text-blue-500 flex items-center justify-center shrink-0">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <div className="text-2xl sm:text-3xl font-extrabold text-[var(--color-text-primary)] leading-tight">
                  {summary?.total_employees ?? 0}
                </div>
                <div className="text-xs font-medium text-[var(--color-text-secondary)] mt-0.5">
                  {isManager ? "Assigned Team" : "Total Employees"}
                </div>
              </div>
            </div>
            <div className="mt-4 pt-3 border-t border-[var(--color-border)]/50">
              <button
                type="button"
                onClick={() =>
                  onNavigate && onNavigate(isManager ? "grading" : "employees")
                }
                className="text-xs font-semibold text-[var(--color-status-info)] hover:underline inline-flex items-center gap-1 focus-ring"
              >
                <span>{isManager ? "View Team" : "View Details"}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </CardContent>
        </Card>

        {/* Card 2: Graded */}
        <Card className="bg-[var(--color-bg-panel)] border-[var(--color-border)] flex flex-col justify-between">
          <CardContent className="p-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-[var(--color-status-success-bg)] text-[var(--color-status-success)] flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div>
                <div className="text-2xl sm:text-3xl font-extrabold text-[var(--color-text-primary)] leading-tight">
                  {summary?.graded_count ?? 0}
                </div>
                <div className="text-xs font-medium text-[var(--color-text-secondary)] mt-0.5">
                  Graded
                </div>
              </div>
            </div>
            <div className="mt-4 pt-3 border-t border-[var(--color-border)]/50 flex items-center">
              <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-[var(--color-status-success-bg)] text-[var(--color-status-success)] border border-[var(--color-status-success)]/30">
                {summary?.completion_percentage ?? 0}% Completed
              </span>
            </div>
          </CardContent>
        </Card>

        {/* Card 3: Pending */}
        <Card className="bg-[var(--color-bg-panel)] border-[var(--color-border)] flex flex-col justify-between">
          <CardContent className="p-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-[var(--color-status-warning-bg)] text-[var(--color-status-warning)] flex items-center justify-center shrink-0">
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <div className="text-2xl sm:text-3xl font-extrabold text-[var(--color-text-primary)] leading-tight">
                  {summary?.pending_grade_count ?? 0}
                </div>
                <div className="text-xs font-medium text-[var(--color-text-secondary)] mt-0.5">
                  Pending
                </div>
              </div>
            </div>
            <div className="mt-4 pt-3 border-t border-[var(--color-border)]/50 flex items-center">
              <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-[var(--color-status-warning-bg)] text-[var(--color-status-warning)] border border-[var(--color-status-warning)]/30">
                {summary?.pending_percentage ?? 0}% Pending
              </span>
            </div>
          </CardContent>
        </Card>

        {/* Card 4: Days Left */}
        <Card className="bg-[var(--color-bg-panel)] border-[var(--color-border)] flex flex-col justify-between">
          <CardContent className="p-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-[var(--color-brand-orange-tint)] text-[var(--color-brand-orange)] flex items-center justify-center shrink-0">
                <Calendar className="w-5 h-5" />
              </div>
              <div>
                <div className="text-2xl sm:text-3xl font-extrabold text-[var(--color-text-primary)] leading-tight">
                  {activeQuarter?.days_remaining !== null &&
                  activeQuarter?.days_remaining !== undefined
                    ? activeQuarter.days_remaining
                    : "-"}
                </div>
                <div className="text-xs font-medium text-[var(--color-text-secondary)] mt-0.5">
                  Days Left
                </div>
              </div>
            </div>
            <div className="mt-4 pt-3 border-t border-[var(--color-border)]/50">
              <p className="text-[11px] text-[var(--color-text-muted)] truncate">
                {activeQuarter
                  ? `Grading closes on ${formatDisplayDate(activeQuarter.grading_end_date)}`
                  : "No active grading window"}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* SECTION 2: Middle Charts Row (Wireframe Screen 1) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left: Grading Progress Donut Chart */}
        <Card className="bg-[var(--color-bg-panel)] border-[var(--color-border)]">
          <CardHeader className="pb-3 border-b border-[var(--color-border)]/50">
            <CardTitle className="text-sm font-bold text-[var(--color-text-primary)]">
              Grading Progress ({quarterLabel})
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-4 flex flex-col sm:flex-row items-center justify-around gap-6">
            <DonutProgressChart
              graded={summary?.graded_count ?? 0}
              pending={summary?.pending_grade_count ?? 0}
              notPayable={summary?.not_payable_count ?? 0}
              total={summary?.total_employees ?? 0}
              completionPercentage={summary?.completion_percentage ?? 0}
            />

            {/* Legend Breakdown */}
            <div className="w-full sm:w-auto space-y-2.5 text-xs min-w-[150px]">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[var(--color-status-success)] shrink-0" />
                  <span className="text-[var(--color-text-secondary)]">
                    Graded
                  </span>
                </div>
                <span className="font-semibold text-[var(--color-text-primary)]">
                  {summary?.graded_count ?? 0}
                </span>
              </div>

              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[var(--color-status-warning)] shrink-0" />
                  <span className="text-[var(--color-text-secondary)]">
                    Pending
                  </span>
                </div>
                <span className="font-semibold text-[var(--color-text-primary)]">
                  {summary?.pending_grade_count ?? 0}
                </span>
              </div>

              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[var(--color-status-error)] shrink-0" />
                  <span className="text-[var(--color-text-secondary)]">
                    Not Payable
                  </span>
                </div>
                <span className="font-semibold text-[var(--color-text-primary)]">
                  {summary?.not_payable_count ?? 0}
                </span>
              </div>

              <div className="pt-2 border-t border-[var(--color-border)] flex items-center justify-between gap-4 font-semibold">
                <span className="text-[var(--color-text-primary)]">Total</span>
                <span className="text-[var(--color-text-primary)]">
                  {summary?.total_employees ?? 0}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Right: Grade Distribution Bar Chart */}
        <Card className="bg-[var(--color-bg-panel)] border-[var(--color-border)]">
          <CardHeader className="pb-3 border-b border-[var(--color-border)]/50">
            <CardTitle className="text-sm font-bold text-[var(--color-text-primary)]">
              Grade Distribution ({quarterLabel})
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-2">
            <GradeDistributionChart
              distribution={summary?.grade_distribution}
            />
          </CardContent>
        </Card>
      </div>

      {/* SECTION 3: Bottom Row - Manager-wise Status & Important Dates (Wireframe Screen 1) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left: Manager-wise Grading Status Table */}
        <Card className="bg-[var(--color-bg-panel)] border-[var(--color-border)] flex flex-col justify-between">
          <div>
            <CardHeader className="pb-3 border-b border-[var(--color-border)]/50 flex flex-row items-center justify-between">
              <CardTitle className="text-sm font-bold text-[var(--color-text-primary)]">
                Manager-wise Grading Status
              </CardTitle>
              {!isManager && pendingManagers.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    dispatchReminder({ quarterId: activeQuarter?.id })
                  }
                  disabled={isSending}
                  className="px-2.5 py-1 text-[11px] font-semibold bg-[#F26522] hover:bg-[#d95314] text-white rounded-md shadow-sm transition-colors flex items-center gap-1 focus-ring disabled:opacity-50"
                  title="Send in-portal reminder to all pending managers"
                >
                  <Send className="w-3 h-3" />
                  <span>Remind All Pending</span>
                </button>
              )}
            </CardHeader>
            <CardContent className="pt-0 p-0 overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--color-border)] bg-[var(--color-bg-app)]/50 text-[var(--color-text-secondary)]">
                    <th className="py-2.5 px-4 font-semibold">Manager</th>
                    <th className="py-2.5 px-3 font-semibold text-center">
                      Total
                    </th>
                    <th className="py-2.5 px-3 font-semibold text-center">
                      Graded
                    </th>
                    <th className="py-2.5 px-3 font-semibold text-center">
                      Pending
                    </th>
                    <th className="py-2.5 px-4 font-semibold text-center">
                      Completion %
                    </th>
                    {!isManager && (
                      <th className="py-2.5 px-3 font-semibold text-right">
                        Action
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {summary?.manager_progress &&
                  summary.manager_progress.length > 0 ? (
                    pagedManagers.map((mgr) => {
                      const isHigh = mgr.completion_percentage >= 80;
                      const isMid =
                        mgr.completion_percentage >= 40 &&
                        mgr.completion_percentage < 80;
                      const barColor = isHigh
                        ? "bg-[var(--color-status-success)]"
                        : isMid
                          ? "bg-[var(--color-status-warning)]"
                          : "bg-[var(--color-brand-orange)]";

                      const pm = pendingManagers.find(
                        (p) => p.manager_name === mgr.manager_name,
                      );
                      const canRemind = !isManager && mgr.pending > 0 && pm;

                      return (
                        <tr
                          key={mgr.manager_name}
                          className="hover:bg-[var(--color-bg-app)]/40 transition-colors"
                        >
                          <td className="py-2.5 px-4 font-medium text-[var(--color-text-primary)]">
                            {mgr.manager_name}
                          </td>
                          <td className="py-2.5 px-3 text-center text-[var(--color-text-secondary)]">
                            {mgr.total_employees}
                          </td>
                          <td className="py-2.5 px-3 text-center font-semibold text-[var(--color-status-success)]">
                            {mgr.graded}
                          </td>
                          <td className="py-2.5 px-3 text-center text-[var(--color-status-warning)]">
                            {mgr.pending}
                          </td>
                          <td className="py-2.5 px-4">
                            <div className="flex items-center gap-2 justify-center">
                              <div className="w-20 sm:w-24 bg-[var(--color-border)]/40 h-2 rounded-full overflow-hidden">
                                <div
                                  className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                                  style={{
                                    width: `${mgr.completion_percentage}%`,
                                  }}
                                />
                              </div>
                              <span className="text-[11px] font-mono font-medium text-[var(--color-text-secondary)] w-8 text-right">
                                {mgr.completion_percentage}%
                              </span>
                            </div>
                          </td>
                          {!isManager && (
                            <td className="py-2.5 px-3 text-right">
                              {canRemind ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    dispatchReminder({
                                      quarterId: activeQuarter?.id,
                                      managerId: pm.manager_id,
                                    })
                                  }
                                  disabled={isSending}
                                  className="px-2 py-0.5 text-[11px] font-semibold text-[#F26522] hover:bg-[#F26522]/10 border border-[#F26522]/30 rounded transition-colors focus-ring inline-flex items-center gap-1 disabled:opacity-50"
                                  title={`Send reminder to ${mgr.manager_name}`}
                                >
                                  <Bell className="w-3 h-3" />
                                  <span>Remind</span>
                                </button>
                              ) : (
                                <span className="text-[11px] text-[var(--color-text-muted)]">
                                  -
                                </span>
                              )}
                            </td>
                          )}
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td
                        colSpan={isManager ? 5 : 6}
                        className="py-6 px-4 text-center text-[var(--color-text-muted)]"
                      >
                        No manager grading records available.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </CardContent>
            <Pagination
              {...managerPagination}
              pageSizeOptions={[5, 10, 25]}
              hideIfSinglePage
              compact
              className="border-t border-[var(--color-border)]/50"
            />
          </div>
        </Card>

        {/* Right: Important Dates Panel */}
        <Card className="bg-[var(--color-bg-panel)] border-[var(--color-border)]">
          <CardHeader className="pb-3 border-b border-[var(--color-border)]/50 flex flex-row items-center gap-2">
            <Calendar className="w-4 h-4 text-[var(--color-brand-orange)] shrink-0" />
            <CardTitle className="text-sm font-bold text-[var(--color-text-primary)]">
              Important Dates
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-3 space-y-3">
            {summary?.quarter_windows && summary.quarter_windows.length > 0 ? (
              summary.quarter_windows.map((win) => {
                const isOpen = win.status === "Open";
                const isUpcoming = win.status === "Upcoming";

                const badgeClass = isOpen
                  ? "bg-[var(--color-status-success-bg)] text-[var(--color-status-success)] border-[var(--color-status-success)]/30"
                  : isUpcoming
                    ? "bg-[var(--color-status-info-bg)] text-[var(--color-status-info)] border-[var(--color-status-info)]/30"
                    : "bg-[var(--color-bg-app)] text-[var(--color-text-muted)] border-[var(--color-border)]";

                return (
                  <div
                    key={win.quarter_name}
                    className="p-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-app)]/30 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3">
                      <div className="p-2 rounded-md bg-[var(--color-border)]/30 text-[var(--color-text-secondary)]">
                        <Calendar className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-[var(--color-text-primary)]">
                          {win.quarter_name}
                        </p>
                        <p className="text-[11px] text-[var(--color-text-secondary)] mt-0.5">
                          {win.period_label}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`text-[11px] font-semibold px-2.5 py-0.5 rounded border ${badgeClass}`}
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
