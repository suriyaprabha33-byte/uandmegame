/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        arena: {
          bg: '#070b14',
          panel: '#0f1626',
          card: '#151f33',
          border: '#253352',
          gold: '#d4af37',
          goldLight: '#f6d878',
          goldDark: '#9e7d19',
          emerald: '#10b981',
          crimson: '#ef4444',
          cyan: '#38bdf8',
        },
      },
      fontFamily: {
        display: ['"Rajdhani"', '"Segoe UI"', 'system-ui', 'sans-serif'],
        sans: ['"Inter"', '"Segoe UI"', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        gold: '0 0 24px rgba(212, 175, 55, 0.28)',
        panel: '0 16px 40px rgba(0, 0, 0, 0.55)',
      },
    },
  },
  plugins: [],
};
