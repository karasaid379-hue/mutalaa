// The Quran reader (A24.4, A24.5): the three forms in one pager, with the top bar, the page buttons, focus mode, the
// reading position and the one sheet. While there is no page map only the ayah by ayah form is open, by groups of
// ayahs (K-57 item 4).
import {
  ayahAddress,
  ayahByIndex,
  ayahGroups,
  juzOf,
  pageOfAyah,
  pageRange,
  type PageRange,
  type QuranMarker,
  type ReadingPlace,
  MAX_SELECTION_AYAHS,
} from '@mutalaa/reader-core';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  AppState,
  BackHandler,
  ScrollView,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useDatabases } from '@/db/DbGate';
import { showsPanel } from '@/features/crossref';
import { useSettings } from '@/features/settings';
import { useBarsHidden, useFocusMode } from '@/lib/focus-mode';
import { t } from '@/lib/i18n';
import { useAnnounced, useScreenReader } from '@/lib/screen-reader';
import { useThemeTokens } from '@/lib/theme';
import { Button, EmptyState, Skeleton, ThemedText, useFontScale } from '@/lib/ui';

import { backArrival, goBack, placeArrival } from '../chain';
import { useJump } from '../hooks/useJump';
import { useShownMeal } from '../hooks/useMeals';
import { useJuzStarts, usePageMap, useSurahs } from '../hooks/useQuranIndex';
import { useReader, type Jump, type PageUnit, type ReaderState } from '../hooks/useReader';
import { columnWidth, readerLayout, type Pane } from '../layout';
import { useMushafDrawing } from '../mushaf-a/drawing';
import { useMushafAFont } from '../mushaf-a/useMushafAFont';
import { pageToIndex } from '../pager/mapping';
import type { PagerHandle } from '../pager/Pager';
import { ReaderPager } from '../pager/ReaderPager';
import { createSettle } from '../pager/settle';
import { loadPosition, openingPlace, savePosition, type StoredPosition } from '../reading-position';
import { dropOtherMeal, stopSelecting } from '../selection/pick';
import { SelectionToolbar } from '../selection/SelectionToolbar';
import { SheetHost } from '../sheets/SheetHost';
import { NoPageMap } from './NoPageMap';
import { pageAnnouncement, rangeName, surahShort, type Surahs } from './page-label';
import { PageNavButtons } from './PageNavButtons';
import { ReaderTabs } from './ReaderTabs';
import { ReaderTopBar } from './ReaderTopBar';
import { ReaderBreadcrumb, ChipSlot } from './ChipSlot';

/** A page is said after it has rested this long, so that quick turns say only the last one. */
export const ANNOUNCE_MS = 500;

const KEEP_AWAKE = 'okuyucu';
const NO_JUZ: readonly QuranMarker[] = [];
const WHOLE_WIDTH = { sayfa: undefined, meal: undefined, ayetler: undefined } as const;
const ALL_EDGES = ['top', 'right', 'bottom', 'left'] as const;
const EDGES_ABOVE_TABS = ['top', 'right', 'left'] as const;
const ignore = () => {};

/** Says the latest message only; an older one that still waits is dropped. */
function useAnnouncement(): (message: string) => void {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return useCallback((message: string) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(
      () => AccessibilityInfo.announceForAccessibilityWithOptions(message, { queue: false }),
      ANNOUNCE_MS,
    );
  }, []);
}

/** While the reader is in front the screen stays on; leaving it brings the bars back. */
function useInFront(): void {
  useFocusEffect(
    useCallback(() => {
      // A device that cannot keep the screen on is no reason to stop reading.
      void activateKeepAwakeAsync(KEEP_AWAKE).catch(ignore);
      return () => {
        void deactivateKeepAwake(KEEP_AWAKE).catch(ignore);
        useFocusMode.setState({ hidden: false });
      };
    }, []),
  );
}

/**
 * The back key of Android (K-58 item 8): the sheet, the selection, the chain, then the router. One listener that stays
 * while the reader is in front.
 */
function useBackKey(): void {
  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        const { sheet, selecting, from, selection, returnStack } = useReader.getState();
        // An open sheet closes itself with the key; a press while it comes or goes goes nowhere else.
        if (sheet !== null) return true;
        if (selecting || from !== null || selection !== null) {
          stopSelecting();
          return true;
        }
        if (returnStack.length === 0) return false;
        goBack();
        return true;
      });
      return () => subscription.remove();
    }, []),
  );
}

