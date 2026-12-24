// FlowTree — Clean, Readable Force-Directed Concept Graph (Canvas)
// Zero external dependencies; reads live theme colors from CSS custom properties.
// Features: collision avoidance, pre-settled layout, auto fit-to-view,
// priority-based non-overlapping label culling, frosted label pills, and hover focus.

function readThemePalette() {
  const s = getComputedStyle(document.documentElement);
  const v = (name, fallback) => s.getPropertyValue(name).trim() || fallback;
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  return {
    bg: v('--bg-canvas', isDark ? '#141518' : '#ffffff'),
    text: v('--text-primary', isDark ? '#e6e8ec' : '#1f2328'),
    muted: v('--text-muted', isDark ? '#707784' : '#8a9199'),
    accent: v('--accent', isDark ? '#7ba3ff' : '#3b63d6'),
    tag: v('--text-mention', isDark ? '#d2a8ff' : '#6d28d9'),
    journal: v('--star-color', isDark ? '#f0b14b' : '#d98218'),
    note: isDark ? '#959ca8' : '#596068',
    edgeWiki: isDark ? 'rgba(123, 163, 255, 0.32)' : 'rgba(59, 99, 214, 0.28)',
    edgeTag: isDark ? 'rgba(210, 168, 255, 0.26)' : 'rgba(109, 40, 217, 0.2)',
    edgeTree: isDark ? 'rgba(148, 163, 184, 0.32)' : 'rgba(100, 116, 139, 0.28)',
    edgeActive: v('--accent', isDark ? '#7ba3ff' : '#3b63d6'),
    labelBg: isDark ? 'rgba(20, 21, 24, 0.88)' : 'rgba(255, 255, 255, 0.92)',
    labelBorder: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(15, 23, 42, 0.08)',
    ring: v('--bg-elevated', isDark ? '#202329' : '#ffffff'),
    isDark,
  };
}

function nodeRadius(node) {
  const base = node.kind === 'concept' ? 8.5 : node.kind === 'tag' ? 6.5 : node.hasChildren ? 7.5 : 5.5;
  return base + Math.min(Math.sqrt(node.degree || 0) * 2.2, 8.5);
}

