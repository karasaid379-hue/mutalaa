// SQL for two synthetic "verses" of a test pack: runs of Arabic letters in alphabet order, no word of the Quran. The
// second one starts with a character outside the BMP, so that a cut by UTF-16 units would show.
const LETTERS = '\u0628\u062a\u062b\u062c\u062d\u062e\u062f\u0630\u0631\u0632\u0633\u0634';
const VERSES = [
  [LETTERS, `\u0671${LETTERS}`, LETTERS, LETTERS, LETTERS],
  ['\u{10e60}', LETTERS, `\u0644\u064e\u0627${LETTERS}`, LETTERS, LETTERS, LETTERS],
] as const;

export function quranRows() {
  const statements = VERSES.flatMap((words, index) => {
    const ayah = index + 1;
    const text = words.join(' ');
    let start = 0;
    return [
      `INSERT INTO unit (anchor, kind, ord, ayah_first, ayah_last, label, text, content_hash)
       VALUES ('q:1:${ayah}', 'ayet', ${100 + ayah}, ${ayah}, ${ayah}, 'Deneme', '${text}', 'deneme')`,
      ...words.map((word, position) => {
        const end = start + [...word].length;
        const row = `INSERT INTO quran_word VALUES
          ('q:1:${ayah}:${position + 1}', ${ayah}, ${position + 1}, '${word}', '', ${start}, ${end})`;
        start = end + 1;
        return row;
      }),
    ];
  });
  // 32 code points from the start of the word reach into the third word.
  const sample = (verse: number, word: number) => ({
    source: `q:1:${verse}:${word}`,
    lineStart: VERSES[verse - 1]!.slice(word - 1, word + 2).join(' '),
    midLine: VERSES[verse - 1]!.slice(word - 2, word).join(' '),
  });
  return { rows: statements.join(';\n'), vasla: sample(1, 2), lamElif: sample(2, 3) };
}
