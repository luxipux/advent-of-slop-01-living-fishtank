import './style.css';
import { loadImage } from './crop';
import { setupDrawModal } from './draw-modal';
import { defaultRoster, makeDefaultFish } from './fish-art';
import { makeRandomFish, makeRandomSchool } from './random-fish';
import { buildLink, clearHash, decodeFish, encodeFish, hashId, readSharedPayload } from './share';
import { loadSeen, loadTank, loadXmas, saveSeen, saveTank, saveXmas } from './storage';
import { Fishtank, type LivingFish } from './tank';

function need<T extends HTMLElement>(id: string, ctor: { new (): T }): T {
  const node = document.getElementById(id);
  if (!(node instanceof ctor)) throw new Error(`Missing #${id} in index.html`);
  return node;
}

const tankCanvas = need('tank', HTMLCanvasElement);
const fishCount = need('fish-count', HTMLParagraphElement);
const emptyHint = need('empty-hint', HTMLDivElement);
const drawBtn = need('draw-btn', HTMLButtonElement);
const randomBtn = need('random-btn', HTMLButtonElement);
const clearBtn = need('clear-tank-btn', HTMLButtonElement);
const xmasBtn = need('xmas-btn', HTMLButtonElement);
const xmasLabel = need('xmas-label', HTMLSpanElement);
const emptyDrawBtn = need('empty-draw-btn', HTMLButtonElement);
const emptyRandomBtn = need('empty-random-btn', HTMLButtonElement);
const bubble = need('fish-bubble', HTMLDivElement);
const bubbleName = need('bubble-name', HTMLElement);
const bubbleTag = need('bubble-tag', HTMLElement);
const bubbleBlurb = need('bubble-blurb', HTMLParagraphElement);
const shareBtn = need('share-btn', HTMLButtonElement);
const bubbleClose = need('bubble-close', HTMLButtonElement);
const toastEl = need('toast', HTMLDivElement);

let toastTimer = 0;
const toast = (message: string): void => {
  toastEl.textContent = message;
  toastEl.hidden = false;
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toastEl.hidden = true;
  }, 4200);
};

let bubbleTimer = 0;
const armBubbleTimer = (): void => {
  window.clearTimeout(bubbleTimer);
  bubbleTimer = window.setTimeout(() => tank.select(null), 12000);
};

const updateHud = (): void => {
  const count = tank.count;
  fishCount.dataset.count = String(count);
  fishCount.textContent = count === 1 ? '1 fish' : `${count} fish`;
  emptyHint.hidden = count !== 0;
  if (!saveTank({ v: 1, fish: tank.toStored() })) {
    toast('Could not save the tank: the browser storage is full.');
  }
};

const tank: Fishtank = new Fishtank(tankCanvas, {
  onChange: () => updateHud(),
  onSelect: (fish) => {
    if (fish === null) {
      bubble.hidden = true;
      window.clearTimeout(bubbleTimer);
      return;
    }
    bubbleName.textContent = fish.name === '' ? 'Unnamed fish' : fish.name;
    bubbleTag.textContent = fish.traits.tag;
    bubbleBlurb.textContent = fish.traits.blurb;
    bubble.hidden = false;
    armBubbleTimer();
  },
  onTrack: (_fish, x, y) => {
    const scene = bubble.parentElement;
    const sceneWidth = scene?.clientWidth ?? window.innerWidth;
    const half = bubble.offsetWidth / 2;
    const left = Math.min(Math.max(x, half + 8), sceneWidth - half - 8);
    bubble.style.left = `${Math.round(left)}px`;
    bubble.style.top = `${Math.round(Math.max(bubble.offsetHeight + 8, y))}px`;
  },
});

const drawModal = setupDrawModal((drawn) => {
  const fish = tank.addFish(drawn);
  tank.select(fish);
});

const addRandom = async (count: number): Promise<void> => {
  randomBtn.disabled = true;
  emptyRandomBtn.disabled = true;
  try {
    if (count <= 1) {
      const fish = tank.addFish(await makeRandomFish());
      tank.select(fish);
      return;
    }
    const school = await makeRandomSchool(count);
    let last = null as ReturnType<typeof tank.addFish> | null;
    for (const drawn of school) last = tank.addFish(drawn);
    if (last !== null) tank.select(last);
    toast(`${count} fish swam in!`);
  } catch {
    toast('Could not draw a random fish.');
  } finally {
    randomBtn.disabled = false;
    emptyRandomBtn.disabled = false;
  }
};

drawBtn.addEventListener('click', () => drawModal.open());
emptyDrawBtn.addEventListener('click', () => drawModal.open());
emptyRandomBtn.addEventListener('click', () => void addRandom(1));

