import React from "react";
import { cn } from "../../lib/utils.js";

/**
 * Reusable AutomationEdge Brand Logo component.
 * Supports full horizontal wordmark and compact icon mark.
 */
export function BrandLogo({
  variant = "full",
  className,
  alt = "AutomationEdge",
  ...props
}) {
  const isIcon = variant === "icon";
  const src = isIcon
    ? "automation-edge-icon.png"
    : "automation-edge-logo.png";

  return (
    <img
      src={`${import.meta.env.BASE_URL}${src}`}
      alt={alt}
      loading="eager"
      className={cn(
        "select-none object-contain",
        isIcon ? "h-10 w-10 shrink-0" : "h-7 w-auto shrink-0",
        className,
      )}
      {...props}
    />
  );
}
