import React from "react";
import { Send } from "lucide-react";
import { Alert } from "../../../components/ui/Alert.jsx";
import { Modal } from "../../../components/ui/Modal.jsx";
import { Button } from "../../../components/ui/Button.jsx";

/**
 * Final confirmation before grades are submitted, because a submitted grade
 * can no longer be edited by the manager.
 */
export function SubmitGradesModal({
  isOpen,
  gradeCount,
  pendingCount,
  quarterLabel,
  onConfirm,
  onCancel,
}) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onCancel}
      maxWidth="max-w-md"
      title="Submit grades?"
    >
      <div className="space-y-3 text-sm text-[var(--color-text-secondary)]">
        <Alert variant="warning" title="Submitted grades will be locked">
          Review your grades before confirming.
        </Alert>
        <p>
          You are submitting{" "}
          <b className="text-[var(--color-text-primary)]">
            {gradeCount} {gradeCount === 1 ? "grade" : "grades"}
          </b>{" "}
          for {quarterLabel}.
        </p>
        {pendingCount > 0 && (
          <p>
            {pendingCount === 1
              ? "1 employee has no grade and will stay pending."
              : `${pendingCount} employees have no grade and will stay pending.`}
          </p>
        )}
      </div>

      <div className="flex justify-end gap-3 pt-5">
        <Button variant="outline" size="sm" onClick={onCancel} autoFocus>
          Cancel
        </Button>
        <Button variant="primary" size="sm" onClick={onConfirm} icon={Send}>
          Confirm Submission
        </Button>
      </div>
    </Modal>
  );
}
