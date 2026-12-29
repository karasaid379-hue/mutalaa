// Every path that no other route takes: the deep link of an anchor (K-58 item 10), or a page that is not there.
import { useLocalSearchParams } from 'expo-router';

import { NotFoundScreen } from '@/features/errors';
import { DeepLinkScreen, isAnchorPath } from '@/features/reader';

export default function Route() {
  const { capa } = useLocalSearchParams<{ capa: string[] }>();
  return isAnchorPath([capa].flat()) ? <DeepLinkScreen /> : <NotFoundScreen />;
}
