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
};

export type TankSave = {
  v: 1;
  fish: StoredFish[];
};

const KEY = 'aos-01-living-fishtank';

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

export function saveTank(save: TankSave): void {
  localStorage.setItem(KEY, JSON.stringify(save));
}
