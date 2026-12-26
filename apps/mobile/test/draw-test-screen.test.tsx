// Tests for the "Çizim sınaması" screen (A24.0), drawn by the real route. Whether a letter is clipped is not seen here:
// that is İ-33.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import { useRef } from 'react';
import { AccessibilityInfo, StyleSheet, useColorScheme } from 'react-native';
import { State } from 'react-native-gesture-handler';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';

import { mockEnv, mockGate } from './router-setup';

import type { Databases } from '../src/db/open';
import { texts } from '../src/features/dev-tools/texts';
import { expectReadable } from './readable';

const t = texts.cizim;
const ADDRESS = '/ayarlar/gelistirici/cizim-sinamasi';

jest.mock('expo-device', () => ({
  isDevice: true,
  manufacturer: 'Deneme',
  modelName: 'X1',
  osVersion: '15',
}));

const mockLoadFont = jest.fn<() => Promise<void>>();
jest.mock('expo-font', () => ({
  ...jest.requireActual<object>('expo-font'),
  loadAsync: () => mockLoadFont(),
}));

interface SheetMockProps {
  ref: React.Ref<unknown>;
  children?: React.ReactNode;
  initialDetentIndex?: number;
  onDismiss?: () => void;
  onDidDismiss?: () => void;
  android_keyboardInputMode?: string;
}
const mockSheet = { present: jest.fn(), dismiss: jest.fn(), keyboard: '' };
jest.mock('@gorhom/bottom-sheet', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const native = jest.requireActual<typeof import('react-native')>('react-native');
  const Pass = ({ children }: { children?: React.ReactNode }) => children;
  return {
    BottomSheetModalProvider: Pass,
    BottomSheetModal: ({ ref, children, onDismiss, android_keyboardInputMode }: SheetMockProps) => {
      mockSheet.keyboard = android_keyboardInputMode ?? '';
      React.useImperativeHandle(ref, () => ({
        present: mockSheet.present,
        dismiss: () => {
          mockSheet.dismiss();
          onDismiss?.();
        },
      }));
      return children;
    },
    BottomSheetBackdrop: () => null,
    BottomSheetScrollView: native.ScrollView,
    BottomSheetTextInput: native.TextInput,
  };
});
jest.mock('@lodev09/react-native-true-sheet', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  return {
    TrueSheet: ({ ref, children, onDidDismiss, initialDetentIndex }: SheetMockProps) => {
      if (initialDetentIndex === 0) mockSheet.present();
      React.useImperativeHandle(ref, () => ({
        dismiss: async () => {
          mockSheet.dismiss();
          onDidDismiss?.();
        },
      }));
      return children;
    },
  };
});

const SAMPLE = {
  source: 'q:1:1:2',
  lineStart: '\u0671\u0628\u062a \u062b\u062c\u062d',
  midLine: '\u062b\u062c\u062d \u0671\u0628\u062a',
};
const mockGet = jest.fn<() => Promise<object | null>>();

beforeEach(() => {
  mockEnv.flavor = 'dev';
  mockLoadFont.mockReset();
  mockSheet.present.mockReset();
  mockSheet.dismiss.mockReset();
  // The testing library of the router puts the mock of Reanimated in place. Its `scrollTo` does nothing, and the
  // list of a test cannot scroll, so the call is what is checked. Its shared values are also new at every render,
  // while the real ones are kept: the pager needs that.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const reanimated = require('react-native-reanimated') as typeof import('react-native-reanimated');
  scrollTo = jest.spyOn(reanimated, 'scrollTo') as unknown as jest.Mock<ScrollTo>;
  jest
    .spyOn(reanimated, 'useSharedValue')
    .mockImplementation(<Value,>(init: Value) => useRef({ value: init }).current as never);
  mockGet.mockReset().mockResolvedValue(SAMPLE);
  mockGate.databases = { content: { sql: { get: mockGet } } } as unknown as Databases;
});
afterEach(() => {
  jest.restoreAllMocks();
  mockGate.databases = null;
});

type ScrollTo = (ref: unknown, x: number, y: number, animated: boolean) => void;
let scrollTo: jest.Mock<ScrollTo>;

const open = (bolum?: string) =>
  renderRouter('./src/app', { initialUrl: bolum ? `${ADDRESS}?bolum=${bolum}` : ADDRESS });

