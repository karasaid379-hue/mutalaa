// The token classes of the app, compiled with its Tailwind config and resolved against the variables of
// ThemeProvider (A22.4): in every theme, with alpha, and also for what a portal draws at the root.
import { afterEach, describe, expect, it } from '@jest/globals';
import { PortalHost, Portal } from '@rn-primitives/portal';
import { colors, themeVars } from '@mutalaa/ui-tokens/tokens';
import { StyleSheet, View } from 'react-native';
import { screen } from 'react-native-css-interop/test';

import { NO_PREVIEW, usePreview } from '../src/lib/preview';
import { ThemeProvider } from '../src/lib/theme';
import { renderWithCss } from './css';

const CLASSES = [
  'bg-yuzey',
  'text-metin',
  'bg-primary/20',
  'bg-popover',
  'bg-perde',
  'border-input',
  'rounded-md',
  'rounded-xl',
  'min-h-12',
  'p-4',
];

const rgb = (name: string, theme: 'kagit' | 'ahar' | 'gece') =>
  themeVars[theme][`--${name}`]!.split(' ').join(', ');

const styleOf = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID).props.style);

// The runtime keeps the alpha as a 32 bit float.
const rounded = (color: unknown) =>
  String(color).replace(/[0-9]+\.[0-9]+/g, (n) => String(Math.round(Number(n) * 1000) / 1000));

async function draw(theme: 'kagit' | 'ahar' | 'gece') {
  await renderWithCss(
    <ThemeProvider preference={theme}>
      <View testID="yuzey" className="bg-yuzey" />
      <View testID="olcu" className="min-h-12 rounded-md p-4" />
      <Portal name="deneme">
        <View testID="portal" className="border-input bg-primary/20" />
        <View testID="portal-kart" className="rounded-xl bg-popover" />
        <View testID="portal-perde" className="bg-perde" />
      </Portal>
      <PortalHost />
    </ThemeProvider>,
    CLASSES,
  );
}

afterEach(() => usePreview.setState(NO_PREVIEW));

describe.each(['kagit', 'ahar', 'gece'] as const)('the %s theme', (theme) => {
  it('gives the classes the token colours', async () => {
    await draw(theme);
    expect(styleOf('yuzey').backgroundColor).toBe(`rgba(${rgb('yuzey', theme)}, 1)`);
    expect(styleOf('tema-koku').flex).toBe(1);
  });

  it('reaches what a portal draws, with the alpha of the class', async () => {
    await draw(theme);
    expect(rounded(styleOf('portal').backgroundColor)).toBe(`rgba(${rgb('baglanti', theme)}, 0.2)`);
    expect(styleOf('portal').borderTopColor ?? styleOf('portal').borderColor).toBe(
      `rgba(${rgb('cizgi-guclu', theme)}, 1)`,
    );
    expect(styleOf('portal-kart').backgroundColor).toBe(`rgba(${rgb('yuzey-ust', theme)}, 1)`);
    expect(styleOf('portal-perde').backgroundColor).toBe(colors[theme].perde);
  });

  it('writes sizes in px, not in the 14 px rem of NativeWind', async () => {
    await draw(theme);
    const box = styleOf('olcu');
    expect(box.minHeight).toBe(48);
    expect(box.paddingTop ?? box.padding).toBe(16);
    expect(styleOf('olcu').borderTopLeftRadius ?? styleOf('olcu').borderRadius).toBe(8);
    expect(styleOf('portal-kart').borderTopLeftRadius ?? styleOf('portal-kart').borderRadius).toBe(
      16,
    );
  });
});

it('lets the showcase preview win over the saved theme', async () => {
  usePreview.setState({ theme: 'gece' });
  await draw('kagit');
  expect(styleOf('yuzey').backgroundColor).toBe(`rgba(${rgb('yuzey', 'gece')}, 1)`);
});
