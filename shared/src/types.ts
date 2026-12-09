export type NodeType =
  | 'frame'
  | 'section'
  | 'rect'
  | 'ellipse'
  | 'line'
  | 'arrow'
  | 'polygon'
  | 'star'
  | 'image'
  | 'text'
  | 'path'
  | 'group'
  | 'component'
  | 'instance';

export type LayoutMode = 'none' | 'horizontal' | 'vertical' | 'grid';
export type AxisAlign = 'start' | 'center' | 'end' | 'space-between';
export type SizingMode = 'fixed' | 'hug' | 'fill';
export type ConstraintAxis = 'min' | 'max' | 'center' | 'stretch' | 'scale';

export interface NodeConstraints {
  horizontal: ConstraintAxis;
  vertical: ConstraintAxis;
}

export interface SolidPaint {
  type: 'solid';
  color: string;
  opacity: number;
  visible: boolean;
}

export interface LinearGradientPaint {
  type: 'linear-gradient';
  startColor: string;
  endColor: string;
  angle: number;
  opacity: number;
  visible: boolean;
}

export type Paint = SolidPaint | LinearGradientPaint;

export interface Stroke {
  color: string;
  width: number;
  opacity: number;
  visible: boolean;
  dash?: number[];
}

export interface ShadowEffect {
  type: 'drop-shadow';
  color: string;
  offsetX: number;
  offsetY: number;
  blur: number;
  visible: boolean;
}

export interface PathPoint {
  x: number;
  y: number;
  cp1x?: number;
  cp1y?: number;
  cp2x?: number;
  cp2y?: number;
}

export type StyleKind = 'color' | 'text' | 'effect' | 'grid';

export interface LayoutGrid {
  pattern: 'columns' | 'rows' | 'grid';
  count: number;
  gutter: number;
  margin: number;
  color: string;
  visible: boolean;
}

export interface DesignStyle {
  id: string;
  name: string;
  kind: StyleKind;
  paint?: Paint;
  text?: {
    fontFamily: string;
    fontSize: number;
    fontWeight: number;
    lineHeight: number;
    letterSpacing: number;
  };
  effects?: ShadowEffect[];
  grids?: LayoutGrid[];
}

export type VariableType =
  | 'color'
  | 'number'
  | 'string'
  | 'boolean'
  | 'spacing'
  | 'radius'
  | 'shadow'
  | 'typography';
export type VariableValue = string | number | boolean;

export interface VariableMode {
  id: string;
  name: string;
}

export interface VariableCollection {
  id: string;
  name: string;
  modes: VariableMode[];
  activeModeId: string;
}

export interface DesignVariable {
  id: string;
  collectionId: string;
  name: string;
  type: VariableType;
  valuesByMode: Record<string, VariableValue>;
  aliasOfVarId?: string;
}

export type CodeConnectFramework =
  | 'react'
  | 'react-ts'
  | 'nextjs'
  | 'react-native'
  | 'react-native-ts'
  | 'vue'
  | 'flutter'
  | 'swiftui'
  | 'html-css';

export interface CodeConnectMapping {
  id: string;
  componentId: string;
  codeName: string;
  importPath: string;
  framework: CodeConnectFramework;
  propMap: Record<string, string>;
  variantMap: Record<string, Record<string, string>>;
}

export interface ComponentPropDef {
  id: string;
  name: string;
  type: 'boolean' | 'text';
  defaultValue: boolean | string;
  targetNodeId?: string;
}

export interface VariableBindings {
  fillColor?: string;
  strokeColor?: string;
  characters?: string;
  visible?: string;
  cornerRadius?: string;
  opacity?: string;
}

export interface PrototypeInteraction {
  id: string;
  trigger: 'on-click' | 'on-hover' | 'on-drag' | 'on-key';
  keyTrigger?: string;
  action: 'navigate' | 'back' | 'overlay' | 'set-variable';
  targetFrameId: string | null;
  transition: 'instant' | 'dissolve' | 'slide-left' | 'smart-animate';
  durationMs?: number;
  easing?: 'ease-out' | 'ease-in-out' | 'linear' | 'spring';
  variableId?: string;
  variableValue?: VariableValue;
  conditionVarId?: string;
  conditionValue?: VariableValue;
}