describe('overview', () => {
  it('is linked from the developer screen', async () => {
    const router = await renderRouter('./src/app', { initialUrl: '/ayarlar/gelistirici' });
    await fireEvent.press(screen.getByTestId('cizim-sinamasi-ac'));
    expect(router.getPathname()).toBe(ADDRESS);
  });

  it('says what to do, in numbered steps', async () => {
    await open();
    const steps = within(screen.getByTestId('cizim-adimlar'));
    for (const [index, step] of t.adimlar.entries()) {
      expect(steps.getByText(`${index + 1}. ${step}`)).toBeOnTheScreen();
    }
  });

  it('names the phone, and says when it cannot prove anything', async () => {
    await open();
    const device = within(screen.getByTestId('cizim-cihaz'));
    expect(device.getByText('Model: Deneme X1')).toBeOnTheScreen();
    expect(device.getByText(t.cihazNotu)).toBeOnTheScreen();
    // Jest runs as iOS.
    expect(screen.getByTestId('cizim-uygun-degil')).toHaveAccessibleName(t.uygunDegil);
  });

  it.each([
    ['harf-cizimi-ac', 'ekran-harf-cizimi'],
    ['kaydirma-ac', 'ekran-kaydirma-denemesi'],
  ])('%s opens %s', async (button, panel) => {
    await open();
    await fireEvent.press(screen.getByTestId(button));
    expect(screen.getByTestId(panel)).toBeOnTheScreen();
  });

  it('is not reachable in a public build', async () => {
    mockEnv.flavor = 'public';
    const router = await open();
    expect(router.getPathname()).toBe('/ayarlar');
    expect(screen.queryByTestId('ekran-cizim-sinamasi')).toBeNull();
  });
});

describe('letter drawing', () => {
  const layout = async (height = 20_000) => {
    await waitFor(() => expect(mockGet).toHaveBeenCalledTimes(2));
    await fireEvent(screen.getByTestId('cizim-alani'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 360, height } },
    });
  };
  const boxes = () =>
    screen.getAllByTestId(/^kutu-.*-(100|200)$/).map((box) => box.props.testID as string);

  it.each(['duz', 'liste', 'kaydirici'])('draws all 36 cells in "%s"', async (place) => {
    await open('harf-cizimi');
    await fireEvent.press(screen.getByTestId(`yerlesim-${place}`));
    await layout();
    const small = boxes();
    await fireEvent.press(screen.getByTestId('boyut-2'));
    const large = boxes();
    expect([small.length, large.length]).toEqual([18, 18]);
    expect(new Set([...small, ...large]).size).toBe(36);
  });

  it('writes out what may decide about the clipping', async () => {
    await open('harf-cizimi');
    await layout();
    for (const align of ['right', 'justify', 'center']) {
      for (const overflow of ['visible', 'hidden']) {
        const id = `kutu-AmiriQuran-Regular-vasla-${align}-${overflow}-100`;
        const box = screen.getByTestId(id);
        expect(box.props.selectable).toBe(false);
        expect(box.props.allowFontScaling).toBe(false);
        expect(box.children).toEqual([SAMPLE.lineStart]);
        const style = StyleSheet.flatten(box.props.style);
        expect(style).toMatchObject({
          fontFamily: 'AmiriQuran-Regular',
          fontSize: 30,
          textAlign: align,
          overflow,
          writingDirection: 'rtl',
        });
        const room = StyleSheet.flatten(screen.getByTestId(`${id}-kap`).props.style);
        expect(room.paddingHorizontal).toBeGreaterThanOrEqual(3);
        expect(screen.getByTestId(`${id}-kenar`)).toBeOnTheScreen();
      }
    }
    const middle = screen.getAllByTestId(/^orta-.*-vasla-[a-z]+-visible-100$/);
    expect(middle).toHaveLength(3);
    expect(middle[0]!.children).toEqual([SAMPLE.midLine]);
  });

  it('shows the synthetic U+0622 and says so', async () => {
    await open('harf-cizimi');
    await layout();
    const box = screen.getByTestId('kutu-AmiriQuran-Regular-medde-right-visible-100');
    expect(String(box.children[0]).codePointAt(0)).toBe(0x0622);
    expect(screen.getAllByText(new RegExp(t.sentetik))).toHaveLength(3);
  });

  it('reports the measured lines, next to the note that they prove nothing', async () => {
    await open('harf-cizimi');
    await layout();
    const cell = 'AmiriQuran-Regular-vasla-right-visible-100';
    const report = screen.getByTestId(`satir-${cell}`);
    expect(report).toHaveTextContent(t.olculmedi);
    const [first, second] = SAMPLE.lineStart.split(' ');
    await fireEvent(screen.getByTestId(`kutu-${cell}`), 'textLayout', {
      nativeEvent: { lines: [{ text: `${first} ` }, { text: second }] },
    });
    expect(report).toHaveTextContent('2 satır; satır başı: U+0671, U+062B; metin aynı');
    await fireEvent(screen.getByTestId(`kutu-${cell}`), 'textLayout', {
      nativeEvent: { lines: [{ text: first }] },
    });
    expect(report).toHaveTextContent('1 satır; satır başı: U+0671; metin farklı');
    expect(screen.getByText(new RegExp(`^${t.kanit}`))).toBeOnTheScreen();
  });

  it('turns its pages with buttons', async () => {
    await open('harf-cizimi');
    await layout(300);
    const page = () => screen.getByTestId('cizim-sayfa');
    expect(page()).toHaveTextContent('Sayfa 1 / 9');
    expect(boxes()).toHaveLength(2);
    expect(screen.getByTestId('cizim-onceki')).toBeDisabled();
    await fireEvent.press(screen.getByTestId('cizim-sonraki'));
    expect(page()).toHaveTextContent('Sayfa 2 / 9');
  });

  it.each(['liste', 'kaydirici'])('gives "%s" the chosen removeClippedSubviews', async (place) => {
    await open('harf-cizimi');
    await layout();
    expect(screen.queryByTestId('cizim-kirpma')).toBeNull();
    await fireEvent.press(screen.getByTestId(`yerlesim-${place}`));
    const scroller = () => screen.getByTestId(`yer-${place}`);
    expect(scroller().props.removeClippedSubviews).toBe(false);
    await fireEvent.press(screen.getByTestId('cizim-kirpma'));
    expect(scroller().props.removeClippedSubviews).toBe(true);
  });

  it('has no KFGQPC cell and loads no font without the file', async () => {
    await open('harf-cizimi');
    await layout();
    expect(screen.getByText(new RegExp(t.kfgqpcKapali))).toBeOnTheScreen();
    expect(boxes().every((id) => id.startsWith('kutu-AmiriQuran-Regular-'))).toBe(true);
    expect(mockLoadFont).not.toHaveBeenCalled();
  });

  it('says that the placeholder core has no sample', async () => {
    mockGet.mockResolvedValue(null);
    await open('harf-cizimi');
    await layout();
    expect(screen.getAllByText(t.ornekYok)).toHaveLength(6);
    expect(boxes()).toHaveLength(6);
  });

  it('shows why the samples could not be read', async () => {
    mockGet.mockRejectedValue(new Error('deneme'));
    await open('harf-cizimi');
    expect(await screen.findByText(`${t.okunamadi}: deneme`)).toBeOnTheScreen();
  });
});

