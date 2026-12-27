// The meal of the open page, ayah by ayah in reading order (Okuma deneyimi 5).
import type { MealResult, SegmentedAyah } from '@mutalaa/reader-core';
import { View } from 'react-native';

import { MealEntry, NoMeal, type MealEntryProps } from './MealEntry';

type MealListProps = Pick<MealEntryProps, 'onPress' | 'onLink'> & {
  page: number;
  ayahs: readonly SegmentedAyah[];
  /** One result for each ayah, or none without a translation. */
  results: readonly MealResult[];
  active?: string;
};

export function MealList({ page, ayahs, results, active, ...press }: MealListProps) {
  return (
    <View testID={`meal-icerik-${page}`} className="gap-1 py-3">
      {results.length === 0 ? <NoMeal /> : null}
      {results.map((result, i) => {
        const { address } = ayahs[i]!;
        return (
          <MealEntry
            key={address.anchor}
            ayah={address}
            result={result}
            active={address.anchor === active}
            {...press}
          />
        );
      })}
    </View>
  );
}
