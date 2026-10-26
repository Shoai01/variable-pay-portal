import React, { useState } from "react";
import { Modal } from "../../../components/ui/Modal.jsx";
import { Button } from "../../../components/ui/Button.jsx";
import { Alert } from "../../../components/ui/Alert.jsx";
import { DateRangeCalendar } from "../../../components/ui/DateRangeCalendar.jsx";
import { addDays, inclusiveDayCount } from "../../../lib/dateUtils.js";
import { formatDate } from "../../../lib/formatters.js";

/**
 * Payroll dialog to open a quarter's grading window, either with the default
 * length starting today or with custom dates chosen on a calendar.
 * Mounted only while open so its state resets on every use.
 */
export function OpenWindowModal({
  quarter,
  isSaving,
  errorMsg,
  onSubmit,
  onClose,
}) {
  const today = quarter.today;
  const defaultDays = quarter.default_window_days || 20;
  const isEditing = quarter.status === "Open" || quarter.status === "Scheduled";
  const lockStart = quarter.status === "Open";

  const [mode, setMode] = useState(isEditing ? "custom" : "default");
  const [range, setRange] = useState({
    start: isEditing ? quarter.grading_start_date : null,
    end: isEditing ? quarter.grading_end_date : null,
  });

  const defaultEnd = addDays(today, defaultDays - 1);
  const start = mode === "default" ? today : range.start;
  const end = mode === "default" ? defaultEnd : range.end;
  const dayCount = start && end ? inclusiveDayCount(start, end) : null;
  const canSubmit = Boolean(start && end) && !isSaving;
  const label = `${quarter.financial_year} ${quarter.quarter}`;
  const quarterNotEnded = quarter.end_date >= today;

  const submit = (e) => {
    e.preventDefault();
    if (!canSubmit) return;
    if (mode === "default") {
      onSubmit({ quarterId: quarter.id });
    } else {
      onSubmit({ quarterId: quarter.id, startDate: start, endDate: end });
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={`${isEditing ? "Change" : "Open"} grading window: ${label}`}
      description="Managers with pending grades are notified once the window is active."
      maxWidth="max-w-lg"
    >
      <form onSubmit={submit} className="p-6 space-y-5">
        {errorMsg && <Alert variant="error">{errorMsg}</Alert>}
        {quarterNotEnded && (
          <Alert variant="warning">
            {label} runs until {formatDate(quarter.end_date)}. Grades opened now
            cover a quarter that has not finished.
          </Alert>
        )}

        {!isEditing && (
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-[var(--color-text-primary)] mb-1">
              Window length
            </legend>
            <label className="flex items-start gap-3 p-3 rounded-md border border-[var(--color-border)] cursor-pointer has-[:checked]:border-[#F26522]">
              <input
                type="radio"
                name="window-mode"
                value="default"
                checked={mode === "default"}
                onChange={() => setMode("default")}
                className="mt-1 accent-[#F26522]"
              />
              <span>
                <span className="block text-sm font-semibold text-[var(--color-text-primary)]">
                  Default: {defaultDays} days from today
                </span>
                <span className="block text-xs text-[var(--color-text-muted)]">
                  {formatDate(today)} to {formatDate(defaultEnd)}
                </span>
              </span>
            </label>
            <label className="flex items-start gap-3 p-3 rounded-md border border-[var(--color-border)] cursor-pointer has-[:checked]:border-[#F26522]">
              <input
                type="radio"
                name="window-mode"
                value="custom"
                checked={mode === "custom"}
                onChange={() => setMode("custom")}
                className="mt-1 accent-[#F26522]"
              />
              <span>
                <span className="block text-sm font-semibold text-[var(--color-text-primary)]">
                  Custom dates
                </span>
                <span className="block text-xs text-[var(--color-text-muted)]">
                  Pick the first and last day on the calendar.
                </span>
              </span>
            </label>
          </fieldset>
        )}

        {mode === "custom" && (
          <div className="space-y-2">
            <p className="text-xs text-[var(--color-text-muted)] text-center">
              {lockStart
                ? "The window already started, so only the end date can change."
                : range.start && !range.end
                  ? "Now choose the last day."
                  : "Choose the first day, then the last day."}
            </p>
            <DateRangeCalendar
              startDate={range.start}
              endDate={range.end}
              minDate={today}
              lockStart={lockStart}
              onChange={setRange}
            />
          </div>
        )}

        <div
          className="rounded-md bg-[var(--color-bg-app)] border border-[var(--color-border)] px-4 py-3 text-sm"
          aria-live="polite"
        >
          {start && end ? (
            <>
              <span className="font-semibold text-[var(--color-text-primary)]">
                {formatDate(start)} to {formatDate(end)}
              </span>
              <span className="text-[var(--color-text-secondary)]">
                {" "}
                ({dayCount} day{dayCount === 1 ? "" : "s"}
                {start > today
                  ? `, starts in ${inclusiveDayCount(today, start) - 1} days`
                  : ""}
                )
              </span>
            </>
          ) : (
            <span className="text-[var(--color-text-muted)]">
              No dates selected yet.
            </span>
          )}
        </div>

        <div className="flex justify-end gap-3 pt-1">
          <Button variant="outline" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button type="submit" isLoading={isSaving} disabled={!canSubmit}>
            {isEditing ? "Save window" : "Open window and notify managers"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
