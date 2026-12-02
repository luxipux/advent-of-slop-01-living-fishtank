import { Festive } from './festive';
import { analyzeFish, findHead, type Traits } from './personality';
import type { StoredFish } from './storage';

export type LivingFish = {
  id: string;
  name: string;
  src: string;
  image: HTMLImageElement;
  size: number;
  traits: Traits;
  /** Where the top of the head is, as fractions of the picture. */
  head: { x: number; y: number };
  x: number;
  y: number;
  vx: number;
  vy: number;
  scale: number;
  phase: number;
  dart: number;
  /** Index of the plant a shy fish hangs around. */
  hideout: number;
  /** 1 = swimming right, -1 = left. Kept while the fish hovers still. */
  facing: 1 | -1;
};

type Bubble = { x: number; y: number; r: number; speed: number; wobble: number };
type Plant = { x: number; height: number; width: number; segments: number; hue: number; phase: number };
type Rock = { x: number; y: number; rx: number; ry: number; shade: number };
type Food = { x: number; y: number; r: number; vy: number };
type Ray = { x: number; top: number; bottom: number; phase: number };

export type TankHooks = {
  onChange: () => void;
  /** Called with the selected fish (or null) when the selection changes. */
  onSelect: (fish: LivingFish | null) => void;
  /** Called every frame while a fish is selected, with the point just above its head (CSS px). */
  onTrack: (fish: LivingFish, x: number, y: number) => void;
};

