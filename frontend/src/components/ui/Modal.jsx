import React, { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { cn } from "../../lib/utils.js";

/**
 * Accessible Modal dialog primitive.
 * Supports Escape key closing, backdrop click closing, and role="dialog".
 */
export function Modal({
  isOpen,
  onClose,
  title,
  description,
  children,
  className,
  maxWidth = "max-w-2xl",
}) {
  const modalRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        onClose?.();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    // Prevent body scroll when modal is open
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "unset";
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby={title ? "modal-title" : undefined}
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal Dialog Positioning */}
      <div className="flex min-h-full items-center justify-center p-4 sm:p-6 text-center">
        <div
          ref={modalRef}
          className={cn(
            "relative w-full transform rounded-lg bg-[var(--color-bg-panel)] border border-[var(--color-border)] text-left shadow-xl transition-all sm:my-8",
            maxWidth,
            className,
          )}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          {(title || onClose) && (
            <div className="flex items-start justify-between border-b border-[var(--color-border)] px-6 py-4">
              <div>
                {title && (
                  <h3
                    id="modal-title"
                    className="text-lg font-semibold text-[var(--color-text-primary)]"
                  >
                    {title}
                  </h3>
                )}
                {description && (
                  <p className="mt-1 text-xs text-[var(--color-text-muted)]">
                    {description}
                  </p>
                )}
              </div>
              {onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close dialog"
                  className="rounded-md p-1.5 text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-app)] focus-ring transition-colors"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              )}
            </div>
          )}

          {/* Body Content */}
          <div className="px-6 py-5">{children}</div>
        </div>
      </div>
    </div>
  );
}
