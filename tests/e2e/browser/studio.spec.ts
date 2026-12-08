import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { startCraftPadServer, type CraftPadServerInstance } from '../../../server/dist/app.js';

let srv: CraftPadServerInstance;
let dataDir: string;
let baseUrl: string;

test.beforeAll(async () => {
  dataDir = await mkdtemp(join(tmpdir(), 'craftpad-pw-browser-'));
  srv = await startCraftPadServer({
    port: 0,
    host: '127.0.0.1',
    dataDir,
    clientDistDir: join(process.cwd(), 'client/dist'),
    sessionSecret: 'playwright-e2e-secret',
  });
  baseUrl = `http://127.0.0.1:${srv.port}`;
});

test.afterAll(async () => {
  await srv.close();
  await rm(dataDir, { recursive: true, force: true });
});

async function signInAndOpenBlankProject(page: import('@playwright/test').Page, projectName: string) {
  await page.goto(baseUrl);
  await expect(page.getByRole('heading', { name: 'Welcome to craftPadDesign' })).toBeVisible();

  const bannerMetrics = await page.evaluate(() => {
    const img = document.querySelector('img[src="/brand/banner.jpg"]') as HTMLImageElement | null;
    if (!img) return null;
    const rect = img.getBoundingClientRect();
    const cs = getComputedStyle(img);
    return {
      complete: img.complete,
      naturalWidth: img.naturalWidth,
      naturalHeight: img.naturalHeight,
      rectWidth: rect.width,
      rectHeight: rect.height,
      objectFit: cs.objectFit,
    };
  });
  expect(bannerMetrics?.complete).toBe(true);
  expect(bannerMetrics?.naturalWidth).toBe(1024);
  expect(bannerMetrics?.naturalHeight).toBe(682);
  expect(bannerMetrics?.objectFit).toBe('contain');
  const renderedRatio = bannerMetrics!.rectWidth / Math.max(1, bannerMetrics!.rectHeight);
  expect(Math.abs(renderedRatio - 1024 / 682)).toBeLessThan(0.03);

  await page.getByLabel('Display Name').fill('QA Designer');
  await page.getByRole('button', { name: /Enter Design Studio/i }).click();

  await expect(page.getByRole('heading', { name: 'Start from a Template' })).toBeVisible();
  await page.getByLabel('Optional new project name').fill(projectName);
  await page.getByRole('button', { name: /Blank Design File/i }).click();

  await expect(page.locator('header.topbar')).toBeVisible();
  await expect(page.locator('canvas.design-canvas')).toBeVisible();
  await expect(page.locator('.layer-row', { hasText: 'Desktop 1440' })).toBeVisible();
}

