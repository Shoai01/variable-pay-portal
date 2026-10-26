import React, { useState } from "react";
import { AlertCircle, Clock, ArrowRight, BellRing, X } from "lucide-react";
import { Badge } from "../../../components/ui/Badge.jsx";
import { formatDate } from "../../../lib/formatters.js";

/**
 * GradingReminderBanner
 * Executive operational notification for open/closing quarterly grading windows.
 * Styled with an understated enterprise panel and brand accent line, rather than a loud yellow box.
 */
export function GradingReminderBanner({ alerts = [], onNavigate }) {
  const [dismissedQuarterIds, setDismissedQuarterIds] = useState(() => new Set());

  if (!alerts || alerts.length === 0) return null;

  const visibleAlerts = alerts.filter(
    (alert) => !dismissedQuarterIds.has(alert.quarter_id),
  );

  if (visibleAlerts.length === 0) return null;

  const handleDismiss = (quarterId) => {
    setDismissedQuarterIds((prev) => new Set([...prev, quarterId]));
  };

  return (
    <div className="space-y-3" role="region" aria-label="Grading Window Alerts">
      {visibleAlerts.map((alert) => {
        const isUrgent = alert.is_urgent;

        return (
          <div
            key={alert.quarter_id}
            className={`p-4 rounded-lg border bg-[var(--color-bg-panel)] shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 transition-all duration-200 ${
              isUrgent
                ? "border-l-4 border-l-rose-500 border-[var(--color-border)]"
                : "border-l-4 border-l-[var(--color-brand-orange)] border-[var(--color-border)]"
            }`}
          >
            <div className="flex items-start gap-3 min-w-0">
              <div
                className={`w-8 h-8 rounded-md flex items-center justify-center shrink-0 mt-0.5 ${
                  isUrgent
                    ? "bg-rose-500/15 text-rose-500 dark:text-rose-400"
                    : "bg-[var(--color-brand-orange-tint)] text-[var(--color-brand-orange)]"
                }`}
              >
                {isUrgent ? (
                  <AlertCircle className="w-4 h-4" />
                ) : (
                  <BellRing className="w-4 h-4" />
                )}
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold tracking-tight text-[var(--color-text-primary)]">
                    {alert.financial_year} {alert.quarter}{" "}
                    {alert.window_status === "Scheduled"
                      ? "Grading Window Scheduled"
                      : "Grading Window Active"}
                  </span>
                  <Badge variant={isUrgent ? "error" : "warning"} size="sm">
                    <Clock className="w-3 h-3 mr-1 inline" />
                    {alert.window_status === "Scheduled"
                      ? `Opens ${formatDate(alert.grading_start_date)}`
                      : `${alert.days_remaining} ${alert.days_remaining === 1 ? "day" : "days"} left`}
                  </Badge>
                  {isUrgent && (
                    <span className="text-[10px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 bg-rose-500/10 px-1.5 py-0.5 rounded border border-rose-500/20">
                      Closing Soon
                    </span>
                  )}
                </div>
                <p className="text-xs mt-1 text-[var(--color-text-secondary)] font-normal leading-relaxed">
                  {alert.message}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
              <button
                type="button"
                onClick={() => onNavigate && onNavigate("grading")}
                className="px-3 py-1.5 bg-[var(--color-brand-orange)] hover:bg-[#d95314] text-white text-xs font-semibold rounded-md shadow-sm transition-colors flex items-center gap-1.5 focus-ring"
              >
                <span>Go to Grading Sheet</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => handleDismiss(alert.quarter_id)}
                className="p-1.5 rounded-md text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-app)] focus-ring transition-colors"
                aria-label="Dismiss alert"
                title="Dismiss reminder"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
