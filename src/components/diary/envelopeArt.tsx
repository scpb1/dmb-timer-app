import { useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, ClipPath, Defs, G, Path, Rect } from 'react-native-svg';

import { hexToRgb, rgbToHex } from '@/utils/color';

/** Объект письма в анимации запечатывания: бумага, конверт, обводка. */
export const LETTER_OBJECT = {
  sheet: '#FAFAFA',
  envelope: '#F5F5F5',
  interior: '#E2E2E2',
  stroke: '#333333',
  strokeWidth: 1.2,
} as const;

export const OPEN_ENVELOPE_VIEWBOX = { width: 320, height: 258 } as const;
/** Как в DraftEnvelopeArt: язычок 0…99, тело с y=97. */
export const ENVELOPE_FLAP_VB_H = 99;
export const ENVELOPE_BODY_VB_H = 160;
export const ENVELOPE_BODY_Y = 97;

const SPLIT_STAR_PATH =
  'M 12.000 2.000 L 14.361 9.265 L 22.000 9.265 L 15.820 13.756 L 18.180 21.021 L 12.000 16.531 L 5.820 21.021 L 8.180 13.756 L 2.000 9.265 L 9.639 9.265 Z M 10.820 10.890 L 7.000 10.890 L 10.090 13.135 L 8.910 16.768 L 12.000 14.523 L 15.090 16.768 L 13.910 13.135 L 17.000 10.890 L 13.180 10.890 L 12.000 7.257 Z';

const CLOSED_FLAP_PATH =
  'M1 1 L1 18 C1 36 18 39 34 47 L144 92 Q160 99 176 92 L286 47 C302 39 319 36 319 18 L319 1 Z';

export interface EnvelopeArtColors {
  fill: string;
  interior: string;
  paper: string;
  paperStroke: string;
  stroke: string;
  ink: string;
  seal: string;
}

function parseRgba(color: string): { r: number; g: number; b: number; a: number } | null {
  const hex = hexToRgb(color);
  if (hex) {
    return { ...hex, a: 1 };
  }

  const match = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/.exec(color);
  if (!match) {
    return null;
  }

  return {
    r: Number(match[1]),
    g: Number(match[2]),
    b: Number(match[3]),
    a: match[4] === undefined ? 1 : Number(match[4]),
  };
}

/** Полупрозрачный overlay.fill превращает в непрозрачный цвет на фоне экрана. */
export function opaqueOn(foreground: string, background: string): string {
  const fg = parseRgba(foreground);
  if (!fg) {
    return foreground;
  }
  if (fg.a >= 1) {
    return rgbToHex(fg.r, fg.g, fg.b);
  }

  const bg = parseRgba(background);
  if (!bg) {
    return foreground;
  }

  const alpha = fg.a;
  return rgbToHex(
    fg.r * alpha + bg.r * (1 - alpha),
    fg.g * alpha + bg.g * (1 - alpha),
    fg.b * alpha + bg.b * (1 - alpha),
  );
}

export function darken(color: string, amount: number): string {
  const rgb = parseRgba(color);
  if (!rgb) {
    return color;
  }

  const factor = 1 - amount;
  return rgbToHex(rgb.r * factor, rgb.g * factor, rgb.b * factor);
}

export function mix(from: string, to: string, amount: number): string {
  const start = parseRgba(from);
  const end = parseRgba(to);
  if (!start || !end) {
    return from;
  }

  const t = Math.min(1, Math.max(0, amount));
  return rgbToHex(
    start.r + (end.r - start.r) * t,
    start.g + (end.g - start.g) * t,
    start.b + (end.b - start.b) * t,
  );
}

export function isLightColor(color: string): boolean {
  const rgb = parseRgba(color);
  if (!rgb) {
    return true;
  }

  return (0.2126 * rgb.r + 0.7152 * rgb.g + 0.0722 * rgb.b) / 255 > 0.45;
}

