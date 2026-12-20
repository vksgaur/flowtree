// FlowTree — Import / Export for JSON, OPML (Workflowy-compatible), and Markdown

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