test('full studio design journey: canvas, shapes, text, properties, auto-layout, components, prototype, export & reload', async ({
  page,
}) => {
  const consoleErrors: string[] = [];
  page.on('pageerror', (err) => consoleErrors.push(err.message));

  await signInAndOpenBlankProject(page, 'QA E2E Project');

  const canvas = page.locator('canvas.design-canvas');
  const box = await canvas.boundingBox();
  expect(box).not.toBeNull();

  // 1. Add Page (+) creates Page 2 with a starter Frame & active Inspector
  await page.getByRole('button', { name: 'Add Page' }).click();
  await expect(page.locator('.layer-row', { hasText: 'Page 2 Frame' })).toBeVisible();
  await expect(page.locator('#node-name')).toHaveValue('Page 2 Frame');

  // Switch back to Page 1 to work inside starter Desktop 1440 frame
  await page.locator('.sidebar .menu-item', { hasText: 'Page 1' }).click();
  await expect(page.locator('.layer-row', { hasText: 'Desktop 1440' })).toBeVisible();

  // 2. Create Rectangle via toolbar button + pointer drag
  await page.getByRole('button', { name: 'Rectangle (R)' }).click();
  await page.mouse.move(box!.x + 260, box!.y + 220);
  await page.mouse.down();
  await page.mouse.move(box!.x + 420, box!.y + 320, { steps: 6 });
  await page.mouse.up();
  await expect(page.locator('.layer-row', { hasText: 'Rectangle' })).toBeVisible();

  // 3. Resize Rectangle using Inspector Width/Height and modify Fill, Gradient, Stroke, Opacity, Radius, Shadow
  await page.locator('#node-name').fill('Hero Card');
  const inspector = page.locator('aside.inspector');
  await inspector.getByLabel('Width', { exact: true }).fill('220');
  await inspector.getByLabel('Height', { exact: true }).fill('110');
  await inspector.getByLabel('Radius').fill('16');
  await inspector.getByRole('button', { name: 'Use Gradient' }).click();
  await expect(inspector.getByRole('button', { name: 'Use Solid' })).toBeVisible();
  await inspector.getByLabel('Stroke Width').fill('3');
  await inspector.getByLabel('Drop Shadow').check();

  // 4. Create Text node via tool & update typography in Inspector
  await page.getByRole('button', { name: 'Text (T)' }).click();
  await page.mouse.click(box!.x + 300, box!.y + 180);
  const inlineEditor = page.getByLabel('Edit text node');
  await expect(inlineEditor).toBeVisible();
  await inlineEditor.fill('Launch QA Flow');
  await inlineEditor.press('Escape');
  await expect(inspector.getByLabel('Text Content')).toHaveValue('Launch QA Flow');
  await inspector.getByLabel('Size').fill('28');

  // 5. Duplicate layer via Inspector button & delete duplicate via Backspace
  await inspector.getByRole('button', { name: 'Duplicate Layer' }).click();
  await expect(page.locator('.layer-row', { hasText: 'Text Copy' })).toBeVisible();
  await page.keyboard.press('Backspace');
  await expect(page.locator('.layer-row', { hasText: 'Text Copy' })).toHaveCount(0);

  // 6. Toggle Auto Layout on Desktop 1440 frame
  await page.locator('.layer-row', { hasText: 'Desktop 1440' }).click();
  await inspector.getByLabel('Direction').selectOption('vertical');
  await inspector.getByLabel('Gap').fill('24');

  // 7. Create Component from Hero Card & insert Instance from Assets tab
  await page.locator('.layer-row', { hasText: 'Hero Card' }).click();
  await inspector.getByRole('button', { name: 'Create Component' }).click();
  await page.getByRole('tab', { name: /Assets/i }).click();
  await expect(page.getByText('❖ Hero Card')).toBeVisible();
  await page.getByRole('button', { name: 'Insert Hero Card instance' }).click();
  await page.getByRole('tab', { name: /Layers/i }).click();
  await expect(page.locator('.layer-row', { hasText: 'Hero Card' })).toHaveCount(2);

  // 8. Wire Prototype Interaction on Hero Card & launch Prototype Player
  await page.getByRole('button', { name: 'Frame (F)' }).click();
  await page.mouse.move(box!.x + 620, box!.y + 120);
  await page.mouse.down();
  await page.mouse.move(box!.x + 820, box!.y + 420, { steps: 4 });
  await page.mouse.up();
  await page.locator('#node-name').fill('Second Screen');

  await page.locator('.layer-row', { hasText: 'Hero Card' }).first().click();
  await page.getByRole('tab', { name: 'Prototype' }).click();
  await page.getByRole('button', { name: '+ Add Flow' }).click();
  await inspector.getByLabel('Target Frame').selectOption({ label: 'Second Screen' });

  await page.getByRole('button', { name: 'Present Interactive Prototype' }).click();
  await expect(page.getByRole('heading', { name: /Prototype Preview/i })).toBeVisible();
  await page.getByRole('button', { name: 'Close Preview' }).click();

  // 9. Zoom controls + Command Palette + Theme switch
  await page.getByLabel('Canvas Zoom').selectOption('100');
  await expect(page.getByLabel('Canvas Zoom')).toHaveValue('100');

  const isMac = process.platform === 'darwin';
  await page.keyboard.press(isMac ? 'Meta+k' : 'Control+k');
  await expect(page.getByRole('heading', { name: 'Command Palette' })).toBeVisible();
  await page.getByLabel('Search commands').fill('Light Mode');
  await page.getByRole('button', { name: /Switch to Light Mode/i }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

  // 10. Verify SVG, PNG & .craftpad exports produce valid payloads
  await page.getByRole('button', { name: 'Export Options' }).click();
  const [svgDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: /Export Active Page/i }).click(),
  ]);
  const svgPath = await svgDownload.path();
  const svgContent = await readFile(svgPath!, 'utf8');
  expect(svgContent).toContain('<svg');
  expect(svgContent).toContain('Launch QA Flow');
  expect(svgContent).toContain('<linearGradient');
  expect(svgContent).toContain('stroke-width="3"');

  await page.getByRole('button', { name: 'Export Options' }).click();
  const [pngDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: /Export Canvas Image/i }).click(),
  ]);
  const pngPath = await pngDownload.path();
  const pngBytes = await readFile(pngPath!);
  expect(pngBytes.subarray(0, 4)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  const pngWidth = pngBytes.readUInt32BE(16);
  const pngHeight = pngBytes.readUInt32BE(20);
  expect(pngWidth).toBeGreaterThanOrEqual(400);
  expect(pngHeight).toBeGreaterThanOrEqual(300);

  await page.getByRole('button', { name: 'Export Options' }).click();
  const [craftpadDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: /Save \.craftpad File/i }).click(),
  ]);
  const craftpadJson = JSON.parse(await readFile((await craftpadDownload.path())!, 'utf8'));
  expect(craftpadJson.name).toBe('QA E2E Project');
  expect(craftpadJson.pages).toHaveLength(2);

  // Verify saved document structure directly on backend API before and after reload
  const projectId = new URL(page.url()).searchParams.get('project')!;
  const savedBeforeReload = await page.evaluate(async (pid) => {
    const r = await fetch(`/api/projects/${pid}`, { credentials: 'include' });
    return (await r.json()).project;
  }, projectId);
  const heroNodes = Object.values(savedBeforeReload.nodes as Record<string, any>).filter(
    (n) => n.name === 'Hero Card',
  );
  const heroMaster = heroNodes.find((n) => n.type === 'component');
  const heroInst = heroNodes.find((n) => n.type === 'instance');
  expect(heroMaster?.width).toBe(220);
  expect(heroMaster?.height).toBe(110);
  expect(heroMaster?.cornerRadius).toBe(16);
  expect(heroMaster?.fills?.[0]?.type).toBe('linear-gradient');
  expect(heroMaster?.strokes?.[0]?.width).toBe(3);
  expect(heroMaster?.effects?.[0]?.type).toBe('drop-shadow');
  expect(heroInst?.componentId).toBe(heroMaster?.componentId);
  const desktopFrame = Object.values(savedBeforeReload.nodes as Record<string, any>).find(
    (n) => n.name === 'Desktop 1440',
  );
  expect(desktopFrame?.layoutMode).toBe('vertical');
  expect(desktopFrame?.itemSpacing).toBe(24);

  // 11. Reload page & verify persistence recovery in both UI and saved document
  await page.reload();
  await expect(page.locator('.layer-row', { hasText: 'Second Screen' })).toBeVisible();
  await expect(page.locator('.layer-row', { hasText: 'Hero Card' }).first()).toBeVisible();
  const savedAfterReload = await page.evaluate(async (pid) => {
    const r = await fetch(`/api/projects/${pid}`, { credentials: 'include' });
    return (await r.json()).project;
  }, projectId);
  expect(Object.keys(savedAfterReload.nodes).length).toBe(Object.keys(savedBeforeReload.nodes).length);
  expect(savedAfterReload.pages).toHaveLength(2);
  expect(consoleErrors).toEqual([]);
});

