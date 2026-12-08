/**
 * Client-side Canvas album artwork palette extractor.
 * Generates coherent dark-environment palettes from 1:1 cover images.
 */

const paletteCache = new Map();

function rgbToHsl(r, g, b) {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
    }
    h /= 6;
  }
  return [h, s, l];
}

function hslToRgb(h, s, l) {
  const hue2rgb = (p, q, t) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  let r;
  let g;
  let b;
  if (s === 0) {
    r = g = b = l;
  } else {
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = hue2rgb(p, q, h + 1 / 3);
    g = hue2rgb(p, q, h);
    b = hue2rgb(p, q, h - 1 / 3);
  }
  return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
}

function rgbToHex(r, g, b) {
  const toHex = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function clampHslHex(rgb, { minS = 0.18, maxS = 0.78, minL = 0.28, maxL = 0.62 }) {
  const [h, s, l] = rgbToHsl(rgb[0], rgb[1], rgb[2]);
  const cs = Math.max(minS, Math.min(maxS, s));
  const cl = Math.max(minL, Math.min(maxL, l));
  const [r, g, b] = hslToRgb(h, cs, cl);
  return rgbToHex(r, g, b);
}

function colorDistSq(a, b) {
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  return dr * dr + dg * dg + db * db;
}

/**
 * Extracts palette colors directly from an already-loaded HTMLImageElement.
 * @param {HTMLImageElement} img
 */
export function extractPaletteFromImage(img) {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, size, size);

  const data = ctx.getImageData(0, 0, size, size).data;
  const buckets = new Map();

  // Sample interior region (skipping outer 5px PNG border frames)
  const margin = 5;
  let warmScore = 0;
  let sampleCount = 0;

  for (let y = margin; y < size - margin; y++) {
    for (let x = margin; x < size - margin; x++) {
      const idx = (y * size + x) * 4;
      if (data[idx + 3] < 128) continue;

      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const [, s, l] = rgbToHsl(r, g, b);

      warmScore += (r - b) / 255;
      sampleCount++;

      // Ignore near-pure black/white neutrals for main chromatic buckets
      if (l < 0.08 || l > 0.92) continue;

      const qr = r >> 4;
      const qg = g >> 4;
      const qb = b >> 4;
      const key = (qr << 8) | (qg << 4) | qb;
      const weight = 1 + s * 3.2;

      const existing = buckets.get(key);
      if (existing) {
        existing.weight += weight;
        existing.r += r * weight;
        existing.g += g * weight;
        existing.b += b * weight;
        existing.totalWeight += weight;
        existing.maxS = Math.max(existing.maxS, s);
      } else {
        buckets.set(key, {
          weight,
          totalWeight: weight,
          r: r * weight,
          g: g * weight,
          b: b * weight,
          maxS: s,
        });
      }
    }
  }

  const sorted = Array.from(buckets.values())
    .map((b) => ({
      rgb: [b.r / b.totalWeight, b.g / b.totalWeight, b.b / b.totalWeight],
      weight: b.weight,
      maxS: b.maxS,
    }))
    .sort((a, b) => b.weight - a.weight);

  const fallback = [195, 118, 142];
  const domRgb = sorted[0]?.rgb || fallback;

  // Pick a secondary color distinct from dominant
  let secRgb = sorted[1]?.rgb || domRgb;
  for (let i = 1; i < sorted.length; i++) {
    if (colorDistSq(domRgb, sorted[i].rgb) > 2600) {
      secRgb = sorted[i].rgb;
      break;
    }
  }

  // Pick highest-chroma bucket as accent
  let accRgb = domRgb;
  let bestChroma = -1;
  for (let i = 0; i < Math.min(sorted.length, 16); i++) {
    const [, s, l] = rgbToHsl(sorted[i].rgb[0], sorted[i].rgb[1], sorted[i].rgb[2]);
    const score = s * (1 - Math.abs(l - 0.55));
    if (score > bestChroma) {
      bestChroma = score;
      accRgb = sorted[i].rgb;
    }
  }

  const [domH, domS] = rgbToHsl(domRgb[0], domRgb[1], domRgb[2]);
  const [accH, accS] = rgbToHsl(accRgb[0], accRgb[1], accRgb[2]);

  const darkBgRgb = hslToRgb(domH, Math.min(0.45, domS * 0.75), 0.036);
  const highlightRgb = hslToRgb(accH, Math.min(0.75, Math.max(0.28, accS * 0.85)), 0.82);

  const avgWarm = sampleCount > 0 ? warmScore / sampleCount : 0;
  const temperature = avgWarm > 0.04 ? 'warm' : avgWarm < -0.04 ? 'cool' : 'neutral';

  return {
    dominant: clampHslHex(domRgb, { minS: 0.24, maxS: 0.76, minL: 0.34, maxL: 0.58 }),
    secondary: clampHslHex(secRgb, { minS: 0.18, maxS: 0.65, minL: 0.20, maxL: 0.42 }),
    accent: clampHslHex(accRgb, { minS: 0.36, maxS: 0.88, minL: 0.48, maxL: 0.72 }),
    darkBg: rgbToHex(darkBgRgb[0], darkBgRgb[1], darkBgRgb[2]),
    highlight: rgbToHex(highlightRgb[0], highlightRgb[1], highlightRgb[2]),
    temperature,
  };
}

/**
 * Loads an image URL and extracts (with memoization) a dark-UI color palette.
 * @param {string} imageUrl
 * @param {object} fallbackPalette
 * @returns {Promise<object>}
 */
export function extractArtworkPalette(imageUrl, fallbackPalette = null) {
  if (!imageUrl) return Promise.resolve(fallbackPalette);
  if (paletteCache.has(imageUrl)) {
    return Promise.resolve(paletteCache.get(imageUrl));
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const palette = extractPaletteFromImage(img);
        paletteCache.set(imageUrl, palette);
        resolve(palette);
      } catch {
        resolve(fallbackPalette);
      }
    };
    img.onerror = () => resolve(fallbackPalette);
    img.src = imageUrl;
  });
}
