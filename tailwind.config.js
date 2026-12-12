/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: { 950: '#071a3d', 900: '#0b2a5b', 800: '#0f3a7a', 700: '#14509e' },
        ocean: { 600: '#1769c9', 500: '#2b86e6', 400: '#4aa3f0', 300: '#7cc0f7', 200: '#b5dcfb', 100: '#e3f1fd', 50: '#f2f8fe' },
        ember: { 600: '#d4560a', 500: '#f26a14', 400: '#ff8a3d', 300: '#ffb07a', 100: '#ffe8d6' },
        ok: { 600: '#15803d', 500: '#22a35a', 100: '#dcf5e6' },
        warn: { 600: '#b45309', 500: '#e59a14', 100: '#fdf0d0' },
        bad: { 600: '#c2362b', 500: '#e5594d', 100: '#fde3e0' },
      },
      fontFamily: { sans: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'] },
      boxShadow: { card: '0 8px 24px -10px rgba(7,26,61,.45)', soft: '0 2px 10px -4px rgba(7,26,61,.3)' },
    },
  },
  plugins: [],
};
