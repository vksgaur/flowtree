// FlowTree — Lightweight Interactive Force-Directed Concept Graph (Canvas)
// Zero external dependencies; reads live theme colors from CSS custom properties.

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
    note: isDark ? '#959ca8' : '#4d545d',
    edgeWiki: isDark ? 'rgba(123, 163, 255, 0.34)' : 'rgba(59, 99, 214, 0.28)',
    edgeTag: isDark ? 'rgba(210, 168, 255, 0.26)' : 'rgba(109, 40, 217, 0.22)',
    edgeActive: v('--accent', isDark ? '#7ba3ff' : '#3b63d6'),
    labelBg: isDark ? 'rgba(20, 21, 24, 0.85)' : 'rgba(255, 255, 255, 0.88)',
    ring: v('--bg-elevated', isDark ? '#202329' : '#ffffff'),
    isDark,
  };
}

function nodeRadius(node) {
  const base = node.kind === 'concept' ? 9 : node.kind === 'tag' ? 7 : 6.5;
  return base + Math.min(Math.sqrt(node.degree || 0) * 2.6, 10);
}

function truncateLabel(text, max = 26) {
  if (!text) return '';
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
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

    this.width = 800;
    this.height = 500;
    this.dpr = window.devicePixelRatio || 1;
    this.panX = 0;
    this.panY = 0;
    this.scale = 1;
    this.searchQuery = '';
    this.currentZoomNodeId = null;

    this.hoveredNode = null;
    this.dragNode = null;
    this.isPanning = false;
    this.pointerMoved = false;
    this.lastPointer = { x: 0, y: 0 };

    this.alpha = 1;
    this.rafId = null;
    this.destroyed = false;
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.palette = readThemePalette();

    this.bindEvents();
  }

  resize() {
    const rect = this.canvas.parentElement?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;
    this.width = rect.width;
    this.height = rect.height;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
    this.draw();
  }

  setData(data, { currentZoomNodeId = null } = {}) {
    this.palette = readThemePalette();
    this.currentZoomNodeId = currentZoomNodeId;

    // Preserve previous positions where possible for smooth toggling
    const prevPos = new Map();
    for (const n of this.nodes) {
      prevPos.set(n.id, { x: n.x, y: n.y });
    }

    const count = data.nodes.length;
    const spread = Math.max(90, Math.min(260, Math.sqrt(count + 1) * 48));
    this.nodes = data.nodes.map((n, idx) => {
      const existing = prevPos.get(n.id);
      const angle = (idx / Math.max(count, 1)) * Math.PI * 2;
      const r = spread * (0.45 + 0.55 * ((idx % 5) / 4));
      return {
        ...n,
        x: existing ? existing.x : Math.cos(angle) * r,
        y: existing ? existing.y : Math.sin(angle) * r,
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
    this.alpha = 1;
    this.resize();

    if (this.reducedMotion) {
      for (let i = 0; i < 160; i += 1) this.tick(0.6);
      this.alpha = 0;
      this.draw();
    } else {
      this.startLoop();
    }
  }

  setSearch(query) {
    this.searchQuery = (query || '').trim().toLowerCase();
    this.draw();
  }

  resetView() {
    this.panX = 0;
    this.panY = 0;
    this.scale = 1;
    this.draw();
  }

  zoomBy(factor) {
    this.scale = Math.max(0.28, Math.min(3.5, this.scale * factor));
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
        this.tick(Math.max(this.alpha, 0.08));
        this.alpha *= 0.965;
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

    const repulsion = n > 60 ? 2200 : 3200;
    const springLen = n > 60 ? 88 : 108;

    // 1. Pairwise repulsion
    for (let i = 0; i < n; i += 1) {
      const a = nodes[i];
      for (let j = i + 1; j < n; j += 1) {
        const b = nodes[j];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let distSq = dx * dx + dy * dy;
        if (distSq < 1) {
          dx = (Math.random() - 0.5) * 2;
          dy = (Math.random() - 0.5) * 2;
          distSq = 4;
        }
        const dist = Math.sqrt(distSq);
        const force = (repulsion / distSq) * alpha * 0.4;
        const fx = (dx / dist) * force;
        const fy = (dy / dist) * force;
        a.vx -= fx;
        a.vy -= fy;
        b.vx += fx;
        b.vy += fy;
      }
    }

    // 2. Edge springs
    for (const e of this.edges) {
      const a = e.sourceNode;
      const b = e.targetNode;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      const targetLen = e.kind === 'tag' ? springLen * 0.9 : springLen;
      const pull = ((dist - targetLen) * 0.045) * alpha;
      const fx = (dx / dist) * pull;
      const fy = (dy / dist) * pull;
      a.vx += fx;
      a.vy += fy;
      b.vx -= fx;
      b.vy -= fy;
    }

    // 3. Gentle gravity toward center + damping + position update
    for (const node of nodes) {
      if (node.fx !== null && node.fy !== null) {
        node.x = node.fx;
        node.y = node.fy;
        node.vx = 0;
        node.vy = 0;
        continue;
      }
      node.vx += -node.x * 0.012 * alpha;
      node.vy += -node.y * 0.012 * alpha;
      node.vx *= 0.82;
      node.vy *= 0.82;
      // Clamp extreme velocity
      node.vx = Math.max(-24, Math.min(24, node.vx));
      node.vy = Math.max(-24, Math.min(24, node.vy));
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

  findNodeAt(sx, sy) {
    const { x, y } = this.screenToWorld(sx, sy);
    for (let i = this.nodes.length - 1; i >= 0; i -= 1) {
      const n = this.nodes[i];
      const r = nodeRadius(n) + 6 / this.scale;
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

    ctx.translate(this.width / 2 + this.panX, this.height / 2 + this.panY);
    ctx.scale(this.scale, this.scale);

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

    // Draw edges
    for (const e of this.edges) {
      const a = e.sourceNode;
      const b = e.targetNode;
      const isHoverEdge = hovered && (a.id === hovered.id || b.id === hovered.id);
      const isDimmed = (hovered && !isHoverEdge) || (q && !(isNodeHighlighted(a) && isNodeHighlighted(b)));

      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      if (isHoverEdge) {
        ctx.strokeStyle = e.kind === 'tag' ? p.tag : p.edgeActive;
        ctx.lineWidth = 1.9 / Math.max(this.scale, 0.7);
        ctx.globalAlpha = 0.92;
      } else {
        ctx.strokeStyle = e.kind === 'tag' ? p.edgeTag : p.edgeWiki;
        ctx.lineWidth = 1.15 / Math.max(this.scale, 0.7);
        ctx.globalAlpha = isDimmed ? 0.16 : 1;
      }
      ctx.stroke();
    }

    // Draw nodes
    ctx.globalAlpha = 1;
    const fontSize = Math.max(10.5, Math.min(13, 12 / Math.pow(this.scale, 0.25)));
    ctx.font = `500 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';

    for (const n of this.nodes) {
      const r = nodeRadius(n);
      const hi = isNodeHighlighted(n);
      const isCurrent = this.currentZoomNodeId && n.nodeId === this.currentZoomNodeId;
      const isHovered = hovered && n.id === hovered.id;

      ctx.globalAlpha = hi ? 1 : 0.18;

      // Halo for hovered or currently zoomed node
      if (isHovered || isCurrent) {
        ctx.beginPath();
        ctx.arc(n.x, n.y, r + 5, 0, Math.PI * 2);
        ctx.fillStyle = p.isDark ? 'rgba(123, 163, 255, 0.24)' : 'rgba(59, 99, 214, 0.18)';
        ctx.fill();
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
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }

      // Label
      const showLabel = this.nodes.length <= 45 || hi || isHovered || isCurrent || n.degree >= 2 || this.scale >= 1.15;
      if (showLabel) {
        const label = isHovered ? n.title : truncateLabel(n.title, 26);
        const ly = n.y + r + 5;
        ctx.fillStyle = p.text;
        ctx.globalAlpha = hi ? (isHovered ? 1 : 0.88) : 0.14;
        ctx.fillText(label, n.x, ly);
      }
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
          this.alpha = Math.max(this.alpha, 0.35);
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
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      this.zoomBy(factor);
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
