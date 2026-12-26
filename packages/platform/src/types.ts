export type Digit = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

/** Remote keys normalised across Tizen, webOS, Android and the web (spec §4.1). */
export type Key =
  | 'up'
  | 'down'
  | 'left'
  | 'right'
  | 'ok'
  | 'back'
  | 'menu'
  | 'info'
  | 'playPause'
  | 'play'
  | 'pause'
  | 'stop'
  | 'ff'
  | 'rew'
  | 'chUp'
  | 'chDown'
  | 'red'
  | 'green'
  | 'yellow'
  | 'blue'
  | `digit${Digit}`;

export interface KeyPress {
  key: Key;
  /** Raw `key` name or keyCode, for the debug screen. */
  raw: string | number;
  repeat: boolean;
}

/** Return `true` when the press was handled, so the platform can suppress its default. */
export type KeyHandler = (press: KeyPress) => boolean;

export interface KeysAdapter {
  start(handler: KeyHandler): () => void;
}

export interface FileExportAdapter {
  exportText(filename: string, mimeType: string, text: string): Promise<void>;
}

export type PlatformId = 'web' | 'tizen' | 'webos' | 'android' | 'macos' | 'windows';

export interface DeviceInfo {
  platform: PlatformId;
  engine: string;
  userAgent: string;
  screen: { width: number; height: number; pixelRatio: number };
  language: string;
  model?: string;
  osVersion?: string;
}

/** Text files under one folder of the app's own storage. Paths are relative, `/`-separated. */
export interface CatalogFiles {
  write(path: string, text: string): Promise<void>;
  /** Adds to the end of a file; `start` empties it first. */
  append(path: string, text: string, start: boolean): Promise<void>;
  /**
   * `count` characters (code points: an emoji is one) from `byteOffset` (UTF-8 bytes), or null
   * when the file doesn't exist.
   */
  readSlice(path: string, byteOffset: number, count: number): Promise<string | null>;
  /** Null when the file doesn't exist. */
  read(path: string): Promise<string | null>;
  /** Removes a folder and everything in it; nothing happens if it's missing. */
  removeDir(path: string): Promise<void>;
  /** Names in a catalogue folder (none if missing), to find leftovers of a crashed update. */
  list?(path: string): Promise<string[]>;
  /** Free space on the device, in bytes, when the platform can tell. */
  freeBytes(): Promise<number | undefined>;
}

export interface Platform {
  id: PlatformId;
  keys: KeysAdapter;
  fileExport: FileExportAdapter;
  device(): DeviceInfo;
  /**
   * `native`: the device's own keyboard, with every language it has (phones, desktop, Android TV,
   * Samsung). `osk`: the app's on-screen keyboard, English letters only (the browser's TV test mode).
   */
  textInput: 'osk' | 'native';
  /** One player per app, reused for every channel (spec §4.2). */
  createPlayer(): PlayerAdapter;
  /** Used from across the room with a remote, so some defaults differ from a phone's. */
  isTv?: () => boolean | Promise<boolean>;
  /** Slow graphics: leave out animations, which repaint a whole poster or panel per frame. */
  reducedEffects?: boolean;
  /** Whether `auto` stream format should pick HLS (browsers) over raw TS (TVs play TS natively). */
  prefersHls: boolean;
  /**
   * Native HTTP without browser limits (CORS, forced HTTPS). When present, the catalogue worker's
   * requests are sent through it instead of the page's `fetch`.
   */
  http?: (request: HttpRequest) => Promise<HttpResponse>;
  /**
   * Files in the app's own folder, outside the browser's storage limit (a Samsung TV gives the web
   * database 80 MB): where the catalogue is kept. Missing in a browser, which keeps it in the database.
   */
  catalogFiles?: CatalogFiles;
  /** Device and app memory, for the optional readout next to the playlist. */
  systemUsage?: () => Promise<SystemUsage>;
  /** Storage paths and space, for the debug screen. */
  storageInfo?: () => Promise<StorageInfo>;
  /** Reads a URL natively without keeping the data (speed test). Others read it with `fetch`. */
  download?: (url: string, options: DownloadOptions) => Promise<DownloadResult>;
  /** Hands a stream to another installed player app (Android). */
  openExternal?: (url: string, title: string) => Promise<void>;
  /** Installs a new version from inside the app. Missing where a platform can't (Samsung, web). */
  updater?: AppUpdater;
  /**
   * Which way up the screen may be (Android phones: Settings → Display). Missing elsewhere: TVs and
   * computers stay landscape.
   */
  orientation?: { set(mode: ScreenOrientation): Promise<void> };
  /** The app window filling the whole screen (desktop). Missing where the app is always full screen. */
  windowFullscreen?: { get(): Promise<boolean>; set(on: boolean): Promise<void> };
  /**
   * The bytes of the key that encrypts saved logins, where the platform keeps it itself (the Mac
   * app: a private file, because WebKit would put a stored CryptoKey's key in the login keychain
   * and ask for its password after every update). Missing: the key lives in IndexedDB.
   */
  secretKey?: () => Promise<Uint8Array>;
  /** Called at exit from the root screen (Back on Home); platforms without an exit ignore it. */
  exit?: () => void;
}

