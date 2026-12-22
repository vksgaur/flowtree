// FlowTree — Private Single-Page / Subtree Sharing (Zero Backend, Zero Data Leakage)
// Encodes ONLY the chosen node and its descendants into a compressed `#share=...`
// URL fragment (never sent to servers) or a self-contained read-only HTML file.

import { plainPreview } from './parser.js';

const SHARE_PREFIX = '#share=';
const SHORT_PREFIX = '#s=';
const GIST_SHARE_PREFIX = '#g=';
const SHARE_GIST_FILENAME = 'flowtree-share.json';
const SHARE_GISTS_MAP_KEY = 'flowtree.shareGists.v1';
const API_BASE = 'https://api.github.com';
const SHARE_VERSION = 1;

function bytesToBase64Url(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(b64url) {
  const padded = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function compressDeflateRaw(str) {
  if (typeof CompressionStream === 'undefined') return null;
  try {
    const input = new TextEncoder().encode(str);
    const stream = new Blob([input]).stream().pipeThrough(new CompressionStream('deflate-raw'));
    const buf = await new Response(stream).arrayBuffer();
    return new Uint8Array(buf);
  } catch {
    return null;
  }
}

async function decompressDeflateRaw(bytes) {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('This browser cannot open compressed share links. Try Chrome, Edge, Safari, or Firefox.');
  }
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const buf = await new Response(stream).arrayBuffer();
  return new TextDecoder().decode(buf);
}

/**
 * Extracts a strictly isolated snapshot containing ONLY `nodeId` and its descendants.
 * Never includes parent nodes, siblings, deletedNodes, settings, gistId, or tokens.
 */
export function extractSubtreeSnapshot(
  state,
  nodeId,
  { includeCompleted = true, expandAll = true, layout = 'outline' } = {}
) {
  const start = state?.nodes?.[nodeId];
  if (!start) return null;

  let count = 0;
  let completedCount = 0;

  const pack = (id) => {
    const n = state.nodes[id];
    if (!n) return null;
    if (id !== nodeId && !includeCompleted && n.completed) return null;

    if (id !== nodeId) {
      count += 1;
      if (n.completed) completedCount += 1;
    }

    const entry = { t: n.text || '' };
    if (n.note) entry.n = n.note;
    if (n.completed) entry.c = 1;
    if (n.starred) entry.s = 1;
    const hl = n.highlightColor || (n.highlighted ? 'yellow' : '');
    if (hl) entry.h = hl;
    if (!expandAll && n.collapsed) entry.x = 1;

    if (Array.isArray(n.children) && n.children.length) {
      const kids = [];
      for (const cid of n.children) {
        const packed = pack(cid);
        if (packed) kids.push(packed);
      }
      if (kids.length) entry.k = kids;
    }
    return entry;
  };

  const root = pack(nodeId);
  if (!root) return null;

  const snapshot = {
    v: SHARE_VERSION,
    at: Date.now(),
    l: layout === 'table' ? 'table' : 'outline',
    root,
  };

  return { snapshot, count, completedCount };
}

/**
 * Packs a snapshot into a compact array-tuple representation to dramatically shorten `#s=` URLs.
 * Format: [version, at, isTable(0|1), rootTuple]
 * Node tuple: [text, note, flags, hl, kids] (trailing defaults trimmed).
 * flags: 1=completed, 2=starred, 4=collapsed
 */
function packCompactSnapshot(snapshot) {
  const packNode = (n) => {
    const flags = (n.c ? 1 : 0) | (n.s ? 2 : 0) | (n.x ? 4 : 0);
    const kids = Array.isArray(n.k) && n.k.length ? n.k.map(packNode) : null;
    const arr = [n.t || '', n.n || '', flags, n.h || '', kids];
    while (arr.length > 1) {
      const last = arr[arr.length - 1];
      if (last === '' || last === 0 || last === null) arr.pop();
      else break;
    }
    return arr;
  };
  return [snapshot.v || SHARE_VERSION, Math.round((snapshot.at || Date.now()) / 1000), snapshot.l === 'table' ? 1 : 0, packNode(snapshot.root)];
}

function unpackCompactSnapshot(arr) {
  if (!Array.isArray(arr) || arr.length < 4 || !Array.isArray(arr[3])) return null;
  const unpackNode = (t) => {
    if (!Array.isArray(t) || typeof t[0] !== 'string') return null;
    const node = { t: t[0] };
    if (typeof t[1] === 'string' && t[1]) node.n = t[1];
    const flags = typeof t[2] === 'number' ? t[2] : 0;
    if (flags & 1) node.c = 1;
    if (flags & 2) node.s = 1;
    if (flags & 4) node.x = 1;
    if (typeof t[3] === 'string' && t[3]) node.h = t[3];
    if (Array.isArray(t[4]) && t[4].length) {
      const kids = t[4].map(unpackNode).filter(Boolean);
      if (kids.length) node.k = kids;
    }
    return node;
  };
  const root = unpackNode(arr[3]);
  if (!root) return null;
  return {
    v: typeof arr[0] === 'number' ? arr[0] : SHARE_VERSION,
    at: typeof arr[1] === 'number' ? arr[1] * 1000 : Date.now(),
    l: arr[2] === 1 ? 'table' : 'outline',
    root,
  };
}

/**
 * Encodes a snapshot into a short `#s=...` URL hash fragment.
 * Uses compact tuple packing + deflate-raw compression when supported.
 */
export async function encodeSharePayload(snapshot) {
  const packedJson = JSON.stringify(packCompactSnapshot(snapshot));
  const compressed = await compressDeflateRaw(packedJson);
  const rawBytes = new TextEncoder().encode(packedJson);
  if (compressed && compressed.length < rawBytes.length) {
    return `${SHORT_PREFIX}z${bytesToBase64Url(compressed)}`;
  }
  return `${SHORT_PREFIX}j${bytesToBase64Url(rawBytes)}`;
}

/**
 * Checks if a URL hash is any supported FlowTree share link (`#g=`, `#s=`, or legacy `#share=`).
 */
export function isShareHash(hash = window.location.hash) {
  return Boolean(
    hash &&
      (hash.startsWith(GIST_SHARE_PREFIX) ||
        hash.startsWith(SHORT_PREFIX) ||
        hash.startsWith(SHARE_PREFIX))
  );
}

/**
 * Local-only mapping of `nodeId -> secret share Gist ID` so re-sharing updates the same short link.
 */
export function getSavedShareGistId(nodeId) {
  try {
    const map = JSON.parse(localStorage.getItem(SHARE_GISTS_MAP_KEY) || '{}');
    return typeof map?.[nodeId] === 'string' ? map[nodeId] : '';
  } catch {
    return '';
  }
}

function setSavedShareGistId(nodeId, gistId) {
  try {
    const map = JSON.parse(localStorage.getItem(SHARE_GISTS_MAP_KEY) || '{}');
    if (gistId) map[nodeId] = gistId;
    else delete map[nodeId];
    localStorage.setItem(SHARE_GISTS_MAP_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

/**
 * Creates or updates a dedicated secret (unlisted) GitHub Gist containing ONLY this subtree.
 * Produces an ultra-short `#g=<gistId>` URL (~35 chars after domain).
 */
export async function publishShortShareGist({ token, nodeId, existingGistId = '', snapshot }) {
  if (!token) throw new Error('Connect GitHub Sync first to create ultra-short Gist links.');
  const content = JSON.stringify(snapshot);
  const headers = {
    Authorization: `Bearer ${token.trim()}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
    'X-GitHub-Api-Version': '2022-11-28',
  };

  if (existingGistId) {
    const res = await fetch(`${API_BASE}/gists/${encodeURIComponent(existingGistId)}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({
        files: { [SHARE_GIST_FILENAME]: { content } },
      }),
    });
    if (res.ok) {
      const base = `${window.location.origin}${window.location.pathname}${window.location.search}`;
      return { gistId: existingGistId, url: `${base}${GIST_SHARE_PREFIX}${existingGistId}`, updated: true };
    }
    if (res.status !== 404) {
      throw new Error(`GitHub returned ${res.status} while updating short link.`);
    }
    // Deleted externally — fall through to create fresh
  }

  const title = plainPreview(snapshot?.root?.t) || 'Shared Note';
  const res = await fetch(`${API_BASE}/gists`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      description: `FlowTree Shared Page: ${title}`,
      public: false,
      files: { [SHARE_GIST_FILENAME]: { content } },
    }),
  });
  if (!res.ok) {
    throw new Error(`GitHub returned ${res.status} while creating short link. Check your token has gist scope.`);
  }
  const created = await res.json();
  setSavedShareGistId(nodeId, created.id);
  const base = `${window.location.origin}${window.location.pathname}${window.location.search}`;
  return { gistId: created.id, url: `${base}${GIST_SHARE_PREFIX}${created.id}`, updated: false };
}

