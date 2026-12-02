import type { StoredFish } from './storage';

export type LivingFish = {
  id: string;
  name: string;
  src: string;
  image: HTMLImageElement;
  x: number;
  y: number;
  vx: number;
  vy: number;
  scale: number;
  phase: number;
  dart: number;
};

type Bubble = { x: number; y: number; r: number; speed: number; wobble: number };
type Plant = { x: number; height: number; width: number; segments: number; hue: number; phase: number };
type Rock = { x: number; y: number; rx: number; ry: number; shade: number };
type Food = { x: number; y: number; r: number; vy: number };
type Ray = { x: number; top: number; bottom: number; phase: number };

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function uid(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export class Fishtank {
  readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private width = 1;
  private height = 1;
  private sand = 70;
  private fishes: LivingFish[] = [];
  private food: Food[] = [];
  private bubbles: Bubble[] = [];
  private plants: Plant[] = [];
  private rocks: Rock[] = [];
  private rays: Ray[] = [];
  private lastTime: number | null = null;
  private time = 0;
  private raf = 0;
  private onChange: () => void;

  constructor(canvas: HTMLCanvasElement, onChange: () => void) {
    const ctx = canvas.getContext('2d');
    if (ctx === null) throw new Error('Could not open the tank canvas.');
    this.canvas = canvas;
    this.ctx = ctx;
    this.onChange = onChange;
    this.resize();
    window.addEventListener('resize', () => this.resize());
    canvas.addEventListener('pointerdown', (event) => this.onPointer(event));
  }

  get count(): number {
    return this.fishes.length;
  }

  getFish(): LivingFish[] {
    return this.fishes;
  }

  start(): void {
    const tick = (stamp: number): void => {
      const last = this.lastTime ?? stamp;
      const dt = Math.min(0.05, (stamp - last) / 1000);
      this.lastTime = stamp;
      this.time += dt;
      this.step(dt);
      this.draw();
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = Math.max(1, Math.round(rect.width));
    const cssH = Math.max(1, Math.round(rect.height));
    this.width = cssW;
    this.height = cssH;
    this.canvas.width = Math.round(cssW * dpr);
    this.canvas.height = Math.round(cssH * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.sand = Math.max(54, Math.round(cssH * 0.12));
    this.seedDecor();
    for (const fish of this.fishes) this.clampFish(fish);
  }

  addDrawnFish(input: { name: string; image: HTMLImageElement; src: string }): LivingFish {
    const fish = this.createFish(input, {
      nx: rand(0.18, 0.82),
      ny: rand(0.3, 0.7),
      vx: rand(36, 70) * (Math.random() < 0.5 ? -1 : 1),
      vy: rand(-12, 12),
      scale: this.scaleFor(input.image),
      phase: rand(0, Math.PI * 2),
    });
    this.fishes.push(fish);
    this.onChange();
    return fish;
  }

  restore(stored: StoredFish, image: HTMLImageElement): void {
    const fish = this.createFish(
      { name: stored.name, image, src: stored.src },
      {
        nx: stored.nx,
        ny: stored.ny,
        vx: stored.vx,
        vy: stored.vy,
        scale: stored.scale,
        phase: stored.phase,
      },
      stored.id,
    );
    this.fishes.push(fish);
    this.onChange();
  }

  clear(): void {
    this.fishes = [];
    this.food = [];
    this.onChange();
  }

  toStored(): StoredFish[] {
    return this.fishes.map((fish) => ({
      id: fish.id,
      name: fish.name,
      src: fish.src,
      nx: this.width <= 1 ? 0.5 : fish.x / this.width,
      ny: this.height <= 1 ? 0.5 : fish.y / this.height,
      vx: fish.vx,
      vy: fish.vy,
      scale: fish.scale,
      phase: fish.phase,
    }));
  }

  private createFish(
    input: { name: string; image: HTMLImageElement; src: string },
    pose: { nx: number; ny: number; vx: number; vy: number; scale: number; phase: number },
    id = uid(),
  ): LivingFish {
    const fish: LivingFish = {
      id,
      name: input.name,
      src: input.src,
      image: input.image,
      x: pose.nx * this.width,
      y: pose.ny * this.height,
      vx: pose.vx,
      vy: pose.vy,
      scale: pose.scale,
      phase: pose.phase,
      dart: 0,
    };
    this.clampFish(fish);
    return fish;
  }

  private scaleFor(image: HTMLImageElement): number {
    const target = Math.min(160, Math.max(72, this.width * 0.11));
    const longest = Math.max(image.width, image.height, 1);
    return target / longest;
  }

  private bounds(fish: LivingFish): { w: number; h: number } {
    return { w: fish.image.width * fish.scale, h: fish.image.height * fish.scale };
  }

  private clampFish(fish: LivingFish): void {
    const { w, h } = this.bounds(fish);
    const minX = w * 0.35;
    const maxX = this.width - w * 0.35;
    const minY = h * 0.45 + 16;
    const maxY = this.height - this.sand - h * 0.3;
    fish.x = Math.min(Math.max(fish.x, minX), Math.max(minX, maxX));
    fish.y = Math.min(Math.max(fish.y, minY), Math.max(minY, maxY));
  }

  private seedDecor(): void {
    this.bubbles = Array.from({ length: 28 }, () => ({
      x: rand(0, this.width),
      y: rand(0, this.height),
      r: rand(1.5, 5.5),
      speed: rand(16, 42),
      wobble: rand(0, Math.PI * 2),
    }));
    this.plants = [
      { x: this.width * 0.08, height: this.height * 0.42, width: 9, segments: 8, hue: 130, phase: 0.2 },
      { x: this.width * 0.16, height: this.height * 0.55, width: 12, segments: 10, hue: 145, phase: 1.1 },
      { x: this.width * 0.22, height: this.height * 0.36, width: 8, segments: 7, hue: 120, phase: 2.2 },
      { x: this.width * 0.78, height: this.height * 0.48, width: 11, segments: 9, hue: 138, phase: 0.7 },
      { x: this.width * 0.86, height: this.height * 0.62, width: 13, segments: 11, hue: 152, phase: 1.8 },
      { x: this.width * 0.93, height: this.height * 0.4, width: 8, segments: 8, hue: 126, phase: 2.8 },
    ];
    this.rocks = [
      { x: this.width * 0.3, y: 0, rx: 38, ry: 18, shade: 0.22 },
      { x: this.width * 0.38, y: 8, rx: 22, ry: 12, shade: 0.3 },
      { x: this.width * 0.62, y: 4, rx: 44, ry: 16, shade: 0.18 },
    ];
    this.rays = Array.from({ length: 5 }, (_, i) => ({
      x: this.width * (0.15 + i * 0.18),
      top: 40 + i * 10,
      bottom: 160 + i * 30,
      phase: i * 0.9,
    }));
  }

  private onPointer(event: PointerEvent): void {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    const rect = this.canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const hit = this.hitFish(x, y);
    if (hit !== null) {
      const dx = hit.x - x;
      const dy = hit.y - y;
      const len = Math.hypot(dx, dy) || 1;
      hit.vx = (dx / len) * 260 + hit.vx * 0.2;
      hit.vy = (dy / len) * 180 + hit.vy * 0.2;
      hit.dart = 0.7;
      return;
    }
    if (y < this.height - this.sand * 0.45) {
      this.food.push({ x, y, r: 4.5, vy: 22 });
      if (this.food.length > 18) this.food.shift();
    }
  }

  private hitFish(x: number, y: number): LivingFish | null {
    for (let i = this.fishes.length - 1; i >= 0; i -= 1) {
      const fish = this.fishes[i];
      if (fish === undefined) continue;
      const { w, h } = this.bounds(fish);
      if (Math.abs(x - fish.x) <= w * 0.55 && Math.abs(y - fish.y) <= h * 0.55) return fish;
    }
    return null;
  }

  private step(dt: number): void {
    const waterTop = 18;
    for (const fish of this.fishes) {
      const { w, h } = this.bounds(fish);
      const cruise = 48 + (fish.phase % 1) * 20;
      if (fish.dart > 0) {
        fish.dart = Math.max(0, fish.dart - dt);
      } else {
        const target = Math.sign(fish.vx || 1) * cruise;
        fish.vx += (target - fish.vx) * Math.min(1, dt * 1.6);
        fish.vy += Math.sin(this.time * 1.2 + fish.phase) * 8 * dt;
        fish.vy *= 1 - Math.min(1, dt * 0.7);
      }

      // Nibble nearby food
      let nearest: Food | null = null;
      let nearestDist = 140;
      for (const flake of this.food) {
        const d = Math.hypot(flake.x - fish.x, flake.y - fish.y);
        if (d < nearestDist) {
          nearest = flake;
          nearestDist = d;
        }
      }
      if (nearest !== null && fish.dart <= 0) {
        fish.vx += ((nearest.x - fish.x) / Math.max(20, nearestDist)) * 90 * dt;
        fish.vy += ((nearest.y - fish.y) / Math.max(20, nearestDist)) * 90 * dt;
        if (nearestDist < Math.max(18, w * 0.35)) {
          this.food = this.food.filter((item) => item !== nearest);
        }
      }

      fish.x += fish.vx * dt;
      fish.y += fish.vy * dt;

      const minX = w * 0.35;
      const maxX = this.width - w * 0.35;
      const minY = h * 0.45 + waterTop;
      const maxY = this.height - this.sand - h * 0.3;
      if (fish.x < minX && fish.vx < 0) {
        fish.x = minX;
        fish.vx = Math.abs(fish.vx);
      } else if (fish.x > maxX && fish.vx > 0) {
        fish.x = maxX;
        fish.vx = -Math.abs(fish.vx);
      }
      if (fish.y < minY && fish.vy < 0) {
        fish.y = minY;
        fish.vy = Math.abs(fish.vy) * 0.4;
      } else if (fish.y > maxY && fish.vy > 0) {
        fish.y = maxY;
        fish.vy = -Math.abs(fish.vy) * 0.4;
      }
    }

    for (const flake of this.food) {
      flake.y += flake.vy * dt;
      flake.x += Math.sin(this.time * 3 + flake.x) * 8 * dt;
      flake.vy = Math.min(36, flake.vy + 10 * dt);
      const floor = this.height - this.sand + 8;
      if (flake.y > floor) flake.y = floor;
    }

    for (const bubble of this.bubbles) {
      bubble.y -= bubble.speed * dt;
      bubble.x += Math.sin(this.time * 1.5 + bubble.wobble) * 10 * dt;
      if (bubble.y < -8) {
        bubble.y = this.height - this.sand + rand(0, 20);
        bubble.x = rand(0, this.width);
      }
    }
  }

  private draw(): void {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const t = this.time;

    const water = ctx.createLinearGradient(0, 0, 0, h);
    water.addColorStop(0, '#164b5c');
    water.addColorStop(0.45, '#0d3c4c');
    water.addColorStop(0.8, '#0a2c3a');
    water.addColorStop(1, '#071f29');
    ctx.fillStyle = water;
    ctx.fillRect(0, 0, w, h);

    // Light rays
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const ray of this.rays) {
      const sway = Math.sin(t * 0.35 + ray.phase) * 28;
      ctx.beginPath();
      ctx.moveTo(ray.x + sway - ray.top / 2, 0);
      ctx.lineTo(ray.x + sway + ray.top / 2, 0);
      ctx.lineTo(ray.x + sway * 1.4 + ray.bottom / 2, h);
      ctx.lineTo(ray.x + sway * 1.4 - ray.bottom / 2, h);
      ctx.closePath();
      const glow = ctx.createLinearGradient(0, 0, 0, h);
      glow.addColorStop(0, 'rgba(255, 236, 180, 0.16)');
      glow.addColorStop(0.5, 'rgba(180, 220, 255, 0.05)');
      glow.addColorStop(1, 'rgba(180, 220, 255, 0)');
      ctx.fillStyle = glow;
      ctx.fill();
    }
    ctx.restore();

    // Surface shimmer
    ctx.fillStyle = 'rgba(246, 236, 214, 0.1)';
    ctx.fillRect(0, 0, w, 16);
    ctx.beginPath();
    ctx.strokeStyle = 'rgba(246, 236, 214, 0.22)';
    ctx.lineWidth = 2;
    ctx.moveTo(0, 14);
    for (let x = 0; x <= w; x += 16) {
      ctx.lineTo(x, 14 + Math.sin(t * 1.4 + x / 40) * 2);
    }
    ctx.stroke();

    this.drawPlants(0.65, 0.45);
    this.drawSand();

    for (const flake of this.food) {
      ctx.beginPath();
      ctx.fillStyle = '#e8c872';
      ctx.arc(flake.x, flake.y, flake.r, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const fish of this.fishes) this.drawFish(fish, t);

    this.drawPlants(1, 1);

    for (const fish of this.fishes) this.drawName(fish);

    // Bubbles
    for (const bubble of this.bubbles) {
      const bx = bubble.x + Math.sin(t * 1.2 + bubble.wobble) * 3;
      ctx.beginPath();
      ctx.strokeStyle = 'rgba(246, 236, 214, 0.55)';
      ctx.fillStyle = 'rgba(200, 230, 255, 0.12)';
      ctx.lineWidth = 1;
      ctx.arc(bx, bubble.y, bubble.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  private drawSand(): void {
    const ctx = this.ctx;
    const y = this.height - this.sand;
    const sand = ctx.createLinearGradient(0, y, 0, this.height);
    sand.addColorStop(0, '#d7b388');
    sand.addColorStop(0.4, '#c49a68');
    sand.addColorStop(1, '#8d6a3e');
    ctx.fillStyle = sand;
    ctx.beginPath();
    ctx.moveTo(0, this.height);
    ctx.lineTo(0, y + 10);
    for (let x = 0; x <= this.width; x += 18) {
      ctx.lineTo(x, y + Math.sin(x / 28) * 5);
    }
    ctx.lineTo(this.width, this.height);
    ctx.closePath();
    ctx.fill();

    for (const rock of this.rocks) {
      ctx.beginPath();
      ctx.fillStyle = `rgba(56, 46, 38, ${0.55 + rock.shade})`;
      ctx.ellipse(rock.x, y + this.sand * 0.28 + rock.y, rock.rx, rock.ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawPlants(alpha: number, scale: number): void {
    const ctx = this.ctx;
    const base = this.height - this.sand + 8;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.lineCap = 'round';
    for (const plant of this.plants) {
      ctx.strokeStyle = `hsla(${plant.hue}, 42%, 28%, 0.9)`;
      ctx.lineWidth = plant.width * scale;
      ctx.beginPath();
      ctx.moveTo(plant.x, base);
      for (let i = 1; i <= plant.segments; i += 1) {
        const p = i / plant.segments;
        const y = base - plant.height * scale * p;
        const sway = Math.sin(this.time * 0.9 + plant.phase + i * 0.45) * (6 + i * 3.4) * scale;
        ctx.lineTo(plant.x + sway, y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawFish(fish: LivingFish, t: number): void {
    const ctx = this.ctx;
    const { w, h } = this.bounds(fish);
    const facing = fish.vx >= 0 ? 1 : -1;
    const speed = Math.min(1.6, Math.hypot(fish.vx, fish.vy) / 80);
    const wag = Math.sin(t * (7 + speed * 4) + fish.phase) * 0.18 * (0.7 + speed);
    const bob = Math.sin(t * 1.6 + fish.phase) * 3;
    const tilt = Math.sin(t * 2.2 + fish.phase) * 0.08 + Math.atan2(fish.vy, Math.abs(fish.vx) + 1) * 0.25;

    ctx.save();
    ctx.translate(fish.x, fish.y + bob);
    ctx.scale(facing, 1);
    ctx.rotate(tilt);
    ctx.transform(1, 0, wag, 1, 0, 0);
    ctx.drawImage(fish.image, -w / 2, -h / 2, w, h);
    ctx.restore();
  }

  private drawName(fish: LivingFish): void {
    if (fish.name === '') return;
    const { h } = this.bounds(fish);
    const ctx = this.ctx;
    ctx.save();
    ctx.font = '600 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(246, 236, 214, 0.88)';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
    ctx.shadowBlur = 6;
    ctx.fillText(fish.name, fish.x, fish.y + h * 0.55 + 8);
    ctx.restore();
  }
}
