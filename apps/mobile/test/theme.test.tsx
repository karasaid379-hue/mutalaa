// Tests for src/lib/theme (A21.4): 'sistem' resolution and following the system appearance.
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, render, screen } from '@testing-library/react-native';
import { Text, useColorScheme } from 'react-native';

import { resolveTheme, ThemeProvider, useTheme, type ThemePreference } from '../src/lib/theme';

type Listener = (preferences: { colorScheme: string }) => void;

// A fake system appearance. Its state lives inside the factory: NativeWind subscribes while the imports run,
// before any variable of this file exists.
jest.mock('react-native/Libraries/Utilities/Appearance', () => {
  let scheme: 'light' | 'dark' = 'light';
  const listeners = new Set<Listener>();
  return {
    getColorScheme: () => scheme,
    setColorScheme: () => {},
    addChangeListener: (listener: Listener) => {
      listeners.add(listener);
      return { remove: () => listeners.delete(listener) };
    },
    /** Test helper: what the operating system does when the user switches appearance. */
    changeSystemScheme: (next: 'light' | 'dark') => {
      scheme = next;
      listeners.forEach((listener) => listener({ colorScheme: next }));
    },
  };
});

const appearance = jest.requireMock<{ changeSystemScheme: (scheme: 'light' | 'dark') => void }>(
  'react-native/Libraries/Utilities/Appearance',
);

async function changeSystemAppearance(scheme: 'light' | 'dark') {
  await act(async () => appearance.changeSystemScheme(scheme));
}

function ActiveTheme() {
  return <Text testID="tema">{useTheme()}</Text>;
}

function renderWith(preference: ThemePreference) {
  return render(
    <ThemeProvider preference={preference}>
      <ActiveTheme />
    </ThemeProvider>,
  );
}

beforeEach(() => {
  appearance.changeSystemScheme('light');
  // The React Native preset replaces useColorScheme with a constant; use the real hook, which subscribes to
  // the (fake) Appearance module above.
  const actual = jest.requireActual<{ default: typeof useColorScheme }>(
    'react-native/Libraries/Utilities/useColorScheme',
  );
  jest.mocked(useColorScheme).mockImplementation(actual.default);
});

describe('resolveTheme', () => {
  it.each([
    ['sistem', 'light', 'kagit'],
    ['sistem', 'dark', 'gece'],
    ['sistem', 'unspecified', 'kagit'],
    ['sistem', null, 'kagit'],
    ['kagit', 'dark', 'kagit'],
    ['ahar', 'dark', 'ahar'],
    ['gece', 'light', 'gece'],
  ] as const)('%s with a %s system is %s', (preference, scheme, theme) => {
    expect(resolveTheme(preference, scheme)).toBe(theme);
  });
});

describe('ThemeProvider', () => {
  it("follows the system while the preference is 'sistem'", async () => {
    await renderWith('sistem');
    expect(screen.getByTestId('tema')).toHaveTextContent('kagit');
    await changeSystemAppearance('dark');
    expect(screen.getByTestId('tema')).toHaveTextContent('gece');
    await changeSystemAppearance('light');
    expect(screen.getByTestId('tema')).toHaveTextContent('kagit');
  });

  it('keeps a chosen theme when the system appearance changes', async () => {
    await renderWith('ahar');
    await changeSystemAppearance('dark');
    expect(screen.getByTestId('tema')).toHaveTextContent('ahar');
  });

  it('gives Kâğıt outside a provider', async () => {
    await render(<ActiveTheme />);
    expect(screen.getByTestId('tema')).toHaveTextContent('kagit');
  });
});
