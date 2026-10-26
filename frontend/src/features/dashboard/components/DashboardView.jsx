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
  Check,
  Send,
  X,
  Award,
  Eye,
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
import { UserListView } from "../../users/components/UserListView.jsx";
import { formatDate, formatDateTime } from "../../../lib/formatters.js";
import { useDashboard } from "../hooks/useDashboard.js";
import { useNotifications } from "../../notifications/hooks/useNotifications.js";
import { GradingReminderBanner } from "./GradingReminderBanner.jsx";
import { GradeDistributionChart } from "./GradeDistributionChart.jsx";
import { ManagerDashboardView } from "./ManagerDashboardView.jsx";
import { ManagerDrillDownModal } from "./ManagerDrillDownModal.jsx";

function formatDisplayDate(dateStr) {
  return formatDate(dateStr, "N/A");
}

function getInitials(name) {
  if (!name) return "??";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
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
      className="relative w-40 h-40 flex items-center justify-center shrink-0"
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
            className="transition-all duration-500 ease-out"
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
            className="transition-all duration-500 ease-out"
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
            className="transition-all duration-500 ease-out"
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

function OrgDashboardView({ onNavigate }) {
  const { user } = useAuth();
  const { summary, isLoading, error, refetch: fetchSummary } = useDashboard();
  const {
    alerts,
    pendingManagers,
    dispatchReminder,
    isSending,
    sendingTarget,
    recentlyRemindedIds,
  } = useNotifications();

  const { pageItems: pagedManagers, paginationProps: managerPagination } =
    useClientPagination(summary?.manager_progress || [], {
      initialPageSize: 10,
    });

  const [selectedDrillDownManager, setSelectedDrillDownManager] = useState(null);

  if (isLoading) {
    return (
      <div className="py-24 flex flex-col items-center justify-center gap-3 text-[var(--color-text-secondary)]">
        <div className="w-8 h-8 border-2 border-[var(--color-border)] border-t-[var(--color-brand-orange)] rounded-full animate-spin" />
        <span className="text-sm font-medium">
          Loading operational metrics...
        </span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="py-12 max-w-xl mx-auto space-y-4">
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
  const canManageWindows = user?.role === "Payroll";
  const quarterLabel = activeQuarter
    ? `${activeQuarter.financial_year} ${activeQuarter.quarter}`
    : "Current Quarter";

  return (
    <div className="space-y-6 pb-12">
      {/* Top Header Row / Operational Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-[var(--color-border)]">
        <div>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl font-bold tracking-tight text-[var(--color-text-primary)]">
              Dashboard
            </h1>
            {activeQuarter?.is_grading_open ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded text-xs font-semibold bg-[var(--color-status-success-bg)] text-[var(--color-status-success)] border border-[var(--color-status-success)]/30">
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--color-status-success)] animate-pulse" />
                {activeQuarter.financial_year} {activeQuarter.quarter} · Window Open
              </span>
            ) : activeQuarter ? (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded text-xs font-medium bg-[var(--color-bg-panel)] text-[var(--color-text-muted)] border border-[var(--color-border)]">
                {activeQuarter.financial_year} {activeQuarter.quarter} ·{" "}
                {{
                  Scheduled: "Window Scheduled",
                  Closed: "Window Closed",
                }[activeQuarter.window_status] || "Window Not Opened"}
              </span>
            ) : (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded text-xs font-medium bg-[var(--color-bg-panel)] text-[var(--color-text-muted)] border border-[var(--color-border)]">
                No Quarter Configured
              </span>
            )}
          </div>
          <p className="text-xs text-[var(--color-text-secondary)] mt-1">
            Operational status and evaluation telemetry for{" "}
            <strong className="text-[var(--color-text-primary)]">
              {user?.full_name || user?.username}
            </strong>{" "}
            ({user?.role})
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={fetchSummary}
            icon={RefreshCw}
            className="text-xs font-medium border-[var(--color-border)] hover:bg-[var(--color-bg-panel)] text-[var(--color-text-secondary)]"
          >
            Refresh
          </Button>
        </div>
      </div>

      {/* Active 20-Day Grading Window In-Portal Banner */}
      <GradingReminderBanner alerts={alerts} onNavigate={onNavigate} />

      {/* No Active Quarter Alert banner if not configured */}
      {!activeQuarter && (
        <div className="p-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-panel)] text-sm flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-[var(--color-status-warning)] shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-xs text-[var(--color-text-primary)]">
              No Financial Quarter Configured
            </p>
            <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">
              No financial quarters exist yet. They are created automatically; if this persists, contact support.
            </p>
          </div>
        </div>
      )}

      {/* SECTION 1: Top 4 Metric Cards (Wireframe Screen 1) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Total Employees */}
        <Card className="bg-[var(--color-bg-panel)] border-[var(--color-border)] hover:border-[var(--color-border)]/80 transition-all p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-secondary)]">
                {isManager ? "Assigned Team" : "Total Employees"}
              </span>
              <div className="p-2 rounded-md bg-[var(--color-status-info-bg)] text-[var(--color-status-info)]">
                <Users className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-3">
              <div className="text-3xl font-extrabold tracking-tight text-[var(--color-text-primary)]">
                {summary?.total_employees ?? 0}
              </div>
              <div className="text-xs text-[var(--color-text-muted)] mt-1">
                Active in company directory
              </div>
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-[var(--color-border)]/50 flex items-center justify-between">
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
            <span className="text-[11px] text-[var(--color-text-muted)]">Live</span>
          </div>
        </Card>

        {/* Card 2: Graded */}
        <Card className="bg-[var(--color-bg-panel)] border-[var(--color-border)] hover:border-[var(--color-border)]/80 transition-all p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-secondary)]">
                Graded
              </span>
              <div className="p-2 rounded-md bg-[var(--color-status-success-bg)] text-[var(--color-status-success)]">
                <CheckCircle2 className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-3">
              <div className="text-3xl font-extrabold tracking-tight text-[var(--color-text-primary)]">
                {summary?.graded_count ?? 0}
              </div>
              <div className="text-xs text-[var(--color-text-muted)] mt-1">
                Finalized manager submissions
              </div>
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-[var(--color-border)]/50 flex items-center justify-between">
            <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-[var(--color-status-success-bg)] text-[var(--color-status-success)] border border-[var(--color-status-success)]/30">
              {summary?.completion_percentage ?? 0}% Completed
            </span>
            <div className="w-16 bg-[var(--color-border)]/40 h-1.5 rounded-full overflow-hidden">
              <div
                className="bg-[var(--color-status-success)] h-full"
                style={{ width: `${summary?.completion_percentage ?? 0}%` }}
              />
            </div>
          </div>
        </Card>

        {/* Card 3: Pending */}
        <Card className="bg-[var(--color-bg-panel)] border-[var(--color-border)] hover:border-[var(--color-border)]/80 transition-all p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-secondary)]">
                Pending
              </span>
              <div className="p-2 rounded-md bg-[var(--color-status-warning-bg)] text-[var(--color-status-warning)]">
                <Clock className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-3">
              <div className="text-3xl font-extrabold tracking-tight text-[var(--color-text-primary)]">
                {summary?.pending_grade_count ?? 0}
              </div>
              <div className="text-xs text-[var(--color-text-muted)] mt-1">
                Awaiting manager input
              </div>
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-[var(--color-border)]/50 flex items-center justify-between">
            <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-[var(--color-status-warning-bg)] text-[var(--color-status-warning)] border border-[var(--color-status-warning)]/30">
              {summary?.pending_percentage ?? 0}% Pending
            </span>
            <div className="w-16 bg-[var(--color-border)]/40 h-1.5 rounded-full overflow-hidden">
              <div
                className="bg-[var(--color-status-warning)] h-full"
                style={{ width: `${summary?.pending_percentage ?? 0}%` }}
              />
            </div>
          </div>
        </Card>

        {/* Card 4: Days Left */}
        <Card className="bg-[var(--color-bg-panel)] border-[var(--color-border)] hover:border-[var(--color-border)]/80 transition-all p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-secondary)]">
                Days Left
              </span>
              <div className="p-2 rounded-md bg-[var(--color-brand-orange-tint)] text-[var(--color-brand-orange)]">
                <Calendar className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-3">
              <div className="text-3xl font-extrabold tracking-tight text-[var(--color-text-primary)]">
                {activeQuarter?.days_remaining !== null &&
                activeQuarter?.days_remaining !== undefined
                  ? activeQuarter.days_remaining
                  : "-"}
              </div>
              <div className="text-xs text-[var(--color-text-muted)] mt-1">
                Evaluation window remaining
              </div>
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-[var(--color-border)]/50">
            <p className="text-[11px] text-[var(--color-text-muted)] truncate">
              {activeQuarter?.is_grading_open
                ? `Grading closes on ${formatDisplayDate(activeQuarter.grading_end_date)}`
                : activeQuarter?.window_status === "Scheduled"
                  ? `Grading opens on ${formatDisplayDate(activeQuarter.grading_start_date)}`
                  : "No open grading window"}
            </p>
            {canManageWindows && (
              <button
                type="button"
                onClick={() => onNavigate && onNavigate("grading-windows")}
                className="mt-1.5 text-[11px] font-semibold text-[var(--color-brand-orange)] hover:underline focus-ring rounded"
              >
                Manage grading windows
              </button>
            )}
          </div>
        </Card>
      </div>

      {/* SECTION 2: Middle Charts Row (Wireframe Screen 1) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left: Grading Progress Donut Chart */}
        <Card className="bg-[var(--color-bg-panel)] border-[var(--color-border)] p-5">
          <CardHeader className="p-0 pb-4 border-b border-[var(--color-border)]/60">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base font-bold text-[var(--color-text-primary)]">
                Grading Progress ({quarterLabel})
              </CardTitle>
              <Award className="w-4 h-4 text-[var(--color-brand-orange)]" />
            </div>
          </CardHeader>
          <CardContent className="p-0 pt-5 flex flex-col sm:flex-row items-center justify-around gap-6">
            <DonutProgressChart
              graded={summary?.graded_count ?? 0}
              pending={summary?.pending_grade_count ?? 0}
              notPayable={summary?.not_payable_count ?? 0}
              total={summary?.total_employees ?? 0}
              completionPercentage={summary?.completion_percentage ?? 0}
            />

            {/* Legend Breakdown Cards */}
            <div className="w-full sm:w-auto space-y-2.5 text-xs min-w-[160px]">
              <div className="flex items-center justify-between p-2 rounded bg-[var(--color-bg-app)]/50 border border-[var(--color-border)]/40 gap-4">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[var(--color-status-success)] shrink-0" />
                  <span className="text-[var(--color-text-secondary)] font-medium">
                    Graded
                  </span>
                </div>
                <span className="font-bold text-[var(--color-text-primary)]">
                  {summary?.graded_count ?? 0}
                </span>
              </div>

              <div className="flex items-center justify-between p-2 rounded bg-[var(--color-bg-app)]/50 border border-[var(--color-border)]/40 gap-4">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[var(--color-status-warning)] shrink-0" />
                  <span className="text-[var(--color-text-secondary)] font-medium">
                    Pending
                  </span>
                </div>
                <span className="font-bold text-[var(--color-text-primary)]">
                  {summary?.pending_grade_count ?? 0}
                </span>
              </div>

              <div className="flex items-center justify-between p-2 rounded bg-[var(--color-bg-app)]/50 border border-[var(--color-border)]/40 gap-4">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[var(--color-status-error)] shrink-0" />
                  <span className="text-[var(--color-text-secondary)] font-medium">
                    Not Payable
                  </span>
                </div>
                <span className="font-bold text-[var(--color-text-primary)]">
                  {summary?.not_payable_count ?? 0}
                </span>
              </div>

              <div className="pt-2 border-t border-[var(--color-border)] flex items-center justify-between px-1 font-semibold">
                <span className="text-xs text-[var(--color-text-primary)]">Total Evaluated</span>
                <span className="text-xs text-[var(--color-text-primary)] font-bold">
                  {summary?.total_employees ?? 0}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Right: Grade Distribution Bar Chart */}
        <Card className="bg-[var(--color-bg-panel)] border-[var(--color-border)] p-5">
          <CardHeader className="p-0 pb-4 border-b border-[var(--color-border)]/60">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base font-bold text-[var(--color-text-primary)]">
                Grade Distribution ({quarterLabel})
              </CardTitle>
              <span className="text-xs text-[var(--color-text-muted)]">Bell curve rating</span>
            </div>
          </CardHeader>
          <CardContent className="p-0 pt-4">
            <GradeDistributionChart
              distribution={summary?.grade_distribution}
            />
          </CardContent>
        </Card>
      </div>

      {/* SECTION 3: Bottom Row - Manager-wise Status & Important Dates (Wireframe Screen 1) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left: Manager-wise Grading Status Table */}
        <Card className="bg-[var(--color-bg-panel)] border-[var(--color-border)] flex flex-col justify-between overflow-hidden p-0">
          <div>
            <div className="p-4 sm:p-5 border-b border-[var(--color-border)]/60 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base font-bold text-[var(--color-text-primary)]">
                  Manager-wise Grading Status
                </CardTitle>
                <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">
                  Submission rates across department managers
                </p>
              </div>

              {!isManager && pendingManagers.length > 0 && (() => {
                const allReminded = pendingManagers.every(
                  (p) =>
                    p.last_reminded_at ||
                    (p.manager_id && recentlyRemindedIds?.has(p.manager_id)),
                );
                const isSendingAll = isSending && sendingTarget === "all";

                return (
                  <button
                    type="button"
                    onClick={() =>
                      dispatchReminder({ quarterId: activeQuarter?.id })
                    }
                    disabled={isSending}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md shadow-sm transition-colors flex items-center gap-1.5 focus-ring disabled:opacity-50 ${
                      allReminded
                        ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/20"
                        : "bg-[#F26522] hover:bg-[#d95314] text-white"
                    }`}
                    title={
                      allReminded
                        ? "All pending managers have already been sent a reminder for this quarter. Click to re-send to all."
                        : "Send in-portal reminder to all pending managers"
                    }
                  >
                    {isSendingAll ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        <span>Sending Reminders...</span>
                      </>
                    ) : allReminded ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        <span>All Reminded</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-3.5 h-3.5" />
                        <span>Remind All Pending</span>
                      </>
                    )}
                  </button>
                );
              })()}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--color-border)] bg-[var(--color-bg-app)]/50 text-[var(--color-text-secondary)]">
                    <th className="py-2.5 px-3 font-semibold">Manager</th>
                    <th className="py-2.5 px-2 font-semibold text-center">
                      Total
                    </th>
                    <th className="py-2.5 px-2 font-semibold text-center">
                      Graded
                    </th>
                    <th className="py-2.5 px-2 font-semibold text-center">
                      Pending
                    </th>
                    <th className="py-2.5 px-2 font-semibold text-center">
                      Completion %
                    </th>
                    {!isManager && (
                      <th className="py-2.5 px-2 font-semibold text-right">
                        Action
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]/50">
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

                      const pm = pendingManagers.find((p) =>
                        mgr.manager_id != null
                          ? p.manager_id === mgr.manager_id
                          : p.manager_name === mgr.manager_name,
                      );
                      const canRemind = !isManager && mgr.pending > 0 && pm;
                      const lastRemindedAt = pm?.last_reminded_at || mgr.last_reminded_at;
                      const wasReminded = Boolean(
                        lastRemindedAt ||
                          (pm?.manager_id && recentlyRemindedIds?.has(pm.manager_id)) ||
                          (mgr.manager_id && recentlyRemindedIds?.has(mgr.manager_id)),
                      );
                      const isCurrentManagerSending =
                        isSending && (sendingTarget === pm?.manager_id || sendingTarget === "all");

                      return (
                        <tr
                          key={mgr.manager_id ?? mgr.manager_name}
                          onClick={() => setSelectedDrillDownManager(mgr)}
                          className="hover:bg-[var(--color-bg-app)]/50 transition-colors cursor-pointer"
                          title={`Click to inspect ${mgr.manager_name}'s direct report grading`}
                        >
                          <td className="py-2 px-3 font-medium text-[var(--color-text-primary)]">
                            <div className="flex items-center gap-2 max-w-[150px] min-w-0">
                              <span className="w-5 h-5 rounded bg-[var(--color-brand-orange)]/15 text-[var(--color-brand-orange)] font-bold text-[9px] flex items-center justify-center shrink-0">
                                {getInitials(mgr.manager_name)}
                              </span>
                              <span className="truncate" title={mgr.manager_name}>{mgr.manager_name}</span>
                            </div>
                          </td>
                          <td className="py-2 px-2 text-center text-[var(--color-text-secondary)]">
                            {mgr.total_employees}
                          </td>
                          <td className="py-2 px-2 text-center font-semibold text-[var(--color-status-success)]">
                            {mgr.graded}
                          </td>
                          <td className="py-2 px-2 text-center text-[var(--color-status-warning)]">
                            {mgr.pending}
                          </td>
                          <td className="py-2 px-2">
                            <div className="flex items-center gap-1.5 justify-center">
                              <div className="w-14 sm:w-20 bg-[var(--color-border)]/40 h-2 rounded-full overflow-hidden shrink-0">
                                <div
                                   className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                                  style={{
                                    width: `${mgr.completion_percentage}%`,
                                  }}
                                />
                              </div>
                              <span className="text-[11px] font-mono font-medium text-[var(--color-text-secondary)] w-7 text-right">
                                {mgr.completion_percentage}%
                              </span>
                            </div>
                          </td>
                          {!isManager && (
                            <td className="py-2 px-2 text-right">
                              <div
                                className="flex items-center justify-end gap-1.5"
                                onClick={(e) => e.stopPropagation()}
                              >
                                {canRemind && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      dispatchReminder({
                                        quarterId: activeQuarter?.id,
                                        managerId: pm.manager_id,
                                      })
                                    }
                                    disabled={isSending}
                                    className={`px-2 py-0.5 text-[11px] font-semibold rounded transition-colors focus-ring inline-flex items-center gap-1 disabled:opacity-50 ${
                                      wasReminded
                                        ? "text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30"
                                        : "text-[#F26522] hover:bg-[#F26522]/10 border border-[#F26522]/30"
                                    }`}
                                    title={
                                      isCurrentManagerSending
                                        ? "Sending reminder..."
                                        : wasReminded
                                          ? lastRemindedAt
                                            ? `Reminder sent ${formatDateTime(lastRemindedAt)}. Click to re-send if urgent.`
                                            : "Reminder sent recently in this session. Click to re-send if urgent."
                                          : `Send reminder to ${mgr.manager_name}`
                                    }
                                  >
                                    {isCurrentManagerSending ? (
                                      <>
                                        <RefreshCw className="w-3 h-3 animate-spin" />
                                        <span>Sending...</span>
                                      </>
                                    ) : wasReminded ? (
                                      <>
                                        <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                                        <span>Reminded</span>
                                      </>
                                    ) : (
                                      <>
                                        <Bell className="w-3 h-3" />
                                        <span>Remind</span>
                                      </>
                                    )}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setSelectedDrillDownManager(mgr)}
                                  className="px-2 py-0.5 text-[11px] font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-panel)] border border-[var(--color-border)] rounded transition-colors focus-ring inline-flex items-center gap-1"
                                  title={`Inspect ${mgr.manager_name}'s direct reports`}
                                >
                                  <Eye className="w-3 h-3" />
                                  <span>Inspect</span>
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td
                        colSpan={isManager ? 5 : 6}
                        className="py-8 px-4 text-center text-xs text-[var(--color-text-muted)]"
                      >
                        No manager grading records available.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <Pagination
              {...managerPagination}
              pageSizeOptions={[5, 10, 25]}
              hideIfSinglePage
              compact
              className="border-t border-[var(--color-border)]/50 p-2"
            />
          </div>
        </Card>

        {/* Right: Important Dates Panel */}
        <Card className="bg-[var(--color-bg-panel)] border-[var(--color-border)] p-4 sm:p-5">
          <CardHeader className="p-0 pb-3 border-b border-[var(--color-border)]/60 flex flex-row items-center gap-2">
            <Calendar className="w-4 h-4 text-[var(--color-brand-orange)] shrink-0" />
            <CardTitle className="text-base font-bold text-[var(--color-text-primary)]">
              Important Dates
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0 pt-3 space-y-3">
            {summary?.quarter_windows && summary.quarter_windows.length > 0 ? (
              summary.quarter_windows.map((win) => {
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
                      className={`text-[11px] font-semibold px-2.5 py-0.5 rounded border ${badgeClass}`}
                    >
                      {win.status}
                    </span>
                  </div>
                );
              })
            ) : (
              <div className="py-8 text-center text-xs text-[var(--color-text-muted)]">
                No quarter schedules available.
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Manager Direct Report Drill-Down Modal */}
      <ManagerDrillDownModal
        isOpen={Boolean(selectedDrillDownManager)}
        onClose={() => setSelectedDrillDownManager(null)}
        manager={selectedDrillDownManager}
        quarterId={activeQuarter?.id}
        onRemind={dispatchReminder}
        onNavigate={onNavigate}
        isReminding={isSending}
        pendingManagerInfo={pendingManagers.find((p) =>
          selectedDrillDownManager?.manager_id != null
            ? p.manager_id === selectedDrillDownManager.manager_id
            : p.manager_name === selectedDrillDownManager?.manager_name,
        )}
        wasRecentlyReminded={Boolean(
          selectedDrillDownManager?.manager_id &&
            recentlyRemindedIds?.has(selectedDrillDownManager.manager_id),
        )}
      />
    </div>
  );
}

/**
 * Role-aware entry point: managers get their own team dashboard, Payroll gets the
 * organisation-wide view, and Admin lands on user management.
 */
export function DashboardView({ onNavigate }) {
  const { user } = useAuth();
  if (user?.role === "Manager") {
    return <ManagerDashboardView onNavigate={onNavigate} />;
  }
  if (user?.role === "Admin") {
    // Admin only manages login accounts; there is no grading dashboard for it.
    return <UserListView />;
  }
  return <OrgDashboardView onNavigate={onNavigate} />;
}
