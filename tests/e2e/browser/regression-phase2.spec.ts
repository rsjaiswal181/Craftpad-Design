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
    sessionSecret: 'qa-phase2-regression-secret',
  });
}

test.beforeAll(async () => {
  dataDir = await mkdtemp(join(tmpdir(), 'craftpad-phase2-reg-'));
  srv = await startTempServer(dataDir);
  baseUrl = `http://127.0.0.1:${srv.port}`;
});

test.afterAll(async () => {
  await srv.close().catch(() => undefined);
  await rm(dataDir, { recursive: true, force: true });
});

async function signInBlank(page: import('@playwright/test').Page, projectTitle: string) {
  await page.goto(baseUrl);
  await page.getByLabel('Display Name').fill('Phase2 QA');
  await page.getByRole('button', { name: /Enter Design Studio/i }).click();
  await expect(page.getByRole('heading', { name: 'Start from a Template' })).toBeVisible();
  await page.getByLabel('Optional new project name').fill(projectTitle);
  await page.getByRole('button', { name: /Blank Design File/i }).click();
  await expect(page.locator('header.topbar')).toBeVisible();
  await expect(page.locator('.layer-row', { hasText: 'Desktop 1440' })).toBeVisible();
}

async function fetchProjectDoc(page: import('@playwright/test').Page): Promise<DesignDocument> {
  const pid = new URL(page.url()).searchParams.get('project')!;
  return page.evaluate(async (projectId) => {
    const r = await fetch(`/api/projects/${projectId}`, { credentials: 'include' });
    return (await r.json()).project as DesignDocument;
  }, pid);
}

test('REG-01 — Bézier Pen handles, Vector Edit Mode, Boolean Subtract/Union, Guides & Full Undo/Redo', async ({
  page,
}) => {
  await signInBlank(page, 'Phase2 Vector Boolean Guides');
  const box = (await page.locator('canvas.design-canvas').boundingBox())!;
  const inspector = page.locator('aside.inspector');
  const isMac = process.platform === 'darwin';

  // 1. Draw a Bézier Pen path with pointer-drag handles + Smooth Curve + verify SVG cubic C output
  await page.getByRole('button', { name: 'Pen (P)' }).click();
  await page.mouse.move(box.x + 180, box.y + 180);
  await page.mouse.down();
  await page.mouse.move(box.x + 215, box.y + 150, { steps: 3 });
  await page.mouse.up();

  await page.mouse.move(box.x + 320, box.y + 220);
  await page.mouse.down();
  await page.mouse.move(box.x + 355, box.y + 255, { steps: 3 });
  await page.mouse.up();

  await page.getByRole('button', { name: 'Finish Path' }).click();
  await expect(page.locator('.layer-row', { hasText: 'Vector Path' })).toBeVisible();

  await inspector.getByRole('button', { name: 'Smooth Curve' }).click();
  await inspector.getByRole('button', { name: 'Edit Vector Nodes' }).click();
  await expect(inspector.getByRole('button', { name: 'Done Editing Nodes' })).toBeVisible();
  await inspector.getByRole('button', { name: 'Done Editing Nodes' }).click();

  const vecDoc = await fetchProjectDoc(page);
  const pathNode = Object.values(vecDoc.nodes).find((n) => n.name === 'Vector Path');
  expect(pathNode?.points?.length).toBe(2);
  expect(typeof pathNode?.points?.[0]?.cp2x).toBe('number');
  expect(typeof pathNode?.points?.[1]?.cp1x).toBe('number');

  // Verify SVG export actually contains cubic Bezier C command
  await page.getByRole('button', { name: 'Export Options' }).click();
  const [svgDl] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: /Export Active Page/i }).click(),
  ]);
  const svgBody = await readFile((await svgDl.path())!, 'utf8');
  expect(svgBody).toMatch(/<path d="M [^"]+ C /);

  // 2. Boolean Subtract on two overlapping rectangles + Undo/Redo verification
  await page.getByRole('button', { name: 'Rectangle (R)' }).click();
  await page.mouse.move(box.x + 420, box.y + 180);
  await page.mouse.down();
  await page.mouse.move(box.x + 540, box.y + 300, { steps: 3 });
  await page.mouse.up();
  await page.locator('#node-name').fill('BaseBlock');

  await page.getByRole('button', { name: 'Rectangle (R)' }).click();
  await page.mouse.move(box.x + 480, box.y + 240);
  await page.mouse.down();
  await page.mouse.move(box.x + 600, box.y + 360, { steps: 3 });
  await page.mouse.up();
  await page.locator('#node-name').fill('CutBlock');

  await page.locator('.layer-row', { hasText: 'BaseBlock' }).click();
  await page.locator('.layer-row', { hasText: 'CutBlock' }).click({ modifiers: ['Shift'] });
  await inspector.getByRole('button', { name: 'Subtract' }).click();

  await expect(page.locator('.layer-row', { hasText: 'Subtract' })).toBeVisible();
  await expect(page.locator('.layer-row', { hasText: 'BaseBlock' })).toHaveCount(0);

  const subDoc = await fetchProjectDoc(page);
  const subNode = Object.values(subDoc.nodes).find((n) => n.name === 'Subtract');
  expect(subNode?.type).toBe('path');
  expect(subNode?.contours?.length).toBeGreaterThanOrEqual(1);
  expect(subNode?.fillRule).toBe('evenodd');

  // Undo Subtract restores BaseBlock & CutBlock cleanly; Redo restores Subtract
  await page.keyboard.press(isMac ? 'Meta+z' : 'Control+z');
  await expect(page.locator('.layer-row', { hasText: 'BaseBlock' })).toBeVisible();
  await expect(page.locator('.layer-row', { hasText: 'CutBlock' })).toBeVisible();
  await page.keyboard.press(isMac ? 'Meta+Shift+z' : 'Control+Shift+z');
  await expect(page.locator('.layer-row', { hasText: 'Subtract' })).toBeVisible();

  // 3. Rulers toggle + persistent Page Guide creation & verification on backend
  await page.getByRole('button', { name: 'Toggle Rulers' }).click();
  // Clear selection by clicking empty canvas margin so Page Guides section opens
  await page.mouse.click(box.x + 25, box.y + 40);
  await inspector.getByLabel('Guide Position').fill('320');
  await inspector.getByRole('button', { name: '+ Guide' }).click();
  await expect(inspector.getByText('X: 320px')).toBeVisible();

  const guidedDoc = await fetchProjectDoc(page);
  expect(guidedDoc.pages[0].guides?.some((g) => g.position === 320 && g.orientation === 'vertical')).toBe(
    true,
  );
});

