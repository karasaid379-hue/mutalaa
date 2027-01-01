// "Aa", the reading settings (A24.5; Okuma deneyimi 4): form, meal, linked panels, theme and the two sizes of the
// letters. A change is seen at once behind the sheet. The drawing of the mushaf is asked where there are two (K-59).
import { steps } from '@mutalaa/ui-tokens/tokens';
import type { ReactNode } from 'react';
import { useWindowDimensions, View } from 'react-native';

import { useSettings, type MealId, type ReadingLayout } from '@/features/settings';
import { t, type MessageKey } from '@/lib/i18n';
import { useScreenReader } from '@/lib/screen-reader';
import { THEME_PREFERENCES, type ThemePreference } from '@/lib/theme';
import { IconButton, MinusIcon, PlusIcon, ThemedText } from '@/lib/ui';
import { Switch } from '@/lib/ui/reusables/switch';
import { Text } from '@/lib/ui/reusables/text';
import { ToggleGroup, ToggleGroupItem } from '@/lib/ui/reusables/toggle-group';

import { shownMeal, useMealIds } from '../hooks/useMeals';
import { useReader } from '../hooks/useReader';
import { readerLayout } from '../layout';
import { useMedineOffered } from '../mushaf-a/drawing';

const FORMS: Record<ReadingLayout, MessageKey> = {
  mushaf: 'ayarlar.bicimMushaf',
  mushaf_meal: 'ayarlar.bicimMushafMeal',
  ayet_ayet: 'ayarlar.bicimAyetAyet',
};

const THEMES: Record<ThemePreference, MessageKey> = {
  sistem: 'ayarlar.temaSistem',
  kagit: 'ayarlar.temaKagit',
  ahar: 'ayarlar.temaAhar',
  gece: 'ayarlar.temaGece',
};

const DRAWINGS = [
  ['C', 'ayarlar.cizimAkan'],
  ['A', 'ayarlar.cizimMedine'],
] as const;

const MEALS: Record<MealId, MessageKey> = {
  elmalili: 'meal.elmalili',
  'elmalili-sade': 'meal.elmalili-sade',
};

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View className="gap-2">
      <ThemedText rol="alt-baslik" accessibilityRole="header">
        {title}
      </ThemedText>
      {children}
    </View>
  );
}

