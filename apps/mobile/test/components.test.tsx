// The shared components with the CSS of the app (A22.4): open and close, the states a screen reader hears, the
// 48 dp targets, motion, and the Skeleton's animation.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { colors } from '@mutalaa/ui-tokens/tokens';
import { PortalHost } from '@rn-primitives/portal';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Dimensions, StyleSheet, Text, View } from 'react-native';
import * as Reanimated from 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import './router-setup';

import { ComponentSection } from '../src/features/vitrin/components/ComponentSection';
import { useReduceMotion } from '../src/lib/motion';
import { NO_PREVIEW, usePreview } from '../src/lib/preview';
import { ThemeProvider } from '../src/lib/theme';
import {
  BehindModals,
  Button,
  IconButton,
  Skeleton,
  Snackbar,
  TabIcon,
  SearchIcon,
  withArabic,
} from '../src/lib/ui';
import { Dialog, DialogContent, DialogTrigger } from '../src/lib/ui/reusables/dialog';
import { Popover, PopoverContent, PopoverTrigger } from '../src/lib/ui/reusables/popover';
import { Progress } from '../src/lib/ui/reusables/progress';
import { Select, SelectContent, SelectItem, SelectTrigger } from '../src/lib/ui/reusables/select';
import { renderWithCss } from './css';

jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual<typeof Reanimated>('react-native-reanimated');
  return {
    ...actual,
    __esModule: true,
    default: actual.default,
    cancelAnimation: jest.fn(actual.cancelAnimation),
    withRepeat: jest.fn(actual.withRepeat),
    withSpring: jest.fn(actual.withSpring),
  };
});

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 16 },
};