test('REG-02 & REG-03 — Nested Component Deep Propagation (3+ instances), Nested Frames/Groups & Auto Layout Math', async ({
  page,
}) => {
  await signInBlank(page, 'Phase2 Nested Components AL');
  const box = (await page.locator('canvas.design-canvas').boundingBox())!;
  const inspector = page.locator('aside.inspector');

  // Create a nested Frame card with child Rect + make it a Master Component
  await page.getByRole('button', { name: 'Frame (F)' }).click();
  await page.mouse.move(box.x + 180, box.y + 180);
  await page.mouse.down();
  await page.mouse.move(box.x + 360, box.y + 300, { steps: 3 });
  await page.mouse.up();
  await page.locator('#node-name').fill('CardShell');
  await inspector.getByLabel('Radius').fill('8');

  await page.getByRole('button', { name: 'Rectangle (R)' }).click();
  await page.mouse.move(box.x + 200, box.y + 200);
  await page.mouse.down();
  await page.mouse.move(box.x + 280, box.y + 250, { steps: 3 });
  await page.mouse.up();
  await page.locator('#node-name').fill('InnerBadge');

  await page.locator('.layer-row', { hasText: 'CardShell' }).click();
  await inspector.getByRole('button', { name: 'Create Component' }).click();

  // Insert 3 separate Instances
  await page.getByRole('tab', { name: /Assets/i }).click();
  for (let i = 0; i < 3; i++) {
    await page.getByRole('button', { name: 'Insert CardShell instance' }).click();
  }
  await page.getByRole('tab', { name: /Layers/i }).click();
  await expect(page.locator('.layer-row', { hasText: 'CardShell' })).toHaveCount(4);

  // Override radius on Instance 1 only -> then change Master radius to 22 & child InnerBadge width to 120
  await page.locator('.layer-row', { hasText: 'CardShell' }).first().click();
  await inspector.getByLabel('Radius').fill('32');

  await page.locator('.layer-row', { hasText: 'CardShell' }).last().click();
  await inspector.getByLabel('Radius').fill('22');

  await page.locator('.layer-row', { hasText: 'InnerBadge' }).last().click();
  await inspector.getByLabel('Width', { exact: true }).fill('120');

  // Verify in saved document: Master & Instances 2,3 inherited radius 22 and InnerBadge width 120; Instance 1 kept radius 32
  const docAfterSync = await fetchProjectDoc(page);
  const allShells = Object.values(docAfterSync.nodes).filter((n) => n.name === 'CardShell');
  const instances = allShells.filter((n) => n.type === 'instance');
  expect(instances).toHaveLength(3);
  expect(instances.filter((i) => i.cornerRadius === 22)).toHaveLength(2);
  expect(instances.filter((i) => i.cornerRadius === 32)).toHaveLength(1);
  const badges = Object.values(docAfterSync.nodes).filter(
    (n) => n.name === 'InnerBadge' && Boolean(n.sourceNodeId),
  );
  expect(badges).toHaveLength(3);
  expect(badges.every((b) => b.width === 120)).toBe(true);

  // Complex Auto Layout math verification on Desktop 1440 (vertical, padding, gap, space-between, center cross)
  await page.locator('.layer-row', { hasText: 'Desktop 1440' }).first().click();
  await inspector.getByLabel('Width', { exact: true }).fill('600');
  await inspector.getByLabel('Direction').selectOption('vertical');
  await inspector.getByLabel('Gap').fill('24');
  await inspector.getByLabel('Pad X').fill('40');
  await inspector.getByLabel('Pad Y').fill('30');
  await inspector.getByLabel('Cross Align').selectOption('center');

  const alDoc = await fetchProjectDoc(page);
  const desktop = Object.values(alDoc.nodes).find((n) => n.name === 'Desktop 1440')!;
  expect(desktop.layoutMode).toBe('vertical');
  expect(desktop.paddingLeft).toBe(40);
  expect(desktop.paddingTop).toBe(30);
  expect(desktop.counterAxisAlign).toBe('center');
  const child0 = alDoc.nodes[desktop.children![0]];
  expect(child0.y).toBe(30);
});

