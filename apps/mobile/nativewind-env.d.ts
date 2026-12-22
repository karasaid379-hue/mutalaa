/// <reference types="nativewind/types" />

// Types the `className` prop of React Native components (NativeWind v4). Written by hand because
// metro.config.js turns NativeWind's own generation off.

// TypeScript 6 checks side-effect imports; the root layout imports global.css for Metro (NativeWind).
declare module '*.css';
