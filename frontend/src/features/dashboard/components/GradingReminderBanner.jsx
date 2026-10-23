import React from "react";
import { AlertCircle, Clock, ArrowRight, BellRing } from "lucide-react";
import { Badge } from "../../../components/ui/Badge.jsx";

export function GradingReminderBanner({ alerts = [], onNavigate }) {
  if (!alerts || alerts.length === 0) return null;

  return (
    <div className="space-y-3" role="region" aria-label="Grading Window Alerts">
      {alerts.map((alert) => {
        const isUrgent = alert.is_urgent;
        const bannerClass = isUrgent
          ? "bg-rose-500/10 border-rose-500/30 text-rose-800 dark:text-rose-200"
          : "bg-amber-500/10 border-amber-500/30 text-amber-900 dark:text-amber-100";

        const iconClass = isUrgent
          ? "text-rose-600 dark:text-rose-400 bg-rose-500/20"
          : "text-amber-600 dark:text-amber-400 bg-amber-500/20";

        return (
          <div
            key={alert.quarter_id}
            className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 shadow-sm ${bannerClass}`}
          >
            <div className="flex items-start gap-3">
              <div
                className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${iconClass}`}
              >
                {isUrgent ? (
                  <AlertCircle className="w-5 h-5" />
                ) : (
                  <BellRing className="w-5 h-5" />
                )}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold tracking-tight">
                    {alert.financial_year} {alert.quarter} Grading Window Active
                  </span>
                  <Badge variant={isUrgent ? "error" : "warning"} size="sm">
                    <Clock className="w-3 h-3 mr-1 inline" />
                    {alert.days_remaining}{" "}
                    {alert.days_remaining === 1 ? "day" : "days"} left
                  </Badge>
                  {isUrgent && (
                    <span className="text-[10px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                      Closing Soon
                    </span>
                  )}
                </div>
                <p className="text-xs mt-1 text-[var(--color-text-secondary)] font-medium">
                  {alert.message}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
              <button
                type="button"
                onClick={() => onNavigate && onNavigate("grading")}
                className="px-3.5 py-1.5 bg-[#F26522] hover:bg-[#d95314] text-white text-xs font-semibold rounded-lg shadow-sm transition-colors flex items-center gap-1.5 focus-ring"
              >
                <span>Go to Grading Sheet</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
