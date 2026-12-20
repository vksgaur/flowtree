// FlowTree — Optional Client-Side GitHub Gist Sync
// Stores user's PAT only in localStorage and calls api.github.com directly.

import { SYNC_TOKEN_KEY } from './store.js';

const GIST_FILENAME = 'flowtree-outline.json';
const API_BASE = 'https://api.github.com';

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

function buildHeaders(token) {
  return {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
}

export async function pushToGist({ token, gistId, state }) {
  if (!token) throw new Error('Please enter a GitHub Personal Access Token with gist scope.');

  const payload = {
    app: 'FlowTree',
    syncedAt: new Date().toISOString(),
    version: state.version,
    rootId: state.rootId,
    nodes: state.nodes,
  };
  const content = JSON.stringify(payload, null, 2);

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
    if (!res.ok) {
      const msg = await extractErrorMessage(res);
      throw new Error(msg);
    }
    const created = await res.json();
    return { gistId: created.id, syncedAt: Date.now(), created: true };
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
  if (!res.ok) {
    const msg = await extractErrorMessage(res);
    throw new Error(msg);
  }
  return { gistId, syncedAt: Date.now(), created: false };
}

export async function pullFromGist({ token, gistId }) {
  if (!token) throw new Error('Please enter your GitHub Personal Access Token.');
  if (!gistId) throw new Error('Please enter the Gist ID to pull from.');

  const res = await fetch(`${API_BASE}/gists/${encodeURIComponent(gistId)}`, {
    method: 'GET',
    headers: buildHeaders(token),
  });
  if (!res.ok) {
    const msg = await extractErrorMessage(res);
    throw new Error(msg);
  }
  const data = await res.json();
  const file = data.files?.[GIST_FILENAME] || Object.values(data.files || {})[0];
  if (!file) {
    throw new Error(`No ${GIST_FILENAME} file found in that Gist.`);
  }

  let content = file.content;
  if (file.truncated && file.raw_url) {
    const rawRes = await fetch(file.raw_url);
    if (!rawRes.ok) throw new Error('Could not download truncated Gist content.');
    content = await rawRes.text();
  }

  const parsed = JSON.parse(content);
  return { state: parsed, syncedAt: Date.now() };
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
