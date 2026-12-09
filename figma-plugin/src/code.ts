import { extractFigmaNodesToInterchange } from './extractor';
import type { PluginPageLike } from './types';

declare const figma: {
  root: { name: string };
  currentPage: PluginPageLike;
  showUI: (html: string, options: { width: number; height: number; title?: string }) => void;
  ui: {
    postMessage: (msg: unknown) => void;
    onmessage?: (msg: { type: string; scope?: 'selection' | 'page'; includeImages?: boolean }) => void;
  };
  closePlugin: () => void;
};
declare const __html__: string;

figma.showUI(__html__, { width: 420, height: 520, title: 'craftPadDesign Bridge' });

figma.ui.onmessage = async (msg) => {
  if (msg.type === 'close') {
    figma.closePlugin();
    return;
  }
  if (msg.type === 'export') {
    const scope = msg.scope === 'page' ? 'page' : 'selection';
    const bundle = await extractFigmaNodesToInterchange({
      fileName: figma.root.name,
      page: figma.currentPage,
      scope,
      includeImages: msg.includeImages !== false,
    });
    figma.ui.postMessage({
      type: 'exported',
      bundle,
    });
  }
};
