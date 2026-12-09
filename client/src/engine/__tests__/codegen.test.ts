import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import {
  buildZipArchive,
  CODEGEN_TARGETS,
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
});
