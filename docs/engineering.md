# Engineering guide

How this codebase is built, and what every change has to respect. `docs/spec.md` says what the product is; `docs/performance.md` says how fast it must be and how that's measured.

## Product rules

These don't bend for a feature. If a feature seems to need one broken, raise it first.

1. **No third-party services, and no backend that can read your data.** The app talks to the user's IPTV provider, plus our relay (`apps/relay`), which holds encrypted data it has no key for. The app contacts it only when the user presses Refresh, Push, Pull or Link, or changes a playlist after having pressed Refresh once, and never on a timer. Apart from the update check, a device that has never pressed any of them sends nothing. The one exception is the update check: where the app can update itself (Android, Mac, Windows), it reads our website's public `latest.json` by itself at most every 12 hours (`data/autoUpdate.ts`), a plain request that sends nothing about the user, and offers the new version in a popup. The other contacts are only when pressed: Check for updates reads the same file, Update downloads from our GitHub releases, and Trailer loads our website's trailer page (`apps/relay/page/public/trailer.html`), which plays the provider's YouTube trailer. YouTube is the one outside service, because it's free and the app talks to it directly, with nothing of ours to run. No telemetry, crash reporting, CDNs or outside speed-test servers.
2. **Nothing readable leaves the device.** Logs, performance data and usage counts stay local until the user exports them. Stored logs hide servers and logins; the debug screen and its Export show them (`docs/debugging.md`).
3. **No content.** The app ships no channels, streams or provider details.
4. **One codebase.** Samsung, Android (phone, TV, Fire TV) and web share the UI. Differences live behind `Platform`, never in `if (samsung)` branches in screens.
5. **It's a sofa app first.** Everything must work with a remote, on old TVs, with 50,000-item catalogues.

## Architecture

```
apps/web        Entry point; picks the platform at runtime
apps/android    Capacitor shell and the native player plugin (Java)
apps/desktop    Mac and Windows app: Tauri shell, mpv player and native helpers (Rust, Obj-C on the Mac)
apps/tizen      Samsung config.xml and icon
apps/relay      Cloudflare Worker: encrypted mailbox and the playlist website
packages/ui     Screens, components, focus, keys, translations, styles
packages/worker Catalogue worker and its typed RPC
packages/platform  One adapter per platform: player, keys, files, device info
packages/core   No UI: catalogue, sources, network, logging, tracing, encryption
```

Dependencies only point downward: `ui` → `worker`, `platform` → `core`. `core` imports none of them.

**Data flow**

- **The worker owns writes.** Network fetching, parsing and every database write go through `catalog().call(...)`. Adding a call means updating `WorkerApi` in `protocol.ts` and the map in `worker.ts`.
- **The page may read directly** through `core/catalog/queries.ts`, but big reads block it. Whole libraries go through `data/libraryCache.ts`, which uses a JSON copy of each section instead of reading rows one by one.
- **Screens stay alive under the player.** Returning from it doesn't rebuild them, so they react to the route (`currentRoute()`) rather than relying on being remounted, and `useKeyBarrier` stops them getting keys.
- **Device settings** live in `data/settings.ts` (`persisted`). Catalogue data lives in IndexedDB. Secrets are encrypted in the `secrets` store and never reach logs.
- **Playback** goes through the single `PlayerAdapter`, via `data/playback.ts`. Screens claim the video surface; they never touch a player.

**Changing the database:** raise `DB_VERSION` in `core/catalog/db.ts`. Adding an index rebuilds it over every row at the next launch: two indexes took about 30 s on the Samsung TV, during which nothing loads, and closing the app restarts the work. So add indexes rarely, and only for a measured reason.

**Adding a platform ability:** add an optional member to `Platform` in `platform/src/types.ts`, implement it per adapter, and have the UI handle its absence (`platform.download ?? fetchDownload`, or hide the feature).

## Conventions

**Code**

- TypeScript and SolidJS. Components are functions returning JSX; state is signals and memos.
- Comments explain *why*, and only where it isn't obvious. No commented-out code.
- Exact dependency versions in `package.json`.
- Files are named after what they export: `VodScreen.tsx`, `libraryCache.ts`.

**Solid pitfalls that have caused real bugs here**