/** What a link could not do (K-58 item 10). */
function LinkWarning() {
  const warning = useReader((state) => state.warning);
  const message = warning === null ? null : t(warning, { sayi: MAX_SELECTION_AYAHS });
  useAnnounced(message);
  if (message === null) return null;
  return (
    <View testID="baglanti-uyarisi" className="flex-row flex-wrap items-center gap-2 px-3 py-2">
      <ThemedText accessibilityRole="alert" className="shrink grow">
        {message}
      </ThemedText>
      <Button
        testID="baglanti-uyarisi-kapat"
        variant="ghost"
        label={t('genel.kapat')}
        onPress={() => useReader.setState({ warning: null })}
      />
    </View>
  );
}

interface ReaderProps {
  /** What `pages` holds. */
  unit: PageUnit;
  pages: readonly PageRange[];
  surahs: Surahs;
  juzStarts: readonly QuranMarker[];
}

function Reader({ unit, pages, surahs, juzStarts }: ReaderProps) {
  const { user } = useDatabases();
  const form = useSettings((state) => state.readingLayout);
  const direction = useSettings((state) => state.turnDirection);
  const arabicScale = useSettings((state) => state.arabicScale);
  const turkishScale = useSettings((state) => state.turkishScale);
  const chosenMeal = useSettings((state) => state.mealId);
  const linked = useSettings((state) => state.panelsLinked);
  const fontScale = useFontScale();
  const window = useWindowDimensions();
  const page = useReader((state) => state.page);
  const counted = useReader((state) => state.unit);
  // The panel shows the trail itself.
  const panelOpen = useReader(
    ({ sheet, study }) => sheet === 'kelime' && study !== null && showsPanel(study),
  );
  const tab = useReader((state) => state.tab);
  const barsHidden = useBarsHidden();
  const announce = useAnnouncement();
  const [width, setWidth] = useState(0);
  /** The room that `areaHeight` was measured in. */
  const areaOf = useRef('');
  /** Jumps to another page: the pager is made again and shows the place. */
  const [jumps, setJumps] = useState(0);
  const pager = useRef<PagerHandle>(null);
  const shown = useShownMeal();
  useInFront();

  // A selection of a translation that is no longer shown goes with it.
  useEffect(() => {
    if (shown.meal !== undefined) dropOtherMeal(shown.meal);
  }, [shown.meal]);

  const layout = readerLayout(form, width || window.width, tab, window.fontScale);
  const panesKey = layout.panes.join(',');
  const panes = useMemo(() => panesKey.split(',') as Pane[], [panesKey]);
  // The lines of the Medina mushaf, when they are chosen. Without their font the page is the flowing text at the same
  // place, and the reader says so (K-59; A26 "Yazı tipi yükleme").
  const drawing = useMushafDrawing();
  const lined = drawing !== 'akan' && unit === 'sayfa' && panes.includes('sayfa');
  const font = useMushafAFont(lined);
  const fontFailed = lined && font.state === 'hata';
  const medine = lined && !fontFailed;
  const screenReader = useScreenReader();
  useEffect(() => {
    useReader.setState(
      fontFailed ? { fontFailed, warning: 'okuyucu.medineAcilamadi' } : { fontFailed },
    );
  }, [fontFailed]);
  /** The text that a page starts with. */
  const startView = panesKey === 'meal' ? 'meal' : 'mushaf-c';
  const columns = useMemo(() => {
    if (!layout.centered) return WHOLE_WIDTH;
    const scales = { arabic: arabicScale * fontScale, turkish: turkishScale * fontScale };
    return {
      sayfa: columnWidth('sayfa', scales),
      meal: columnWidth('meal', scales),
      ayetler: columnWidth('ayetler', scales),
    };
  }, [arabicScale, fontScale, layout.centered, turkishScale]);

  const settle = useMemo(
    () =>
      createSettle<StoredPosition>((position) => {
        // While a jump can be taken back the reading has not moved (Okuma deneyimi 9).
        if (useReader.getState().returnStack.length === 0) savePosition(user, position);
      }),
    [user],
  );

  // Opening the app: the stored position (K-57 item 6). From then on the reader knows where it is; when the pages
  // turn into groups or back, the same place is counted again.
  useLayoutEffect(() => {
    const { page: open, unit: was, place } = useReader.getState();
    if (open !== null && was === unit) return;
    const saved =
      place === null
        ? loadPosition(user)
        : { anchor: place.anchor, offsetRatio: place.ratio, view: place.view };
    const opening = openingPlace(pages, saved);
    useReader.setState({ ...opening, unit, tab: opening.place.view === 'meal' ? 'meal' : 'sayfa' });
  }, [pages, unit, user]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') settle.flush();
    });
    return () => {
      subscription.remove();
      settle.flush();
    };
  }, [settle]);

  const record = useCallback(
    (at: number, place: ReadingPlace) => {
      const { page: open, returnStack } = useReader.getState();
      // A page that is not the open one may still report while it is left.
      if (at !== open) return;
      useReader.setState({ place });
      if (returnStack.length > 0) return;
      settle.move({
        anchor: place.anchor,
        offsetRatio: place.ratio,
        view: place.view,
        page: unit === 'sayfa' ? at : null,
      });
    },
    [settle, unit],
  );

  /** Says where the reader came to and writes it. */
  const arrive = useCallback(
    (next: number, place: ReadingPlace) => {
      const range = pageRange(pages, next);
      if (range === null) return;
      // The enlargement stays: who needs it needs it on every page (K-59 item 8).
      useReader.setState({ page: next });
      record(next, place);
      const first = ayahByIndex(range.first);
      const last = ayahByIndex(range.last);
      announce(
        unit === 'sayfa'
          ? pageAnnouncement(next, first, last, surahs)
          : rangeName(first, last, surahs),
      );
    },
    [announce, pages, record, surahs, unit],
  );

  const turned = useCallback(
    (next: number) => {
      const range = pageRange(pages, next);
      if (range === null) return;
      arrive(next, { anchor: ayahByIndex(range.first).anchor, ratio: 0, view: startView });
    },
    [arrive, pages, startView],
  );

  // A place asked for by the index, by a link, by the panel or by the chain (K-58 items 8-10).
  const goTo = useCallback(
    (jump: Jump) => {
      let target: ReadingPlace;
      let state: Partial<ReaderState>;
      if (jump.kind === 'geri') {
        const back = backArrival(jump);
        if (back === null) return;
        ({ target, state } = back);
      } else {
        // What waits is written before the reader leaves; from then on the record says where the reading is.
        settle.flush();
        target = { anchor: jump.anchor, ratio: jump.ratio ?? 0, view: jump.view ?? startView };
        const known =
          !jump.link || useReader.getState().returnStack.length > 0 || loadPosition(user) !== null;
        state = placeArrival(jump, target, known);
      }
      const next = pageOfAyah(pages, ayahAddress(target.anchor).index);
      if (next === null) return;
      // With two tabs the one with the text of the target is shown.
      const named = jump.kind === 'geri' || jump.view !== undefined;
      useReader.setState({
        ...state,
        ...(named ? { tab: target.view === 'meal' ? 'meal' : 'sayfa' } : {}),
      });
      arrive(next, target);
      // Written at once: a choice of the index, a link without a record, and the place where a chain ended.
      settle.flush();
      setJumps((count) => count + 1);
    },
    [arrive, pages, settle, startView, user],
  );
  // Not before the reader knows where it is: opening would take the place back.
  useJump(page !== null && counted === unit ? goTo : null);

  const range = page === null || counted !== unit ? null : pageRange(pages, page);
  if (page === null || range === null) return null;
  const first = ayahByIndex(range.first);
  const sure = surahShort(first.sure, surahs);
  const juz = juzOf(juzStarts, range.first);
  let title: string;
  let spokenTitle: string | undefined;
  if (unit === 'sayfa') {
    title =
      juz === null
        ? t('okuyucu.ustBaslikCuzsuz', { sure, sayfa: page })
        : t('okuyucu.ustBaslik', { sure, cuz: juz, sayfa: page });
    spokenTitle =
      juz === null
        ? t('okuyucu.ustBaslikSesliCuzsuz', { sure, sayfa: page })
        : t('okuyucu.ustBaslikSesli', { sure, cuz: juz, sayfa: page });
  } else {
    title = juz === null ? sure : t('okuyucu.ustBaslikBolum', { sure, cuz: juz });
  }
  // Everything that changes where the lines break, or what is drawn: the pager is made again and shows the place.
  const mealShown = panes.some((pane) => pane !== 'sayfa') ? chosenMeal : '';
  const key = [
    unit,
    width,
    panesKey,
    arabicScale,
    turkishScale,
    fontScale,
    mealShown,
    medine,
    // With a screen reader the pager has no list; a page that is made again must find its place.
    screenReader,
    jumps,
  ].join('-');

  return (
    <>
      <ReaderTopBar title={title} spokenTitle={spokenTitle} hidden={barsHidden} />
      {panelOpen ? null : <ReaderBreadcrumb hidden={barsHidden} />}
      {layout.tabs && width > 0 ? <ReaderTabs hidden={barsHidden} /> : null}
      <View
        testID="sayfa-alani"
        style={{ flex: 1 }}
        onLayout={({ nativeEvent }) => {
          const { width: next, height } = nativeEvent.layout;
          if (next <= 0) return;
          setWidth(next);
          const room = `${next}-${window.height}`;
          const same = areaOf.current === room;
          areaOf.current = room;
          // For a while there is more room without the tab bar, or less beside the toolbar and the warning: the rows of
          // a page must not change for that. What stays counts, also when it comes after the first layout (the tabs).
          const { hidden } = useFocusMode.getState();
          useReader.setState(({ areaHeight, selecting, warning }) => {
            const brief = selecting || warning !== null;
            const kept = hidden ? areaHeight : brief ? Math.max(areaHeight, height) : height;
            return { areaWidth: next, areaHeight: same ? kept : height };
          });
        }}
      >
        {/* No list before its width is known: its items are as wide as it is. Nor before it is known how it is drawn. */}
        {width > 0 && !(lined && drawing === 'bekliyor') ? (
          <ReaderPager
            key={key}
            ref={pager}
            pages={pages}
            width={width}
            direction={direction}
            panes={panes}
            columns={columns}
            meal={shown.meal}
            mealFailed={shown.failed}
            onRetryMeal={shown.retry}
            linked={linked}
            mushafAFont={medine ? (font.state === 'hazir' ? font.family : null) : undefined}
            onTurn={turned}
            onPlace={record}
          />
        ) : null}
      </View>
      <SelectionToolbar
        surahs={surahs}
        preview={panes.every((pane) => pane === 'sayfa') ? (shown.meal ?? null) : null}
      />
      <PageNavButtons
        page={page}
        count={pages.length}
        direction={direction}
        group={
          unit === 'bolum' ? { first: first.ayet, last: ayahByIndex(range.last).ayet } : undefined
        }
        zoom={medine && !screenReader}
        onTurn={(next) => pager.current?.turnTo(pageToIndex(next, direction, pages.length))}
      />
      <ChipSlot />
    </>
  );
}

