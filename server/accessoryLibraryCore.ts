/**
 * Community accessory library — storage-agnostic core.
 *
 * The same code runs inside the Cloudflare Durable Object (SQLite storage), the Vite dev plugin
 * (node:sqlite) and the unit tests. Everything public is validated here: PNG sniffing, size and
 * dimension caps, name sanitising, per-client daily upload quota, owner-token deletes and
 * report-to-hide moderation.
 */

import {
  ACCESSORY_API_PREFIX,
  ACCESSORY_LIMITS,
  normalizePlacement,
  parseAccessoryAnchor,
  readPngSize,
  sanitizeAccessoryName,
  type AccessoryAnchor,
  type AccessoryItem,
} from '../src/accessories/accessoryProtocol.ts';

export * from '../src/accessories/accessoryProtocol.ts';

/** Minimal synchronous SQL surface shared by Durable Object `storage.sql` and node:sqlite. */
export interface AccessorySql {
  exec(query: string, ...bindings: unknown[]): { toArray(): Record<string, unknown>[] };
}

export type AccessoryErrorCode =
  | 'bad_request'
  | 'bad_image'
  | 'image_too_large'
  | 'bad_name'
  | 'consent_required'
  | 'rate_limited'
  | 'library_full'
  | 'not_found'
  | 'forbidden'
  | 'method_not_allowed';

export class AccessoryError extends Error {
  readonly code: AccessoryErrorCode;
  readonly status: number;

  constructor(code: AccessoryErrorCode, status: number) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

const ID_PATTERN = /^[0-9a-f]{16}$/;
const OWNER_TOKEN_PATTERN = /^[0-9a-zA-Z_-]{24,128}$/;
const DAY_MS = 86_400_000;

export async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

function randomId(): string {
  const buf = new Uint8Array(8);
  crypto.getRandomValues(buf);
  return Array.from(buf, (b) => b.toString(16).padStart(2, '0')).join('');
}

function dayOf(now: number): number {
  return Math.floor(now / DAY_MS);
}

function rowToItem(row: Record<string, unknown>): AccessoryItem {
  return {
    id: String(row.id),
    name: String(row.name),
    anchor: (parseAccessoryAnchor(row.anchor) ?? 'float') as AccessoryAnchor,
    placement: {
      x: Number(row.place_x),
      y: Number(row.place_y),
      size: Number(row.place_size),
    },
    width: Number(row.width),
    height: Number(row.height),
    bytes: Number(row.bytes),
    createdAt: Number(row.created_at),
    likes: Number(row.likes ?? 0),
  };
}

export interface CreateAccessoryInput {
  name: unknown;
  anchor: unknown;
  placement: unknown;
  image: Uint8Array;
  ownerHash: string;
  clientHash: string;
  now: number;
}

export class AccessoryLibraryStore {
  // Plain fields (no parameter properties) so Node can run this file with type stripping in tests.
  private readonly sql: AccessorySql;

  constructor(sql: AccessorySql) {
    this.sql = sql;
    sql.exec(`CREATE TABLE IF NOT EXISTS accessories (
      seq INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      anchor TEXT NOT NULL,
      place_x REAL NOT NULL,
      place_y REAL NOT NULL,
      place_size REAL NOT NULL,
      width INTEGER NOT NULL,
      height INTEGER NOT NULL,
      bytes INTEGER NOT NULL,
      owner_hash TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      hidden INTEGER NOT NULL DEFAULT 0,
      likes INTEGER NOT NULL DEFAULT 0,
      image BLOB NOT NULL
    )`);
    sql.exec(`CREATE TABLE IF NOT EXISTS accessory_likes (
      accessory_id TEXT NOT NULL,
      voter_hash TEXT NOT NULL,
      PRIMARY KEY (accessory_id, voter_hash)
    )`);
    sql.exec(`CREATE TABLE IF NOT EXISTS accessory_reports (
      accessory_id TEXT NOT NULL,
      client_hash TEXT NOT NULL,
      day INTEGER NOT NULL,
      PRIMARY KEY (accessory_id, client_hash)
    )`);
    sql.exec(`CREATE TABLE IF NOT EXISTS accessory_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    )`);
    sql.exec(`CREATE TABLE IF NOT EXISTS accessory_quota (
      client_hash TEXT NOT NULL,
      day INTEGER NOT NULL,
      kind TEXT NOT NULL,
      used INTEGER NOT NULL,
      PRIMARY KEY (client_hash, day, kind)
    )`);
  }

