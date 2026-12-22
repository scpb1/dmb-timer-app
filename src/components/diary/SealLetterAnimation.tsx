import { useEffect, useRef } from 'react';
import { Platform, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import Animated, {
  Easing,
  Extrapolation,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import {
  EnvelopeFlapSvg,
  LETTER_OBJECT,
  OpenEnvelopeBackLayer,
  OpenEnvelopeFrontLayer,
  ENVELOPE_BODY_VB_H,
  ENVELOPE_BODY_Y,
  ENVELOPE_FLAP_VB_H,
  OPEN_ENVELOPE_VIEWBOX,
  WaxSealMark,
  darken,
} from '@/components/diary/envelopeArt';
import type { DiaryBlock } from '@/types/diary';
import { flattenSpans, paragraphListMarker, toRnTextStyle } from '@/utils/diaryContent';

export interface SealPaperFrame {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface SealLetterAnimationProps {
  visible: boolean;
  paperFrame: SealPaperFrame | null;
  blocks: DiaryBlock[];
  onComplete: () => void;
}

/** Длительности этапов, миллисекунды. Можно править. */
export const CHROME_FADE_MS = 900;
const PAPER_SCALE_MS = 900;
const PAPER_FOLD_MS = 900;
const ENVELOPE_IN_MS = 900;
const FLAP_CLOSE_MS =920;
const SEAL_STAMP_MS = 980;
const SCENE_FADE_MS = 900;

const DELAY_SCALE = CHROME_FADE_MS;
const DELAY_FOLD = DELAY_SCALE + PAPER_SCALE_MS;
const DELAY_INSERT = DELAY_FOLD + PAPER_FOLD_MS;
const DELAY_FLAP = DELAY_INSERT + ENVELOPE_IN_MS;
const DELAY_SEAL = DELAY_FLAP + FLAP_CLOSE_MS;
const DELAY_FADE = DELAY_SEAL + SEAL_STAMP_MS;

/** Отступ сложенного листа от тела конверта, с каждой стороны. */
const FOLDED_INSET = 0.05;

const SEAL_SPRING = { damping: 11, stiffness: 240, mass: 0.48 } as const;

function LetterSnapshot({ blocks, width }: { blocks: DiaryBlock[]; width: number }) {
  const contentWidth = Math.max(0, width - 44);

  return (
    <View style={styles.snapshot} pointerEvents="none">
      {blocks.map((block, index) => {
        if (block.type === 'paragraph') {
          const spans = Array.isArray(block.spans) ? block.spans : [];
          const text = flattenSpans(spans);
          if (!text.trim()) {
            return <View key={block.id} style={styles.emptyLine} />;
          }
          const marker = paragraphListMarker(blocks, index);
          return (
            <Text key={block.id} style={styles.paragraph}>
              {marker ? `${marker} ` : ''}
              {spans.map((span) => (
                <Text key={span.id} style={toRnTextStyle(span.style)}>
                  {span.text}
                </Text>
              ))}
            </Text>
          );
        }

        const imageWidth = Math.max(24, contentWidth * block.widthRatio);
        const imageHeight = imageWidth / Math.max(0.1, block.aspectRatio);
        return (
          <Image
            key={block.id}
            source={{ uri: block.uri }}
            style={{ width: imageWidth, height: imageHeight, alignSelf: 'center', marginVertical: 8 }}
            contentFit="cover"
          />
        );
      })}
    </View>
  );
}

/** Последовательное запечатывание письма: лист → конверт → сургуч → уход с экрана. */
export function SealLetterAnimation({
  visible,
  paperFrame,
  blocks,
  onComplete,
}: SealLetterAnimationProps) {
  const window = useWindowDimensions();
  const paperMove = useSharedValue(0);
  const fold = useSharedValue(0);
  const insert = useSharedValue(0);
  const flap = useSharedValue(0);
  const sealScale = useSharedValue(1.8);
  const sealOpacity = useSharedValue(0);
  const scene = useSharedValue(1);
  const cancelled = useSharedValue(0);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const emitComplete = useRef(() => {
    onCompleteRef.current();
  }).current;

  const paperW = paperFrame?.width ?? Math.min(window.width - 24, 800);
  const paperH = paperFrame?.height ?? window.height * 0.62;
  const frameX = paperFrame?.x ?? (window.width - paperW) / 2;
  const frameY = paperFrame?.y ?? window.height * 0.16;
  const toCenterX = window.width / 2 - (frameX + paperW / 2);
  const toCenterY = window.height / 2 - (frameY + paperH / 2);

  const envelopeWidth = Math.min(window.width - 24, window.width * 0.92);
  const envelopeBodyH = envelopeWidth * (ENVELOPE_BODY_VB_H / OPEN_ENVELOPE_VIEWBOX.width);
  const envelopeFlapH = envelopeWidth * (ENVELOPE_FLAP_VB_H / OPEN_ENVELOPE_VIEWBOX.width);
  const envelopeLeft = (window.width - envelopeWidth) / 2;
  const envelopeBodyTop = window.height * 0.52 - envelopeBodyH / 2;
  const envelopeFlapTop = envelopeBodyTop - envelopeWidth * (ENVELOPE_BODY_Y / OPEN_ENVELOPE_VIEWBOX.width);
  const sealSize = Math.round(envelopeWidth * 0.2);
  const sealLeft = envelopeLeft + envelopeWidth / 2 - sealSize / 2;
  const sealTop = envelopeBodyTop + envelopeBodyH * (94 / 160) - sealSize / 2;

  const foldedW = envelopeWidth * (1 - FOLDED_INSET * 2);
  const foldedH = envelopeBodyH * (1 - FOLDED_INSET * 2);
  const targetScaleX = foldedW / Math.max(1, paperW);
  const targetScaleY = (foldedH * 2) / Math.max(1, paperH);
  const insertTx = (envelopeLeft + envelopeWidth / 2 - window.width / 2) / targetScaleX;
  const insertTy = (envelopeBodyTop + envelopeBodyH / 2 - window.height / 2) / targetScaleY;

  useEffect(() => {
    if (!visible || !paperFrame) {
      return;
    }

    cancelled.value = 0;
    paperMove.value = 0;
    fold.value = 0;
    insert.value = 0;
    flap.value = 0;
    sealScale.value = 1.8;
    sealOpacity.value = 0;
    scene.value = 1;

    paperMove.value = withDelay(
      DELAY_SCALE,
      withTiming(1, { duration: PAPER_SCALE_MS, easing: Easing.inOut(Easing.cubic) }),
    );
    fold.value = withDelay(
      DELAY_FOLD,
      withTiming(1, { duration: PAPER_FOLD_MS, easing: Easing.inOut(Easing.cubic) }),
    );
    insert.value = withDelay(
      DELAY_INSERT,
      withTiming(1, { duration: ENVELOPE_IN_MS, easing: Easing.out(Easing.cubic) }),
    );
    flap.value = withDelay(
      DELAY_FLAP,
      withTiming(1, { duration: FLAP_CLOSE_MS, easing: Easing.inOut(Easing.cubic) }),
    );
    sealOpacity.value = withDelay(
      DELAY_SEAL,
      withTiming(1, { duration: SEAL_STAMP_MS, easing: Easing.out(Easing.cubic) }),
    );
    sealScale.value = withDelay(DELAY_SEAL, withSpring(1, SEAL_SPRING));
    scene.value = withDelay(
      DELAY_FADE,
      withTiming(0, { duration: SCENE_FADE_MS, easing: Easing.in(Easing.cubic) }, (finished) => {
        'worklet';
        if (finished && cancelled.value === 0) {
          runOnJS(emitComplete)();
        }
      }),
    );

    return () => {
      cancelled.value = 1;
    };
  }, [cancelled, flap, fold, insert, paperFrame, paperMove, scene, sealOpacity, sealScale, visible]);

  const sceneStyle = useAnimatedStyle(() => ({
    opacity: scene.value,
    transform: [
      { translateY: interpolate(scene.value, [1, 0], [0, 10]) },
      { scale: interpolate(scene.value, [1, 0], [1, 0.95]) },
    ],
  }));

  const paperOuterStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: interpolate(paperMove.value, [0, 1], [0, toCenterX]) },
      { translateY: interpolate(paperMove.value, [0, 1], [0, toCenterY]) },
      { scaleX: interpolate(paperMove.value, [0, 1], [1, targetScaleX]) },
      { scaleY: interpolate(paperMove.value, [0, 1], [1, targetScaleY]) },
    ],
  }));

  const paperInnerStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: interpolate(fold.value, [0, 1], [0, -paperH / 4]) },
      { translateX: interpolate(insert.value, [0, 1], [0, insertTx]) },
      { translateY: interpolate(insert.value, [0, 1], [0, insertTy]) },
    ],
  }));

  const topFoldStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 1400 },
      { translateY: paperH / 4 },
      { rotateX: `${interpolate(fold.value, [0, 1], [0, -180])}deg` },
      { translateY: -paperH / 4 },
    ],
    zIndex: fold.value < 0.5 ? 4 : 1,
  }));

  const topFrontStyle = useAnimatedStyle(() => ({
    opacity: interpolate(fold.value, [0, 0.48, 0.5, 1], [1, 1, 0, 0]),
  }));

  const topBackStyle = useAnimatedStyle(() => ({
    opacity: interpolate(fold.value, [0, 0.5, 0.52, 1], [0, 0, 1, 1]),
  }));

  const envelopeShiftStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: interpolate(insert.value, [0, 1], [window.height, 0]) }],
  }));

  const openFlapStyle = useAnimatedStyle(() => {
    const insertY = interpolate(insert.value, [0, 1], [window.height, 0]);
    const scaleY = interpolate(flap.value, [0, 0.5], [1, 0], Extrapolation.CLAMP);
    return {
      transform: [
        { translateY: insertY },
        { translateY: envelopeFlapH / 2 },
        { scaleY },
        { translateY: -envelopeFlapH / 2 },
      ],
    };
  });

  const closedFlapStyle = useAnimatedStyle(() => {
    const insertY = interpolate(insert.value, [0, 1], [window.height, 0]);
    const scaleY = interpolate(flap.value, [0.5, 1], [0, 1], Extrapolation.CLAMP);
    return {
      transform: [
        { translateY: insertY },
        { translateY: -envelopeFlapH / 2 },
        { scaleY },
        { translateY: envelopeFlapH / 2 },
      ],
    };
  });

  const sealStyle = useAnimatedStyle(() => ({
    opacity: sealOpacity.value,
    transform: [
      { translateY: interpolate(insert.value, [0, 1], [window.height, 0]) },
      { scale: sealScale.value },
    ],
  }));

  if (!visible || !paperFrame) {
    return null;
  }

  const envelopeFill = LETTER_OBJECT.envelope;
  const envelopeInterior = LETTER_OBJECT.interior;
  const stroke = LETTER_OBJECT.stroke;
  const sealFill = darken(envelopeFill, 0.22);
  const android = Platform.OS === 'android';

  return (
    <View
      style={styles.overlay}
      pointerEvents="auto"
      accessibilityViewIsModal
      importantForAccessibility="yes"
    >
      <Animated.View style={[StyleSheet.absoluteFill, sceneStyle]}>
        <Animated.View
          style={[
            styles.layer,
            envelopeShiftStyle,
            {
              left: envelopeLeft,
              top: envelopeBodyTop,
              width: envelopeWidth,
              height: envelopeBodyH,
              zIndex: 1,
              elevation: android ? 1 : 0,
            },
          ]}
        >
          <OpenEnvelopeBackLayer interior={envelopeInterior} stroke={stroke} />
        </Animated.View>

        <Animated.View
          style={[
            styles.layer,
            openFlapStyle,
            {
              left: envelopeLeft,
              top: envelopeFlapTop,
              width: envelopeWidth,
              height: envelopeFlapH,
              zIndex: 1,
              elevation: android ? 2 : 0,
            },
          ]}
        >
          <EnvelopeFlapSvg fill={envelopeInterior} stroke={stroke} open />
        </Animated.View>

        <Animated.View
          style={[
            styles.paperOuter,
            paperOuterStyle,
            {
              left: frameX,
              top: frameY,
              width: paperW,
              height: paperH,
              zIndex: 2,
              elevation: android ? 4 : 0,
            },
          ]}
        >
          <Animated.View style={[styles.paperInner, paperInnerStyle]}>
            <View
              style={[
                styles.half,
                styles.bottomHalf,
                { height: paperH / 2, borderColor: stroke },
              ]}
            >
              <View style={{ width: paperW, height: paperH, marginTop: -paperH / 2 }}>
                <LetterSnapshot blocks={blocks} width={paperW} />
              </View>
              <View style={styles.foldLine} />
            </View>

            <Animated.View
              style={[
                styles.foldPanel,
                styles.topHalf,
                topFoldStyle,
                { height: paperH / 2 },
              ]}
            >
              <Animated.View
                style={[
                  styles.half,
                  styles.topFace,
                  topFrontStyle,
                  { borderColor: stroke, backfaceVisibility: 'hidden' },
                ]}
              >
                <View style={{ width: paperW, height: paperH }}>
                  <LetterSnapshot blocks={blocks} width={paperW} />
                </View>
              </Animated.View>
              <Animated.View
                style={[
                  styles.topBack,
                  topBackStyle,
                  {
                    backgroundColor: LETTER_OBJECT.sheet,
                    borderColor: stroke,
                    transform: [{ rotateX: '180deg' }],
                    backfaceVisibility: 'hidden',
                  },
                ]}
              />
            </Animated.View>
          </Animated.View>
        </Animated.View>

        <Animated.View
          style={[
            styles.layer,
            envelopeShiftStyle,
            {
              left: envelopeLeft,
              top: envelopeBodyTop,
              width: envelopeWidth,
              height: envelopeBodyH,
              zIndex: 3,
              elevation: android ? 6 : 0,
            },
          ]}
        >
          <OpenEnvelopeFrontLayer fill={envelopeFill} stroke={stroke} />
        </Animated.View>

        <Animated.View
          pointerEvents="none"
          style={[
            styles.layer,
            closedFlapStyle,
            {
              left: envelopeLeft,
              top: envelopeBodyTop,
              width: envelopeWidth,
              height: envelopeFlapH,
              zIndex: 6,
              elevation: android ? 8 : 0,
            },
          ]}
        >
          <EnvelopeFlapSvg fill={envelopeFill} stroke={stroke} open={false} />
        </Animated.View>

        <Animated.View
          pointerEvents="none"
          style={[
            styles.seal,
            sealStyle,
            {
              left: sealLeft,
              top: sealTop,
              width: sealSize,
              height: sealSize,
              zIndex: 7,
              elevation: android ? 10 : 0,
            },
          ]}
        >
          <WaxSealMark size={sealSize} fill={sealFill} ink={stroke} />
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 40,
  },
  layer: {
    position: 'absolute',
  },
  paperOuter: {
    position: 'absolute',
  },
  paperInner: {
    width: '100%',
    height: '100%',
  },
  foldPanel: {
    position: 'absolute',
    left: 0,
    right: 0,
  },
  half: {
    position: 'absolute',
    left: 0,
    right: 0,
    overflow: 'hidden',
    backgroundColor: LETTER_OBJECT.sheet,
    borderWidth: LETTER_OBJECT.strokeWidth,
  },
  topHalf: {
    top: 0,
  },
  topFace: {
    top: 0,
    bottom: 0,
    borderBottomWidth: 0,
  },
  bottomHalf: {
    bottom: 0,
    borderTopWidth: 0,
  },
  topBack: {
    ...StyleSheet.absoluteFillObject,
    borderWidth: LETTER_OBJECT.strokeWidth,
    borderTopWidth: 0,
  },
  foldLine: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: LETTER_OBJECT.strokeWidth,
    backgroundColor: LETTER_OBJECT.stroke,
  },
  snapshot: {
    paddingHorizontal: 22,
    paddingTop: 22,
    paddingBottom: 32,
  },
  paragraph: {
    marginBottom: 4,
  },
  emptyLine: {
    height: 12,
  },
  seal: {
    position: 'absolute',
  },
});
