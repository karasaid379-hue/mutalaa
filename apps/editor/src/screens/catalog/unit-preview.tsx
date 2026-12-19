import type { components } from '@/api/schema';
import { ArabicText } from '@/components/arabic-text';
import { unitTextLang } from '@/review/rules';

type UnitListItem = components['schemas']['UnitListItem'];

export function UnitPreview({ unit }: { unit: UnitListItem }) {
  // The text is clipped by the layout (line clamp), never cut in code. The list item has no source kind, so the
  // script follows the unit kind: ayah and Arabic hadith units right to left with the Quran font, a hadith
  // translation as Turkish text.
  const lang = unitTextLang(unit);
  if (lang === 'ar') {
    return (
      <ArabicText as="p" className="line-clamp-2 text-base leading-relaxed">
        {unit.metin}
      </ArabicText>
    );
  }
  return (
    <p
      lang={lang ?? undefined}
      dir={lang === 'tr' ? 'ltr' : 'auto'}
      className="line-clamp-2 text-sm break-words whitespace-pre-wrap"
    >
      {unit.metin}
    </p>
  );
}
