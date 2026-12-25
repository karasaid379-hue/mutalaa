// A vertical scroller in the pages of a horizontal list, like the reader (A24.0): does the platform keep a movement on
// one axis by itself? The list has the settings of the pager of A24.4 and no axis lock.
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, ScrollView, View } from 'react-native';

import { ThemedText } from '@/lib/ui';

import { AxisMeter, verdict, type Axis, type AxisReading } from '../axis-meter';
import { texts } from '../texts';
import { Choice } from './Choice';

const t = texts.cizim;

const PAGE_COUNT = 604;
/** The pager is left to right, so the first page is the last item and the next page comes from the left. */
const PAGES = Array.from({ length: PAGE_COUNT }, (_, index) => PAGE_COUNT - index);
/** Not the first page: there has to be a page on both sides. */
const START_PAGE = 10;
const PAGER = 'sayfalar';
const PARAGRAPHS = Array.from({ length: 12 }, (_, index) => index + 1);
/** The reading is drawn when nothing has moved for this long, so that drawing it cannot disturb the movement. */
const REST_MS = 150;

const indexOf = (page: number) => PAGE_COUNT - page;

type Motion = keyof typeof t.hareketler;
const MOTIONS = Object.entries(t.hareketler) as [Motion, readonly [string, string]][];
type Outcome = 'tuttu' | 'tutmadi';
const OUTCOMES: readonly (readonly [Outcome, string])[] = [
  ['tuttu', t.tuttu],
  ['tutmadi', t.tutmadi],
];

const TrialPage = memo(function TrialPage({
  page,
  width,
  onMount,
  onScroll,
}: {
  page: number;
  width: number;
  onMount: (page: number) => void;
  onScroll: (page: number, offset: number) => void;
}) {
  useEffect(() => onMount(page), [onMount, page]);
  return (
    <ScrollView
      testID={`kaydirma-sayfa-${page}`}
      style={{ width }}
      scrollEventThrottle={16}
      onScroll={({ nativeEvent }) => onScroll(page, nativeEvent.contentOffset.y)}
    >
      <View className="gap-3 p-3">
        <ThemedText rol="alt-baslik">
          {t.sayfa.replace('{no}', String(page)).replace('{toplam}', String(PAGE_COUNT))}
        </ThemedText>
        {PARAGRAPHS.map((no) => (
          <ThemedText key={no}>{t.denemeParagrafi.replace('{no}', String(no))}</ThemedText>
        ))}
      </View>
    </ScrollView>
  );
});

function Readout({ reading }: { reading: AxisReading }) {
  const axis = (label: string, { distance, events }: AxisReading[Axis]) =>
    `${label}: ${Math.round(distance)} dp, ${events} ${t.olay}`;
  return (
    <View testID="kaydirma-okuma" accessible className="gap-1">
      <ThemedText rol="aciklama">
        {`${axis(t.yatay, reading.yatay)} · ${axis(t.dikey, reading.dikey)}`}
      </ThemedText>
      <ThemedText rol="aciklama">
        {`${t.sayfa.replace('{no}', String(reading.page)).replace('{toplam}', String(PAGE_COUNT))} · ${t.sayfaDegisimi}: ${reading.turns}`}
      </ThemedText>
      <ThemedText testID="kaydirma-sonuc">{t.sonuc[verdict(reading)]}</ThemedText>
    </View>
  );
}

function MotionList() {
  const [outcomes, setOutcomes] = useState<Partial<Record<Motion, Outcome>>>({});
  return MOTIONS.map(([id, [motion, expected]]) => (
    <View key={id} testID={`hareket-${id}`} className="gap-1 border-b border-border py-2">
      <ThemedText rol="aciklama">{motion}</ThemedText>
      <ThemedText rol="dipnot" ton="metinIkincil">
        {expected}
      </ThemedText>
      <Choice
        id={`hareket-${id}`}
        label={motion}
        value={outcomes[id] ?? null}
        options={OUTCOMES}
        onChange={(outcome) => setOutcomes((all) => ({ ...all, [id]: outcome }))}
      />
    </View>
  ));
}

export function ScrollTrialPanel() {
  const [meter] = useState(() => new AxisMeter(START_PAGE));
  const [reading, setReading] = useState(meter.reading);
  const [width, setWidth] = useState(0);
  const rest = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(rest.current), []);
  const draw = useCallback(() => {
    clearTimeout(rest.current);
    rest.current = setTimeout(() => setReading(meter.reading), REST_MS);
  }, [meter]);
  const onMount = useCallback((page: number) => meter.place(`sayfa-${page}`, 0), [meter]);
  const onScroll = useCallback(
    (page: number, offset: number) => {
      meter.scroll('dikey', `sayfa-${page}`, offset);
      draw();
    },
    [draw, meter],
  );

  return (
    <View testID="ekran-kaydirma-denemesi" className="flex-1 gap-2 px-4">
      <ThemedText rol="etiket" ton="metinIkincil">
        {t.kaydirmaNotu}
      </ThemedText>
      <Readout reading={reading} />
      <View
        testID="kaydirma-alani"
        className="flex-1 bg-card"
        onLayout={({ nativeEvent }) => {
          const next = nativeEvent.layout.width;
          if (next === width) return;
          meter.place(PAGER, next * indexOf(START_PAGE));
          setWidth(next);
        }}
        onTouchStart={() => {
          meter.touch();
          draw();
        }}
      >
        {width > 0 ? (
          <FlatList
            // A list keeps the width it was made with.
            key={width}
            testID="kaydirma-listesi"
            data={PAGES}
            horizontal
            pagingEnabled
            initialScrollIndex={indexOf(START_PAGE)}
            getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
            windowSize={3}
            initialNumToRender={1}
            removeClippedSubviews={false}
            keyExtractor={String}
            scrollEventThrottle={16}
            onScroll={({ nativeEvent }) => {
              meter.scroll('yatay', PAGER, nativeEvent.contentOffset.x);
              draw();
            }}
            onMomentumScrollEnd={({ nativeEvent }) => {
              const page = PAGES[Math.round(nativeEvent.contentOffset.x / width)];
              if (page !== undefined) meter.settle(page);
              draw();
            }}
            renderItem={({ item }) => (
              <TrialPage page={item} width={width} onMount={onMount} onScroll={onScroll} />
            )}
          />
        ) : null}
      </View>
      <ScrollView testID="hareket-listesi" className="max-h-[40%]">
        <MotionList />
      </ScrollView>
    </View>
  );
}
