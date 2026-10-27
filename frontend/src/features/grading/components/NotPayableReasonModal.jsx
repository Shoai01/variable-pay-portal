import React, { useState } from "react";
import { AlertCircle } from "lucide-react";
import { Modal } from "../../../components/ui/Modal.jsx";
import { Button } from "../../../components/ui/Button.jsx";

// Standard reasons so HR audit reports can group Not Payable grades consistently.
export const NOT_PAYABLE_QUICK_TAGS = [
  "SLA Breach",
  "PIP Issued",
  "Joined Mid-Quarter",
  "Resigned Early",
  "Absconding",
];

export const MIN_REASON_LENGTH = 10;
const MAX_REASON_LENGTH = 255;

/**
 * Popup shown when a manager selects "Not Payable". Collects the mandatory reason,
 * with click-to-append quick tags. The parent applies the grade only on save.
 */
export function NotPayableReasonModal({
  employee,
  quarterLabel,
  initialReason = "",
  onSave,
  onCancel,
}) {
  const [reason, setReason] = useState(initialReason);

  const trimmed = reason.trim();
  const isValid = trimmed.length >= MIN_REASON_LENGTH;

  const appendTag = (tag) => {
    setReason((prev) => {
      const base = prev.trim();
      if (base.toLowerCase().includes(tag.toLowerCase())) return prev;
      const next = base ? `${base}, ${tag}` : tag;
      return next.slice(0, MAX_REASON_LENGTH);
    });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (isValid) onSave(trimmed);
  };

  return (
    <Modal
      isOpen={Boolean(employee)}
      onClose={onCancel}
      maxWidth="max-w-lg"
      title={
        <span className="flex items-center gap-2 text-rose-600 dark:text-rose-400">
          <AlertCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
          <span>Mandatory Reason Required: Not Payable</span>
        </span>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="rounded-md border border-[var(--color-border)] bg-[var(--color-bg-app)] px-4 py-3 text-sm space-y-1">
          <p>
            <span className="font-semibold">Employee:</span>{" "}
            {employee?.employee_name}{" "}
            <span className="font-mono text-xs text-[#0A66C2]">
              ({employee?.eid})
            </span>
          </p>
          {quarterLabel && (
            <p>
              <span className="font-semibold">Evaluation Quarter:</span>{" "}
              <span className="inline-block rounded bg-slate-500 px-1.5 py-0.5 text-[11px] font-bold text-white">
                {quarterLabel}
              </span>
            </p>
          )}
        </div>

        <p className="text-xs text-[var(--color-text-secondary)]">
          According to AutomationEdge Variable Pay Policy, a detailed
          justification is mandatory when selecting <b>Not payable</b>.
        </p>

        <div>
          <p className="text-xs font-semibold mb-2 text-[var(--color-text-primary)]">
            Quick Tags (Click to append):
          </p>
          <div className="flex flex-wrap gap-2">
            {NOT_PAYABLE_QUICK_TAGS.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => appendTag(tag)}
                className="rounded-md border border-[var(--color-border)] px-2.5 py-1 text-xs font-medium text-[var(--color-text-secondary)] hover:border-[var(--color-brand-orange)] hover:text-[var(--color-brand-orange)] hover:bg-[var(--color-brand-orange-tint)] focus-ring transition-colors"
              >
                {tag}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label
            htmlFor="not-payable-reason"
            className="block text-xs font-semibold mb-1.5 text-[var(--color-text-primary)]"
          >
            Detailed Justification * (Min {MIN_REASON_LENGTH} characters):
          </label>
          <textarea
            id="not-payable-reason"
            rows={3}
            maxLength={MAX_REASON_LENGTH}
            autoFocus
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="State the specific reason for Not Payable..."
            className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-bg-panel)] px-3 py-2 text-sm text-[var(--color-text-primary)] focus-ring resize-none"
          />
          <p className="mt-1 text-[11px] text-[var(--color-text-muted)] text-right">
            {trimmed.length}/{MAX_REASON_LENGTH}
          </p>
        </div>

        <div className="flex justify-end gap-3 pt-1">
          <Button variant="outline" size="sm" onClick={onCancel}>
            Cancel
          </Button>
          <Button variant="danger" size="sm" type="submit" disabled={!isValid}>
            Save Grade
          </Button>
        </div>
      </form>
    </Modal>
  );
}
