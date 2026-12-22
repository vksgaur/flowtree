// FlowTree — Import / Export for JSON, OPML (Workflowy-compatible), Markdown, and PDF

import { renderRichText, renderNoteContent, plainPreview, extractDates, describeDueDate } from './parser.js';

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function triggerDownload(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportJSON(state) {
  const payload = {
    app: 'FlowTree',
    exportedAt: new Date().toISOString(),
    version: state.version,
    rootId: state.rootId,
    nodes: state.nodes,
  };
  return JSON.stringify(payload, null, 2);
}

export function exportOPML(state, startNodeId = state.rootId) {
  const renderNode = (id, depth) => {
    const node = state.nodes[id];
    if (!node) return '';
    const indent = '  '.repeat(depth);
    const attrs = [`text="${escapeXml(node.text)}"`];
    if (node.note) attrs.push(`_note="${escapeXml(node.note)}"`);
    if (node.completed) attrs.push('_complete="true"');
    if (node.starred) attrs.push('_starred="true"');
    if (!node.children.length) {
      return `${indent}<outline ${attrs.join(' ')} />\n`;
    }
    let out = `${indent}<outline ${attrs.join(' ')}>\n`;
    for (const cid of node.children) {
      out += renderNode(cid, depth + 1);
    }
    out += `${indent}</outline>\n`;
    return out;
  };

  const root = state.nodes[startNodeId];
  let body = '';
  if (root) {
    for (const cid of root.children) {
      body += renderNode(cid, 2);
    }
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<opml version="2.0">
  <head>
    <title>${escapeXml(root?.text || 'FlowTree Outline')}</title>
    <dateModified>${new Date().toUTCString()}</dateModified>
  </head>
  <body>
${body}  </body>
</opml>
`;
}

export function exportMarkdown(state, startNodeId = state.rootId) {
  const renderNode = (id, depth) => {
    const node = state.nodes[id];
    if (!node) return '';
    const pad = '  '.repeat(depth);
    const prefix = node.completed ? '- [x] ' : '- ';
    let out = `${pad}${prefix}${node.text}\n`;
    if (node.note) {
      const noteLines = node.note.split('\n');
      for (const line of noteLines) {
        out += `${pad}  > ${line}\n`;
      }
    }
    for (const cid of node.children) {
      out += renderNode(cid, depth + 1);
    }
    return out;
  };

  const root = state.nodes[startNodeId];
  if (!root) return '';
  let out = '';
  for (const cid of root.children) {
    out += renderNode(cid, 0);
  }
  return out;
}

const PRINT_TAG_RE = /(^|[\s(])(#[a-zA-Z0-9][\w-]*)/g;

export function extractTagsFromNode(node) {
  if (!node) return [];
  const combined = `${node.text || ''}\n${node.note || ''}`;
  const seen = new Set();
  const tags = [];
  let m;
  PRINT_TAG_RE.lastIndex = 0;
  while ((m = PRINT_TAG_RE.exec(combined)) !== null) {
    const raw = m[2];
    const lower = raw.toLowerCase();
    if (!seen.has(lower)) {
      seen.add(lower);
      tags.push(raw);
    }
  }
  return tags;
}

export function extractDueBadgesFromNode(node) {
  if (!node) return [];
  const dates = [...extractDates(node.text), ...extractDates(node.note)];
  if (!dates.length) return [];
  const seen = new Set();
  const unique = [];
  dates.sort((a, b) => a.iso.localeCompare(b.iso));
  for (const d of dates) {
    if (seen.has(d.iso)) continue;
    seen.add(d.iso);
    const { label, status } = describeDueDate(d.iso);
    unique.push({ iso: d.iso, token: d.token, label, status });
  }
  return unique;
}

/**
 * Builds a clean, XSS-safe semantic DOM tree for browser Save-as-PDF printing.
 * Supports both 'outline' and 'table' layouts.
 */
export function buildPrintDocument(
  container,
  state,
  {
    startNodeId = state.rootId,
    breadcrumbs = [],
    layout = 'outline',
    expandCollapsed = true,
    includeCompleted = true,
    exportedAt = new Date(),
  } = {}
) {
  container.textContent = '';
  const startNode = state.nodes[startNodeId] || state.nodes[state.rootId];
  if (!startNode) return { count: 0, title: 'FlowTree Outline' };

  const doc = document.createElement('article');
  doc.className = `print-doc is-layout-${layout}`;

  // Header
  const header = document.createElement('header');
  header.className = 'print-header';

  if (breadcrumbs.length > 1) {
    const crumbEl = document.createElement('div');
    crumbEl.className = 'print-breadcrumbs';
    crumbEl.textContent = breadcrumbs
      .slice(0, -1)
      .map((n) => plainPreview(n.text) || 'Home')
      .join(' › ');
    header.appendChild(crumbEl);
  }

  const titleText = plainPreview(startNode.text) || 'FlowTree Outline';
  const h1 = document.createElement('h1');
  h1.className = 'print-title';
  h1.textContent = titleText;
  header.appendChild(h1);

  if (startNode.note) {
    const noteEl = document.createElement('div');
    noteEl.className = 'print-root-note';
    renderNoteContent(noteEl, startNode.note, { compact: true });
    header.appendChild(noteEl);
  }

  // Gather visible rows in tree order for stats and table rendering
  const rows = [];
  let completedCount = 0;
  const collect = (parentId, depth) => {
    const parent = state.nodes[parentId];
    if (!parent) return;
    for (const cid of parent.children) {
      const node = state.nodes[cid];
      if (!node) continue;
      if (!includeCompleted && node.completed) continue;
      if (node.completed) completedCount += 1;
      const hasChildren = node.children.length > 0;
      const willExpand = expandCollapsed || !node.collapsed;
      rows.push({
        node,
        depth,
        hasChildren,
        collapsed: hasChildren && !willExpand,
      });
      if (hasChildren && willExpand) {
        collect(cid, depth + 1);
      }
    }
  };
  collect(startNode.id, 0);

  const meta = document.createElement('div');
  meta.className = 'print-meta';
  const dateStr = exportedAt.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
  const layoutLabel = layout === 'table' ? 'Table layout' : 'Outline layout';
  meta.textContent = `Exported from FlowTree · ${dateStr} · ${layoutLabel} · ${rows.length} item${rows.length === 1 ? '' : 's'}${completedCount ? ` · ${completedCount} done` : ''}`;
  header.appendChild(meta);

  doc.appendChild(header);

  if (rows.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'print-empty';
    empty.textContent = 'No items to display.';
    doc.appendChild(empty);
    container.appendChild(doc);
    return { count: 0, title: titleText };
  }

  if (layout === 'table') {
    const table = document.createElement('table');
    table.className = 'print-table';

    const thead = document.createElement('thead');
    const headRow = document.createElement('tr');
    for (const col of ['Item', 'Note', 'Tags', 'Due', 'Status']) {
      const th = document.createElement('th');
      th.textContent = col;
      headRow.appendChild(th);
    }
    thead.appendChild(headRow);
    table.appendChild(thead);

    const tbody = document.createElement('tbody');
    for (const { node, depth, collapsed } of rows) {
      const tr = document.createElement('tr');
      if (node.completed) tr.classList.add('is-completed');
      const hlColor = node.highlightColor || (node.highlighted ? 'yellow' : '');
      if (hlColor) tr.classList.add(`is-hl-${hlColor}`);

      // Item cell
      const tdItem = document.createElement('td');
      tdItem.className = 'print-col-item';
      const itemInner = document.createElement('div');
      itemInner.className = 'print-item-inner';
      if (depth > 0) {
        itemInner.style.paddingLeft = `${Math.min(depth, 8) * 14}px`;
      }
      const marker = document.createElement('span');
      marker.className = `print-marker${node.starred ? ' is-starred' : ''}`;
      marker.textContent = node.starred ? '★' : collapsed ? '▸' : '•';
      itemInner.appendChild(marker);

      const textSpan = document.createElement('span');
      textSpan.className = 'print-item-text';
      if (node.text) {
        renderRichText(textSpan, node.text);
      } else {
        textSpan.textContent = 'Untitled';
        textSpan.classList.add('is-muted');
      }
      itemInner.appendChild(textSpan);
      tdItem.appendChild(itemInner);

      // Note cell
      const tdNote = document.createElement('td');
      tdNote.className = 'print-col-note';
      if (node.note) renderNoteContent(tdNote, node.note, { compact: true });

      // Tags cell
      const tdTags = document.createElement('td');
      tdTags.className = 'print-col-tags';
      const tags = extractTagsFromNode(node);
      if (tags.length) {
        for (const tag of tags) {
          const pill = document.createElement('span');
          pill.className = 'print-pill is-tag';
          pill.textContent = tag;
          tdTags.appendChild(pill);
        }
      }

      // Due cell
      const tdDue = document.createElement('td');
      tdDue.className = 'print-col-due';
      const dues = extractDueBadgesFromNode(node);
      if (dues.length) {
        for (const d of dues) {
          const pill = document.createElement('span');
          pill.className = `print-pill is-date is-${d.status}`;
          pill.textContent = d.label;
          tdDue.appendChild(pill);
        }
      }

      // Status cell
      const tdStatus = document.createElement('td');
      tdStatus.className = 'print-col-status';
      const statusPill = document.createElement('span');
      statusPill.className = `print-pill ${node.completed ? 'is-done' : 'is-open'}`;
      statusPill.textContent = node.completed ? 'Done' : 'Open';
      tdStatus.appendChild(statusPill);

      tr.append(tdItem, tdNote, tdTags, tdDue, tdStatus);
      tbody.appendChild(tr);
    }

    table.appendChild(tbody);
    doc.appendChild(table);
  } else {
    const buildList = (parentId) => {
      const parent = state.nodes[parentId];
      if (!parent || !parent.children.length) return null;
      const ul = document.createElement('ul');
      ul.className = 'print-outline-list';

      for (const cid of parent.children) {
        const node = state.nodes[cid];
        if (!node) continue;
        if (!includeCompleted && node.completed) continue;

        const li = document.createElement('li');
        li.className = 'print-outline-item';

        const row = document.createElement('div');
        row.className = 'print-outline-row';
        if (node.completed) row.classList.add('is-completed');
        const hlColor = node.highlightColor || (node.highlighted ? 'yellow' : '');
        if (hlColor) row.classList.add(`is-hl-${hlColor}`);

        const bullet = document.createElement('span');
        bullet.className = `print-outline-bullet${node.starred ? ' is-starred' : ''}`;
        bullet.textContent = node.completed ? '✓' : node.starred ? '★' : '•';
        row.appendChild(bullet);

        const body = document.createElement('div');
        body.className = 'print-outline-body';

        const textEl = document.createElement('div');
        textEl.className = 'print-outline-text';
        if (node.text) {
          renderRichText(textEl, node.text);
        } else {
          textEl.textContent = 'Untitled';
          textEl.classList.add('is-muted');
        }
        body.appendChild(textEl);

        if (node.note) {
          const noteEl = document.createElement('div');
          noteEl.className = 'print-outline-note';
          renderNoteContent(noteEl, node.note, { compact: true });
          body.appendChild(noteEl);
        }

        row.appendChild(body);
        li.appendChild(row);

        const willExpand = expandCollapsed || !node.collapsed;
        if (node.children.length > 0 && willExpand) {
          const sub = buildList(cid);
          if (sub) li.appendChild(sub);
        }
        ul.appendChild(li);
      }

      return ul.children.length ? ul : null;
    };

    const list = buildList(startNode.id);
    if (list) doc.appendChild(list);
  }

  container.appendChild(doc);
  return { count: rows.length, title: titleText };
}

/**
 * Parse an OPML string (including Workflowy exports) into a plain forest.
 */
export function parseOPML(xmlText) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');
  if (doc.querySelector('parsererror')) {
    throw new Error('Invalid OPML / XML file.');
  }
  const body = doc.querySelector('body');
  if (!body) throw new Error('OPML file is missing a <body> element.');

  const parseOutline = (el) => ({
    text: el.getAttribute('text') || '',
    note: el.getAttribute('_note') || el.getAttribute('note') || '',
    completed: el.getAttribute('_complete') === 'true' || el.getAttribute('complete') === 'true',
    starred: el.getAttribute('_starred') === 'true',
    collapsed: false,
    children: Array.from(el.children)
      .filter((child) => child.tagName.toLowerCase() === 'outline')
      .map(parseOutline),
  });

  return Array.from(body.children)
    .filter((child) => child.tagName.toLowerCase() === 'outline')
    .map(parseOutline);
}

/**
 * Parse indented Markdown bullets (`- item`, `* item`, `- [x] done`) into a plain forest.
 */
export function parseMarkdown(mdText) {
  const lines = mdText.replace(/\r\n/g, '\n').split('\n');
  const root = [];
  const stack = [{ indent: -1, children: root, lastNode: null }];

  for (const rawLine of lines) {
    if (!rawLine.trim()) continue;

    // Note line (`> note`)
    const noteMatch = rawLine.match(/^(\s*)>\s?(.*)$/);
    if (noteMatch) {
      const top = stack[stack.length - 1];
      if (top.lastNode) {
        top.lastNode.note = top.lastNode.note ? `${top.lastNode.note}\n${noteMatch[2]}` : noteMatch[2];
      }
      continue;
    }

    // Bullet line
    const bulletMatch = rawLine.match(/^(\s*)(?:[-*+]|\d+\.)\s+(.*)$/);
    let indent = 0;
    let text = rawLine.trim();
    if (bulletMatch) {
      indent = bulletMatch[1].replace(/\t/g, '  ').length;
      text = bulletMatch[2];
    } else {
      indent = (rawLine.match(/^(\s*)/)?.[1] || '').replace(/\t/g, '  ').length;
    }

    let completed = false;
    if (/^\[x\]\s+/i.test(text)) {
      completed = true;
      text = text.replace(/^\[x\]\s+/i, '');
    } else if (/^\[\s\]\s+/.test(text)) {
      text = text.replace(/^\[\s\]\s+/, '');
    }

    const node = { text, note: '', completed, starred: false, collapsed: false, children: [] };

    while (stack.length > 1 && indent <= stack[stack.length - 1].indent) {
      stack.pop();
    }
    const parentFrame = stack[stack.length - 1];
    parentFrame.children.push(node);
    parentFrame.lastNode = node;
    stack.push({ indent, children: node.children, lastNode: node });
  }

  return root;
}

/**
 * Convert normalized JSON state back into a plain forest rooted under rootId.
 */
export function stateToForest(parsedJson) {
  if (!parsedJson || !parsedJson.nodes) throw new Error('Invalid FlowTree JSON backup.');
  const rootId = parsedJson.rootId && parsedJson.nodes[parsedJson.rootId] ? parsedJson.rootId : 'root';
  const root = parsedJson.nodes[rootId];
  if (!root || !Array.isArray(root.children)) return [];

  const convert = (id) => {
    const n = parsedJson.nodes[id];
    if (!n) return null;
    return {
      text: n.text || '',
      note: n.note || '',
      completed: Boolean(n.completed),
      starred: Boolean(n.starred),
      collapsed: Boolean(n.collapsed),
      children: (n.children || []).map(convert).filter(Boolean),
    };
  };

  return root.children.map(convert).filter(Boolean);
}

/**
 * Auto-detect format by file extension or content.
 */
export function parseImportedContent(filename, text) {
  const trimmed = text.trim();
  const lower = (filename || '').toLowerCase();

  if (lower.endsWith('.json') || trimmed.startsWith('{')) {
    const parsed = JSON.parse(trimmed);
    return { format: 'json', rawState: parsed, forest: stateToForest(parsed) };
  }
  if (lower.endsWith('.opml') || lower.endsWith('.xml') || trimmed.startsWith('<?xml') || trimmed.startsWith('<opml')) {
    return { format: 'opml', forest: parseOPML(trimmed) };
  }
  return { format: 'markdown', forest: parseMarkdown(text) };
}