export function SealedEnvelopeArt({ fill, stroke, ink, seal }: EnvelopeArtColors) {
  const uid = useId().replace(/:/g, '');
  const topClip = `split-star-top-${uid}`;
  const bottomClip = `split-star-bottom-${uid}`;

  return (
    <Svg width="100%" height="100%" viewBox="0 0 320 160" preserveAspectRatio="none" style={StyleSheet.absoluteFill}>
      <Defs>
        <ClipPath id={topClip}>
          <Rect width="24" height="10.88" />
        </ClipPath>
        <ClipPath id={bottomClip}>
          <Rect y="12.65" width="24" height="11.35" />
        </ClipPath>
      </Defs>
      <Rect x="1" y="1" width="318" height="158" fill={fill} stroke={stroke} strokeWidth="1.2" />
      <Path d="M1 1 L160 88 L1 159 Z" fill={fill} stroke={stroke} strokeWidth="1.2" strokeLinejoin="round" />
      <Path d="M319 1 L160 88 L319 159 Z" fill={fill} stroke={stroke} strokeWidth="1.2" strokeLinejoin="round" />
      <Path
        d="M1 159 L126 78 Q160 62 194 78 L319 159 Z"
        fill={fill}
        stroke={stroke}
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <Path d={CLOSED_FLAP_PATH} fill={fill} stroke={stroke} strokeWidth="1.2" strokeLinejoin="round" />
      <G transform="translate(160, 94) scale(1.2)">
        <WaxSealGroup fill={seal} ink={ink} topClip={topClip} bottomClip={bottomClip} />
      </G>
    </Svg>
  );
}

export function DraftEnvelopeArt({ fill, interior, paper, paperStroke, stroke }: EnvelopeArtColors) {
  return (
    <Svg width="100%" height="100%" viewBox="0 0 320 258" preserveAspectRatio="none" style={StyleSheet.absoluteFill}>
      <OpenEnvelopeBg fill={fill} interior={interior} stroke={stroke} />
      <G transform="translate(0, 97)">
        <Rect x="24" y="-44" width="272" height="140" fill={paper} stroke={paperStroke} strokeWidth="1.2" />
        <OpenEnvelopeFront fill={fill} stroke={stroke} />
      </G>
    </Svg>
  );
}

/** Задняя стенка и открытый вверх язычок — слой под письмом. */
export function OpenEnvelopeBg({
  interior,
  stroke,
}: {
  fill?: string;
  interior: string;
  stroke: string;
}) {
  return (
    <G>
      <G transform="translate(0, 99) scale(1, -1)">
        <Path
          d={CLOSED_FLAP_PATH}
          fill={interior}
          stroke={stroke}
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
      </G>
      <G transform="translate(0, 97)">
        <Rect x="1" y="1" width="318" height="158" fill={interior} stroke={stroke} strokeWidth="1.2" />
      </G>
    </G>
  );
}

/** Передние клапаны открытого конверта — слой над письмом. */
export function OpenEnvelopeFront({ fill, stroke }: { fill: string; stroke: string }) {
  return (
    <G>
      <Path d="M1 1 L160 88 L1 159 Z" fill={fill} stroke={stroke} strokeWidth="1.2" strokeLinejoin="round" />
      <Path d="M319 1 L160 88 L319 159 Z" fill={fill} stroke={stroke} strokeWidth="1.2" strokeLinejoin="round" />
      <Path
        d="M1 159 L126 78 Q160 62 194 78 L319 159 Z"
        fill={fill}
        stroke={stroke}
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </G>
  );
}

