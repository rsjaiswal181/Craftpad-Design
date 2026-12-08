import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import {
  app,
  BaseWindow,
  dialog,
  ipcMain,
  Menu,
  type MenuItemConstructorOptions,
  WebContentsView,
} from 'electron';

interface TabEntry {
  id: string;
  title: string;
  url: string;
  view: WebContentsView;
}

const SHELL_HEIGHT = 40;
let mainWindow: BaseWindow | null = null;
let shellView: WebContentsView | null = null;
const tabs: TabEntry[] = [];
let activeTabId: string | null = null;
let serverUrl = 'http://127.0.0.1:4310';
let serverClose: (() => Promise<void>) | null = null;

function resolveClientDistDir(): string {
  const bundled = resolve(__dirname, 'client-dist');
  if (existsSync(bundled)) return bundled;
  return resolve(__dirname, '../../client/dist');
}

async function bootLocalServer(): Promise<void> {
  const clientDistDir = resolveClientDistDir();
  const dataDir = join(app.getPath('userData'), 'craftpad-data');
  // Use Function constructor to preserve native ESM import() in CommonJS output
  const dynamicImport = new Function('specifier', 'return import(specifier)') as (
    s: string,
  ) => Promise<{
    startCraftPadServer: (opts: {
      port: number;
      host: string;
      dataDir: string;
      clientDistDir: string;
    }) => Promise<{ port: number; close: () => Promise<void> }>;
  }>;
  const mod = await dynamicImport('@craftpad/server');
  const instance = await mod.startCraftPadServer({
    port: 0,
    host: '127.0.0.1',
    dataDir,
    clientDistDir,
  });
  serverUrl = `http://127.0.0.1:${instance.port}`;
  serverClose = instance.close;
}

function layoutViews(): void {
  if (!mainWindow || !shellView) return;
  const [width, height] = mainWindow.getContentSize();
  shellView.setBounds({ x: 0, y: 0, width, height: SHELL_HEIGHT });
  for (const tab of tabs) {
    if (tab.id === activeTabId) {
      tab.view.setBounds({
        x: 0,
        y: SHELL_HEIGHT,
        width,
        height: Math.max(100, height - SHELL_HEIGHT),
      });
      tab.view.setVisible(true);
    } else {
      tab.view.setVisible(false);
    }
  }
}

function broadcastTabsToShell(): void {
  if (!shellView) return;
  shellView.webContents.send('shell:tabs-updated', {
    activeTabId,
    tabs: tabs.map((t) => ({ id: t.id, title: t.title })),
  });
}

