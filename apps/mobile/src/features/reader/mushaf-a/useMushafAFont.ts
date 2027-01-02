// The font of Mushaf A for the whole reader (K-59; A26 "Yazı tipi yükleme"). It belongs to the reader and not to a page,
// so a page that is turned meanwhile changes nothing. No page is drawn before the font is there, and never with another
// one.
import { useEffect, useState } from 'react';

import { isMushafAFontLoaded, loadMushafAFont, MUSHAF_A_FAMILY } from '@/lib/mushaf-a-font';
import { captureError } from '@/lib/telemetry';

export type MushafAFont =
  | { readonly state: 'yukleniyor' }
  | { readonly state: 'hazir'; readonly family: string }
  /** The reader takes the flowing text. Choosing the lines again asks for the font again. */
  | { readonly state: 'hata' };

const LOADING: MushafAFont = { state: 'yukleniyor' };

export function useMushafAFont(wanted: boolean): MushafAFont {
  const [font, setFont] = useState<MushafAFont>(() =>
    wanted && isMushafAFontLoaded() ? { state: 'hazir', family: MUSHAF_A_FAMILY } : LOADING,
  );
  if (!wanted && font.state === 'hata') setFont(LOADING);
  const waits = wanted && font.state === 'yukleniyor';
  useEffect(() => {
    if (!waits) return;
    let active = true;
    loadMushafAFont().then(
      (family) => {
        if (active) setFont({ state: 'hazir', family });
      },
      (error: unknown) => {
        captureError(error, { errorKind: 'mushaf_a_yazi_tipi' });
        if (active) setFont({ state: 'hata' });
      },
    );
    return () => {
      active = false;
    };
  }, [waits]);
  return font;
}
