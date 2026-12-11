/**
 * Browser client for the community accessory library (`/api/accessories`) plus the local image
 * pipeline that turns any picked picture into a small, metadata-free PNG before it is attached
 * to the model or uploaded.
 */
import {
  ACCESSORY_API_PREFIX,
  ACCESSORY_LIMITS,
  type AccessoryAnchor,
  type AccessoryItem,
  type AccessoryPlacement,
} from './accessoryProtocol.ts';
import type { WornAccessory } from './userAccessories.ts';

const OWNER_TOKEN_KEY = 'live2d-studio-accessory-owner';

export type LibraryAccessory = AccessoryItem & { mine: boolean; liked: boolean };

export interface AccessoryPage {
  items: LibraryAccessory[];
  nextCursor: string | null;
  total: number;
}

/** `code` is the server's error id (`rate_limited`, `bad_image`, …) or `unavailable` / `network`. */
export class AccessoryApiError extends Error {
  readonly code: string;

  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

let memoryOwnerToken: string | null = null;

/**
 * Random secret kept in this browser only. The server stores its hash next to each upload, which
 * is what lets the uploader delete their own accessories later without any account.
 */
export function getOwnerToken(): string {
  if (memoryOwnerToken) return memoryOwnerToken;
  try {
    const saved = window.localStorage.getItem(OWNER_TOKEN_KEY) ?? '';
    if (/^[0-9a-f]{48}$/.test(saved)) {
      memoryOwnerToken = saved;
      return saved;
    }
  } catch {
    /* storage blocked: fall through to a session-only token */
  }
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  const token = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  memoryOwnerToken = token;
  try {
    window.localStorage.setItem(OWNER_TOKEN_KEY, token);
  } catch {
    /* session-only */
  }
  return token;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${ACCESSORY_API_PREFIX}${path}`, {
      ...init,
      headers: { ...(init.headers as Record<string, string> | undefined), 'x-accessory-owner': getOwnerToken() },
    });
  } catch {
    throw new AccessoryApiError('network');
  }
  const isJson = (res.headers.get('content-type') ?? '').includes('application/json');
  // Static hosting (no Worker) answers /api/* with HTML or 404/405/501 — the library is simply absent.
  if (!isJson) throw new AccessoryApiError('unavailable');
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    throw new AccessoryApiError('unavailable');
  }
  if (!res.ok) {
    const code = (body as { error?: unknown } | null)?.error;
    throw new AccessoryApiError(typeof code === 'string' ? code : 'unavailable');
  }
  return body as T;
}

export function listAccessories(cursor: string | null): Promise<AccessoryPage> {
  return request<AccessoryPage>(cursor ? `?cursor=${encodeURIComponent(cursor)}` : '');
}

export async function uploadAccessory(input: {
  name: string;
  anchor: AccessoryAnchor;
  placement: AccessoryPlacement;
  image: Blob;
}): Promise<LibraryAccessory> {
  const form = new FormData();
  form.set(
    'meta',
    JSON.stringify({ name: input.name, anchor: input.anchor, placement: input.placement, consent: true })
  );
  form.set('image', input.image, 'accessory.png');
  const { item } = await request<{ item: LibraryAccessory }>('', { method: 'POST', body: form });
  return item;
}

export async function deleteAccessory(id: string): Promise<void> {
  await request<{ ok: boolean }>(`/${id}`, { method: 'DELETE' });
}

/** Likes are tied to this browser's token, so the same call with `false` takes one back. */
export function setAccessoryLike(id: string, liked: boolean): Promise<{ likes: number; liked: boolean }> {
  return request<{ likes: number; liked: boolean }>(`/${id}/like`, { method: liked ? 'POST' : 'DELETE' });
}

export function reportAccessory(id: string): Promise<{ hidden: boolean }> {
  return request<{ hidden: boolean }>(`/${id}/report`, { method: 'POST' });
}

export interface PreparedAccessoryImage {
  blob: Blob;
  url: string;
  width: number;
  height: number;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image'));
    img.src = src;
  });
}

function canvasToPng(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}

/** Bounding box of non-transparent pixels, so empty margins do not throw the placement off. */
function alphaBounds(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const data = ctx.getImageData(0, 0, w, h).data;
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > 8) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return null;
  return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

/**
 * Decodes a user-picked picture, trims transparent margins, fits it into the library's size cap
 * and re-encodes it as PNG. Re-encoding through a canvas also drops EXIF / location metadata.
 */
export async function prepareAccessoryImage(file: Blob): Promise<PreparedAccessoryImage> {
  if (!file.type.startsWith('image/') || file.size > 20_000_000) throw new AccessoryApiError('bad_image');
  const sourceUrl = URL.createObjectURL(file);
  try {
    let img: HTMLImageElement;
    try {
      img = await loadImageElement(sourceUrl);
    } catch {
      throw new AccessoryApiError('bad_image');
    }
    const srcW = img.naturalWidth;
    const srcH = img.naturalHeight;
    if (srcW < 1 || srcH < 1) throw new AccessoryApiError('bad_image');

    // Work on a bounded canvas first so trimming a huge photo stays cheap.
    const workScale = Math.min(1, 1024 / Math.max(srcW, srcH));
    const work = document.createElement('canvas');
    work.width = Math.max(1, Math.round(srcW * workScale));
    work.height = Math.max(1, Math.round(srcH * workScale));
    const workCtx = work.getContext('2d', { willReadFrequently: true });
    if (!workCtx) throw new AccessoryApiError('bad_image');
    workCtx.drawImage(img, 0, 0, work.width, work.height);
    const crop = alphaBounds(workCtx, work.width, work.height);
    if (!crop) throw new AccessoryApiError('bad_image');

    let scale = Math.min(1, ACCESSORY_LIMITS.maxDimension / Math.max(crop.w, crop.h));
    for (let attempt = 0; attempt < 8; attempt++) {
      const out = document.createElement('canvas');
      out.width = Math.max(1, Math.round(crop.w * scale));
      out.height = Math.max(1, Math.round(crop.h * scale));
      const ctx = out.getContext('2d');
      if (!ctx) break;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(work, crop.x, crop.y, crop.w, crop.h, 0, 0, out.width, out.height);
      const blob = await canvasToPng(out);
      if (!blob) break;
      if (Math.min(out.width, out.height) < ACCESSORY_LIMITS.minDimension) break;
      if (blob.size <= ACCESSORY_LIMITS.maxImageBytes) {
        return { blob, url: URL.createObjectURL(blob), width: out.width, height: out.height };
      }
      scale *= 0.8;
    }
    throw new AccessoryApiError('image_too_large');
  } finally {
    URL.revokeObjectURL(sourceUrl);
  }
}

/** Drops accessories whose picture no longer loads (deleted or hidden upstream), so one dead link can never break the whole rig load. */
export async function filterLoadableAccessories(worn: readonly WornAccessory[]): Promise<WornAccessory[]> {
  if (worn.length === 0) return [];
  const ok = await Promise.all(
    worn.map((item) =>
      loadImageElement(item.src).then(
        () => true,
        () => false
      )
    )
  );
  return worn.filter((_, i) => ok[i]);
}
