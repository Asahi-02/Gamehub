import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('.', import.meta.url)).replace(/\\/g, '/');
const root = fileURLToPath(new URL('..', import.meta.url)).replace(/\\/g, '/');

/** @type {import('tailwindcss').Config} */
export default {
  content: [
    `${dir}index.html`,
    `${dir}src/**/*.{ts,tsx}`,
    `${root}packages/game-sdk/src/**/*.{ts,tsx}`,
    `${root}games/*/src/**/*.{ts,tsx}`,
  ],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['"Fredoka"', '"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
