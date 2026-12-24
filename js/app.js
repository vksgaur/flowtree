// FlowTree — Main UI Controller & Interaction Engine

import { OutlineStore, buildDemoState } from './store.js';
import {
  renderRichText,
  renderNoteContent,
  parseTabularText,
  gridToMarkdownTable,
  plainPreview,
  fuzzyMatchScore,
  formatIsoDate,
  formatJournalTitle,
} from './parser.js';
import {
  exportJSON,
  exportOPML,
  exportMarkdown,
  buildPrintDocument,
  extractTagsFromNode,
  extractDueBadgesFromNode,
  parseMarkdown,
  parseImportedContent,
  triggerDownload,
} from './io.js';
import { ConceptGraph } from './graph.js';
import {
  getSavedToken,
  setSavedToken,
  pushToGist,
  pullFromGist,
  syncWithGist,
  buildPairingLink,
  parsePairingHash,
} from './sync.js';
import {
  buildShareUrl,
  decodeShareHash,
  isShareHash,
  getSavedShareGistId,
  publishShortShareGist,
  revokeShortShareGist,
  snapshotToStandaloneState,
  snapshotToForest,
  buildStandaloneShareHtml,
} from './share.js';

// ==========================================================================
// DOM References
// ==========================================================================

const el = {
  app: document.getElementById('app'),
  sidebar: document.getElementById('sidebar'),
  sidebarBackdrop: document.getElementById('sidebar-backdrop'),
  sidebarOpenBtn: document.getElementById('sidebar-open-btn'),
  sidebarCloseBtn: document.getElementById('sidebar-close-btn'),
  brandBtn: document.getElementById('brand-btn'),
  sidebarPaletteBtn: document.getElementById('sidebar-palette-btn'),
  navHomeBtn: document.getElementById('nav-home-btn'),
  navTodayBtn: document.getElementById('nav-today-btn'),
  navGraphBtn: document.getElementById('nav-graph-btn'),
  upcomingSection: document.getElementById('upcoming-section'),
  upcomingList: document.getElementById('upcoming-list'),
  recentSection: document.getElementById('recent-section'),
  recentList: document.getElementById('recent-list'),
  homeCount: document.getElementById('home-count'),
  starredList: document.getElementById('starred-list'),
  starredEmpty: document.getElementById('starred-empty'),
  tagsList: document.getElementById('tags-list'),
  tagsEmpty: document.getElementById('tags-empty'),
  mentionsSection: document.getElementById('mentions-section'),
  mentionsList: document.getElementById('mentions-list'),
  sidebarStats: document.getElementById('sidebar-stats'),
  toggleCompletedBtn: document.getElementById('toggle-completed-btn'),
  toggleCompletedLabel: document.getElementById('toggle-completed-label'),
  openIoBtn: document.getElementById('open-io-btn'),
  openSyncBtn: document.getElementById('open-sync-btn'),
  syncBadge: document.getElementById('sync-badge'),
  syncQuickBtn: document.getElementById('sync-quick-btn'),
  syncQuickLabel: document.getElementById('sync-quick-label'),
  themeToggleBtn: document.getElementById('theme-toggle-btn'),
  densityToggleBtn: document.getElementById('density-toggle-btn'),
  themeLabel: document.getElementById('theme-label'),
  openShortcutsBtn: document.getElementById('open-shortcuts-btn'),
  saveStatus: document.getElementById('save-status'),

  breadcrumbs: document.getElementById('breadcrumbs'),
  searchInput: document.getElementById('search-input'),
  searchCount: document.getElementById('search-count'),
  searchClearBtn: document.getElementById('search-clear-btn'),
  undoBtn: document.getElementById('undo-btn'),
  redoBtn: document.getElementById('redo-btn'),
  expandAllBtn: document.getElementById('expand-all-btn'),
  collapseAllBtn: document.getElementById('collapse-all-btn'),
  layoutToggleBtn: document.getElementById('layout-toggle-btn'),
  exportPdfTopbarBtn: document.getElementById('export-pdf-topbar-btn'),
  zenToggleBtn: document.getElementById('zen-toggle-btn'),
  zenExitBtn: document.getElementById('zen-exit-btn'),

  scrollContainer: document.getElementById('scroll-container'),
  zoomHeader: document.getElementById('zoom-header'),
  searchBanner: document.getElementById('search-banner'),
  searchBannerText: document.getElementById('search-banner-text'),
  searchBannerClear: document.getElementById('search-banner-clear'),
  treeRoot: document.getElementById('tree-root'),
  tableContainer: document.getElementById('table-container'),
  tableBody: document.getElementById('table-body'),
  emptyState: document.getElementById('empty-state'),
  emptyStateMsg: document.getElementById('empty-state-msg'),
  addRootItemBtn: document.getElementById('add-root-item-btn'),
  backlinksSection: document.getElementById('backlinks-section'),
  backlinksTitle: document.getElementById('backlinks-title'),
  backlinksList: document.getElementById('backlinks-list'),
  unlinkedDetails: document.getElementById('unlinked-details'),
  unlinkedSummary: document.getElementById('unlinked-summary'),
  unlinkedList: document.getElementById('unlinked-list'),
  wikiPicker: document.getElementById('wiki-picker'),
  slashPicker: document.getElementById('slash-picker'),
  mentionPicker: document.getElementById('mention-picker'),
  tagPicker: document.getElementById('tag-picker'),

  mobileToolbar: document.getElementById('mobile-toolbar'),

  nodeMenu: document.getElementById('node-menu'),
  menuStarLabel: document.getElementById('menu-star-label'),
  menuCompleteLabel: document.getElementById('menu-complete-label'),
  menuSelectLabel: document.getElementById('menu-select-label'),
  formatBar: document.getElementById('format-bar'),
  bulkBar: document.getElementById('bulk-bar'),
  bulkCount: document.getElementById('bulk-count'),
  bulkSelectAllBtn: document.getElementById('bulk-select-all-btn'),
  bulkCompleteBtn: document.getElementById('bulk-complete-btn'),
  bulkMoveBtn: document.getElementById('bulk-move-btn'),
  bulkDeleteBtn: document.getElementById('bulk-delete-btn'),
  bulkClearBtn: document.getElementById('bulk-clear-btn'),

  paletteDialog: document.getElementById('palette-dialog'),
  paletteInput: document.getElementById('palette-input'),
  paletteResults: document.getElementById('palette-results'),

  moveDialog: document.getElementById('move-dialog'),
  moveDialogTitle: document.getElementById('move-dialog-title'),
  moveSearchInput: document.getElementById('move-search-input'),
  moveResults: document.getElementById('move-results'),

  ioDialog: document.getElementById('io-dialog'),
  exportJsonBtn: document.getElementById('export-json-btn'),
  exportOpmlBtn: document.getElementById('export-opml-btn'),
  exportMdBtn: document.getElementById('export-md-btn'),
  exportPdfBtn: document.getElementById('export-pdf-btn'),
  pdfScopeSelect: document.getElementById('pdf-scope-select'),
  pdfLayoutSelect: document.getElementById('pdf-layout-select'),
  pdfExpandCheck: document.getElementById('pdf-expand-check'),
  pdfCompletedCheck: document.getElementById('pdf-completed-check'),
  printRoot: document.getElementById('print-root'),
  importFileInput: document.getElementById('import-file-input'),
  loadDemoBtn: document.getElementById('load-demo-btn'),
  clearCompletedBtn: document.getElementById('clear-completed-btn'),

  syncDialog: document.getElementById('sync-dialog'),
  syncTokenInput: document.getElementById('sync-token-input'),
  syncGistInput: document.getElementById('sync-gist-input'),
  syncAutoInput: document.getElementById('sync-auto-input'),
  syncStatusMsg: document.getElementById('sync-status-msg'),
  syncNowBtn: document.getElementById('sync-now-btn'),
  syncSaveBtn: document.getElementById('sync-save-btn'),
  syncPairSection: document.getElementById('sync-pair-section'),
  syncCopyLinkBtn: document.getElementById('sync-copy-link-btn'),
  syncPushBtn: document.getElementById('sync-push-btn'),
  syncPullBtn: document.getElementById('sync-pull-btn'),
  syncDisconnectBtn: document.getElementById('sync-disconnect-btn'),

  shortcutsDialog: document.getElementById('shortcuts-dialog'),
  quickCaptureFab: document.getElementById('quick-capture-fab'),
  captureDialog: document.getElementById('capture-dialog'),
  captureForm: document.getElementById('capture-form'),
  captureTextInput: document.getElementById('capture-text-input'),
  captureNoteInput: document.getElementById('capture-note-input'),
  graphDialog: document.getElementById('graph-dialog'),
  graphCanvas: document.getElementById('graph-canvas'),
  graphTitle: document.getElementById('graph-title'),
  graphStats: document.getElementById('graph-stats'),
  graphEmpty: document.getElementById('graph-empty'),
  graphScopeLocal: document.getElementById('graph-scope-local'),
  graphScopeGlobal: document.getElementById('graph-scope-global'),
  graphTreeLabel: document.getElementById('graph-tree-label'),
  graphTreeToggle: document.getElementById('graph-tree-toggle'),
  graphDepthSelect: document.getElementById('graph-depth-select'),
  graphSearchInput: document.getElementById('graph-search-input'),
  graphTagsToggle: document.getElementById('graph-tags-toggle'),
  graphIsolatedLabel: document.getElementById('graph-isolated-label'),
  graphIsolatedToggle: document.getElementById('graph-isolated-toggle'),
  graphLegendTree: document.getElementById('graph-legend-tree'),
  graphSpacingInput: document.getElementById('graph-spacing-input'),
  graphZoomIn: document.getElementById('graph-zoom-in'),
  graphZoomOut: document.getElementById('graph-zoom-out'),
  graphZoomReset: document.getElementById('graph-zoom-reset'),
  graphHoverInfo: document.getElementById('graph-hover-info'),
  shareDialog: document.getElementById('share-dialog'),
  shareTargetName: document.getElementById('share-target-name'),
  shareTargetMeta: document.getElementById('share-target-meta'),
  shareLayoutSelect: document.getElementById('share-layout-select'),
  shareCompletedCheck: document.getElementById('share-completed-check'),
  shareExpandCheck: document.getElementById('share-expand-check'),
  shareUrlInput: document.getElementById('share-url-input'),
  shareCopyBtn: document.getElementById('share-copy-btn'),
  shareShortHint: document.getElementById('share-short-hint'),
  shareShortBtn: document.getElementById('share-short-btn'),
  shareRevokeBtn: document.getElementById('share-revoke-btn'),
  shareShortResult: document.getElementById('share-short-result'),
  shareShortUrlInput: document.getElementById('share-short-url-input'),
  shareShortCopyBtn: document.getElementById('share-short-copy-btn'),
  shareShortStatus: document.getElementById('share-short-status'),
  shareSizeInfo: document.getElementById('share-size-info'),
  shareWarning: document.getElementById('share-warning'),
  shareHtmlBtn: document.getElementById('share-html-btn'),
  sharePreviewBtn: document.getElementById('share-preview-btn'),
  shareView: document.getElementById('share-view'),
  shareSearchInput: document.getElementById('share-search-input'),
  shareViewOutlineBtn: document.getElementById('share-view-outline-btn'),
  shareViewTableBtn: document.getElementById('share-view-table-btn'),
  shareViewPdfBtn: document.getElementById('share-view-pdf-btn'),
  shareViewMdBtn: document.getElementById('share-view-md-btn'),
  shareViewSaveBtn: document.getElementById('share-view-save-btn'),
  shareViewContent: document.getElementById('share-view-content'),
  toastContainer: document.getElementById('toast-container'),
};

// ==========================================================================
// App Runtime State
// ==========================================================================

let searchQuery = '';
let activeNodeId = null; // Currently focused node ID
let menuNodeId = null;
let dragSourceId = null;
let dragDropTarget = null; // { nodeId, zone: 'before' | 'after' | 'inside' }
let saveTimer = null;
let syncTimer = null;
let sidebarRefreshTimer = null;
let paletteIndex = 0;
let paletteItems = [];
let moveSourceId = null;
let moveSourceIds = null; // Array when bulk-moving multiple selected nodes
let moveItems = [];
let moveIndex = 0;
const selectedNodeIds = new Set();
let lastSelectedNodeId = null;
let syncInFlight = false;
let syncStatusKind = 'idle'; // 'idle' | 'syncing' | 'synced' | 'dirty' | 'offline' | 'error'
let syncErrorText = '';
let lastUserEditAt = 0;
let lastAutoSyncAttemptAt = 0;
let wikiPickerState = null; // { textarea, nodeId, field, startIdx, query, items, index }
let slashPickerState = null; // { textarea, nodeId, field, startIdx, query, items, index }
let mentionPickerState = null; // { textarea, nodeId, field, startIdx, query, items, index }
let tagPickerState = null; // { textarea, nodeId, field, startIdx, query, items, index }
let isZenMode = false;
let suppressHistoryPush = false;
let graphInstance = null;
let graphScope = 'global'; // 'local' | 'global'
let formatBarTarget = null; // { textarea, nodeId, field }
let shareNodeId = null;
let shareCurrentResult = null;
let isShareMode = false;
let activeShareSnapshot = null;
let activeShareLayout = 'outline';
let activeShareQuery = '';
const activeShareCollapsed = new Set();

const systemDarkMq = window.matchMedia('(prefers-color-scheme: dark)');

// ==========================================================================
// Helpers
// ==========================================================================

function showToast(message, type = 'info') {
  const toast = document.createElement('div');
  toast.className = `toast${type === 'error' ? ' is-error' : ''}`;
  toast.textContent = message;
  el.toastContainer.appendChild(toast);
  requestAnimationFrame(() => toast.classList.add('is-visible'));
  setTimeout(() => {
    toast.classList.remove('is-visible');
    setTimeout(() => toast.remove(), 220);
  }, 2600);
}

function autoResizeTextarea(ta) {
  if (!ta) return;
  ta.style.height = 'auto';
  ta.style.height = `${Math.max(ta.scrollHeight, 20)}px`;
}

function isCaretOnFirstLine(ta) {
  const pos = ta.selectionStart ?? 0;
  if (pos === 0) return true;
  return !ta.value.slice(0, pos).includes('\n');
}

function isCaretOnLastLine(ta) {
  const pos = ta.selectionEnd ?? ta.value.length;
  if (pos === ta.value.length) return true;
  return !ta.value.slice(pos).includes('\n');
}

function isMobileViewport() {
  return window.matchMedia('(max-width: 768px)').matches;
}

function formatRelativeTime(timestamp) {
  if (!timestamp) return '';
  const diff = Math.round((Date.now() - timestamp) / 1000);
  if (diff < 10) return 'just now';
  if (diff < 60) return `${diff}s ago`;
  const mins = Math.round(diff / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return new Date(timestamp).toLocaleDateString();
}

function dateStamp() {
  return new Date().toISOString().slice(0, 10);
}

function createCaretIcon() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('width', '12');
  svg.setAttribute('height', '12');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'currentColor');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', 'M7 10l5 5 5-5z');
  svg.appendChild(path);
  return svg;
}

function createSmallIcon(pathD) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('width', '13');
  svg.setAttribute('height', '13');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', pathD);
  svg.appendChild(p);
  return svg;
}

// ==========================================================================
// Theme & Sidebar State
// ==========================================================================

function applyTheme() {
  const pref = store.state.settings.theme || 'system';
  const effective = pref === 'system' ? (systemDarkMq.matches ? 'dark' : 'light') : pref;
  document.documentElement.setAttribute('data-theme', effective);
  el.themeLabel.textContent = pref === 'system' ? 'System' : pref === 'dark' ? 'Dark' : 'Light';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', effective === 'dark' ? '#141518' : '#3B63D6');
}

function cycleTheme() {
  const order = ['system', 'light', 'dark'];
  const current = store.state.settings.theme || 'system';
  const next = order[(order.indexOf(current) + 1) % order.length];
  store.updateSettings({ theme: next }, true);
  applyTheme();
  showToast(`Theme: ${next}`);
}

function applyDensity() {
  const pref = store.state.settings.density || 'default';
  document.documentElement.setAttribute('data-density', pref);
  if (el.densityToggleBtn) {
    const label = pref.charAt(0).toUpperCase() + pref.slice(1);
    el.densityToggleBtn.title = `Reading density: ${label}`;
  }
}

function cycleDensity() {
  const order = ['compact', 'default', 'comfortable'];
  const current = store.state.settings.density || 'default';
  const next = order[(order.indexOf(current) + 1) % order.length];
  store.updateSettings({ density: next }, true);
  applyDensity();
  showToast(`Reading density: ${next}`);
}

function getCurrentLayout() {
  return store.state.settings.layout === 'table' ? 'table' : 'outline';
}

function applyLayout() {
  const layout = getCurrentLayout();
  const isTable = layout === 'table';
  document.documentElement.setAttribute('data-layout', layout);
  if (el.treeRoot) el.treeRoot.hidden = isTable;
  if (el.tableContainer) el.tableContainer.hidden = !isTable;
  if (el.layoutToggleBtn) {
    const label = isTable ? 'Switch to outline layout' : 'Switch to table layout';
    el.layoutToggleBtn.title = label;
    el.layoutToggleBtn.setAttribute('aria-label', label);
    el.layoutToggleBtn.setAttribute('aria-pressed', String(isTable));
  }
}

function toggleLayout(forceLayout) {
  const current = getCurrentLayout();
  const next =
    forceLayout === 'table' || forceLayout === 'outline'
      ? forceLayout
      : current === 'table'
        ? 'outline'
        : 'table';
  if (next === current) return;
  store.updateSettings({ layout: next }, true);
  applyLayout();
  renderTree();
  showToast(`Layout: ${next === 'table' ? 'Table' : 'Outline'}`);
}

function applySidebarVisibility() {
  const open = isMobileViewport() ? false : store.state.settings.sidebarOpen !== false;
  el.app.classList.toggle('sidebar-collapsed', !open);
  el.sidebarBackdrop.hidden = true;
}

function toggleSidebar(forceOpen) {
  const isCollapsed = el.app.classList.contains('sidebar-collapsed');
  const shouldOpen = typeof forceOpen === 'boolean' ? forceOpen : isCollapsed;
  el.app.classList.toggle('sidebar-collapsed', !shouldOpen);
  if (isMobileViewport()) {
    el.sidebarBackdrop.hidden = !shouldOpen;
  } else {
    el.sidebarBackdrop.hidden = true;
    store.updateSettings({ sidebarOpen: shouldOpen }, true);
  }
}

// ==========================================================================
// Store Initialization & Auto-Save / Auto-Sync
// ==========================================================================

const store = new OutlineStore((meta) => {
  scheduleSave();

  if (meta.partial) {
    // Avoid rebuilding the whole tree while actively typing
    clearTimeout(sidebarRefreshTimer);
    sidebarRefreshTimer = setTimeout(() => {
      renderSidebar();
      if (meta.nodeId === store.state.zoomId) {
        renderBreadcrumbs();
      }
      updateUndoRedoButtons();
    }, 260);
    if (!meta.skipSync) scheduleAutoSync();
    return;
  }

  renderAll();
  if (meta.type === 'zoom' && !suppressHistoryPush) {
    syncZoomHash(meta.nodeId);
  }
  if (!meta.skipSync) scheduleAutoSync();
});

function syncZoomHash(nodeId, { replace = false } = {}) {
  try {
    const base = `${window.location.pathname}${window.location.search}`;
    const targetUrl = !nodeId || nodeId === store.state.rootId ? base : `${base}#node=${encodeURIComponent(nodeId)}`;
    const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (currentUrl === targetUrl) return;
    if (replace) {
      window.history.replaceState({ nodeId }, '', targetUrl);
    } else {
      window.history.pushState({ nodeId }, '', targetUrl);
    }
  } catch {
    // ignore history errors
  }
}

function toggleZenMode(forceValue) {
  isZenMode = typeof forceValue === 'boolean' ? forceValue : !isZenMode;
  el.app.classList.toggle('zen-mode', isZenMode);
  if (isZenMode) {
    closeWikiPicker();
    closeSlashPicker();
    closeNodeMenu();
  }
}

function openTodayJournal() {
  const res = store.openDailyNote(new Date());
  if (!res) return;
  setSearchQuery('');
  if (isMobileViewport()) toggleSidebar(false);
  store.setZoom(res.node.id);
  if (res.created) {
    showToast(`Created daily note “${res.node.text}”`);
    const created = store.insertChild(res.node.id, 0, '');
    if (created) focusNodeField(created.id, 'text', 0);
  }
}

function scheduleSave() {
  el.saveStatus.textContent = 'Saving…';
  el.saveStatus.className = 'save-status is-dirty';
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const res = store.save();
    if (res.ok) {
      el.saveStatus.textContent = 'Saved';
      el.saveStatus.className = 'save-status';
      el.saveStatus.title = 'All changes saved locally';
    } else {
      el.saveStatus.textContent = 'Save failed';
      el.saveStatus.className = 'save-status is-error';
      el.saveStatus.title = res.error;
      showToast(`Could not save locally: ${res.error}`, 'error');
    }
  }, 220);
}

function scheduleAutoSync() {
  lastUserEditAt = Date.now();
  const token = getSavedToken();
  const { gistId, gistAutoSync } = store.state.settings;
  if (!token || !gistId || !gistAutoSync) return;
  syncStatusKind = navigator.onLine ? 'dirty' : 'offline';
  updateSyncUI();
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    performSync({ silent: true, source: 'auto-edit' });
  }, 4000);
}

// ==========================================================================
// Search Filtering Logic
// ==========================================================================

function computeSearchMatches() {
  const q = searchQuery.trim().toLowerCase();
  if (!q) return null;

  const directHits = new Set();
  const visibleIds = new Set();

  const matchesNode = (node) =>
    node.text.toLowerCase().includes(q) || node.note.toLowerCase().includes(q);

  const zoomId = store.state.zoomId;
  const walk = (id) => {
    const node = store.getNode(id);
    if (!node) return false;
    let hasDescendantHit = false;
    for (const cid of node.children) {
      if (walk(cid)) hasDescendantHit = true;
    }
    const selfHit = id !== zoomId && matchesNode(node);
    if (selfHit) directHits.add(id);
    if (selfHit || hasDescendantHit) {
      visibleIds.add(id);
      return true;
    }
    return false;
  };

  walk(zoomId);
  return { query: q, directHits, visibleIds };
}

function setSearchQuery(value, { focusInput = false } = {}) {
  searchQuery = value;
  if (el.searchInput.value !== value) el.searchInput.value = value;
  el.searchClearBtn.hidden = !value;
  renderTree();
  renderSidebar();
  if (focusInput) {
    el.searchInput.focus();
    el.searchInput.select();
  }
}

// ==========================================================================
// Rendering
// ==========================================================================

function updateUndoRedoButtons() {
  el.undoBtn.disabled = !store.canUndo();
  el.redoBtn.disabled = !store.canRedo();
}

function updateSyncUI() {
  const connected = Boolean(getSavedToken() && store.state.settings.gistId);
  el.syncBadge.hidden = !connected;
  el.syncQuickBtn.hidden = !connected;
  if (!connected) return;

  let kind = syncStatusKind;
  if (!navigator.onLine) {
    kind = 'offline';
  } else if (kind === 'idle') {
    kind = store.hasUnsyncedChanges() ? 'dirty' : 'synced';
  }

  el.syncQuickBtn.className = 'sync-pill-btn';
  if (kind === 'syncing') {
    el.syncQuickBtn.classList.add('is-syncing');
    el.syncQuickLabel.textContent = 'Syncing…';
    el.syncQuickBtn.title = 'Syncing with GitHub Gist…';
  } else if (kind === 'dirty') {
    el.syncQuickBtn.classList.add('is-dirty');
    el.syncQuickLabel.textContent = 'Pending';
    el.syncQuickBtn.title = 'Unsynced local changes — click to sync now';
  } else if (kind === 'offline') {
    el.syncQuickBtn.classList.add('is-dirty');
    el.syncQuickLabel.textContent = 'Offline';
    el.syncQuickBtn.title = 'Offline — will sync automatically when reconnected';
  } else if (kind === 'error') {
    el.syncQuickBtn.classList.add('is-error');
    el.syncQuickLabel.textContent = 'Sync error';
    el.syncQuickBtn.title = syncErrorText || 'Sync failed — click to retry';
  } else {
    el.syncQuickLabel.textContent = 'Synced';
    const rel = store.state.settings.lastSyncedAt
      ? formatRelativeTime(store.state.settings.lastSyncedAt)
      : 'just now';
    el.syncQuickBtn.title = `Synced with GitHub Gist (${rel}) — click to sync now`;
  }
}

