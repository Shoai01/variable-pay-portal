import React from "react";
import { Sun, Moon } from "lucide-react";

const OPTIONS = [
  { value: "light", label: "Light", Icon: Sun, activeIcon: "text-status-warning-fg" },
  { value: "dark", label: "Dark", Icon: Moon, activeIcon: "text-brand-fg" },
];

/**
 * Light / Dark segmented switch. A single "thumb" slides under the active
 * option, so changing theme animates instead of snapping.
 *
 * `compact` stacks the two options vertically as icon-only buttons, for the
 * narrow collapsed sidebar.
 */
export function ThemeToggle({ theme, onChange, compact = false }) {
  const index = theme === "dark" ? 1 : 0;

  return (
    <div
      role="radiogroup"
      aria-label="Color theme"
      className={`relative grid rounded-lg border border-line bg-surface-sunken p-0.5 ${
        compact ? "grid-rows-2" : "grid-cols-2"
      }`}
    >
      <span
        aria-hidden="true"
        className={`absolute rounded-md border border-line/60 bg-surface-panel shadow-sm transition-transform duration-300 ease-[cubic-bezier(0.4,0,0.2,1)] motion-reduce:transition-none ${
          compact
            ? "inset-x-0.5 top-0.5 h-[calc(50%-2px)]"
            : "inset-y-0.5 left-0.5 w-[calc(50%-2px)]"
        }`}
        style={{
          transform: compact
            ? `translateY(${index * 100}%)`
            : `translateX(${index * 100}%)`,
        }}
      />
      {OPTIONS.map(({ value, label, Icon, activeIcon }) => {
        const isActive = theme === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={isActive}
            aria-label={`${label} theme`}
            title={`${label} theme`}
            onClick={() => onChange(value)}
            className={`relative z-10 flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors duration-300 focus-ring ${
              isActive
                ? "text-content-primary"
                : "text-content-muted hover:text-content-secondary"
            }`}
          >
            <Icon
              className={`w-3.5 h-3.5 shrink-0 transition-colors duration-300 ${
                isActive ? activeIcon : ""
              }`}
              aria-hidden="true"
            />
            {!compact && <span>{label}</span>}
          </button>
        );
      })}
    </div>
  );
}
