// Christmas mood: night water, a string of lights, snow, Santa hats, and a glowing tree in the sand.

const BULB_COLOURS = ['#ff4d4d', '#ffd23f', '#4dd964', '#4da6ff', '#ff7ad9'];

type Flake = { x: number; y: number; r: number; drift: number; phase: number; depth: number };

function glowSprite(colour: string, size = 48): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx !== null) {
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, `${colour}ff`);
    g.addColorStop(0.3, `${colour}88`);
    g.addColorStop(1, `${colour}00`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  return canvas;
}

const SURFACE_Y = 14;

export class Festive {
  /** 0 = day, 1 = full Christmas night. Eases towards the target. */
  mood = 0;
  private target = 0;
  private flakes: Flake[] = [];
  private readonly glows = BULB_COLOURS.map((colour) => glowSprite(colour));
  private readonly gold = glowSprite('#ffd86b', 96);
  private width = 1;
  private height = 1;

  get enabled(): boolean {
    return this.target > 0;
  }

  set(on: boolean, instant = false): void {
    this.target = on ? 1 : 0;
    if (instant) this.mood = this.target;
  }

  seed(width: number, height: number): void {
    this.width = width;
    this.height = height;
    const count = Math.round(Math.min(70, Math.max(24, width / 16)));
    this.flakes = Array.from({ length: count }, () => this.newFlake(true));
  }

  private newFlake(spread: boolean): Flake {
    const depth = SURFACE_Y + 50 + Math.random() * Math.max(60, this.height * 0.42);
    return {
      x: Math.random() * this.width,
      y: spread ? -6 + Math.random() * depth : -6,
      r: 1.2 + Math.random() * 2.2,
      drift: 6 + Math.random() * 10,
      phase: Math.random() * Math.PI * 2,
      depth,
    };
  }

  update(dt: number): void {
    const diff = this.target - this.mood;
    this.mood += Math.sign(diff) * Math.min(Math.abs(diff), dt * 1.2);
    if (this.mood <= 0.001) return;
    for (let i = 0; i < this.flakes.length; i += 1) {
      const flake = this.flakes[i];
      if (flake === undefined) continue;
      flake.y += (flake.y < SURFACE_Y ? 26 : 13) * dt;
      flake.x += Math.sin(flake.phase + flake.y / 28) * flake.drift * dt;
      if (flake.y > flake.depth) this.flakes[i] = this.newFlake(false);
    }
  }