function createTab(url = serverUrl, initialTitle = 'Workspace'): string {
  if (!mainWindow) return '';
  const id = `tab_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const view = new WebContentsView({
    webPreferences: {
      preload: join(__dirname, 'webPreload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.contentView.addChildView(view);
  const entry: TabEntry = { id, title: initialTitle, url, view };
  tabs.push(entry);

  view.webContents.on('page-title-updated', (_e, title) => {
    entry.title = title.replace(' — Design. Create. Collaborate.', '') || 'craftPadDesign';
    broadcastTabsToShell();
  });

  view.webContents.loadURL(url).catch(() => undefined);
  activateTab(id);
  return id;
}

function activateTab(id: string): void {
  if (!tabs.some((t) => t.id === id)) return;
  activeTabId = id;
  layoutViews();
  broadcastTabsToShell();
}

function closeTab(id: string): void {
  const index = tabs.findIndex((t) => t.id === id);
  if (index === -1) return;
  const [removed] = tabs.splice(index, 1);
  mainWindow?.contentView.removeChildView(removed.view);
  removed.view.webContents.close();

  if (tabs.length === 0) {
    createTab(serverUrl, 'Workspace');
    return;
  }
  if (activeTabId === id) {
    const next = tabs[Math.max(0, index - 1)];
    activeTabId = next.id;
  }
  layoutViews();
  broadcastTabsToShell();
}

async function openCraftpadDialog(): Promise<unknown | null> {
  const res = await dialog.showOpenDialog({
    title: 'Open craftPadDesign File',
    filters: [{ name: 'craftPadDesign Files', extensions: ['craftpad', 'json'] }],
    properties: ['openFile'],
  });
  if (res.canceled || res.filePaths.length === 0) return null;
  const raw = await readFile(res.filePaths[0], 'utf8');
  return JSON.parse(raw);
}

function installAppMenu(): void {
  const template: MenuItemConstructorOptions[] = [
    {
      label: 'craftPadDesign',
      submenu: [
        { role: 'about' },
        { type: 'separator' },
        { role: 'hide' },
        { role: 'hideOthers' },
        { type: 'separator' },
        { role: 'quit' },
      ],
    },
    {
      label: 'File',
      submenu: [
        {
          label: 'New Tab',
          accelerator: 'CmdOrCtrl+T',
          click: () => createTab(serverUrl, 'Workspace'),
        },
        {
          label: 'Open .craftpad File…',
          accelerator: 'CmdOrCtrl+O',
          click: async () => {
            const doc = (await openCraftpadDialog()) as { id?: string; name?: string } | null;
            if (!doc) return;
            const createRes = await fetch(`${serverUrl}/api/projects`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ document: doc }),
            });
            const { project } = (await createRes.json()) as { project: { id: string; name: string } };
            createTab(`${serverUrl}/?project=${encodeURIComponent(project.id)}`, project.name);
          },
        },
        {
          label: 'Close Tab',
          accelerator: 'CmdOrCtrl+W',
          click: () => {
            if (activeTabId) closeTab(activeTabId);
          },
        },
      ],
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
      ],
    },
    {
      label: 'View',
      submenu: [
        {
          label: 'Reload Tab',
          accelerator: 'CmdOrCtrl+R',
          click: () => {
            const active = tabs.find((t) => t.id === activeTabId);
            active?.view.webContents.reload();
          },
        },
        {
          label: 'Toggle Developer Tools',
          accelerator: 'Alt+CmdOrCtrl+I',
          click: () => {
            const active = tabs.find((t) => t.id === activeTabId);
            active?.view.webContents.toggleDevTools();
          },
        },
      ],
    },
    {
      label: 'Window',
      submenu: [{ role: 'minimize' }, { role: 'zoom' }],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createMainWindow(): void {
  const iconPath = resolve(__dirname, '../assets/icon.png');
  mainWindow = new BaseWindow({
    width: 1440,
    height: 920,
    minWidth: 1024,
    minHeight: 680,
    title: 'craftPadDesign — Design. Create. Collaborate.',
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    backgroundColor: '#121217',
    ...(existsSync(iconPath) ? { icon: iconPath } : {}),
  });

  shellView = new WebContentsView({
    webPreferences: {
      preload: join(__dirname, 'shellPreload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  mainWindow.contentView.addChildView(shellView);
  shellView.webContents.loadFile(join(__dirname, 'shell', 'shell.html')).catch(() => undefined);
  shellView.webContents.once('did-finish-load', () => broadcastTabsToShell());

  mainWindow.on('resize', layoutViews);
  mainWindow.on('closed', () => {
    mainWindow = null;
    shellView = null;
    tabs.length = 0;
  });

  createTab(serverUrl, 'Workspace');
}

ipcMain.handle('shell:new-tab', () => createTab(serverUrl, 'Workspace'));
ipcMain.handle('shell:activate-tab', (_e, id: string) => activateTab(id));
ipcMain.handle('shell:close-tab', (_e, id: string) => closeTab(id));
ipcMain.handle('shell:get-tabs', () => ({
  activeTabId,
  tabs: tabs.map((t) => ({ id: t.id, title: t.title })),
}));

ipcMain.handle('web:open-craftpad', async () => openCraftpadDialog());
ipcMain.handle('web:save-craftpad', async (_e, filename: string, contents: string) => {
  const res = await dialog.showSaveDialog({
    title: 'Save craftPadDesign File',
    defaultPath: filename,
    filters: [{ name: 'craftPadDesign Files', extensions: ['craftpad'] }],
  });
  if (res.canceled || !res.filePath) return false;
  await writeFile(res.filePath, contents, 'utf8');
  return true;
});

app.setAsDefaultProtocolClient('craftpad');

app.whenReady().then(async () => {
  await bootLocalServer();
  installAppMenu();
  createMainWindow();

  app.on('activate', () => {
    if (!mainWindow) createMainWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('will-quit', async () => {
  if (serverClose) {
    await serverClose();
  }
});
