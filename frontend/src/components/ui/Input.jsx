import React, { useId } from "react";
import { cn } from "../../lib/utils.js";

/** Shared field chrome so Input and Select look identical. */
export const fieldBase =
  "block w-full h-10 rounded-md border bg-surface-input text-sm text-content-primary placeholder:text-content-muted transition-colors focus-ring disabled:bg-surface-sunken disabled:text-content-muted disabled:cursor-not-allowed disabled:opacity-80";

export const fieldState = (error) =>
  error
    ? "border-status-error focus-visible:border-status-error focus-visible:shadow-[0_0_0_3px_rgb(var(--c-error)/0.2)]"
    : "border-line-strong hover:border-content-muted";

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
          className="block text-sm font-medium text-content-primary"
        >
          {label}
          {required && <span className="text-status-error-fg ml-1">*</span>}
        </label>
      )}

      <div className="relative">
        {LeftIcon && (
          <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-content-muted">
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
            fieldBase,
            fieldState(error),
            LeftIcon ? "pl-10" : "pl-3.5",
            rightElement ? "pr-10" : "pr-3.5",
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
          className="text-xs text-status-error-fg font-medium"
          role="alert"
        >
          {error}
        </p>
      ) : helperText ? (
        <p id={helperId} className="text-xs text-content-muted">
          {helperText}
        </p>
      ) : null}
    </div>
  );
});