describe('scroll trial', () => {
  const scroll = (testID: string, contentOffset: { x: number; y: number }) =>
    fireEvent(screen.getByTestId(testID), 'scroll', {
      nativeEvent: {
        contentOffset,
        contentSize: { width: 604 * 300, height: 2000 },
        layoutMeasurement: { width: 300, height: 400 },
      },
    });
  const swipe = async (end: { translationX: number; velocityX: number }) =>
    act(async () =>
      fireGestureHandler(getByGestureTestId('kaydirma-listesi-surukleme'), [
        { state: State.BEGAN },
        { state: State.ACTIVE, translationX: 0 },
        { translationX: end.translationX },
        { state: State.END, ...end },
      ]),
    );
  const start = async () => {
    await open('kaydirma');
    await fireEvent(screen.getByTestId('kaydirma-alani'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 300, height: 400 } },
    });
  };

  it('is a list from 604 down to 1 without `inverted` or a platform default', async () => {
    await start();
    const list = screen.getByTestId('kaydirma-listesi');
    expect(list.props).toMatchObject({
      horizontal: true,
      scrollEnabled: false,
      removeClippedSubviews: false,
    });
    expect(list.props.inverted).toBeFalsy();
    expect(screen.getByTestId('kaydirma-sayfa-10')).toBeOnTheScreen();
  });

  it('says which axis moved and counts the page', async () => {
    await start();
    const result = () => screen.getByTestId('kaydirma-sonuc');
    expect(result()).toHaveTextContent(t.sonuc.yok);
    await fireEvent(screen.getByTestId('kaydirma-alani'), 'touchStart');
    await scroll('kaydirma-sayfa-10', { x: 0, y: 120 });
    await waitFor(() => expect(result()).toHaveTextContent(t.sonuc.dikey));

    await fireEvent(screen.getByTestId('kaydirma-alani'), 'touchStart');
    // Page 11 is one item before page 10, so the finger goes to the right.
    await scroll('kaydirma-listesi', { x: 593 * 300, y: 0 });
    await swipe({ translationX: 200, velocityX: 0 });
    await waitFor(() => expect(result()).toHaveTextContent(t.sonuc.yatay));
    expect(screen.getByTestId('kaydirma-okuma')).toHaveTextContent(/Yatay: 300 dp, 1 olay/);
    expect(screen.getByTestId('kaydirma-okuma')).toHaveTextContent(/11 \/ 604.*Sayfa değişimi: 1/);

    await scroll('kaydirma-sayfa-10', { x: 0, y: 200 });
    await waitFor(() => expect(result()).toHaveTextContent(t.sonuc.ikisi));
  });

  it('turns one page at most per swipe, and slides there', async () => {
    await start();
    await swipe({ translationX: 900, velocityX: 3000 });
    // Item 594 holds page 10; one item before it, however far and fast the finger went.
    expect(scrollTo).toHaveBeenLastCalledWith(expect.anything(), 593 * 300, 0, true);
    await waitFor(() =>
      expect(screen.getByTestId('kaydirma-okuma')).toHaveTextContent(/11 \/ 604/),
    );
    await swipe({ translationX: -900, velocityX: -3000 });
    expect(scrollTo).toHaveBeenLastCalledWith(expect.anything(), 594 * 300, 0, true);
    await waitFor(() =>
      expect(screen.getByTestId('kaydirma-okuma')).toHaveTextContent(/10 \/ 604/),
    );
  });

  it('stays on the page after a short drag, and drags no further than the next one', async () => {
    await start();
    await swipe({ translationX: 100, velocityX: 0 });
    expect(scrollTo).toHaveBeenLastCalledWith(expect.anything(), 594 * 300, 0, true);
    // The drag itself, from the page it started on.
    expect(scrollTo).toHaveBeenCalledWith(expect.anything(), 594 * 300 - 100, 0, false);
    expect(screen.getByTestId('kaydirma-okuma')).toHaveTextContent(/10 \/ 604/);
  });

  it('jumps instead of sliding when motion is reduced', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    await start();
    await act(async () => {});
    await swipe({ translationX: 200, velocityX: 0 });
    expect(scrollTo).toHaveBeenLastCalledWith(expect.anything(), 593 * 300, 0, false);
  });

  it('lists every motion of the table and keeps its outcome', async () => {
    await start();
    expect(screen.getAllByTestId(/^hareket-[a-zA-Z]+$/)).toHaveLength(10); // nine rows and their scroll view
    for (const [motion, expected] of Object.values(t.hareketler)) {
      expect(screen.getAllByText(motion).length).toBeGreaterThan(0);
      expect(screen.getAllByText(expected).length).toBeGreaterThan(0);
    }
    const kept = () => screen.getByTestId('hareket-capraz-tuttu');
    expect(kept()).not.toBeChecked();
    await fireEvent.press(kept());
    expect(kept()).toBeChecked();
  });
});

