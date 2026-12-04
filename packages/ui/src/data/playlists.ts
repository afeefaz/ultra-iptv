import { perf, listPlaylists, log, type ContentKind, type PlaylistRecord, type RefreshResult } from '@ultra/core';
import { createSignal } from 'solid-js';
import { catalog, onCatalogEvent, takeMoveToFiles } from './catalog';

const ACTIVE_KEY = 'ultraiptv.activePlaylist';
const REFRESH_AFTER_LAUNCH_MS = 15_000;
const HOUR = 3600_000;

const [playlists, setPlaylists] = createSignal<PlaylistRecord[]>([]);
const [loaded, setLoaded] = createSignal(false);
const [activeIdSignal, setActiveIdSignal] = createSignal<string | null>(readActive());
const [refreshing, setRefreshing] = createSignal<Record<string, boolean>>({});
/** Loading progress of running refreshes (spec §5: the user sees what is happening). */
export interface LoadProgress {
  /** 0–100. */
  percent: number;
  saved: Partial<Record<ContentKind, number>>;
}
const [loadProgress, setLoadProgress] = createSignal<Record<string, LoadProgress>>({});
export { loadProgress };

/** Bumped whenever a playlist's catalogue changes; screens re-query on it. */
const [catalogVersion, setCatalogVersion] = createSignal<Record<string, number>>({});

export { catalogVersion, loaded as playlistsLoaded, playlists, refreshing };

export const activePlaylist = (): PlaylistRecord | null => {
  const list = playlists();
  const id = activeIdSignal();
  return list.filter((p) => p.id === id)[0] ?? list[0] ?? null;
};

export const versionOf = (playlistId: string | null | undefined): number =>
  playlistId ? (catalogVersion()[playlistId] ?? 0) : 0;

export async function reloadPlaylists(): Promise<void> {
  try {
    setPlaylists(await listPlaylists());
    perf.mark('startup.playlistsRead');
  } catch (e) {
    log.error('playlist', 'could not read playlists', { error: e });
  } finally {
    setLoaded(true);
  }
}

export function setActivePlaylist(id: string): void {
  setActiveIdSignal(id);
  try {
    localStorage.setItem(ACTIVE_KEY, id);
  } catch {
    // ignore
  }
  log.info('playlist', 'switched', { playlist: id });
  const record = playlists().filter((p) => p.id === id)[0];
  if (record && shouldAutoRefresh(record)) void refreshPlaylist(id);
}

export function isStale(p: PlaylistRecord, now = Date.now()): boolean {
  return !p.lastSync || now - p.lastSync > p.refreshHours * HOUR;
}

/** After the provider's server refused or didn't answer, the app waits this long before asking again by itself. */
export const SERVER_ERROR_PAUSE_MS = 30 * 60 * 1000;

/**
 * Whether the app may update a playlist by itself (when it opens, or on switching to it). Pressing
 * Refresh always works. Not by itself: after Stop, after an update that never finished (the app
 * was closed, maybe by the system for memory, so it would close again), or within 30 minutes of the server
 * refusing or not answering, so a struggling provider isn't asked again and again.
 */
export function shouldAutoRefresh(p: PlaylistRecord, now = Date.now()): boolean {
  if (!isStale(p, now)) return false;
  const error = p.lastError;
  if (!error) return true;
  // Stopped, or closed while updating: only the Refresh button starts it again.
  if (error.code === 'interrupted' || error.code === 'cancelled') return false;
  const serverTrouble = (error.code === 'http' && (error.status ?? 0) >= 500) || error.code === 'timeout';
  return !(serverTrouble && p.lastAttempt && now - p.lastAttempt < SERVER_ERROR_PAUSE_MS);
}

/** Stop pressed: what was already saved stays. */
export function stopRefresh(id: string): void {
  catalog()
    .call('stopRefresh', id)
    .catch((e: unknown) => log.warn('playlist', 'stop failed', { playlist: id, error: e }));
}

/** Background refresh (spec §6): cached data stays on screen while this runs. */
export async function refreshPlaylist(id: string): Promise<RefreshResult | null> {
  setRefreshing((r) => ({ ...r, [id]: true }));
  setLoadProgress((p) => ({ ...p, [id]: { percent: 0, saved: {} } }));
  try {
    return await catalog().call('refresh', id);
  } catch (e) {
    log.warn('playlist', 'refresh request failed', { playlist: id, error: e });
    return null;
  } finally {
    setRefreshing((r) => ({ ...r, [id]: false }));
    setLoadProgress((p) => {
      const next = { ...p };
      delete next[id];
      return next;
    });
    void reloadPlaylists();
  }
}

let started = false;

/** Loads playlists, listens for worker changes, and refreshes the active playlist if it is stale. */
export function startPlaylists(): void {
  if (started) return;
  started = true;
  onCatalogEvent((e) => {
    if (e.event === 'progress') {
      const { playlistId, done, total, kind, count } = e.progress;
      setLoadProgress((p) => {
        const prev = p[playlistId] ?? { percent: 0, saved: {} };
        const saved = kind && count !== undefined ? { ...prev.saved, [kind]: count } : prev.saved;
        return { ...p, [playlistId]: { percent: Math.round((done / total) * 100), saved } };
      });
      return;
    }
    if (e.event !== 'changed') return;
    // Only catalogue writes bump the version; favourites/metadata changes just reload the list.
    if (e.playlistId && e.kinds.length) bump(e.playlistId);
    scheduleReload();
  });
  void reloadPlaylists().then(async () => {
    const active = activePlaylist();
    // First launch after Classic went: every playlist loads again into files, the one on screen first.
    if (await takeMoveToFiles()) {
      const all = playlists();
      const order = active ? [active].concat(all.filter((p) => p.id !== active.id)) : all;
      for (const p of order) await refreshPlaylist(p.id);
      return;
    }
    if (!active || !shouldAutoRefresh(active)) return;
    // Launch comes first: what's stored is fine to show for a few more seconds.
    setTimeout(() => {
      const current = activePlaylist();
      if (current && shouldAutoRefresh(current)) void refreshPlaylist(current.id);
    }, active.lastSync ? REFRESH_AFTER_LAUNCH_MS : 0);
  });
}

function bump(playlistId: string): void {
  setCatalogVersion((v) => ({ ...v, [playlistId]: (v[playlistId] ?? 0) + 1 }));
}

let reloadTimer: ReturnType<typeof setTimeout> | null = null;
function scheduleReload(): void {
  if (reloadTimer) return;
  reloadTimer = setTimeout(() => {
    reloadTimer = null;
    void reloadPlaylists();
  }, 150);
}

function readActive(): string | null {
  try {
    return localStorage.getItem(ACTIVE_KEY);
  } catch {
    return null;
  }
}