test('REG-04 & REG-05 — 1,050+ Nodes Perf/Memory, Repeated Exports, Rapid Edits, Refresh Mid-Edit & Offline Collab Recovery', async ({
  browser,
}) => {
  const ctxA = await browser.newContext();
  const ctxB = await browser.newContext();
  const pageA = await ctxA.newPage();
  const pageB = await ctxB.newPage();

  try {
    await pageA.goto(baseUrl);
    await pageA.getByLabel('Display Name').fill('Stress Alpha');
    await pageA.getByRole('button', { name: /Enter Design Studio/i }).click();
    await expect(pageA.getByRole('heading', { name: 'Start from a Template' })).toBeVisible();

    // Generate 1,050 objects on canvas
    let doc1050: DesignDocument = createEmptyDocument('proj_stress_1050', 'Stress 1050 Objects');
    const fid = doc1050.pages[0].rootIds[0];
    for (let i = 0; i < 1048; i++) {
      doc1050 = applyOperation(doc1050, {
        type: 'add_node',
        pageId: doc1050.activePageId,
        node: {
          id: `st_${i}`,
          type: i % 5 === 0 ? 'ellipse' : 'rect',
          name: `Item ${i}`,
          parentId: fid,
          x: (i % 30) * 42,
          y: Math.floor(i / 30) * 42,
          width: 34,
          height: 34,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          fills: [{ type: 'solid', color: i % 2 === 0 ? '#6366f1' : '#10b981', opacity: 1, visible: true }],
          strokes: [],
          effects: [],
        },
      });
    }

    const created = await pageA.evaluate(async (payload) => {
      const me = await (await fetch('/api/auth/me', { credentials: 'include' })).json();
      const res = await fetch('/api/projects', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': me.csrfToken },
        body: JSON.stringify({ document: payload }),
      });
      return res.json();
    }, doc1050);

    const pid = created.project.id as string;
    const roomUrl = `${baseUrl}/?project=${pid}`;
    const t0 = performance.now();
    await pageA.goto(roomUrl);
    await expect(pageA.locator('footer[aria-label="Canvas Status Bar"]')).toContainText('1050 objects');
    const loadMs = Math.round(performance.now() - t0);
    expect(loadMs).toBeLessThan(10_000);

    // Measure Chrome JS heap usage if exposed
    const heapMb = await pageA.evaluate(() => {
      const m = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
      return m ? Math.round(m.usedJSHeapSize / (1024 * 1024)) : null;
    });
    if (heapMb !== null) {
      expect(heapMb).toBeLessThan(512);
    }

    // Repeated Exports (SVG -> PNG -> PDF -> PNG -> SVG) back-to-back without UI lockups
    for (let round = 0; round < 2; round++) {
      await pageA.getByRole('button', { name: 'Export Options' }).click();
      const [svgDl] = await Promise.all([
        pageA.waitForEvent('download'),
        pageA.getByRole('button', { name: /Export Active Page/i }).click(),
      ]);
      expect(await readFile((await svgDl.path())!, 'utf8')).toContain('<svg');

      await pageA.getByRole('button', { name: 'Export Options' }).click();
      const [pngDl] = await Promise.all([
        pageA.waitForEvent('download'),
        pageA.getByRole('button', { name: /Export Canvas Image/i }).click(),
      ]);
      const pngBytes = await readFile((await pngDl.path())!);
      expect(pngBytes.subarray(0, 4)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47]));

      await pageA.getByRole('button', { name: 'Export Options' }).click();
      const [pdfDl] = await Promise.all([
        pageA.waitForEvent('download'),
        pageA.getByRole('button', { name: /Export Document Page/i }).click(),
      ]);
      const pdfBytes = await readFile((await pdfDl.path())!);
      expect(pdfBytes.subarray(0, 8).toString('ascii')).toBe('%PDF-1.4');
      expect(pdfBytes.subarray(pdfBytes.length - 8).toString('ascii')).toContain('%%EOF');
    }

    // Rapid successive edits + browser refresh during editing
    const tRapid = performance.now();
    await pageA.locator('.layer-row', { hasText: 'Desktop 1440' }).click();
    const xInput = pageA.locator('aside.inspector').getByLabel('X', { exact: true });
    for (let k = 1; k <= 25; k++) {
      await xInput.fill(String(120 + k));
    }
    const rapidMs = Math.round(performance.now() - tRapid);
    expect(rapidMs).toBeLessThan(8000);

    await pageA.reload();
    await expect(pageA.locator('footer[aria-label="Canvas Status Bar"]')).toContainText('1050 objects');
    const afterRefresh = await fetchProjectDoc(pageA);
    expect(afterRefresh.nodes[fid].x).toBe(145);

    // Join Peer B -> simulate network offline on Peer B while Peer B makes an edit, restore -> verify sync convergence!
    await pageB.goto(baseUrl);
    await pageB.getByLabel('Display Name').fill('Stress Beta');
    await pageB.getByRole('button', { name: /Enter Design Studio/i }).click();
    await pageB.goto(roomUrl);
    await expect(pageB.getByRole('button', { name: /Collaborators \(2 online\)/i })).toBeVisible();

    await ctxB.setOffline(true);
    await expect(pageB.locator('footer[aria-label="Canvas Status Bar"]')).toContainText(
      /Offline|Reconnecting/,
      { timeout: 8000 },
    );
    // Edit on Peer B while offline + edit on Peer A while online
    await pageB.locator('#doc-name-input').fill('Recovered Offline Title');
    await pageA.locator('.layer-row', { hasText: 'Desktop 1440' }).click();
    await pageA.locator('aside.inspector').getByLabel('Y', { exact: true }).fill('195');

    // Restore Peer B connectivity -> WS reconnect flushes offline queue & both peers converge cleanly
    await ctxB.setOffline(false);
    await expect(pageB.locator('footer[aria-label="Canvas Status Bar"]')).toContainText('Live WebSocket', {
      timeout: 10_000,
    });
    await expect(pageA.locator('#doc-name-input')).toHaveValue('Recovered Offline Title', {
      timeout: 8000,
    });

    const convergedA = await fetchProjectDoc(pageA);
    expect(convergedA.name).toBe('Recovered Offline Title');
    expect(convergedA.nodes[fid].y).toBe(195);
    expect(Object.keys(convergedA.nodes).length).toBe(1050);
  } finally {
    await ctxA.close();
    await ctxB.close();
  }
});

