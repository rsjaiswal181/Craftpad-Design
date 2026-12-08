# Step-by-Step User Guide

## 1. Sign In & Collaborator Profile

Launch craftPadDesign to open the Sign-In screen:
- Enter a **Display Name** (shown on multiplayer cursors and canvas comments).
- Optionally specify a **Workspace Email**.
- Choose a **Collaborator Cursor Color**.
- Click **Enter Design Studio** or **Continue as Guest Designer**.

![craftPadDesign Sign-In Screen](../assets/screenshots/sign-in.png)

## 2. Workspace Dashboard & Templates

From the Dashboard you can:
- Create a file from starter templates: **SaaS Landing & Pricing Flow**, **Mobile Wallet App**, or **Blank Design File**.
- Open existing projects persisted in local storage (`~/.craftpaddesign` in Browser/Server mode, or Electron `userData/craftpad-data` in Desktop mode).
- Import `.craftpad` / `.json` design files up to **5 MB** (`Import .craftpad` on web, or **File → Open .craftpad File…** in Desktop).
- Switch accounts (`LogOut`) or delete projects.

![craftPadDesign Workspace Dashboard](../assets/screenshots/dashboard.png)

## 3. Infinite Canvas & Design Editor

Opening a project launches the three-pane studio:
- **Top Bar:** Brand Home button, Vector/Shape tools (`V`, `F`, `R`, `O`, `L`, `P`, `T`, `C`, `H`), Undo/Redo, inline document title editor, Command Palette (`⌘K` / `Ctrl+K`), Collaborators badge, **Present**, **Export**, Zoom menu, and Dark/Light theme toggle.
- **Left Sidebar:** Pages switcher (`+` to add pages), hierarchical **Layers** tree with Lock & Visibility toggles, and **Assets** panel listing reusable `❖ Components`.
- **Center Canvas:** Infinite pan/zoom HTML5 Canvas with red smart alignment snap guides, multi-selection (`Shift+Click`), marquee selection drag, resize handles, inline text editing (double-click text), and canvas comments.
- **Right Inspector:** **Design**, **Prototype**, and **Inspect** (CSS) tabs.

![craftPadDesign Design Editor](../assets/screenshots/design-editor.png)

## 4. Prototype Preview Player

1. Switch to the **Prototype** tab in the Right Inspector.
2. Select a node, click **+ Add Flow**, configure trigger (`On Click` or `On Hover`), action (`Navigate` or `Back`), target top-level frame, and transition (`Instant`, `Dissolve`, `Slide Left`).
3. Click **Present** in the top bar to open the interactive Prototype Preview modal and test screen transitions.

![craftPadDesign Prototype Preview Player](../assets/screenshots/prototype-player.png)

## 5. Real-Time Collaboration & Comments

1. Click the **Collaborators** icon in the top bar to view active peers and copy the project room URL.
2. Any collaborator connected to the same server opens the URL to join the WebSocket `/ws` room.
3. Live colored collaborator cursors and incremental design operations sync across peers immediately.
4. Select the **Comment (`C`)** tool to place pins on any canvas location or resolve/delete feedback threads.

![craftPadDesign Live Collaboration](../assets/screenshots/collaboration.png)

## 6. Exporting Designs

Click **Export** in the top bar:
- **Save `.craftpad` File:** Full portable JSON document (or save via native file dialog in Desktop).
- **Export Active Page (`.svg`):** Scalable SVG markup preserving solid fills, linear gradients, strokes, rounded rects, ellipses, paths, lines, and text.
- **Export Canvas Image (`.png`):** High-resolution PNG render of the active page.
- **Copy CSS (`Inspect` tab):** Copies ready-to-use CSS tokens for the selected node (`width`, `height`, `opacity`, `border-radius`, `background`/`color`, `border`, `box-shadow`, typography, and `display: flex` auto-layout).