- `createMemo` runs **immediately**, so anything expensive in one runs at mount. Keep work lazy (see `Library.normNames`).
- Module-level state outlives screens: it's how memory survives navigation, and also how it goes stale. Say in a comment what resets it.
- Screens unmount on every navigation. Anything to remember belongs in a module or `data/`, not a signal in the screen.

**Old browsers.** The Android and TV apps run the legacy bundle (Chrome 53 target). `check-legacy` fails the build on violations.

- CSS: flexbox only. No `gap`, grid, logical properties or `backdrop-filter`.
- JS: ES2016 after transpiling. The worker gets no polyfills, so it uses Chrome 53 built-ins only.
- Feature-detect newer APIs (`AbortController`, `PerformanceObserver`).

**Sizes and colours**

- Everything is in `rem`. One rem is 1/120 of the screen's width times the text-size setting, so a `rem` layout works from phones to 4K. `px` only for hairlines.
- A screen must survive text size 70–150%. Widths that hold text must grow: see `--text-scale` on `.pane-categories`.
- Colours come from the `:root` variables in `styles.css`.
- The accent colour can be changed in Settings, so never write its value in CSS. Use `--accent`, `--accent-light`, `--accent-soft` or `--accent-ring`. A new preset goes in `data/accent.ts`, whose test checks its contrast.

**Text**

- Every string goes in **both** `i18n/en.ts` and `i18n/ar.ts`; the type check enforces it.
- Arabic is a translation only: the layout stays left to right.
- Write for viewers, not engineers. Say what happened and what they can do.

## UI rules

- **Every action works by remote, touch and mouse.** Use `FocusButton` or `useFocusable`, inside a `FocusZone`. Test with arrow keys and with a tap.
- **Moving focus never acts.** Only OK or a tap acts. Focus-triggered actions caused several bugs.
- **Only the item you're on is filled.** It gets a solid fill, a white border and a breathing ring. Everything else stays unfilled, including primary buttons. A saved choice, like the open category or current tab, gets a marker: a thin border, an underline or accent text. The logo and progress bars are the only other solid accent. On touchscreens nothing stays highlighted, and a button only fills while pressed.
- **Keep the focus animation cheap.** It only changes the opacity of one ring on its own layer, in 12 steps a second, and holds still while focus is moving. Don't animate a border, shadow or size, which repaint on every frame.
- **Every screen has an obvious first focus** (`autofocus`), and never lands on Back.
- **Back always works, and is always on screen:** the remote key, the phone gesture, and a button you can see. Use `BackButton` on any page below a tab, and a Close (or Cancel) button in every dialog, sheet and picker. The gesture alone isn't enough: on a phone the app hides the system bars, so the first swipe from the edge only shows them, and computers have no Back key. Back returns to the same place, with the same scroll, focus and search.
- **Settings are drawn.** A choice that changes what's on screen gets a small drawing of the screen for each option, through `SketchPicker` (`components/Sketch.tsx`), with the drawings in `screens/settingsSketches.tsx`. Draw only the part the choice changes, keep the rest plain, and use `ink="accent"` for that part. Only choices with nothing to draw stay as plain option cards: languages, sort orders, stream format, the colour swatches and the Home sections.
- **Lists use `VirtualList` or `VirtualGrid`** when they can be long, with fixed row heights.
- **Text input** goes through `TextField`, which handles the TV keyboard and the phone's.
- **Tapping outside closes** dialogs and sheets. Dialogs trap focus.
- **No text overflow.** Long provider names are normal, including Arabic: truncate them, and use `<bdi>` for anything from a provider.

## Logging, tracing and usage

Three tools, for three questions:

| Tool | Answers | Example |
|---|---|---|
| `log` | What happened, and why did it fail? | `log.warn('player', 'stalled', { seconds })` |
| `perf` | How long, how often, how big? | `perf.span('library.load.live')` |
| `track` | Which features are used? | `track('search.channels')` |

- **Never put in `perf` or `track`:** URLs, hosts, logins, channel or movie names, or anything typed. Use operations, kinds and numbers.
- `log` redacts, but still don't log what you don't need.
- **Names:** dotted lowercase, general to specific: `net.ttfb.get_live_streams`, `screen.movies`, `cache.library.hit.vod`.
- **What must be traced:** any new network call, big read, cache, expensive sort or filter, or screen. The dictionary is in `docs/performance.md`.
- Keep frame-by-frame measuring off unless asked: it stops the CPU from sleeping.

