import { isQuranText, isTextLocked } from '@/review/rules';
import type { UnitDetail } from '@/review/types';

/**
 * Whether the unit's text is a ready source text: Tanzil (an `ayet` unit, a `kuran_metni` source) or a source that keeps its
 * text (`metin_degismez`, K-53 madde 1). The API refuses a correction with 422 `degistirilemez-metin`.
 */
export function isImmutableUnit(
  unit: Pick<UnitDetail, 'kind' | 'kaynak_tur' | 'duzeltilebilir' | 'metin_degismez'>,
): boolean {
  return !unit.duzeltilebilir || isQuranText(unit) || isTextLocked(unit);
}
