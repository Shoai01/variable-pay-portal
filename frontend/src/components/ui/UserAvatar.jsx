import React from "react";
import { User } from "lucide-react";
import { cn } from "../../lib/utils.js";

const SIZES = {
  sm: "h-8 w-8 text-xs",
  md: "h-10 w-10 text-base",
  lg: "h-12 w-12 text-lg",
};

/**
 * Round profile avatar: the user's initial on a brand gradient, or a person
 * icon when there is no name. Fixed size and non-shrinking so layout pressure
 * can never squeeze it away. `online` adds a green presence dot.
 */
export function UserAvatar({ name, size = "md", online = true, className }) {
  const initial = (name || "").trim()[0]?.toUpperCase();
  return (
    <span
      className={cn("relative inline-flex shrink-0", className)}
      aria-hidden="true"
    >
      <span
        className={cn(
          "flex items-center justify-center rounded-full bg-gradient-to-br from-brand to-brand-active font-bold text-white shadow-raised ring-2 ring-surface-panel",
          SIZES[size] || SIZES.md,
        )}
      >
        {initial || <User className="h-1/2 w-1/2" />}
      </span>
      {online && (
        <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-surface-panel bg-status-success" />
      )}
    </span>
  );
}
