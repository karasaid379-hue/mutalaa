// The head of a surah (A24.3; Tasarım sistemi 6): one heading for a screen reader, in a tezhip frame.
import { View } from 'react-native';

import { t } from '@/lib/i18n';
import { TezhipFrame, ThemedText } from '@/lib/ui';

import { surahTitle, type Surahs } from './page-label';

export function SurahHeader({
  sure,
  ayahCount,
  surahs,
}: {
  sure: number;
  ayahCount: number;
  surahs: Surahs;
}) {
  const title = surahTitle(sure, surahs);
  const count = t('okuyucu.ayetSayisi', { sayi: ayahCount });
  const arabic = surahs.get(sure)?.name_ar;
  return (
    <View
      testID={`sure-basi-${sure}`}
      accessible
      accessibilityRole="header"
      accessibilityLabel={`${title}, ${count}`}
    >
      <TezhipFrame>
        <View className="items-center gap-1">
          {arabic ? (
            <ThemedText
              rol="okuma-ar-metin-ici"
              accessibilityLanguage="ar"
              className="text-center"
              style={{ writingDirection: 'rtl' }}
              selectable={false}
            >
              {arabic}
            </ThemedText>
          ) : null}
          <ThemedText rol="alt-baslik" className="text-center">
            {title}
          </ThemedText>
          <ThemedText rol="dipnot" ton="metinIkincil" className="text-center">
            {count}
          </ThemedText>
        </View>
      </TezhipFrame>
    </View>
  );
}
