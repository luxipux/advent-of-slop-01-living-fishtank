import { canvasHasInk, canvasToImage, cropToOpaque, fitWithin } from './crop';

export type DrawnFish = {
  name: string;
  image: HTMLImageElement;
  src: string;
  /** 0..1: the longest side of the drawing compared to the drawing canvas. */
  size: number;
};

const COLOURS = [
  { name: 'Ink', value: '#1a1a1a' },
  { name: 'Cream', value: '#f6ecd6' },
  { name: 'Red', value: '#c41e3a' },
  { name: 'Yellow', value: '#f2cc1f' },
  { name: 'Teal', value: '#1a9b8e' },
  { name: 'Blue', value: '#3d5a80' },
  { name: 'Coral', value: '#e76f51' },
  { name: 'Violet', value: '#6d4c9f' },
];

function requireElement<T extends HTMLElement>(id: string, ctor: { new (): T }): T {
  const node = document.getElementById(id);
  if (!(node instanceof ctor)) throw new Error(`Missing #${id}`);
  return node;
}

function pointFromEvent(canvas: HTMLCanvasElement, event: PointerEvent): { x: number; y: number } {
  const rect = canvas.getBoundingClientRect();
  const width = rect.width || 1;
  const height = rect.height || 1;
  return {
    x: ((event.clientX - rect.left) / width) * canvas.width,
    y: ((event.clientY - rect.top) / height) * canvas.height,
  };
}

