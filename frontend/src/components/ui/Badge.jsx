import React from "react";
import { cn } from "../../lib/utils.js";

const variantStyles = {
  success:
    "bg-status-success/10 text-status-success-fg border-status-success/25",
  warning:
    "bg-status-warning/10 text-status-warning-fg border-status-warning/30",
  error: "bg-status-error/10 text-status-error-fg border-status-error/25",
  info: "bg-status-info/10 text-status-info-fg border-status-info/25",
  neutral: "bg-surface-sunken text-content-secondary border-line",
  orange: "bg-brand/10 text-brand-fg border-brand/25",
};

const sizeStyles = {
  sm: "text-xs px-2 py-0.5 font-semibold",
  md: "text-xs px-2.5 py-1 font-semibold",
};

/**
 * Status badge. Colours are theme tokens, so contrast holds in light and dark.
 */
export function Badge({
  variant = "neutral",
  size = "sm",
  children,
  className,
  title,
  icon: Icon,
  ...props
}) {
  return (
    <span
      title={title}
      className={cn(
        "inline-flex items-center gap-1 rounded-md border leading-none select-none whitespace-nowrap",
        variantStyles[variant] || variantStyles.neutral,
        sizeStyles[size] || sizeStyles.sm,
        className,
      )}
      {...props}
    >
      {Icon && <Icon className="w-3 h-3 shrink-0" aria-hidden="true" />}
      {children}
    </span>
  );
}
