import { memo } from 'react';
import { View, type TextInput } from 'react-native';

import { DiaryImageBlockView } from '@/components/diary/DiaryImageBlock';
import { DiaryParagraph } from '@/components/diary/DiaryParagraph';
import type { DiaryBlock, DiaryParagraphBlock, DiaryTextStyle } from '@/types/diary';
import { cachedHandler } from '@/utils/cachedHandler';

export const diaryBlockActions = {
  focus: (_id: string) => {},
  changeSpans: (_id: string, _spans: DiaryParagraphBlock['spans']) => {},
  selection: (_id: string, _start: number, _end: number) => {},
  selectImage: (_id: string) => {},
  deleteImage: (_id: string) => {},
  moveImage: (_id: string, _translationY: number) => {},
  resizeImage: (_id: string, _widthRatio: number) => {},
  drag: (_active: boolean) => {},
  layout: (_id: string, _y: number, _height: number) => {},
  inputRef: (_id: string, _ref: TextInput | null) => {},
};

const paragraphHandlers = new Map<
  string,
  {
    onFocus: () => void;
    onChangeSpans: (spans: DiaryParagraphBlock['spans']) => void;
    onSelectionChange: (start: number, end: number) => void;
    inputRef: (ref: TextInput | null) => void;
  }
>();

function paragraphHandlersFor(id: string) {
  return cachedHandler(paragraphHandlers, id, () => ({
    onFocus: () => diaryBlockActions.focus(id),
    onChangeSpans: (spans) => diaryBlockActions.changeSpans(id, spans),
    onSelectionChange: (start, end) => diaryBlockActions.selection(id, start, end),
    inputRef: (ref) => diaryBlockActions.inputRef(id, ref),
  }));
}

const imageHandlers = new Map<
  string,
  {
    onSelect: () => void;
    onDelete: () => void;
    onMoveEnd: (translationY: number) => void;
    onResize: (widthRatio: number) => void;
  }
>();

function imageHandlersFor(id: string) {
  return cachedHandler(imageHandlers, id, () => ({
    onSelect: () => diaryBlockActions.selectImage(id),
    onDelete: () => diaryBlockActions.deleteImage(id),
    onMoveEnd: (translationY) => diaryBlockActions.moveImage(id, translationY),
    onResize: (widthRatio) => diaryBlockActions.resizeImage(id, widthRatio),
  }));
}

export function clearDiaryBlockHandlers(): void {
  paragraphHandlers.clear();
  imageHandlers.clear();
}

export const DiaryBlockRow = memo(function DiaryBlockRow({
  block,
  typingStyle,
  editable,
  selected,
  workWidth,
  workHeight,
  surfaceColor,
  listMarker = null,
}: {
  block: DiaryBlock;
  typingStyle: DiaryTextStyle;
  editable: boolean;
  selected: boolean;
  workWidth: number;
  workHeight: number;
  surfaceColor: string;
  listMarker?: string | null;
}) {
  if (block.type === 'paragraph') {
    const handlers = paragraphHandlersFor(block.id);
    return (
      <View
        onLayout={(event) => {
          diaryBlockActions.layout(block.id, event.nativeEvent.layout.y, event.nativeEvent.layout.height);
        }}
      >
        <DiaryParagraph
          block={block}
          typingStyle={typingStyle}
          editable={editable}
          surfaceColor={surfaceColor}
          listMarker={listMarker}
          inputRef={handlers.inputRef}
          onFocus={handlers.onFocus}
          onChangeSpans={handlers.onChangeSpans}
          onSelectionChange={handlers.onSelectionChange}
        />
      </View>
    );
  }

  const handlers = imageHandlersFor(block.id);
  return (
    <View
      onLayout={(event) => {
        diaryBlockActions.layout(block.id, event.nativeEvent.layout.y, event.nativeEvent.layout.height);
      }}
    >
      <DiaryImageBlockView
        block={block}
        selected={selected}
        workWidth={workWidth}
        workHeight={workHeight}
        onSelect={handlers.onSelect}
        onDelete={handlers.onDelete}
        onMoveEnd={handlers.onMoveEnd}
        onResize={handlers.onResize}
        onDragActiveChange={diaryBlockActions.drag}
      />
    </View>
  );
});
