/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        studio: {
          light: 'var(--studio-light)',
          cardLight: 'var(--studio-card-light)',
          dark: 'var(--studio-dark)',
          cardDark: 'var(--studio-card-dark)',
          emerald: 'var(--studio-accent)',
          emeraldHover: 'var(--studio-accent-hover)',
          emeraldGlow: 'var(--studio-accent-glow)',
          slateDark: 'var(--studio-slate-dark)',
          borderDark: 'var(--studio-border-dark)',
          borderLight: 'var(--studio-border-light)'
        }
      },
      fontFamily: {
        sans: ['-apple-system', 'BlinkMacSystemFont', '"SF Pro Display"', '"SF Pro Text"', 'Inter', 'sans-serif'],
        mono: ['"SF Mono"', 'Menlo', 'Monaco', 'Courier New', 'monospace'],
      }
    },
  },
  plugins: [],
}
