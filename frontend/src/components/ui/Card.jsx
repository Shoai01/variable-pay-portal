import React from "react";
import { cn } from "../../lib/utils.js";

export function Card({ children, className, ...props }) {
  return (
    <div
      className={cn(
        "rounded-lg border border-slate-200/90 bg-white p-6 sm:p-7 shadow-sm",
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
    <div className={cn("mb-5 space-y-1.5", className)} {...props}>
      {children}
    </div>
  );
}

export function CardTitle({ children, className, ...props }) {
  return (
    <h2
      className={cn(
        "text-xl font-semibold tracking-tight text-slate-900",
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
      className={cn("text-sm text-slate-500 leading-relaxed", className)}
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
        "mt-6 pt-4 border-t border-slate-100 flex items-center justify-between",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}
