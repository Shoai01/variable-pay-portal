import React from "react";
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from "lucide-react";
import { cn } from "../../lib/utils.js";

export const DEFAULT_PAGE_SIZE_OPTIONS = [10, 20, 50, 100];

/**
 * Builds the visible page numbers with ellipses, e.g. [1, "…", 4, 5, 6, "…", 12].
 */
export function getPageWindow(page, totalPages, siblings = 1) {
  const pages = new Set([1, totalPages]);
  for (let p = page - siblings; p <= page + siblings; p += 1) {
    if (p >= 1 && p <= totalPages) pages.add(p);
  }
  const sorted = [...pages].sort((a, b) => a - b);
  const result = [];
  sorted.forEach((p, idx) => {
    if (idx > 0 && p - sorted[idx - 1] > 1) {
      result.push(p - sorted[idx - 1] === 2 ? p - 1 : "…");
    }
    result.push(p);
  });
  return result;
}

function PageButton({ children, active, className, ...props }) {
  return (
    <button
      type="button"
      aria-current={active ? "page" : undefined}
      className={cn(
        "inline-flex h-8 min-w-8 items-center justify-center rounded-md border px-2 text-xs font-medium transition-colors focus-ring",
        "disabled:cursor-not-allowed disabled:opacity-40",
        active
          ? "border-[var(--color-brand-orange)] bg-[var(--color-brand-orange)] text-white"
          : "border-[var(--color-border)] bg-[var(--color-bg-panel)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-app)]",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

/**
 * Reusable pagination footer: range summary, page-size selector, and
 * first / previous / numbered / next / last controls.
 *
 * Works for server-side pagination (pass the API's total) and for
 * client-side pagination (see useClientPagination).
 */
export function Pagination({
  page,
  pageSize,
  total,
  totalPages,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = DEFAULT_PAGE_SIZE_OPTIONS,
  isLoading = false,
  compact = false,
  hideIfSinglePage = false,
  className,
}) {
  const pages = Math.max(1, totalPages || 1);
  const current = Math.min(Math.max(1, page), pages);

  if (hideIfSinglePage && total <= Math.min(pageSize, ...pageSizeOptions)) {
    return null;
  }

  const startEntry = total > 0 ? (current - 1) * pageSize + 1 : 0;
  const endEntry = total > 0 ? Math.min(current * pageSize, total) : 0;
  const go = (target) => {
    if (isLoading || target < 1 || target > pages || target === current) return;
    onPageChange(target);
  };

  return (
    <div
      className={cn(
        "flex flex-col sm:flex-row items-center justify-between gap-3 px-2 py-1 text-xs text-[var(--color-text-muted)]",
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-center gap-3">
        {total > 0 ? (
          <span>
            Showing{" "}
            <strong className="text-[var(--color-text-primary)]">
              {startEntry}
            </strong>{" "}
            to{" "}
            <strong className="text-[var(--color-text-primary)]">
              {endEntry}
            </strong>{" "}
            of{" "}
            <strong className="text-[var(--color-text-primary)]">
              {total}
            </strong>{" "}
            results
          </span>
        ) : (
          <span>0 results</span>
        )}

        {onPageSizeChange && (
          <label className="flex items-center gap-1.5">
            <span>Rows per page</span>
            <select
              aria-label="Rows per page"
              value={pageSize}
              disabled={isLoading}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              className="h-8 rounded-md border border-[var(--color-border)] bg-[var(--color-bg-panel)] px-1.5 text-xs text-[var(--color-text-primary)] focus-ring"
            >
              {[...new Set([...pageSizeOptions, pageSize])]
                .sort((a, b) => a - b)
                .map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
            </select>
          </label>
        )}
      </div>

      <div className="flex items-center gap-2">
        <span className="font-mono text-[11px]">
          Page {current} of {pages}
        </span>
        <nav aria-label="Pagination" className="flex items-center gap-1">
          {!compact && (
            <PageButton
              onClick={() => go(1)}
              disabled={current <= 1 || isLoading}
              aria-label="First page"
            >
              <ChevronsLeft className="h-4 w-4" />
            </PageButton>
          )}
          <PageButton
            onClick={() => go(current - 1)}
            disabled={current <= 1 || isLoading}
            aria-label="Previous page"
          >
            <ChevronLeft className="h-4 w-4" />
          </PageButton>

          {!compact &&
            getPageWindow(current, pages).map((p, idx) =>
              p === "…" ? (
                <span key={`gap-${idx}`} className="px-1" aria-hidden="true">
                  …
                </span>
              ) : (
                <PageButton
                  key={p}
                  active={p === current}
                  onClick={() => go(p)}
                  disabled={isLoading}
                  aria-label={`Go to page ${p}`}
                >
                  {p}
                </PageButton>
              ),
            )}

          <PageButton
            onClick={() => go(current + 1)}
            disabled={current >= pages || isLoading}
            aria-label="Next page"
          >
            <ChevronRight className="h-4 w-4" />
          </PageButton>
          {!compact && (
            <PageButton
              onClick={() => go(pages)}
              disabled={current >= pages || isLoading}
              aria-label="Last page"
            >
              <ChevronsRight className="h-4 w-4" />
            </PageButton>
          )}
        </nav>
      </div>
    </div>
  );
}
