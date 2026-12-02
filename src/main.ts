import './style.css';
import { setupDrawModal } from './draw-modal';
import { defaultRoster, makeDefaultFish } from './fish-art';
import { loadImage } from './crop';
import { loadTank, saveTank } from './storage';
import { Fishtank } from './tank';

const app = document.querySelector<HTMLElement>('#app');
if (app === null) throw new Error('Missing #app in index.html');

const tankCanvas = document.querySelector('#tank');
if (!(tankCanvas instanceof HTMLCanvasElement)) throw new Error('Missing #tank');

const fishCount = document.querySelector('#fish-count');
if (!(fishCount instanceof HTMLParagraphElement)) throw new Error('Missing #fish-count');

const emptyHint = document.querySelector('#empty-hint');
if (!(emptyHint instanceof HTMLParagraphElement)) throw new Error('Missing #empty-hint');

const drawBtn = document.querySelector('#draw-btn');
const clearBtn = document.querySelector('#clear-tank-btn');
if (!(drawBtn instanceof HTMLButtonElement) || !(clearBtn instanceof HTMLButtonElement)) {
  throw new Error('Missing tank buttons');
}

const updateHud = (): void => {
  const count = tank.count;
  fishCount.dataset.count = String(count);
  fishCount.textContent = count === 1 ? '1 fish' : `${count} fish`;
  emptyHint.hidden = count !== 0;
  saveTank({ v: 1, fish: tank.toStored() });
};

const tank = new Fishtank(tankCanvas, updateHud);
const drawModal = setupDrawModal((drawn) => {
  tank.addDrawnFish(drawn);
});

drawBtn.addEventListener('click', () => drawModal.open());

clearBtn.addEventListener('click', () => {
  if (tank.count === 0) return;
  const ok = window.confirm('Remove all fish from the tank?');
  if (!ok) return;
  tank.clear();
});

const boot = async (): Promise<void> => {
  const saved = loadTank();
  if (saved === 'missing') {
    for (const item of defaultRoster) {
      const fish = await makeDefaultFish(item.kind, item.name);
      tank.addDrawnFish(fish);
    }
  } else {
    for (const item of saved.fish) {
      try {
        const image = await loadImage(item.src);
        tank.restore(item, image);
      } catch {
        // Skip a saved fish that can no longer be decoded.
      }
    }
  }
  updateHud();
  tank.start();
};

void boot();

// Used by the local headless test.
Object.defineProperty(window, '__fishtank', {
  value: {
    get count() {
      return tank.count;
    },
  },
  configurable: true,
});
