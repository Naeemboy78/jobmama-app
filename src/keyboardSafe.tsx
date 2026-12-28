import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Dimensions,
  Keyboard,
  Platform,
  ScrollView,
  TextInput,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewProps,
} from 'react-native';

/**
 * Tracks live soft-keyboard height on Android & iOS so both main screens
 * and React Native <Modal> dialogs never hide focused TextInputs behind the keyboard.
 */
export function useKeyboardHeight(): number {
  const [kbHeight, setKbHeight] = useState(0);

  useEffect(() => {
    const showEvt = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvt = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvt, (e) => {
      setKbHeight(Math.max(0, e.endCoordinates?.height || 0));
    });
    const hideSub = Keyboard.addListener(hideEvt, () => {
      setKbHeight(0);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  return kbHeight;
}

/**
 * Drop-in ScrollView that automatically expands bottom space when the keyboard opens
 * AND scrolls any focused TextInput comfortably above the keyboard (even inside Modals).
 */
export function KeyboardSafeScroll({
  children,
  contentContainerStyle,
  extraOffset = 88,
  onScroll,
  ...rest
}: ScrollViewProps & { extraOffset?: number }) {
  const kbHeight = useKeyboardHeight();
  const scrollRef = useRef<ScrollView | null>(null);
  const scrollYRef = useRef(0);

  const ensureFocusedInputVisible = useCallback(
    (activeKbHeight: number) => {
      if (activeKbHeight <= 0) return;
      const focused: any =
        typeof (TextInput.State as any)?.currentlyFocusedInput === 'function'
          ? (TextInput.State as any).currentlyFocusedInput()
          : null;
      if (!focused || typeof focused.measureInWindow !== 'function') return;

      focused.measureInWindow((_x: number, y: number, _w: number, h: number) => {
        if (typeof y !== 'number' || typeof h !== 'number') return;
        const winH = Dimensions.get('window').height;
        const keyboardTop = winH - activeKbHeight;
        const desiredBottom = keyboardTop - 28;
        const inputBottom = y + h;
        if (inputBottom > desiredBottom) {
          const delta = inputBottom - desiredBottom + 24;
          scrollRef.current?.scrollTo({
            y: Math.max(0, scrollYRef.current + delta),
            animated: true,
          });
        }
      });
    },
    []
  );

  useEffect(() => {
    if (kbHeight <= 0) return;
    const t = setTimeout(() => ensureFocusedInputVisible(kbHeight), 90);
    return () => clearTimeout(t);
  }, [kbHeight, ensureFocusedInputVisible]);

  const handleScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    scrollYRef.current = e.nativeEvent.contentOffset.y;
    onScroll?.(e);
  };

  return (
    <ScrollView
      ref={scrollRef}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      onScroll={handleScroll}
      scrollEventThrottle={16}
      onTouchEnd={() => {
        if (kbHeight > 0) {
          setTimeout(() => ensureFocusedInputVisible(kbHeight), 110);
        }
      }}
      contentContainerStyle={[
        contentContainerStyle,
        kbHeight > 0 ? { paddingBottom: kbHeight + extraOffset } : null,
      ]}
      {...rest}
    >
      {children}
    </ScrollView>
  );
}
