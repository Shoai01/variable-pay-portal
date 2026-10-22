import React, { useId } from "react";
import { cn } from "../../lib/utils.js";

/**
 * Accessible Input component with labels, helper texts, error messaging, and icon adornments.
 */
export const Input = React.forwardRef(function Input(
  {
    label,
    error,
    helperText,
    id: providedId,
    className,
    containerClassName,
    leftIcon: LeftIcon,
    rightElement,
    required = false,
    disabled = false,
    ...props
  },
  ref,
) {
  const generatedId = useId();
  const inputId = providedId || generatedId;
  const errorId = `${inputId}-error`;
  const helperId = `${inputId}-helper`;

  return (
    <div className={cn("w-full space-y-1.5", containerClassName)}>
      {label && (
        <label
          htmlFor={inputId}
          className="block text-sm font-medium text-slate-800"
        >
          {label}
          {required && <span className="text-[#E53935] ml-1">*</span>}
        </label>
      )}

      <div className="relative rounded-md shadow-sm">
        {LeftIcon && (
          <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
            <LeftIcon className="h-4 w-4" aria-hidden="true" />
          </div>
        )}

        <input
          ref={ref}
          id={inputId}
          disabled={disabled}
          required={required}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : helperText ? helperId : undefined}
          className={cn(
            "block w-full h-11 rounded-md border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus-ring",
            LeftIcon ? "pl-10" : "pl-3.5",
            rightElement ? "pr-10" : "pr-3.5",
            error
              ? "border-[#E53935] focus-visible:border-[#E53935] focus-visible:ring-[#E53935]/20"
              : "hover:border-slate-400 focus-visible:border-[#F26522] focus-visible:ring-[#F26522]/20",
            disabled &&
              "bg-slate-50 text-slate-500 cursor-not-allowed opacity-75",
            className,
          )}
          {...props}
        />

        {rightElement && (
          <div className="absolute inset-y-0 right-0 flex items-center pr-3">
            {rightElement}
          </div>
        )}
      </div>

      {error ? (
        <p
          id={errorId}
          className="text-xs text-[#E53935] font-medium"
          role="alert"
        >
          {error}
        </p>
      ) : helperText ? (
        <p id={helperId} className="text-xs text-slate-500">
          {helperText}
        </p>
      ) : null}
    </div>
  );
});
