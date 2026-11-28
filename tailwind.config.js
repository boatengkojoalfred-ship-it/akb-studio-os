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
          light: '#f8fafc',
          cardLight: '#ffffff',
          dark: '#061311',
          cardDark: '#0b1e1b',
          emerald: '#10b981',
          emeraldHover: '#059669',
          emeraldGlow: 'rgba(16, 185, 129, 0.25)',
          slateDark: '#0f2924',
          borderDark: '#133e36',
          borderLight: '#e2e8f0'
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
