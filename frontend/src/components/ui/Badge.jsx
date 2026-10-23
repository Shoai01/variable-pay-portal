import React from "react";
import { cn } from "../../lib/utils.js";

const variantStyles = {
  success:
    "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800",
  warning:
    "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-400 dark:border-amber-800",
  error:
    "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-400 dark:border-rose-800",
  info: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-400 dark:border-blue-800",
  neutral:
    "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700",
  orange:
    "bg-orange-50 text-[#F26522] border-orange-200 dark:bg-orange-950/40 dark:text-orange-400 dark:border-orange-900",
};

const sizeStyles = {
  sm: "text-[11px] px-2 py-0.5 font-semibold",
  md: "text-xs px-2.5 py-1 font-semibold",
};

/**
 * Functional Badge component.
 * Strictly adheres to standard functional radii (no pill buttons/badges).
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
        "inline-flex items-center gap-1 rounded border leading-none select-none",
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
