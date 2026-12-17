import React, { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { cn } from "../../lib/utils.js";

export function ModalLayer({
  children,
  className,
  labelledBy,
  onBackdropClick,
}) {
  // Attach the overlay above the page header and mobile navigation.
  return createPortal(
    <div
      className={cn("fixed inset-0 z-[55]", className)}
      role="dialog"
      aria-modal="true"
      aria-labelledby={labelledBy}
    >
      <div
        className="fixed inset-0 bg-[rgb(var(--overlay))] backdrop-blur-[2px] animate-fade-in"
        onClick={onBackdropClick}
        aria-hidden="true"
      />
      {children}
    </div>,
    document.body,
  );
}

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
    <ModalLayer
      className="overflow-y-auto"
      labelledBy={title ? "modal-title" : undefined}
      onBackdropClick={onClose}
    >
      {/* Modal Dialog Positioning */}
      <div className="pointer-events-none flex min-h-full items-center justify-center p-4 sm:p-6 text-center">
        <div
          ref={modalRef}
          className={cn(
            "pointer-events-auto relative w-full rounded-xl bg-surface-panel border border-line text-left shadow-pop sm:my-8 animate-scale-in",
            maxWidth,
            className,
          )}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          {(title || onClose) && (
            <div className="flex items-start justify-between gap-4 border-b border-line px-6 py-4">
              <div className="min-w-0">
                {title && (
                  <h3
                    id="modal-title"
                    className="text-lg font-semibold tracking-tight text-content-primary"
                  >
                    {title}
                  </h3>
                )}
                {description && (
                  <p className="mt-1 text-sm text-content-muted">
                    {description}
                  </p>
                )}
              </div>
              {onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close dialog"
                  className="-mr-2 -mt-1 shrink-0 rounded-md p-1.5 text-content-muted hover:text-content-primary hover:bg-surface-sunken focus-ring transition-colors"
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
    </ModalLayer>
  );
}