/** The groups of ayahs; they do not depend on the content. */
const GROUPS = ayahGroups();

function Content() {
  const map = usePageMap();
  const surahs = useSurahs();
  const juz = useJuzStarts();
  const form = useSettings((state) => state.readingLayout);
  const mapped = map.data?.state === 'hazir' ? map.data.pages : undefined;
  const noMap = mapped === undefined && (map.data !== undefined || map.isError);
  const unit: PageUnit = mapped === undefined ? 'bolum' : 'sayfa';
  // Without a page map there is no mushaf form; the form does not change by itself (K-57 item 4).
  const pages = mapped ?? (noMap && form === 'ayet_ayet' ? GROUPS : undefined);
  const retry = () => {
    void map.refetch();
    void surahs.refetch();
  };

  if (pages !== undefined && surahs.data !== undefined) {
    return (
      <Reader
        key={unit}
        unit={unit}
        pages={pages}
        surahs={surahs.data}
        juzStarts={juz.data ?? NO_JUZ}
      />
    );
  }
  if (noMap && form !== 'ayet_ayet') return <NoPageMap onRetry={retry} />;
  if (surahs.isError) {
    return (
      // With large letters the way out stays in reach.
      <ScrollView testID="okuyucu-hata-kaydirici">
        <EmptyState
          testID="okuyucu-hata"
          title={t('hata.baslik')}
          description={t('okuyucu.sayfaGosterilemedi')}
        >
          <Button testID="okuyucu-yeniden-dene" label={t('hata.yenidenDene')} onPress={retry} />
        </EmptyState>
      </ScrollView>
    );
  }
  return (
    <View
      testID="okuyucu-yukleniyor"
      accessible
      accessibilityLabel={t('genel.hazirlaniyor')}
      className="gap-4 p-4"
    >
      <Skeleton height={32} />
      <Skeleton height={32} />
    </View>
  );
}

export function ReaderScreen() {
  const tokens = useThemeTokens();
  const barsHidden = useBarsHidden();
  useBackKey();
  return (
    <SafeAreaView
      // The tab bar below stands on the lower inset already; only without it the reader keeps clear of it.
      edges={barsHidden ? ALL_EDGES : EDGES_ABOVE_TABS}
      style={{ flex: 1, backgroundColor: tokens.yuzey }}
    >
      <View testID="ekran-oku" style={{ flex: 1 }}>
        <LinkWarning />
        <Content />
      </View>
      {/* Outside the content: it stays while the form changes under it. */}
      <SheetHost />
    </SafeAreaView>
  );
}
