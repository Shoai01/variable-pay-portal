import React from "react";
import { cn } from "../../lib/utils.js";

/**
 * hoverable: "lift" raises the card on hover (for clickable tiles);
 * "soft" only deepens its border and shadow (for content panels).
 */
export function Card({ children, className, hoverable, ...props }) {
  return (
    <div
      className={cn(
        "rounded-lg border border-line bg-surface-panel p-6 shadow-card",
        hoverable === "soft" ? "card-glow" : hoverable ? "card-hover" : "",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({ children, className, ...props }) {
  return (
    <div className={cn("mb-5 space-y-1", className)} {...props}>
      {children}
    </div>
  );
}

export function CardTitle({ children, className, ...props }) {
  return (
    <h2
      className={cn(
        "text-lg font-semibold tracking-tight text-content-primary",
        className,
      )}
      {...props}
    >
      {children}
    </h2>
  );
}

export function CardDescription({ children, className, ...props }) {
  return (
    <p
      className={cn("text-sm text-content-muted leading-relaxed", className)}
      {...props}
    >
      {children}
    </p>
  );
}

export function CardContent({ children, className, ...props }) {
  return (
    <div className={cn("space-y-4", className)} {...props}>
      {children}
    </div>
  );
}

export function CardFooter({ children, className, ...props }) {
  return (
    <div
      className={cn(
        "mt-6 pt-4 border-t border-line flex items-center justify-between",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}
