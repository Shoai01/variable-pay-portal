import React from "react";
import { AlertCircle, CheckCircle2, AlertTriangle, Info } from "lucide-react";
import { cn } from "../../lib/utils.js";

const iconMap = {
  error: AlertCircle,
  warning: AlertTriangle,
  success: CheckCircle2,
  info: Info,
};

const variantStyles = {
  error: "bg-red-50/70 border-red-200 text-red-900",
  warning: "bg-amber-50/70 border-amber-200 text-amber-900",
  success: "bg-green-50/70 border-green-200 text-green-900",
  info: "bg-sky-50/70 border-sky-200 text-sky-900",
};

const iconStyles = {
  error: "text-[#E53935]",
  warning: "text-[#F59E0B]",
  success: "text-[#16A34A]",
  info: "text-[#38BDF8]",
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
        "rounded-md border p-3.5 flex items-start gap-3 text-sm transition-all",
        variantStyles[variant],
        className,
      )}
      {...props}
    >
      <Icon
        className={cn("w-5 h-5 shrink-0 mt-0.5", iconStyles[variant])}
        aria-hidden="true"
      />
      <div className="flex-1 space-y-0.5">
        {title && <h5 className="font-medium text-inherit">{title}</h5>}
        {children && (
          <div className="text-xs leading-relaxed opacity-90">{children}</div>
        )}
      </div>
    </div>
  );
}
