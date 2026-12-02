export function canvasHasInk(source: HTMLCanvasElement, alphaThreshold = 8): boolean {
  const ctx = source.getContext('2d', { willReadFrequently: true });
  if (ctx === null) return false;
  const { data } = ctx.getImageData(0, 0, source.width, source.height);
  for (let i = 3; i < data.length; i += 4) {
    const alpha = data[i];
    if (alpha !== undefined && alpha > alphaThreshold) return true;
  }
  return false;
}

export function cropToOpaque(
  source: HTMLCanvasElement,
  alphaThreshold = 8,
  padding = 8,
): HTMLCanvasElement | null {
  const ctx = source.getContext('2d', { willReadFrequently: true });
  if (ctx === null) return null;
  const { width, height } = source;
  const { data } = ctx.getImageData(0, 0, width, height);
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const alpha = data[(y * width + x) * 4 + 3];
      if (alpha !== undefined && alpha > alphaThreshold) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return null;
  minX = Math.max(0, minX - padding);
  minY = Math.max(0, minY - padding);
  maxX = Math.min(width - 1, maxX + padding);
  maxY = Math.min(height - 1, maxY + padding);
  const out = document.createElement('canvas');
  out.width = maxX - minX + 1;
  out.height = maxY - minY + 1;
  const outCtx = out.getContext('2d');
  if (outCtx === null) return null;
  outCtx.drawImage(source, minX, minY, out.width, out.height, 0, 0, out.width, out.height);
  return out;
}

export function canvasToImage(source: HTMLCanvasElement): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Could not encode the drawing.'));
    image.src = source.toDataURL('image/png');
  });
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Could not load a saved fish.'));
    image.src = src;
  });
}

/** Shrinks a canvas so its longest side is at most maxSide. Keeps transparency. Never enlarges. */
export function fitWithin(source: HTMLCanvasElement, maxSide: number): HTMLCanvasElement {
  const longest = Math.max(source.width, source.height);
  if (longest <= maxSide) return source;
  const k = maxSide / longest;
  const out = document.createElement('canvas');
  out.width = Math.max(1, Math.round(source.width * k));
  out.height = Math.max(1, Math.round(source.height * k));
  const ctx = out.getContext('2d');
  if (ctx === null) return source;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, out.width, out.height);
  return out;
}
