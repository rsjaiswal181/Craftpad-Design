import type { DesignDocument } from '../types.js';
import {
  resolveRootIdsForScope,
  type CodegenOptions,
  type CodegenResult,
} from './ir.js';
import { generateMobileCode } from './mobileAdapters.js';
import { generateWebCode } from './webAdapters.js';

export * from './ir.js';

const MOBILE_TARGETS = new Set([
  'react-native',
  'react-native-ts',
  'flutter',
  'swiftui',
  'jetpack-compose',
]);

export function generateDesignCode(doc: DesignDocument, opts: CodegenOptions): CodegenResult {
  const scope = opts.scope ?? 'selection';
  const rootIds = resolveRootIdsForScope(doc, scope, opts.selectedIds, opts.pageId);
  if (MOBILE_TARGETS.has(opts.target)) {
    const mobile = generateMobileCode(doc, rootIds, opts);
    return {
      target: opts.target,
      scope,
      files: mobile.files,
      warnings: mobile.warnings,
    };
  }
  const web = generateWebCode(doc, rootIds, opts);
  return {
    target: opts.target,
    scope,
    files: web.files,
    previewHtml: web.previewHtml,
    warnings: web.warnings,
  };
}
