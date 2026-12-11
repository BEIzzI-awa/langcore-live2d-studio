import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, CloudUpload, Flag, Heart, ImagePlus, RefreshCw, Ribbon, Trash2, X } from 'lucide-react';
import { StudioSlider } from '../components/StudioSlider';
import { useI18n } from '../i18n/translations';
import {
  AccessoryApiError,
  deleteAccessory,
  listAccessories,
  prepareAccessoryImage,
  reportAccessory,
  setAccessoryLike,
  uploadAccessory,
  type LibraryAccessory,
} from './accessoryApi';
import { ACCESSORY_COPY, accessoryErrorMessage, type AccessoryCopy } from './accessoryI18n';
import {
  ACCESSORY_ANCHORS,
  ACCESSORY_LIMITS,
  sanitizeAccessoryName,
  type AccessoryAnchor,
  type AccessoryPlacement,
} from './accessoryProtocol';
import {
  DEFAULT_PLACEMENT,
  MAX_WORN_ACCESSORIES,
  accessoryImageUrl,
  wearAccessory,
  wornFromLibraryItem,
  type WornAccessory,
} from './userAccessories';

type PanelTab = 'library' | 'worn' | 'upload';
type LibraryStatus = 'idle' | 'loading' | 'ready' | 'unavailable' | 'error';

interface AccessoryLibraryPanelProps {
  open: boolean;
  onClose: () => void;
  isMobile: boolean;
  worn: readonly WornAccessory[];
  onChangeWorn: (updater: (prev: WornAccessory[]) => WornAccessory[]) => void;
  onToast: (message: string) => void;
}

/** Reopening the panel pulls the list again once the last sync is older than this. */
const RESYNC_AFTER_MS = 60_000;

const SLIDER_OFFSET = 4;
const SLIDER_MIN_SIZE = 0.2;
const SLIDER_MAX_SIZE = 6;

const CHECKER_BG =
  'repeating-conic-gradient(var(--md-sys-color-surface-container-high) 0% 25%, var(--md-sys-color-surface-container-low) 0% 50%) 50% / 14px 14px';

const pillStyle = (active: boolean): React.CSSProperties => ({
  background: active ? 'var(--md-sys-color-primary)' : 'var(--md-sys-color-surface-container)',
  color: active ? 'var(--md-sys-color-on-primary)' : 'var(--md-sys-color-on-surface)',
  border: '1px solid var(--md-sys-color-outline-variant)',
});

const mutedText: React.CSSProperties = { color: 'var(--md-sys-color-on-surface-variant)' };

function errorCodeOf(err: unknown): string {
  return err instanceof AccessoryApiError ? err.code : 'unknown';
}

/** Default accessory name from a file name: extension dropped, capped to the library limit. */
function nameFromFile(fileName: string): string {
  const stem = fileName.replace(/\.[^.]+$/, '');
  const clipped = Array.from(stem).slice(0, ACCESSORY_LIMITS.maxNameLength).join('');
  return sanitizeAccessoryName(clipped) ?? '';
}

interface PlacementEditorProps {
  copy: AccessoryCopy;
  anchor: AccessoryAnchor;
  placement: AccessoryPlacement;
  onChangeAnchor: (anchor: AccessoryAnchor) => void;
  onChangePlacement: (patch: Partial<AccessoryPlacement>) => void;
}

const PlacementEditor: React.FC<PlacementEditorProps> = ({
  copy,
  anchor,
  placement,
  onChangeAnchor,
  onChangePlacement,
}) => (
  <div>
    <div className="flex items-center gap-1.5 mt-1.5" role="radiogroup" aria-label={copy.anchorLabel}>
      {ACCESSORY_ANCHORS.map((a) => (
        <button
          key={a}
          type="button"
          role="radio"
          aria-checked={anchor === a}
          data-accessory-anchor={a}
          onClick={() => onChangeAnchor(a)}
          className="md3-interactive flex-1 h-7.5 px-2 rounded-full text-[12px] font-medium cursor-pointer"
          style={pillStyle(anchor === a)}
        >
          {copy.anchors[a]}
        </button>
      ))}
    </div>
    <StudioSlider
      label={copy.posX}
      value={placement.x}
      min={-SLIDER_OFFSET}
      max={SLIDER_OFFSET}
      step={0.02}
      defaultValue={0}
      onChange={(x) => onChangePlacement({ x })}
    />
    <StudioSlider
      label={copy.posY}
      value={placement.y}
      min={-SLIDER_OFFSET}
      max={SLIDER_OFFSET}
      step={0.02}
      defaultValue={0}
      onChange={(y) => onChangePlacement({ y })}
    />
    <StudioSlider
      label={copy.size}
      value={placement.size}
      min={SLIDER_MIN_SIZE}
      max={SLIDER_MAX_SIZE}
      step={0.02}
      defaultValue={DEFAULT_PLACEMENT[anchor].size}
      onChange={(size) => onChangePlacement({ size })}
    />
  </div>
);

