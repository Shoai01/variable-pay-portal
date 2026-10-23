import React from "react";

export function GradeDistributionChart({ distribution }) {
  const categories = [
    {
      key: "grade_a",
      label: "A",
      count: distribution?.grade_a ?? 0,
      color: "var(--color-status-success)",
    },
    {
      key: "grade_b",
      label: "B",
      count: distribution?.grade_b ?? 0,
      color: "var(--color-status-info)",
    },
    {
      key: "grade_c",
      label: "C",
      count: distribution?.grade_c ?? 0,
      color: "var(--color-status-warning)",
    },
    {
      key: "grade_d",
      label: "D",
      count: distribution?.grade_d ?? 0,
      color: "var(--color-brand-orange)",
    },
    {
      key: "not_payable",
      label: "Not Payable",
      count: distribution?.not_payable ?? 0,
      color: "var(--color-status-error)",
    },
  ];

  const maxVal = Math.max(...categories.map((c) => c.count), 1);

  return (
    <div
      className="h-44 flex items-end justify-between gap-2 sm:gap-4 pt-4 pb-1 px-1 sm:px-2"
      role="img"
      aria-label="Grade distribution bar chart"
    >
      {categories.map((cat) => {
        const heightPct = Math.max(
          Math.round((cat.count / maxVal) * 100),
          cat.count > 0 ? 10 : 3,
        );
        return (
          <div
            key={cat.key}
            className="flex-1 flex flex-col items-center justify-end h-full group"
          >
            <span className="text-xs font-bold text-[var(--color-text-primary)] mb-1 group-hover:scale-110 transition-transform">
              {cat.count}
            </span>
            <div className="w-full max-w-[44px] bg-[var(--color-border)]/20 rounded-t flex items-end h-28 overflow-hidden">
              <div
                style={{
                  height: `${heightPct}%`,
                  backgroundColor: cat.color,
                }}
                className="w-full transition-all duration-300 rounded-t group-hover:brightness-110"
              />
            </div>
            <span
              className="text-[11px] font-semibold text-[var(--color-text-secondary)] mt-2 text-center truncate max-w-[68px]"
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
