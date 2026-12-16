import React from "react";
import { AlertCircle, CheckCircle2, AlertTriangle, Info } from "lucide-react";
import { cn } from "../../lib/utils.js";

const iconMap = {
  error: AlertCircle,
  danger: AlertCircle,
  warning: AlertTriangle,
  success: CheckCircle2,
  info: Info,
};

const variantStyles = {
  error: "bg-status-error/10 border-status-error/30",
  danger: "bg-status-error/10 border-status-error/30",
  warning: "bg-status-warning/10 border-status-warning/30",
  success: "bg-status-success/10 border-status-success/30",
  info: "bg-status-info/10 border-status-info/30",
};

const iconStyles = {
  error: "text-status-error-fg",
  danger: "text-status-error-fg",
  warning: "text-status-warning-fg",
  success: "text-status-success-fg",
  info: "text-status-info-fg",
};

export function Alert({
  variant = "info",
  title,
  children,
  className,
  ...props
}) {
  const Icon = iconMap[variant] || Info;

  return (
    <div
      role="alert"
      className={cn(
        "rounded-lg border p-3.5 flex items-start gap-3 text-sm text-content-primary",
        variantStyles[variant],
        className,
      )}
      {...props}
    >
      <Icon
        className={cn("w-5 h-5 shrink-0 mt-0.5", iconStyles[variant])}
        aria-hidden="true"
      />
      <div className="flex-1 min-w-0 space-y-0.5">
        {title && <h5 className="font-semibold text-inherit">{title}</h5>}
        {children && (
          <div className="text-sm leading-relaxed text-content-secondary">
            {children}
          </div>
        )}
      </div>
    </div>
  );
}
