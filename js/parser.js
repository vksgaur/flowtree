// FlowTree — Safe DOM Inline Rich Text Renderer (Zero innerHTML injection!)
// Supports: https/http URLs, #tags, @mentions, **bold**, *italic*, ~~strike~~, `code`, and search highlighting.

const TOKEN_RE =
  /(\[\[[^\]\n]+\]\]|\[[^\]\n]+\]\(https?:\/\/[^\s)]+\)|`[^`\n]+`|\*\*[^*\n]+\*\*|==[^=\n]+==|~~[^~\n]+~~|\*(?!\s)[^*\n]+(?<!\s)\*|https?:\/\/[^\s<>()]+|(?<=^|[\s(])(?:@|\/\/)\d{4}-\d{2}-\d{2}(?=$|[\s).,;:!?])|(?<=^|[\s(])#[a-zA-Z0-9][\w-]*|(?<=^|[\s(])@[a-zA-Z0-9][\w-]*)/g;

const WIKI_RE = /\[\[([^\]\n]+)\]\]/g;
const DATE_RE = /(?:^|[\s(])((?:@|\/\/)(\d{4}-\d{2}-\d{2}))(?=$|[\s).,;:!?])/g;

export function formatIsoDate(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatJournalTitle(date = new Date()) {
  const weekday = date.toLocaleDateString('en-US', { weekday: 'short' });
  return `${formatIsoDate(date)} (${weekday})`;
}

export function describeDueDate(isoDate) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate || '');
  if (!m) return { label: isoDate, status: 'upcoming' };
  const target = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round((target.getTime() - today.getTime()) / (24 * 60 * 60 * 1000));

  if (diffDays === 0) return { label: 'Today', status: 'today' };
  if (diffDays === 1) return { label: 'Tomorrow', status: 'upcoming' };
  if (diffDays === -1) return { label: 'Yesterday', status: 'overdue' };
  const short = target.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  if (diffDays < 0) return { label: short, status: 'overdue' };
  return { label: short, status: 'upcoming' };
}

export function extractDates(text) {
  if (!text) return [];
  const results = [];
  DATE_RE.lastIndex = 0;
  let m;
  while ((m = DATE_RE.exec(text)) !== null) {
    results.push({ token: m[1], iso: m[2] });
  }
  return results;
}

function appendHighlightedText(parent, text, queryLower) {
  if (!text) return;
  if (!queryLower) {
    parent.appendChild(document.createTextNode(text));
    return;
  }

  const lower = text.toLowerCase();
  let start = 0;
  let idx = lower.indexOf(queryLower, start);
  while (idx !== -1) {
    if (idx > start) {
      parent.appendChild(document.createTextNode(text.slice(start, idx)));
    }
    const mark = document.createElement('mark');
    mark.className = 'search-hit';
    mark.textContent = text.slice(idx, idx + queryLower.length);
    parent.appendChild(mark);
    start = idx + queryLower.length;
    idx = lower.indexOf(queryLower, start);
  }
  if (start < text.length) {
    parent.appendChild(document.createTextNode(text.slice(start)));
  }
}

/**
 * Safely populates `container` with formatted inline nodes.
 */
export function renderRichText(
  container,
  rawText,
  { query = '', onTagClick = null, onWikiClick = null, wikiExists = null } = {}
) {
  container.textContent = '';
  if (!rawText) return;

  const queryLower = query ? query.trim().toLowerCase() : '';
  TOKEN_RE.lastIndex = 0;

  let lastIndex = 0;
  let match;
  while ((match = TOKEN_RE.exec(rawText)) !== null) {
    if (match.index > lastIndex) {
      appendHighlightedText(container, rawText.slice(lastIndex, match.index), queryLower);
    }

    const token = match[0];

    if (token.startsWith('[[') && token.endsWith(']]') && token.length > 4) {
      const target = token.slice(2, -2).trim();
      const exists = typeof wikiExists === 'function' ? Boolean(wikiExists(target)) : true;
      const span = document.createElement('span');
      span.className = `inline-wikilink${exists ? '' : ' is-missing'}`;
      span.setAttribute('role', 'button');
      span.tabIndex = -1;
      span.title = exists ? `Open concept: ${target}` : `Create blank node: ${target}`;
      appendHighlightedText(span, target, queryLower);
      span.addEventListener('mousedown', (e) => {
        e.preventDefault();
      });
      span.addEventListener('click', (e) => {
        e.stopPropagation();
        if (onWikiClick) onWikiClick(target);
      });
      container.appendChild(span);
    } else if (/^\[[^\]\n]+\]\(https?:\/\/[^\s)]+\)$/.test(token)) {
      const m = /^\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)$/.exec(token);
      if (m) {
        const [, label, href] = m;
        const isDoc =
          /\.(pdf|docx?|xlsx?|pptx?|csv)(\?|$|#)/i.test(href) ||
          /drive\.google\.com|docs\.google\.com|onedrive\.live\.com|sharepoint\.com|dropbox\.com/i.test(href);
        const a = document.createElement('a');
        a.className = `inline-link inline-named-link${isDoc ? ' is-doc' : ''}`;
        a.href = href;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.title = `Open ${href}`;
        if (isDoc) {
          const icon = document.createElement('span');
          icon.className = 'doc-link-glyph';
          icon.setAttribute('aria-hidden', 'true');
          icon.textContent = '📄 ';
          a.appendChild(icon);
        }
        appendHighlightedText(a, label, queryLower);
        a.addEventListener('click', (e) => e.stopPropagation());
        container.appendChild(a);
      }
    } else if (token.startsWith('`') && token.endsWith('`') && token.length >= 2) {
      const el = document.createElement('code');
      el.className = 'inline-code';
      appendHighlightedText(el, token.slice(1, -1), queryLower);
      container.appendChild(el);
    } else if (token.startsWith('**') && token.endsWith('**') && token.length >= 4) {
      const el = document.createElement('strong');
      appendHighlightedText(el, token.slice(2, -2), queryLower);
      container.appendChild(el);
    } else if (token.startsWith('==') && token.endsWith('==') && token.length >= 4) {
      const el = document.createElement('mark');
      el.className = 'inline-mark';
      appendHighlightedText(el, token.slice(2, -2), queryLower);
      container.appendChild(el);
    } else if (token.startsWith('~~') && token.endsWith('~~') && token.length >= 4) {
      const el = document.createElement('del');
      appendHighlightedText(el, token.slice(2, -2), queryLower);
      container.appendChild(el);
    } else if (token.startsWith('*') && token.endsWith('*') && token.length >= 2) {
      const el = document.createElement('em');
      appendHighlightedText(el, token.slice(1, -1), queryLower);
      container.appendChild(el);
    } else if (token.startsWith('http://') || token.startsWith('https://')) {
      // Strip trailing punctuation often attached to URLs in prose
      const trimmed = token.replace(/[.,;:!?]+$/, '');
      const trailing = token.slice(trimmed.length);
      const a = document.createElement('a');
      a.className = 'inline-link';
      a.href = trimmed;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.title = `Open ${trimmed}`;
      appendHighlightedText(a, trimmed, queryLower);
      a.addEventListener('click', (e) => {
        e.stopPropagation();
      });
      container.appendChild(a);
      if (trailing) appendHighlightedText(container, trailing, queryLower);
    } else if (/^(?:@|\/\/)\d{4}-\d{2}-\d{2}$/.test(token)) {
      const iso = token.startsWith('//') ? token.slice(2) : token.slice(1);
      const { label, status } = describeDueDate(iso);
      const span = document.createElement('span');
      span.className = `inline-date is-${status}`;
      span.setAttribute('role', 'button');
      span.tabIndex = -1;
      span.title = `Due ${iso} — click to filter`;
      appendHighlightedText(span, label, queryLower);
      span.addEventListener('mousedown', (e) => {
        e.preventDefault();
      });
      span.addEventListener('click', (e) => {
        e.stopPropagation();
        if (onTagClick) onTagClick(token);
      });
      container.appendChild(span);
    } else if (token.startsWith('#')) {
      const span = document.createElement('span');
      span.className = 'inline-tag';
      span.setAttribute('role', 'button');
      span.tabIndex = -1;
      span.title = `Filter by ${token}`;
      appendHighlightedText(span, token, queryLower);
      span.addEventListener('mousedown', (e) => {
        // Prevent blurring/entering edit mode when clicking tag
        e.preventDefault();
      });
      span.addEventListener('click', (e) => {
        e.stopPropagation();
        if (onTagClick) onTagClick(token);
      });
      container.appendChild(span);
    } else if (token.startsWith('@')) {
      const span = document.createElement('span');
      span.className = 'inline-mention';
      span.setAttribute('role', 'button');
      span.tabIndex = -1;
      span.title = `Filter by ${token}`;
      appendHighlightedText(span, token, queryLower);
      span.addEventListener('mousedown', (e) => {
        e.preventDefault();
      });
      span.addEventListener('click', (e) => {
        e.stopPropagation();
        if (onTagClick) onTagClick(token);
      });
      container.appendChild(span);
    } else {
      appendHighlightedText(container, token, queryLower);
    }

    lastIndex = match.index + token.length;
  }

  if (lastIndex < rawText.length) {
    appendHighlightedText(container, rawText.slice(lastIndex), queryLower);
  }
}

/**
 * Strip inline markdown syntax for clean previews in breadcrumbs/palette.
 */
export function plainPreview(text) {
  if (!text) return '';
  return text
    .replace(/\[\[([^\]\n]+)\]\]/g, '$1')
    .replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/==([^=]+)==/g, '$1')
    .replace(/~~([^~]+)~~/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .trim();
}

/**
 * Extracts all unique trimmed `[[wiki-link]]` target names in a string.
 */
export function extractWikiLinks(text) {
  if (!text) return [];
  const results = [];
  WIKI_RE.lastIndex = 0;
  let m;
  while ((m = WIKI_RE.exec(text)) !== null) {
    const title = m[1].trim();
    if (title) results.push(title);
  }
  return results;
}

/**
 * Computes a bounded Damerau-Levenshtein edit distance (treats adjacent letter
 * swaps like "guied" <-> "guide" as distance 1) for typo-tolerant suggestions.
 */
function levenshtein(a, b) {
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > 3) return 99;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i += 1) dp[i][0] = i;
  for (let j = 0; j <= n; j += 1) dp[0][j] = j;
  for (let i = 1; i <= m; i += 1) {
    let rowMin = dp[i][0];
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
      // Adjacent transposition (e.g. "guied" -> "guide")
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, dp[i - 2][j - 2] + 1);
      }
      dp[i][j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > 3) return 99;
  }
  return dp[m][n];
}

/**
 * Ranks a candidate title against a query (higher score = better match, 0 = no match).
 * Catches exact, prefix, word-boundary, substring, multi-word, typo, and subsequence matches.
 */
export function fuzzyMatchScore(rawQuery, rawCandidate) {
  const q = (rawQuery || '').trim().toLowerCase();
  const c = (rawCandidate || '').trim().toLowerCase();
  if (!c) return 0;
  if (!q) return 10;
  if (c === q) return 1000;
  if (c.startsWith(q)) return 850 - Math.min(c.length - q.length, 100);

  const subIdx = c.indexOf(q);
  if (subIdx !== -1) {
    const atWordStart = subIdx === 0 || /[\s\-_/(:]/.test(c[subIdx - 1]);
    return (atWordStart ? 700 : 540) - Math.min(subIdx, 100);
  }

  // All query words appear anywhere in candidate
  const qWords = q.split(/\s+/).filter(Boolean);
  if (qWords.length > 1 && qWords.every((w) => c.includes(w))) {
    return 440 - Math.min(c.length, 80);
  }

  // Typo tolerance against full title or individual words
  if (q.length >= 3) {
    const maxDist = q.length >= 6 ? 2 : 1;
    const fullDist = levenshtein(q, c);
    if (fullDist <= maxDist) return 360 - fullDist * 55;

    const cWords = c.split(/[\s\-_/]+/).filter(Boolean);
    for (const w of cWords) {
      if (w.length < 3) continue;
      const d = levenshtein(q, w.slice(0, Math.max(w.length, q.length)));
      if (d <= maxDist) return 320 - d * 55;
      if (w.length > q.length + 1) {
        const pd = levenshtein(q, w.slice(0, q.length));
        if (pd <= maxDist) return 290 - pd * 55;
      }
    }
  }

  // Ordered character subsequence match (e.g. "sr" -> "Spaced Repetition")
  let qi = 0;
  let gaps = 0;
  let lastPos = -1;
  for (let ci = 0; ci < c.length && qi < q.length; ci += 1) {
    if (c[ci] === q[qi]) {
      if (lastPos !== -1 && ci - lastPos > 1) gaps += ci - lastPos - 1;
      lastPos = ci;
      qi += 1;
    }
  }
  if (qi === q.length) {
    return Math.max(60, 220 - gaps * 6 - Math.min(c.length, 60));
  }

  return 0;
}

// ==========================================================================
// Inline Tables: Detection (HTML/TSV/CSV/Markdown), Serialization & Rendering
// ==========================================================================

function escapeTableCell(cell) {
  return String(cell ?? '')
    .replace(/\r?\n/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\|/g, '\\|');
}

function unescapeTableCell(cell) {
  return String(cell ?? '').trim().replace(/\\\|/g, '|');
}

function splitMarkdownTableRow(line) {
  let s = line.trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);
  const cells = [];
  let current = '';
  for (let i = 0; i < s.length; i += 1) {
    if (s[i] === '\\' && s[i + 1] === '|') {
      current += '\\|';
      i += 1;
    } else if (s[i] === '|') {
      cells.push(unescapeTableCell(current));
      current = '';
    } else {
      current += s[i];
    }
  }
  cells.push(unescapeTableCell(current));
  return cells;
}

function isTableSeparatorLine(line) {
  const trimmed = (line || '').trim();
  if (!trimmed || !trimmed.includes('-')) return false;
  const cells = splitMarkdownTableRow(trimmed);
  if (cells.length === 0) return false;
  return cells.every((c) => /^:?-{2,}:?$/.test(c.trim()));
}

function parseCsvLine(line) {
  const cells = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      cells.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (inQuotes) return null;
  cells.push(cur.trim());
  return cells;
}

function normalizeGrid(rawRows) {
  const cleaned = rawRows
    .map((r) => (Array.isArray(r) ? r.map((c) => String(c ?? '').replace(/\r?\n/g, ' ').replace(/\s+/g, ' ').trim()) : []))
    .filter((r) => r.length > 0 && r.some((c) => c !== ''));
  if (cleaned.length < 2) return null;
  const colCount = Math.max(...cleaned.map((r) => r.length));
  if (colCount < 2) return null;
  return cleaned.map((r) => {
    const padded = r.slice(0, colCount);
    while (padded.length < colCount) padded.push('');
    return padded;
  });
}

/**
 * Detects tabular clipboard data (HTML <table>, TSV, Markdown pipe table, or CSV)
 * and returns a normalized 2D array of strings (first row = header), or null.
 */
export function parseTabularText(plainText = '', htmlText = '') {
  // 1. HTML <table> (Excel, Google Sheets, Word, Notion, web tables)
  if (htmlText && /<table[\s>]/i.test(htmlText) && typeof DOMParser !== 'undefined') {
    try {
      const doc = new DOMParser().parseFromString(htmlText, 'text/html');
      const table = doc.querySelector('table');
      if (table) {
        const rows = [];
        for (const tr of table.querySelectorAll('tr')) {
          const cells = Array.from(tr.children)
            .filter((el) => el.tagName === 'TD' || el.tagName === 'TH')
            .map((el) => el.textContent || '');
          if (cells.length) rows.push(cells);
        }
        const grid = normalizeGrid(rows);
        if (grid) return grid;
      }
    } catch {
      // fall through to plain-text detectors
    }
  }

  if (!plainText || !plainText.includes('\n')) return null;
  const lines = plainText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .filter((l) => l.trim() !== '');
  if (lines.length < 2) return null;

  // 2. Markdown pipe table (`| a | b |` with separator row)
  if (lines[0].includes('|') && isTableSeparatorLine(lines[1])) {
    const header = splitMarkdownTableRow(lines[0]);
    const body = [];
    for (let i = 2; i < lines.length; i += 1) {
      if (!lines[i].includes('|')) break;
      body.push(splitMarkdownTableRow(lines[i]));
    }
    if (header.length >= 2) {
      const paddedBody = body.map((r) => {
        const out = r.slice(0, header.length);
        while (out.length < header.length) out.push('');
        return out;
      });
      return [header, ...paddedBody];
    }
  }

  // 3. TSV (Tab-Separated Values from Excel / Google Sheets / terminal)
  if (lines.every((l) => l.includes('\t'))) {
    const tsvRows = lines.map((l) => l.split('\t'));
    const grid = normalizeGrid(tsvRows);
    if (grid) return grid;
  }

  // 4. CSV (strict check so normal multi-line prose with commas doesn't misfire)
  if (lines.length >= 2 && lines.every((l) => l.includes(','))) {
    const csvRows = lines.map(parseCsvLine);
    if (csvRows.every((r) => Array.isArray(r) && r.length >= 2)) {
      const firstLen = csvRows[0].length;
      const consistent = csvRows.every((r) => r.length === firstLen);
      const shortCells = csvRows.every((r) => r.every((c) => c.length <= 80));
      if (consistent && shortCells) {
        return csvRows;
      }
    }
  }

  return null;
}

/**
 * Converts a 2D array (first row = headers) into a clean GFM Markdown pipe table.
 */
export function gridToMarkdownTable(grid) {
  if (!Array.isArray(grid) || grid.length === 0) return '';
  const colCount = Math.max(...grid.map((r) => (Array.isArray(r) ? r.length : 0)));
  if (colCount < 1) return '';
  const formatRow = (row) => {
    const cells = [];
    for (let c = 0; c < colCount; c += 1) {
      cells.push(escapeTableCell(row?.[c] ?? ''));
    }
    return `| ${cells.join(' | ')} |`;
  };
  const header = formatRow(grid[0]);
  const sep = `| ${Array(colCount).fill('---').join(' | ')} |`;
  const body = grid.slice(1).map(formatRow);
  return [header, sep, ...body].join('\n');
}

/**
 * Converts a 2D array to tab-separated text (pastes cleanly into Excel / Sheets).
 */
export function gridToTsv(grid) {
  return (grid || [])
    .map((row) => (row || []).map((c) => String(c ?? '').replace(/[\t\r\n]+/g, ' ')).join('\t'))
    .join('\n');
}

/**
 * Parses a note string into alternating text blocks and Markdown table blocks.
 */
export function parseNoteBlocks(rawText) {
  if (!rawText) return [];
  const lines = String(rawText).replace(/\r\n/g, '\n').split('\n');
  const blocks = [];
  let textBuf = [];

  const flushText = () => {
    if (!textBuf.length) return;
    const joined = textBuf.join('\n');
    if (joined.trim() !== '') {
      blocks.push({ type: 'text', text: joined });
    }
    textBuf = [];
  };

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const next = lines[i + 1];
    if (line.includes('|') && next !== undefined && isTableSeparatorLine(next)) {
      const headers = splitMarkdownTableRow(line);
      if (headers.length >= 2) {
        flushText();
        const startLine = i;
        const rows = [];
        i += 2;
        while (i < lines.length && lines[i].includes('|') && lines[i].trim() !== '') {
          const r = splitMarkdownTableRow(lines[i]);
          while (r.length < headers.length) r.push('');
          rows.push(r.slice(0, headers.length));
          i += 1;
        }
        blocks.push({
          type: 'table',
          headers,
          rows,
          startLine,
          endLine: i, // exclusive
        });
        continue;
      }
    }
    textBuf.push(line);
    i += 1;
  }

  flushText();
  return blocks;
}

/**
 * Replaces a parsed table block inside `rawText` with a new Markdown table string
 * (or deletes it when `replacement` is empty).
 */
export function replaceTableBlock(rawText, block, replacement) {
  const lines = String(rawText || '').replace(/\r\n/g, '\n').split('\n');
  const before = lines.slice(0, block.startLine);
  const after = lines.slice(block.endLine);
  const nextLines = replacement ? [...before, ...replacement.split('\n'), ...after] : [...before, ...after];
  // Trim extra blank lines introduced by deletion
  return nextLines.join('\n').replace(/\n{3,}/g, '\n\n').replace(/^\n+|\n+$/g, '');
}

export function noteHasTable(rawText) {
  return Boolean(rawText && rawText.includes('|') && rawText.includes('---') && parseNoteBlocks(rawText).some((b) => b.type === 'table'));
}

/**
 * Safely renders a note containing plain/rich text and/or inline Markdown tables.
 * If `onTableChange` is provided, tables are directly editable (cell editing, +Row, +Col, Copy TSV, Edit raw, Delete).
 */
export function renderNoteContent(
  container,
  rawText,
  {
    query = '',
    onTagClick = null,
    onWikiClick = null,
    wikiExists = null,
    onTableChange = null,
    onEditRaw = null,
    onCopyTsv = null,
    compact = false,
  } = {}
) {
  container.textContent = '';
  if (!rawText) return;

  const blocks = parseNoteBlocks(rawText);
  if (!blocks.length) return;

  const hasTable = blocks.some((b) => b.type === 'table');
  if (!hasTable) {
    renderRichText(container, rawText, { query, onTagClick, onWikiClick, wikiExists });
    return;
  }

  const richOpts = { query, onTagClick, onWikiClick, wikiExists };

  for (const block of blocks) {
    if (block.type === 'text') {
      const p = document.createElement('div');
      p.className = 'note-text-block';
      renderRichText(p, block.text, richOpts);
      container.appendChild(p);
      continue;
    }

    const wrap = document.createElement('div');
    wrap.className = `inline-table-wrap${compact ? ' is-compact' : ''}`;
    wrap.addEventListener('click', (e) => e.stopPropagation());

    const commitGrid = (nextHeaders, nextRows) => {
      if (!onTableChange) return;
      const md = gridToMarkdownTable([nextHeaders, ...nextRows]);
      onTableChange(replaceTableBlock(rawText, block, md));
    };

    const scroll = document.createElement('div');
    scroll.className = 'inline-table-scroll';
    const table = document.createElement('table');
    table.className = 'inline-table';

    const thead = document.createElement('thead');
    const htr = document.createElement('tr');
    block.headers.forEach((cellText, colIdx) => {
      const th = document.createElement('th');
      th.scope = 'col';
      if (onTableChange && !compact) {
        th.className = 'is-editable';
        th.title = 'Click to edit header';
        renderRichText(th, cellText || '', richOpts);
        th.addEventListener('click', (e) => {
          e.stopPropagation();
          startInlineCellEdit(th, cellText, (nextVal) => {
            if (nextVal === cellText) return;
            const nh = [...block.headers];
            nh[colIdx] = nextVal;
            commitGrid(nh, block.rows);
          });
        });
      } else {
        renderRichText(th, cellText || '', richOpts);
      }
      htr.appendChild(th);
    });
    thead.appendChild(htr);
    table.appendChild(thead);

    const tbody = document.createElement('tbody');
    block.rows.forEach((row, rowIdx) => {
      const tr = document.createElement('tr');
      row.forEach((cellText, colIdx) => {
        const td = document.createElement('td');
        if (onTableChange && !compact) {
          td.className = 'is-editable';
          td.title = 'Click to edit cell';
          renderRichText(td, cellText || '', richOpts);
          td.addEventListener('click', (e) => {
            if (e.target.closest('a, .inline-tag, .inline-mention, .inline-wikilink')) return;
            e.stopPropagation();
            startInlineCellEdit(td, cellText, (nextVal) => {
              if (nextVal === cellText) return;
              const nr = block.rows.map((r) => [...r]);
              nr[rowIdx][colIdx] = nextVal;
              commitGrid(block.headers, nr);
            });
          });
        } else {
          renderRichText(td, cellText || '', richOpts);
        }
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    scroll.appendChild(table);
    wrap.appendChild(scroll);

    if (!compact) {
      const bar = document.createElement('div');
      bar.className = 'inline-table-toolbar';

      const info = document.createElement('span');
      info.className = 'inline-table-meta';
      info.textContent = `${block.rows.length} row${block.rows.length === 1 ? '' : 's'} × ${block.headers.length} col${block.headers.length === 1 ? '' : 's'}`;
      bar.appendChild(info);

      const btns = document.createElement('div');
      btns.className = 'inline-table-actions';

      const mkBtn = (label, title, onClick, extraCls = '') => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `inline-table-btn${extraCls ? ` ${extraCls}` : ''}`;
        b.textContent = label;
        b.title = title;
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          onClick();
        });
        return b;
      };

      if (onTableChange) {
        btns.appendChild(
          mkBtn('+ Row', 'Add a row', () => {
            const nr = [...block.rows.map((r) => [...r]), Array(block.headers.length).fill('')];
            commitGrid(block.headers, nr);
          })
        );
        btns.appendChild(
          mkBtn('+ Col', 'Add a column', () => {
            const nh = [...block.headers, `Column ${block.headers.length + 1}`];
            const nr = block.rows.map((r) => [...r, '']);
            commitGrid(nh, nr);
          })
        );
      }
      if (onCopyTsv) {
        btns.appendChild(
          mkBtn('Copy', 'Copy table (pastes into Excel / Google Sheets)', () => {
            onCopyTsv(gridToTsv([block.headers, ...block.rows]));
          })
        );
      }
      if (onEditRaw) {
        btns.appendChild(mkBtn('Raw', 'Edit raw Markdown note', () => onEditRaw()));
      }
      if (onTableChange) {
        btns.appendChild(
          mkBtn('Delete', 'Delete this table (⌘Z to undo)', () => {
            onTableChange(replaceTableBlock(rawText, block, ''));
          }, 'is-danger')
        );
      }

      bar.appendChild(btns);
      wrap.appendChild(bar);
    }

    container.appendChild(wrap);
  }
}

function startInlineCellEdit(cell, initialValue, onCommit) {
  if (cell.querySelector('.inline-cell-input')) return;
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'inline-cell-input';
  input.value = initialValue || '';
  cell.textContent = '';
  cell.appendChild(input);
  cell.classList.add('is-cell-editing');
  input.focus();
  input.select();

  let done = false;
  const finish = (save) => {
    if (done) return;
    done = true;
    cell.classList.remove('is-cell-editing');
    const nextVal = input.value;
    if (save && nextVal !== initialValue) {
      onCommit(nextVal);
    } else {
      renderRichText(cell, initialValue || '');
    }
  };

  input.addEventListener('blur', () => finish(true));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      finish(true);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      finish(false);
    } else if (e.key === 'Tab') {
      const table = cell.closest('table');
      if (!table) return;
      const noteRoot = cell.closest('.node-note-view') || document;
      const tableIdx = Array.from(noteRoot.querySelectorAll('table.inline-table')).indexOf(table);
      const editables = Array.from(table.querySelectorAll('th.is-editable, td.is-editable'));
      const idx = editables.indexOf(cell);
      const nextIdx = e.shiftKey ? idx - 1 : idx + 1;
      const next = editables[nextIdx];
      if (next) {
        e.preventDefault();
        finish(true);
        requestAnimationFrame(() => {
          if (next.isConnected) {
            next.click();
          } else {
            const tablesNow = noteRoot.querySelectorAll('table.inline-table');
            const targetTable = tablesNow[tableIdx];
            const cellsNow = targetTable?.querySelectorAll('th.is-editable, td.is-editable');
            if (cellsNow?.[nextIdx]) cellsNow[nextIdx].click();
          }
        });
      }
    }
  });
}
