# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

"Auto Pan by Window Position" is a **Manifest V3 Chrome extension** (plain vanilla JS, ES Modules).
It pans the audio of same-origin `<video>`/`<audio>` elements left/right (and, optionally,
vertically + distance) based on where the browser window sits relative to the display center.

## Development workflow

There is **no build step, no package manager, no test suite, and no linter**. Source files are
loaded directly by Chrome.

- **Run/debug**: open `chrome://extensions`, enable Developer mode, "Load unpacked" this directory.
  After editing, click the reload icon on the extension card (and reload target pages, since
  `content.js` runs at `document_start`).
- **Manual verification**: play a same-origin media element and move the window across the screen;
  audio should follow the window position. The options page (`popup.html` opened in a tab) shows a
  live multi-monitor preview of the pan split.
- **Release**: bump `"version"` in `manifest.json` and merge to `main`. `.github/workflows/release.yml`
  zips the repo and publishes a GitHub Release tagged `v${version}` automatically. Do not create tags
  or releases by hand.

## Architecture

Three runtime contexts communicate via `chrome.runtime` messaging and `chrome.storage.local`:

- **`content.js`** — injected into every frame at `document_start`. Detects media with a
  `MutationObserver` (plus an initial scan) and attaches a Web Audio graph
  (`MediaElementSource → panner → gain → destination`) to each. It recomputes the pan only when
  something changes — on load, on a settings change, or when `background.js` pings it that the window
  bounds or display config changed. It cannot read window/display geometry directly, so it asks
  `background.js` for it (`GetCurrentWindow` etc.).
- **`background.js`** — service worker. (1) Answers geometry queries: `GetCurrentWindow`
  (`chrome.windows.get`), `GetCenterPrimary` / `GetCenterAll` (`chrome.system.display.getInfo`);
  content scripts have no access to these APIs, which is the reason this worker exists. (2) Subscribes
  to `chrome.windows.onBoundsChanged` and `chrome.system.display.onDisplayChanged` and pings the
  affected tabs (`GeometryChanged`) so content recomputes the pan. This event-driven push replaces
  constant polling, so the worker can idle. Note: `onBoundsChanged` fires only on committed bounds,
  so the pan updates when a move/resize finishes, not continuously during a drag.
- **`popup.html` + `popup.js`** — serves as **both** the toolbar popup and the options page
  (`options_ui`). Builds the settings UI dynamically and renders the monitor preview.

### Shared modules & the dynamic-import pattern

MV3 content scripts and popup `<script>`s can't use static `import`. Shared code is loaded at runtime
via `import(chrome.runtime.getURL('common.js'))`. `common.js` is registered under
`web_accessible_resources` in `manifest.json` — **any new shared module must be added there too**, or
the runtime import will fail.

- **`common.js`** — the single source of truth for settings: the `storage` key list, defaults
  (`defaultPanRate`, etc.), and validation helpers (`value`, `limitRate`). Add new settings here first.
- **`settings.js`** — DOM builder helpers (`createToggle`, `createNumberStepInput`, …) and the
  hold-to-reset logic (`chrome.storage.local.clear()`).
- **`progress.js`** — the press-and-hold progress animation used by the reset button.

### Settings flow

Settings live in `chrome.storage.local` keyed by `common.storage`. UI writes on `change`;
`chrome.storage.onChanged` propagates changes live — `content.js` reloads its audio config and the
options page re-renders its preview. There is no explicit save.

### Pan computation

- Stereo mode uses `StereoPannerNode`; vertical/distance mode ("Use vertical", `pan2d`) uses a
  `PannerNode` with HRTF. Code distinguishes the two node types by feature-checking `panner.pan`
  (StereoPanner) vs `panner.positionX` (Panner) — keep that idiom when touching the graph.
- A `GainNode` sits after the panner to prevent clipping: at extreme pan positions `StereoPannerNode`
  sums both input channels into one output channel (e.g. right = `inputR + inputL`), which can exceed
  `[-1, 1]` and distort. `setGainCompensation()` attenuates by `1 / (1 + sin(m·π/2))` (m = pan amount)
  so the summed channel stays in range. Toggleable via the `gainCompensation` setting (default on);
  when off, gain is held at 1.0.
- Multi-monitor modes (`multimonitor`, `multimonitor_all`) are mutually exclusive; the toggles
  uncheck each other in `popup.js`.
- Only **same-origin** media is processed (`isSameOriginMedia`), because `createMediaElementSource`
  cannot tap cross-origin media without CORS. `blob:` URLs and `srcObject` count as same-origin.

## i18n

Strings live in `_locales/en/messages.json` and `_locales/ja/messages.json`, referenced as
`__MSG_key__` (e.g. the `manifest.json` description). Update both locales when adding user-facing
strings.
