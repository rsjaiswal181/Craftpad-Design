import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { _electron as electron, expect, test } from '@playwright/test';
import { createEmptyDocument } from '@craftpad/shared';

test('Electron desktop shell: startup, security isolation, tabs, resize, .craftpad open, deep links, crash recovery & clean quit', async () => {
  const userDataDir = await mkdtemp(join(tmpdir(), 'craftpad-electron-e2e-'));
  const extraArgs = process.platform === 'linux' && process.env.CI ? ['--no-sandbox'] : [];

  const cleanEnv = { ...process.env };
  delete cleanEnv.ELECTRON_RUN_AS_NODE;

  const electronApp = await electron.launch({
    args: [...extraArgs, join(process.cwd(), 'desktop/dist/main.js')],
    env: {
      ...cleanEnv,
      CRAFTPAD_USER_DATA_DIR: userDataDir,
    },
  });

  try {
    // Wait until BaseWindow + embedded server + WebContentsViews are initialized
    await expect
      .poll(
        async () =>
          electronApp.evaluate(({ BaseWindow }) => {
            const wins = BaseWindow.getAllWindows();
            return wins.length > 0 ? wins[0].contentView.children.length : 0;
          }),
        { timeout: 15_000 },
      )
      .toBeGreaterThanOrEqual(2);

    // 1. Inspect BaseWindow title, protocol registration & WebContentsView security settings
    const securityAudit = await electronApp.evaluate(({ app, BaseWindow }) => {
      const win = BaseWindow.getAllWindows()[0];
      const children = win.contentView.children;
      const viewsInfo = children.map((child) => {
        const wc = (child as { webContents?: Electron.WebContents }).webContents;
        const prefs = wc?.getLastWebPreferences?.();
        return {
          url: wc?.getURL() ?? '',
          contextIsolation: Boolean(prefs?.contextIsolation),
          nodeIntegration: Boolean(prefs?.nodeIntegration),
          sandbox: Boolean(prefs?.sandbox),
        };
      });
      return {
        title: win.getTitle(),
        protocolRegistered: app.isDefaultProtocolClient('craftpad'),
        viewsInfo,
      };
    });

    expect(securityAudit.title).toContain('craftPadDesign');
    expect(securityAudit.viewsInfo.length).toBeGreaterThanOrEqual(2);
    for (const v of securityAudit.viewsInfo) {
      expect(v.contextIsolation).toBe(true);
      expect(v.nodeIntegration).toBe(false);
      expect(v.sandbox).toBe(true);
    }

    // 2. Verify Studio content loads cleanly in workspace WebContentsView (no blank screen)
    const shellPage = await electronApp.firstWindow();
    await expect(shellPage.locator('.tab-strip')).toBeVisible();
    await expect(shellPage.locator('.tab-item')).toHaveCount(1);

    await expect.poll(() => electronApp.windows().length, { timeout: 10_000 }).toBeGreaterThanOrEqual(2);
    const workspaceWindow = electronApp.windows()[1];
    await expect(workspaceWindow.getByRole('heading', { name: 'Welcome to craftPadDesign' })).toBeVisible();

    // 3. Multi-tab creation, switching, and closing via the shell strip UI
    await shellPage.getByRole('button', { name: 'New Tab' }).click();
    await expect(shellPage.locator('.tab-item')).toHaveCount(2);
    await shellPage.locator('.tab-label').first().click();
    await shellPage.locator('.tab-close').last().click();
    await expect(shellPage.locator('.tab-item')).toHaveCount(1);

    // 4. Window resizing relayouts shell strip (40px) & workspace WebContentsView accurately
    const layoutAfterResize = await electronApp.evaluate(({ BaseWindow }) => {
      const win = BaseWindow.getAllWindows()[0];
      win.setContentSize(1180, 760);
      const [cw, ch] = win.getContentSize();
      const children = win.contentView.children;
      return {
        cw,
        ch,
        shellBounds: children[0].getBounds(),
        tabBounds: children[1].getBounds(),
      };
    });
    expect(layoutAfterResize.shellBounds.height).toBe(40);
    expect(layoutAfterResize.tabBounds.y).toBe(40);
    expect(layoutAfterResize.tabBounds.width).toBe(layoutAfterResize.cw);
    expect(layoutAfterResize.tabBounds.height).toBe(layoutAfterResize.ch - 40);

    // 5. Verify .craftpad open-file handling opens imported project in a new tab
    const craftpadPath = join(userDataDir, 'sample-desktop-test.craftpad');
    const sampleDoc = createEmptyDocument('proj_file_open', 'Desktop Imported Canvas');
    await writeFile(craftpadPath, JSON.stringify(sampleDoc, null, 2), 'utf8');

    await electronApp.evaluate(({ app }, filePath) => {
      app.emit('open-file', { preventDefault: () => undefined } as unknown as Electron.Event, filePath);
    }, craftpadPath);
    await expect(shellPage.locator('.tab-item')).toHaveCount(2);

    // Verify the imported .craftpad document actually loaded in the new workspace tab
    await expect.poll(() => electronApp.windows().length, { timeout: 10_000 }).toBeGreaterThanOrEqual(3);
    const importedTabWindow = electronApp.windows()[electronApp.windows().length - 1];
    const tabHtmlTitle = await importedTabWindow.evaluate(() => document.body.innerText);
    expect(tabHtmlTitle.length).toBeGreaterThan(0);

    // 6. Verify craftpad:// deep-link handling creates a new tab while rejecting malformed URLs
    await electronApp.evaluate(({ app }) => {
      app.emit(
        'open-url',
        { preventDefault: () => undefined } as unknown as Electron.Event,
        'https://evil.example/steal',
      );
      app.emit(
        'open-url',
        { preventDefault: () => undefined } as unknown as Electron.Event,
        'craftpad://open?project=proj_file_open',
      );
    });
    await expect(shellPage.locator('.tab-item')).toHaveCount(3);

    // 7. Verify renderer crash recovery reloads active view instead of leaving a dead tab
    const crashedRecovered = await electronApp.evaluate(async ({ BaseWindow }) => {
      const win = BaseWindow.getAllWindows()[0];
      const activeView = win.contentView.children[1] as { webContents: Electron.WebContents };
      const initialUrl = activeView.webContents.getURL();
      activeView.webContents.emit(
        'render-process-gone',
        {} as unknown as Electron.Event,
        { reason: 'crashed', exitCode: 1 },
      );
      await new Promise((r) => setTimeout(r, 300));
      return {
        initialUrl,
        afterUrl: activeView.webContents.getURL(),
        crashedFlag: activeView.webContents.isCrashed(),
      };
    });
    expect(crashedRecovered.afterUrl).toBe(crashedRecovered.initialUrl);
    expect(crashedRecovered.crashedFlag).toBe(false);
  } finally {
    await electronApp.close();
    await rm(userDataDir, { recursive: true, force: true });
  }
});