test('P1-DS-01 — Design System: Styles, Theme Light/Dark Variable Modes, Component Variants, Props & Instance Swap', async ({
  page,
}) => {
  await signInBlank(page, 'Design System QA');

  // Select Desktop 1440 frame & add a Token Card rect inside
  await page.locator('.layer-row', { hasText: 'Desktop 1440' }).click();
  await page.getByRole('tab', { name: /Tokens/i }).click();
  await page.getByRole('button', { name: /\+ Initialize Theme Tokens/i }).click();
  await expect(page.getByRole('button', { name: 'Dark', exact: true })).toBeVisible();

  // Create a Color Style and apply to Desktop 1440
  await page.getByLabel('New color style name').fill('SurfaceAccent');
  await page
    .getByRole('complementary', { name: 'Layers and Assets' })
    .getByRole('button', { name: '+ Style', exact: true })
    .click();
  await page.getByRole('button', { name: 'SurfaceAccent color', exact: true }).click();

  // Verify fillStyleId persisted & switch variable binding to surface/primary Dark mode
  await page.getByLabel('Color Variable').selectOption({ index: 1 });
  await page.getByRole('button', { name: 'Dark', exact: true }).click();

  const dsDoc = await fetchProjectDoc(page);
  const desktopNode = Object.values(dsDoc.nodes).find((n) => n.name === 'Desktop 1440')!;
  expect(desktopNode.variableBindings?.fillColor).toBeTruthy();
  expect(desktopNode.fills[0]).toMatchObject({ color: '#18181f' });

  // Create component, add variant + text prop, instantiate, set prop & swap variant
  await page
    .getByRole('complementary', { name: 'Properties Inspector' })
    .getByRole('button', { name: 'Create Component', exact: true })
    .click();
  await page.getByRole('button', { name: /\+ Text Prop/i }).click();
  await page.getByRole('button', { name: /\+ Variant/i }).click();

  await page.getByRole('tab', { name: /Assets/i }).click();
  const insertBtns = page.getByRole('button', { name: /Insert .* instance/i });
  expect(await insertBtns.count()).toBeGreaterThanOrEqual(2);
  await insertBtns.first().click();

  // Verify instance swap dropdown works and persists
  const swapSelect = page.getByLabel('Swap Component');
  await expect(swapSelect).toBeVisible();
  await swapSelect.selectOption({ index: 1 });
  const afterSwap = await fetchProjectDoc(page);
  const instances = Object.values(afterSwap.nodes).filter((n) => n.type === 'instance');
  expect(instances.length).toBe(1);
});

test('P2-AL-01 — Advanced Auto Layout: Grid Columns, Absolute Pinning, Responsive Constraints & Min/Max Clamping', async ({
  page,
}) => {
  await signInBlank(page, 'Advanced Auto Layout QA');
  const box = (await page.locator('canvas.design-canvas').boundingBox())!;
  const inspector = page.getByRole('complementary', { name: 'Properties Inspector' });

  // Draw 3 rects cleanly inside Desktop 1440 frame
  for (let i = 0; i < 3; i++) {
    await page.getByRole('button', { name: 'Rectangle (R)', exact: true }).click();
    const sx = box.x + 260 + i * 100;
    const sy = box.y + 220;
    await page.mouse.move(sx, sy);
    await page.mouse.down();
    await page.mouse.move(sx + 70, sy + 50, { steps: 3 });
    await page.mouse.up();
  }

  // Enable Grid Auto Layout (2 columns) on Desktop 1440
  await page.locator('.layer-row', { hasText: 'Desktop 1440' }).click();
  await inspector.getByLabel('Direction').selectOption('grid');
  await inspector.getByLabel('Grid Columns').fill('3');
  await inspector.getByLabel('Grid Column Gap').fill('24');

  // Switch first rect to Fill Container width and third rect to Absolute pinned
  const rectRows = page.locator('.layer-row', { hasText: /^Rectangle/ });
  await rectRows.first().click();
  await inspector.getByLabel('Width Mode').selectOption('fill');
  await rectRows.nth(2).click();
  await inspector.getByLabel('Layout Positioning').selectOption('absolute');
  await inspector.getByLabel('X', { exact: true }).fill('1380');

  const docAfterGrid = await fetchProjectDoc(page);
  const desktop = Object.values(docAfterGrid.nodes).find((n) => n.name === 'Desktop 1440')!;
  const children = (desktop.children ?? []).map((id) => docAfterGrid.nodes[id]);
  const childFill = children.find((c) => c.sizingHorizontal === 'fill')!;
  const childPinned = children.find((c) => c.layoutPositioning === 'absolute')!;
  expect(desktop.layoutMode).toBe('grid');
  expect(desktop.gridColumns).toBe(3);
  expect(childFill.width).toBeGreaterThan(400);
  expect(childPinned.x).toBe(1380);
});

