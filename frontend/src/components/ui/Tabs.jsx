import React from "react";
import { cn } from "../../lib/utils.js";

/**
 * Underlined tab bar. Controlled: pass `value` and `onChange`.
 * items: [{ id, label, count?, icon? }]
 */
export function Tabs({ items, value, onChange, className, label = "Sections" }) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className={cn("flex items-center gap-1 border-b border-line", className)}
    >
      {items.map((item) => {
        const active = item.id === value;
        const Icon = item.icon;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange?.(item.id)}
            className={cn(
              "relative -mb-px inline-flex items-center gap-2 px-3.5 py-2.5 text-sm font-semibold whitespace-nowrap focus-ring rounded-t-md transition-colors border-b-2",
              active
                ? "border-brand text-brand-fg"
                : "border-transparent text-content-muted hover:text-content-primary hover:border-line-strong",
            )}
          >
            {Icon && <Icon className="h-4 w-4" aria-hidden="true" />}
            {item.label}
            {item.count != null && (
              <span
                className={cn(
                  "num rounded-md px-1.5 py-0.5 text-xs font-semibold",
                  active
                    ? "bg-brand/10 text-brand-fg"
                    : "bg-surface-sunken text-content-secondary",
                )}
              >
                {item.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
