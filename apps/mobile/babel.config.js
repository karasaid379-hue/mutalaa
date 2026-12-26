// NativeWind v4: babel-preset-expo compiles JSX with the NativeWind runtime (jsxImportSource), and the
// nativewind/babel preset adds the styling transforms. babel-preset-expo adds the Reanimated worklets plugin itself.
module.exports = function (api) {
  api.cache(true);
  return {
    presets: [['babel-preset-expo', { jsxImportSource: 'nativewind' }], 'nativewind/babel'],
    // The Drizzle migrations and the licence texts are imported as text.
    plugins: [['inline-import', { extensions: ['.sql', '.txt'] }]],
  };
};
