// One mushaf page of Mod C (A24.3; Tasarım sistemi 6). It only draws: the content comes from usePageContent, and the
// pager and the vertical scrolling of a long page are in ReaderPage (A24.4), which asks for the measures.
//
// Without Amiri Quran no Quran text is drawn: the system font would be taken silently (K-57 item 10).
import type { LineBox, PageBlock } from '@mutalaa/reader-core';
import { isLoaded } from 'expo-font';
import { useEffect, useState } from 'react';
import { View, type LayoutChangeEvent, type TextProps } from 'react-native';

import { AppError } from '@/lib/errors';
import { t } from '@/lib/i18n';
import { captureError } from '@/lib/telemetry';
import { Button, EmptyState, Skeleton } from '@/lib/ui';

import type { PageContent } from '../hooks/usePageContent';
import { AyahFlow, type AyahHighlight } from '../mushaf-c/AyahFlow';
import { Besmele } from '../mushaf-c/Besmele';
import { QURAN_FONT } from '../mushaf-c/QuranText';
import { JuzMarker } from './JuzMarker';
import type { Surahs } from './page-label';
import { SecdeMarker } from './SecdeMarker';
import { SurahHeader } from './SurahHeader';

/** Where the paragraphs of the page are and how their lines break, by the key of their block. */
export interface PageMeasure {
  /** `y` is from the top of the page. */
  onBox: (key: string, y: number, height: number) => void;
  onLines: (key: string, lines: readonly LineBox[]) => void;
}

export interface PageViewProps extends AyahHighlight {
  content: PageContent;
  measure?: PageMeasure;
}

function measured(key: string, measure: PageMeasure | undefined) {
  if (measure === undefined) return undefined;
  const onTextLayout: NonNullable<TextProps['onTextLayout']> = ({ nativeEvent }) =>
    measure.onLines(
      key,
      nativeEvent.lines.map(({ text, y, height }) => ({ text, y, height })),
    );
  return {
    onLayout: ({ nativeEvent }: LayoutChangeEvent) =>
      measure.onBox(key, nativeEvent.layout.y, nativeEvent.layout.height),
    onTextLayout,
  };
}

function Block({
  block,
  surahs,
  measure,
  ...highlight
}: AyahHighlight & { block: PageBlock; surahs: Surahs; measure: PageMeasure | undefined }) {
  switch (block.kind) {
    case 'sure-basi':
      return <SurahHeader sure={block.sure} ayahCount={block.ayahCount} surahs={surahs} />;
    case 'besmele':
      return (
        <Besmele ayah={block.text.ayah} text={block.text.text} {...measured(block.key, measure)} />
      );
    case 'cuz':
      return <JuzMarker no={block.no} />;
    case 'akis':
      return (
        <AyahFlow
          testID={block.key}
          parts={block.parts}
          {...highlight}
          {...measured(block.key, measure)}
        />
      );
    case 'secde':
      return <SecdeMarker ayah={block.ayah} />;
  }
}

export function PageView({ content, measure, ...highlight }: PageViewProps) {
  // "Try again" has to draw this component again to ask for the font once more.
  const [, setAttempt] = useState(0);
  const font = isLoaded(QURAN_FONT);

  useEffect(() => {
    if (font) return;
    captureError(new AppError('unknown', { cause: 'font' }), { errorKind: 'kuran_yazi_tipi' });
  }, [font]);

  if (!font || content.state === 'hata') {
    return (
      <EmptyState
        testID="sayfa-hata"
        title={t('hata.baslik')}
        description={t('okuyucu.sayfaGosterilemedi')}
      >
        <Button
          testID="sayfa-yeniden-dene"
          label={t('hata.yenidenDene')}
          onPress={() => {
            setAttempt((attempt) => attempt + 1);
            if (content.state === 'hata') content.retry();
          }}
        />
      </EmptyState>
    );
  }

  if (content.state === 'yukleniyor') {
    return (
      <View
        testID="sayfa-yukleniyor"
        accessible
        accessibilityLabel={t('genel.hazirlaniyor')}
        className="gap-4 p-4"
      >
        <Skeleton height={32} />
        <Skeleton height={32} />
        <Skeleton height={32} />
      </View>
    );
  }

  return (
    // No parent may hide what reaches out of a line box (İ-33).
    <View testID={`sayfa-icerik-${content.page}`} className="gap-3 overflow-visible px-2 py-3">
      {content.blocks.map((block) => (
        <Block
          key={block.key}
          block={block}
          surahs={content.surahs}
          measure={measure}
          {...highlight}
        />
      ))}
    </View>
  );
}
