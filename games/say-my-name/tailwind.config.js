import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('.', import.meta.url)).replace(/\\/g, '/');

/** @type {import('tailwindcss').Config} */
export default {
  content: [`${dir}index.html`, `${dir}src/**/*.{js,jsx}`],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['"Fredoka"', '"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
      },
      colors: {
        brand: {
          purple: '#6D28D9',
          purpleLight: '#7C3AED',
          lilac: '#C084FC',
          lilacSoft: '#E9D5FF',
          emerald: '#10B981',
          emeraldDark: '#059669',
          darkBg: '#09090B',
          darkSurface: '#14141C',
          darkCard: '#1B1B26',
        },
      },
      keyframes: {
        cardEnter: {
          '0%': { opacity: '0', transform: 'translateY(16px) scale(0.96) rotate(-1deg)' },
          '100%': { opacity: '1', transform: 'translateY(0) scale(1) rotate(0deg)' },
        },
        cardFlip: {
          '0%': { opacity: '0', transform: 'rotateY(-18deg) scale(0.95)' },
          '100%': { opacity: '1', transform: 'rotateY(0deg) scale(1)' },
        },
        pulseUrgent: {
          '0%, 100%': { transform: 'scale(1)' },
          '50%': { transform: 'scale(1.06)' },
        },
        floatSlow: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-6px)' },
        },
      },
      animation: {
        'card-enter': 'cardEnter 0.28s cubic-bezier(0.22, 1, 0.36, 1)',
        'card-flip': 'cardFlip 0.35s cubic-bezier(0.22, 1, 0.36, 1)',
        'pulse-urgent': 'pulseUrgent 0.6s ease-in-out infinite',
        'float-slow': 'floatSlow 4s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
