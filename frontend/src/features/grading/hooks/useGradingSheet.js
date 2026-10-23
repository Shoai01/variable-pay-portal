import { useState, useEffect, useCallback } from "react";
import { useAuth } from "../../../lib/auth/AuthContext.jsx";
import { gradingApi } from "../api/gradingApi.js";

/**
 * Custom hook encapsulating quarterly grading business logic and state.
 * Separates data fetching, state transitions, and validation from UI presentation.
 */
export function useGradingSheet() {
  const { user } = useAuth();
  const isManager = user?.role === "Manager";

  const [quarters, setQuarters] = useState([]);
  const [selectedQuarterId, setSelectedQuarterId] = useState(null);
  const [sheetData, setSheetData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  // Map employee_id -> { grade, not_payable_reason, touched }
  const [gradeEdits, setGradeEdits] = useState({});

  const loadSheet = useCallback(async (quarterId = null) => {
    setIsLoading(true);
    setErrorMsg("");
    try {
      const data = await gradingApi.getGradingSheet(quarterId);
      setSheetData(data);
      if (data.available_quarters) {
        setQuarters(data.available_quarters);
      }
      if (data.quarter) {
        setSelectedQuarterId(data.quarter.id);
      }

      // Populate local edits from sheet
      const initialEdits = {};
      (data.employees || []).forEach((emp) => {
        initialEdits[emp.employee_id] = {
          grade: emp.grade || "",
          not_payable_reason: emp.not_payable_reason || "",
          touched: false,
        };
      });
      setGradeEdits(initialEdits);
    } catch (err) {
      setErrorMsg(err.message || "Failed to load quarterly grading sheet.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSheet();
  }, [loadSheet]);

  const changeQuarter = (quarterId) => {
    setSelectedQuarterId(quarterId);
    setSuccessMsg("");
    loadSheet(quarterId);
  };

  const updateGrade = (employeeId, value) => {
    const emp = (sheetData?.employees || []).find(
      (e) => e.employee_id === employeeId,
    );
    if (isManager && emp?.status === "Submitted") {
      return;
    }
    setGradeEdits((prev) => ({
      ...prev,
      [employeeId]: {
        ...prev[employeeId],
        grade: value,
        not_payable_reason:
          value === "Not Payable"
            ? prev[employeeId]?.not_payable_reason || ""
            : "",
        touched: true,
      },
    }));
  };

  const updateReason = (employeeId, reason) => {
    const emp = (sheetData?.employees || []).find(
      (e) => e.employee_id === employeeId,
    );
    if (isManager && emp?.status === "Submitted") {
      return;
    }
    setGradeEdits((prev) => ({
      ...prev,
      [employeeId]: {
        ...prev[employeeId],
        not_payable_reason: reason,
        touched: true,
      },
    }));
  };

  const saveGrades = async (status) => {
    if (!sheetData?.quarter?.id) return;
    setErrorMsg("");
    setSuccessMsg("");

    const items = [];
    const validationErrors = [];

    (sheetData.employees || []).forEach((emp) => {
      const isAlreadySubmitted = emp.status === "Submitted";
      if (isManager && isAlreadySubmitted) {
        // Submitted grades are locked and excluded from further manager updates
        return;
      }

      const edit = gradeEdits[emp.employee_id];
      const grade = edit?.grade || emp.grade;
      const reason = edit?.not_payable_reason || emp.not_payable_reason || "";

      if (grade === "Not Payable" && !reason.trim()) {
        validationErrors.push(
          `A non-empty reason is mandatory for ${emp.employee_name} (${emp.eid}) under "Not Payable".`,
        );
      }

      if (grade) {
        items.push({
          employee_id: emp.employee_id,
          grade: grade,
          not_payable_reason: grade === "Not Payable" ? reason.trim() : null,
        });
      }
    });

    if (validationErrors.length > 0) {
      setErrorMsg(validationErrors[0]);
      return false;
    }

    if (items.length === 0) {
      if (
        isManager &&
        (sheetData.employees || []).some((e) => e.status === "Submitted")
      ) {
        setErrorMsg(
          "All selected employee grades have already been submitted and finalized.",
        );
      } else {
        setErrorMsg("Please select at least one employee grade before saving.");
      }
      return false;
    }

    setIsSaving(true);
    try {
      const res = await gradingApi.saveGrades({
        quarterId: sheetData.quarter.id,
        status,
        items,
      });
      setSuccessMsg(res.message || "Grades saved successfully.");
      await loadSheet(sheetData.quarter.id);
      return true;
    } catch (err) {
      setErrorMsg(err.message || "Failed to save grades.");
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const quarter = sheetData?.quarter;
  const isWindowOpen = quarter?.is_window_open ?? false;
  const daysLeft = quarter?.days_remaining;
  const canEdit = sheetData?.can_submit ?? false;

  return {
    quarters,
    selectedQuarterId,
    sheetData,
    employees: sheetData?.employees || [],
    quarter,
    isWindowOpen,
    daysLeft,
    canEdit,
    isLoading,
    isSaving,
    errorMsg,
    successMsg,
    gradeEdits,
    changeQuarter,
    updateGrade,
    updateReason,
    saveGrades,
    reload: () => loadSheet(selectedQuarterId),
    clearAlerts: () => {
      setErrorMsg("");
      setSuccessMsg("");
    },
  };
}
