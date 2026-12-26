// The Quran reader (A24.4): the mushaf form of Mod C with its pager, top bar, page buttons, focus mode and reading
// position. The other forms and the settings sheet come with A24.5.
import {
  ayahByIndex,
  juzOf,
  pageRange,
  type PageRange,
  type QuranMarker,
  type ReadingPlace,
} from '@mutalaa/reader-core';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, AppState, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useDatabases } from '@/db/DbGate';
import { useSettings } from '@/features/settings';
import { useBarsHidden, useFocusMode } from '@/lib/focus-mode';
import { t } from '@/lib/i18n';
import { useThemeTokens } from '@/lib/theme';
import { Button, EmptyState, Skeleton, useFontScale } from '@/lib/ui';

import { useJuzStarts, usePageMap, useSurahs } from '../hooks/useQuranIndex';
import { useReader } from '../hooks/useReader';
import { pageToIndex } from '../pager/mapping';
import type { PagerHandle } from '../pager/Pager';
import { ReaderPager } from '../pager/ReaderPager';
import { createSettle } from '../pager/settle';
import {
  loadPosition,
  openingPlace,
  savePosition,
  VIEW,
  type StoredPosition,
} from '../reading-position';
import { pageAnnouncement, surahShort, type Surahs } from './page-label';
import { PageNavButtons } from './PageNavButtons';
import { ReaderTopBar } from './ReaderTopBar';

/** A page is said after it has rested this long, so that quick turns say only the last one. */
export const ANNOUNCE_MS = 500;

const KEEP_AWAKE = 'okuyucu';
const NO_JUZ: readonly QuranMarker[] = [];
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

interface ReaderProps {
  pages: readonly PageRange[];
  surahs: Surahs;
  juzStarts: readonly QuranMarker[];
}

function Reader({ pages, surahs, juzStarts }: ReaderProps) {
  const { user } = useDatabases();
  const direction = useSettings((state) => state.turnDirection);
  const arabicScale = useSettings((state) => state.arabicScale);
  const fontScale = useFontScale();
  const page = useReader((state) => state.page);
  const barsHidden = useBarsHidden();
  const announce = useAnnouncement();
  const [width, setWidth] = useState(0);
  const pager = useRef<PagerHandle>(null);
  useInFront();

  const settle = useMemo(
    () =>
      createSettle<StoredPosition>((position) => {
        // While a jump can be taken back the reading has not moved (Okuma deneyimi 9).
        if (useReader.getState().returnStack.length === 0) savePosition(user, position);
      }),
    [user],
  );

  // Opening the app: the stored position (K-57 item 6). From then on the reader knows where it is.
  useLayoutEffect(() => {
    if (useReader.getState().page !== null) return;
    useReader.setState(openingPlace(pages, loadPosition(user)));
  }, [pages, user]);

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
      settle.move({ anchor: place.anchor, offsetRatio: place.ratio, view: VIEW, page: at });
    },
    [settle],
  );

  const turned = useCallback(
    (next: number) => {
      const range = pageRange(pages, next);
      if (range === null) return;
      const first = ayahByIndex(range.first);
      useReader.setState({ page: next });
      record(next, { anchor: first.anchor, ratio: 0 });
      announce(pageAnnouncement(next, first, ayahByIndex(range.last), surahs));
    },
    [announce, pages, record, surahs],
  );

  const range = page === null ? null : pageRange(pages, page);
  if (page === null || range === null) return null;
  const sure = surahShort(ayahByIndex(range.first).sure, surahs);
  const juz = juzOf(juzStarts, range.first);
  const title =
    juz === null
      ? t('okuyucu.ustBaslikCuzsuz', { sure, sayfa: page })
      : t('okuyucu.ustBaslik', { sure, cuz: juz, sayfa: page });

  return (
    <>
      <ReaderTopBar title={title} hidden={barsHidden} />
      <View
        testID="sayfa-alani"
        style={{ flex: 1 }}
        onLayout={({ nativeEvent }) => {
          const next = nativeEvent.layout.width;
          if (next > 0) setWidth(next);
        }}
      >
        {/* No list before its width is known: its items are as wide as it is. */}
        {width > 0 ? (
          <ReaderPager
            key={`${width}-${arabicScale}-${fontScale}`}
            ref={pager}
            width={width}
            direction={direction}
            onTurn={turned}
            onPlace={record}
          />
        ) : null}
      </View>
      <PageNavButtons
        page={page}
        direction={direction}
        onTurn={(next) => pager.current?.turnTo(pageToIndex(next, direction))}
      />
    </>
  );
}

export function ReaderScreen() {
  const tokens = useThemeTokens();
  const map = usePageMap();
  const surahs = useSurahs();
  const juz = useJuzStarts();
  // K-57 item 4: without a complete page map there is no mushaf form.
  const failed =
    map.isError || surahs.isError || (map.data !== undefined && map.data.state !== 'hazir');

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: tokens.yuzey }}>
      <View testID="ekran-oku" style={{ flex: 1 }}>
        {map.data?.state === 'hazir' && surahs.data !== undefined ? (
          <Reader pages={map.data.pages} surahs={surahs.data} juzStarts={juz.data ?? NO_JUZ} />
        ) : failed ? (
          <EmptyState
            testID="okuyucu-hata"
            title={t('hata.baslik')}
            description={t('okuyucu.sayfaGosterilemedi')}
          >
            <Button
              testID="okuyucu-yeniden-dene"
              label={t('hata.yenidenDene')}
              onPress={() => {
                void map.refetch();
                void surahs.refetch();
              }}
            />
          </EmptyState>
        ) : (
          <View
            testID="okuyucu-yukleniyor"
            accessible
            accessibilityLabel={t('genel.hazirlaniyor')}
            className="gap-4 p-4"
          >
            <Skeleton height={32} />
            <Skeleton height={32} />
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}
