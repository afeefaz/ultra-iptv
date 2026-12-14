import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import type { ScreenOrientation, StorageInfo } from '../types';

/** Native side: apps/android/android/app/src/main/java/com/ultraiptv/player/UltraPlayerPlugin.java */
export interface NativeTrack {
  id: string;
  label: string;
  lang?: string;
  selected: boolean;
}

export interface UltraPlayerPlugin {
  load(options: {
    url: string;
    container: 'hls' | 'ts' | 'progressive';
    live: boolean;
    startAt?: number;
    buffer: 'low' | 'balanced' | 'stable';
    userAgent?: string;
    referrer?: string;
  }): Promise<void>;
  play(): Promise<void>;
  pause(): Promise<void>;
  stop(): Promise<void>;
  seek(options: { seconds: number }): Promise<void>;
  /** CSS pixels relative to the WebView. `overlay`: above the page (preview); `behind`: full screen under a transparent page. */
  setRect(options: { mode: 'hidden' | 'overlay' | 'behind'; left?: number; top?: number; width?: number; height?: number }): Promise<void>;
  /** Full screen only (`behind`): the preview always shows the whole picture. */
  setFit(options: { fit: 'fit' | 'fill' | 'stretch' }): Promise<void>;
  selectAudio(options: { id: string }): Promise<void>;
  selectText(options: { id: string | null }): Promise<void>;
  openExternal(options: { url: string; title: string }): Promise<void>;
  shareText(options: { filename: string; mimeType: string; text: string }): Promise<void>;
  systemUsage(): Promise<{ ramUsed: number; ramTotal: number; appUsed: number }>;
  isTv(): Promise<{ tv: boolean }>;
  /** Phones only; a TV stays landscape. */
  setOrientation(options: { mode: ScreenOrientation }): Promise<void>;
  /** Reads the URL for `seconds` and discards the data; 0 stops at the first response. */
  measureDownload(options: { url: string; seconds: number }): Promise<{ status: number; ttfbMs: number; bytes: number; ms: number }>;
  cancelDownload(): Promise<void>;
  addListener(event: 'downloadProgress', fn: (e: { bytes: number; ms: number }) => void): Promise<PluginListenerHandle>;
  addListener(event: 'state', fn: (e: { state: string }) => void): Promise<PluginListenerHandle>;
  addListener(event: 'error', fn: (e: { kind: string; fatal: boolean; message: string; httpStatus?: number }) => void): Promise<PluginListenerHandle>;
  addListener(event: 'tracks', fn: (e: { audio: NativeTrack[]; text: NativeTrack[] }) => void): Promise<PluginListenerHandle>;
  addListener(event: 'firstFrame', fn: () => void): Promise<PluginListenerHandle>;
  addListener(
    event: 'progress',
    fn: (e: { current: number; duration: number; width?: number; height?: number; bitrateKbps?: number; bufferSec?: number; droppedFrames?: number; renderedFrames?: number }) => void,
  ): Promise<PluginListenerHandle>;
}

export const UltraPlayer = registerPlugin<UltraPlayerPlugin>('UltraPlayer');

/** Native side: apps/android/android/app/src/main/java/com/ultraiptv/player/UltraUpdaterPlugin.java */
export interface UltraUpdaterPlugin {
  info(): Promise<{ versionCode: number; canInstall: boolean }>;
  openInstallPermission(): Promise<{ opened: boolean }>;
  install(options: { url: string; sha256: string }): Promise<void>;
  addListener(event: 'progress', fn: (e: { percent: number }) => void): Promise<PluginListenerHandle>;
  addListener(event: 'status', fn: (e: { state: 'confirm' | 'installed' | 'cancelled' | 'storage' | 'refused' }) => void): Promise<PluginListenerHandle>;
}

export const UltraUpdater = registerPlugin<UltraUpdaterPlugin>('UltraUpdater');

/** Native side: apps/android/android/app/src/main/java/com/ultraiptv/player/UltraFilesPlugin.java */
export interface UltraFilesPlugin {
  write(options: { path: string; text: string }): Promise<void>;
  append(options: { path: string; text: string; start: boolean }): Promise<void>;
  readSlice(options: { path: string; offset: number; count: number }): Promise<{ text?: string }>;
  read(options: { path: string }): Promise<{ text?: string }>;
  removeDir(options: { path: string }): Promise<void>;
  list(options: { path: string }): Promise<{ names: string[] }>;
  freeBytes(): Promise<{ bytes: number }>;
  storageInfo(): Promise<StorageInfo>;
}

export const UltraFiles = registerPlugin<UltraFilesPlugin>('UltraFiles');
