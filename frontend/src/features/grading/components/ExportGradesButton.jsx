import React, { useState } from "react";
import { Download } from "lucide-react";
import { Button } from "../../../components/ui/Button.jsx";
import { useToast } from "../../../components/ui/Toast.jsx";
import { gradingApi } from "../api/gradingApi.js";

/** Payroll download of the selected quarter's submitted grades. */
export function ExportGradesButton({ quarter, disabled = false, className }) {
  const toast = useToast();
  const [isExporting, setIsExporting] = useState(false);

  const handleExport = async () => {
    setIsExporting(true);
    try {
      await gradingApi.downloadGradeExport(
        quarter.id,
        `${quarter.financial_year} ${quarter.quarter}`,
      );
    } catch (err) {
      toast.error(err.message || "Could not export grades.", {
        title: "Export failed",
      });
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <Button
      variant="outline"
      size="sm"
      className={className}
      onClick={handleExport}
      disabled={disabled || !quarter}
      isLoading={isExporting}
      icon={Download}
    >
      Export Grades
    </Button>
  );
}
