// What a screen reader may reach while a dialog, a list or a popover is open. They are drawn by a portal next to
// the navigator, not in a native window, so Android would let TalkBack go on to the screen behind them, or from
// an upper layer to the one under it. (iOS draws them in a full window overlay, which is modal by itself.)
import { useEffect, useId, type ReactNode } from 'react';
import { View, type ViewProps } from 'react-native';
import { create } from 'zustand';

/** The open layers, the topmost last. */
const useLayers = create<{ stack: readonly string[] }>(() => ({ stack: [] }));

type Access = NonNullable<ViewProps['importantForAccessibility']>;

/**
 * Put inside the content of a portal that covers the screen; it counts as long as it is drawn. `children` gets the
 * `importantForAccessibility` of what the content holds: hidden while a later layer covers it.
 */
export function ModalLayer({ children }: { children: (access: Access) => ReactNode }) {
  const id = useId();
  useEffect(() => {
    useLayers.setState(({ stack }) => ({ stack: [...stack, id] }));
    return () => useLayers.setState(({ stack }) => ({ stack: stack.filter((one) => one !== id) }));
  }, [id]);
  const covered = useLayers(({ stack }) => {
    const at = stack.indexOf(id);
    return at >= 0 && at < stack.length - 1;
  });
  return children(covered ? 'no-hide-descendants' : 'auto');
}

/** Wraps the navigator: hidden from screen readers while a modal layer is open. */
export function BehindModals({ children }: { children: ReactNode }) {
  const covered = useLayers(({ stack }) => stack.length > 0);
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
