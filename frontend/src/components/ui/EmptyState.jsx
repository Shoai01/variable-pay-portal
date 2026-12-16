import React from "react";
import { Inbox } from "lucide-react";
import { cn } from "../../lib/utils.js";

/**
 * Friendly "nothing here" panel: icon, headline, one line of guidance and an
 * optional action. Used by tables and any list that can come back empty.
 */
export function EmptyState({
  icon: Icon = Inbox,
  title = "No records found",
  description,
  action,
  className,
}) {
  return (
    <div
      className={cn(
        "mx-auto flex max-w-sm flex-col items-center justify-center gap-2 px-6 py-12 text-center",
        className,
      )}
    >
      <div className="rounded-full border border-line bg-surface-sunken p-3">
        <Icon className="h-6 w-6 text-content-muted" aria-hidden="true" />
      </div>
      <p className="text-sm font-semibold text-content-primary">{title}</p>
      {description && (
        <p className="text-sm text-content-muted">{description}</p>
      )}
      {action && <div className="pt-2">{action}</div>}
    </div>
  );
}
