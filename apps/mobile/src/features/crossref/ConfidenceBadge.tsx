// How sure a link is, always as a word; the frame says it a second time (Okuma deneyimi 8).
import type { LinkClass } from '@mutalaa/reader-core';
import { View, type ViewStyle } from 'react-native';

import { useThemeTokens } from '@/lib/theme';
import { ThemedText } from '@/lib/ui';

import { confidenceText } from './labels';

export function ConfidenceBadge({ cls, testID }: { cls: LinkClass; testID?: string }) {
  const tokens = useThemeTokens();
  const frames: Record<LinkClass, ViewStyle> = {
    kesin: { backgroundColor: tokens.yuzeyCukur, borderColor: tokens.cizgiGuclu, borderWidth: 1 },
    sozluk: { borderColor: tokens.cizgiGuclu, borderWidth: 1 },
    ifade: { borderColor: tokens.cizgi, borderWidth: 1 },
    yuksek: { borderColor: tokens.cizgiGuclu, borderWidth: 1 },
    orta: { borderColor: tokens.cizgi, borderWidth: 1 },
    dusuk: { borderColor: tokens.cizgiGuclu, borderWidth: 1, borderStyle: 'dashed' },
    aday: { borderColor: tokens.cizgiGuclu, borderWidth: 1, borderStyle: 'dashed' },
    makine: { borderColor: tokens.cizgiGuclu, borderWidth: 1, borderStyle: 'dashed' },
  };
  return (
    <View testID={testID} className="rounded-sm px-2 py-0.5" style={frames[cls]}>
      <ThemedText rol="etiket" ton="metinIkincil">
        {confidenceText(cls)}
      </ThemedText>
    </View>
  );
}
