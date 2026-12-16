import React from "react";
import { Card } from "./Card.jsx";
import { cn } from "../../lib/utils.js";

/** Colour recipes per tone, as static strings so Tailwind can see them. */
export const toneStyles = {
  brand: {
    accent: "from-brand to-brand/20",
    glow: "bg-brand/10 group-hover:bg-brand/25",
    tile: "bg-brand/10 text-brand-fg ring-brand/25",
  },
  success: {
    accent: "from-status-success to-status-success/20",
    glow: "bg-status-success/10 group-hover:bg-status-success/25",
    tile: "bg-status-success/10 text-status-success-fg ring-status-success/25",
  },
  warning: {
    accent: "from-status-warning to-status-warning/20",
    glow: "bg-status-warning/10 group-hover:bg-status-warning/25",
    tile: "bg-status-warning/10 text-status-warning-fg ring-status-warning/25",
  },
  error: {
    accent: "from-status-error to-status-error/20",
    glow: "bg-status-error/10 group-hover:bg-status-error/25",
    tile: "bg-status-error/10 text-status-error-fg ring-status-error/25",
  },
  info: {
    accent: "from-status-info to-status-info/20",
    glow: "bg-status-info/10 group-hover:bg-status-info/25",
    tile: "bg-status-info/10 text-status-info-fg ring-status-info/25",
  },
  neutral: {
    accent: "from-line-strong to-line/20",
    glow: "bg-line/40 group-hover:bg-line",
    tile: "bg-surface-sunken text-content-secondary ring-line",
  },
};

/** Decorative accent line and corner glow shared by every KPI-style tile. */
export function KpiDecor({ tone = "neutral" }) {
  const t = toneStyles[tone] || toneStyles.neutral;
  return (
    <>
      <span
        aria-hidden="true"
        className={cn(
          "absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r",
          t.accent,
        )}
      />
      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full blur-2xl transition-colors duration-300",
          t.glow,
        )}
      />
    </>
  );
}

export function KpiIcon({ icon: Icon, tone = "neutral", className }) {
  const t = toneStyles[tone] || toneStyles.neutral;
  return (
    <div
      className={cn(
        "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ring-1 transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-3",
        t.tile,
        className,
      )}
    >
      <Icon className="h-5 w-5" aria-hidden="true" />
    </div>
  );
}

/**
 * Dashboard KPI tile: label and icon on top, a big figure, a caption and an
 * optional footer. Lifts on hover.
 */
export function KpiCard({
  label,
  value,
  caption,
  icon,
  tone = "neutral",
  footer,
  valueClassName,
  className,
}) {
  return (
    <Card
      hoverable
      className={cn(
        "group relative flex flex-col justify-between overflow-hidden p-5",
        className,
      )}
    >
      <KpiDecor tone={tone} />
      <div className="relative">
        <div className="flex items-start justify-between gap-3">
          <span className="pt-1 text-xs font-semibold uppercase tracking-wider text-content-secondary">
            {label}
          </span>
          {icon && <KpiIcon icon={icon} tone={tone} />}
        </div>
        <div className="mt-2">
          <div
            className={cn(
              "num text-4xl font-extrabold leading-none tracking-tight text-content-primary",
              valueClassName,
            )}
          >
            {value}
          </div>
          {caption && (
            <div className="mt-2 text-sm text-content-muted">{caption}</div>
          )}
        </div>
      </div>
      {footer && (
        <div className="relative mt-4 border-t border-line pt-3">{footer}</div>
      )}
    </Card>
  );
}
