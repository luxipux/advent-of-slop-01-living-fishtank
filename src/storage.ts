import type { Traits } from './personality';

export type StoredFish = {
  id: string;
  name: string;
  src: string;
  nx: number;
  ny: number;
  vx: number;
  vy: number;
  scale: number;
  phase: number;
  /** Older saves do not have these; they are derived from the picture on load. */
  size?: number;
  traits?: Traits;
};

export type TankSave = {
  v: 1;
  fish: StoredFish[];
};

const KEY = 'aos-01-living-fishtank';
const XMAS_KEY = 'aos-01-christmas';
const SEEN_KEY = 'aos-01-seen-links';

export function loadTank(): TankSave | 'missing' {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw === null) return 'missing';
    const data = JSON.parse(raw) as TankSave;
    if (data.v !== 1 || !Array.isArray(data.fish)) return 'missing';
    return data;
  } catch {
    return 'missing';
  }
}

/** Returns false when the browser refused (storage full or blocked). The tank keeps working either way. */
export function saveTank(save: TankSave): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
    return true;
  } catch {
    return false;
  }
}

export function loadXmas(): boolean | null {
  try {
    const raw = localStorage.getItem(XMAS_KEY);
    return raw === 'on' ? true : raw === 'off' ? false : null;
  } catch {
    return null;
  }
}

export function saveXmas(on: boolean): void {
  try {
    localStorage.setItem(XMAS_KEY, on ? 'on' : 'off');
  } catch {
    // ignore
  }
}

export function loadSeen(): string[] {
  try {
    const raw = localStorage.getItem(SEEN_KEY);
    if (raw === null) return [];
    const list = JSON.parse(raw) as unknown;
    return Array.isArray(list) ? list.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

export function saveSeen(list: string[]): void {
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify(list.slice(-60)));
  } catch {
    // ignore
  }
}
