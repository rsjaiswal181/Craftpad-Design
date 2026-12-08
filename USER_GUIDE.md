<p align="center">
  <img src="docs/assets/banner.jpg" alt="craftPadDesign — Design. Create. Collaborate." width="720" />
</p>

# craftPadDesign — Step-by-Step User Guide

**Tagline:** *Design. Create. Collaborate.*

This guide explains how to install, launch, and use **craftPadDesign** step by step on **macOS**, **Windows**, **Linux**, and in **any modern web browser**.

---

## 1. Installing & Launching on Different Operating Systems

### A. macOS (Apple Silicon & Intel Universal)

1. **Download the installer:**
   Download [craftPadDesign-macOS.dmg](https://github.com/rsjaiswal181/Craftpad-Design/releases/latest) from the [GitHub Releases](https://github.com/rsjaiswal181/Craftpad-Design/releases) page.
2. **Mount and install:**
   - Double-click `craftPadDesign-macOS.dmg` to open the disk image.
   - Drag **craftPadDesign.app** into the **Applications** folder shortcut inside the DMG window.
   - Eject the `craftPadDesign` volume from Finder.
3. **First launch (unsigned build note):**
   - Because this release is not notarized with an Apple Developer ID, macOS Gatekeeper may show an "unidentified developer" prompt on first launch.
   - **Right-click (or Control-click) `/Applications/craftPadDesign.app` → Open → Open**, or go to **System Settings → Privacy & Security** and click **Open Anyway**.
   - On subsequent launches, open **craftPadDesign** normally from Spotlight or Applications.

---

### B. Windows 10 / 11 (64-bit)

1. **Download the installer:**
   Download `craftPadDesign-Windows-Setup.exe` from the [GitHub Releases](https://github.com/rsjaiswal181/Craftpad-Design/releases) page.
2. **Run the NSIS setup wizard:**
   - Double-click `craftPadDesign-Windows-Setup.exe`.
   - If Windows SmartScreen displays a prompt (because the binary is unsigned), click **More info → Run anyway**.
   - Follow the wizard to choose the install directory (default: `C:\Program Files\craftPadDesign`) and complete installation.
3. **Launch & shortcuts:**
   - Open **craftPadDesign** from the **Desktop shortcut** or **Start Menu → craftPadDesign**.
   - `.craftpad` files and `craftpad://` links are automatically associated with the app.
4. **Uninstall:**
   - Use **Windows Settings → Apps → Installed apps → craftPadDesign → Uninstall**, or run **Start Menu → craftPadDesign → Uninstall craftPadDesign**.

---

### C. Linux (Desktop App or Local Web Studio)

1. **Prerequisites:** Install **Node.js 20+** (Node.js 22 or 24 LTS recommended) and **npm**.
2. **Clone and install dependencies:**
   ```bash
   git clone https://github.com/rsjaiswal181/Craftpad-Design.git
   cd Craftpad-Design
   npm install
   npm run build
   ```
3. **Launch the Electron desktop app:**
   ```bash
   npm run desktop
   ```
   *(If running headless or in a sandbox where Chromium needs `--no-sandbox`, pass `ELECTRON_ENABLE_LOGGING=1` or run the browser mode below.)*

---

### D. Web Browser Mode (macOS / Windows / Linux)

You can run craftPadDesign as a browser-based design studio on any OS:

1. **Start the collaboration backend & API server:**
   ```bash
   npm run dev:server
   ```
   The API and WebSocket collaboration server starts on `http://127.0.0.1:4310`.
2. **Start the frontend studio:**
   In a second terminal:
   ```bash
   npm run dev:client
   ```
3. **Open in your browser:**
   Navigate to `http://localhost:5173`.

---

## 2. Using craftPadDesign Step by Step

### Step 1 — Sign In to Your Studio Profile
When craftPadDesign opens, you land on the branded **Sign-In screen**:
1. Enter your **Display Name** (shown on live collaboration cursors and canvas comments).
2. Optionally enter a **Workspace Email**.
3. Pick your **Collaborator Cursor Color**.
4. Click **Enter Design Studio** (or **Continue as Guest Designer**).

> Your session uses a signed `HttpOnly` cookie and CSRF token automatically. You can switch profiles anytime from the Dashboard using the logout button next to your name.

---

### Step 2 — Create, Open, or Import a Project
On the **Workspace Dashboard**:
- **Start from a Template:**
  - **SaaS Landing & Pricing Flow:** Desktop web design with pre-wired Prototype navigation and a reusable CTA component.
  - **Mobile Wallet App:** Dual iPhone 16 screens with gradient cards and screen transitions.
  - **Blank Design File:** Clean Desktop `1440×900` frame ready for custom work.
- **Open `.craftpad` File:**
  - In **Desktop**, click **Open .craftpad** (or **File → Open .craftpad File…**) to import from disk.
  - In **Browser**, click **Import .craftpad** and pick a `.craftpad` or `.json` design file (up to 5 MB, automatically validated).
- **Multi-Tab Desktop Shell:** In the Electron desktop app, click **`+`** in the top tab strip (or press `⌘T` / `Ctrl+T`) to open multiple projects side by side.

---

### Step 3 — Design on the Infinite Canvas
Use the **top toolbar** or single-key shortcuts:
- **Move / Select (`V`):** Click layers to select, `Shift+Click` to multi-select, drag empty canvas for marquee selection, drag handles to resize, and drag nodes to snap using smart red alignment guides.
- **Frame (`F`):** Drag to draw an artboard, or select a frame and apply a **Device Frame Preset** (`iPhone 16`, `Tablet Pro 11"`, `Desktop 1440`, `Slide 16:9`) in the right inspector.
- **Shapes (`R` Rectangle, `O` Ellipse, `L` Line):** Drag on canvas (inside a frame or on the pasteboard) to draw shapes.
- **Pen / Vector Path (`P`):** Click to place vertices; press `Enter` or double-click to finish the path.
- **Text (`T`):** Click anywhere to place a text node; double-click existing text to edit inline.
- **Comment (`C`):** Click anywhere on the canvas to drop a feedback pin, or click an existing pin to read and resolve it.
- **Pan & Zoom:** Hold `Space` + drag (or choose Hand `H`), trackpad scroll to pan, and `⌘ + Scroll` / `Ctrl + Scroll` (or the Zoom dropdown) to zoom.

---

### Step 4 — Organize Layers, Pages & Reusable Components
Use the **Left Sidebar**:
- **Pages:** Click **`+`** to add pages and switch between pages.
- **Layers Tab:** View nested hierarchies, select layers, and toggle **Lock** or **Visibility** icons.
- **Assets (Components) Tab:**
  1. Select any frame or layer and click **Create Component from Selection**.
  2. Switch to **Assets** and click the **`+` (Insert Instance)** icon next to any `❖ Component` to place instances on the canvas.

---

### Step 5 — Style, Auto-Layout, Prototype & Inspect CSS
Use the **Right Inspector** tabs:
- **Design Tab:** Adjust `X / Y / Width / Height`, Rotation, Corner Radius, Opacity, **Auto Layout** (`Horizontal` / `Vertical` + Gap + Clip Content), Solid or **Linear Gradient** fills, Strokes, Drop Shadow, and Typography.
- **Prototype Tab:**
  1. Select a clickable button, card, or shape.
  2. Click **+ Add Flow**, choose `On Click → Navigate to` (or `Back`), pick the **Target Frame**, and choose an animation (`Instant`, `Dissolve`, `Slide Left`).
  3. Click **Present ▶** in the top bar to test your interactive prototype in a modal player.
- **Inspect Tab:** View and click **Copy CSS** to copy ready-to-use CSS styles for the selected layer.

---

### Step 6 — Real-Time Collaboration
1. Click the **Collaborators (`👥`)** button in the top bar.
2. Copy the room URL and open it in another browser window/tab (or share on your local network if `HOST=0.0.0.0` is configured).
3. Watch live colored collaborator cursors and real-time edits sync instantaneously over WebSockets.

---

### Step 7 — Export & Save Your Work
Click **Export** in the top bar:
- **Save `.craftpad` File:** Downloads the full portable project JSON.
- **Export Active Page (`.svg`):** Exports clean scalable vector SVG markup.
- **Export Canvas Image (`.png`):** Renders and downloads a high-resolution PNG snapshot.

---

## 3. Keyboard Shortcuts Reference

| Action | macOS | Windows / Linux |
| :--- | :--- | :--- |
| Move / Frame / Rect / Ellipse / Line / Pen / Text / Comment / Hand | `V` / `F` / `R` / `O` / `L` / `P` / `T` / `C` / `H` | `V` / `F` / `R` / `O` / `L` / `P` / `T` / `C` / `H` |
| Command Palette | `⌘ + K` | `Ctrl + K` |
| Undo / Redo | `⌘ + Z` / `⌘ + Shift + Z` | `Ctrl + Z` / `Ctrl + Shift + Z` |
| Duplicate Selected | `⌘ + D` | `Ctrl + D` |
| Delete Selected | `Backspace` / `Delete` | `Backspace` / `Delete` |
| Zoom In / Out | `⌘ + Scroll` | `Ctrl + Scroll` |
| Zoom to Fit | `Shift + 1` | `Shift + 1` |
| Pan Canvas | `Space + Drag` | `Space + Drag` |
| New / Close Desktop Tab | `⌘ + T` / `⌘ + W` | `Ctrl + T` / `Ctrl + W` |

---

## 4. Troubleshooting
- **macOS says the app cannot be opened because the developer cannot be verified:** Right-click `craftPadDesign.app` → **Open** → **Open** (first launch only).
- **Windows SmartScreen warning:** Click **More info → Run anyway** (unsigned installer).
- **Port `4310` already in use in Browser mode:** Run `PORT=4320 npm run dev:server` and update the Vite proxy target in `client/vite.config.ts` if needed. (The Desktop app binds port `0` automatically so it never conflicts.)
- **Project import fails:** Ensure the file is valid JSON, under **5 MB**, and follows the `.craftpad` document schema.
