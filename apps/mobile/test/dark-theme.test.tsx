// The dark appearance (A21.4): screens, texts and outlines come from the library theme that ThemeProvider sets.
// The error screens are in error-boundaries.test.tsx and the developer screen in dev-tools.test.tsx.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { render } from '@testing-library/react-native';
import { renderRouter, screen } from 'expo-router/testing-library';
import { StyleSheet, useColorScheme } from 'react-native';

import './router-setup';

import { useSettings } from '../src/features/settings';
import { ThemeProvider } from '../src/lib/theme';
import { Button, PlaceholderScreen } from '../src/lib/ui';
import { renderWithCss } from './css';
import { backgroundOf, contrast, expectReadable, luminance, type Appearance } from './readable';

const APP_DIR = './src/app';

/** The React Native preset replaces useColorScheme with a mock that answers 'light'. */
const systemAppearance = (appearance: Appearance) =>
  jest.mocked(useColorScheme).mockReturnValue(appearance);

beforeEach(() => {
  systemAppearance('dark');
});

afterEach(() => {
  systemAppearance('light');
});

describe.each(['dark', 'light'] as const)('the %s appearance', (appearance) => {
  it.each([
    ['/ara', 'ekran-ara'],
    ['/boyle/bir/adres/yok', 'ekran-bulunamadi'],
    ['/ayarlar', 'ekran-ayarlar'],
  ])('draws %s readably', async (address, testID) => {
    systemAppearance(appearance);
    await renderRouter(APP_DIR, { initialUrl: address });
    expectReadable(screen.getByTestId(testID), appearance);
    const tabBar = screen.queryByTestId('sekme-ara');
    if (tabBar !== null) {
      expect(luminance(backgroundOf(tabBar)) < 0.1).toBe(appearance === 'dark');
    }
  });
});

it('is dark when Gece is chosen on a light system', async () => {
  systemAppearance('light');
  useSettings.setState({ theme: 'gece' });
  try {
    await renderRouter(APP_DIR, { initialUrl: '/ara' });
    expectReadable(screen.getByTestId('ekran-ara'), 'dark');
  } finally {
    useSettings.setState({ theme: 'sistem' });
  }
});

describe('Screen and Button', () => {
  // Without a navigator, so that nothing but Screen itself paints the background.
  it.each(['dark', 'light'] as const)(
    'paint their own background, text and outline (%s)',
    async (appearance) => {
      systemAppearance(appearance);
      // The outline and the fill of a button are classes, so the CSS of the app is compiled.
      const view = await renderWithCss(
        <ThemeProvider preference="sistem">
          <PlaceholderScreen testID="deneme">
            <Button testID="deneme-dugme" label="Deneme" onPress={() => {}} />
          </PlaceholderScreen>
        </ThemeProvider>,
      );
      expectReadable(view.getByTestId('deneme'), appearance);
      const button = view.getByTestId('deneme-dugme');
      const { borderColor } = StyleSheet.flatten(button.props.style);
      expect(contrast(borderColor, backgroundOf(button))).toBeGreaterThanOrEqual(3);
    },
  );

  it('scrolls when the content is taller than the screen', async () => {
    const view = await render(
      <ThemeProvider preference="sistem">
        <PlaceholderScreen testID="deneme" />
      </ThemeProvider>,
    );
    let element = view.getByTestId('deneme').parent;
    while (element !== null && element.props.contentContainerStyle === undefined) {
      element = element.parent;
    }
    expect(element?.type).toBe('RCTScrollView');
    expect(StyleSheet.flatten(element?.props.contentContainerStyle)).toEqual({ flexGrow: 1 });
  });
});