  /**
   * Random per-library secret mixed into client hashes, so the stored quota / report keys cannot
   * be reversed into IP addresses by brute force.
   */
  clientSalt(): string {
    const row = this.sql.exec("SELECT value FROM accessory_meta WHERE key = 'client_salt'").toArray()[0];
    if (row) return String(row.value);
    const salt = randomId() + randomId();
    this.sql.exec("INSERT OR IGNORE INTO accessory_meta (key, value) VALUES ('client_salt', ?)", salt);
    return salt;
  }

  private count(query: string, ...bindings: unknown[]): number {
    const row = this.sql.exec(query, ...bindings).toArray()[0];
    return row ? Number(row.n) : 0;
  }

  /** Consumes one unit of a per-client daily quota; false when the quota is already spent. */
  private takeQuota(clientHash: string, kind: 'upload' | 'report' | 'like', limit: number, now: number): boolean {
    const day = dayOf(now);
    this.sql.exec('DELETE FROM accessory_quota WHERE day < ?', day);
    const used = this.count(
      'SELECT used AS n FROM accessory_quota WHERE client_hash = ? AND day = ? AND kind = ?',
      clientHash,
      day,
      kind
    );
    if (used >= limit) return false;
    this.sql.exec(
      `INSERT INTO accessory_quota (client_hash, day, kind, used) VALUES (?, ?, ?, 1)
       ON CONFLICT(client_hash, day, kind) DO UPDATE SET used = used + 1`,
      clientHash,
      day,
      kind
    );
    return true;
  }

  /**
   * Newest first. `cursor` is the opaque value returned as `nextCursor` by the previous page.
   * `hidden` switches to the moderation queue (reported items) and is only reachable by an admin.
   */
  list(cursor: string | null, ownerHash: string | null, hidden = false): {
    items: (AccessoryItem & { mine: boolean; liked: boolean })[];
    nextCursor: string | null;
    total: number;
  } {
    const before = cursor && /^\d{1,15}$/.test(cursor) ? Number(cursor) : Number.MAX_SAFE_INTEGER;
    const limit = ACCESSORY_LIMITS.pageSize;
    const rows = this.sql
      .exec(
        `SELECT seq, id, name, anchor, place_x, place_y, place_size, width, height, bytes, owner_hash, created_at, likes,
           (SELECT COUNT(*) FROM accessory_likes l WHERE l.accessory_id = accessories.id AND l.voter_hash = ?) AS liked
         FROM accessories WHERE hidden = ? AND seq < ? ORDER BY seq DESC LIMIT ?`,
        ownerHash ?? '',
        hidden ? 1 : 0,
        before,
        limit + 1
      )
      .toArray();
    const page = rows.slice(0, limit);
    return {
      items: page.map((row) => ({
        ...rowToItem(row),
        mine: ownerHash !== null && row.owner_hash === ownerHash,
        liked: Number(row.liked) > 0,
      })),
      nextCursor: rows.length > limit ? String(page[page.length - 1].seq) : null,
      total: this.count('SELECT COUNT(*) AS n FROM accessories WHERE hidden = ?', hidden ? 1 : 0),
    };
  }

