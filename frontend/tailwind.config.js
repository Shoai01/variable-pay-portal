/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,jsx}",
  ],
  darkMode: ["class", '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        brand: {
          orange: "#F26522",
          "orange-hover": "#FF7D35",
          "orange-active": "#E8581A",
          "orange-tint": "rgba(242, 101, 34, 0.12)",
        },
        surface: {
          app: "var(--color-bg-app)",
          panel: "var(--color-bg-panel)",
          "panel-translucent": "var(--color-bg-panel-translucent)",
          input: "var(--color-bg-input)",
        },
        content: {
          primary: "var(--color-text-primary)",
          secondary: "var(--color-text-secondary)",
          muted: "var(--color-text-muted)",
        },
        border: {
          DEFAULT: "var(--color-border)",
        },
        status: {
          success: "#16A34A",
          "success-bg": "rgba(22, 163, 74, 0.10)",
          warning: "#F59E0B",
          "warning-bg": "rgba(245, 158, 11, 0.10)",
          error: "#E53935",
          "error-bg": "rgba(229, 57, 53, 0.10)",
          info: "#38BDF8",
          "info-bg": "rgba(56, 189, 248, 0.10)",
        },
      },
      borderRadius: {
        sm: "4px",
        DEFAULT: "6px",
        md: "8px",
        lg: "10px",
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
      boxShadow: {
        sm: "0 1px 2px 0 rgba(10, 22, 40, 0.05)",
        card: "0 1px 3px 0 rgba(10, 22, 40, 0.06), 0 1px 2px -1px rgba(10, 22, 40, 0.06)",
        "card-hover": "0 4px 6px -1px rgba(10, 22, 40, 0.08), 0 2px 4px -2px rgba(10, 22, 40, 0.08)",
        orange: "0 0 0 3px rgba(242, 101, 34, 0.20)",
      },
    },
  },
  plugins: [],
};