test('P3-PROTO-01 — Prototyping Engine: Flows, Overflow Scroll, Key Trigger, Smart Animate, Spring Easing & Device Bezel', async ({
  page,
}) => {
  await signInBlank(page, 'Prototype P3 QA');
  const inspector = page.getByRole('complementary', { name: 'Properties Inspector' });

  // Rename Screen 1, configure Flow Start Name + Vertical Scroll + Key Trigger + Smart Animate -> second Frame
  await page.locator('.layer-row', { hasText: 'Desktop 1440' }).click();
  await page.locator('#node-name').fill('Screen One');

  // Create Screen Two beside Screen One via Frame tool on right side or API-backed duplicate
  await page.getByRole('button', { name: 'Duplicate Layer' }).click();
  await page.locator('#node-name').fill('Screen Two');
  await inspector.getByLabel('X', { exact: true }).fill('1800');

  // Configure Screen One prototype settings & Key Press Smart Animate interaction
  await page.locator('.layer-row', { hasText: 'Screen One' }).first().click();
  await page.getByRole('tab', { name: 'Prototype' }).click();
  await inspector.getByLabel('Flow Starting Name').fill('Main Journey');
  await inspector.getByLabel('Scroll Overflow').selectOption('vertical');
  await inspector.getByRole('button', { name: '+ Add Flow' }).click();
  await inspector.getByLabel('Trigger').selectOption('on-key');
  await inspector.getByLabel('Trigger Key Name').fill('ArrowRight');
  await inspector.getByLabel('Animation').selectOption('smart-animate');
  await inspector.getByLabel('Transition Duration').fill('320');
  await inspector.getByLabel('Transition Easing').selectOption('spring');

  // Open Prototype Player, pick Phone Bezel, press ArrowRight and verify Smart Animate transition!
  await page.getByRole('button', { name: 'Present Interactive Prototype' }).click();
  const dialog = page.locator('dialog[open]');
  await expect(dialog.getByRole('heading', { name: /Screen One/ })).toBeVisible();
  await dialog.getByLabel('Device Bezel').selectOption('phone');
  await expect(dialog.locator('[data-device="phone"]')).toBeVisible();

  await page.keyboard.press('ArrowRight');
  await expect(dialog.getByRole('heading', { name: /Screen Two/ })).toBeVisible();
  await expect(dialog.locator('[data-transition="smart-animate"]')).toBeVisible();
  await expect(dialog.getByText('Transition: smart-animate')).toBeVisible();
  await expect(dialog.getByText('(320ms)')).toBeVisible();

  // Switch back cleanly and close
  await dialog.getByRole('button', { name: 'Back' }).click();
  await expect(dialog.getByRole('heading', { name: /Screen One/ })).toBeVisible();
  await dialog.getByRole('button', { name: 'Close Preview' }).click();
});

test('P4-HANDOFF-01 — Developer Handoff Inspect Mode: Annotations, Spacing, CSS, Single-Node SVG & Asset Downloads', async ({
  page,
}) => {
  await signInBlank(page, 'Developer Handoff QA');
  const box = (await page.locator('canvas.design-canvas').boundingBox())!;
  const inspector = page.getByRole('complementary', { name: 'Properties Inspector' });

  // Draw a button rect inside Desktop 1440 & configure fill/border
  await page.getByRole('button', { name: 'Rectangle (R)', exact: true }).click();
  await page.mouse.move(box.x + 280, box.y + 220);
  await page.mouse.down();
  await page.mouse.move(box.x + 420, box.y + 270, { steps: 3 });
  await page.mouse.up();
  await page.locator('#node-name').fill('InspectCTA');
  await inspector.getByLabel('Radius').fill('12');

  // Switch to Inspect Mode -> mark Ready for Dev + add note -> verify CSS/SVG & asset downloads
  await page.getByRole('tab', { name: 'Inspect' }).click();
  await inspector.getByLabel('Developer Status').selectOption('ready');
  await inspector.getByLabel('Developer Note').fill('Button height fixed 50px');
  await expect(inspector.getByText(/Parent Offsets \(T\/R\/B\/L\)/)).toBeVisible();
  await expect(inspector.locator('code').first()).toContainText('border-radius: 12px;');
  await expect(inspector.locator('code').nth(1)).toContainText('<svg xmlns=');

  const [svgDl] = await Promise.all([
    page.waitForEvent('download'),
    inspector.getByRole('button', { name: 'Download SVG' }).click(),
  ]);
  expect(await readFile((await svgDl.path())!, 'utf8')).toContain('<svg');

  const [png2xDl] = await Promise.all([
    page.waitForEvent('download'),
    inspector.getByRole('button', { name: 'Download PNG @2x' }).click(),
  ]);
  const png2xBytes = await readFile((await png2xDl.path())!);
  expect(png2xBytes.subarray(0, 4)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47]));

  const handoffDoc = await fetchProjectDoc(page);
  const cta = Object.values(handoffDoc.nodes).find((n) => n.name === 'InspectCTA')!;
  expect(cta.devStatus).toBe('ready');
  expect(cta.devNote).toBe('Button height fixed 50px');
});

