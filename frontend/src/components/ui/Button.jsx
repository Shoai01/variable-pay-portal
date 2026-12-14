import React from "react";
import { Loader2 } from "lucide-react";
import { cn } from "../../lib/utils.js";

/**
 * Functional Button component following design system tokens.
 * Strictly avoids pill shapes (uses standard 6px-10px radii).
 */
export const Button = React.forwardRef(function Button(
  {
    children,
    className,
    variant = "primary",
    size = "md",
    isLoading = false,
    disabled = false,
    type = "button",
    icon: Icon,
    iconPosition = "left",
    ...props
  },
  ref,
) {
  const baseStyles =
    "inline-flex items-center justify-center font-medium rounded-md focus-ring select-none transition-all duration-150 active:scale-[0.99] disabled:opacity-50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:transform-none";

  const sizeStyles = {
    sm: "h-8 px-3 text-xs gap-1.5",
    md: "h-11 px-4 text-sm gap-2",
    lg: "h-12 px-5 text-base gap-2.5",
  };

  const variantStyles = {
    primary:
      "bg-[#F26522] hover:bg-[#FF7D35] hover:shadow-md hover:-translate-y-0.5 active:bg-[#E8581A] active:translate-y-0 active:scale-[0.99] text-white shadow-sm border border-transparent",
    secondary:
      "bg-white hover:bg-slate-50 active:bg-slate-100 text-slate-800 border border-slate-200 shadow-sm",
    outline:
      "bg-transparent hover:bg-slate-50 active:bg-slate-100 text-slate-700 border border-slate-300",
    ghost:
      "bg-transparent hover:bg-slate-100 text-slate-700 active:bg-slate-200 border border-transparent",
    // Soft orange: an attention-worthy but reversible action (e.g. reopening a
    // submitted grade). Lighter than primary, so it can repeat on every row.
    accent:
      "bg-orange-50 hover:bg-orange-100 active:bg-orange-200 text-orange-700 border border-orange-300 font-semibold dark:bg-orange-950/40 dark:hover:bg-orange-950/70 dark:active:bg-orange-950 dark:text-orange-300 dark:border-orange-800",
    danger:
      "bg-[#E53935] hover:bg-red-700 active:bg-red-800 text-white shadow-sm border border-transparent",
  };

  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || isLoading}
      aria-busy={isLoading}
      className={cn(
        baseStyles,
        sizeStyles[size],
        variantStyles[variant],
        className,
      )}
      {...props}
    >
      {isLoading ? (
        <>
          <Loader2
            className="w-4 h-4 animate-spin shrink-0"
            aria-hidden="true"
          />
          <span>{children}</span>
        </>
      ) : (
        <>
          {Icon && iconPosition === "left" && (
            <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
          )}
          <span>{children}</span>
          {Icon && iconPosition === "right" && (
            <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
          )}
        </>
      )}
    </button>
  );
});
