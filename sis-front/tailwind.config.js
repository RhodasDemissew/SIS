/** Colours are defined once in src/index.css, with a light and a dark value each. */
const token = (name) => `rgb(var(--${name}) / <alpha-value>)`;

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
        page: token('page'),
        surface: token('surface'),
        sunken: token('sunken'),
        ink: token('ink'),
        muted: token('muted'),
        line: { DEFAULT: token('line'), strong: token('line-strong') },
        accent: { DEFAULT: token('accent'), hover: token('accent-hover'), text: token('accent-text'), soft: token('accent-soft') },
        mark: token('mark'),
        good: { DEFAULT: token('good'), soft: token('good-soft'), text: token('good-text') },
        fair: { DEFAULT: token('fair'), soft: token('fair-soft'), text: token('fair-text') },
        poor: { DEFAULT: token('poor'), soft: token('poor-soft'), text: token('poor-text') },
        daisy: '#F5B82E',
        night: { DEFAULT: '#1B1A3F', deep: '#14132E' },
      },
      borderColor: { DEFAULT: 'rgb(var(--line))' },
      // Made for telling similar letters and numbers apart (I, l, 1, 0, O), which matters for names and grades.
      fontFamily: {
        sans: ['"Atkinson Hyperlegible Next Variable"', '"Noto Sans Ethiopic"', 'Nyala', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
