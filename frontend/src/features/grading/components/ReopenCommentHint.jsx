import React, { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MessageSquareText } from "lucide-react";

const TOOLTIP_WIDTH = 288; // matches w-72
const GAP = 6;

/**
 * Wraps a status badge so the Payroll comment for a reopened grade appears on
 * hover or keyboard focus, instead of lengthening the table cell.
 *
 * The tooltip is portalled to <body> and positioned from the trigger, because
 * the grading table scrolls sideways and would clip it. A click also opens it,
 * so it works by touch.
 */
export function ReopenCommentHint({ comment, employeeName, children }) {
  const tooltipId = useId();
  const triggerRef = useRef(null);
  const [position, setPosition] = useState(null);
  const isOpen = position !== null;

  const show = () => {
    const rect = triggerRef.current.getBoundingClientRect();
    // Open upward near the bottom of the window; the tooltip's own height is
    // unknown, so translate it by its full height instead of estimating.
    const above = rect.bottom + 140 > window.innerHeight && rect.top > 140;
    setPosition({
      above,
      top: above ? rect.top - GAP : rect.bottom + GAP,
      left: Math.max(
        8,
        Math.min(rect.left, window.innerWidth - TOOLTIP_WIDTH - 8),
      ),
    });
  };
  const hide = () => setPosition(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => e.key === "Escape" && hide();
    const onPointerDown = (e) => {
      if (!triggerRef.current?.contains(e.target)) hide();
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("scroll", hide, true);
    window.addEventListener("resize", hide);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("scroll", hide, true);
      window.removeEventListener("resize", hide);
    };
  }, [isOpen]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
        onClick={show}
        aria-describedby={isOpen ? tooltipId : undefined}
        aria-label={`View the Payroll comment for ${employeeName}`}
        className="inline-flex items-center gap-1 rounded cursor-help focus-ring"
      >
        {children}
        <MessageSquareText
          className="w-3.5 h-3.5 text-[var(--color-text-muted)]"
          aria-hidden="true"
        />
      </button>

      {isOpen &&
        createPortal(
          <div
            id={tooltipId}
            role="tooltip"
            style={{ top: position.top, left: position.left }}
            className={`fixed z-50 w-72 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-panel)] p-3 shadow-xl text-xs pointer-events-none ${
              position.above ? "-translate-y-full" : ""
            }`}
          >
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
              Payroll comment
            </div>
            <p className="mt-1 whitespace-pre-wrap break-words text-[var(--color-text-primary)]">
              {comment}
            </p>
          </div>,
          document.body,
        )}
    </>
  );
}