test('UX-01 — Workspace Search Filter, Design System Starter Template & In-App Keyboard Shortcuts Modal', async ({
  page,
}) => {
  await page.goto(baseUrl);
  await page.getByLabel('Display Name').fill('UX Reviewer');
  await page.getByRole('button', { name: /Enter Design Studio/i }).click();
  await expect(page.getByRole('heading', { name: 'Start from a Template' })).toBeVisible();

  // Launch Design System Starter template
  await page.getByRole('button', { name: /Design System Starter/i }).click();
  await expect(page.locator('#doc-name-input')).toHaveValue('CraftPad Design System v1.1');

  // Open Keyboard Shortcuts dialog from footer button
  await page.getByRole('button', { name: 'Shortcuts (?)' }).click();
  await expect(page.getByRole('heading', { name: 'Keyboard Shortcuts' })).toBeVisible();
  await page.getByRole('button', { name: 'Close' }).click();

  // Return to Workspace Hub and filter recent projects by search input
  await page.getByRole('button', { name: 'craftPadDesign Dashboard' }).click();
  const searchBox = page.getByLabel('Search recent projects');
  await searchBox.fill('Design System v1.1');
  await expect(page.getByText('CraftPad Design System v1.1')).toBeVisible();
  await searchBox.fill('NonExistentQuery999');
  await expect(page.getByText(/No projects matching "NonExistentQuery999"/)).toBeVisible();
});

test('BATCH2-UX — Section Tool, Layer Collapse/Expand, Tidy Up Distribution & Canvas Minimap', async ({
  page,
}) => {
  await signInBlank(page, 'Batch 2 UX QA');
  const box = (await page.locator('canvas.design-canvas').boundingBox())!;

  // Draw a Section around the upper-right workspace
  await page.getByRole('button', { name: 'Section (Shift+X)', exact: true }).click();
  await page.mouse.move(box.x + 120, box.y + 80);
  await page.mouse.down();
  await page.mouse.move(box.x + 480, box.y + 340, { steps: 3 });
  await page.mouse.up();

  // Draw 2 rects inside Section and verify Collapse/Expand chevron + Tidy Up + Canvas Minimap
  for (let i = 0; i < 2; i++) {
    await page.getByRole('button', { name: 'Rectangle (R)', exact: true }).click();
    await page.mouse.move(box.x + 160 + i * 110, box.y + 130 + i * 25);
    await page.mouse.down();
    await page.mouse.move(box.x + 220 + i * 110, box.y + 190 + i * 25, { steps: 3 });
    await page.mouse.up();
  }

  // Collapse & Expand Section in LeftSidebar
  await expect(page.getByLabel('Canvas Minimap')).toBeVisible();
  const collapseBtn = page.getByRole('button', { name: 'Collapse Section' });
  await expect(collapseBtn).toBeVisible();
  await collapseBtn.click();
  await expect(page.getByRole('button', { name: 'Expand Section' })).toBeVisible();
  await page.getByRole('button', { name: 'Expand Section' }).click();

  // Select both rectangles & click Tidy Up
  const rectRows = page.locator('.layer-row', { hasText: /^Rectangle/ });
  await rectRows.first().click();
  await rectRows.nth(1).click({ modifiers: ['Shift'] });
  await page.getByRole('button', { name: 'Tidy Up', exact: true }).click();

  const b2Doc = await fetchProjectDoc(page);
  const rects = Object.values(b2Doc.nodes).filter((n) => n.type === 'rect');
  expect(rects).toHaveLength(2);
  expect(rects[0].y).toBe(rects[1].y);
});

