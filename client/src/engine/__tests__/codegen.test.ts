import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import {
  buildZipArchive,
  CODEGEN_TARGETS,
  createEmptyDocument,
  createStarterTemplates,
  generateDesignCode,
} from '@craftpad/shared';

describe('craftPadDesign Multi-Target Design-to-Code Engine', () => {
  it('generates valid, compilable, token-aware multi-file output across all 15 web & mobile targets', () => {
    const dsTemplate = createStarterTemplates().find((t) => t.templateId === 'design-system-starter')!;
    const doc = dsTemplate.create('proj_codegen_test');
    const frameId = doc.pages[0].rootIds[0];

    for (const { id: target } of CODEGEN_TARGETS) {
      const res = generateDesignCode(doc, {
        target,
        scope: 'frame',
        selectedIds: [frameId],
        useTokens: true,
      });

      expect(res.files.length).toBeGreaterThanOrEqual(1);
      const joined = res.files.map((f) => f.content).join('\n');
      expect(joined.length).toBeGreaterThan(80);

      if (target === 'react-ts' || target === 'nextjs' || target === 'react-native-ts' || target === 'tailwind') {
        for (const f of res.files.filter((x) => x.path.endsWith('.tsx') || x.path.endsWith('.ts'))) {
          const out = ts.transpileModule(f.content, {
            reportDiagnostics: true,
            compilerOptions: {
              jsx: ts.JsxEmit.ReactJSX,
              target: ts.ScriptTarget.ES2022,
              module: ts.ModuleKind.ESNext,
            },
          });
          expect(out.diagnostics ?? []).toEqual([]);
        }
      }

      if (target === 'html-css') {
        expect(joined).toContain('<!DOCTYPE html>');
        expect(joined).toContain('display: flex');
        expect(joined).toContain('--surface-canvas');
        expect(res.previewHtml).toContain('<html');
      } else if (target === 'javascript') {
        expect(joined).toContain('export function renderDesign');
      } else if (target === 'vue' || target === 'nuxt') {
        expect(joined).toContain('<template>');
        expect(joined).toContain('<script setup');
      } else if (target === 'angular') {
        expect(joined).toContain('@Component');
        expect(joined).toContain('standalone: true');
      } else if (target === 'svelte') {
        expect(joined).toContain('<script lang="ts">');
        expect(joined).toContain('<style>');
      } else if (target === 'tailwind') {
        expect(joined).toContain('flex');
        expect(joined).toContain('rounded-');
      } else if (target === 'react-native' || target === 'react-native-ts') {
        expect(joined).toContain('StyleSheet.create');
        expect(joined).toContain('SafeAreaView');
      } else if (target === 'flutter') {
        expect(joined).toContain('extends StatelessWidget');
        expect(joined).toContain('BoxDecoration');
      } else if (target === 'swiftui') {
        expect(joined).toContain('import SwiftUI');
        expect(joined).toContain('VStack');
      } else if (target === 'jetpack-compose') {
        expect(joined).toContain('@Composable');
        expect(joined).toContain('Modifier.size');
      }
    }

    // Also verifies extracted reusable component files exist in React+TS output
    const reactRes = generateDesignCode(doc, {
      target: 'react-ts',
      scope: 'frame',
      selectedIds: [frameId],
      useTokens: true,
    });
    expect(reactRes.files.some((f) => f.path.startsWith('components/'))).toBe(true);
  });

  it('packages generated files into a valid PKZIP binary archive', () => {
    const zip = buildZipArchive([
      { path: 'index.html', data: '<h1>Hello</h1>' },
      { path: 'styles.css', data: 'h1 { color: #6366f1; }' },
    ]);
    expect(zip.subarray(0, 4)).toEqual(new Uint8Array([0x50, 0x4b, 0x03, 0x04]));
    expect(zip.length).toBeGreaterThan(90);
  });

  it('preserves border-box frame sizing, translucent fill opacity, and borderless CTA button styles', () => {
    const landing = createStarterTemplates().find((t) => t.templateId === 'saas-landing')!;
    const doc = landing.create('proj_fidelity_test');
    const heroId = doc.pages[0].rootIds[0];
    const htmlRes = generateDesignCode(doc, {
      target: 'html-css',
      scope: 'frame',
      selectedIds: [heroId],
      useTokens: true,
    });
    const css = htmlRes.files.find((f) => f.path === 'styles.css')?.content ?? '';
    expect(css).toContain('box-sizing: border-box;');
    expect(css).toContain('rgba(79, 70, 229, 0.28)');
    expect(css).toContain('border: none;');
    expect(css).toContain('color: #ffffff;');
  });

  it('generates real inline <svg> markup for path, polygon, star and line elements across HTML & React', () => {
    const doc = createEmptyDocument('proj_svg_codegen', 'Vector Codegen Test');
    const frameId = 'vec_frame';
    doc.pages[0].rootIds = [frameId];
    doc.nodes[frameId] = {
      id: frameId,
      name: 'Vector Frame',
      type: 'frame',
      parentId: null,
      children: ['n_path', 'n_poly', 'n_star', 'n_line'],
      x: 0,
      y: 0,
      width: 400,
      height: 300,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      fills: [{ type: 'solid', color: '#ffffff', opacity: 1, visible: true }],
      strokes: [],
      effects: [],
    };
    doc.nodes['n_path'] = {
      id: 'n_path',
      name: 'Bezier Curve',
      type: 'path',
      parentId: frameId,
      children: [],
      x: 20,
      y: 20,
      width: 100,
      height: 60,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      closed: false,
      points: [
        { x: 0, y: 60, cp2x: 35, cp2y: 0 },
        { x: 100, y: 10, cp1x: 65, cp1y: 10 },
      ],
      fills: [],
      strokes: [{ color: '#4f46e5', width: 3, opacity: 1, visible: true }],
      effects: [],
    };
    doc.nodes['n_poly'] = {
      id: 'n_poly',
      name: 'Hexagon Badge',
      type: 'polygon',
      parentId: frameId,
      children: [],
      x: 150,
      y: 20,
      width: 80,
      height: 80,
      sides: 6,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      fills: [{ type: 'solid', color: '#10b981', opacity: 1, visible: true }],
      strokes: [],
      effects: [],
    };
    doc.nodes['n_star'] = {
      id: 'n_star',
      name: 'Rating Star',
      type: 'star',
      parentId: frameId,
      children: [],
      x: 260,
      y: 20,
      width: 64,
      height: 64,
      sides: 5,
      innerRadiusRatio: 0.45,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      fills: [{ type: 'solid', color: '#f59e0b', opacity: 1, visible: true }],
      strokes: [{ color: '#b45309', width: 2, opacity: 1, visible: true }],
      effects: [],
    };
    doc.nodes['n_line'] = {
      id: 'n_line',
      name: 'Divider Line',
      type: 'line',
      parentId: frameId,
      children: [],
      x: 20,
      y: 200,
      width: 360,
      height: 0,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      fills: [],
      strokes: [{ color: '#64748b', width: 2, opacity: 1, visible: true }],
      effects: [],
    };

    const htmlRes = generateDesignCode(doc, { target: 'html-css', scope: 'frame', selectedIds: [frameId] });
    const html = htmlRes.files.find((f) => f.path === 'index.html')?.content ?? '';
    const css = htmlRes.files.find((f) => f.path === 'styles.css')?.content ?? '';

    expect(html).toContain('<svg xmlns="http://www.w3.org/2000/svg" class="bezier-curve" viewBox="0 0 100 60"');
    expect(html).toContain('<path d="M 0 60 C 35 0 65 10 100 10"');
    expect(html).toContain('<svg xmlns="http://www.w3.org/2000/svg" class="hexagon-badge" viewBox="0 0 80 80"');
    expect(html).toContain('<polygon points=');
    expect(html).toContain('<svg xmlns="http://www.w3.org/2000/svg" class="rating-star" viewBox="0 0 64 64"');
    expect(html).toContain('<svg xmlns="http://www.w3.org/2000/svg" class="divider-line" viewBox="0 0 360 1"');
    expect(html).toContain('<line x1="0" y1="0" x2="360" y2="0" stroke="#64748b" stroke-width="2"');

    // Ensure CSS for inline vectors avoids rectangular background/border boxes
    expect(css).toContain('.rating-star {\n  box-sizing: border-box;');
    expect(css).not.toMatch(/\.rating-star\s*\{[^}]*background:/);
    expect(css).not.toMatch(/\.rating-star\s*\{[^}]*border:/);
    expect(css).toContain('overflow: visible;');

    const reactRes = generateDesignCode(doc, { target: 'react-ts', scope: 'frame', selectedIds: [frameId] });
    const tsx = reactRes.files.find((f) => f.path.endsWith('.tsx'))?.content ?? '';
    expect(tsx).toContain('className="bezier-curve"');
    expect(tsx).toContain('strokeWidth="3"');
    expect(tsx).toContain('strokeLinecap="round"');
    expect(tsx).not.toContain('stroke-width=');
  });
});