## Performance rules

Budgets and how to run the tests are in `docs/performance.md`.

- **The main thread is for the interface.** Parsing and writing belong in the worker.
- **No O(n) over a whole catalogue on mount.** Compute lazily, then cache in `Library`.
- **Don't re-read what's in memory.** Returning from a player or page must not touch the database.
- **Don't repaint everything.** No signal should make a whole list re-render.
- **Measure before and after** any optimisation, on the slowest real device.
- **No block the size of a whole list.** On a 32-bit TV the page engine has little address space left, and failing to get one large block crashes it outright, even with memory free. Catalogues reach 190,000 movies. So text goes to and from files in pieces of at most 4 MB (`pieces`, `writeInPieces`, `readInPieces` in `fileStore.ts`), sizes are counted through a small buffer (`measure`), and big JSON lists are parsed in batches (`mapJsonArray`). `TextEncoder.encode` and `ArrayBuffer`s are outside the JavaScript heap, so heap readings don't show them.
- **Weak devices save one list at a time.** `littleRoom()` (32-bit, or under 2 GB) turns off the second worker and downloads each big list only after the one before is saved.

## Testing

- `pnpm check` must pass before every commit: characters, types, lint, unit tests, both builds, legacy limits. Changes to `apps/desktop/src-tauri` also need `pnpm desktop:check` (cargo fmt, clippy, tests).
- **Unit tests** sit next to the code (`x.test.ts`) for logic: parsing, caching, player state, formatting. Anything that has broken once gets a test.
- **Real devices** for anything touching video, keys, layout or speed. Emulators and Chrome miss real problems.

| Change touches | Test on |
|---|---|
| Logic only | `pnpm check` |
| Screens or layout | Chrome (`?tv=1`), phone, Samsung TV; text size 70% and 150% |
| Keys or focus | Samsung TV remote, phone touch |
| Player | Samsung TV (AVPlay) and phone (ExoPlayer), live and movie |
| Android native code | Phone and Android TV emulator |
| Mac app (`apps/desktop`) | A release build (`pnpm desktop`), not only `--dev`: the packaged app's origin (`tauri://`) behaves differently from the dev server |
| Speed-sensitive code | `pnpm perf` before and after |

**The real account.** Performance tests run on the account already signed in on the devices. Tools must never type, read or print the login, must test one device at a time because of connection limits, and must keep channel names, hosts and logins out of the repo. Everyday development uses the mock provider (`pnpm dev`, see the README).

## New feature checklist

1. Does it respect the product rules? Does it fit an existing screen?
2. Does it work by remote, touch and mouse, with a sensible first focus and an on-screen Back or Close?
3. A new setting that changes the screen: is it drawn (`SketchPicker`)?
4. Strings in English and Arabic?
5. Does it work at text size 70–150%, on phone and TV?
6. New platform ability behind `Platform`, handled where absent?
7. On the legacy bundle (`check-legacy`)?
8. Traced with `perf`, and counted with `track` if it's a feature?
9. Does it hold up on a 50,000-item catalogue? Within budget?
10. Tests for the logic? Tried on the devices in the table above?
11. Docs updated if behaviour or commands changed?

## Git and releases

- **One branch, `main`,** for now. Use a short-lived branch for risky work, and delete it after merging.
- **Commit messages:** a short imperative first line, then what changed and why.
- **Never commit:** signing keys, `.env` files, `perf-results/`, or anything with a real provider's details. The repo is public, and history stays public.
- **Commits use the GitHub no-reply email,** set in this repo's git config.
- **Android releases:** raise `versionCode` and `versionName`, then follow `docs/sideloading.md`. Sign only with the release key in `~/.ultra-iptv/`; a different key forces everyone to reinstall.
- **Mac releases:** `pnpm desktop -- --release` and the steps in `docs/sideloading.md` (Releasing the Mac app). Updates are signed with `~/.ultra-iptv/desktop-updater.key`; without it, Macs can only update by hand.
- **Licensing:** the code is MIT. Check a new dependency's license and update `THIRD_PARTY_NOTICES.md`. GPL libraries affect how the APK can be shared. The Mac app's mpv and FFmpeg must stay LGPL builds, dynamically linked (`scripts/desktop-libmpv.mjs`).
