import type {
  DesignDocument,
  DesignNode,
  DesignOperation,
  DesignStyle,
  DesignVariable,
} from './types.js';

function cloneDocShallow(doc: DesignDocument): DesignDocument {
  return {
    ...doc,
    version: doc.version + 1,
    updatedAt: new Date().toISOString(),
    pages: doc.pages.map((p) => ({ ...p })),
    nodes: { ...doc.nodes },
    components: { ...doc.components },
    comments: doc.comments,
    ...(doc.styles ? { styles: { ...doc.styles } } : {}),
    ...(doc.variableCollections ? { variableCollections: { ...doc.variableCollections } } : {}),
    ...(doc.variables ? { variables: { ...doc.variables } } : {}),
    ...(doc.codeMappings ? { codeMappings: { ...doc.codeMappings } } : {}),
  };
}

export function resolveVariableValue(
  doc: DesignDocument,
  variableId: string,
  visited: Set<string> = new Set(),
): unknown {
  if (visited.has(variableId)) return undefined;
  visited.add(variableId);
  const variable: DesignVariable | undefined = doc.variables?.[variableId];
  if (!variable) return undefined;
  if (variable.aliasOfVarId) {
    const aliased = resolveVariableValue(doc, variable.aliasOfVarId, visited);
    if (aliased !== undefined) return aliased;
  }
  const col = doc.variableCollections?.[variable.collectionId];
  const modeId = col?.activeModeId ?? Object.keys(variable.valuesByMode)[0];
  if (!modeId) return undefined;
  return variable.valuesByMode[modeId];
}

function applyNodeTokenBindings(doc: DesignDocument, node: DesignNode): DesignNode {
  let updated = node;
  let dirty = false;
  const ensureCopy = () => {
    if (!dirty) {
      updated = { ...node };
      dirty = true;
    }
  };

  if (node.fillStyleId) {
    const st: DesignStyle | undefined = doc.styles?.[node.fillStyleId];
    if (st?.kind === 'color' && st.paint) {
      ensureCopy();
      updated.fills = [structuredClone(st.paint)];
    }
  }
  if (node.textStyleId) {
    const st: DesignStyle | undefined = doc.styles?.[node.textStyleId];
    if (st?.kind === 'text' && st.text) {
      ensureCopy();
      updated.fontFamily = st.text.fontFamily;
      updated.fontSize = st.text.fontSize;
      updated.fontWeight = st.text.fontWeight;
      updated.lineHeight = st.text.lineHeight;
      updated.letterSpacing = st.text.letterSpacing;
    }
  }
  if (node.effectStyleId) {
    const st: DesignStyle | undefined = doc.styles?.[node.effectStyleId];
    if (st?.kind === 'effect' && st.effects) {
      ensureCopy();
      updated.effects = structuredClone(st.effects);
    }
  }
  if (node.gridStyleId) {
    const st: DesignStyle | undefined = doc.styles?.[node.gridStyleId];
    if (st?.kind === 'grid' && st.grids) {
      ensureCopy();
      updated.layoutGrids = structuredClone(st.grids);
    }
  }

  const bindings = node.variableBindings;
  if (bindings) {
    if (bindings.fillColor) {
      const val = resolveVariableValue(doc, bindings.fillColor);
      if (typeof val === 'string') {
        ensureCopy();
        const fills = updated.fills ? [...updated.fills] : [];
        if (fills.length > 0 && fills[0].type === 'solid') {
          fills[0] = { ...fills[0], color: val, visible: true };
        } else {
          fills[0] = { type: 'solid', color: val, opacity: 1, visible: true };
        }
        updated.fills = fills;
      }
    }
    if (bindings.strokeColor) {
      const val = resolveVariableValue(doc, bindings.strokeColor);
      if (typeof val === 'string') {
        ensureCopy();
        const strokes = updated.strokes ? [...updated.strokes] : [];
        if (strokes.length > 0) {
          strokes[0] = { ...strokes[0], color: val, visible: true };
        } else {
          strokes[0] = { color: val, width: 1, opacity: 1, visible: true };
        }
        updated.strokes = strokes;
      }
    }
    if (bindings.characters) {
      const val = resolveVariableValue(doc, bindings.characters);
      if (typeof val === 'string' || typeof val === 'number') {
        ensureCopy();
        updated.characters = String(val);
      }
    }
    if (bindings.visible) {
      const val = resolveVariableValue(doc, bindings.visible);
      if (typeof val === 'boolean') {
        ensureCopy();
        updated.visible = val;
      }
    }
    if (bindings.cornerRadius) {
      const val = resolveVariableValue(doc, bindings.cornerRadius);
      if (typeof val === 'number' && Number.isFinite(val)) {
        ensureCopy();
        updated.cornerRadius = Math.max(0, Math.round(val));
      }
    }
    if (bindings.opacity) {
      const val = resolveVariableValue(doc, bindings.opacity);
      if (typeof val === 'number' && Number.isFinite(val)) {
        ensureCopy();
        updated.opacity = Math.max(0, Math.min(1, val));
      }
    }
  }

  return updated;
}