/** Язычок: open — остриё вверх (открытый конверт), иначе остриё вниз (закрытый). */
export function EnvelopeFlapSvg({
  fill,
  stroke,
  open,
}: {
  fill: string;
  stroke: string;
  open: boolean;
}) {
  return (
    <Svg
      width="100%"
      height="100%"
      viewBox={`0 0 ${OPEN_ENVELOPE_VIEWBOX.width} ${ENVELOPE_FLAP_VB_H}`}
      preserveAspectRatio="none"
    >
      {open ? (
        <G transform={`translate(0, ${ENVELOPE_FLAP_VB_H}) scale(1, -1)`}>
          <Path d={CLOSED_FLAP_PATH} fill={fill} stroke={stroke} strokeWidth="1.2" strokeLinejoin="round" />
        </G>
      ) : (
        <Path d={CLOSED_FLAP_PATH} fill={fill} stroke={stroke} strokeWidth="1.2" strokeLinejoin="round" />
      )}
    </Svg>
  );
}

export function OpenEnvelopeBackLayer({
  interior,
  stroke,
}: {
  interior: string;
  stroke: string;
}) {
  return (
    <Svg width="100%" height="100%" viewBox="0 0 320 160" preserveAspectRatio="none">
      <Rect x="1" y="1" width="318" height="158" fill={interior} stroke={stroke} strokeWidth="1.2" />
    </Svg>
  );
}

export function OpenEnvelopeFrontLayer({ fill, stroke }: { fill: string; stroke: string }) {
  return (
    <Svg width="100%" height="100%" viewBox="0 0 320 160" preserveAspectRatio="none">
      <OpenEnvelopeFront fill={fill} stroke={stroke} />
    </Svg>
  );
}

function WaxSealGroup({
  fill,
  ink,
  topClip,
  bottomClip,
}: {
  fill: string;
  ink: string;
  topClip: string;
  bottomClip: string;
}) {
  return (
    <G>
      <Path
        d="M0,-21 C3.5,-21 5.5,-17.5 9,-16.5 C12.5,-15.5 16,-16.5 18,-13.5 C20,-10.5 18.5,-6.5 19.5,-3 C20.5,0.5 22,4 20,7.5 C18,11 14,11.5 11.5,14.5 C9,17.5 6.5,20.5 3,20.5 C-0.5,20.5 -2.5,17.5 -6,17 C-9.5,16.5 -13.5,18 -16,15 C-18.5,12 -17.5,8 -19,4.5 C-20.5,1 -22,-3 -20,-6.5 C-18,-10 -14.5,-11 -12,-14 C-9.5,-17 -6,-21 0,-21 Z"
        fill={fill}
        stroke={ink}
        strokeWidth="1"
        strokeLinejoin="round"
      />
      <Circle cx="0" cy="0" r="14.5" fill="none" stroke={ink} strokeWidth="0.85" />
      <G transform="translate(-11.4, -11.4) scale(0.95)">
        <Path d={SPLIT_STAR_PATH} fill={ink} fillRule="evenodd" clipPath={`url(#${topClip})`} />
        <Path d={SPLIT_STAR_PATH} fill={ink} fillRule="evenodd" clipPath={`url(#${bottomClip})`} />
      </G>
    </G>
  );
}

/** Сургучная печать с разделённой звездой — для штампа в анимации. */
export function WaxSealMark({
  size,
  fill,
  ink,
}: {
  size: number;
  fill: string;
  ink: string;
}) {
  const uid = useId().replace(/:/g, '');
  const topClip = `split-star-mark-top-${uid}`;
  const bottomClip = `split-star-mark-bottom-${uid}`;

  return (
    <View style={{ width: size, height: size }} pointerEvents="none">
      <Svg width="100%" height="100%" viewBox="0 0 48 48">
        <Defs>
          <ClipPath id={topClip}>
            <Rect width="24" height="10.88" />
          </ClipPath>
          <ClipPath id={bottomClip}>
            <Rect y="12.65" width="24" height="11.35" />
          </ClipPath>
        </Defs>
        <G transform="translate(24, 24)">
          <WaxSealGroup fill={fill} ink={ink} topClip={topClip} bottomClip={bottomClip} />
        </G>
      </Svg>
    </View>
  );
}
