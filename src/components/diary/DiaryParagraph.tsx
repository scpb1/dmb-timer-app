import { memo, useRef } from 'react';
import { Platform, StyleSheet, Text, TextInput, View } from 'react-native';

import { useAppTheme } from '@/theme';
import { typography } from '@/theme/typography';
import type { DiaryParagraphBlock, DiaryTextStyle } from '@/types/diary';
import { applyTextChange, flattenSpans, toRnTextStyle } from '@/utils/diaryContent';

interface DiaryParagraphProps {
  block: DiaryParagraphBlock;
  typingStyle: DiaryTextStyle;
  editable?: boolean;
  surfaceColor: string;
  listMarker?: string | null;
  onChangeSpans: (spans: DiaryParagraphBlock['spans']) => void;
  onSelectionChange: (start: number, end: number) => void;
  onFocus: () => void;
  inputRef?: (ref: TextInput | null) => void;
}

/** Абзац дневника с вложенными стилями внутри TextInput */
export const DiaryParagraph = memo(function DiaryParagraph({
  block,
  typingStyle,
  editable = true,
  surfaceColor,
  listMarker = null,
  onChangeSpans,
  onSelectionChange,
  onFocus,
  inputRef,
}: DiaryParagraphProps) {
  const theme = useAppTheme();
  const spans = Array.isArray(block.spans) ? block.spans : [];
  const text = flattenSpans(spans);
  const lastTextRef = useRef(text);
  const spansRef = useRef(spans);
  lastTextRef.current = text;
  spansRef.current = spans;
  const lead = spans[0]?.style ?? typingStyle;

  return (
    <View style={[styles.wrap, { backgroundColor: surfaceColor }]}>
      {listMarker ? (
        <Text
          style={[
            styles.marker,
            {
              color: lead.color,
              fontSize: lead.fontSize,
              lineHeight: Math.round(lead.fontSize * 1.55),
              fontFamily: typography.fontFamily.sans,
            },
          ]}
        >
          {listMarker}
        </Text>
      ) : null}
      <TextInput
        ref={inputRef}
        multiline
        editable={editable}
        scrollEnabled={false}
        textAlignVertical="top"
        underlineColorAndroid="transparent"
        placeholder={editable ? 'Начните писать...' : ''}
        placeholderTextColor={theme.input.placeholder}
        cursorColor={theme.text.primary}
        selectionColor={theme.overlay.muted}
        onFocus={onFocus}
        onChangeText={(nextText) => {
          const nextSpans = applyTextChange(spansRef.current, lastTextRef.current, nextText, typingStyle);
          spansRef.current = nextSpans;
          lastTextRef.current = nextText;
          onChangeSpans(nextSpans);
        }}
        onSelectionChange={(event) => {
          onSelectionChange(event.nativeEvent.selection.start, event.nativeEvent.selection.end);
        }}
        style={[
          styles.input,
          toRnTextStyle(typingStyle),
          { color: typingStyle.color, backgroundColor: surfaceColor },
        ]}
      >
        {spans.map((span) => (
          <Text key={span.id} style={toRnTextStyle(span.style)}>
            {span.text}
          </Text>
        ))}
      </TextInput>
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: {
    minHeight: 28,
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  marker: {
    minWidth: 22,
    marginRight: 8,
    textAlign: 'right',
    paddingTop: Platform.OS === 'android' ? 1 : 0,
  },
  input: {
    flex: 1,
    minHeight: 28,
    padding: 0,
    margin: 0,
    borderWidth: 0,
    textAlignVertical: 'top',
    ...Platform.select({
      android: { includeFontPadding: false },
      web: { outlineWidth: 0, outlineStyle: 'none' as const },
      default: {},
    }),
  },
});
