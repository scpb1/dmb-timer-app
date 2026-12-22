import { useId } from 'react';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import type { ColorTokens } from '@/theme/tokens';

type FadeEdge = 'top' | 'bottom';

interface ScreenContentFadeGradientProps {
  edge: FadeEdge;
  colors: ColorTokens;
}

export function ScreenContentFadeGradient({ edge, colors }: ScreenContentFadeGradientProps) {
  const gradientId = useId().replace(/:/g, '');
  const sheenId = `${gradientId}Sheen`;
  const { background } = colors;
  const showSheen =
    background.sheen.startOpacity > 0 ||
    background.sheen.midOpacity > 0 ||
    background.sheen.endOpacity > 0;
  const isTop = edge === 'top';
  const edgeColor = isTop ? background.start : background.end;
  const sheenColor = isTop ? background.sheen.start : background.sheen.end;
  const sheenOpacity = isTop ? background.sheen.startOpacity : background.sheen.endOpacity;

  return (
    <Svg width="100%" height="100%" preserveAspectRatio="none">
      <Defs>
        <LinearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          {isTop ? (
            <>
              <Stop offset="0%" stopColor={edgeColor} stopOpacity={1} />
              <Stop offset="52%" stopColor={background.mid} stopOpacity={0.52} />
              <Stop offset="100%" stopColor={edgeColor} stopOpacity={0} />
            </>
          ) : (
            <>
              <Stop offset="0%" stopColor={edgeColor} stopOpacity={0} />
              <Stop offset="48%" stopColor={background.mid} stopOpacity={0.52} />
              <Stop offset="100%" stopColor={edgeColor} stopOpacity={1} />
            </>
          )}
        </LinearGradient>
        {showSheen ? (
          <LinearGradient id={sheenId} x1="0" y1="0" x2="0" y2="1">
            {isTop ? (
              <>
                <Stop offset="0%" stopColor={sheenColor} stopOpacity={sheenOpacity} />
                <Stop offset="100%" stopColor={sheenColor} stopOpacity={0} />
              </>
            ) : (
              <>
                <Stop offset="0%" stopColor={sheenColor} stopOpacity={0} />
                <Stop offset="100%" stopColor={sheenColor} stopOpacity={sheenOpacity} />
              </>
            )}
          </LinearGradient>
        ) : null}
      </Defs>
      <Rect width="100%" height="100%" fill={`url(#${gradientId})`} />
      {showSheen ? <Rect width="100%" height="100%" fill={`url(#${sheenId})`} /> : null}
    </Svg>
  );
}