// A page of Mod C (A24.3), drawn from a synthetic core. Whether a letter is clipped is not seen here: the settings that
// were proven on the phone (İ-33) are locked, the drawing is looked at in İ-34.
import { afterEach, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { colors } from '@mutalaa/ui-tokens/tokens';
import { ayahEnd, buildPageBlocks, segmentAyah, TextIntegrityError } from '@mutalaa/reader-core';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { AccessibilityInfo, Dimensions, StyleSheet } from 'react-native';
import type { TestInstance } from 'test-renderer';

import { mockGate } from './router-setup';

import { MushafPage } from '../src/features/reader';
import { AyahFlow } from '../src/features/reader/mushaf-c/AyahFlow';
import { useSettings } from '../src/features/settings';
import { ThemeProvider } from '../src/lib/theme';
import {
  BESMELE,
  databasesOf,
  SURAH_NAME,
  SURAH_NAME_AR,
  syntheticCore,
  type SyntheticCore,
} from './support/quran-core';

// The pager and the pane of Mushaf A stand behind the public API of the reader and are not drawn here; they would load
// Gesture Handler.
jest.mock('../src/features/reader/pager/Pager', () => ({ Pager: () => null }));
jest.mock('../src/features/reader/mushaf-a/MushafAPane', () => ({ MushafAPane: () => null }));

const mockFont = { loaded: true };
jest.mock('expo-font', () => ({
  ...jest.requireActual<object>('expo-font'),
  isLoaded: () => mockFont.loaded,
}));

const mockCapture = jest.fn<(error: unknown, report: { errorKind: string }) => void>();
jest.mock('../src/lib/telemetry', () => ({
  captureError: (error: unknown, report: { errorKind: string }) => mockCapture(error, report),
}));

let core: SyntheticCore;
let client: QueryClient;

beforeAll(() => {
  core = syntheticCore();
});

beforeEach(() => {
  client = new QueryClient();
  mockFont.loaded = true;
  mockCapture.mockReset();
  mockGate.databases = databasesOf(core.sql);
});

afterEach(() => {
  client.clear();
  mockGate.databases = null;
  useSettings.setState({ arabicScale: 1 });
  jest.restoreAllMocks();
});

const draw = (page: ReactElement) =>
  render(
    <QueryClientProvider client={client}>
      <ThemeProvider preference="kagit">{page}</ThemeProvider>
    </QueryClientProvider>,
  );

const drawn = (page = 1) => screen.findByTestId(`sayfa-icerik-${page}`);

const textOf = (node: TestInstance): string =>
  node.children.map((child) => (typeof child === 'string' ? child : textOf(child))).join('');

const styleOf = (node: TestInstance) => StyleSheet.flatten(node.props.style) ?? {};

const ids = (pattern: RegExp) =>
  screen
    .getByTestId('sayfa-icerik-1')
    .queryAll((node) => pattern.test(String(node.props.testID ?? '')))
    .map((node) => String(node.props.testID));

/** The Text that draws the paragraph of an ayah. */
function paragraphOf(anchor: string): TestInstance {
  let node = screen.getByTestId(`ayet-${anchor}`);
  while (node.parent?.type === 'Text') node = node.parent;
  return node;
}

const end = (ayet: number) => ayahEnd(ayet).mark;
const SECOND = `Deneme kelime${end(1)} Deneme kelime${end(2)} `;

describe('the blocks of page 1', () => {
  it('stand in reading order', async () => {
    await draw(<MushafPage page={1} />);
    await drawn();
    expect(ids(/^(cuz|sure-basi|besmele|secde|ayet-q:2:1$|ayet-q:1:1$)/)).toEqual([
      'cuz-1',
      'sure-basi-1',
      'ayet-q:1:1',
      'sure-basi-2',
      'besmele-q:2:1-kap',
      'besmele-q:2:1',
      'ayet-q:2:1',
      'secde-q:2:2',
      'cuz-2',
    ]);
    expect(screen.getByText('Cüz 2')).toBeOnTheScreen();
    expect(screen.getByText('Secde âyeti')).toBeOnTheScreen();
  });

  it('name a surah from the pack, and by its number without a name', async () => {
    await draw(<MushafPage page={1} />);
    await drawn();
    expect(screen.getByRole('header', { name: `${SURAH_NAME} Sûresi, 7 âyet` })).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: '2. sûre, 286 âyet' })).toBeOnTheScreen();
    expect(screen.getByText(SURAH_NAME_AR)).toHaveProp('accessibilityLanguage', 'ar');
    expect(styleOf(screen.getByText(SURAH_NAME_AR))).toMatchObject({ writingDirection: 'rtl' });
  });

  it('draw the parts of a paragraph and nothing between them', async () => {
    await draw(<MushafPage page={1} />);
    await drawn();
    expect(textOf(paragraphOf('q:2:1'))).toBe(SECOND);
    expect(textOf(screen.getByTestId('besmele-q:2:1'))).toBe(BESMELE);
    expect(textOf(screen.getByTestId('ayet-q:2:1'))).toBe(`Deneme kelime${end(1)} `);
    expect(screen.getByTestId('ayet-sonu-q:2:1')).toHaveProp('accessibilityLabel', '1. âyet sonu');
  });
});