function renderAll() {
  // Prune any selected IDs that no longer exist (e.g., after delete/undo/sync)
  for (const id of Array.from(selectedNodeIds)) {
    if (!store.getNode(id) || id === store.state.rootId) selectedNodeIds.delete(id);
  }
  applyTheme();
  applyDensity();
  applyLayout();
  renderBreadcrumbs();
  renderZoomHeader();
  renderTree();
  renderBacklinks();
  renderSidebar();
  updateBulkBar();
  updateUndoRedoButtons();
  updateSyncUI();
}

function updateBulkBar() {
  if (!el.bulkBar) return;
  const count = selectedNodeIds.size;
  el.bulkBar.hidden = count === 0;
  if (count > 0) {
    el.bulkCount.textContent = `${count} selected`;
    el.bulkCompleteBtn.title = `Mark ${count} selected item${count === 1 ? '' : 's'} complete`;
  }
}

function syncSelectionVisuals() {
  for (const row of el.treeRoot.querySelectorAll('.node-row')) {
    const id = row.closest('li[data-node-id]')?.dataset.nodeId;
    row.classList.toggle('is-bulk-selected', Boolean(id && selectedNodeIds.has(id)));
  }
  if (el.tableBody) {
    for (const tr of el.tableBody.querySelectorAll('tr[data-node-id]')) {
      tr.classList.toggle('is-bulk-selected', selectedNodeIds.has(tr.dataset.nodeId));
    }
  }
  updateBulkBar();
}

function clearSelection() {
  if (selectedNodeIds.size === 0) return;
  selectedNodeIds.clear();
  lastSelectedNodeId = null;
  syncSelectionVisuals();
}

function toggleNodeSelection(nodeId, { shiftKey = false } = {}) {
  if (!nodeId || nodeId === store.state.rootId || !store.getNode(nodeId)) return;
  if (shiftKey && lastSelectedNodeId) {
    const order = getRenderedNodeOrder();
    const a = order.indexOf(lastSelectedNodeId);
    const b = order.indexOf(nodeId);
    if (a !== -1 && b !== -1) {
      const [start, end] = a < b ? [a, b] : [b, a];
      for (let i = start; i <= end; i += 1) {
        selectedNodeIds.add(order[i]);
      }
      lastSelectedNodeId = nodeId;
      syncSelectionVisuals();
      return;
    }
  }
  if (selectedNodeIds.has(nodeId)) {
    selectedNodeIds.delete(nodeId);
  } else {
    selectedNodeIds.add(nodeId);
  }
  lastSelectedNodeId = nodeId;
  syncSelectionVisuals();
}

function handleBulletClick(e, nodeId) {
  e.stopPropagation();
  if (e.metaKey || e.ctrlKey || e.shiftKey || selectedNodeIds.size > 0) {
    toggleNodeSelection(nodeId, { shiftKey: e.shiftKey });
    return;
  }
  store.setZoom(nodeId);
}

function handleWikiLinkClick(title) {
  const res = store.openOrCreateConcept(title);
  if (!res) return;
  setSearchQuery('');
  store.setZoom(res.node.id);
  if (res.created) {
    showToast(`Created blank concept “${res.node.text}” under Concepts`);
  }
}

function richTextOpts(query = '') {
  return {
    query,
    onTagClick: (tag) => setSearchQuery(tag),
    onWikiClick: (title) => handleWikiLinkClick(title),
    wikiExists: (title) => Boolean(store.findNodeByTitle(title)),
  };
}

// ==========================================================================
// Backlinks & Unlinked Mentions Panel
// ==========================================================================

function renderBacklinks() {
  const zoomNode = store.getZoomNode();
  if (!zoomNode || zoomNode.id === store.state.rootId) {
    el.backlinksSection.hidden = true;
    return;
  }

  const title = plainPreview(zoomNode.text).trim();
  const backlinks = store.getBacklinks(zoomNode.id);
  const unlinked = store.getUnlinkedMentions(zoomNode.id);

  if (!backlinks.length && !unlinked.length) {
    el.backlinksSection.hidden = true;
    return;
  }

  el.backlinksSection.hidden = false;
  el.backlinksTitle.textContent = `Linked references (${backlinks.length})`;
  el.backlinksList.textContent = '';

  if (!backlinks.length) {
    const empty = document.createElement('li');
    empty.className = 'muted';
    empty.style.fontSize = '13px';
    empty.textContent = title
      ? `No bullets link to [[${title}]] yet.`
      : 'No linked references yet.';
    el.backlinksList.appendChild(empty);
  } else {
    for (const { node, breadcrumbs } of backlinks) {
      el.backlinksList.appendChild(createBacklinkCard(node, breadcrumbs, { unlinkedTitle: null }));
    }
  }

  if (unlinked.length) {
    el.unlinkedDetails.hidden = false;
    el.unlinkedSummary.textContent = `Unlinked mentions (${unlinked.length})`;
    el.unlinkedList.textContent = '';
    for (const { node, breadcrumbs } of unlinked) {
      el.unlinkedList.appendChild(createBacklinkCard(node, breadcrumbs, { unlinkedTitle: title }));
    }
  } else {
    el.unlinkedDetails.hidden = true;
    el.unlinkedList.textContent = '';
  }
}

function createBacklinkCard(node, breadcrumbs, { unlinkedTitle = null } = {}) {
  const li = document.createElement('li');
  li.className = 'backlink-card';
  li.addEventListener('click', () => {
    setSearchQuery('');
    store.setZoom(node.id);
  });

  const top = document.createElement('div');
  top.className = 'backlink-top';

  const path = document.createElement('div');
  path.className = 'backlink-path';
  path.textContent =
    breadcrumbs.map((b) => plainPreview(b.text) || 'Home').join(' › ') || 'Home';
  top.appendChild(path);

  if (unlinkedTitle) {
    const linkBtn = document.createElement('button');
    linkBtn.type = 'button';
    linkBtn.className = 'backlink-link-btn';
    linkBtn.textContent = 'Link';
    linkBtn.title = `Convert mention to [[${unlinkedTitle}]]`;
    linkBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (store.linkMentionInNode(node.id, unlinkedTitle)) {
        showToast(`Linked mention to [[${unlinkedTitle}]]`);
      }
    });
    top.appendChild(linkBtn);
  }

  li.appendChild(top);

  const textEl = document.createElement('div');
  textEl.className = 'backlink-text';
  renderRichText(textEl, node.text, richTextOpts(''));
  li.appendChild(textEl);

  if (node.note) {
    const noteEl = document.createElement('div');
    noteEl.className = 'backlink-note';
    renderRichText(noteEl, node.note, richTextOpts(''));
    li.appendChild(noteEl);
  }

  return li;
}

// ==========================================================================
// Inline [[Wiki-Link]] Fuzzy Suggestion Picker
// ==========================================================================

function findWikiQueryAtCursor(textarea) {
  const pos = textarea.selectionStart ?? 0;
  if (pos !== (textarea.selectionEnd ?? pos)) return null;
  const before = textarea.value.slice(0, pos);
  const openIdx = before.lastIndexOf('[[');
  if (openIdx === -1) return null;
  const between = before.slice(openIdx + 2);
  // Abort if already closed or spans multiple lines
  if (between.includes(']]') || between.includes('\n')) return null;
  return { startIdx: openIdx, query: between };
}

function getWikiSuggestions(query, excludeNodeId) {
  const q = (query || '').trim();
  const qLower = q.toLowerCase();
  const candidates = [];
  const seenLower = new Set();

  // 1. Existing outline nodes
  for (const node of Object.values(store.state.nodes)) {
    if (node.id === store.state.rootId || node.id === excludeNodeId) continue;
    const title = plainPreview(node.text).trim();
    if (!title) continue;
    const key = title.toLowerCase();
    if (seenLower.has(key)) continue;
    const score = fuzzyMatchScore(q, title);
    if (score <= 0) continue;
    seenLower.add(key);
    candidates.push({
      kind: 'node',
      title,
      nodeId: node.id,
      sub: store
        .getBreadcrumbs(node.id)
        .slice(0, -1)
        .map((b) => plainPreview(b.text) || 'Home')
        .join(' › '),
      badge: 'Node',
      score,
    });
  }

  // 2. Existing [[concept]] references not yet backed by a node (prevents duplicate spellings!)
  for (const ref of store.getAllWikiReferences()) {
    const key = ref.title.toLowerCase();
    if (seenLower.has(key)) continue;
    const score = fuzzyMatchScore(q, ref.title);
    if (score <= 0) continue;
    seenLower.add(key);
    candidates.push({
      kind: 'ref',
      title: ref.title,
      sub: `Already linked ${ref.count}× (click link to create node)`,
      badge: 'Existing',
      score: score - 5,
    });
  }

  candidates.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title));
  const top = candidates.slice(0, 7);

  // 3. Offer creating a new concept if query is non-empty and not an exact match
  if (q && !seenLower.has(qLower)) {
    top.push({
      kind: 'create',
      title: q,
      sub: 'Insert link (creates blank node under Concepts when clicked)',
      badge: '+ New',
      score: 0,
    });
  }

  return top;
}

function updateWikiPicker(textarea, nodeId, field) {
  const match = findWikiQueryAtCursor(textarea);
  if (!match) {
    closeWikiPicker();
    return;
  }

  closeSlashPicker();
  closeMentionPicker();
  closeTagPicker();
  const items = getWikiSuggestions(match.query, nodeId);
  if (!items.length) {
    closeWikiPicker();
    return;
  }

  wikiPickerState = {
    textarea,
    nodeId,
    field,
    startIdx: match.startIdx,
    query: match.query,
    items,
    index: 0,
  };

  renderWikiPicker(match.query);
  positionWikiPicker(textarea);
}

function renderWikiPicker(query) {
  if (!wikiPickerState) return;
  el.wikiPicker.textContent = '';

  const hint = document.createElement('div');
  hint.className = 'wiki-picker-hint';
  hint.textContent = query ? `Suggestions for “${query}”` : 'Link to existing concept or type a name';
  el.wikiPicker.appendChild(hint);

  wikiPickerState.items.forEach((item, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `wiki-picker-item${idx === wikiPickerState.index ? ' is-selected' : ''}`;
    btn.setAttribute('role', 'option');
    btn.setAttribute('aria-selected', String(idx === wikiPickerState.index));

    const main = document.createElement('div');
    main.className = 'wiki-picker-main';
    const title = document.createElement('div');
    title.className = 'wiki-picker-title';
    title.textContent = item.kind === 'create' ? `Create “${item.title}”` : item.title;
    main.appendChild(title);
    if (item.sub) {
      const sub = document.createElement('div');
      sub.className = 'wiki-picker-sub';
      sub.textContent = item.sub;
      main.appendChild(sub);
    }

    const badge = document.createElement('span');
    badge.className = `wiki-picker-badge${item.kind === 'create' ? ' is-create' : ''}`;
    badge.textContent = item.badge;

    btn.append(main, badge);

    btn.addEventListener('mousedown', (e) => {
      // Prevent textarea blur before selection runs
      e.preventDefault();
    });
    btn.addEventListener('mouseenter', () => {
      if (!wikiPickerState) return;
      wikiPickerState.index = idx;
      highlightWikiPicker();
    });
    btn.addEventListener('click', () => {
      acceptWikiSuggestion(item);
    });

    el.wikiPicker.appendChild(btn);
  });

  el.wikiPicker.hidden = false;
}

function highlightWikiPicker() {
  if (!wikiPickerState) return;
  const btns = el.wikiPicker.querySelectorAll('.wiki-picker-item');
  btns.forEach((b, i) => {
    const active = i === wikiPickerState.index;
    b.classList.toggle('is-selected', active);
    b.setAttribute('aria-selected', String(active));
    if (active) b.scrollIntoView({ block: 'nearest' });
  });
}

function positionWikiPicker(textarea) {
  const rect = textarea.getBoundingClientRect();
  const pickerW = Math.min(340, window.innerWidth - 24);
  let left = Math.min(rect.left, window.innerWidth - pickerW - 12);
  left = Math.max(12, left);
  const pickerH = el.wikiPicker.offsetHeight || 220;
  let top = rect.bottom + 6;
  if (top + pickerH > window.innerHeight - 12 && rect.top - pickerH - 6 > 12) {
    top = rect.top - pickerH - 6;
  }
  el.wikiPicker.style.left = `${left}px`;
  el.wikiPicker.style.top = `${top}px`;
}

function acceptWikiSuggestion(item) {
  if (!wikiPickerState || !item) return;
  const { textarea, nodeId, field, startIdx } = wikiPickerState;
  const cursor = textarea.selectionStart ?? textarea.value.length;
  const before = textarea.value.slice(0, startIdx);
  let after = textarea.value.slice(cursor);
  // Consume an immediately following auto-closed `]]` if present
  if (after.startsWith(']]')) after = after.slice(2);

  const insertion = `[[${item.title}]]`;
  const needsSpace = after.length === 0 || !/^\s/.test(after);
  const nextVal = `${before}${insertion}${needsSpace ? ' ' : ''}${after}`;
  const nextCaret = before.length + insertion.length + (needsSpace ? 1 : 0);

  textarea.value = nextVal;
  textarea.setSelectionRange(nextCaret, nextCaret);
  if (field === 'note') {
    store.updateNote(nodeId, nextVal);
  } else {
    store.updateText(nodeId, nextVal);
  }
  autoResizeTextarea(textarea);
  closeWikiPicker();
  textarea.focus();
}

function closeWikiPicker() {
  wikiPickerState = null;
  if (el.wikiPicker) el.wikiPicker.hidden = true;
}

function handleWikiPickerKeydown(e) {
  if (!wikiPickerState || el.wikiPicker.hidden) return false;
  const count = wikiPickerState.items.length;
  if (!count) return false;

  if (e.key === 'ArrowDown') {
    e.preventDefault();
    wikiPickerState.index = (wikiPickerState.index + 1) % count;
    highlightWikiPicker();
    return true;
  }
  if (e.key === 'ArrowUp') {
    e.preventDefault();
    wikiPickerState.index = (wikiPickerState.index - 1 + count) % count;
    highlightWikiPicker();
    return true;
  }
  if (e.key === 'Enter' || e.key === 'Tab') {
    e.preventDefault();
    acceptWikiSuggestion(wikiPickerState.items[wikiPickerState.index]);
    return true;
  }
  if (e.key === 'Escape') {
    e.preventDefault();
    closeWikiPicker();
    return true;
  }
  return false;
}

// ==========================================================================
// Inline Slash Command Picker (`/today`, `/time`, `/concept`, etc.)
// ==========================================================================

function findSlashQueryAtCursor(textarea) {
  const pos = textarea.selectionStart ?? 0;
  if (pos !== (textarea.selectionEnd ?? pos)) return null;
  const before = textarea.value.slice(0, pos);
  const m = /(?:^|[\s(])\/([a-zA-Z]*)$/.exec(before);
  if (!m) return null;
  const query = m[1] || '';
  const startIdx = pos - query.length - 1;
  // Don't trigger inside URLs (e.g. https://...)
  if (startIdx > 0 && before[startIdx - 1] === '/') return null;
  return { startIdx, query };
}

function getSlashCommands(query) {
  const q = (query || '').trim().toLowerCase();
  const now = new Date();
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const todayIso = formatIsoDate(now);
  const tomorrowIso = formatIsoDate(tomorrow);
  const timeStr = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const journalTitle = formatJournalTitle(now);

  const all = [
    { id: 'today', title: 'Today journal link', sub: `Insert [[${journalTitle}]]`, insert: `[[${journalTitle}]] ` },
    { id: 'date', title: 'Due today', sub: `Insert @${todayIso}`, insert: `@${todayIso} ` },
    { id: 'tomorrow', title: 'Due tomorrow', sub: `Insert @${tomorrowIso}`, insert: `@${tomorrowIso} ` },
    { id: 'time', title: 'Current time', sub: `Insert ${timeStr}`, insert: `${timeStr} ` },
    { id: 'concept', title: 'Link concept', sub: 'Open [[wiki-link]] suggestions', insert: '[[', openWiki: true },
    { id: 'table', title: 'Inline table', sub: 'Insert an editable 3×2 Markdown table', action: 'table' },
    { id: 'note', title: 'Add / edit note', sub: 'Open note field on this bullet', action: 'note' },
    { id: 'done', title: 'Toggle complete', sub: 'Check off this bullet', action: 'done' },
    { id: 'star', title: 'Toggle star', sub: 'Pin bullet to sidebar', action: 'star' },
  ];

  if (!q) return all;
  return all.filter(
    (c) => c.id.includes(q) || c.title.toLowerCase().includes(q) || c.sub.toLowerCase().includes(q)
  );
}

function updateSlashPicker(textarea, nodeId, field) {
  if (wikiPickerState) {
    closeSlashPicker();
    return;
  }
  const match = findSlashQueryAtCursor(textarea);
  if (!match) {
    closeSlashPicker();
    return;
  }
  closeMentionPicker();
  const items = getSlashCommands(match.query);
  if (!items.length) {
    closeSlashPicker();
    return;
  }
  slashPickerState = {
    textarea,
    nodeId,
    field,
    startIdx: match.startIdx,
    query: match.query,
    items,
    index: 0,
  };
  renderSlashPicker();
  positionPopoverUnder(el.slashPicker, textarea);
}

function positionPopoverUnder(popover, textarea) {
  const rect = textarea.getBoundingClientRect();
  const w = Math.min(320, window.innerWidth - 24);
  let left = Math.min(rect.left, window.innerWidth - w - 12);
  left = Math.max(12, left);
  const h = popover.offsetHeight || 220;
  let top = rect.bottom + 6;
  if (top + h > window.innerHeight - 12 && rect.top - h - 6 > 12) {
    top = rect.top - h - 6;
  }
  popover.style.left = `${left}px`;
  popover.style.top = `${top}px`;
}

function renderSlashPicker() {
  if (!slashPickerState) return;
  el.slashPicker.textContent = '';

  const hint = document.createElement('div');
  hint.className = 'wiki-picker-hint';
  hint.textContent = 'Quick insert';
  el.slashPicker.appendChild(hint);

  slashPickerState.items.forEach((item, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `wiki-picker-item${idx === slashPickerState.index ? ' is-selected' : ''}`;
    btn.setAttribute('role', 'option');
    btn.setAttribute('aria-selected', String(idx === slashPickerState.index));

    const main = document.createElement('div');
    main.className = 'wiki-picker-main';
    const title = document.createElement('div');
    title.className = 'wiki-picker-title';
    title.textContent = `/${item.id} — ${item.title}`;
    const sub = document.createElement('div');
    sub.className = 'wiki-picker-sub';
    sub.textContent = item.sub;
    main.append(title, sub);
    btn.appendChild(main);

    btn.addEventListener('mousedown', (e) => e.preventDefault());
    btn.addEventListener('mouseenter', () => {
      if (!slashPickerState) return;
      slashPickerState.index = idx;
      highlightSlashPicker();
    });
    btn.addEventListener('click', () => acceptSlashCommand(item));

    el.slashPicker.appendChild(btn);
  });

  el.slashPicker.hidden = false;
}

function highlightSlashPicker() {
  if (!slashPickerState) return;
  const btns = el.slashPicker.querySelectorAll('.wiki-picker-item');
  btns.forEach((b, i) => {
    const active = i === slashPickerState.index;
    b.classList.toggle('is-selected', active);
    b.setAttribute('aria-selected', String(active));
    if (active) b.scrollIntoView({ block: 'nearest' });
  });
}

function acceptSlashCommand(item) {
  if (!slashPickerState || !item) return;
  const { textarea, nodeId, field, startIdx } = slashPickerState;
  const cursor = textarea.selectionStart ?? textarea.value.length;
  const before = textarea.value.slice(0, startIdx);
  const after = textarea.value.slice(cursor);
  const insertText = item.insert || '';
  const nextVal = `${before}${insertText}${after}`;
  const nextCaret = before.length + insertText.length;

  textarea.value = nextVal;
  textarea.setSelectionRange(nextCaret, nextCaret);
  if (field === 'note') {
    store.updateNote(nodeId, nextVal);
  } else {
    store.updateText(nodeId, nextVal);
  }
  autoResizeTextarea(textarea);
  closeSlashPicker();

  if (item.action === 'note') {
    focusNodeField(nodeId, 'note', 'end');
    return;
  }
  if (item.action === 'table') {
    const template = gridToMarkdownTable([
      ['Column 1', 'Column 2', 'Column 3'],
      ['', '', ''],
      ['', '', ''],
    ]);
    const current = store.getNode(nodeId)?.note || '';
    const nextNote = current.trim() ? `${current.trimEnd()}\n\n${template}` : template;
    store.updateNote(nodeId, nextNote);
    renderAll();
    showToast('Inserted inline table — click any cell to edit');
    return;
  }
  if (item.action === 'done') {
    store.toggleComplete(nodeId);
    focusNodeField(nodeId, 'text', nextCaret);
    return;
  }
  if (item.action === 'star') {
    store.toggleStar(nodeId);
    focusNodeField(nodeId, 'text', nextCaret);
    return;
  }
  textarea.focus();
  if (item.openWiki) {
    updateWikiPicker(textarea, nodeId, field);
  }
}

function closeSlashPicker() {
  slashPickerState = null;
  if (el.slashPicker) el.slashPicker.hidden = true;
}

function handleSlashPickerKeydown(e) {
  if (!slashPickerState || el.slashPicker.hidden) return false;
  const count = slashPickerState.items.length;
  if (!count) return false;

  if (e.key === 'ArrowDown') {
    e.preventDefault();
    slashPickerState.index = (slashPickerState.index + 1) % count;
    highlightSlashPicker();
    return true;
  }
  if (e.key === 'ArrowUp') {
    e.preventDefault();
    slashPickerState.index = (slashPickerState.index - 1 + count) % count;
    highlightSlashPicker();
    return true;
  }
  if (e.key === 'Enter' || e.key === 'Tab') {
    e.preventDefault();
    acceptSlashCommand(slashPickerState.items[slashPickerState.index]);
    return true;
  }
  if (e.key === 'Escape') {
    e.preventDefault();
    closeSlashPicker();
    return true;
  }
  return false;
}

// ==========================================================================
// Smart Wrap Selection (`*`, `` ` ``, `~`, `[`, `(`, `"`)
// ==========================================================================

const WRAP_PAIRS = {
  '[': ['[[', ']]'],
  '*': ['*', '*'],
  '`': ['`', '`'],
  '~': ['~~', '~~'],
  '=': ['==', '=='],
  '(': ['(', ')'],
  '"': ['"', '"'],
};

const FORMAT_BAR_WRAPS = {
  bold: ['**', '**'],
  italic: ['*', '*'],
  strike: ['~~', '~~'],
  highlight: ['==', '=='],
  code: ['`', '`'],
  wiki: ['[[', ']]'],
};

function updateFormatBar(textarea, nodeId, field) {
  const start = textarea.selectionStart ?? 0;
  const end = textarea.selectionEnd ?? 0;
  if (start === end || wikiPickerState || slashPickerState || mentionPickerState) {
    hideFormatBar();
    return;
  }
  formatBarTarget = { textarea, nodeId, field };
  el.formatBar.hidden = false;
  const rect = textarea.getBoundingClientRect();
  const barW = el.formatBar.offsetWidth || 220;
  const barH = el.formatBar.offsetHeight || 34;
  let left = rect.left + Math.min(rect.width / 4, 80);
  left = Math.max(10, Math.min(left, window.innerWidth - barW - 10));
  let top = rect.top - barH - 8;
  if (top < 10) top = rect.bottom + 8;
  el.formatBar.style.left = `${left}px`;
  el.formatBar.style.top = `${top}px`;
}

function hideFormatBar() {
  formatBarTarget = null;
  if (el.formatBar) el.formatBar.hidden = true;
}

el.formatBar.addEventListener('mousedown', (e) => {
  // Keep text selection alive when clicking toolbar buttons
  if (e.target.closest('button[data-fmt]')) e.preventDefault();
});

el.formatBar.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-fmt]');
  if (!btn || !formatBarTarget) return;
  const pair = FORMAT_BAR_WRAPS[btn.dataset.fmt];
  if (!pair) return;
  const { textarea, nodeId, field } = formatBarTarget;
  const start = textarea.selectionStart ?? 0;
  const end = textarea.selectionEnd ?? 0;
  if (start === end) {
    hideFormatBar();
    return;
  }
  const [open, close] = pair;
  const selected = textarea.value.slice(start, end);
  // Toggle off cleanly if selection is already wrapped with the exact same markers
  let nextVal;
  let nextStart;
  let nextEnd;
  if (
    start >= open.length &&
    textarea.value.slice(start - open.length, start) === open &&
    textarea.value.slice(end, end + close.length) === close
  ) {
    nextVal =
      textarea.value.slice(0, start - open.length) +
      selected +
      textarea.value.slice(end + close.length);
    nextStart = start - open.length;
    nextEnd = end - open.length;
  } else {
    nextVal = `${textarea.value.slice(0, start)}${open}${selected}${close}${textarea.value.slice(end)}`;
    nextStart = start + open.length;
    nextEnd = end + open.length;
  }
  textarea.value = nextVal;
  textarea.setSelectionRange(nextStart, nextEnd);
  if (field === 'note') {
    store.updateNote(nodeId, nextVal);
  } else {
    store.updateText(nodeId, nextVal);
  }
  autoResizeTextarea(textarea);
  textarea.focus();
  updateFormatBar(textarea, nodeId, field);
});