describe('sheets', () => {
  it.each(['gorhom', 'truesheet'] as const)(
    'opens and closes %s with the same content',
    async (kind) => {
      await open();
      await fireEvent.press(screen.getByTestId(`alt-sayfa-ac-${kind}`));
      expect(mockSheet.present).toHaveBeenCalled();
      const sheet = within(screen.getByTestId(`alt-sayfa-${kind}`));
      expect(sheet.getByLabelText(t.yaziAlani)).toBeOnTheScreen();
      expect(sheet.getAllByText(/^Deneme paragrafı [0-9]+:/)).toHaveLength(30);
      await fireEvent.press(sheet.getByRole('button', { name: t.kapat }));
      expect(mockSheet.dismiss).toHaveBeenCalledTimes(1);
      await waitFor(() => expect(screen.queryByTestId(`alt-sayfa-${kind}`)).toBeNull());
    },
  );

  // Only a phone shows the keyboard over the sheet (İ-33), so the setting that keeps it away is what is checked.
  it('lets the gorhom sheet move itself away from the keyboard', async () => {
    await open();
    await fireEvent.press(screen.getByTestId('alt-sayfa-ac-gorhom'));
    expect(mockSheet.keyboard).toBe('adjustPan');
  });
});

describe('dark appearance', () => {
  it.each([
    [undefined, 'ekran-cizim-sinamasi'],
    ['harf-cizimi', 'ekran-harf-cizimi'],
    ['kaydirma', 'ekran-kaydirma-denemesi'],
  ])('is readable (%s)', async (bolum, testID) => {
    jest.mocked(useColorScheme).mockReturnValue('dark');
    try {
      await open(bolum);
      await act(async () => {});
      expectReadable(screen.getByTestId(testID), 'dark');
    } finally {
      jest.mocked(useColorScheme).mockReturnValue('light');
    }
  });
});