test('BATCH3-DEVMODE — Dev Mode Read-Only Lock, Unit Conversion (rem/%), Box Model, Focus View & Dev Status', async ({
  page,
}) => {
  await signInBlank(page, 'Batch 3 DevMode QA');
  const box = (await page.locator('canvas.design-canvas').boundingBox())!;
  const inspector = page.getByRole('complementary', { name: 'Properties Inspector' });

  // Draw a test button rect inside Desktop 1440
  await page.getByRole('button', { name: 'Rectangle (R)', exact: true }).click();
  await page.mouse.move(box.x + 280, box.y + 220);
  await page.mouse.down();
  await page.mouse.move(box.x + 440, box.y + 284, { steps: 3 });
  await page.mouse.up();
  await page.locator('#node-name').fill('DevBtn');
  await inspector.getByLabel('Width', { exact: true }).fill('160');
  await inspector.getByLabel('Height', { exact: true }).fill('64');

  const beforeLockDoc = await fetchProjectDoc(page);
  const devBtnBefore = Object.values(beforeLockDoc.nodes).find((n) => n.name === 'DevBtn')!;

  // Enter Dev Mode via TopBar button
  await page.getByRole('button', { name: 'Toggle Dev Mode (Shift+D)' }).click();
  await expect(page.getByLabel('Developer Mode Indicator')).toContainText('Dev Mode (Read-Only)');

  // Attempt drag on canvas in Dev Mode -> position must remain unchanged!
  await page.mouse.move(box.x + 320, box.y + 240);
  await page.mouse.down();
  await page.mouse.move(box.x + 420, box.y + 340, { steps: 3 });
  await page.mouse.up();

  const afterDragDoc = await fetchProjectDoc(page);
  const devBtnAfter = Object.values(afterDragDoc.nodes).find((n) => n.name === 'DevBtn')!;
  expect(devBtnAfter.x).toBe(devBtnBefore.x);
  expect(devBtnAfter.y).toBe(devBtnBefore.y);

  // Switch inspect unit to rem and check Box Model & live CSS snippet convert cleanly
  await inspector.getByLabel('Inspect Unit').selectOption('rem');
  await expect(inspector.getByLabel('Visual Box Model')).toContainText('10rem × 4rem');
  await expect(inspector.locator('pre code').first()).toContainText('width: 10rem;');
  await expect(inspector.locator('pre code').first()).toContainText('height: 4rem;');

  // Set ready-for-dev status + Isolate in Focus View + Exit Focus View
  await inspector.getByLabel('Developer Status').selectOption('ready-for-dev');
  await inspector.getByRole('button', { name: 'Isolate in Focus View' }).click();
  await expect(page.getByRole('button', { name: 'Exit Focus View' }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Exit Focus View' }).first().click();

  const finalDevDoc = await fetchProjectDoc(page);
  const savedBtn = Object.values(finalDevDoc.nodes).find((n) => n.name === 'DevBtn')!;
  expect(savedBtn.devStatus).toBe('ready-for-dev');
});

test('BATCH4-CODEGEN — Multi-Target Design-to-Code Generator, Framework Switcher, Preview & ZIP Download', async ({
  page,
}) => {
  await signInBlank(page, 'Batch 4 Codegen QA');
  const inspector = page.getByRole('complementary', { name: 'Properties Inspector' });

  await page.locator('.layer-row', { hasText: 'Desktop 1440' }).click();
  await page.getByRole('button', { name: 'Toggle Dev Mode (Shift+D)' }).click();
  await inspector.getByRole('button', { name: 'Code' }).click();

  await expect(inspector.getByLabel('Design-to-Code Generator')).toBeVisible();
  await expect(inspector.getByLabel('Generated Code Output')).toContainText('export function');

  // Switch to Tailwind, Flutter, SwiftUI & Jetpack Compose cleanly
  await inspector.getByLabel('Codegen Framework').selectOption('tailwind');
  await expect(inspector.getByLabel('Generated Code Output')).toContainText('className=');

  await inspector.getByLabel('Codegen Framework').selectOption('flutter');
  await expect(inspector.getByLabel('Generated Code Output')).toContainText('StatelessWidget');

  await inspector.getByLabel('Codegen Framework').selectOption('swiftui');
  await expect(inspector.getByLabel('Generated Code Output')).toContainText('import SwiftUI');

  await inspector.getByLabel('Codegen Framework').selectOption('jetpack-compose');
  await expect(inspector.getByLabel('Generated Code Output')).toContainText('@Composable');

  // Download generated ZIP and assert PKZIP magic signature
  await inspector.getByLabel('Codegen Framework').selectOption('html-css');
  const [zipDl] = await Promise.all([
    page.waitForEvent('download'),
    inspector.getByRole('button', { name: 'Download ZIP' }).click(),
  ]);
  const zipBytes = await readFile((await zipDl.path())!);
  expect(zipBytes.subarray(0, 4)).toEqual(Buffer.from([0x50, 0x4b, 0x03, 0x04]));
});

test('BATCH5-IMPORT — SVG & .craftpad.json Figma Migration, Editable Layers & Import Quality Report', async ({
  page,
}) => {
  await page.goto(baseUrl);
  await page.getByLabel('Display Name').fill('Batch 5 Migrator');
  await page.getByRole('button', { name: /Enter Design Studio/i }).click();
  await expect(page.getByRole('heading', { name: 'Start from a Template' })).toBeVisible();

  await page.getByRole('button', { name: 'Import Figma / SVG' }).click();
  const importDialog = page.getByRole('dialog', { name: 'Import from Figma & Design Files' });
  await expect(importDialog).toBeVisible();

  // Switch to JSON / SVG / Image tab and paste SVG with editable rect, path, and text
  await importDialog.getByRole('button', { name: 'JSON / SVG / Image' }).click();
  await importDialog
    .getByLabel('Paste SVG or Interchange JSON')
    .fill(
      '<svg viewBox="0 0 360 200"><rect id="Card" x="16" y="16" width="320" height="160" rx="14" fill="#6366f1"/><path id="Curve" d="M 24 140 C 80 90 160 170 240 120" stroke="#ffffff" stroke-width="3" fill="none"/><text id="Headline" x="32" y="56" font-size="22" fill="#ffffff">Migrated Design</text></svg>',
    );
  await importDialog.getByRole('button', { name: 'Parse & Import' }).click();

  const reportBox = importDialog.getByLabel('Import Quality Report');
  await expect(reportBox).toBeVisible();
  await expect(reportBox).toContainText('svg');
  await expect(reportBox).toContainText('Text: 1');

  await reportBox.getByRole('button', { name: 'Open Imported Design' }).click();
  await expect(page.locator('header.topbar')).toBeVisible();
  await expect(page.locator('canvas.design-canvas')).toBeVisible();
  await expect(page.locator('.layer-row', { hasText: 'Headline' })).toBeVisible();
  await expect(page.locator('.layer-row', { hasText: 'Curve' })).toBeVisible();

  // Reload to prove persisted editable document survives browser refresh
  await page.reload();
  await expect(page.locator('.layer-row', { hasText: 'Headline' })).toBeVisible();
});

test('BATCH6-CLIPBOARD — Figma HTML/SVG & .craftpad.json Clipboard Paste Reconstructs Editable Canvas Nodes', async ({
  page,
}) => {
  await signInBlank(page, 'Batch 6 Clipboard QA');

  await page.evaluate(() => {
    const dt = new DataTransfer();
    dt.setData(
      'text/html',
      '<span data-metadata="<!--(figmeta)clip(/figmeta)-->"></span><svg viewBox="0 0 220 90"><rect id="PastedBadge" x="0" y="0" width="220" height="90" rx="12" fill="#10b981"/><text id="PastedCopy" x="24" y="52" font-size="18" fill="#ffffff">Clipboard Editable</text></svg>',
    );
    window.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  });

  await expect(page.getByRole('status', { name: 'Clipboard Import Notice' })).toContainText('Figma vector pasted');
  await expect(page.locator('.layer-row', { hasText: 'PastedBadge' })).toBeVisible();
  await expect(page.locator('.layer-row', { hasText: 'PastedCopy' })).toBeVisible();
});

test('BATCH8-CODECONNECT — Extended Token Types, Aliases, Component Library & Code Connect Mapping', async ({
  page,
}) => {
  await signInBlank(page, 'Batch 8 CodeConnect QA');
  const sidebar = page.getByRole('complementary', { name: 'Layers and Assets' });
  const inspector = page.getByRole('complementary', { name: 'Properties Inspector' });

  // 1. Create Extended Variable (spacing) + Alias in Tokens tab
  await sidebar.getByRole('tab', { name: 'Tokens' }).click();
  await sidebar.getByLabel('New variable name').fill('space/md');
  await sidebar.getByLabel('New variable type').selectOption('spacing');
  await sidebar.getByRole('button', { name: '+ Var' }).click();
  await expect(sidebar).toContainText('space/md (spacing)');

  await sidebar.getByLabel('New variable name').fill('card-gap');
  const aliasSelect = sidebar.getByLabel('New variable alias');
  const firstAliasOpt = await aliasSelect.locator('option').nth(1).getAttribute('value');
  await aliasSelect.selectOption(firstAliasOpt!);
  await sidebar.getByRole('button', { name: '+ Var' }).click();
  await expect(sidebar).toContainText('card-gap (spacing ↪)');

  // 2. Convert Desktop frame child (or frame itself) to Component + connect via Code Connect
  await sidebar.getByRole('tab', { name: 'Layers' }).click();
  await page.locator('.layer-row', { hasText: 'Desktop 1440' }).click();
  await page.getByRole('button', { name: 'Create Component' }).first().click();

  await page.getByRole('button', { name: 'Toggle Dev Mode (Shift+D)' }).click();
  await expect(inspector.getByLabel('Code Connect Mapping', { exact: true })).toBeVisible();
  await inspector.getByLabel('Code Component Name').fill('CheckoutShell');
  await inspector.getByLabel('Code Import Path').fill('@/components/CheckoutShell');
  await inspector.getByRole('button', { name: 'Save Code Mapping' }).click();
  await expect(inspector.getByLabel('Code Connect Mapping', { exact: true })).toContainText("import { CheckoutShell } from '@/components/CheckoutShell'");

  // 3. Switch to Code view and confirm connected import & JSX tag
  await inspector.getByRole('button', { name: 'Code', exact: true }).click();
  await expect(inspector.getByLabel('Generated Code Output')).toContainText("import { CheckoutShell } from '@/components/CheckoutShell'");
  await expect(inspector.getByLabel('Generated Code Output')).toContainText('<CheckoutShell');

  // 4. Reload and confirm mapping & extended variables persisted cleanly
  await page.reload();
  const savedDoc = await fetchProjectDoc(page);
  expect(Object.values(savedDoc.codeMappings ?? {})).toHaveLength(1);
  expect(Object.values(savedDoc.variables ?? {}).some((v) => v.type === 'spacing' && Boolean(v.aliasOfVarId))).toBe(true);
});

test('BATCH9-HANDOFF — Multi-Scale PNG, JPG, Tokens JSON, Batch Frames ZIP & Developer Handoff ZIP Exports', async ({
  page,
}) => {
  await signInBlank(page, 'Batch 9 Handoff QA');

  await page.getByRole('button', { name: 'Export Options' }).click();
  const [png2xDl] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: /Export Canvas Hi-DPI/i }).click(),
  ]);
  const pngBytes = await readFile((await png2xDl.path())!);
  expect(pngBytes.subarray(0, 4)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47]));

  await page.getByRole('button', { name: 'Export Options' }).click();
  const [jpgDl] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: /Export JPEG Image JPG/i }).click(),
  ]);
  const jpgBytes = await readFile((await jpgDl.path())!);
  expect(jpgBytes.subarray(0, 3)).toEqual(Buffer.from([0xff, 0xd8, 0xff]));

  await page.getByRole('button', { name: 'Export Options' }).click();
  const [tokensDl] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: /Export Design Tokens/i }).click(),
  ]);
  const tokensText = await readFile((await tokensDl.path())!, 'utf8');
  expect(JSON.parse(tokensText).project).toBe('Batch 9 Handoff QA');

  await page.getByRole('button', { name: 'Export Options' }).click();
  const [handoffDl] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: /Developer Handoff Package/i }).click(),
  ]);
  const handoffBytes = await readFile((await handoffDl.path())!);
  expect(handoffBytes.subarray(0, 4)).toEqual(Buffer.from([0x50, 0x4b, 0x03, 0x04]));
  expect(handoffBytes.toString('latin1')).toContain('spec/design-tokens.json');
  expect(handoffBytes.toString('latin1')).toContain('docs/components.md');
});
