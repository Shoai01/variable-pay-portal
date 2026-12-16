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
import { PageHeader } from "../../../components/layout/PageHeader.jsx";
import { tableHeadRow, tableTh, tableBody, tableRow } from "../../../components/data-table/tableStyles.js";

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
      <div className="py-24 flex flex-col items-center justify-center gap-3 text-content-muted">
        <div className="w-8 h-8 border-2 border-line-strong border-t-brand rounded-full animate-spin" />
        <span className="text-sm font-medium">Loading variable pay policies...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12">
      {/* Top Header */}
      <PageHeader
        title="Policy Management"
        description="Configure approved performance grade factors, component weightings, and proration rules governing automated payout calculations."
        status={
          activePolicy && (
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-xs font-semibold bg-status-success/15 text-status-success-fg border border-status-success/40">
              <span className="w-1.5 h-1.5 rounded-full bg-status-success animate-pulse" />
              Active: {activePolicy.version}
            </span>
          )
        }
      >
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
      </PageHeader>

      {error && (
        <Alert variant="error" title="Policy Error">
          {error}
        </Alert>
      )}

      {/* Active Policy Highlight Card */}
      {activePolicy ? (
        <Card className="bg-surface-panel border-line p-5">
          <CardHeader className="p-0 pb-4 border-b border-line/60 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-brand-fg" />
                <CardTitle className="text-base font-bold text-content-primary">
                  {activePolicy.name} ({activePolicy.version})
                </CardTitle>
                <Badge variant="success" size="sm">
                  Active
                </Badge>
              </div>
              <p className="text-xs text-content-secondary mt-1">
                {activePolicy.description || "Active corporate variable compensation policy."}
              </p>
            </div>

            <div className="text-xs text-content-muted text-left sm:text-right">
              <div>Effective from: <strong>{formatDate(activePolicy.effective_from)}</strong></div>
              <div>Approved by: <strong>{activePolicy.creator_name || "Payroll"}</strong></div>
            </div>
          </CardHeader>

          <CardContent className="p-0 pt-4 space-y-5">
            {/* 4 Summary Stat Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-lg border border-line bg-surface-sunken/40">
                <div className="text-xs font-medium text-content-secondary flex items-center justify-between">
                  <span>Individual Grade</span>
                  <Scale className="w-3.5 h-3.5 text-status-info-fg" />
                </div>
                <div className="text-xl font-bold text-content-primary mt-1 font-mono">
                  {formatPercentage(activePolicy.individual_weight_percentage, 0)}
                </div>
                <div className="text-xs text-content-muted mt-0.5">
                  Manager evaluation weight
                </div>
              </div>

              <div className="p-3 rounded-lg border border-line bg-surface-sunken/40">
                <div className="text-xs font-medium text-content-secondary flex items-center justify-between">
                  <span>Company Performance</span>
                  <Layers className="w-3.5 h-3.5 text-brand-fg" />
                </div>
                <div className="text-xl font-bold text-content-primary mt-1 font-mono">
                  {formatPercentage(activePolicy.company_weight_percentage, 0)}
                </div>
                <div className="text-xs text-content-muted mt-0.5">
                  Organizational KPI weight
                </div>
              </div>

              <div className="p-3 rounded-lg border border-line bg-surface-sunken/40">
                <div className="text-xs font-medium text-content-secondary flex items-center justify-between">
                  <span>Target Variable</span>
                  <Percent className="w-3.5 h-3.5 text-status-warning-fg" />
                </div>
                <div className="text-xl font-bold text-content-primary mt-1 font-mono">
                  {formatPercentage(activePolicy.target_variable_percentage, 1)}
                </div>
                <div className="text-xs text-content-muted mt-0.5">
                  Of annual base CTC
                </div>
              </div>

              <div className="p-3 rounded-lg border border-line bg-surface-sunken/40">
                <div className="text-xs font-medium text-content-secondary flex items-center justify-between">
                  <span>Proration Method</span>
                  <Calendar className="w-3.5 h-3.5 text-content-muted" />
                </div>
                <div className="text-sm font-bold text-content-primary mt-1 capitalize">
                  {activePolicy.proration_method?.replace("_", " ") || "Calendar Days"}
                </div>
                <div className="text-xs text-content-muted mt-0.5">
                  {activePolicy.resigned_employee_eligible ? "Resigned eligible" : "Resigned excluded"}
                </div>
              </div>
            </div>

            {/* Performance Grade Multiplier Breakdown */}
            <div className="space-y-2">
              <span className="text-xs font-semibold text-content-primary">
                Grade Payout Multipliers:
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {activePolicy.grade_rules?.map((gr) => (
                  <div
                    key={gr.grade}
                    className="p-2.5 rounded-md border border-line bg-surface-sunken/60 text-center"
                  >
                    <div className="text-xs font-semibold text-content-secondary">
                      {gr.grade}
                    </div>
                    <div className="text-base font-bold text-content-primary font-mono mt-0.5">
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
      <Card className="bg-surface-panel border-line p-0 overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-line">
          <CardTitle className="text-base font-bold text-content-primary">
            Policy Version History
          </CardTitle>
          <p className="text-xs text-content-secondary mt-0.5">
            Audit trail of all draft, active, and superseded variable compensation policy versions.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className={tableHeadRow}>
                <th className={`${tableTh}`}>Version</th>
                <th className={`${tableTh}`}>Name</th>
                <th className={`${tableTh}`}>Effective Date</th>
                <th className={`${tableTh}`}>Weights (Ind / Co)</th>
                <th className={`${tableTh}`}>Target %</th>
                <th className={`${tableTh}`}>Status</th>
                <th className={`${tableTh} text-right`}>Action</th>
              </tr>
            </thead>
            <tbody className={tableBody}>
              {policies.map((p) => {
                const isActive = p.status === "Active";
                const isDraft = p.status === "Draft";

                return (
                  <tr
                    key={p.id}
                    className={tableRow}
                  >
                    <td className="py-3.5 px-4 font-mono font-bold text-content-primary">
                      {p.version}
                    </td>
                    <td className="py-3.5 px-4 font-medium text-content-primary">
                      {p.name}
                    </td>
                    <td className="py-3.5 px-4 text-content-secondary">
                      {formatDate(p.effective_from)}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-content-primary">
                      {formatPercentage(p.individual_weight_percentage, 0)} / {formatPercentage(p.company_weight_percentage, 0)}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-content-primary">
                      {formatPercentage(p.target_variable_percentage, 1)}
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold border ${
                          isActive
                            ? "bg-status-success/15 text-status-success-fg border-status-success/40"
                            : isDraft
                              ? "bg-status-warning/15 text-status-warning-fg border-status-warning/40"
                              : "bg-surface-sunken text-content-secondary border-line-strong"
                        }`}
                      >
                        {p.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      {isDraft ? (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setActivatingPolicy(p)}
                          className="text-xs h-7 px-2 font-semibold text-status-success-fg border-status-success/40 hover:bg-status-success/10"
                        >
                          Activate
                        </Button>
                      ) : isActive ? (
                        <span className="text-xs font-semibold text-status-success-fg inline-flex items-center gap-1">
                          <Check className="w-3.5 h-3.5" />
                          <span>Governing</span>
                        </span>
                      ) : (
                        <span className="text-xs text-content-muted italic">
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
            <p className="text-xs text-content-primary leading-relaxed">
              Are you sure you want to activate <strong>{activatingPolicy.version}</strong> ({activatingPolicy.name})?
              Any currently active policy will be archived to <em>Inactive</em> status.
            </p>
            <div className="p-3 rounded bg-surface-sunken border border-line text-xs font-mono space-y-1">
              <div>Individual Weight: {formatPercentage(activatingPolicy.individual_weight_percentage, 0)}</div>
              <div>Company Weight: {formatPercentage(activatingPolicy.company_weight_percentage, 0)}</div>
              <div>Target Variable Base: {formatPercentage(activatingPolicy.target_variable_percentage, 1)}</div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-line">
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
