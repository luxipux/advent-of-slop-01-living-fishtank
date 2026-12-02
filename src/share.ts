import { loadImage } from './crop';

// A fish travels in the URL hash: #f=<base64url>. Nothing is sent to a server.
// Layout of the bytes: [version=1][flags: bit0 = webp][size 0..255][name length][name utf-8][image bytes].
// The picture is already compressed (webp, or png when the browser cannot write webp), so a second deflate would
// save almost nothing and is skipped.

const MAX_SIDE = 96;
const MAX_IMAGE_BYTES = 40_000;
const MAX_PAYLOAD_CHARS = 60_000;
const PARAM = 'f=';

export type SharedFish = { name: string; src: string; size: number };

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(text: string): Uint8Array | null {
  try {
    const padded = text.replace(/-/g, '+').replace(/_/g, '/');
    const binary = atob(padded + '='.repeat((4 - (padded.length % 4)) % 4));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

function startsWith(bytes: Uint8Array, offset: number, ascii: string): boolean {
  for (let i = 0; i < ascii.length; i += 1) {
    if (bytes[offset + i] !== ascii.charCodeAt(i)) return false;
  }
  return true;
}

export async function encodeFish(input: {
  name: string;
  image: HTMLImageElement;
  size: number;
}): Promise<string> {
  const iw = input.image.naturalWidth || input.image.width;
  const ih = input.image.naturalHeight || input.image.height;
  const k = Math.min(1, MAX_SIDE / Math.max(iw, ih, 1));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(iw * k));
  canvas.height = Math.max(1, Math.round(ih * k));
  const ctx = canvas.getContext('2d');
  if (ctx === null) throw new Error('Could not prepare the fish for sharing.');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(input.image, 0, 0, canvas.width, canvas.height);

  let url = canvas.toDataURL('image/webp', 0.8);
  let webp = true;
  if (!url.startsWith('data:image/webp')) {
    url = canvas.toDataURL('image/png');
    webp = false;
  }
  const comma = url.indexOf(',');
  const raw = atob(url.slice(comma + 1));
  const image = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) image[i] = raw.charCodeAt(i);

  const name = new TextEncoder().encode(input.name.slice(0, 24)).subarray(0, 96);
  const out = new Uint8Array(4 + name.length + image.length);
  out[0] = 1;
  out[1] = webp ? 1 : 0;
  out[2] = Math.round(Math.min(1, Math.max(0, input.size)) * 255);
  out[3] = name.length;
  out.set(name, 4);
  out.set(image, 4 + name.length);
  return toBase64Url(out);
}

export async function decodeFish(payload: string): Promise<SharedFish | null> {
  if (payload.length === 0 || payload.length > MAX_PAYLOAD_CHARS) return null;
  const bytes = fromBase64Url(payload);
  if (bytes === null || bytes.length < 12 || bytes[0] !== 1) return null;
  const webp = ((bytes[1] ?? 0) & 1) === 1;
  const size = Math.min(1, Math.max(0.05, (bytes[2] ?? 128) / 255));
  const nameLength = bytes[3] ?? 0;
  const imageStart = 4 + nameLength;
  if (imageStart >= bytes.length || bytes.length - imageStart > MAX_IMAGE_BYTES) return null;
  const image = bytes.subarray(imageStart);
  const looksRight = webp
    ? startsWith(image, 0, 'RIFF') && startsWith(image, 8, 'WEBP')
    : image[0] === 0x89 && startsWith(image, 1, 'PNG');
  if (!looksRight) return null;
  const name = new TextDecoder()
    .decode(bytes.subarray(4, imageStart))
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f<>]/g, '')
    .trim()
    .slice(0, 24);
  const src = `data:${webp ? 'image/webp' : 'image/png'};base64,${btoa(
    Array.from(image, (byte) => String.fromCharCode(byte)).join(''),
  )}`;
  try {
    const decoded = await loadImage(src);
    if (decoded.width > 256 || decoded.height > 256 || decoded.width < 1 || decoded.height < 1) return null;
  } catch {
    return null;
  }
  return { name, src, size };
}

/** Short id of a payload, so the same link does not add the same fish twice. */
export function hashId(payload: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < payload.length; i += 1) {
    h ^= payload.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `${payload.length.toString(36)}-${h.toString(36)}`;
}

export function buildLink(payload: string): string {
  return `${location.origin}${location.pathname}#${PARAM}${payload}`;
}

export function readSharedPayload(): string | null {
  const hash = location.hash.startsWith('#') ? location.hash.slice(1) : location.hash;
  return hash.startsWith(PARAM) ? hash.slice(PARAM.length) : null;
}

export function clearHash(): void {
  history.replaceState(null, '', `${location.pathname}${location.search}`);
}
