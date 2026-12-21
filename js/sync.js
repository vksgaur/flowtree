// FlowTree — Free Client-Side GitHub Gist Two-Way Sync
// Stores user's PAT only in localStorage and calls api.github.com directly.
// Uses a private Gist (100% free on GitHub) with LWW + tombstone + child-union merging.

import { SYNC_TOKEN_KEY, normalizeState, pruneTombstones } from './store.js';

const GIST_FILENAME = 'flowtree-outline.json';
const API_BASE = 'https://api.github.com';

export const TOKEN_CREATE_URL =
  'https://github.com/settings/tokens/new?description=FlowTree+Sync&scopes=gist';

export function getSavedToken() {
  try {
    return localStorage.getItem(SYNC_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setSavedToken(token) {
  try {
    if (token) {
      localStorage.setItem(SYNC_TOKEN_KEY, token.trim());
    } else {
      localStorage.removeItem(SYNC_TOKEN_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

/**
 * Generates a one-click setup link using the URL hash fragment (`#sync=...`).
 * Hash fragments are never sent to GitHub Pages servers or HTTP access logs.
 */
export function buildPairingLink({ token, gistId }) {
  const payload = JSON.stringify({ t: token.trim(), g: gistId.trim() });
  const encoded = btoa(unescape(encodeURIComponent(payload)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}#sync=${encoded}`;
}

/**
 * Reads `#sync=...` from the URL if present and immediately scrubs it from history.
 */
export function parsePairingHash() {
  const hash = window.location.hash || '';
  if (!hash.startsWith('#sync=')) return null;
  const raw = hash.slice('#sync='.length);
  // Immediately scrub credentials from the address bar
  try {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  } catch {
    // ignore
  }
  try {
    const padded = raw.replace(/-/g, '+').replace(/_/g, '/');
    const json = decodeURIComponent(escape(atob(padded)));
    const parsed = JSON.parse(json);
    if (parsed && typeof parsed.t === 'string' && typeof parsed.g === 'string' && parsed.t && parsed.g) {
      return { token: parsed.t.trim(), gistId: parsed.g.trim() };
    }
  } catch {
    return { error: 'Invalid setup link.' };
  }
  return { error: 'Setup link is incomplete.' };
}

function buildHeaders(token) {
  return {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
}

function serializeForGist(state) {
  return JSON.stringify(
    {
      app: 'FlowTree',
      syncedAt: new Date().toISOString(),
      lastModifiedAt: state.lastModifiedAt || Date.now(),
      version: state.version,
      rootId: state.rootId,
      nodes: state.nodes,
      deletedNodes: pruneTombstones(state.deletedNodes),
    },
    null,
    2
  );
}

/**
 * Computes a deterministic structural fingerprint of content (ignoring zoom/settings/timestamps)
 * so we know when a merge actually changed the local outline.
 */
export function contentFingerprint(state) {
  const root = state?.nodes?.[state.rootId || 'root'];
  if (!root || !state?.nodes) return '';
  const walk = (id) => {
    const n = state.nodes[id];
    if (!n) return null;
    return [n.id, n.text, n.note, n.collapsed ? 1 : 0, n.completed ? 1 : 0, n.starred ? 1 : 0, n.highlightColor || (n.highlighted ? 'yellow' : ''), n.children.map(walk)];
  };
  const delKeys = Object.keys(state.deletedNodes || {}).sort();
  return JSON.stringify({ t: walk(root.id), d: delKeys });
}

/**
 * Smart two-way merge for two FlowTree states:
 * - Merges tombstones (`deletedNodes`) taking the latest deletion timestamp
 * - Drops a node only if its tombstone timestamp >= its latest `updatedAt`
 * - Picks node metadata (text, note, completed, starred, collapsed) from the newer `updatedAt`
 * - Resolves moved children by preferring the parent with the newer `updatedAt`
 * - Preserves newly added children from BOTH devices via ordered union
 */
export function mergeStates(localRaw, remoteRaw) {
  const local = normalizeState(localRaw);
  const remote = normalizeState(remoteRaw);
  const rootId = local.rootId || 'root';

  // 1. Merge tombstones (latest wins)
  const deletedNodes = {};
  const allDeletedIds = new Set([
    ...Object.keys(local.deletedNodes || {}),
    ...Object.keys(remote.deletedNodes || {}),
  ]);
  for (const id of allDeletedIds) {
    if (id === rootId) continue;
    deletedNodes[id] = Math.max(local.deletedNodes?.[id] || 0, remote.deletedNodes?.[id] || 0);
  }

  // 2. Determine winning node copy (excluding children, merged next)
  const allNodeIds = new Set([...Object.keys(local.nodes), ...Object.keys(remote.nodes)]);
  const mergedNodes = {};

  for (const id of allNodeIds) {
    const lNode = local.nodes[id];
    const rNode = remote.nodes[id];
    const delAt = deletedNodes[id] || 0;

    if (id !== rootId && delAt > 0) {
      const latestEdit = Math.max(lNode?.updatedAt || 0, rNode?.updatedAt || 0);
      if (latestEdit <= delAt) {
        continue; // Deleted more recently than any edit
      }
      // Edited after deletion — resurrect & drop stale tombstone
      delete deletedNodes[id];
    }

    if (lNode && rNode) {
      const winner = (rNode.updatedAt || 0) > (lNode.updatedAt || 0) ? rNode : lNode;
      mergedNodes[id] = {
        ...winner,
        children: [], // filled in step 3
      };
    } else if (lNode) {
      mergedNodes[id] = { ...lNode, children: [] };
    } else if (rNode) {
      mergedNodes[id] = { ...rNode, children: [] };
    }
  }

  // Ensure root always exists
  if (!mergedNodes[rootId]) {
    mergedNodes[rootId] = { ...(local.nodes[rootId] || remote.nodes[rootId]), id: rootId, children: [] };
  }

  // 3. Build parent candidate maps so moved nodes stay under the more recently updated parent
  const localParent = new Map();
  const remoteParent = new Map();
  for (const n of Object.values(local.nodes)) {
    for (const cid of n.children) localParent.set(cid, n.id);
  }
  for (const n of Object.values(remote.nodes)) {
    for (const cid of n.children) remoteParent.set(cid, n.id);
  }

  const chosenParent = new Map();
  for (const id of Object.keys(mergedNodes)) {
    if (id === rootId) continue;
    const lp = localParent.get(id);
    const rp = remoteParent.get(id);
    if (lp && rp && lp !== rp) {
      // Moved on one device — prefer whichever parent exists & has the newer updatedAt
      const lParentValid = Boolean(mergedNodes[lp]);
      const rParentValid = Boolean(mergedNodes[rp]);
      if (lParentValid && rParentValid) {
        const lTs = local.nodes[lp]?.updatedAt || 0;
        const rTs = remote.nodes[rp]?.updatedAt || 0;
        chosenParent.set(id, rTs > lTs ? rp : lp);
      } else {
        chosenParent.set(id, rParentValid ? rp : lp);
      }
    } else if (lp && mergedNodes[lp]) {
      chosenParent.set(id, lp);
    } else if (rp && mergedNodes[rp]) {
      chosenParent.set(id, rp);
    }
  }

  // 4. Ordered union of children per parent (newer copy sets baseline order, older appends new items)
  for (const id of Object.keys(mergedNodes)) {
    const lNode = local.nodes[id];
    const rNode = remote.nodes[id];
    const rIsNewer = (rNode?.updatedAt || 0) > (lNode?.updatedAt || 0);
    const primaryList = (rIsNewer ? rNode?.children : lNode?.children) || [];
    const secondaryList = (rIsNewer ? lNode?.children : rNode?.children) || [];

    const seen = new Set();
    const mergedChildren = [];
    const tryAdd = (cid) => {
      if (seen.has(cid) || !mergedNodes[cid]) return;
      if (chosenParent.get(cid) !== id) return;
      seen.add(cid);
      mergedChildren.push(cid);
    };

    for (const cid of primaryList) tryAdd(cid);
    for (const cid of secondaryList) tryAdd(cid);

    mergedNodes[id].children = mergedChildren;
  }

  const lastModifiedAt = Math.max(local.lastModifiedAt || 0, remote.lastModifiedAt || 0);

  return normalizeState({
    version: 1,
    rootId,
    zoomId: mergedNodes[local.zoomId] ? local.zoomId : rootId,
    nodes: mergedNodes,
    deletedNodes: pruneTombstones(deletedNodes),
    lastModifiedAt,
    settings: local.settings,
  });
}

export async function pushToGist({ token, gistId, state }) {
  if (!token) throw new Error('Please enter a GitHub Personal Access Token with gist scope.');

  const content = serializeForGist(state);

  if (!gistId) {
    const res = await fetch(`${API_BASE}/gists`, {
      method: 'POST',
      headers: buildHeaders(token),
      body: JSON.stringify({
        description: 'FlowTree Personal Outline Backup',
        public: false,
        files: {
          [GIST_FILENAME]: { content },
        },
      }),
    });
    if (!res.ok) throw new Error(await extractErrorMessage(res));
    const created = await res.json();
    return {
      gistId: created.id,
      syncedAt: Date.now(),
      lastModifiedAt: state.lastModifiedAt || Date.now(),
      created: true,
    };
  }

  const res = await fetch(`${API_BASE}/gists/${encodeURIComponent(gistId)}`, {
    method: 'PATCH',
    headers: buildHeaders(token),
    body: JSON.stringify({
      files: {
        [GIST_FILENAME]: { content },
      },
    }),
  });
  if (!res.ok) throw new Error(await extractErrorMessage(res));
  return {
    gistId,
    syncedAt: Date.now(),
    lastModifiedAt: state.lastModifiedAt || Date.now(),
    created: false,
  };
}

export async function pullFromGist({ token, gistId }) {
  if (!token) throw new Error('Please enter your GitHub Personal Access Token.');
  if (!gistId) throw new Error('Please enter the Gist ID to pull from.');

  const res = await fetch(`${API_BASE}/gists/${encodeURIComponent(gistId)}`, {
    method: 'GET',
    headers: buildHeaders(token),
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(await extractErrorMessage(res));
  const data = await res.json();
  const file = data.files?.[GIST_FILENAME] || Object.values(data.files || {})[0];
  if (!file) {
    throw new Error(`No ${GIST_FILENAME} file found in that Gist.`);
  }

  let content = file.content;
  if (file.truncated && file.raw_url) {
    const rawRes = await fetch(file.raw_url, { cache: 'no-store' });
    if (!rawRes.ok) throw new Error('Could not download truncated Gist content.');
    content = await rawRes.text();
  }

  const parsed = JSON.parse(content);
  return { state: parsed, syncedAt: Date.now() };
}

/**
 * Performs a safe two-way sync:
 * - If no gistId exists yet, creates a private Gist and pushes local state.
 * - Otherwise pulls remote state, smart-merges with local, applies if changed,
 *   and pushes back only if remote doesn't already match the merged state.
 */
export async function syncWithGist({ token, gistId, state }) {
  if (!token) throw new Error('Please enter a GitHub Personal Access Token with gist scope.');

  if (!gistId) {
    const pushed = await pushToGist({ token, gistId: '', state });
    return { action: 'created', ...pushed };
  }

  const { state: remoteState } = await pullFromGist({ token, gistId });
  const localFp = contentFingerprint(state);
  const remoteFp = contentFingerprint(remoteState);

  if (localFp === remoteFp) {
    return {
      action: 'noop',
      gistId,
      syncedAt: Date.now(),
      lastModifiedAt: Math.max(state.lastModifiedAt || 0, remoteState.lastModifiedAt || 0),
    };
  }

  const merged = mergeStates(state, remoteState);
  const mergedFp = contentFingerprint(merged);
  const localChanged = mergedFp !== localFp;
  const remoteChanged = mergedFp !== remoteFp;

  if (remoteChanged) {
    await pushToGist({ token, gistId, state: merged });
  }

  return {
    action: localChanged && remoteChanged ? 'merged' : localChanged ? 'pulled' : 'pushed',
    gistId,
    state: merged,
    localChanged,
    remoteChanged,
    syncedAt: Date.now(),
    lastModifiedAt: merged.lastModifiedAt,
  };
}

async function extractErrorMessage(res) {
  try {
    const data = await res.json();
    if (data && data.message) return `GitHub API (${res.status}): ${data.message}`;
  } catch {
    // ignore JSON error
  }
  return `GitHub API request failed with status ${res.status}.`;
}
