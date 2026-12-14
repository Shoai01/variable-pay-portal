import React from "react";
import { ArrowUpDown, ArrowUp, ArrowDown, Inbox } from "lucide-react";
import { Pagination } from "./Pagination.jsx";
import { cn } from "../../lib/utils.js";
import {
  tableBase,
  tableBody,
  tableCard,
  tableFooter,
  tableHeadRow,
  tableRow,
  tableScroll,
  tableTd,
  tableTh,
} from "./tableStyles.js";

/**
 * Reusable, accessible Data Table component.
 * Supports column sorting, pagination, loading skeletons, and custom empty states.
 */
export function DataTable({
  columns = [],
  data = [],
  isLoading = false,
  emptyState,
  emptyMessage,
  pagination,
  sort,
  caption,
  className,
}) {
  const handleSort = (columnKey, isSortable) => {
    if (!isSortable || !sort?.onSort) return;
    const isCurrent = sort.key === columnKey;
    const nextDirection =
      isCurrent && sort.direction === "asc" ? "desc" : "asc";
    sort.onSort(columnKey, nextDirection);
  };

  return (
    <div className={cn("w-full", tableCard, className)}>
      <div className={tableScroll}>
        <table className={tableBase} role="table">
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead>
            <tr className={tableHeadRow}>
              {columns.map((col) => {
                const isSortable = Boolean(col.sortable && sort?.onSort);
                const isSorted = sort?.key === col.key;

                return (
                  <th
                    key={col.key}
                    scope="col"
                    onClick={() => handleSort(col.key, isSortable)}
                    className={cn(
                      tableTh,
                      "select-none",
                      isSortable &&
                        "cursor-pointer hover:text-[var(--color-text-primary)] transition-colors",
                      col.headerClassName,
                    )}
                  >
                    <div
                      className={cn(
                        "flex items-center gap-1.5",
                        col.headerClassName?.includes("text-right") &&
                          "justify-end",
                        col.headerClassName?.includes("text-center") &&
                          "justify-center",
                      )}
                    >
                      <span>{col.label}</span>
                      {isSortable && (
                        <span className="shrink-0 text-[var(--color-text-muted)]">
                          {isSorted ? (
                            sort.direction === "asc" ? (
                              <ArrowUp className="w-3.5 h-3.5 text-[var(--color-brand-orange)]" />
                            ) : (
                              <ArrowDown className="w-3.5 h-3.5 text-[var(--color-brand-orange)]" />
                            )
                          ) : (
                            <ArrowUpDown className="w-3.5 h-3.5 opacity-40 hover:opacity-100" />
                          )}
                        </span>
                      )}
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className={tableBody}>
            {isLoading ? (
              // Loading Skeleton Rows
              Array.from({
                length: Math.min(pagination?.pageSize || 5, 10),
              }).map((_, rIdx) => (
                <tr key={`skeleton-${rIdx}`} className="animate-pulse">
                  {columns.map((col, cIdx) => (
                    <td key={`cell-${rIdx}-${cIdx}`} className="px-4 py-4">
                      <div
                        className="h-4 rounded bg-slate-200 dark:bg-slate-700"
                        style={{ width: `${60 + ((cIdx * 13) % 35)}%` }}
                      />
                    </td>
                  ))}
                </tr>
              ))
            ) : data.length === 0 ? (
              // Empty State
              <tr>
                <td
                  colSpan={columns.length}
                  className="px-6 py-12 text-center text-[var(--color-text-muted)]"
                >
                  <div className="mx-auto flex max-w-sm flex-col items-center justify-center space-y-2">
                    <div className="rounded-full bg-[var(--color-bg-app)] p-3 border border-[var(--color-border)]">
                      {emptyState?.icon ? (
                        <emptyState.icon className="h-6 w-6 text-[var(--color-text-muted)]" />
                      ) : (
                        <Inbox className="h-6 w-6 text-[var(--color-text-muted)]" />
                      )}
                    </div>
                    <p className="text-sm font-semibold text-[var(--color-text-primary)]">
                      {emptyState?.title || "No records found"}
                    </p>
                    <p className="text-xs text-[var(--color-text-muted)]">
                      {emptyState?.description ||
                        emptyMessage ||
                        "There are no entries matching your selection."}
                    </p>
                    {emptyState?.action && (
                      <div className="pt-2">{emptyState.action}</div>
                    )}
                  </div>
                </td>
              </tr>
            ) : (
              // Data Rows
              data.map((row, rIdx) => (
                <tr
                  key={row.id || row.eid || `row-${rIdx}`}
                  className={tableRow}
                >
                  {columns.map((col) => (
                    <td
                      key={`${row.id || rIdx}-${col.key}`}
                      className={cn(
                        tableTd,
                        "text-xs text-[var(--color-text-primary)]",
                        col.className,
                      )}
                    >
                      {col.render
                        ? col.render(row[col.key], row)
                        : (row[col.key] ?? "N/A")}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      {pagination && (
        <div className={tableFooter}>
          <Pagination {...pagination} isLoading={isLoading} />
        </div>
      )}
    </div>
  );
}
