import { View } from 'react-native';

import { useThemeTokens } from '@/lib/theme';
import { SectionDivider, TezhipFrame, ThemedText, UnverifiedBadge } from '@/lib/ui';

import { texts } from '../texts';
import { Section } from './parts';

export function MotifSection() {
  const tokens = useThemeTokens();
  return (
    <Section title={texts.bolum.motifler}>
      <TezhipFrame color={tokens.sus}>
        <ThemedText rol="alt-baslik" accessibilityRole="header" className="text-center">
          {texts.motif.baslik}
        </ThemedText>
      </TezhipFrame>
      <SectionDivider color={tokens.sus} />
      <View>
        <UnverifiedBadge testID="rozet" />
      </View>
    </Section>
  );
}
