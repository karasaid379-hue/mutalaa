// The trail of a jump chain (Okuma deneyimi 9): "Bakara 255 › aynı kök › Âl-i İmrân 2". A place leads back to it, a
// reason opens the panel that the jump was made from. It is one line that shows its end; the earlier steps are reached
// by scrolling.
import { spacing } from '@mutalaa/ui-tokens/tokens';
import { useRef } from 'react';
import { ScrollView, View, type ScrollViewInstance } from 'react-native';

import { t } from '@/lib/i18n';
import { Button, ThemedText, withArabic } from '@/lib/ui';

export interface BreadcrumbStep {
  /** Readable address of the place that was left. */
  readonly place: string;
  /** Why it was left; null for a link. */
  readonly reason: string | null;
  /** The jump was made from a panel, which can be opened again. */
  readonly reopens: boolean;
}

export interface BreadcrumbProps {
  steps: readonly BreadcrumbStep[];
  /** Readable address of the place of now. */
  current: string;
  onPlace: (index: number) => void;
  onReason: (index: number) => void;
  /** In focus mode it keeps its room, as the top bar does. */
  hidden?: boolean;
}

const ARROW = '\u203a';

/** Between two parts; a screen reader goes from button to button and does not need it. */
function Arrow() {
  return (
    <ThemedText
      rol="aciklama"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {ARROW}
    </ThemedText>
  );
}

export function Breadcrumb({ steps, current, onPlace, onReason, hidden = false }: BreadcrumbProps) {
  const scroller = useRef<ScrollViewInstance>(null);
  return (
    <ScrollView
      ref={scroller}
      testID="kirinti-izi"
      accessibilityLabel={t('zincir.iz')}
      horizontal
      showsHorizontalScrollIndicator={false}
      // The place of now is at the end.
      onContentSizeChange={() => scroller.current?.scrollToEnd({ animated: false })}
      style={{ flexGrow: 0, opacity: hidden ? 0 : 1 }}
      contentContainerStyle={{
        alignItems: 'center',
        gap: spacing['1'],
        paddingHorizontal: spacing['3'],
        paddingVertical: spacing['1'],
      }}
      pointerEvents={hidden ? 'none' : 'auto'}
      accessibilityElementsHidden={hidden}
      importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
    >
      {steps.map((step, index) => (
        <View key={index} className="flex-row items-center gap-1">
          <Button
            testID={`kirinti-${index}`}
            variant="ghost"
            label={step.place}
            spoken={t('zincir.yereDon', { yer: step.place })}
            onPress={() => onPlace(index)}
          />
          <Arrow />
          {step.reason === null ? null : (
            <>
              {step.reopens ? (
                <Button
                  testID={`kirinti-gerekce-${index}`}
                  variant="ghost"
                  label={step.reason}
                  spoken={t('zincir.gerekceAc', { gerekce: step.reason })}
                  onPress={() => onReason(index)}
                />
              ) : (
                <ThemedText testID={`kirinti-gerekce-${index}`} rol="aciklama">
                  {withArabic(step.reason)}
                </ThemedText>
              )}
              <Arrow />
            </>
          )}
        </View>
      ))}
      <ThemedText
        testID="kirinti-simdi"
        rol="aciklama"
        accessibilityLabel={t('zincir.simdi', { yer: current })}
      >
        {current}
      </ThemedText>
    </ScrollView>
  );
}