function handleSmartWrap(e, nodeId, input, field) {
  if (e.metaKey || e.ctrlKey || e.altKey) return false;
  const pair = WRAP_PAIRS[e.key];
  if (!pair) return false;
  const start = input.selectionStart ?? 0;
  const end = input.selectionEnd ?? 0;
  if (start === end) return false; // Only wrap when text is selected

  e.preventDefault();
  const [open, close] = pair;
  const selected = input.value.slice(start, end);
  const nextVal = `${input.value.slice(0, start)}${open}${selected}${close}${input.value.slice(end)}`;
  input.value = nextVal;
  // Keep inner text selected so pressing `*` twice yields `**text**`!
  input.setSelectionRange(start + open.length, end + open.length);
  if (field === 'note') {
    store.updateNote(nodeId, nextVal);
  } else {
    store.updateText(nodeId, nextVal);
  }
  autoResizeTextarea(input);
  return true;
}

// ==========================================================================
// Inline @Mention Suggestion Picker
// ==========================================================================

function findMentionQueryAtCursor(textarea) {
  const pos = textarea.selectionStart ?? 0;
  if (pos !== (textarea.selectionEnd ?? pos)) return null;
  const before = textarea.value.slice(0, pos);
  const m = /(?:^|[\s(])@([a-zA-Z0-9][\w-]*|[a-zA-Z0-9]?)$/.exec(before);
  if (!m) return null;
  const query = m[1] || '';
  if (/^\d{4}-/.test(query)) return null; // leave @YYYY-MM-DD dates alone
  const startIdx = pos - query.length - 1;
  return { startIdx, query };
}

function updateMentionPicker(textarea, nodeId, field) {
  if (wikiPickerState || slashPickerState) {
    closeMentionPicker();
    return;
  }
  const match = findMentionQueryAtCursor(textarea);
  if (!match) {
    closeMentionPicker();
    return;
  }
  closeTagPicker();
  const qLower = match.query.toLowerCase();
  const cursorEnd = textarea.selectionStart ?? textarea.value.length;
  const mentions = store.getMentions({
    exclude: { nodeId, field, startIdx: match.startIdx, endIdx: cursorEnd },
  });
  const matched = mentions
    .map((m) => {
      const score = fuzzyMatchScore(match.query, m.mention.slice(1));
      return { ...m, score, isTypo: Boolean(qLower) && score > 0 && score <= 360 };
    })
    .filter((m) => !match.query || m.score > 0)
    .sort((a, b) => b.score - a.score || b.count - a.count)
    .slice(0, 7);

  if (!matched.length) {
    closeMentionPicker();
    return;
  }

  const exactExists = qLower && mentions.some((m) => m.mention.toLowerCase() === `@${qLower}`);
  const items = [...matched];
  if (qLower && !exactExists) {
    items.push({ mention: `@${match.query}`, count: 0, isCreate: true });
  }

  mentionPickerState = {
    textarea,
    nodeId,
    field,
    startIdx: match.startIdx,
    query: match.query,
    items,
    index: 0,
  };
  renderMentionPicker();
  positionPopoverUnder(el.mentionPicker, textarea);
}

function renderMentionPicker() {
  if (!mentionPickerState) return;
  el.mentionPicker.textContent = '';

  const hasTypo = mentionPickerState.items.some((it) => it.isTypo);
  const hint = document.createElement('div');
  hint.className = 'wiki-picker-hint';
  hint.textContent = hasTypo ? 'People / @mentions — did you mean one of these?' : 'People / @mentions';
  el.mentionPicker.appendChild(hint);

  mentionPickerState.items.forEach((item, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `wiki-picker-item${idx === mentionPickerState.index ? ' is-selected' : ''}${item.isCreate ? ' is-create' : ''}`;
    btn.setAttribute('role', 'option');
    btn.setAttribute('aria-selected', String(idx === mentionPickerState.index));

    const main = document.createElement('div');
    main.className = 'wiki-picker-main';
    const title = document.createElement('div');
    title.className = 'wiki-picker-title';
    title.textContent = item.isCreate ? `Create new ${item.mention}` : item.mention;
    main.appendChild(title);

    const badge = document.createElement('span');
    if (item.isCreate) {
      badge.className = 'wiki-picker-badge';
      badge.textContent = 'New';
    } else if (item.isTypo) {
      badge.className = 'wiki-picker-badge is-similar';
      badge.textContent = `Similar · ${item.count}×`;
    } else {
      badge.className = 'wiki-picker-badge';
      badge.textContent = `${item.count}×`;
    }

    btn.append(main, badge);
    btn.addEventListener('mousedown', (e) => e.preventDefault());
    btn.addEventListener('mouseenter', () => {
      if (!mentionPickerState) return;
      mentionPickerState.index = idx;
      highlightMentionPicker();
    });
    btn.addEventListener('click', () => acceptMentionSuggestion(item));
    el.mentionPicker.appendChild(btn);
  });

  el.mentionPicker.hidden = false;
}

function highlightMentionPicker() {
  if (!mentionPickerState) return;
  const btns = el.mentionPicker.querySelectorAll('.wiki-picker-item');
  btns.forEach((b, i) => {
    const active = i === mentionPickerState.index;
    b.classList.toggle('is-selected', active);
    b.setAttribute('aria-selected', String(active));
    if (active) b.scrollIntoView({ block: 'nearest' });
  });
}

function acceptMentionSuggestion(item) {
  if (!mentionPickerState || !item) return;
  const { textarea, nodeId, field, startIdx } = mentionPickerState;
  const cursor = textarea.selectionStart ?? textarea.value.length;
  const before = textarea.value.slice(0, startIdx);
  const after = textarea.value.slice(cursor);
  const needsSpace = after.length === 0 || !/^\s/.test(after);
  const nextVal = `${before}${item.mention}${needsSpace ? ' ' : ''}${after}`;
  const nextCaret = before.length + item.mention.length + (needsSpace ? 1 : 0);

  textarea.value = nextVal;
  textarea.setSelectionRange(nextCaret, nextCaret);
  if (field === 'note') {
    store.updateNote(nodeId, nextVal);
  } else if (field === 'text') {
    store.updateText(nodeId, nextVal);
  }
  if (field !== 'capture') autoResizeTextarea(textarea);
  closeMentionPicker();
  textarea.focus();
}

function closeMentionPicker() {
  mentionPickerState = null;
  if (el.mentionPicker) el.mentionPicker.hidden = true;
}

function handleMentionPickerKeydown(e) {
  if (!mentionPickerState || el.mentionPicker.hidden) return false;
  const count = mentionPickerState.items.length;
  if (!count) return false;

  if (e.key === 'ArrowDown') {
    e.preventDefault();
    mentionPickerState.index = (mentionPickerState.index + 1) % count;
    highlightMentionPicker();
    return true;
  }
  if (e.key === 'ArrowUp') {
    e.preventDefault();
    mentionPickerState.index = (mentionPickerState.index - 1 + count) % count;
    highlightMentionPicker();
    return true;
  }
  if (e.key === 'Enter' || e.key === 'Tab') {
    e.preventDefault();
    acceptMentionSuggestion(mentionPickerState.items[mentionPickerState.index]);
    return true;
  }
  if (e.key === 'Escape') {
    e.preventDefault();
    closeMentionPicker();
    return true;
  }
  return false;
}

// ==========================================================================
// Inline #Tag Suggestion Picker (Typo-Tolerant to Prevent Duplicate Spellings)
// ==========================================================================

function findTagQueryAtCursor(textarea) {
  const pos = textarea.selectionStart ?? 0;
  if (pos !== (textarea.selectionEnd ?? pos)) return null;
  const before = textarea.value.slice(0, pos);
  const m = /(?:^|[\s(])#([a-zA-Z0-9][\w-]*|[a-zA-Z0-9]?)$/.exec(before);
  if (!m) return null;
  const query = m[1] || '';
  const startIdx = pos - query.length - 1;
  return { startIdx, query };
}

function updateTagPicker(textarea, nodeId, field) {
  if (wikiPickerState || slashPickerState || !el.tagPicker) {
    closeTagPicker();
    return;
  }
  const match = findTagQueryAtCursor(textarea);
  if (!match) {
    closeTagPicker();
    return;
  }
  closeMentionPicker();

  const qLower = match.query.toLowerCase();
  const cursorEnd = textarea.selectionStart ?? textarea.value.length;
  const tags = store.getTags({
    exclude: { nodeId, field, startIdx: match.startIdx, endIdx: cursorEnd },
  });
  const matched = tags
    .map((t) => {
      const score = fuzzyMatchScore(match.query, t.tag.slice(1));
      return { ...t, score, isTypo: Boolean(qLower) && score > 0 && score <= 360 };
    })
    .filter((t) => !match.query || t.score > 0)
    .sort((a, b) => b.score - a.score || b.count - a.count)
    .slice(0, 7);

  if (!matched.length) {
    closeTagPicker();
    return;
  }

  const exactExists = qLower && tags.some((t) => t.tag.toLowerCase() === `#${qLower}`);
  const items = [...matched];
  if (qLower && !exactExists) {
    items.push({ tag: `#${match.query}`, count: 0, isCreate: true });
  }

  tagPickerState = {
    textarea,
    nodeId,
    field,
    startIdx: match.startIdx,
    query: match.query,
    items,
    index: 0,
  };
  renderTagPicker();
  positionPopoverUnder(el.tagPicker, textarea);
}

function renderTagPicker() {
  if (!tagPickerState || !el.tagPicker) return;
  el.tagPicker.textContent = '';

  const hasTypo = tagPickerState.items.some((it) => it.isTypo);
  const hint = document.createElement('div');
  hint.className = 'wiki-picker-hint';
  hint.textContent = hasTypo ? 'Existing #tags — did you mean one of these?' : 'Existing #tags';
  el.tagPicker.appendChild(hint);

  tagPickerState.items.forEach((item, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `wiki-picker-item${idx === tagPickerState.index ? ' is-selected' : ''}${item.isCreate ? ' is-create' : ''}`;
    btn.setAttribute('role', 'option');
    btn.setAttribute('aria-selected', String(idx === tagPickerState.index));

    const main = document.createElement('div');
    main.className = 'wiki-picker-main';
    const title = document.createElement('div');
    title.className = 'wiki-picker-title';
    title.textContent = item.isCreate ? `Create new ${item.tag}` : item.tag;
    main.appendChild(title);

    const badge = document.createElement('span');
    if (item.isCreate) {
      badge.className = 'wiki-picker-badge';
      badge.textContent = 'New';
    } else if (item.isTypo) {
      badge.className = 'wiki-picker-badge is-similar';
      badge.textContent = `Similar · ${item.count}×`;
    } else {
      badge.className = 'wiki-picker-badge';
      badge.textContent = `${item.count}×`;
    }

    btn.append(main, badge);
    btn.addEventListener('mousedown', (e) => e.preventDefault());
    btn.addEventListener('mouseenter', () => {
      if (!tagPickerState) return;
      tagPickerState.index = idx;
      highlightTagPicker();
    });
    btn.addEventListener('click', () => acceptTagSuggestion(item));
    el.tagPicker.appendChild(btn);
  });

  el.tagPicker.hidden = false;
}

function highlightTagPicker() {
  if (!tagPickerState || !el.tagPicker) return;
  const btns = el.tagPicker.querySelectorAll('.wiki-picker-item');
  btns.forEach((b, i) => {
    const active = i === tagPickerState.index;
    b.classList.toggle('is-selected', active);
    b.setAttribute('aria-selected', String(active));
    if (active) b.scrollIntoView({ block: 'nearest' });
  });
}

function acceptTagSuggestion(item) {
  if (!tagPickerState || !item) return;
  const { textarea, nodeId, field, startIdx } = tagPickerState;
  const cursor = textarea.selectionStart ?? textarea.value.length;
  const before = textarea.value.slice(0, startIdx);
  const after = textarea.value.slice(cursor);
  const needsSpace = after.length === 0 || !/^\s/.test(after);
  const nextVal = `${before}${item.tag}${needsSpace ? ' ' : ''}${after}`;
  const nextCaret = before.length + item.tag.length + (needsSpace ? 1 : 0);

  textarea.value = nextVal;
  textarea.setSelectionRange(nextCaret, nextCaret);
  if (field === 'note') {
    store.updateNote(nodeId, nextVal);
  } else if (field === 'text') {
    store.updateText(nodeId, nextVal);
  }
  if (field !== 'capture') autoResizeTextarea(textarea);
  closeTagPicker();
  textarea.focus();
}

function closeTagPicker() {
  tagPickerState = null;
  if (el.tagPicker) el.tagPicker.hidden = true;
}

function handleTagPickerKeydown(e) {
  if (!tagPickerState || !el.tagPicker || el.tagPicker.hidden) return false;
  const count = tagPickerState.items.length;
  if (!count) return false;

  if (e.key === 'ArrowDown') {
    e.preventDefault();
    tagPickerState.index = (tagPickerState.index + 1) % count;
    highlightTagPicker();
    return true;
  }
  if (e.key === 'ArrowUp') {
    e.preventDefault();
    tagPickerState.index = (tagPickerState.index - 1 + count) % count;
    highlightTagPicker();
    return true;
  }
  if (e.key === 'Enter' || e.key === 'Tab') {
    e.preventDefault();
    acceptTagSuggestion(tagPickerState.items[tagPickerState.index]);
    return true;
  }
  if (e.key === 'Escape') {
    e.preventDefault();
    closeTagPicker();
    return true;
  }
  return false;
}

// ==========================================================================
// Smart Paste (URL Wrap on Selection + Multi-Line Paste-to-Outline)
// ==========================================================================

function handleSmartPaste(e, nodeId, input, field = 'text') {
  const plain = e.clipboardData?.getData('text/plain') || '';
  const html = e.clipboardData?.getData('text/html') || '';
  if (!plain && !html) return;

  const start = input.selectionStart ?? 0;
  const end = input.selectionEnd ?? 0;
  const trimmed = plain.trim();

  // 1. Pasting a URL over selected text -> convert to `[selected text](url)`
  if (start !== end && /^https?:\/\/[^\s]+$/.test(trimmed)) {
    e.preventDefault();
    const label = input.value.slice(start, end);
    const link = `[${label}](${trimmed})`;
    const nextVal = `${input.value.slice(0, start)}${link}${input.value.slice(end)}`;
    input.value = nextVal;
    const caret = start + link.length;
    input.setSelectionRange(caret, caret);
    if (field === 'note') {
      store.updateNote(nodeId, nextVal);
    } else {
      store.updateText(nodeId, nextVal);
    }
    autoResizeTextarea(input);
    showToast('Wrapped selection as link');
    return;
  }

  // 2. Tabular paste (Excel, Google Sheets, Notion, HTML <table>, CSV, Markdown table) -> inline table!
  const grid = parseTabularText(plain, html);
  if (grid) {
    e.preventDefault();
    const mdTable = gridToMarkdownTable(grid);
    const rowCount = grid.length - 1;
    const colCount = grid[0].length;
    const node = store.getNode(nodeId);
    if (!node) return;

    if (field === 'note') {
      const before = input.value.slice(0, start);
      const after = input.value.slice(end);
      const sepBefore = before && !before.endsWith('\n') ? '\n\n' : '';
      const sepAfter = after && !after.startsWith('\n') ? '\n\n' : '';
      const nextNote = `${before}${sepBefore}${mdTable}${sepAfter}${after}`.trim();
      store.updateNote(nodeId, nextNote);
      input.value = nextNote;
      input.blur();
      renderTree();
    } else {
      const existing = node.note || '';
      const nextNote = existing.trim() ? `${existing.trimEnd()}\n\n${mdTable}` : mdTable;
      store.updateNote(nodeId, nextNote);
      renderTree();
      if (!node.text.trim()) {
        focusNodeField(nodeId, 'text', 0);
      }
    }
    showToast(`Pasted inline table (${rowCount} row${rowCount === 1 ? '' : 's'} × ${colCount} col${colCount === 1 ? '' : 's'})`);
    return;
  }

  // Only do multi-line bullet splitting when pasting into bullet title text
  if (field === 'note') return;

  // 3. Multi-line paste -> parse into nested FlowTree bullets!
  if (!plain.includes('\n')) return;

  // Strip stray UI icon lines (e.g. ☆, ★, ⋯, ✓) if copied from rendered button chrome
  let cleanedPlain = plain
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .filter((l) => {
      const t = l.trim();
      return !(t && /^[☆★⋯…✓•◦▪]+$/.test(t) && t !== '...');
    })
    .join('\n');

  // If pasting HTML copied from FlowTree's own outline DOM (even from older cached tabs),
  // rebuild clean indented Markdown directly from `.node-text-view` / `.node-note-view` only.
  if (html && /node-text-view|node-item|node-actions/i.test(html) && typeof DOMParser !== 'undefined') {
    try {
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const items = Array.from(doc.querySelectorAll('li.node-item'));
      if (items.length) {
        const mdLines = [];
        for (const li of items) {
          let depth = 0;
          let p = li.parentElement;
          while (p) {
            if (p.classList?.contains('node-children')) depth += 1;
            p = p.parentElement;
          }
          const row = li.querySelector(':scope > .node-row') || li.firstElementChild;
          const textEl = row?.querySelector('.node-text-view');
          const txt = (textEl?.textContent || '').trim();
          if (!txt) continue;
          const done = row?.classList?.contains('is-completed');
          const pad = '  '.repeat(depth);
          mdLines.push(`${pad}${done ? '- [x] ' : '- '}${txt}`);
          const noteEl = row?.querySelector('.node-note-view');
          const noteTxt = (noteEl?.textContent || '').trim();
          if (noteTxt) {
            for (const nl of noteTxt.split('\n')) {
              mdLines.push(`${pad}  > ${nl}`);
            }
          }
        }
        if (mdLines.length) {
          cleanedPlain = mdLines.join('\n');
        }
      }
    } catch {
      // fall back to cleanedPlain
    }
  }

  const nonEmptyLines = cleanedPlain.split('\n').filter((l) => l.trim());
  if (nonEmptyLines.length < 2) {
    if (nonEmptyLines.length === 1 && cleanedPlain !== plain) {
      e.preventDefault();
      const single = nonEmptyLines[0].replace(/^\s*(?:[-*+]|\d+\.)\s+(?:\[[ xX]\]\s+)?/, '').trim();
      const nextVal = `${input.value.slice(0, start)}${single}${input.value.slice(end)}`;
      input.value = nextVal;
      const caret = start + single.length;
      input.setSelectionRange(caret, caret);
      store.updateText(nodeId, nextVal);
      autoResizeTextarea(input);
    }
    return;
  }

  const forest = parseMarkdown(cleanedPlain);
  if (!forest.length) return;

  e.preventDefault();
  const node = store.getNode(nodeId);
  if (!node) return;

  // If current bullet is empty, replace it with the first pasted bullet & nest/insert the rest
  if (input.value.trim() === '' && node.children.length === 0) {
    const [first, ...rest] = forest;
    store.updateText(nodeId, first.text || '');
    if (first.note) store.updateNote(nodeId, first.note);
    if (first.completed) store.toggleComplete(nodeId);
    if (Array.isArray(first.children) && first.children.length) {
      store.appendForest(nodeId, first.children);
    }
    if (rest.length) {
      const res = store.insertForestAfter(nodeId, rest);
      if (res.lastTopId) focusNodeField(res.lastTopId, 'text', 'end');
      showToast(`Pasted ${res.count + 1} bullets`);
    } else {
      focusNodeField(nodeId, 'text', 'end');
    }
    return;
  }

  const res = store.insertForestAfter(nodeId, forest);
  if (res.lastTopId) focusNodeField(res.lastTopId, 'text', 'end');
  showToast(`Pasted ${res.count} bullets`);
}

function renderBreadcrumbs() {
  const crumbs = store.getBreadcrumbs();
  el.breadcrumbs.textContent = '';

  crumbs.forEach((node, idx) => {
    if (idx > 0) {
      const sep = document.createElement('span');
      sep.className = 'crumb-sep';
      sep.setAttribute('aria-hidden', 'true');
      sep.textContent = '›';
      el.breadcrumbs.appendChild(sep);
    }
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `crumb-btn${idx === crumbs.length - 1 ? ' is-current' : ''}`;
    const label = plainPreview(node.text) || (idx === 0 ? 'Home' : 'Untitled');
    btn.textContent = label;
    btn.title = label;
    btn.addEventListener('click', () => {
      store.setZoom(node.id);
    });
    el.breadcrumbs.appendChild(btn);
  });
}

function renderZoomHeader() {
  const zoomNode = store.getZoomNode();
  const isRoot = zoomNode.id === store.state.rootId;
  el.zoomHeader.textContent = '';

  const titleRow = document.createElement('div');
  titleRow.className = 'zoom-title-row';

  const titleInput = document.createElement('textarea');
  titleInput.className = 'zoom-title-input';
  titleInput.rows = 1;
  titleInput.value = zoomNode.text;
  titleInput.placeholder = isRoot ? 'Home' : 'Untitled bullet';
  titleInput.setAttribute('aria-label', 'Page title');
  titleInput.addEventListener('input', () => {
    store.updateText(zoomNode.id, titleInput.value.replace(/\n/g, ' '));
    if (titleInput.value.includes('\n')) {
      titleInput.value = titleInput.value.replace(/\n/g, ' ');
    }
    autoResizeTextarea(titleInput);
  });
  titleInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const firstId = zoomNode.children[0];
      if (firstId) {
        focusNodeField(firstId, 'text', 0);
      } else {
        const created = store.insertChild(zoomNode.id, 0, '');
        if (created) focusNodeField(created.id, 'text', 0);
      }
    } else if (e.key === 'ArrowDown') {
      const visible = getRenderedNodeOrder();
      if (visible.length) {
        e.preventDefault();
        focusNodeField(visible[0], 'text', 0);
      }
    }
  });
  titleRow.appendChild(titleInput);

  if (!isRoot) {
    const starBtn = document.createElement('button');
    starBtn.type = 'button';
    starBtn.className = `zoom-star-btn${zoomNode.starred ? ' is-starred' : ''}`;
    starBtn.textContent = zoomNode.starred ? '★' : '☆';
    starBtn.title = zoomNode.starred ? 'Unstar' : 'Star';
    starBtn.setAttribute('aria-label', zoomNode.starred ? 'Unstar item' : 'Star item');
    starBtn.addEventListener('click', () => store.toggleStar(zoomNode.id));
    titleRow.appendChild(starBtn);
  }

  if (!isRoot) {
    const graphBtn = document.createElement('button');
    graphBtn.type = 'button';
    graphBtn.className = 'zoom-share-btn';
    graphBtn.title = 'Open sub-graph for this page';
    graphBtn.setAttribute('aria-label', 'Open sub-graph for this page');
    graphBtn.appendChild(createSmallIcon('M6 18a3 3 0 1 0 0 .01M18 6a3 3 0 1 0 0 .01M18 18a3 3 0 1 0 0 .01M8.5 16.5l7-8M9 18h6'));
    const gLabel = document.createElement('span');
    gLabel.className = 'zoom-share-label';
    gLabel.textContent = 'Graph';
    graphBtn.appendChild(gLabel);
    graphBtn.addEventListener('click', () => openConceptGraph({ scope: 'local' }));
    titleRow.appendChild(graphBtn);
  }

  const shareBtn = document.createElement('button');
  shareBtn.type = 'button';
  shareBtn.className = 'zoom-share-btn';
  shareBtn.title = 'Share only this page (read-only)';
  shareBtn.setAttribute('aria-label', 'Share only this page');
  shareBtn.appendChild(createSmallIcon('M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8M16 6l-4-4-4 4M12 2v13'));
  const shareLabel = document.createElement('span');
  shareLabel.className = 'zoom-share-label';
  shareLabel.textContent = 'Share';
  shareBtn.appendChild(shareLabel);
  shareBtn.addEventListener('click', () => openShareDialog(zoomNode.id));
  titleRow.appendChild(shareBtn);

  el.zoomHeader.appendChild(titleRow);

  if (!isRoot || zoomNode.note) {
    const noteInput = document.createElement('textarea');
    noteInput.className = 'zoom-note-input';
    noteInput.rows = 1;
    noteInput.value = zoomNode.note;
    noteInput.placeholder = 'Add a note…';
    noteInput.setAttribute('aria-label', 'Page note');
    noteInput.addEventListener('input', () => {
      store.updateNote(zoomNode.id, noteInput.value);
      autoResizeTextarea(noteInput);
    });
    el.zoomHeader.appendChild(noteInput);
    requestAnimationFrame(() => autoResizeTextarea(noteInput));
  }

  requestAnimationFrame(() => autoResizeTextarea(titleInput));
}

