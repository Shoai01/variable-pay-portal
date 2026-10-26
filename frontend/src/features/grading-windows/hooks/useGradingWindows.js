import { useState, useEffect, useCallback } from "react";
import { gradingWindowsApi } from "../api/gradingWindowsApi.js";
import { useToast } from "../../../components/ui/Toast.jsx";

/**
 * State for the Payroll grading window screen: the quarter list plus the
 * open and close actions, each followed by a reload so the table stays truthful.
 */
export function useGradingWindows() {
  const toast = useToast();
  const [quarters, setQuarters] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const load = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await gradingWindowsApi.getQuarters();
      setQuarters(data || []);
      setErrorMsg("");
    } catch (err) {
      setErrorMsg(err.message || "Failed to load grading windows.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (action) => {
    setIsSaving(true);
    setErrorMsg("");
    try {
      const res = await action();
      toast.success(res?.message || "Grading window updated.", {
        title: "Grading window updated",
      });
      await load();
      return true;
    } catch (err) {
      setErrorMsg(err.message || "The grading window could not be updated.");
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const openWindow = (args) => run(() => gradingWindowsApi.openWindow(args));
  const closeWindow = (args) => run(() => gradingWindowsApi.closeWindow(args));

  return {
    quarters,
    isLoading,
    isSaving,
    errorMsg,
    clearMessages: () => setErrorMsg(""),
    openWindow,
    closeWindow,
    reload: load,
  };
}
