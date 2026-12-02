import { canvasToImage, cropToOpaque, fitWithin } from './crop';

export type RandomFish = {
  name: string;
  image: HTMLImageElement;
  src: string;
  size: number;
};

type Body = 'round' | 'slim' | 'puffer' | 'angel' | 'ray' | 'eel';
type Tail = 'fork' | 'fan' | 'round' | 'pointed';
type Pattern = 'stripes' | 'spots' | 'gradient' | 'scales' | 'rainbow';
type Mood = 'warm' | 'yellow' | 'cool' | 'dark' | 'rainbow' | 'plain';

type Palette = {
  body: string;
  dark: string;
  belly: string;
  fin: string;
  outline: string;
  pattern: string;
};

const BODIES: Body[] = ['round', 'slim', 'puffer', 'angel', 'ray', 'eel'];
const TAILS: Tail[] = ['fork', 'fan', 'round', 'pointed'];
const PATTERNS: Pattern[] = ['stripes', 'spots', 'gradient', 'scales'];
const MOODS: Mood[] = ['warm', 'yellow', 'cool', 'dark', 'rainbow', 'plain'];

const NAMES = [
  'Pip', 'Bubbles', 'Noodle', 'Mango', 'Ink', 'Sprout', 'Comet', 'Pebble', 'Wiggle', 'Pumpkin',
  'Moss', 'Sunny', 'Midnight', 'Confetti', 'Nibbles', 'Scooter', 'Bean', 'Ziggy', 'Dusk', 'Peach',
  'Kelp', 'Poppy', 'Shadow', 'Lemon', 'Indigo', 'Pudding', 'Flash', 'Olive', 'Whisper', 'Biscuit',
  'Spark', 'Miso', 'Radar', 'Jelly', 'Cinnamon', 'Pogo', 'Drift', 'Tango', 'Soot', 'Butter',
  'Pixel', 'Moth', 'Apricot', 'Blot', 'Fizz', 'Marlin', 'Sable', 'Yolk', 'Pesto', 'Dumpling',
];

const PALETTES: Record<Exclude<Mood, 'rainbow'>, Palette[]> = {
  warm: [
    { body: '#e85d04', dark: '#9b2226', belly: '#ffba65', fin: '#dc2f02', outline: '#6a040f', pattern: '#fff0c2' },
    { body: '#d00000', dark: '#6a040f', belly: '#ff8fa3', fin: '#e85d04', outline: '#370617', pattern: '#ffe5a3' },
    { body: '#f48c06', dark: '#c0392b', belly: '#ffe3a3', fin: '#e85d04', outline: '#7f2d0a', pattern: '#fff6d6' },
  ],
  yellow: [
    { body: '#f2cc1f', dark: '#d4a017', belly: '#fff4b0', fin: '#e8b923', outline: '#7a5b08', pattern: '#fffbe6' },
    { body: '#f0c808', dark: '#c9a227', belly: '#fff6c2', fin: '#e0b000', outline: '#6b4f00', pattern: '#fffded' },
    { body: '#e8d44d', dark: '#c4a81a', belly: '#fff8c9', fin: '#d8b82a', outline: '#6e5a10', pattern: '#ffffff' },
  ],
  cool: [
    { body: '#1a9b8e', dark: '#0d5c5a', belly: '#9ee7d8', fin: '#14746f', outline: '#083d3b', pattern: '#e8fff8' },
    { body: '#2a6f97', dark: '#013a63', belly: '#90e0ef', fin: '#014f86', outline: '#012a4a', pattern: '#caf0f8' },
    { body: '#2d6a4f', dark: '#1b4332', belly: '#95d5b2', fin: '#40916c', outline: '#081c15', pattern: '#d8f3dc' },
    { body: '#3d5a80', dark: '#1d3557', belly: '#a8dadc', fin: '#457b9d', outline: '#1b263b', pattern: '#f1faee' },
  ],
  dark: [
    { body: '#1a1a1e', dark: '#0a0a0c', belly: '#2a2a32', fin: '#16161a', outline: '#050506', pattern: '#3a3a44' },
    { body: '#1c1520', dark: '#0b0910', belly: '#2c2433', fin: '#18141f', outline: '#050407', pattern: '#3d3344' },
    { body: '#12161c', dark: '#07090c', belly: '#222830', fin: '#10141a', outline: '#030405', pattern: '#2c333c' },
  ],
  plain: [
    { body: '#7b4b94', dark: '#4a2c63', belly: '#c9a7d8', fin: '#6a3d82', outline: '#2d1638', pattern: '#f0e0f7' },
    { body: '#8e7dbe', dark: '#5c4d8a', belly: '#d9d0f0', fin: '#6f5ea0', outline: '#2f2448', pattern: '#f4f0ff' },
    { body: '#9a7b6f', dark: '#5c4036', belly: '#e6d5cc', fin: '#7d5c50', outline: '#3e2723', pattern: '#fff4ee' },
  ],
};