function renderSidebar() {
  const zoomId = store.state.zoomId;
  const stats = store.getStats();
  el.navHomeBtn.classList.toggle('active', zoomId === store.state.rootId && !searchQuery);
  el.homeCount.textContent = stats.total ? String(stats.total) : '';

  const hideCompleted = store.state.settings.hideCompleted;
  el.toggleCompletedLabel.textContent = hideCompleted ? 'Show completed' : 'Hide completed';

  el.sidebarStats.textContent = `${stats.total} bullet${stats.total === 1 ? '' : 's'} · ${stats.completed} done`;

  // Upcoming due dates list
  const upcoming = store.getUpcomingDates();
  el.upcomingSection.hidden = upcoming.length === 0;
  el.upcomingList.textContent = '';
  for (const item of upcoming.slice(0, 8)) {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `nav-item${zoomId === item.node.id ? ' active' : ''}`;
    const text = document.createElement('span');
    text.className = 'nav-item-text';
    text.textContent = plainPreview(item.node.text.replace(item.token, '')).trim() || plainPreview(item.node.text) || 'Untitled';
    const badge = document.createElement('span');
    badge.className = `upcoming-date-pill is-${item.status}`;
    badge.textContent = item.label;
    btn.append(text, badge);
    btn.addEventListener('click', () => {
      if (isMobileViewport()) toggleSidebar(false);
      store.setZoom(item.node.id);
    });
    li.appendChild(btn);
    el.upcomingList.appendChild(li);
  }

  // Recent pages list
  const recent = store.getRecentNodes();
  el.recentSection.hidden = recent.length === 0;
  el.recentList.textContent = '';
  for (const node of recent) {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `nav-item${zoomId === node.id ? ' active' : ''}`;
    const dot = document.createElement('span');
    dot.className = 'nav-count';
    dot.style.marginLeft = '0';
    dot.textContent = '•';
    const text = document.createElement('span');
    text.className = 'nav-item-text';
    text.textContent = plainPreview(node.text) || 'Untitled';
    btn.append(dot, text);
    btn.addEventListener('click', () => {
      if (isMobileViewport()) toggleSidebar(false);
      store.setZoom(node.id);
    });
    li.appendChild(btn);
    el.recentList.appendChild(li);
  }

  // Starred list
  const starred = store.getStarredNodes();
  el.starredList.textContent = '';
  el.starredEmpty.hidden = starred.length > 0;
  for (const node of starred) {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `nav-item${zoomId === node.id ? ' active' : ''}`;
    const dot = document.createElement('span');
    dot.className = 'sidebar-star-dot';
    dot.textContent = '★';
    const text = document.createElement('span');
    text.className = 'nav-item-text';
    text.textContent = plainPreview(node.text) || 'Untitled';
    btn.append(dot, text);
    btn.addEventListener('click', () => {
      if (isMobileViewport()) toggleSidebar(false);
      store.setZoom(node.id);
    });
    li.appendChild(btn);
    el.starredList.appendChild(li);
  }

  // Tags list
  const tags = store.getTags();
  el.tagsList.textContent = '';
  el.tagsEmpty.hidden = tags.length > 0;
  const activeLower = searchQuery.trim().toLowerCase();
  for (const { tag, count } of tags) {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `nav-item${activeLower === tag ? ' active' : ''}`;
    const hash = document.createElement('span');
    hash.className = 'sidebar-tag-hash';
    hash.textContent = '#';
    const text = document.createElement('span');
    text.className = 'nav-item-text';
    text.textContent = tag.slice(1);
    const countEl = document.createElement('span');
    countEl.className = 'nav-count';
    countEl.textContent = String(count);
    btn.append(hash, text, countEl);
    btn.addEventListener('click', () => {
      if (isMobileViewport()) toggleSidebar(false);
      setSearchQuery(activeLower === tag ? '' : tag);
    });
    li.appendChild(btn);
    el.tagsList.appendChild(li);
  }

  // People / @Mentions list
  const mentions = store.getMentions();
  el.mentionsSection.hidden = mentions.length === 0;
  el.mentionsList.textContent = '';
  for (const { mention, count } of mentions) {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `nav-item${activeLower === mention ? ' active' : ''}`;
    const at = document.createElement('span');
    at.className = 'sidebar-mention-at';
    at.textContent = '@';
    const text = document.createElement('span');
    text.className = 'nav-item-text';
    text.textContent = mention.slice(1);
    const countEl = document.createElement('span');
    countEl.className = 'nav-count';
    countEl.textContent = String(count);
    btn.append(at, text, countEl);
    btn.addEventListener('click', () => {
      if (isMobileViewport()) toggleSidebar(false);
      setSearchQuery(activeLower === mention ? '' : mention);
    });
    li.appendChild(btn);
    el.mentionsList.appendChild(li);
  }
}

function renderTree() {
  const zoomNode = store.getZoomNode();
  const hideCompleted = store.state.settings.hideCompleted;
  const search = computeSearchMatches();
  const layout = getCurrentLayout();

  applyLayout();

  if (search) {
    const hitCount = search.directHits.size;
    el.searchCount.textContent = String(hitCount);
    el.searchCount.hidden = false;
    el.searchBanner.hidden = false;
    el.searchBannerText.textContent = `Showing ${hitCount} match${hitCount === 1 ? '' : 'es'} for “${searchQuery.trim()}”`;
  } else {
    el.searchCount.hidden = true;
    el.searchBanner.hidden = true;
  }

  let renderedCount = 0;

  if (layout === 'table' && el.tableBody) {
    el.treeRoot.textContent = '';
    renderedCount = renderTable(zoomNode, hideCompleted, search);
  } else {
    if (el.tableBody) el.tableBody.textContent = '';
    el.treeRoot.textContent = '';
    const fragment = document.createDocumentFragment();
    for (const childId of zoomNode.children) {
      const li = buildNodeElement(childId, hideCompleted, search);
      if (li) {
        fragment.appendChild(li);
        renderedCount += 1;
      }
    }
    el.treeRoot.appendChild(fragment);
  }

  if (renderedCount === 0) {
    el.emptyState.hidden = false;
    if (el.tableContainer && layout === 'table') el.tableContainer.hidden = true;
    if (search) {
      el.emptyStateMsg.textContent = `No bullets match “${searchQuery.trim()}”.`;
    } else if (hideCompleted && zoomNode.children.length > 0) {
      el.emptyStateMsg.textContent = 'All items here are completed and hidden.';
    } else {
      el.emptyStateMsg.textContent = 'Empty canvas — click “Add bullet” to start capturing thoughts.';
    }
  } else {
    el.emptyState.hidden = true;
  }
}

function populateTableTagAndDueCells(node, tdTags, tdDue) {
  tdTags.textContent = '';
  const tags = extractTagsFromNode(node);
  if (tags.length) {
    const wrap = document.createElement('div');
    wrap.className = 'table-pills-wrap';
    for (const tag of tags) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'table-tag-pill';
      btn.textContent = tag;
      btn.title = `Filter by ${tag}`;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        setSearchQuery(tag);
      });
      wrap.appendChild(btn);
    }
    tdTags.appendChild(wrap);
  } else {
    const dash = document.createElement('span');
    dash.className = 'table-empty-dash';
    dash.textContent = '—';
    tdTags.appendChild(dash);
  }

  tdDue.textContent = '';
  const dues = extractDueBadgesFromNode(node);
  if (dues.length) {
    const wrap = document.createElement('div');
    wrap.className = 'table-pills-wrap';
    for (const d of dues) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `inline-date is-${d.status}`;
      btn.textContent = d.label;
      btn.title = `Due ${d.iso} — click to filter`;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        setSearchQuery(d.token);
      });
      wrap.appendChild(btn);
    }
    tdDue.appendChild(wrap);
  } else {
    const dash = document.createElement('span');
    dash.className = 'table-empty-dash';
    dash.textContent = '—';
    tdDue.appendChild(dash);
  }
}

function renderTable(zoomNode, hideCompleted, search) {
  el.tableBody.textContent = '';
  const fragment = document.createDocumentFragment();
  let count = 0;

  const walk = (parentId, depth) => {
    const parent = store.getNode(parentId);
    if (!parent) return;
    for (const cid of parent.children) {
      const node = store.getNode(cid);
      if (!node) continue;
      if (search && !search.visibleIds.has(cid)) continue;
      if (!search && hideCompleted && node.completed) continue;

      const hasChildren = node.children.length > 0;
      const isCollapsed = search ? false : node.collapsed;
      const tr = buildTableRowElement(cid, node, depth, hasChildren, isCollapsed, search);
      fragment.appendChild(tr);
      count += 1;

      if (hasChildren && !isCollapsed) {
        walk(cid, depth + 1);
      }
    }
  };

  walk(zoomNode.id, 0);
  el.tableBody.appendChild(fragment);
  return count;
}

function buildTableRowElement(nodeId, node, depth, hasChildren, isCollapsed, search) {
  const tr = document.createElement('tr');
  tr.className = `table-row is-depth-${Math.min(depth, 6)}`;
  tr.dataset.nodeId = nodeId;
  if (node.completed) tr.classList.add('is-completed');
  if (selectedNodeIds.has(nodeId)) tr.classList.add('is-bulk-selected');
  const hlColor = node.highlightColor || (node.highlighted ? 'yellow' : '');
  if (hlColor) tr.classList.add(`is-hl-${hlColor}`);
  if (search?.directHits.has(nodeId)) tr.classList.add('is-search-match');

  tr.addEventListener('contextmenu', (e) => {
    if (e.shiftKey) return;
    const targetEl = e.target;
    if (
      (targetEl.tagName === 'TEXTAREA' || targetEl.tagName === 'INPUT') &&
      (targetEl.selectionStart ?? 0) !== (targetEl.selectionEnd ?? 0)
    ) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    openNodeMenu(nodeId, tr, { x: e.clientX, y: e.clientY });
  });

  // --- Item Cell ---
  const tdItem = document.createElement('td');
  tdItem.className = 'table-cell-item';
  const itemWrap = document.createElement('div');
  itemWrap.className = 'table-item-wrap';
  if (depth > 0) {
    itemWrap.style.paddingLeft = `${Math.min(depth, 6) * 18}px`;
  }

  const controls = document.createElement('div');
  controls.className = 'table-row-controls';

  const toggleBtn = document.createElement('button');
  toggleBtn.type = 'button';
  toggleBtn.className = `toggle-btn${hasChildren ? '' : ' is-empty'}${isCollapsed ? ' is-collapsed' : ''}`;
  toggleBtn.tabIndex = -1;
  toggleBtn.setAttribute('aria-label', isCollapsed ? 'Expand' : 'Collapse');
  toggleBtn.appendChild(createCaretIcon());
  toggleBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    store.toggleCollapse(nodeId);
  });

  const bulletBtn = document.createElement('button');
  bulletBtn.type = 'button';
  bulletBtn.tabIndex = -1;
  bulletBtn.className = `bullet-btn${hasChildren ? ' has-children' : ''}${isCollapsed ? ' is-collapsed' : ''}${node.starred ? ' is-starred' : ''}`;
  bulletBtn.title = 'Click to zoom in';
  bulletBtn.setAttribute('aria-label', `Zoom into ${plainPreview(node.text) || 'bullet'}`);
  const dot = document.createElement('span');
  dot.className = 'bullet-dot';
  bulletBtn.appendChild(dot);
  bulletBtn.addEventListener('click', (e) => handleBulletClick(e, nodeId));

  controls.append(toggleBtn, bulletBtn);

  const itemStack = document.createElement('div');
  itemStack.className = 'table-text-stack';

  const itemView = document.createElement('div');
  itemView.className = `table-item-view${node.text ? '' : ' is-placeholder'}`;
  if (node.text) {
    renderRichText(itemView, node.text, richTextOpts(search?.query || ''));
  } else {
    itemView.textContent = 'Untitled';
  }

  const itemInput = document.createElement('textarea');
  itemInput.className = 'table-item-input';
  itemInput.rows = 1;
  itemInput.value = node.text;
  itemInput.dataset.field = 'text';
  itemInput.setAttribute('aria-label', 'Bullet text');
  itemInput.spellcheck = true;

  itemView.addEventListener('click', () => {
    itemStack.classList.add('is-editing');
    itemInput.focus();
    autoResizeTextarea(itemInput);
    const len = itemInput.value.length;
    itemInput.setSelectionRange(len, len);
  });

  itemInput.addEventListener('focus', () => {
    activeNodeId = nodeId;
    itemStack.classList.add('is-editing');
    autoResizeTextarea(itemInput);
    updateMobileToolbar();
  });

  itemInput.addEventListener('input', () => {
    if (itemInput.value.includes('\n')) {
      const caret = itemInput.selectionStart ?? itemInput.value.length;
      itemInput.value = itemInput.value.replace(/\r?\n/g, ' ');
      itemInput.setSelectionRange(caret, caret);
    }
    store.updateText(nodeId, itemInput.value);
    autoResizeTextarea(itemInput);
    updateMentionPicker(itemInput, nodeId, 'text');
    updateTagPicker(itemInput, nodeId, 'text');
  });

  itemInput.addEventListener('keydown', (e) => {
    if (handleMentionPickerKeydown(e)) return;
    if (handleTagPickerKeydown(e)) return;
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      store.toggleComplete(nodeId);
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      itemInput.blur();
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      const newId = store.splitNode(nodeId, itemInput.selectionStart ?? itemInput.value.length);
      if (newId) focusNodeField(newId, 'text', 0);
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      const changed = e.shiftKey ? store.outdent(nodeId) : store.indent(nodeId);
      if (changed) focusNodeField(nodeId, 'text', itemInput.selectionStart ?? 'end');
      return;
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const order = getRenderedNodeOrder();
      const idx = order.indexOf(nodeId);
      const nextId = e.key === 'ArrowDown' ? order[idx + 1] : order[idx - 1];
      if (nextId) {
        e.preventDefault();
        focusNodeField(nextId, 'text', 'end');
      }
    }
  });

  itemStack.append(itemView, itemInput);
  itemWrap.append(controls, itemStack);

  if (hasChildren && isCollapsed) {
    const subStats = store.getSubtreeStats(nodeId);
    const pill = document.createElement('button');
    pill.type = 'button';
    pill.tabIndex = -1;
    const allDone = subStats.completed > 0 && subStats.completed === subStats.total;
    pill.className = `child-count-pill${allDone ? ' is-all-done' : ''}`;
    pill.textContent = subStats.completed > 0 ? `${subStats.completed}/${subStats.total}` : String(subStats.total);
    pill.title = subStats.completed > 0
      ? `${subStats.completed} of ${subStats.total} items done — click to expand`
      : `${subStats.total} nested item${subStats.total === 1 ? '' : 's'} — click to expand`;
    pill.addEventListener('click', (e) => {
      e.stopPropagation();
      store.toggleCollapse(nodeId, false);
    });
    itemWrap.appendChild(pill);
  }

  tdItem.appendChild(itemWrap);

  // --- Note Cell ---
  const tdNote = document.createElement('td');
  tdNote.className = 'table-cell-note';
  const noteStack = document.createElement('div');
  noteStack.className = 'table-text-stack';

  const noteView = document.createElement('div');
  noteView.className = `table-note-view${node.note ? '' : ' is-placeholder'}`;
  if (node.note) {
    renderNoteContent(noteView, node.note, { ...richTextOpts(search?.query || ''), compact: true });
  } else {
    noteView.textContent = 'Add note…';
  }

  const noteInput = document.createElement('textarea');
  noteInput.className = 'table-note-input';
  noteInput.rows = 1;
  noteInput.value = node.note;
  noteInput.placeholder = 'Note…';
  noteInput.dataset.field = 'note';
  noteInput.setAttribute('aria-label', 'Bullet note');

  noteView.addEventListener('click', () => {
    noteStack.classList.add('is-editing');
    noteInput.focus();
    autoResizeTextarea(noteInput);
    const len = noteInput.value.length;
    noteInput.setSelectionRange(len, len);
  });

  noteInput.addEventListener('focus', () => {
    activeNodeId = nodeId;
    noteStack.classList.add('is-editing');
    autoResizeTextarea(noteInput);
    updateMobileToolbar();
  });

  noteInput.addEventListener('input', () => {
    store.updateNote(nodeId, noteInput.value);
    autoResizeTextarea(noteInput);
    updateMentionPicker(noteInput, nodeId, 'note');
    updateTagPicker(noteInput, nodeId, 'note');
  });

  noteInput.addEventListener('keydown', (e) => {
    if (handleMentionPickerKeydown(e)) return;
    if (handleTagPickerKeydown(e)) return;
    if (e.key === 'Escape' || ((e.metaKey || e.ctrlKey) && e.key === 'Enter')) {
      e.preventDefault();
      noteInput.blur();
    }
  });

  noteStack.append(noteView, noteInput);
  tdNote.appendChild(noteStack);

  // --- Tags & Due Cells ---
  const tdTags = document.createElement('td');
  tdTags.className = 'table-cell-tags';
  const tdDue = document.createElement('td');
  tdDue.className = 'table-cell-due';
  populateTableTagAndDueCells(node, tdTags, tdDue);

  // Update formatted text & derived Tags/Due cells on blur
  itemInput.addEventListener('blur', () => {
    closeMentionPicker();
    closeTagPicker();
    itemStack.classList.remove('is-editing');
    const latest = store.getNode(nodeId);
    if (latest) {
      itemView.className = `table-item-view${latest.text ? '' : ' is-placeholder'}`;
      if (latest.text) {
        renderRichText(itemView, latest.text, richTextOpts(searchQuery.trim()));
      } else {
        itemView.textContent = 'Untitled';
      }
      populateTableTagAndDueCells(latest, tdTags, tdDue);
    }
    setTimeout(updateMobileToolbar, 120);
  });

  noteInput.addEventListener('blur', () => {
    closeMentionPicker();
    closeTagPicker();
    noteStack.classList.remove('is-editing');
    const latest = store.getNode(nodeId);
    if (latest) {
      noteView.className = `table-note-view${latest.note ? '' : ' is-placeholder'}`;
      if (latest.note) {
        renderNoteContent(noteView, latest.note, { ...richTextOpts(searchQuery.trim()), compact: true });
      } else {
        noteView.textContent = 'Add note…';
      }
      populateTableTagAndDueCells(latest, tdTags, tdDue);
    }
    setTimeout(updateMobileToolbar, 120);
  });

  // --- Status Cell ---
  const tdStatus = document.createElement('td');
  tdStatus.className = 'table-cell-status';
  const statusBtn = document.createElement('button');
  statusBtn.type = 'button';
  statusBtn.className = `table-status-btn${node.completed ? ' is-done' : ''}`;
  statusBtn.textContent = node.completed ? '✓ Done' : 'Open';
  statusBtn.title = node.completed ? 'Mark open' : 'Mark complete';
  statusBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    store.toggleComplete(nodeId);
  });
  tdStatus.appendChild(statusBtn);

  // --- Actions Cell ---
  const tdActions = document.createElement('td');
  tdActions.className = 'table-cell-actions';
  const actions = document.createElement('div');
  actions.className = 'table-row-actions';

  const starBtn = document.createElement('button');
  starBtn.type = 'button';
  starBtn.tabIndex = -1;
  starBtn.className = `row-action-btn${node.starred ? ' is-starred' : ''}`;
  starBtn.textContent = node.starred ? '★' : '☆';
  starBtn.title = node.starred ? 'Unstar' : 'Star';
  starBtn.setAttribute('aria-label', starBtn.title);
  starBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    store.toggleStar(nodeId);
  });

  const zoomBtn = document.createElement('button');
  zoomBtn.type = 'button';
  zoomBtn.tabIndex = -1;
  zoomBtn.className = 'row-action-btn';
  zoomBtn.title = 'Zoom in';
  zoomBtn.setAttribute('aria-label', 'Zoom in');
  zoomBtn.appendChild(createSmallIcon('M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7'));
  zoomBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    store.setZoom(nodeId);
  });

  const moreBtn = document.createElement('button');
  moreBtn.type = 'button';
  moreBtn.tabIndex = -1;
  moreBtn.className = 'row-action-btn';
  moreBtn.textContent = '⋯';
  moreBtn.title = 'More actions';
  moreBtn.setAttribute('aria-label', 'More actions');
  moreBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    openNodeMenu(nodeId, moreBtn);
  });

  actions.append(starBtn, zoomBtn, moreBtn);
  tdActions.appendChild(actions);

  tr.append(tdItem, tdNote, tdTags, tdDue, tdStatus, tdActions);
  return tr;
}

