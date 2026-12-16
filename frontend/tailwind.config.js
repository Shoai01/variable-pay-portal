/** @type {import('tailwindcss').Config} */
const channel = (name) => `rgb(var(--c-${name}) / <alpha-value>)`;

export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  darkMode: ["class", '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: channel("brand"),
          hover: channel("brand-hover"),
          active: channel("brand-active"),
          fg: channel("brand-fg"),
          on: channel("on-brand"),
          // Legacy keys
          orange: channel("brand"),
          "orange-hover": channel("brand-hover"),
          "orange-active": channel("brand-active"),
          "orange-tint": "rgb(var(--c-brand) / 0.12)",
        },
        surface: {
          app: channel("app"),
          panel: channel("panel"),
          sunken: channel("sunken"),
          raised: channel("raised"),
          input: channel("input"),
          "panel-translucent": "var(--color-bg-panel-translucent)",
        },
        content: {
          primary: channel("text"),
          secondary: channel("text-2"),
          muted: channel("text-3"),
        },
        line: {
          DEFAULT: channel("line"),
          strong: channel("line-strong"),
        },
        border: {
          DEFAULT: channel("line"),
        },
        status: {
          success: channel("success"),
          "success-fg": channel("success-fg"),
          "success-bg": "rgb(var(--c-success) / 0.1)",
          warning: channel("warning"),
          "warning-fg": channel("warning-fg"),
          "warning-bg": "rgb(var(--c-warning) / 0.1)",
          error: channel("error"),
          "error-fg": channel("error-fg"),
          "error-bg": "rgb(var(--c-error) / 0.1)",
          info: channel("info"),
          "info-fg": channel("info-fg"),
          "info-bg": "rgb(var(--c-info) / 0.1)",
        },
      },
      borderRadius: {
        sm: "4px",
        DEFAULT: "6px",
        md: "8px",
        lg: "12px",
        xl: "16px",
      },
      fontFamily: {
        sans: [
          "Inter",
          "-apple-system",
          "BlinkMacSystemFont",
          "Segoe UI",
          "Roboto",
          "sans-serif",
        ],
        mono: [
          "JetBrains Mono",
          "ui-monospace",
          "SFMono-Regular",
          "Menlo",
          "monospace",
        ],
      },
      fontSize: {
        // Nothing smaller than 12px anywhere in the product.
        xs: ["0.75rem", { lineHeight: "1.125rem" }],
        sm: ["0.875rem", { lineHeight: "1.375rem" }],
      },
      boxShadow: {
        sm: "var(--shadow-card)",
        card: "var(--shadow-card)",
        "card-hover": "var(--shadow-raised)",
        raised: "var(--shadow-raised)",
        pop: "var(--shadow-pop)",
        orange: "0 0 0 3px rgb(var(--c-brand) / 0.25)",
      },
      keyframes: {
        "fade-in": { from: { opacity: "0" }, to: { opacity: "1" } },
        "slide-up": {
          from: { opacity: "0", transform: "translateY(8px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        "scale-in": {
          from: { opacity: "0", transform: "scale(0.97)" },
          to: { opacity: "1", transform: "scale(1)" },
        },
        shimmer: {
          "100%": { transform: "translateX(100%)" },
        },
        "grow-y": {
          from: { transform: "scaleY(0)" },
          to: { transform: "scaleY(1)" },
        },
      },
      animation: {
        "fade-in": "fade-in 150ms ease-out both",
        "slide-up": "slide-up 220ms cubic-bezier(0.16, 1, 0.3, 1) both",
        "scale-in": "scale-in 180ms cubic-bezier(0.16, 1, 0.3, 1) both",
        shimmer: "shimmer 1.6s infinite",
        "grow-y": "grow-y 650ms cubic-bezier(0.16, 1, 0.3, 1) both",
      },
    },
  },
  plugins: [],
};
