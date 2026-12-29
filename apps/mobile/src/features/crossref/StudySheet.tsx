// What the one sheet of the reader holds for a word or a selection (K-58 item 5): the card at the small height, the
// panel at the large one. It does not import the reader: the names of the surahs, the box of Quran text, the copying
// and the jumps are handed in.
import { router } from 'expo-router';

import type { ArabicBox } from './arabic';
import { useWordPack } from './data';
import type { SurahName } from './labels';
import { LinkPanel } from './LinkPanel';
import {
  showsPanel,
  withoutStep,
  withStep,
  type JumpTarget,
  type PanelQuery,
  type Study,
} from './types';
import { WordCard } from './WordCard';

export interface StudySheetProps {
  study: Study;
  surahName: SurahName;
  arabic: ArabicBox;
  /** The translation that the reader shows. */
  meal: string | null;
  /** No meal is on the screen (the mushaf form). */
  mealInPlace: boolean;
  onStudy: (study: Study) => void;
  onCopy: (anchor: string) => Promise<void>;
  onJump: (target: JumpTarget) => void;
}

export function StudySheet({
  study,
  surahName,
  arabic,
  meal,
  mealInPlace,
  onStudy,
  onCopy,
  onJump,
}: StudySheetProps) {
  const pack = useWordPack();
  const query = study.stack.at(-1)!;

  // The first query of a card is the word itself: asking for it again only grows the sheet. The time of the developer
  // log starts at this press.
  const explore = (next: PanelQuery) => {
    const asked =
      next.kind === 'word'
        ? { ...study, stack: study.stack.slice(0, 1), expanded: true }
        : withStep(study, next);
    onStudy({ ...asked, openedAt: performance.now() });
  };

  if (!showsPanel(study)) {
    return (
      <WordCard
        key={study.word}
        anchor={study.word!}
        pack={pack}
        surahName={surahName}
        arabic={arabic}
        openedAt={study.openedAt}
        onExplore={explore}
        onTafsir={(sure, ayet) =>
          router.push({
            pathname: '/oku/tefsir/[sure]/[ayet]',
            params: { sure: String(sure), ayet: String(ayet) },
          })
        }
        onCopy={onCopy}
      />
    );
  }
  return (
    <LinkPanel
      key={JSON.stringify(query)}
      query={query}
      pack={pack}
      meal={meal}
      mealInPlace={mealInPlace}
      surahName={surahName}
      arabic={arabic}
      openedAt={study.openedAt}
      onBack={study.stack.length > 1 ? () => onStudy(withoutStep(study)) : undefined}
      // The steps of the panel stay for the next "Bu kelime nerede geçiyor?".
      onCard={study.word === null ? undefined : () => onStudy({ ...study, expanded: false })}
      onJump={onJump}
      onGetPack={() => router.navigate('/ayarlar/depolama')}
    />
  );
}
