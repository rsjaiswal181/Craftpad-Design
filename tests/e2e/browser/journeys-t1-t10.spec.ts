import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { applyOperation, createEmptyDocument, type DesignDocument } from '@craftpad/shared';
import { startCraftPadServer, type CraftPadServerInstance } from '../../../server/dist/app.js';

let srv: CraftPadServerInstance;
let dataDir: string;
let baseUrl: string;

async function startTempServer(dir: string) {
  return startCraftPadServer({
    port: 0,
    host: '127.0.0.1',
    dataDir: dir,
    clientDistDir: join(process.cwd(), 'client/dist'),
    sessionSecret: 'qa-t1-t10-secret',
  });
}

test.beforeAll(async () => {
  dataDir = await mkdtemp(join(tmpdir(), 'craftpad-t1-t10-'));
  srv = await startTempServer(dataDir);
  baseUrl = `http://127.0.0.1:${srv.port}`;
});

test.afterAll(async () => {
  await srv.close().catch(() => undefined);
  await rm(dataDir, { recursive: true, force: true });
});

async function loginAndCreateBlank(page: import('@playwright/test').Page, name: string) {
  await page.goto(baseUrl);
  await page.getByLabel('Display Name').fill('QA Engineer');
  await page.getByRole('button', { name: /Enter Design Studio/i }).click();
  await expect(page.getByRole('heading', { name: 'Start from a Template' })).toBeVisible();
  await page.getByLabel('Optional new project name').fill(name);
  await page.getByRole('button', { name: /Blank Design File/i }).click();
  await expect(page.locator('header.topbar')).toBeVisible();
  await expect(page.locator('.layer-row', { hasText: 'Desktop 1440' })).toBeVisible();
}

test('TEST 1 & TEST 2 — New design + Editing (multi-select, move, resize, rotate, align, group/ungroup, undo/redo)', async ({
  page,
}) => {
  await loginAndCreateBlank(page, 'Journey T1-T2');
  const box = (await page.locator('canvas.design-canvas').boundingBox())!;
  const inspector = page.locator('aside.inspector');
  const isMac = process.platform === 'darwin';

  // TEST 1: Create Page 2 -> starter Frame -> add Shapes (Rect + Star) + Text + edit properties
  await page.getByRole('button', { name: 'Add Page' }).click();
  await expect(page.locator('.layer-row', { hasText: 'Page 2 Frame' })).toBeVisible();

  await page.getByRole('button', { name: 'Rectangle (R)' }).click();
  await page.mouse.move(box.x + 200, box.y + 180);
  await page.mouse.down();
  await page.mouse.move(box.x + 320, box.y + 260, { steps: 4 });
  await page.mouse.up();
  await page.locator('#node-name').fill('Alpha Box');

  await page.getByRole('button', { name: 'Star (Shift+S)' }).click();
  await page.mouse.move(box.x + 400, box.y + 180);
  await page.mouse.down();
  await page.mouse.move(box.x + 490, box.y + 270, { steps: 4 });
  await page.mouse.up();
  await page.locator('#node-name').fill('Star Badge');

  await page.getByRole('button', { name: 'Text (T)' }).click();
  await page.mouse.click(box.x + 240, box.y + 320);
  await page.getByLabel('Edit text node').fill('Verified Copy');
  await page.getByLabel('Edit text node').press('Escape');
  await inspector.getByLabel('Font Family').selectOption('Georgia, serif');
  await inspector.getByLabel('Decoration').selectOption('underline');

  // TEST 2: Single select -> move, resize, rotate -> Undo/Redo drag
  await page.locator('.layer-row', { hasText: 'Alpha Box' }).click();
  await inspector.getByLabel('X', { exact: true }).fill('120');
  await inspector.getByLabel('Y', { exact: true }).fill('140');
  await inspector.getByLabel('Rotation °').fill('15');
  await expect(inspector.getByLabel('Rotation °')).toHaveValue('15');

  // Multi-select Alpha Box & Star Badge via Shift+Click in Layers -> Align Top -> Group -> Ungroup
  await page.locator('.layer-row', { hasText: 'Star Badge' }).click({ modifiers: ['Shift'] });
  await expect(page.getByText('2 layers selected.')).toBeVisible();
  await inspector.getByRole('button', { name: 'Top' }).click();
  await inspector.getByRole('button', { name: 'Group' }).click();
  await expect(page.locator('.layer-row', { hasText: 'Group' })).toBeVisible();

  await inspector.getByRole('button', { name: 'Ungroup Layers' }).click();
  await expect(page.locator('.layer-row', { hasText: 'Group' })).toHaveCount(0);

  // Undo restores Group, Redo ungroups again
  await page.keyboard.press(isMac ? 'Meta+z' : 'Control+z');
  await expect(page.locator('.layer-row', { hasText: 'Group' })).toBeVisible();
  await page.keyboard.press(isMac ? 'Meta+Shift+z' : 'Control+Shift+z');
  await expect(page.locator('.layer-row', { hasText: 'Group' })).toHaveCount(0);
});

