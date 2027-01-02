// "Mushaf A sınaması" (A26.1, İ-37): the phone measures the rows of the Madani layout, draws the sample pages and says
// how long a page takes. Everything here is read by the user on a phone; the numbers go into a report that is copied by
// hand and holds no text of the Quran.
import { pageSize } from '@mutalaa/reader-core';
import { setStringAsync } from 'expo-clipboard';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  AccessibilityInfo,
  AppState,
  I18nManager,
  PixelRatio,
  ScrollView,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useDatabases } from '@/db/DbGate';
import { sizeRow } from '@/features/reader';
import { isMushafAFontLoaded, loadMushafAFont } from '@/lib/mushaf-a-font';
import { useThemeTokens } from '@/lib/theme';
import { Button, ThemedText } from '@/lib/ui';

import { deviceFacts } from '../device-facts';
import {
  addRow,
  factLines,
  firstPageReport,
  MAX_FIRST_MS,
  MAX_PAGE_MS,
  measureReport,
  newMeasures,
  newPageTimes,
  tourReport,
  type Measures,
  type PageTimes,
} from '../mushaf-a-measure';
import { mushafPages } from '../mushaf-a-pages';
import { texts } from '../texts';
import { MushafAForms } from './MushafAForms';
import { MushafASamples } from './MushafASamples';
import { MushafATrial, type TrialResult } from './MushafATrial';
import { Steps } from './Steps';

const t = texts.mushafA;
const KEEP_AWAKE = 'mushaf-a-sinamasi';
const TOURS = 2;
/** A page that does not tell all its places within this time never will. */
const PAGE_TIMEOUT_MS = 20_000;
const ignore = () => {};

type Section = keyof typeof t.bolum;
const SECTIONS = Object.entries(t.bolum) as [Section, string][];

/** `ilk`: page 1 with the loading of the font. `dolasim`: all pages, twice. */
interface Run {
  readonly kind: 'ilk' | 'olcum' | 'dolasim';
  readonly tour: number;
  readonly page: number;
  /** The last page of a tour. */
  readonly last: number;
}

/** The run after this page; null at its end. */
function following(run: Run): Run | null {
  if (run.kind === 'ilk') return null;
  if (run.page < run.last) return { ...run, page: run.page + 1 };
  return run.kind === 'dolasim' && run.tour < TOURS
    ? { ...run, tour: run.tour + 1, page: 1 }
    : null;
}

/** What a run has gathered so far. */
interface Gathered {
  started: number;
  font: number;
  measures: Measures;
  tours: PageTimes[];
  ends: string[];
}

/** The language of the phone when the app was started; it does not follow a change of the settings. */
function language(): { name: string; rtl: boolean } {
  const { isRTL, localeIdentifier } = I18nManager.getConstants();
  return { name: localeIdentifier ?? t.bilinmiyor, rtl: isRTL };
}

function Report({ kind, lines }: { kind: Run['kind']; lines: readonly string[] }) {
  const [copied, setCopied] = useState<'kopyalandi' | 'kopyalanamadi' | null>(null);
  const copy = async () => {
    const done = await setStringAsync(lines.join('\n')).catch(() => false);
    const outcome = done ? 'kopyalandi' : 'kopyalanamadi';
    setCopied(outcome);
    AccessibilityInfo.announceForAccessibility(t[outcome]);
  };
  return (
    <View testID={`mushaf-a-rapor-${kind}`} className="gap-2">
      <Button
        testID={`mushaf-a-rapor-kopyala-${kind}`}
        label={t.raporKopyala}
        onPress={() => void copy()}
      />
      {copied ? <ThemedText testID="mushaf-a-kopya">{t[copied]}</ThemedText> : null}
      {lines.map((line, index) => (
        <ThemedText key={index} rol="aciklama">
          {line}
        </ThemedText>
      ))}
    </View>
  );
}

