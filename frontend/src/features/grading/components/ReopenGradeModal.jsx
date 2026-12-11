import React, { useId, useRef, useState } from "react";
import { Alert } from "../../../components/ui/Alert.jsx";
import { Button } from "../../../components/ui/Button.jsx";
import { Modal } from "../../../components/ui/Modal.jsx";

const MAX_COMMENT_LENGTH = 255;

export function ReopenGradeModal({
  employee,
  quarterLabel,
  onClose,
  onReopen,
}) {
  const commentId = useId();
  const [comment, setComment] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitting = useRef(false);

  const submit = async (event) => {
    event.preventDefault();
    const trimmedComment = comment.trim();
    if (!trimmedComment || submitting.current) return;

    submitting.current = true;
    setIsSubmitting(true);
    setError("");
    try {
      await onReopen(trimmedComment);
      onClose();
    } catch (err) {
      setError(err.message || "Could not reopen the grade. Try again.");
      submitting.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen
      title="Reopen submitted grade"
      description={`${employee.employee_name} (${employee.eid}) · ${quarterLabel}`}
      onClose={isSubmitting ? undefined : onClose}
      maxWidth="max-w-lg"
    >
      <form className="space-y-4" onSubmit={submit}>
        <p className="text-sm text-[var(--color-text-secondary)]">
          The assigned manager can correct this grade and resubmit it while the
          window is open. They will see your comment on the grading sheet.
        </p>
        {error && <Alert variant="error">{error}</Alert>}
        <div className="space-y-1.5">
          <label htmlFor={commentId} className="block text-sm font-semibold">
            Payroll comment (required)
          </label>
          <textarea
            autoFocus
            id={commentId}
            value={comment}
            onChange={(event) => setComment(event.target.value)}
            required
            maxLength={MAX_COMMENT_LENGTH}
            rows={4}
            readOnly={isSubmitting}
            className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-bg-app)] px-3 py-2 text-sm focus-ring"
          />
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button
            type="submit"
            isLoading={isSubmitting}
            disabled={!comment.trim()}
          >
            Confirm reopening
          </Button>
        </div>
      </form>
    </Modal>
  );
}
