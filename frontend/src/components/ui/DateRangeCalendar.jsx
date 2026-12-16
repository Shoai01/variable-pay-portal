import React, { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "../../lib/utils.js";
import {
  MONTH_LABELS,
  buildMonthGrid,
  parseISODate,
  shiftMonth,
} from "../../lib/dateUtils.js";

const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

function describe(iso) {
  const { year, month, day } = parseISODate(iso);
  return `${day} ${MONTH_LABELS[month - 1]} ${year}`;
}

/**
 * Month calendar for picking a date range.
 * First click picks the start, second click picks the end (a click before the
 * start begins a new range). With `lockStart` only the end date can change.
 * Dates are "YYYY-MM-DD" strings; dates before `minDate` cannot be chosen.
 */
export function DateRangeCalendar({
  startDate,
  endDate,
  minDate,
  lockStart = false,
  onChange,
}) {
  const anchor = parseISODate(startDate || minDate);
  const [view, setView] = useState({ year: anchor.year, month: anchor.month });
  const weeks = buildMonthGrid(view.year, view.month);

  const pick = (iso) => {
    if (lockStart) {
      if (iso >= startDate) onChange({ start: startDate, end: iso });
      return;
    }
    if (!startDate || endDate || iso < startDate) {
      onChange({ start: iso, end: null });
    } else {
      onChange({ start: startDate, end: iso });
    }
  };

  const isDisabled = (iso) =>
    (minDate && iso < minDate) || (lockStart && startDate && iso < startDate);

  return (
    <div
      className="w-full max-w-xs mx-auto select-none"
      role="group"
      aria-label="Grading window calendar"
    >
      <div className="flex items-center justify-between mb-2">
        <button
          type="button"
          aria-label="Previous month"
          onClick={() => setView((v) => shiftMonth(v, -1))}
          className="p-1.5 rounded-md text-content-secondary hover:bg-surface-sunken focus-ring"
        >
          <ChevronLeft className="w-4 h-4" aria-hidden="true" />
        </button>
        <div
          className="text-sm font-semibold text-content-primary"
          aria-live="polite"
        >
          {MONTH_LABELS[view.month - 1]} {view.year}
        </div>
        <button
          type="button"
          aria-label="Next month"
          onClick={() => setView((v) => shiftMonth(v, 1))}
          className="p-1.5 rounded-md text-content-secondary hover:bg-surface-sunken focus-ring"
        >
          <ChevronRight className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      <div className="grid grid-cols-7 text-center text-xs font-semibold uppercase tracking-wide text-content-muted mb-1">
        {WEEKDAYS.map((d) => (
          <div key={d} className="py-1">
            {d}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7">
        {weeks.flat().map((iso, index) => {
          if (!iso) return <div key={`pad-${index}`} className="h-9" />;
          const disabled = isDisabled(iso);
          const isStart = iso === startDate;
          const isEnd = iso === endDate;
          const inRange =
            startDate && endDate && iso > startDate && iso < endDate;
          const isToday = iso === minDate;
          return (
            <div
              key={iso}
              className={cn(
                "h-9 flex items-center justify-center",
                inRange && "bg-brand/10",
                isStart &&
                  endDate &&
                  "bg-brand/10 rounded-l-md",
                isEnd &&
                  startDate &&
                  "bg-brand/10 rounded-r-md",
              )}
            >
              <button
                type="button"
                disabled={disabled}
                onClick={() => pick(iso)}
                aria-label={describe(iso)}
                aria-pressed={isStart || isEnd}
                className={cn(
                  "w-8 h-8 rounded-md text-xs font-medium focus-ring transition-colors",
                  disabled &&
                    "text-content-muted opacity-40 cursor-not-allowed",
                  !disabled &&
                    !isStart &&
                    !isEnd &&
                    "text-content-primary hover:bg-surface-sunken",
                  (isStart || isEnd) && "bg-brand text-white font-semibold",
                  isToday && !isStart && !isEnd && "border border-brand",
                )}
              >
                {parseISODate(iso).day}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