/** One choice of a list; choosing the chosen one again keeps it. */
function Choice<T extends string>({
  id,
  title,
  value,
  options,
  onChange,
}: {
  id: string;
  title: string;
  value: T;
  options: readonly (readonly [T, MessageKey])[];
  onChange: (value: T) => void;
}) {
  return (
    <Section title={title}>
      <ToggleGroup
        type="single"
        variant="outline"
        accessibilityLabel={title}
        value={value}
        onValueChange={(next) => {
          if (next) onChange(next as T);
        }}
      >
        {options.map(([option, label], i) => (
          <ToggleGroupItem
            key={option}
            testID={`${id}-${option}`}
            value={option}
            accessibilityLabel={t(label)}
            className="min-h-[48px]"
            isFirst={i === 0}
            isLast={i === options.length - 1}
          >
            <Text>{t(label)}</Text>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </Section>
  );
}

/** A size of the letters as a factor of the default, moved along the steps of the tokens. */
function Size({
  id,
  title,
  scale,
  sizes,
  onChange,
}: {
  id: string;
  title: string;
  scale: number;
  sizes: readonly number[];
  onChange: (scale: number) => void;
}) {
  const base = sizes[steps.varsayilan - 1]!;
  // The nearest step, for a stored value that is not one of them.
  const index = sizes.reduce(
    (best, size, i) =>
      Math.abs(size - scale * base) < Math.abs(sizes[best]! - scale * base) ? i : best,
    0,
  );
  const step = (by: number) => onChange(sizes[index + by]! / base);
  return (
    <View className="flex-row items-center gap-2">
      <ThemedText className="flex-1">{title}</ThemedText>
      <IconButton
        testID={`${id}-azalt`}
        icon={MinusIcon}
        label={t('ayarlar.kucult', { ad: title })}
        disabled={index === 0}
        onPress={() => step(-1)}
      />
      <ThemedText testID={`${id}-deger`} accessibilityLiveRegion="polite">
        {t('genel.yuzde', { deger: Math.round(scale * 100) })}
      </ThemedText>
      <IconButton
        testID={`${id}-artir`}
        icon={PlusIcon}
        label={t('ayarlar.buyut', { ad: title })}
        disabled={index === sizes.length - 1}
        onPress={() => step(1)}
      />
    </View>
  );
}

export function SettingsSheet() {
  const form = useSettings((state) => state.readingLayout);
  const mealId = useSettings((state) => state.mealId);
  const linked = useSettings((state) => state.panelsLinked);
  const theme = useSettings((state) => state.theme);
  const arabicScale = useSettings((state) => state.arabicScale);
  const turkishScale = useSettings((state) => state.turkishScale);
  const update = useSettings((state) => state.update);
  const render = useSettings((state) => state.mushafRender);
  const meals = useMealIds().data ?? [];
  // The ayah by ayah list has no mushaf page.
  const offered = useMedineOffered() && form !== 'ayet_ayet';
  const medine = offered && render === 'A';
  // Without its font the page is the flowing text, which has a size.
  const screenReader = useScreenReader();
  const sized = useReader((state) => state.fontFailed) || !medine;
  const { width, fontScale } = useWindowDimensions();
  // The room of the pages can be narrower than the window (a notch beside a turned screen).
  const room = useReader((state) => state.areaWidth) || width;
  const sideBySide = readerLayout(form, room, 'sayfa', fontScale).panes.length === 2;

  return (
    <>
      <Choice
        id="bicim"
        title={t('ayarlar.okumaBicimi')}
        value={form}
        options={Object.entries(FORMS) as [ReadingLayout, MessageKey][]}
        onChange={(readingLayout) => update({ readingLayout })}
      />
      {offered ? (
        <Choice
          id="cizim"
          title={t('ayarlar.mushafCizimi')}
          value={medine ? 'A' : 'C'}
          options={DRAWINGS}
          onChange={(mushafRender) => update({ mushafRender })}
        />
      ) : null}
      {/* Only what the content has; the stored choice is not touched by what is missing. */}
      {meals.length > 0 ? (
        <Choice
          id="meal"
          title={t('ayarlar.meal')}
          value={shownMeal(mealId, meals)!}
          options={meals.map((id) => [id, MEALS[id]] as const)}
          onChange={(next) => update({ mealId: next })}
        />
      ) : null}
      {sideBySide ? (
        <View className="flex-row items-center gap-3">
          <View className="flex-1">
            <ThemedText>{t('ayarlar.panelleriBagla')}</ThemedText>
            <ThemedText rol="aciklama" ton="metinIkincil">
              {t('ayarlar.panelleriBaglaAciklama')}
            </ThemedText>
          </View>
          <Switch
            testID="paneller-bagli"
            accessibilityLabel={t('ayarlar.panelleriBagla')}
            checked={linked}
            onCheckedChange={(panelsLinked) => update({ panelsLinked })}
          />
        </View>
      ) : null}
      <Choice
        id="tema"
        title={t('ayarlar.tema')}
        value={theme}
        options={THEME_PREFERENCES.map((each) => [each, THEMES[each]] as const)}
        onChange={(next) => update({ theme: next })}
      />
      {sized ? (
        <Size
          id="arapca"
          title={t('ayarlar.arapcaBoyut')}
          scale={arabicScale}
          sizes={steps.arapca}
          onChange={(next) => update({ arabicScale: next })}
        />
      ) : (
        <ThemedText testID="arapca-sabit" rol="aciklama" ton="metinIkincil">
          {t(screenReader ? 'ayarlar.medineBoyutSesli' : 'ayarlar.medineBoyut')}
        </ThemedText>
      )}
      <Size
        id="turkce"
        title={t('ayarlar.turkceBoyut')}
        scale={turkishScale}
        sizes={steps.turkce}
        onChange={(next) => update({ turkishScale: next })}
      />
    </>
  );
}
