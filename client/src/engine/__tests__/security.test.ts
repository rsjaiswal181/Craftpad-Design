import { describe, expect, it } from 'vitest';
import {
  createEmptyDocument,
  isSafeIdentifier,
  sanitizeColor,
  stripUnsafeKeys,
  validateDesignDocument,
  validateDesignOperation,
} from '@craftpad/shared';
import { exportPageToSvg } from '../export.js';

describe('craftPadDesign client & shared security validation', () => {
  it('sanitizes CSS colors and strips prototype pollution keys', () => {
    expect(sanitizeColor('#ff00aa')).toBe('#ff00aa');
    expect(sanitizeColor('rgba(15, 23, 42, 0.5)')).toBe('rgba(15, 23, 42, 0.5)');
    expect(sanitizeColor('url(javascript:alert(1))', '#000000')).toBe('#000000');
    expect(sanitizeColor('red; background: url(https://evil.com)', '#111111')).toBe('#111111');

    const raw = JSON.parse('{"__proto__":{"polluted":true},"safe":123,"nested":{"constructor":"bad"}}');
    const cleaned = stripUnsafeKeys(raw) as Record<string, unknown>;
    expect(Object.prototype.hasOwnProperty.call(cleaned, '__proto__')).toBe(false);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect((cleaned.nested as Record<string, unknown>).constructor).toBe(Object);
  });

  it('rejects malformed documents/operations and escapes XML in SVG exports', () => {
    expect(isSafeIdentifier('../secret')).toBe(false);
    expect(isSafeIdentifier('node_123-abc')).toBe(true);
    expect(validateDesignDocument({ pages: [] }).ok).toBe(false);
    expect(validateDesignOperation({ type: 'update_node', nodeId: '../bad', patch: {} }).ok).toBe(
      false,
    );

    const doc = createEmptyDocument('doc_xss', '<script>alert(1)</script>');
    doc.nodes['text_welcome'].characters = '<script>alert("xss")</script>';
    const svg = exportPageToSvg(doc, doc.activePageId);
    expect(svg).not.toContain('<script>');
    expect(svg).toContain('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
  });
});
