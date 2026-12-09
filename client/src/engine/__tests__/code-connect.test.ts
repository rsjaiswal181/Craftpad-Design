import { describe, expect, it } from 'vitest';
import {
  applyOperation,
  createEmptyDocument,
  generateDesignCode,
  resolveVariableValue,
  validateDesignDocument,
} from '@craftpad/shared';

describe('Extended Design Tokens, Aliases & Code Connect Mapping', () => {
  it('resolves multi-hop variable aliases and prevents reference cycles', () => {
    let doc = createEmptyDocument('proj_tokens', 'Token Aliases');
    doc = applyOperation(doc, {
      type: 'upsert_variable_collection',
      collection: {
        id: 'col_sys',
        name: 'System',
        modes: [
          { id: 'm_light', name: 'Light' },
          { id: 'm_dark', name: 'Dark' },
        ],
        activeModeId: 'm_light',
      },
    });
    doc = applyOperation(doc, {
      type: 'upsert_variable',
      variable: {
        id: 'var_space_base',
        collectionId: 'col_sys',
        name: 'space/md',
        type: 'spacing',
        valuesByMode: { m_light: 16, m_dark: 20 },
      },
    });
    doc = applyOperation(doc, {
      type: 'upsert_variable',
      variable: {
        id: 'var_space_card',
        collectionId: 'col_sys',
        name: 'card/padding',
        type: 'spacing',
        valuesByMode: { m_light: 12, m_dark: 12 },
        aliasOfVarId: 'var_space_base',
      },
    });

    expect(resolveVariableValue(doc, 'var_space_card')).toBe(16);
    doc = applyOperation(doc, {
      type: 'set_collection_mode',
      collectionId: 'col_sys',
      modeId: 'm_dark',
    });
    expect(resolveVariableValue(doc, 'var_space_card')).toBe(20);

    // Deliberate cycle: varA <-> varB must terminate without hanging and fall back cleanly
    doc.variables!['var_space_base']!.aliasOfVarId = 'var_space_card';
    expect(resolveVariableValue(doc, 'var_space_card')).toBe(20);
  });

  it('connects components to repository imports in React/Next/RN and falls back safely on mismatch', () => {
    let doc = createEmptyDocument('proj_cc', 'Checkout App');
    const pageId = doc.activePageId;
    doc = applyOperation(doc, {
      type: 'add_node',
      pageId,
      node: {
        id: 'btn_master',
        type: 'frame',
        name: 'Primary Button',
        parentId: null,
        x: 40,
        y: 40,
        width: 180,
        height: 44,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        fills: [{ type: 'solid', color: '#4f46e5', opacity: 1, visible: true }],
        strokes: [],
        effects: [],
        children: [],
      },
    });
    doc = applyOperation(doc, {
      type: 'create_component',
      pageId,
      nodeId: 'btn_master',
      component: {
        id: 'comp_btn',
        name: 'Button',
        masterNodeId: 'btn_master',
        pageId,
        publishedToLibrary: true,
        variantProperties: { variant: 'Primary', size: 'Large' },
        props: [{ id: 'p_disabled', name: 'disabled', type: 'boolean', defaultValue: false }],
      },
    });
    doc = applyOperation(doc, {
      type: 'upsert_code_mapping',
      mapping: {
        id: 'cc_btn_react',
        componentId: 'comp_btn',
        codeName: 'PrimaryButton',
        importPath: '@/components/ui/PrimaryButton',
        framework: 'react-ts',
        propMap: { variant: 'variant', size: 'size', disabled: 'disabled' },
        variantMap: { variant: { Primary: 'primary' }, size: { Large: 'lg' } },
      },
    });

    const validation = validateDesignDocument(doc);
    expect(validation.ok).toBe(true);
    if (!validation.ok) throw new Error('Expected valid document');
    expect(validation.document.components['comp_btn']?.publishedToLibrary).toBe(true);

    const reactOut = generateDesignCode(doc, {
      target: 'react-ts',
      scope: 'page',
      useProjectMappings: true,
    });
    const tsx = reactOut.files[0]!.content;
    expect(tsx).toContain("import { PrimaryButton } from '@/components/ui/PrimaryButton';");
    expect(tsx).toContain('<PrimaryButton variant="primary" size="lg" />');

    // Framework mismatch (Flutter target vs react-ts mapping) falls back with warning
    const rnMismatch = generateDesignCode(doc, {
      target: 'react-native-ts',
      scope: 'page',
      useProjectMappings: true,
    });
    expect(rnMismatch.warnings.some((w) => w.includes('not compatible'))).toBe(true);
    expect(rnMismatch.files[0]!.content).not.toContain('@/components/ui/PrimaryButton');
  });
});
