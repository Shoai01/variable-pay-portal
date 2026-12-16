import React from "react";
import { cn } from "../../lib/utils.js";

/**
 * Shimmering placeholder shown while content loads. Size it with className
 * (e.g. "h-4 w-32"). Decorative, so it is hidden from assistive tech.
 */
export function Skeleton({ className, ...props }) {
  return (
    <div
      aria-hidden="true"
      className={cn("skeleton rounded-md h-4 w-full", className)}
      {...props}
    />
  );
}

/** Ready-made stat-tile placeholder matching StatCard's footprint. */
export function StatCardSkeleton({ className }) {
  return (
    <div
      className={cn(
        "rounded-lg border border-line bg-surface-panel p-5 shadow-card flex items-center gap-4",
        className,
      )}
    >
      <Skeleton className="h-11 w-11 rounded-lg shrink-0" />
      <div className="flex-1 space-y-2">
        <Skeleton className="h-6 w-16" />
        <Skeleton className="h-3.5 w-28" />
      </div>
    </div>
  );
}
