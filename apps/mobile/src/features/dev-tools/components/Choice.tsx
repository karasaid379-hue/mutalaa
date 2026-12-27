import { Text } from '@/lib/ui/reusables/text';
import { ToggleGroup, ToggleGroupItem } from '@/lib/ui/reusables/toggle-group';

/** A row of choices, read with `label`. `value` null: nothing is chosen yet. */
export function Choice<T extends string>({
  id,
  label,
  value,
  options,
  onChange,
}: {
  id: string;
  label: string;
  value: T | null;
  options: readonly (readonly [T, string])[];
  onChange: (value: T) => void;
}) {
  return (
    <ToggleGroup
      type="single"
      variant="outline"
      size="sm"
      accessibilityLabel={label}
      value={value ?? undefined}
      onValueChange={(next) => {
        // Pressing the chosen item again would leave nothing chosen.
        if (next) onChange(next as T);
      }}
    >
      {options.map(([option, text], index) => (
        <ToggleGroupItem
          key={option}
          testID={`${id}-${option}`}
          accessibilityLabel={`${label}: ${text}`}
          value={option}
          isFirst={index === 0}
          isLast={index === options.length - 1}
        >
          <Text>{text}</Text>
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