function buildNodeElement(nodeId, hideCompleted, search) {
  const node = store.getNode(nodeId);
  if (!node) return null;

  if (search && !search.visibleIds.has(nodeId)) return null;
  if (!search && hideCompleted && node.completed) return null;

  const hasChildren = node.children.length > 0;
  const isCollapsed = search ? false : node.collapsed;

  const li = document.createElement('li');
  li.className = 'node-item';
  li.dataset.nodeId = nodeId;
  li.setAttribute('role', 'treeitem');
  if (hasChildren) li.setAttribute('aria-expanded', String(!isCollapsed));

  const row = document.createElement('div');
  row.className = 'node-row';
  if (node.completed) row.classList.add('is-completed');
  if (selectedNodeIds.has(nodeId)) row.classList.add('is-bulk-selected');
  const hlColor = node.highlightColor || (node.highlighted ? 'yellow' : '');
  if (hlColor) row.classList.add(`is-hl-${hlColor}`);
  if (search?.directHits.has(nodeId)) row.classList.add('is-search-match');

  // Custom right-click menu on any bullet row (hold Shift or select text in input for native browser menu)
  row.addEventListener('contextmenu', (e) => {
    if (e.shiftKey) return;
    const targetEl = e.target;
    if (
      (targetEl.tagName === 'TEXTAREA' || targetEl.tagName === 'INPUT') &&
      (targetEl.selectionStart ?? 0) !== (targetEl.selectionEnd ?? 0)
    ) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    openNodeMenu(nodeId, row, { x: e.clientX, y: e.clientY });
  });

  // --- Controls (Toggle Caret + Draggable Zoom Bullet) ---
  const controls = document.createElement('div');
  controls.className = 'node-controls';

  const toggleBtn = document.createElement('button');
  toggleBtn.type = 'button';
  toggleBtn.className = `toggle-btn${hasChildren ? '' : ' is-empty'}${isCollapsed ? ' is-collapsed' : ''}`;
  toggleBtn.tabIndex = -1;
  toggleBtn.setAttribute('aria-label', isCollapsed ? 'Expand' : 'Collapse');
  toggleBtn.appendChild(createCaretIcon());
  toggleBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    store.toggleCollapse(nodeId);
  });

  const bulletBtn = document.createElement('button');
  bulletBtn.type = 'button';
  bulletBtn.draggable = true;
  bulletBtn.tabIndex = -1;
  bulletBtn.className = `bullet-btn${hasChildren ? ' has-children' : ''}${isCollapsed ? ' is-collapsed' : ''}${node.starred ? ' is-starred' : ''}`;
  bulletBtn.title = 'Click to zoom · Drag to reorder';
  bulletBtn.setAttribute('aria-label', `Zoom into ${plainPreview(node.text) || 'bullet'}`);
  const dot = document.createElement('span');
  dot.className = 'bullet-dot';
  bulletBtn.appendChild(dot);

  bulletBtn.addEventListener('click', (e) => handleBulletClick(e, nodeId));

  bulletBtn.addEventListener('dragstart', (e) => {
    dragSourceId = nodeId;
    li.classList.add('is-dragging');
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', nodeId);
  });

  bulletBtn.addEventListener('dragend', () => {
    li.classList.remove('is-dragging');
    clearDropIndicators();
    dragSourceId = null;
    dragDropTarget = null;
  });

  controls.append(toggleBtn, bulletBtn);

  // Row Drop Handlers
  row.addEventListener('dragover', (e) => {
    if (!dragSourceId || dragSourceId === nodeId || store.isAncestor(dragSourceId, nodeId)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    const rect = row.getBoundingClientRect();
    const relY = (e.clientY - rect.top) / Math.max(rect.height, 1);
    const relX = e.clientX - rect.left;

    let zone = 'after';
    if (relY < 0.35) {
      zone = 'before';
    } else if (relX > 46 || (hasChildren && !isCollapsed && relY > 0.55)) {
      zone = 'inside';
    }

    if (dragDropTarget?.nodeId !== nodeId || dragDropTarget?.zone !== zone) {
      clearDropIndicators();
      row.classList.add(`drop-${zone}`);
      dragDropTarget = { nodeId, zone };
    }
  });

  row.addEventListener('drop', (e) => {
    if (!dragSourceId || !dragDropTarget) return;
    e.preventDefault();
    const src = dragSourceId;
    const { nodeId: tgtId, zone } = dragDropTarget;
    clearDropIndicators();
    dragSourceId = null;
    dragDropTarget = null;

    if (src === tgtId || store.isAncestor(src, tgtId)) return;

    if (zone === 'inside') {
      store.moveNode(src, tgtId, 0);
    } else {
      const parent = store.getParent(tgtId);
      if (!parent) return;
      const idx = parent.children.indexOf(tgtId);
      store.moveNode(src, parent.id, zone === 'before' ? idx : idx + 1);
    }
  });

  // --- Content Column (Grid-Stacked View + Textarea) ---
  const content = document.createElement('div');
  content.className = 'node-content';

  const textStack = document.createElement('div');
  textStack.className = 'node-text-stack';

  const textView = document.createElement('div');
  textView.className = `node-text-view${node.text ? '' : ' is-placeholder'}`;
  if (node.text) {
    renderRichText(textView, node.text, richTextOpts(search?.query || ''));
  } else {
    textView.textContent = ' ';
  }

  const textInput = document.createElement('textarea');
  textInput.className = 'node-text-input';
  textInput.rows = 1;
  textInput.value = node.text;
  textInput.dataset.field = 'text';
  textInput.setAttribute('aria-label', 'Bullet text');
  textInput.spellcheck = true;

  textView.addEventListener('click', () => {
    enterTextEdit(row, textInput, 'end');
  });

  textInput.addEventListener('focus', () => {
    activeNodeId = nodeId;
    row.classList.add('is-editing');
    autoResizeTextarea(textInput);
    updateMobileToolbar();
  });

  textInput.addEventListener('blur', () => {
    closeWikiPicker();
    closeSlashPicker();
    closeMentionPicker();
    closeTagPicker();
    hideFormatBar();
    row.classList.remove('is-editing');
    const latest = store.getNode(nodeId);
    if (latest) {
      textView.className = `node-text-view${latest.text ? '' : ' is-placeholder'}`;
      if (latest.text) {
        renderRichText(textView, latest.text, richTextOpts(searchQuery.trim()));
      } else {
        textView.textContent = ' ';
      }
    }
    setTimeout(updateMobileToolbar, 120);
  });

  textInput.addEventListener('paste', (e) => handleSmartPaste(e, nodeId, textInput));

  textInput.addEventListener('input', () => {
    // Strip accidental newlines from paste/Enter
    if (textInput.value.includes('\n')) {
      const caret = textInput.selectionStart ?? textInput.value.length;
      const cleaned = textInput.value.replace(/\r?\n/g, ' ');
      textInput.value = cleaned;
      textInput.setSelectionRange(caret, caret);
    }
    store.updateText(nodeId, textInput.value);
    autoResizeTextarea(textInput);
    updateWikiPicker(textInput, nodeId, 'text');
    updateSlashPicker(textInput, nodeId, 'text');
    updateMentionPicker(textInput, nodeId, 'text');
    updateTagPicker(textInput, nodeId, 'text');
  });

  textInput.addEventListener('keyup', (e) => {
    if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
      updateWikiPicker(textInput, nodeId, 'text');
      updateSlashPicker(textInput, nodeId, 'text');
      updateMentionPicker(textInput, nodeId, 'text');
      updateTagPicker(textInput, nodeId, 'text');
    }
    updateFormatBar(textInput, nodeId, 'text');
  });

  textInput.addEventListener('mouseup', () => {
    setTimeout(() => updateFormatBar(textInput, nodeId, 'text'), 0);
  });

  textInput.addEventListener('select', () => {
    updateFormatBar(textInput, nodeId, 'text');
  });

  textInput.addEventListener('click', () => {
    updateWikiPicker(textInput, nodeId, 'text');
    updateSlashPicker(textInput, nodeId, 'text');
    updateMentionPicker(textInput, nodeId, 'text');
    updateTagPicker(textInput, nodeId, 'text');
    updateFormatBar(textInput, nodeId, 'text');
  });

  textInput.addEventListener('keydown', (e) => handleTextKeydown(e, nodeId, textInput));

  textStack.append(textView, textInput);
  content.appendChild(textStack);

  // --- Optional Note Stack ---
  const noteWrap = document.createElement('div');
  noteWrap.className = 'node-note-wrap';
  noteWrap.hidden = !node.note;

  const noteStack = document.createElement('div');
  noteStack.className = 'node-note-stack';

  const renderOutlineNoteView = (rawNote, q = '') => {
    renderNoteContent(noteView, rawNote, {
      ...richTextOpts(q),
      onTableChange: (nextNote) => {
        store.updateNote(nodeId, nextNote);
        noteInput.value = nextNote;
        if (!nextNote.trim()) {
          noteWrap.hidden = true;
          noteView.textContent = '';
        } else {
          renderOutlineNoteView(nextNote, searchQuery.trim());
        }
      },
      onEditRaw: () => {
        noteWrap.hidden = false;
        noteWrap.classList.add('is-editing-note');
        noteInput.value = store.getNode(nodeId)?.note || '';
        noteInput.focus();
        autoResizeTextarea(noteInput);
      },
      onCopyTsv: async (tsv) => {
        try {
          await navigator.clipboard.writeText(tsv);
          showToast('Copied table (ready to paste into Excel / Sheets)');
        } catch {
          showToast('Could not access clipboard', 'error');
        }
      },
    });
  };

  const noteView = document.createElement('div');
  noteView.className = 'node-note-view';
  if (node.note) {
    renderOutlineNoteView(node.note, search?.query || '');
  }

  const noteInput = document.createElement('textarea');
  noteInput.className = 'node-note-input';
  noteInput.rows = 1;
  noteInput.value = node.note;
  noteInput.placeholder = 'Note…';
  noteInput.dataset.field = 'note';
  noteInput.setAttribute('aria-label', 'Bullet note');

  noteView.addEventListener('click', () => {
    noteWrap.hidden = false;
    noteWrap.classList.add('is-editing-note');
    noteInput.focus();
    autoResizeTextarea(noteInput);
  });

  noteInput.addEventListener('focus', () => {
    activeNodeId = nodeId;
    noteWrap.hidden = false;
    noteWrap.classList.add('is-editing-note');
    autoResizeTextarea(noteInput);
    updateMobileToolbar();
  });

  noteInput.addEventListener('blur', () => {
    closeWikiPicker();
    closeSlashPicker();
    closeMentionPicker();
    closeTagPicker();
    hideFormatBar();
    noteWrap.classList.remove('is-editing-note');
    const latest = store.getNode(nodeId);
    if (!latest || !latest.note.trim()) {
      if (latest && latest.note !== '') store.updateNote(nodeId, '');
      noteWrap.hidden = true;
    } else {
      renderOutlineNoteView(latest.note, searchQuery.trim());
    }
    setTimeout(updateMobileToolbar, 120);
  });

  noteInput.addEventListener('paste', (e) => handleSmartPaste(e, nodeId, noteInput, 'note'));

  noteInput.addEventListener('input', () => {
    store.updateNote(nodeId, noteInput.value);
    autoResizeTextarea(noteInput);
    updateWikiPicker(noteInput, nodeId, 'note');
    updateSlashPicker(noteInput, nodeId, 'note');
    updateMentionPicker(noteInput, nodeId, 'note');
    updateTagPicker(noteInput, nodeId, 'note');
    updateFormatBar(noteInput, nodeId, 'note');
  });

  noteInput.addEventListener('mouseup', () => {
    setTimeout(() => updateFormatBar(noteInput, nodeId, 'note'), 0);
  });

  noteInput.addEventListener('select', () => {
    updateFormatBar(noteInput, nodeId, 'note');
  });

  noteInput.addEventListener('keydown', (e) => {
    if (handleWikiPickerKeydown(e)) return;
    if (handleSlashPickerKeydown(e)) return;
    if (handleMentionPickerKeydown(e)) return;
    if (handleTagPickerKeydown(e)) return;
    if (handleSmartWrap(e, nodeId, noteInput, 'note')) return;
    if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey))) {
      e.preventDefault();
      focusNodeField(nodeId, 'text', 'end');
    } else if (e.key === 'Backspace' && noteInput.value === '') {
      e.preventDefault();
      store.updateNote(nodeId, '');
      noteWrap.hidden = true;
      focusNodeField(nodeId, 'text', 'end');
    } else if (e.key === 'ArrowUp' && isCaretOnFirstLine(noteInput)) {
      e.preventDefault();
      focusNodeField(nodeId, 'text', 'end');
    }
  });

  noteStack.append(noteView, noteInput);
  noteWrap.appendChild(noteStack);
  content.appendChild(noteWrap);

  // --- Hover Quick Actions ---
  const actions = document.createElement('div');
  actions.className = 'node-actions';

  const starBtn = document.createElement('button');
  starBtn.type = 'button';
  starBtn.tabIndex = -1;
  starBtn.className = `row-action-btn${node.starred ? ' is-starred' : ''}`;
  starBtn.textContent = node.starred ? '★' : '☆';
  starBtn.title = node.starred ? 'Unstar' : 'Star';
  starBtn.setAttribute('aria-label', starBtn.title);
  starBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    store.toggleStar(nodeId);
  });

  const completeBtn = document.createElement('button');
  completeBtn.type = 'button';
  completeBtn.tabIndex = -1;
  completeBtn.className = `row-action-btn${node.completed ? ' is-completed' : ''}`;
  completeBtn.title = node.completed ? 'Uncheck (⌘↵)' : 'Complete (⌘↵)';
  completeBtn.setAttribute('aria-label', completeBtn.title);
  completeBtn.appendChild(createSmallIcon('M20 6 9 17l-5-5'));
  completeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    store.toggleComplete(nodeId);
  });

  const moreBtn = document.createElement('button');
  moreBtn.type = 'button';
  moreBtn.tabIndex = -1;
  moreBtn.className = 'row-action-btn';
  moreBtn.textContent = '⋯';
  moreBtn.title = 'More actions';
  moreBtn.setAttribute('aria-label', 'More actions');
  moreBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    openNodeMenu(nodeId, moreBtn);
  });

  actions.append(starBtn, completeBtn, moreBtn);

  // Subtle count/progress pill for collapsed parent bullets
  if (hasChildren && isCollapsed) {
    const subStats = store.getSubtreeStats(nodeId);
    const pill = document.createElement('button');
    pill.type = 'button';
    pill.tabIndex = -1;
    const allDone = subStats.completed > 0 && subStats.completed === subStats.total;
    pill.className = `child-count-pill${allDone ? ' is-all-done' : ''}`;
    pill.textContent = subStats.completed > 0 ? `${subStats.completed}/${subStats.total}` : String(subStats.total);
    pill.title = subStats.completed > 0
      ? `${subStats.completed} of ${subStats.total} items done — click to expand`
      : `${subStats.total} nested item${subStats.total === 1 ? '' : 's'} — click to expand`;
    pill.addEventListener('click', (e) => {
      e.stopPropagation();
      store.toggleCollapse(nodeId, false);
    });
    row.append(controls, content, pill, actions);
  } else {
    row.append(controls, content, actions);
  }
  li.appendChild(row);

  // --- Children Sublist ---
  if (hasChildren && !isCollapsed) {
    const childList = document.createElement('ul');
    childList.className = 'node-list node-children';
    childList.setAttribute('role', 'group');
    let childRendered = 0;
    for (const cid of node.children) {
      const childLi = buildNodeElement(cid, hideCompleted, search);
      if (childLi) {
        childList.appendChild(childLi);
        childRendered += 1;
      }
    }
    if (childRendered > 0) {
      li.appendChild(childList);
    }
  }

  return li;
}

function clearDropIndicators() {
  for (const node of el.treeRoot.querySelectorAll('.drop-before, .drop-after, .drop-inside')) {
    node.classList.remove('drop-before', 'drop-after', 'drop-inside');
  }
}

function enterTextEdit(row, input, caret = 'end') {
  row.classList.add('is-editing');
  input.focus();
  autoResizeTextarea(input);
  const pos = caret === 'end' ? input.value.length : Math.max(0, Math.min(caret, input.value.length));
  input.setSelectionRange(pos, pos);
}

function focusNodeField(nodeId, field = 'text', caret = 'end') {
  if (getCurrentLayout() === 'table' && el.tableBody) {
    const tr = el.tableBody.querySelector(`tr[data-node-id="${CSS.escape(nodeId)}"]`);
    if (!tr) return false;
    const inputSelector = field === 'note' ? '.table-note-input' : '.table-item-input';
    const input = tr.querySelector(inputSelector);
    if (!input) return false;
    const stack = input.closest('.table-text-stack');
    if (stack) stack.classList.add('is-editing');
    input.focus();
    autoResizeTextarea(input);
    const pos = caret === 'end' ? input.value.length : Math.max(0, Math.min(caret, input.value.length));
    input.setSelectionRange(pos, pos);
    return true;
  }

  const selector = `li[data-node-id="${CSS.escape(nodeId)}"] > .node-row`;
  const row = el.treeRoot.querySelector(selector);
  if (!row) return false;

  if (field === 'note') {
    const noteWrap = row.querySelector('.node-note-wrap');
    const noteInput = row.querySelector('.node-note-input');
    if (noteWrap && noteInput) {
      noteWrap.hidden = false;
      noteWrap.classList.add('is-editing-note');
      noteInput.focus();
      autoResizeTextarea(noteInput);
      const pos = caret === 'end' ? noteInput.value.length : Math.max(0, Math.min(caret, noteInput.value.length));
      noteInput.setSelectionRange(pos, pos);
      return true;
    }
  }

  const input = row.querySelector('.node-text-input');
  if (!input) return false;
  enterTextEdit(row, input, caret);
  return true;
}

function getRenderedNodeOrder() {
  if (getCurrentLayout() === 'table' && el.tableBody) {
    return Array.from(el.tableBody.querySelectorAll('tr[data-node-id]')).map((tr) => tr.dataset.nodeId);
  }
  return Array.from(el.treeRoot.querySelectorAll('li[data-node-id]')).map((li) => li.dataset.nodeId);
}

// ==========================================================================
// Keyboard Editing Engine
// ==========================================================================

function handleTextKeydown(e, nodeId, input) {
  if (handleWikiPickerKeydown(e)) return;
  if (handleSlashPickerKeydown(e)) return;
  if (handleMentionPickerKeydown(e)) return;
  if (handleTagPickerKeydown(e)) return;
  if (handleSmartWrap(e, nodeId, input, 'text')) return;
  const mod = e.metaKey || e.ctrlKey;

  // Enter: split bullet (Shift+Enter -> add/edit note, Cmd/Ctrl+Enter -> complete)
  if (e.key === 'Enter') {
    e.preventDefault();
    if (mod) {
      const caret = input.selectionStart ?? 'end';
      store.toggleComplete(nodeId);
      focusNodeField(nodeId, 'text', caret);
      return;
    }
    if (e.shiftKey) {
      focusNodeField(nodeId, 'note', 'end');
      return;
    }
    const caret = input.selectionStart ?? input.value.length;
    const newId = store.splitNode(nodeId, caret);
    if (newId) {
      focusNodeField(newId, 'text', 0);
    }
    return;
  }

  // Tab / Shift+Tab: indent / outdent
  if (e.key === 'Tab') {
    e.preventDefault();
    const caret = input.selectionStart ?? 0;
    const changed = e.shiftKey ? store.outdent(nodeId) : store.indent(nodeId);
    if (changed) {
      focusNodeField(nodeId, 'text', caret);
    }
    return;
  }

  // Backspace: delete empty or merge with previous
  if (e.key === 'Backspace' && input.selectionStart === 0 && input.selectionEnd === 0) {
    const order = getRenderedNodeOrder();
    const idx = order.indexOf(nodeId);
    const prevId = idx > 0 ? order[idx - 1] : null;
    const nextId = idx >= 0 && idx < order.length - 1 ? order[idx + 1] : null;
    const node = store.getNode(nodeId);
    if (!node) return;

    if (node.text === '' && node.children.length === 0) {
      e.preventDefault();
      store.deleteSubtree(nodeId);
      if (prevId) {
        focusNodeField(prevId, 'text', 'end');
      } else if (nextId) {
        focusNodeField(nextId, 'text', 0);
      }
      return;
    }

    if (prevId) {
      const merged = store.mergeWithPrevious(nodeId, prevId);
      if (merged) {
        e.preventDefault();
        focusNodeField(merged.focusId, 'text', merged.caret);
      }
    }
    return;
  }

  // Alt+Shift+ArrowUp / ArrowDown: reorder sibling
  if (e.altKey && e.shiftKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
    e.preventDefault();
    const caret = input.selectionStart ?? 0;
    const moved = store.moveSibling(nodeId, e.key === 'ArrowUp' ? -1 : 1);
    if (moved) focusNodeField(nodeId, 'text', caret);
    return;
  }

  // ArrowUp / ArrowDown: move between bullets cleanly
  if (e.key === 'ArrowUp' && !e.altKey && !mod && isCaretOnFirstLine(input)) {
    const order = getRenderedNodeOrder();
    const idx = order.indexOf(nodeId);
    if (idx > 0) {
      e.preventDefault();
      focusNodeField(order[idx - 1], 'text', 'end');
    } else {
      const titleInput = el.zoomHeader.querySelector('.zoom-title-input');
      if (titleInput) {
        e.preventDefault();
        titleInput.focus();
      }
    }
    return;
  }

  if (e.key === 'ArrowDown' && !e.altKey && !mod && isCaretOnLastLine(input)) {
    const order = getRenderedNodeOrder();
    const idx = order.indexOf(nodeId);
    if (idx !== -1 && idx < order.length - 1) {
      e.preventDefault();
      focusNodeField(order[idx + 1], 'text', 0);
    }
    return;
  }

  // Cmd/Ctrl + ] -> Zoom in
  if (mod && e.key === ']') {
    e.preventDefault();
    store.setZoom(nodeId);
    return;
  }

  // Cmd/Ctrl + [ -> Zoom out
  if (mod && e.key === '[') {
    e.preventDefault();
    const parent = store.getParent(store.state.zoomId);
    if (parent) store.setZoom(parent.id);
    return;
  }

  // Cmd/Ctrl + . -> Toggle collapse
  if (mod && e.key === '.') {
    e.preventDefault();
    const node = store.getNode(nodeId);
    if (node && node.children.length > 0) {
      const caret = input.selectionStart ?? 0;
      store.toggleCollapse(nodeId);
      focusNodeField(nodeId, 'text', caret);
    }
    return;
  }

  // Escape -> blur
  if (e.key === 'Escape') {
    input.blur();
  }
}

// ==========================================================================
// Context Menu Popover
// ==========================================================================

function openNodeMenu(nodeId, anchorEl, coords = null) {
  const node = store.getNode(nodeId);
  if (!node) return;
  closeNodeMenu();
  menuNodeId = nodeId;
  el.menuStarLabel.textContent = node.starred ? 'Unstar item' : 'Star item';
  el.menuCompleteLabel.textContent = node.completed ? 'Uncheck item' : 'Mark complete / strike off';
  if (el.menuSelectLabel) {
    el.menuSelectLabel.textContent = selectedNodeIds.has(nodeId) ? 'Deselect' : 'Select';
  }
  const currentHl = node.highlightColor || (node.highlighted ? 'yellow' : '');
  for (const sw of el.nodeMenu.querySelectorAll('.hl-swatch')) {
    sw.classList.toggle('is-active', sw.dataset.hlColor === currentHl && currentHl !== '');
  }

  const row = anchorEl?.closest ? anchorEl.closest('.node-row') : null;
  if (row) row.classList.add('menu-open');

  el.nodeMenu.hidden = false;
  const menuW = 228;
  const menuH = el.nodeMenu.offsetHeight || 300;
  let left;
  let top;
  if (coords) {
    left = Math.min(coords.x, window.innerWidth - menuW - 10);
    top = coords.y;
    if (top + menuH > window.innerHeight - 10) {
      top = Math.max(10, coords.y - menuH);
    }
  } else {
    const rect = anchorEl.getBoundingClientRect();
    left = Math.min(rect.right - menuW, window.innerWidth - menuW - 10);
    top = rect.bottom + 4;
    if (top + menuH > window.innerHeight - 10) {
      top = Math.max(10, rect.top - menuH - 4);
    }
  }
  left = Math.max(10, left);
  el.nodeMenu.style.left = `${left}px`;
  el.nodeMenu.style.top = `${top}px`;
}

function closeNodeMenu() {
  el.nodeMenu.hidden = true;
  menuNodeId = null;
  for (const r of document.querySelectorAll('.node-row.menu-open')) {
    r.classList.remove('menu-open');
  }
}

el.nodeMenu.addEventListener('click', async (e) => {
  const swatch = e.target.closest('button[data-hl-color]');
  if (swatch && menuNodeId) {
    const id = menuNodeId;
    const color = swatch.dataset.hlColor;
    closeNodeMenu();
    store.setHighlightColor(id, color);
    return;
  }
  const btn = e.target.closest('button[data-menu]');
  if (!btn || !menuNodeId) return;
  const action = btn.dataset.menu;
  const id = menuNodeId;
  closeNodeMenu();

  switch (action) {
    case 'zoom':
      store.setZoom(id);
      break;
    case 'move':
      openMoveDialog(id);
      break;
    case 'select':
      toggleNodeSelection(id);
      break;
    case 'star':
      store.toggleStar(id);
      break;
    case 'note':
      focusNodeField(id, 'note', 'end');
      break;
    case 'complete':
      store.toggleComplete(id);
      break;
    case 'highlight':
      store.toggleHighlight(id);
      break;
    case 'duplicate': {
      const dupId = store.duplicateSubtree(id);
      if (dupId) focusNodeField(dupId, 'text', 'end');
      break;
    }
    case 'copy-md': {
      const md = copySubtreeMarkdown(id);
      try {
        await navigator.clipboard.writeText(md);
        showToast('Copied Markdown to clipboard');
      } catch {
        showToast('Could not access clipboard', 'error');
      }
      break;
    }
    case 'copy-link': {
      const url = `${window.location.origin}${window.location.pathname}#node=${encodeURIComponent(id)}`;
      try {
        await navigator.clipboard.writeText(url);
        showToast('Copied link to bullet');
      } catch {
        window.prompt('Copy link to bullet:', url);
      }
      break;
    }
    case 'share':
      openShareDialog(id);
      break;
    case 'delete':
      store.deleteSubtree(id);
      showToast('Deleted item (⌘Z to undo)');
      break;
  }
});

function copySubtreeMarkdown(rootId) {
  const walk = (id, depth) => {
    const n = store.getNode(id);
    if (!n) return '';
    const pad = '  '.repeat(depth);
    let out = `${pad}${n.completed ? '- [x] ' : '- '}${n.text}\n`;
    if (n.note) {
      for (const line of n.note.split('\n')) out += `${pad}  > ${line}\n`;
    }
    for (const cid of n.children) out += walk(cid, depth + 1);
    return out;
  };
  return walk(rootId, 0);
}

// ==========================================================================
// Command Palette (Cmd/Ctrl + K)
// ==========================================================================

function openPalette() {
  el.paletteInput.value = '';
  paletteIndex = 0;
  renderPaletteResults();
  if (!el.paletteDialog.open) el.paletteDialog.showModal();
  el.paletteInput.focus();
}

