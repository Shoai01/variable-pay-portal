import React, { useId } from "react";
import { cn } from "../../lib/utils.js";

/**
 * CSS-only tooltip that appears on hover and keyboard focus.
 * Wrap any single element; `content` is the hint text.
 */
export function Tooltip({ content, children, side = "top", className }) {
  const id = useId();
  if (!content) return children;

  return (
    <span className={cn("group/tip relative inline-flex", className)}>
      {React.isValidElement(children)
        ? React.cloneElement(children, { "aria-describedby": id })
        : children}
      <span
        id={id}
        role="tooltip"
        className={cn(
          "pointer-events-none absolute left-1/2 z-50 w-max max-w-xs -translate-x-1/2 rounded-md bg-content-primary px-2.5 py-1.5 text-xs font-medium text-surface-panel opacity-0 shadow-raised transition-opacity duration-150 group-hover/tip:opacity-100 group-focus-within/tip:opacity-100",
          side === "top" ? "bottom-full mb-2" : "top-full mt-2",
        )}
      >
        {content}
      </span>
    </span>
  );
}
