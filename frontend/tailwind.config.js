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
        header: { DEFAULT: withVar('header'), ink: withVar('header-ink') },
        accent: withVar('accent'),
        success: { DEFAULT: withVar('success'), soft: withVar('success-soft') },
        warning: { DEFAULT: withVar('warning'), soft: withVar('warning-soft') },
        danger: { DEFAULT: withVar('danger'), soft: withVar('danger-soft') },
      },
      borderRadius: { card: 'var(--radius-card)', ctl: 'var(--radius-ctl)' },
      boxShadow: {
        card: '0 1px 2px rgb(15 23 42 / 0.04), 0 1px 3px rgb(15 23 42 / 0.06)',
        pop: '0 12px 32px rgb(15 23 42 / 0.14)',
      },
    },
  },
  plugins: [],
}
