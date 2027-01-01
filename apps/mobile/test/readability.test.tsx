// Every text of the showcase sections against the ground drawn behind it, in the three themes (A22.3). The class
// scan of design-rules.test.ts cannot see these: text colours are given by `ton`, grounds by other elements.
import { afterAll, beforeAll, describe, expect, it, jest } from '@jest/globals';
import { PortalHost } from '@rn-primitives/portal';
import { themes, type ThemeName } from '@mutalaa/ui-tokens/tokens';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { StyleSheet, View } from 'react-native';
import type { TestInstance } from 'test-renderer';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { mockGate } from './router-setup';

import { ColorSection } from '../src/features/vitrin/components/ColorSection';
import { ComponentSection } from '../src/features/vitrin/components/ComponentSection';
import { MotifSection } from '../src/features/vitrin/components/MotifSection';
import { ReaderSection } from '../src/features/vitrin/components/ReaderSection';
import { TypeSection } from '../src/features/vitrin/components/TypeSection';
import { MushafPage } from '../src/features/reader';
import { ThemeProvider } from '../src/lib/theme';
import { Snackbar, ThemedText } from '../src/lib/ui';
import { renderWithCss } from './css';
import { backgroundOf, contrast } from './readable';
import { databasesOf, syntheticCore } from './support/quran-core';

jest.mock('expo-font', () => ({
  ...jest.requireActual<object>('expo-font'),
  // Embedded fonts are loaded at start; Jest has none.
  isLoaded: () => true,
}));

// The pager and the pane of Mushaf A stand behind the public API of the reader and are not drawn here; they would load
// Gesture Handler.
jest.mock('../src/features/reader/pager/Pager', () => ({ Pager: () => null }));
jest.mock('../src/features/reader/mushaf-a/MushafAPane', () => ({ MushafAPane: () => null }));

// Importing Sentry leaves Jest with an open handle; nothing here reports an error.
jest.mock('../src/lib/telemetry', () => ({ captureError: () => {} }));

const client = new QueryClient();
beforeAll(() => {
  mockGate.databases = databasesOf(syntheticCore().sql);
});
afterAll(() => {
  client.clear();
  mockGate.databases = null;
});

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 16 },
};

const draw = (theme: ThemeName, children: React.ReactNode) =>
  renderWithCss(
    <SafeAreaProvider initialMetrics={metrics}>
      <QueryClientProvider client={client}>
        <ThemeProvider preference={theme}>
          {/* The portal is inside, so that what opens over the section is checked too. */}
          <View testID="zemin" className="bg-background">
            {children}
            <PortalHost />
          </View>
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>,
  );

/** The texts below the 4.5 to 1 of WCAG, with their ratio. */
function unreadable(): string[] {
  const texts = screen.getByTestId('zemin').queryAll((node) => node.type === 'Text');
  expect(texts.length).toBeGreaterThan(0);
  return texts.flatMap((text) => {
    let color: unknown;
    // A text inside a text takes the colour of the outer one.
    for (
      let node: TestInstance | null = text;
      node?.type === 'Text' && color === undefined;
      node = node.parent
    ) {
      color = StyleSheet.flatten(node.props.style)?.color;
    }
    const ratio = contrast(color, backgroundOf(text));
    const what = text.children.filter((child) => typeof child === 'string').join('');
    return ratio < 4.5 ? [`${what}: ${ratio.toFixed(2)}`] : [];
  });
}

describe.each(themes)('the sections in the %s theme', (theme) => {
  it.each([
    ['colours', <ColorSection key="colours" />],
    ['types', <TypeSection key="types" step={undefined} />],
    ['reader', <ReaderSection key="reader" direction="saga" targets={false} />],
    ['components', <ComponentSection key="components" targets={false} />],
    ['motifs', <MotifSection key="motifs" />],
  ])('%s: every text is readable', async (name, section) => {
    await draw(theme, section);
    // Page 1 of the reader section comes from the database.
    if (name === 'reader') await screen.findByTestId('sayfa-icerik-1');
    expect(unreadable()).toEqual([]);
  });

  it('a page with an active ayah and word: every text is readable', async () => {
    await draw(theme, <MushafPage page={1} activeAyah="q:2:2" activeWord="q:2:2:1" />);
    expect(await screen.findByTestId('etkin-ayet-q:2:2')).toBeOnTheScreen();
    expect(unreadable()).toEqual([]);
  });

  it.each([
    ['dialog', 'pencere-ac', 'pencere'],
    ['popover', 'bilgi-ac', 'bilgi'],
    ['list', 'duzen-ac', 'duzen-listesi'],
  ])('the open %s: every text is readable', async (_name, trigger, content) => {
    // Select and popover open where their trigger is. React Native's Jest mock of measure never answers.
    jest
      .requireActual<{ default: { measure: jest.Mock } }>(
        '@react-native/jest-preset/jest/MockNativeMethods',
      )
      .default.measure.mockImplementation((...args: unknown[]) => {
        (args[0] as (...box: number[]) => void)(0, 0, 200, 48, 16, 200);
      });
    await draw(theme, <ComponentSection targets={false} />);
    await act(async () => fireEvent.press(screen.getByTestId(trigger)));
    expect(screen.getByTestId(content)).toBeOnTheScreen();
    expect(unreadable()).toEqual([]);
  });

  it('the undo bar: every text is readable', async () => {
    await draw(theme, <Snackbar message="Deneme öğesi silindi" eventId={1} onUndo={() => {}} />);
    expect(unreadable()).toEqual([]);
  });

  it('the check sees a forbidden pair given by tone', async () => {
    await draw(
      theme,
      <View className="bg-accent">
        {['1', '2', '3', '4', '5', '6'].map((n) => (
          <ThemedText key={n} ton="metinSoluk">
            {`Deneme ${n}`}
          </ThemedText>
        ))}
      </View>,
    );
    // metin-soluk on secim is forbidden in Gece only.
    expect(unreadable().length > 0).toBe(theme === 'gece');
  });
});
