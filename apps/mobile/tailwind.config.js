// NativeWind v4 runs on Tailwind CSS 3. Theme colors, spacing and type scale come from packages/ui-tokens in A22.
/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {},
  },
  plugins: [],
};
