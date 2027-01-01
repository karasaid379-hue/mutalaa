// The bars of the reader on a narrow phone (360 dp) with the usual and the largest system font, with the CSS of the
// app. Where a line of a label breaks is not seen here (İ-34).
import { afterAll, describe, expect, it, jest } from '@jest/globals';
import { screen, within } from '@testing-library/react-native';
import { Dimensions, StyleSheet } from 'react-native';

import { PageNavButtons } from '../src/features/reader/components/PageNavButtons';
import { ReaderTopBar } from '../src/features/reader/components/ReaderTopBar';
import { renderWithCss } from './css';

const window = Dimensions.get('window');

function setFontScale(fontScale: number) {
  const next = { ...window, width: 360, fontScale };
  Dimensions.set({ window: next, screen: next });
}

afterAll(() => Dimensions.set({ window, screen: window }));

const styleOf = (testID: string) =>
  StyleSheet.flatten(screen.getByTestId(testID).props.style) ?? {};

const arrows = (testID: string) =>
  screen.getByTestId(testID).queryAll((node) => node.type === 'RNSVGSvgView').length;

it.each([
  [320, 1, true],
  [320, 1.1, false],
  [360, 1.2, true],
  [360, 1.3, false],
  [411, 1.45, true],
])('at %s dp and %s the zoom buttons stand between the others: %s', async (width, scale, one) => {
  const window = Dimensions.get('window');
  Dimensions.set({ window: { ...window, width, fontScale: scale } });
  await renderWithCss(
    <PageNavButtons page={42} count={604} direction="rtl" zoom onTurn={jest.fn()} />,
  );
  const row = screen.getByTestId('sonraki-sayfa').parent!;
  expect(within(row).queryByTestId('sayfa-buyut') !== null).toBe(one);
  expect(screen.getByTestId('sayfa-buyut')).toHaveAccessibleName('Büyüt');
  Dimensions.set({ window });
});

describe.each([
  ['the usual font', 1, false],
  ['200%', 2, true],
])('with %s', (_name, fontScale, large) => {
  it('gives the title of the top bar a row of its own only when it is large', async () => {
    setFontScale(fontScale);
    await renderWithCss(
      <ReaderTopBar
        title="Deneme A · Cüz 1 · s. 42"
        spokenTitle="Deneme A, Cüz 1, sayfa 42"
        hidden={false}
      />,
    );
    expect(styleOf('okuyucu-ust-cubuk').flexDirection).toBe(large ? undefined : 'row');
    expect(styleOf('okuyucu-ust-dugmeler').flexDirection).toBe('row');
    expect(screen.getByRole('header')).toHaveAccessibleName('Deneme A, Cüz 1, sayfa 42');
    expect(screen.getByText('Deneme A · Cüz 1 · s. 42')).toBeOnTheScreen();
    expect(screen.getByTestId('fihrist-ac')).toHaveAccessibleName('Fihrist');
    expect(screen.getByTestId('okuma-ayarlari-ac')).toHaveAccessibleName('Okuma ayarları');
    expect(screen.getByTestId('okuyucu-menu-ac')).toHaveAccessibleName('Diğer seçenekler');
  });

  it.each([
    ['pages', undefined, 'Sonraki sayfa', 'Önceki sayfa', 'Sayfa 42'],
    ['groups', { first: 261, last: 280 }, 'Sonraki âyetler', 'Önceki âyetler', 'Âyet 261–280'],
  ])(
    'keeps the whole labels of the buttons of %s, without arrows when they are large',
    async (_unit, group, next, previous, number) => {
      setFontScale(fontScale);
      await renderWithCss(
        <PageNavButtons page={42} count={604} direction="rtl" group={group} onTurn={jest.fn()} />,
      );
      expect(screen.getByTestId('sonraki-sayfa')).toHaveAccessibleName(next);
      expect(screen.getByTestId('onceki-sayfa')).toHaveAccessibleName(previous);
      expect(screen.getByTestId('sayfa-numarasi')).toHaveAccessibleName(number);
      expect(arrows('sonraki-sayfa')).toBe(large ? 0 : 1);
      expect(arrows('onceki-sayfa')).toBe(large ? 0 : 1);
      // The number stands between the buttons, or on the row above them.
      const row = screen.getByTestId('sonraki-sayfa').parent!;
      expect(StyleSheet.flatten(row.props.style).flexDirection).toBe('row');
      expect(within(row).queryByTestId('sayfa-numarasi') === null).toBe(large);
    },
  );
});
