// Personality from the drawing: size, dominant hue, darkness and number of colours decide how a fish behaves.
// Everything is derived from pixels, so a shared or restored fish gets the same character back.

export type Traits = {
  tag: string;
  blurb: string;
  /** 0..1, how big the drawing was on the canvas. */
  size: number;
  /** Multiplier for the cruising speed. */
  speed: number;
  /** Multiplier for the pull towards food. */
  foodBoost: number;
  /** How far (px) the fish notices food. */
  foodRange: number;
  /** Preferred depth, 0 = surface, 1 = sand. null = no preference. */
  depth: number | null;
  hides: boolean;
  school: boolean;
  playful: boolean;
  /** Multiplier for the dart speed when tapped. */
  flee: number;
};

type Primary = 'greedy' | 'calm' | 'playful' | 'shy' | 'showoff' | 'plain';
type SizeClass = 'small' | 'mid' | 'big';

const TAGS: Record<Primary, Record<SizeClass, string>> = {
  greedy: { small: 'Greedy speedster', mid: 'Greedy gobbler', big: 'Greedy giant' },
  calm: { small: 'Calm schooler', mid: 'Calm deep diver', big: 'Gentle giant' },
  playful: { small: 'Playful flitter', mid: 'Playful zigzagger', big: 'Playful giant' },
  shy: { small: 'Shy lurker', mid: 'Shy lurker', big: 'Shy giant' },
  showoff: { small: 'Tiny show-off', mid: 'Show-off', big: 'Big show-off' },
  plain: { small: 'Quick darter', mid: 'Steady cruiser', big: 'Lazy giant' },
};

const PRIMARY_BLURB: Record<Primary, string> = {
  greedy: 'Always first to the food.',
  calm: 'Peaceful, likes the deeper water.',
  playful: 'Loves to zigzag around.',
  shy: 'Hides near the plants and bolts when poked.',
  showoff: 'Loves the spotlight up near the surface.',
  plain: 'Just here to swim.',
};

const SIZE_BLURB: Record<SizeClass, string> = {
  small: 'Small and fast, sticks with other small fish.',
  mid: 'A steady swimmer.',
  big: 'Big, slow, never in a hurry.',
};

export function sizeClass(size: number): SizeClass {
  if (size < 0.33) return 'small';
  if (size > 0.62) return 'big';
  return 'mid';
}

type Sample = { data: Uint8ClampedArray; w: number; h: number; iw: number; ih: number };

const SAMPLE_SIDE = 56;

type Source = HTMLImageElement | HTMLCanvasElement;

function sampleOf(image: Source): Sample | null {
  const iw = image instanceof HTMLImageElement ? image.naturalWidth : image.width;
  const ih = image instanceof HTMLImageElement ? image.naturalHeight : image.height;
  if (iw < 1 || ih < 1) return null;
  const k = Math.min(1, SAMPLE_SIDE / Math.max(iw, ih));
  const w = Math.max(1, Math.round(iw * k));
  const h = Math.max(1, Math.round(ih * k));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (ctx === null) return null;
  ctx.drawImage(image, 0, 0, w, h);
  return { data: ctx.getImageData(0, 0, w, h).data, w, h, iw, ih };
}

type HueClass = 'warm' | 'yellow' | 'cool' | 'other';

type Stats = {
  darkFrac: number;
  colourCount: number;
  hueClass: HueClass | null;
  aspect: number;
};

