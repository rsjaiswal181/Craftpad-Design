import type { DesignDocument, DesignNode, DesignOperation } from './types.js';

function cloneDocShallow(doc: DesignDocument): DesignDocument {
  return {
    ...doc,
    version: doc.version + 1,
    updatedAt: new Date().toISOString(),
    pages: doc.pages.map((p) => ({ ...p })),
    nodes: { ...doc.nodes },
    components: { ...doc.components },
    comments: doc.comments,
  };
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
  const next = cloneDocShallow(doc);

  switch (op.type) {
    case 'add_node': {
      next.nodes[op.node.id] = structuredClone(op.node);
      if (op.node.parentId && next.nodes[op.node.parentId]) {
        const parent = { ...next.nodes[op.node.parentId] };
        const list = parent.children ? [...parent.children] : [];
        if (!list.includes(op.node.id)) {
          if (op.index !== undefined && op.index >= 0 && op.index <= list.length) {
            list.splice(op.index, 0, op.node.id);
          } else {
            list.push(op.node.id);
          }
          parent.children = list;
        }
        next.nodes[op.node.parentId] = parent;
      } else {
        const idx = next.pages.findIndex((p) => p.id === op.pageId);
        if (idx !== -1 && !next.pages[idx].rootIds.includes(op.node.id)) {
          const rootIds = [...next.pages[idx].rootIds];
          if (op.index !== undefined && op.index >= 0 && op.index <= rootIds.length) {
            rootIds.splice(op.index, 0, op.node.id);
          } else {
            rootIds.push(op.node.id);
          }
          next.pages[idx] = { ...next.pages[idx], rootIds };
        }
      }
      return next;
    }

    case 'add_subtree': {
      for (const n of op.nodes) {
        next.nodes[n.id] = structuredClone(n);
      }
      if (op.parentId && next.nodes[op.parentId]) {
        const parent = { ...next.nodes[op.parentId] };
        const list = parent.children ? [...parent.children] : [];
        if (!list.includes(op.rootId)) {
          if (op.index !== undefined && op.index >= 0 && op.index <= list.length) {
            list.splice(op.index, 0, op.rootId);
          } else {
            list.push(op.rootId);
          }
          parent.children = list;
        }
        next.nodes[op.parentId] = parent;
      } else {
        const idx = next.pages.findIndex((p) => p.id === op.pageId);
        if (idx !== -1 && !next.pages[idx].rootIds.includes(op.rootId)) {
          const rootIds = [...next.pages[idx].rootIds];
          if (op.index !== undefined && op.index >= 0 && op.index <= rootIds.length) {
            rootIds.splice(op.index, 0, op.rootId);
          } else {
            rootIds.push(op.rootId);
          }
          next.pages[idx] = { ...next.pages[idx], rootIds };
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
          next.nodes[node.parentId] = {
            ...next.nodes[node.parentId],
            children: next.nodes[node.parentId].children!.filter((cid) => !toDelete.has(cid)),
          };
        }
      }
      next.pages = next.pages.map((page) => ({
        ...page,
        rootIds: page.rootIds.filter((rid) => !toDelete.has(rid)),
      }));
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
      const orig = next.nodes[op.nodeId];
      if (!orig) return next;
      const node = { ...orig };
      next.nodes[op.nodeId] = node;
      const oldParentId = node.parentId;
      if (oldParentId && next.nodes[oldParentId]?.children) {
        next.nodes[oldParentId] = {
          ...next.nodes[oldParentId],
          children: next.nodes[oldParentId].children!.filter((cid) => cid !== op.nodeId),
        };
      } else {
        const pIdx = next.pages.findIndex((p) => p.id === op.pageId);
        if (pIdx !== -1) {
          next.pages[pIdx] = {
            ...next.pages[pIdx],
            rootIds: next.pages[pIdx].rootIds.filter((rid) => rid !== op.nodeId),
          };
        }
      }
      node.parentId = op.newParentId;
      if (op.newX !== undefined) node.x = op.newX;
      if (op.newY !== undefined) node.y = op.newY;

      if (op.newParentId && next.nodes[op.newParentId]) {
        const parent = { ...next.nodes[op.newParentId] };
        const list = parent.children ? [...parent.children] : [];
        const idx =
          op.index !== undefined ? Math.max(0, Math.min(op.index, list.length)) : list.length;
        list.splice(idx, 0, op.nodeId);
        parent.children = list;
        next.nodes[op.newParentId] = parent;
      } else {
        const pIdx = next.pages.findIndex((p) => p.id === op.pageId);
        if (pIdx !== -1) {
          const rootIds = [...next.pages[pIdx].rootIds];
          const idx =
            op.index !== undefined
              ? Math.max(0, Math.min(op.index, rootIds.length))
              : rootIds.length;
          rootIds.splice(idx, 0, op.nodeId);
          next.pages[pIdx] = { ...next.pages[pIdx], rootIds };
        }
      }
      return next;
    }

    case 'add_page': {
      if (!next.pages.some((p) => p.id === op.page.id)) {
        next.pages = [...next.pages, structuredClone(op.page)];
      }
      return next;
    }

    case 'rename_page': {
      next.pages = next.pages.map((p) => (p.id === op.pageId ? { ...p, name: op.name } : p));
      return next;
    }

    case 'delete_page': {
      if (next.pages.length <= 1) return next;
      const target = next.pages.find((p) => p.id === op.pageId);
      if (!target) return next;
      const toDelete = new Set<string>();
      for (const rid of target.rootIds) {
        collectSubtreeIds(next.nodes, rid, toDelete);
      }
      next.pages = next.pages.filter((p) => p.id !== op.pageId);
      if (next.activePageId === op.pageId) {
        next.activePageId = next.pages[0].id;
      }
      for (const id of toDelete) {
        delete next.nodes[id];
      }
      for (const [cid, comp] of Object.entries(next.components)) {
        if (comp.pageId === op.pageId || toDelete.has(comp.masterNodeId)) {
          delete next.components[cid];
        }
      }
      next.comments = next.comments.filter((c) => c.pageId !== op.pageId);
      return next;
    }

    case 'set_page_guides': {
      next.pages = next.pages.map((p) =>
        p.id === op.pageId ? { ...p, guides: structuredClone(op.guides) } : p,
      );
      return next;
    }

    case 'replace_nodes_with': {
      const toDelete = new Set<string>();
      for (const id of op.removeIds) {
        collectSubtreeIds(next.nodes, id, toDelete);
      }
      let insertParent = op.node.parentId;
      let insertIndex: number | undefined;
      const firstId = op.removeIds[0];
      if (firstId && next.nodes[firstId]) {
        insertParent = next.nodes[firstId].parentId;
        if (insertParent && next.nodes[insertParent]?.children) {
          insertIndex = next.nodes[insertParent].children!.indexOf(firstId);
        } else {
          const p = next.pages.find((pg) => pg.id === op.pageId);
          if (p) insertIndex = p.rootIds.indexOf(firstId);
        }
      }

      for (const id of op.removeIds) {
        const node = next.nodes[id];
        if (node?.parentId && next.nodes[node.parentId]?.children) {
          next.nodes[node.parentId] = {
            ...next.nodes[node.parentId],
            children: next.nodes[node.parentId].children!.filter((cid) => !toDelete.has(cid)),
          };
        }
      }
      next.pages = next.pages.map((page) => ({
        ...page,
        rootIds: page.rootIds.filter((rid) => !toDelete.has(rid)),
      }));
      for (const id of toDelete) {
        delete next.nodes[id];
      }

      const newNode: DesignNode = { ...structuredClone(op.node), parentId: insertParent ?? null };
      next.nodes[newNode.id] = newNode;
      if (insertParent && next.nodes[insertParent]) {
        const parent = { ...next.nodes[insertParent] };
        const list = parent.children ? [...parent.children] : [];
        const idx =
          insertIndex !== undefined && insertIndex >= 0 && insertIndex <= list.length
            ? insertIndex
            : list.length;
        list.splice(idx, 0, newNode.id);
        parent.children = list;
        next.nodes[insertParent] = parent;
      } else {
        const pIdx = next.pages.findIndex((p) => p.id === op.pageId);
        if (pIdx !== -1) {
          const rootIds = [...next.pages[pIdx].rootIds];
          const idx =
            insertIndex !== undefined && insertIndex >= 0 && insertIndex <= rootIds.length
              ? insertIndex
              : rootIds.length;
          rootIds.splice(idx, 0, newNode.id);
          next.pages[pIdx] = { ...next.pages[pIdx], rootIds };
        }
      }
      return next;
    }

    case 'create_component': {
      const node = next.nodes[op.nodeId];
      if (node) {
        next.nodes[op.nodeId] = {
          ...node,
          type: 'component',
          componentId: op.component.id,
        };
        next.components[op.component.id] = structuredClone(op.component);
      }
      return next;
    }

    case 'detach_instance': {
      const inst = next.nodes[op.nodeId];
      if (inst && inst.type === 'instance') {
        const nextType = inst.children && inst.children.length > 0 ? 'frame' : 'rect';
        const copy = { ...inst, type: nextType as DesignNode['type'] };
        delete copy.componentId;
        delete copy.overriddenFields;
        next.nodes[op.nodeId] = copy;
      }
      return next;
    }

    case 'group_nodes': {
      const validIds = op.nodeIds.filter((id) => Boolean(next.nodes[id]));
      if (validIds.length < 2) return next;
      const commonParentId = next.nodes[validIds[0]].parentId;
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const id of validIds) {
        const n = next.nodes[id];
        minX = Math.min(minX, n.x);
        minY = Math.min(minY, n.y);
        maxX = Math.max(maxX, n.x + n.width);
        maxY = Math.max(maxY, n.y + n.height);
      }
      const groupNode: DesignNode = {
        id: op.groupId,
        type: 'group',
        name: op.name || 'Group',
        parentId: commonParentId,
        x: Math.round(minX),
        y: Math.round(minY),
        width: Math.max(1, Math.round(maxX - minX)),
        height: Math.max(1, Math.round(maxY - minY)),
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        fills: [],
        strokes: [],
        effects: [],
        children: [...validIds],
      };
      next.nodes[op.groupId] = groupNode;
      for (const id of validIds) {
        const child = next.nodes[id];
        next.nodes[id] = {
          ...child,
          parentId: op.groupId,
          x: Math.round(child.x - groupNode.x),
          y: Math.round(child.y - groupNode.y),
        };
      }
      const selectedSet = new Set(validIds);
      if (commonParentId && next.nodes[commonParentId]?.children) {
        const list = next.nodes[commonParentId].children!;
        const firstIdx = Math.max(0, list.findIndex((cid) => selectedSet.has(cid)));
        const filtered = list.filter((cid) => !selectedSet.has(cid));
        filtered.splice(firstIdx, 0, op.groupId);
        next.nodes[commonParentId] = { ...next.nodes[commonParentId], children: filtered };
      } else {
        const pIdx = next.pages.findIndex((p) => p.id === op.pageId);
        if (pIdx !== -1) {
          const list = next.pages[pIdx].rootIds;
          const firstIdx = Math.max(0, list.findIndex((rid) => selectedSet.has(rid)));
          const filtered = list.filter((rid) => !selectedSet.has(rid));
          filtered.splice(firstIdx, 0, op.groupId);
          next.pages[pIdx] = { ...next.pages[pIdx], rootIds: filtered };
        }
      }
      return next;
    }

    case 'ungroup_node': {
      const grp = next.nodes[op.groupId];
      if (!grp || !grp.children || grp.children.length === 0) return next;
      const parentId = grp.parentId;
      const childIds = [...grp.children];
      for (const cid of childIds) {
        const c = next.nodes[cid];
        if (c) {
          next.nodes[cid] = {
            ...c,
            parentId,
            x: Math.round(grp.x + c.x),
            y: Math.round(grp.y + c.y),
          };
        }
      }
      if (parentId && next.nodes[parentId]?.children) {
        const list = [...next.nodes[parentId].children!];
        const idx = list.indexOf(op.groupId);
        if (idx !== -1) list.splice(idx, 1, ...childIds);
        next.nodes[parentId] = { ...next.nodes[parentId], children: list };
      } else {
        const pIdx = next.pages.findIndex((p) => p.id === op.pageId);
        if (pIdx !== -1) {
          const list = [...next.pages[pIdx].rootIds];
          const idx = list.indexOf(op.groupId);
          if (idx !== -1) list.splice(idx, 1, ...childIds);
          next.pages[pIdx] = { ...next.pages[pIdx], rootIds: list };
        }
      }
      delete next.nodes[op.groupId];
      return next;
    }

    case 'reorder_layer': {
      const node = next.nodes[op.nodeId];
      if (!node) return next;
      const swapInList = (arr: string[]): string[] => {
        const list = [...arr];
        const idx = list.indexOf(op.nodeId);
        if (idx === -1) return list;
        const targetIdx = op.direction === 'up' ? idx + 1 : idx - 1;
        if (targetIdx < 0 || targetIdx >= list.length) return list;
        [list[idx], list[targetIdx]] = [list[targetIdx], list[idx]];
        return list;
      };
      if (node.parentId && next.nodes[node.parentId]?.children) {
        next.nodes[node.parentId] = {
          ...next.nodes[node.parentId],
          children: swapInList(next.nodes[node.parentId].children!),
        };
      } else {
        const pIdx = next.pages.findIndex((p) => p.id === op.pageId);
        if (pIdx !== -1) {
          next.pages[pIdx] = {
            ...next.pages[pIdx],
            rootIds: swapInList(next.pages[pIdx].rootIds),
          };
        }
      }
      return next;
    }

    case 'add_comment': {
      next.comments = [...next.comments, structuredClone(op.comment)];
      return next;
    }

    case 'toggle_comment_resolved': {
      next.comments = next.comments.map((c) =>
        c.id === op.commentId ? { ...c, resolved: !c.resolved } : c,
      );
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
