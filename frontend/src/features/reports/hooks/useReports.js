import { useState, useEffect, useCallback } from "react";
import { reportApi } from "../api/reportApi.js";
import { useToast } from "../../../components/ui/Toast.jsx";

export function useReports() {
  const [quarters, setQuarters] = useState([]);
  const [selectedQuarterId, setSelectedQuarterId] = useState(null);
  const [activeTab, setActiveTab] = useState("payouts"); // "payouts" | "compliance" | "audit"

  // Payout report data
  const [payoutReport, setPayoutReport] = useState(null);
  const [isLoadingPayouts, setIsLoadingPayouts] = useState(false);
  const [isExportingExcel, setIsExportingExcel] = useState(false);
  const [isExportingCsv, setIsExportingCsv] = useState(false);

  // Manager compliance data
  const [complianceReport, setComplianceReport] = useState(null);
  const [isLoadingCompliance, setIsLoadingCompliance] = useState(false);

  // Audit trail data
  const [auditReport, setAuditReport] = useState(null);
  const [isLoadingAudit, setIsLoadingAudit] = useState(false);
  const [isExportingAudit, setIsExportingAudit] = useState(false);
  const [auditEntityType, setAuditEntityType] = useState("");
  const [auditActionFilter, setAuditActionFilter] = useState("");

  const [isLoadingQuarters, setIsLoadingQuarters] = useState(true);
  const [error, setError] = useState(null);
  const toast = useToast();

  // Load available quarters
  const fetchQuarters = useCallback(async () => {
    setIsLoadingQuarters(true);
    setError(null);
    try {
      const data = await reportApi.getQuarters();
      const list = data || [];
      setQuarters(list);

      // Select latest completed quarter by default
      if (list.length > 0) {
        const endedQuarters = list.filter((q) => {
          const today = q.today || new Date().toISOString().split("T")[0];
          return !q.is_future && q.end_date < today;
        });
        const defaultQuarter =
          endedQuarters[endedQuarters.length - 1] || list[0];
        setSelectedQuarterId(defaultQuarter.id);
      }
    } catch (err) {
      setError(err?.message || "Failed to load financial quarters.");
    } finally {
      setIsLoadingQuarters(false);
    }
  }, []);

  useEffect(() => {
    fetchQuarters();
  }, [fetchQuarters]);

  // Load payout report
  const fetchPayoutReport = useCallback(
    async (quarterId) => {
      if (!quarterId) return;
      setIsLoadingPayouts(true);
      setError(null);
      try {
        const data = await reportApi.getPayoutReport(quarterId);
        setPayoutReport(data);
      } catch (err) {
        setError(err?.message || "Failed to load payout report.");
        setPayoutReport(null);
      } finally {
        setIsLoadingPayouts(false);
      }
    },
    []
  );

  // Load manager compliance
  const fetchComplianceReport = useCallback(
    async (quarterId) => {
      if (!quarterId) return;
      setIsLoadingCompliance(true);
      setError(null);
      try {
        const data = await reportApi.getManagerCompliance(quarterId);
        setComplianceReport(data);
      } catch (err) {
        setError(err?.message || "Failed to load manager compliance report.");
        setComplianceReport(null);
      } finally {
        setIsLoadingCompliance(false);
      }
    },
    []
  );

  // Load audit trail
  const fetchAuditReport = useCallback(
    async (entityType = auditEntityType, action = auditActionFilter) => {
      setIsLoadingAudit(true);
      setError(null);
      try {
        const data = await reportApi.getAuditTrail({
          entityType,
          action,
          limit: 200,
        });
        setAuditReport(data);
      } catch (err) {
        setError(err?.message || "Failed to load system audit trail.");
        setAuditReport(null);
      } finally {
        setIsLoadingAudit(false);
      }
    },
    [auditEntityType, auditActionFilter]
  );

  // Fetch relevant report when selected quarter or active tab changes
  useEffect(() => {
    if (!selectedQuarterId) return;
    if (activeTab === "payouts") {
      fetchPayoutReport(selectedQuarterId);
    } else if (activeTab === "compliance") {
      fetchComplianceReport(selectedQuarterId);
    }
  }, [selectedQuarterId, activeTab, fetchPayoutReport, fetchComplianceReport]);

  useEffect(() => {
    if (activeTab === "audit") {
      fetchAuditReport(auditEntityType, auditActionFilter);
    }
  }, [activeTab, auditEntityType, auditActionFilter, fetchAuditReport]);

  // Export handlers
  const handleExportExcel = async () => {
    if (!selectedQuarterId) return;
    setIsExportingExcel(true);
    try {
      const q = quarters.find((item) => item.id === Number(selectedQuarterId));
      const qLabel = q ? `${q.financial_year}_${q.quarter}` : "";
      await reportApi.downloadPayoutExcel(selectedQuarterId, qLabel);
      toast.success("Excel disbursement file exported successfully.");
    } catch (err) {
      toast.error(err?.message || "Failed to export Excel report.");
    } finally {
      setIsExportingExcel(false);
    }
  };

  const handleExportCsv = async () => {
    if (!selectedQuarterId) return;
    setIsExportingCsv(true);
    try {
      const q = quarters.find((item) => item.id === Number(selectedQuarterId));
      const qLabel = q ? `${q.financial_year}_${q.quarter}` : "";
      await reportApi.downloadPayoutCsv(selectedQuarterId, qLabel);
      toast.success("CSV disbursement file exported successfully.");
    } catch (err) {
      toast.error(err?.message || "Failed to export CSV report.");
    } finally {
      setIsExportingCsv(false);
    }
  };

  const handleExportAuditCsv = async () => {
    setIsExportingAudit(true);
    try {
      await reportApi.downloadAuditCsv({
        entityType: auditEntityType,
        action: auditActionFilter,
      });
      toast.success("Audit log CSV exported successfully.");
    } catch (err) {
      toast.error(err?.message || "Failed to export audit log CSV.");
    } finally {
      setIsExportingAudit(false);
    }
  };

  return {
    quarters,
    selectedQuarterId,
    setSelectedQuarterId,
    activeTab,
    setActiveTab,
    // Payouts
    payoutReport,
    isLoadingPayouts,
    isExportingExcel,
    isExportingCsv,
    handleExportExcel,
    handleExportCsv,
    // Compliance
    complianceReport,
    isLoadingCompliance,
    // Audit
    auditReport,
    isLoadingAudit,
    isExportingAudit,
    auditEntityType,
    setAuditEntityType,
    auditActionFilter,
    setAuditActionFilter,
    handleExportAuditCsv,
    // General
    isLoadingQuarters,
    error,
    refreshCurrentTab: () => {
      if (activeTab === "payouts") fetchPayoutReport(selectedQuarterId);
      else if (activeTab === "compliance") fetchComplianceReport(selectedQuarterId);
      else if (activeTab === "audit") fetchAuditReport(auditEntityType, auditActionFilter);
    },
  };
}