export type UpdateProblem = 'network' | 'corrupt' | 'storage' | 'refused' | 'install';

export interface AppUpdater {
  /** Our website's release file for this platform; Android's when missing. */
  latestUrl?: string;
  /** The app replaces itself and restarts (the Mac); Android closes and is opened again. */
  relaunches?: boolean;
  /** `blocker` says why it can't: `location` when it runs from somewhere it can't replace itself. */
  info(): Promise<{ versionCode: number; canInstall: boolean; blocker?: 'location' }>;
  /** False if this device has no screen for it. */
  openInstallPermission(): Promise<boolean>;
  install(
    update: { url: string; sha256: string; versionName: string },
    events: {
      onProgress: (percent: number) => void;
      /** The system has it. The app closes when it's done, or the system asks to confirm first. */
      onInstalling: () => void;
      onCancelled: () => void;
      onProblem: (problem: UpdateProblem) => void;
    },
  ): Promise<void>;
}

/** All in bytes. A field is missing when this device can't report it. */
/** Where the app keeps its data and how full the device is, for the debug screen. */
export interface StorageInfo {
  /** The folder of the app's own files (the catalogue). */
  path?: string;
  /** The device's storage that folder is on. */
  totalBytes?: number;
  freeBytes?: number;
  /** Everything the app keeps: its folder, databases and caches. */
  appBytes?: number;
  /** The catalogue files alone. */
  catalogBytes?: number;
}

export interface SystemUsage {
  ramUsed?: number;
  ramTotal?: number;
  /** This app's own memory, as far as the platform can see it. */
  appUsed?: number;
}

export interface DownloadOptions {
  seconds: number;
  onProgress?: (bytes: number, ms: number) => void;
  isCancelled?: () => boolean;
}

export interface DownloadResult {
  status: number;
  ttfbMs: number;
  bytes: number;
  ms: number;
  compressed: boolean;
}

export interface HttpRequest {
  url: string;
  headers?: Record<string, string>;
  timeoutMs: number;
}

export interface HttpResponse {
  status: number;
  body: string;
}

// ---- Player (spec §4.2) ----

export type PlayerState = 'idle' | 'loading' | 'playing' | 'paused' | 'buffering' | 'ended' | 'error';
export type StreamContainer = 'hls' | 'ts' | 'progressive';
export type BufferProfile = 'low' | 'balanced' | 'stable';

export interface StreamSource {
  url: string;
  container: StreamContainer;
  live: boolean;
  headers?: { userAgent?: string; referrer?: string };
}

export interface LoadOptions {
  startAt?: number;
  buffer: BufferProfile;
}

export interface Track {
  id: string;
  label: string;
  lang?: string;
  selected: boolean;
}

export interface PlayerTracks {
  audio: Track[];
  text: Track[];
}

export interface PlayerStats {
  engine: string;
  width?: number;
  height?: number;
  bitrateKbps?: number;
  bufferSec?: number;
  droppedFrames?: number;
}

export interface PlayerError {
  kind: 'network' | 'media' | 'unsupported' | 'autoplay' | 'unknown';
  fatal: boolean;
  message: string;
  httpStatus?: number;
  /** The request never got an answer the page may read (typically a provider blocking browsers). */
  blocked?: boolean;
}

/**
 * How a full-screen picture of another shape meets the screen: whole with black bars (`fit`),
 * cropped at its edges to fill it (`fill`), or stretched to fill it (`stretch`).
 */
export type PictureFit = 'fit' | 'fill' | 'stretch';

/** Follows how the phone is held, or stays landscape or portrait. */
export type ScreenOrientation = 'auto' | 'landscape' | 'portrait';

/** A rectangle in CSS pixels relative to the viewport, or the whole screen, or hidden. */
export type VideoRect = { left: number; top: number; width: number; height: number } | 'fullscreen' | null;

export interface PlayerEvents {
  state: PlayerState;
  error: PlayerError;
  tracks: PlayerTracks;
  /** First frame rendered after `load()`. */
  firstFrame: undefined;
}

export interface PlayerAdapter {
  readonly engine: string;
  /** Puts the video surface in the app's video layer. */
  attach(layer: HTMLElement): void;
  setRect(rect: VideoRect): void;
  /** Full screen only: the Live preview always shows the whole picture. */
  setFit?(fit: PictureFit): void;
  load(source: StreamSource, options: LoadOptions): Promise<void>;
  play(): void;
  pause(): void;
  stop(): void;
  seek(seconds: number): void;
  /** Seconds; duration is 0 for live or unknown. */
  position(): { current: number; duration: number };
  /**
   * When the engine's clock last moved, in ms since the epoch, or undefined if it doesn't report
   * one. A stream that stops without an error or a buffering event shows up here and nowhere else.
   */
  lastProgressAt?(): number | undefined;
  tracks(): PlayerTracks;
  selectAudio(id: string): void;
  selectText(id: string | null): void;
  stats(): PlayerStats;
  on<E extends keyof PlayerEvents>(event: E, fn: (data: PlayerEvents[E]) => void): () => void;
}