export function MushafAScreen(): ReactNode {
  const tokens = useThemeTokens();
  const window = useWindowDimensions();
  const { coreVersion } = useDatabases().content;
  const [section, setSection] = useState<Section>('basarim');
  const [pane, setPane] = useState<{ width: number; height: number } | null>(null);
  const [family, setFamily] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  /** The font was there before this screen asked for it, so its loading cannot be timed. */
  const [warm, setWarm] = useState(isMushafAFontLoaded);
  const [run, setRun] = useState<Run | null>(null);
  /** The last report of each kind: another run or section does not take it away. */
  const [reports, setReports] = useState<Partial<Record<Run['kind'], readonly string[]>>>({});
  const [halted, setHalted] = useState<number | null>(null);
  /** The page of the run that is going on or waits for the font; null: none. */
  const at = useRef<number | null>(null);
  /** Counts the starts and stops: a start that waited for the font finds out that it was stopped. */
  const request = useRef(0);
  const gathered = useRef<Gathered | null>(null);

  const density = PixelRatio.get();
  const size = useMemo(() => (pane === null ? null : pageSize(pane, density)), [density, pane]);

  const stop = useCallback(() => {
    request.current += 1;
    if (at.current !== null) setHalted(at.current);
    at.current = null;
    setRun(null);
  }, []);

  // Leaving the screen ends a run, also when the tab stays in memory.
  useFocusEffect(useCallback(() => stop, [stop]));
  // So does leaving the app: the time that it waits would count for the page.
  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => {
      if (state !== 'active') stop();
    });
    return () => listener.remove();
  }, [stop]);

  // A phone that turns its screen off would stop in the middle.
  const running = run !== null;
  useEffect(() => {
    if (!running) return;
    void activateKeepAwakeAsync(KEEP_AWAKE).catch(ignore);
    return () => {
      void deactivateKeepAwake(KEEP_AWAKE).catch(ignore);
    };
  }, [running]);

  const askFont = async (): Promise<boolean> => {
    setLoading(true);
    setProblem(null);
    try {
      setFamily(await loadMushafAFont());
      setWarm(true);
      return true;
    } catch {
      setProblem(t.fontHata);
      return false;
    } finally {
      setLoading(false);
    }
  };

  const open = (next: Section) => {
    stop();
    setSection(next);
    setProblem(null);
    // The section with the first page loads it itself, under the clock.
    if (next !== 'basarim') void askFont();
  };

  const start = async (kind: Run['kind']) => {
    if (size === null) return;
    setReports((all) => ({ ...all, [kind]: undefined }));
    setHalted(null);
    // Reading the rows is a part of this trial only, so it comes before the clock.
    const last = mushafPages().length;
    const mine = (request.current += 1);
    at.current = 1;
    const started = performance.now();
    const loaded = await askFont();
    if (mine !== request.current) return;
    if (!loaded) {
      at.current = null;
      return;
    }
    gathered.current = {
      started,
      font: performance.now() - started,
      measures: newMeasures(size.column),
      tours: [newPageTimes()],
      ends: [],
    };
    setRun({ kind, tour: 1, page: 1, last });
  };

  const fail = useCallback(
    (text: string) => {
      at.current = null;
      stop();
      setProblem(text);
    },
    [stop],
  );

  useEffect(() => {
    if (run === null) return;
    const timer = setTimeout(
      () =>
        fail(
          t.yanitYok
            .replace('{sayfa}', String(run.page))
            .replace('{saniye}', String(PAGE_TIMEOUT_MS / 1000)),
        ),
      PAGE_TIMEOUT_MS,
    );
    return () => clearTimeout(timer);
  }, [fail, run]);

  const finish = (kind: Run['kind'], got: Gathered, firstPage: number) => {
    if (size === null) return;
    const body =
      kind === 'olcum'
        ? measureReport(got.measures)
        : kind === 'dolasim'
          ? tourReport(got.tours, got.ends)
          : [firstPageReport({ font: got.font, page: firstPage })];
    const { name, rtl } = language();
    const lines = [
      t.baslik,
      ...factLines({
        device: deviceFacts(window),
        language: name,
        rtl,
        density,
        column: size.column,
        fontSize: size.fontSize,
        core: coreVersion,
        time: new Date().toISOString(),
      }),
      ...body,
    ];
    // The developer log keeps it too.
    console.info(lines.join('\n'));
    setReports((all) => ({ ...all, [kind]: lines }));
  };

  const done = (result: TrialResult) => {
    const got = gathered.current;
    if (run === null || size === null || got === null) return;
    const firstPage = performance.now() - got.started;
    if (run.kind === 'olcum') {
      for (const [i, line] of result.lines.entries()) {
        if (line.kind !== 'ayet') continue;
        try {
          const drawn = sizeRow(line, line.items, size);
          addRow(got.measures, run.page, line, line.items, drawn, result.boxes[i]!);
        } catch {
          fail(
            t.uymuyor.replace('{sayfa}', String(run.page)).replace('{satir}', String(line.line)),
          );
          return;
        }
      }
    } else if (run.kind === 'dolasim') {
      const times = got.tours[run.tour - 1]!;
      times.text.push(result.text);
      times.page.push(result.page);
    }
    const next = following(run);
    if (run.kind === 'dolasim' && next?.tour !== run.tour) {
      got.ends.push(new Date().toISOString());
      if (next !== null) got.tours.push(newPageTimes());
    }
    at.current = next?.page ?? null;
    setRun(next);
    if (next === null) finish(run.kind, got, firstPage);
  };

  const busy = running || loading || size === null;
  const spoken = language();
  const progress =
    run === null
      ? null
      : (run.kind === 'dolasim' ? t.ilerlemeDolasim : t.ilerleme)
          .replace('{tur}', String(run.tour))
          .replace('{sayfa}', String(run.page))
          .replace('{toplam}', String(run.last));

  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={{ flex: 1, backgroundColor: tokens.yuzey }}
    >
      <View
        testID="ekran-mushaf-a"
        style={{ flex: 1 }}
        onLayout={({ nativeEvent }) => {
          const { width, height } = nativeEvent.layout;
          // The keyboard takes height away for a while; the page keeps its size.
          const next =
            pane?.width === width
              ? { width, height: Math.max(height, pane.height) }
              : { width, height };
          if (pane !== null && next.width === pane.width && next.height === pane.height) return;
          // Another size is another page: what was measured so far does not count.
          stop();
          setPane(next);
        }}
      >
        <ScrollView keyboardShouldPersistTaps="handled">
          <View className="gap-3 py-4">
            <View className="gap-3 px-4">
              <ThemedText rol="baslik" accessibilityRole="header">
                {t.baslik}
              </ThemedText>
              <ThemedText>{t.amac}</ThemedText>
              <View className="flex-row flex-wrap gap-2">
                {SECTIONS.map(([id, label]) => (
                  <Button
                    key={id}
                    testID={`mushaf-a-bolum-${id}`}
                    label={`${id === section ? t.secili : ''}${label}`}
                    spoken={label}
                    selected={id === section}
                    variant={id === section ? 'secondary' : 'outline'}
                    onPress={() => open(id)}
                  />
                ))}
              </View>
              {section === 'basarim' ? (
                <>
                  <ThemedText>
                    {t.basarimSinir
                      .replace('{ilk}', String(MAX_FIRST_MS))
                      .replace('{sayfa}', String(MAX_PAGE_MS))}
                  </ThemedText>
                  <Button
                    testID="mushaf-a-ilk-sayfa"
                    label={t.ilkSayfaOlc}
                    disabled={busy || warm}
                    onPress={() => void start('ilk')}
                  />
                  {warm ? <ThemedText rol="aciklama">{t.ilkSayfaYapildi}</ThemedText> : null}
                  {reports.ilk ? <Report kind="ilk" lines={reports.ilk} /> : null}
                  <ThemedText>{t.dolasimAmac}</ThemedText>
                  <ThemedText>{t.beklenen}</ThemedText>
                  <Button
                    testID="mushaf-a-dolas"
                    label={t.dolasimBaslat}
                    disabled={busy}
                    onPress={() => void start('dolasim')}
                  />
                </>
              ) : null}
              {section === 'olcum' ? (
                <>
                  <ThemedText>{t.olcumAmac}</ThemedText>
                  <Steps steps={t.olcumAdimlar} />
                  <ThemedText>{t.beklenen}</ThemedText>
                  <ThemedText testID="mushaf-a-dil">
                    {`${t.dil}: ${spoken.name}${spoken.rtl ? ` (${t.sagdanSola})` : ''}`}
                  </ThemedText>
                  <Button
                    testID="mushaf-a-olc"
                    label={t.olcumBaslat}
                    disabled={busy}
                    onPress={() => void start('olcum')}
                  />
                </>
              ) : null}
              {loading ? <ThemedText>{t.hazirlaniyor}</ThemedText> : null}
              {problem ? (
                <ThemedText testID="mushaf-a-hata" accessibilityRole="alert">
                  {problem}
                </ThemedText>
              ) : null}
              {progress === null ? null : (
                <>
                  <ThemedText testID="mushaf-a-ilerleme">{progress}</ThemedText>
                  <Button testID="mushaf-a-durdur" label={t.durdur} onPress={stop} />
                </>
              )}
              {halted === null ? null : (
                <ThemedText testID="mushaf-a-yarim" accessibilityRole="alert">
                  {t.yarimKaldi.replace('{sayfa}', String(halted))}
                </ThemedText>
              )}
              {section === 'olcum' && reports.olcum ? (
                <Report kind="olcum" lines={reports.olcum} />
              ) : null}
              {section === 'basarim' && reports.dolasim ? (
                <Report kind="dolasim" lines={reports.dolasim} />
              ) : null}
            </View>
            {run !== null && size !== null && family !== null ? (
              <MushafATrial
                key={`${run.kind}-${run.tour}-${run.page}`}
                page={run.page}
                size={size}
                fontFamily={family}
                advances={run.kind === 'olcum'}
                onDone={done}
                onFail={() => fail(t.okunamadi.replace('{sayfa}', String(run.page)))}
              />
            ) : null}
            {size !== null && family !== null && section === 'sayfalar' ? (
              <MushafASamples size={size} fontFamily={family} />
            ) : null}
            {size !== null && family !== null && section === 'ayrisma' ? (
              <MushafAForms size={size} fontFamily={family} />
            ) : null}
          </View>
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}
// Looked for in the bundles by test/node/bundle.test.mjs.
MushafAScreen.displayName = 'MushafAScreen';
