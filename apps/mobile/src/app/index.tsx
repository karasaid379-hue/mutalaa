// The app starts at "/", which is the reader (Mobil ekranlar 1).
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback } from 'react';

/**
 * The tabs stand below this route already (`anchor` of the root layout), and the reader in them. A Redirect would
 * replace this route with a second set of tabs: two readers, each with its drawn pages.
 */
export default function Route() {
  const router = useRouter();
  useFocusEffect(useCallback(() => router.dismissTo('/oku'), [router]));
  return null;
}