function readStats(sample: Sample): Stats | null {
  const { data, w, h } = sample;
  const buckets = new Array<number>(15).fill(0);
  const classes: Record<HueClass, number> = { warm: 0, yellow: 0, cool: 0, other: 0 };
  let n = 0;
  let dark = 0;
  for (let i = 0; i < w * h; i += 1) {
    const a = data[i * 4 + 3] ?? 0;
    if (a < 128) continue;
    const r = (data[i * 4] ?? 0) / 255;
    const g = (data[i * 4 + 1] ?? 0) / 255;
    const b = (data[i * 4 + 2] ?? 0) / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    n += 1;
    if (lum < 0.25) {
      dark += 1;
      buckets[12] = (buckets[12] ?? 0) + 1;
      continue;
    }
    const s = max === 0 ? 0 : (max - min) / max;
    if (s < 0.18) {
      const slot = max > 0.75 ? 13 : 14;
      buckets[slot] = (buckets[slot] ?? 0) + 1;
      continue;
    }
    const d = max - min;
    let hue: number;
    if (max === r) hue = ((g - b) / d) % 6;
    else if (max === g) hue = (b - r) / d + 2;
    else hue = (r - g) / d + 4;
    hue *= 60;
    if (hue < 0) hue += 360;
    const bucket = Math.floor(hue / 30) % 12;
    buckets[bucket] = (buckets[bucket] ?? 0) + 1;
    if (hue < 45 || hue >= 345) classes.warm += 1;
    else if (hue < 70) classes.yellow += 1;
    else if (hue < 260) classes.cool += 1;
    else classes.other += 1;
  }
  if (n === 0) return null;
  let colourCount = 0;
  for (const count of buckets) if (count / n >= 0.06) colourCount += 1;
  let hueClass: HueClass | null = null;
  let best = 0;
  for (const key of ['warm', 'yellow', 'cool', 'other'] as const) {
    if (classes[key] > best) {
      best = classes[key];
      hueClass = key;
    }
  }
  if (best / n < 0.25) hueClass = null;
  return { darkFrac: dark / n, colourCount, hueClass, aspect: sample.iw / sample.ih };
}

function pickPrimary(stats: Stats | null): Primary {
  if (stats === null) return 'plain';
  if (stats.darkFrac >= 0.45) return 'shy';
  if (stats.colourCount >= 5) return 'showoff';
  if (stats.hueClass === 'warm') return 'greedy';
  if (stats.hueClass === 'yellow') return 'playful';
  if (stats.hueClass === 'cool') return 'calm';
  return 'plain';
}

export function analyzeFish(image: Source, size: number): Traits {
  const clampedSize = Math.min(1, Math.max(0.05, size));
  const sample = sampleOf(image);
  const stats = sample === null ? null : readStats(sample);
  const primary = pickPrimary(stats);
  const cls = sizeClass(clampedSize);

  let speed = cls === 'small' ? 1.45 : cls === 'big' ? 0.55 : 1;
  if (stats !== null) {
    if (stats.aspect > 1.8) speed *= 1.12;
    else if (stats.aspect < 1.15) speed *= 0.9;
  }
  const traits: Traits = {
    tag: TAGS[primary][cls],
    blurb: `${PRIMARY_BLURB[primary]} ${SIZE_BLURB[cls]}`,
    size: clampedSize,
    speed,
    foodBoost: 1,
    foodRange: 140,
    depth: null,
    hides: false,
    school: cls === 'small',
    playful: false,
    flee: 1,
  };
  switch (primary) {
    case 'greedy':
      traits.speed *= 1.1;
      traits.foodBoost = 2.6;
      traits.foodRange = 300;
      break;
    case 'calm':
      traits.speed *= 0.85;
      traits.depth = 0.72;
      break;
    case 'playful':
      traits.speed *= 1.15;
      traits.playful = true;
      break;
    case 'shy':
      traits.speed *= 0.8;
      traits.depth = 0.88;
      traits.hides = true;
      traits.school = false;
      traits.flee = 1.8;
      break;
    case 'showoff':
      traits.depth = 0.14;
      break;
    case 'plain':
      break;
  }
  return traits;
}

/** Where a hat belongs: x, y as fractions of the image. The head is the right side of the fish. */
export function findHead(image: Source): { x: number; y: number } {
  const fallback = { x: 0.74, y: 0.12 };
  const sample = sampleOf(image);
  if (sample === null) return fallback;
  const { data, w, h } = sample;
  const from = Math.floor(w * 0.6);
  const to = Math.min(w - 1, Math.floor(w * 0.9));
  let top = h;
  for (let x = from; x <= to; x += 1) {
    for (let y = 0; y < h; y += 1) {
      if ((data[(y * w + x) * 4 + 3] ?? 0) > 128) {
        if (y < top) top = y;
        break;
      }
    }
  }
  if (top >= h) return fallback;
  return { x: 0.74, y: top / h };
}