  nightOverlay(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    if (this.mood <= 0.001) return;
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#0c2340');
    g.addColorStop(0.5, '#071a2e');
    g.addColorStop(1, '#02070e');
    ctx.save();
    ctx.globalAlpha = this.mood * 0.88;
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  drawSurfaceSnow(ctx: CanvasRenderingContext2D, w: number, t: number): void {
    if (this.mood <= 0.001) return;
    ctx.save();
    ctx.globalAlpha = this.mood * 0.8;
    ctx.fillStyle = '#f4f9ff';
    ctx.beginPath();
    for (let x = 4; x < w; x += 11) {
      const r = 2.2 + ((Math.sin(x * 12.9898) + 1) / 2) * 2.4;
      const y = SURFACE_Y + Math.sin(t * 1.4 + x / 40) * 1.6;
      ctx.moveTo(x + r, y);
      ctx.arc(x, y, r, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.restore();
  }

  drawSnow(ctx: CanvasRenderingContext2D): void {
    if (this.mood <= 0.001) return;
    ctx.save();
    ctx.fillStyle = '#ffffff';
    for (const flake of this.flakes) {
      const fadeIn = Math.min(1, (flake.y + 6) / 20);
      const life = Math.min(1, Math.max(0, (flake.y - SURFACE_Y) / (flake.depth - SURFACE_Y)));
      ctx.globalAlpha = this.mood * fadeIn * (1 - life * life) * 0.85;
      ctx.beginPath();
      ctx.arc(flake.x, flake.y, flake.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawLights(ctx: CanvasRenderingContext2D, w: number, t: number): void {
    if (this.mood <= 0.001) return;
    const spacing = w < 520 ? 26 : 34;
    const span = spacing * 5;
    const wireY = (x: number): number => 7 + Math.sin(((x % span) / span) * Math.PI) * 8;
    ctx.save();
    ctx.globalAlpha = this.mood;
    ctx.strokeStyle = 'rgba(8, 16, 18, 0.85)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, wireY(0));
    for (let x = 6; x <= w + 6; x += 6) ctx.lineTo(x, wireY(x));
    ctx.stroke();

    const bulbs: Array<{ x: number; y: number; i: number }> = [];
    for (let x = spacing / 2, i = 0; x < w; x += spacing, i += 1) {
      bulbs.push({ x, y: wireY(x) + 4, i });
    }
    for (const bulb of bulbs) {
      ctx.fillStyle = BULB_COLOURS[bulb.i % BULB_COLOURS.length] ?? '#fff';
      ctx.beginPath();
      ctx.arc(bulb.x, bulb.y, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'lighter';
    for (const bulb of bulbs) {
      const sprite = this.glows[bulb.i % this.glows.length];
      if (sprite === undefined) continue;
      const twinkle = 0.45 + 0.55 * Math.sin(t * 2.4 + bulb.i * 1.9) ** 2;
      ctx.globalAlpha = this.mood * twinkle;
      ctx.drawImage(sprite, bulb.x - 14, bulb.y - 14, 28, 28);
    }
    ctx.restore();
  }

  drawTree(ctx: CanvasRenderingContext2D, x: number, baseY: number, h: number, t: number): void {
    if (this.mood <= 0.01) return;
    const w = h * 0.62;
    ctx.save();
    ctx.globalAlpha = this.mood;
    ctx.translate(x, baseY);
    ctx.transform(1, 0, Math.sin(t * 0.9) * 0.035, 1, 0, 0);

    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = this.mood * 0.28;
    ctx.drawImage(this.gold, -w * 0.9, -h * 0.95, w * 1.8, h * 1.1);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = this.mood;

    ctx.fillStyle = '#5b3a24';
    ctx.fillRect(-w * 0.06, -h * 0.1, w * 0.12, h * 0.1);
    const tiers = [
      { y: -h * 0.08, hh: h * 0.42, ww: w, fill: '#1c6b3a' },
      { y: -h * 0.36, hh: h * 0.36, ww: w * 0.78, fill: '#228044' },
      { y: -h * 0.6, hh: h * 0.32, ww: w * 0.55, fill: '#2a9650' },
    ];
    for (const tier of tiers) {
      ctx.beginPath();
      ctx.moveTo(0, tier.y - tier.hh);
      ctx.lineTo(tier.ww / 2, tier.y);
      ctx.lineTo(-tier.ww / 2, tier.y);
      ctx.closePath();
      ctx.fillStyle = tier.fill;
      ctx.fill();
    }

    const spots: Array<[number, number]> = [
      [-0.2, -0.17],
      [0.2, -0.2],
      [0, -0.3],
      [-0.14, -0.46],
      [0.15, -0.5],
      [-0.07, -0.68],
      [0.07, -0.78],
    ];
    spots.forEach(([fx, fy], i) => {
      ctx.fillStyle = BULB_COLOURS[i % BULB_COLOURS.length] ?? '#fff';
      ctx.beginPath();
      ctx.arc(fx * w, fy * h, Math.max(2.4, h * 0.018), 0, Math.PI * 2);
      ctx.fill();
    });
    // Star
    ctx.fillStyle = '#ffd86b';
    ctx.beginPath();
    const sx = 0;
    const sy = -h * 0.94;
    const sr = Math.max(5, h * 0.05);
    for (let i = 0; i < 10; i += 1) {
      const rad = i % 2 === 0 ? sr : sr * 0.45;
      const ang = -Math.PI / 2 + (i * Math.PI) / 5;
      ctx.lineTo(sx + Math.cos(ang) * rad, sy + Math.sin(ang) * rad);
    }
    ctx.closePath();
    ctx.fill();

    ctx.globalCompositeOperation = 'lighter';
    spots.forEach(([fx, fy], i) => {
      const sprite = this.glows[i % this.glows.length];
      if (sprite === undefined) return;
      ctx.globalAlpha = this.mood * (0.4 + 0.6 * Math.sin(t * 2.1 + i * 1.3) ** 2);
      const s = Math.max(16, h * 0.12);
      ctx.drawImage(sprite, fx * w - s / 2, fy * h - s / 2, s, s);
    });
    ctx.globalAlpha = this.mood * (0.7 + 0.3 * Math.sin(t * 1.7));
    const star = Math.max(30, h * 0.2);
    ctx.drawImage(this.gold, sx - star / 2, sy - star / 2, star, star);
    ctx.restore();
  }

  /**
   * A Santa hat in the fish's own coordinates: origin is the middle of the fish, +x is towards the head.
   * anchorX, anchorY are the middle of the head's top edge, relative to the middle of the fish.
   */
  drawHat(ctx: CanvasRenderingContext2D, anchorX: number, anchorY: number, size: number, wobble: number): void {
    if (this.mood <= 0.01) return;
    const hs = size;
    ctx.save();
    ctx.globalAlpha = Math.min(1, this.mood * 1.4);
    ctx.translate(anchorX, anchorY + hs * 0.08);
    ctx.rotate(-0.32 + wobble);
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(1, hs * 0.05);
    ctx.strokeStyle = '#8f1623';
    ctx.fillStyle = '#d62839';
    ctx.beginPath();
    ctx.moveTo(-hs * 0.48, 0);
    ctx.quadraticCurveTo(-hs * 0.5, -hs * 0.55, -hs * 0.68, -hs * 0.82);
    ctx.quadraticCurveTo(-hs * 0.1, -hs * 0.95, hs * 0.48, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Brim
    ctx.fillStyle = '#fbfbf7';
    ctx.strokeStyle = '#c9c9c2';
    ctx.beginPath();
    ctx.roundRect(-hs * 0.56, -hs * 0.11, hs * 1.12, hs * 0.24, hs * 0.12);
    ctx.fill();
    ctx.stroke();
    // Pompom
    ctx.beginPath();
    ctx.arc(-hs * 0.68, -hs * 0.82, hs * 0.13, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}