function getPaletteCommands() {
  return [
    {
      group: 'Actions',
      title: 'Go to Home',
      sub: 'Zoom back to root',
      run: () => store.setZoom(store.state.rootId),
    },
    {
      group: 'Actions',
      title: "Open Today's Daily Note",
      sub: 'Jump to Journal › today (⌘D)',
      run: () => openTodayJournal(),
    },
    {
      group: 'Actions',
      title: 'Quick Capture',
      sub: 'Add thought to Today / Inbox (⇧⌘Space)',
      run: () => openQuickCapture(),
    },
    {
      group: 'Actions',
      title: 'Open Concept Graph (All notes)',
      sub: 'Visualize [[wiki-links]] & #tags across your outline (⌘G)',
      run: () => openConceptGraph({ scope: 'global' }),
    },
    {
      group: 'Actions',
      title: 'Open Sub-Graph for this page',
      sub: 'Visualize only the current page, its structure & nearby links',
      run: () => openConceptGraph({ scope: 'local' }),
    },
    {
      group: 'Actions',
      title: isZenMode ? 'Exit Focus / Zen Mode' : 'Enter Focus / Zen Mode',
      sub: 'Distraction-free writing (⇧⌘F)',
      run: () => toggleZenMode(),
    },
    {
      group: 'Actions',
      title: `Switch theme (current: ${store.state.settings.theme})`,
      sub: 'Cycle System / Light / Dark',
      run: () => cycleTheme(),
    },
    {
      group: 'Actions',
      title: `Reading density (current: ${store.state.settings.density || 'default'})`,
      sub: 'Cycle Compact / Default / Comfortable',
      run: () => cycleDensity(),
    },
    {
      group: 'Actions',
      title: getCurrentLayout() === 'table' ? 'Switch to Outline layout' : 'Switch to Table layout',
      sub: 'Toggle between nested bullets and table view',
      run: () => toggleLayout(),
    },
    {
      group: 'Actions',
      title: 'Export as PDF',
      sub: `Save current view as PDF (${getCurrentLayout()} layout)`,
      run: () =>
        exportAsPdf({
          scope: 'current',
          layout: 'active',
          expandCollapsed: true,
          includeCompleted: true,
        }),
    },
    {
      group: 'Actions',
      title: 'Export as PDF (Table layout)',
      sub: 'Print current view as a structured PDF table',
      run: () =>
        exportAsPdf({
          scope: 'current',
          layout: 'table',
          expandCollapsed: true,
          includeCompleted: true,
        }),
    },
    {
      group: 'Actions',
      title: store.state.settings.hideCompleted ? 'Show completed items' : 'Hide completed items',
      sub: 'Toggle visibility of checked bullets',
      run: () => store.updateSettings({ hideCompleted: !store.state.settings.hideCompleted }),
    },
    {
      group: 'Actions',
      title: 'Expand all under current view',
      sub: 'Open every nested bullet',
      run: () => store.setAllCollapsedUnder(store.state.zoomId, false),
    },
    {
      group: 'Actions',
      title: 'Collapse all under current view',
      sub: 'Fold every nested bullet',
      run: () => store.setAllCollapsedUnder(store.state.zoomId, true),
    },
    {
      group: 'Actions',
      title: 'Move bullet / page to…',
      sub: 'Move active bullet (or current page) into another node',
      run: () => {
        const targetId =
          activeNodeId && activeNodeId !== store.state.rootId && store.getNode(activeNodeId)
            ? activeNodeId
            : store.state.zoomId;
        if (targetId === store.state.rootId) {
          showToast('Click a bullet first, or use its ⋯ menu → Move to…');
          return;
        }
        openMoveDialog(targetId);
      },
    },
    {
      group: 'Actions',
      title: 'Share current page (read-only)…',
      sub: 'Create a private link or HTML file containing only this page',
      run: () => openShareDialog(store.state.zoomId),
    },
    {
      group: 'Actions',
      title: 'Import / Export (JSON, OPML, Markdown, PDF)',
      sub: 'Backup, export PDF, or migrate from Workflowy',
      run: () => openDialog(el.ioDialog),
    },
    {
      group: 'Actions',
      title: 'GitHub Gist Sync settings',
      sub: 'Sync across devices with a private Gist',
      run: () => openSyncDialog(),
    },
    {
      group: 'Actions',
      title: 'Keyboard shortcuts',
      sub: 'View all hotkeys',
      run: () => openDialog(el.shortcutsDialog),
    },
  ];
}

function renderPaletteResults() {
  const q = el.paletteInput.value.trim().toLowerCase();
  el.paletteResults.textContent = '';
  paletteItems = [];

  // Matching nodes across entire outline
  const matchingNodes = [];
  for (const node of Object.values(store.state.nodes)) {
    if (node.id === store.state.rootId) continue;
    if (!q && !node.starred) continue;
    const text = plainPreview(node.text) || 'Untitled';
    const hay = `${node.text} ${node.note}`.toLowerCase();
    if (!q || hay.includes(q)) {
      matchingNodes.push({
        group: q ? 'Jump to bullet' : 'Starred',
        title: text,
        sub: store
          .getBreadcrumbs(node.id)
          .slice(0, -1)
          .map((b) => plainPreview(b.text) || 'Home')
          .join(' › '),
        run: () => {
          setSearchQuery('');
          store.setZoom(node.id);
        },
      });
    }
  }

  const commands = getPaletteCommands().filter((c) => {
    if (!q) return true;
    return `${c.title} ${c.sub}`.toLowerCase().includes(q);
  });

  const combined = [...matchingNodes.slice(0, 12), ...commands];
  paletteItems = combined;
  if (paletteIndex >= combined.length) paletteIndex = 0;

  if (!combined.length) {
    const empty = document.createElement('li');
    empty.className = 'palette-empty';
    empty.textContent = 'No matching bullets or commands.';
    el.paletteResults.appendChild(empty);
    return;
  }

  let lastGroup = '';
  combined.forEach((item, idx) => {
    if (item.group !== lastGroup) {
      lastGroup = item.group;
      const g = document.createElement('li');
      g.className = 'palette-group-label';
      g.textContent = item.group;
      el.paletteResults.appendChild(g);
    }
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `palette-item${idx === paletteIndex ? ' is-selected' : ''}`;
    btn.setAttribute('role', 'option');
    btn.setAttribute('aria-selected', String(idx === paletteIndex));

    const main = document.createElement('div');
    main.className = 'palette-item-main';
    const title = document.createElement('div');
    title.className = 'palette-item-title';
    title.textContent = item.title;
    main.appendChild(title);
    if (item.sub) {
      const sub = document.createElement('div');
      sub.className = 'palette-item-sub';
      sub.textContent = item.sub;
      main.appendChild(sub);
    }
    btn.appendChild(main);
    btn.addEventListener('click', () => {
      el.paletteDialog.close();
      item.run();
    });
    btn.addEventListener('mouseenter', () => {
      paletteIndex = idx;
      highlightPaletteIndex();
    });
    li.appendChild(btn);
    el.paletteResults.appendChild(li);
  });
}

function highlightPaletteIndex() {
  const btns = el.paletteResults.querySelectorAll('.palette-item');
  btns.forEach((b, i) => {
    const active = i === paletteIndex;
    b.classList.toggle('is-selected', active);
    b.setAttribute('aria-selected', String(active));
    if (active) b.scrollIntoView({ block: 'nearest' });
  });
}

el.paletteInput.addEventListener('input', () => {
  paletteIndex = 0;
  renderPaletteResults();
});

el.paletteInput.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    if (paletteItems.length) {
      paletteIndex = (paletteIndex + 1) % paletteItems.length;
      highlightPaletteIndex();
    }
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    if (paletteItems.length) {
      paletteIndex = (paletteIndex - 1 + paletteItems.length) % paletteItems.length;
      highlightPaletteIndex();
    }
  } else if (e.key === 'Enter') {
    e.preventDefault();
    const chosen = paletteItems[paletteIndex];
    if (chosen) {
      el.paletteDialog.close();
      chosen.run();
    }
  }
});

// ==========================================================================
// Move Node To… Picker Dialog
// ==========================================================================

function openMoveDialog(sourceId, bulkIds = null) {
  if (!el.moveDialog) return;

  if (Array.isArray(bulkIds) && bulkIds.length > 0) {
    moveSourceIds = store.filterTopLevelIds(bulkIds);
    if (!moveSourceIds.length) return;
    moveSourceId = moveSourceIds[0];
    moveIndex = 0;
    el.moveDialogTitle.textContent = `Move ${moveSourceIds.length} selected item${moveSourceIds.length === 1 ? '' : 's'} to…`;
    el.moveSearchInput.value = '';
    renderMoveResults();
    if (!el.moveDialog.open) el.moveDialog.showModal();
    el.moveSearchInput.focus();
    return;
  }

  moveSourceIds = null;
  if (!sourceId || sourceId === store.state.rootId) {
    showToast('Home cannot be moved');
    return;
  }
  const srcNode = store.getNode(sourceId);
  if (!srcNode) return;

  moveSourceId = sourceId;
  moveIndex = 0;
  const label = plainPreview(srcNode.text) || 'Untitled bullet';
  const truncated = label.length > 44 ? `${label.slice(0, 43)}…` : label;
  const subStats = store.getSubtreeStats(sourceId);
  const childHint = subStats.total > 0 ? ` (+${subStats.total} nested)` : '';
  el.moveDialogTitle.textContent = `Move “${truncated}”${childHint} to…`;
  el.moveSearchInput.value = '';
  renderMoveResults();
  if (!el.moveDialog.open) el.moveDialog.showModal();
  el.moveSearchInput.focus();
}

function getMoveCandidates(sourceId, query) {
  const excludedSources = moveSourceIds?.length ? moveSourceIds : [sourceId];
  const currentParentId = moveSourceIds?.length > 1 ? null : store.getParentId(sourceId);
  const q = (query || '').trim();
  const candidates = [];

  for (const node of Object.values(store.state.nodes)) {
    if (excludedSources.some((sid) => sid === node.id || store.isAncestor(sid, node.id))) continue;

    const isRoot = node.id === store.state.rootId;
    const title = isRoot ? 'Home (top level)' : plainPreview(node.text) || 'Untitled bullet';
    const pathNodes = isRoot ? [] : store.getBreadcrumbs(node.id).slice(0, -1);
    const pathStr = pathNodes.map((p) => plainPreview(p.text) || 'Home').join(' › ');
    const isCurrentParent = node.id === currentParentId;

    let score = 0;
    if (!q) {
      score = isRoot ? 2000 : isCurrentParent ? 1500 : 100 - Math.min(pathNodes.length * 10, 80);
    } else {
      const titleScore = fuzzyMatchScore(q, title);
      const pathScore = pathStr ? fuzzyMatchScore(q, pathStr) * 0.6 : 0;
      score = Math.max(titleScore, pathScore);
      if (score === 0) continue;
    }

    candidates.push({
      id: node.id,
      title,
      sub: isRoot ? 'Root outline' : pathStr || 'Home',
      isCurrentParent,
      isRoot,
      score,
    });
  }

  candidates.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.title.localeCompare(b.title);
  });

  return candidates.slice(0, 60);
}

function renderMoveResults() {
  if (!el.moveResults || !moveSourceId) return;
  const q = el.moveSearchInput.value.trim();
  el.moveResults.textContent = '';

  const list = getMoveCandidates(moveSourceId, q);
  moveItems = list;

  // Default highlight to first selectable (non-current-parent) destination
  const firstValid = list.findIndex((c) => !c.isCurrentParent);
  moveIndex = firstValid !== -1 ? firstValid : 0;

  if (!list.length) {
    const empty = document.createElement('li');
    empty.className = 'palette-empty';
    empty.textContent = `No matching destination for “${q}”.`;
    el.moveResults.appendChild(empty);
    return;
  }

  list.forEach((item, idx) => {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.role = 'option';
    btn.className = `palette-item${idx === moveIndex ? ' is-selected' : ''}${item.isCurrentParent ? ' is-current-parent' : ''}`;
    btn.setAttribute('aria-selected', String(idx === moveIndex));

    const main = document.createElement('div');
    main.className = 'palette-item-main';
    const title = document.createElement('div');
    title.className = 'palette-item-title';
    title.textContent = item.title;
    const sub = document.createElement('div');
    sub.className = 'palette-item-sub';
    sub.textContent = item.sub;
    main.append(title, sub);
    btn.appendChild(main);

    if (item.isCurrentParent) {
      const badge = document.createElement('span');
      badge.className = 'move-current-badge';
      badge.textContent = 'Current';
      btn.appendChild(badge);
    }

    btn.addEventListener('mouseenter', () => {
      moveIndex = idx;
      highlightMoveIndex();
    });
    btn.addEventListener('click', () => {
      if (item.isCurrentParent) return;
      executeMoveNode(item.id);
    });

    li.appendChild(btn);
    el.moveResults.appendChild(li);
  });
}

function highlightMoveIndex() {
  const btns = el.moveResults.querySelectorAll('.palette-item');
  btns.forEach((b, i) => {
    const active = i === moveIndex;
    b.classList.toggle('is-selected', active);
    b.setAttribute('aria-selected', String(active));
    if (active) b.scrollIntoView({ block: 'nearest' });
  });
}

function executeMoveNode(targetParentId) {
  if (!moveSourceId || !targetParentId) return;
  const tgtNode = store.getNode(targetParentId);
  if (!tgtNode) return;

  const pos = document.querySelector('input[name="move-position"]:checked')?.value || 'bottom';
  const insertIdx = pos === 'top' ? 0 : tgtNode.children.length;
  const tgtLabel = targetParentId === store.state.rootId ? 'Home' : plainPreview(tgtNode.text) || 'destination';

  if (Array.isArray(moveSourceIds) && moveSourceIds.length > 0) {
    const movedCount = store.moveNodes(moveSourceIds, targetParentId, insertIdx);
    if (el.moveDialog?.open) el.moveDialog.close();
    moveSourceId = null;
    moveSourceIds = null;
    clearSelection();
    if (movedCount > 0) {
      showToast(`Moved ${movedCount} item${movedCount === 1 ? '' : 's'} to “${tgtLabel}” (⌘Z to undo)`);
    }
    return;
  }

  const srcNode = store.getNode(moveSourceId);
  if (!srcNode) return;
  const srcLabel = plainPreview(srcNode.text) || 'item';
  const moved = store.moveNode(moveSourceId, targetParentId, insertIdx);

  if (el.moveDialog?.open) el.moveDialog.close();
  moveSourceId = null;
  moveSourceIds = null;

  if (moved) {
    showToast(`Moved “${srcLabel}” to “${tgtLabel}” (⌘Z to undo)`);
  }
}

el.moveSearchInput?.addEventListener('input', () => {
  renderMoveResults();
});

el.moveSearchInput?.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    if (moveItems.length) {
      moveIndex = (moveIndex + 1) % moveItems.length;
      highlightMoveIndex();
    }
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    if (moveItems.length) {
      moveIndex = (moveIndex - 1 + moveItems.length) % moveItems.length;
      highlightMoveIndex();
    }
  } else if (e.key === 'Enter') {
    e.preventDefault();
    const chosen = moveItems[moveIndex];
    if (chosen && !chosen.isCurrentParent) {
      executeMoveNode(chosen.id);
    }
  }
});

// ==========================================================================
// Native Dialog Helpers (with backdrop light-dismiss)
// ==========================================================================

function openDialog(dialog) {
  if (!dialog.open) dialog.showModal();
}

for (const dialog of document.querySelectorAll('dialog')) {
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) dialog.close();
  });
}

for (const btn of document.querySelectorAll('[data-close-dialog]')) {
  btn.addEventListener('click', () => {
    const target = document.getElementById(btn.dataset.closeDialog);
    if (target) target.close();
  });
}

// ==========================================================================
// Import / Export Handlers
// ==========================================================================

let pdfCleanupTimer = null;
let originalDocTitle = '';

function slugifyFilename(text) {
  return (text || 'outline')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'outline';
}

function cleanupPdfExport() {
  if (pdfCleanupTimer) {
    clearTimeout(pdfCleanupTimer);
    pdfCleanupTimer = null;
  }
  document.body.classList.remove('is-pdf-exporting');
  if (el.printRoot) el.printRoot.textContent = '';
  if (originalDocTitle) {
    document.title = originalDocTitle;
    originalDocTitle = '';
  }
}

function exportAsPdf({
  scope = 'current',
  layout = 'active',
  expandCollapsed = true,
  includeCompleted = true,
} = {}) {
  if (!el.printRoot) {
    window.print();
    return;
  }

  cleanupPdfExport();
  const startNodeId = scope === 'full' ? store.state.rootId : store.state.zoomId;
  const resolvedLayout = layout === 'active' ? getCurrentLayout() : layout === 'table' ? 'table' : 'outline';
  const breadcrumbs = store.getBreadcrumbs(startNodeId);

  const info = buildPrintDocument(el.printRoot, store.state, {
    startNodeId,
    breadcrumbs,
    layout: resolvedLayout,
    expandCollapsed,
    includeCompleted,
  });

  if (el.ioDialog?.open) el.ioDialog.close();
  originalDocTitle = document.title;
  document.title = `flowtree-${slugifyFilename(info.title)}-${dateStamp()}`;
  document.body.classList.add('is-pdf-exporting');

  const onAfterPrint = () => {
    window.removeEventListener('afterprint', onAfterPrint);
    cleanupPdfExport();
  };
  window.addEventListener('afterprint', onAfterPrint);

  showToast(`Opening PDF export (${resolvedLayout} layout)`);
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      window.print();
      // Fallback cleanup in case a browser does not fire afterprint
      pdfCleanupTimer = setTimeout(() => {
        window.removeEventListener('afterprint', onAfterPrint);
        cleanupPdfExport();
      }, 60000);
    });
  });
}

el.exportJsonBtn.addEventListener('click', () => {
  triggerDownload(`flowtree-backup-${dateStamp()}.json`, exportJSON(store.state), 'application/json');
  showToast('Exported JSON backup');
});

el.exportOpmlBtn.addEventListener('click', () => {
  triggerDownload(`flowtree-outline-${dateStamp()}.opml`, exportOPML(store.state), 'text/xml');
  showToast('Exported Workflowy-compatible OPML');
});

el.exportMdBtn.addEventListener('click', () => {
  triggerDownload(`flowtree-outline-${dateStamp()}.md`, exportMarkdown(store.state), 'text/markdown');
  showToast('Exported Markdown outline');
});

el.exportPdfBtn?.addEventListener('click', () => {
  exportAsPdf({
    scope: el.pdfScopeSelect?.value || 'current',
    layout: el.pdfLayoutSelect?.value || 'active',
    expandCollapsed: el.pdfExpandCheck ? el.pdfExpandCheck.checked : true,
    includeCompleted: el.pdfCompletedCheck ? el.pdfCompletedCheck.checked : true,
  });
});

// ==========================================================================
// Private Page / Subtree Sharing & Isolated Read-Only Viewer
// ==========================================================================

async function refreshShareLink() {
  if (!shareNodeId || !el.shareUrlInput) return;
  const node = store.getNode(shareNodeId);
  if (!node) return;

  const layout = el.shareLayoutSelect?.value === 'table' ? 'table' : 'outline';
  const includeCompleted = el.shareCompletedCheck ? el.shareCompletedCheck.checked : true;
  const expandAll = el.shareExpandCheck ? el.shareExpandCheck.checked : true;

  el.shareUrlInput.value = 'Generating private link…';
  if (el.shareWarning) el.shareWarning.hidden = true;

  const res = await buildShareUrl(store.state, shareNodeId, {
    includeCompleted,
    expandAll,
    layout,
  });
  if (!res) return;
  shareCurrentResult = res;

  el.shareTargetName.textContent = plainPreview(node.text) || 'Untitled page';
  el.shareTargetMeta.textContent = `${res.count} nested bullet${res.count === 1 ? '' : 's'}${res.completedCount ? ` · ${res.completedCount} done` : ''} · Read-only snapshot`;
  el.shareUrlInput.value = res.url;

  const kb = (res.bytes / 1024).toFixed(1);
  const modeLabel = res.hash.startsWith('#s=z') ? 'compact compressed' : 'compact';
  el.shareSizeInfo.textContent = `Offline link size: ${res.bytes} chars (${kb} KB, ${modeLabel} in #hash — never uploaded).`;

  if (res.warning && el.shareWarning) {
    el.shareWarning.textContent = res.warning;
    el.shareWarning.hidden = false;
  }
}

function updateShareShortUI() {
  if (!el.shareShortBtn || !shareNodeId) return;
  const hasToken = Boolean(getSavedToken());
  const existingId = getSavedShareGistId(shareNodeId);

  if (!hasToken) {
    if (el.shareShortHint) {
      el.shareShortHint.textContent = 'Optional: connect GitHub Sync once to create ~35-char updatable & revocable links via a separate unlisted Gist.';
    }
    el.shareShortBtn.textContent = 'Connect GitHub Sync';
    if (el.shareRevokeBtn) el.shareRevokeBtn.hidden = true;
    if (el.shareShortResult) el.shareShortResult.hidden = true;
    if (el.shareShortStatus) el.shareShortStatus.hidden = true;
    return;
  }

  if (existingId) {
    const base = `${window.location.origin}${window.location.pathname}${window.location.search}`;
    const shortUrl = `${base}#g=${existingId}`;
    if (el.shareShortHint) {
      el.shareShortHint.textContent = 'Hosted in its own unlisted GitHub Gist containing only this page.';
    }
    el.shareShortBtn.textContent = 'Update short link';
    if (el.shareRevokeBtn) el.shareRevokeBtn.hidden = false;
    if (el.shareShortResult) el.shareShortResult.hidden = false;
    if (el.shareShortUrlInput) el.shareShortUrlInput.value = shortUrl;
    if (el.shareShortStatus) {
      el.shareShortStatus.hidden = false;
      el.shareShortStatus.textContent = `Short link length: ${shortUrl.length} chars (your main backup Gist is separate and untouched).`;
    }
  } else {
    if (el.shareShortHint) {
      el.shareShortHint.textContent = 'Creates a separate unlisted GitHub Gist containing only this page.';
    }
    el.shareShortBtn.textContent = 'Create short link';
    if (el.shareRevokeBtn) el.shareRevokeBtn.hidden = true;
    if (el.shareShortResult) el.shareShortResult.hidden = true;
    if (el.shareShortStatus) el.shareShortStatus.hidden = true;
  }
}

function openShareDialog(nodeId = store.state.zoomId) {
  if (!el.shareDialog || !store.getNode(nodeId)) return;
  shareNodeId = nodeId;
  shareCurrentResult = null;
  if (el.shareLayoutSelect) {
    el.shareLayoutSelect.value = getCurrentLayout();
  }
  updateShareShortUI();
  openDialog(el.shareDialog);
  refreshShareLink();
}

el.shareShortBtn?.addEventListener('click', async () => {
  const token = getSavedToken();
  if (!token) {
    if (el.shareDialog?.open) el.shareDialog.close();
    openSyncDialog();
    return;
  }
  if (!shareCurrentResult) await refreshShareLink();
  const snap = shareCurrentResult?.snapshot;
  if (!snap || !shareNodeId) return;

  const existingId = getSavedShareGistId(shareNodeId);
  el.shareShortBtn.disabled = true;
  el.shareShortBtn.textContent = existingId ? 'Updating…' : 'Creating…';
  try {
    const out = await publishShortShareGist({
      token,
      nodeId: shareNodeId,
      existingGistId: existingId,
      snapshot: snap,
    });
    updateShareShortUI();
    try {
      await navigator.clipboard.writeText(out.url);
      showToast(out.updated ? 'Updated & copied short link!' : 'Created & copied ultra-short link!');
    } catch {
      showToast(out.updated ? 'Updated short link!' : 'Created ultra-short link!');
    }
  } catch (err) {
    updateShareShortUI();
    showToast(err?.message || 'Could not create short link', 'error');
  } finally {
    el.shareShortBtn.disabled = false;
  }
});

el.shareShortCopyBtn?.addEventListener('click', async () => {
  const url = el.shareShortUrlInput?.value;
  if (!url) return;
  try {
    await navigator.clipboard.writeText(url);
    showToast('Copied ultra-short link');
  } catch {
    el.shareShortUrlInput?.select();
    window.prompt('Copy short share link:', url);
  }
});

el.shareRevokeBtn?.addEventListener('click', async () => {
  const token = getSavedToken();
  const gistId = getSavedShareGistId(shareNodeId);
  if (!token || !gistId) return;
  if (!window.confirm('Revoke this short link? Anyone trying to open it will no longer be able to view this page.')) return;
  el.shareRevokeBtn.disabled = true;
  try {
    await revokeShortShareGist({ token, nodeId: shareNodeId, gistId });
    updateShareShortUI();
    showToast('Revoked short link');
  } catch (err) {
    showToast(err?.message || 'Could not revoke link', 'error');
  } finally {
    el.shareRevokeBtn.disabled = false;
  }
});

