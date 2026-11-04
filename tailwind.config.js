/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "system-ui", "-apple-system", "BlinkMacSystemFont", "Segoe UI", "Roboto", "sans-serif"],
        display: ["Inter", "system-ui", "sans-serif"],
        mono: ["JetBrains Mono", "Courier New", "monospace"],
      },
      colors: {
        "brand-orange":       "#e85d04",
        "brand-orange-dark":  "#c74e03",
        "brand-orange-light": "#fff3ec",
        "brand-orange-50":    "#fff7f0",
        surface: {
          DEFAULT: "#ffffff",
          subtle: "#f9fafb",
          muted: "#f3f4f6",
        },
        border: {
          DEFAULT: "#e5e7eb",
          border: "#e5e7eb",
          strong: "#d1d5db",
        },
        "border-strong": "#d1d5db",
        primary: "#111827",
        secondary: "#6b7280",
        muted: "#9ca3af",
        text: {
          primary: "#111827",
          secondary: "#6b7280",
          muted: "#9ca3af",
        },
        industrial: {
          bg: "#f9fafb",
          surface: "#ffffff",
          low: "#f3f4f6",
          high: "#e5e7eb",
          highest: "#d1d5db",
          outline: "#9ca3af",
          text: "#111827",
          "text-variant": "#6b7280",
        },
      },
      boxShadow: {
        "2xs": "0 1px 1px 0 rgba(0, 0, 0, 0.05)",
        "xs": "0 1px 2px 0 rgba(0, 0, 0, 0.05)",
      },
    },
  },
  plugins: [],
};

