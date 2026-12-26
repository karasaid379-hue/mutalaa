// One mushaf page of Mod C (A24.3; Tasarım sistemi 6). It only draws: the content comes from usePageContent, and the
// pager and the vertical scrolling of a long page are in ReaderPage (A24.4), which asks for the measures.
import type { PageBlock } from '@mutalaa/reader-core';
import { View, type LayoutChangeEvent, type TextProps } from 'react-native';

import type { PageContent } from '../hooks/usePageContent';
import { AyahFlow, type AyahHighlight } from '../mushaf-c/AyahFlow';
import { Besmele } from '../mushaf-c/Besmele';
import { JuzMarker } from './JuzMarker';
import { useMeasure, type PageMeasure } from './measure';
import type { Surahs } from './page-label';
import { Ready } from './Ready';
import { SecdeMarker } from './SecdeMarker';
import { SurahHeader } from './SurahHeader';

export interface PageViewProps extends AyahHighlight {
  content: PageContent;
}

function measured(key: string, measure: PageMeasure | undefined, parent: string | undefined) {
  if (measure === undefined) return undefined;
  const onTextLayout: NonNullable<TextProps['onTextLayout']> = ({ nativeEvent }) =>
    measure.onLines(
      key,
      nativeEvent.lines.map(({ text, y, height }) => ({ text, y, height })),
    );
  return {
    onLayout: ({ nativeEvent }: LayoutChangeEvent) =>
      measure.onBox(key, nativeEvent.layout.y, nativeEvent.layout.height, parent),
    onTextLayout,
  };
}

/** One block of a page. `parent` is the key of the box it is drawn in, when that is not the pane itself. */
export function Block({
  block,
  surahs,
  parent,
  ...highlight
}: AyahHighlight & {
  block: PageBlock;
  surahs: Surahs;
  parent?: string;
}) {
  const measure = useMeasure();
  switch (block.kind) {
    case 'sure-basi':
      return <SurahHeader sure={block.sure} ayahCount={block.ayahCount} surahs={surahs} />;
    case 'besmele':
      return (
        <Besmele
          ayah={block.text.ayah}
          text={block.text.text}
          {...measured(block.key, measure, parent)}
        />
      );
    case 'cuz':
      return <JuzMarker no={block.no} />;
    case 'akis':
      return (
        <AyahFlow
          testID={block.key}
          parts={block.parts}
          {...highlight}
          {...measured(block.key, measure, parent)}
        />
      );
    case 'secde':
      return <SecdeMarker ayah={block.ayah} />;
  }
}

export function PageView({ content, ...highlight }: PageViewProps) {
  return (
    <Ready content={content} quran>
      {(ready) => (
        // No parent may hide what reaches out of a line box (İ-33).
        <View testID={`sayfa-icerik-${ready.page}`} className="gap-3 overflow-visible px-2 py-3">
          {ready.blocks.map((block) => (
            <Block key={block.key} block={block} surahs={ready.surahs} {...highlight} />
          ))}
        </View>
      )}
    </Ready>
  );
}
