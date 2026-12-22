import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type GestureResponderEvent,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { layout, useAppTheme } from '@/theme';
import { typography } from '@/theme/typography';

export type ContextMenuAnchor = { x: number; y: number };

export type ContextMenuPress = (event: GestureResponderEvent) => void;

export interface ContextMenuItem {
  id: string;
  label: string;
  selected?: boolean;
  fontFamily?: string;
  /** Значок отдельно от подписи: жирный шрифт выбранного пункта его не наклоняет. */
  mark?: string;
}

const SCREEN_MARGIN = 12;
const ITEM_STRIDE = 46;
const AUTO_DISMISS_MS = 2000;

export function contextMenuAnchor(event: GestureResponderEvent): ContextMenuAnchor {
  return { x: event.nativeEvent.pageX, y: event.nativeEvent.pageY };
}

export function ContextMenuTrigger({
  onPress,
  style,
  label,
  hitSlop,
  children,
}: {
  onPress?: ContextMenuPress;
  style?: StyleProp<ViewStyle>;
  label?: string;
  hitSlop?: PressableProps['hitSlop'];
  children: ReactNode;
}) {
  if (!onPress) {
    return <View style={style}>{children}</View>;
  }

  return (
    <Pressable
      style={style}
      onPress={onPress}
      hitSlop={hitSlop}
      accessibilityRole="button"
      accessibilityLabel={label}
      android_ripple={{ color: 'transparent' }}
    >
      {children}
    </Pressable>
  );
}

