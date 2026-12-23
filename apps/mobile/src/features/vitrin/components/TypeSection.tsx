// Every type role. Arabic roles show a note until the core pack brings real text (A24). The note is Turkish and
// is drawn with an interface role: the Quran face has no ö, ğ or ı.
import { typography, type TypeRole } from '@mutalaa/ui-tokens/tokens';
import { View } from 'react-native';

import { textStyle, ThemedText } from '@/lib/ui';

import { texts } from '../texts';
import { Section } from './parts';

const ROLES = Object.keys(typography) as TypeRole[];
const ARABIC: readonly TypeRole[] = ['okuma-ar-kuran', 'okuma-ar-metin-ici'];

export function TypeSection({ step }: { step: number | undefined }) {
  return (
    <Section title={texts.bolum.tipografi}>
      {ROLES.map((role) => {
        const { fontSize, lineHeight } = textStyle(role, step);
        return (
          <View key={role} className="gap-1">
            <ThemedText rol="dipnot" ton="metinIkincil">
              {`${role} · ${fontSize}/${lineHeight}`}
            </ThemedText>
            {ARABIC.includes(role) ? (
              <ThemedText testID={`rol-${role}`} rol="aciklama">
                {texts.ornek.arapca}
              </ThemedText>
            ) : (
              <ThemedText testID={`rol-${role}`} rol={role} kademe={step}>
                {texts.ornek.turkce}
              </ThemedText>
            )}
          </View>
        );
      })}
      <ThemedText testID="uzun-paragraf" rol="okuma-tr" kademe={step}>
        {texts.ornek.uzun}
      </ThemedText>
    </Section>
  );
}
