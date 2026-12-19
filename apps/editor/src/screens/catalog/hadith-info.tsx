import { tryParse } from '@mutalaa/anchors';
import { useId } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { components } from '@/api/schema';
import { ArabicText } from '@/components/arabic-text';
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
import type { UnitTextLang } from '@/review/rules';
import { FOCUS_UNIT_STATE } from './focus-state';
import { withParams } from './search-params';

type HadithDetail = components['schemas']['HadithDetail'];

/** Which side of the pair the unit is: `h:` is the Arabic hadith, `ht:` its Turkish translation. */
function counterpartKind(anchor: string): 'translations' | 'arabic' {
  return tryParse(anchor)?.anchor.t === 'ht' ? 'arabic' : 'translations';
}

/**
 * A place value: the number ("No 3") and the name, each in its own run. The name is written in the language of the unit
 * text: Arabic is drawn apart with `ArabicText` (right to left, Quran font), Turkish gets `lang="tr"`, otherwise the
 * browser decides (`dir="auto"`). Nothing recorded gives "Belirtilmemiş".
 */
function PlaceValue({
  no,
  name,
  lang,
}: {
  no: number | null;
  name: string | null;
  lang: UnitTextLang;
}) {
  if (no === null && name === null) return trc.common.notSet;
  return (
    <>
      {no === null ? null : <span>{trc.hadith.placeNo(no)}</span>}
      {no !== null && name !== null ? ' · ' : null}
      {name === null ? null : lang === 'ar' ? (
        <ArabicText as="span" text={name} className="text-lg leading-normal" />
      ) : (
        <span lang={lang === 'tr' ? 'tr' : undefined} dir={lang === 'tr' ? 'ltr' : 'auto'}>
          {name}
        </span>
      )}
    </>
  );
}

/**
 * The hadith part of a unit detail (`unit.hadis`, only on `h:` and `ht:` units; K-53): the place (book and bâb), the
 * numbers in the print systems (`hadith_number_map`) and the links between the Arabic hadith and its Turkish
 * translation. A counterpart link opens that unit in the same screen and keeps the list filters; it hands a
 * `focusUnit` state to the detail, which moves focus to its title and announces the change.
 */
export function HadithSection({
  anchor,
  hadis,
  lang,
}: {
  anchor: string;
  hadis: HadithDetail;
  /** Language of the unit text (`unitTextLang`); the place names are written in it. */
  lang: UnitTextLang;
}) {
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
              <dd>
                <PlaceValue no={konum.kitap_no} name={konum.kitap_adi} lang={lang} />
              </dd>
            </div>
            <div className="flex flex-col gap-0.5 sm:grid sm:grid-cols-[8rem_minmax(0,1fr)] sm:gap-3">
              <dt className="text-muted-foreground">{trc.hadith.bab}</dt>
              <dd>
                <PlaceValue no={konum.bab_no} name={konum.bab_adi} lang={lang} />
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
                  state={FOCUS_UNIT_STATE}
                  className="inline-flex min-h-6 items-center font-mono text-sm break-all underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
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
