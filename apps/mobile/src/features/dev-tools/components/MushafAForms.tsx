// The letter forms whose outlines come apart (A26.1 item 2): each word in the size of the page and three times as large.
// The list is made by the pipeline (mushaf-a-ayrisma.json).
import type { PageSize } from '@mutalaa/reader-core';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { useDatabases } from '@/db/DbGate';
import { DrawnText } from '@/features/reader';
import { ThemedText } from '@/lib/ui';

import { formAnchors, loadForm } from '../mushaf-a-pages';
import { texts } from '../texts';
import { Steps } from './Steps';

const t = texts.mushafA;
const LARGE = 3;

/** `text` null: it could not be read; the others are still shown. */
interface Form {
  readonly anchor: string;
  readonly text: string | null;
}

export function MushafAForms({ size, fontFamily }: { size: PageSize; fontFamily: string }) {
  const { sql } = useDatabases().content;
  const [anchors] = useState(formAnchors);
  const [forms, setForms] = useState<readonly Form[] | null>(null);

  useEffect(() => {
    let active = true;
    const read = (anchor: string): Promise<Form> =>
      loadForm(sql, anchor).catch(() => ({ anchor, text: null }));
    void Promise.all(anchors.map(read)).then((loaded) => {
      if (active) setForms(loaded);
    });
    return () => {
      active = false;
    };
  }, [anchors, sql]);

  if (anchors.length === 0) {
    return (
      <ThemedText testID="mushaf-a-ayrisma-yok" className="px-4">
        {t.ayrismaYok}
      </ThemedText>
    );
  }
  return (
    <View className="gap-3 px-4">
      <ThemedText>{t.ayrismaAmac.replace('{sayi}', String(anchors.length))}</ThemedText>
      <Steps steps={t.ayrismaAdimlar} />
      {forms === null ? <ThemedText>{t.ayrismaOkunuyor}</ThemedText> : null}
      {forms?.map(({ anchor, text }, index) => (
        <View key={`${anchor}-${index}`} testID={`bicim-${anchor}`} className="gap-1">
          <ThemedText rol="etiket">{`${index + 1} / ${anchors.length} · ${anchor}`}</ThemedText>
          {text === null ? (
            <ThemedText accessibilityRole="alert">{t.kelimeHata}</ThemedText>
          ) : (
            <View
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              className="items-center"
            >
              {[1, LARGE].map((factor) => (
                <DrawnText
                  key={factor}
                  text={text}
                  fontFamily={fontFamily}
                  fontSize={size.fontSize * factor}
                  lineHeight={size.rowHeight * factor}
                />
              ))}
            </View>
          )}
        </View>
      ))}
    </View>
  );
}
