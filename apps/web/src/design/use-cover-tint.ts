import { useEffect, useMemo, useState } from 'react';

export interface CoverTintResult {
  accentColor: string;
  radialGradient: string;
}

const DEFAULT_HUE = 155;

/**
 * Computes a calibrated OKLCH ambient cover-art tint with CORS-safe fallback.
 */
export function useCoverTint(imageUrl: null | string | undefined): CoverTintResult {
  const fallbackHue = useMemo(() => (imageUrl ? hashUrlToHue(imageUrl) : DEFAULT_HUE), [imageUrl]);
  const [extracted, setExtracted] = useState<{ hue: number; imageUrl: string } | null>(null);

  useEffect(() => {
    if (!imageUrl || typeof Image === 'undefined' || typeof document === 'undefined') {
      return undefined;
    }

    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';

    img.onload = () => {
      if (cancelled) return;
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 8;
        canvas.height = 8;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.drawImage(img, 0, 0, 8, 8);
        const { data } = ctx.getImageData(0, 0, 8, 8);

        let rSum = 0;
        let gSum = 0;
        let bSum = 0;
        let count = 0;

        for (let i = 0; i < data.length; i += 4) {
          const alpha = data[i + 3];
          if (alpha < 128) continue;
          rSum += data[i];
          gSum += data[i + 1];
          bSum += data[i + 2];
          count += 1;
        }

        if (count > 0 && !cancelled) {
          setExtracted({
            hue: rgbToHue(rSum / count, gSum / count, bSum / count),
            imageUrl
          });
        }
      } catch {
        // Ignore CORS canvas tainting; deterministic fallback remains active
      }
    };

    img.onerror = () => {
      // Keep deterministic fallback hue
    };

    img.src = imageUrl;

    return () => {
      cancelled = true;
    };
  }, [imageUrl]);

  return useMemo(() => {
    const activeHue = extracted && extracted.imageUrl === imageUrl ? extracted.hue : fallbackHue;
    const chroma = imageUrl ? 0.14 : 0.15;
    return buildTint(activeHue, chroma);
  }, [extracted, fallbackHue, imageUrl]);
}

function buildTint(hue: number, chroma = 0.14): CoverTintResult {
  const accentColor = `oklch(0.72 ${chroma} ${hue})`;
  const radialGradient = `radial-gradient(ellipse 80% 100% at 15% 0%, oklch(0.68 ${chroma} ${hue} / 0.22), transparent 70%)`;
  return { accentColor, radialGradient };
}

function hashUrlToHue(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) >>> 0;
  }
  return hash % 360;
}

function rgbToHue(r: number, g: number, b: number): number {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;

  if (delta < 0.05) return DEFAULT_HUE;

  let hue: number;
  if (max === rn) {
    hue = ((gn - bn) / delta) % 6;
  } else if (max === gn) {
    hue = (bn - rn) / delta + 2;
  } else {
    hue = (rn - gn) / delta + 4;
  }

  const degrees = Math.round(hue * 60);
  return degrees < 0 ? degrees + 360 : degrees;
}
