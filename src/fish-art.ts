import { canvasToImage, cropToOpaque } from './crop';

export type DefaultKind = 0 | 1 | 2;

type Palette = {
  body: string;
  bodyDark: string;
  belly: string;
  fin: string;
  outline: string;
  spots?: string;
};

const palettes: Palette[] = [
  {
    body: '#f0a202',
    bodyDark: '#d04a02',
    belly: '#ffe3a3',
    fin: '#e85d04',
    outline: '#6b2a06',
  },
  {
    body: '#1a9b8e',
    bodyDark: '#0d5c5a',
    belly: '#9ee7d8',
    fin: '#14746f',
    outline: '#083d3b',
  },
  {
    body: '#ef6f6c',
    bodyDark: '#b3393b',
    belly: '#ffd3c4',
    fin: '#d8572a',
    outline: '#6e1f1c',
    spots: '#fff4d6',
  },
];

function paintFish(ctx: CanvasRenderingContext2D, w: number, h: number, kind: DefaultKind): void {
  const palette = palettes[kind];
  if (palette === undefined) return;
  ctx.clearRect(0, 0, w, h);
  const cx = w * 0.54;
  const cy = h * 0.52;
  const bodyW = w * (kind === 1 ? 0.34 : 0.38);
  const bodyH = h * (kind === 1 ? 0.22 : kind === 2 ? 0.3 : 0.26);

  const outlineAndFill = (fill: CanvasGradient | string): void => {
    ctx.fillStyle = fill;
    ctx.strokeStyle = palette.outline;
    ctx.lineWidth = Math.max(2, w * 0.012);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.fill();
    ctx.stroke();
  };

  // Tail (left)
  ctx.beginPath();
  if (kind === 0) {
    ctx.moveTo(cx - bodyW * 0.7, cy);
    ctx.quadraticCurveTo(cx - bodyW * 1.45, cy - bodyH * 1.35, cx - bodyW * 1.7, cy - bodyH * 0.2);
    ctx.quadraticCurveTo(cx - bodyW * 1.25, cy, cx - bodyW * 1.7, cy + bodyH * 0.85);
    ctx.quadraticCurveTo(cx - bodyW * 1.4, cy + bodyH * 1.15, cx - bodyW * 0.7, cy + bodyH * 0.1);
    ctx.closePath();
  } else if (kind === 1) {
    ctx.moveTo(cx - bodyW * 0.75, cy - bodyH * 0.15);
    ctx.lineTo(cx - bodyW * 1.65, cy - bodyH * 1.05);
    ctx.lineTo(cx - bodyW * 1.15, cy);
    ctx.lineTo(cx - bodyW * 1.65, cy + bodyH * 1.05);
    ctx.lineTo(cx - bodyW * 0.75, cy + bodyH * 0.15);
    ctx.closePath();
  } else {
    ctx.moveTo(cx - bodyW * 0.7, cy);
    ctx.quadraticCurveTo(cx - bodyW * 1.35, cy - bodyH * 1.1, cx - bodyW * 1.55, cy - bodyH * 0.15);
    ctx.lineTo(cx - bodyW * 1.15, cy);
    ctx.lineTo(cx - bodyW * 1.55, cy + bodyH * 0.85);
    ctx.quadraticCurveTo(cx - bodyW * 1.3, cy + bodyH * 0.9, cx - bodyW * 0.7, cy + bodyH * 0.1);
    ctx.closePath();
  }
  outlineAndFill(palette.fin);

  // Dorsal fin
  ctx.beginPath();
  ctx.moveTo(cx - bodyW * 0.1, cy - bodyH * 0.75);
  ctx.quadraticCurveTo(cx + bodyW * 0.05, cy - bodyH * 1.7, cx + bodyW * 0.45, cy - bodyH * 0.55);
  ctx.quadraticCurveTo(cx + bodyW * 0.1, cy - bodyH * 0.85, cx - bodyW * 0.1, cy - bodyH * 0.75);
  ctx.closePath();
  outlineAndFill(palette.fin);

  // Pelvic fin
  ctx.beginPath();
  ctx.moveTo(cx - bodyW * 0.05, cy + bodyH * 0.55);
  ctx.quadraticCurveTo(cx, cy + bodyH * 1.45, cx + bodyW * 0.35, cy + bodyH * 0.5);
  ctx.closePath();
  outlineAndFill(palette.fin);

  // Body
  const body = ctx.createRadialGradient(cx + bodyW * 0.15, cy - bodyH * 0.2, 8, cx, cy, bodyW);
  body.addColorStop(0, palette.belly);
  body.addColorStop(0.45, palette.body);
  body.addColorStop(1, palette.bodyDark);
  ctx.beginPath();
  ctx.ellipse(cx, cy, bodyW, bodyH, kind === 1 ? -0.08 : 0, 0, Math.PI * 2);
  outlineAndFill(body);

  if (kind === 0) {
    ctx.strokeStyle = 'rgba(110, 42, 6, 0.28)';
    ctx.lineWidth = Math.max(1, w * 0.007);
    for (let i = -2; i <= 2; i += 1) {
      ctx.beginPath();
      ctx.ellipse(cx + i * bodyW * 0.18, cy, bodyW * 0.16, bodyH * 0.78, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  if (kind === 2 && palette.spots !== undefined) {
    ctx.fillStyle = palette.spots;
    const spots: Array<[number, number, number]> = [
      [-0.25, -0.15, 0.08],
      [0.1, 0.2, 0.07],
      [0.28, -0.22, 0.06],
      [-0.05, 0.05, 0.05],
    ];
    for (const [sx, sy, sr] of spots) {
      ctx.beginPath();
      ctx.ellipse(cx + bodyW * sx, cy + bodyH * sy, bodyW * sr, bodyH * sr, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Mouth
  ctx.beginPath();
  ctx.strokeStyle = palette.outline;
  ctx.lineWidth = Math.max(1.5, w * 0.01);
  ctx.arc(cx + bodyW * 0.82, cy + bodyH * 0.08, bodyH * 0.16, 0.15, 0.95);
  ctx.stroke();

  // Eye
  const ex = cx + bodyW * 0.55;
  const ey = cy - bodyH * 0.18;
  ctx.beginPath();
  ctx.fillStyle = '#f7f4ea';
  ctx.strokeStyle = palette.outline;
  ctx.lineWidth = Math.max(1.5, w * 0.01);
  ctx.ellipse(ex, ey, bodyH * 0.28, bodyH * 0.28, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.fillStyle = '#1a1410';
  ctx.ellipse(ex + bodyH * 0.06, ey, bodyH * 0.13, bodyH * 0.13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.fillStyle = '#fff';
  ctx.ellipse(ex + bodyH * 0.02, ey - bodyH * 0.08, bodyH * 0.06, bodyH * 0.06, 0, 0, Math.PI * 2);
  ctx.fill();
}

export async function makeDefaultFish(
  kind: DefaultKind,
  name: string,
  size: number,
): Promise<{ name: string; image: HTMLImageElement; src: string; size: number }> {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 200;
  const ctx = canvas.getContext('2d');
  if (ctx === null) throw new Error('Could not draw a default fish.');
  paintFish(ctx, canvas.width, canvas.height, kind);
  const image = await canvasToImage(cropToOpaque(canvas) ?? canvas);
  return { name, image, src: image.src, size };
}

export const defaultRoster: Array<{ kind: DefaultKind; name: string; size: number }> = [
  { kind: 0, name: 'Goldie', size: 0.5 },
  { kind: 1, name: 'Nori', size: 0.26 },
  { kind: 2, name: 'Coral', size: 0.72 },
];
