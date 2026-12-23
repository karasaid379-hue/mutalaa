// Placeholder screens (A21.3): the routes exist, their content comes in later phases.
import { useRouter } from 'expo-router';

import { PlaceholderScreen } from '@/lib/ui';

/** Closes a modal; an app opened on the modal itself has nothing to go back to. */
function useClose() {
  const router = useRouter();
  return () => (router.canGoBack() ? router.back() : router.replace('/oku'));
}

export function NotebookScreen() {
  return <PlaceholderScreen testID="ekran-defterim" />;
}

export function CollectionScreen() {
  return <PlaceholderScreen testID="ekran-koleksiyon" />;
}

export function KhatmScreen() {
  return <PlaceholderScreen testID="ekran-hatim" />;
}

export function NewKhatmScreen() {
  const close = useClose();
  return <PlaceholderScreen testID="ekran-hatim-yeni" onClose={close} />;
}

export function NoteEditorScreen() {
  const close = useClose();
  return <PlaceholderScreen testID="ekran-not" onClose={close} />;
}
