import React, { useMemo, useState } from "react";
import { CalendarRange, Clock, Lock, Unlock, Pencil } from "lucide-react";
import { Alert } from "../../../components/ui/Alert.jsx";
import { Badge } from "../../../components/ui/Badge.jsx";
import { Button } from "../../../components/ui/Button.jsx";
import { Modal } from "../../../components/ui/Modal.jsx";
import { Pagination } from "../../../components/data-table/Pagination.jsx";
import { useClientPagination } from "../../../lib/hooks/useClientPagination.js";
import { formatDate } from "../../../lib/formatters.js";
import { useGradingWindows } from "../hooks/useGradingWindows.js";
import { OpenWindowModal } from "./OpenWindowModal.jsx";
import { PageHeader } from "../../../components/layout/PageHeader.jsx";
import {
  tableBase,
  tableBody,
  tableCard,
  tableFooter,
  tableHeadRow,
  tableRow,
  tableTh,
} from "../../../components/data-table/tableStyles.js";

const STATUS_BADGE = {
  Open: "success",
  Scheduled: "info",
  "Not Opened": "warning",
  Closed: "neutral",
  Upcoming: "neutral",
};

const PAGE_SIZE = 4;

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

  // The server sorts oldest first. Page 1 should be what Payroll works on, so:
  // the current financial year (newest quarter first), then earlier quarters
  // (newest first), then future years (nearest first) at the end.
  const rows = useMemo(() => {
    const currentFy = quarters.find((q) => q.is_current)?.financial_year;
    const first = quarters.findIndex((q) => q.financial_year === currentFy);
    if (first < 0) return [...quarters].reverse();
    const last = quarters.findLastIndex((q) => q.financial_year === currentFy);
    return [
      ...quarters.slice(first, last + 1).reverse(),
      ...quarters.slice(0, first).reverse(),
      ...quarters.slice(last + 1),
    ];
  }, [quarters]);

  const { pageItems, paginationProps } = useClientPagination(rows, {
    initialPageSize: PAGE_SIZE,
  });

  const live = quarters.find((q) => q.status === "Open");

  const handleOpenSubmit = async (args) => {
    if (await openWindow(args)) setOpenTarget(null);
  };

  const handleCloseConfirm = async () => {
    if (await closeWindow({ quarterId: closeTarget.id })) setCloseTarget(null);
  };

  return (
    <div className="space-y-6 pb-12">
      <PageHeader
        title="Grading Windows"
        description="Open a quarter for grading when it is ready. Managers with pending grades are notified as soon as the window is active. The default window is 20 days from today; pick custom dates on the calendar when you need a different period."
      />

      {errorMsg && !openTarget && !closeTarget && (
        <Alert variant="error" role="alert">
          {errorMsg}
        </Alert>
      )}

      <div
        className={`px-3 py-2 rounded-lg border border-l-4 border-[var(--color-border)] bg-[var(--color-bg-panel)] shadow-sm flex items-center gap-3 ${
          live
            ? "border-l-[var(--color-brand-orange)]"
            : "border-l-[var(--color-text-muted)]"
        }`}
      >
        <div
          className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 ${
            live
              ? "bg-[var(--color-brand-orange-tint)] text-[var(--color-brand-orange)]"
              : "bg-[var(--color-bg-app)] text-[var(--color-text-muted)]"
          }`}
        >
          <CalendarRange className="w-4 h-4" aria-hidden="true" />
        </div>
        <div className="flex-1 min-w-0 flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <p className="text-xs text-[var(--color-text-secondary)]">
            {live ? (
              <>
                <strong className="font-bold text-[var(--color-text-primary)]">
                  {live.financial_year} {live.quarter}
                </strong>{" "}
                is open for grading until {formatDate(live.grading_end_date)}
              </>
            ) : (
              "No grading window is open right now. Managers cannot grade until you open one."
            )}
          </p>
          {live && (
            <Badge variant="warning" size="sm">
              <Clock className="w-3 h-3 mr-1 inline" />
              {live.days_remaining} day{live.days_remaining === 1 ? "" : "s"}{" "}
              left
            </Badge>
          )}
        </div>
      </div>

      <div className={tableCard}>
        <div className="overflow-x-auto">
          <table className={tableBase}>
            <caption className="sr-only">
              Quarters and their grading windows
            </caption>
            <thead>
              <tr className={tableHeadRow}>
                <th scope="col" className={`${tableTh}`}>
                  Quarter
                </th>
                <th scope="col" className={`${tableTh}`}>
                  Period
                </th>
                <th scope="col" className={`${tableTh}`}>
                  Grading window
                </th>
                <th scope="col" className={`${tableTh}`}>
                  Status
                </th>
                <th scope="col" className={`${tableTh} text-right`}>
                  Action
                </th>
              </tr>
            </thead>
            <tbody className={tableBody}>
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
                pageItems.map((q) => {
                  const isLive =
                    q.status === "Open" || q.status === "Scheduled";
                  return (
                    <tr key={q.id} className={tableRow}>
                      <th
                        scope="row"
                        className="py-3.5 px-4 text-left font-semibold text-[var(--color-text-primary)] whitespace-nowrap"
                      >
                        {q.financial_year} {q.quarter}
                        {q.is_current && (
                          <span className="ml-2 text-[10px] font-semibold uppercase text-[var(--color-brand-orange)]">
                            Current
                          </span>
                        )}
                      </th>
                      <td className="py-3.5 px-4 text-[var(--color-text-secondary)] whitespace-nowrap">
                        {formatDate(q.start_date)} to {formatDate(q.end_date)}
                      </td>
                      <td className="py-3.5 px-4 text-[var(--color-text-secondary)] whitespace-nowrap">
                        {windowText(q)}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <Badge variant={STATUS_BADGE[q.status] || "neutral"}>
                          {q.status === "Open"
                            ? `Open, ${q.days_remaining} day${q.days_remaining === 1 ? "" : "s"} left`
                            : q.status}
                        </Badge>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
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
        <div className={tableFooter}>
          <Pagination {...paginationProps} isLoading={isLoading} />
        </div>
      </div>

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
