# ESP32 Robot Controller – Copilot Guide
## Overview
- React + Vite UI in `src/` drives the ESP32 firmware (`code.ino`) by streaming single-character commands over Bluetooth Serial; Capacitor hosts the UI inside the Android shell under `android/`.
- UX exposes hold-to-drive D-pad, telemetry bars, and autonomous mode toggle; avoid diverging UI experiences between desktop preview and Android.

## Frontend Architecture
- Entry (`index.html` → `src/index.jsx`) renders `App.jsx`; styling relies on in-file style objects instead of CSS files.
- `App.jsx` drives the full controller flow: Android permission prompts, device discovery, connection lifecycle, telemetry buffering/history, and D-pad dispatch guarded by refs (`addressRef`, `subscriptionCleanupRef`, `activeCommandRef`, `stopTimeoutRef`).
- Bluetooth helpers live in `src/lib/bluetooth.js`, which normalises plugin calls (`connect`, `list`/`scan`, `readUntil`/notifications, `write`). Update this module instead of scattering plugin access across components.

## Bluetooth & Permissions
- Bluetooth Serial is provided by Capacitor’s `BluetoothSerial` plugin, re-exported through the alias in `vite.config.js`. Removing that alias breaks the `Capacitor.Plugins` lookup.
- Permission flow depends on Android version: Android ≥12 requires `BLUETOOTH_SCAN` and `BLUETOOTH_CONNECT`; Android ≤11 needs `ACCESS_FINE_LOCATION`. `App.jsx` reuses a shared helper that leans on `Capacitor.Plugins.AndroidPermissions` (with `window.AndroidPermissions` as a fallback) and surfaces status prompts in the UI.
- Typical plugin methods used: `list`/`scan` (discovery), `connect`, `isEnabled`/`requestEnable`, `readUntil` or `enableNotifications`+`addListener` for telemetry, and `write`/`writeString` for commands. `src/lib/bluetooth.js` wraps each call and returns cleanup handles so `App.jsx` can tear down listeners on disconnect or reconnection retries.

## Firmware Contract (`code.ino`)
- Firmware advertises as `ESP32_Robot` and expects single-character commands (`f`,`b`,`l`,`r`,`s`,`a`) to drive the L298N motor shield or toggle autonomous logic.
- Telemetry is emitted every ~250 ms as newline-delimited JSON containing `dist`, `gas`, and `auto`. UI must tolerate malformed packets and keep last good value per field.
- `handleObstacle()` now mirrors the single-distance firmware branch by checking the global `dist`. If you reintroduce multi-angle telemetry, keep JSON and UI fields in lockstep.

## Build & Deployment
- Install dependencies with `npm install`; run the web preview using `npm run dev`.
- Production assets: `npm run build` outputs `dist/`, which Capacitor serves; keep `capacitor.config.json` in sync if the output directory changes.
- Capacitor helpers: `npm run capacitor:sync` → `cap sync android`, `npx cap open android` to launch Android Studio, `android/gradlew assembleDebug` for CLI builds.
- Root `index.html` injects `cordova.js` before `src/index.jsx`; keep that script tag to ensure Capacitor plugins resolve in the WebView.

## Watch-outs
- No automated tests—validate Bluetooth flows on a real Android device with the ESP32 firmware flashed.
- Keep the 20 ms “command release” timeout when touching D-pad logic; otherwise motors can latch on.
- Manual telemetry parsing relies on newline delimiters; make sure firmware changes preserve that contract.
- Telemetry history and last-device hints persist in `localStorage`; clear those keys if you need a clean slate (`esp32:telemetryHistory`, `esp32:lastDevice`).
- If you add new plugins, re-run `npm run capacitor:sync` so the Android project picks up native changes.
Let me know if any section is unclear or missing important context and I can refine it.
