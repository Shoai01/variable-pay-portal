import React, { useState } from "react";
import {
  TrendingUp,
  Award,
  Calendar,
  Layers,
  Plus,
  RefreshCw,
  Edit2,
  Trash2,
  AlertTriangle,
  X,
} from "lucide-react";
import { useCompanyPerformance } from "../hooks/useCompanyPerformance.js";
import { StatCard } from "../../../components/ui/StatCard.jsx";
import { Pagination } from "../../../components/data-table/Pagination.jsx";
import { useClientPagination } from "../../../lib/hooks/useClientPagination.js";
import { Badge } from "../../../components/ui/Badge.jsx";
import { formatDate, formatPercentage } from "../../../lib/formatters.js";

export function CompanyPerformanceView() {
  const {
    items,
    summary,
    quarters,
    financialYear,
    setFinancialYear,
    isLoading,
    isSaving,
    error,
    fetchData,
    handleCreate,
    handleUpdate,
    handleDelete,
    clearMessages,
  } = useCompanyPerformance();

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [deleteCandidate, setDeleteCandidate] = useState(null);

  // Form State
  const [formData, setFormData] = useState({
    quarter_id: "",
    performance_percentage: "",
    effective_date: "",
    remarks: "",
  });
  const [formError, setFormError] = useState("");

  const openAddModal = () => {
    setEditingItem(null);
    setFormError("");
    // Default to the first active quarter or first quarter
    const activeQ = quarters.find((q) => q.is_current) || quarters[0];
    setFormData({
      quarter_id: activeQ ? String(activeQ.id) : "",
      performance_percentage: "100.00",
      effective_date: activeQ
        ? activeQ.end_date
        : new Date().toISOString().split("T")[0],
      remarks: "",
    });
    setIsModalOpen(true);
  };

  const openEditModal = (item) => {
    setEditingItem(item);
    setFormError("");
    setFormData({
      quarter_id: String(item.quarter_id),
      performance_percentage: String(item.performance_percentage),
      effective_date: item.effective_date,
      remarks: item.remarks || "",
    });
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingItem(null);
    setFormError("");
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    setFormError("");

    const pctNum = parseFloat(formData.performance_percentage);
    if (isNaN(pctNum) || pctNum < 0 || pctNum > 500) {
      setFormError("Achievement percentage must be between 0.00% and 500.00%.");
      return;
    }

    if (!formData.effective_date) {
      setFormError("Effective date is required.");
      return;
    }

    if (editingItem) {
      const success = await handleUpdate(editingItem.id, {
        performance_percentage: pctNum.toFixed(2),
        effective_date: formData.effective_date,
        remarks: formData.remarks.trim() || null,
      });
      if (success) closeModal();
    } else {
      if (!formData.quarter_id) {
        setFormError("Please select a target quarter.");
        return;
      }
      const success = await handleCreate({
        quarter_id: parseInt(formData.quarter_id, 10),
        performance_percentage: pctNum.toFixed(2),
        effective_date: formData.effective_date,
        remarks: formData.remarks.trim() || null,
      });
      if (success) closeModal();
    }
  };

  const confirmDelete = async () => {
    if (!deleteCandidate) return;
    const success = await handleDelete(deleteCandidate.id);
    if (success) {
      setDeleteCandidate(null);
    }
  };

  // Distinct financial years for filter
  const { pageItems: pagedItems, paginationProps } = useClientPagination(
    items,
    {
      initialPageSize: 10,
      resetKey: financialYear,
    },
  );

  const distinctYears = Array.from(
    new Set(quarters.map((q) => q.financial_year)),
  ).filter(Boolean);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--color-text-primary)]">
            Company Performance
          </h1>
          <p className="text-xs sm:text-sm text-[var(--color-text-secondary)] mt-1">
            Maintain quarterly company achievement percentages for variable pay
            calculations.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={fetchData}
            disabled={isLoading}
            className="p-2 border border-[var(--color-border)] rounded-lg hover:bg-[var(--color-bg-panel-hover)] text-[var(--color-text-secondary)] transition-colors focus-ring"
            title="Refresh Data"
            aria-label="Refresh Data"
          >
            <RefreshCw
              className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`}
            />
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="px-4 py-2 bg-[#F26522] hover:bg-[#d95314] text-white text-xs sm:text-sm font-semibold rounded-lg shadow-sm transition-colors flex items-center gap-1.5 focus-ring"
          >
            <Plus className="w-4 h-4" />
            <span>Record Performance</span>
          </button>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Average Achievement"
          value={formatPercentage(summary.average_performance, 1)}
          icon={TrendingUp}
          variant="blue"
          badge="Across all recorded quarters"
        />
        <StatCard
          title="Latest Quarter"
          value={
            summary.latest_performance !== null &&
            summary.latest_performance !== undefined
              ? formatPercentage(summary.latest_performance, 1)
              : "-"
          }
          icon={Award}
          variant="green"
          badge="Most recent milestone"
        />
        <StatCard
          title="Current Quarter Achievement"
          value={
            summary.current_quarter_performance !== null &&
            summary.current_quarter_performance !== undefined
              ? formatPercentage(summary.current_quarter_performance, 1)
              : "Pending"
          }
          icon={Calendar}
          variant="amber"
          badge="Current quarter"
        />
        <StatCard
          title="Recorded Milestones"
          value={summary.total_entries || 0}
          icon={Layers}
          variant="slate"
          badge="Audited records"
        />
      </div>

      {/* Load failures stay on the page; save results appear as toasts. */}
      {error && (
        <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-lg flex items-center justify-between text-xs sm:text-sm text-rose-600 dark:text-rose-400">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={clearMessages}
            className="text-rose-700 dark:text-rose-300 hover:opacity-75 focus-ring"
            aria-label="Dismiss error"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Filters Toolbar */}
      <div className="bg-[var(--color-bg-panel)] border border-[var(--color-border)] rounded-lg p-3 sm:p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 shadow-sm">
        <div className="flex items-center gap-2">
          <label
            htmlFor="fy-filter"
            className="text-xs font-semibold text-[var(--color-text-secondary)] whitespace-nowrap"
          >
            Financial Year:
          </label>
          <select
            id="fy-filter"
            value={financialYear}
            onChange={(e) => setFinancialYear(e.target.value)}
            className="bg-[var(--color-bg-app)] border border-[var(--color-border)] rounded-lg px-3 py-1.5 text-xs text-[var(--color-text-primary)] focus-ring"
          >
            <option value="">All Financial Years</option>
            {distinctYears.map((fy) => (
              <option key={fy} value={fy}>
                {fy}
              </option>
            ))}
          </select>
        </div>
        <div className="text-xs text-[var(--color-text-secondary)] font-medium">
          Showing {items.length} {items.length === 1 ? "entry" : "entries"}
        </div>
      </div>

      {/* Main Table */}
      <div className="bg-[var(--color-bg-panel)] border border-[var(--color-border)] rounded-lg shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-[var(--color-bg-app)]/50 border-b border-[var(--color-border)] text-[var(--color-text-secondary)] font-semibold uppercase tracking-wider text-[11px]">
              <tr>
                <th className="px-4 py-3">Quarter</th>
                <th className="px-4 py-3">Period</th>
                <th className="px-4 py-3 text-right">Achievement %</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Effective Date</th>
                <th className="px-4 py-3">Auditable Remarks</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border)]/60 text-[var(--color-text-primary)]">
              {isLoading ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-12 text-center text-slate-500"
                  >
                    <div className="inline-flex items-center gap-2">
                      <div className="w-4 h-4 border-2 border-slate-300 border-t-[#F26522] rounded-full animate-spin" />
                      <span>Loading company performance records...</span>
                    </div>
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-12 text-center text-slate-500"
                  >
                    <div className="flex flex-col items-center justify-center gap-2">
                      <Layers className="w-8 h-8 text-slate-400" />
                      <span className="font-semibold text-slate-600 dark:text-slate-400">
                        No company performance records found.
                      </span>
                      <p className="text-xs text-slate-400">
                        Click "Record Performance" above to register achievement
                        for a quarter.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                pagedItems.map((item) => {
                  const pct = parseFloat(item.performance_percentage);
                  const isExceeded = pct >= 100;
                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-[var(--color-bg-panel-hover)] transition-colors"
                    >
                      <td className="px-4 py-3.5 font-semibold text-[var(--color-text-primary)]">
                        {item.financial_year} {item.quarter}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-[var(--color-text-secondary)]">
                        {formatDate(item.quarter_start_date)} to{" "}
                        {formatDate(item.quarter_end_date)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono font-bold">
                        <Badge
                          variant={isExceeded ? "success" : "warning"}
                          size="sm"
                        >
                          {formatPercentage(item.performance_percentage, 2)}
                        </Badge>
                      </td>
                      <td className="px-4 py-3.5">
                        {item.is_current_quarter ? (
                          <Badge variant="orange" size="sm">
                            Current Quarter
                          </Badge>
                        ) : (
                          <Badge variant="neutral" size="sm">
                            Closed
                          </Badge>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-xs">
                        {formatDate(item.effective_date)}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-[var(--color-text-secondary)] max-w-xs truncate">
                        {item.remarks || "-"}
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            className="p-1.5 text-slate-400 hover:text-blue-500 hover:bg-blue-500/10 rounded-md transition-colors focus-ring"
                            title="Edit Record"
                            aria-label={`Edit ${item.financial_year} ${item.quarter}`}
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteCandidate(item)}
                            className="p-1.5 text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 rounded-md transition-colors focus-ring"
                            title="Delete Record"
                            aria-label={`Delete ${item.financial_year} ${item.quarter}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <div className="border-t border-[var(--color-border)] px-2 py-2">
          <Pagination
            {...paginationProps}
            pageSizeOptions={[10, 25, 50]}
            hideIfSinglePage
            isLoading={isLoading}
          />
        </div>
      </div>

      {/* Add / Edit Modal */}
      {isModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="perf-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-150"
        >
          <div className="bg-[var(--color-bg-panel)] border border-[var(--color-border)] rounded-xl shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 border-b border-[var(--color-border)] flex items-center justify-between">
              <h2
                id="perf-modal-title"
                className="text-base font-bold text-[var(--color-text-primary)]"
              >
                {editingItem
                  ? "Edit Company Performance"
                  : "Record Company Performance"}
              </h2>
              <button
                type="button"
                onClick={closeModal}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 focus-ring"
                aria-label="Close dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleFormSubmit} className="p-5 space-y-4">
              {formError && (
                <div className="p-2.5 bg-rose-500/10 border border-rose-500/30 rounded-lg text-xs text-rose-600 dark:text-rose-400 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Quarter Selector */}
              <div>
                <label
                  htmlFor="quarter-select"
                  className="block text-xs font-semibold text-[var(--color-text-secondary)] mb-1"
                >
                  Target Quarter <span className="text-rose-500">*</span>
                </label>
                {editingItem ? (
                  <input
                    type="text"
                    disabled
                    value={`${editingItem.financial_year} ${editingItem.quarter}`}
                    className="w-full bg-[var(--color-bg-app)] border border-[var(--color-border)] rounded-lg px-3 py-2 text-xs text-[var(--color-text-secondary)] cursor-not-allowed opacity-75"
                  />
                ) : (
                  <select
                    id="quarter-select"
                    value={formData.quarter_id}
                    onChange={(e) => {
                      const qId = e.target.value;
                      const selQ = quarters.find((q) => String(q.id) === qId);
                      if (selQ) {
                        // Server date: a quarter must have ended to carry a result.
                        const isFuture =
                          selQ.is_future || selQ.end_date >= selQ.today;
                        if (isFuture) return;
                      }
                      setFormData((prev) => ({
                        ...prev,
                        quarter_id: qId,
                        effective_date: selQ
                          ? selQ.end_date
                          : prev.effective_date,
                      }));
                    }}
                    required
                    className="w-full bg-[var(--color-bg-app)] border border-[var(--color-border)] rounded-lg px-3 py-2 text-xs text-[var(--color-text-primary)] focus-ring"
                  >
                    <option value="">Select a quarter...</option>
                    {quarters.map((q) => {
                      const isFuture = q.is_future || q.end_date >= q.today;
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
                          {q.financial_year} {q.quarter} ({q.start_date} to{" "}
                          {q.end_date}){q.is_current ? " - Current" : ""}{" "}
                          {isFuture ? "(Upcoming - Not Ended)" : ""}
                        </option>
                      );
                    })}
                  </select>
                )}
              </div>

              {/* Achievement Percentage */}
              <div>
                <label
                  htmlFor="pct-input"
                  className="block text-xs font-semibold text-[var(--color-text-secondary)] mb-1"
                >
                  Target Achievement % <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <input
                    id="pct-input"
                    type="number"
                    step="0.01"
                    min="0"
                    max="500"
                    value={formData.performance_percentage}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        performance_percentage: e.target.value,
                      }))
                    }
                    placeholder="e.g. 100.00"
                    required
                    className="w-full bg-[var(--color-bg-app)] border border-[var(--color-border)] rounded-lg pl-3 pr-8 py-2 text-xs text-[var(--color-text-primary)] focus-ring font-mono"
                  />
                  <span className="absolute right-3 top-2 text-xs font-bold text-slate-400">
                    %
                  </span>
                </div>
                <p className="text-[11px] text-[var(--color-text-secondary)] mt-1">
                  Standard baseline is 100.00%. Enter audited company
                  achievement.
                </p>
              </div>

              {/* Effective Date */}
              <div>
                <label
                  htmlFor="effective-date-input"
                  className="block text-xs font-semibold text-[var(--color-text-secondary)] mb-1"
                >
                  Effective Date <span className="text-rose-500">*</span>
                </label>
                <input
                  id="effective-date-input"
                  type="date"
                  value={formData.effective_date}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      effective_date: e.target.value,
                    }))
                  }
                  required
                  className="w-full bg-[var(--color-bg-app)] border border-[var(--color-border)] rounded-lg px-3 py-2 text-xs text-[var(--color-text-primary)] focus-ring"
                />
              </div>

              {/* Remarks */}
              <div>
                <label
                  htmlFor="remarks-input"
                  className="block text-xs font-semibold text-[var(--color-text-secondary)] mb-1"
                >
                  Auditable Remarks
                </label>
                <textarea
                  id="remarks-input"
                  rows={3}
                  maxLength={255}
                  value={formData.remarks}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      remarks: e.target.value,
                    }))
                  }
                  placeholder="e.g. Board approved Q2 target attainment percentage"
                  className="w-full bg-[var(--color-bg-app)] border border-[var(--color-border)] rounded-lg px-3 py-2 text-xs text-[var(--color-text-primary)] focus-ring"
                />
                <div className="text-[10px] text-right text-[var(--color-text-secondary)] mt-0.5">
                  {formData.remarks.length} / 255
                </div>
              </div>

              {/* Modal Buttons */}
              <div className="pt-3 border-t border-[var(--color-border)] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={isSaving}
                  className="px-3.5 py-2 border border-[var(--color-border)] rounded-lg text-xs font-semibold text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-panel-hover)] transition-colors focus-ring"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-4 py-2 bg-[#F26522] hover:bg-[#d95314] text-white text-xs font-semibold rounded-lg shadow-sm transition-colors flex items-center gap-1.5 focus-ring disabled:opacity-50"
                >
                  {isSaving ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <span>{editingItem ? "Update Record" : "Save Record"}</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteCandidate && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-150"
        >
          <div className="bg-[var(--color-bg-panel)] border border-[var(--color-border)] rounded-xl shadow-xl w-full max-w-sm overflow-hidden p-5 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-rose-500/10 text-rose-500 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3
                  id="delete-dialog-title"
                  className="text-sm font-bold text-[var(--color-text-primary)]"
                >
                  Delete Company Performance?
                </h3>
                <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">
                  Are you sure you want to delete the record for{" "}
                  <strong>
                    {deleteCandidate.financial_year} {deleteCandidate.quarter}
                  </strong>
                  ? This will be audited.
                </p>
              </div>
            </div>

            <div className="pt-2 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteCandidate(null)}
                disabled={isSaving}
                className="px-3.5 py-2 border border-[var(--color-border)] rounded-lg text-xs font-semibold text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-panel-hover)] transition-colors focus-ring"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                disabled={isSaving}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-lg shadow-sm transition-colors flex items-center gap-1.5 focus-ring disabled:opacity-50"
              >
                {isSaving ? (
                  <>
                    <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    <span>Deleting...</span>
                  </>
                ) : (
                  <span>Delete Record</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
