// FlowTree — Safe DOM Inline Rich Text Renderer (Zero innerHTML injection!)
// Supports: https/http URLs, #tags, @mentions, **bold**, *italic*, ~~strike~~, `code`, and search highlighting.

const TOKEN_RE =
  /(`[^`\n]+`|\*\*[^*\n]+\*\*|~~[^~\n]+~~|\*(?!\s)[^*\n]+(?<!\s)\*|https?:\/\/[^\s<>()]+|(?<=^|[\s(])#[a-zA-Z0-9][\w-]*|(?<=^|[\s(])@[a-zA-Z0-9][\w-]*)/g;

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
export function renderRichText(container, rawText, { query = '', onTagClick = null } = {}) {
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

    if (token.startsWith('`') && token.endsWith('`') && token.length >= 2) {
      const el = document.createElement('code');
      el.className = 'inline-code';
      appendHighlightedText(el, token.slice(1, -1), queryLower);
      container.appendChild(el);
    } else if (token.startsWith('**') && token.endsWith('**') && token.length >= 4) {
      const el = document.createElement('strong');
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
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/~~([^~]+)~~/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .trim();
}
