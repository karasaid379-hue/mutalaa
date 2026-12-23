// cn() knows every class name the preset adds: a later class replaces only one of its own kind.
import { describe, expect, it, jest } from '@jest/globals';

import { cn } from '../src/lib/ui/reusables/utils';

// The preset is the file Tailwind reads; a name it gains later is checked here without a change.
const preset = jest.requireActual<{
  theme: {
    colors: Record<string, string>;
    fontSize: Record<string, unknown>;
    borderRadius: Record<string, string>;
  };
}>('@mutalaa/ui-tokens/nativewind-preset');

const sizes = Object.keys(preset.theme.fontSize);
const colours = Object.keys(preset.theme.colors);

describe('cn', () => {
  it.each(sizes)('keeps the size text-%s next to every text colour', (size) => {
    for (const colour of colours) {
      expect(cn(`text-${size}`, `text-${colour}`)).toBe(`text-${size} text-${colour}`);
      expect(cn(`text-${colour}`, `text-${size}`)).toBe(`text-${colour} text-${size}`);
    }
  });

  it('lets a later size replace an earlier one', () => {
    for (const size of sizes) {
      expect(cn('text-xs', `text-${size}`)).toBe(`text-${size}`);
      expect(cn(`text-${size}`, 'text-xs')).toBe('text-xs');
    }
  });

  it('lets a later colour, corner or 48 dp class replace an earlier one', () => {
    expect(cn('text-metin', 'text-baglanti-ustu')).toBe('text-baglanti-ustu');
    for (const corner of Object.keys(preset.theme.borderRadius)) {
      const name = corner === 'DEFAULT' ? 'rounded' : `rounded-${corner}`;
      expect(cn('rounded-none', name)).toBe(name);
    }
    expect(cn('min-h-12', 'min-h-touch')).toBe('min-h-touch');
    expect(cn('min-w-touch', 'min-w-12')).toBe('min-w-12');
  });
});
