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
import { PageHeader } from "../../../components/layout/PageHeader.jsx";
import { tableHeadRow, tableTh, tableBody, tableRow } from "../../../components/data-table/tableStyles.js";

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
      <div className="py-24 flex flex-col items-center justify-center gap-3 text-content-muted">
        <div className="w-8 h-8 border-2 border-line-strong border-t-brand rounded-full animate-spin" />
        <span className="text-sm font-medium">Loading calculation engine...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12">
      {/* Page Header */}
      <PageHeader
        title="Variable Pay Calculations"
        description="Calculate and commit quarterly variable payouts based on approved policy weights, employee grades, and corporate performance."
        status={
          savedRecords.length > 0 && (
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-xs font-semibold bg-status-success/15 text-status-success-fg border border-status-success/40">
              <Check className="w-3 h-3" />
              Committed ({savedRecords.length} records)
            </span>
          )
        }
      >
        {/* Quarter Selector */}
        <div className="flex items-center gap-1.5">
          <label
            htmlFor="calc-quarter-select"
            className="text-xs font-medium text-content-secondary"
          >
            Quarter:
          </label>
          <select
            id="calc-quarter-select"
            value={selectedQuarterId || ""}
            onChange={handleQuarterChange}
            className="h-8 px-2.5 text-xs font-semibold rounded border border-line bg-surface-panel text-content-primary focus:outline-none focus:ring-1 focus:ring-brand"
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
      </PageHeader>

      {error && (
        <Alert variant="error" title="Calculation Error">
          {error}
        </Alert>
      )}

      {/* Policy & Context Banner */}
      {summary && (
        <div className="p-4 rounded-lg border border-line bg-surface-panel flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-content-primary">
                Governing Policy:
              </span>
              <Badge variant="orange" size="sm">
                {summary.policy_version}
              </Badge>
              <span className="text-xs text-content-muted">
                Target Variable: <strong>{formatPercentage(summary.target_variable_percentage, 1)}</strong>
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-content-secondary">
              <span>Weights: Individual <strong>{formatPercentage(summary.individual_weight_percentage, 0)}</strong> / Company <strong>{formatPercentage(summary.company_weight_percentage, 0)}</strong></span>
              <span>Proration: <strong className="capitalize">{summary.proration_method?.replace("_", " ") || "Calendar Days"}</strong></span>
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs border-t md:border-t-0 md:border-l border-line pt-2 md:pt-0 md:pl-4">
            <div>
              <div className="text-xs text-content-muted">
                Company Performance:
              </div>
              <div className="font-bold text-content-primary">
                {summary.has_company_performance ? (
                  <span className="text-status-success-fg font-mono text-sm">
                    {formatPercentage(summary.company_performance_percentage, 2)}
                  </span>
                ) : (
                  <span className="text-status-warning-fg">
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
          <Card className="p-3 bg-surface-panel border-line">
            <div className="text-xs font-medium text-content-secondary flex items-center justify-between">
              <span>Total Outflow</span>
              <Layers className="w-3.5 h-3.5 text-brand-fg" />
            </div>
            <div className="text-xl font-bold text-content-primary mt-1 font-mono">
              {formatCurrency(summary.total_payout_amount)}
            </div>
            <div className="text-xs text-content-muted mt-0.5">
              Net quarterly variable pay
            </div>
          </Card>

          <Card className="p-3 bg-surface-panel border-line">
            <div className="text-xs font-medium text-content-secondary flex items-center justify-between">
              <span>Employees Calculated</span>
              <CheckCircle2 className="w-3.5 h-3.5 text-status-success-fg" />
            </div>
            <div className="text-xl font-bold text-content-primary mt-1 font-mono">
              {summary.calculated_count} <span className="text-xs text-content-muted font-normal">/ {summary.total_employees}</span>
            </div>
            <div className="text-xs text-content-muted mt-0.5">
              Eligible with submitted grade
            </div>
          </Card>

          <Card className="p-3 bg-surface-panel border-line">
            <div className="text-xs font-medium text-content-secondary flex items-center justify-between">
              <span>Average Payout</span>
              <Scale className="w-3.5 h-3.5 text-status-info-fg" />
            </div>
            <div className="text-xl font-bold text-content-primary mt-1 font-mono">
              {formatCurrency(summary.average_payout_amount)}
            </div>
            <div className="text-xs text-content-muted mt-0.5">
              Per calculated employee
            </div>
          </Card>

          <Card className="p-3 bg-surface-panel border-line">
            <div className="text-xs font-medium text-content-secondary flex items-center justify-between">
              <span>Excluded / Pending</span>
              <AlertCircle className="w-3.5 h-3.5 text-status-warning-fg" />
            </div>
            <div className="text-xl font-bold text-content-primary mt-1 font-mono">
              {summary.excluded_count + summary.pending_count}
            </div>
            <div className="text-xs text-content-muted mt-0.5">
              {summary.excluded_count} excluded, {summary.pending_count} pending
            </div>
          </Card>
        </div>
      )}

      {/* Main Table Section */}
      <Card className="bg-surface-panel border-line p-0 overflow-hidden">
        {/* Table Filters Header */}
        <div className="p-4 sm:p-5 border-b border-line flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          {/* Left Corner: Search Bar */}
          <div className="relative w-full sm:w-72">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-content-muted" />
            <input
              type="text"
              placeholder="Search by name or EID..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-8 pl-8 pr-3 text-xs rounded border border-line bg-surface-sunken text-content-primary placeholder-content-muted focus:outline-none focus:ring-1 focus:ring-brand"
            />
          </div>

          {/* Right Corner: Status Filter Dropdown */}
          <div className="flex items-center gap-2">
            <label
              htmlFor="calc-status-filter"
              className="text-xs font-medium text-content-secondary whitespace-nowrap"
            >
              Status:
            </label>
            <select
              id="calc-status-filter"
              aria-label="Filter by calculation status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-8 px-2.5 text-xs font-semibold rounded border border-line bg-surface-sunken text-content-primary focus:outline-none focus:ring-1 focus:ring-brand cursor-pointer"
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
              <tr className={tableHeadRow}>
                <th className={`${tableTh}`}>Employee</th>
                <th className={`${tableTh}`}>Base CTC</th>
                <th className={`${tableTh}`}>Quarter Target</th>
                <th className={`${tableTh}`}>Grade & Multiplier</th>
                <th className={`${tableTh}`}>Company Factor</th>
                <th className={`${tableTh}`}>Combined</th>
                <th className={`${tableTh}`}>Proration</th>
                <th className={`${tableTh} text-right`}>Calculated Payout</th>
                <th className={`${tableTh}`}>Status</th>
              </tr>
            </thead>
            <tbody className={tableBody}>
              {isLoadingPreview ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-content-muted">
                    <div className="w-6 h-6 border-2 border-line-strong border-t-brand rounded-full animate-spin mx-auto mb-2" />
                    Calculating payouts...
                  </td>
                </tr>
              ) : filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-content-muted">
                    No employee calculations found matching your criteria.
                  </td>
                </tr>
              ) : (
                pagedItems.map((item) => (
                  <tr
                    key={item.employee_id}
                    className={tableRow}
                  >
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-content-primary">
                        {item.employee_name}
                      </div>
                      <div className="text-xs text-content-muted font-mono">
                        {item.eid}
                      </div>
                    </td>

                    <td className="py-3.5 px-4 font-mono text-content-secondary">
                      {formatCurrency(item.base_salary)}
                    </td>

                    <td className="py-3.5 px-4 font-mono text-content-secondary">
                      {formatCurrency(item.eligible_amount)}
                    </td>

                    <td className="py-3.5 px-4">
                      {item.grade ? (
                        <div>
                          <span className="font-semibold text-content-primary">
                            {item.grade}
                          </span>
                          <span className="text-xs text-content-muted ml-1 font-mono">
                            ({item.grade_factor !== null ? formatPercentage(item.grade_factor * 100, 0) : "-"})
                          </span>
                        </div>
                      ) : (
                        <span className="text-status-warning-fg italic">
                          Pending
                        </span>
                      )}
                    </td>

                    <td className="py-3.5 px-4 font-mono text-content-secondary">
                      {item.company_factor !== null
                        ? formatPercentage(item.company_factor * 100, 1)
                        : "-"}
                    </td>

                    <td className="py-3.5 px-4 font-mono font-semibold text-content-primary">
                      {item.performance_factor !== null
                        ? formatPercentage(item.performance_factor * 100, 1)
                        : "-"}
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="font-mono text-content-primary">
                        {item.proration_factor !== null
                          ? formatPercentage(item.proration_factor * 100, 1)
                          : "-"}
                      </div>
                      <div className="text-xs text-content-muted">
                        {item.active_days} / {item.total_quarter_days} days
                      </div>
                    </td>

                    <td className="py-3.5 px-4 text-right font-mono font-bold text-sm text-content-primary">
                      {formatCurrency(item.calculated_amount)}
                    </td>

                    <td className="py-3.5 px-4">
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
                            className="text-xs text-content-muted truncate max-w-[140px]"
                            title={item.reason}
                          >
                            {item.reason}
                          </span>
                        )}
                        {item.warnings && item.warnings.length > 0 && (
                          <span
                            className="text-xs text-status-warning-fg flex items-center gap-1"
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
        <div className="border-t border-line px-4 py-3 bg-surface-sunken/20">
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
          <div className="p-3.5 rounded-lg border border-status-warning/40 bg-status-warning/10 text-xs text-status-warning-fg flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-status-warning-fg" />
            <div>
              <strong>Audit Record Commitment:</strong> Committing will save official payout records for{" "}
              <strong>{summary?.calculated_count || 0} eligible employees</strong> totalling{" "}
              <strong>{formatCurrency(summary?.total_payout_amount)}</strong> for{" "}
              <strong>{summary?.quarter_label}</strong>. Any previous unfinalized calculations for this quarter will be updated.
            </div>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-1 border-b border-line/60">
              <span className="text-content-secondary">Quarter:</span>
              <strong className="text-content-primary">{summary?.quarter_label}</strong>
            </div>
            <div className="flex justify-between py-1 border-b border-line/60">
              <span className="text-content-secondary">Active Policy:</span>
              <strong className="text-content-primary">{summary?.policy_version}</strong>
            </div>
            <div className="flex justify-between py-1 border-b border-line/60">
              <span className="text-content-secondary">Total Payout Outflow:</span>
              <strong className="text-content-primary font-mono">{formatCurrency(summary?.total_payout_amount)}</strong>
            </div>
            <div className="flex justify-between py-1 border-b border-line/60">
              <span className="text-content-secondary">Employees Processed:</span>
              <strong className="text-content-primary">{summary?.total_employees}</strong>
            </div>
          </div>

          <div>
            <label
              htmlFor="calc-commit-notes"
              className="block text-xs font-semibold text-content-primary mb-1"
            >
              Audit Notes (Optional)
            </label>
            <input
              id="calc-commit-notes"
              type="text"
              placeholder="e.g. Q1 Final approved payroll run"
              value={commitNotes}
              onChange={(e) => setCommitNotes(e.target.value)}
              className="w-full h-9 px-3 text-xs rounded border border-line bg-surface-sunken text-content-primary focus:outline-none focus:ring-1 focus:ring-brand"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-line">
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
