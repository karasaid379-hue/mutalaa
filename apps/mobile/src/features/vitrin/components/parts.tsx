import type { ReactNode } from 'react';
import { View } from 'react-native';

import { useThemeTokens } from '@/lib/theme';
import { ThemedText } from '@/lib/ui';

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View className="gap-3">
      <ThemedText rol="baslik" accessibilityRole="header">
        {title}
      </ThemedText>
      {children}
    </View>
  );
}

/** Draws the box of a control, so that its size is seen next to the 48 dp target. */
export function Target({
  show,
  stretch,
  children,
}: {
  show: boolean;
  /** For a control that takes the width of its column. */
  stretch?: boolean;
  children: ReactNode;
}) {
  const tokens = useThemeTokens();
  return (
    <View
      className={stretch ? undefined : 'self-start'}
      style={show ? { borderWidth: 1, borderStyle: 'dashed', borderColor: tokens.isaret } : null}
    >
      {children}
    </View>
  );
}