export interface DesignNode {
  id: string;
  type: NodeType;
  name: string;
  parentId: string | null;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  opacity: number;
  visible: boolean;
  locked: boolean;
  fills: Paint[];
  strokes: Stroke[];
  effects: ShadowEffect[];
  cornerRadius?: number;
  clipsContent?: boolean;
  children?: string[];
  flipX?: boolean;
  flipY?: boolean;
  sides?: number;
  innerRadiusRatio?: number;
  imageUrl?: string;
  crop?: { x: number; y: number; width: number; height: number };
  // Auto-layout & responsive constraints
  layoutMode?: LayoutMode;
  layoutWrap?: 'nowrap' | 'wrap';
  gridColumns?: number;
  gridColumnGap?: number;
  layoutPositioning?: 'auto' | 'absolute';
  itemSpacing?: number;
  paddingTop?: number;
  paddingRight?: number;
  paddingBottom?: number;
  paddingLeft?: number;
  primaryAxisAlign?: AxisAlign;
  counterAxisAlign?: AxisAlign;
  sizingHorizontal?: SizingMode;
  sizingVertical?: SizingMode;
  minWidth?: number;
  maxWidth?: number;
  minHeight?: number;
  maxHeight?: number;
  constraints?: NodeConstraints;
  // Text properties
  characters?: string;
  fontSize?: number;
  fontWeight?: number;
  fontFamily?: string;
  textAlign?: 'left' | 'center' | 'right';
  lineHeight?: number;
  letterSpacing?: number;
  textDecoration?: 'none' | 'underline' | 'line-through';
  // Path properties
  points?: PathPoint[];
  contours?: PathPoint[][];
  fillRule?: 'nonzero' | 'evenodd';
  closed?: boolean;
  // Component / Instance properties
  componentId?: string;
  sourceNodeId?: string;
  overriddenFields?: string[];
  componentPropValues?: Record<string, boolean | string>;
  // Design system bindings & layout grids
  layoutGrids?: LayoutGrid[];
  fillStyleId?: string;
  textStyleId?: string;
  effectStyleId?: string;
  gridStyleId?: string;
  variableBindings?: VariableBindings;
  // Prototype interactions & scroll/flow metadata
  interactions?: PrototypeInteraction[];
  overflowScroll?: 'none' | 'vertical' | 'horizontal' | 'both';
  prototypeFlowName?: string;
  // Developer handoff metadata
  devStatus?:
    | 'none'
    | 'draft'
    | 'in-progress'
    | 'ready'
    | 'ready-for-dev'
    | 'in-development'
    | 'completed'
    | 'changes-requested';
  devNote?: string;
  sourceFigmaId?: string;
}

export interface DesignGuide {
  id: string;
  orientation: 'horizontal' | 'vertical';
  position: number;
}

export interface DesignPage {
  id: string;
  name: string;
  rootIds: string[];
  backgroundColor: string;
  guides?: DesignGuide[];
}

export interface ComponentDef {
  id: string;
  name: string;
  description?: string;
  masterNodeId: string;
  pageId: string;
  variantGroup?: string;
  variantProperties?: Record<string, string>;
  props?: ComponentPropDef[];
  publishedToLibrary?: boolean;
}

export interface DesignComment {
  id: string;
  pageId: string;
  x: number;
  y: number;
  author: string;
  color: string;
  text: string;
  createdAt: string;
  resolved: boolean;
}

export interface ImportWarning {
  code: string;
  severity: 'info' | 'warning' | 'error';
  message: string;
  nodeId?: string;
  nodeName?: string;
}

export interface FailedAssetItem {
  assetId: string;
  nodeId: string;
  nodeName: string;
  reason: string;
}

export interface ImportQualityReport {
  source: 'figma-api' | 'figma-plugin' | 'craftpad-json' | 'svg' | 'image' | 'pdf' | 'clipboard';
  sourceName: string;
  importedAt: string;
  pages: number;
  frames: number;
  layers: number;
  components: number;
  textElements: number;
  images: number;
  preservedProperties: number;
  unsupportedProperties: number;
  warnings: ImportWarning[];
  failedAssets: FailedAssetItem[];
}

export interface DesignDocument {
  id: string;
  name: string;
  version: number;
  updatedAt: string;
  activePageId: string;
  pages: DesignPage[];
  nodes: Record<string, DesignNode>;
  components: Record<string, ComponentDef>;
  comments: DesignComment[];
  styles?: Record<string, DesignStyle>;
  variableCollections?: Record<string, VariableCollection>;
  variables?: Record<string, DesignVariable>;
  codeMappings?: Record<string, CodeConnectMapping>;
  importReport?: ImportQualityReport;
}

export interface ProjectSummary {
  id: string;
  name: string;
  updatedAt: string;
  pageCount: number;
  nodeCount: number;
  template?: string;
}

