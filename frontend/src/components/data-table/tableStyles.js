/**
 * One look for every table in the app, taken from the Quarterly Grading table:
 * a bordered card, a softly shaded header with small uppercase labels, roomy
 * rows with a hover tint, and the pagination footer inside the card.
 *
 * Plain class strings (not components) so each screen keeps its own markup.
 */

/** Outer card. Put the scroll wrapper, table and pagination footer inside. */
export const tableCard =
  "rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-panel)] shadow-sm overflow-hidden";

/** Wraps the <table> so wide tables scroll sideways inside the card. */
export const tableScroll = "overflow-x-auto";

export const tableBase = "w-full text-left border-collapse text-sm";

export const tableHeadRow =
  "border-b border-[var(--color-border)] bg-slate-50/70 dark:bg-slate-900/50";

/** Header cell. Add `text-right` / `text-center` per column. */
export const tableTh =
  "py-3 px-4 text-left font-semibold text-[var(--color-text-primary)] text-xs uppercase tracking-wider whitespace-nowrap";

export const tableBody = "divide-y divide-[var(--color-border)]";

export const tableRow =
  "hover:bg-slate-50/50 dark:hover:bg-slate-900/30 transition-colors";

/** Body cell. Add `align-top` for rows with stacked content. */
export const tableTd = "py-3.5 px-4";

/** Footer strip for <Pagination />, separated from the rows by a rule. */
export const tableFooter = "border-t border-[var(--color-border)] px-2 py-2";
