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
import { KpiCard } from "../../../components/ui/KpiCard.jsx";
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
import { PageHeader } from "../../../components/layout/PageHeader.jsx";
import { tableHeadRow, tableTh, tableBody, tableRow } from "../../../components/data-table/tableStyles.js";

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
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(id);
  }, []);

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
          <span className="text-2xl font-bold text-content-primary">
            0%
          </span>
          <span className="text-xs text-content-muted">
            Completed
          </span>
        </div>
      </div>
    );
  }

  const gradedRatio = graded / safeTotal;
  const pendingRatio = pending / safeTotal;
  const notPayableRatio = notPayable / safeTotal;

  // Segments sweep in once on mount (the early render draws them at zero).
  const sweep = ready ? 1 : 0;
  const gradedLength = gradedRatio * circumference * sweep;
  const pendingLength = pendingRatio * circumference * sweep;
  const notPayableLength = notPayableRatio * circumference * sweep;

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
        {gradedRatio > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="var(--color-status-success)"
            strokeWidth={strokeWidth}
            strokeDasharray={`${gradedLength} ${circumference}`}
            strokeDashoffset={gradedOffset}
            className="transition-all duration-1000 ease-out"
          />
        )}
        {pendingRatio > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="var(--color-status-warning)"
            strokeWidth={strokeWidth}
            strokeDasharray={`${pendingLength} ${circumference}`}
            strokeDashoffset={pendingOffset}
            className="transition-all duration-1000 ease-out"
          />
        )}
        {notPayableRatio > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="var(--color-status-error)"
            strokeWidth={strokeWidth}
            strokeDasharray={`${notPayableLength} ${circumference}`}
            strokeDashoffset={notPayableOffset}
            className="transition-all duration-1000 ease-out"
          />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-3xl font-extrabold tracking-tight text-content-primary">
          {completionPercentage}%
        </span>
        <span className="text-xs font-medium text-content-secondary">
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
      <div className="py-24 flex flex-col items-center justify-center gap-3 text-content-secondary">
        <div className="w-8 h-8 border-2 border-line border-t-brand rounded-full animate-spin" />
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

  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const firstName = (user?.full_name || user?.username || "").split(" ")[0];
  const todayLabel = new Date().toLocaleDateString(undefined, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  return (
    <div className="space-y-6 pb-12">
      {/* Slim title row: page name, window status and refresh */}
      <PageHeader
        title="Dashboard"
        description={`Operational status and evaluation telemetry for ${user?.full_name || user?.username} (${user?.role})`}
        status={
          activeQuarter?.is_grading_open ? (
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-xs font-semibold bg-status-success/10 text-status-success-fg border border-status-success/30">
              <span className="w-1.5 h-1.5 rounded-full bg-status-success animate-pulse" />
              {activeQuarter.financial_year} {activeQuarter.quarter} · Window Open
            </span>
          ) : activeQuarter ? (
            <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-surface-panel text-content-muted border border-line">
              {activeQuarter.financial_year} {activeQuarter.quarter} ·{" "}
              {{
                Scheduled: "Window Scheduled",
                Closed: "Window Closed",
              }[activeQuarter.window_status] || "Window Not Opened"}
            </span>
          ) : (
            <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-surface-panel text-content-muted border border-line">
              No Quarter Configured
            </span>
          )
        }
      >
        <Button
          variant="outline"
          size="sm"
          onClick={fetchSummary}
          icon={RefreshCw}
          className="text-xs font-medium border-line hover:bg-surface-panel text-content-secondary shrink-0"
        >
          Refresh
        </Button>
      </PageHeader>

      {/* Welcome row */}
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-content-primary">
            {greeting}
            {firstName ? `, ${firstName}` : ""}
          </h2>
          <p className="mt-0.5 text-sm text-content-muted">
            Here&apos;s where {quarterLabel} grading stands today.
          </p>
        </div>
        <p className="text-xs font-medium text-content-muted">{todayLabel}</p>
      </div>

      {/* Active 20-Day Grading Window In-Portal Banner */}
      <GradingReminderBanner alerts={alerts} onNavigate={onNavigate} />

      {/* No Active Quarter Alert banner if not configured */}
      {!activeQuarter && (
        <div className="p-4 rounded-lg border border-line bg-surface-panel text-sm flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-status-warning-fg shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-xs text-content-primary">
              No Financial Quarter Configured
            </p>
            <p className="text-xs text-content-secondary mt-0.5">
              No financial quarters exist yet. They are created automatically; if this persists, contact support.
            </p>
          </div>
        </div>
      )}

      {/* SECTION 1: Top 4 Metric Cards (Wireframe Screen 1) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label={isManager ? "Assigned Team" : "Total Employees"}
          tone="info"
          icon={Users}
          value={summary?.total_employees ?? 0}
          caption="Active in company directory"
          footer={
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() =>
                  onNavigate && onNavigate(isManager ? "grading" : "employees")
                }
                className="group/link text-xs font-semibold text-status-info-fg hover:underline inline-flex items-center gap-1 focus-ring rounded"
              >
                <span>{isManager ? "View Team" : "View Details"}</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover/link:translate-x-0.5" />
              </button>
              <span className="inline-flex items-center gap-1.5 text-xs text-content-muted">
                <span className="h-1.5 w-1.5 rounded-full bg-status-success animate-pulse" />
                Live
              </span>
            </div>
          }
        />

        <KpiCard
          label="Graded"
          tone="success"
          icon={CheckCircle2}
          value={summary?.graded_count ?? 0}
          caption="Finalized manager submissions"
          footer={
            <div className="flex items-center">
              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold bg-status-success/10 text-status-success-fg border border-status-success/30">
                {summary?.completion_percentage ?? 0}% Completed
              </span>
            </div>
          }
        />

        <KpiCard
          label="Pending"
          tone="warning"
          icon={Clock}
          value={summary?.pending_grade_count ?? 0}
          caption="Awaiting manager input"
          footer={
            <div className="flex items-center">
              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold bg-status-warning/10 text-status-warning-fg border border-status-warning/30">
                {summary?.pending_percentage ?? 0}% Pending
              </span>
            </div>
          }
        />

        <KpiCard
          label="Days Left"
          tone="brand"
          icon={Calendar}
          value={
            activeQuarter?.days_remaining !== null &&
            activeQuarter?.days_remaining !== undefined
              ? activeQuarter.days_remaining
              : "-"
          }
          caption="Evaluation window remaining"
          footer={
            <>
              <p className="text-xs text-content-muted truncate">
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
                  className="mt-1.5 text-xs font-semibold text-brand-fg hover:underline focus-ring rounded"
                >
                  Manage grading windows
                </button>
              )}
            </>
          }
        />
      </div>

      {/* SECTION 2: Middle Charts Row (Wireframe Screen 1) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left: Grading Progress Donut Chart */}
        <Card hoverable="soft" className="bg-surface-panel border-line p-5">
          <CardHeader className="p-0 pb-4 border-b border-line/60">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base font-bold text-content-primary">
                Grading Progress ({quarterLabel})
              </CardTitle>
              <Award className="w-4 h-4 text-brand-fg" />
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
              <div className="flex items-center justify-between p-2.5 rounded-md bg-surface-sunken/60 border border-line hover:border-line-strong hover:bg-surface-sunken transition-colors gap-4">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-status-success shrink-0" />
                  <span className="text-content-secondary font-medium">
                    Graded
                  </span>
                </div>
                <span className="font-bold text-content-primary">
                  {summary?.graded_count ?? 0}
                </span>
              </div>

              <div className="flex items-center justify-between p-2.5 rounded-md bg-surface-sunken/60 border border-line hover:border-line-strong hover:bg-surface-sunken transition-colors gap-4">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-status-warning shrink-0" />
                  <span className="text-content-secondary font-medium">
                    Pending
                  </span>
                </div>
                <span className="font-bold text-content-primary">
                  {summary?.pending_grade_count ?? 0}
                </span>
              </div>

              <div className="flex items-center justify-between p-2.5 rounded-md bg-surface-sunken/60 border border-line hover:border-line-strong hover:bg-surface-sunken transition-colors gap-4">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-status-error shrink-0" />
                  <span className="text-content-secondary font-medium">
                    Not Payable
                  </span>
                </div>
                <span className="font-bold text-content-primary">
                  {summary?.not_payable_count ?? 0}
                </span>
              </div>

              <div className="pt-2 border-t border-line flex items-center justify-between px-1 font-semibold">
                <span className="text-xs text-content-primary">Total Evaluated</span>
                <span className="text-xs text-content-primary font-bold">
                  {summary?.total_employees ?? 0}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Right: Grade Distribution Bar Chart */}
        <Card hoverable="soft" className="bg-surface-panel border-line p-5">
          <CardHeader className="p-0 pb-4 border-b border-line/60">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base font-bold text-content-primary">
                Grade Distribution ({quarterLabel})
              </CardTitle>
              <span className="text-xs text-content-muted">Bell curve rating</span>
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
        <Card hoverable="soft" className="bg-surface-panel border-line flex flex-col justify-between overflow-hidden p-0">
          <div>
            <div className="p-4 sm:p-5 border-b border-line/60 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base font-bold text-content-primary">
                  Manager-wise Grading Status
                </CardTitle>
                <p className="text-xs text-content-secondary mt-0.5">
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
                        ? "bg-status-success/10 text-status-success-fg border border-status-success/30 hover:bg-status-success/20"
                        : "bg-brand hover:bg-brand-hover text-white"
                    }`}
                    title={
                      allReminded
                        ? "All pending managers have already been sent a reminder for this quarter. Click to re-send to all."
                        : "Remind all managers with pending grades"
                    }
                  >
                    {isSendingAll ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        <span>Sending Reminders...</span>
                      </>
                    ) : allReminded ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 text-status-success-fg" />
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
                  <tr className={tableHeadRow}>
                    <th className={`${tableTh}`}>Manager</th>
                    <th className={`${tableTh} text-center`}>
                      Total
                    </th>
                    <th className={`${tableTh} text-center`}>
                      Graded
                    </th>
                    <th className={`${tableTh} text-center`}>
                      Pending
                    </th>
                    <th className={`${tableTh} text-center`}>
                      Completion %
                    </th>
                    {!isManager && (
                      <th className={`${tableTh} text-right`}>
                        Action
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className={tableBody}>
                  {summary?.manager_progress &&
                  summary.manager_progress.length > 0 ? (
                    pagedManagers.map((mgr) => {
                      const isHigh = mgr.completion_percentage >= 80;
                      const isMid =
                        mgr.completion_percentage >= 40 &&
                        mgr.completion_percentage < 80;
                      const barColor = isHigh
                        ? "bg-gradient-to-r from-status-success to-status-success/60"
                        : isMid
                          ? "bg-gradient-to-r from-status-warning to-status-warning/60"
                          : "bg-gradient-to-r from-brand to-brand/60";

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
                          className={`${tableRow} cursor-pointer`}
                          title={`Click to inspect ${mgr.manager_name}'s direct report grading`}
                        >
                          <td className="py-3.5 px-4 font-medium text-content-primary">
                            <div className="flex items-center gap-2 max-w-[150px] min-w-0">
                              <span className="w-7 h-7 rounded-full bg-gradient-to-br from-brand/30 to-brand/10 ring-1 ring-brand/25 text-brand-fg font-bold text-xs flex items-center justify-center shrink-0">
                                {getInitials(mgr.manager_name)}
                              </span>
                              <span className="truncate" title={mgr.manager_name}>{mgr.manager_name}</span>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-center text-content-secondary">
                            {mgr.total_employees}
                          </td>
                          <td className="py-3.5 px-4 text-center font-semibold text-status-success-fg">
                            {mgr.graded}
                          </td>
                          <td className="py-3.5 px-4 text-center text-status-warning-fg">
                            {mgr.pending}
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-1.5 justify-center">
                              <div className="w-14 sm:w-20 bg-line h-2 rounded-full overflow-hidden shrink-0">
                                <div
                                   className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                                  style={{
                                    width: `${mgr.completion_percentage}%`,
                                  }}
                                />
                              </div>
                              <span className="text-xs font-mono font-medium text-content-secondary w-7 text-right">
                                {mgr.completion_percentage}%
                              </span>
                            </div>
                          </td>
                          {!isManager && (
                            <td className="py-3.5 px-4 text-right">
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
                                    className={`px-2 py-0.5 text-xs font-semibold rounded transition-colors focus-ring inline-flex items-center gap-1 disabled:opacity-50 ${
                                      wasReminded
                                        ? "text-status-success-fg bg-status-success/10 hover:bg-status-success/20 border border-status-success/30"
                                        : "text-brand-fg hover:bg-brand/10 border border-brand/30"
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
                                        <Check className="w-3 h-3 text-status-success-fg" />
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
                                  className="px-2 py-0.5 text-xs font-medium text-content-secondary hover:text-content-primary hover:bg-surface-panel border border-line rounded transition-colors focus-ring inline-flex items-center gap-1"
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
                        className="py-8 px-4 text-center text-xs text-content-muted"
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
              className="border-t border-line/50 p-2"
            />
          </div>
        </Card>

        {/* Right: Important Dates Panel */}
        <Card hoverable="soft" className="bg-surface-panel border-line p-4 sm:p-5">
          <CardHeader className="p-0 pb-3 border-b border-line/60 flex flex-row items-center gap-2">
            <Calendar className="w-4 h-4 text-brand-fg shrink-0" />
            <CardTitle className="text-base font-bold text-content-primary">
              Important Dates
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0 pt-3 space-y-3">
            {summary?.quarter_windows && summary.quarter_windows.length > 0 ? (
              summary.quarter_windows.map((win) => {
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
                        className={`p-2 rounded-lg ${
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
                      className={`text-xs font-semibold px-2.5 py-0.5 rounded border ${badgeClass}`}
                    >
                      {win.status}
                    </span>
                  </div>
                );
              })
            ) : (
              <div className="py-8 text-center text-xs text-content-muted">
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