let longPress = false;
let pressTimer = 0;
const clearPress = (): void => window.clearTimeout(pressTimer);
randomBtn.addEventListener('pointerdown', (event) => {
  if (event.button !== 0 && event.pointerType === 'mouse') return;
  longPress = false;
  pressTimer = window.setTimeout(() => {
    longPress = true;
    void addRandom(5);
  }, 550);
});
randomBtn.addEventListener('pointerup', clearPress);
randomBtn.addEventListener('pointercancel', clearPress);
randomBtn.addEventListener('pointerleave', clearPress);
randomBtn.addEventListener('contextmenu', (event) => event.preventDefault());
randomBtn.addEventListener('click', (event) => {
  if (longPress) {
    event.preventDefault();
    longPress = false;
    return;
  }
  void addRandom(1);
});

clearBtn.addEventListener('click', () => {
  if (tank.count === 0) return;
  if (!window.confirm('Remove all fish from the tank?')) return;
  saveSeen([]);
  tank.clear();
});

bubbleClose.addEventListener('click', () => tank.select(null));

// Christmas: on by default in December, and the visitor's own choice wins after that.
const paintXmasButton = (): void => {
  const label = tank.christmas ? 'Christmas: on' : 'Christmas: off';
  xmasBtn.setAttribute('aria-pressed', String(tank.christmas));
  xmasBtn.setAttribute('aria-label', label);
  xmasLabel.textContent = label;
};
tank.setChristmas(loadXmas() ?? new Date().getMonth() === 11, true);
paintXmasButton();
xmasBtn.addEventListener('click', () => {
  tank.setChristmas(!tank.christmas);
  saveXmas(tank.christmas);
  paintXmasButton();
});

// Sharing
const linkFor = async (fish: LivingFish): Promise<string> =>
  buildLink(await encodeFish({ name: fish.name, image: fish.image, size: fish.size }));

const copyText = async (text: string): Promise<boolean> => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
};

shareBtn.addEventListener('click', () => {
  const fish = tank.selection;
  if (fish === null) return;
  armBubbleTimer();
  shareBtn.disabled = true;
  void (async () => {
    try {
      const url = await linkFor(fish);
      const who = fish.name === '' ? 'my fish' : fish.name;
      if (typeof navigator.share === 'function') {
        try {
          await navigator.share({ title: 'Living fishtank', text: `Let ${who} swim in your tank!`, url });
          return;
        } catch (error) {
          if (error instanceof DOMException && error.name === 'AbortError') return;
          // Any other failure: fall through to copying the link.
        }
      }
      if (await copyText(url)) {
        toast('Link copied. Send it to a friend!');
      } else {
        window.prompt('Copy this link and send it to a friend:', url);
      }
    } catch {
      toast('Could not make a link for this fish.');
    } finally {
      shareBtn.disabled = false;
    }
  })();
});

let receiving = false;
const receiveSharedFish = async (): Promise<void> => {
  const payload = readSharedPayload();
  if (payload === null || receiving) return;
  receiving = true;
  try {
    clearHash();
    const shared = await decodeFish(payload);
    if (shared === null) {
      toast('That fish link looks broken.');
      return;
    }
    const id = hashId(payload);
    const seen = loadSeen();
    const label = shared.name === '' ? 'A fish' : shared.name;
    if (seen.includes(id)) {
      toast(`${label} is already swimming in your tank.`);
      return;
    }
    const image = await loadImage(shared.src);
    const fish = tank.addFish({ name: shared.name, image, src: shared.src, size: shared.size });
    saveSeen([...seen, id]);
    tank.select(fish);
    toast(`${label} swam in from a friend!`);
  } finally {
    receiving = false;
  }
};
window.addEventListener('hashchange', () => void receiveSharedFish());

const boot = async (): Promise<void> => {
  const saved = loadTank();
  if (saved === 'missing') {
    for (const item of defaultRoster) {
      const fish = await makeDefaultFish(item.kind, item.name, item.size);
      tank.addFish(fish);
    }
  } else {
    for (const item of saved.fish) {
      try {
        tank.restore(item, await loadImage(item.src));
      } catch {
        // Skip a saved fish that can no longer be decoded.
      }
    }
  }
  updateHud();
  tank.start();
  await receiveSharedFish();
};

void boot();

// Used by the headless tests.
Object.defineProperty(window, '__fishtank', {
  value: {
    get count() {
      return tank.count;
    },
    get christmas() {
      return tank.christmas;
    },
    get fish() {
      return tank.getFish().map((fish) => ({
        id: fish.id,
        name: fish.name,
        tag: fish.traits.tag,
        size: fish.size,
        x: fish.x,
        y: fish.y,
      }));
    },
    async linkFor(id: string) {
      const fish = tank.getFish().find((item) => item.id === id);
      return fish === undefined ? null : linkFor(fish);
    },
    addRandom,
  },
  configurable: true,
});
