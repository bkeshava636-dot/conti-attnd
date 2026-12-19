/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        stone: 'rgb(var(--color-stone) / <alpha-value>)',
        paper: 'rgb(var(--color-paper) / <alpha-value>)',
        sand: 'rgb(var(--color-sand) / <alpha-value>)',
        hairline: 'rgb(var(--color-hairline) / <alpha-value>)',
        ink: 'rgb(var(--color-ink) / <alpha-value>)',
        'ink-soft': 'rgb(var(--color-ink-soft) / <alpha-value>)',
        pass: 'rgb(var(--color-pass) / <alpha-value>)',
        'pass-text': 'rgb(var(--color-pass-text) / <alpha-value>)',
        sage: 'rgb(var(--color-sage) / <alpha-value>)',
        'sage-soft': 'rgb(var(--color-sage-soft) / <alpha-value>)',
        ochre: 'rgb(var(--color-ochre) / <alpha-value>)',
        'ochre-soft': 'rgb(var(--color-ochre-soft) / <alpha-value>)',
      },
      fontFamily: {
        serif: ['"Fraunces"', 'Georgia', 'serif'],
        sans: ['"Plus Jakarta Sans"', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        pill: '0 6px 24px rgba(24, 34, 29, 0.04)',
        pass: '0 14px 36px rgba(24, 34, 29, 0.16)',
        card: '0 12px 32px rgba(24, 34, 29, 0.06)',
      },
    },
  },
  plugins: [],
};
