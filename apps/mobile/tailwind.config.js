// NativeWind v4 runs on Tailwind CSS 3. Colours, spacing, corners and type sizes come from packages/ui-tokens
// (its preset replaces the default palette, so only token colours exist).
/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset'), require('@mutalaa/ui-tokens/nativewind-preset')],
  // 'class', so that a stray dark: class can never follow the system appearance (K-55).
  darkMode: 'class',
};
