import { useCallback, useRef } from 'react';
import type {
  FlatListProps,
  LayoutChangeEvent,
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollViewProps,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';

import { isScrollAtPageBottom, setScreenBottomFadeHidden } from '@/utils/screenBottomFade';
import { isScrollAtPageTop, setScreenTopFadeHidden } from '@/utils/screenTopFade';

function chain<T>(
  first?: (event: T) => void,
  second?: (event: T) => void,
): ((event: T) => void) | undefined {
  if (!first && !second) {
    return undefined;
  }
  return (event) => {
    first?.(event);
    second?.(event);
  };
}

function useScreenEdgeFadePublisher(trackTopFade: boolean) {
  const layoutHeightRef = useRef(0);
  const contentHeightRef = useRef(0);
  const offsetRef = useRef(0);

  const publish = useCallback(() => {
    const viewportHeight = layoutHeightRef.current;
    const contentHeight = contentHeightRef.current;
    const offsetY = offsetRef.current;
    const atBottom = isScrollAtPageBottom(contentHeight, viewportHeight, offsetY);
    setScreenBottomFadeHidden(atBottom);
    if (trackTopFade) {
      const atTop = isScrollAtPageTop(offsetY) || contentHeight <= viewportHeight + 1;
      setScreenTopFadeHidden(atTop);
    }
  }, [trackTopFade]);

  const onLayout = useCallback(
    (event: LayoutChangeEvent) => {
      layoutHeightRef.current = event.nativeEvent.layout.height;
      publish();
    },
    [publish],
  );

  const onContentSizeChange = useCallback(
    (_width: number, height: number) => {
      contentHeightRef.current = height;
      publish();
    },
    [publish],
  );

  const onScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      offsetRef.current = event.nativeEvent.contentOffset.y;
      publish();
    },
    [publish],
  );

  return { onLayout, onContentSizeChange, onScroll, publish };
}

interface UseScreenBottomFadeScrollOptions {
  /** Верхний градиент под вкладками (события, дневник). */
  trackTopFade?: boolean;
}

/** Подключает главный ScrollView / FlatList таб-экрана к градиентам по краю контента. */
export function useScreenBottomFadeScroll(options: UseScreenBottomFadeScrollOptions = {}) {
  const trackTopFade = options.trackTopFade === true;
  const { onLayout, onContentSizeChange, onScroll, publish } = useScreenEdgeFadePublisher(trackTopFade);

  useFocusEffect(
    useCallback(() => {
      publish();
      return undefined;
    }, [publish]),
  );

  const bindScrollView = useCallback(
    (props: ScrollViewProps = {}): ScrollViewProps => ({
      ...props,
      scrollEventThrottle: props.scrollEventThrottle ?? 16,
      onLayout: chain(props.onLayout, onLayout),
      onContentSizeChange: chain(props.onContentSizeChange, onContentSizeChange),
      onScroll: chain(props.onScroll, onScroll),
    }),
    [onContentSizeChange, onLayout, onScroll],
  );

  const bindFlatList = useCallback(
    <ItemT,>(props: FlatListProps<ItemT> = {}): FlatListProps<ItemT> => ({
      ...props,
      scrollEventThrottle: props.scrollEventThrottle ?? 16,
      onLayout: chain(props.onLayout, onLayout),
      onContentSizeChange: chain(props.onContentSizeChange, onContentSizeChange),
      onScroll: chain(props.onScroll, onScroll),
    }),
    [onContentSizeChange, onLayout, onScroll],
  );

  return { bindScrollView, bindFlatList };
}

/** Экраны без прокрутки — градиент у низа не нужен. */
export function useScreenBottomFadePageAtRest() {
  useFocusEffect(
    useCallback(() => {
      setScreenBottomFadeHidden(true);
      return undefined;
    }, []),
  );
}