function drawArrowHead(ctx, fromX, fromY, toX, toY, targetRadius, color, alpha, scale) {
  const dx = toX - fromX;
  const dy = toY - fromY;
  const dist = Math.sqrt(dx * dx + dy * dy);
  if (dist < targetRadius + 8) return;
  const ux = dx / dist;
  const uy = dy / dist;
  const tipX = toX - ux * (targetRadius + 3);
  const tipY = toY - uy * (targetRadius + 3);
  const len = Math.max(6.5, 8 / Math.max(scale, 0.55));
  const spread = len * 0.58;

  ctx.save();
  ctx.setLineDash([]);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(tipX, tipY);
  ctx.lineTo(tipX - ux * len - uy * spread, tipY - uy * len + ux * spread);
  ctx.lineTo(tipX - ux * len + uy * spread, tipY - uy * len - ux * spread);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function truncateLabel(text, max = 20) {
  if (!text) return '';
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function rectsOverlap(a, b) {
  return !(a.x2 < b.x1 || a.x1 > b.x2 || a.y2 < b.y1 || a.y1 > b.y2);
}

export class ConceptGraph {
  constructor(canvas, { onSelectNode, onHoverChange } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onSelectNode = onSelectNode || (() => {});
    this.onHoverChange = onHoverChange || (() => {});

    this.nodes = [];
    this.nodeById = new Map();
    this.edges = [];
    this.neighbors = new Map();

    this.width = 960;
    this.height = 600;
    this.dpr = window.devicePixelRatio || 1;
    this.panX = 0;
    this.panY = 0;
    this.scale = 1;
    this.spread = 1.25; // Spacing multiplier (0.7 - 2.0)
    this.searchQuery = '';
    this.currentZoomNodeId = null;

    this.hoveredNode = null;
    this.dragNode = null;
    this.isPanning = false;
    this.pointerMoved = false;
    this.lastPointer = { x: 0, y: 0 };

    this.alpha = 0;
    this.rafId = null;
    this.destroyed = false;
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.palette = readThemePalette();

    this.bindEvents();
  }

  resize({ refit = false } = {}) {
    const rect = this.canvas.parentElement?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;
    this.width = rect.width;
    this.height = rect.height;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
    if (refit && this.nodes.length > 0) {
      this.fitToView();
    }
    this.draw();
  }

  setSpread(value) {
    const next = Math.max(0.7, Math.min(2.2, Number(value) || 1.25));
    if (Math.abs(next - this.spread) < 0.01) return;
    this.spread = next;
    // Settle gently so spacing changes immediately feel calm and legible
    for (let i = 0; i < 90; i += 1) {
      this.tick(Math.max(0.08, 0.7 * Math.pow(0.975, i)));
    }
    this.fitToView();
    this.alpha = 0;
    this.draw();
  }

  setData(data, { currentZoomNodeId = null } = {}) {
    this.palette = readThemePalette();
    this.currentZoomNodeId = currentZoomNodeId;

    // Preserve previous positions where possible for smooth filter toggling
    const prevPos = new Map();
    for (const n of this.nodes) {
      prevPos.set(n.id, { x: n.x, y: n.y });
    }

    const count = data.nodes.length;
    const initialRadius = Math.max(180, Math.min(520, Math.sqrt(count + 1) * 95)) * this.spread;
    // Golden-angle spiral seed reduces initial crossings dramatically vs a single ring
    const golden = Math.PI * (3 - Math.sqrt(5));
    this.nodes = data.nodes.map((n, idx) => {
      const existing = prevPos.get(n.id);
      const frac = Math.sqrt((idx + 0.5) / Math.max(count, 1));
      const angle = idx * golden;
      return {
        ...n,
        x: existing ? existing.x : Math.cos(angle) * initialRadius * frac,
        y: existing ? existing.y : Math.sin(angle) * initialRadius * frac,
        vx: 0,
        vy: 0,
        fx: null,
        fy: null,
      };
    });

    this.nodeById = new Map(this.nodes.map((n) => [n.id, n]));
    this.edges = data.edges
      .map((e) => ({
        ...e,
        sourceNode: this.nodeById.get(e.source),
        targetNode: this.nodeById.get(e.target),
      }))
      .filter((e) => e.sourceNode && e.targetNode);

    this.neighbors = new Map();
    for (const n of this.nodes) this.neighbors.set(n.id, new Set());
    for (const e of this.edges) {
      this.neighbors.get(e.sourceNode.id).add(e.targetNode.id);
      this.neighbors.get(e.targetNode.id).add(e.sourceNode.id);
    }

    this.hoveredNode = null;
    this.resize();

    // Pre-settle silently so the graph opens calm, separated, and readable immediately
    const settleSteps = count > 80 ? 150 : 200;
    for (let i = 0; i < settleSteps; i += 1) {
      const a = Math.max(0.03, 0.9 * Math.pow(0.978, i));
      this.tick(a);
    }
    this.alpha = 0;
    this.fitToView();
    this.draw();
  }

  fitToView() {
    if (!this.nodes.length || this.width <= 0 || this.height <= 0) {
      this.panX = 0;
      this.panY = 0;
      this.scale = 1;
      return;
    }

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const n of this.nodes) {
      const r = nodeRadius(n);
      if (n.x - r < minX) minX = n.x - r;
      if (n.x + r > maxX) maxX = n.x + r;
      if (n.y - r < minY) minY = n.y - r;
      if (n.y + r > maxY) maxY = n.y + r;
    }

    // Reserve margin for pill labels around outer nodes
    const padX = 96;
    const padY = 64;
    const spanX = Math.max(120, maxX - minX + padX * 2);
    const spanY = Math.max(120, maxY - minY + padY * 2);
    const fitScale = Math.min(this.width / spanX, this.height / spanY);
    this.scale = Math.max(0.32, Math.min(1.12, fitScale));

    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    this.panX = -cx * this.scale;
    this.panY = -cy * this.scale;
  }

  setSearch(query) {
    this.searchQuery = (query || '').trim().toLowerCase();
    this.draw();
  }

  resetView() {
    this.fitToView();
    this.draw();
  }

  zoomBy(factor) {
    this.zoomAt(this.width / 2, this.height / 2, factor);
  }

  zoomAt(sx, sy, factor) {
    const before = this.screenToWorld(sx, sy);
    this.scale = Math.max(0.25, Math.min(3.5, this.scale * factor));
    this.panX = sx - this.width / 2 - before.x * this.scale;
    this.panY = sy - this.height / 2 - before.y * this.scale;
    this.draw();
  }

  startLoop() {
    if (this.rafId || this.destroyed) return;
    const step = () => {
      if (this.destroyed) {
        this.rafId = null;
        return;
      }
      if (this.alpha > 0.015 || this.dragNode) {
        this.tick(Math.max(this.alpha, 0.07));
        this.alpha *= 0.955;
        this.draw();
        this.rafId = requestAnimationFrame(step);
      } else {
        this.alpha = 0;
        this.draw();
        this.rafId = null;
      }
    };
    this.rafId = requestAnimationFrame(step);
  }

  stop() {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  tick(alpha) {
    const nodes = this.nodes;
    const n = nodes.length;
    if (n === 0) return;

    const s = this.spread;
    const repulsion = (n > 60 ? 6800 : 9500) * s * s;
    const springLen = (n > 60 ? 128 : 155) * s;
    const minGapBase = 56 * s; // Minimum center-to-center breathing room for labels

    // 1. Pairwise repulsion + explicit collision separation
    for (let i = 0; i < n; i += 1) {
      const a = nodes[i];
      const ra = nodeRadius(a);
      for (let j = i + 1; j < n; j += 1) {
        const b = nodes[j];
        const rb = nodeRadius(b);
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let distSq = dx * dx + dy * dy;
        if (distSq < 1) {
          dx = Math.cos(i * 1.7 + j * 2.3) * 2;
          dy = Math.sin(i * 1.7 + j * 2.3) * 2;
          distSq = dx * dx + dy * dy;
        }
        const dist = Math.sqrt(distSq);
        const ux = dx / dist;
        const uy = dy / dist;

        // Soft inverse-square repulsion
        const force = (repulsion / distSq) * alpha * 0.42;
        const fx = ux * force;
        const fy = uy * force;
        a.vx -= fx;
        a.vy -= fy;
        b.vx += fx;
        b.vy += fy;

        // Strong collision push so nodes & their label zones never pile up
        const minDist = ra + rb + minGapBase;
        if (dist < minDist) {
          const push = (minDist - dist) * 0.28;
          if (a.fx === null) {
            a.x -= ux * push * 0.5;
            a.y -= uy * push * 0.5;
          }
          if (b.fx === null) {
            b.x += ux * push * 0.5;
            b.y += uy * push * 0.5;
          }
        }
      }
    }

    // 2. Edge springs
    for (const e of this.edges) {
      const a = e.sourceNode;
      const b = e.targetNode;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      const targetLen = e.kind === 'tag' ? springLen * 0.94 : springLen;
      const pull = (dist - targetLen) * 0.042 * alpha;
      const fx = (dx / dist) * pull;
      const fy = (dy / dist) * pull;
      a.vx += fx;
      a.vy += fy;
      b.vx -= fx;
      b.vy -= fy;
    }

    // 3. Gentle centering gravity + damping + velocity clamp
    for (const node of nodes) {
      if (node.fx !== null && node.fy !== null) {
        node.x = node.fx;
        node.y = node.fy;
        node.vx = 0;
        node.vy = 0;
        continue;
      }
      const isIsolated = (node.degree || 0) === 0;
      const grav = isIsolated ? 0.022 : 0.009;
      node.vx += -node.x * grav * alpha;
      node.vy += -node.y * grav * alpha;
      node.vx *= 0.8;
      node.vy *= 0.8;
      node.vx = Math.max(-28, Math.min(28, node.vx));
      node.vy = Math.max(-28, Math.min(28, node.vy));
      node.x += node.vx;
      node.y += node.vy;
    }
  }

  screenToWorld(sx, sy) {
    return {
      x: (sx - this.width / 2 - this.panX) / this.scale,
      y: (sy - this.height / 2 - this.panY) / this.scale,
    };
  }

  worldToScreen(wx, wy) {
    return {
      x: wx * this.scale + this.width / 2 + this.panX,
      y: wy * this.scale + this.height / 2 + this.panY,
    };
  }

  findNodeAt(sx, sy) {
    const { x, y } = this.screenToWorld(sx, sy);
    for (let i = this.nodes.length - 1; i >= 0; i -= 1) {
      const n = this.nodes[i];
      const r = nodeRadius(n) + Math.max(6, 9 / this.scale);
      const dx = n.x - x;
      const dy = n.y - y;
      if (dx * dx + dy * dy <= r * r) return n;
    }
    return null;
  }

  draw() {
    const ctx = this.ctx;
    const p = this.palette;
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);

    const hovered = this.hoveredNode;
    const q = this.searchQuery;
    const hoverSet = hovered ? this.neighbors.get(hovered.id) : null;

    const isNodeHighlighted = (node) => {
      if (q) {
        return node.title.toLowerCase().includes(q);
      }
      if (hovered) {
        return node.id === hovered.id || (hoverSet && hoverSet.has(node.id));
      }
      return true;
    };

    // --- 1. Draw edges in world space ---
    ctx.save();
    ctx.translate(this.width / 2 + this.panX, this.height / 2 + this.panY);
    ctx.scale(this.scale, this.scale);

    for (const e of this.edges) {
      const a = e.sourceNode;
      const b = e.targetNode;
      const isHoverEdge = hovered && (a.id === hovered.id || b.id === hovered.id);
      const isSearchEdge = q && isNodeHighlighted(a) && isNodeHighlighted(b);
      const isDimmed = (hovered && !isHoverEdge) || (q && !isSearchEdge);

      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      if (e.kind === 'tree') {
        ctx.setLineDash([4, 4]);
      } else {
        ctx.setLineDash([]);
      }
      let strokeColor = e.kind === 'tag' ? p.edgeTag : e.kind === 'tree' ? p.edgeTree : p.edgeWiki;
      let strokeAlpha = isDimmed ? 0.08 : 1;
      if (isHoverEdge) {
        strokeColor = e.kind === 'tag' ? p.tag : e.kind === 'tree' ? p.note : p.edgeActive;
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = 2.0 / Math.max(this.scale, 0.55);
        strokeAlpha = 0.92;
      } else if (isSearchEdge) {
        strokeColor = p.edgeActive;
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = 1.6 / Math.max(this.scale, 0.55);
        strokeAlpha = 0.75;
      } else {
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = e.kind === 'tree' ? 1.25 / Math.max(this.scale, 0.55) : 1.15 / Math.max(this.scale, 0.55);
      }
      ctx.globalAlpha = strokeAlpha;
      ctx.stroke();

      // Directional arrowhead on hierarchy links (parent -> child)
      if (e.kind === 'tree') {
        const rb = nodeRadius(b);
        const arrowColor = isHoverEdge
          ? strokeColor
          : p.isDark
            ? 'rgba(148, 163, 184, 0.65)'
            : 'rgba(71, 85, 105, 0.58)';
        drawArrowHead(ctx, a.x, a.y, b.x, b.y, rb, arrowColor, isDimmed ? 0.08 : isHoverEdge ? 0.95 : 0.85, this.scale);
      }
    }
    ctx.setLineDash([]);

    // --- 2. Draw nodes in world space ---
    ctx.globalAlpha = 1;
    for (const n of this.nodes) {
      const r = nodeRadius(n);
      const hi = isNodeHighlighted(n);
      const isCurrent = this.currentZoomNodeId && n.nodeId === this.currentZoomNodeId;
      const isHovered = hovered && n.id === hovered.id;

      ctx.globalAlpha = hi ? 1 : 0.12;

      // Soft outer halo for currently zoomed or hovered node
      if (isHovered || isCurrent) {
        ctx.beginPath();
        ctx.arc(n.x, n.y, r + 6, 0, Math.PI * 2);
        ctx.fillStyle = p.isDark ? 'rgba(123, 163, 255, 0.24)' : 'rgba(59, 99, 214, 0.16)';
        ctx.fill();
      } else if (n.hasChildren && !n.missing && n.kind !== 'tag') {
        // FlowTree-style subtle outer ring distinguishing parent containers from leaf bullets
        ctx.beginPath();
        ctx.arc(n.x, n.y, r + 3.2, 0, Math.PI * 2);
        ctx.strokeStyle = p.isDark ? 'rgba(226, 232, 240, 0.28)' : 'rgba(71, 85, 105, 0.24)';
        ctx.lineWidth = 1.25 / Math.max(this.scale, 0.6);
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.arc(n.x, n.y, r, 0, Math.PI * 2);

      if (n.missing) {
        ctx.fillStyle = p.ring;
        ctx.fill();
        ctx.setLineDash([3, 2.5]);
        ctx.strokeStyle = p.accent;
        ctx.lineWidth = 1.8;
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        ctx.fillStyle =
          n.kind === 'concept'
            ? p.accent
            : n.kind === 'tag'
              ? p.tag
              : n.kind === 'journal'
                ? p.journal
                : p.note;
        ctx.fill();
        ctx.strokeStyle = p.ring;
        ctx.lineWidth = 1.8;
        ctx.stroke();
      }
    }
    ctx.restore();

    // --- 3. Draw crisp, NON-OVERLAPPING pill labels in screen space ---
    const fontSize = 11.5;
    ctx.font = `500 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Priority order: hovered -> neighbor -> search match -> current zoomed -> concept -> hub degree
    const sorted = [...this.nodes].sort((a, b) => {
      const score = (node) => {
        if (hovered && node.id === hovered.id) return 100000;
        if (hovered && hoverSet?.has(node.id)) return 50000 + (node.degree || 0);
        if (q && isNodeHighlighted(node)) return 30000 + (node.degree || 0);
        if (this.currentZoomNodeId && node.nodeId === this.currentZoomNodeId) return 20000;
        const kindBonus = node.kind === 'concept' ? 40 : node.kind === 'tag' ? 25 : 0;
        return (node.degree || 0) * 15 + kindBonus;
      };
      return score(b) - score(a);
    });

    const placed = [];
    // Reserve circle bounding boxes of highlighted nodes so labels don't cover OTHER dots
    for (const n of this.nodes) {
      if (!isNodeHighlighted(n)) continue;
      const sp = this.worldToScreen(n.x, n.y);
      const sr = nodeRadius(n) * this.scale + 2;
      placed.push({ ownerId: n.id, x1: sp.x - sr, y1: sp.y - sr, x2: sp.x + sr, y2: sp.y + sr });
    }

    const padH = 7;
    const pillH = 20;
    const gapBelow = 6;
    const boxMargin = 4;

    for (const n of sorted) {
      const hi = isNodeHighlighted(n);
      const isHovered = hovered && n.id === hovered.id;
      const isNeighbor = hovered && hoverSet?.has(n.id);
      const isSearchHit = q && hi;
      const isCurrent = this.currentZoomNodeId && n.nodeId === this.currentZoomNodeId;

      // When hovering or searching, skip unrelated dimmed labels for total clarity
      if ((hovered || q) && !hi) continue;

      const sp = this.worldToScreen(n.x, n.y);
      // Skip labels far off-screen
      if (sp.x < -80 || sp.x > this.width + 80 || sp.y < -40 || sp.y > this.height + 40) continue;

      const fullLabel = isHovered || isSearchHit;
      const label = fullLabel ? n.title : truncateLabel(n.title, this.scale >= 1.1 ? 26 : 19);
      if (!label) continue;

      const labelFont = `${isHovered || isCurrent ? 600 : 500} ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
      ctx.font = labelFont;
      const textW = ctx.measureText(label).width;
      const pillW = textW + padH * 2;
      const sr = nodeRadius(n) * this.scale;
      const cy = sp.y + sr + gapBelow + pillH / 2;

      const rect = {
        ownerId: n.id,
        x1: sp.x - pillW / 2 - boxMargin,
        y1: cy - pillH / 2 - boxMargin,
        x2: sp.x + pillW / 2 + boxMargin,
        y2: cy + pillH / 2 + boxMargin,
      };

      // Never collide with own dot; always cull collisions with other dots/labels
      if (!isHovered && placed.some((r) => r.ownerId !== n.id && rectsOverlap(rect, r))) {
        continue;
      }
      placed.push(rect);

      ctx.globalAlpha = isHovered || isNeighbor || isSearchHit || isCurrent ? 1 : 0.96;
      drawRoundedRect(ctx, sp.x - pillW / 2, cy - pillH / 2, pillW, pillH, 6);
      ctx.fillStyle = p.labelBg;
      ctx.fill();
      ctx.lineWidth = isHovered ? 1.25 : 0.85;
      ctx.strokeStyle = isHovered ? p.edgeActive : p.labelBorder;
      ctx.stroke();

      ctx.fillStyle = p.text;
      ctx.fillText(label, sp.x, cy + 0.5);
    }

    ctx.restore();
  }

  bindEvents() {
    const getPos = (e) => {
      const rect = this.canvas.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };

    this._onPointerDown = (e) => {
      const pos = getPos(e);
      this.lastPointer = pos;
      this.pointerMoved = false;
      const hit = this.findNodeAt(pos.x, pos.y);
      if (hit) {
        this.dragNode = hit;
        const w = this.screenToWorld(pos.x, pos.y);
        hit.fx = w.x;
        hit.fy = w.y;
        this.canvas.style.cursor = 'grabbing';
        if (!this.reducedMotion) {
          this.alpha = Math.max(this.alpha, 0.25);
          this.startLoop();
        }
      } else {
        this.isPanning = true;
        this.canvas.style.cursor = 'grabbing';
      }
      this.canvas.setPointerCapture?.(e.pointerId);
    };

    this._onPointerMove = (e) => {
      const pos = getPos(e);
      const dx = pos.x - this.lastPointer.x;
      const dy = pos.y - this.lastPointer.y;
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) this.pointerMoved = true;

      if (this.dragNode) {
        const w = this.screenToWorld(pos.x, pos.y);
        this.dragNode.fx = w.x;
        this.dragNode.fy = w.y;
        if (this.reducedMotion) this.draw();
      } else if (this.isPanning) {
        this.panX += dx;
        this.panY += dy;
        this.draw();
      } else {
        const hit = this.findNodeAt(pos.x, pos.y);
        if (hit !== this.hoveredNode) {
          this.hoveredNode = hit;
          this.canvas.style.cursor = hit ? 'pointer' : 'grab';
          this.onHoverChange(hit);
          this.draw();
        }
      }
      this.lastPointer = pos;
    };

    this._onPointerUp = () => {
      if (this.dragNode) {
        const clicked = !this.pointerMoved ? this.dragNode : null;
        this.dragNode.fx = null;
        this.dragNode.fy = null;
        this.dragNode = null;
        this.canvas.style.cursor = this.hoveredNode ? 'pointer' : 'grab';
        if (clicked) {
          this.onSelectNode(clicked);
        }
      } else if (this.isPanning) {
        this.isPanning = false;
        this.canvas.style.cursor = 'grab';
      }
    };

    this._onWheel = (e) => {
      e.preventDefault();
      const pos = getPos(e);
      const factor = e.deltaY < 0 ? 1.14 : 0.88;
      this.zoomAt(pos.x, pos.y, factor);
    };

    this._onPointerLeave = () => {
      if (this.hoveredNode) {
        this.hoveredNode = null;
        this.onHoverChange(null);
        this.draw();
      }
    };

    this.canvas.style.cursor = 'grab';
    this.canvas.addEventListener('pointerdown', this._onPointerDown);
    this.canvas.addEventListener('pointermove', this._onPointerMove);
    this.canvas.addEventListener('pointerup', this._onPointerUp);
    this.canvas.addEventListener('pointerleave', this._onPointerLeave);
    this.canvas.addEventListener('wheel', this._onWheel, { passive: false });
  }

  destroy() {
    this.destroyed = true;
    this.stop();
    this.canvas.removeEventListener('pointerdown', this._onPointerDown);
    this.canvas.removeEventListener('pointermove', this._onPointerMove);
    this.canvas.removeEventListener('pointerup', this._onPointerUp);
    this.canvas.removeEventListener('pointerleave', this._onPointerLeave);
    this.canvas.removeEventListener('wheel', this._onWheel);
  }
}
