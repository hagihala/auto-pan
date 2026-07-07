# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

"Auto Pan by Window Position" is a **Manifest V3 Chrome extension** built with **TypeScript and
[WXT](https://wxt.dev/)**. It pans the audio of same-origin `<video>`/`<audio>` elements left/right
(and, optionally, vertically + distance) based on where the browser window sits relative to the
display center.

## Development workflow

Tooling: **pnpm** (package manager), **WXT** (build/dev/zip, Vite-based), **Biome** (lint + format),
**Vitest** (unit tests). `pnpm install` runs `wxt prepare`, which generates `.wxt/tsconfig.json`
(path aliases like `@/utils/...`) — required before typechecking works.

- `pnpm dev` — dev mode with auto-reload (opens a browser with the extension loaded).
- `pnpm build` — production build to `.output/chrome-mv3/`. For manual testing, "Load unpacked"
  that directory via `chrome://extensions` (Developer mode). Always verify against `pnpm build`
  output, not dev mode — the dev manifest contains extra HMR entries.
- `pnpm test` / `pnpm test:watch` — Vitest unit tests (pure functions in `utils/`).
- `pnpm check` / `pnpm check:fix` — Biome lint + format.
- `pnpm compile` — typecheck (`wxt prepare && tsc --noEmit`).
- `pnpm zip` — build the store/release zip into `.output/auto-pan-<version>.zip`.
- **Manual verification**: play a same-origin media element and move the window across the screen;
  audio should follow the window position (updates when a move/resize commits, not during a drag).
  The options page (the popup opened in a tab) shows a live multi-monitor preview of the pan split.
- **Release**: bump `"version"` in `package.json` (plain `x.y.z` — it becomes the manifest version)
  and merge to `main`. `.github/workflows/release.yml` builds, zips (`pnpm zip`), and publishes a
  GitHub Release tagged `v${version}` automatically. Do not create tags or releases by hand.

**The manifest is generated, not hand-written.** Global manifest fields (permissions, `options_ui`,
i18n description) live in `wxt.config.ts`; per-entrypoint fields (`matches`, `run_at`, `all_frames`)
live in each entrypoint's `defineContentScript(...)` / HTML file. Static assets in `public/`
(`icons/`, `_locales/`) are copied to the output root verbatim.

## Architecture

Three runtime contexts communicate via `chrome.runtime` messaging and `chrome.storage.local`.
The message protocol is typed in `utils/messages.ts`; keep its wire shape stable across versions
(a page loaded with an old content script may message a new background worker after an update).

- **`entrypoints/content.ts`** — injected into every frame at `document_start`. Detects media with a
  `MutationObserver` (plus an initial scan) and attaches a Web Audio graph
  (`MediaElementSource → panner → gain → destination`) to each. It recomputes the pan only when
  something changes — on load, on a settings change, or when the background pings it that the window
  bounds or display config changed. It cannot read window/display geometry directly, so it asks the
  background for it (`GetCurrentWindow` etc.).
- **`entrypoints/background.ts`** — service worker. (1) Answers geometry queries: `GetCurrentWindow`
  (`chrome.windows.get`), `GetCenterPrimary` / `GetCenterAll` (`chrome.system.display.getInfo`);
  content scripts have no access to these APIs, which is the reason this worker exists. (2) Subscribes
  to `chrome.windows.onBoundsChanged` and `chrome.system.display.onDisplayChanged` and pings the
  affected tabs (`GeometryChanged`) so content recomputes the pan. This event-driven push replaces
  constant polling, so the worker can idle. Note: `onBoundsChanged` fires only on committed bounds,
  so the pan updates when a move/resize finishes, not continuously during a drag. The listener uses
  the callback + `sendResponse` + `return true` pattern — keep it; do not convert to returning
  promises.
- **`entrypoints/popup/`** — one HTML page serving as **both** the toolbar popup and the options page
  (`options_ui.page: 'popup.html'` is set manually in `wxt.config.ts` and must keep matching the
  popup entrypoint's output name). `main.ts` builds the settings UI dynamically and renders the
  monitor preview; `settings-ui.ts` has the DOM builders and hold-to-reset logic
  (`chrome.storage.local.clear()`); `progress.ts` has the press-and-hold animation helpers.

### Shared modules

Shared code is statically imported (bundled by WXT), aliased as `@/…`:

- **`utils/settings.ts`** — the single source of truth for settings: the `Settings` interface,
  `storageKeys`, defaults (`defaultPanRate`, etc.), and validation helpers (`value`, `limitRate`).
  Add new settings here first.
- **`utils/messages.ts`** — the typed content ↔ background message protocol.
- **`utils/pan-math.ts`** — pure pan-computation functions (`clampPan`, `rotateX`/`rotateY`,
  `gainCompensationFor`); unit-tested, keep side-effect free.

### Settings flow

Settings live in `chrome.storage.local` keyed by `storageKeys`. **Do not rename storage keys** —
existing users' settings must survive updates. UI writes on `change`; `chrome.storage.onChanged`
propagates changes live — the content script reloads its audio config and the options page re-renders
its preview. There is no explicit save.

### Pan computation

- Stereo mode uses `StereoPannerNode`; vertical/distance mode ("Use vertical", `pan2d`) uses a
  `PannerNode` with HRTF. Code distinguishes the two node types by feature-checking `'pan' in panner`
  (StereoPanner) vs `'positionX' in panner` (Panner) — keep that idiom (TypeScript narrows the union
  through it) when touching the graph.
- A `GainNode` sits after the panner to prevent clipping: at extreme pan positions `StereoPannerNode`
  sums both input channels into one output channel (e.g. right = `inputR + inputL`), which can exceed
  `[-1, 1]` and distort. `gainCompensationFor()` attenuates by `1 / (1 + sin(m·π/2))` (m = pan amount)
  so the summed channel stays in range. Toggleable via the `gainCompensation` setting (default on);
  when off, gain is held at 1.0.
- Multi-monitor modes (`multimonitor`, `multimonitor_all`) are mutually exclusive; the toggles
  uncheck each other in `entrypoints/popup/main.ts`.
- Only **same-origin** media is processed (`isSameOriginMedia`), because `createMediaElementSource`
  cannot tap cross-origin media without CORS. `blob:` URLs and `srcObject` count as same-origin.

## i18n

Strings live in `public/_locales/en/messages.json` and `public/_locales/ja/messages.json`, referenced
as `__MSG_key__` (e.g. the manifest description set in `wxt.config.ts`). Update both locales when
adding user-facing strings.
