import React, { useState } from "react";
import { CalendarRange, Lock, Unlock, Pencil } from "lucide-react";
import { Alert } from "../../../components/ui/Alert.jsx";
import { Badge } from "../../../components/ui/Badge.jsx";
import { Button } from "../../../components/ui/Button.jsx";
import { Modal } from "../../../components/ui/Modal.jsx";
import { formatDate } from "../../../lib/formatters.js";
import { useGradingWindows } from "../hooks/useGradingWindows.js";
import { OpenWindowModal } from "./OpenWindowModal.jsx";

const STATUS_BADGE = {
  Open: "success",
  Scheduled: "info",
  "Not Opened": "warning",
  Closed: "neutral",
  Upcoming: "neutral",
};

function windowText(q) {
  if (!q.grading_start_date) return "Not opened";
  return `${formatDate(q.grading_start_date)} to ${formatDate(q.grading_end_date)}`;
}

/**
 * Payroll / Admin screen: open, re-date and close the quarterly grading
 * windows. Managers are notified as soon as a window is active.
 */
export function GradingWindowsView() {
  const {
    quarters,
    isLoading,
    isSaving,
    errorMsg,
    clearMessages,
    openWindow,
    closeWindow,
  } = useGradingWindows();

  const [openTarget, setOpenTarget] = useState(null);
  const [closeTarget, setCloseTarget] = useState(null);
  const [showAllYears, setShowAllYears] = useState(false);

  // Default view: the current financial year plus the quarter just before it
  // (its grading runs in the first weeks of the new year). Everything else
  // sits behind the toggle. The server sorts oldest first; show newest first.
  const currentFy = quarters.find((q) => q.is_current)?.financial_year;
  const firstOfCurrentFy = quarters.findIndex(
    (q) => q.financial_year === currentFy,
  );
  const isDefaultVisible = (q, index) =>
    !currentFy ||
    q.financial_year === currentFy ||
    index === firstOfCurrentFy - 1;
  const rows = quarters
    .filter((q, index) => showAllYears || isDefaultVisible(q, index))
    .reverse();
  const hiddenCount = quarters.length - rows.length;
  const live = quarters.find((q) => q.status === "Open");

  const handleOpenSubmit = async (args) => {
    if (await openWindow(args)) setOpenTarget(null);
  };

  const handleCloseConfirm = async () => {
    if (await closeWindow({ quarterId: closeTarget.id })) setCloseTarget(null);
  };

  return (
    <div className="space-y-6 pb-12">
      <div className="border-b border-[var(--color-border)] pb-5">
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--color-text-primary)]">
          Grading Windows
        </h1>
        <p className="text-xs sm:text-sm text-[var(--color-text-secondary)] mt-1">
          Open a quarter for grading when it is ready. Managers with pending
          grades are notified as soon as the window is active. The default
          window is 20 days from today; pick custom dates on the calendar when
          you need a different period.
        </p>
      </div>

      {errorMsg && !openTarget && !closeTarget && (
        <Alert variant="error" role="alert">
          {errorMsg}
        </Alert>
      )}

      <div
        className={`p-4 rounded-lg border flex items-center gap-3 ${
          live
            ? "bg-amber-50/70 border-amber-200 dark:bg-amber-950/30 dark:border-amber-800"
            : "bg-[var(--color-bg-panel)] border-[var(--color-border)]"
        }`}
      >
        <CalendarRange
          className="w-5 h-5 text-[var(--color-brand-orange)] shrink-0"
          aria-hidden="true"
        />
        <p className="text-sm text-[var(--color-text-primary)]">
          {live ? (
            <>
              <strong>
                {live.financial_year} {live.quarter}
              </strong>{" "}
              is open for grading until {formatDate(live.grading_end_date)} (
              {live.days_remaining} day{live.days_remaining === 1 ? "" : "s"}{" "}
              left).
            </>
          ) : (
            "No grading window is open right now. Managers cannot grade until you open one."
          )}
        </p>
      </div>

      <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-panel)] overflow-x-auto">
        <table className="w-full text-sm">
          <caption className="sr-only">
            Quarters and their grading windows
          </caption>
          <thead>
            <tr className="text-left text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] border-b border-[var(--color-border)]">
              <th scope="col" className="py-3 px-4">
                Quarter
              </th>
              <th scope="col" className="py-3 px-4">
                Period
              </th>
              <th scope="col" className="py-3 px-4">
                Grading window
              </th>
              <th scope="col" className="py-3 px-4">
                Status
              </th>
              <th scope="col" className="py-3 px-4 text-right">
                Action
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--color-border)]/60">
            {isLoading && rows.length === 0 ? (
              <tr>
                <td
                  colSpan={5}
                  className="py-8 text-center text-[var(--color-text-muted)]"
                >
                  Loading grading windows...
                </td>
              </tr>
            ) : (
              rows.map((q) => {
                const isLive = q.status === "Open" || q.status === "Scheduled";
                return (
                  <tr key={q.id}>
                    <th
                      scope="row"
                      className="py-3 px-4 text-left font-semibold text-[var(--color-text-primary)] whitespace-nowrap"
                    >
                      {q.financial_year} {q.quarter}
                      {q.is_current && (
                        <span className="ml-2 text-[10px] font-semibold uppercase text-[var(--color-brand-orange)]">
                          Current
                        </span>
                      )}
                    </th>
                    <td className="py-3 px-4 text-[var(--color-text-secondary)] whitespace-nowrap">
                      {formatDate(q.start_date)} to {formatDate(q.end_date)}
                    </td>
                    <td className="py-3 px-4 text-[var(--color-text-secondary)] whitespace-nowrap">
                      {windowText(q)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <Badge variant={STATUS_BADGE[q.status] || "neutral"}>
                        {q.status === "Open"
                          ? `Open, ${q.days_remaining} day${q.days_remaining === 1 ? "" : "s"} left`
                          : q.status}
                      </Badge>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {q.status === "Upcoming" ? (
                        <span className="text-xs text-[var(--color-text-muted)]">
                          Quarter not started
                        </span>
                      ) : (
                        <div className="flex justify-end gap-2">
                          {isLive && (
                            <Button
                              size="sm"
                              variant="danger"
                              icon={Lock}
                              onClick={() => {
                                clearMessages();
                                setCloseTarget(q);
                              }}
                              aria-label={`Close grading window for ${q.financial_year} ${q.quarter}`}
                            >
                              Close
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant={isLive ? "outline" : "primary"}
                            icon={isLive ? Pencil : Unlock}
                            onClick={() => {
                              clearMessages();
                              setOpenTarget(q);
                            }}
                            aria-label={`${isLive ? "Change" : q.status === "Closed" ? "Reopen" : "Open"} grading window for ${q.financial_year} ${q.quarter}`}
                          >
                            {isLive
                              ? "Change dates"
                              : q.status === "Closed"
                                ? "Reopen"
                                : "Open window"}
                          </Button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {(hiddenCount > 0 || showAllYears) && (
        <button
          type="button"
          onClick={() => setShowAllYears((prev) => !prev)}
          className="text-xs font-semibold text-[var(--color-brand-orange)] hover:underline focus-ring rounded"
        >
          {showAllYears
            ? "Show current financial year only"
            : `Show other financial years (${hiddenCount} more quarters)`}
        </button>
      )}

      {openTarget && (
        <OpenWindowModal
          quarter={openTarget}
          isSaving={isSaving}
          errorMsg={errorMsg}
          onSubmit={handleOpenSubmit}
          onClose={() => {
            clearMessages();
            setOpenTarget(null);
          }}
        />
      )}

      <Modal
        isOpen={Boolean(closeTarget)}
        onClose={() => {
          clearMessages();
          setCloseTarget(null);
        }}
        title="Close grading window"
        maxWidth="max-w-md"
      >
        {closeTarget && (
          <div className="p-6 space-y-4">
            {errorMsg && <Alert variant="error">{errorMsg}</Alert>}
            <p className="text-sm text-[var(--color-text-primary)]">
              Close the {closeTarget.financial_year} {closeTarget.quarter}{" "}
              grading window now? Managers will no longer be able to save or
              submit grades. Grades already submitted are kept, and you can
              reopen the window later.
            </p>
            <div className="flex justify-end gap-3">
              <Button
                variant="outline"
                onClick={() => setCloseTarget(null)}
                disabled={isSaving}
              >
                Keep open
              </Button>
              <Button
                variant="danger"
                isLoading={isSaving}
                onClick={handleCloseConfirm}
              >
                Close window
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
