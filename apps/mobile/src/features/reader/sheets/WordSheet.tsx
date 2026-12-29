// The word card and the panel inside the sheet of the reader (K-58 item 5): the reader hands in what `crossref` must
// not import: the names of the surahs, the box of Quran text, the copying and the jumps.
import { format, tryParse } from '@mutalaa/anchors';

import { useDatabases } from '@/db/DbGate';
import { showsPanel, StudySheet, type JumpTarget } from '@/features/crossref';
import { useSettings } from '@/features/settings';
import { captureError } from '@/lib/telemetry';

import { surahShort, type Surahs } from '../components/page-label';
import { ReaderBreadcrumb } from '../components/ChipSlot';
import { useShownMeal } from '../hooks/useMeals';
import { useSurahs } from '../hooks/useQuranIndex';
import { useReader } from '../hooks/useReader';
import { wordPlace } from '../link/word-place';
import { QuranText } from '../mushaf-c/QuranText';
import { copyWord } from '../selection/content';

const NO_SURAHS: Surahs = new Map();
/** Only the last row that was pressed is gone to, also while an earlier one is still being looked up. */
let pressed = 0;

export function WordSheet({ onClose }: { onClose: () => void }) {
  const study = useReader((state) => state.study);
  const surahs = useSurahs().data ?? NO_SURAHS;
  const { sql } = useDatabases().content;
  const { meal } = useShownMeal();
  const form = useSettings((state) => state.readingLayout);
  if (study === null) return null;

  // A row of the panel is a jump with a way back. Targets of other texts come with their readers (A31).
  const jumpTo = async ({ anchor, reason }: JumpTarget) => {
    const ref = tryParse(anchor)?.anchor;
    if (ref?.t !== 'q' && ref?.t !== 'meal') return;
    const { sure, ayet } = ref;
    // Taken before the sheet closes, which forgets it.
    const panel = study;
    const mine = ++pressed;
    onClose();
    let word = null;
    if (ref.t === 'q' && ref.ilk !== undefined) {
      try {
        word = await wordPlace(sql, format({ anchor: { t: 'q', sure, ayet, ilk: ref.ilk } }));
      } catch (error) {
        // Without the place of the word the ayah is opened at its start.
        captureError(error, { errorKind: 'baglanti' });
      }
    }
    if (mine !== pressed) return;
    useReader.setState({
      jump: {
        kind: 'atlama',
        anchor: format({ anchor: { t: 'q', sure, ayet } }),
        view: ref.t === 'meal' ? 'meal' : 'mushaf-c',
        ...word,
        reason,
        panel,
      },
    });
  };

  return (
    <>
      {showsPanel(study) ? <ReaderBreadcrumb onBack={onClose} /> : null}
      <StudySheet
        study={study}
        surahName={(sure) => surahShort(sure, surahs)}
        arabic={QuranText}
        meal={meal ?? null}
        mealInPlace={form === 'mushaf'}
        onStudy={(next) => useReader.setState({ study: next })}
        onCopy={(anchor) => copyWord(sql, anchor, surahs)}
        onJump={(target) => void jumpTo(target)}
      />
    </>
  );
}
