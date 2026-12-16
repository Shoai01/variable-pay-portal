/**
 * One look for every table in the app, taken from the Quarterly Grading table:
 * a bordered card, a softly shaded header with small uppercase labels, roomy
 * rows with a hover tint, and the pagination footer inside the card.
 *
 * Plain class strings (not components) so each screen keeps its own markup.
 */

/** Outer card. Put the scroll wrapper, table and pagination footer inside. */
export const tableCard =
  "rounded-lg border border-line bg-surface-panel shadow-card overflow-hidden";

/** Wraps the <table> so wide tables scroll sideways inside the card. */
export const tableScroll = "overflow-x-auto";

export const tableBase = "w-full text-left border-collapse text-sm";

export const tableHeadRow = "border-b border-line bg-surface-sunken";

/** Header cell. Add `text-right` / `text-center` per column. */
export const tableTh =
  "py-3 px-4 text-left font-semibold text-content-secondary text-xs uppercase tracking-wider whitespace-nowrap";

export const tableBody = "divide-y divide-line";

export const tableRow = "hover:bg-surface-raised transition-colors";

/** Body cell. Add `align-top` for rows with stacked content. */
export const tableTd = "py-3.5 px-4";

/** Footer strip for <Pagination />, separated from the rows by a rule. */
export const tableFooter = "border-t border-line bg-surface-panel px-2 py-2";
