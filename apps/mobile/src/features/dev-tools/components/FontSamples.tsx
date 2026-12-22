// Every embedded face, to check joining, vowel marks and right-to-left flow on the device (A21.8).
import { View } from 'react-native';

import { FONT_FACES, fontStyle, type FontFamily } from '@/lib/fonts';
import { ThemedText } from '@/lib/ui';

import { ARABIC_SAMPLES } from '../font-samples';
import { texts } from '../texts';

const LATIN: readonly FontFamily[] = ['literata', 'plexSans'];
const ARABIC: readonly FontFamily[] = ['amiriQuran', 'amiri', 'notoNaskhArabic', 'scheherazadeNew'];

const rtl = { writingDirection: 'rtl', textAlign: 'right' } as const;
/** Room for the marks above and below the letters. */
const arabic = { fontSize: 28, lineHeight: 56 } as const;

export function FontSamples() {
  return (
    <View className="gap-3">
      <ThemedText rol="alt-baslik" accessibilityRole="header">
        {texts.yaziTipleri}
      </ThemedText>
      {LATIN.map((family) => (
        <View key={family} className="gap-1">
          <ThemedText style={fontStyle(family)}>{texts.ornek.uzunParagraf}</ThemedText>
          {FONT_FACES[family].map((face) => (
            <ThemedText key={face.name} style={{ fontFamily: face.name }}>
              {`${face.name}: ${texts.ornek.kisaSatir}`}
            </ThemedText>
          ))}
        </View>
      ))}
      {ARABIC.map((family) => (
        <View key={family} className="gap-3">
          {FONT_FACES[family].map((face) => (
            <View key={face.name} className="gap-1">
              <ThemedText rol="aciklama">{face.name}</ThemedText>
              {ARABIC_SAMPLES.map((sample) => (
                <View key={sample.id}>
                  <ThemedText rol="aciklama">{sample.source}</ThemedText>
                  <ThemedText
                    testID={`ornek-${face.name}-${sample.id}`}
                    accessibilityLanguage="ar"
                    style={[{ fontFamily: face.name }, arabic, rtl]}
                  >
                    {sample.text}
                  </ThemedText>
                </View>
              ))}
            </View>
          ))}
        </View>
      ))}
      <ThemedText testID="ornek-karisik" style={[fontStyle('literata'), { lineHeight: 40 }]}>
        {`${texts.ornek.karisikOnce} `}
        <ThemedText
          testID="ornek-karisik-arapca"
          accessibilityLanguage="ar"
          // No line height of its own: the inner run would clip the marks above and below.
          style={[
            fontStyle('notoNaskhArabic'),
            { fontSize: 24, lineHeight: undefined, writingDirection: rtl.writingDirection },
          ]}
        >
          {ARABIC_SAMPLES[0].text}
        </ThemedText>
        {` ${texts.ornek.karisikSonra}`}
      </ThemedText>
      <ThemedText rol="aciklama">{ARABIC_SAMPLES[0].source}</ThemedText>
    </View>
  );
}
