// Arabic words inside a Turkish sentence (a root, a lemma): their own font and, for VoiceOver, their own language.
import type { ReactNode } from 'react';
import { Text } from 'react-native';

import { textStyle } from './typography';

/** Arabic letters and marks, with the spaces between the letters of a root. */
const RUN = /[\u0600-\u06FF](?:[\u0600-\u06FF ]*[\u0600-\u06FF])?/g;

/** `text` with its Arabic runs as spans of their own; the text itself where there is none. */
export function withArabic(text: string): ReactNode {
  const parts: ReactNode[] = [];
  let done = 0;
  for (const match of text.matchAll(RUN)) {
    if (match.index > done) parts.push(text.slice(done, match.index));
    parts.push(
      <Text
        key={match.index}
        accessibilityLanguage="ar"
        style={{ fontFamily: textStyle('okuma-ar-metin-ici').fontFamily }}
      >
        {match[0]}
      </Text>,
    );
    done = match.index + match[0].length;
  }
  if (done === 0) return text;
  if (done < text.length) parts.push(text.slice(done));
  return parts;
}
