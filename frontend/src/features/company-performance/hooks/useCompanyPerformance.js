import { useState, useEffect, useCallback } from "react";
import { companyPerformanceApi } from "../api/companyPerformanceApi.js";

export function useCompanyPerformance() {
  const [items, setItems] = useState([]);
  const [summary, setSummary] = useState({
    total_entries: 0,
    average_performance: null,
    latest_performance: null,
    active_quarter_performance: null,
  });
  const [quarters, setQuarters] = useState([]);
  const [financialYear, setFinancialYear] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState(null);
  const [successMessage, setSuccessMessage] = useState(null);

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [perfRes, quartersRes] = await Promise.all([
        companyPerformanceApi.getCompanyPerformance({ financialYear }),
        companyPerformanceApi.getQuarters(),
      ]);
      setItems(perfRes.items || []);
      setSummary(perfRes.summary || {});
      setQuarters(quartersRes || []);
    } catch (err) {
      setError(err.message || "Failed to load company performance data.");
    } finally {
      setIsLoading(false);
    }
  }, [financialYear]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleCreate = async (payload) => {
    setIsSaving(true);
    setError(null);
    setSuccessMessage(null);
    try {
      await companyPerformanceApi.createCompanyPerformance(payload);
      setSuccessMessage("Company performance record created successfully.");
      await fetchData();
      return true;
    } catch (err) {
      setError(err.message || "Failed to create performance record.");
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const handleUpdate = async (id, payload) => {
    setIsSaving(true);
    setError(null);
    setSuccessMessage(null);
    try {
      await companyPerformanceApi.updateCompanyPerformance(id, payload);
      setSuccessMessage("Company performance record updated successfully.");
      await fetchData();
      return true;
    } catch (err) {
      setError(err.message || "Failed to update performance record.");
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id) => {
    setIsSaving(true);
    setError(null);
    setSuccessMessage(null);
    try {
      await companyPerformanceApi.deleteCompanyPerformance(id);
      setSuccessMessage("Company performance record removed successfully.");
      await fetchData();
      return true;
    } catch (err) {
      setError(err.message || "Failed to delete performance record.");
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const clearMessages = () => {
    setError(null);
    setSuccessMessage(null);
  };

  return {
    items,
    summary,
    quarters,
    financialYear,
    setFinancialYear,
    isLoading,
    isSaving,
    error,
    successMessage,
    fetchData,
    handleCreate,
    handleUpdate,
    handleDelete,
    clearMessages,
  };
}
