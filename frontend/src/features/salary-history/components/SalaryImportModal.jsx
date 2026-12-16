import React, { useState, useRef } from "react";
import {
  UploadCloud,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ArrowRight,
  Download,
} from "lucide-react";
import { Modal } from "../../../components/ui/Modal.jsx";
import { Button } from "../../../components/ui/Button.jsx";
import { Alert } from "../../../components/ui/Alert.jsx";
import { Pagination } from "../../../components/data-table/Pagination.jsx";
import { useClientPagination } from "../../../lib/hooks/useClientPagination.js";
import { formatCurrency, formatPercentage } from "../../../lib/formatters.js";
import { salaryHistoryApi } from "../api/salaryHistoryApi.js";
import { tableHeadRow, tableTh, tableBody } from "../../../components/data-table/tableStyles.js";

export function SalaryImportModal({
  isOpen,
  onClose,
  onSuccess,
  onImportSuccess,
}) {
  const [step, setStep] = useState("upload"); // 'upload' | 'preview' | 'committing' | 'success'
  const [file, setFile] = useState(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [isDownloadingTemplate, setIsDownloadingTemplate] = useState(false);
  const [previewData, setPreviewData] = useState(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [commitResult, setCommitResult] = useState(null);
  const fileInputRef = useRef(null);

  const { pageItems: previewRows, paginationProps: previewPagination } =
    useClientPagination(previewData?.rows || [], {
      initialPageSize: 10,
      resetKey: file?.name || "",
    });

  const resetState = () => {
    setStep("upload");
    setFile(null);
    setPreviewData(null);
    setErrorMsg("");
    setCommitResult(null);
  };

  const handleClose = () => {
    resetState();
    onClose();
  };

  const handleDownloadTemplate = async () => {
    try {
      setIsDownloadingTemplate(true);
      setErrorMsg("");
      await salaryHistoryApi.downloadSalaryTemplate();
    } catch (err) {
      setErrorMsg(err.message || "Failed to download sample salary template.");
    } finally {
      setIsDownloadingTemplate(false);
    }
  };

  const handleFileSelected = async (selectedFile) => {
    if (!selectedFile) return;

    const validExtensions = [".xlsx", ".xlsm", ".csv"];
    const isSupported = validExtensions.some((ext) =>
      selectedFile.name.toLowerCase().endsWith(ext),
    );

    if (!isSupported) {
      setErrorMsg("Please select a valid .xlsx, .xlsm, or .csv file.");
      return;
    }

    setFile(selectedFile);
    setErrorMsg("");
    setIsLoadingPreview(true);

    try {
      const preview = await salaryHistoryApi.previewSalaryImport(selectedFile);
      setPreviewData(preview);
      setStep("preview");
    } catch (err) {
      setErrorMsg(err.message || "Failed to parse salary import file.");
    } finally {
      setIsLoadingPreview(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileSelected(e.dataTransfer.files[0]);
    }
  };

  const handleCommit = async () => {
    if (!previewData || !previewData.rows) return;

    // Filter only valid rows for submission
    const validRows = previewData.rows
      .filter((r) => r.is_valid)
      .map((r) => ({
        eid: r.eid,
        financial_year: r.financial_year,
        salary_amount: r.salary_amount,
        increment_percentage: r.increment_percentage,
        effective_date: r.effective_date,
      }));

    if (validRows.length === 0) {
      setErrorMsg("There are no valid rows to import.");
      return;
    }

    setStep("committing");
    setErrorMsg("");

    try {
      const result = await salaryHistoryApi.commitSalaryImport(validRows);
      setCommitResult(result);
      setStep("success");
      const notifySuccess = onSuccess || onImportSuccess;
      if (notifySuccess) notifySuccess();
    } catch (err) {
      setErrorMsg(
        err.message || "Transaction failed while committing salary records.",
      );
      setStep("preview");
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title="Import Salary Increment History"
      description="Upload an Excel workbook (.xlsx) or CSV file to add or update employee salary progression records."
      maxWidth="max-w-4xl"
    >
      <div className="space-y-4">
        {errorMsg && (
          <Alert variant="error" title="Import Error">
            {errorMsg}
          </Alert>
        )}

        {/* STEP 1: Upload */}
        {step === "upload" && (
          <div className="space-y-4">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragOver(true);
              }}
              onDragLeave={() => setIsDragOver(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-lg p-8 sm:p-12 text-center cursor-pointer transition-colors ${
                isDragOver
                  ? "border-brand bg-brand/10"
                  : "border-line-strong hover:border-content-muted bg-surface-sunken/50"
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xlsm,.csv"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.[0]) {
                    handleFileSelected(e.target.files[0]);
                  }
                }}
              />

              {isLoadingPreview ? (
                <div className="flex flex-col items-center justify-center space-y-2 text-content-muted">
                  <Loader2 className="w-8 h-8 animate-spin text-brand-fg" />
                  <p className="text-sm font-medium">
                    Validating workbook structure and employee records...
                  </p>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center space-y-3">
                  <div className="w-12 h-12 rounded-full bg-surface-sunken flex items-center justify-center text-content-secondary">
                    <UploadCloud className="w-6 h-6 text-brand-fg" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-content-primary">
                      Click to browse or drag and drop your salary file here
                    </p>
                    <p className="text-xs text-content-muted mt-1">
                      Supports Excel (.xlsx, .xlsm) and CSV files up to 5MB (max 5,000 rows).
                    </p>
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between p-3.5 bg-surface-sunken rounded-md border border-line text-xs text-content-secondary gap-3">
              <div className="space-y-1">
                <p className="font-semibold text-content-primary">
                  Workbook & Column Structure:
                </p>
                <p className="text-xs text-content-secondary">
                  Separate tabs per financial year (e.g. FY24, FY25, FY26) or a single sheet with a Financial Year column.
                </p>
                <p className="font-mono text-xs text-content-muted">
                  Columns: EID, Base Salary, Increment % (Optional), Effective Date
                </p>
              </div>

              <Button
                variant="outline"
                size="sm"
                onClick={handleDownloadTemplate}
                disabled={isDownloadingTemplate}
                icon={Download}
                className="shrink-0 text-xs font-semibold"
              >
                {isDownloadingTemplate ? "Downloading..." : "Download Sample Template"}
              </Button>
            </div>
          </div>
        )}

        {/* STEP 2: Preview */}
        {step === "preview" && previewData && (
          <div className="space-y-4">
            {/* KPI Badges */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="p-3 rounded-md border border-line bg-surface-sunken">
                <p className="text-xs text-content-muted uppercase tracking-wide">
                  Total Rows
                </p>
                <p className="text-lg font-bold text-content-primary">
                  {previewData.total_rows}
                </p>
              </div>
              <div className="p-3 rounded-md border border-status-success/30 bg-status-success/50">
                <p className="text-xs text-status-success-fg uppercase tracking-wide">
                  Valid Rows
                </p>
                <p className="text-lg font-bold text-status-success-fg">
                  {previewData.valid_rows}
                </p>
              </div>
              <div className="p-3 rounded-md border border-status-info/30 bg-status-info/50">
                <p className="text-xs text-status-info-fg uppercase tracking-wide">
                  New Records
                </p>
                <p className="text-lg font-bold text-status-info-fg">
                  {previewData.creates_count}
                </p>
              </div>
              <div className="p-3 rounded-md border border-status-warning/30 bg-status-warning/50">
                <p className="text-xs text-status-warning-fg uppercase tracking-wide">
                  Updates
                </p>
                <p className="text-lg font-bold text-status-warning-fg">
                  {previewData.updates_count}
                </p>
              </div>
            </div>

            {previewData.invalid_rows > 0 && (
              <Alert variant="warning" title="Validation Notice">
                {previewData.invalid_rows} row(s) contain validation errors and will be skipped during import.
              </Alert>
            )}

            {/* Scrollable Preview Table */}
            <div className="max-h-72 overflow-y-auto rounded-md border border-line bg-surface-panel">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="sticky top-0 z-10 bg-surface-sunken">
                  <tr className={tableHeadRow}>
                    <th className={`${tableTh}`}>Row</th>
                    <th className={`${tableTh}`}>EID</th>
                    <th className={`${tableTh}`}>Name</th>
                    <th className={`${tableTh}`}>FY</th>
                    <th className={`${tableTh} text-right`}>Salary Amount</th>
                    <th className={`${tableTh} text-right`}>Increment %</th>
                    <th className={`${tableTh}`}>Effective Date</th>
                    <th className={`${tableTh}`}>Status / Action</th>
                  </tr>
                </thead>
                <tbody className={tableBody}>
                  {previewRows.map((row) => (
                    <tr
                      key={`preview-${row.row_number}`}
                      className={
                        row.is_valid ? "hover:bg-surface-raised/60" : "bg-status-error/30"
                      }
                    >
                      <td className="px-3 py-2 font-mono text-content-muted">
                        {row.row_number}
                      </td>
                      <td className="px-3 py-2 font-mono font-medium text-content-primary">
                        {row.eid}
                      </td>
                      <td className="px-3 py-2 text-content-primary">
                        {row.employee_name || "-"}
                      </td>
                      <td className="px-3 py-2 font-semibold text-content-primary">
                        {row.financial_year}
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-content-primary font-medium">
                        {row.salary_amount ? formatCurrency(row.salary_amount) : "-"}
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-content-secondary">
                        {row.increment_percentage !== null && row.increment_percentage !== undefined
                          ? `+${formatPercentage(row.increment_percentage, 1)}`
                          : "-"}
                      </td>
                      <td className="px-3 py-2 text-content-secondary">
                        {row.effective_date || "N/A"}
                      </td>
                      <td className="px-3 py-2">
                        {row.is_valid ? (
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold ${
                              row.action === "create"
                                ? "bg-status-info/15 text-status-info-fg"
                                : "bg-status-warning/15 text-status-warning-fg"
                            }`}
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            {row.action === "create" ? "Create" : "Update"}
                          </span>
                        ) : (
                          <span
                            title={row.errors.join(", ")}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold bg-status-error/15 text-status-error-fg cursor-help"
                          >
                            <AlertCircle className="w-3 h-3" />
                            {row.errors[0]}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <Pagination
              {...previewPagination}
              pageSizeOptions={[10, 25, 50, 100]}
              hideIfSinglePage
              compact
            />

            {/* Actions */}
            <div className="flex items-center justify-between pt-2 border-t border-line">
              <Button variant="outline" size="sm" onClick={resetState}>
                Upload Another File
              </Button>
              <div className="flex items-center gap-2">
                <Button variant="ghost" size="sm" onClick={handleClose}>
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={handleCommit}
                  disabled={previewData.valid_rows === 0}
                  icon={ArrowRight}
                  iconPosition="right"
                >
                  Commit {previewData.valid_rows} Valid Records
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* STEP 3: Committing State */}
        {step === "committing" && (
          <div className="py-12 flex flex-col items-center justify-center space-y-3 text-center">
            <Loader2 className="w-10 h-10 animate-spin text-brand-fg" />
            <h4 className="text-sm font-semibold text-content-primary">
              Committing Salary Progression Records...
            </h4>
            <p className="text-xs text-content-muted">
              Writing compensation history records and generating an immutable audit trail in the database.
            </p>
          </div>
        )}

        {/* STEP 4: Success State */}
        {step === "success" && commitResult && (
          <div className="py-8 flex flex-col items-center justify-center space-y-4 text-center">
            <div className="w-12 h-12 rounded-full bg-status-success/15 flex items-center justify-center text-status-success-fg shadow-sm">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <div>
              <h4 className="text-base font-semibold text-content-primary">
                Salary History Imported Successfully
              </h4>
              <p className="text-xs text-content-secondary mt-1 max-w-md">
                {commitResult.message}
              </p>
            </div>
            <div className="pt-2">
              <Button variant="primary" size="sm" onClick={handleClose}>
                Done
              </Button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
