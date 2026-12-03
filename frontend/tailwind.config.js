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
        campus: {
          50: '#f0f5fc',
          100: '#e1ecf9',
          200: '#c5daf4',
          300: '#99beec',
          400: '#679be2',
          500: '#417bd6',
          600: '#2d61be',
          700: '#254ea0',
          800: '#224383',
          900: '#1b3260',
          950: '#101d3b',
        },
        memo: {
          gold: '#c59b27',
          border: '#e2b342',
          bg: '#fffbf0',
        }
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
        serif: ['Merriweather', 'Georgia', 'Cambria', 'serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'Menlo', 'monospace']
      }
    },
  },
  plugins: [],
}