  create(input: CreateAccessoryInput): AccessoryItem {
    const name = sanitizeAccessoryName(input.name);
    if (!name) throw new AccessoryError('bad_name', 400);
    const anchor = parseAccessoryAnchor(input.anchor);
    if (!anchor) throw new AccessoryError('bad_request', 400);
    const image = input.image;
    if (image.byteLength > ACCESSORY_LIMITS.maxImageBytes) throw new AccessoryError('image_too_large', 413);
    const size = readPngSize(image);
    if (
      !size ||
      Math.max(size.width, size.height) > ACCESSORY_LIMITS.maxDimension ||
      Math.min(size.width, size.height) < ACCESSORY_LIMITS.minDimension
    ) {
      throw new AccessoryError('bad_image', 400);
    }
    if (this.count('SELECT COUNT(*) AS n FROM accessories') >= ACCESSORY_LIMITS.maxItems) {
      throw new AccessoryError('library_full', 507);
    }
    if (!this.takeQuota(input.clientHash, 'upload', ACCESSORY_LIMITS.uploadsPerClientPerDay, input.now)) {
      throw new AccessoryError('rate_limited', 429);
    }
    const placement = normalizePlacement(input.placement);
    const id = randomId();
    this.sql.exec(
      `INSERT INTO accessories
        (id, name, anchor, place_x, place_y, place_size, width, height, bytes, owner_hash, created_at, image)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      name,
      anchor,
      placement.x,
      placement.y,
      placement.size,
      size.width,
      size.height,
      image.byteLength,
      input.ownerHash,
      input.now,
      image
    );
    return {
      id,
      name,
      anchor,
      placement,
      width: size.width,
      height: size.height,
      bytes: image.byteLength,
      createdAt: input.now,
      likes: 0,
    };
  }

  getImage(id: string, includeHidden = false): Uint8Array | null {
    if (!ID_PATTERN.test(id)) return null;
    const row = this.sql.exec('SELECT image, hidden FROM accessories WHERE id = ?', id).toArray()[0];
    if (!row || (Number(row.hidden) !== 0 && !includeHidden)) return null;
    const image = row.image;
    if (image instanceof Uint8Array) return image;
    if (image instanceof ArrayBuffer) return new Uint8Array(image);
    return null;
  }

  /** Owners delete with their token hash; `isAdmin` bypasses ownership (and can remove hidden items). */
  remove(id: string, ownerHash: string | null, isAdmin: boolean): void {
    if (!ID_PATTERN.test(id)) throw new AccessoryError('not_found', 404);
    const row = this.sql.exec('SELECT owner_hash FROM accessories WHERE id = ?', id).toArray()[0];
    if (!row) throw new AccessoryError('not_found', 404);
    if (!isAdmin && (ownerHash === null || row.owner_hash !== ownerHash)) {
      throw new AccessoryError('forbidden', 403);
    }
    this.sql.exec('DELETE FROM accessories WHERE id = ?', id);
    this.sql.exec('DELETE FROM accessory_reports WHERE accessory_id = ?', id);
    this.sql.exec('DELETE FROM accessory_likes WHERE accessory_id = ?', id);
  }

  /**
   * Sets or clears one browser's like. A voter is the hash of the browser-held token, so a like
   * can be taken back later; new likes also count against the caller's daily per-client quota.
   */
  setLike(
    id: string,
    voterHash: string,
    clientHash: string,
    liked: boolean,
    now: number
  ): { likes: number; liked: boolean } {
    if (!ID_PATTERN.test(id)) throw new AccessoryError('not_found', 404);
    const row = this.sql.exec('SELECT hidden FROM accessories WHERE id = ?', id).toArray()[0];
    if (!row || Number(row.hidden) !== 0) throw new AccessoryError('not_found', 404);
    const has =
      this.count(
        'SELECT COUNT(*) AS n FROM accessory_likes WHERE accessory_id = ? AND voter_hash = ?',
        id,
        voterHash
      ) > 0;
    if (liked && !has) {
      if (!this.takeQuota(clientHash, 'like', ACCESSORY_LIMITS.likesPerClientPerDay, now)) {
        throw new AccessoryError('rate_limited', 429);
      }
      this.sql.exec('INSERT INTO accessory_likes (accessory_id, voter_hash) VALUES (?, ?)', id, voterHash);
    } else if (!liked && has) {
      this.sql.exec('DELETE FROM accessory_likes WHERE accessory_id = ? AND voter_hash = ?', id, voterHash);
    }
    // Recount instead of +1 / -1 so the stored total can never drift from the like rows.
    const likes = this.count('SELECT COUNT(*) AS n FROM accessory_likes WHERE accessory_id = ?', id);
    this.sql.exec('UPDATE accessories SET likes = ? WHERE id = ?', likes, id);
    return { likes, liked };
  }

  /** Moderator decision that a reported item is fine: show it again and forget its reports. */
  restore(id: string): void {
    if (!ID_PATTERN.test(id)) throw new AccessoryError('not_found', 404);
    const row = this.sql.exec('SELECT hidden FROM accessories WHERE id = ?', id).toArray()[0];
    if (!row) throw new AccessoryError('not_found', 404);
    this.sql.exec('UPDATE accessories SET hidden = 0 WHERE id = ?', id);
    this.sql.exec('DELETE FROM accessory_reports WHERE accessory_id = ?', id);
  }

  /** One report per client per item; hides the item once enough distinct clients reported it. */
  report(id: string, clientHash: string, now: number): { hidden: boolean } {
    if (!ID_PATTERN.test(id)) throw new AccessoryError('not_found', 404);
    const row = this.sql.exec('SELECT hidden FROM accessories WHERE id = ?', id).toArray()[0];
    if (!row) throw new AccessoryError('not_found', 404);
    const already = this.count(
      'SELECT COUNT(*) AS n FROM accessory_reports WHERE accessory_id = ? AND client_hash = ?',
      id,
      clientHash
    );
    if (already === 0) {
      if (!this.takeQuota(clientHash, 'report', ACCESSORY_LIMITS.reportsPerClientPerDay, now)) {
        throw new AccessoryError('rate_limited', 429);
      }
      this.sql.exec(
        'INSERT INTO accessory_reports (accessory_id, client_hash, day) VALUES (?, ?, ?)',
        id,
        clientHash,
        dayOf(now)
      );
    }
    const reports = this.count('SELECT COUNT(*) AS n FROM accessory_reports WHERE accessory_id = ?', id);
    const hidden = reports >= ACCESSORY_LIMITS.reportsToHide;
    if (hidden) this.sql.exec('UPDATE accessories SET hidden = 1 WHERE id = ?', id);
    return { hidden };
  }
}

const JSON_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
}

export interface AccessoryRequestContext {
  now: number;
  /**
   * Optional moderator secret. When set, `Authorization: Bearer <token>` may delete any item,
   * review the hidden (reported) queue and restore items from it.
   */
  adminToken?: string;
}

async function ownerHashOf(request: Request): Promise<string | null> {
  const token = request.headers.get('x-accessory-owner') ?? '';
  return OWNER_TOKEN_PATTERN.test(token) ? sha256Hex(`owner:${token}`) : null;
}

/** Salted daily hash of the caller's address: enough for quotas, never the address itself. */
async function clientHashOf(request: Request, salt: string, now: number): Promise<string> {
  const ip =
    request.headers.get('cf-connecting-ip') ||
    (request.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() ||
    'local';
  return sha256Hex(`client:${salt}:${dayOf(now)}:${ip}`);
}

function isAdminRequest(request: Request, adminToken: string | undefined): boolean {
  if (!adminToken || adminToken.length < 16) return false;
  const header = request.headers.get('authorization') ?? '';
  if (!header.startsWith('Bearer ')) return false;
  const given = header.slice(7);
  if (given.length !== adminToken.length) return false;
  let diff = 0;
  for (let i = 0; i < given.length; i++) diff |= given.charCodeAt(i) ^ adminToken.charCodeAt(i);
  return diff === 0;
}

/** Whole multipart request: the image plus a little room for the metadata part and boundaries. */
const MAX_UPLOAD_BODY_BYTES = ACCESSORY_LIMITS.maxImageBytes + 8_192;

async function readBodyCapped(request: Request, maxBytes: number): Promise<ArrayBuffer | null> {
  if (!request.body) return new ArrayBuffer(0);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out.buffer;
}

async function handleUpload(
  request: Request,
  store: AccessoryLibraryStore,
  ctx: AccessoryRequestContext
): Promise<Response> {
  // Reject oversized bodies before buffering them (multipart overhead is a few hundred bytes).
  const declared = Number(request.headers.get('content-length') || '0');
  if (Number.isFinite(declared) && declared > MAX_UPLOAD_BODY_BYTES) {
    throw new AccessoryError('image_too_large', 413);
  }
  const ownerHash = await ownerHashOf(request);
  if (!ownerHash) throw new AccessoryError('bad_request', 400);

  // Content-Length can be absent or wrong, so the real cap is enforced while reading the stream.
  const raw = await readBodyCapped(request, MAX_UPLOAD_BODY_BYTES);
  if (!raw) throw new AccessoryError('image_too_large', 413);
  let form: FormData;
  try {
    form = await new Response(raw, {
      headers: { 'content-type': request.headers.get('content-type') ?? '' },
    }).formData();
  } catch {
    throw new AccessoryError('bad_request', 400);
  }
  const file = form.get('image');
  const metaRaw = form.get('meta');
  if (typeof metaRaw !== 'string' || file === null || typeof file === 'string') {
    throw new AccessoryError('bad_request', 400);
  }
  let meta: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(metaRaw);
    if (typeof parsed !== 'object' || parsed === null) throw new Error('meta');
    meta = parsed as Record<string, unknown>;
  } catch {
    throw new AccessoryError('bad_request', 400);
  }
  if (meta.consent !== true) throw new AccessoryError('consent_required', 400);
  if (file.size > ACCESSORY_LIMITS.maxImageBytes) throw new AccessoryError('image_too_large', 413);

  const item = store.create({
    name: meta.name,
    anchor: meta.anchor,
    placement: meta.placement,
    image: new Uint8Array(await file.arrayBuffer()),
    ownerHash,
    clientHash: await clientHashOf(request, store.clientSalt(), ctx.now),
    now: ctx.now,
  });
  return json({ item: { ...item, mine: true, liked: false } }, 201);
}

/**
 * Routes one `/api/accessories…` request:
 *   GET    /api/accessories[?cursor=]      public list (newest first); admin: `?hidden=1` = reported queue
 *   POST   /api/accessories                multipart upload: `meta` JSON + `image` PNG
 *   GET    /api/accessories/:id/image      PNG bytes (immutable)
 *   DELETE /api/accessories/:id            owner token or admin bearer
 *   POST   /api/accessories/:id/like       like an item (DELETE takes the like back)
 *   POST   /api/accessories/:id/report     flag an item
 *   POST   /api/accessories/:id/restore    admin bearer: un-hide a reported item
 */
export async function handleAccessoryRequest(
  request: Request,
  store: AccessoryLibraryStore,
  ctx: AccessoryRequestContext
): Promise<Response> {
  const url = new URL(request.url);
  const rest = url.pathname.slice(ACCESSORY_API_PREFIX.length).replace(/\/+$/, '');
  const method = request.method;
  const isAdmin = isAdminRequest(request, ctx.adminToken);
  try {
    if (rest === '') {
      if (method === 'GET') {
        const wantsHidden = url.searchParams.get('hidden') === '1';
        if (wantsHidden && !isAdmin) throw new AccessoryError('forbidden', 403);
        const page = store.list(url.searchParams.get('cursor'), await ownerHashOf(request), wantsHidden);
        return json({ ...page, limits: ACCESSORY_LIMITS });
      }
      if (method === 'POST') return await handleUpload(request, store, ctx);
      throw new AccessoryError('method_not_allowed', 405);
    }

    const match = /^\/([0-9a-f]{16})(\/image|\/like|\/report|\/restore)?$/.exec(rest);
    if (!match) throw new AccessoryError('not_found', 404);
    const [, id, action] = match;

    if (action === '/image') {
      if (method !== 'GET' && method !== 'HEAD') throw new AccessoryError('method_not_allowed', 405);
      const image = store.getImage(id, isAdmin);
      if (!image) throw new AccessoryError('not_found', 404);
      const body = image.buffer.slice(image.byteOffset, image.byteOffset + image.byteLength) as ArrayBuffer;
      return new Response(method === 'HEAD' ? null : body, {
        headers: {
          'content-type': 'image/png',
          'content-length': String(image.byteLength),
          // Ids are never reused, so the bytes behind a URL never change. A moderator's view of a
          // hidden item must not be cached for everyone else.
          'cache-control': isAdmin ? 'private, no-store' : 'public, max-age=31536000, immutable',
          'x-content-type-options': 'nosniff',
          'content-security-policy': "default-src 'none'; sandbox",
          'content-disposition': 'inline; filename="accessory.png"',
        },
      });
    }
    if (action === '/like') {
      if (method !== 'POST' && method !== 'DELETE') throw new AccessoryError('method_not_allowed', 405);
      const voterHash = await ownerHashOf(request);
      if (!voterHash) throw new AccessoryError('bad_request', 400);
      const clientHash = await clientHashOf(request, store.clientSalt(), ctx.now);
      return json(store.setLike(id, voterHash, clientHash, method === 'POST', ctx.now));
    }
    if (action === '/report') {
      if (method !== 'POST') throw new AccessoryError('method_not_allowed', 405);
      return json(store.report(id, await clientHashOf(request, store.clientSalt(), ctx.now), ctx.now));
    }
    if (action === '/restore') {
      if (method !== 'POST') throw new AccessoryError('method_not_allowed', 405);
      if (!isAdmin) throw new AccessoryError('forbidden', 403);
      store.restore(id);
      return json({ ok: true });
    }
    if (method === 'DELETE') {
      store.remove(id, await ownerHashOf(request), isAdmin);
      return json({ ok: true });
    }
    throw new AccessoryError('method_not_allowed', 405);
  } catch (err) {
    if (err instanceof AccessoryError) return json({ error: err.code }, err.status);
    throw err;
  }
}
