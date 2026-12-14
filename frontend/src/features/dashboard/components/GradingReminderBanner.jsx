import React, { useState } from "react";
import { AlertCircle, Clock, ArrowRight, BellRing, X } from "lucide-react";
import { Badge } from "../../../components/ui/Badge.jsx";
import { formatDate } from "../../../lib/formatters.js";

const DISMISSED_KEY = "vp_dismissed_grading_alerts";

function readDismissed() {
  try {
    const ids = JSON.parse(sessionStorage.getItem(DISMISSED_KEY) || "[]");
    return new Set(Array.isArray(ids) ? ids : []);
  } catch {
    return new Set();
  }
}

function writeDismissed(ids) {
  try {
    sessionStorage.setItem(DISMISSED_KEY, JSON.stringify([...ids]));
  } catch {
    // Storage unavailable (private mode, quota): dismissal lasts until reload.
  }
}

/**
 * GradingReminderBanner
 * Compact one-line notification for open/closing quarterly grading windows.
 *
 * - Title, countdown and message flow together on the left so the strip reads
 *   the same on narrow and wide screens; the message truncates, never wraps.
 * - A dismissal is remembered for the browser session (per quarter), so the
 *   strip does not return on every navigation.
 * - An urgent ("Closing Soon") alert cannot be dismissed, and ignores any
 *   earlier dismissal of that quarter.
 */
export function GradingReminderBanner({ alerts = [], onNavigate }) {
  const [dismissedQuarterIds, setDismissedQuarterIds] = useState(readDismissed);

  if (!alerts || alerts.length === 0) return null;

  const visibleAlerts = alerts.filter(
    (alert) => alert.is_urgent || !dismissedQuarterIds.has(alert.quarter_id),
  );

  if (visibleAlerts.length === 0) return null;

  const handleDismiss = (quarterId) => {
    const next = new Set([...dismissedQuarterIds, quarterId]);
    setDismissedQuarterIds(next);
    writeDismissed(next);
  };

  return (
    <div className="space-y-2" role="region" aria-label="Grading Window Alerts">
      {visibleAlerts.map((alert) => {
        const isUrgent = alert.is_urgent;
        const title = `${alert.financial_year} ${alert.quarter} ${
          alert.window_status === "Scheduled"
            ? "Grading Window Scheduled"
            : "Grading Window Active"
        }`;

        return (
          <div
            key={alert.quarter_id}
            className={`px-3 py-2 rounded-lg border bg-[var(--color-bg-panel)] shadow-sm flex items-center gap-3 border-l-4 border-[var(--color-border)] ${
              isUrgent
                ? "border-l-rose-500"
                : "border-l-[var(--color-brand-orange)]"
            }`}
          >
            <div
              className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 ${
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

            <div className="flex-1 min-w-0 flex flex-wrap sm:flex-nowrap items-center gap-x-2.5 gap-y-1">
              <span className="text-xs font-bold tracking-tight text-[var(--color-text-primary)] whitespace-nowrap">
                {title}
              </span>
              <Badge variant={isUrgent ? "error" : "warning"} size="sm">
                <Clock className="w-3 h-3 mr-1 inline" />
                {alert.window_status === "Scheduled"
                  ? `Opens ${formatDate(alert.grading_start_date)}`
                  : `${alert.days_remaining} ${alert.days_remaining === 1 ? "day" : "days"} left`}
              </Badge>
              {isUrgent && (
                <span className="text-[10px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 bg-rose-500/10 px-1.5 py-0.5 rounded border border-rose-500/20 whitespace-nowrap">
                  Closing Soon
                </span>
              )}
              <p
                className="text-xs text-[var(--color-text-secondary)] font-normal min-w-0 sm:truncate"
                title={alert.message}
              >
                {alert.message}
              </p>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate && onNavigate("grading")}
                className="px-3 py-1.5 bg-[var(--color-brand-orange)] hover:bg-[#d95314] text-white text-xs font-semibold rounded-md shadow-sm transition-colors flex items-center gap-1.5 focus-ring whitespace-nowrap"
              >
                <span>Go to Grading Sheet</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>

              {!isUrgent && (
                <button
                  type="button"
                  onClick={() => handleDismiss(alert.quarter_id)}
                  className="p-1.5 rounded-md text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-app)] focus-ring transition-colors"
                  aria-label="Dismiss alert"
                  title="Dismiss reminder"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