export function ContextMenu({
  visible,
  anchor,
  items,
  onSelect,
  onClose,
  scrollable = false,
}: {
  visible: boolean;
  anchor: ContextMenuAnchor | null;
  items: ContextMenuItem[];
  onSelect: (id: string) => void;
  onClose: () => void;
  scrollable?: boolean;
}) {
  const theme = useAppTheme();
  const { width: screenW, height: screenH } = useWindowDimensions();
  const [menuSize, setMenuSize] = useState({ width: 0, height: 0 });
  const listRef = useRef<ScrollView>(null);
  const dismissTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const maxHeight = Math.min(420, Math.round(screenH * 0.55));

  const clearDismiss = () => {
    if (dismissTimer.current != null) {
      clearTimeout(dismissTimer.current);
      dismissTimer.current = null;
    }
  };

  const scheduleDismiss = () => {
    clearDismiss();
    dismissTimer.current = setTimeout(() => {
      dismissTimer.current = null;
      onCloseRef.current();
    }, AUTO_DISMISS_MS);
  };

  const itemsKey = items.map((item) => `${item.id}:${item.selected ? 1 : 0}`).join('|');

  useEffect(() => {
    if (!visible) {
      clearDismiss();
      return;
    }
    scheduleDismiss();
    return clearDismiss;
  }, [anchor, itemsKey, visible]);

  useEffect(() => {
    if (!visible || !scrollable) {
      return;
    }
    const selectedIndex = items.findIndex((item) => item.selected);
    if (selectedIndex <= 0) {
      return;
    }
    const frame = requestAnimationFrame(() => {
      listRef.current?.scrollTo({
        y: Math.max(0, selectedIndex * ITEM_STRIDE - ITEM_STRIDE),
        animated: false,
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [items, scrollable, visible]);

  if (!visible || !anchor) {
    return null;
  }

  const estimatedHeight = Math.min(
    scrollable ? maxHeight : items.length * ITEM_STRIDE + 2,
    maxHeight,
  );
  const menuWidth = menuSize.width || 220;
  const menuHeight = menuSize.height || estimatedHeight;
  let left = anchor.x;
  let top = anchor.y + 8;
  if (menuWidth > 0) {
    left = anchor.x - menuWidth / 2;
    left = Math.min(
      Math.max(SCREEN_MARGIN, left),
      Math.max(SCREEN_MARGIN, screenW - menuWidth - SCREEN_MARGIN),
    );
  }
  if (menuHeight > 0) {
    const below = anchor.y + 8;
    const above = anchor.y - menuHeight - 8;
    if (below + menuHeight <= screenH - SCREEN_MARGIN) {
      top = below;
    } else if (above >= SCREEN_MARGIN) {
      top = above;
    } else {
      top = Math.max(SCREEN_MARGIN, screenH - menuHeight - SCREEN_MARGIN);
    }
  }

  const rows = items.map((item, index) => {
    const isLast = index === items.length - 1;
    return (
      <Pressable
        key={item.id}
        onPress={() => onSelect(item.id)}
        onPressIn={clearDismiss}
        onPressOut={scheduleDismiss}
        style={[
          styles.item,
          !isLast && {
            borderBottomWidth: StyleSheet.hairlineWidth,
            borderBottomColor: theme.overlay.border,
          },
          item.selected && { backgroundColor: theme.overlay.muted },
        ]}
        accessibilityRole="button"
        accessibilityState={{ selected: Boolean(item.selected) }}
        accessibilityLabel={item.mark ? `${item.mark} ${item.label}` : item.label}
      >
        <View style={styles.itemRow}>
          {item.mark ? (
            <Text
              style={[
                styles.itemText,
                { color: item.selected ? theme.text.accent : theme.text.primary },
              ]}
            >
              {item.mark}
            </Text>
          ) : null}
          <Text
            style={[
              styles.itemText,
              styles.itemLabel,
              { color: item.selected ? theme.text.accent : theme.text.primary },
              item.fontFamily ? { fontFamily: item.fontFamily } : item.selected && styles.itemTextSelected,
            ]}
            numberOfLines={3}
          >
            {item.label}
          </Text>
        </View>
      </Pressable>
    );
  });

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
      presentationStyle="overFullScreen"
    >
      <View style={styles.root}>
        <Pressable
          style={styles.backdrop}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Закрыть меню"
        />
        <View
          style={[
            styles.shadow,
            {
              top,
              left,
              maxWidth: screenW - SCREEN_MARGIN * 2,
            },
            scrollable && { maxHeight },
          ]}
          onTouchStart={clearDismiss}
          onTouchEnd={scheduleDismiss}
          onTouchCancel={scheduleDismiss}
          onLayout={(event) => {
            const { width, height } = event.nativeEvent.layout;
            setMenuSize((prev) => {
              if (Math.abs(prev.width - width) < 1 && Math.abs(prev.height - height) < 1) {
                return prev;
              }
              return { width, height };
            });
          }}
        >
          <View
            style={[
              styles.menu,
              {
                backgroundColor: theme.background.mid,
                borderColor: theme.overlay.border,
              },
              scrollable && { maxHeight },
            ]}
          >
            {scrollable ? (
              <ScrollView
                ref={listRef}
                style={{ maxHeight }}
                bounces={false}
                nestedScrollEnabled
                showsVerticalScrollIndicator
                persistentScrollbar
                keyboardShouldPersistTaps="handled"
                onScrollBeginDrag={clearDismiss}
                onScrollEndDrag={scheduleDismiss}
                onMomentumScrollBegin={clearDismiss}
                onMomentumScrollEnd={scheduleDismiss}
              >
                {rows}
              </ScrollView>
            ) : (
              rows
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  shadow: {
    position: 'absolute',
    minWidth: 188,
    borderRadius: layout.cardBorderRadius,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 16,
    elevation: 12,
  },
  menu: {
    borderRadius: layout.cardBorderRadius,
    borderWidth: 1,
    overflow: 'hidden',
  },
  item: {
    paddingVertical: 13,
    paddingHorizontal: 16,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  itemLabel: {
    flexShrink: 1,
  },
  itemText: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 16,
    lineHeight: 20,
  },
  itemTextSelected: {
    fontFamily: typography.fontFamily.sansBold,
  },
});
