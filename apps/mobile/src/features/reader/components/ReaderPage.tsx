// One item of the pager (A24.4, A24.5): the panes of one page. A narrow reader has one pane (the page, its meal, or
// the ayah by ayah list); a wide one in the form with a meal has both, the meal left of the page as in an open book.
//
// Two panes (K-57 item 7): the pane that was touched drives. It alone writes the place; while the panes are linked the
// other one goes to the same ayah and says nothing back.
import { format, tryParse } from '@mutalaa/anchors';
import {
  ayahAddress,
  mealParagraph,
  pageParagraphs,
  type PageRange,
  type ReadingPlace,
  type ReadingView,
  type WordPoint,
} from '@mutalaa/reader-core';
import { memo, useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { View } from 'react-native';

import type { MealId } from '@/features/settings';
import { t } from '@/lib/i18n';
import { useScreenReader } from '@/lib/screen-reader';
import { Button, ThemedText } from '@/lib/ui';

import { broughtBarsBack } from '../bars';
import { useAyahs } from '../hooks/useAyahs';
import { useMeals, type Meals } from '../hooks/useMeals';
import { useBlocks } from '../hooks/usePageContent';
import { useReader } from '../hooks/useReader';
import { useWordNodes } from '../hooks/useWordNodes';
import type { Pane } from '../layout';
import { MushafAPane, type MushafALook } from '../mushaf-a/MushafAPane';
import { WordSpans } from '../mushaf-c/AyahFlow';
import { touch as touchSelection, touchEnd } from '../selection/pick';
import { ayahItems, AyahList, ayahParagraphs } from './AyahList';
import { entryKey } from './MealEntry';
import { MealList } from './MealList';
import { PageView } from './PageView';
import { PaneScroller, type PaneHandle, type RestoreTarget } from './PaneScroller';
import { Ready } from './Ready';

export type { RestoreTarget } from './PaneScroller';

/** The text of a pane: the ayah by ayah list starts with the Arabic. */
const viewOf = (pane: Pane): ReadingView => (pane === 'meal' ? 'meal' : 'mushaf-c');

/** A list that waits for its meal, and a page that is drawn in another way. */
const WAITING = { state: 'yukleniyor' } as const;

/** `q:2:255` of the word `q:2:255:3`. */
function ayahOfWord(word: string): string | null {
  const ref = tryParse(word)?.anchor;
  return ref?.t === 'q' ? format({ anchor: { t: 'q', sure: ref.sure, ayet: ref.ayet } }) : null;
}

/** The meal could not be read; the Arabic above it or beside it stays. */
function MealProblem({ onRetry }: { onRetry: () => void }) {
  return (
    <View testID="meal-hata" className="m-3 gap-2">
      <ThemedText accessibilityRole="alert">{t('meal.gosterilemedi')}</ThemedText>
      <Button testID="meal-yeniden-dene" label={t('hata.yenidenDene')} onPress={onRetry} />
    </View>
  );
}

export interface ReaderPageProps {
  /** Number of the item: a mushaf page, or a group of ayahs. */
  page: number;
  width: number;
  /** Its ayahs. */
  range: PageRange;
  /** From left to right. */
  panes: readonly Pane[];
  /** Widest line of each pane; undefined: the whole width. */
  columns: Readonly<Record<Pane, number | undefined>>;
  /** The translation that is shown; null without any, undefined while it is not known. */
  meal: MealId | null | undefined;
  /** The list of translations could not be read. */
  mealFailed: boolean;
  onRetryMeal: () => void;
  /** The two panes follow each other. */
  linked: boolean;
  /** The way back to the top of each page that is there. */
  topsRef: RefObject<Map<number, () => void>>;
  /** A place to show once; emptied by the first drag of a finger. */
  restoreRef: RefObject<RestoreTarget | null>;
  /** The reader moved: the place that is now at the top of the driving pane. */
  onPlace: (page: number, place: ReadingPlace) => void;
  /** The page is drawn in the lines of the Medina mushaf; left out: as flowing text. */
  medine?: MushafALook;
}

export const ReaderPage = memo(function ReaderPage({
  page,
  width,
  range,
  panes,
  columns,
  meal,
  mealFailed,
  onRetryMeal,
  linked,
  topsRef,
  restoreRef,
  onPlace,
  medine,
}: ReaderPageProps) {
  const words = useWordNodes(page);
  const content = useAyahs(range);
  const withMeal = panes.includes('meal') || panes.includes('ayetler');
  const read = useMeals(withMeal ? meal : null, range);
  const meals: Meals = withMeal && mealFailed ? { state: 'hata', retry: onRetryMeal } : read;
  // The blocks are those of the flowing text.
  const drawn = useBlocks(page, medine === undefined ? content : WAITING);

  const ayahs = content.state === 'hazir' ? content.ayahs : undefined;
  const markers = content.state === 'hazir' ? content.markers : undefined;
  const results = meals.state === 'hazir' ? meals.results : undefined;
  const failed = meals.state === 'hata';
  const blocks = drawn.state === 'hazir' ? drawn.blocks : undefined;
  const byAyah = panes.includes('ayetler');
  // The list waits for the meal: entries that came later would move every ayah below them.
  const items = useMemo(
    () =>
      byAyah && ayahs && markers && (results || failed)
        ? ayahItems(ayahs, markers, results ?? [])
        : undefined,
    [ayahs, byAyah, failed, markers, results],
  );
  const paragraphs = useMemo(
    () => ({
      sayfa: blocks && pageParagraphs(blocks),
      meal:
        ayahs &&
        results?.map((result, i) => {
          const { anchor } = ayahs[i]!.address;
          return mealParagraph(anchor, result, entryKey(anchor));
        }),
      ayetler: items && ayahParagraphs(items),
    }),
    [ayahs, blocks, items, results],
  );

  const screenReader = useScreenReader();
  const two = panes.length === 2;
  // Under a screen reader nothing is moved that the reader did not move.
  const follows = two && linked && !screenReader;
  const handles = useRef<Partial<Record<Pane, PaneHandle | null>>>({});
  /** The pane that was touched last. */
  const driver = useRef<Pane | null>(null);
  const [active, setActive] = useState<string | null>(null);

  useEffect(() => {
    const tops = topsRef.current;
    tops.set(page, () => {
      for (const handle of Object.values(handles.current)) handle?.toTop();
      driver.current = null;
      setActive(null);
    });
    return () => {
      tops.delete(page);
    };
  }, [page, topsRef]);

  // The word of an open card stays above the sheet (K-58 item 5). The room below the text has to be there first.
  const studied = useReader((state) =>
    state.sheet === 'kelime' ? (state.study?.word ?? null) : null,
  );
  useEffect(() => {
    const ayah = studied === null ? null : ayahOfWord(studied);
    const found = ayahs?.find((a) => a.address.anchor === ayah);
    const piece = found?.pieces.find((p) => p.kind === 'kelime' && p.anchor === studied);
    if (ayah === null || piece === undefined) return;
    const frame = requestAnimationFrame(() => {
      for (const handle of Object.values(handles.current)) handle?.reveal(ayah, piece.start);
    });
    return () => cancelAnimationFrame(frame);
  }, [ayahs, studied]);

  const show = useCallback((pane: Pane, anchor: string) => {
    handles.current[pane]?.alignTo(anchor, viewOf(pane));
  }, []);

  /** Writes the place at the top of a pane. */
  const keep = useCallback(
    (pane: Pane) => {
      const place = handles.current[pane]?.place();
      if (place) onPlace(page, place);
    },
    [onPlace, page],
  );

  const moved = useCallback(
    (pane: Pane, place: ReadingPlace) => {
      if (follows && driver.current !== null && driver.current !== pane) return;
      onPlace(page, place);
      if (!two) return;
      setActive(place.anchor);
      if (follows) show(pane === 'meal' ? 'sayfa' : 'meal', place.anchor);
    },
    [follows, onPlace, page, show, two],
  );

  const touch = useCallback(
    (pane: Pane) => {
      if (!two || driver.current === pane) return;
      driver.current = pane;
      keep(pane);
    },
    [keep, two],
  );

  /** A press on an ayah in one pane: it is marked in both and shown in the other. */
  const select = useCallback(
    (pane: Pane, anchor: string) => {
      driver.current = pane;
      setActive(anchor);
      show(pane === 'meal' ? 'sayfa' : 'meal', anchor);
      keep(pane);
    },
    [keep, show],
  );

  /** An end of a selection: a word of an ayah of this page, or its end sign (`word` null). */
  const pointOf = useCallback(
    (anchor: string, word: number | null): WordPoint | null => {
      const found = ayahs?.find((a) => a.address.anchor === anchor);
      if (found === undefined) return null;
      const { sure, ayet } = found.address;
      const words = found.pieces.filter((piece) => piece.kind === 'kelime').length;
      return { sure, ayet, word, words };
    },
    [ayahs],
  );

  // Okuma deneyimi 4: the first tap in focus mode only brings the bars back, on a word, an entry or a link.
  const openWordCard = useReader((state) => state.openWordCard);
  const pressWord = useCallback(
    (word: string) => {
      if (broughtBarsBack(screenReader)) return;
      if (useReader.getState().selecting) {
        const ref = tryParse(word)?.anchor;
        const ayah = ayahOfWord(word);
        const point = ayah !== null && ref?.t === 'q' ? pointOf(ayah, ref.ilk ?? null) : null;
        if (point !== null) touchSelection({ kind: 'kuran', point });
        return;
      }
      const ayah = two ? ayahOfWord(word) : null;
      if (ayah !== null) select('sayfa', ayah);
      openWordCard(word);
    },
    [openWordCard, pointOf, screenReader, select, two],
  );

  const pressEnd = useCallback(
    (ayah: string) => {
      if (broughtBarsBack(screenReader)) return;
      const point = pointOf(ayah, null);
      if (point !== null) touchEnd(point);
    },
    [pointOf, screenReader],
  );

  const pressEntry = useMemo(
    () =>
      two
        ? (anchor: string) => {
            if (!broughtBarsBack(screenReader)) select('meal', anchor);
          }
        : undefined,
    [screenReader, select, two],
  );

  const follow = useCallback(
    (carrier: string) => {
      if (broughtBarsBack(screenReader)) return;
      const { index } = ayahAddress(carrier);
      if (index < range.first || index > range.last) {
        useReader.setState({
          jump: { kind: 'atlama', anchor: carrier, view: 'meal', reason: t('zincir.birlesikMeal') },
        });
        return;
      }
      const pane: Pane = byAyah ? 'ayetler' : 'meal';
      handles.current[pane]?.alignTo(carrier, 'meal');
      if (two) select('meal', carrier);
      else onPlace(page, { anchor: carrier, ratio: 0, view: 'meal' });
    },
    [byAyah, onPlace, page, range.first, range.last, screenReader, select, two],
  );

  const paneWidth = width / panes.length;
  const marked = two && active !== null ? active : undefined;

  return (
    <WordSpans.Provider value={words}>
      <View style={{ width, flexDirection: 'row' }}>
        {panes.map((pane) => {
          const keepHandle = (handle: PaneHandle | null) => {
            handles.current[pane] = handle;
          };
          return pane === 'sayfa' && medine !== undefined ? (
            <MushafAPane
              key={pane}
              ref={keepHandle}
              page={page}
              width={paneWidth}
              content={content}
              medine={medine}
              activeAyah={marked}
              restoreRef={restoreRef}
              onWordPress={pressWord}
              onEndPress={pressEnd}
              pointOf={pointOf}
              onTouch={touch}
              onPlace={moved}
            />
          ) : (
            <PaneScroller
              key={pane}
              ref={keepHandle}
              pane={pane}
              page={page}
              width={paneWidth}
              column={columns[pane]}
              testID={`${pane === 'ayetler' ? 'ayet' : pane}-kaydirici-${page}`}
              paragraphs={paragraphs[pane]}
              restoreRef={restoreRef}
              onTouch={touch}
              onPlace={moved}
            >
              {pane === 'sayfa' ? (
                <PageView
                  content={drawn}
                  activeAyah={marked}
                  onWordPress={pressWord}
                  onEndPress={pressEnd}
                />
              ) : pane === 'meal' ? (
                <Ready content={content}>
                  {({ ayahs: shownAyahs }) =>
                    meals.state === 'hata' ? (
                      <MealProblem onRetry={meals.retry} />
                    ) : (
                      <Ready content={meals}>
                        {(found) => (
                          <MealList
                            page={page}
                            ayahs={shownAyahs}
                            results={found.results}
                            active={marked}
                            onPress={pressEntry}
                            onLink={follow}
                          />
                        )}
                      </Ready>
                    )
                  }
                </Ready>
              ) : (
                <Ready content={content} quran>
                  {({ surahs }) =>
                    items === undefined ? (
                      <Ready content={WAITING}>{() => null}</Ready>
                    ) : (
                      <AyahList
                        page={page}
                        items={items}
                        surahs={surahs}
                        // Inside the list: its boxes are measured from the top of the pane.
                        notice={
                          meals.state === 'hata' ? <MealProblem onRetry={meals.retry} /> : null
                        }
                        noMeal={meal === null}
                        onWordPress={pressWord}
                        onEndPress={pressEnd}
                        onLink={follow}
                      />
                    )
                  }
                </Ready>
              )}
            </PaneScroller>
          );
        })}
      </View>
    </WordSpans.Provider>
  );
});