el.shareLayoutSelect?.addEventListener('change', refreshShareLink);
el.shareCompletedCheck?.addEventListener('change', refreshShareLink);
el.shareExpandCheck?.addEventListener('change', refreshShareLink);

el.shareUrlInput?.addEventListener('focus', () => {
  el.shareUrlInput.select();
});

el.shareCopyBtn?.addEventListener('click', async () => {
  if (!shareCurrentResult) await refreshShareLink();
  const url = shareCurrentResult?.url;
  if (!url) return;
  try {
    await navigator.clipboard.writeText(url);
    showToast('Copied private share link (this page only)');
  } catch {
    el.shareUrlInput?.select();
    window.prompt('Copy private share link:', url);
  }
});

el.shareHtmlBtn?.addEventListener('click', async () => {
  if (!shareCurrentResult) await refreshShareLink();
  const snap = shareCurrentResult?.snapshot;
  if (!snap) return;
  const html = buildStandaloneShareHtml(snap);
  const slug = slugifyFilename(plainPreview(snap.root.t) || 'shared-note');
  triggerDownload(`flowtree-${slug}-${dateStamp()}.html`, html, 'text/html;charset=utf-8');
  showToast('Downloaded standalone read-only HTML file');
});

el.sharePreviewBtn?.addEventListener('click', async () => {
  if (!shareCurrentResult) await refreshShareLink();
  const url = shareCurrentResult?.url;
  if (!url) return;
  window.open(url, '_blank', 'noopener,noreferrer');
});

function renderShareError(message) {
  if (!el.shareViewContent) return;
  el.shareViewContent.textContent = '';
  el.shareViewContent.className = 'share-view-content';
  const card = document.createElement('div');
  card.className = 'share-error-card';
  const h1 = document.createElement('h1');
  h1.textContent = 'Cannot open shared page';
  const p = document.createElement('p');
  p.textContent = message || 'This share link appears invalid or incomplete.';
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn btn-primary';
  btn.textContent = 'Open my FlowTree';
  btn.addEventListener('click', () => {
    exitShareMode();
  });
  card.append(h1, p, btn);
  el.shareViewContent.appendChild(card);
}

function shareMatchesQuery(item, qLower) {
  if (!qLower) return true;
  const hit = `${item.t || ''} ${item.n || ''}`.toLowerCase().includes(qLower);
  if (hit) return true;
  return Array.isArray(item.k) && item.k.some((child) => shareMatchesQuery(child, qLower));
}

function shareRichTextOpts(query) {
  return {
    query,
    onTagClick: (tag) => {
      activeShareQuery = tag;
      if (el.shareSearchInput) el.shareSearchInput.value = tag;
      renderShareView();
    },
    // Never look up or create concepts in any workspace from a shared page
    onWikiClick: null,
    wikiExists: () => true,
  };
}

function renderShareView() {
  if (!el.shareViewContent) return;
  const snap = activeShareSnapshot;
  if (!snap || !snap.root) return;

  el.shareViewOutlineBtn?.classList.toggle('active', activeShareLayout === 'outline');
  el.shareViewTableBtn?.classList.toggle('active', activeShareLayout === 'table');
  el.shareViewContent.className = `share-view-content${activeShareLayout === 'table' ? ' is-table' : ''}`;
  el.shareViewContent.textContent = '';

  const q = activeShareQuery.trim();
  const qLower = q.toLowerCase();

  // Header
  const header = document.createElement('header');
  header.className = 'share-page-header';
  const h1 = document.createElement('h1');
  h1.className = 'share-page-title';
  renderRichText(h1, snap.root.t || 'Shared Note', shareRichTextOpts(q));
  header.appendChild(h1);

  if (snap.root.n) {
    const noteEl = document.createElement('div');
    noteEl.className = 'share-page-note';
    renderNoteContent(noteEl, snap.root.n, shareRichTextOpts(q));
    header.appendChild(noteEl);
  }

  // Collect visible items
  const rows = [];
  let doneCount = 0;
  const collect = (kids, depth, path) => {
    if (!Array.isArray(kids)) return;
    kids.forEach((item, idx) => {
      if (!item || !shareMatchesQuery(item, qLower)) return;
      const key = `${path}.${idx}`;
      if (item.c) doneCount += 1;
      const hasChildren = Array.isArray(item.k) && item.k.length > 0;
      const isCollapsed = !qLower && activeShareCollapsed.has(key);
      rows.push({ item, depth, key, hasChildren, isCollapsed });
      if (hasChildren && !isCollapsed) {
        collect(item.k, depth + 1, key);
      }
    });
  };
  collect(snap.root.k || [], 0, 'r');

  const meta = document.createElement('div');
  meta.className = 'share-page-meta';
  const dateStr = snap.at
    ? new Date(snap.at).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
    : '';
  meta.textContent = `Shared read-only snapshot${dateStr ? ` · ${dateStr}` : ''} · ${rows.length} item${rows.length === 1 ? '' : 's'}${doneCount ? ` · ${doneCount} done` : ''}`;
  header.appendChild(meta);
  el.shareViewContent.appendChild(header);

  if (rows.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'muted';
    empty.textContent = q ? `No items match “${q}” in this shared page.` : 'This shared page has no nested items.';
    el.shareViewContent.appendChild(empty);
    return;
  }

  if (activeShareLayout === 'table') {
    const container = document.createElement('div');
    container.className = 'table-container';
    const scroll = document.createElement('div');
    scroll.className = 'table-scroll';
    const table = document.createElement('table');
    table.className = 'outline-table';
    table.setAttribute('aria-label', 'Shared outline table');

    const thead = document.createElement('thead');
    const hr = document.createElement('tr');
    for (const label of ['Item', 'Note', 'Tags', 'Due', 'Status']) {
      const th = document.createElement('th');
      th.scope = 'col';
      th.textContent = label;
      hr.appendChild(th);
    }
    thead.appendChild(hr);
    table.appendChild(thead);

    const tbody = document.createElement('tbody');
    for (const { item, depth, key, hasChildren, isCollapsed } of rows) {
      const tr = document.createElement('tr');
      tr.className = `table-row is-depth-${Math.min(depth, 6)}`;
      if (item.c) tr.classList.add('is-completed');
      if (item.h) tr.classList.add(`is-hl-${item.h}`);

      const tdItem = document.createElement('td');
      const wrap = document.createElement('div');
      wrap.className = 'table-item-wrap';
      if (depth > 0) wrap.style.paddingLeft = `${Math.min(depth, 6) * 18}px`;

      const dot = hasChildren ? document.createElement('button') : document.createElement('span');
      dot.className = `share-dot${item.s ? ' is-starred' : ''}`;
      if (hasChildren) {
        dot.type = 'button';
        dot.textContent = isCollapsed ? '▸' : '▾';
        dot.setAttribute('aria-label', isCollapsed ? 'Expand' : 'Collapse');
        dot.addEventListener('click', () => {
          if (activeShareCollapsed.has(key)) activeShareCollapsed.delete(key);
          else activeShareCollapsed.add(key);
          renderShareView();
        });
      } else {
        dot.textContent = item.s ? '★' : '•';
      }

      const txt = document.createElement('div');
      txt.className = 'table-item-view';
      txt.style.cursor = 'default';
      renderRichText(txt, item.t || 'Untitled', shareRichTextOpts(q));
      wrap.append(dot, txt);
      tdItem.appendChild(wrap);

      const tdNote = document.createElement('td');
      if (item.n) {
        const nt = document.createElement('div');
        nt.className = 'table-note-view';
        nt.style.cursor = 'default';
        renderNoteContent(nt, item.n, { ...shareRichTextOpts(q), compact: true });
        tdNote.appendChild(nt);
      } else {
        const dash = document.createElement('span');
        dash.className = 'table-empty-dash';
        dash.textContent = '—';
        tdNote.appendChild(dash);
      }

      const fakeNode = { text: item.t || '', note: item.n || '' };
      const tdTags = document.createElement('td');
      const tdDue = document.createElement('td');
      const tags = extractTagsFromNode(fakeNode);
      if (tags.length) {
        const pwrap = document.createElement('div');
        pwrap.className = 'table-pills-wrap';
        for (const tag of tags) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'table-tag-pill';
          btn.textContent = tag;
          btn.addEventListener('click', () => {
            activeShareQuery = tag;
            if (el.shareSearchInput) el.shareSearchInput.value = tag;
            renderShareView();
          });
          pwrap.appendChild(btn);
        }
        tdTags.appendChild(pwrap);
      } else {
        const dash = document.createElement('span');
        dash.className = 'table-empty-dash';
        dash.textContent = '—';
        tdTags.appendChild(dash);
      }

      const dues = extractDueBadgesFromNode(fakeNode);
      if (dues.length) {
        const dwrap = document.createElement('div');
        dwrap.className = 'table-pills-wrap';
        for (const d of dues) {
          const sp = document.createElement('span');
          sp.className = `inline-date is-${d.status}`;
          sp.textContent = d.label;
          sp.title = `Due ${d.iso}`;
          dwrap.appendChild(sp);
        }
        tdDue.appendChild(dwrap);
      } else {
        const dash = document.createElement('span');
        dash.className = 'table-empty-dash';
        dash.textContent = '—';
        tdDue.appendChild(dash);
      }

      const tdStatus = document.createElement('td');
      const pill = document.createElement('span');
      pill.className = `share-status-pill ${item.c ? 'is-done' : 'is-open'}`;
      pill.textContent = item.c ? '✓ Done' : 'Open';
      tdStatus.appendChild(pill);

      tr.append(tdItem, tdNote, tdTags, tdDue, tdStatus);
      tbody.appendChild(tr);
    }

    table.appendChild(tbody);
    scroll.appendChild(table);
    container.appendChild(scroll);
    el.shareViewContent.appendChild(container);
    return;
  }

  // Outline view
  const buildList = (kids, path) => {
    const ul = document.createElement('ul');
    ul.className = 'share-outline-list';
    (kids || []).forEach((item, idx) => {
      if (!item || !shareMatchesQuery(item, qLower)) return;
      const key = `${path}.${idx}`;
      const hasChildren = Array.isArray(item.k) && item.k.length > 0;
      const isCollapsed = !qLower && activeShareCollapsed.has(key);

      const li = document.createElement('li');
      const row = document.createElement('div');
      row.className = 'share-outline-row';
      if (item.c) row.classList.add('is-completed');
      if (item.h) row.classList.add(`is-hl-${item.h}`);

      const dot = hasChildren ? document.createElement('button') : document.createElement('span');
      dot.className = `share-dot${item.s ? ' is-starred' : ''}`;
      if (hasChildren) {
        dot.type = 'button';
        dot.textContent = isCollapsed ? '▸' : '▾';
        dot.setAttribute('aria-label', isCollapsed ? 'Expand' : 'Collapse');
        dot.addEventListener('click', () => {
          if (activeShareCollapsed.has(key)) activeShareCollapsed.delete(key);
          else activeShareCollapsed.add(key);
          renderShareView();
        });
      } else {
        dot.textContent = item.c ? '✓' : item.s ? '★' : '•';
      }

      const body = document.createElement('div');
      body.className = 'share-item-body';
      const txt = document.createElement('div');
      txt.className = 'share-item-text';
      renderRichText(txt, item.t || 'Untitled', shareRichTextOpts(q));
      body.appendChild(txt);

      if (item.n) {
        const nt = document.createElement('div');
        nt.className = 'share-item-note';
        renderNoteContent(nt, item.n, shareRichTextOpts(q));
        body.appendChild(nt);
      }

      row.append(dot, body);
      li.appendChild(row);
      if (hasChildren && !isCollapsed) {
        li.appendChild(buildList(item.k, key));
      }
      ul.appendChild(li);
    });
    return ul;
  };

  el.shareViewContent.appendChild(buildList(snap.root.k || [], 'r'));
}

async function enterShareMode(hash) {
  isShareMode = true;
  for (const dlg of document.querySelectorAll('dialog[open]')) {
    dlg.close();
  }
  closeNodeMenu();
  document.body.classList.add('is-share-mode');
  if (el.shareView) el.shareView.hidden = false;
  applyTheme();

  const decoded = await decodeShareHash(hash);
  if (!decoded || decoded.error) {
    renderShareError(decoded?.error || 'This share link could not be loaded.');
    return;
  }

  activeShareSnapshot = decoded.snapshot;
  activeShareLayout = decoded.snapshot.l === 'table' ? 'table' : 'outline';
  activeShareQuery = '';
  activeShareCollapsed.clear();
  if (el.shareSearchInput) el.shareSearchInput.value = '';

  const seedCollapsed = (kids, path) => {
    (kids || []).forEach((item, idx) => {
      const key = `${path}.${idx}`;
      if (item?.x) activeShareCollapsed.add(key);
      if (Array.isArray(item?.k)) seedCollapsed(item.k, key);
    });
  };
  seedCollapsed(activeShareSnapshot.root.k || [], 'r');

  const title = plainPreview(activeShareSnapshot.root.t) || 'Shared Note';
  document.title = `${title} — Shared from FlowTree`;
  renderShareView();
}

function exitShareMode() {
  isShareMode = false;
  activeShareSnapshot = null;
  document.body.classList.remove('is-share-mode');
  if (el.shareView) el.shareView.hidden = true;
  document.title = 'FlowTree — Personal Outliner';
  try {
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
  } catch {
    // ignore
  }
  renderAll();
}

el.shareSearchInput?.addEventListener('input', () => {
  activeShareQuery = el.shareSearchInput.value;
  renderShareView();
});

el.shareViewOutlineBtn?.addEventListener('click', () => {
  activeShareLayout = 'outline';
  renderShareView();
});

el.shareViewTableBtn?.addEventListener('click', () => {
  activeShareLayout = 'table';
  renderShareView();
});

el.shareViewPdfBtn?.addEventListener('click', () => {
  if (!activeShareSnapshot || !el.printRoot) return;
  const standalone = snapshotToStandaloneState(activeShareSnapshot);
  cleanupPdfExport();
  const info = buildPrintDocument(el.printRoot, standalone, {
    startNodeId: standalone.rootId,
    breadcrumbs: [],
    layout: activeShareLayout,
    expandCollapsed: true,
    includeCompleted: true,
  });
  originalDocTitle = document.title;
  document.title = `flowtree-${slugifyFilename(info.title)}-${dateStamp()}`;
  document.body.classList.add('is-pdf-exporting');
  const onAfterPrint = () => {
    window.removeEventListener('afterprint', onAfterPrint);
    cleanupPdfExport();
  };
  window.addEventListener('afterprint', onAfterPrint);
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      window.print();
      pdfCleanupTimer = setTimeout(() => {
        window.removeEventListener('afterprint', onAfterPrint);
        cleanupPdfExport();
      }, 60000);
    });
  });
});

el.shareViewMdBtn?.addEventListener('click', () => {
  if (!activeShareSnapshot) return;
  const standalone = snapshotToStandaloneState(activeShareSnapshot);
  const title = plainPreview(activeShareSnapshot.root.t) || 'Shared Note';
  const body = exportMarkdown(standalone, standalone.rootId);
  const md = `# ${title}\n${activeShareSnapshot.root.n ? `\n> ${activeShareSnapshot.root.n.replace(/\n/g, '\n> ')}\n` : ''}\n${body}`;
  triggerDownload(`flowtree-${slugifyFilename(title)}-${dateStamp()}.md`, md, 'text/markdown');
  showToast('Downloaded shared page as Markdown');
});

el.shareViewSaveBtn?.addEventListener('click', () => {
  if (!activeShareSnapshot) return;
  const title = plainPreview(activeShareSnapshot.root.t) || 'Shared Note';
  if (!window.confirm(`Save a copy of “${title}” into your own FlowTree Home?`)) return;
  const forest = snapshotToForest(activeShareSnapshot);
  const root = store.getRoot();
  const beforeLen = root ? root.children.length : 0;
  store.appendForest(store.state.rootId, forest);
  const addedId = root && root.children.length > beforeLen ? root.children[beforeLen] : store.state.rootId;
  exitShareMode();
  store.setZoom(addedId);
  showToast(`Saved “${title}” to your FlowTree`);
});

el.importFileInput.addEventListener('change', async () => {
  const file = el.importFileInput.files?.[0];
  el.importFileInput.value = '';
  if (!file) return;

  const mode = document.querySelector('input[name="import-mode"]:checked')?.value || 'append';
  try {
    const text = await file.text();
    const parsed = parseImportedContent(file.name, text);
    if (mode === 'replace' && parsed.format === 'json' && parsed.rawState) {
      store.replaceAllNodes(parsed.rawState);
      showToast('Replaced outline from JSON backup');
    } else if (mode === 'replace') {
      const fresh = buildDemoState();
      fresh.nodes = {
        root: {
          ...fresh.nodes.root,
          children: [],
        },
      };
      store.replaceAllNodes(fresh);
      const count = store.appendForest(store.state.rootId, parsed.forest);
      showToast(`Imported ${count} items (${parsed.format.toUpperCase()})`);
    } else {
      const count = store.appendForest(store.state.zoomId, parsed.forest);
      showToast(`Imported ${count} items (${parsed.format.toUpperCase()})`);
    }
    el.ioDialog.close();
  } catch (err) {
    showToast(`Import failed: ${err.message}`, 'error');
  }
});

el.loadDemoBtn.addEventListener('click', () => {
  const ok = window.confirm('Replace your current outline with the FlowTree sample outline? (You can Undo with ⌘Z.)');
  if (!ok) return;
  store.replaceAllNodes(buildDemoState());
  el.ioDialog.close();
  showToast('Loaded sample outline');
});

el.clearCompletedBtn.addEventListener('click', () => {
  const count = store.clearCompleted();
  showToast(count ? `Removed ${count} completed item${count === 1 ? '' : 's'}` : 'No completed items to remove');
});

// ==========================================================================
// GitHub Gist Sync Handlers
// ==========================================================================

function openSyncDialog() {
  const token = getSavedToken();
  const gistId = store.state.settings.gistId || '';
  el.syncTokenInput.value = token;
  el.syncGistInput.value = gistId;
  el.syncAutoInput.checked = store.state.settings.gistAutoSync !== false;
  el.syncPairSection.hidden = !(token && gistId);
  if (syncStatusKind === 'error' && syncErrorText) {
    el.syncStatusMsg.textContent = syncErrorText;
    el.syncStatusMsg.className = 'sync-status-msg is-error';
  } else if (store.state.settings.lastSyncedAt) {
    el.syncStatusMsg.textContent = `Last synced ${formatRelativeTime(store.state.settings.lastSyncedAt)}.`;
    el.syncStatusMsg.className = 'sync-status-msg is-ok';
  } else {
    el.syncStatusMsg.textContent = 'Not synced yet — paste your token and click Sync now.';
    el.syncStatusMsg.className = 'sync-status-msg muted';
  }
  openDialog(el.syncDialog);
}

function saveSyncFields() {
  const token = el.syncTokenInput.value.trim();
  const gistId = el.syncGistInput.value.trim();
  const gistAutoSync = el.syncAutoInput.checked;
  setSavedToken(token);
  store.updateSettings({ gistId, gistAutoSync }, true);
  el.syncPairSection.hidden = !(token && gistId);
  updateSyncUI();
  return { token, gistId, gistAutoSync };
}

function setSyncBusy(busy) {
  syncInFlight = busy;
  if (el.syncNowBtn) el.syncNowBtn.disabled = busy;
  if (el.syncPushBtn) el.syncPushBtn.disabled = busy;
  if (el.syncPullBtn) el.syncPullBtn.disabled = busy;
}

function setSyncDialogMsg(text, kind = 'muted') {
  if (!el.syncDialog.open) return;
  el.syncStatusMsg.textContent = text;
  el.syncStatusMsg.className = `sync-status-msg ${kind}`;
}

async function performSync({ silent = false, source = 'manual' } = {}) {
  if (syncInFlight) return;
  const token = el.syncDialog.open ? el.syncTokenInput.value.trim() : getSavedToken();
  const gistId = el.syncDialog.open ? el.syncGistInput.value.trim() : store.state.settings.gistId;
  if (!token) {
    if (!silent) {
      setSyncDialogMsg('Please paste your GitHub Personal Access Token (gist scope).', 'is-error');
    }
    return;
  }
  if (!navigator.onLine) {
    syncStatusKind = 'offline';
    updateSyncUI();
    if (!silent) {
      setSyncDialogMsg('You are offline. Changes are saved locally and will sync when back online.', 'is-error');
      showToast('Offline — will sync when reconnected', 'error');
    }
    return;
  }

  // Defer background focus-pulls briefly while the user is actively typing
  if (silent && source === 'focus' && Date.now() - lastUserEditAt < 2500) {
    return;
  }

  lastAutoSyncAttemptAt = Date.now();
  syncStatusKind = 'syncing';
  syncErrorText = '';
  setSyncBusy(true);
  updateSyncUI();
  if (!silent) setSyncDialogMsg('Syncing with your private GitHub Gist…', 'muted');

  try {
    const result = await syncWithGist({ token, gistId, state: store.state });
    setSavedToken(token);
    store.updateSettings({ gistId: result.gistId }, true);

    if (result.state && result.localChanged) {
      const prevActive = activeNodeId;
      const activeEl = document.activeElement;
      const prevField = activeEl?.classList?.contains('node-note-input')
        ? 'note'
        : activeEl?.classList?.contains('node-text-input')
          ? 'text'
          : null;
      const prevSel = prevField ? activeEl.selectionStart : null;
      store.replaceAllNodes(result.state, { skipSync: true });
      if (prevActive && store.getNode(prevActive) && prevField && prevSel !== null) {
        focusNodeField(prevActive, prevField, prevSel);
      }
    }

    store.markSynced(result.syncedAt, result.lastModifiedAt);
    syncStatusKind = 'synced';
    el.syncPairSection.hidden = false;

    if (el.syncDialog.open) {
      el.syncGistInput.value = result.gistId;
      const msgMap = {
        created: `Created private Gist (${result.gistId}) and synced!`,
        merged: 'Merged changes from both devices and synced!',
        pulled: 'Pulled latest changes from GitHub Gist.',
        pushed: 'Pushed your latest changes to GitHub Gist.',
        noop: 'Already up to date.',
      };
      setSyncDialogMsg(msgMap[result.action] || 'Synced!', 'is-ok');
    }

    if (!silent) {
      const toastMap = {
        created: 'Created private GitHub Gist & synced!',
        merged: 'Merged edits from both devices',
        pulled: 'Pulled latest notes from GitHub',
        pushed: 'Synced latest notes to GitHub',
        noop: 'Already up to date',
      };
      showToast(toastMap[result.action] || 'Synced with GitHub Gist');
    } else if (result.action === 'pulled' || result.action === 'merged') {
      showToast(result.action === 'merged' ? 'Merged changes from your other device' : 'Updated from your other device');
    }
  } catch (err) {
    syncStatusKind = 'error';
    syncErrorText = err.message;
    setSyncDialogMsg(err.message, 'is-error');
    if (!silent) showToast(err.message, 'error');
  } finally {
    setSyncBusy(false);
    updateSyncUI();
  }
}

async function performPush({ silent = false } = {}) {
  if (syncInFlight) return;
  const token = el.syncDialog.open ? el.syncTokenInput.value.trim() : getSavedToken();
  const gistId = el.syncDialog.open ? el.syncGistInput.value.trim() : store.state.settings.gistId;
  if (!token) {
    if (!silent) setSyncDialogMsg('Please enter a GitHub token with gist scope.', 'is-error');
    return;
  }

  try {
    syncStatusKind = 'syncing';
    setSyncBusy(true);
    updateSyncUI();
    if (!silent) setSyncDialogMsg('Force pushing to GitHub Gist…', 'muted');
    const result = await pushToGist({ token, gistId, state: store.state });
    setSavedToken(token);
    store.updateSettings({ gistId: result.gistId }, true);
    store.markSynced(result.syncedAt, result.lastModifiedAt);
    syncStatusKind = 'synced';
    el.syncPairSection.hidden = false;
    if (el.syncDialog.open) {
      el.syncGistInput.value = result.gistId;
      setSyncDialogMsg(
        result.created ? `Created private Gist (${result.gistId}) and pushed!` : 'Force pushed to GitHub Gist.',
        'is-ok'
      );
    }
    if (!silent) showToast(result.created ? 'Created private GitHub Gist!' : 'Force pushed to GitHub Gist');
  } catch (err) {
    syncStatusKind = 'error';
    syncErrorText = err.message;
    setSyncDialogMsg(err.message, 'is-error');
    if (!silent) showToast(err.message, 'error');
  } finally {
    setSyncBusy(false);
    updateSyncUI();
  }
}

