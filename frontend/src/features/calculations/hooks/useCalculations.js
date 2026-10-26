import { useState, useEffect, useCallback } from "react";
import { calculationApi } from "../api/calculationApi.js";
import { useToast } from "../../../components/ui/Toast.jsx";

export function useCalculations() {
  const [quarters, setQuarters] = useState([]);
  const [selectedQuarterId, setSelectedQuarterId] = useState(null);
  const [previewData, setPreviewData] = useState(null);
  const [savedRecords, setSavedRecords] = useState([]);
  const [isLoadingQuarters, setIsLoadingQuarters] = useState(true);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [isCommitting, setIsCommitting] = useState(false);
  const [error, setError] = useState(null);
  const toast = useToast();

  // Load available quarters
  const fetchQuarters = useCallback(async () => {
    setIsLoadingQuarters(true);
    setError(null);
    try {
      const data = await calculationApi.getQuarters();
      const list = data || [];
      setQuarters(list);
      // Select the latest ended quarter by default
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

  // Load preview data when selectedQuarterId changes
  const fetchPreview = useCallback(async (quarterId) => {
    if (!quarterId) return;
    setIsLoadingPreview(true);
    setError(null);
    try {
      const [previewRes, savedRes] = await Promise.all([
        calculationApi.getPreview(quarterId),
        calculationApi.getCalculations(quarterId).catch(() => ({ records: [] })),
      ]);
      setPreviewData(previewRes);
      setSavedRecords(savedRes?.records || []);
    } catch (err) {
      setError(err?.message || "Failed to load calculations for selected quarter.");
      setPreviewData(null);
    } finally {
      setIsLoadingPreview(false);
    }
  }, []);

  useEffect(() => {
    if (selectedQuarterId) {
      fetchPreview(selectedQuarterId);
    }
  }, [selectedQuarterId, fetchPreview]);

  // Commit calculation run
  const executeCalculationRun = async (notes = null) => {
    if (!selectedQuarterId) return;
    setIsCommitting(true);
    try {
      const res = await calculationApi.executeRun({
        quarterId: selectedQuarterId,
        notes,
      });
      toast.success(
        res.message || "Calculations successfully committed to database.",
        { title: "Calculations Committed" }
      );
      await fetchPreview(selectedQuarterId);
      return res;
    } catch (err) {
      toast.error(
        err?.message || "Failed to commit calculation run.",
        { title: "Commit Error" }
      );
      throw err;
    } finally {
      setIsCommitting(false);
    }
  };

  return {
    quarters,
    selectedQuarterId,
    setSelectedQuarterId,
    previewData,
    savedRecords,
    isLoadingQuarters,
    isLoadingPreview,
    isCommitting,
    error,
    refetch: () => fetchPreview(selectedQuarterId),
    executeCalculationRun,
  };
}