export function setupDrawModal(onAdd: (fish: DrawnFish) => void): {
  open: () => void;
  close: () => void;
} {
  const modal = requireElement('draw-modal', HTMLDivElement);
  const canvas = requireElement('draw-canvas', HTMLCanvasElement);
  const swatches = requireElement('swatches', HTMLDivElement);
  const sizeInput = requireElement('brush-size', HTMLInputElement);
  const brushBtn = requireElement('brush-btn', HTMLButtonElement);
  const eraserBtn = requireElement('eraser-btn', HTMLButtonElement);
  const undoBtn = requireElement('undo-btn', HTMLButtonElement);
  const clearBtn = requireElement('clear-drawing-btn', HTMLButtonElement);
  const addBtn = requireElement('add-to-tank-btn', HTMLButtonElement);
  const cancelBtn = requireElement('draw-cancel', HTMLButtonElement);
  const nameInput = requireElement('fish-name', HTMLInputElement);
  const errorEl = requireElement('draw-error', HTMLParagraphElement);
  const hint = requireElement('facing-hint', HTMLParagraphElement);

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (ctx === null) throw new Error('Could not open the drawing canvas.');
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  let colour = COLOURS[0]?.value ?? '#1a1a1a';
  let erasing = false;
  let drawing = false;
  let last: { x: number; y: number } | null = null;
  const undoStack: ImageData[] = [];
  const maxUndo = 40;

  const setError = (message: string | null): void => {
    if (message === null) {
      errorEl.hidden = true;
      errorEl.textContent = '';
      return;
    }
    errorEl.hidden = false;
    errorEl.textContent = message;
  };

  const snapshot = (): void => {
    undoStack.push(ctx.getImageData(0, 0, canvas.width, canvas.height));
    if (undoStack.length > maxUndo) undoStack.shift();
  };

  const resizeBackingStore = (): void => {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const nextW = Math.max(2, Math.round(rect.width * dpr));
    const nextH = Math.max(2, Math.round(rect.height * dpr));
    if (canvas.width === nextW && canvas.height === nextH) return;
    const prev = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const prevW = canvas.width;
    const prevH = canvas.height;
    canvas.width = nextW;
    canvas.height = nextH;
    ctx.putImageData(prev, 0, 0);
    if (prevW !== nextW || prevH !== nextH) {
      // Scale previous drawing to the new backing store.
      const tmp = document.createElement('canvas');
      tmp.width = prevW;
      tmp.height = prevH;
      const tmpCtx = tmp.getContext('2d');
      if (tmpCtx !== null) {
        tmpCtx.putImageData(prev, 0, 0);
        ctx.clearRect(0, 0, nextW, nextH);
        ctx.drawImage(tmp, 0, 0, nextW, nextH);
      }
    }
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  };

  const clearCanvas = (): void => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    hint.classList.remove('faded');
    nameInput.value = '';
    setError(null);
  };

  const paintDot = (x: number, y: number): void => {
    ctx.save();
    ctx.globalCompositeOperation = erasing ? 'destination-out' : 'source-over';
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(x, y, Number(sizeInput.value) / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  const paintLine = (from: { x: number; y: number }, to: { x: number; y: number }): void => {
    ctx.save();
    ctx.globalCompositeOperation = erasing ? 'destination-out' : 'source-over';
    ctx.strokeStyle = colour;
    ctx.lineWidth = Number(sizeInput.value);
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
    ctx.restore();
  };

  COLOURS.forEach((item, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'swatch';
    button.style.background = item.value;
    button.title = item.name;
    button.setAttribute('aria-label', item.name);
    button.setAttribute('role', 'option');
    button.setAttribute('aria-selected', index === 0 ? 'true' : 'false');
    button.addEventListener('click', () => {
      colour = item.value;
      erasing = false;
      brushBtn.classList.add('active');
      eraserBtn.classList.remove('active');
      for (const node of swatches.querySelectorAll('.swatch')) {
        node.setAttribute('aria-selected', node === button ? 'true' : 'false');
      }
    });
    swatches.append(button);
  });

  brushBtn.addEventListener('click', () => {
    erasing = false;
    brushBtn.classList.add('active');
    eraserBtn.classList.remove('active');
  });

  eraserBtn.addEventListener('click', () => {
    erasing = true;
    eraserBtn.classList.add('active');
    brushBtn.classList.remove('active');
  });

  undoBtn.addEventListener('click', () => {
    const prev = undoStack.pop();
    if (prev === undefined) return;
    ctx.putImageData(prev, 0, 0);
    if (!canvasHasInk(canvas)) hint.classList.remove('faded');
  });

  clearBtn.addEventListener('click', () => {
    snapshot();
    clearCanvas();
  });

  const onPointerDown = (event: PointerEvent): void => {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    event.preventDefault();
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // Synthetic events in tests may not allow capture.
    }
    snapshot();
    drawing = true;
    last = pointFromEvent(canvas, event);
    paintDot(last.x, last.y);
    hint.classList.add('faded');
    setError(null);
  };

  const onPointerMove = (event: PointerEvent): void => {
    if (!drawing || last === null) return;
    event.preventDefault();
    const next = pointFromEvent(canvas, event);
    paintLine(last, next);
    last = next;
  };

  const endStroke = (event: PointerEvent): void => {
    if (!drawing) return;
    event.preventDefault();
    drawing = false;
    last = null;
    try {
      if (canvas.hasPointerCapture(event.pointerId)) {
        canvas.releasePointerCapture(event.pointerId);
      }
    } catch {
      // ignore
    }
  };

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', endStroke);
  canvas.addEventListener('pointercancel', endStroke);
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  const close = (): void => {
    modal.hidden = true;
    drawing = false;
    last = null;
  };

  const open = (): void => {
    undoStack.length = 0;
    clearCanvas();
    erasing = false;
    brushBtn.classList.add('active');
    eraserBtn.classList.remove('active');
    modal.hidden = false;
    resizeBackingStore();
    clearCanvas();
  };

  cancelBtn.addEventListener('click', close);

  modal.addEventListener('pointerdown', (event) => {
    if (event.target === modal) close();
  });

  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !modal.hidden) close();
  });

  addBtn.addEventListener('click', () => {
    void (async () => {
      if (!canvasHasInk(canvas)) {
        setError('Draw a fish first — something to swim with.');
        return;
      }
      const cropped = cropToOpaque(canvas);
      if (cropped === null) {
        setError('Draw a fish first — something to swim with.');
        return;
      }
      const size = Math.min(1, Math.max(cropped.width, cropped.height) / canvas.width);
      // Keep what is saved small: a fish is never shown larger than a few hundred pixels.
      const image = await canvasToImage(fitWithin(cropped, 320));
      onAdd({
        name: nameInput.value.trim(),
        image,
        src: image.src,
        size,
      });
      close();
    })();
  });

  window.addEventListener('resize', () => {
    if (!modal.hidden) resizeBackingStore();
  });

  return { open, close };
}
