export type NodeType =
  | 'frame'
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

export type LayoutMode = 'none' | 'horizontal' | 'vertical';
export type AxisAlign = 'start' | 'center' | 'end' | 'space-between';
export type SizingMode = 'fixed' | 'hug' | 'fill';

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

export interface PrototypeInteraction {
  id: string;
  trigger: 'on-click' | 'on-hover';
  action: 'navigate' | 'back' | 'overlay';
  targetFrameId: string | null;
  transition: 'instant' | 'dissolve' | 'slide-left';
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
  // Auto-layout properties (for frame / component / child sizing)
  layoutMode?: LayoutMode;
  itemSpacing?: number;
  paddingTop?: number;
  paddingRight?: number;
  paddingBottom?: number;
  paddingLeft?: number;
  primaryAxisAlign?: AxisAlign;
  counterAxisAlign?: AxisAlign;
  sizingHorizontal?: SizingMode;
  sizingVertical?: SizingMode;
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
  // Prototype interactions
  interactions?: PrototypeInteraction[];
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