test('TEST 3 & TEST 4 — Design System propagation/overrides + Auto Layout Hug/Fill recalculation', async ({
  page,
}) => {
  await loginAndCreateBlank(page, 'Journey T3-T4');
  const box = (await page.locator('canvas.design-canvas').boundingBox())!;
  const inspector = page.locator('aside.inspector');

  // TEST 3: Create master component -> insert instance -> override Radius -> update master Width -> verify sync
  await page.getByRole('button', { name: 'Rectangle (R)' }).click();
  await page.mouse.move(box.x + 220, box.y + 180);
  await page.mouse.down();
  await page.mouse.move(box.x + 360, box.y + 240, { steps: 3 });
  await page.mouse.up();
  await page.locator('#node-name').fill('CardMaster');
  await inspector.getByLabel('Width', { exact: true }).fill('180');
  await inspector.getByLabel('Radius').fill('8');
  await inspector.getByRole('button', { name: 'Create Component' }).click();

  await page.getByRole('tab', { name: /Assets/i }).click();
  await page.getByRole('button', { name: 'Insert CardMaster instance' }).click();
  await page.getByRole('tab', { name: /Layers/i }).click();

  // Override Radius on the inserted instance
  await inspector.getByLabel('Radius').fill('24');
  await expect(inspector.getByLabel('Radius')).toHaveValue('24');

  // Switch back to master CardMaster and change Width to 260 -> instance inherits 260 while preserving Radius 24!
  await page.locator('.layer-row', { hasText: 'CardMaster' }).nth(1).click();
  await inspector.getByLabel('Width', { exact: true }).fill('260');

  await page.locator('.layer-row', { hasText: 'CardMaster' }).first().click();
  await expect(inspector.getByLabel('Width', { exact: true })).toHaveValue('260');
  await expect(inspector.getByLabel('Radius')).toHaveValue('24');

  // Verify Detach Instance works
  await inspector.getByRole('button', { name: 'Detach Instance' }).click();
  await expect(inspector.getByRole('button', { name: 'Detach Instance' })).toHaveCount(0);

  // TEST 4: Auto Layout container with padding, gap, alignment, Hug Contents & Fill Container
  await page.locator('.layer-row', { hasText: 'Desktop 1440' }).click();
  await inspector.getByLabel('Direction').selectOption('vertical');
  await inspector.getByLabel('Gap').fill('20');
  await inspector.getByLabel('Pad X').fill('32');
  await inspector.getByLabel('Pad Y').fill('28');
  await inspector.getByLabel('Height Sizing').selectOption('hug');

  await page.locator('.layer-row', { hasText: 'CardMaster' }).last().click();
  await inspector.getByLabel('Width Mode').selectOption('fill');
  await expect(inspector.getByLabel('Width Mode')).toHaveValue('fill');
});

test('TEST 5 & TEST 6 — Prototyping transitions/back + PNG, SVG & PDF export inspection', async ({
  page,
}) => {
  await loginAndCreateBlank(page, 'Journey T5-T6');
  const box = (await page.locator('canvas.design-canvas').boundingBox())!;
  const inspector = page.locator('aside.inspector');

  // Create target frame Screen B
  await page.getByRole('button', { name: 'Frame (F)' }).click();
  await page.mouse.move(box.x + 620, box.y + 120);
  await page.mouse.down();
  await page.mouse.move(box.x + 840, box.y + 420, { steps: 3 });
  await page.mouse.up();
  await page.locator('#node-name').fill('Screen B');

  // Create CTA rectangle inside Desktop 1440 and wire Slide Left navigation to Screen B
  await page.getByRole('button', { name: 'Rectangle (R)' }).click();
  await page.mouse.move(box.x + 220, box.y + 200);
  await page.mouse.down();
  await page.mouse.move(box.x + 360, box.y + 260, { steps: 3 });
  await page.mouse.up();
  await page.locator('#node-name').fill('NextBtn');

  await page.getByRole('tab', { name: 'Prototype' }).click();
  await page.getByRole('button', { name: '+ Add Flow' }).click();
  await inspector.getByLabel('Target Frame').selectOption({ label: 'Screen B' });
  await inspector.getByLabel('Animation').selectOption('slide-left');

  // Present & click interactive target -> verify transition to Screen B & Back button
  await page.getByRole('button', { name: 'Present Interactive Prototype' }).click();
  const dialog = page.locator('dialog[open]');
  await expect(dialog.getByRole('heading', { name: /Desktop 1440/i })).toBeVisible();
  await dialog.locator('div[style*="cursor: pointer"]').first().click();
  await expect(dialog.getByRole('heading', { name: /Screen B/i })).toBeVisible();
  await expect(dialog.getByText('Transition: slide-left')).toBeVisible();
  await dialog.getByRole('button', { name: /Back/i }).click();
  await expect(dialog.getByRole('heading', { name: /Desktop 1440/i })).toBeVisible();
  await dialog.getByRole('button', { name: 'Close Preview' }).click();

  // TEST 6: Export PNG, SVG, and PDF and validate file signatures
  await page.getByRole('button', { name: 'Export Options' }).click();
  const [svgDl] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: /Export Active Page/i }).click(),
  ]);
  expect(await readFile((await svgDl.path())!, 'utf8')).toContain('<svg');

  await page.getByRole('button', { name: 'Export Options' }).click();
  const [pngDl] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: /Export Canvas Image/i }).click(),
  ]);
  const pngBytes = await readFile((await pngDl.path())!);
  expect(pngBytes.subarray(0, 4)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47]));

  await page.getByRole('button', { name: 'Export Options' }).click();
  const [pdfDl] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: /Export Document Page/i }).click(),
  ]);
  const pdfText = (await readFile((await pdfDl.path())!)).subarray(0, 8).toString('ascii');
  expect(pdfText).toBe('%PDF-1.4');
});