export interface CollaboratorPresence {
  clientId: string;
  name: string;
  color: string;
  pageId: string;
  cursor: { x: number; y: number } | null;
  selection: string[];
  lastSeen: number;
}

export type DesignOperation =
  | {
      type: 'add_node';
      pageId: string;
      node: DesignNode;
      index?: number;
    }
  | {
      type: 'add_subtree';
      pageId: string;
      rootId: string;
      parentId: string | null;
      nodes: DesignNode[];
      index?: number;
    }
  | {
      type: 'update_node';
      nodeId: string;
      patch: Partial<DesignNode>;
    }
  | {
      type: 'batch_update_nodes';
      updates: Array<{ nodeId: string; patch: Partial<DesignNode> }>;
    }
  | {
      type: 'delete_nodes';
      pageId: string;
      nodeIds: string[];
    }
  | {
      type: 'reparent_node';
      pageId: string;
      nodeId: string;
      newParentId: string | null;
      index?: number;
      newX?: number;
      newY?: number;
    }
  | {
      type: 'add_page';
      page: DesignPage;
    }
  | {
      type: 'rename_page';
      pageId: string;
      name: string;
    }
  | {
      type: 'delete_page';
      pageId: string;
    }
  | {
      type: 'set_page_guides';
      pageId: string;
      guides: DesignGuide[];
    }
  | {
      type: 'replace_nodes_with';
      pageId: string;
      removeIds: string[];
      node: DesignNode;
    }
  | {
      type: 'create_component';
      pageId: string;
      nodeId: string;
      component: ComponentDef;
    }
  | {
      type: 'detach_instance';
      nodeId: string;
    }
  | {
      type: 'group_nodes';
      pageId: string;
      groupId: string;
      name: string;
      nodeIds: string[];
    }
  | {
      type: 'ungroup_node';
      pageId: string;
      groupId: string;
    }
  | {
      type: 'reorder_layer';
      pageId: string;
      nodeId: string;
      direction: 'up' | 'down';
    }
  | {
      type: 'add_comment';
      comment: DesignComment;
    }
  | {
      type: 'toggle_comment_resolved';
      commentId: string;
    }
  | {
      type: 'delete_comment';
      commentId: string;
    }
  | {
      type: 'rename_document';
      name: string;
    }
  | {
      type: 'upsert_style';
      style: DesignStyle;
    }
  | {
      type: 'delete_style';
      styleId: string;
    }
  | {
      type: 'apply_style';
      nodeId: string;
      kind: StyleKind;
      styleId: string | null;
    }
  | {
      type: 'upsert_variable_collection';
      collection: VariableCollection;
    }
  | {
      type: 'set_collection_mode';
      collectionId: string;
      modeId: string;
    }
  | {
      type: 'upsert_variable';
      variable: DesignVariable;
    }
  | {
      type: 'delete_variable';
      variableId: string;
    }
  | {
      type: 'bind_variable';
      nodeId: string;
      field: keyof VariableBindings;
      variableId: string | null;
    }
  | {
      type: 'update_component_def';
      componentId: string;
      patch: Partial<
        Pick<
          ComponentDef,
          'name' | 'description' | 'variantGroup' | 'variantProperties' | 'props' | 'publishedToLibrary'
        >
      >;
    }
  | {
      type: 'upsert_code_mapping';
      mapping: CodeConnectMapping;
    }
  | {
      type: 'delete_code_mapping';
      mappingId: string;
    }
  | {
      type: 'set_instance_prop';
      nodeId: string;
      propId: string;
      value: boolean | string;
    }
  | {
      type: 'swap_instance';
      nodeId: string;
      targetComponentId: string;
      childSeed?: string;
    };

export type CollabClientMessage =
  | {
      type: 'join';
      projectId: string;
      name: string;
      color: string;
      pageId?: string;
    }
  | {
      type: 'presence';
      pageId: string;
      cursor: { x: number; y: number } | null;
      selection: string[];
    }
  | {
      type: 'op';
      opId: string;
      baseVersion: number;
      op: DesignOperation;
    }
  | {
      type: 'replace_document';
      opId: string;
      document: DesignDocument;
    };

export type CollabServerMessage =
  | {
      type: 'init';
      clientId: string;
      document: DesignDocument;
      peers: CollaboratorPresence[];
    }
  | {
      type: 'presence_update';
      peers: CollaboratorPresence[];
    }
  | {
      type: 'op_applied';
      opId: string;
      authorId: string;
      version: number;
      op: DesignOperation;
    }
  | {
      type: 'document_replaced';
      opId: string;
      authorId: string;
      document: DesignDocument;
    };
