// The besmele in front of a surah: a part of the first ayah in the canonical text, drawn on its own line and without
// a number (K-57 item 2).
import { QuranText, type QuranTextProps } from './QuranText';

export function Besmele({
  ayah,
  text,
  ...box
}: { ayah: string; text: string } & Pick<QuranTextProps, 'onLayout' | 'onTextLayout'>) {
  return (
    <QuranText center testID={`besmele-${ayah}`} {...box}>
      {text}
    </QuranText>
  );
}
