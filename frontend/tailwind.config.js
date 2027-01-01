/** @type {import('tailwindcss').Config} */
// Design tokens live as CSS variables in src/index.css (so theming/dark mode is a
// one-file change). Tailwind just exposes them as utility classes.
const withVar = (name) => `rgb(var(--${name}) / <alpha-value>)`;

export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-body)'],
        display: ['var(--font-display)'],
      },
      colors: {
        canvas: withVar('canvas'),
        surface: { DEFAULT: withVar('surface'), muted: withVar('surface-muted') },
        line: { DEFAULT: withVar('line'), strong: withVar('line-strong') },
        ink: { DEFAULT: withVar('ink'), muted: withVar('ink-muted'), subtle: withVar('ink-subtle') },
        brand: {
          50: withVar('brand-50'),
          100: withVar('brand-100'),
          500: withVar('brand-500'),
          600: withVar('brand-600'),
          700: withVar('brand-700'),
        },
        accent: withVar('accent'),
        nav: { DEFAULT: withVar('nav-active'), ink: withVar('nav-active-ink') },
        tile: { 1: withVar('tile-1'), 2: withVar('tile-2'), 3: withVar('tile-3'), 4: withVar('tile-4') },
        coral: withVar('coral'),
        mint: withVar('mint'),
        sky: withVar('sky'),
        success: { DEFAULT: withVar('success'), soft: withVar('success-soft') },
        warning: { DEFAULT: withVar('warning'), soft: withVar('warning-soft') },
        danger: { DEFAULT: withVar('danger'), soft: withVar('danger-soft') },
      },
      spacing: {
        // Layout scale from index.css. Use these instead of ad-hoc gaps so every screen breathes the same.
        stack: 'var(--space-stack)',
        group: 'var(--space-group)',
        section: 'var(--space-section)',
        page: 'var(--space-page)',
      },
      borderWidth: { ui: 'var(--bw)' },
      borderRadius: { card: 'var(--radius-card)', ctl: 'var(--radius-ctl)' },
      boxShadow: {
        // Hard offset shadows: the signature of the neo-brutalist style.
        card: 'var(--shadow-card)',
        btn: 'var(--shadow-btn)',
        pop: 'var(--shadow-pop)',
      },
    },
  },
  plugins: [],
}
