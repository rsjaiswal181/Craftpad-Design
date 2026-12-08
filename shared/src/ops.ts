import type { DesignDocument, DesignNode, DesignOperation } from './types.js';

function cloneDoc(doc: DesignDocument): DesignDocument {
  return structuredClone(doc);
}

function collectSubtreeIds(nodes: Record<string, DesignNode>, id: string, out: Set<string>): void {
  if (out.has(id)) return;
  out.add(id);
  const node = nodes[id];
  if (node?.children) {
    for (const childId of node.children) {
      collectSubtreeIds(nodes, childId, out);
    }
  }
}

export function applyOperation(doc: DesignDocument, op: DesignOperation): DesignDocument {
  const next = cloneDoc(doc);
  next.version += 1;
  next.updatedAt = new Date().toISOString();

  switch (op.type) {
    case 'add_node': {
      next.nodes[op.node.id] = structuredClone(op.node);
      if (op.node.parentId && next.nodes[op.node.parentId]) {
        const parent = next.nodes[op.node.parentId];
        const list = parent.children ? [...parent.children] : [];
        if (!list.includes(op.node.id)) {
          if (op.index !== undefined && op.index >= 0 && op.index <= list.length) {
            list.splice(op.index, 0, op.node.id);
          } else {
            list.push(op.node.id);
          }
          parent.children = list;
        }
      } else {
        const page = next.pages.find((p) => p.id === op.pageId);
        if (page && !page.rootIds.includes(op.node.id)) {
          if (op.index !== undefined && op.index >= 0 && op.index <= page.rootIds.length) {
            page.rootIds.splice(op.index, 0, op.node.id);
          } else {
            page.rootIds.push(op.node.id);
          }
        }
      }
      return next;
    }

    case 'add_subtree': {
      for (const n of op.nodes) {
        next.nodes[n.id] = structuredClone(n);
      }
      if (op.parentId && next.nodes[op.parentId]) {
        const parent = next.nodes[op.parentId];
        const list = parent.children ? [...parent.children] : [];
        if (!list.includes(op.rootId)) {
          if (op.index !== undefined && op.index >= 0 && op.index <= list.length) {
            list.splice(op.index, 0, op.rootId);
          } else {
            list.push(op.rootId);
          }
          parent.children = list;
        }
      } else {
        const page = next.pages.find((p) => p.id === op.pageId);
        if (page && !page.rootIds.includes(op.rootId)) {
          if (op.index !== undefined && op.index >= 0 && op.index <= page.rootIds.length) {
            page.rootIds.splice(op.index, 0, op.rootId);
          } else {
            page.rootIds.push(op.rootId);
          }
        }
      }
      return next;
    }

    case 'update_node': {
      const existing = next.nodes[op.nodeId];
      if (!existing) return next;
      next.nodes[op.nodeId] = { ...existing, ...structuredClone(op.patch) };
      return next;
    }

    case 'batch_update_nodes': {
      for (const { nodeId, patch } of op.updates) {
        const existing = next.nodes[nodeId];
        if (existing) {
          next.nodes[nodeId] = { ...existing, ...structuredClone(patch) };
        }
      }
      return next;
    }

    case 'delete_nodes': {
      const toDelete = new Set<string>();
      for (const id of op.nodeIds) {
        collectSubtreeIds(next.nodes, id, toDelete);
      }
      for (const id of op.nodeIds) {
        const node = next.nodes[id];
        if (node?.parentId && next.nodes[node.parentId]?.children) {
          next.nodes[node.parentId].children = next.nodes[node.parentId].children!.filter(
            (cid) => !toDelete.has(cid),
          );
        }
      }
      for (const page of next.pages) {
        page.rootIds = page.rootIds.filter((rid) => !toDelete.has(rid));
      }
      for (const id of toDelete) {
        delete next.nodes[id];
        for (const [compId, comp] of Object.entries(next.components)) {
          if (comp.masterNodeId === id) {
            delete next.components[compId];
          }
        }
      }
      return next;
    }

    case 'reparent_node': {
      const node = next.nodes[op.nodeId];
      if (!node) return next;
      const oldParentId = node.parentId;
      if (oldParentId && next.nodes[oldParentId]?.children) {
        next.nodes[oldParentId].children = next.nodes[oldParentId].children!.filter(
          (cid) => cid !== op.nodeId,
        );
      } else {
        const page = next.pages.find((p) => p.id === op.pageId);
        if (page) {
          page.rootIds = page.rootIds.filter((rid) => rid !== op.nodeId);
        }
      }
      node.parentId = op.newParentId;
      if (op.newX !== undefined) node.x = op.newX;
      if (op.newY !== undefined) node.y = op.newY;

      if (op.newParentId && next.nodes[op.newParentId]) {
        const parent = next.nodes[op.newParentId];
        const list = parent.children ? [...parent.children] : [];
        const idx =
          op.index !== undefined ? Math.max(0, Math.min(op.index, list.length)) : list.length;
        list.splice(idx, 0, op.nodeId);
        parent.children = list;
      } else {
        const page = next.pages.find((p) => p.id === op.pageId);
        if (page) {
          const idx =
            op.index !== undefined
              ? Math.max(0, Math.min(op.index, page.rootIds.length))
              : page.rootIds.length;
          page.rootIds.splice(idx, 0, op.nodeId);
        }
      }
      return next;
    }

    case 'add_page': {
      if (!next.pages.some((p) => p.id === op.page.id)) {
        next.pages.push(structuredClone(op.page));
      }
      return next;
    }

    case 'rename_page': {
      const page = next.pages.find((p) => p.id === op.pageId);
      if (page) page.name = op.name;
      return next;
    }

    case 'create_component': {
      const node = next.nodes[op.nodeId];
      if (node) {
        node.type = 'component';
        node.componentId = op.component.id;
        next.components[op.component.id] = structuredClone(op.component);
      }
      return next;
    }

    case 'add_comment': {
      next.comments.push(structuredClone(op.comment));
      return next;
    }

    case 'toggle_comment_resolved': {
      const comment = next.comments.find((c) => c.id === op.commentId);
      if (comment) comment.resolved = !comment.resolved;
      return next;
    }

    case 'delete_comment': {
      next.comments = next.comments.filter((c) => c.id !== op.commentId);
      return next;
    }

    case 'rename_document': {
      next.name = op.name;
      return next;
    }

    default:
      return next;
  }
}

export function createId(prefix = 'node'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const time = Date.now().toString(36).slice(-4);
  return `${prefix}_${time}${rand}`;
}