export const AccessoryLibraryPanel: React.FC<AccessoryLibraryPanelProps> = React.memo(
  ({ open, onClose, isMobile, worn, onChangeWorn, onToast }) => {
    const { locale } = useI18n();
    const copy = ACCESSORY_COPY[locale];

    const [tab, setTab] = useState<PanelTab>('library');
    const [status, setStatus] = useState<LibraryStatus>('idle');
    const [items, setItems] = useState<LibraryAccessory[]>([]);
    const [nextCursor, setNextCursor] = useState<string | null>(null);
    const [loadingMore, setLoadingMore] = useState(false);
    const [reported, setReported] = useState<ReadonlySet<string>>(() => new Set());
    const [confirming, setConfirming] = useState<{ id: string; kind: 'report' | 'remove' } | null>(null);
    const [busyId, setBusyId] = useState<string | null>(null);

    const [draftKey, setDraftKey] = useState<string | null>(null);
    const [draftName, setDraftName] = useState('');
    const [consent, setConsent] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [preparing, setPreparing] = useState(false);
    const draftBlobRef = useRef<Blob | null>(null);
    const draftSeqRef = useRef(0);
    const fileRef = useRef<HTMLInputElement>(null);
    const requestSeqRef = useRef(0);
    const [syncedAt, setSyncedAt] = useState<number | null>(null);
    const lastSyncAttemptRef = useRef(0);
    const likeBusyRef = useRef<Set<string>>(new Set());

    const draft = draftKey ? (worn.find((w) => w.key === draftKey) ?? null) : null;

    const fail = useCallback(
      (err: unknown) => onToast(accessoryErrorMessage(ACCESSORY_COPY[locale], errorCodeOf(err))),
      [locale, onToast]
    );

    const loadFirstPage = useCallback(async () => {
      const seq = ++requestSeqRef.current;
      lastSyncAttemptRef.current = Date.now();
      setStatus('loading');
      try {
        const page = await listAccessories(null);
        if (seq !== requestSeqRef.current) return;
        setItems(page.items);
        setNextCursor(page.nextCursor);
        setStatus('ready');
        setSyncedAt(Date.now());
      } catch (err) {
        if (seq !== requestSeqRef.current) return;
        setItems([]);
        setNextCursor(null);
        setStatus(errorCodeOf(err) === 'unavailable' ? 'unavailable' : 'error');
      }
    }, []);

    // Sync with the cloud when the panel opens: always the first time, later only if the list is stale.
    // (The attempt time is recorded on failure too, so an unreachable backend is not hammered.)
    useEffect(() => {
      if (!open || status === 'loading') return;
      if (status === 'idle' || Date.now() - lastSyncAttemptRef.current > RESYNC_AFTER_MS) void loadFirstPage();
    }, [loadFirstPage, open, status]);

    const loadMore = useCallback(async () => {
      if (!nextCursor || loadingMore) return;
      const seq = requestSeqRef.current;
      setLoadingMore(true);
      try {
        const page = await listAccessories(nextCursor);
        if (seq !== requestSeqRef.current) return;
        setItems((prev) => [...prev, ...page.items.filter((it) => !prev.some((p) => p.id === it.id))]);
        setNextCursor(page.nextCursor);
      } catch (err) {
        fail(err);
      } finally {
        setLoadingMore(false);
      }
    }, [fail, loadingMore, nextCursor]);

    const toggleWear = useCallback(
      (item: LibraryAccessory) => {
        const isWorn = worn.some((w) => w.key === item.id);
        if (isWorn) {
          onChangeWorn((prev) => prev.filter((w) => w.key !== item.id));
          return;
        }
        if (worn.length >= MAX_WORN_ACCESSORIES) {
          onToast(copy.wornFull.replace('{n}', String(MAX_WORN_ACCESSORIES)));
          return;
        }
        onChangeWorn((prev) => wearAccessory(prev, wornFromLibraryItem(item)) ?? prev);
      },
      [copy.wornFull, onChangeWorn, onToast, worn]
    );

    const toggleLike = useCallback(
      async (item: LibraryAccessory) => {
        if (likeBusyRef.current.has(item.id)) return;
        likeBusyRef.current.add(item.id);
        const apply = (liked: boolean, likes: number) =>
          setItems((prev) => prev.map((it) => (it.id === item.id ? { ...it, liked, likes } : it)));
        const next = !item.liked;
        // Show the result at once; the server's count replaces it (or it is rolled back on failure).
        apply(next, Math.max(0, item.likes + (next ? 1 : -1)));
        try {
          const result = await setAccessoryLike(item.id, next);
          apply(result.liked, result.likes);
        } catch (err) {
          apply(item.liked, item.likes);
          fail(err);
        } finally {
          likeBusyRef.current.delete(item.id);
        }
      },
      [fail]
    );

    const runConfirmed = useCallback(async () => {
      if (!confirming) return;
      const { id, kind } = confirming;
      setConfirming(null);
      setBusyId(id);
      const drop = () => {
        setItems((prev) => prev.filter((it) => it.id !== id));
        onChangeWorn((prev) => prev.filter((w) => w.key !== id));
      };
      try {
        if (kind === 'remove') {
          await deleteAccessory(id);
          drop();
          onToast(copy.removed);
        } else {
          const result = await reportAccessory(id);
          setReported((prev) => new Set(prev).add(id));
          if (result.hidden) drop();
          onToast(result.hidden ? copy.reportedHidden : copy.reported);
        }
      } catch (err) {
        if (errorCodeOf(err) === 'not_found') drop();
        fail(err);
      } finally {
        setBusyId(null);
      }
    }, [confirming, copy.removed, copy.reported, copy.reportedHidden, fail, onChangeWorn, onToast]);

    const patchWorn = useCallback(
      (key: string, patch: Partial<Pick<WornAccessory, 'anchor' | 'placement' | 'name'>>) => {
        onChangeWorn((prev) => prev.map((w) => (w.key === key ? { ...w, ...patch } : w)));
      },
      [onChangeWorn]
    );

    const handlePick = useCallback(
      async (file: File | undefined) => {
        if (!file || preparing) return;
        const others = worn.filter((w) => w.key !== draftKey);
        if (others.length >= MAX_WORN_ACCESSORIES) {
          onToast(copy.wornFull.replace('{n}', String(MAX_WORN_ACCESSORIES)));
          return;
        }
        setPreparing(true);
        try {
          const prepared = await prepareAccessoryImage(file);
          const key = `d${(++draftSeqRef.current).toString(16)}`;
          const previousKey = draftKey;
          const anchor = draft?.anchor ?? 'head';
          const name = draftName || nameFromFile(file.name);
          draftBlobRef.current = prepared.blob;
          setDraftKey(key);
          setDraftName(name);
          setConsent(false);
          onChangeWorn((prev) => [
            ...prev.filter((w) => w.key !== previousKey),
            {
              key,
              libraryId: null,
              name: name || copy.tabUpload,
              anchor,
              placement: DEFAULT_PLACEMENT[anchor],
              src: prepared.url,
              width: prepared.width,
              height: prepared.height,
            },
          ]);
        } catch (err) {
          fail(err);
        } finally {
          setPreparing(false);
        }
      },
      [copy.tabUpload, copy.wornFull, draft?.anchor, draftKey, draftName, fail, onChangeWorn, onToast, preparing, worn]
    );

    const handleUpload = useCallback(async () => {
      const blob = draftBlobRef.current;
      if (!draft || !blob || uploading) return;
      const name = sanitizeAccessoryName(draftName);
      if (!name) {
        onToast(accessoryErrorMessage(copy, 'bad_name'));
        return;
      }
      if (!consent) {
        onToast(accessoryErrorMessage(copy, 'consent_required'));
        return;
      }
      setUploading(true);
      try {
        const item = await uploadAccessory({ name, anchor: draft.anchor, placement: draft.placement, image: blob });
        const key = draft.key;
        onChangeWorn((prev) => prev.map((w) => (w.key === key ? wornFromLibraryItem(item) : w)));
        setItems((prev) => [item, ...prev.filter((it) => it.id !== item.id)]);
        if (status !== 'ready') setStatus('ready');
        draftBlobRef.current = null;
        setDraftKey(null);
        setDraftName('');
        setConsent(false);
        setTab('library');
        onToast(copy.uploaded);
      } catch (err) {
        if (errorCodeOf(err) === 'unavailable') setStatus('unavailable');
        fail(err);
      } finally {
        setUploading(false);
      }
    }, [consent, copy, draft, draftName, fail, onChangeWorn, onToast, status, uploading]);

    if (!open) return null;

    const confirmTarget = confirming ? (items.find((it) => it.id === confirming.id) ?? null) : null;
    const cloudReady = status !== 'unavailable';

    const tabs: Array<{ id: PanelTab; label: string }> = [
      { id: 'library', label: copy.tabLibrary },
      { id: 'worn', label: `${copy.tabWorn} ${worn.length}/${MAX_WORN_ACCESSORIES}` },
      { id: 'upload', label: copy.tabUpload },
    ];

    return (
      <section
        aria-label={copy.title}
        data-accessory-library-panel=""
        className={`fixed z-30 rounded-[20px] hig-material-elevated flex flex-col overflow-hidden ${
          isMobile
            ? 'left-3 right-3 top-[calc(env(safe-area-inset-top)+64px)] max-h-[62vh]'
            : 'top-[76px] right-3 w-[348px] max-h-[calc(100vh-180px)]'
        }`}
      >
        <header className="flex items-center gap-2 px-3.5 pt-3 pb-2 shrink-0">
          <Ribbon className="w-4 h-4" style={{ color: 'var(--md-sys-color-primary)' }} />
          <h2 className="text-[13px] font-semibold flex-1" style={{ color: 'var(--md-sys-color-on-surface)' }}>
            {copy.title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={copy.close}
            title={copy.close}
            className="md3-interactive w-7.5 h-7.5 rounded-full flex items-center justify-center cursor-pointer shrink-0"
            style={{ ...pillStyle(false), color: 'var(--md-sys-color-on-surface-variant)' }}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </header>

        <div className="flex items-center gap-1.5 px-3.5 pb-2 shrink-0" role="tablist">
          {tabs.map((entry) => (
            <button
              key={entry.id}
              type="button"
              role="tab"
              aria-selected={tab === entry.id}
              data-accessory-tab={entry.id}
              onClick={() => setTab(entry.id)}
              className="md3-interactive flex-1 h-8 px-2 rounded-full text-[12px] font-medium cursor-pointer tabular-nums"
              style={pillStyle(tab === entry.id)}
            >
              {entry.label}
            </button>
          ))}
        </div>

        <div className="px-3.5 pb-3 overflow-y-auto flex flex-col gap-2.5">
          {tab === 'library' && (
            <>
              {confirmTarget && confirming && (
                <div
                  role="alertdialog"
                  aria-label={confirming.kind === 'remove' ? copy.remove : copy.report}
                  className="rounded-[14px] px-3 py-2.5 text-[12px] leading-relaxed"
                  style={{
                    background: 'var(--md-sys-color-error-container)',
                    color: 'var(--md-sys-color-on-error-container)',
                  }}
                >
                  {(confirming.kind === 'remove' ? copy.removeConfirm : copy.reportConfirm).replace(
                    '{name}',
                    confirmTarget.name
                  )}
                  <div className="flex gap-1.5 mt-2">
                    <button
                      type="button"
                      data-accessory-confirm=""
                      onClick={() => void runConfirmed()}
                      className="md3-interactive h-7.5 px-3 rounded-full text-[12px] font-semibold cursor-pointer"
                      style={{
                        background: 'var(--md-sys-color-error)',
                        color: 'var(--md-sys-color-on-error)',
                      }}
                    >
                      {confirming.kind === 'remove' ? copy.remove : copy.report}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirming(null)}
                      className="md3-interactive h-7.5 px-3 rounded-full text-[12px] font-medium cursor-pointer"
                      style={pillStyle(false)}
                    >
                      {copy.cancel}
                    </button>
                  </div>
                </div>
              )}

              {status === 'loading' && (
                <p className="text-[12px] py-6 text-center" style={mutedText}>
                  {copy.loading}
                </p>
              )}

              {(status === 'unavailable' || status === 'error') && (
                <div className="py-4 text-center">
                  <p className="text-[12.5px] font-medium" style={{ color: 'var(--md-sys-color-on-surface)' }}>
                    {status === 'unavailable' ? copy.unavailable : copy.networkError}
                  </p>
                  {status === 'unavailable' && (
                    <p className="text-[11px] mt-1 leading-relaxed" style={mutedText}>
                      {copy.unavailableHint}
                    </p>
                  )}
                </div>
              )}

              {status === 'ready' && items.length === 0 && (
                <p className="text-[12px] py-6 text-center leading-relaxed" style={mutedText}>
                  {copy.empty}
                </p>
              )}

              {items.length > 0 && (
                <div className="grid grid-cols-3 gap-2" data-accessory-grid="">
                  {items.map((item) => {
                    const isWorn = worn.some((w) => w.key === item.id);
                    const wasReported = reported.has(item.id);
                    return (
                      <div
                        key={item.id}
                        data-accessory-item={item.id}
                        className="relative rounded-[14px] overflow-hidden"
                        style={{
                          background: 'var(--md-sys-color-surface-container-low)',
                          border: `1px solid ${
                            isWorn ? 'var(--md-sys-color-primary)' : 'var(--md-sys-color-outline-variant)'
                          }`,
                          opacity: busyId === item.id ? 0.5 : 1,
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => toggleWear(item)}
                          aria-pressed={isWorn}
                          title={`${isWorn ? copy.takeOff : copy.wear}: ${item.name}`}
                          className="md3-interactive block w-full cursor-pointer text-left"
                        >
                          <div className="aspect-square flex items-center justify-center p-1.5" style={{ background: CHECKER_BG }}>
                            <img
                              src={accessoryImageUrl(item.id)}
                              alt={item.name}
                              loading="lazy"
                              draggable={false}
                              className="max-w-full max-h-full object-contain"
                            />
                          </div>
                          <div className="px-1.5 pt-1 pb-1">
                            <div
                              className="text-[11.5px] font-medium truncate"
                              style={{ color: 'var(--md-sys-color-on-surface)' }}
                            >
                              {item.name}
                            </div>
                            <div className="text-[10px] truncate" style={mutedText}>
                              {copy.anchors[item.anchor]}
                              {item.mine ? ` · ${copy.mineBadge}` : ''}
                            </div>
                          </div>
                        </button>
                        {isWorn && (
                          <span
                            className="absolute top-1 left-1 w-5 h-5 rounded-full flex items-center justify-center pointer-events-none"
                            style={{
                              background: 'var(--md-sys-color-primary)',
                              color: 'var(--md-sys-color-on-primary)',
                            }}
                          >
                            <Check className="w-3 h-3" />
                          </span>
                        )}
                        <div className="flex items-center justify-between gap-1 px-1 pb-1">
                          <button
                            type="button"
                            data-accessory-like=""
                            onClick={() => void toggleLike(item)}
                            aria-pressed={item.liked}
                            aria-label={`${item.liked ? copy.unlike : copy.like}: ${item.name}`}
                            title={item.liked ? copy.unlike : copy.like}
                            className="md3-interactive h-6 px-1.5 rounded-full flex items-center gap-1 text-[10.5px] font-medium tabular-nums cursor-pointer"
                            style={{
                              background: 'var(--md-sys-color-surface-container)',
                              color: item.liked
                                ? 'var(--md-sys-color-error)'
                                : 'var(--md-sys-color-on-surface-variant)',
                              border: '1px solid var(--md-sys-color-outline-variant)',
                            }}
                          >
                            <Heart className="w-3 h-3" fill={item.liked ? 'currentColor' : 'none'} />
                            {item.likes}
                          </button>
                          {(item.mine || !wasReported) && (
                            <button
                              type="button"
                              disabled={busyId !== null}
                              data-accessory-action={item.mine ? 'remove' : 'report'}
                              onClick={() => setConfirming({ id: item.id, kind: item.mine ? 'remove' : 'report' })}
                              aria-label={`${item.mine ? copy.remove : copy.report}: ${item.name}`}
                              title={item.mine ? copy.remove : copy.report}
                              className="md3-interactive w-6 h-6 rounded-full flex items-center justify-center cursor-pointer"
                              style={{
                                background: 'var(--md-sys-color-surface-container)',
                                color: item.mine
                                  ? 'var(--md-sys-color-error)'
                                  : 'var(--md-sys-color-on-surface-variant)',
                                border: '1px solid var(--md-sys-color-outline-variant)',
                              }}
                            >
                              {item.mine ? <Trash2 className="w-3 h-3" /> : <Flag className="w-3 h-3" />}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {status !== 'loading' && (
                <div className="flex items-center gap-1.5">
                  {nextCursor && (
                    <button
                      type="button"
                      disabled={loadingMore}
                      onClick={() => void loadMore()}
                      className="md3-interactive flex-1 h-8 rounded-full text-[12px] font-medium cursor-pointer disabled:opacity-50"
                      style={pillStyle(false)}
                    >
                      {loadingMore ? copy.loading : copy.loadMore}
                    </button>
                  )}
                  <button
                    type="button"
                    data-accessory-sync=""
                    onClick={() => void loadFirstPage()}
                    className="md3-interactive h-8 px-3 rounded-full text-[12px] font-medium flex items-center gap-1.5 cursor-pointer"
                    style={pillStyle(false)}
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    {copy.refresh}
                  </button>
                  {syncedAt !== null && status === 'ready' && (
                    <span className="text-[11px] tabular-nums" style={mutedText} data-accessory-synced="">
                      {copy.syncedAt.replace(
                        '{time}',
                        new Date(syncedAt).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })
                      )}
                    </span>
                  )}
                </div>
              )}
            </>
          )}

          {tab === 'worn' && (
            <>
              {worn.length === 0 && (
                <p className="text-[12px] py-6 text-center leading-relaxed" style={mutedText}>
                  {copy.wornEmpty}
                </p>
              )}
              {worn.map((item) => (
                <div
                  key={item.key}
                  data-accessory-worn={item.key}
                  className="rounded-[14px] px-2.5 pt-2 pb-1"
                  style={{
                    background: 'var(--md-sys-color-surface-container-low)',
                    border: '1px solid var(--md-sys-color-outline-variant)',
                  }}
                >
                  <div className="flex items-center gap-2">
                    <div
                      className="w-9 h-9 rounded-[10px] shrink-0 flex items-center justify-center p-0.5"
                      style={{ background: CHECKER_BG }}
                    >
                      <img src={item.src} alt="" draggable={false} className="max-w-full max-h-full object-contain" />
                    </div>
                    <span
                      className="text-[12.5px] font-semibold truncate flex-1"
                      style={{ color: 'var(--md-sys-color-on-surface)' }}
                    >
                      {item.name}
                      {item.libraryId === null && (
                        <span
                          className="ml-1.5 px-1.5 py-0.5 rounded-full text-[10px] font-medium align-middle"
                          style={{
                            background: 'var(--md-sys-color-secondary-container)',
                            color: 'var(--md-sys-color-on-secondary-container)',
                          }}
                        >
                          {copy.localBadge}
                        </span>
                      )}
                    </span>
                    {item.libraryId === null && item.key === draftKey && cloudReady && (
                      <button
                        type="button"
                        onClick={() => setTab('upload')}
                        className="md3-interactive h-7.5 px-2.5 rounded-full text-[11.5px] font-medium flex items-center gap-1 cursor-pointer shrink-0"
                        style={pillStyle(false)}
                      >
                        <CloudUpload className="w-3.5 h-3.5" />
                        {copy.publishDraft}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onChangeWorn((prev) => prev.filter((w) => w.key !== item.key))}
                      aria-label={`${copy.takeOff}: ${item.name}`}
                      title={copy.takeOff}
                      className="md3-interactive w-7.5 h-7.5 rounded-full flex items-center justify-center cursor-pointer shrink-0"
                      style={{ ...pillStyle(false), color: 'var(--md-sys-color-error)' }}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <PlacementEditor
                    copy={copy}
                    anchor={item.anchor}
                    placement={item.placement}
                    onChangeAnchor={(anchor) => patchWorn(item.key, { anchor, placement: DEFAULT_PLACEMENT[anchor] })}
                    onChangePlacement={(patch) => patchWorn(item.key, { placement: { ...item.placement, ...patch } })}
                  />
                </div>
              ))}
              {worn.length > 1 && (
                <button
                  type="button"
                  onClick={() => onChangeWorn(() => [])}
                  className="md3-interactive h-8 rounded-full text-[12px] font-medium cursor-pointer"
                  style={pillStyle(false)}
                >
                  {copy.takeOffAll}
                </button>
              )}
            </>
          )}

          {tab === 'upload' && (
            <>
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/webp,image/jpeg,image/gif"
                className="hidden"
                data-accessory-file=""
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  void handlePick(file);
                }}
              />
              <button
                type="button"
                disabled={preparing}
                onClick={() => fileRef.current?.click()}
                className="md3-interactive h-9 rounded-full text-[12.5px] font-medium flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                style={pillStyle(!draft)}
              >
                <ImagePlus className="w-4 h-4" />
                {preparing ? copy.loading : draft ? copy.pickAnother : copy.pickImage}
              </button>
              <p className="text-[11px] leading-relaxed" style={mutedText}>
                {draft ? copy.tryOnHint : copy.pickHint}
              </p>

              {draft && (
                <>
                  <div
                    className="rounded-[14px] px-2.5 pt-2 pb-1"
                    style={{
                      background: 'var(--md-sys-color-surface-container-low)',
                      border: '1px solid var(--md-sys-color-outline-variant)',
                    }}
                  >
                    <div className="flex items-center gap-2">
                      <div
                        className="w-12 h-12 rounded-[10px] shrink-0 flex items-center justify-center p-0.5"
                        style={{ background: CHECKER_BG }}
                      >
                        <img src={draft.src} alt="" draggable={false} className="max-w-full max-h-full object-contain" />
                      </div>
                      <label className="flex-1 min-w-0">
                        <span className="block text-[11px] font-medium mb-0.5" style={mutedText}>
                          {copy.nameLabel}
                        </span>
                        <input
                          type="text"
                          value={draftName}
                          maxLength={ACCESSORY_LIMITS.maxNameLength}
                          placeholder={copy.namePlaceholder}
                          data-accessory-name=""
                          onChange={(e) => setDraftName(e.target.value)}
                          onBlur={() => {
                            const name = sanitizeAccessoryName(draftName);
                            if (name) patchWorn(draft.key, { name });
                          }}
                          className="w-full h-8 px-2.5 rounded-[10px] text-[12.5px] outline-none"
                          style={{
                            background: 'var(--md-sys-color-surface-container)',
                            color: 'var(--md-sys-color-on-surface)',
                            border: '1px solid var(--md-sys-color-outline-variant)',
                          }}
                        />
                      </label>
                    </div>
                    <PlacementEditor
                      copy={copy}
                      anchor={draft.anchor}
                      placement={draft.placement}
                      onChangeAnchor={(anchor) =>
                        patchWorn(draft.key, { anchor, placement: DEFAULT_PLACEMENT[anchor] })
                      }
                      onChangePlacement={(patch) =>
                        patchWorn(draft.key, { placement: { ...draft.placement, ...patch } })
                      }
                    />
                  </div>

                  {cloudReady ? (
                    <>
                      <label
                        className="flex items-start gap-2 text-[11.5px] leading-relaxed cursor-pointer"
                        style={{ color: 'var(--md-sys-color-on-surface)' }}
                      >
                        <input
                          type="checkbox"
                          checked={consent}
                          data-accessory-consent=""
                          onChange={(e) => setConsent(e.target.checked)}
                          className="mt-0.5 shrink-0"
                        />
                        <span>{copy.consent}</span>
                      </label>
                      <button
                        type="button"
                        disabled={uploading || !consent}
                        data-accessory-upload=""
                        onClick={() => void handleUpload()}
                        className="md3-interactive h-9 rounded-full text-[12.5px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        style={pillStyle(true)}
                      >
                        <CloudUpload className="w-4 h-4" />
                        {uploading ? copy.uploading : copy.upload}
                      </button>
                    </>
                  ) : (
                    <p className="text-[11.5px] leading-relaxed" style={mutedText}>
                      {copy.unavailable}
                    </p>
                  )}
                </>
              )}
            </>
          )}
        </div>
      </section>
    );
  }
);
