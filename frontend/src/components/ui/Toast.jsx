import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
} from "lucide-react";
import { cn } from "../../lib/utils.js";

/**
 * Toast notifications for the result of an action (saved, submitted, failed).
 *
 * Usage:  const toast = useToast();  toast.success("Grades submitted.");
 *
 * Use toasts for outcomes of operations the user just performed. Keep errors that
 * the user must fix inside a form next to that form, and page load errors on the page.
 */

const DURATIONS_MS = { success: 5000, info: 5000, warning: 7000, error: 8000 };
const MAX_VISIBLE = 4;

const VARIANTS = {
  success: {
    icon: CheckCircle2,
    bar: "bg-[var(--color-status-success)]",
    iconColor: "text-[var(--color-status-success)]",
    title: "Success",
  },
  error: {
    icon: AlertCircle,
    bar: "bg-[var(--color-status-error)]",
    iconColor: "text-[var(--color-status-error)]",
    title: "Something went wrong",
  },
  warning: {
    icon: AlertTriangle,
    bar: "bg-[var(--color-status-warning)]",
    iconColor: "text-[var(--color-status-warning)]",
    title: "Please note",
  },
  info: {
    icon: Info,
    bar: "bg-[var(--color-status-info)]",
    iconColor: "text-[var(--color-status-info)]",
    title: "Notice",
  },
};

const noop = () => {};
const NOOP_TOAST = {
  success: noop,
  error: noop,
  warning: noop,
  info: noop,
  dismiss: noop,
};

const ToastContext = createContext(NOOP_TOAST);

/** Returns the toast functions. Outside a ToastProvider they do nothing. */
export function useToast() {
  return useContext(ToastContext);
}

function ToastItem({ toast, onDismiss }) {
  const { id, variant, title, message, duration } = toast;
  const timer = useRef(null);
  const config = VARIANTS[variant];
  const Icon = config.icon;

  const start = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => onDismiss(id), duration);
  }, [id, duration, onDismiss]);
  const stop = useCallback(() => clearTimeout(timer.current), []);

  useEffect(() => {
    start();
    return stop;
  }, [start, stop]);

  return (
    <div
      role={variant === "error" ? "alert" : "status"}
      onMouseEnter={stop}
      onMouseLeave={start}
      onFocus={stop}
      onBlur={start}
      className="pointer-events-auto flex w-full overflow-hidden rounded-md border border-[var(--color-border)] bg-[var(--color-bg-panel)] shadow-lg"
    >
      <div className={cn("w-1.5 shrink-0", config.bar)} aria-hidden="true" />
      <div className="flex flex-1 items-start gap-3 p-3.5 min-w-0">
        <Icon
          className={cn("w-5 h-5 shrink-0 mt-0.5", config.iconColor)}
          aria-hidden="true"
        />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-[var(--color-text-primary)]">
            {title || config.title}
          </p>
          <p className="mt-0.5 text-xs leading-relaxed text-[var(--color-text-secondary)] break-words">
            {message}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onDismiss(id)}
          aria-label="Dismiss notification"
          className="shrink-0 rounded p-1 text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-app)] focus-ring"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id) => {
    setToasts((current) => current.filter((t) => t.id !== id));
  }, []);

  const show = useCallback((variant, message, options = {}) => {
    if (!message) return;
    setToasts((current) => {
      // The same message twice in a row is one notification, not two.
      if (current.some((t) => t.variant === variant && t.message === message)) {
        return current;
      }
      const toast = {
        id: nextId.current++,
        variant,
        message,
        title: options.title,
        duration: options.duration ?? DURATIONS_MS[variant],
      };
      return [...current, toast].slice(-MAX_VISIBLE);
    });
  }, []);

  const api = useMemo(
    () => ({
      success: (message, options) => show("success", message, options),
      error: (message, options) => show("error", message, options),
      warning: (message, options) => show("warning", message, options),
      info: (message, options) => show("info", message, options),
      dismiss,
    }),
    [show, dismiss],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        aria-label="Notifications"
        className="pointer-events-none fixed top-4 right-4 left-4 sm:left-auto z-[60] flex flex-col gap-2 sm:w-96"
      >
        {toasts.map((toast) => (
          <ToastItem key={toast.id} toast={toast} onDismiss={dismiss} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}