describe('the drawing of the Quran text (K-57 item 9)', () => {
  const room = (size: number) => Math.ceil(size * Dimensions.get('window').fontScale * 0.1);

  it('keeps every setting that was proven on the phone', async () => {
    await draw(<MushafPage page={1} />);
    await drawn();
    for (const [node, align] of [
      [paragraphOf('q:2:1'), 'justify'],
      [screen.getByTestId('besmele-q:2:1'), 'center'],
    ] as const) {
      expect(node.props.selectable).toBe(false);
      expect(node.props.accessibilityLanguage).toBe('ar');
      // The system font size stays on.
      expect(node.props.allowFontScaling).not.toBe(false);
      expect(node.props.maxFontSizeMultiplier).toBeUndefined();
      expect(styleOf(node)).toMatchObject({
        fontFamily: 'AmiriQuran-Regular',
        fontSize: 30,
        lineHeight: 66,
        writingDirection: 'rtl',
        textAlign: align,
        overflow: 'visible',
        color: colors.kagit.metin,
      });
      expect(styleOf(node.parent!)).toMatchObject({
        paddingHorizontal: room(30),
        paddingBottom: room(30),
        overflow: 'visible',
      });
    }
    // No span takes another face or size.
    for (const span of paragraphOf('q:2:1').queryAll((node) => node.type === 'Text')) {
      expect(styleOf(span)).not.toHaveProperty('fontFamily');
      expect(styleOf(span)).not.toHaveProperty('fontSize');
    }
  });

  it('follows the Arabic size of the settings', async () => {
    useSettings.setState({ arabicScale: 1.5 });
    await draw(<MushafPage page={1} />);
    await drawn();
    expect(styleOf(paragraphOf('q:2:1'))).toMatchObject({ fontSize: 45, lineHeight: 99 });
    expect(styleOf(paragraphOf('q:2:1').parent!).paddingHorizontal).toBe(room(45));
  });
});

describe('words', () => {
  it('are pressed one by one, and a long press opens nothing', async () => {
    const onWordPress = jest.fn();
    await draw(<MushafPage page={1} onWordPress={onWordPress} />);
    await drawn();
    const word = screen.getByTestId('kelime-q:2:1:2');
    // No role is given: React Native then makes a pressable span a link (Text.js), the only kind of span that Android
    // lets a screen reader stop at. The preset of Jest mocks Text, so only what is given can be read here.
    expect(word.props.accessibilityRole).toBeUndefined();
    expect(word.props.onLongPress).toEqual(expect.any(Function));
    await fireEvent(word, 'longPress');
    expect(onWordPress).not.toHaveBeenCalled();
    await fireEvent.press(word);
    expect(onWordPress.mock.calls).toEqual([['q:2:1:2']]);
  });

  it('have no spans of their own while a screen reader runs', async () => {
    jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockResolvedValueOnce(true);
    await draw(<MushafPage page={1} onWordPress={() => {}} />);
    await drawn();
    expect(ids(/^kelime-/)).toEqual([]);
    expect(screen.getByTestId('ayet-q:2:1').props.onPress).toBeUndefined();
    expect(textOf(paragraphOf('q:2:1'))).toBe(SECOND);

    // Turned off while the page is open.
    const listener = jest
      .mocked(AccessibilityInfo.addEventListener)
      .mock.calls.filter(([name]) => String(name) === 'screenReaderChanged')
      .at(-1)?.[1] as unknown as (on: boolean) => void;
    await act(async () => listener(false));
    expect(screen.getByTestId('kelime-q:2:1:1')).toBeOnTheScreen();
    expect(textOf(paragraphOf('q:2:1'))).toBe(SECOND);
  });
});

describe('a pause sign', () => {
  // Cihaz: a line broke at the space and left the sign alone at the start of the next one (K-57 item 1).
  it('is drawn after a no-break space, and nothing else changes', async () => {
    const text = 'Deneme \u06D7 kelime';
    const rows = [
      { anchor: 'q:2:2:1', word: 1, char_start: 0, char_end: 6, text_uthmani: 'Deneme' },
      { anchor: 'q:2:2:2', word: 2, char_start: 9, char_end: 15, text_uthmani: 'kelime' },
    ];
    const [block] = buildPageBlocks([segmentAyah({ anchor: 'q:2:2', text }, rows)], []);
    await draw(<AyahFlow parts={block?.kind === 'akis' ? block.parts : []} />);
    expect(textOf(screen.getByTestId('ayet-q:2:2'))).toBe(`Deneme\u00A0\u06D7 kelime${end(2)} `);
  });
});

