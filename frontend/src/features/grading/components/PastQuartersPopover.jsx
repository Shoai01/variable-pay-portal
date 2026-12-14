import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown } from "lucide-react";
import { Badge } from "../../../components/ui/Badge.jsx";

const POPOVER_WIDTH = 224; // matches w-56
const ROW_HEIGHT = 36;
const CHROME_HEIGHT = 44; // title strip + padding
const GAP = 4;

/**
 * One compact cell for an employee's past quarters.
 *
 * - Two or more graded quarters: the latest grade plus a chevron. Clicking it
 *   opens a small list (newest first) with each quarter's year and grade.
 * - Exactly one graded quarter: the grade is shown directly, with its quarter,
 *   because a dropdown would only repeat it.
 * - None: a dash.
 *
 * The list is portalled to <body> and positioned from the button, because the
 * grading table scrolls sideways and would clip a dropdown drawn inside it.
 */
export function PastQuartersPopover({ employeeName, history, gradeVariant }) {
  const buttonRef = useRef(null);
  const popoverRef = useRef(null);
  const [position, setPosition] = useState(null);
  const isOpen = position !== null;

  // Newest first reads best in a list; the API sends oldest first.
  const quarters = [...history].reverse();
  const latestGrade = history[history.length - 1]?.grade;

  const open = () => {
    const rect = buttonRef.current.getBoundingClientRect();
    const height = CHROME_HEIGHT + quarters.length * ROW_HEIGHT;
    const fitsBelow = rect.bottom + GAP + height <= window.innerHeight;
    const left = Math.max(
      8,
      Math.min(rect.left, window.innerWidth - POPOVER_WIDTH - 8),
    );
    setPosition({
      left,
      top: fitsBelow ? rect.bottom + GAP : Math.max(8, rect.top - GAP - height),
    });
  };
  const close = () => setPosition(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onPointerDown = (e) => {
      if (
        popoverRef.current?.contains(e.target) ||
        buttonRef.current?.contains(e.target)
      ) {
        return;
      }
      close();
    };
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        close();
        buttonRef.current?.focus();
      }
    };
    // A fixed popover would drift away from its row, so close it instead.
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [isOpen]);

  const gradedQuarters = history.filter((q) => q.grade);

  if (gradedQuarters.length <= 1) {
    const only = gradedQuarters[0];
    if (!only) {
      return (
        <span
          className="text-xs text-slate-400"
          title="No grades in the past quarters"
        >
          –
        </span>
      );
    }
    return (
      <span
        className="inline-flex items-center gap-1.5"
        title={`${only.quarter_label}: ${only.grade}`}
      >
        <Badge variant={gradeVariant(only.grade)} size="sm">
          {only.grade.replace(/^Grade /, "")}
        </Badge>
        <span className="text-[11px] text-[var(--color-text-muted)]">
          {only.quarter_label}
        </span>
      </span>
    );
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => (isOpen ? close() : open())}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-label={`Past quarters for ${employeeName}`}
        title="Click to see the past quarters"
        className="inline-flex items-center gap-1.5 rounded-md border border-[var(--color-border)] bg-[var(--color-bg-panel)] px-2 py-1 hover:border-[var(--color-brand-orange)]/60 hover:bg-[var(--color-bg-app)] transition-colors focus-ring"
      >
        {latestGrade ? (
          <Badge variant={gradeVariant(latestGrade)} size="sm">
            {latestGrade.replace(/^Grade /, "")}
          </Badge>
        ) : (
          <span className="text-xs text-slate-400">–</span>
        )}
        <ChevronDown
          className={`w-3.5 h-3.5 text-[var(--color-text-muted)] transition-transform ${
            isOpen ? "rotate-180" : ""
          }`}
          aria-hidden="true"
        />
      </button>

      {isOpen &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label={`Past quarters for ${employeeName}`}
            style={{ top: position.top, left: position.left }}
            className="fixed z-50 w-56 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-panel)] shadow-xl overflow-hidden text-xs"
          >
            <div className="px-3 py-2 border-b border-[var(--color-border)] text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
              Past quarters
            </div>
            <ul className="divide-y divide-[var(--color-border)]/60">
              {quarters.map((q) => (
                <li
                  key={q.quarter_label}
                  className="flex items-center justify-between gap-3 px-3 h-9"
                >
                  <span className="font-medium text-[var(--color-text-primary)]">
                    {q.quarter_label}
                  </span>
                  {q.grade ? (
                    <Badge variant={gradeVariant(q.grade)} size="sm">
                      {q.grade}
                    </Badge>
                  ) : (
                    <span className="text-[var(--color-text-muted)]">
                      No grade
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>,
          document.body,
        )}
    </>
  );
}