/**
 * Deletes a previously created unlisted share Gist (revokes the short link).
 */
export async function revokeShortShareGist({ token, nodeId, gistId }) {
  if (!token || !gistId) return false;
  const res = await fetch(`${API_BASE}/gists/${encodeURIComponent(gistId)}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${token.trim()}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    },
  });
  if (res.ok || res.status === 404) {
    setSavedShareGistId(nodeId, '');
    return true;
  }
  throw new Error(`Could not revoke short link (GitHub ${res.status}).`);
}

async function fetchShareGist(gistId) {
  const res = await fetch(`${API_BASE}/gists/${encodeURIComponent(gistId)}`, {
    headers: { Accept: 'application/vnd.github+json' },
  });
  if (res.status === 404) {
    return { error: 'This short share link was deleted or does not exist.' };
  }
  if (!res.ok) {
    return { error: `Could not load shared page (HTTP ${res.status}).` };
  }
  const data = await res.json();
  const file = data?.files?.[SHARE_GIST_FILENAME];
  if (!file) return { error: 'This Gist does not contain a FlowTree shared page.' };
  let raw = file.content;
  if (file.truncated && file.raw_url) {
    const rawRes = await fetch(file.raw_url);
    if (!rawRes.ok) return { error: 'Could not download full shared page.' };
    raw = await rawRes.text();
  }
  const parsed = JSON.parse(raw);
  if (Array.isArray(parsed)) {
    const unpacked = unpackCompactSnapshot(parsed);
    if (!unpacked) return { error: 'Invalid shared page data.' };
    return { snapshot: unpacked };
  }
  if (!parsed || typeof parsed !== 'object' || !parsed.root || typeof parsed.root.t !== 'string') {
    return { error: 'Invalid shared page data.' };
  }
  return { snapshot: parsed };
}

/**
 * Builds a complete share URL pointing to the current FlowTree origin & path
 * with ONLY the selected subtree inside the compact `#s=...` fragment.
 */
export async function buildShareUrl(state, nodeId, options = {}) {
  const extracted = extractSubtreeSnapshot(state, nodeId, options);
  if (!extracted) return null;
  const hash = await encodeSharePayload(extracted.snapshot);
  const base = `${window.location.origin}${window.location.pathname}${window.location.search}`;
  const url = `${base}${hash}`;
  const bytes = url.length;
  let warning = '';
  if (bytes > 24000) {
    warning = 'This offline link is very large. Use “Short link” above (GitHub Gist) or “Download HTML file” below.';
  } else if (bytes > 2500) {
    warning = 'Tip: For a super short URL (~35 chars), click “Create short link” above (uses a separate unlisted GitHub Gist).';
  }
  return {
    url,
    hash,
    bytes,
    warning,
    snapshot: extracted.snapshot,
    count: extracted.count,
    completedCount: extracted.completedCount,
  };
}

/**
 * Validates and decodes any supported share hash (`#g=`, `#s=`, or legacy `#share=`).
 * Returns `null` if hash is not a share link, or `{ snapshot }` / `{ error }`.
 */
export async function decodeShareHash(hash = window.location.hash) {
  if (!isShareHash(hash)) return null;

  try {
    // Ultra-short unlisted GitHub Gist link (`#g=<gistId>`)
    if (hash.startsWith(GIST_SHARE_PREFIX)) {
      const gistId = hash.slice(GIST_SHARE_PREFIX.length).trim();
      if (!/^[a-fA-F0-9]{20,40}$/.test(gistId)) {
        return { error: 'Invalid short share link ID.' };
      }
      return await fetchShareGist(gistId);
    }

    // Compact tuple format (`#s=z<b64>` or `#s=j<b64>`)
    if (hash.startsWith(SHORT_PREFIX)) {
      const payload = hash.slice(SHORT_PREFIX.length);
      if (!payload || payload.length < 2) {
        return { error: 'This share link appears incomplete or corrupted.' };
      }
      let json = '';
      if (payload.startsWith('z')) {
        json = await decompressDeflateRaw(base64UrlToBytes(payload.slice(1)));
      } else if (payload.startsWith('j')) {
        json = new TextDecoder().decode(base64UrlToBytes(payload.slice(1)));
      } else {
        return { error: 'Unsupported short share link format.' };
      }
      const parsed = JSON.parse(json);
      const snapshot = unpackCompactSnapshot(parsed);
      if (!snapshot) return { error: 'Invalid shared page data.' };
      return { snapshot };
    }

    // Legacy `#share=z.<b64>` / `#share=j.<b64>` format (full backwards compatibility)
    const payload = hash.slice(SHARE_PREFIX.length);
    if (!payload || payload.length < 3) {
      return { error: 'This share link appears to be incomplete or corrupted.' };
    }

    let json = '';
    if (payload.startsWith('z.')) {
      const bytes = base64UrlToBytes(payload.slice(2));
      json = await decompressDeflateRaw(bytes);
    } else if (payload.startsWith('j.')) {
      const bytes = base64UrlToBytes(payload.slice(2));
      json = new TextDecoder().decode(bytes);
    } else {
      return { error: 'Unsupported share link format.' };
    }

    const parsed = JSON.parse(json);
    if (!parsed || typeof parsed !== 'object' || !parsed.root || typeof parsed.root !== 'object') {
      return { error: 'Invalid shared page data.' };
    }
    if (typeof parsed.root.t !== 'string') {
      return { error: 'Shared page is missing its title.' };
    }
    return { snapshot: parsed };
  } catch (err) {
    return { error: err?.message || 'Could not decode this share link.' };
  }
}

/**
 * Converts a compact share snapshot into a minimal standalone FlowTree state
 * object containing ONLY the shared subtree (safe for PDF/Markdown export).
 */
export function snapshotToStandaloneState(snapshot) {
  const nodes = {};
  let seq = 0;

  const validHl = new Set(['yellow', 'green', 'red', 'blue']);
  const unpack = (item, forcedId = null) => {
    seq += 1;
    const id = forcedId || `sh_${seq}`;
    const hl = typeof item.h === 'string' && validHl.has(item.h) ? item.h : '';
    const children = [];
    if (Array.isArray(item.k)) {
      for (const child of item.k) {
        if (!child || typeof child !== 'object') continue;
        children.push(unpack(child));
      }
    }
    nodes[id] = {
      id,
      text: typeof item.t === 'string' ? item.t : '',
      note: typeof item.n === 'string' ? item.n : '',
      children,
      collapsed: Boolean(item.x),
      completed: Boolean(item.c),
      starred: Boolean(item.s),
      highlighted: Boolean(hl),
      highlightColor: hl,
      createdAt: snapshot.at || Date.now(),
      updatedAt: snapshot.at || Date.now(),
    };
    return id;
  };

  const rootId = unpack(snapshot.root, 'shared_root');
  return {
    version: 1,
    rootId,
    zoomId: rootId,
    nodes,
  };
}

/**
 * Converts a share snapshot into a plain forest rooted at `[snapshot.root]`
 * so recipients can optionally save a copy into their own FlowTree outline.
 */
export function snapshotToForest(snapshot) {
  const validHl = new Set(['yellow', 'green', 'red', 'blue']);
  const convert = (item) => ({
    text: typeof item.t === 'string' ? item.t : '',
    note: typeof item.n === 'string' ? item.n : '',
    completed: Boolean(item.c),
    starred: Boolean(item.s),
    highlightColor: typeof item.h === 'string' && validHl.has(item.h) ? item.h : '',
    collapsed: false,
    children: Array.isArray(item.k) ? item.k.filter(Boolean).map(convert) : [],
  });
  return [convert(snapshot.root)];
}

function escapeHtmlText(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Generates a self-contained, single-file, read-only HTML document containing
 * ONLY the shared subtree. Works offline forever with zero external requests.
 */
export function buildStandaloneShareHtml(snapshot) {
  const title = plainPreview(snapshot?.root?.t) || 'Shared Note';
  const safeTitle = escapeHtmlText(title);
  // Escape '<' so embedded JSON can never close the <script> tag
  const safeJson = JSON.stringify(snapshot).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<meta name="color-scheme" content="light dark" />
<title>${safeTitle} — Shared from FlowTree</title>
<style>
  :root {
    --bg: #ffffff; --panel: #f7f6f3; --ink: #1f2328; --muted: #596068; --subtle: #8a9199;
    --line: #e5e3dc; --strong: #d2cfc7; --accent: #3b63d6; --tag-bg: rgba(59,99,214,.1);
    --tag-ink: #2f55c4; --men-bg: rgba(124,58,237,.1); --men-ink: #6d28d9;
    --hl: #fef08a; --hl-ink: #1f2328; --ok: #1a7f4c; --ok-bg: rgba(26,127,76,.1);
    --warn: #b45309; --warn-bg: #fef3c7; --err: #b91c1c; --err-bg: #fee2e2;
  }
  @media (prefers-color-scheme: dark) {
    :root {
      --bg: #141518; --panel: #1a1c20; --ink: #e6e8ec; --muted: #a2a8b3; --subtle: #707784;
      --line: #272a31; --strong: #383d47; --accent: #7ba3ff; --tag-bg: rgba(123,163,255,.15);
      --tag-ink: #93b4ff; --men-bg: rgba(192,132,252,.15); --men-ink: #d2a8ff;
      --hl: rgba(250,204,21,.34); --hl-ink: #fef08a; --ok: #4cc38a; --ok-bg: rgba(76,195,138,.14);
      --warn: #fbbf24; --warn-bg: rgba(251,191,36,.16); --err: #f87171; --err-bg: rgba(248,113,113,.16);
    }
  }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: var(--bg); color: var(--ink); line-height: 1.5; }
  .bar { position: sticky; top: 0; z-index: 10; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; padding: 10px 20px; background: var(--panel); border-bottom: 1px solid var(--line); }
  .badge { font-size: 12px; font-weight: 600; color: var(--muted); }
  .badge strong { color: var(--accent); }
  .controls { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
  input[type=search] { height: 30px; padding: 0 10px; border-radius: 7px; border: 1px solid var(--strong); background: var(--bg); color: var(--ink); font-size: 13px; width: 170px; }
  button { height: 30px; padding: 0 10px; border-radius: 7px; border: 1px solid var(--strong); background: var(--bg); color: var(--ink); font-size: 12.5px; font-weight: 550; cursor: pointer; }
  button:hover { border-color: var(--accent); color: var(--accent); }
  button.active { background: var(--accent); border-color: var(--accent); color: #fff; }
  main { max-width: 980px; margin: 0 auto; padding: 28px 20px 64px; }
  main.is-outline { max-width: 780px; }
  h1 { margin: 0 0 6px; font-size: 26px; letter-spacing: -0.02em; line-height: 1.25; }
  .root-note { color: var(--muted); font-size: 14px; margin-bottom: 10px; white-space: pre-wrap; }
  .meta { font-size: 12px; color: var(--subtle); margin-bottom: 20px; padding-bottom: 12px; border-bottom: 1px solid var(--line); }
  ul { list-style: none; margin: 0; padding: 0; }
  ul ul { margin-left: 10px; padding-left: 18px; border-left: 1px solid var(--line); }
  .row { display: flex; gap: 8px; padding: 4px 6px; border-radius: 5px; align-items: flex-start; break-inside: avoid; }
  .row.done .txt { text-decoration: line-through; color: var(--subtle); }
  .dot { width: 18px; flex-shrink: 0; text-align: center; color: var(--muted); font-size: 13px; cursor: default; user-select: none; }
  .dot.toggle { cursor: pointer; }
  .dot.star { color: #d98218; }
  .body { flex: 1; min-width: 0; }
  .txt { word-break: break-word; }
  .note { font-size: 13px; color: var(--muted); margin-top: 2px; white-space: pre-wrap; }
  .hl-yellow { background: rgba(254,240,138,.36); box-shadow: inset 3px 0 0 #eab308; }
  .hl-green { background: rgba(167,243,208,.36); box-shadow: inset 3px 0 0 #10b981; }
  .hl-red { background: rgba(254,202,202,.38); box-shadow: inset 3px 0 0 #ef4444; }
  .hl-blue { background: rgba(191,219,254,.42); box-shadow: inset 3px 0 0 #3b82f6; }
  .twrap { overflow-x: auto; border: 1px solid var(--line); border-radius: 10px; }
  table { width: 100%; border-collapse: collapse; font-size: 13.5px; min-width: 580px; }
  th { text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: .04em; color: var(--subtle); background: var(--panel); padding: 9px 10px; border-bottom: 1px solid var(--strong); }
  td { padding: 8px 10px; border-bottom: 1px solid var(--line); vertical-align: top; }
  tr:last-child td { border-bottom: none; }
  tr.done td { color: var(--subtle); }
  tr.done .txt { text-decoration: line-through; }
  .tag { background: var(--tag-bg); color: var(--tag-ink); padding: 0 6px; border-radius: 999px; font-size: 12px; display: inline-block; margin: 0 3px 2px 0; }
  .men { background: var(--men-bg); color: var(--men-ink); padding: 0 5px; border-radius: 4px; font-size: .95em; }
  .wiki { color: var(--accent); font-weight: 550; }
  .code { font-family: ui-monospace, SFMono-Regular, monospace; font-size: .9em; background: var(--panel); padding: 1px 4px; border-radius: 4px; }
  mark { background: var(--hl); color: var(--hl-ink); padding: 0 3px; border-radius: 3px; }
  a { color: var(--accent); }
  .pill { display: inline-block; padding: 1px 7px; border-radius: 999px; font-size: 11.5px; font-weight: 600; white-space: nowrap; }
  .pill.ok { background: var(--ok-bg); color: var(--ok); }
  .pill.open { background: var(--panel); color: var(--muted); border: 1px solid var(--line); }
  .pill.overdue { background: var(--err-bg); color: var(--err); }
  .pill.today { background: var(--warn-bg); color: var(--warn); }
  .pill.upcoming { background: var(--panel); color: var(--muted); }
  @media print {
    * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    .bar { display: none !important; }
    main { max-width: 100% !important; padding: 0 !important; }
    .twrap { border-color: #d1d5db; overflow: visible; }
    table { min-width: 0; }
    thead { display: table-header-group; }
    tr { break-inside: avoid; }
  }
</style>
</head>
<body>
<header class="bar">
  <div class="badge"><strong>FlowTree</strong> · Read-only shared page</div>
  <div class="controls">
    <input id="q" type="search" placeholder="Search this page…" aria-label="Search shared page" />
    <button id="b-outline" type="button">Outline</button>
    <button id="b-table" type="button">Table</button>
    <button id="b-print" type="button">Export PDF</button>
  </div>
</header>
<main id="m"></main>
<script id="flowtree-share-data" type="application/json">${safeJson}</script>
<script>
(function(){
  const snap = JSON.parse(document.getElementById('flowtree-share-data').textContent);
  let layout = snap.l === 'table' ? 'table' : 'outline';
  let query = '';
  const collapsed = new Set();
  const main = document.getElementById('m');
  const TOKEN_RE = /(\\[\\[[^\\]\\n]+\\]\\]|\\[[^\\]\\n]+\\]\\(https?:\\/\\/[^\\s)]+\\)|\`[^\`\\n]+\`|\\*\\*[^*\\n]+\\*\\*|==[^=\\n]+==|~~[^~\\n]+~~|\\*(?!\\s)[^*\\n]+(?<!\\s)\\*|https?:\\/\\/[^\\s<>()]+|(?<=^|[\\s(])(?:@|\\/\\/)\\d{4}-\\d{2}-\\d{2}(?=$|[\\s).,;:!?])|(?<=^|[\\s(])#[a-zA-Z0-9][\\w-]*|(?<=^|[\\s(])@[a-zA-Z0-9][\\w-]*)/g;
  const TAG_RE = /(^|[\\s(])(#[a-zA-Z0-9][\\w-]*)/g;
  const DATE_RE = /(?:^|[\\s(])((?:@|\\/\\/)(\\d{4}-\\d{2}-\\d{2}))(?=$|[\\s).,;:!?])/g;
  function appendText(p, txt) {
    if (!txt) return;
    const ql = query.trim().toLowerCase();
    if (!ql) { p.appendChild(document.createTextNode(txt)); return; }
    const lo = txt.toLowerCase(); let s = 0, i = lo.indexOf(ql);
    while (i !== -1) {
      if (i > s) p.appendChild(document.createTextNode(txt.slice(s, i)));
      const mk = document.createElement('mark'); mk.textContent = txt.slice(i, i + ql.length); p.appendChild(mk);
      s = i + ql.length; i = lo.indexOf(ql, s);
    }
    if (s < txt.length) p.appendChild(document.createTextNode(txt.slice(s)));
  }
  function renderRich(el, raw) {
    el.textContent = ''; if (!raw) return;
    TOKEN_RE.lastIndex = 0; let last = 0, m;
    while ((m = TOKEN_RE.exec(raw)) !== null) {
      if (m.index > last) appendText(el, raw.slice(last, m.index));
      const tok = m[0];
      if (tok.startsWith('[[') && tok.endsWith(']]')) {
        const sp = document.createElement('span'); sp.className = 'wiki'; appendText(sp, tok.slice(2, -2).trim()); el.appendChild(sp);
      } else if (/^\\[[^\\]\\n]+\\]\\(https?:\\/\\/[^\\s)]+\\)$/.test(tok)) {
        const lm = /^\\[([^\\]\\n]+)\\]\\((https?:\\/\\/[^\\s)]+)\\)$/.exec(tok);
        const a = document.createElement('a'); a.href = lm[2]; a.target = '_blank'; a.rel = 'noopener noreferrer'; appendText(a, lm[1]); el.appendChild(a);
      } else if (tok.startsWith('\`') && tok.endsWith('\`')) {
        const c = document.createElement('code'); c.className = 'code'; appendText(c, tok.slice(1, -1)); el.appendChild(c);
      } else if (tok.startsWith('**') && tok.endsWith('**')) {
        const b = document.createElement('strong'); appendText(b, tok.slice(2, -2)); el.appendChild(b);
      } else if (tok.startsWith('==') && tok.endsWith('==')) {
        const mk = document.createElement('mark'); appendText(mk, tok.slice(2, -2)); el.appendChild(mk);
      } else if (tok.startsWith('~~') && tok.endsWith('~~')) {
        const d = document.createElement('del'); appendText(d, tok.slice(2, -2)); el.appendChild(d);
      } else if (tok.startsWith('*') && tok.endsWith('*')) {
        const em = document.createElement('em'); appendText(em, tok.slice(1, -1)); el.appendChild(em);
      } else if (tok.startsWith('http')) {
        const a = document.createElement('a'); a.href = tok.replace(/[.,;:!?]+$/, ''); a.target = '_blank'; a.rel = 'noopener noreferrer'; appendText(a, a.href); el.appendChild(a);
      } else if (tok.startsWith('#')) {
        const sp = document.createElement('span'); sp.className = 'tag'; appendText(sp, tok); el.appendChild(sp);
      } else if (tok.startsWith('@') || tok.startsWith('//')) {
        const sp = document.createElement('span'); sp.className = 'men'; appendText(sp, tok); el.appendChild(sp);
      } else { appendText(el, tok); }
      last = m.index + tok.length;
    }
    if (last < raw.length) appendText(el, raw.slice(last));
  }
  function splitMdRow(line) {
    let s = line.trim();
    if (s.startsWith('|')) s = s.slice(1);
    if (s.endsWith('|') && !s.endsWith('\\\\|')) s = s.slice(0, -1);
    const out = []; let cur = '';
    for (let i = 0; i < s.length; i++) {
      if (s[i] === '\\\\' && s[i + 1] === '|') { cur += '|'; i++; }
      else if (s[i] === '|') { out.push(cur.trim()); cur = ''; }
      else { cur += s[i]; }
    }
    out.push(cur.trim()); return out;
  }
  function isSepLine(line) {
    if (!line || !line.includes('-')) return false;
    const cs = splitMdRow(line);
    return cs.length > 0 && cs.every(c => /^:?-{2,}:?$/.test(c));
  }
  function renderNote(el, raw) {
    el.textContent = ''; if (!raw) return;
    const lines = String(raw).replace(/\\r\\n/g, '\\n').split('\\n');
    let buf = [], i = 0, hasTbl = false;
    const flush = () => {
      if (!buf.length) return;
      const t = buf.join('\\n'); buf = [];
      if (t.trim()) { const d = document.createElement('div'); renderRich(d, t); el.appendChild(d); }
    };
    while (i < lines.length) {
      if (lines[i].includes('|') && lines[i + 1] && isSepLine(lines[i + 1])) {
        const hdr = splitMdRow(lines[i]);
        if (hdr.length >= 2) {
          hasTbl = true; flush(); i += 2;
          const bRows = [];
          while (i < lines.length && lines[i].includes('|') && lines[i].trim()) {
            const r = splitMdRow(lines[i]); while (r.length < hdr.length) r.push(''); bRows.push(r.slice(0, hdr.length)); i++;
          }
          const tw = document.createElement('div'); tw.className = 'twrap'; tw.style.margin = '6px 0';
          const tbl = document.createElement('table'); tbl.style.minWidth = '0';
          const thd = document.createElement('thead'); const htr = document.createElement('tr');
          hdr.forEach(c => { const th = document.createElement('th'); renderRich(th, c); htr.appendChild(th); });
          thd.appendChild(htr); tbl.appendChild(thd);
          const tb = document.createElement('tbody');
          bRows.forEach(r => { const tr = document.createElement('tr'); r.forEach(c => { const td = document.createElement('td'); renderRich(td, c); tr.appendChild(td); }); tb.appendChild(tr); });
          tbl.appendChild(tb); tw.appendChild(tbl); el.appendChild(tw); continue;
        }
      }
      buf.push(lines[i]); i++;
    }
    if (!hasTbl) { renderRich(el, raw); return; }
    flush();
  }
  function matchesTree(item, q) {
    if (!q) return true;
    const hit = ((item.t || '') + ' ' + (item.n || '')).toLowerCase().includes(q);
    return hit || (item.k || []).some(k => matchesTree(k, q));
  }
  function getTags(item) {
    const out = [], seen = new Set(), s = (item.t || '') + '\\n' + (item.n || '');
    TAG_RE.lastIndex = 0; let m;
    while ((m = TAG_RE.exec(s)) !== null) { const k = m[2].toLowerCase(); if (!seen.has(k)) { seen.add(k); out.push(m[2]); } }
    return out;
  }
  function getDates(item) {
    const out = [], seen = new Set(), s = (item.t || '') + '\\n' + (item.n || '');
    DATE_RE.lastIndex = 0; let m;
    while ((m = DATE_RE.exec(s)) !== null) { if (!seen.has(m[2])) { seen.add(m[2]); out.push(m[2]); } }
    return out.sort();
  }
  function render() {
    document.getElementById('b-outline').classList.toggle('active', layout === 'outline');
    document.getElementById('b-table').classList.toggle('active', layout === 'table');
    main.className = layout === 'outline' ? 'is-outline' : '';
    main.textContent = '';
    const q = query.trim().toLowerCase();
    const h1 = document.createElement('h1'); renderRich(h1, snap.root.t || 'Shared Note'); main.appendChild(h1);
    if (snap.root.n) { const rn = document.createElement('div'); rn.className = 'root-note'; renderNote(rn, snap.root.n); main.appendChild(rn); }
    const rows = []; let done = 0;
    function collect(kids, depth, path) {
      (kids || []).forEach((it, idx) => {
        if (!matchesTree(it, q)) return;
        const id = path + '.' + idx;
        if (it.c) done++;
        const hasKids = Array.isArray(it.k) && it.k.length > 0;
        const isCol = !q && collapsed.has(id);
        rows.push({ it, depth, id, hasKids, isCol });
        if (hasKids && !isCol) collect(it.k, depth + 1, id);
      });
    }
    collect(snap.root.k || [], 0, 'r');
    const meta = document.createElement('div'); meta.className = 'meta';
    const dStr = snap.at ? new Date(snap.at).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '';
    meta.textContent = 'Snapshot shared via FlowTree' + (dStr ? ' · ' + dStr : '') + ' · ' + rows.length + ' item' + (rows.length === 1 ? '' : 's') + (done ? ' · ' + done + ' done' : '');
    main.appendChild(meta);
    if (!rows.length) { const p = document.createElement('p'); p.style.color = 'var(--subtle)'; p.textContent = 'No items to display.'; main.appendChild(p); return; }
    if (layout === 'table') {
      const wrap = document.createElement('div'); wrap.className = 'twrap';
      const tbl = document.createElement('table');
      const thead = document.createElement('thead'); const hr = document.createElement('tr');
      ['Item','Note','Tags','Due','Status'].forEach(h => { const th = document.createElement('th'); th.textContent = h; hr.appendChild(th); });
      thead.appendChild(hr); tbl.appendChild(thead);
      const tb = document.createElement('tbody');
      rows.forEach(({ it, depth, id, hasKids, isCol }) => {
        const tr = document.createElement('tr');
        if (it.c) tr.classList.add('done'); if (it.h) tr.classList.add('hl-' + it.h);
        const td1 = document.createElement('td');
        const rowDiv = document.createElement('div'); rowDiv.className = 'row'; rowDiv.style.padding = '0';
        if (depth) rowDiv.style.paddingLeft = (Math.min(depth, 8) * 14) + 'px';
        const dot = document.createElement('span'); dot.className = 'dot' + (hasKids ? ' toggle' : '') + (it.s ? ' star' : '');
        dot.textContent = hasKids ? (isCol ? '▸' : '▾') : (it.s ? '★' : '•');
        if (hasKids) dot.onclick = () => { collapsed.has(id) ? collapsed.delete(id) : collapsed.add(id); render(); };
        const txt = document.createElement('span'); txt.className = 'txt'; renderRich(txt, it.t || 'Untitled');
        rowDiv.append(dot, txt); td1.appendChild(rowDiv);
        const td2 = document.createElement('td'); td2.className = 'note'; if (it.n) renderNote(td2, it.n);
        const td3 = document.createElement('td'); getTags(it).forEach(t => { const sp = document.createElement('span'); sp.className = 'tag'; sp.textContent = t; td3.appendChild(sp); });
        const td4 = document.createElement('td'); getDates(it).forEach(d => { const sp = document.createElement('span'); sp.className = 'pill upcoming'; sp.textContent = d; td4.appendChild(sp); });
        const td5 = document.createElement('td'); const st = document.createElement('span'); st.className = 'pill ' + (it.c ? 'ok' : 'open'); st.textContent = it.c ? '✓ Done' : 'Open'; td5.appendChild(st);
        tr.append(td1, td2, td3, td4, td5); tb.appendChild(tr);
      });
      tbl.appendChild(tb); wrap.appendChild(tbl); main.appendChild(wrap);
    } else {
      function buildUl(kids, path) {
        const ul = document.createElement('ul');
        (kids || []).forEach((it, idx) => {
          if (!matchesTree(it, q)) return;
          const id = path + '.' + idx; const hasKids = Array.isArray(it.k) && it.k.length > 0; const isCol = !q && collapsed.has(id);
          const li = document.createElement('li');
          const row = document.createElement('div'); row.className = 'row' + (it.c ? ' done' : '') + (it.h ? ' hl-' + it.h : '');
          const dot = document.createElement('span'); dot.className = 'dot' + (hasKids ? ' toggle' : '') + (it.s ? ' star' : '');
          dot.textContent = hasKids ? (isCol ? '▸' : '▾') : (it.c ? '✓' : it.s ? '★' : '•');
          if (hasKids) dot.onclick = () => { collapsed.has(id) ? collapsed.delete(id) : collapsed.add(id); render(); };
          const body = document.createElement('div'); body.className = 'body';
          const txt = document.createElement('div'); txt.className = 'txt'; renderRich(txt, it.t || 'Untitled'); body.appendChild(txt);
          if (it.n) { const nt = document.createElement('div'); nt.className = 'note'; renderNote(nt, it.n); body.appendChild(nt); }
          row.append(dot, body); li.appendChild(row);
          if (hasKids && !isCol) li.appendChild(buildUl(it.k, id));
          ul.appendChild(li);
        });
        return ul;
      }
      main.appendChild(buildUl(snap.root.k || [], 'r'));
    }
  }
  document.getElementById('q').oninput = e => { query = e.target.value; render(); };
  document.getElementById('b-outline').onclick = () => { layout = 'outline'; render(); };
  document.getElementById('b-table').onclick = () => { layout = 'table'; render(); };
  document.getElementById('b-print').onclick = () => window.print();
  render();
})();
</script>
</body>
</html>`;
}