function App({
  children,
  theme = 'kagit',
}: {
  children: React.ReactNode;
  theme?: 'kagit' | 'gece';
}) {
  return (
    <SafeAreaProvider initialMetrics={metrics}>
      <ThemeProvider preference={theme}>
        {children}
        <PortalHost />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const draw = () =>
  renderWithCss(
    <App>
      <ComponentSection targets={false} />
    </App>,
  );

const styleOf = (node: { props: { style?: unknown } }) =>
  StyleSheet.flatten(node.props.style as object) as Record<string, unknown>;

// Select and popover open where their trigger is. React Native's Jest mock of measure never answers.
const nativeMethods = jest.requireActual<{ default: { measure: jest.Mock } }>(
  '@react-native/jest-preset/jest/MockNativeMethods',
).default;

beforeEach(() => {
  jest.clearAllMocks();
  nativeMethods.measure.mockImplementation((...args: unknown[]) => {
    const answer = args[0] as (...box: number[]) => void;
    answer(0, 0, 200, 48, 16, 200);
  });
});

afterEach(() => usePreview.setState(NO_PREVIEW));

describe('a button of a set of choices', () => {
  it('is said as selected when it is', async () => {
    await renderWithCss(
      <App>
        <Button testID="secili" label="Deneme" selected onPress={() => {}} />
      </App>,
    );
    expect(screen.getByTestId('secili').props.accessibilityState).toMatchObject({
      selected: true,
    });
  });
});

describe('Arabic words inside a Turkish text', () => {
  it('get a span of their own, with their language', async () => {
    const letters = '\u0628 \u062a \u062b';
    await renderWithCss(
      <App>
        <Text testID="karisik">{withArabic(`Deneme ${letters} sonu`)}</Text>
      </App>,
    );
    const [span] = screen.getByTestId('karisik').queryAll((node) => node.type === 'Text');
    expect(span?.props.accessibilityLanguage).toBe('ar');
    expect(span?.children).toEqual([letters]);
  });

  it('leave a text without Arabic as it is', () => {
    expect(withArabic('Deneme')).toBe('Deneme');
  });
});

describe('dialog', () => {
  it('opens with a Turkish close button of 48 dp and closes with it', async () => {
    await draw();
    expect(screen.queryByTestId('pencere')).toBeNull();
    await fireEvent.press(screen.getByTestId('pencere-ac'));
    expect(screen.getByRole('heading', { name: 'Deneme penceresi' })).toBeOnTheScreen();
    const close = screen.getByRole('button', { name: 'Kapat' });
    expect(styleOf(close)).toMatchObject({ minHeight: 48, minWidth: 48 });
    expect(screen.queryByText('Close')).toBeNull();
    await fireEvent.press(close);
    expect(screen.queryByTestId('pencere')).toBeNull();
  });

  it('closes with its own action too', async () => {
    await draw();
    await fireEvent.press(screen.getByTestId('pencere-ac'));
    await fireEvent.press(screen.getByTestId('pencere-tamam'));
    expect(screen.queryByTestId('pencere')).toBeNull();
  });
});

describe('popover', () => {
  it('opens and closes when the outside is pressed', async () => {
    await draw();
    await fireEvent.press(screen.getByTestId('bilgi-ac'));
    expect(screen.getByText('Deneme açıklaması.')).toBeOnTheScreen();
    let outside = screen.getByTestId('bilgi').parent;
    while (outside && outside.props.onPress === undefined && outside.props.onClick === undefined) {
      outside = outside.parent;
    }
    await fireEvent.press(outside!);
    expect(screen.queryByTestId('bilgi')).toBeNull();
  });
});

describe('select', () => {
  it('opens, takes a choice and closes', async () => {
    await draw();
    expect(screen.getByText('Seçin')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('duzen-ac'));
    const option = screen.getByTestId('duzen-liste');
    expect(styleOf(option).minHeight).toBe(48);
    await fireEvent.press(option);
    expect(screen.queryByTestId('duzen-listesi')).toBeNull();
    expect(screen.queryByText('Seçin')).toBeNull();
    expect(screen.getByTestId('duzen-ac')).toHaveTextContent('Liste');
  });
});

describe('content taller than the screen', () => {
  type Node = ReturnType<typeof screen.getByTestId>;
  const isScroll = (node: Node) => String(node.type) === 'RCTScrollView';
  /** The scroll view around a node, if there is one below `limit`. */
  function scrolledIn(node: Node, limit: Node) {
    for (let at = node.parent; at && at !== limit; at = at.parent) if (isScroll(at)) return true;
    return false;
  }

  it('a dialog is as high as the screen at most and scrolls, with its close button kept', async () => {
    await draw();
    await fireEvent.press(screen.getByTestId('pencere-ac'));
    const content = screen.getByTestId('pencere');
    expect(styleOf(content).maxHeight).toBe('100%');
    expect(scrolledIn(screen.getByRole('heading', { name: 'Deneme penceresi' }), content)).toBe(
      true,
    );
    expect(scrolledIn(screen.getByRole('button', { name: 'Kapat' }), content)).toBe(false);
  });

  it.each([
    ['popover', 'bilgi-ac', 'bilgi'],
    ['list', 'duzen-ac', 'duzen-listesi'],
  ])('a %s keeps inside the bars and scrolls', async (_name, trigger, id) => {
    await draw();
    await act(async () => fireEvent.press(screen.getByTestId(trigger)));
    const content = screen.getByTestId(id);
    // Less than the window: the system bars and the tab bar stay free.
    expect(Number(styleOf(content).maxHeight)).toBeGreaterThan(0);
    expect(Number(styleOf(content).maxHeight)).toBeLessThan(Dimensions.get('window').height);
    expect(content.queryAll(isScroll)).toHaveLength(1);
  });

  it.each([
    ['kagit', 'bilgi-ac', 'bilgi', `0px 2px 12px ${colors.kagit.metin}14`],
    ['kagit', 'duzen-ac', 'duzen-listesi', `0px 2px 12px ${colors.kagit.metin}14`],
    ['gece', 'bilgi-ac', 'bilgi', undefined],
    ['gece', 'duzen-ac', 'duzen-listesi', undefined],
  ] as const)('in %s, the shadow behind %s', async (theme, trigger, id, shadow) => {
    await renderWithCss(
      <App theme={theme}>
        <ComponentSection targets={false} />
      </App>,
    );
    await act(async () => fireEvent.press(screen.getByTestId(trigger)));
    expect(styleOf(screen.getByTestId(id)).boxShadow).toBe(shadow);
  });
});

describe('a popover', () => {
  it('has a close button of 48 dp that closes it', async () => {
    await draw();
    await act(async () => fireEvent.press(screen.getByTestId('bilgi-ac')));
    const close = screen.getByRole('button', { name: 'Kapat' });
    expect(styleOf(close)).toMatchObject({ minHeight: 48, minWidth: 48 });
    await fireEvent.press(close);
    expect(screen.queryByTestId('bilgi')).toBeNull();
  });
});

describe('a list opened inside another layer', () => {
  const list = (
    <Select>
      <SelectTrigger testID="ic" accessibilityLabel="Deneme listesi" placeholder="Seçin" />
      <SelectContent>
        <SelectItem testID="secenek" value="a" label="Deneme 1" />
      </SelectContent>
    </Select>
  );
  const layers = {
    dialog: (
      <Dialog>
        <DialogTrigger testID="dis">
          <Text>Deneme</Text>
        </DialogTrigger>
        <DialogContent testID="kutu">{list}</DialogContent>
      </Dialog>
    ),
    popover: (
      <Popover>
        <PopoverTrigger testID="dis">
          <Text>Deneme</Text>
        </PopoverTrigger>
        <PopoverContent testID="kutu">{list}</PopoverContent>
      </Popover>
    ),
  };

  it.each(['dialog', 'popover'] as const)(
    'hides what the %s holds from the screen reader while the list is open',
    async (layer) => {
      await renderWithCss(<App>{layers[layer]}</App>);
      await act(async () => fireEvent.press(screen.getByTestId('dis')));
      // Both what is scrolled and the close button.
      const access = () => {
        const content = screen.getByTestId('kutu', { includeHiddenElements: true });
        const [scroll] = content.queryAll((node) => String(node.type) === 'RCTScrollView');
        const close = screen.getByRole('button', { name: 'Kapat', includeHiddenElements: true });
        return [scroll!.props.importantForAccessibility, close.props.importantForAccessibility];
      };
      expect(access()).toEqual(['auto', 'auto']);
      await act(async () => fireEvent.press(screen.getByTestId('ic')));
      expect(access()).toEqual(['no-hide-descendants', 'no-hide-descendants']);
      await act(async () => fireEvent.press(screen.getByTestId('secenek')));
      expect(access()).toEqual(['auto', 'auto']);
    },
  );
});

describe('icon button', () => {
  const draw = (disabled: boolean, press: () => void) =>
    renderWithCss(
      <App>
        <IconButton
          testID="simge"
          icon={SearchIcon}
          label="Deneme"
          disabled={disabled}
          onPress={press}
        />
      </App>,
    );
  const button = () => screen.getByTestId('simge');

  it('is 48 dp and changes its fill while pressed', async () => {
    await draw(false, () => {});
    expect(styleOf(button())).toMatchObject({ minHeight: 48, minWidth: 48 });
    const idle = styleOf(button()).backgroundColor;
    await act(async () => fireEvent(button(), 'pressIn'));
    expect(styleOf(button()).backgroundColor).not.toBe(idle);
  });

  it('disabled is faded, said and does nothing', async () => {
    const press = jest.fn();
    await draw(true, press);
    expect(button()).toBeDisabled();
    expect(Number(styleOf(button()).opacity)).toBeCloseTo(0.5);
    await fireEvent.press(button());
    expect(press).not.toHaveBeenCalled();
  });
});

describe('states a screen reader hears', () => {
  it('switch: checked and a Turkish value', async () => {
    await draw();
    const toggle = () => screen.getByRole('switch', { name: 'Deneme anahtarı' });
    expect(toggle()).not.toBeChecked();
    expect(toggle().props['aria-valuetext']).toBe('kapalı');
    await fireEvent.press(toggle());
    expect(toggle()).toBeChecked();
    expect(toggle().props['aria-valuetext']).toBe('açık');
  });

  it('tabs: the chosen tab is selected and its content shown', async () => {
    await draw();
    expect(screen.getByTestId('sekme-meal')).toBeSelected();
    await fireEvent.press(screen.getByTestId('sekme-tefsir'));
    expect(screen.getByTestId('sekme-tefsir')).toBeSelected();
    expect(screen.getByTestId('sekme-meal')).not.toBeSelected();
    expect(screen.getByText('Deneme sekmesi 2')).toBeOnTheScreen();
  });

  it('toggle group: the chosen item is checked and marked', async () => {
    await draw();
    const item = (id: string) => screen.getByTestId(id);
    const marked = (id: string) => item(id).queryAll((node) => node.type === 'RNSVGSvgView').length;
    expect(item('gorunum-sayfa')).toBeChecked();
    expect(marked('gorunum-sayfa')).toBeGreaterThan(0);
    expect(marked('gorunum-liste')).toBe(0);
    await fireEvent.press(item('gorunum-liste'));
    expect(item('gorunum-liste')).toBeChecked();
    expect(item('gorunum-sayfa')).not.toBeChecked();
    expect(marked('gorunum-liste')).toBeGreaterThan(0);
  });

  it('button: disabled is said and does nothing', async () => {
    const press = jest.fn();
    await renderWithCss(
      <App>
        <Button testID="devre-disi" label="Deneme" disabled onPress={press} />
      </App>,
    );
    const disabled = screen.getByTestId('devre-disi');
    expect(disabled).toBeDisabled();
    expect(Number(styleOf(disabled).opacity)).toBeCloseTo(0.5);
    await fireEvent.press(disabled);
    expect(press).not.toHaveBeenCalled();
  });

  it('button: a link gets a fill while pressed', async () => {
    await renderWithCss(
      <App>
        <Button testID="bag" label="Deneme" variant="link" onPress={() => {}} />
      </App>,
    );
    const link = () => screen.getByTestId('bag');
    const idle = styleOf(link()).backgroundColor;
    await act(async () => fireEvent(link(), 'pressIn'));
    expect(styleOf(link()).backgroundColor).not.toBe(idle);
  });

  it('button: pressed changes its fill', async () => {
    await draw();
    const button = () => screen.getByRole('button', { name: 'Varsayılan' });
    const fill = () => String(styleOf(button()).backgroundColor);
    const idle = fill();
    await act(async () => fireEvent(button(), 'pressIn'));
    expect(fill()).not.toBe(idle);
    // bg-primary/90, kept as a 32 bit float.
    expect(fill()).toMatch(/, 0\.(9|89999)/);
  });
});

describe('targets of at least 48 dp', () => {
  it('every button, tab, switch, choice and list of the component section', async () => {
    await draw();
    const controls = (['button', 'tab', 'switch', 'radio', 'combobox'] as const).flatMap((role) =>
      screen.queryAllByRole(role),
    );
    expect(controls.length).toBeGreaterThan(12);
    for (const control of controls) {
      const style = styleOf(control);
      const name = String(control.props.testID ?? control.props.accessibilityLabel ?? '?');
      const height = Number(style.minHeight ?? style.height ?? 0);
      // A tab shares the row, and the select trigger takes the width of its column.
      const wide = style.flexGrow === 1 || style.flex === 1 || control.props.role === 'combobox';
      const width = wide ? 48 : Number(style.minWidth ?? style.width ?? 0);
      expect({ name, height: height >= 48, width: width >= 48 }).toEqual({
        name,
        height: true,
        width: true,
      });
    }
  });
});

describe('progress', () => {
  const indicator = () =>
    styleOf(screen.getByTestId('progress-indicator', { includeHiddenElements: true }));

  async function drawProgress(value: number) {
    return renderWithCss(
      <App>
        <Progress testID="deneme" accessibilityLabel="Deneme ilerlemesi" value={value} />
      </App>,
    );
  }

  // Values of their own: a late animation step of the 40 % bar of an earlier test may still call withSpring.
  it('says its value and springs to it', async () => {
    await drawProgress(30);
    expect(screen.getByTestId('deneme')).toHaveAccessibilityValue({
      min: 0,
      max: 100,
      now: 30,
      text: '%30',
    });
    expect(screen.getByTestId('deneme').props['aria-valuetext']).toBe('%30');
    expect(Reanimated.withSpring).toHaveBeenCalledWith(expect.stringMatching(/^30[.]/), {
      overshootClamping: true,
    });
  });

  it('does not animate under reduce motion and shows the value', async () => {
    usePreview.setState({ reduceMotion: true });
    await drawProgress(60);
    expect(Reanimated.withSpring).not.toHaveBeenCalledWith(
      expect.stringMatching(/^60[.]/),
      expect.anything(),
    );
    expect(indicator().width).toBe('60.4%');
  });

  it('keeps the value between 0 and 100', async () => {
    await drawProgress(140);
    expect(screen.getByTestId('deneme')).toHaveAccessibilityValue({ now: 100 });
  });
});

describe('skeleton', () => {
  const skeleton = (shown: boolean) => (
    <App>{shown ? <Skeleton testID="iskelet" /> : <View />}</App>
  );

  it('starts one animation per mount and cancels it on removal, 30 times', async () => {
    const view = await renderWithCss(skeleton(false));
    for (let round = 1; round <= 30; round += 1) {
      await view.rerender(skeleton(true));
      expect(Reanimated.withRepeat).toHaveBeenCalledTimes(round);
      await view.rerender(skeleton(false));
      expect(Reanimated.cancelAnimation).toHaveBeenCalledTimes(round);
    }
  });

  it('does not start under reduce motion and says nothing', async () => {
    usePreview.setState({ reduceMotion: true });
    await renderWithCss(skeleton(true));
    expect(Reanimated.withRepeat).not.toHaveBeenCalled();
    expect(screen.queryByTestId('iskelet')).toBeNull();
    const hidden = screen.getByTestId('iskelet', { includeHiddenElements: true });
    expect(hidden.props.importantForAccessibility).toBe('no-hide-descendants');
  });
});

describe('reduce motion', () => {
  function Probe() {
    return <Text testID="hareket">{String(useReduceMotion())}</Text>;
  }

  it('follows the system while it changes, or the preference of the app', async () => {
    let change: ((value: boolean) => void) | undefined;
    const spy = jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation(((
      event: string,
      listener: (value: boolean) => void,
    ) => {
      if (event === 'reduceMotionChanged') change = listener;
      return { remove: () => {} };
    }) as never);
    const view = await renderWithCss(<Probe />);
    const value = () => screen.getByTestId('hareket');
    expect(value()).toHaveTextContent('false');
    await act(async () => change!(true));
    expect(value()).toHaveTextContent('true');
    await act(async () => change!(false));
    expect(value()).toHaveTextContent('false');
    await act(async () => usePreview.setState({ reduceMotion: true }));
    expect(value()).toHaveTextContent('true');
    await view.unmount();
    spy.mockRestore();
  });
});

describe('what a screen reader hears', () => {
  it('the list trigger says its value, chosen or not', async () => {
    await draw();
    const trigger = () => screen.getByTestId('duzen-ac');
    expect(trigger()).toHaveAccessibilityValue({ text: 'Seçin' });
    await act(async () => fireEvent.press(trigger()));
    await fireEvent.press(screen.getByTestId('duzen-liste'));
    expect(trigger()).toHaveAccessibilityValue({ text: 'Liste' });
    expect(trigger()).toHaveAccessibleName('Okuma düzeni');
  });

  it('the undo bar is announced, again for the same message of a new event', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions');
    const bar = (eventId: number) => (
      <App>
        <Snackbar message="Deneme öğesi silindi" eventId={eventId} onUndo={() => {}} />
      </App>
    );
    const view = await renderWithCss(bar(1));
    expect(announce).toHaveBeenCalledWith('Deneme öğesi silindi. Geri al', { queue: true });
    await view.rerender(bar(1));
    expect(announce).toHaveBeenCalledTimes(1);
    await view.rerender(bar(2));
    expect(announce).toHaveBeenCalledTimes(2);
    announce.mockRestore();
  });

  it.each([
    ['popover', 'bilgi-ac'],
    ['list', 'duzen-ac'],
  ])('the screen behind an open %s is hidden', async (_name, trigger) => {
    await renderWithCss(
      <App>
        <BehindModals>
          <ComponentSection targets={false} />
        </BehindModals>
      </App>,
    );
    const behind = () => screen.getByTestId('pencere-arkasi', { includeHiddenElements: true });
    expect(behind().props.importantForAccessibility).toBe('auto');
    await act(async () => fireEvent.press(screen.getByTestId(trigger)));
    expect(behind().props.importantForAccessibility).toBe('no-hide-descendants');
  });
});

describe('tab icon', () => {
  it.each([
    [true, 1],
    [false, 0],
  ])('focused %s draws %d mark', async (focused, marks) => {
    await renderWithCss(
      <App>
        <TabIcon icon={SearchIcon} color={colors.kagit.baglanti} focused={focused} />
      </App>,
    );
    expect(screen.queryAllByTestId('gosterge-sekme')).toHaveLength(marks);
  });
});
