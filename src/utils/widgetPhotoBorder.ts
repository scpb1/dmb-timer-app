import { SaveFormat, manipulateAsync } from 'expo-image-manipulator';
import jpeg from 'jpeg-js';

import { useEffect, useState } from 'react';

import { registerMemoryCacheReset } from '@/services/memoryCaches';

import { logger } from '@/utils/logger';
import {
  pickWidgetPhotoBorderColor,
  WIDGET_PHOTO_BORDER_LIGHT,
} from '@/utils/widgetPhotoBorderPick';
import type { WidgetColor } from '@/utils/widgetStudio';

const SAMPLE_SIDE = 48;
const borderCache = new Map<string, WidgetColor>();

registerMemoryCacheReset(() => {
  borderCache.clear();
});

export { pickWidgetPhotoBorderColor } from '@/utils/widgetPhotoBorderPick';

function decodeBase64(base64: string): Uint8Array {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const clean = base64.replace(/[^A-Za-z0-9+/=]/g, '');
  const padding = clean.endsWith('==') ? 2 : clean.endsWith('=') ? 1 : 0;
  const bytes = new Uint8Array((clean.length * 3) / 4 - padding);
  let offset = 0;
  for (let index = 0; index < clean.length; index += 4) {
    const a = alphabet.indexOf(clean[index] ?? 'A');
    const b = alphabet.indexOf(clean[index + 1] ?? 'A');
    const c = clean[index + 2] === '=' ? 0 : alphabet.indexOf(clean[index + 2] ?? 'A');
    const d = clean[index + 3] === '=' ? 0 : alphabet.indexOf(clean[index + 3] ?? 'A');
    const triple = (a << 18) | (b << 12) | (c << 6) | d;
    if (offset < bytes.length) {
      bytes[offset] = (triple >> 16) & 255;
      offset += 1;
    }
    if (offset < bytes.length) {
      bytes[offset] = (triple >> 8) & 255;
      offset += 1;
    }
    if (offset < bytes.length) {
      bytes[offset] = triple & 255;
      offset += 1;
    }
  }
  return bytes;
}

function sampleEdgeStats(data: Uint8Array, width: number, height: number) {
  const band = Math.max(1, Math.round(Math.min(width, height) * 0.08));
  let count = 0;
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let sumL = 0;
  let sumL2 = 0;

  const add = (x: number, y: number) => {
    const offset = (y * width + x) * 4;
    const r = data[offset] ?? 0;
    const g = data[offset + 1] ?? 0;
    const b = data[offset + 2] ?? 0;
    const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    sumR += r;
    sumG += g;
    sumB += b;
    sumL += luma;
    sumL2 += luma * luma;
    count += 1;
  };

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (x < band || y < band || x >= width - band || y >= height - band) {
        add(x, y);
      }
    }
  }

  if (count === 0) {
    return { r: 128, g: 128, b: 128, variance: 0 };
  }
  const meanL = sumL / count;
  return {
    r: sumR / count,
    g: sumG / count,
    b: sumB / count,
    variance: Math.max(0, sumL2 / count - meanL * meanL),
  };
}

export async function resolveWidgetPhotoBorderColor(
  uri?: string | null,
): Promise<WidgetColor | null> {
  if (!uri) {
    return null;
  }
  const cached = borderCache.get(uri);
  if (cached) {
    return cached;
  }

  try {
    const sample = await manipulateAsync(
      uri,
      [{ resize: { width: SAMPLE_SIDE } }],
      { compress: 0.7, format: SaveFormat.JPEG, base64: true },
    );
    if (!sample.base64) {
      return WIDGET_PHOTO_BORDER_LIGHT;
    }
    const decoded = jpeg.decode(decodeBase64(sample.base64), { useTArray: true });
    const stats = sampleEdgeStats(decoded.data, decoded.width, decoded.height);
    const color = pickWidgetPhotoBorderColor(stats.r, stats.g, stats.b, stats.variance);
    borderCache.set(uri, color);
    return color;
  } catch (error) {
    logger.error('Не удалось подобрать цвет рамки по фото виджета', error);
    return WIDGET_PHOTO_BORDER_LIGHT;
  }
}

export function forgetWidgetPhotoBorderCache(): void {
  borderCache.clear();
}

export function useWidgetPhotoBorderColor(uri?: string | null): WidgetColor | null {
  const [color, setColor] = useState<WidgetColor | null>(null);

  useEffect(() => {
    let alive = true;
    if (!uri) {
      setColor(null);
      return () => {
        alive = false;
      };
    }
    void resolveWidgetPhotoBorderColor(uri).then((next) => {
      if (alive) {
        setColor(next);
      }
    });
    return () => {
      alive = false;
    };
  }, [uri]);

  return color;
}
