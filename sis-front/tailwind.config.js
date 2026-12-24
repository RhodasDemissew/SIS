/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      // Made for telling similar letters and numbers apart (I, l, 1, 0, O), which matters for names and grades.
      fontFamily: {
        sans: ['"Atkinson Hyperlegible Next Variable"', '"Noto Sans Ethiopic"', 'Nyala', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