const RAINBOW = ['#e63946', '#f4a261', '#f2cc1f', '#2a9d8f', '#457b9d', '#7b2cbf'];

function pick<T>(items: readonly T[]): T {
  const item = items[Math.floor(Math.random() * items.length)];
  if (item === undefined) throw new Error('pick() on an empty list');
  return item;
}

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function blob(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, jitter: number): void {
  const n = 22 + Math.floor(Math.random() * 8);
  ctx.beginPath();
  for (let i = 0; i <= n; i += 1) {
    const t = i / n;
    const a = t * Math.PI * 2;
    const j = 1 + Math.sin(i * 1.73 + cx) * jitter + (Math.random() - 0.5) * jitter * 0.5;
    const x = cx + Math.cos(a) * rx * j;
    const y = cy + Math.sin(a) * ry * j;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function markerStroke(ctx: CanvasRenderingContext2D, colour: string, width: number): void {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = colour;
  ctx.lineWidth = width;
  ctx.globalAlpha = 0.55;
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.lineWidth = width * 0.62;
  ctx.stroke();
}

function drawTail(
  ctx: CanvasRenderingContext2D,
  type: Tail,
  attachX: number,
  cy: number,
  bodyH: number,
  palette: Palette,
): void {
  const left = attachX;
  ctx.fillStyle = palette.fin;
  ctx.beginPath();
  if (type === 'fork') {
    ctx.moveTo(left, cy - bodyH * 0.18);
    ctx.lineTo(left - bodyH * 1.55, cy - bodyH * 1.05);
    ctx.lineTo(left - bodyH * 0.7, cy);
    ctx.lineTo(left - bodyH * 1.55, cy + bodyH * 1.05);
    ctx.lineTo(left, cy + bodyH * 0.18);
  } else if (type === 'fan') {
    ctx.moveTo(left, cy);
    ctx.quadraticCurveTo(left - bodyH * 1.1, cy - bodyH * 1.45, left - bodyH * 1.7, cy - bodyH * 0.15);
    ctx.quadraticCurveTo(left - bodyH * 0.95, cy, left - bodyH * 1.7, cy + bodyH * 0.95);
    ctx.quadraticCurveTo(left - bodyH * 1.1, cy + bodyH * 1.35, left, cy + bodyH * 0.1);
  } else if (type === 'round') {
    ctx.moveTo(left, cy - bodyH * 0.28);
    ctx.quadraticCurveTo(left - bodyH * 1.5, cy - bodyH * 0.9, left - bodyH * 1.65, cy);
    ctx.quadraticCurveTo(left - bodyH * 1.5, cy + bodyH * 0.9, left, cy + bodyH * 0.28);
  } else {
    ctx.moveTo(left, cy - bodyH * 0.22);
    ctx.lineTo(left - bodyH * 1.7, cy);
    ctx.lineTo(left, cy + bodyH * 0.22);
  }
  ctx.closePath();
  ctx.fill();
  markerStroke(ctx, palette.outline, Math.max(2.5, bodyH * 0.12));
}

function drawPattern(
  ctx: CanvasRenderingContext2D,
  pattern: Pattern,
  mood: Mood,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  palette: Palette,
): void {
  if (pattern === 'gradient' && mood !== 'rainbow') return;
  if (pattern === 'rainbow' || mood === 'rainbow') {
    const bands = RAINBOW;
    const step = (rx * 2) / bands.length;
    bands.forEach((colour, i) => {
      ctx.fillStyle = colour;
      ctx.fillRect(cx - rx + i * step - 1, cy - ry - 4, step + 2, ry * 2 + 8);
    });
    return;
  }
  if (pattern === 'stripes') {
    ctx.strokeStyle = palette.pattern;
    ctx.globalAlpha = mood === 'dark' ? 0.35 : 0.55;
    ctx.lineWidth = Math.max(3, rx * 0.12);
    ctx.lineCap = 'round';
    const tilt = rand(-0.3, 0.3);
    for (let i = -4; i <= 4; i += 1) {
      const x = cx + i * rx * 0.28;
      ctx.beginPath();
      ctx.moveTo(x - ry * tilt, cy - ry * 0.95);
      ctx.lineTo(x + ry * tilt, cy + ry * 0.95);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    return;
  }
  if (pattern === 'spots') {
    ctx.fillStyle = palette.pattern;
    ctx.globalAlpha = mood === 'dark' ? 0.4 : 0.85;
    const n = 6 + Math.floor(Math.random() * 6);
    for (let i = 0; i < n; i += 1) {
      const sx = cx + rand(-rx * 0.7, rx * 0.55);
      const sy = cy + rand(-ry * 0.6, ry * 0.6);
      const r = rand(rx * 0.08, rx * 0.18);
      ctx.beginPath();
      ctx.ellipse(sx, sy, r, r * rand(0.7, 1.1), rand(0, 1), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    return;
  }
  // scales
  ctx.strokeStyle = palette.pattern;
  ctx.globalAlpha = mood === 'dark' ? 0.3 : 0.45;
  ctx.lineWidth = Math.max(1.2, rx * 0.04);
  for (let row = -3; row <= 3; row += 1) {
    const y = cy + row * ry * 0.28;
    const offset = row % 2 === 0 ? 0 : rx * 0.12;
    for (let col = -4; col <= 3; col += 1) {
      const x = cx + col * rx * 0.24 + offset;
      ctx.beginPath();
      ctx.arc(x, y, rx * 0.12, Math.PI * 0.15, Math.PI - Math.PI * 0.15);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

function drawEye(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, outline: string): void {
  ctx.beginPath();
  ctx.fillStyle = '#f7f4ea';
  ctx.ellipse(x, y, r, r, 0, 0, Math.PI * 2);
  ctx.fill();
  markerStroke(ctx, outline, Math.max(1.4, r * 0.18));
  ctx.beginPath();
  ctx.fillStyle = '#1a1410';
  ctx.ellipse(x + r * 0.18, y, r * 0.48, r * 0.48, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.fillStyle = '#fff';
  ctx.ellipse(x - r * 0.15, y - r * 0.28, r * 0.22, r * 0.22, 0, 0, Math.PI * 2);
  ctx.fill();
}

function bodyRadii(body: Body): { rx: number; ry: number } {
  switch (body) {
    case 'round':
      return { rx: 1, ry: 0.82 };
    case 'slim':
      return { rx: 1.45, ry: 0.38 };
    case 'puffer':
      return { rx: 0.92, ry: 0.92 };
    case 'angel':
      return { rx: 0.62, ry: 0.72 };
    case 'ray':
      return { rx: 1.15, ry: 0.28 };
    case 'eel':
      return { rx: 1.85, ry: 0.22 };
  }
}

function paintFish(
  ctx: CanvasRenderingContext2D,
  canvasW: number,
  canvasH: number,
  body: Body,
  tail: Tail,
  pattern: Pattern,
  mood: Mood,
  palette: Palette,
  size: number,
): void {
  ctx.clearRect(0, 0, canvasW, canvasH);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const { rx: urx, ry: ury } = bodyRadii(body);
  // Leave room for the tail on the left and fins on the top and bottom.
  const spanX = urx * 2 + 1.9;
  const spanY = body === 'angel' ? 4.2 : body === 'puffer' ? 2.6 : body === 'ray' ? 2.4 : ury * 2 + 1.6;
  const unit = (size * Math.min(canvasW, canvasH) * 0.92) / Math.max(spanX, spanY);
  const cx = canvasW * 0.56;
  const cy = canvasH * 0.5;
  const rx = urx * unit;
  const ry = ury * unit;
  const jitter = body === 'eel' ? 0.035 : 0.07;

  const fillBody = (): void => {
    const g = ctx.createRadialGradient(cx + rx * 0.2, cy - ry * 0.25, 4, cx, cy, Math.max(rx, ry) * 1.15);
    g.addColorStop(0, palette.belly);
    g.addColorStop(0.5, palette.body);
    g.addColorStop(1, palette.dark);
    ctx.fillStyle = g;
    ctx.fill();
  };

  // Tail first (behind the body)
  if (body !== 'ray') {
    drawTail(ctx, tail, cx - rx * 0.78, cy, Math.max(ry, unit * 0.35), palette);
  } else {
    // A thin whip for the ray.
    ctx.beginPath();
    ctx.moveTo(cx - rx * 0.85, cy);
    ctx.quadraticCurveTo(cx - rx * 1.6, cy - ry, cx - rx * 2.2, cy);
    ctx.strokeStyle = palette.outline;
    ctx.lineWidth = Math.max(2, unit * 0.08);
    ctx.stroke();
  }

  // Fins
  const fin = (points: Array<[number, number]>): void => {
    ctx.beginPath();
    ctx.moveTo(points[0]?.[0] ?? 0, points[0]?.[1] ?? 0);
    for (const [x, y] of points.slice(1)) ctx.lineTo(x, y);
    ctx.closePath();
    ctx.fillStyle = palette.fin;
    ctx.fill();
    markerStroke(ctx, palette.outline, Math.max(2, unit * 0.08));
  };

  if (body === 'angel') {
    fin([
      [cx - rx * 0.1, cy - ry * 0.7],
      [cx + rx * 0.15, cy - ry * 2.5],
      [cx + rx * 0.55, cy - ry * 0.5],
    ]);
    fin([
      [cx - rx * 0.1, cy + ry * 0.7],
      [cx + rx * 0.15, cy + ry * 2.5],
      [cx + rx * 0.55, cy + ry * 0.5],
    ]);
  } else if (body === 'ray') {
    fin([
      [cx - rx * 0.2, cy],
      [cx + rx * 0.1, cy - ry * 3.1],
      [cx + rx * 0.85, cy],
    ]);
    fin([
      [cx - rx * 0.2, cy],
      [cx + rx * 0.1, cy + ry * 3.1],
      [cx + rx * 0.85, cy],
    ]);
  } else if (body !== 'eel') {
    fin([
      [cx - rx * 0.05, cy - ry * 0.7],
      [cx + rx * 0.1, cy - ry * 1.85],
      [cx + rx * 0.45, cy - ry * 0.55],
    ]);
    fin([
      [cx + rx * 0.05, cy + ry * 0.55],
      [cx + rx * 0.15, cy + ry * 1.45],
      [cx + rx * 0.4, cy + ry * 0.45],
    ]);
  } else {
    fin([
      [cx, cy - ry * 0.9],
      [cx + rx * 0.15, cy - ry * 1.8],
      [cx + rx * 0.3, cy - ry * 0.6],
    ]);
  }

  // Puffer spikes
  if (body === 'puffer') {
    ctx.fillStyle = palette.fin;
    ctx.strokeStyle = palette.outline;
    ctx.lineWidth = Math.max(1.5, unit * 0.06);
    const spikes = 11;
    for (let i = 0; i < spikes; i += 1) {
      const a = (i / spikes) * Math.PI * 2 + 0.2;
      const x0 = cx + Math.cos(a) * rx * 0.92;
      const y0 = cy + Math.sin(a) * ry * 0.92;
      const x1 = cx + Math.cos(a) * rx * 1.28;
      const y1 = cy + Math.sin(a) * ry * 1.28;
      ctx.beginPath();
      ctx.moveTo(x0 + Math.sin(a) * unit * 0.08, y0 - Math.cos(a) * unit * 0.08);
      ctx.lineTo(x1, y1);
      ctx.lineTo(x0 - Math.sin(a) * unit * 0.08, y0 + Math.cos(a) * unit * 0.08);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  // Body + pattern clipped to it
  blob(ctx, cx, cy, rx, ry, jitter);
  fillBody();
  ctx.save();
  blob(ctx, cx, cy, rx, ry, jitter);
  ctx.clip();
  drawPattern(ctx, mood === 'rainbow' ? 'rainbow' : pattern, mood, cx, cy, rx, ry, palette);
  ctx.restore();
  blob(ctx, cx, cy, rx, ry, jitter);
  markerStroke(ctx, palette.outline, Math.max(3, unit * 0.11));

  // Mouth
  ctx.beginPath();
  ctx.strokeStyle = palette.outline;
  ctx.lineWidth = Math.max(1.6, unit * 0.07);
  ctx.arc(cx + rx * 0.82, cy + ry * 0.08, ry * 0.22, 0.15, 0.95);
  ctx.stroke();

  const eyeR = Math.max(4, Math.min(rx, ry) * (body === 'eel' || body === 'ray' ? 0.55 : 0.32));
  drawEye(ctx, cx + rx * 0.52, cy - ry * 0.22, eyeR, palette.outline);
}

export async function makeRandomFish(): Promise<RandomFish> {
  const mood = pick(MOODS);
  const body = pick(BODIES);
  const tail = pick(TAILS);
  const pattern = pick(PATTERNS);
  const palette =
    mood === 'rainbow'
      ? {
          body: '#f1faee',
          dark: '#1d3557',
          belly: '#ffffff',
          fin: '#457b9d',
          outline: '#1d3557',
          pattern: '#ffffff',
        }
      : pick(PALETTES[mood]);
  // Size is the longest side of the drawing compared to the canvas, same as a hand-drawn fish.
  const size = rand(0.2, 0.86);

  const canvas = document.createElement('canvas');
  canvas.width = 400;
  canvas.height = 400;
  const ctx = canvas.getContext('2d');
  if (ctx === null) throw new Error('Could not draw a random fish.');
  paintFish(ctx, canvas.width, canvas.height, body, tail, pattern, mood, palette, size);

  const cropped = cropToOpaque(canvas) ?? canvas;
  const longest = Math.max(cropped.width, cropped.height);
  const reported = Math.min(1, Math.max(0.08, longest / canvas.width));
  const image = await canvasToImage(fitWithin(cropped, 320));
  return { name: pick(NAMES), image, src: image.src, size: reported };
}

export async function makeRandomSchool(count: number): Promise<RandomFish[]> {
  const list: RandomFish[] = [];
  for (let i = 0; i < count; i += 1) list.push(await makeRandomFish());
  return list;
}
