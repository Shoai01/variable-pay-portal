import React, { useState, useRef } from "react";
import {
  X,
  Upload,
  FileSpreadsheet,
  Download,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  Eye,
  EyeOff,
  UserCheck,
  RefreshCw,
  Users,
} from "lucide-react";
import { Button } from "../../../components/ui/Button.jsx";
import { Alert } from "../../../components/ui/Alert.jsx";
import { Badge } from "../../../components/ui/Badge.jsx";
import { Pagination } from "../../../components/data-table/Pagination.jsx";
import { useClientPagination } from "../../../lib/hooks/useClientPagination.js";
import { userApi } from "../api/userApi.js";
import { useToast } from "../../../components/ui/Toast.jsx";

export function ManagerImportModal({ isOpen, onClose, onImportSuccess }) {
  const [stage, setStage] = useState("upload"); // "upload" | "preview" | "success"
  const [file, setFile] = useState(null);
  const [isParsing, setIsParsing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const toast = useToast();
  const [errorMsg, setErrorMsg] = useState(null);

  // Preview state
  const [previewData, setPreviewData] = useState(null);

  // Success state
  const [commitResult, setCommitResult] = useState(null);
  const [copiedKey, setCopiedKey] = useState(null);
  const [revealedPasswords, setRevealedPasswords] = useState({});

  const { pageItems: previewRows, paginationProps: previewPagination } =
    useClientPagination(previewData?.rows || [], {
      initialPageSize: 10,
      resetKey: file?.name || "",
    });
  const { pageItems: credentialRows, paginationProps: credentialPagination } =
    useClientPagination(commitResult?.managers || [], {
      initialPageSize: 10,
      resetKey: commitResult?.message || "",
    });

  const fileInputRef = useRef(null);

  if (!isOpen) return null;

  const resetState = () => {
    setStage("upload");
    setFile(null);
    setIsParsing(false);
    setIsSubmitting(false);
    setIsDownloading(false);
    setErrorMsg(null);
    setPreviewData(null);
    setCommitResult(null);
    setCopiedKey(null);
    setRevealedPasswords({});
  };

  const handleClose = () => {
    resetState();
    onClose();
  };

  const handleFileChange = (e) => {
    const selected = e.target.files?.[0];
    if (selected) {
      setFile(selected);
      setErrorMsg(null);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    const dropped = e.dataTransfer.files?.[0];
    if (dropped) {
      setFile(dropped);
      setErrorMsg(null);
    }
  };

  const handleDownloadTemplate = async () => {
    try {
      setErrorMsg(null);
      await userApi.downloadManagerTemplate();
    } catch (err) {
      setErrorMsg(err.message || "Failed to download manager template.");
    }
  };

  const handleParseFile = async () => {
    if (!file) {
      setErrorMsg(
        "Please select a spreadsheet file (.xlsx or .csv) to continue.",
      );
      return;
    }

    try {
      setIsParsing(true);
      setErrorMsg(null);
      const res = await userApi.previewManagerImport(file);
      setPreviewData(res);
      setStage("preview");
    } catch (err) {
      setErrorMsg(err.message || "Failed to parse and validate spreadsheet.");
    } finally {
      setIsParsing(false);
    }
  };

  const handleCommitImport = async () => {
    if (!previewData || !previewData.rows) return;

    try {
      setIsSubmitting(true);
      setErrorMsg(null);
      const res = await userApi.commitManagerImport(previewData.rows);
      setCommitResult(res);
      setStage("success");
      if (onImportSuccess) {
        onImportSuccess();
      }
    } catch (err) {
      setErrorMsg(err.message || "Failed to provision manager accounts.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDownloadCredentials = async () => {
    if (!commitResult || !commitResult.managers) return;
    try {
      setIsDownloading(true);
      await userApi.exportManagerCredentials(commitResult.managers);
      toast.success("The credentials workbook was downloaded.", {
        title: "Credentials exported",
      });
    } catch (err) {
      toast.error(err.message || "Failed to export credentials workbook.", {
        title: "Export failed",
      });
    } finally {
      setIsDownloading(false);
    }
  };

  const copyToClipboard = (text, key) => {
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2500);
    }
  };

  const togglePasswordVisibility = (id) => {
    setRevealedPasswords((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="manager-import-title"
    >
      <div className="relative w-full max-w-4xl max-h-[90vh] flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/50 rounded-lg text-emerald-600 dark:text-emerald-400">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h2
                id="manager-import-title"
                className="text-base font-semibold text-slate-900 dark:text-slate-100"
              >
                Bulk Manager Provisioning
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Upload manager roster, create credentials, and link assigned
                employees
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label="Close dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {errorMsg && (
            <Alert variant="danger" title="Operation Error">
              {errorMsg}
            </Alert>
          )}

          {/* STAGE 1: Upload File */}
          {stage === "upload" && (
            <div className="space-y-5">
              <div className="p-4 rounded-lg bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/40 text-xs text-blue-900 dark:text-blue-200 space-y-1.5">
                <div className="font-semibold flex items-center gap-1.5">
                  <UserCheck className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  Development Credential Notice
                </div>
                <p>
                  Direct email dispatch (SMTP) is currently disabled.
                  Provisioned accounts will generate randomized temporary
                  passwords and one-time activation links exported into a
                  downloadable credentials workbook.
                </p>
              </div>

              {/* Drag and Drop Zone */}
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-colors ${
                  file
                    ? "border-emerald-500 bg-emerald-50/30 dark:bg-emerald-950/20"
                    : "border-slate-300 dark:border-slate-700 hover:border-slate-400 bg-slate-50/50 dark:bg-slate-800/20"
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  className="hidden"
                  onChange={handleFileChange}
                />
                <div className="flex flex-col items-center justify-center gap-2.5">
                  <div className="p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-full shadow-sm text-slate-600 dark:text-slate-300">
                    <Upload className="w-6 h-6" />
                  </div>
                  <div>
                    <span className="font-semibold text-slate-900 dark:text-slate-100 text-sm">
                      Click to choose file
                    </span>{" "}
                    <span className="text-slate-500 text-xs">
                      or drag and drop
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">
                    Supports Microsoft Excel (.xlsx) or CSV files up to 5MB
                  </p>
                </div>
              </div>

              {/* Selected File Card */}
              {file && (
                <div className="flex items-center justify-between p-3.5 bg-slate-100 dark:bg-slate-800/80 rounded-lg border border-slate-200 dark:border-slate-700">
                  <div className="flex items-center gap-3">
                    <FileSpreadsheet className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                    <div>
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                        {file.name}
                      </p>
                      <p className="text-xs text-slate-500">
                        {(file.size / 1024).toFixed(1)} KB
                      </p>
                    </div>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      setFile(null);
                    }}
                    className="h-7 px-2 text-xs"
                  >
                    Remove
                  </Button>
                </div>
              )}

              {/* Download Template helper */}
              <div className="flex items-center justify-between pt-2">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Need the expected column structure?
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleDownloadTemplate}
                  icon={Download}
                  className="text-xs h-8"
                >
                  Download Sample Template (.xlsx)
                </Button>
              </div>
            </div>
          )}

          {/* STAGE 2: Preview & Validation */}
          {stage === "preview" && previewData && (
            <div className="space-y-4">
              {/* Summary KPIs */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg">
                  <div className="text-xs text-slate-500">Total Rows</div>
                  <div className="text-lg font-bold text-slate-900 dark:text-slate-100">
                    {previewData.total_rows}
                  </div>
                </div>
                <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-lg">
                  <div className="text-xs text-emerald-600 dark:text-emerald-400">
                    Valid Managers
                  </div>
                  <div className="text-lg font-bold text-emerald-700 dark:text-emerald-300">
                    {previewData.valid_rows}
                  </div>
                </div>
                <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-lg">
                  <div className="text-xs text-rose-600 dark:text-rose-400">
                    Errors Detected
                  </div>
                  <div className="text-lg font-bold text-rose-700 dark:text-rose-300">
                    {previewData.error_rows}
                  </div>
                </div>
                <div className="p-3 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 rounded-lg">
                  <div className="text-xs text-blue-600 dark:text-blue-400">
                    New Accounts
                  </div>
                  <div className="text-lg font-bold text-blue-700 dark:text-blue-300">
                    {previewData.new_managers_count}
                  </div>
                </div>
              </div>

              {/* Data Table */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                <div className="max-h-64 overflow-y-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-800/80 sticky top-0 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-semibold">
                      <tr>
                        <th className="px-3 py-2.5 w-12 text-center">Row</th>
                        <th className="px-3 py-2.5">Manager Name</th>
                        <th className="px-3 py-2.5">Email</th>
                        <th className="px-3 py-2.5">Username</th>
                        <th className="px-3 py-2.5">Action</th>
                        <th className="px-3 py-2.5">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {previewRows.map((row) => (
                        <tr
                          key={row.row_number}
                          className={
                            row.is_valid
                              ? "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                              : "bg-rose-50/30 dark:bg-rose-950/20"
                          }
                        >
                          <td className="px-3 py-2 text-center text-slate-400 font-mono">
                            {row.row_number}
                          </td>
                          <td className="px-3 py-2 font-medium text-slate-900 dark:text-slate-100">
                            {row.full_name || "(Blank)"}
                          </td>
                          <td className="px-3 py-2 font-mono text-slate-600 dark:text-slate-300">
                            {row.email || "(Blank)"}
                          </td>
                          <td className="px-3 py-2 font-mono text-slate-500">
                            {row.username || "Auto"}
                          </td>
                          <td className="px-3 py-2">
                            <Badge
                              variant={
                                row.action === "CREATE" ? "success" : "info"
                              }
                              size="sm"
                            >
                              {row.action === "CREATE" ? "New" : "Update"}
                            </Badge>
                          </td>
                          <td className="px-3 py-2">
                            {row.is_valid ? (
                              <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                                <CheckCircle2 className="w-3.5 h-3.5" /> Valid
                              </span>
                            ) : (
                              <span
                                className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400 font-medium"
                                title={row.errors?.join("; ")}
                              >
                                <AlertCircle className="w-3.5 h-3.5" />
                                {row.errors?.[0] || "Invalid"}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
              <Pagination
                {...previewPagination}
                pageSizeOptions={[10, 25, 50, 100]}
                hideIfSinglePage
                compact
              />
            </div>
          )}

          {/* STAGE 3: Provisioned Credentials & Download */}
          {stage === "success" && commitResult && (
            <div className="space-y-4">
              <div className="p-4 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 space-y-2">
                <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-200 font-semibold text-sm">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                  {commitResult.message}
                </div>
                <p className="text-xs text-emerald-700 dark:text-emerald-300">
                  Credentials and one-time activation links have been issued
                  below. Download the workbook to distribute login details to
                  managers.
                </p>
                <div className="pt-2">
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={handleDownloadCredentials}
                    disabled={isDownloading}
                    icon={Download}
                    className="h-9 px-4 font-semibold"
                  >
                    {isDownloading
                      ? "Generating..."
                      : "Download Credentials Workbook (.xlsx)"}
                  </Button>
                </div>
              </div>

              {/* Quick View Credentials Table */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                <div className="max-h-72 overflow-y-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-800/80 sticky top-0 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-semibold">
                      <tr>
                        <th className="px-3 py-2.5">Manager</th>
                        <th className="px-3 py-2.5">Username</th>
                        <th className="px-3 py-2.5">Temp Password</th>
                        <th className="px-3 py-2.5">Activation Link</th>
                        <th className="px-3 py-2.5 text-center">
                          Direct Reports
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {credentialRows.map((mgr) => (
                        <tr
                          key={mgr.id}
                          className="hover:bg-slate-50 dark:hover:bg-slate-800/40"
                        >
                          <td className="px-3 py-2">
                            <div className="font-medium text-slate-900 dark:text-slate-100">
                              {mgr.full_name}
                            </div>
                            <div className="text-[11px] font-mono text-slate-500">
                              {mgr.email}
                            </div>
                          </td>
                          <td className="px-3 py-2 font-mono font-medium text-slate-800 dark:text-slate-200">
                            {mgr.username}
                          </td>
                          <td className="px-3 py-2">
                            <div className="flex items-center gap-1.5 font-mono">
                              <span className="bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded text-[11px]">
                                {revealedPasswords[mgr.id]
                                  ? mgr.temporary_password
                                  : "••••••••••••"}
                              </span>
                              <button
                                type="button"
                                onClick={() => togglePasswordVisibility(mgr.id)}
                                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                                title={
                                  revealedPasswords[mgr.id] ? "Hide" : "Show"
                                }
                              >
                                {revealedPasswords[mgr.id] ? (
                                  <EyeOff className="w-3.5 h-3.5" />
                                ) : (
                                  <Eye className="w-3.5 h-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  copyToClipboard(
                                    mgr.temporary_password,
                                    `pw-${mgr.id}`,
                                  )
                                }
                                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                                title="Copy password"
                              >
                                {copiedKey === `pw-${mgr.id}` ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          </td>
                          <td className="px-3 py-2">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate max-w-[200px] text-blue-600 dark:text-blue-400 font-mono text-[11px]">
                                {mgr.activation_link}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  copyToClipboard(
                                    mgr.activation_link,
                                    `link-${mgr.id}`,
                                  )
                                }
                                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                                title="Copy activation link"
                              >
                                {copiedKey === `link-${mgr.id}` ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          </td>
                          <td className="px-3 py-2 text-center">
                            <Badge
                              variant={
                                mgr.linked_employees_count > 0
                                  ? "success"
                                  : "neutral"
                              }
                              size="sm"
                            >
                              {mgr.linked_employees_count} linked
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
              <Pagination
                {...credentialPagination}
                pageSizeOptions={[10, 25, 50, 100]}
                hideIfSinglePage
                compact
              />
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40">
          {stage === "upload" && (
            <>
              <Button variant="outline" size="sm" onClick={handleClose}>
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={handleParseFile}
                disabled={!file || isParsing}
                icon={isParsing ? RefreshCw : Upload}
                className={isParsing ? "animate-spin" : ""}
              >
                {isParsing ? "Parsing Roster..." : "Parse Spreadsheet"}
              </Button>
            </>
          )}

          {stage === "preview" && (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setStage("upload")}
                disabled={isSubmitting}
              >
                Back to Upload
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={handleCommitImport}
                disabled={
                  isSubmitting || !previewData || previewData.valid_rows === 0
                }
                icon={isSubmitting ? RefreshCw : CheckCircle2}
                className={isSubmitting ? "animate-pulse" : ""}
              >
                {isSubmitting
                  ? "Provisioning..."
                  : `Confirm & Provision (${previewData?.valid_rows || 0} Managers)`}
              </Button>
            </>
          )}

          {stage === "success" && (
            <>
              <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                Accounts ready for operational grading
              </div>
              <Button variant="primary" size="sm" onClick={handleClose}>
                Done & View Users
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
