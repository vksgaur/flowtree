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
 * Computes a bounded Levenshtein edit distance for typo-tolerant suggestions.
 */
function levenshtein(a, b) {
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > 3) return 99;
  const prev = new Array(n + 1);
  const curr = new Array(n + 1);
  for (let j = 0; j <= n; j += 1) prev[j] = j;
  for (let i = 1; i <= m; i += 1) {
    curr[0] = i;
    let rowMin = curr[0];
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      if (curr[j] < rowMin) rowMin = curr[j];
    }
    if (rowMin > 3) return 99;
    for (let j = 0; j <= n; j += 1) prev[j] = curr[j];
  }
  return prev[n];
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