test('real-time multiplayer WebSocket collaboration syncs edits between two browser contexts', async ({
  browser,
}) => {
  const ctxA = await browser.newContext();
  const ctxB = await browser.newContext();
  const pageA = await ctxA.newPage();
  const pageB = await ctxB.newPage();

  try {
    await signInAndOpenBlankProject(pageA, 'Collab Sync E2E');
    const roomUrl = pageA.url();

    // Sign in peer B then navigate directly to peer A's project URL
    await pageB.goto(baseUrl);
    await pageB.getByLabel('Display Name').fill('Peer B');
    await pageB.getByRole('button', { name: /Enter Design Studio/i }).click();
    await expect(pageB.getByRole('heading', { name: 'Start from a Template' })).toBeVisible();
    await pageB.goto(roomUrl);
    await expect(pageB.locator('canvas.design-canvas')).toBeVisible();

    // Both pages see 2 online collaborators
    await expect(pageA.getByRole('button', { name: /Collaborators \(2 online\)/i })).toBeVisible();
    await expect(pageB.getByRole('button', { name: /Collaborators \(2 online\)/i })).toBeVisible();

    // Draw an Ellipse on Page A -> Page B immediately receives it in Layers panel
    const boxA = await pageA.locator('canvas.design-canvas').boundingBox();
    await pageA.getByRole('button', { name: 'Ellipse (O)' }).click();
    await pageA.mouse.move(boxA!.x + 250, boxA!.y + 250);
    await pageA.mouse.down();
    await pageA.mouse.move(boxA!.x + 350, boxA!.y + 350, { steps: 4 });
    await pageA.mouse.up();

    await expect(pageB.locator('.layer-row', { hasText: 'Ellipse' })).toBeVisible();

    // Verify synced document persisted cleanly to backend with Ellipse dimensions
    const roomPid = new URL(roomUrl).searchParams.get('project')!;
    const syncedDoc = await pageB.evaluate(async (pid) => {
      const r = await fetch(`/api/projects/${pid}`, { credentials: 'include' });
      return (await r.json()).project;
    }, roomPid);
    const ellipseNode = Object.values(syncedDoc.nodes as Record<string, any>).find(
      (n) => n.type === 'ellipse',
    );
    expect(ellipseNode).toBeTruthy();
    expect(ellipseNode.width).toBeGreaterThanOrEqual(80);
    expect(ellipseNode.height).toBeGreaterThanOrEqual(80);
  } finally {
    await ctxA.close();
    await ctxB.close();
  }
});
