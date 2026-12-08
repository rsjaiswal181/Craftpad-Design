# Troubleshooting Guide

## Desktop App Issues

### macOS: *"craftPadDesign.app cannot be opened because the developer cannot be verified"*
- Releases are ad-hoc signed rather than Apple Developer ID notarized.
- **Fix:** Right-click **`/Applications/craftPadDesign.app` → Open → Open**, or allow it under **System Settings → Privacy & Security → Open Anyway**.

### macOS: Keychain prompt on launch in older (`v1.0.1` / `v1.0.2`) builds
- **Fix:** Upgrade to **`v1.0.3`+**, which disables Electron's `EnableCookieEncryption` fuse on macOS so local sessions start without a Keychain prompt.

### Windows: SmartScreen warns *"Windows protected your PC"*
- Community Windows `.exe` installers are currently unsigned.
- **Fix:** Click **More info → Run anyway**.

## Browser & Development Issues

### Port `4310` is already in use (`npm run dev:server`)
- Choose a custom port when starting the backend:
  ```bash
  PORT=4320 npm run dev:server
  ```
- Remember Electron desktop (`npm run desktop` and packaged apps) binds `127.0.0.1:0` automatically and does not conflict with `4310`.

### `.craftpad` import fails with validation error
- Ensure the file is valid JSON under **5 MB**.
- Root fields must include `pages` (`1–100` entries with valid IDs), `nodes` (`<= 5000` entries matching `id` keys), and safe identifier characters (`[a-zA-Z0-9_-]{1,80}`).

### `npm run package:mac` fails downloading Electron behind restricted network
- Mirror or cache the Electron zip matching `desktop/package.json` and pass `CRAFTPAD_ELECTRON_VERSION` and `CRAFTPAD_ELECTRON_ZIP_DIR` environment variables.
