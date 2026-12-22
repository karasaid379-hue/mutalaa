// What a screen reader may reach while a dialog, a list or a popover is open. They are drawn by a portal next to
// the navigator, not in a native window, so Android would let TalkBack go on to the screen behind them. (iOS draws
// them in a full window overlay, which is modal by itself.)
import { useEffect, type ReactNode } from 'react';
import { View } from 'react-native';
import { create } from 'zustand';

const useLayers = create<{ open: number }>(() => ({ open: 0 }));

/** Put inside the content of a portal that covers the screen; it counts as long as it is drawn. */
export function ModalLayer(): null {
  useEffect(() => {
    useLayers.setState(({ open }) => ({ open: open + 1 }));
    return () => useLayers.setState(({ open }) => ({ open: open - 1 }));
  }, []);
  return null;
}

/** Wraps the navigator: hidden from screen readers while a modal layer is open. */
export function BehindModals({ children }: { children: ReactNode }) {
  const covered = useLayers(({ open }) => open > 0);
  return (
    <View
      testID="pencere-arkasi"
      style={{ flex: 1 }}
      collapsable={false}
      importantForAccessibility={covered ? 'no-hide-descendants' : 'auto'}
    >
      {children}
    </View>
  );
}
