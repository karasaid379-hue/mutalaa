import { tryParse } from '@mutalaa/anchors';
import { useId } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { components } from '@/api/schema';
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { labelOf } from '@/i18n/labels';
import { trc } from '@/i18n/tr-catalog';
import { formatNumber } from '@/lib/format';
import { withParams } from './search-params';

type HadithDetail = components['schemas']['HadithDetail'];

/** Which side of the pair the unit is: `h:` is the Arabic hadith, `ht:` its Turkish translation. */
function counterpartKind(anchor: string): 'translations' | 'arabic' {
  return tryParse(anchor)?.anchor.t === 'ht' ? 'arabic' : 'translations';
}

/**
 * The hadith part of a unit detail (`unit.hadis`, only on `h:` and `ht:` units; K-53): the place (book and bâb), the
 * numbers in the print systems (`hadith_number_map`) and the links between the Arabic hadith and its Turkish
 * translation. A counterpart link opens that unit in the same screen and keeps the list filters.
 */
export function HadithSection({ anchor, hadis }: { anchor: string; hadis: HadithDetail }) {
  const headingId = useId();
  const [params] = useSearchParams();
  const kind = counterpartKind(anchor);
  const { konum } = hadis;
  const hasPlace =
    konum !== null &&
    (konum.kitap_no !== null ||
      konum.kitap_adi !== null ||
      konum.bab_no !== null ||
      konum.bab_adi !== null);

  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-3 rounded-lg border p-3"
      data-testid="hadith-section"
    >
      <h3 id={headingId} className="text-sm font-medium">
        {trc.hadith.heading}
      </h3>

      <div className="flex flex-col gap-1">
        <h4 className="text-xs font-medium">{trc.hadith.place}</h4>
        {hasPlace ? (
          <dl className="flex flex-col gap-1 text-sm" data-testid="hadith-place">
            <div className="flex flex-col gap-0.5 sm:grid sm:grid-cols-[8rem_minmax(0,1fr)] sm:gap-3">
              <dt className="text-muted-foreground">{trc.hadith.book}</dt>
              <dd dir="auto">
                {trc.hadith.placeValue(konum.kitap_no, konum.kitap_adi) || trc.common.notSet}
              </dd>
            </div>
            <div className="flex flex-col gap-0.5 sm:grid sm:grid-cols-[8rem_minmax(0,1fr)] sm:gap-3">
              <dt className="text-muted-foreground">{trc.hadith.bab}</dt>
              <dd dir="auto">
                {trc.hadith.placeValue(konum.bab_no, konum.bab_adi) || trc.common.notSet}
              </dd>
            </div>
          </dl>
        ) : (
          <p className="text-sm text-muted-foreground">{trc.hadith.placeNone}</p>
        )}
      </div>

      <div className="flex flex-col gap-1">
        <h4 className="text-xs font-medium">{trc.hadith.numbers}</h4>
        {hadis.numaralar.length === 0 ? (
          <p className="text-sm text-muted-foreground">{trc.hadith.numbersNone}</p>
        ) : (
          <Table scrollLabel={trc.common.scrollArea(trc.hadith.numbersCaption)}>
            <TableCaption>{trc.hadith.numbersCaption}</TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead>{trc.hadith.colSystem}</TableHead>
                <TableHead>{trc.hadith.colNumber}</TableHead>
                <TableHead>{trc.hadith.colRelation}</TableHead>
                <TableHead>{trc.hadith.colOrd}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {hadis.numaralar.map((entry) => (
                <TableRow key={`${entry.sistem}|${entry.numara}|${entry.ord}`}>
                  <TableCell className="font-mono">{entry.sistem}</TableCell>
                  {/* The number is shown as written (it may be fractional or carry letters). */}
                  <TableCell dir="ltr" className="font-mono">
                    {entry.numara}
                  </TableCell>
                  <TableCell>{labelOf(trc.hadith.relation, entry.iliski)}</TableCell>
                  <TableCell>{formatNumber(entry.ord)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>

      <div className="flex flex-col gap-1">
        <h4 className="text-xs font-medium">
          {kind === 'arabic' ? trc.hadith.arabicOfTranslation : trc.hadith.translationsOfArabic}
        </h4>
        {hadis.karsiliklar.length === 0 ? (
          <p className="text-sm text-muted-foreground" data-testid="hadith-no-counterpart">
            {kind === 'arabic' ? trc.hadith.noArabic : trc.hadith.noTranslation}
          </p>
        ) : (
          <ul className="flex flex-col gap-1" aria-label={trc.hadith.counterparts}>
            {hadis.karsiliklar.map((target) => (
              <li key={target}>
                <Link
                  to={{ search: `?${withParams(params, { birim: target }).toString()}` }}
                  className="min-h-6 font-mono text-sm break-all underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  {target}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
