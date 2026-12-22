// Every embedded face, to check joining, vowel marks and right-to-left flow on the device (A21.8).
import { Text, View } from 'react-native';

import { FONT_FACES, fontStyle, type FontFamily } from '@/lib/fonts';
import { t } from '@/lib/i18n';

import { ARABIC_SAMPLES } from '../font-samples';

const LATIN: readonly FontFamily[] = ['literata', 'plexSans'];
const ARABIC: readonly FontFamily[] = ['amiriQuran', 'amiri', 'notoNaskhArabic', 'scheherazadeNew'];

const ARABIC_TEXT = ARABIC_SAMPLES.map((sample) => sample.text).join(' ');

const rtl = { writingDirection: 'rtl', textAlign: 'right' } as const;

export function FontSamples() {
  return (
    <View className="gap-3">
      <Text accessibilityRole="header" className="text-lg">
        {t('gelistirici.yaziTipleri')}
      </Text>
      {LATIN.map((family) => (
        <View key={family} className="gap-1">
          <Text className="text-base" style={fontStyle(family)}>
            {t('gelistirici.ornek.uzunParagraf')}
          </Text>
          {FONT_FACES[family].map((face) => (
            <Text key={face.name} className="text-base" style={{ fontFamily: face.name }}>
              {`${face.name}: ${t('gelistirici.ornek.kisaSatir')}`}
            </Text>
          ))}
        </View>
      ))}
      {ARABIC.map((family) => (
        <View key={family} className="gap-1">
          {FONT_FACES[family].map((face) => (
            <View key={face.name}>
              <Text className="text-sm">{face.name}</Text>
              <Text
                testID={`ornek-${face.name}`}
                accessibilityLanguage="ar"
                className="text-[28px] leading-[56px]"
                style={[{ fontFamily: face.name }, rtl]}
              >
                {ARABIC_TEXT}
              </Text>
            </View>
          ))}
        </View>
      ))}
      <Text
        testID="ornek-karisik"
        className="text-base leading-[40px]"
        style={fontStyle('literata')}
      >
        {`${t('gelistirici.ornek.karisikOnce')} `}
        <Text
          accessibilityLanguage="ar"
          className="text-[24px]"
          style={fontStyle('notoNaskhArabic')}
        >
          {ARABIC_SAMPLES[0].text}
        </Text>
        {` ${t('gelistirici.ornek.karisikSonra')}`}
      </Text>
    </View>
  );
}
