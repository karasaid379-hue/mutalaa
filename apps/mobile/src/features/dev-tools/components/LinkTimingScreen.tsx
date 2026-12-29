// Times of the panel of links on this phone (A25.4; K-58 item 12): 100 measurements on a content connection that was
// just opened and 100 on the one in use. Only the links of core are on the phone until the word pack comes (A29).
import {
  FIRST_ROWS,
  linkSections,
  loadRowTexts,
  type LinkResult as Result,
} from '@mutalaa/reader-core';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ContentDb } from '@/db/content';
import { useDatabases } from '@/db/DbGate';
import { askLinks, LinkResult, type PanelData } from '@/features/crossref';
import { QuranText } from '@/features/reader';
import { useThemeTokens } from '@/lib/theme';
import { Button, ThemedText } from '@/lib/ui';

import { newTimes, percentile, sampleAnchors, SAMPLES, type Times } from '../link-timing';
import { texts } from '../texts';

const t = texts.olcum;
/** The translation that the measured panel lists. */
const MEAL = 'elmalili';
const ignore = () => {};

interface Drawn {
  readonly data: PanelData;
  readonly rows: readonly Result[];
  readonly texts: Awaited<ReturnType<typeof loadRowTexts>>;
}

/** One measurement; `done` is told the two times once the rows are on the screen. */
function Sample({
  anchor,
  cold,
  done,
  failed,
}: {
  anchor: string;
  cold: boolean;
  done: (query: number, view: number) => void;
  failed: () => void;
}) {
  const { content } = useDatabases();
  const [drawn, setDrawn] = useState<Drawn | null>(null);
  const started = useRef(0);
  const queried = useRef(0);

  useEffect(() => {
    void (async () => {
      let db = content;
      try {
        if (cold) db = await ContentDb.open(content.coreVersion);
        started.current = performance.now();
        const query = {
          kind: 'selection',
          selection: { kind: 'kuran', segments: [anchor] },
        } as const;
        const data = await askLinks(db, null, MEAL, query);
        queried.current = performance.now() - started.current;
        const rows = linkSections(data.links.results).flatMap((section) =>
          section.open.slice(0, FIRST_ROWS),
        );
        const rowTexts = await loadRowTexts(db.sql, rows, data.selected);
        setDrawn({ data, rows, texts: rowTexts });
      } catch {
        failed();
      } finally {
        if (db !== content) await db.close().catch(ignore);
      }
    })();
    // Once: the screen makes a new one for every measurement.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (drawn === null) return;
    const frame = requestAnimationFrame(() => {
      done(queried.current, performance.now() - started.current);
    });
    return () => cancelAnimationFrame(frame);
  }, [done, drawn]);

  return (
    <View>
      {drawn?.rows.map((result) => (
        <LinkResult
          key={result.key}
          result={result}
          text={drawn.texts.get(result.key)}
          names={drawn.data.links}
          surahName={String}
          arabic={QuranText}
          onJump={ignore}
        />
      ))}
    </View>
  );
}

interface Run {
  readonly cold: boolean;
  readonly index: number;
}

const line = (name: string, times: readonly number[]) =>
  t.sonuc
    .replace('{ad}', name)
    .replace('{p95}', String(Math.round(percentile(times, 0.95))))
    .replace('{ortanca}', String(Math.round(percentile(times, 0.5))));

export function LinkTimingScreen(): ReactNode {
  const tokens = useThemeTokens();
  const [anchors] = useState(() => sampleAnchors());
  const [run, setRun] = useState<Run | null>(null);
  const [results, setResults] = useState<readonly string[]>([]);
  const [error, setError] = useState(false);
  const times = useRef<{ cold: Times; warm: Times }>({ cold: newTimes(), warm: newTimes() });

  const start = () => {
    times.current = { cold: newTimes(), warm: newTimes() };
    setResults([]);
    setError(false);
    setRun({ cold: true, index: 0 });
  };

  const done = (query: number, view: number) => {
    if (run === null) return;
    const kind = times.current[run.cold ? 'cold' : 'warm'];
    kind.query.push(query);
    kind.view.push(view);
    if (run.index + 1 < anchors.length) {
      setRun({ cold: run.cold, index: run.index + 1 });
    } else if (run.cold) {
      setRun({ cold: false, index: 0 });
    } else {
      const { cold, warm } = times.current;
      const lines = [
        line(t.sogukSorgu, cold.query),
        line(t.sogukGorunme, cold.view),
        line(t.sicakSorgu, warm.query),
        line(t.sicakGorunme, warm.view),
      ];
      // The developer log keeps them too.
      for (const text of lines) console.info(text);
      setResults(lines);
      setRun(null);
    }
  };

  return (
    <SafeAreaView edges={['left', 'right']} style={{ flex: 1, backgroundColor: tokens.yuzey }}>
      <ScrollView>
        <View testID="ekran-baglanti-olcumu" className="gap-3 p-4">
          <ThemedText rol="alt-baslik" accessibilityRole="header">
            {t.baslik}
          </ThemedText>
          <ThemedText>{t.amac.replace('{sayi}', String(SAMPLES))}</ThemedText>
          <Button testID="olcum-baslat" label={t.baslat} disabled={run !== null} onPress={start} />
          {run === null ? null : (
            <ThemedText testID="olcum-durum" accessibilityLiveRegion="polite">
              {t.durum
                .replace('{tur}', run.cold ? t.soguk : t.sicak)
                .replace('{no}', String(run.index + 1))
                .replace('{sayi}', String(anchors.length))}
            </ThemedText>
          )}
          {error ? <ThemedText accessibilityRole="alert">{t.hata}</ThemedText> : null}
          {results.map((text) => (
            <ThemedText key={text} testID="olcum-sonuc">
              {text}
            </ThemedText>
          ))}
          {run === null ? null : (
            <Sample
              key={`${run.cold}-${run.index}`}
              anchor={anchors[run.index]!}
              cold={run.cold}
              done={done}
              failed={() => {
                setError(true);
                setRun(null);
              }}
            />
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
