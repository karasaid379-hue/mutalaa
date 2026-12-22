// Renders with the CSS of the app: global.css compiled with the app's own tailwind.config.js (Tailwind 3.4.19) and
// read by the NativeWind runtime, as Metro does. `nativewind/test` is not used: it needs a Tailwind plugin the app
// does not have, and it compiles without the app's config.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { jest } from '@jest/globals';
import { cssToReactNativeRuntimeOptions } from 'nativewind/dist/metro/common';
import type { ReactElement } from 'react';
import { Platform } from 'react-native';
import { render, setupAllComponents } from 'react-native-css-interop/test';

// The JSX runtime looks a component up when the element is made, so the registration comes before any render.
// Registering warns about React Native's deprecated components, which the app does not use.
const quiet = jest.spyOn(console, 'warn').mockImplementation(() => {});
setupAllComponents();
quiet.mockRestore();

type Postcss = (plugins: unknown[]) => {
  process(css: string, options: { from: undefined }): PromiseLike<{ css: string }>;
};

/** Compiles the utilities of the app's source files and of the given class names; the theme is the app's. */
export async function compile(classes: readonly string[] = []): Promise<string> {
  process.env.NATIVEWIND_OS = Platform.OS;
  const tailwind = jest.requireActual<(config: object) => unknown>('tailwindcss');
  // postcss is a dependency of Tailwind, not of the app.
  const postcss = jest.requireActual<Postcss>(
    require.resolve('postcss', { paths: [dirname(require.resolve('tailwindcss/package.json'))] }),
  );
  const config = jest.requireActual<object>('../tailwind.config.js');
  const input = readFileSync(join(__dirname, '..', 'global.css'), 'utf8');
  // Tailwind reads globs with forward slashes.
  const sources = join(__dirname, '..', 'src').replaceAll('\\', '/');
  const content = [`${sources}/**/*.{ts,tsx}`, { raw: classes.join(' '), extension: 'html' }];
  const result = await postcss([tailwind({ ...config, content })]).process(input, {
    from: undefined,
  });
  return result.css;
}

export async function renderWithCss(element: ReactElement, classes: readonly string[] = []) {
  return render(element, {
    css: await compile(classes),
    cssOptions: cssToReactNativeRuntimeOptions,
  });
}