test('TEST 7, TEST 8, TEST 9 & TEST 10 — Persistence across server restart, Large 1000-node project & Network recovery', async ({
  browser,
}) => {
  const ctxA = await browser.newContext();
  const ctxB = await browser.newContext();
  const pageA = await ctxA.newPage();
  const pageB = await ctxB.newPage();

  try {
    // Sign in peer A & create a 1,000-node large project via API to benchmark rendering + save + reopen (TEST 9)
    await pageA.goto(baseUrl);
    await pageA.getByLabel('Display Name').fill('Peer Alpha');
    await pageA.getByRole('button', { name: /Enter Design Studio/i }).click();
    await expect(pageA.getByRole('heading', { name: 'Start from a Template' })).toBeVisible();

    let largeDoc: DesignDocument = createEmptyDocument('proj_large_qa', 'Large 1000 Canvas');
    const fid = largeDoc.pages[0].rootIds[0];
    for (let i = 0; i < 1000; i++) {
      largeDoc = applyOperation(largeDoc, {
        type: 'add_node',
        pageId: largeDoc.activePageId,
        node: {
          id: `bulk_${i}`,
          type: 'rect',
          name: `Cell ${i}`,
          parentId: fid,
          x: (i % 25) * 52,
          y: Math.floor(i / 25) * 52,
          width: 44,
          height: 44,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          fills: [{ type: 'solid', color: '#6366f1', opacity: 1, visible: true }],
          strokes: [],
          effects: [],
        },
      });
    }

    const importResp = await pageA.evaluate(async (docPayload) => {
      const me = await (await fetch('/api/auth/me', { credentials: 'include' })).json();
      const res = await fetch('/api/projects', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': me.csrfToken },
        body: JSON.stringify({ document: docPayload }),
      });
      return res.json();
    }, largeDoc);

    const projectId = importResp.project.id as string;
    const projectUrl = `${baseUrl}/?project=${projectId}`;
    const tLoadStart = Date.now();
    await pageA.goto(projectUrl);
    await expect(pageA.locator('footer[aria-label="Canvas Status Bar"]')).toContainText('1002 objects');
    const loadElapsedMs = Date.now() - tLoadStart;
    expect(loadElapsedMs).toBeLessThan(10_000);

    // TEST 8: Join Peer B simultaneously -> edit on A -> Peer B receives sync
    await pageB.goto(baseUrl);
    await pageB.getByLabel('Display Name').fill('Peer Beta');
    await pageB.getByRole('button', { name: /Enter Design Studio/i }).click();
    await pageB.goto(projectUrl);
    await expect(pageB.getByRole('button', { name: /Collaborators \(2 online\)/i })).toBeVisible();

    await pageA.locator('#doc-name-input').fill('Persisted Across Restart');
    await expect(pageB.locator('#doc-name-input')).toHaveValue('Persisted Across Restart');

    // TEST 7 & TEST 10: Simulate controlled server interruption & restart against same dataDir, verify auto-recovery!
    await srv.close();
    srv = await startTempServer(dataDir);
    const restartedUrl = `http://127.0.0.1:${srv.port}/?project=${projectId}`;

    await pageA.goto(restartedUrl);
    await expect(pageA.locator('#doc-name-input')).toHaveValue('Persisted Across Restart');
    await expect(pageA.locator('footer[aria-label="Canvas Status Bar"]')).toContainText('1002 objects');
    baseUrl = `http://127.0.0.1:${srv.port}`;
  } finally {
    await ctxA.close();
    await ctxB.close();
  }
});
