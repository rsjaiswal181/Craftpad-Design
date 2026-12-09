export interface PluginPaintLike {
  type: string;
  visible?: boolean;
  opacity?: number;
  color?: { r: number; g: number; b: number };
  gradientStops?: Array<{ color: { r: number; g: number; b: number; a: number }; position: number }>;
  imageHash?: string | null;
}

export interface PluginEffectLike {
  type: string;
  visible?: boolean;
  color?: { r: number; g: number; b: number; a: number };
  offset?: { x: number; y: number };
  radius?: number;
}

export interface PluginNodeLike {
  id: string;
  name: string;
  type: string;
  visible?: boolean;
  locked?: boolean;
  opacity?: number;
  rotation?: number;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  absoluteBoundingBox?: { x: number; y: number; width: number; height: number } | null;
  clipsContent?: boolean;
  cornerRadius?: number | symbol;
  fills?: PluginPaintLike[] | symbol;
  strokes?: PluginPaintLike[];
  strokeWeight?: number | symbol;
  dashPattern?: number[];
  effects?: PluginEffectLike[];
  children?: readonly PluginNodeLike[];
  characters?: string;
  fontSize?: number | symbol;
  fontName?: { family: string; style: string } | symbol;
  lineHeight?: { value?: number; unit?: string } | symbol;
  letterSpacing?: { value?: number; unit?: string } | symbol;
  textAlignHorizontal?: string;
  layoutMode?: 'NONE' | 'HORIZONTAL' | 'VERTICAL';
  layoutWrap?: 'NO_WRAP' | 'WRAP';
  layoutPositioning?: 'AUTO' | 'ABSOLUTE';
  itemSpacing?: number;
  paddingTop?: number;
  paddingRight?: number;
  paddingBottom?: number;
  paddingLeft?: number;
  primaryAxisAlignItems?: string;
  counterAxisAlignItems?: string;
  layoutSizingHorizontal?: 'FIXED' | 'HUG' | 'FILL';
  layoutSizingVertical?: 'FIXED' | 'HUG' | 'FILL';
  constraints?: { horizontal?: string; vertical?: string };
  mainComponent?: { id: string } | null;
  fillPaths?: Array<{ data: string }>;
  exportAsync?: (settings: { format: 'PNG' | 'SVG'; constraint?: { type: 'SCALE'; value: number } }) => Promise<Uint8Array>;
}

export interface PluginPageLike {
  id: string;
  name: string;
  children: readonly PluginNodeLike[];
  selection: readonly PluginNodeLike[];
}

export interface CraftpadInterchangeWarning {
  code: string;
  nodeId: string;
  nodeName: string;
  message: string;
}

export interface CraftpadInterchangeBundle {
  format: 'craftpad-interchange';
  version: '1.2';
  exportedAt: string;
  source: 'figma-plugin';
  figmaFile: {
    name: string;
    document: {
      id: string;
      type: 'DOCUMENT';
      children: Array<Record<string, unknown>>;
    };
  };
  imageAssets: Record<string, string>;
  stats: {
    nodesExported: number;
    imagesExported: number;
    warningsCount: number;
  };
  warnings: CraftpadInterchangeWarning[];
}
