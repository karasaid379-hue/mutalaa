// Every embedded face, to check joining, vowel marks and right-to-left flow on the device (A21.8).
import { View } from 'react-native';

import { FONT_FACES, fontStyle, type FontFamily } from '@/lib/fonts';
import { ThemedText } from '@/lib/ui';

import { ARABIC_SAMPLES } from '../font-samples';
import { texts } from '../texts';

const LATIN: readonly FontFamily[] = ['literata', 'plexSans'];
const ARABIC: readonly FontFamily[] = ['amiriQuran', 'amiri', 'notoNaskhArabic', 'scheherazadeNew'];

const rtl = { writingDirection: 'rtl', textAlign: 'right' } as const;

export function FontSamples() {
  return (
    <View className="gap-3">
      <ThemedText accessibilityRole="header" className="text-lg">
        {texts.yaziTipleri}
      </ThemedText>
      {LATIN.map((family) => (
        <View key={family} className="gap-1">
          <ThemedText className="text-base" style={fontStyle(family)}>
            {texts.ornek.uzunParagraf}
          </ThemedText>
          {FONT_FACES[family].map((face) => (
            <ThemedText key={face.name} className="text-base" style={{ fontFamily: face.name }}>
              {`${face.name}: ${texts.ornek.kisaSatir}`}
            </ThemedText>
          ))}
        </View>
      ))}
      {ARABIC.map((family) => (
        <View key={family} className="gap-3">
          {FONT_FACES[family].map((face) => (
            <View key={face.name} className="gap-1">
              <ThemedText className="text-sm">{face.name}</ThemedText>
              {ARABIC_SAMPLES.map((sample) => (
                <View key={sample.id}>
                  <ThemedText className="text-sm">{sample.source}</ThemedText>
                  <ThemedText
                    testID={`ornek-${face.name}-${sample.id}`}
                    accessibilityLanguage="ar"
                    className="text-[28px] leading-[56px]"
                    style={[{ fontFamily: face.name }, rtl]}
                  >
                    {sample.text}
                  </ThemedText>
                </View>
              ))}
            </View>
          ))}
        </View>
      ))}
      <ThemedText
        testID="ornek-karisik"
        className="text-base leading-[40px]"
        style={fontStyle('literata')}
      >
        {`${texts.ornek.karisikOnce} `}
        <ThemedText
          testID="ornek-karisik-arapca"
          accessibilityLanguage="ar"
          className="text-[24px]"
          style={[fontStyle('notoNaskhArabic'), { writingDirection: rtl.writingDirection }]}
        >
          {ARABIC_SAMPLES[0].text}
        </ThemedText>
        {` ${texts.ornek.karisikSonra}`}
      </ThemedText>
      <ThemedText className="text-sm">{ARABIC_SAMPLES[0].source}</ThemedText>
    </View>
  );
}
