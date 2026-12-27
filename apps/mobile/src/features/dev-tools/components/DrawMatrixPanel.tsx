// The matrix of İ-33 in the three places where the reader may draw a page: on the bare screen, in a cell of a
// horizontal list and in a vertical scroller (A24.0).
import { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, ScrollView, View } from 'react-native';

import { useDatabases } from '@/db/DbGate';
import { useReduceMotion } from '@/lib/motion';
import { BackIcon, ForwardIcon, IconButton, ThemedText } from '@/lib/ui';
import { Switch } from '@/lib/ui/reusables/switch';

import {
  AMIRI_QURAN,
  groupsOf,
  matrix,
  paginate,
  readSamples,
  type Cell,
  type Samples,
  type Scale,
} from '../draw-test';
import { loadKfgqpc } from '../kfgqpc';
import { texts } from '../texts';
import { CellGroup } from './DrawCells';
import { Choice } from './Choice';

const t = texts.cizim;

type Place = keyof typeof t.yer;
const PLACES = Object.entries(t.yer) as [Place, string][];
const SCALE_OPTIONS = Object.entries(t.olcek) as [`${Scale}`, string][];

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/** The samples of the open core, and the second font when this bundle holds it. */
function useMatrixData() {
  const databases = useDatabases();
  const [samples, setSamples] = useState<Samples | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [kfgqpc, setKfgqpc] = useState<{ family: string | null; error?: string }>({ family: null });

  useEffect(() => {
    let active = true;
    // In an async function, so that a missing database is an error of the screen too.
    const read = async () => readSamples(databases.content.sql);
    read().then(
      (value) => {
        if (active) setSamples(value);
      },
      (cause: unknown) => {
        if (active) setError(messageOf(cause));
      },
    );
    loadKfgqpc().then(
      (family) => {
        if (active && family !== null) setKfgqpc({ family });
      },
      (cause: unknown) => {
        if (active) setKfgqpc({ family: null, error: messageOf(cause) });
      },
    );
    return () => {
      active = false;
    };
  }, [databases]);

  return { samples, error, kfgqpc };
}

export function DrawMatrixPanel() {
  const { samples, error, kfgqpc } = useMatrixData();
  const reduceMotion = useReduceMotion();
  const [place, setPlace] = useState<Place>('duz');
  const [scale, setScale] = useState<Scale>(1);
  const [clip, setClip] = useState(false);
  const [chosen, setPage] = useState(0);
  const [area, setArea] = useState<{ width: number; height: number } | null>(null);
  const list = useRef<FlatList<Cell[][]>>(null);

  const groups = useMemo(
    () =>
      groupsOf(matrix([AMIRI_QURAN, ...(kfgqpc.family === null ? [] : [kfgqpc.family])]), scale),
    [kfgqpc.family, scale],
  );
  const pages = area === null ? [] : paginate(groups, scale, area.height);
  const page = Math.min(chosen, Math.max(0, pages.length - 1));

  const turn = (next: number) => {
    setPage(next);
    if (place === 'liste') list.current?.scrollToIndex({ index: next, animated: !reduceMotion });
  };
  const drawGroups = (cells: readonly Cell[][]) =>
    samples === null
      ? null
      : cells.map((group) => <CellGroup key={group[0]?.id} cells={group} samples={samples} />);

  return (
    <View testID="ekran-harf-cizimi" className="flex-1 gap-1 px-4">
      <View className="flex-row flex-wrap items-center gap-2">
        <Choice
          id="yerlesim"
          label={t.yerlesim}
          value={place}
          options={PLACES}
          onChange={(next) => {
            setPlace(next);
            setPage(0);
          }}
        />
        <Choice
          id="boyut"
          label={t.boyut}
          value={`${scale}`}
          options={SCALE_OPTIONS}
          onChange={(next) => {
            setScale(next === '2' ? 2 : 1);
            setPage(0);
          }}
        />
      </View>
      <View className="flex-row flex-wrap items-center gap-2">
        {place === 'kaydirici' ? null : (
          <>
            <IconButton
              testID="cizim-onceki"
              icon={BackIcon}
              label={t.oncekiSayfa}
              disabled={page === 0}
              onPress={() => turn(page - 1)}
            />
            <ThemedText rol="aciklama" testID="cizim-sayfa">
              {t.sayfa.replace('{no}', String(page + 1)).replace('{toplam}', String(pages.length))}
            </ThemedText>
            <IconButton
              testID="cizim-sonraki"
              icon={ForwardIcon}
              label={t.sonrakiSayfa}
              disabled={page + 1 >= pages.length}
              onPress={() => turn(page + 1)}
            />
          </>
        )}
        {/* Nothing is taken out of the bare screen, so there the switch would do nothing. */}
        {place === 'duz' ? null : (
          <View className="flex-row items-center gap-2">
            <ThemedText rol="aciklama">{t.kirpma}</ThemedText>
            <Switch
              testID="cizim-kirpma"
              accessibilityLabel={t.kirpma}
              checked={clip}
              onCheckedChange={(next) => {
                setClip(next);
                setPage(0);
              }}
            />
          </View>
        )}
      </View>
      <ThemedText rol="etiket" ton="metinIkincil">
        {kfgqpc.family === null && !kfgqpc.error ? `${t.kanit} ${t.kfgqpcKapali}` : t.kanit}
      </ThemedText>
      {kfgqpc.error ? <ThemedText>{`${t.kfgqpcHata}: ${kfgqpc.error}`}</ThemedText> : null}
      {error ? <ThemedText>{`${t.okunamadi}: ${error}`}</ThemedText> : null}
      {samples === null && error === null ? <ThemedText>{t.okunuyor}</ThemedText> : null}
      <View
        testID="cizim-alani"
        className="flex-1"
        onLayout={({ nativeEvent: { layout } }) =>
          setArea({ width: layout.width, height: layout.height })
        }
      >
        {area === null || samples === null ? null : place === 'duz' ? (
          <View testID="yer-duz">{drawGroups(pages[page] ?? [])}</View>
        ) : place === 'liste' ? (
          <FlatList
            // Both properties hold for the life of the list only.
            key={`${scale}-${clip}`}
            ref={list}
            testID="yer-liste"
            data={pages}
            horizontal
            pagingEnabled
            removeClippedSubviews={clip}
            keyExtractor={(_, index) => String(index)}
            getItemLayout={(_, index) => ({
              length: area.width,
              offset: area.width * index,
              index,
            })}
            initialNumToRender={1}
            windowSize={3}
            onMomentumScrollEnd={({ nativeEvent }) =>
              setPage(Math.round(nativeEvent.contentOffset.x / area.width))
            }
            // A page scrolls like a page of the reader: at 200 % it is taller than the screen.
            renderItem={({ item }) => (
              <ScrollView style={{ width: area.width }} testID="yer-liste-sayfa">
                {drawGroups(item)}
              </ScrollView>
            )}
          />
        ) : (
          <ScrollView key={`${scale}-${clip}`} testID="yer-kaydirici" removeClippedSubviews={clip}>
            {drawGroups(groups)}
          </ScrollView>
        )}
      </View>
    </View>
  );
}
