import React, { useId } from "react";
import { cn } from "../../lib/utils.js";
import { fieldBase, fieldState } from "./Input.jsx";

/**
 * Native <select> wearing the same chrome as Input. Keeps platform
 * accessibility and keyboard behaviour; only the look is unified.
 */
export const Select = React.forwardRef(function Select(
  {
    label,
    error,
    helperText,
    id: providedId,
    className,
    containerClassName,
    required = false,
    children,
    ...props
  },
  ref,
) {
  const generatedId = useId();
  const selectId = providedId || generatedId;

  return (
    <div className={cn("w-full space-y-1.5", containerClassName)}>
      {label && (
        <label
          htmlFor={selectId}
          className="block text-sm font-medium text-content-primary"
        >
          {label}
          {required && <span className="text-status-error-fg ml-1">*</span>}
        </label>
      )}
      <div className="relative">
        <select
          ref={ref}
          id={selectId}
          required={required}
          aria-invalid={Boolean(error)}
          className={cn(
            fieldBase,
            fieldState(error),
            "pl-3.5 pr-9 cursor-pointer",
            className,
          )}
          {...props}
        >
          {children}
        </select>
      </div>
      {error ? (
        <p className="text-xs text-status-error-fg font-medium" role="alert">
          {error}
        </p>
      ) : helperText ? (
        <p className="text-xs text-content-muted">{helperText}</p>
      ) : null}
    </div>
  );
});
