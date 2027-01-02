// The text of a word as Mushaf A draws it (K-59). The canonical text does not change (K-26): copy, search, anchors,
// offsets and the screen reader always use unit.text. The font of Mushaf A was made for another encoding, so three
// rules apply to the drawing alone:
//   1. a pause or sakta sign (U+06D6–U+06DC) is joined to its word without a space; the prostration sign (U+06E9)
//      keeps its space;
//   2. a tanween before the small meem (iqlab) is drawn as a single vowel sign, as in the printed mushaf;
//   3. the words of WORDS are drawn with the code points that the font expects.
// Rules 2 and 3 make a closed list, shared/test-vectors/mushaf-a/cizim.jsonl; the pipeline has the same rules in
// mutalaa_pipeline/mushaf_a/cizim.py.

const BEFORE_PAUSE = / (?=[\u06D6-\u06DC])/g;
const IQLAB = /[\u064B-\u064D](?=[\u06E2\u06ED])/g;
const SINGLE_VOWEL: Readonly<Record<string, string>> = {
  '\u064B': '\u064E',
  '\u064C': '\u064F',
  '\u064D': '\u0650',
};

/** Word anchor -> [canonical part, drawn part]. The reasons are in the pipeline module. */
const WORDS: ReadonlyMap<string, readonly [string, string]> = new Map([
  ['q:2:72:4', ['\u0670\u0654', '\u0670\u034F\u0654']],
  ['q:2:125:11', ['\u064B', '\u08F0']],
  ['q:11:65:11', ['\u064D', '\u08F2']],
  ['q:36:58:4', ['\u064D', '\u08F2']],
  ['q:11:41:6', ['\u06EA', '\u065C']],
  ['q:12:11:6', ['\u06EB', '\u06EC']],
  ['q:17:7:12', ['\u0640\u06E5', '\u034F\u08F3']],
  ['q:43:58:2', ['\u0640\u0670', '\u0670']],
  ['q:69:28:4', ['\u0652\u06DC', '\u0652\u034F\u06DC']],
  ['q:75:27:2', ['\u0652\u06DC', '\u0652\u034F\u06DC']],
  ['q:83:14:2', ['\u0652\u06DC', '\u0652\u034F\u06DC']],
]);

/** `text`: the slice of unit.text from the word to the next one, without the space before the next word. */
export function drawnWord(anchor: string, text: string): string {
  let drawn = text.replace(BEFORE_PAUSE, '');
  const special = WORDS.get(anchor);
  if (special !== undefined) {
    const parts = drawn.split(special[0]);
    if (parts.length !== 2) throw new RangeError(`Cizim tablosu metinle uyusmuyor: ${anchor}`);
    drawn = parts.join(special[1]);
  }
  return drawn.replace(IQLAB, (sign) => SINGLE_VOWEL[sign] ?? sign);
}