describe('the active ayah and word', () => {
  it('are marked by more than their colour', async () => {
    await draw(<MushafPage page={1} activeAyah="q:2:2" activeWord="q:2:2:1" />);
    await drawn();
    expect(ids(/^etkin-ayet-/)).toEqual(['etkin-ayet-q:2:2']);
    const active = screen.getByTestId('etkin-ayet-q:2:2');
    expect(active.queryAll((node) => node.props.testID === 'ayet-q:2:2')).toHaveLength(1);
    expect(styleOf(active).backgroundColor).toBe(colors.kagit.sesAyet);
    expect(styleOf(screen.getByTestId('kelime-q:2:2:1')).textDecorationLine).toBe('underline');
    expect(styleOf(screen.getByTestId('kelime-q:2:2:2')).textDecorationLine).toBeUndefined();
    expect(styleOf(screen.getByTestId('ayet-sonu-q:2:2'))).toMatchObject({
      textDecorationLine: 'underline',
    });
    // The lâl of a prostration ayah gives way on the ground of the active one.
    expect(styleOf(screen.getByTestId('ayet-sonu-q:2:2')).color).toBeUndefined();
    expect(textOf(paragraphOf('q:2:1'))).toBe(SECOND);
  });

  it('leave the end of a prostration ayah lâl otherwise', async () => {
    await draw(<MushafPage page={1} />);
    await drawn();
    expect(styleOf(screen.getByTestId('ayet-sonu-q:2:2')).color).toBe(colors.kagit.isaret);
    expect(styleOf(screen.getByTestId('ayet-sonu-q:2:1')).color).toBeUndefined();
  });
});

describe('a page that cannot be drawn', () => {
  const noText = () => {
    expect(screen.queryByTestId('sayfa-icerik-1')).toBeNull();
    expect(screen.queryByText(/Deneme/)).toBeNull();
  };

  it('says that it is loading', async () => {
    const never = () => new Promise<never>(() => {});
    mockGate.databases = databasesOf({ all: never, get: never });
    await draw(<MushafPage page={1} />);
    expect(screen.getByTestId('sayfa-yukleniyor')).toHaveProp('accessibilityLabel', 'Hazırlanıyor');
  });

  it('draws no Quran text without Amiri Quran, and tries again', async () => {
    mockFont.loaded = false;
    await draw(<MushafPage page={1} />);
    expect(await screen.findByTestId('sayfa-hata')).toBeOnTheScreen();
    expect(mockCapture.mock.calls.map(([, report]) => report.errorKind)).toEqual([
      'kuran_yazi_tipi',
    ]);
    noText();
    mockFont.loaded = true;
    await fireEvent.press(screen.getByRole('button', { name: 'Yeniden dene' }));
    expect(await drawn()).toBeOnTheScreen();
  });

  it('is not drawn when a text is damaged, and the report holds no text', async () => {
    const damaged = syntheticCore();
    damaged.db.exec("UPDATE quran_word SET text_uthmani = 'Denemf' WHERE anchor = 'q:2:1:1'");
    mockGate.databases = databasesOf(damaged.sql);
    await draw(<MushafPage page={1} />);
    expect(await screen.findByTestId('sayfa-hata')).toBeOnTheScreen();
    noText();
    const [error, report] = mockCapture.mock.calls[0]!;
    expect(error).toBeInstanceOf(TextIntegrityError);
    expect((error as Error).message).not.toMatch(/Denem|kelime/);
    expect(report).toMatchObject({ errorKind: 'metin_butunlugu', packId: 'core' });

    damaged.db.exec("UPDATE quran_word SET text_uthmani = 'Deneme' WHERE anchor = 'q:2:1:1'");
    await fireEvent.press(screen.getByTestId('sayfa-yeniden-dene'));
    expect(await drawn()).toBeOnTheScreen();
    damaged.db.close();
  });

  it('is not drawn when the page map is not complete', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const broken = syntheticCore();
    broken.db.exec('DELETE FROM page_map WHERE page = 5');
    mockGate.databases = databasesOf(broken.sql);
    await draw(<MushafPage page={1} />);
    expect(await screen.findByTestId('sayfa-hata')).toBeOnTheScreen();
    expect(warn).toHaveBeenCalledWith('page_map eksik');
    expect(mockCapture.mock.calls[0]?.[1]).toMatchObject({ errorKind: 'sayfa_haritasi' });
    broken.db.close();
  });

  it('has no page 605', async () => {
    await draw(<MushafPage page={605} />);
    expect(await screen.findByTestId('sayfa-hata')).toBeOnTheScreen();
  });
});
