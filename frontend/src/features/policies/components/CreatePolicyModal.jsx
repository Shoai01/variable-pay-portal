import React, { useState } from "react";
import { Modal } from "../../../components/ui/Modal.jsx";
import { Button } from "../../../components/ui/Button.jsx";
import { Alert } from "../../../components/ui/Alert.jsx";
import { CheckCircle2, AlertTriangle, Scale, Percent } from "lucide-react";

const INITIAL_GRADES = [
  { grade: "Grade A", payout_percentage: "100.00", is_active: true },
  { grade: "Grade B", payout_percentage: "80.00", is_active: true },
  { grade: "Grade C", payout_percentage: "60.00", is_active: true },
  { grade: "Grade D", payout_percentage: "40.00", is_active: true },
  { grade: "Not Payable", payout_percentage: "0.00", is_active: true },
];

export function CreatePolicyModal({ isOpen, onClose, onSubmit, isSaving }) {
  const [version, setVersion] = useState("");
  const [name, setName] = useState("Corporate Variable Pay Policy");
  const [description, setDescription] = useState("");
  const [effectiveFrom, setEffectiveFrom] = useState(
    new Date().toISOString().split("T")[0],
  );
  const [individualWeight, setIndividualWeight] = useState("80.00");
  const [companyWeight, setCompanyWeight] = useState("20.00");
  const [targetVariablePct, setTargetVariablePct] = useState("10.00");
  const [prorationMethod, setProrationMethod] = useState("calendar_days");
  const [resignedEligible, setResignedEligible] = useState(false);
  const [gradeRules, setGradeRules] = useState(INITIAL_GRADES);
  const [errorMsg, setErrorMsg] = useState("");

  const numIndWeight = parseFloat(individualWeight) || 0;
  const numCompWeight = parseFloat(companyWeight) || 0;
  const totalWeight = parseFloat((numIndWeight + numCompWeight).toFixed(2));
  const isWeightValid = totalWeight === 100;

  const handleGradeFactorChange = (gradeName, value) => {
    setGradeRules((prev) =>
      prev.map((g) =>
        g.grade === gradeName ? { ...g, payout_percentage: value } : g,
      ),
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg("");

    if (!version.trim()) {
      setErrorMsg("Policy version code is required (e.g. FY27-V2.0).");
      return;
    }

    if (!isWeightValid) {
      setErrorMsg(
        `Component weights must sum to exactly 100%. Current sum: ${totalWeight}%`,
      );
      return;
    }

    try {
      await onSubmit({
        version: version.trim(),
        name: name.trim(),
        description: description.trim() || null,
        effective_from: effectiveFrom,
        individual_weight_percentage: individualWeight,
        company_weight_percentage: companyWeight,
        target_variable_percentage: targetVariablePct,
        proration_method: prorationMethod,
        resigned_employee_eligible: resignedEligible,
        grade_rules: gradeRules.map((gr) => ({
          grade: gr.grade,
          payout_percentage: gr.payout_percentage,
          is_active: gr.is_active,
        })),
      });
      onClose();
    } catch (err) {
      setErrorMsg(err?.message || "Failed to draft policy.");
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Draft New Policy Version"
      description="Create a versioned set of payout multipliers, component weightings, and proration rules."
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-5 p-1">
        {errorMsg && (
          <Alert variant="error" title="Validation Error">
            {errorMsg}
          </Alert>
        )}

        {/* Basic Identifiers */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="policy-version-code"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
            >
              Version Code *
            </label>
            <input
              id="policy-version-code"
              type="text"
              required
              placeholder="e.g. FY27-V2.0"
              value={version}
              onChange={(e) => setVersion(e.target.value)}
              className="w-full h-9 px-3 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-slate-900 dark:text-slate-100 focus-ring"
            />
          </div>

          <div>
            <label
              htmlFor="policy-effective-from"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
            >
              Effective Date *
            </label>
            <input
              id="policy-effective-from"
              type="date"
              required
              value={effectiveFrom}
              onChange={(e) => setEffectiveFrom(e.target.value)}
              className="w-full h-9 px-3 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus-ring"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="policy-display-name"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
          >
            Policy Name *
          </label>
          <input
            id="policy-display-name"
            type="text"
            required
            placeholder="e.g. FY27 Corporate Variable Pay Policy"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full h-9 px-3 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus-ring"
          />
        </div>

        <div>
          <label
            htmlFor="policy-description"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
          >
            Description / Executive Approval Notes
          </label>
          <input
            id="policy-description"
            type="text"
            placeholder="e.g. Approved in leadership meeting on 12-Oct-2026"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full h-9 px-3 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus-ring"
          />
        </div>

        {/* Component Weighting Split */}
        <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <Scale className="w-4 h-4 text-[#F26522]" />
              <span>Component Weighting Split (Must sum to 100%)</span>
            </span>
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-xs font-bold ${
                isWeightValid
                  ? "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300"
                  : "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300"
              }`}
            >
              {isWeightValid ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-green-600" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5 text-red-600" />
              )}
              Total: {totalWeight}%
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="individual-weight-input"
                className="block text-xs text-slate-600 dark:text-slate-400 mb-1"
              >
                Individual Grade Weight (%)
              </label>
              <input
                id="individual-weight-input"
                type="number"
                step="0.01"
                min="0"
                max="100"
                required
                value={individualWeight}
                onChange={(e) => setIndividualWeight(e.target.value)}
                className="w-full h-9 px-3 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-slate-900 dark:text-slate-100 focus-ring"
              />
            </div>

            <div>
              <label
                htmlFor="company-weight-input"
                className="block text-xs text-slate-600 dark:text-slate-400 mb-1"
              >
                Company Performance Weight (%)
              </label>
              <input
                id="company-weight-input"
                type="number"
                step="0.01"
                min="0"
                max="100"
                required
                value={companyWeight}
                onChange={(e) => setCompanyWeight(e.target.value)}
                className="w-full h-9 px-3 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-slate-900 dark:text-slate-100 focus-ring"
              />
            </div>
          </div>
        </div>

        {/* Calculation Parameters & Proration */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="target-variable-pct-input"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
            >
              Target Variable Pay (% of Base CTC)
            </label>
            <div className="relative">
              <input
                id="target-variable-pct-input"
                type="number"
                step="0.1"
                min="0"
                max="100"
                required
                value={targetVariablePct}
                onChange={(e) => setTargetVariablePct(e.target.value)}
                className="w-full h-9 pl-3 pr-8 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-slate-900 dark:text-slate-100 focus-ring"
              />
              <Percent className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-3 pointer-events-none" />
            </div>
          </div>

          <div>
            <label
              htmlFor="proration-method-select"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
            >
              Proration Method (Mid-Quarter Joiners)
            </label>
            <select
              id="proration-method-select"
              value={prorationMethod}
              onChange={(e) => setProrationMethod(e.target.value)}
              className="w-full h-9 px-3 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus-ring"
            >
              <option value="calendar_days">Calendar Days Active</option>
              <option value="working_days">Working Days Active</option>
              <option value="none">No Proration (Full Payout)</option>
            </select>
          </div>
        </div>

        <div>
          <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={resignedEligible}
              onChange={(e) => setResignedEligible(e.target.checked)}
              className="rounded border-slate-300 text-[#F26522] focus:ring-[#F26522]"
            />
            <span>Allow payouts for employees resigned during the quarter</span>
          </label>
        </div>

        {/* Grade Multipliers Table */}
        <div className="space-y-2">
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Performance Grade Payout Multipliers
          </label>
          <div className="rounded-md border border-slate-200 dark:border-slate-800 overflow-hidden">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-400 font-semibold border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-3 py-2">Grade</th>
                  <th className="px-3 py-2 text-right">Payout Factor (%)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {gradeRules.map((gr) => (
                  <tr key={gr.grade}>
                    <td className="px-3 py-2 font-medium text-slate-900 dark:text-slate-100">
                      {gr.grade}
                    </td>
                    <td className="px-3 py-2 text-right">
                      {gr.grade === "Not Payable" ? (
                        <span className="font-mono text-slate-500 font-medium">
                          0.00% (Fixed)
                        </span>
                      ) : (
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          max="200"
                          value={gr.payout_percentage}
                          onChange={(e) =>
                            handleGradeFactorChange(gr.grade, e.target.value)
                          }
                          className="w-24 h-7 text-right px-2 font-mono text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus-ring"
                        />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Modal Actions */}
        <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
          <Button variant="outline" size="sm" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="sm"
            isLoading={isSaving}
            disabled={!isWeightValid || isSaving}
          >
            Create Draft Policy
          </Button>
        </div>
      </form>
    </Modal>
  );
}
