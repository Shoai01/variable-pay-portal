import React, { useState } from "react";
import {
  FileText,
  Plus,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Scale,
  Calendar,
  Percent,
  Layers,
  ArrowRight,
  ShieldCheck,
  Check,
} from "lucide-react";
import { usePolicy } from "../hooks/usePolicy.js";
import { Button } from "../../../components/ui/Button.jsx";
import { Card, CardHeader, CardTitle, CardContent } from "../../../components/ui/Card.jsx";
import { Badge } from "../../../components/ui/Badge.jsx";
import { Alert } from "../../../components/ui/Alert.jsx";
import { Modal } from "../../../components/ui/Modal.jsx";
import { formatDate, formatDateTime, formatPercentage } from "../../../lib/formatters.js";
import { CreatePolicyModal } from "./CreatePolicyModal.jsx";

export function PolicyManagementView() {
  const {
    policies,
    activePolicy,
    isLoading,
    isSaving,
    error,
    createPolicy,
    activatePolicy,
    refetch,
  } = usePolicy();

  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [activatingPolicy, setActivatingPolicy] = useState(null);

  const handleConfirmActivate = async () => {
    if (!activatingPolicy) return;
    try {
      await activatePolicy(activatingPolicy.id);
      setActivatingPolicy(null);
    } catch {
      // toast is already handled in hook
    }
  };

  if (isLoading && policies.length === 0) {
    return (
      <div className="py-24 flex flex-col items-center justify-center gap-3 text-slate-500">
        <div className="w-8 h-8 border-2 border-slate-300 border-t-[#F26522] rounded-full animate-spin" />
        <span className="text-sm font-medium">Loading variable pay policies...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-[var(--color-border)]">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-[var(--color-text-primary)]">
              Policy Management
            </h1>
            {activePolicy && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded text-xs font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
                Active: {activePolicy.version}
              </span>
            )}
          </div>
          <p className="text-xs text-[var(--color-text-secondary)] mt-1">
            Configure approved performance grade factors, component weightings, and proration rules governing automated payout calculations.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={refetch}
            icon={RefreshCw}
            className="text-xs"
          >
            Refresh
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => setIsCreateModalOpen(true)}
            icon={Plus}
            className="text-xs font-semibold"
          >
            Draft New Version
          </Button>
        </div>
      </div>

      {error && (
        <Alert variant="error" title="Policy Error">
          {error}
        </Alert>
      )}

      {/* Active Policy Highlight Card */}
      {activePolicy ? (
        <Card className="bg-[var(--color-bg-panel)] border-[var(--color-border)] p-5">
          <CardHeader className="p-0 pb-4 border-b border-[var(--color-border)]/60 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[#F26522]" />
                <CardTitle className="text-base font-bold text-[var(--color-text-primary)]">
                  {activePolicy.name} ({activePolicy.version})
                </CardTitle>
                <Badge variant="success" size="sm">
                  Active
                </Badge>
              </div>
              <p className="text-xs text-[var(--color-text-secondary)] mt-1">
                {activePolicy.description || "Active corporate variable compensation policy."}
              </p>
            </div>

            <div className="text-xs text-[var(--color-text-muted)] text-left sm:text-right">
              <div>Effective from: <strong>{formatDate(activePolicy.effective_from)}</strong></div>
              <div>Approved by: <strong>{activePolicy.creator_name || "Payroll"}</strong></div>
            </div>
          </CardHeader>

          <CardContent className="p-0 pt-4 space-y-5">
            {/* 4 Summary Stat Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-app)]/40">
                <div className="text-[11px] font-medium text-[var(--color-text-secondary)] flex items-center justify-between">
                  <span>Individual Grade</span>
                  <Scale className="w-3.5 h-3.5 text-blue-500" />
                </div>
                <div className="text-xl font-bold text-[var(--color-text-primary)] mt-1 font-mono">
                  {formatPercentage(activePolicy.individual_weight_percentage, 0)}
                </div>
                <div className="text-[10px] text-[var(--color-text-muted)] mt-0.5">
                  Manager evaluation weight
                </div>
              </div>

              <div className="p-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-app)]/40">
                <div className="text-[11px] font-medium text-[var(--color-text-secondary)] flex items-center justify-between">
                  <span>Company Performance</span>
                  <Layers className="w-3.5 h-3.5 text-[#F26522]" />
                </div>
                <div className="text-xl font-bold text-[var(--color-text-primary)] mt-1 font-mono">
                  {formatPercentage(activePolicy.company_weight_percentage, 0)}
                </div>
                <div className="text-[10px] text-[var(--color-text-muted)] mt-0.5">
                  Organizational KPI weight
                </div>
              </div>

              <div className="p-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-app)]/40">
                <div className="text-[11px] font-medium text-[var(--color-text-secondary)] flex items-center justify-between">
                  <span>Target Variable</span>
                  <Percent className="w-3.5 h-3.5 text-amber-500" />
                </div>
                <div className="text-xl font-bold text-[var(--color-text-primary)] mt-1 font-mono">
                  {formatPercentage(activePolicy.target_variable_percentage, 1)}
                </div>
                <div className="text-[10px] text-[var(--color-text-muted)] mt-0.5">
                  Of annual base CTC
                </div>
              </div>

              <div className="p-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-app)]/40">
                <div className="text-[11px] font-medium text-[var(--color-text-secondary)] flex items-center justify-between">
                  <span>Proration Method</span>
                  <Calendar className="w-3.5 h-3.5 text-slate-500" />
                </div>
                <div className="text-sm font-bold text-[var(--color-text-primary)] mt-1 capitalize">
                  {activePolicy.proration_method?.replace("_", " ") || "Calendar Days"}
                </div>
                <div className="text-[10px] text-[var(--color-text-muted)] mt-0.5">
                  {activePolicy.resigned_employee_eligible ? "Resigned eligible" : "Resigned excluded"}
                </div>
              </div>
            </div>

            {/* Performance Grade Multiplier Breakdown */}
            <div className="space-y-2">
              <span className="text-xs font-semibold text-[var(--color-text-primary)]">
                Grade Payout Multipliers:
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {activePolicy.grade_rules?.map((gr) => (
                  <div
                    key={gr.grade}
                    className="p-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-bg-app)]/60 text-center"
                  >
                    <div className="text-xs font-semibold text-[var(--color-text-secondary)]">
                      {gr.grade}
                    </div>
                    <div className="text-base font-bold text-[var(--color-text-primary)] font-mono mt-0.5">
                      {formatPercentage(gr.payout_percentage, 0)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Alert variant="warning" title="No Active Policy">
          No variable pay policy is currently active. Draft and activate a policy below to enable payout calculations.
        </Alert>
      )}

      {/* Version History Table */}
      <Card className="bg-[var(--color-bg-panel)] border-[var(--color-border)] p-0 overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[var(--color-border)]">
          <CardTitle className="text-base font-bold text-[var(--color-text-primary)]">
            Policy Version History
          </CardTitle>
          <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">
            Audit trail of all draft, active, and superseded variable compensation policy versions.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[var(--color-border)] bg-[var(--color-bg-app)]/40 text-[var(--color-text-secondary)] font-semibold">
                <th className="py-2.5 px-3">Version</th>
                <th className="py-2.5 px-3">Name</th>
                <th className="py-2.5 px-3">Effective Date</th>
                <th className="py-2.5 px-3">Weights (Ind / Co)</th>
                <th className="py-2.5 px-3">Target %</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border)]/50">
              {policies.map((p) => {
                const isActive = p.status === "Active";
                const isDraft = p.status === "Draft";

                return (
                  <tr
                    key={p.id}
                    className="hover:bg-[var(--color-bg-app)]/30 transition-colors"
                  >
                    <td className="py-2.5 px-3 font-mono font-bold text-[var(--color-text-primary)]">
                      {p.version}
                    </td>
                    <td className="py-2.5 px-3 font-medium text-[var(--color-text-primary)]">
                      {p.name}
                    </td>
                    <td className="py-2.5 px-3 text-[var(--color-text-secondary)]">
                      {formatDate(p.effective_from)}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[var(--color-text-primary)]">
                      {formatPercentage(p.individual_weight_percentage, 0)} / {formatPercentage(p.company_weight_percentage, 0)}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[var(--color-text-primary)]">
                      {formatPercentage(p.target_variable_percentage, 1)}
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold border ${
                          isActive
                            ? "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300 border-green-300 dark:border-green-800"
                            : isDraft
                              ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border-amber-300 dark:border-amber-800"
                              : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-400 border-slate-300 dark:border-slate-700"
                        }`}
                      >
                        {p.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      {isDraft ? (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setActivatingPolicy(p)}
                          className="text-[11px] h-7 px-2 font-semibold text-emerald-700 border-emerald-300 hover:bg-emerald-50"
                        >
                          Activate
                        </Button>
                      ) : isActive ? (
                        <span className="text-[11px] font-semibold text-emerald-600 inline-flex items-center gap-1">
                          <Check className="w-3.5 h-3.5" />
                          <span>Governing</span>
                        </span>
                      ) : (
                        <span className="text-[11px] text-[var(--color-text-muted)] italic">
                          Archived
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Create / Draft Modal */}
      <CreatePolicyModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onSubmit={createPolicy}
        isSaving={isSaving}
      />

      {/* Activate Policy Confirmation Modal */}
      <Modal
        isOpen={Boolean(activatingPolicy)}
        onClose={() => setActivatingPolicy(null)}
        title="Activate Variable Pay Policy"
        description="Activating this version will govern all upcoming and future variable pay calculations."
        maxWidth="max-w-md"
      >
        {activatingPolicy && (
          <div className="space-y-4 p-1">
            <p className="text-xs text-[var(--color-text-primary)] leading-relaxed">
              Are you sure you want to activate <strong>{activatingPolicy.version}</strong> ({activatingPolicy.name})?
              Any currently active policy will be archived to <em>Inactive</em> status.
            </p>
            <div className="p-3 rounded bg-[var(--color-bg-app)] border border-[var(--color-border)] text-xs font-mono space-y-1">
              <div>Individual Weight: {formatPercentage(activatingPolicy.individual_weight_percentage, 0)}</div>
              <div>Company Weight: {formatPercentage(activatingPolicy.company_weight_percentage, 0)}</div>
              <div>Target Variable Base: {formatPercentage(activatingPolicy.target_variable_percentage, 1)}</div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--color-border)]">
              <Button variant="outline" size="sm" onClick={() => setActivatingPolicy(null)} disabled={isSaving}>
                Cancel
              </Button>
              <Button variant="primary" size="sm" onClick={handleConfirmActivate} isLoading={isSaving}>
                Confirm Activation
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
