import type { ReactNode } from 'react';
import { View } from 'react-native';

import { Icon } from './Icon';
import type { LucideIcon } from './icons';
import { ThemedText } from './ThemedText';

interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description?: string;
  /** The way out of the empty state, such as a button. */
  children?: ReactNode;
  testID?: string;
}

export function EmptyState({ icon, title, description, children, testID }: EmptyStateProps) {
  return (
    <View testID={testID} className="items-center gap-3 p-6">
      {icon ? <Icon icon={icon} size={32} ton="metinIkincil" /> : null}
      <ThemedText rol="alt-baslik" accessibilityRole="header" className="text-center">
        {title}
      </ThemedText>
      {description ? (
        <ThemedText rol="aciklama" ton="metinIkincil" className="text-center">
          {description}
        </ThemedText>
      ) : null}
      {children}
    </View>
  );
}
