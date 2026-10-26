import React, { useState, useMemo } from "react";
import {
  FileText,
  FileSpreadsheet,
  Download,
  Search,
  CheckCircle2,
  AlertCircle,
  Clock,
  Layers,
  ShieldCheck,
  RefreshCw,
  Users,
  Building,
  Activity,
} from "lucide-react";
import { useReports } from "../hooks/useReports.js";
import { Button } from "../../../components/ui/Button.jsx";
import { Card, CardHeader, CardTitle, CardContent } from "../../../components/ui/Card.jsx";
import { Badge } from "../../../components/ui/Badge.jsx";
import { Alert } from "../../../components/ui/Alert.jsx";
import { Pagination } from "../../../components/data-table/Pagination.jsx";
import { useClientPagination } from "../../../lib/hooks/useClientPagination.js";
import {
  formatCurrency,
  formatPercentage,
  formatDate,
  formatDateTime,
} from "../../../lib/formatters.js";

export function ReportsView() {
  const {
    quarters,
    selectedQuarterId,
    setSelectedQuarterId,
    activeTab,
    setActiveTab,
    payoutReport,
    isLoadingPayouts,
    isExportingExcel,
    isExportingCsv,
    handleExportExcel,
    handleExportCsv,
    complianceReport,
    isLoadingCompliance,
    auditReport,
    isLoadingAudit,
    isExportingAudit,
    auditEntityType,
    setAuditEntityType,
    auditActionFilter,
    setAuditActionFilter,
    handleExportAuditCsv,
    isLoadingQuarters,
    error,
    refreshCurrentTab,
  } = useReports();

  // Payout tab filters
  const [payoutSearch, setPayoutSearch] = useState("");
  const [payoutStatusFilter, setPayoutStatusFilter] = useState("ALL");

  // Manager compliance tab search
  const [managerSearch, setManagerSearch] = useState("");

  // Audit tab search input
  const [auditSearchInput, setAuditSearchInput] = useState("");

  const payoutSummary = payoutReport?.summary;
  const rawPayoutItems = payoutReport?.items || [];

  // Payout items filtered
  const filteredPayoutItems = useMemo(() => {
    return rawPayoutItems.filter((item) => {
      const matchesSearch =
        !payoutSearch.trim() ||
        item.employee_name.toLowerCase().includes(payoutSearch.toLowerCase()) ||
        item.eid.toLowerCase().includes(payoutSearch.toLowerCase()) ||
        item.manager_name.toLowerCase().includes(payoutSearch.toLowerCase());

      const matchesStatus =
        payoutStatusFilter === "ALL" ||
        item.status.toUpperCase() === payoutStatusFilter.toUpperCase();

      return matchesSearch && matchesStatus;
    });
  }, [rawPayoutItems, payoutSearch, payoutStatusFilter]);

  // Status counts for Payout filter dropdown
  const payoutStatusCounts = useMemo(() => {
    const counts = { ALL: 0, CALCULATED: 0, EXCLUDED: 0 };
    rawPayoutItems.forEach((item) => {
      counts.ALL += 1;
      const st = (item.status || "").toUpperCase();
      if (st === "CALCULATED") counts.CALCULATED += 1;
      else if (st === "EXCLUDED") counts.EXCLUDED += 1;
    });
    return counts;
  }, [rawPayoutItems]);

  // Client pagination for Payout tab
  const { pageItems: pagedPayoutItems, paginationProps: payoutPaginationProps } =
    useClientPagination(filteredPayoutItems, {
      initialPageSize: 10,
      resetKey: `${payoutSearch}|${payoutStatusFilter}|${selectedQuarterId}`,
    });

  // Compliance items filtered
  const rawComplianceItems = complianceReport?.items || [];
  const filteredComplianceItems = useMemo(() => {
    return rawComplianceItems.filter((item) => {
      if (!managerSearch.trim()) return true;
      return item.manager_name
        .toLowerCase()
        .includes(managerSearch.toLowerCase());
    });
  }, [rawComplianceItems, managerSearch]);

  const {
    pageItems: pagedComplianceItems,
    paginationProps: compliancePaginationProps,
  } = useClientPagination(filteredComplianceItems, {
    initialPageSize: 10,
    resetKey: `${managerSearch}|${selectedQuarterId}`,
  });

  // Audit items filtered
  const rawAuditEvents = auditReport?.events || [];
  const { pageItems: pagedAuditEvents, paginationProps: auditPaginationProps } =
    useClientPagination(rawAuditEvents, {
      initialPageSize: 10,
      resetKey: `${auditEntityType}|${auditActionFilter}`,
    });

  const handleQuarterChange = (e) => {
    const qId = Number(e.target.value);
    const selectedQ = quarters.find((q) => q.id === qId);
    const today = selectedQ?.today || new Date().toISOString().split("T")[0];
    const isEnded = selectedQ && !selectedQ.is_future && selectedQ.end_date < today;
    if (!isEnded) return;
    setSelectedQuarterId(qId);
  };

  const handleAuditFilterSubmit = (e) => {
    e.preventDefault();
    setAuditActionFilter(auditSearchInput.trim());
  };

  if (isLoadingQuarters && quarters.length === 0) {
    return (
      <div className="py-24 flex flex-col items-center justify-center gap-3 text-slate-500">
        <div className="w-8 h-8 border-2 border-slate-300 border-t-[#F26522] rounded-full animate-spin" />
        <span className="text-sm font-medium">Loading reporting engine...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Operational Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Reports & Payroll Exports
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Export audited payout spreadsheets, track manager grading compliance, and review system audit trails.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={refreshCurrentTab}
          className="self-start sm:self-auto gap-2"
        >
          <RefreshCw className="w-4 h-4 text-slate-500" />
          <span>Refresh</span>
        </Button>
      </div>

      {error && (
        <Alert variant="error" title="Reporting Error">
          {error}
        </Alert>
      )}

      {/* Sub-Navigation Tabs */}
      <div className="border-b border-slate-200">
        <nav className="flex space-x-6">
          <button
            onClick={() => setActiveTab("payouts")}
            className={`py-3 px-1 font-medium text-sm border-b-2 flex items-center gap-2 transition-colors ${
              activeTab === "payouts"
                ? "border-[#F26522] text-[#F26522]"
                : "border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300"
            }`}
          >
            <FileSpreadsheet className="w-4 h-4" />
            Payout Disbursement Report
          </button>
          <button
            onClick={() => setActiveTab("compliance")}
            className={`py-3 px-1 font-medium text-sm border-b-2 flex items-center gap-2 transition-colors ${
              activeTab === "compliance"
                ? "border-[#F26522] text-[#F26522]"
                : "border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300"
            }`}
          >
            <Users className="w-4 h-4" />
            Manager Grading Compliance
          </button>
          <button
            onClick={() => setActiveTab("audit")}
            className={`py-3 px-1 font-medium text-sm border-b-2 flex items-center gap-2 transition-colors ${
              activeTab === "audit"
                ? "border-[#F26522] text-[#F26522]"
                : "border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300"
            }`}
          >
            <Activity className="w-4 h-4" />
            System Audit Trail
          </button>
        </nav>
      </div>

      {/* TAB 1: PAYOUT DISBURSEMENT */}
      {activeTab === "payouts" && (
        <div className="space-y-6">
          {/* Quarter Controls & Export Actions */}
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 bg-slate-50 p-4 rounded-lg border border-slate-200">
            <div className="flex items-center gap-3">
              <label htmlFor="payout-quarter-select" className="text-sm font-semibold text-slate-700 whitespace-nowrap">
                Select Quarter:
              </label>
              <select
                id="payout-quarter-select"
                value={selectedQuarterId || ""}
                onChange={handleQuarterChange}
                className="bg-white border border-slate-300 text-slate-900 text-sm rounded-md focus:ring-1 focus:ring-[#F26522] focus:border-[#F26522] block p-2 font-medium"
              >
                {quarters.map((q) => {
                  const today = q.today || new Date().toISOString().split("T")[0];
                  const isEnded = !q.is_future && q.end_date < today;
                  const isOngoing = !q.is_future && q.end_date >= today;

                  let statusSuffix = "";
                  if (q.is_future) {
                    statusSuffix = " (Upcoming - Not Started)";
                  } else if (isOngoing) {
                    statusSuffix = ` (Ongoing - Ends ${formatDate(q.end_date)})`;
                  } else {
                    statusSuffix = " (Completed)";
                  }

                  return (
                    <option
                      key={q.id}
                      value={q.id}
                      disabled={!isEnded}
                      className={!isEnded ? "text-slate-400 bg-slate-50" : "text-slate-900 font-medium"}
                    >
                      {q.financial_year} {q.quarter}{statusSuffix}
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="flex items-center gap-2.5">
              <Button
                variant="outline"
                size="sm"
                onClick={handleExportCsv}
                disabled={isExportingCsv || rawPayoutItems.length === 0}
                className="gap-2 bg-white"
              >
                <Download className="w-4 h-4 text-slate-600" />
                <span>{isExportingCsv ? "Exporting..." : "Export CSV"}</span>
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={handleExportExcel}
                disabled={isExportingExcel || rawPayoutItems.length === 0}
                className="gap-2 bg-emerald-700 hover:bg-emerald-800 text-white"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>{isExportingExcel ? "Generating..." : "Export Excel (.xlsx)"}</span>
              </Button>
            </div>
          </div>

          {/* Loading or Content */}
          {isLoadingPayouts ? (
            <div className="py-20 flex flex-col items-center justify-center gap-3 text-slate-500">
              <div className="w-8 h-8 border-2 border-slate-300 border-t-[#F26522] rounded-full animate-spin" />
              <span className="text-sm font-medium">Loading payout disbursement data...</span>
            </div>
          ) : rawPayoutItems.length === 0 ? (
            <Card>
              <CardContent className="py-16 text-center">
                <AlertCircle className="w-10 h-10 text-slate-400 mx-auto mb-3" />
                <h3 className="text-base font-semibold text-slate-900">
                  No Committed Calculations Found
                </h3>
                <p className="text-sm text-slate-500 max-w-md mx-auto mt-1">
                  Payout calculations have not been committed for this quarter. Run calculations and commit the run in the Variable Pay Calculations tab to generate reports.
                </p>
              </CardContent>
            </Card>
          ) : (
            <>
              {/* Summary KPI Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <Card>
                  <CardContent className="p-4">
                    <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">
                      Total Payout Disbursement
                    </span>
                    <div className="text-2xl font-bold text-slate-900 mt-1">
                      {formatCurrency(payoutSummary?.total_payout_amount || 0)}
                    </div>
                    <span className="text-xs text-slate-500 mt-1 block">
                      Approved budget allocation
                    </span>
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="p-4">
                    <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">
                      Employees Paid
                    </span>
                    <div className="text-2xl font-bold text-emerald-700 mt-1">
                      {payoutSummary?.paid_employees_count || 0}
                    </div>
                    <span className="text-xs text-slate-500 mt-1 block">
                      Of {payoutSummary?.total_employees || 0} eligible employees
                    </span>
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="p-4">
                    <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">
                      Average Payout
                    </span>
                    <div className="text-2xl font-bold text-slate-900 mt-1">
                      {formatCurrency(payoutSummary?.average_payout_amount || 0)}
                    </div>
                    <span className="text-xs text-slate-500 mt-1 block">
                      Per payable employee
                    </span>
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="p-4">
                    <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">
                      Excluded / Not Payable
                    </span>
                    <div className="text-2xl font-bold text-amber-700 mt-1">
                      {payoutSummary?.excluded_employees_count || 0}
                    </div>
                    <span className="text-xs text-slate-500 mt-1 block">
                      Due to grade or status
                    </span>
                  </CardContent>
                </Card>
              </div>

              {/* Filtering Controls */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="relative w-full sm:w-80">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={payoutSearch}
                    onChange={(e) => setPayoutSearch(e.target.value)}
                    placeholder="Search by EID, Name, or Manager..."
                    className="w-full pl-9 pr-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-[#F26522] focus:border-[#F26522]"
                  />
                </div>

                <div className="flex items-center gap-2 self-end sm:self-auto">
                  <label htmlFor="payout-status-select" className="text-xs font-semibold text-slate-600 uppercase tracking-wider">
                    Status:
                  </label>
                  <select
                    id="payout-status-select"
                    value={payoutStatusFilter}
                    onChange={(e) => setPayoutStatusFilter(e.target.value)}
                    className="bg-white border border-slate-300 text-slate-900 text-sm rounded-md focus:ring-1 focus:ring-[#F26522] focus:border-[#F26522] py-1.5 px-3 font-medium"
                  >
                    <option value="ALL">All ({payoutStatusCounts.ALL})</option>
                    <option value="CALCULATED">Calculated ({payoutStatusCounts.CALCULATED})</option>
                    <option value="EXCLUDED">Excluded ({payoutStatusCounts.EXCLUDED})</option>
                  </select>
                </div>
              </div>

              {/* Payout Data Table */}
              <Card>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm border-collapse">
                    <thead className="bg-slate-50 text-slate-700 text-xs font-semibold uppercase tracking-wider border-b border-slate-200">
                      <tr>
                        <th className="py-3 px-4">EID</th>
                        <th className="py-3 px-4">Employee</th>
                        <th className="py-3 px-4">Manager</th>
                        <th className="py-3 px-4 text-right">Base CTC</th>
                        <th className="py-3 px-4 text-right">Target</th>
                        <th className="py-3 px-4 text-center">Grade</th>
                        <th className="py-3 px-4 text-right">Ind. %</th>
                        <th className="py-3 px-4 text-right">Co. %</th>
                        <th className="py-3 px-4 text-right">Factor</th>
                        <th className="py-3 px-4 text-right">Proration</th>
                        <th className="py-3 px-4 text-right">Final Variable Pay</th>
                        <th className="py-3 px-4 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {pagedPayoutItems.map((item) => (
                        <tr key={item.calculation_id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3 px-4 font-mono text-xs text-slate-700">{item.eid}</td>
                          <td className="py-3 px-4 font-medium text-slate-900">{item.employee_name}</td>
                          <td className="py-3 px-4 text-slate-600 text-xs">{item.manager_name}</td>
                          <td className="py-3 px-4 text-right font-mono text-xs text-slate-600">
                            {formatCurrency(item.base_salary)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-xs text-slate-700">
                            {formatCurrency(item.eligible_amount)}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span className="font-semibold text-xs text-slate-800">{item.grade}</span>
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-xs text-slate-600">
                            {formatPercentage(Number(item.grade_factor) * 100)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-xs text-slate-600">
                            {formatPercentage(Number(item.company_factor) * 100)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-xs text-slate-700">
                            {Number(item.performance_factor).toFixed(4)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-xs text-slate-600">
                            {formatPercentage(Number(item.proration_factor) * 100)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-xs font-bold text-slate-900">
                            {formatCurrency(item.calculated_amount)}
                          </td>
                          <td className="py-3 px-4 text-center">
                            {item.status === "Calculated" ? (
                              <Badge variant="success">Calculated</Badge>
                            ) : (
                              <Badge variant="neutral" title={item.reason || "Excluded"}>
                                Excluded
                              </Badge>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {filteredPayoutItems.length > 0 && (
                  <div className="border-t border-slate-200">
                    <Pagination {...payoutPaginationProps} />
                  </div>
                )}
              </Card>
            </>
          )}
        </div>
      )}

      {/* TAB 2: MANAGER GRADING COMPLIANCE */}
      {activeTab === "compliance" && (
        <div className="space-y-6">
          {/* Quarter Controls */}
          <div className="flex items-center gap-3 bg-slate-50 p-4 rounded-lg border border-slate-200">
            <label htmlFor="compliance-quarter-select" className="text-sm font-semibold text-slate-700 whitespace-nowrap">
              Select Quarter:
            </label>
            <select
              id="compliance-quarter-select"
              value={selectedQuarterId || ""}
              onChange={handleQuarterChange}
              className="bg-white border border-slate-300 text-slate-900 text-sm rounded-md focus:ring-1 focus:ring-[#F26522] focus:border-[#F26522] block p-2 font-medium"
            >
              {quarters.map((q) => {
                const today = q.today || new Date().toISOString().split("T")[0];
                const isEnded = !q.is_future && q.end_date < today;
                return (
                  <option
                    key={q.id}
                    value={q.id}
                    disabled={!isEnded}
                    className={!isEnded ? "text-slate-400 bg-slate-50" : "text-slate-900 font-medium"}
                  >
                    {q.financial_year} {q.quarter} {!isEnded ? "(Not Ended)" : "(Completed)"}
                  </option>
                );
              })}
            </select>
          </div>

          {isLoadingCompliance ? (
            <div className="py-20 flex flex-col items-center justify-center gap-3 text-slate-500">
              <div className="w-8 h-8 border-2 border-slate-300 border-t-[#F26522] rounded-full animate-spin" />
              <span className="text-sm font-medium">Loading manager compliance metrics...</span>
            </div>
          ) : (
            <>
              {/* Compliance Summary Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <Card>
                  <CardContent className="p-4">
                    <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">
                      Reporting Managers
                    </span>
                    <div className="text-2xl font-bold text-slate-900 mt-1">
                      {complianceReport?.total_managers || 0}
                    </div>
                    <span className="text-xs text-slate-500 mt-1 block">
                      Active people leaders
                    </span>
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="p-4">
                    <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">
                      Total Direct Reports
                    </span>
                    <div className="text-2xl font-bold text-slate-900 mt-1">
                      {complianceReport?.total_employees || 0}
                    </div>
                    <span className="text-xs text-slate-500 mt-1 block">
                      Eligible team members
                    </span>
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="p-4">
                    <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">
                      Graded Submissions
                    </span>
                    <div className="text-2xl font-bold text-emerald-700 mt-1">
                      {complianceReport?.total_graded || 0}
                    </div>
                    <span className="text-xs text-slate-500 mt-1 block">
                      Completed reviews
                    </span>
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="p-4">
                    <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">
                      Overall Completion
                    </span>
                    <div className="text-2xl font-bold text-slate-900 mt-1">
                      {formatPercentage(complianceReport?.overall_completion_percentage || 0)}
                    </div>
                    <div className="w-full bg-slate-200 h-1.5 rounded-full mt-2 overflow-hidden">
                      <div
                        className="bg-emerald-600 h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.min(
                            100,
                            Number(complianceReport?.overall_completion_percentage || 0)
                          )}%`,
                        }}
                      />
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Manager Search */}
              <div className="relative w-full sm:w-80">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={managerSearch}
                  onChange={(e) => setManagerSearch(e.target.value)}
                  placeholder="Filter by manager name..."
                  className="w-full pl-9 pr-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-[#F26522] focus:border-[#F26522]"
                />
              </div>

              {/* Compliance Table */}
              <Card>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm border-collapse">
                    <thead className="bg-slate-50 text-slate-700 text-xs font-semibold uppercase tracking-wider border-b border-slate-200">
                      <tr>
                        <th className="py-3 px-4">Manager</th>
                        <th className="py-3 px-4 text-center">Team Size</th>
                        <th className="py-3 px-4 text-center">Graded</th>
                        <th className="py-3 px-4 text-center">Pending</th>
                        <th className="py-3 px-4 text-center">Progress</th>
                        <th className="py-3 px-4 text-center">Grade A</th>
                        <th className="py-3 px-4 text-center">Grade B</th>
                        <th className="py-3 px-4 text-center">Grade C</th>
                        <th className="py-3 px-4 text-center">Grade D</th>
                        <th className="py-3 px-4 text-center">Not Payable</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {pagedComplianceItems.map((mgr) => {
                        const isComplete = mgr.pending_count === 0;
                        return (
                          <tr key={mgr.manager_id} className="hover:bg-slate-50/80 transition-colors">
                            <td className="py-3 px-4 font-medium text-slate-900">{mgr.manager_name}</td>
                            <td className="py-3 px-4 text-center font-mono text-xs">{mgr.total_reports}</td>
                            <td className="py-3 px-4 text-center font-mono text-xs text-emerald-700 font-semibold">
                              {mgr.graded_count}
                            </td>
                            <td className="py-3 px-4 text-center font-mono text-xs text-amber-700 font-semibold">
                              {mgr.pending_count}
                            </td>
                            <td className="py-3 px-4 text-center">
                              {isComplete ? (
                                <Badge variant="success">100% Complete</Badge>
                              ) : (
                                <Badge variant="neutral">
                                  {formatPercentage(mgr.completion_percentage)}
                                </Badge>
                              )}
                            </td>
                            <td className="py-3 px-4 text-center font-mono text-xs text-slate-600">{mgr.grade_a_count}</td>
                            <td className="py-3 px-4 text-center font-mono text-xs text-slate-600">{mgr.grade_b_count}</td>
                            <td className="py-3 px-4 text-center font-mono text-xs text-slate-600">{mgr.grade_c_count}</td>
                            <td className="py-3 px-4 text-center font-mono text-xs text-slate-600">{mgr.grade_d_count}</td>
                            <td className="py-3 px-4 text-center font-mono text-xs text-slate-600">{mgr.not_payable_count}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {filteredComplianceItems.length > 0 && (
                  <div className="border-t border-slate-200">
                    <Pagination {...compliancePaginationProps} />
                  </div>
                )}
              </Card>
            </>
          )}
        </div>
      )}

      {/* TAB 3: SYSTEM AUDIT TRAIL */}
      {activeTab === "audit" && (
        <div className="space-y-6">
          {/* Audit Controls & Export */}
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 bg-slate-50 p-4 rounded-lg border border-slate-200">
            <form onSubmit={handleAuditFilterSubmit} className="flex flex-wrap items-center gap-3">
              <div className="relative w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={auditSearchInput}
                  onChange={(e) => setAuditSearchInput(e.target.value)}
                  placeholder="Filter by action keyword..."
                  className="w-full pl-9 pr-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-[#F26522] focus:border-[#F26522]"
                />
              </div>

              <select
                value={auditEntityType}
                onChange={(e) => setAuditEntityType(e.target.value)}
                className="bg-white border border-slate-300 text-slate-900 text-sm rounded-md focus:ring-1 focus:ring-[#F26522] focus:border-[#F26522] py-1.5 px-3 font-medium"
              >
                <option value="">All Entities</option>
                <option value="PayoutCalculation">PayoutCalculation</option>
                <option value="QuarterlyGrade">QuarterlyGrade</option>
                <option value="PolicyVersion">PolicyVersion</option>
                <option value="CompanyPerformance">CompanyPerformance</option>
                <option value="Employee">Employee</option>
                <option value="SalaryHistory">SalaryHistory</option>
              </select>

              <Button type="submit" variant="outline" size="sm">
                Filter
              </Button>
            </form>

            <Button
              variant="outline"
              size="sm"
              onClick={handleExportAuditCsv}
              disabled={isExportingAudit || rawAuditEvents.length === 0}
              className="gap-2 bg-white"
            >
              <Download className="w-4 h-4 text-slate-600" />
              <span>{isExportingAudit ? "Exporting..." : "Export Audit CSV"}</span>
            </Button>
          </div>

          {isLoadingAudit ? (
            <div className="py-20 flex flex-col items-center justify-center gap-3 text-slate-500">
              <div className="w-8 h-8 border-2 border-slate-300 border-t-[#F26522] rounded-full animate-spin" />
              <span className="text-sm font-medium">Loading system audit trail...</span>
            </div>
          ) : rawAuditEvents.length === 0 ? (
            <Card>
              <CardContent className="py-16 text-center">
                <Activity className="w-10 h-10 text-slate-400 mx-auto mb-3" />
                <h3 className="text-base font-semibold text-slate-900">
                  No Audit Events Found
                </h3>
                <p className="text-sm text-slate-500 max-w-md mx-auto mt-1">
                  No system audit events match the specified filter criteria.
                </p>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm border-collapse">
                  <thead className="bg-slate-50 text-slate-700 text-xs font-semibold uppercase tracking-wider border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-4">Event ID</th>
                      <th className="py-3 px-4">Timestamp (UTC)</th>
                      <th className="py-3 px-4">User</th>
                      <th className="py-3 px-4">Role</th>
                      <th className="py-3 px-4">Action</th>
                      <th className="py-3 px-4">Entity</th>
                      <th className="py-3 px-4">Entity ID</th>
                      <th className="py-3 px-4">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {pagedAuditEvents.map((ev) => (
                      <tr key={ev.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3 px-4 font-mono text-xs text-slate-500">#{ev.id}</td>
                        <td className="py-3 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                          {formatDateTime(ev.created_at)}
                        </td>
                        <td className="py-3 px-4 font-medium text-slate-900">{ev.username}</td>
                        <td className="py-3 px-4">
                          <Badge variant="neutral">{ev.user_role}</Badge>
                        </td>
                        <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-800">
                          {ev.action}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600">{ev.entity_type}</td>
                        <td className="py-3 px-4 font-mono text-xs text-slate-500">{ev.entity_id || "-"}</td>
                        <td className="py-3 px-4 text-xs font-mono text-slate-500 max-w-xs truncate" title={JSON.stringify(ev.details)}>
                          {ev.details ? JSON.stringify(ev.details) : "-"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {rawAuditEvents.length > 0 && (
                <div className="border-t border-slate-200">
                  <Pagination {...auditPaginationProps} />
                </div>
              )}
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
