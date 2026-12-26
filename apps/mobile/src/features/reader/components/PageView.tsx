// One mushaf page of Mod C (A24.3; Tasarım sistemi 6). It only draws: the content comes from usePageContent, and the
// pager and the vertical scrolling of a long page come with A24.4.
//
// Without Amiri Quran no Quran text is drawn: the system font would be taken silently (K-57 item 10).
import type { PageBlock } from '@mutalaa/reader-core';
import { isLoaded } from 'expo-font';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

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

export interface PageViewProps extends AyahHighlight {
  content: PageContent;
}

function Block({
  block,
  surahs,
  ...highlight
}: AyahHighlight & { block: PageBlock; surahs: Surahs }) {
  switch (block.kind) {
    case 'sure-basi':
      return <SurahHeader sure={block.sure} ayahCount={block.ayahCount} surahs={surahs} />;
    case 'besmele':
      return <Besmele ayah={block.text.ayah} text={block.text.text} />;
    case 'cuz':
      return <JuzMarker no={block.no} />;
    case 'akis':
      return <AyahFlow parts={block.parts} {...highlight} />;
    case 'secde':
      return <SecdeMarker ayah={block.ayah} />;
  }
}

export function PageView({ content, ...highlight }: PageViewProps) {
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
        <Block key={block.key} block={block} surahs={content.surahs} {...highlight} />
      ))}
    </View>
  );
}
