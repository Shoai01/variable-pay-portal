import React from "react";

const CATEGORIES = [
  { key: "grade_a", label: "A", color: "var(--color-status-success)" },
  { key: "grade_b", label: "B", color: "var(--color-status-info)" },
  { key: "grade_c", label: "C", color: "var(--color-status-warning)" },
  { key: "grade_d", label: "D", color: "var(--color-brand-orange)" },
  { key: "not_payable", label: "Not Payable", color: "var(--color-status-error)" },
];

export function GradeDistributionChart({ distribution }) {
  const categories = CATEGORIES.map((c) => ({
    ...c,
    count: distribution?.[c.key] ?? 0,
  }));

  const total = categories.reduce((sum, c) => sum + c.count, 0);
  const maxVal = Math.max(...categories.map((c) => c.count), 1);

  return (
    <div
      className="h-48 flex items-end justify-between gap-2 sm:gap-4 pt-6 pb-1 px-1 sm:px-2"
      role="img"
      aria-label="Grade distribution bar chart"
    >
      {categories.map((cat) => {
        const heightPct = Math.max(
          Math.round((cat.count / maxVal) * 100),
          cat.count > 0 ? 10 : 3,
        );
        const sharePct = total > 0 ? Math.round((cat.count / total) * 100) : 0;
        return (
          <div
            key={cat.key}
            className="flex-1 flex flex-col items-center justify-end h-full group relative"
          >
            {/* Hover detail */}
            <span className="pointer-events-none absolute -top-1 left-1/2 z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-md bg-content-primary px-2 py-1 text-xs font-medium text-surface-panel opacity-0 shadow-raised transition-opacity duration-150 group-hover:opacity-100">
              {`${cat.count} employees · ${sharePct}%`}
            </span>
            <span className="text-xs font-bold text-content-primary mb-1 num transition-transform group-hover:-translate-y-0.5">
              {cat.count}
            </span>
            <div className="w-full max-w-[48px] bg-surface-sunken rounded-t-lg flex items-end h-28 overflow-hidden">
              <div
                style={{
                  height: `${heightPct}%`,
                  background: `linear-gradient(to top, color-mix(in srgb, ${cat.color} 65%, transparent), ${cat.color})`,
                }}
                className="w-full origin-bottom rounded-t-lg animate-grow-y transition-[filter] duration-200 group-hover:brightness-110"
              />
            </div>
            <span
              className="text-xs font-semibold text-content-secondary mt-2 text-center truncate max-w-[68px]"
              title={cat.label}
            >
              {cat.label}
            </span>
          </div>
        );
      })}
    </div>
  );
}
