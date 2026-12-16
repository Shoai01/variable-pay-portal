import React from "react";
import { ArrowRight } from "lucide-react";
import { Card } from "./Card.jsx";
import { KpiDecor, KpiIcon } from "./KpiCard.jsx";
import { cn } from "../../lib/utils.js";

const toneByVariant = {
  orange: "brand",
  green: "success",
  amber: "warning",
  red: "error",
  blue: "info",
  slate: "neutral",
};

/**
 * Reusable Metric/KPI StatCard component.
 * Replaces duplicate card markup across Dashboard, Grading, Employee, and User views.
 */
export function StatCard({
  title,
  value,
  icon: Icon,
  variant = "slate",
  badge,
  actionText,
  onAction,
  className,
}) {
  const tone = toneByVariant[variant] || "neutral";
  return (
    <Card
      hoverable
      className={cn(
        "group relative flex flex-col justify-between overflow-hidden p-5",
        className,
      )}
    >
      <KpiDecor tone={tone} />
      <div className="relative flex items-center gap-4">
        {Icon && <KpiIcon icon={Icon} tone={tone} />}
        <div className="min-w-0 flex-1">
          <div className="num text-2xl sm:text-[1.75rem] font-bold tracking-tight text-content-primary leading-tight truncate">
            {value ?? 0}
          </div>
          <div className="text-sm font-medium text-content-muted mt-0.5 truncate">
            {title}
          </div>
        </div>
      </div>

      {/* Optional Sub-badge or Action */}
      {(badge || actionText) && (
        <div className="relative mt-4 pt-3 border-t border-line flex items-center justify-between gap-2">
          {badge && (
            <span className="text-xs font-semibold text-content-secondary">
              {badge}
            </span>
          )}
          {actionText && (
            <button
              type="button"
              onClick={onAction}
              className="text-xs font-semibold text-brand-fg hover:underline inline-flex items-center gap-1 focus-ring rounded"
            >
              <span>{actionText}</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </Card>
  );
}
