import { existsSync } from 'node:fs';
import { readFile, stat, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  app,
  BaseWindow,
  dialog,
  ipcMain,
  Menu,
  type MenuItemConstructorOptions,
  session,
  WebContentsView,
} from 'electron';
import { validateDesignDocument } from '@craftpad/shared';

interface TabEntry {
  id: string;
  title: string;
  url: string;
  view: WebContentsView;
}

const SHELL_HEIGHT = 40;
const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
let mainWindow: BaseWindow | null = null;
let shellView: WebContentsView | null = null;
const tabs: TabEntry[] = [];
let activeTabId: string | null = null;
let serverUrl = 'http://127.0.0.1:4310';
let serverClose: (() => Promise<void>) | null = null;
let desktopStore: {
  createProject: (opts: { document: unknown }) => Promise<{ id: string; name: string }>;
} | null = null;

function resolveClientDistDir(): string {
  const bundled = resolve(__dirname, 'client-dist');
  if (existsSync(bundled)) return bundled;
  return resolve(__dirname, '../../client/dist');
}

async function bootLocalServer(): Promise<void> {
  const clientDistDir = resolveClientDistDir();
  const dataDir = process.env.CRAFTPAD_USER_DATA_DIR
    ? join(process.env.CRAFTPAD_USER_DATA_DIR, 'craftpad-data')
    : join(app.getPath('userData'), 'craftpad-data');
  const dynamicImport = new Function('specifier', 'return import(specifier)') as (
    s: string,
  ) => Promise<{
    startCraftPadServer: (opts: {
      port: number;
      host: string;
      dataDir: string;
      clientDistDir: string;
    }) => Promise<{
      port: number;
      store: { createProject: (opts: { document: unknown }) => Promise<{ id: string; name: string }> };
      close: () => Promise<void>;
    }>;
  }>;
  // Resolve the packaged server entry to an absolute file URL so that dynamic
  // import works regardless of the process working directory (Finder launches
  // GUI apps with cwd "/"). `new Function` keeps it a real runtime import().
  const serverEntry = createRequire(__filename).resolve('@craftpad/server');
  const mod = await dynamicImport(pathToFileURL(serverEntry).href);
  const instance = await mod.startCraftPadServer({
    port: 0,
    host: '127.0.0.1',
    dataDir,
    clientDistDir,
  });
  serverUrl = `http://127.0.0.1:${instance.port}`;
  serverClose = instance.close;
  desktopStore = instance.store;
}

function isTrustedAppUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    const server = new URL(serverUrl);
    return parsed.origin === server.origin;
  } catch {
    return false;
  }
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
  const targetUrl = isTrustedAppUrl(url) ? url : serverUrl;
  const id = `tab_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const view = new WebContentsView({
    webPreferences: {
      preload: join(__dirname, 'webPreload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // Security guards: deny external popups and untrusted navigations
  view.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  view.webContents.on('will-navigate', (event, nextUrl) => {
    if (!isTrustedAppUrl(nextUrl)) {
      event.preventDefault();
    }
  });

  mainWindow.contentView.addChildView(view);
  const entry: TabEntry = { id, title: initialTitle, url: targetUrl, view };
  tabs.push(entry);

  view.webContents.on('page-title-updated', (_e, title) => {
    entry.title = title.replace(' — Design. Create. Collaborate.', '') || 'craftPadDesign';
    broadcastTabsToShell();
  });

  // Crash recovery: automatically reload the view if the renderer process terminates unexpectedly
  view.webContents.on('render-process-gone', (_event, details) => {
    console.error(`[craftPadDesign] Renderer exited (${details.reason}); recovering tab ${id}`);
    if (details.reason !== 'clean-exit') {
      view.webContents.loadURL(targetUrl).catch(() => undefined);
    }
  });

  view.webContents.loadURL(targetUrl).catch(() => undefined);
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
  const filePath = res.filePaths[0];
  const info = await stat(filePath);
  if (info.size > MAX_IMPORT_BYTES) {
    throw new Error('Selected .craftpad file exceeds the 5 MB limit.');
  }
  const raw = await readFile(filePath, 'utf8');
  const parsed = JSON.parse(raw) as unknown;
  const check = validateDesignDocument(parsed);
  if (!check.ok) {
    throw new Error(`Invalid .craftpad file: ${check.error}`);
  }
  return check.document;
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
            try {
              const doc = await openCraftpadDialog();
              if (!doc || !desktopStore) return;
              const project = await desktopStore.createProject({ document: doc });
              createTab(`${serverUrl}/?project=${encodeURIComponent(project.id)}`, project.name);
            } catch (err) {
              dialog.showErrorBox(
                'Unable to Open File',
                err instanceof Error ? err.message : 'Invalid .craftpad file',
              );
            }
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
  shellView.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  shellView.webContents.on('will-navigate', (event) => event.preventDefault());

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

function assertShellSender(event: Electron.IpcMainInvokeEvent): void {
  if (!shellView || event.sender !== shellView.webContents) {
    throw new Error('Unauthorized shell IPC sender');
  }
}

function assertWebSender(event: Electron.IpcMainInvokeEvent): void {
  const senderUrl = event.senderFrame?.url ?? '';
  if (!isTrustedAppUrl(senderUrl)) {
    throw new Error('Unauthorized web IPC sender');
  }
}

ipcMain.handle('shell:new-tab', (e) => {
  assertShellSender(e);
  return createTab(serverUrl, 'Workspace');
});
ipcMain.handle('shell:activate-tab', (e, id: string) => {
  assertShellSender(e);
  if (typeof id === 'string') activateTab(id);
});
ipcMain.handle('shell:close-tab', (e, id: string) => {
  assertShellSender(e);
  if (typeof id === 'string') closeTab(id);
});
ipcMain.handle('shell:get-tabs', (e) => {
  assertShellSender(e);
  return {
    activeTabId,
    tabs: tabs.map((t) => ({ id: t.id, title: t.title })),
  };
});

ipcMain.handle('web:open-craftpad', async (e) => {
  assertWebSender(e);
  return openCraftpadDialog();
});
ipcMain.handle('web:save-craftpad', async (e, filename: string, contents: string) => {
  assertWebSender(e);
  if (typeof filename !== 'string' || typeof contents !== 'string' || contents.length > MAX_IMPORT_BYTES) {
    throw new Error('Invalid save payload');
  }
  const safeName = basename(filename).replace(/[^a-zA-Z0-9._-]/g, '-') || 'design.craftpad';
  const res = await dialog.showSaveDialog({
    title: 'Save craftPadDesign File',
    defaultPath: safeName,
    filters: [{ name: 'craftPadDesign Files', extensions: ['craftpad'] }],
  });
  if (res.canceled || !res.filePath) return false;
  await writeFile(res.filePath, contents, { encoding: 'utf8', mode: 0o600 });
  return true;
});

app.setAsDefaultProtocolClient('craftpad');

async function handleDeepLinkUrl(rawUrl: string): Promise<void> {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'craftpad:') return;
    const projectParam = parsed.searchParams.get('project');
    if (projectParam && /^[a-zA-Z0-9_-]{1,80}$/.test(projectParam)) {
      if (mainWindow && serverUrl) {
        createTab(`${serverUrl}/?project=${encodeURIComponent(projectParam)}`, 'Project');
        mainWindow.focus();
      }
    }
  } catch {
    // Ignore malformed external URLs
  }
}

async function handleOpenCraftpadPath(filePath: string): Promise<void> {
  try {
    const info = await stat(filePath);
    if (info.size > MAX_IMPORT_BYTES) return;
    const raw = await readFile(filePath, 'utf8');
    const parsed = JSON.parse(raw) as unknown;
    const check = validateDesignDocument(parsed);
    if (check.ok && desktopStore) {
      const project = await desktopStore.createProject({ document: check.document });
      if (mainWindow) {
        createTab(`${serverUrl}/?project=${encodeURIComponent(project.id)}`, project.name);
        mainWindow.focus();
      }
    }
  } catch {
    // Ignore invalid file open payloads
  }
}

app.on('open-url', (event, url) => {
  event.preventDefault();
  void handleDeepLinkUrl(url);
});

app.on('open-file', (event, filePath) => {
  event.preventDefault();
  void handleOpenCraftpadPath(filePath);
});

app.whenReady().then(async () => {
  if (process.env.CRAFTPAD_USER_DATA_DIR) {
    app.setPath('userData', process.env.CRAFTPAD_USER_DATA_DIR);
  }
  session.defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) => {
    callback(false);
  });

  await bootLocalServer();
  installAppMenu();
  createMainWindow();

  // Handle initial Windows/Linux deep-link or .craftpad file CLI argument if present
  const argUrl = process.argv.find((arg) => arg.startsWith('craftpad://'));
  if (argUrl) void handleDeepLinkUrl(argUrl);
  const argFile = process.argv.find((arg) => arg.endsWith('.craftpad'));
  if (argFile) void handleOpenCraftpadPath(argFile);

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
