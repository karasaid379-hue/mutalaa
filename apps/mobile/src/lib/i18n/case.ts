// Turkish letter case with an explicit dotted/dotless I mapping (A21.6). The result never depends on the locale of
// the device: toLowerCase and toUpperCase are locale independent, and the four I letters are mapped before them.

/** Lower case in Turkish: İ -> i, I -> ı. A decomposed İ (I + U+0307) becomes a plain i. */
export function trLower(text: string): string {
  return text
    .replace(/I\u0307/g, 'i')
    .replace(/İ/g, 'i')
    .replace(/I/g, 'ı')
    .toLowerCase();
}

/** Upper case in Turkish: i -> İ, ı -> I. */
export function trUpper(text: string): string {
  return text.replace(/i/g, 'İ').replace(/ı/g, 'I').toUpperCase();
}
