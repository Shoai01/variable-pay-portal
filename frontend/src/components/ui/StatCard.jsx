import React from "react";
import { ArrowRight } from "lucide-react";
import { Card, CardContent } from "./Card.jsx";
import { cn } from "../../lib/utils.js";

const iconBgStyles = {
  orange:
    "bg-[var(--color-brand-orange-tint)] text-[var(--color-brand-orange)]",
  green:
    "bg-[var(--color-status-success-bg)] text-[var(--color-status-success)]",
  amber:
    "bg-[var(--color-status-warning-bg)] text-[var(--color-status-warning)]",
  blue: "bg-blue-500/10 text-blue-500",
  slate: "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400",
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
  return (
    <Card
      className={cn(
        "bg-[var(--color-bg-panel)] border-[var(--color-border)] flex flex-col justify-between p-0 shadow-sm",
        className,
      )}
    >
      <CardContent className="p-5">
        <div className="flex items-center gap-3">
          {Icon && (
            <div
              className={cn(
                "w-10 h-10 rounded-lg flex items-center justify-center shrink-0",
                iconBgStyles[variant] || iconBgStyles.slate,
              )}
            >
              <Icon className="w-5 h-5" aria-hidden="true" />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="text-2xl sm:text-3xl font-extrabold text-[var(--color-text-primary)] leading-tight truncate">
              {value ?? 0}
            </div>
            <div className="text-xs font-medium text-[var(--color-text-secondary)] mt-0.5 truncate">
              {title}
            </div>
          </div>
        </div>

        {/* Optional Sub-badge or Action */}
        {(badge || actionText) && (
          <div className="mt-4 pt-3 border-t border-[var(--color-border)]/60 flex items-center justify-between">
            {badge && (
              <span className="text-[11px] font-semibold text-[var(--color-text-secondary)]">
                {badge}
              </span>
            )}
            {actionText && (
              <button
                type="button"
                onClick={onAction}
                className="text-xs font-semibold text-[var(--color-status-info)] hover:underline inline-flex items-center gap-1 focus-ring"
              >
                <span>{actionText}</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