async function performPull() {
  if (syncInFlight) return;
  const token = el.syncTokenInput.value.trim() || getSavedToken();
  const gistId = el.syncGistInput.value.trim() || store.state.settings.gistId;
  try {
    syncStatusKind = 'syncing';
    setSyncBusy(true);
    updateSyncUI();
    setSyncDialogMsg('Force pulling from GitHub Gist…', 'muted');
    const { state, syncedAt } = await pullFromGist({ token, gistId });
    setSavedToken(token);
    store.updateSettings({ gistId }, true);
    store.replaceAllNodes(state, { skipSync: true });
    store.markSynced(syncedAt, store.state.lastModifiedAt);
    syncStatusKind = 'synced';
    el.syncPairSection.hidden = false;
    setSyncDialogMsg('Replaced local outline with latest GitHub Gist copy.', 'is-ok');
    showToast('Pulled outline from GitHub Gist');
  } catch (err) {
    syncStatusKind = 'error';
    syncErrorText = err.message;
    setSyncDialogMsg(err.message, 'is-error');
    showToast(err.message, 'error');
  } finally {
    setSyncBusy(false);
    updateSyncUI();
  }
}

el.syncNowBtn.addEventListener('click', () => {
  saveSyncFields();
  performSync({ silent: false, source: 'manual' });
});

el.syncSaveBtn.addEventListener('click', () => {
  saveSyncFields();
  setSyncDialogMsg('Settings saved in browser localStorage.', 'is-ok');
  showToast('Sync settings saved');
});

el.syncCopyLinkBtn.addEventListener('click', async () => {
  const { token, gistId } = saveSyncFields();
  if (!token || !gistId) {
    setSyncDialogMsg('Sync once first so both your token and Gist ID are ready.', 'is-error');
    return;
  }
  const link = buildPairingLink({ token, gistId });
  try {
    await navigator.clipboard.writeText(link);
    setSyncDialogMsg('Copied private setup link! Open it on your other computer, then delete it from chat/notes.', 'is-ok');
    showToast('Setup link copied to clipboard');
  } catch {
    window.prompt('Copy this private setup link and open it on your other computer:', link);
  }
});

el.syncPushBtn.addEventListener('click', () => {
  saveSyncFields();
  performPush({ silent: false });
});

el.syncPullBtn.addEventListener('click', () => {
  const ok = window.confirm('Overwrite your local notes on this device with the copy in GitHub Gist? (You can Undo with ⌘Z.)');
  if (!ok) return;
  saveSyncFields();
  performPull();
});

el.syncDisconnectBtn.addEventListener('click', () => {
  setSavedToken('');
  store.updateSettings(
    { gistId: '', gistAutoSync: true, lastSyncedAt: null, lastSyncedModifiedAt: 0 },
    true
  );
  syncStatusKind = 'idle';
  syncErrorText = '';
  el.syncTokenInput.value = '';
  el.syncGistInput.value = '';
  el.syncAutoInput.checked = true;
  el.syncPairSection.hidden = true;
  setSyncDialogMsg('Disconnected and cleared saved token.', 'muted');
  updateSyncUI();
  showToast('GitHub Sync disconnected');
});

// ==========================================================================
// Mobile Sticky Edit Toolbar
// ==========================================================================

function updateMobileToolbar() {
  if (!isMobileViewport()) {
    el.mobileToolbar.hidden = true;
    return;
  }
  const active = document.activeElement;
  const editingBullet = Boolean(
    active && (active.classList.contains('node-text-input') || active.classList.contains('node-note-input'))
  );
  el.mobileToolbar.hidden = !editingBullet;
}

el.mobileToolbar.addEventListener('pointerdown', (e) => {
  // Keep focus on the textarea when tapping toolbar buttons
  if (e.target.closest('button[data-action]')) {
    e.preventDefault();
  }
});

el.mobileToolbar.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-action]');
  if (!btn || !activeNodeId) return;
  const action = btn.dataset.action;
  const id = activeNodeId;

  switch (action) {
    case 'indent':
      if (store.indent(id)) focusNodeField(id, 'text', 'end');
      break;
    case 'outdent':
      if (store.outdent(id)) focusNodeField(id, 'text', 'end');
      break;
    case 'move-up':
      if (store.moveSibling(id, -1)) focusNodeField(id, 'text', 'end');
      break;
    case 'move-down':
      if (store.moveSibling(id, 1)) focusNodeField(id, 'text', 'end');
      break;
    case 'note':
      focusNodeField(id, 'note', 'end');
      break;
    case 'complete':
      store.toggleComplete(id);
      break;
    case 'highlight':
      store.toggleHighlight(id);
      break;
    case 'zoom':
      store.setZoom(id);
      break;
    case 'delete':
      store.deleteSubtree(id);
      break;
  }
});

// ==========================================================================
// Global Event Bindings & Keyboard Shortcuts
// ==========================================================================

el.sidebarOpenBtn.addEventListener('click', () => toggleSidebar(true));
el.sidebarCloseBtn.addEventListener('click', () => toggleSidebar(false));
el.sidebarBackdrop.addEventListener('click', () => toggleSidebar(false));

el.brandBtn.addEventListener('click', () => {
  setSearchQuery('');
  store.setZoom(store.state.rootId);
});

el.navHomeBtn.addEventListener('click', () => {
  setSearchQuery('');
  if (isMobileViewport()) toggleSidebar(false);
  store.setZoom(store.state.rootId);
});

el.navTodayBtn.addEventListener('click', openTodayJournal);
el.navGraphBtn.addEventListener('click', () => {
  if (isMobileViewport()) toggleSidebar(false);
  openConceptGraph();
});
el.quickCaptureFab.addEventListener('click', openQuickCapture);
el.zenToggleBtn.addEventListener('click', () => toggleZenMode());
el.zenExitBtn.addEventListener('click', () => toggleZenMode(false));

// ==========================================================================
// Quick Capture Dialog (⇧⌘Space / Floating + Button)
// ==========================================================================

function openQuickCapture() {
  const savedTarget = store.state.settings.captureTarget || 'today';
  const radio = el.captureForm.querySelector(`input[name="capture-target"][value="${savedTarget}"]`);
  if (radio) radio.checked = true;
  el.captureTextInput.value = '';
  el.captureNoteInput.value = '';
  openDialog(el.captureDialog);
  el.captureTextInput.focus();
}

el.captureNoteInput.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
    e.preventDefault();
    el.captureForm.requestSubmit();
  }
});

el.captureForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = el.captureTextInput.value.trim();
  const note = el.captureNoteInput.value.trim();
  if (!text) return;

  const target = el.captureForm.querySelector('input[name="capture-target"]:checked')?.value || 'today';
  store.updateSettings({ captureTarget: target }, true);

  let parentNode = null;
  let label = 'Current page';
  if (target === 'today') {
    const res = store.openDailyNote(new Date());
    parentNode = res?.node || null;
    label = 'Today';
  } else if (target === 'inbox') {
    parentNode = store.ensureInboxFolder();
    label = 'Inbox';
  } else {
    parentNode = store.getZoomNode();
    label = plainPreview(parentNode?.text) || 'Home';
  }

  if (parentNode) {
    store.insertChild(parentNode.id, parentNode.children.length, text, { note });
    showToast(`Captured to ${label}`);
  }
  el.captureDialog.close();
});

// ==========================================================================
// Concept Graph Dialog (⌘G / Sidebar Graph Button)
// ==========================================================================

function updateGraphScopeUI() {
  const isZoomed = store.state.zoomId !== store.state.rootId;
  if (graphScope === 'local' && !isZoomed) {
    graphScope = 'global';
  }
  const isLocal = graphScope === 'local' && isZoomed;
  const zoomNode = store.getZoomNode();
  const pageTitle = plainPreview(zoomNode?.text) || 'Current page';

  if (el.graphTitle) {
    el.graphTitle.textContent = isLocal ? `Sub-Graph · ${pageTitle}` : 'Concept Graph';
  }
  if (el.graphScopeLocal) {
    el.graphScopeLocal.classList.toggle('active', isLocal);
    el.graphScopeLocal.disabled = !isZoomed;
    el.graphScopeLocal.title = isZoomed
      ? `Show sub-graph for “${pageTitle}”`
      : 'Zoom into any page to view its local sub-graph';
  }
  if (el.graphScopeGlobal) {
    el.graphScopeGlobal.classList.toggle('active', !isLocal);
  }
  if (el.graphTreeLabel) el.graphTreeLabel.hidden = !isLocal;
  if (el.graphDepthSelect) el.graphDepthSelect.hidden = !isLocal;
  if (el.graphIsolatedLabel) el.graphIsolatedLabel.hidden = isLocal;
  if (el.graphLegendTree) el.graphLegendTree.hidden = !isLocal || !el.graphTreeToggle?.checked;
}

function refreshGraphData() {
  if (!graphInstance) return;
  updateGraphScopeUI();
  const isLocal = graphScope === 'local' && store.state.zoomId !== store.state.rootId;
  const data = store.buildGraphData({
    includeTags: el.graphTagsToggle.checked,
    includeIsolated: el.graphIsolatedToggle.checked,
    scopeNodeId: isLocal ? store.state.zoomId : null,
    includeTree: isLocal && Boolean(el.graphTreeToggle?.checked),
    depth: Number(el.graphDepthSelect?.value ?? 1),
  });
  el.graphStats.textContent = `${data.nodes.length} node${data.nodes.length === 1 ? '' : 's'} · ${data.edges.length} link${data.edges.length === 1 ? '' : 's'}`;
  el.graphEmpty.hidden = data.nodes.length > 0;
  graphInstance.setData(data, { currentZoomNodeId: store.state.zoomId });
  graphInstance.setSearch(el.graphSearchInput.value);
}

function openConceptGraph({ scope = null } = {}) {
  const isZoomed = store.state.zoomId !== store.state.rootId;
  if (scope === 'local' && isZoomed) {
    graphScope = 'local';
  } else if (scope === 'global') {
    graphScope = 'global';
  } else {
    // Smart default: local sub-graph when inside a page, full graph on Home
    graphScope = isZoomed ? 'local' : 'global';
  }
  openDialog(el.graphDialog);
  if (!graphInstance) {
    graphInstance = new ConceptGraph(el.graphCanvas, {
      onSelectNode: (node) => {
        el.graphDialog.close();
        if (node.kind === 'tag' && node.tag) {
          setSearchQuery(node.tag);
          return;
        }
        if (node.missing && node.conceptTitle) {
          handleWikiLinkClick(node.conceptTitle);
          return;
        }
        if (node.nodeId && store.getNode(node.nodeId)) {
          setSearchQuery('');
          store.setZoom(node.nodeId);
        }
      },
      onHoverChange: (node) => {
        if (!node) {
          el.graphHoverInfo.textContent = 'Click any node to open · Drag to rearrange · Scroll to zoom';
          return;
        }
        const parts = [];
        if (node.missing) {
          parts.push('uncreated — click to create blank concept');
        } else if (node.kind === 'tag') {
          parts.push(`tag · ${node.degree} connection${node.degree === 1 ? '' : 's'}`);
        } else {
          if (node.hasChildren) {
            parts.push(`Parent (${node.childCount} child${node.childCount === 1 ? '' : 'ren'})`);
          } else {
            parts.push('Leaf note');
          }
          if (node.parentTitle) {
            parts.push(`in “${node.parentTitle}”`);
          }
          parts.push(`${node.degree} connection${node.degree === 1 ? '' : 's'}`);
        }
        el.graphHoverInfo.textContent = `${node.title} · ${parts.join(' · ')}`;
      },
    });
  }
  el.graphSearchInput.value = '';
  requestAnimationFrame(() => refreshGraphData());
}

el.graphDialog.addEventListener('close', () => {
  if (graphInstance) graphInstance.stop();
});

el.graphScopeLocal?.addEventListener('click', () => {
  if (store.state.zoomId === store.state.rootId) return;
  graphScope = 'local';
  refreshGraphData();
});
el.graphScopeGlobal?.addEventListener('click', () => {
  graphScope = 'global';
  refreshGraphData();
});
el.graphTreeToggle?.addEventListener('change', refreshGraphData);
el.graphDepthSelect?.addEventListener('change', refreshGraphData);
el.graphTagsToggle.addEventListener('change', refreshGraphData);
el.graphIsolatedToggle.addEventListener('change', refreshGraphData);
el.graphSearchInput.addEventListener('input', () => {
  if (graphInstance) graphInstance.setSearch(el.graphSearchInput.value);
});
el.graphSpacingInput?.addEventListener('input', () => {
  if (graphInstance) graphInstance.setSpread(el.graphSpacingInput.value);
});
el.graphZoomIn.addEventListener('click', () => graphInstance?.zoomBy(1.25));
el.graphZoomOut.addEventListener('click', () => graphInstance?.zoomBy(0.8));
el.graphZoomReset.addEventListener('click', () => graphInstance?.resetView());

window.addEventListener('resize', () => {
  if (el.graphDialog.open && graphInstance) {
    graphInstance.resize({ refit: true });
  }
});

el.sidebarPaletteBtn.addEventListener('click', openPalette);
el.toggleCompletedBtn.addEventListener('click', () => {
  store.updateSettings({ hideCompleted: !store.state.settings.hideCompleted });
});
el.openIoBtn.addEventListener('click', () => openDialog(el.ioDialog));
el.openSyncBtn.addEventListener('click', openSyncDialog);
el.syncQuickBtn.addEventListener('click', () => performSync({ silent: false, source: 'manual' }));
el.themeToggleBtn.addEventListener('click', cycleTheme);
el.densityToggleBtn.addEventListener('click', cycleDensity);
el.openShortcutsBtn.addEventListener('click', () => openDialog(el.shortcutsDialog));

el.searchInput.addEventListener('input', () => setSearchQuery(el.searchInput.value));
el.searchClearBtn.addEventListener('click', () => setSearchQuery('', { focusInput: true }));
el.searchBannerClear.addEventListener('click', () => setSearchQuery(''));

el.undoBtn.addEventListener('click', () => {
  if (store.undo()) showToast('Undid last change');
});
el.redoBtn.addEventListener('click', () => {
  if (store.redo()) showToast('Redid change');
});
el.expandAllBtn.addEventListener('click', () => {
  store.setAllCollapsedUnder(store.state.zoomId, false);
});
el.collapseAllBtn.addEventListener('click', () => {
  store.setAllCollapsedUnder(store.state.zoomId, true);
});
el.layoutToggleBtn?.addEventListener('click', () => toggleLayout());
el.exportPdfTopbarBtn?.addEventListener('click', () => {
  exportAsPdf({
    scope: 'current',
    layout: 'active',
    expandCollapsed: true,
    includeCompleted: true,
  });
});

el.addRootItemBtn.addEventListener('click', () => {
  const zoomNode = store.getZoomNode();
  const created = store.insertChild(zoomNode.id, zoomNode.children.length, '');
  if (created) focusNodeField(created.id, 'text', 0);
});

document.addEventListener('copy', (e) => {
  if (isShareMode) return;
  const active = document.activeElement;
  if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')) return;

  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || !sel.rangeCount) return;
  const range = sel.getRangeAt(0);

  // Check if selection spans FlowTree outline nodes (skip single-phrase copies inside one bullet)
  const inTree = el.treeRoot && !el.treeRoot.hidden && (el.treeRoot.contains(range.startContainer) || el.treeRoot.contains(range.endContainer));
  if (!inTree) return;

  const allItems = Array.from(el.treeRoot.querySelectorAll('li[data-node-id]'));
  const selectedIds = allItems
    .filter((li) => range.intersectsNode(li.querySelector(':scope > .node-row') || li))
    .map((li) => li.dataset.nodeId)
    .filter(Boolean);

  if (selectedIds.length <= 1) return;

  const selectedSet = new Set(selectedIds);
  const depthOf = (id) => {
    let d = 0;
    let pid = store.getParentId(id);
    while (pid && selectedSet.has(pid)) {
      d += 1;
      pid = store.getParentId(pid);
    }
    return d;
  };

  const lines = [];
  for (const id of selectedIds) {
    const n = store.getNode(id);
    if (!n) continue;
    const pad = '  '.repeat(depthOf(id));
    lines.push(`${pad}${n.completed ? '- [x] ' : '- '}${n.text}`);
    if (n.note) {
      for (const nl of n.note.split('\n')) {
        lines.push(`${pad}  > ${nl}`);
      }
    }
  }

  if (lines.length && e.clipboardData) {
    e.preventDefault();
    e.clipboardData.setData('text/plain', lines.join('\n'));
  }
});

document.addEventListener('click', (e) => {
  if (!el.nodeMenu.hidden && !el.nodeMenu.contains(e.target)) {
    closeNodeMenu();
  }
});

el.bulkSelectAllBtn?.addEventListener('click', () => {
  const visible = getRenderedNodeOrder();
  for (const id of visible) selectedNodeIds.add(id);
  if (visible.length) lastSelectedNodeId = visible[visible.length - 1];
  syncSelectionVisuals();
});

el.bulkCompleteBtn?.addEventListener('click', () => {
  if (!selectedNodeIds.size) return;
  const ids = Array.from(selectedNodeIds);
  const anyOpen = ids.some((id) => !store.getNode(id)?.completed);
  const count = store.setCompletedMany(ids, anyOpen);
  clearSelection();
  if (count > 0) {
    showToast(`${anyOpen ? 'Completed' : 'Reopened'} ${count} item${count === 1 ? '' : 's'} (⌘Z to undo)`);
  }
});

el.bulkMoveBtn?.addEventListener('click', () => {
  if (!selectedNodeIds.size) return;
  openMoveDialog(null, Array.from(selectedNodeIds));
});

el.bulkDeleteBtn?.addEventListener('click', () => {
  if (!selectedNodeIds.size) return;
  const count = store.deleteSubtrees(Array.from(selectedNodeIds));
  selectedNodeIds.clear();
  lastSelectedNodeId = null;
  updateBulkBar();
  if (count > 0) {
    showToast(`Deleted ${count} item${count === 1 ? '' : 's'} (⌘Z to undo)`);
  }
});

el.bulkClearBtn?.addEventListener('click', () => clearSelection());

document.addEventListener('keydown', (e) => {
  if (isShareMode) return;
  const mod = e.metaKey || e.ctrlKey;
  const tag = document.activeElement?.tagName;
  const inInput = tag === 'INPUT' || tag === 'TEXTAREA';

  if (selectedNodeIds.size > 0 && !inInput) {
    if (e.key === 'Escape') {
      e.preventDefault();
      clearSelection();
      return;
    }
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      el.bulkDeleteBtn?.click();
      return;
    }
  }

  if (mod && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    openPalette();
    return;
  }

  if (mod && e.key.toLowerCase() === 'f' && e.shiftKey) {
    e.preventDefault();
    toggleZenMode();
    return;
  }

  if (mod && e.key.toLowerCase() === 'f') {
    e.preventDefault();
    setSearchQuery(searchQuery, { focusInput: true });
    return;
  }

  if (mod && e.key.toLowerCase() === 'd' && !e.shiftKey) {
    e.preventDefault();
    openTodayJournal();
    return;
  }

  if (mod && e.key.toLowerCase() === 'g' && !e.shiftKey) {
    e.preventDefault();
    openConceptGraph();
    return;
  }

  if (mod && e.shiftKey && e.code === 'Space') {
    e.preventDefault();
    openQuickCapture();
    return;
  }

  if (mod && e.key === '\\') {
    e.preventDefault();
    toggleSidebar();
    return;
  }

  if (mod && e.key.toLowerCase() === 'z' && !e.altKey) {
    const active = document.activeElement;
    const isOutlineField =
      !inInput ||
      active?.classList.contains('node-text-input') ||
      active?.classList.contains('node-note-input') ||
      active?.classList.contains('zoom-title-input') ||
      active?.classList.contains('zoom-note-input');
    if (isOutlineField) {
      if (store.canUndo() && !e.shiftKey) {
        e.preventDefault();
        store.undo();
        return;
      }
      if (store.canRedo() && e.shiftKey) {
        e.preventDefault();
        store.redo();
        return;
      }
    }
  }

  if (!inInput && e.key === '/') {
    e.preventDefault();
    setSearchQuery(searchQuery, { focusInput: true });
    return;
  }

  if (!inInput && e.key === '?') {
    e.preventDefault();
    openDialog(el.shortcutsDialog);
    return;
  }

  if (e.key === 'Escape') {
    if (!el.nodeMenu.hidden) {
      closeNodeMenu();
      return;
    }
    if (isZenMode && !inInput) {
      toggleZenMode(false);
      return;
    }
    if (searchQuery && document.activeElement === el.searchInput) {
      setSearchQuery('');
      el.searchInput.blur();
    }
  }
});

systemDarkMq.addEventListener('change', () => {
  if (store.state.settings.theme === 'system') applyTheme();
});

window.addEventListener('resize', () => {
  if (!isMobileViewport()) {
    el.sidebarBackdrop.hidden = true;
    el.mobileToolbar.hidden = true;
  }
});

// Close context menu and inline pickers when scrolling canvas
el.scrollContainer.addEventListener('scroll', () => {
  if (!el.nodeMenu.hidden) closeNodeMenu();
  if (wikiPickerState) closeWikiPicker();
  if (slashPickerState) closeSlashPicker();
  if (mentionPickerState) closeMentionPicker();
  if (tagPickerState) closeTagPicker();
  if (formatBarTarget) hideFormatBar();
}, { passive: true });

// Browser Back / Forward navigation for zoomed nodes and shared links
window.addEventListener('popstate', () => {
  const hash = window.location.hash || '';
  if (isShareHash(hash)) {
    enterShareMode(hash);
    return;
  }
  if (isShareMode) {
    exitShareMode();
  }
  suppressHistoryPush = true;
  if (hash.startsWith('#node=')) {
    const id = decodeURIComponent(hash.slice('#node='.length));
    if (store.getNode(id)) {
      store.setZoom(id);
    } else {
      store.setZoom(store.state.rootId);
    }
  } else if (!hash.startsWith('#sync=')) {
    store.setZoom(store.state.rootId);
  }
  suppressHistoryPush = false;
});

// Auto-sync when tab becomes visible or device comes back online
document.addEventListener('visibilitychange', () => {
  if (isShareMode || document.visibilityState !== 'visible') return;
  const { gistId, gistAutoSync } = store.state.settings;
  if (!getSavedToken() || !gistId || !gistAutoSync) return;
  if (Date.now() - lastAutoSyncAttemptAt > 15000) {
    performSync({ silent: true, source: 'focus' });
  }
});

window.addEventListener('online', () => {
  if (isShareMode) return;
  updateSyncUI();
  const { gistId, gistAutoSync } = store.state.settings;
  if (getSavedToken() && gistId && gistAutoSync) {
    performSync({ silent: true, source: 'online' });
  }
});

window.addEventListener('offline', () => {
  updateSyncUI();
});

// ==========================================================================
// Boot
// ==========================================================================

const initialHash = window.location.hash || '';

// Strictly isolated Share View: never expose workspace, localStorage, or sync on share links
if (isShareHash(initialHash)) {
  enterShareMode(initialHash);
} else {
  applySidebarVisibility();

  // Handle one-click device pairing link (`#sync=...`)
  const pairing = parsePairingHash();
  if (pairing) {
    if (pairing.error) {
      showToast(pairing.error, 'error');
    } else {
      setSavedToken(pairing.token);
      store.updateSettings({ gistId: pairing.gistId, gistAutoSync: true }, true);
      showToast('Device linked! Pulling your notes…');
    }
  }

  // Handle bookmarkable `#node=<id>` deep link on initial load
  if (initialHash.startsWith('#node=')) {
    const targetId = decodeURIComponent(initialHash.slice('#node='.length));
    if (store.getNode(targetId)) {
      suppressHistoryPush = true;
      store.setZoom(targetId);
      suppressHistoryPush = false;
    }
  }

  renderAll();

  // Auto-pull latest notes on open if sync is configured
  if (getSavedToken() && store.state.settings.gistId && store.state.settings.gistAutoSync !== false) {
    performSync({ silent: true, source: 'boot' });
  }
}

// Register lightweight offline Service Worker (https / localhost only)
if (
  'serviceWorker' in navigator &&
  (window.location.protocol === 'https:' || window.location.hostname === 'localhost')
) {
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => {});
}
