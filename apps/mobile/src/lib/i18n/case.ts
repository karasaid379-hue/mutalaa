// Turkish letter case with an explicit dotted/dotless I mapping (A21.6). The result never depends on the locale of
// the device: toLowerCase and toUpperCase are locale independent, and the four I letters are mapped before them.

/** An i or I followed by combining marks: decomposed text such as I + U+0302 for Î. */
const I_WITH_MARKS = /[Ii][\u0300-\u036f]+/g;

/**
 * Composes these sequences only, so that the mapping below does not take the I of a decomposed Î or Í for a plain
 * I. The rest of the text keeps its code points: Arabic text must not be normalised (K-26).
 */
function composeI(text: string): string {
  return text.replace(I_WITH_MARKS, (sequence) => sequence.normalize('NFC'));
}

/** Lower case in Turkish: İ -> i, I -> ı. A dot written on an i (U+0307) is dropped: the letter has one. */
export function trLower(text: string): string {
  return composeI(text)
    .replace(/i\u0307/g, 'i')
    .replace(/İ/g, 'i')
    .replace(/I/g, 'ı')
    .toLowerCase();
}

/** Upper case in Turkish: i -> İ, ı -> I. An i with a written dot above becomes one İ, not an İ with two dots. */
export function trUpper(text: string): string {
  return composeI(text)
    .replace(/i\u0307/g, 'İ')
    .replace(/i/g, 'İ')
    .replace(/ı/g, 'I')
    .toUpperCase();
}
