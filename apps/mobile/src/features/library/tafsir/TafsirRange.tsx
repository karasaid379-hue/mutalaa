// The head of a section of the tafsir (A24.6; Okuma deneyimi 6): its title, the range and a chip for each ayah it
// covers, the one the reader is on marked. Pure: the range comes with the content (A37), and so does what stands below.
import { radius } from '@mutalaa/ui-tokens/tokens';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { rangeName, type Surahs } from '@/features/reader';
import { t } from '@/lib/i18n';
import { useThemeTokens } from '@/lib/theme';
import { CheckIcon, Icon, ThemedText } from '@/lib/ui';

function AyahChip({ sure, ayet, active }: { sure: number; ayet: number; active: boolean }) {
  const tokens = useThemeTokens();
  return (
    <View
      testID={`tefsir-cip-q:${sure}:${ayet}`}
      accessible
      accessibilityLabel={t(active ? 'tefsir.etkinCip' : 'tefsir.cip', { ayet })}
      accessibilityState={{ selected: active }}
      className="flex-row items-center gap-1 px-3 py-1"
      // Colour does not stand alone: the sign and the heavier line say it too.
      style={{
        borderRadius: radius.tam,
        borderWidth: active ? 2 : 1,
        borderColor: active ? tokens.etkin : tokens.cizgiGuclu,
        backgroundColor: active ? tokens.sesAyet : undefined,
      }}
    >
      {active ? <Icon icon={CheckIcon} size={16} /> : null}
      <ThemedText rol="aciklama">{ayet}</ThemedText>
    </View>
  );
}

export interface TafsirRangeProps {
  sure: number;
  /** The first and the last ayah of the section. */
  first: number;
  last: number;
  /** The ayah that the reader is on. */
  active: number;
  surahs: Surahs;
  children: ReactNode;
}

export function TafsirRange({ sure, first, last, active, surahs, children }: TafsirRangeProps) {
  const range = rangeName({ sure, ayet: first }, { sure, ayet: last }, surahs);
  const ayahs = Array.from({ length: last - first + 1 }, (_, i) => first + i);
  return (
    <View testID="tefsir-aralik" className="gap-3">
      <ThemedText rol="baslik" accessibilityRole="header">
        {t('tefsir.baslik', { aralik: range })}
      </ThemedText>
      <ThemedText testID="tefsir-ayetler" rol="aciklama" ton="metinIkincil">
        {first === last
          ? t('tefsir.tekAyet', { ayet: first })
          : t('okuyucu.bolumAralik', { ilk: first, son: last })}
      </ThemedText>
      <View className="flex-row flex-wrap gap-2">
        {ayahs.map((ayet) => (
          <AyahChip key={ayet} sure={sure} ayet={ayet} active={ayet === active} />
        ))}
      </View>
      {children}
    </View>
  );
}
