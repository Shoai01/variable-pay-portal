import React, { useState, useMemo } from "react";
import {
  Calculator,
  RefreshCw,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Search,
  Layers,
  Scale,
  Percent,
  Calendar,
  AlertTriangle,
  Clock,
  Check,
} from "lucide-react";
import { useCalculations } from "../hooks/useCalculations.js";
import { Button } from "../../../components/ui/Button.jsx";
import { Card, CardHeader, CardTitle, CardContent } from "../../../components/ui/Card.jsx";
import { Badge } from "../../../components/ui/Badge.jsx";
import { Alert } from "../../../components/ui/Alert.jsx";
import { Modal } from "../../../components/ui/Modal.jsx";
import { Pagination } from "../../../components/data-table/Pagination.jsx";
import { useClientPagination } from "../../../lib/hooks/useClientPagination.js";
import { formatCurrency, formatPercentage, formatDate, formatDateTime } from "../../../lib/formatters.js";

export function PayoutCalculatorView() {
  const {
    quarters,
    selectedQuarterId,
    setSelectedQuarterId,
    previewData,
    savedRecords,
    isLoadingQuarters,
    isLoadingPreview,
    isCommitting,
    error,
    refetch,
    executeCalculationRun,
  } = useCalculations();

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [isCommitModalOpen, setIsCommitModalOpen] = useState(false);
  const [commitNotes, setCommitNotes] = useState("");

  const summary = previewData?.summary;
  const rawItems = previewData?.items || [];

  // Filtered items based on search and status tabs
  const filteredItems = useMemo(() => {
    return rawItems.filter((item) => {
      const matchesSearch =
        !searchQuery.trim() ||
        item.employee_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.eid.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesStatus =
        statusFilter === "ALL" ||
        item.status.toUpperCase() === statusFilter.toUpperCase();

      return matchesSearch && matchesStatus;
    });
  }, [rawItems, searchQuery, statusFilter]);

  // Standard client-side pagination matching other portal views
  const { pageItems: pagedItems, paginationProps } = useClientPagination(
    filteredItems,
    {
      initialPageSize: 10,
      resetKey: `${searchQuery}|${statusFilter}|${selectedQuarterId}`,
    },
  );

  const handleQuarterChange = (e) => {
    const qId = Number(e.target.value);
    const selectedQ = quarters.find((q) => q.id === qId);
    const today = selectedQ?.today || new Date().toISOString().split("T")[0];
    const isEnded = selectedQ && !selectedQ.is_future && selectedQ.end_date < today;
    if (!isEnded) return;
    setSelectedQuarterId(qId);
  };

  const handleConfirmCommit = async () => {
    try {
      await executeCalculationRun(commitNotes.trim() || null);
      setIsCommitModalOpen(false);
      setCommitNotes("");
    } catch {
      // Toast already handled in hook
    }
  };

  if (isLoadingQuarters && quarters.length === 0) {
    return (
      <div className="py-24 flex flex-col items-center justify-center gap-3 text-slate-500">
        <div className="w-8 h-8 border-2 border-slate-300 border-t-[#F26522] rounded-full animate-spin" />
        <span className="text-sm font-medium">Loading calculation engine...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-[var(--color-border)]">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-[var(--color-text-primary)]">
              Variable Pay Calculations
            </h1>
            {savedRecords.length > 0 && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded text-xs font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
                <Check className="w-3.5 h-3.5" />
                Committed ({savedRecords.length} records)
              </span>
            )}
          </div>
          <p className="text-xs text-[var(--color-text-secondary)] mt-1">
            Calculate and commit quarterly variable payouts based on approved policy weights, employee grades, and corporate performance.
          </p>
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Quarter Selector */}
          <div className="flex items-center gap-1.5">
            <label
              htmlFor="calc-quarter-select"
              className="text-xs font-medium text-[var(--color-text-secondary)]"
            >
              Quarter:
            </label>
            <select
              id="calc-quarter-select"
              value={selectedQuarterId || ""}
              onChange={handleQuarterChange}
              className="h-8 px-2.5 text-xs font-semibold rounded border border-[var(--color-border)] bg-[var(--color-bg-panel)] text-[var(--color-text-primary)] focus:outline-none focus:ring-1 focus:ring-[#F26522]"
            >
              {quarters.map((q) => {
                const today = q.today || new Date().toISOString().split("T")[0];
                const isEnded = !q.is_future && q.end_date < today;
                const isOngoing = !q.is_future && q.start_date <= today && q.end_date >= today;
                const isUpcoming = q.is_future || q.start_date > today;

                let label = `${q.financial_year} ${q.quarter}`;
                if (isEnded) {
                  label += ` (${q.status || "Closed"})`;
                } else if (isOngoing) {
                  label += ` (Ongoing - Ends ${formatDate(q.end_date)})`;
                } else if (isUpcoming) {
                  label += " (Upcoming - Not Started)";
                }

                return (
                  <option key={q.id} value={q.id} disabled={!isEnded}>
                    {label}
                  </option>
                );
              })}
            </select>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={refetch}
            disabled={isLoadingPreview}
            icon={RefreshCw}
            className="text-xs"
          >
            Refresh
          </Button>

          <Button
            variant="primary"
            size="sm"
            onClick={() => setIsCommitModalOpen(true)}
            disabled={isLoadingPreview || !summary || summary.total_employees === 0}
            icon={ShieldCheck}
            className="text-xs font-semibold"
          >
            Commit Payouts
          </Button>
        </div>
      </div>

      {error && (
        <Alert variant="error" title="Calculation Error">
          {error}
        </Alert>
      )}

      {/* Policy & Context Banner */}
      {summary && (
        <div className="p-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-panel)] flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-[var(--color-text-primary)]">
                Governing Policy:
              </span>
              <Badge variant="orange" size="sm">
                {summary.policy_version}
              </Badge>
              <span className="text-xs text-[var(--color-text-muted)]">
                Target Variable: <strong>{formatPercentage(summary.target_variable_percentage, 1)}</strong>
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--color-text-secondary)]">
              <span>Weights: Individual <strong>{formatPercentage(summary.individual_weight_percentage, 0)}</strong> / Company <strong>{formatPercentage(summary.company_weight_percentage, 0)}</strong></span>
              <span>Proration: <strong className="capitalize">{summary.proration_method?.replace("_", " ") || "Calendar Days"}</strong></span>
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs border-t md:border-t-0 md:border-l border-[var(--color-border)] pt-2 md:pt-0 md:pl-4">
            <div>
              <div className="text-[11px] text-[var(--color-text-muted)]">
                Company Performance:
              </div>
              <div className="font-bold text-[var(--color-text-primary)]">
                {summary.has_company_performance ? (
                  <span className="text-emerald-600 dark:text-emerald-400 font-mono text-sm">
                    {formatPercentage(summary.company_performance_percentage, 2)}
                  </span>
                ) : (
                  <span className="text-amber-600 dark:text-amber-400">
                    Not Entered (Treated as 0%)
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 4 Summary Stat Cards */}
      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Card className="p-3 bg-[var(--color-bg-panel)] border-[var(--color-border)]">
            <div className="text-[11px] font-medium text-[var(--color-text-secondary)] flex items-center justify-between">
              <span>Total Outflow</span>
              <Layers className="w-3.5 h-3.5 text-[#F26522]" />
            </div>
            <div className="text-xl font-bold text-[var(--color-text-primary)] mt-1 font-mono">
              {formatCurrency(summary.total_payout_amount)}
            </div>
            <div className="text-[10px] text-[var(--color-text-muted)] mt-0.5">
              Net quarterly variable pay
            </div>
          </Card>

          <Card className="p-3 bg-[var(--color-bg-panel)] border-[var(--color-border)]">
            <div className="text-[11px] font-medium text-[var(--color-text-secondary)] flex items-center justify-between">
              <span>Employees Calculated</span>
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
            </div>
            <div className="text-xl font-bold text-[var(--color-text-primary)] mt-1 font-mono">
              {summary.calculated_count} <span className="text-xs text-[var(--color-text-muted)] font-normal">/ {summary.total_employees}</span>
            </div>
            <div className="text-[10px] text-[var(--color-text-muted)] mt-0.5">
              Eligible with submitted grade
            </div>
          </Card>

          <Card className="p-3 bg-[var(--color-bg-panel)] border-[var(--color-border)]">
            <div className="text-[11px] font-medium text-[var(--color-text-secondary)] flex items-center justify-between">
              <span>Average Payout</span>
              <Scale className="w-3.5 h-3.5 text-blue-500" />
            </div>
            <div className="text-xl font-bold text-[var(--color-text-primary)] mt-1 font-mono">
              {formatCurrency(summary.average_payout_amount)}
            </div>
            <div className="text-[10px] text-[var(--color-text-muted)] mt-0.5">
              Per calculated employee
            </div>
          </Card>

          <Card className="p-3 bg-[var(--color-bg-panel)] border-[var(--color-border)]">
            <div className="text-[11px] font-medium text-[var(--color-text-secondary)] flex items-center justify-between">
              <span>Excluded / Pending</span>
              <AlertCircle className="w-3.5 h-3.5 text-amber-500" />
            </div>
            <div className="text-xl font-bold text-[var(--color-text-primary)] mt-1 font-mono">
              {summary.excluded_count + summary.pending_count}
            </div>
            <div className="text-[10px] text-[var(--color-text-muted)] mt-0.5">
              {summary.excluded_count} excluded, {summary.pending_count} pending
            </div>
          </Card>
        </div>
      )}

      {/* Main Table Section */}
      <Card className="bg-[var(--color-bg-panel)] border-[var(--color-border)] p-0 overflow-hidden">
        {/* Table Filters Header */}
        <div className="p-4 sm:p-5 border-b border-[var(--color-border)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          {/* Left Corner: Search Bar */}
          <div className="relative w-full sm:w-72">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]" />
            <input
              type="text"
              placeholder="Search by name or EID..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-8 pl-8 pr-3 text-xs rounded border border-[var(--color-border)] bg-[var(--color-bg-app)] text-[var(--color-text-primary)] placeholder-[var(--color-text-muted)] focus:outline-none focus:ring-1 focus:ring-[#F26522]"
            />
          </div>

          {/* Right Corner: Status Filter Dropdown */}
          <div className="flex items-center gap-2">
            <label
              htmlFor="calc-status-filter"
              className="text-xs font-medium text-[var(--color-text-secondary)] whitespace-nowrap"
            >
              Status:
            </label>
            <select
              id="calc-status-filter"
              aria-label="Filter by calculation status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-8 px-2.5 text-xs font-semibold rounded border border-[var(--color-border)] bg-[var(--color-bg-app)] text-[var(--color-text-primary)] focus:outline-none focus:ring-1 focus:ring-[#F26522] cursor-pointer"
            >
              <option value="ALL">All ({rawItems.length})</option>
              <option value="CALCULATED">Calculated ({summary?.calculated_count || 0})</option>
              <option value="EXCLUDED">Excluded ({summary?.excluded_count || 0})</option>
              <option value="PENDING">Pending ({summary?.pending_count || 0})</option>
            </select>
          </div>
        </div>

        {/* Breakdown Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[var(--color-border)] bg-[var(--color-bg-app)]/40 text-[var(--color-text-secondary)] font-semibold">
                <th className="py-2.5 px-3">Employee</th>
                <th className="py-2.5 px-3">Base CTC</th>
                <th className="py-2.5 px-3">Quarter Target</th>
                <th className="py-2.5 px-3">Grade & Multiplier</th>
                <th className="py-2.5 px-3">Company Factor</th>
                <th className="py-2.5 px-3">Combined</th>
                <th className="py-2.5 px-3">Proration</th>
                <th className="py-2.5 px-3 text-right">Calculated Payout</th>
                <th className="py-2.5 px-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border)]/50">
              {isLoadingPreview ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-500">
                    <div className="w-6 h-6 border-2 border-slate-300 border-t-[#F26522] rounded-full animate-spin mx-auto mb-2" />
                    Calculating payouts...
                  </td>
                </tr>
              ) : filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-[var(--color-text-muted)]">
                    No employee calculations found matching your criteria.
                  </td>
                </tr>
              ) : (
                pagedItems.map((item) => (
                  <tr
                    key={item.employee_id}
                    className="hover:bg-[var(--color-bg-app)]/30 transition-colors"
                  >
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-[var(--color-text-primary)]">
                        {item.employee_name}
                      </div>
                      <div className="text-[10px] text-[var(--color-text-muted)] font-mono">
                        {item.eid}
                      </div>
                    </td>

                    <td className="py-2.5 px-3 font-mono text-[var(--color-text-secondary)]">
                      {formatCurrency(item.base_salary)}
                    </td>

                    <td className="py-2.5 px-3 font-mono text-[var(--color-text-secondary)]">
                      {formatCurrency(item.eligible_amount)}
                    </td>

                    <td className="py-2.5 px-3">
                      {item.grade ? (
                        <div>
                          <span className="font-semibold text-[var(--color-text-primary)]">
                            {item.grade}
                          </span>
                          <span className="text-[10px] text-[var(--color-text-muted)] ml-1 font-mono">
                            ({item.grade_factor !== null ? formatPercentage(item.grade_factor * 100, 0) : "-"})
                          </span>
                        </div>
                      ) : (
                        <span className="text-amber-600 dark:text-amber-400 italic">
                          Pending
                        </span>
                      )}
                    </td>

                    <td className="py-2.5 px-3 font-mono text-[var(--color-text-secondary)]">
                      {item.company_factor !== null
                        ? formatPercentage(item.company_factor * 100, 1)
                        : "-"}
                    </td>

                    <td className="py-2.5 px-3 font-mono font-semibold text-[var(--color-text-primary)]">
                      {item.performance_factor !== null
                        ? formatPercentage(item.performance_factor * 100, 1)
                        : "-"}
                    </td>

                    <td className="py-2.5 px-3">
                      <div className="font-mono text-[var(--color-text-primary)]">
                        {item.proration_factor !== null
                          ? formatPercentage(item.proration_factor * 100, 1)
                          : "-"}
                      </div>
                      <div className="text-[10px] text-[var(--color-text-muted)]">
                        {item.active_days} / {item.total_quarter_days} days
                      </div>
                    </td>

                    <td className="py-2.5 px-3 text-right font-mono font-bold text-sm text-[var(--color-text-primary)]">
                      {formatCurrency(item.calculated_amount)}
                    </td>

                    <td className="py-2.5 px-3">
                      <div className="flex flex-col gap-0.5">
                        <Badge
                          variant={
                            item.status === "Calculated"
                              ? "success"
                              : item.status === "Excluded"
                              ? "error"
                              : "warning"
                          }
                          size="sm"
                        >
                          {item.status}
                        </Badge>
                        {item.reason && (
                          <span
                            className="text-[10px] text-[var(--color-text-muted)] truncate max-w-[140px]"
                            title={item.reason}
                          >
                            {item.reason}
                          </span>
                        )}
                        {item.warnings && item.warnings.length > 0 && (
                          <span
                            className="text-[10px] text-amber-600 dark:text-amber-400 flex items-center gap-1"
                            title={item.warnings.join("\n")}
                          >
                            <AlertTriangle className="w-3 h-3 shrink-0" />
                            Warning
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer matching other portal views */}
        <div className="border-t border-[var(--color-border)] px-4 py-3 bg-[var(--color-bg-app)]/20">
          <Pagination
            {...paginationProps}
            pageSizeOptions={[10, 25, 50, 100]}
            isLoading={isLoadingPreview}
          />
        </div>
      </Card>

      {/* Commit Confirmation Modal */}
      <Modal
        isOpen={isCommitModalOpen}
        onClose={() => setIsCommitModalOpen(false)}
        title="Commit Variable Pay Calculations"
        description="Write official calculation results and immutable audit snapshots into the database."
        maxWidth="max-w-lg"
      >
        <div className="space-y-4 p-1">
          <div className="p-3.5 rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
            <div>
              <strong>Audit Record Commitment:</strong> Committing will save official payout records for{" "}
              <strong>{summary?.calculated_count || 0} eligible employees</strong> totalling{" "}
              <strong>{formatCurrency(summary?.total_payout_amount)}</strong> for{" "}
              <strong>{summary?.quarter_label}</strong>. Any previous unfinalized calculations for this quarter will be updated.
            </div>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-1 border-b border-[var(--color-border)]/60">
              <span className="text-[var(--color-text-secondary)]">Quarter:</span>
              <strong className="text-[var(--color-text-primary)]">{summary?.quarter_label}</strong>
            </div>
            <div className="flex justify-between py-1 border-b border-[var(--color-border)]/60">
              <span className="text-[var(--color-text-secondary)]">Active Policy:</span>
              <strong className="text-[var(--color-text-primary)]">{summary?.policy_version}</strong>
            </div>
            <div className="flex justify-between py-1 border-b border-[var(--color-border)]/60">
              <span className="text-[var(--color-text-secondary)]">Total Payout Outflow:</span>
              <strong className="text-[var(--color-text-primary)] font-mono">{formatCurrency(summary?.total_payout_amount)}</strong>
            </div>
            <div className="flex justify-between py-1 border-b border-[var(--color-border)]/60">
              <span className="text-[var(--color-text-secondary)]">Employees Processed:</span>
              <strong className="text-[var(--color-text-primary)]">{summary?.total_employees}</strong>
            </div>
          </div>

          <div>
            <label
              htmlFor="calc-commit-notes"
              className="block text-xs font-semibold text-[var(--color-text-primary)] mb-1"
            >
              Audit Notes (Optional)
            </label>
            <input
              id="calc-commit-notes"
              type="text"
              placeholder="e.g. Q1 Final approved payroll run"
              value={commitNotes}
              onChange={(e) => setCommitNotes(e.target.value)}
              className="w-full h-9 px-3 text-xs rounded border border-[var(--color-border)] bg-[var(--color-bg-app)] text-[var(--color-text-primary)] focus:outline-none focus:ring-1 focus:ring-[#F26522]"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--color-border)]">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsCommitModalOpen(false)}
              disabled={isCommitting}
              className="text-xs"
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={handleConfirmCommit}
              isLoading={isCommitting}
              icon={ShieldCheck}
              className="text-xs font-semibold"
            >
              Confirm and Commit
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
