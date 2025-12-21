import type { Config } from "tailwindcss";

/**
 * dendrite · tailwind theme — v3 "Deep Space Mission Ops" tokens.
 * Colors, shadows, easings and keyframes mirror the CSS custom properties
 * in src/app/globals.css (the palette source of truth). Accent scale
 * numbering matches Tailwind defaults, so cyan-400 === #22D3EE and
 * existing default-palette classes keep their exact values.
 */
const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        /* v3 surfaces */
        space: {
          base: "#05070F",
          raised: "#0A0E1A",
          panel: "#0D1322",
          inset: "#111830",
          line: "rgba(125, 145, 255, 0.14)",
          "line-strong": "rgba(125, 145, 255, 0.30)",
        },
        /* accent scales — 6 interpolated shades each */
        cyan: {
          100: "#CFFAFE",
          200: "#A5F3FC",
          300: "#67E8F9",
          400: "#22D3EE",
          500: "#06B6D4",
          600: "#0891B2",
        },
        violet: {
          100: "#EDE9FE",
          200: "#DDD6FE",
          300: "#C4B5FD",
          400: "#A78BFA",
          500: "#8B5CF6",
          600: "#7C3AED",
        },
        lime: {
          100: "#F7FEE7",
          200: "#ECFCCB",
          300: "#D9F99D",
          400: "#A3E635",
          500: "#84CC16",
          600: "#65A30D",
        },
        amber: {
          100: "#FFFBEB",
          200: "#FEF3C7",
          300: "#FDE68A",
          400: "#FCD34D",
          500: "#F59E0B",
          600: "#D97706",
        },
        rose: {
          100: "#FFF1F2",
          200: "#FFE4E6",
          300: "#FECDD3",
          400: "#FDA4AF",
          500: "#F43F5E",
          600: "#E11D48",
        },
        /* legacy v2 aliases — remapped onto the v3 palette so old markup keeps working */
        void: "#05070F",
        raised: "#0A0E1A",
        panel: "#0D1322",
        inset: "#111830",
        subline: "rgba(125, 145, 255, 0.14)",
        strongline: "rgba(125, 145, 255, 0.30)",
        ink: "#EDF1FD",
        dim: "#97A3C4",
        faint: "#8A94B8",
        accent: "#22D3EE",
        accentbtn: "#22D3EE",
        accentbtnhover: "#67E8F9",
        signal: "#A3E635",
        ok: "#A3E635",
        warn: "#F59E0B",
        bad: "#F43F5E",
        info: "#22D3EE",
      },
      boxShadow: {
        "glow-cyan": "0 0 24px rgba(34, 211, 238, 0.35)",
        "glow-violet": "0 0 24px rgba(139, 92, 246, 0.35)",
        "glow-lime": "0 0 24px rgba(163, 230, 53, 0.30)",
        "glow-amber": "0 0 24px rgba(245, 158, 11, 0.30)",
        "glow-rose": "0 0 24px rgba(244, 63, 94, 0.32)",
        panel:
          "0 0 0 1px rgba(125, 145, 255, 0.14), 0 4px 12px -6px rgba(0, 0, 0, 0.5), 0 18px 40px -16px rgba(0, 0, 0, 0.7), inset 0 1px 0 rgba(160, 180, 255, 0.08)",
      },
      fontFamily: {
        display: [
          "var(--font-geist)",
          "ui-sans-serif",
          "system-ui",
          "-apple-system",
          "Segoe UI",
          "Roboto",
          "Helvetica Neue",
          "Arial",
          "sans-serif",
        ],
        sans: [
          "var(--font-geist)",
          "ui-sans-serif",
          "system-ui",
          "-apple-system",
          "Segoe UI",
          "Roboto",
          "Helvetica Neue",
          "Arial",
          "sans-serif",
        ],
        mono: ["var(--font-geist-mono)", "ui-monospace", "SF Mono", "Menlo", "monospace"],
      },
      letterSpacing: {
        display: "-0.03em",
        hud: "0.2em",
        "hud-wide": "0.3em",
      },
      backgroundImage: {
        "panel-glass": "linear-gradient(160deg, rgba(16, 22, 44, 0.72), rgba(8, 12, 26, 0.55))",
        "panel-glass-strong": "linear-gradient(160deg, rgba(16, 22, 44, 0.92), rgba(8, 12, 26, 0.85))",
        "grad-hero": "linear-gradient(94deg, #22D3EE, #8B5CF6)",
        "glow-indigo": "radial-gradient(ellipse 80% 50% at 50% 0%, rgba(99, 102, 241, 0.16), transparent 70%)",
      },
      transitionTimingFunction: {
        swift: "cubic-bezier(0.65, 0.05, 0.36, 1)",
        spring: "cubic-bezier(0.34, 1.56, 0.64, 1)",
        reveal: "cubic-bezier(0.16, 1, 0.3, 1)",
      },
      borderRadius: {
        sm: "6px",
        md: "8px",
        lg: "12px",
      },
      /* keyframes are duplicated verbatim in globals.css so raw-CSS
         consumers (`animation: floatY …`) work without the utility */
      keyframes: {
        floatY: {
          "0%, 100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-8px)" },
        },
        pulseGlow: {
          "0%, 100%": { opacity: "0.55" },
          "50%": { opacity: "1" },
        },
        scanline: {
          "0%": { transform: "translateY(-100%)" },
          "100%": { transform: "translateY(100%)" },
        },
        shimmer: {
          "0%": { transform: "translateX(-150%)" },
          "100%": { transform: "translateX(150%)" },
        },
        gradShift: {
          "0%, 100%": { backgroundPosition: "0% 50%" },
          "50%": { backgroundPosition: "100% 50%" },
        },
        ripple: {
          "0%": { transform: "scale(1)", opacity: "0.75" },
          "70%, 100%": { transform: "scale(2.6)", opacity: "0" },
        },
        tick: {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: "0.25" },
        },
        orbit: {
          from: { transform: "rotate(0deg) translateX(var(--orbit-r, 14px)) rotate(0deg)" },
          to: { transform: "rotate(360deg) translateX(var(--orbit-r, 14px)) rotate(-360deg)" },
        },
        dashFlow: {
          from: { strokeDashoffset: "var(--dash-len, 24)" },
          to: { strokeDashoffset: "0" },
        },
        riseIn: {
          from: { opacity: "0", transform: "translateY(24px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        countUp: {
          from: { opacity: "0", transform: "translateY(8px) scale(0.96)" },
          to: { opacity: "1", transform: "none" },
        },
      },
      animation: {
        floatY: "floatY 6s ease-in-out infinite",
        pulseGlow: "pulseGlow 2.4s ease-in-out infinite",
        scanline: "scanline 5.5s linear infinite",
        shimmer: "shimmer 2.8s linear infinite",
        gradShift: "gradShift 8s ease infinite",
        ripple: "ripple 2.2s ease-out infinite",
        tick: "tick 1.1s ease-in-out infinite",
        orbit: "orbit 12s linear infinite",
        dashFlow: "dashFlow 1.2s linear infinite",
        riseIn: "riseIn 700ms cubic-bezier(0.16, 1, 0.3, 1) both",
        countUp: "countUp 500ms cubic-bezier(0.16, 1, 0.3, 1) both",
      },
    },
  },
  plugins: [],
};
export default config;