export function syncAllBoundTokens(doc: DesignDocument): DesignDocument {
  for (const [id, node] of Object.entries(doc.nodes)) {
    const synced = applyNodeTokenBindings(doc, node);
    if (synced !== node) {
      doc.nodes[id] = synced;
    }
  }
  return doc;
}

function findDescendantBySource(
  nodes: Record<string, DesignNode>,
  rootId: string,
  targetSourceId: string,
): string | null {
  const queue = [...(nodes[rootId]?.children ?? [])];
  while (queue.length > 0) {
    const cid = queue.shift()!;
    const child = nodes[cid];
    if (!child) continue;
    if (child.sourceNodeId === targetSourceId) return cid;
    if (child.children) queue.push(...child.children);
  }
  return null;
}

function findFirstTextDescendant(nodes: Record<string, DesignNode>, rootId: string): string | null {
  const queue = [...(nodes[rootId]?.children ?? [])];
  while (queue.length > 0) {
    const cid = queue.shift()!;
    const child = nodes[cid];
    if (!child) continue;
    if (child.type === 'text') return cid;
    if (child.children) queue.push(...child.children);
  }
  return null;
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

    case 'upsert_style': {
      next.styles = { ...(next.styles ?? {}), [op.style.id]: structuredClone(op.style) };
      return syncAllBoundTokens(next);
    }

    case 'delete_style': {
      if (next.styles) {
        const copy = { ...next.styles };
        delete copy[op.styleId];
        next.styles = copy;
      }
      for (const [id, node] of Object.entries(next.nodes)) {
        if (
          node.fillStyleId === op.styleId ||
          node.textStyleId === op.styleId ||
          node.effectStyleId === op.styleId ||
          node.gridStyleId === op.styleId
        ) {
          const n = { ...node };
          if (n.fillStyleId === op.styleId) delete n.fillStyleId;
          if (n.textStyleId === op.styleId) delete n.textStyleId;
          if (n.effectStyleId === op.styleId) delete n.effectStyleId;
          if (n.gridStyleId === op.styleId) delete n.gridStyleId;
          next.nodes[id] = n;
        }
      }
      return next;
    }

    case 'apply_style': {
      const node = next.nodes[op.nodeId];
      if (!node) return next;
      const updated = { ...node };
      const fieldMap: Record<DesignStyle['kind'], 'fillStyleId' | 'textStyleId' | 'effectStyleId' | 'gridStyleId'> = {
        color: 'fillStyleId',
        text: 'textStyleId',
        effect: 'effectStyleId',
        grid: 'gridStyleId',
      };
      const field = fieldMap[op.kind];
      if (op.styleId) {
        updated[field] = op.styleId;
      } else {
        delete updated[field];
      }
      next.nodes[op.nodeId] = applyNodeTokenBindings(next, updated);
      return next;
    }

    case 'upsert_variable_collection': {
      next.variableCollections = {
        ...(next.variableCollections ?? {}),
        [op.collection.id]: structuredClone(op.collection),
      };
      return syncAllBoundTokens(next);
    }

    case 'set_collection_mode': {
      const col = next.variableCollections?.[op.collectionId];
      if (!col || !col.modes.some((m) => m.id === op.modeId)) return next;
      next.variableCollections = {
        ...next.variableCollections,
        [op.collectionId]: { ...col, activeModeId: op.modeId },
      };
      return syncAllBoundTokens(next);
    }

    case 'upsert_variable': {
      next.variables = {
        ...(next.variables ?? {}),
        [op.variable.id]: structuredClone(op.variable),
      };
      return syncAllBoundTokens(next);
    }

    case 'delete_variable': {
      if (next.variables) {
        const copy = { ...next.variables };
        delete copy[op.variableId];
        next.variables = copy;
      }
      for (const [id, node] of Object.entries(next.nodes)) {
        if (!node.variableBindings) continue;
        const bindings = { ...node.variableBindings };
        let changed = false;
        for (const key of Object.keys(bindings) as Array<keyof typeof bindings>) {
          if (bindings[key] === op.variableId) {
            delete bindings[key];
            changed = true;
          }
        }
        if (changed) {
          const n = { ...node };
          if (Object.keys(bindings).length > 0) n.variableBindings = bindings;
          else delete n.variableBindings;
          next.nodes[id] = n;
        }
      }
      return next;
    }

    case 'bind_variable': {
      const node = next.nodes[op.nodeId];
      if (!node) return next;
      const bindings = { ...(node.variableBindings ?? {}) };
      if (op.variableId) {
        bindings[op.field] = op.variableId;
      } else {
        delete bindings[op.field];
      }
      const updated = { ...node };
      if (Object.keys(bindings).length > 0) updated.variableBindings = bindings;
      else delete updated.variableBindings;
      next.nodes[op.nodeId] = applyNodeTokenBindings(next, updated);
      return next;
    }

    case 'update_component_def': {
      const comp = next.components[op.componentId];
      if (!comp) return next;
      next.components[op.componentId] = { ...comp, ...structuredClone(op.patch) };
      return next;
    }

    case 'set_instance_prop': {
      const inst = next.nodes[op.nodeId];
      if (!inst || inst.type !== 'instance') return next;
      const comp = inst.componentId ? next.components[inst.componentId] : undefined;
      const propDef = comp?.props?.find((p) => p.id === op.propId);
      const nextVals = { ...(inst.componentPropValues ?? {}), [op.propId]: op.value };
      next.nodes[op.nodeId] = { ...inst, componentPropValues: nextVals };

      if (propDef?.targetNodeId) {
        const descId = findDescendantBySource(next.nodes, inst.id, propDef.targetNodeId);
        if (descId && next.nodes[descId]) {
          const desc = next.nodes[descId];
          const overrides = new Set(desc.overriddenFields ?? []);
          if (propDef.type === 'text' && typeof op.value === 'string') {
            overrides.add('characters');
            next.nodes[descId] = { ...desc, characters: op.value, overriddenFields: [...overrides] };
          } else if (propDef.type === 'boolean') {
            overrides.add('visible');
            next.nodes[descId] = {
              ...desc,
              visible: Boolean(op.value),
              overriddenFields: [...overrides],
            };
          }
          return next;
        }
      }

      if (propDef?.type === 'text' && typeof op.value === 'string') {
        const textDesc = findFirstTextDescendant(next.nodes, inst.id);
        if (textDesc && next.nodes[textDesc]) {
          const td = next.nodes[textDesc];
          const overrides = new Set(td.overriddenFields ?? []);
          overrides.add('characters');
          next.nodes[textDesc] = { ...td, characters: op.value, overriddenFields: [...overrides] };
        } else {
          const overrides = new Set(inst.overriddenFields ?? []);
          overrides.add('characters');
          next.nodes[op.nodeId] = {
            ...next.nodes[op.nodeId],
            characters: op.value,
            overriddenFields: [...overrides],
          };
        }
      } else if (propDef?.type === 'boolean') {
        const overrides = new Set(inst.overriddenFields ?? []);
        overrides.add('visible');
        next.nodes[op.nodeId] = {
          ...next.nodes[op.nodeId],
          visible: Boolean(op.value),
          overriddenFields: [...overrides],
        };
      }
      return next;
    }

    case 'swap_instance': {
      const inst = next.nodes[op.nodeId];
      const targetComp = next.components[op.targetComponentId];
      const master = targetComp ? next.nodes[targetComp.masterNodeId] : undefined;
      if (!inst || inst.type !== 'instance' || !targetComp || !master) return next;

      // Remove existing cloned descendant subtree of this instance
      const oldSubtree = new Set<string>();
      for (const cid of inst.children ?? []) {
        collectSubtreeIds(next.nodes, cid, oldSubtree);
      }
      for (const oldId of oldSubtree) {
        delete next.nodes[oldId];
      }

      // Deterministically clone master's descendant subtree
      const seed = op.childSeed ?? `v${next.version}`;
      let seq = 0;
      const idMap: Record<string, string> = {};
      const cloneSubtree = (origId: string, newParentId: string): string => {
        const orig = next.nodes[origId];
        const newId = `${inst.id}_sw_${seed}_${seq++}`;
        idMap[origId] = newId;
        const childIds = (orig.children ?? []).map((cid) => cloneSubtree(cid, newId));
        next.nodes[newId] = {
          ...structuredClone(orig),
          id: newId,
          parentId: newParentId,
          sourceNodeId: orig.id,
          ...(childIds.length > 0 ? { children: childIds } : {}),
        };
        return newId;
      };
      const newTopChildren = (master.children ?? [])
        .filter((cid) => Boolean(next.nodes[cid]))
        .map((cid) => cloneSubtree(cid, inst.id));

      const overrides = new Set(inst.overriddenFields ?? []);
      const swapped: DesignNode = {
        ...structuredClone(master),
        id: inst.id,
        type: 'instance',
        parentId: inst.parentId,
        x: inst.x,
        y: inst.y,
        componentId: targetComp.id,
        name: overrides.has('name') ? inst.name : targetComp.name,
        overriddenFields: [...overrides],
        ...(newTopChildren.length > 0 ? { children: newTopChildren } : {}),
      };
      if (newTopChildren.length === 0) {
        delete swapped.children;
      }
      // Preserve non-structural overrides cleanly
      if (overrides.has('fills')) swapped.fills = structuredClone(inst.fills);
      if (overrides.has('strokes')) swapped.strokes = structuredClone(inst.strokes);
      if (overrides.has('opacity')) swapped.opacity = inst.opacity;
      if (overrides.has('characters') && inst.characters !== undefined) {
        swapped.characters = inst.characters;
      }
      if (inst.componentPropValues) {
        swapped.componentPropValues = structuredClone(inst.componentPropValues);
      }
      next.nodes[inst.id] = applyNodeTokenBindings(next, swapped);
      return next;
    }

    case 'upsert_code_mapping': {
      next.codeMappings = {
        ...(next.codeMappings ?? {}),
        [op.mapping.id]: structuredClone(op.mapping),
      };
      return next;
    }

    case 'delete_code_mapping': {
      if (next.codeMappings?.[op.mappingId]) {
        const copy = { ...next.codeMappings };
        delete copy[op.mappingId];
        next.codeMappings = copy;
      }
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
