import { typography, type TypeRole } from '@mutalaa/ui-tokens/tokens';
import { type ClassValue, clsx } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

// tailwind-merge takes a `text-…` class it does not know for a colour, so without the role names of the preset
// cn('text-govde', 'text-metin') would drop the size.
const sizes = (Object.keys(typography) as TypeRole[]).filter(
  (role) => typography[role].scale === 'sistem',
);

const twMerge = extendTailwindMerge({
  extend: {
    theme: { text: sizes },
    classGroups: { 'min-h': [{ 'min-h': ['touch'] }], 'min-w': [{ 'min-w': ['touch'] }] },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
