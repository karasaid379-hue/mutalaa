// The horizontal pager of the reader (A24.4). The list does not scroll by itself: one pan gesture moves it, so that a
// finger movement belongs to one axis and one swipe turns one page at most (the choice made at İ-33). The gesture
// decides on the UI thread, before the scroll view inside a page sees the movement. Buttons turn it by its handle.
//
// With a screen reader there is no list, only the open page: on Android a horizontal scroll view that does not scroll
// by itself passes no hover event to its children (ReactHorizontalScrollView.dispatchGenericMotionEvent, React Native
// 0.88), so that TalkBack found nothing of a page under the finger.
import { useImperativeHandle, useState, type ReactElement, type Ref } from 'react';
import {
  View,
  type FlatList,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { GestureDetector, GestureStateManager, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  scrollTo,
  useAnimatedRef,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { useScreenReader } from '@/lib/screen-reader';

import { axisOf, dragOffset, targetIndex } from './turn';

export interface PagerHandle {
  /** Goes to an item without a finger. It slides unless motion is reduced, and `onSettle` is called as for a swipe. */
  turnTo: (index: number) => void;
}

export interface PagerProps<T> {
  ref?: Ref<PagerHandle>;
  testID: string;
  data: readonly T[];
  /** Width of one item, which is the width of the pager. The pager is made again when it changes: give it as `key`. */
  width: number;
  initialIndex: number;
  reduceMotion: boolean;
  keyExtractor: (item: T) => string;
  renderItem: (item: T) => ReactElement;
  onScroll?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  /** Called once per swipe or turn with the item the pager comes to rest on. */
  onSettle: (index: number) => void;
  /** A finger took the pager, or let it go. */
  onDrag?: (held: boolean) => void;
  /**
   * Given by pages that take fingers themselves (Mushaf A): while it is true, and with a second finger, the pager lets
   * go of the touch.
   */
  locked?: SharedValue<boolean>;
}

export function Pager<T>({
  ref,
  testID,
  data,
  width,
  initialIndex,
  reduceMotion,
  keyExtractor,
  renderItem,
  onScroll,
  onSettle,
  onDrag,
  locked,
}: PagerProps<T>) {
  const count = data.length;
  const list = useAnimatedRef<FlatList<T>>();
  /** The item the pager rests on or is going to. */
  const rest = useSharedValue(initialIndex);
  /** Where the finger went down, and whether its axis is decided. */
  const touch = useSharedValue({ x: 0, y: 0, decided: false });
  const listed = !useScreenReader();
  /** The item that was last come to rest on: the one that is drawn without a list. */
  const [shown, setShown] = useState(initialIndex);

  const settle = (index: number) => {
    setShown(index);
    // No list says where it is: say it for it, as it would have before the turn is taken.
    if (!listed) {
      onScroll?.({
        nativeEvent: { contentOffset: { x: index * width, y: 0 } },
      } as NativeSyntheticEvent<NativeScrollEvent>);
    }
    onSettle(index);
  };

  useImperativeHandle(ref, () => ({
    turnTo: (index) => {
      const target = Math.min(count - 1, Math.max(0, index));
      rest.set(target);
      list.current?.scrollToOffset({ offset: target * width, animated: !reduceMotion });
      settle(target);
    },
  }));

  const pan = usePanGesture({
    testID: `${testID}-surukleme`,
    manualActivation: true,
    onTouchesDown: (event) => {
      'worklet';
      const first = event.allTouches[0];
      if (event.numberOfTouches !== 1 || first === undefined) return;
      touch.value = { x: first.absoluteX, y: first.absoluteY, decided: false };
      // A finger on a page that is still sliding lands it, so that the other axis cannot move at the same time.
      if (listed) scrollTo(list, rest.value * width, 0, false);
    },
    onTouchesMove: (event) => {
      'worklet';
      const first = event.allTouches[0];
      const start = touch.value;
      if (start.decided || first === undefined) return;
      if (locked !== undefined && (locked.value || event.numberOfTouches > 1)) {
        touch.value = { ...start, decided: true };
        GestureStateManager.fail(event.handlerTag);
        return;
      }
      const axis = axisOf(first.absoluteX - start.x, first.absoluteY - start.y);
      if (axis === null) return;
      touch.value = { ...start, decided: true };
      if (axis === 'yatay') GestureStateManager.activate(event.handlerTag);
      else GestureStateManager.fail(event.handlerTag);
    },
    onActivate: () => {
      'worklet';
      if (onDrag !== undefined) scheduleOnRN(onDrag, true);
    },
    onUpdate: (event) => {
      'worklet';
      const from = rest.value;
      const start = from * width;
      if (!listed) return;
      scrollTo(
        list,
        dragOffset({ start, translation: event.translationX, from, width, count }),
        0,
        false,
      );
    },
    onDeactivate: (event) => {
      'worklet';
      const from = rest.value;
      const start = from * width;
      const offset = dragOffset({ start, translation: event.translationX, from, width, count });
      const target = event.canceled
        ? from
        : targetIndex({ from, position: offset / width, velocity: event.velocityX, count });
      rest.set(target);
      if (listed) scrollTo(list, target * width, 0, !reduceMotion);
      scheduleOnRN(settle, target);
      if (onDrag !== undefined) scheduleOnRN(onDrag, false);
    },
  });

  return (
    <GestureDetector gesture={pan}>
      <View collapsable={false} style={{ flex: 1 }}>
        {listed ? (
          <Animated.FlatList
            ref={list}
            testID={testID}
            data={data}
            horizontal
            scrollEnabled={false}
            initialScrollIndex={shown}
            getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
            windowSize={3}
            initialNumToRender={1}
            removeClippedSubviews={false}
            keyExtractor={keyExtractor}
            scrollEventThrottle={16}
            onScroll={onScroll}
            renderItem={({ item }) => renderItem(item)}
          />
        ) : (
          <View key={keyExtractor(data[shown] as T)} testID={testID} style={{ flex: 1, width }}>
            {renderItem(data[shown] as T)}
          </View>
        )}
      </View>
    </GestureDetector>
  );
}
