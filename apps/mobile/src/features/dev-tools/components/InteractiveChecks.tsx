// The checks that need something on the screen: an animation, a drag and a styled view.
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { t } from '@/lib/i18n';
import { Button } from '@/lib/ui';

import { checkStyledSize, type CheckResult } from '../native-checks';
import { CheckRow } from './CheckRow';

const DONE: CheckResult = { status: 'tamam' };

/** Moves a box; the row turns to done when the animation reports its end. */
export function AnimationCheck() {
  const offset = useSharedValue(0);
  const [result, setResult] = useState<CheckResult>();
  const [end, setEnd] = useState(80);

  useEffect(() => {
    offset.value = withTiming(end, { duration: 600 }, (finished) => {
      'worklet';
      if (finished) scheduleOnRN(setResult, DONE);
    });
  }, [end, offset]);

  const style = useAnimatedStyle(() => ({ transform: [{ translateX: offset.value }] }));

  return (
    <View>
      <CheckRow id="reanimated" label={t('gelistirici.modul.reanimated')} result={result} />
      <Animated.View style={style}>
        <View className="h-[24px] w-[24px] border-2" />
      </Animated.View>
      <Button
        testID="animasyon-oynat"
        label={t('gelistirici.animasyonOynat')}
        onPress={() => setEnd((value) => (value === 0 ? 80 : 0))}
      />
    </View>
  );
}

/** The row turns to done after one drag of the box. */
export function DragCheck() {
  const [result, setResult] = useState<CheckResult>();
  const offsetX = useSharedValue(0);
  const pan = usePanGesture({
    testID: 'surukleme',
    // The callbacks run on the JavaScript thread: they set React state.
    runOnJS: true,
    onUpdate: (event) => {
      offsetX.value = event.translationX;
    },
    onDeactivate: () => {
      offsetX.value = withTiming(0);
      setResult(DONE);
    },
  });
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: offsetX.value }] }));

  return (
    <View>
      <CheckRow id="gesture" label={t('gelistirici.modul.gesture')} result={result} />
      <GestureDetector gesture={pan}>
        <Animated.View style={style}>
          <View
            testID="surukleme-kutusu"
            accessible
            accessibilityLabel={t('gelistirici.surukle')}
            className="h-[64px] w-[160px] items-center justify-center border-2"
          >
            <Text className="text-base">{t('gelistirici.surukle')}</Text>
          </View>
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

/** Measures a view whose size comes from class names only. */
export function StyleCheck() {
  const [result, setResult] = useState<CheckResult>();
  return (
    <View>
      <CheckRow id="nativewind" label={t('gelistirici.modul.nativewind')} result={result} />
      <View
        testID="nativewind-kutusu"
        className="h-[40px] w-[40px] border-2"
        onLayout={(event) => {
          const { width, height } = event.nativeEvent.layout;
          setResult(checkStyledSize(width, height, 40));
        }}
      />
    </View>
  );
}
