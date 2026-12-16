import React from "react";
import { Loader2 } from "lucide-react";
import { cn } from "../../lib/utils.js";

/**
 * Button following the design tokens: 8px radius, 32/40/48px heights.
 * Colours come from theme tokens so every variant works in light and dark.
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
    "inline-flex items-center justify-center font-semibold rounded-md focus-ring select-none whitespace-nowrap transition-[background-color,border-color,box-shadow,color,transform] duration-150 active:scale-[0.985] disabled:opacity-50 disabled:pointer-events-none disabled:cursor-not-allowed";

  const sizeStyles = {
    sm: "h-8 px-3 text-xs gap-1.5",
    md: "h-10 px-4 text-sm gap-2",
    lg: "h-12 px-5 text-base gap-2.5",
  };

  const variantStyles = {
    primary:
      "bg-brand hover:bg-brand-hover active:bg-brand-active text-white shadow-sm hover:shadow-raised border border-transparent",
    secondary:
      "bg-surface-panel hover:bg-surface-sunken active:bg-surface-sunken text-content-primary border border-line-strong shadow-sm",
    outline:
      "bg-transparent hover:bg-surface-sunken active:bg-surface-sunken text-content-secondary hover:text-content-primary border border-line-strong",
    ghost:
      "bg-transparent hover:bg-surface-sunken active:bg-line text-content-secondary hover:text-content-primary border border-transparent",
    // Soft orange: an attention-worthy but reversible action (e.g. reopening a
    // submitted grade). Lighter than primary, so it can repeat on every row.
    accent:
      "bg-brand/10 hover:bg-brand/15 active:bg-brand/20 text-brand-fg border border-brand/30",
    danger:
      "bg-status-error hover:brightness-90 active:brightness-75 text-white shadow-sm border border-transparent",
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
