import { describe, expect, it } from 'vitest';
import { applyOperation, createEmptyDocument } from '@craftpad/shared';
import {
  buildAnnotationsMd,
  buildBatchFramesZip,
  buildComponentsDocsMd,
  buildDeveloperHandoffZip,
  buildTokensJson,
} from '../handoffPackage.js';

describe('Developer Handoff Package & Multi-Format Exports', () => {
  it('builds structured tokens JSON, component docs, annotations, batch frames ZIP, and complete handoff ZIP', () => {
    let doc = createEmptyDocument('proj_handoff', 'Checkout Platform');
    const pageId = doc.activePageId;
    const frameId = doc.pages[0]!.rootIds[0]!;
    doc = applyOperation(doc, {
      type: 'update_node',
      nodeId: frameId,
      patch: { devStatus: 'ready-for-dev', devNote: 'Use fluid padding on mobile breakpoint.' },
    });
    doc = applyOperation(doc, {
      type: 'upsert_variable_collection',
      collection: {
        id: 'col_main',
        name: 'Core',
        modes: [{ id: 'm_light', name: 'Light' }],
        activeModeId: 'm_light',
      },
    });
    doc = applyOperation(doc, {
      type: 'upsert_variable',
      variable: {
        id: 'var_sp',
        collectionId: 'col_main',
        name: 'space/lg',
        type: 'spacing',
        valuesByMode: { m_light: 24 },
      },
    });
    doc = applyOperation(doc, {
      type: 'create_component',
      pageId,
      nodeId: frameId,
      component: {
        id: 'comp_checkout',
        name: 'CheckoutShell',
        masterNodeId: frameId,
        pageId,
        publishedToLibrary: true,
      },
    });
    doc = applyOperation(doc, {
      type: 'upsert_code_mapping',
      mapping: {
        id: 'cc_1',
        componentId: 'comp_checkout',
        codeName: 'CheckoutShell',
        importPath: '@/components/CheckoutShell',
        framework: 'react-ts',
        propMap: {},
        variantMap: {},
      },
    });

    const tokens = JSON.parse(buildTokensJson(doc)) as {
      project: string;
      variables: Array<{ name: string; resolvedValue: unknown }>;
    };
    expect(tokens.project).toBe('Checkout Platform');
    expect(tokens.variables[0]).toMatchObject({ name: 'space/lg', resolvedValue: 24 });

    const compMd = buildComponentsDocsMd(doc);
    expect(compMd).toContain('CheckoutShell');
    expect(compMd).toContain("import { CheckoutShell } from '@/components/CheckoutShell'");

    const annMd = buildAnnotationsMd(doc);
    expect(annMd).toContain('ready-for-dev');
    expect(annMd).toContain('Use fluid padding');

    const batchZip = buildBatchFramesZip(doc);
    expect(Array.from(batchZip.subarray(0, 4))).toEqual([0x50, 0x4b, 0x03, 0x04]);

    const handoffZip = buildDeveloperHandoffZip(doc, 'react-ts');
    expect(Array.from(handoffZip.subarray(0, 4))).toEqual([0x50, 0x4b, 0x03, 0x04]);
    const zipText = new TextDecoder('latin1').decode(handoffZip);
    expect(zipText).toContain('README.md');
    expect(zipText).toContain('spec/design-spec.json');
    expect(zipText).toContain('spec/design-tokens.json');
    expect(zipText).toContain('docs/components.md');
    expect(zipText).toContain('docs/annotations.md');
  });
});
