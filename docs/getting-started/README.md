# Getting Started with craftPadDesign

**craftPadDesign** (*Design. Create. Collaborate.*) runs both as a cross-platform Electron desktop application and as a browser-based collaborative design studio.

## Option 1: Install the Desktop App (Fastest)

1. Download the installer for your platform from [GitHub Releases](https://github.com/rsjaiswal181/Craftpad-Design/releases/tag/v1.2.2):
   - **macOS (Apple Silicon & Intel):** `craftPadDesign-macOS.dmg` or `craftPadDesign-macOS.zip`
   - **Windows (64-bit):** `craftPadDesign-Windows-Setup.exe`
2. Install the app (see [Installation Guide](../installation/README.md) for OS-specific steps).
3. Launch **craftPadDesign**, sign in with a display name (or continue as Guest Designer), and open one of the seeded starter templates (**CraftPad Studio Website** or **NovaPay Mobile UI**) or create a blank file.

## Option 2: Run from Source (macOS, Windows, Linux)

Requires **Node.js 20+** (22/24 LTS recommended) and **npm 10+**:

```bash
git clone https://github.com/rsjaiswal181/Craftpad-Design.git
cd Craftpad-Design
npm install
```

Start Browser mode in two terminals:

```bash
# Terminal 1 — Express 5 API + WebSocket server (127.0.0.1:4310)
npm run dev:server

# Terminal 2 — Vite React studio frontend (localhost:5173)
npm run dev:client
```

Or launch the Desktop shell directly from source:

```bash
npm run desktop
```

## Next Steps

- Follow the [Step-by-Step User Guide](../user-guide/README.md)
- Explore [Canvas & Design Tools](../design-tools/README.md)
- Learn [Keyboard Shortcuts](../keyboard-shortcuts/README.md)
