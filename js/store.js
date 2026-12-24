// FlowTree — Normalized Tree Store, Persistence & Undo/Redo

import {
  plainPreview,
  extractWikiLinks,
  formatIsoDate,
  formatJournalTitle,
  extractDates,
  describeDueDate,
} from './parser.js';

export const STORAGE_KEY = 'flowtree.data.v1';
export const SYNC_TOKEN_KEY = 'flowtree.github.token';

const MAX_UNDO = 120;
const COALESCE_MS = 900;
const TOMBSTONE_TTL_MS = 90 * 24 * 60 * 60 * 1000; // 90 days

let idCounter = 0;

export function generateId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return 'n_' + crypto.randomUUID().slice(0, 12);
  }
  idCounter += 1;
  return 'n_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7) + idCounter;
}

export function createNode(text = '', overrides = {}) {
  const now = Date.now();
  return {
    id: generateId(),
    text,
    note: '',
    children: [],
    collapsed: false,
    completed: false,
    starred: false,
    highlighted: false,
    highlightColor: '',
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

export function defaultSettings() {
  return {
    theme: 'system', // 'system' | 'light' | 'dark'
    density: 'default', // 'compact' | 'default' | 'comfortable'
    layout: 'outline', // 'outline' | 'table'
    hideCompleted: false,
    sidebarOpen: true,
    recentNodeIds: [],
    captureTarget: 'today', // 'today' | 'inbox' | 'current'
    gistId: '',
    gistAutoSync: true,
    lastSyncedAt: null,
    lastSyncedModifiedAt: 0,
  };
}

export function pruneTombstones(deletedNodes) {
  const out = {};
  if (!deletedNodes || typeof deletedNodes !== 'object') return out;
  const cutoff = Date.now() - TOMBSTONE_TTL_MS;
  for (const [id, ts] of Object.entries(deletedNodes)) {
    if (typeof ts === 'number' && ts >= cutoff) {
      out[id] = ts;
    }
  }
  return out;
}

export function buildDemoState() {
  const nodes = {};
  const add = (text, opts = {}, childSpecs = []) => {
    const node = createNode(text, opts);
    nodes[node.id] = node;
    for (const spec of childSpecs) {
      const child = add(spec.text, spec.opts || {}, spec.children || []);
      node.children.push(child.id);
    }
    return node;
  };

  const welcome = add(
    'Welcome to FlowTree #guide',
    {
      starred: true,
      note: 'Click any bullet dot to zoom in. Everything saves automatically in your browser.',
    },
    [
      {
        text: 'Click the **bullet dot** to zoom into any item (use breadcrumbs at top to return)',
      },
      {
        text: 'Press `Enter` to add a bullet, `Tab` to indent, `Shift+Tab` to outdent',
      },
      {
        text: 'Press `Shift+Enter` to add a note, `Cmd/Ctrl+Enter` to check off a task',
      },
      {
        text: 'Use #tags, @mentions, **bold**, *italic*, `code`, and https://links',
      },
      {
        text: 'Drag any bullet dot to reorder or nest items underneath another',
      },
      {
        text: 'Press `Cmd/Ctrl+K` for Quick Jump and commands',
      },
    ]
  );

  const today = add(
    'Today',
    { starred: true },
    [
      { text: 'Plan top 3 priorities #focus' },
      { text: 'Draft weekly notes with @self' },
      { text: 'Review inbox and clear quick replies', opts: { completed: true } },
    ]
  );

  const projects = add(
    'Projects',
    { note: 'Active personal work & ideas' },
    [
      {
        text: 'Personal website #writing',
        opts: { collapsed: true },
        children: [
          { text: 'Outline homepage bio' },
          { text: 'Collect 3 favorite articles' },
          { text: 'Deploy to GitHub Pages' },
        ],
      },
      {
        text: 'Reading list #books',
        children: [
          { text: 'How to Take Smart Notes — Sönke Ahrens' },
          { text: 'The Art of Doing Science and Engineering' },
        ],
      },
    ]
  );

  const root = createNode('Home', {
    id: 'root',
    children: [welcome.id, today.id, projects.id],
  });
  nodes[root.id] = root;

  return {
    version: 1,
    rootId: 'root',
    zoomId: 'root',
    nodes,
    deletedNodes: {},
    lastModifiedAt: Date.now(),
    settings: defaultSettings(),
  };
}

function deepClone(value) {
  return JSON.parse(JSON.stringify(value));
}

/**
 * Ensures the loaded/imported state has a valid root, no dangling child refs,
 * no cycles, and sane settings.
 */
export function normalizeState(raw) {
  if (!raw || typeof raw !== 'object' || !raw.nodes || typeof raw.nodes !== 'object') {
    return buildDemoState();
  }

  const rootId = typeof raw.rootId === 'string' && raw.nodes[raw.rootId] ? raw.rootId : 'root';
  const nodes = {};

  const validHighlightColors = new Set(['yellow', 'green', 'red', 'blue']);
  for (const [id, item] of Object.entries(raw.nodes)) {
    if (!item || typeof item !== 'object') continue;
    const rawColor = typeof item.highlightColor === 'string' ? item.highlightColor : '';
    const highlightColor = validHighlightColors.has(rawColor)
      ? rawColor
      : item.highlighted
        ? 'yellow'
        : '';
    nodes[id] = {
      id,
      text: typeof item.text === 'string' ? item.text : '',
      note: typeof item.note === 'string' ? item.note : '',
      children: Array.isArray(item.children) ? item.children.filter((cid) => typeof cid === 'string') : [],
      collapsed: Boolean(item.collapsed),
      completed: Boolean(item.completed),
      starred: Boolean(item.starred),
      highlighted: Boolean(highlightColor),
      highlightColor,
      createdAt: typeof item.createdAt === 'number' ? item.createdAt : Date.now(),
      updatedAt: typeof item.updatedAt === 'number' ? item.updatedAt : Date.now(),
    };
  }

  if (!nodes[rootId]) {
    nodes[rootId] = createNode('Home', { id: rootId });
  }

  // Prune missing refs and prevent cycles / duplicate parents via DFS
  const visited = new Set([rootId]);
  const cleanTree = (nodeId) => {
    const node = nodes[nodeId];
    if (!node) return;
    const validChildren = [];
    for (const cid of node.children) {
      if (!nodes[cid] || visited.has(cid)) continue;
      visited.add(cid);
      validChildren.push(cid);
      cleanTree(cid);
    }
    node.children = validChildren;
  };
  cleanTree(rootId);

  // Drop unreachable orphans
  for (const id of Object.keys(nodes)) {
    if (!visited.has(id)) delete nodes[id];
  }

  const settings = { ...defaultSettings(), ...(raw.settings && typeof raw.settings === 'object' ? raw.settings : {}) };
  if (settings.layout !== 'table' && settings.layout !== 'outline') {
    settings.layout = 'outline';
  }
  const zoomId = typeof raw.zoomId === 'string' && nodes[raw.zoomId] ? raw.zoomId : rootId;
  const deletedNodes = pruneTombstones(raw.deletedNodes);

  let lastModifiedAt = typeof raw.lastModifiedAt === 'number' ? raw.lastModifiedAt : 0;
  if (!lastModifiedAt) {
    for (const n of Object.values(nodes)) {
      if (n.updatedAt > lastModifiedAt) lastModifiedAt = n.updatedAt;
    }
  }

  return {
    version: 1,
    rootId,
    zoomId,
    nodes,
    deletedNodes,
    lastModifiedAt,
    settings,
  };
}

export class OutlineStore {
  constructor(onChange) {
    this.onChange = onChange;
    this.state = this.load();
    this.undoStack = [];
    this.redoStack = [];
    this.lastUndoAt = 0;
    this.lastUndoTag = '';
    this.parentMap = new Map();
    this.rebuildParentMap();
  }

  load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return buildDemoState();
      return normalizeState(JSON.parse(raw));
    } catch {
      return buildDemoState();
    }
  }

  save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err?.message || 'Storage quota exceeded' };
    }
  }

  rebuildParentMap() {
    this.parentMap.clear();
    for (const node of Object.values(this.state.nodes)) {
      for (const childId of node.children) {
        this.parentMap.set(childId, node.id);
      }
    }
  }

  snapshot() {
    return {
      nodes: deepClone(this.state.nodes),
      deletedNodes: deepClone(this.state.deletedNodes || {}),
      zoomId: this.state.zoomId,
    };
  }

  pushUndo(tag = '') {
    const now = Date.now();
    // Coalesce rapid text edits on the same node
    if (tag && tag === this.lastUndoTag && now - this.lastUndoAt < COALESCE_MS && this.undoStack.length > 0) {
      this.lastUndoAt = now;
      return;
    }
    this.undoStack.push(this.snapshot());
    if (this.undoStack.length > MAX_UNDO) {
      this.undoStack.shift();
    }
    this.redoStack = [];
    this.lastUndoAt = now;
    this.lastUndoTag = tag;
  }

  canUndo() {
    return this.undoStack.length > 0;
  }

  canRedo() {
    return this.redoStack.length > 0;
  }

  undo() {
    if (!this.undoStack.length) return false;
    this.redoStack.push(this.snapshot());
    const snap = this.undoStack.pop();
    this.state.nodes = snap.nodes;
    this.state.deletedNodes = snap.deletedNodes || {};
    this.state.zoomId = this.state.nodes[snap.zoomId] ? snap.zoomId : this.state.rootId;
    this.lastUndoTag = '';
    this.rebuildParentMap();
    this.emit({ type: 'undo' });
    return true;
  }

  redo() {
    if (!this.redoStack.length) return false;
    this.undoStack.push(this.snapshot());
    const snap = this.redoStack.pop();
    this.state.nodes = snap.nodes;
    this.state.deletedNodes = snap.deletedNodes || {};
    this.state.zoomId = this.state.nodes[snap.zoomId] ? snap.zoomId : this.state.rootId;
    this.lastUndoTag = '';
    this.rebuildParentMap();
    this.emit({ type: 'redo' });
    return true;
  }

  emit(meta = {}) {
    if (!meta.skipSync) {
      this.state.lastModifiedAt = Date.now();
    }
    if (this.onChange) this.onChange(meta);
  }

  hasUnsyncedChanges() {
    return (this.state.lastModifiedAt || 0) > (this.state.settings.lastSyncedModifiedAt || 0);
  }

  markSynced(syncedAt, modifiedAt = this.state.lastModifiedAt) {
    this.state.settings.lastSyncedAt = syncedAt;
    this.state.settings.lastSyncedModifiedAt = Math.max(modifiedAt || 0, this.state.settings.lastSyncedModifiedAt || 0);
    this.save();
  }

  recordDeleted(id, at = Date.now()) {
    if (id === this.state.rootId) return;
    if (!this.state.deletedNodes) this.state.deletedNodes = {};
    this.state.deletedNodes[id] = at;
  }

  getNode(id) {
    return this.state.nodes[id] || null;
  }

  getParentId(id) {
    return this.parentMap.get(id) || null;
  }

  getParent(id) {
    const pid = this.getParentId(id);
    return pid ? this.getNode(pid) : null;
  }

  getRoot() {
    return this.getNode(this.state.rootId);
  }

  getZoomNode() {
    return this.getNode(this.state.zoomId) || this.getRoot();
  }

  getBreadcrumbs(nodeId = this.state.zoomId) {
    const path = [];
    let current = this.getNode(nodeId);
    const guard = new Set();
    while (current && !guard.has(current.id)) {
      guard.add(current.id);
      path.unshift(current);
      const pid = this.getParentId(current.id);
      current = pid ? this.getNode(pid) : null;
    }
    return path;
  }

  isAncestor(potentialAncestorId, nodeId) {
    let pid = this.getParentId(nodeId);
    const guard = new Set();
    while (pid && !guard.has(pid)) {
      if (pid === potentialAncestorId) return true;
      guard.add(pid);
      pid = this.getParentId(pid);
    }
    return false;
  }

  setZoom(nodeId) {
    if (!this.state.nodes[nodeId]) return;
    this.state.zoomId = nodeId;
    if (nodeId !== this.state.rootId) {
      const current = Array.isArray(this.state.settings.recentNodeIds)
        ? this.state.settings.recentNodeIds.filter((id) => id !== nodeId && this.state.nodes[id])
        : [];
      this.state.settings.recentNodeIds = [nodeId, ...current].slice(0, 5);
    }
    this.emit({ type: 'zoom', nodeId, skipSync: true });
  }

  getRecentNodes() {
    const ids = Array.isArray(this.state.settings.recentNodeIds) ? this.state.settings.recentNodeIds : [];
    const list = [];
    for (const id of ids) {
      if (id === this.state.rootId) continue;
      const node = this.getNode(id);
      if (node) list.push(node);
    }
    return list;
  }

  updateSettings(patch, skipSync = true) {
    let changed = false;
    for (const [k, v] of Object.entries(patch)) {
      if (this.state.settings[k] !== v) {
        this.state.settings[k] = v;
        changed = true;
      }
    }
    if (changed) {
      this.emit({ type: 'settings', skipSync });
    }
  }

  updateText(id, text) {
    const node = this.getNode(id);
    if (!node || node.text === text) return;
    this.pushUndo(`text:${id}`);
    node.text = text;
    node.updatedAt = Date.now();
    this.emit({ type: 'text', nodeId: id, partial: true });
  }

  updateNote(id, note) {
    const node = this.getNode(id);
    if (!node || node.note === note) return;
    this.pushUndo(`note:${id}`);
    node.note = note;
    node.updatedAt = Date.now();
    this.emit({ type: 'note', nodeId: id, partial: true });
  }

  toggleCollapse(id, forceValue) {
    const node = this.getNode(id);
    if (!node) return;
    const next = typeof forceValue === 'boolean' ? forceValue : !node.collapsed;
    if (node.collapsed === next) return;
    node.collapsed = next;
    node.updatedAt = Date.now();
    this.emit({ type: 'collapse', nodeId: id });
  }

  setAllCollapsedUnder(rootId, collapsed) {
    const walk = (id) => {
      const node = this.getNode(id);
      if (!node) return;
      if (id !== rootId && node.children.length > 0) {
        node.collapsed = collapsed;
      }
      for (const cid of node.children) walk(cid);
    };
    walk(rootId);
    this.emit({ type: 'collapse-all' });
  }

  toggleComplete(id) {
    const node = this.getNode(id);
    if (!node || id === this.state.rootId) return;
    this.pushUndo();
    node.completed = !node.completed;
    node.updatedAt = Date.now();
    this.emit({ type: 'complete', nodeId: id });
  }

  toggleStar(id) {
    const node = this.getNode(id);
    if (!node || id === this.state.rootId) return;
    this.pushUndo();
    node.starred = !node.starred;
    node.updatedAt = Date.now();
    this.emit({ type: 'star', nodeId: id });
  }

  setHighlightColor(id, color) {
    const node = this.getNode(id);
    if (!node || id === this.state.rootId) return;
    const valid = new Set(['', 'yellow', 'green', 'red', 'blue']);
    const target = valid.has(color) ? color : '';
    const next = target && node.highlightColor === target ? '' : target;
    if (node.highlightColor === next && node.highlighted === Boolean(next)) return;
    this.pushUndo();
    node.highlightColor = next;
    node.highlighted = Boolean(next);
    node.updatedAt = Date.now();
    this.emit({ type: 'highlight', nodeId: id });
  }

  toggleHighlight(id) {
    const node = this.getNode(id);
    if (!node || id === this.state.rootId) return;
    this.setHighlightColor(id, node.highlightColor ? '' : 'yellow');
  }

  insertChild(parentId, index, text = '', overrides = {}) {
    const parent = this.getNode(parentId);
    if (!parent) return null;
    this.pushUndo();
    const node = createNode(text, overrides);
    this.state.nodes[node.id] = node;
    const clamped = Math.max(0, Math.min(index, parent.children.length));
    parent.children.splice(clamped, 0, node.id);
    parent.collapsed = false;
    parent.updatedAt = Date.now();
    this.parentMap.set(node.id, parentId);
    this.emit({ type: 'insert', nodeId: node.id });
    return node;
  }

  /**
   * Workflowy-style Enter splitting at caret position.
   * Returns the ID of the newly created node to focus.
   */
  splitNode(id, caretPos) {
    const node = this.getNode(id);
    if (!node) return null;
    const parent = this.getParent(id);
    if (!parent) {
      return this.insertChild(id, 0, '')?.id || null;
    }

    const before = node.text.slice(0, caretPos);
    const after = node.text.slice(caretPos);

    this.pushUndo();

    // If caret is at start of non-empty node with no children -> insert blank sibling above
    if (caretPos === 0 && node.text.length > 0 && node.children.length === 0) {
      const idx = parent.children.indexOf(id);
      const blank = createNode('');
      this.state.nodes[blank.id] = blank;
      parent.children.splice(idx, 0, blank.id);
      this.parentMap.set(blank.id, parent.id);
      this.emit({ type: 'split', nodeId: id });
      return id; // keep focus on original text (shifted down)
    }

    node.text = before;
    node.updatedAt = Date.now();

    const newNode = createNode(after);
    this.state.nodes[newNode.id] = newNode;

    // If node is expanded and has children, insert as first child
    if (node.children.length > 0 && !node.collapsed && id !== this.state.zoomId) {
      node.children.unshift(newNode.id);
      this.parentMap.set(newNode.id, node.id);
    } else {
      const idx = parent.children.indexOf(id);
      parent.children.splice(idx + 1, 0, newNode.id);
      this.parentMap.set(newNode.id, parent.id);
    }

    this.emit({ type: 'split', nodeId: newNode.id });
    return newNode.id;
  }

  deleteSubtree(id) {
    if (id === this.state.rootId) return false;
    const parent = this.getParent(id);
    if (!parent) return false;

    const now = Date.now();
    this.pushUndo();
    const idx = parent.children.indexOf(id);
    if (idx !== -1) parent.children.splice(idx, 1);
    parent.updatedAt = now;

    const removeRecursive = (nid) => {
      const n = this.state.nodes[nid];
      if (!n) return;
      for (const cid of n.children) removeRecursive(cid);
      delete this.state.nodes[nid];
      this.parentMap.delete(nid);
      this.recordDeleted(nid, now);
    };
    removeRecursive(id);

    if (!this.state.nodes[this.state.zoomId]) {
      this.state.zoomId = parent.id;
    }
    this.emit({ type: 'delete', nodeId: id });
    return true;
  }

  /**
   * Filters a list of node IDs down to top-level roots (drops any ID whose ancestor is also in the set).
   */
  filterTopLevelIds(ids) {
    const idSet = new Set(Array.from(ids || []).filter((id) => id && id !== this.state.rootId && this.state.nodes[id]));
    const top = [];
    for (const id of idSet) {
      let hasSelectedAncestor = false;
      let pid = this.getParentId(id);
      const guard = new Set();
      while (pid && !guard.has(pid)) {
        if (idSet.has(pid)) {
          hasSelectedAncestor = true;
          break;
        }
        guard.add(pid);
        pid = this.getParentId(pid);
      }
      if (!hasSelectedAncestor) top.push(id);
    }
    return top;
  }

  deleteSubtrees(ids) {
    const targets = this.filterTopLevelIds(ids);
    if (!targets.length) return 0;

    const now = Date.now();
    this.pushUndo();

    const removeRecursive = (nid) => {
      const n = this.state.nodes[nid];
      if (!n) return;
      for (const cid of n.children) removeRecursive(cid);
      delete this.state.nodes[nid];
      this.parentMap.delete(nid);
      this.recordDeleted(nid, now);
    };

    let count = 0;
    for (const id of targets) {
      const parent = this.getParent(id);
      if (!parent) continue;
      const idx = parent.children.indexOf(id);
      if (idx !== -1) {
        parent.children.splice(idx, 1);
        parent.updatedAt = now;
      }
      removeRecursive(id);
      count += 1;
    }

    if (!this.state.nodes[this.state.zoomId]) {
      this.state.zoomId = this.state.rootId;
    }
    if (count > 0) this.emit({ type: 'delete-many' });
    return count;
  }

  setCompletedMany(ids, completed) {
    const valid = Array.from(ids || []).filter((id) => id && id !== this.state.rootId && this.state.nodes[id]);
    if (!valid.length) return 0;
    const now = Date.now();
    let changed = 0;
    for (const id of valid) {
      const n = this.state.nodes[id];
      if (Boolean(n.completed) !== Boolean(completed)) changed += 1;
    }
    if (!changed) return 0;
    this.pushUndo();
    for (const id of valid) {
      const n = this.state.nodes[id];
      if (Boolean(n.completed) !== Boolean(completed)) {
        n.completed = Boolean(completed);
        n.updatedAt = now;
      }
    }
    this.emit({ type: 'complete-many' });
    return changed;
  }

  moveNodes(ids, targetParentId, targetIndex) {
    const targetParent = this.getNode(targetParentId);
    if (!targetParent) return 0;
    const topIds = this.filterTopLevelIds(ids).filter(
      (id) => id !== targetParentId && !this.isAncestor(id, targetParentId)
    );
    if (!topIds.length) return 0;

    // Preserve visual tree order by sorting siblings/nodes loosely using DFS order from root
    const order = new Map();
    let seq = 0;
    const walk = (nid) => {
      const n = this.state.nodes[nid];
      if (!n) return;
      order.set(nid, seq++);
      for (const cid of n.children) walk(cid);
    };
    walk(this.state.rootId);
    topIds.sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0));

    const now = Date.now();
    this.pushUndo();

    let insertIdx = Math.max(0, Math.min(targetIndex, targetParent.children.length));
    let moved = 0;
    for (const srcId of topIds) {
      const oldParent = this.getParent(srcId);
      if (!oldParent) continue;
      const oldIdx = oldParent.children.indexOf(srcId);
      if (oldIdx === -1) continue;
      oldParent.children.splice(oldIdx, 1);
      oldParent.updatedAt = now;
      if (oldParent.id === targetParent.id && oldIdx < insertIdx) {
        insertIdx -= 1;
      }
      targetParent.children.splice(insertIdx, 0, srcId);
      insertIdx += 1;
      this.parentMap.set(srcId, targetParent.id);
      moved += 1;
    }

    if (moved > 0) {
      targetParent.collapsed = false;
      targetParent.updatedAt = now;
      this.emit({ type: 'move-many' });
    }
    return moved;
  }

  mergeWithPrevious(id, prevId) {
    const node = this.getNode(id);
    const prev = this.getNode(prevId);
    if (!node || !prev || id === this.state.zoomId || prevId === this.state.zoomId) return null;

    // Avoid weird merges when current node still has nested children
    if (node.children.length > 0 && node.text.length > 0) return null;

    const caretTarget = prev.text.length;
    this.pushUndo();

    prev.text = prev.text + node.text;
    if (!prev.note && node.note) prev.note = node.note;
    prev.updatedAt = Date.now();

    const parent = this.getParent(id);
    if (parent) {
      const idx = parent.children.indexOf(id);
      if (idx !== -1) parent.children.splice(idx, 1);
    }

    // Reparent any children (empty text case) onto prev
    if (node.children.length > 0) {
      prev.children.push(...node.children);
      prev.collapsed = false;
      for (const cid of node.children) {
        this.parentMap.set(cid, prev.id);
      }
    }

    delete this.state.nodes[id];
    this.parentMap.delete(id);
    this.recordDeleted(id, Date.now());
    this.emit({ type: 'merge', nodeId: prev.id });
    return { focusId: prev.id, caret: caretTarget };
  }

  indent(id) {
    if (id === this.state.rootId || id === this.state.zoomId) return false;
    const parent = this.getParent(id);
    if (!parent) return false;
    const idx = parent.children.indexOf(id);
    if (idx <= 0) return false;

    const newParentId = parent.children[idx - 1];
    const newParent = this.getNode(newParentId);
    if (!newParent) return false;

    const now = Date.now();
    this.pushUndo();
    parent.children.splice(idx, 1);
    parent.updatedAt = now;
    newParent.children.push(id);
    newParent.collapsed = false;
    newParent.updatedAt = now;
    this.parentMap.set(id, newParentId);
    this.emit({ type: 'indent', nodeId: id });
    return true;
  }

  outdent(id) {
    if (id === this.state.rootId || id === this.state.zoomId) return false;
    const parent = this.getParent(id);
    if (!parent || parent.id === this.state.zoomId) return false;
    const grandParent = this.getParent(parent.id);
    if (!grandParent) return false;

    const pIdx = parent.children.indexOf(id);
    const gpIdx = grandParent.children.indexOf(parent.id);
    if (pIdx === -1 || gpIdx === -1) return false;

    const now = Date.now();
    this.pushUndo();
    parent.children.splice(pIdx, 1);
    parent.updatedAt = now;
    grandParent.children.splice(gpIdx + 1, 0, id);
    grandParent.updatedAt = now;
    this.parentMap.set(id, grandParent.id);
    this.emit({ type: 'outdent', nodeId: id });
    return true;
  }

  moveSibling(id, delta) {
    if (id === this.state.rootId || id === this.state.zoomId) return false;
    const parent = this.getParent(id);
    if (!parent) return false;
    const idx = parent.children.indexOf(id);
    const target = idx + delta;
    if (idx === -1 || target < 0 || target >= parent.children.length) return false;

    this.pushUndo();
    const [moved] = parent.children.splice(idx, 1);
    parent.children.splice(target, 0, moved);
    parent.updatedAt = Date.now();
    this.emit({ type: 'move', nodeId: id });
    return true;
  }

  moveNode(sourceId, targetParentId, targetIndex) {
    if (sourceId === this.state.rootId) return false;
    if (sourceId === targetParentId) return false;
    if (this.isAncestor(sourceId, targetParentId)) return false;

    const oldParent = this.getParent(sourceId);
    const newParent = this.getNode(targetParentId);
    if (!oldParent || !newParent) return false;

    const oldIdx = oldParent.children.indexOf(sourceId);
    if (oldIdx === -1) return false;

    let insertIdx = targetIndex;
    if (oldParent.id === newParent.id && oldIdx < insertIdx) {
      insertIdx -= 1;
    }
    insertIdx = Math.max(0, Math.min(insertIdx, newParent.children.length));

    if (oldParent.id === newParent.id && oldIdx === insertIdx) return false;

    const now = Date.now();
    this.pushUndo();
    oldParent.children.splice(oldIdx, 1);
    oldParent.updatedAt = now;
    newParent.children.splice(insertIdx, 0, sourceId);
    newParent.collapsed = false;
    newParent.updatedAt = now;
    this.parentMap.set(sourceId, newParent.id);
    this.emit({ type: 'move', nodeId: sourceId });
    return true;
  }

  duplicateSubtree(id) {
    if (id === this.state.rootId) return null;
    const parent = this.getParent(id);
    if (!parent) return null;

    this.pushUndo();
    const cloneRec = (nid) => {
      const orig = this.getNode(nid);
      if (!orig) return null;
      const copy = createNode(orig.text, {
        note: orig.note,
        collapsed: orig.collapsed,
        completed: orig.completed,
        starred: orig.starred,
      });
      this.state.nodes[copy.id] = copy;
      for (const cid of orig.children) {
        const childCopy = cloneRec(cid);
        if (childCopy) {
          copy.children.push(childCopy.id);
          this.parentMap.set(childCopy.id, copy.id);
        }
      }
      return copy;
    };

    const dup = cloneRec(id);
    const idx = parent.children.indexOf(id);
    parent.children.splice(idx + 1, 0, dup.id);
    this.parentMap.set(dup.id, parent.id);
    this.emit({ type: 'duplicate', nodeId: dup.id });
    return dup.id;
  }

  clearCompleted() {
    const now = Date.now();
    this.pushUndo();
    let count = 0;
    const prune = (parentId) => {
      const parent = this.getNode(parentId);
      if (!parent) return;
      const keep = [];
      let changed = false;
      for (const cid of parent.children) {
        const child = this.getNode(cid);
        if (!child) continue;
        if (child.completed) {
          count += 1;
          changed = true;
          const dropRec = (nid) => {
            const n = this.getNode(nid);
            if (!n) return;
            for (const sub of n.children) dropRec(sub);
            delete this.state.nodes[nid];
            this.parentMap.delete(nid);
            this.recordDeleted(nid, now);
          };
          dropRec(cid);
        } else {
          keep.push(cid);
          prune(cid);
        }
      }
      parent.children = keep;
      if (changed) parent.updatedAt = now;
    };
    prune(this.state.rootId);
    if (count > 0) {
      if (!this.state.nodes[this.state.zoomId]) this.state.zoomId = this.state.rootId;
      this.emit({ type: 'clear-completed' });
    }
    return count;
  }

  replaceAllNodes(newState, { skipSync = false } = {}) {
    this.pushUndo();
    const prevZoom = this.state.zoomId;
    const normalized = normalizeState({
      ...newState,
      zoomId: newState?.nodes?.[prevZoom] ? prevZoom : newState?.zoomId,
      settings: { ...this.state.settings },
    });
    this.state = normalized;
    this.rebuildParentMap();
    this.emit({ type: 'replace', skipSync });
  }

  /**
   * Append a forest of plain tree objects `{ text, note, completed, children: [...] }`
   * inside `parentId`.
   */
  appendForest(parentId, forest) {
    const parent = this.getNode(parentId);
    if (!parent || !Array.isArray(forest) || forest.length === 0) return 0;

    this.pushUndo();
    let count = 0;
    const addRec = (item, pid) => {
      const node = createNode(item.text || '', {
        note: item.note || '',
        completed: Boolean(item.completed),
        collapsed: Boolean(item.collapsed),
        starred: Boolean(item.starred),
      });
      this.state.nodes[node.id] = node;
      this.parentMap.set(node.id, pid);
      count += 1;
      if (Array.isArray(item.children)) {
        for (const child of item.children) {
          const cid = addRec(child, node.id);
          node.children.push(cid);
        }
      }
      return node.id;
    };

    for (const item of forest) {
      parent.children.push(addRec(item, parent.id));
    }
    parent.collapsed = false;
    parent.updatedAt = Date.now();
    this.emit({ type: 'import' });
    return count;
  }

  /**
   * Inserts a parsed forest right after `afterNodeId` as siblings (preserving nested children).
   * Returns `{ count, lastTopId }`.
   */
  insertForestAfter(afterNodeId, forest) {
    if (!Array.isArray(forest) || forest.length === 0) return { count: 0, lastTopId: null };
    const parent = this.getParent(afterNodeId);
    if (!parent) return { count: 0, lastTopId: null };

    this.pushUndo();
    let count = 0;
    const addRec = (item, pid) => {
      const node = createNode(item.text || '', {
        note: item.note || '',
        completed: Boolean(item.completed),
        collapsed: Boolean(item.collapsed),
        starred: Boolean(item.starred),
      });
      this.state.nodes[node.id] = node;
      this.parentMap.set(node.id, pid);
      count += 1;
      if (Array.isArray(item.children)) {
        for (const child of item.children) {
          const cid = addRec(child, node.id);
          node.children.push(cid);
        }
      }
      return node.id;
    };

    const insertAt = parent.children.indexOf(afterNodeId) + 1;
    const topIds = forest.map((item) => addRec(item, parent.id));
    parent.children.splice(insertAt, 0, ...topIds);
    parent.collapsed = false;
    parent.updatedAt = Date.now();
    this.emit({ type: 'paste' });
    return { count, lastTopId: topIds[topIds.length - 1] || null };
  }

  getStarredNodes() {
    const list = [];
    for (const node of Object.values(this.state.nodes)) {
      if (node.id !== this.state.rootId && node.starred) {
        list.push(node);
      }
    }
    return list.sort((a, b) => a.text.localeCompare(b.text));
  }

  getTags({ exclude = null } = {}) {
    const counts = new Map();
    const tagRe = /(^|[\s(])(#[a-zA-Z0-9][\w-]*)/g;
    for (const node of Object.values(this.state.nodes)) {
      if (node.id === this.state.rootId) continue;
      let text = node.text;
      let note = node.note;
      if (exclude && node.id === exclude.nodeId) {
        if (exclude.field === 'note') {
          note = note.slice(0, exclude.startIdx) + ' ' + note.slice(exclude.endIdx);
        } else {
          text = text.slice(0, exclude.startIdx) + ' ' + text.slice(exclude.endIdx);
        }
      }
      const combined = `${text}\n${note}`;
      const seenInNode = new Set();
      let m;
      tagRe.lastIndex = 0;
      while ((m = tagRe.exec(combined)) !== null) {
        const tag = m[2].toLowerCase();
        if (!seenInNode.has(tag)) {
          seenInNode.add(tag);
          counts.set(tag, (counts.get(tag) || 0) + 1);
        }
      }
    }
    return Array.from(counts.entries())
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
  }

  getMentions({ exclude = null } = {}) {
    const counts = new Map();
    const mentionRe = /(^|[\s(])(@[a-zA-Z0-9][\w-]*)/g;
    const dateTokenRe = /^@\d{4}-\d{2}-\d{2}$/;
    for (const node of Object.values(this.state.nodes)) {
      if (node.id === this.state.rootId) continue;
      let text = node.text;
      let note = node.note;
      if (exclude && node.id === exclude.nodeId) {
        if (exclude.field === 'note') {
          note = note.slice(0, exclude.startIdx) + ' ' + note.slice(exclude.endIdx);
        } else {
          text = text.slice(0, exclude.startIdx) + ' ' + text.slice(exclude.endIdx);
        }
      }
      const combined = `${text}\n${note}`;
      const seenInNode = new Set();
      let m;
      mentionRe.lastIndex = 0;
      while ((m = mentionRe.exec(combined)) !== null) {
        const raw = m[2];
        if (dateTokenRe.test(raw)) continue;
        const mention = raw.toLowerCase();
        if (!seenInNode.has(mention)) {
          seenInNode.add(mention);
          counts.set(mention, (counts.get(mention) || 0) + 1);
        }
      }
    }
    return Array.from(counts.entries())
      .map(([mention, count]) => ({ mention, count }))
      .sort((a, b) => b.count - a.count || a.mention.localeCompare(b.mention));
  }

  getStats() {
    let total = 0;
    let completed = 0;
    for (const node of Object.values(this.state.nodes)) {
      if (node.id === this.state.rootId) continue;
      total += 1;
      if (node.completed) completed += 1;
    }
    return { total, completed };
  }

  getVisibleNodeIds(zoomId = this.state.zoomId, hideCompleted = this.state.settings.hideCompleted, filterFn = null) {
    const result = [];
    const walk = (id) => {
      const node = this.getNode(id);
      if (!node) return;
      for (const cid of node.children) {
        const child = this.getNode(cid);
        if (!child) continue;
        if (hideCompleted && child.completed && !filterFn) continue;
        if (filterFn && !filterFn(child)) continue;
        result.push(cid);
        if (!child.collapsed || filterFn) {
          walk(cid);
        }
      }
    };
    walk(zoomId);
    return result;
  }

  /**
   * Finds the first non-root node whose clean plain-text title matches `title` (case-insensitive).
   */
  findNodeByTitle(title) {
    const target = (title || '').trim().toLowerCase();
    if (!target) return null;
    for (const node of Object.values(this.state.nodes)) {
      if (node.id === this.state.rootId) continue;
      if (plainPreview(node.text).toLowerCase() === target) {
        return node;
      }
    }
    return null;
  }

  /**
   * Returns the top-level "Concepts" container node, creating it under root if needed.
   */
  ensureConceptsFolder() {
    const root = this.getRoot();
    if (!root) return null;
    for (const cid of root.children) {
      const child = this.getNode(cid);
      if (child && plainPreview(child.text).toLowerCase() === 'concepts') {
        return child;
      }
    }
    return this.insertChild(root.id, root.children.length, 'Concepts', {
      note: 'Reference nodes created from wiki-links.',
    });
  }

  /**
   * Opens an existing node matching `title` or creates a new blank node under "Concepts".
   * Returns `{ node, created }`.
   */
  openOrCreateConcept(title) {
    const clean = (title || '').trim();
    if (!clean) return null;
    const existing = this.findNodeByTitle(clean);
    if (existing) return { node: existing, created: false };

    const folder = this.ensureConceptsFolder();
    if (!folder) return null;
    const created = this.insertChild(folder.id, folder.children.length, clean);
    return { node: created, created: true };
  }

  /**
   * Returns every unique `[[wiki-link]]` reference mentioned across all nodes, with counts.
   */
  getAllWikiReferences() {
    const map = new Map(); // lower -> { title, count }
    for (const node of Object.values(this.state.nodes)) {
      if (node.id === this.state.rootId) continue;
      const refs = [...extractWikiLinks(node.text), ...extractWikiLinks(node.note)];
      const seenInNode = new Set();
      for (const title of refs) {
        const key = title.toLowerCase();
        if (!map.has(key)) map.set(key, { title, count: 0 });
        if (!seenInNode.has(key)) {
          seenInNode.add(key);
          map.get(key).count += 1;
        }
      }
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count || a.title.localeCompare(b.title));
  }

  /**
   * Returns all nodes referencing `targetNodeId` via `[[Target Title]]`.
   */
  getBacklinks(targetNodeId) {
    const target = this.getNode(targetNodeId);
    if (!target || target.id === this.state.rootId) return [];
    const targetTitle = plainPreview(target.text).toLowerCase();
    if (!targetTitle) return [];

    const results = [];
    for (const node of Object.values(this.state.nodes)) {
      if (node.id === this.state.rootId || node.id === targetNodeId) continue;
      const refs = [...extractWikiLinks(node.text), ...extractWikiLinks(node.note)];
      if (refs.some((r) => r.toLowerCase() === targetTitle)) {
        results.push({
          node,
          breadcrumbs: this.getBreadcrumbs(node.id).slice(0, -1),
        });
      }
    }
    return results.sort((a, b) => (b.node.updatedAt || 0) - (a.node.updatedAt || 0));
  }

  /**
   * Finds plain-text mentions of `targetNodeId`'s title (4+ chars) outside `[[...]]` links.
   */
  getUnlinkedMentions(targetNodeId) {
    const target = this.getNode(targetNodeId);
    if (!target || target.id === this.state.rootId) return [];
    const title = plainPreview(target.text).trim();
    if (title.length < 4) return [];

    const escaped = title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(?<![\\w\\[])(${escaped})(?![\\w\\]])`, 'i');
    const titleLower = title.toLowerCase();

    const results = [];
    for (const node of Object.values(this.state.nodes)) {
      if (node.id === this.state.rootId || node.id === targetNodeId) continue;
      const refs = [...extractWikiLinks(node.text), ...extractWikiLinks(node.note)];
      if (refs.some((r) => r.toLowerCase() === titleLower)) continue;
      // Strip existing [[...]] spans before checking plain-text mentions
      const stripped = `${node.text}\n${node.note}`.replace(/\[\[[^\]\n]+\]\]/g, ' ');
      if (re.test(stripped)) {
        results.push({
          node,
          breadcrumbs: this.getBreadcrumbs(node.id).slice(0, -1),
        });
      }
    }
    return results.sort((a, b) => (b.node.updatedAt || 0) - (a.node.updatedAt || 0));
  }

  /**
   * Wraps the first plain-text mention of `title` inside `nodeId` with `[[title]]`.
   */
  linkMentionInNode(nodeId, title) {
    const node = this.getNode(nodeId);
    const clean = (title || '').trim();
    if (!node || !clean) return false;
    const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(?<![\\w\\[])(${escaped})(?![\\w\\]])`, 'i');

    const replaceOutsideWiki = (str) => {
      const parts = str.split(/(\[\[[^\]\n]+\]\])/g);
      let replaced = false;
      const next = parts.map((part) => {
        if (replaced || (part.startsWith('[[') && part.endsWith(']]'))) return part;
        if (re.test(part)) {
          replaced = true;
          return part.replace(re, `[[${clean}]]`);
        }
        return part;
      });
      return { text: next.join(''), replaced };
    };

    const inText = replaceOutsideWiki(node.text);
    if (inText.replaced) {
      this.pushUndo();
      node.text = inText.text;
      node.updatedAt = Date.now();
      this.emit({ type: 'text', nodeId });
      return true;
    }

    const inNote = replaceOutsideWiki(node.note);
    if (inNote.replaced) {
      this.pushUndo();
      node.note = inNote.text;
      node.updatedAt = Date.now();
      this.emit({ type: 'note', nodeId });
      return true;
    }
    return false;
  }

  /**
   * Returns the top-level "Inbox" container node, creating it under root if needed.
   */
  ensureInboxFolder() {
    const root = this.getRoot();
    if (!root) return null;
    for (const cid of root.children) {
      const child = this.getNode(cid);
      if (child && plainPreview(child.text).toLowerCase() === 'inbox') {
        return child;
      }
    }
    return this.insertChild(root.id, 0, 'Inbox', {
      note: 'Quick-captured thoughts waiting to be organized.',
    });
  }

  /**
   * Builds a clean nodes + edges graph of [[wiki-links]], Concepts, Journal links,
   * uncreated [[concept]] refs, and optionally #tags.
   */
  buildGraphData({
    includeTags = true,
    includeIsolated = false,
    scopeNodeId = null,
    includeTree = false,
    depth = 1,
  } = {}) {
    const nodeMap = new Map(); // graphId -> { id, nodeId?, title, kind, degree, missing? }
    const edgeSet = new Set();
    const edges = [];

    const ensureGraphNode = (gId, data) => {
      if (!nodeMap.has(gId)) {
        nodeMap.set(gId, { id: gId, degree: 0, ...data });
      }
      return nodeMap.get(gId);
    };

    const addEdge = (fromId, toId, kind) => {
      if (fromId === toId) return;
      const key = fromId < toId ? `${kind}:${fromId}|${toId}` : `${kind}:${toId}|${fromId}`;
      if (edgeSet.has(key)) return;
      edgeSet.add(key);
      edges.push({ source: fromId, target: toId, kind });
      const a = nodeMap.get(fromId);
      const b = nodeMap.get(toId);
      if (a) a.degree += 1;
      if (b) b.degree += 1;
    };

    const conceptsFolder = Object.values(this.state.nodes).find(
      (n) => this.getParentId(n.id) === this.state.rootId && plainPreview(n.text).toLowerCase() === 'concepts'
    );
    const journalFolder = Object.values(this.state.nodes).find(
      (n) => this.getParentId(n.id) === this.state.rootId && plainPreview(n.text).toLowerCase() === 'journal'
    );

    const tagRe = /(^|[\s(])(#[a-zA-Z0-9][\w-]*)/g;

    const makeRealNode = (node) => {
      const parentId = this.getParentId(node.id);
      const parentNode = parentId && parentId !== this.state.rootId ? this.getNode(parentId) : null;
      let kind = 'note';
      if (conceptsFolder && parentId === conceptsFolder.id) kind = 'concept';
      else if (journalFolder && parentId === journalFolder.id) kind = 'journal';
      return ensureGraphNode(node.id, {
        nodeId: node.id,
        title: plainPreview(node.text) || 'Untitled',
        kind,
        missing: false,
        hasChildren: node.children.length > 0,
        childCount: node.children.length,
        parentTitle: parentNode ? plainPreview(parentNode.text) || 'Untitled' : 'Home',
      });
    };

    // 1. Add all wiki-link edges (and uncreated concept nodes)
    for (const node of Object.values(this.state.nodes)) {
      if (node.id === this.state.rootId) continue;
      const refs = [...extractWikiLinks(node.text), ...extractWikiLinks(node.note)];
      for (const refTitle of refs) {
        const src = makeRealNode(node);
        const existing = this.findNodeByTitle(refTitle);
        if (existing) {
          const tgt = makeRealNode(existing);
          addEdge(src.id, tgt.id, 'wiki');
        } else {
          const gId = `missing:${refTitle.toLowerCase()}`;
          const tgt = ensureGraphNode(gId, {
            nodeId: null,
            conceptTitle: refTitle,
            title: refTitle,
            kind: 'missing',
            missing: true,
          });
          addEdge(src.id, tgt.id, 'wiki');
        }
      }
    }

    // 2. Optionally add #tag hub nodes & edges
    if (includeTags) {
      for (const node of Object.values(this.state.nodes)) {
        if (node.id === this.state.rootId) continue;
        const combined = `${node.text}\n${node.note}`;
        const seenInNode = new Set();
        let m;
        tagRe.lastIndex = 0;
        while ((m = tagRe.exec(combined)) !== null) {
          const tag = m[2].toLowerCase();
          if (seenInNode.has(tag)) continue;
          seenInNode.add(tag);
          const src = makeRealNode(node);
          const tgt = ensureGraphNode(`tag:${tag}`, {
            nodeId: null,
            tag,
            title: tag,
            kind: 'tag',
            missing: false,
          });
          addEdge(src.id, tgt.id, 'tag');
        }
      }
    }

    // 3. Local sub-graph mode: scope strictly to `scopeNodeId` + its subtree + N-hop neighbors
    if (scopeNodeId && scopeNodeId !== this.state.rootId && this.getNode(scopeNodeId)) {
      const seedIds = new Set();
      const collectSubtree = (nid) => {
        const n = this.getNode(nid);
        if (!n) return;
        seedIds.add(nid);
        makeRealNode(n);
        for (const cid of n.children) {
          if (includeTree) {
            const child = this.getNode(cid);
            if (child) {
              makeRealNode(child);
              addEdge(nid, cid, 'tree');
            }
          }
          collectSubtree(cid);
        }
      };
      collectSubtree(scopeNodeId);

      // Build adjacency across all collected edges for BFS expansion
      const adj = new Map();
      for (const e of edges) {
        if (!adj.has(e.source)) adj.set(e.source, new Set());
        if (!adj.has(e.target)) adj.set(e.target, new Set());
        adj.get(e.source).add(e.target);
        adj.get(e.target).add(e.source);
      }

      const parsedDepth = Number(depth);
      const maxHops = Math.max(0, Math.min(2, Number.isFinite(parsedDepth) ? parsedDepth : 1));
      const allowed = new Set(seedIds);
      let frontier = new Set(seedIds);
      for (let hop = 0; hop < maxHops; hop += 1) {
        const nextFrontier = new Set();
        for (const gid of frontier) {
          const nbrs = adj.get(gid);
          if (!nbrs) continue;
          for (const nb of nbrs) {
            if (!allowed.has(nb)) {
              allowed.add(nb);
              nextFrontier.add(nb);
            }
          }
        }
        frontier = nextFrontier;
      }

      // Filter nodes & edges strictly to the allowed neighborhood and recompute degrees
      const filteredNodes = Array.from(nodeMap.values())
        .filter((n) => allowed.has(n.id))
        .map((n) => ({ ...n, degree: 0 }));
      const filteredMap = new Map(filteredNodes.map((n) => [n.id, n]));
      const filteredEdges = edges.filter((e) => allowed.has(e.source) && allowed.has(e.target));
      for (const e of filteredEdges) {
        if (filteredMap.has(e.source)) filteredMap.get(e.source).degree += 1;
        if (filteredMap.has(e.target)) filteredMap.get(e.target).degree += 1;
      }

      return { nodes: filteredNodes, edges: filteredEdges };
    }

    // 4. Global mode: optionally include isolated concept/starred/top-level notes
    if (includeIsolated) {
      for (const node of Object.values(this.state.nodes)) {
        if (node.id === this.state.rootId) continue;
        if (conceptsFolder && node.id === conceptsFolder.id) continue;
        if (journalFolder && node.id === journalFolder.id) continue;
        const isConceptChild = conceptsFolder && this.getParentId(node.id) === conceptsFolder.id;
        const isTopLevel = this.getParentId(node.id) === this.state.rootId;
        if (isConceptChild || isTopLevel || node.starred) {
          makeRealNode(node);
        }
      }
    }

    return {
      nodes: Array.from(nodeMap.values()),
      edges,
    };
  }

  /**
   * Returns the top-level "Journal" container node, creating it under root if needed.
   */
  ensureJournalFolder() {
    const root = this.getRoot();
    if (!root) return null;
    for (const cid of root.children) {
      const child = this.getNode(cid);
      if (child && plainPreview(child.text).toLowerCase() === 'journal') {
        return child;
      }
    }
    return this.insertChild(root.id, 0, 'Journal', {
      note: 'Daily notes created with Today (⌘/Ctrl+D).',
    });
  }

  /**
   * Finds or creates today's daily note inside "Journal" (newest day first).
   * Returns `{ node, created }`.
   */
  openDailyNote(date = new Date()) {
    const folder = this.ensureJournalFolder();
    if (!folder) return null;
    const iso = formatIsoDate(date);
    for (const cid of folder.children) {
      const child = this.getNode(cid);
      if (child && plainPreview(child.text).startsWith(iso)) {
        return { node: child, created: false };
      }
    }
    const created = this.insertChild(folder.id, 0, formatJournalTitle(date));
    return { node: created, created: true };
  }

  /**
   * Counts all descendant nodes (total & completed) under `nodeId`.
   */
  getSubtreeStats(nodeId) {
    const node = this.getNode(nodeId);
    if (!node) return { total: 0, completed: 0 };
    let total = 0;
    let completed = 0;
    const walk = (id) => {
      const n = this.getNode(id);
      if (!n) return;
      for (const cid of n.children) {
        const child = this.getNode(cid);
        if (!child) continue;
        total += 1;
        if (child.completed) completed += 1;
        walk(cid);
      }
    };
    walk(nodeId);
    return { total, completed };
  }

  /**
   * Returns uncompleted nodes containing `@YYYY-MM-DD` or `//YYYY-MM-DD` dates,
   * sorted chronologically (overdue first).
   */
  getUpcomingDates() {
    const items = [];
    for (const node of Object.values(this.state.nodes)) {
      if (node.id === this.state.rootId || node.completed) continue;
      const dates = [...extractDates(node.text), ...extractDates(node.note)];
      if (!dates.length) continue;
      // Pick the earliest date on the node
      dates.sort((a, b) => a.iso.localeCompare(b.iso));
      const { iso, token } = dates[0];
      const { label, status } = describeDueDate(iso);
      items.push({ node, iso, token, label, status });
    }
    return items.sort((a, b) => a.iso.localeCompare(b.iso) || a.node.text.localeCompare(b.node.text));
  }
}