type NewFish = { name: string; image: HTMLImageElement; src: string; size: number; traits?: Traits };

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function uid(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export class Fishtank {
  readonly canvas: HTMLCanvasElement;
  readonly festive = new Festive();
  private readonly ctx: CanvasRenderingContext2D;
  private readonly hooks: TankHooks;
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
  private selected: LivingFish | null = null;

  constructor(canvas: HTMLCanvasElement, hooks: TankHooks) {
    const ctx = canvas.getContext('2d');
    if (ctx === null) throw new Error('Could not open the tank canvas.');
    this.canvas = canvas;
    this.ctx = ctx;
    this.hooks = hooks;
    this.resize();
    window.addEventListener('resize', () => this.resize());
    canvas.addEventListener('pointerdown', (event) => this.onPointer(event));
  }

  get count(): number {
    return this.fishes.length;
  }

  get christmas(): boolean {
    return this.festive.enabled;
  }

  getFish(): LivingFish[] {
    return this.fishes;
  }

  get selection(): LivingFish | null {
    return this.selected;
  }

  setChristmas(on: boolean, instant = false): void {
    this.festive.set(on, instant);
  }

  start(): void {
    const tick = (stamp: number): void => {
      const last = this.lastTime ?? stamp;
      const dt = Math.min(0.05, (stamp - last) / 1000);
      this.lastTime = stamp;
      this.time += dt;
      this.step(dt);
      this.draw();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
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
    this.festive.seed(cssW, cssH);
    for (const fish of this.fishes) this.clampFish(fish);
  }

  addFish(input: NewFish): LivingFish {
    const fish = this.createFish(input, {
      nx: rand(0.18, 0.82),
      ny: rand(0.3, 0.7),
      vx: rand(36, 70) * (Math.random() < 0.5 ? -1 : 1),
      vy: rand(-12, 12),
      scale: this.scaleFor(input.image, input.size),
      phase: rand(0, Math.PI * 2),
    });
    this.fishes.push(fish);
    this.hooks.onChange();
    return fish;
  }

  /** Puts back a saved fish. Does not call onChange; the caller saves once when all are back. */
  restore(stored: StoredFish, image: HTMLImageElement): void {
    const size = stored.size ?? stored.traits?.size ?? 0.5;
    const fish = this.createFish(
      { name: stored.name, image, src: stored.src, size, traits: stored.traits },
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
  }

  clear(): void {
    this.fishes = [];
    this.food = [];
    this.select(null);
    this.hooks.onChange();
  }

  select(fish: LivingFish | null): void {
    if (this.selected === fish) return;
    this.selected = fish;
    this.hooks.onSelect(fish);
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
      size: fish.size,
      traits: fish.traits,
    }));
  }

  private createFish(
    input: NewFish,
    pose: { nx: number; ny: number; vx: number; vy: number; scale: number; phase: number },
    id = uid(),
  ): LivingFish {
    const traits = input.traits ?? analyzeFish(input.image, input.size);
    const fish: LivingFish = {
      id,
      name: input.name,
      src: input.src,
      image: input.image,
      size: input.size,
      traits,
      head: findHead(input.image),
      x: pose.nx * this.width,
      y: pose.ny * this.height,
      vx: pose.vx,
      vy: pose.vy,
      scale: pose.scale,
      phase: pose.phase,
      dart: 0,
      hideout: Math.floor(Math.random() * Math.max(1, this.plants.length)),
      facing: pose.vx >= 0 ? 1 : -1,
    };
    this.clampFish(fish);
    return fish;
  }

  /** Bigger drawings become bigger fish. */
  private scaleFor(image: HTMLImageElement, size: number): number {
    const base = Math.min(160, Math.max(72, this.width * 0.11));
    const target = Math.max(56, base * (0.65 + 0.75 * Math.min(1, Math.max(0.1, size))));
    const longest = Math.max(image.width, image.height, 1);
    return target / longest;
  }

  private bounds(fish: LivingFish): { w: number; h: number } {
    return { w: fish.image.width * fish.scale, h: fish.image.height * fish.scale };
  }

  private limits(fish: LivingFish): { minX: number; maxX: number; minY: number; maxY: number } {
    const { w, h } = this.bounds(fish);
    const minX = w * 0.35;
    const minY = h * 0.45 + 24;
    return {
      minX,
      maxX: Math.max(minX, this.width - w * 0.35),
      minY,
      maxY: Math.max(minY, this.height - this.sand - h * 0.3),
    };
  }

  private clampFish(fish: LivingFish): void {
    const l = this.limits(fish);
    fish.x = Math.min(Math.max(fish.x, l.minX), l.maxX);
    fish.y = Math.min(Math.max(fish.y, l.minY), l.maxY);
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
      { x: this.width * 0.8, height: this.height * 0.48, width: 11, segments: 9, hue: 138, phase: 0.7 },
      { x: this.width * 0.88, height: this.height * 0.62, width: 13, segments: 11, hue: 152, phase: 1.8 },
      { x: this.width * 0.94, height: this.height * 0.4, width: 8, segments: 8, hue: 126, phase: 2.8 },
    ];
    this.rocks = [
      { x: this.width * 0.3, y: 0, rx: 38, ry: 18, shade: 0.22 },
      { x: this.width * 0.38, y: 8, rx: 22, ry: 12, shade: 0.3 },
      { x: this.width * 0.53, y: 4, rx: 44, ry: 16, shade: 0.18 },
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
      hit.vx = (dx / len) * 260 * hit.traits.flee + hit.vx * 0.2;
      hit.vy = (dy / len) * 180 * hit.traits.flee + hit.vy * 0.2;
      hit.dart = 0.7 * hit.traits.flee;
      this.select(hit);
      return;
    }
    this.select(null);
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
      if (Math.abs(x - fish.x) <= w * 0.6 && Math.abs(y - fish.y) <= h * 0.6) return fish;
    }
    return null;
  }

  private step(dt: number): void {
    this.festive.update(dt);
    for (const fish of this.fishes) this.stepFish(fish, dt);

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

  private stepFish(fish: LivingFish, dt: number): void {
    const tr = fish.traits;
    const { w } = this.bounds(fish);
    const l = this.limits(fish);
    const cruise = (48 + (fish.phase % 1) * 20) * tr.speed;

    if (fish.dart > 0) {
      fish.dart = Math.max(0, fish.dart - dt);
    } else if (fish === this.selected) {
      // Hold still while its info bubble is open, so the Share button is easy to hit.
      const calm = Math.min(1, dt * 3.5);
      fish.vx -= fish.vx * calm;
      fish.vy -= fish.vy * calm;
      if (Math.abs(fish.vx) < 2) fish.vx = 0;
      if (Math.abs(fish.vy) < 2) fish.vy = 0;
    } else {
      let dir = Math.sign(fish.vx || 1);
      if (tr.hides) {
        const plant = this.plants[fish.hideout];
        if (plant !== undefined && Math.abs(fish.x - plant.x) > 110) dir = Math.sign(plant.x - fish.x);
      } else if (tr.school) {
        let sx = 0;
        let sy = 0;
        let n = 0;
        for (const other of this.fishes) {
          if (other === fish || !other.traits.school) continue;
          if (Math.hypot(other.x - fish.x, other.y - fish.y) > 340) continue;
          sx += other.x;
          sy += other.y;
          n += 1;
        }
        if (n > 0) {
          const cx = sx / n;
          const cy = sy / n;
          if (Math.abs(cx - fish.x) > 90) dir = Math.sign(cx - fish.x);
          fish.vy += (cy - fish.y) * 0.25 * dt;
        }
      }
      let target = dir * cruise;
      if (tr.playful) target *= 1 + 0.45 * Math.sin(this.time * 3 + fish.phase);
      fish.vx += (target - fish.vx) * Math.min(1, dt * 1.6);
      fish.vy += Math.sin(this.time * 1.2 + fish.phase) * 8 * dt;
      if (tr.playful) fish.vy += Math.sin(this.time * 2.6 + fish.phase) * 160 * dt;
      if (tr.depth !== null) {
        const wanted = l.minY + (l.maxY - l.minY) * tr.depth;
        fish.vy += (wanted - fish.y) * 0.12 * dt;
      }
      fish.vy *= 1 - Math.min(1, dt * 0.7);
    }

    // Food: greedy fish notice it from further away and swim harder.
    let nearest: Food | null = null;
    let nearestDist = tr.foodRange;
    for (const flake of this.food) {
      const d = Math.hypot(flake.x - fish.x, flake.y - fish.y);
      if (d < nearestDist) {
        nearest = flake;
        nearestDist = d;
      }
    }
    if (nearest !== null && fish.dart <= 0) {
      const pull = 90 * tr.foodBoost;
      fish.vx += ((nearest.x - fish.x) / Math.max(20, nearestDist)) * pull * dt;
      fish.vy += ((nearest.y - fish.y) / Math.max(20, nearestDist)) * pull * dt;
      if (nearestDist < Math.max(18, w * 0.35)) {
        const eaten = nearest;
        this.food = this.food.filter((item) => item !== eaten);
      }
    }

    fish.vx = Math.max(-340, Math.min(340, fish.vx));
    if (Math.abs(fish.vx) > 4) fish.facing = fish.vx > 0 ? 1 : -1;
    fish.x += fish.vx * dt;
    fish.y += fish.vy * dt;

    if (fish.x < l.minX && fish.vx < 0) {
      fish.x = l.minX;
      fish.vx = Math.abs(fish.vx);
    } else if (fish.x > l.maxX && fish.vx > 0) {
      fish.x = l.maxX;
      fish.vx = -Math.abs(fish.vx);
    }
    if (fish.y < l.minY && fish.vy < 0) {
      fish.y = l.minY;
      fish.vy = Math.abs(fish.vy) * 0.4;
    } else if (fish.y > l.maxY && fish.vy > 0) {
      fish.y = l.maxY;
      fish.vy = -Math.abs(fish.vy) * 0.4;
    }
  }

  private draw(): void {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const t = this.time;
    const mood = this.festive.mood;

    const water = ctx.createLinearGradient(0, 0, 0, h);
    water.addColorStop(0, '#164b5c');
    water.addColorStop(0.45, '#0d3c4c');
    water.addColorStop(0.8, '#0a2c3a');
    water.addColorStop(1, '#071f29');
    ctx.fillStyle = water;
    ctx.fillRect(0, 0, w, h);
    this.festive.nightOverlay(ctx, w, h);

    // Light rays, dimmer at night
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = 1 - 0.72 * mood;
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
    this.festive.drawSurfaceSnow(ctx, w, t);

    this.drawPlants(0.65, 0.45);
    this.drawSand();
    this.festive.drawTree(ctx, w * 0.67, h - this.sand + 10, Math.min(h * 0.27, 170), t);

    for (const flake of this.food) {
      ctx.beginPath();
      ctx.fillStyle = '#e8c872';
      ctx.arc(flake.x, flake.y, flake.r, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const fish of this.fishes) this.drawFish(fish, t);

    this.drawPlants(1, 1);

    for (const fish of this.fishes) this.drawLabel(fish);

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

    this.festive.drawSnow(ctx);
    this.festive.drawLights(ctx, w, t);

    if (this.selected !== null) {
      const { h: fh } = this.bounds(this.selected);
      this.hooks.onTrack(this.selected, this.selected.x, this.selected.y - fh * 0.5 - (mood > 0.2 ? 28 : 10));
    }
  }

  private drawSand(): void {
    const ctx = this.ctx;
    const y = this.height - this.sand;
    const sand = ctx.createLinearGradient(0, y, 0, this.height);
    sand.addColorStop(0, '#d7b388');
    sand.addColorStop(0.4, '#c49a68');
    sand.addColorStop(1, '#8d6a3e');
    ctx.save();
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
    // Darker sand at night
    if (this.festive.mood > 0.01) {
      ctx.globalAlpha = this.festive.mood * 0.5;
      ctx.fillStyle = '#071826';
      ctx.fill();
    }
    ctx.restore();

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
    const light = 28 - this.festive.mood * 3;
    for (const plant of this.plants) {
      ctx.strokeStyle = `hsla(${plant.hue}, 42%, ${light}%, 0.9)`;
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
    const facing = fish.facing;
    const speed = Math.min(1.6, Math.hypot(fish.vx, fish.vy) / 80);
    const wag = Math.sin(t * (7 + speed * 4) + fish.phase) * 0.18 * (0.7 + speed);
    const bob = Math.sin(t * 1.6 + fish.phase) * 3;
    const tilt =
      Math.sin(t * 2.2 + fish.phase) * 0.08 +
      Math.atan2(fish.vy, Math.abs(fish.vx) + 1) * (fish.traits.playful ? 0.6 : 0.25);

    ctx.save();
    ctx.translate(fish.x, fish.y + bob);
    ctx.scale(facing, 1);
    ctx.rotate(tilt);
    ctx.save();
    ctx.transform(1, 0, wag, 1, 0, 0);
    ctx.drawImage(fish.image, -w / 2, -h / 2, w, h);
    ctx.restore();
    if (this.festive.mood > 0.01) {
      const hat = Math.min(46, Math.max(16, Math.min(w, h) * 0.62));
      this.festive.drawHat(
        ctx,
        (fish.head.x - 0.5) * w,
        (fish.head.y - 0.5) * h,
        hat,
        Math.sin(t * 3 + fish.phase) * 0.06,
      );
    }
    ctx.restore();
  }

  private drawLabel(fish: LivingFish): void {
    const ctx = this.ctx;
    const { h } = this.bounds(fish);
    const y = fish.y + h * 0.55 + 10;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = 6;
    let line = y;
    if (fish.name !== '') {
      ctx.font = '650 11px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(246, 236, 214, 0.92)';
      ctx.fillText(fish.name, fish.x, line);
      line += 12;
    }
    ctx.font = '600 9.5px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(242, 199, 107, 0.92)';
    ctx.fillText(fish.traits.tag, fish.x, line);
    ctx.restore();
  }
}
