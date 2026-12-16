import React from "react";
import { cn } from "../../lib/utils.js";

/** Brand spinner. `label` is announced to screen readers. */
export function Spinner({ className, label = "Loading" }) {
  return (
    <span role="status" className="inline-flex">
      <span
        aria-hidden="true"
        className={cn(
          "h-6 w-6 rounded-full border-2 border-line-strong border-t-brand animate-spin",
          className,
        )}
      />
      <span className="sr-only">{label}</span>
    </span>
  );
}
