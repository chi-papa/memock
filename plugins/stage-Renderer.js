(function () {
  'use strict';

  const ns = (window.FudeMemo = window.FudeMemo || { plugins: {} });

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const MARKER_CLASSES = ['mark-yellow', 'mark-pink', 'mark-blue', 'mark-lime'];

  function buildSmoothPath(points) {
    if (!points || !points.length) return '';
    if (points.length === 1) {
      const [x, y] = points[0];
      return `M ${x} ${y} L ${x + 0.1} ${y + 0.1}`;
    }
    if (points.length === 2) {
      return `M ${points[0][0]} ${points[0][1]} L ${points[1][0]} ${points[1][1]}`;
    }
    let d = `M ${points[0][0]} ${points[0][1]}`;
    for (let i = 1; i < points.length - 1; i++) {
      const mx = ((points[i][0] + points[i + 1][0]) / 2).toFixed(1);
      const my = ((points[i][1] + points[i + 1][1]) / 2).toFixed(1);
      d += ` Q ${points[i][0]} ${points[i][1]} ${mx} ${my}`;
    }
    const last = points[points.length - 1];
    d += ` L ${last[0]} ${last[1]}`;
    return d;
  }

  ns.plugins.stageRenderer = {
    name: 'stageRenderer',

    init(kernel) {
      const stageWrap = document.getElementById('stage-wrap');
      const stageFlow = document.getElementById('stage-flow');
      const placeholder = document.getElementById('stage-placeholder');
      if (!stageWrap || !stageFlow) return;

      const tokenEls = new Map();

      const cursorEl = document.createElement('span');
      cursorEl.className = 'stage-cursor';

      const draftEl = document.createElement('span');
      draftEl.className = 'glyph-item glyph-draft is-hidden';
      const draftSvg = document.createElementNS(SVG_NS, 'svg');
      draftSvg.setAttribute('viewBox', '0 0 100 100');
      draftEl.appendChild(draftSvg);

      // commit-effect.js 等から確定要素の座標を引けるように公開
      ns.getGlyphElement = (tokenId) => tokenEls.get(tokenId) || null;

      function getInkDefault() {
        const memo = kernel.getActiveMemo();
        return kernel.getStationery(memo && memo.stationeryId).inkDefault;
      }

      function applyMarkerClass(el, marker) {
        el.classList.remove(...MARKER_CLASSES);
        if (marker) el.classList.add(`mark-${marker}`);
      }

      function createTokenElement(token) {
        if (token.type === 'newline') {
          const el = document.createElement('span');
          el.className = 'glyph-newline';
          el.dataset.tokenId = token.id;
          return el;
        }
        if (token.type === 'space') {
          const el = document.createElement('span');
          el.className = 'glyph-space';
          el.dataset.tokenId = token.id;
          return el;
        }

        const el = document.createElement('span');
        el.className = 'glyph-item';
        el.dataset.tokenId = token.id;
        el.dataset.colorMode = token.color === 'auto' ? 'auto' : 'fixed';

        const ratio = (token.metrics && token.metrics.widthRatio) || 0.9;
        const vbW = (token.metrics && token.metrics.viewBoxWidth) || Math.round(ratio * 100);
        el.style.width = `calc(var(--glyph-size) * ${ratio})`;
        applyMarkerClass(el, token.marker);

        const svg = document.createElementNS(SVG_NS, 'svg');
        svg.setAttribute('viewBox', `0 0 ${vbW} 100`);

        const strokeColor = token.color && token.color !== 'auto' ? token.color : getInkDefault();
        const strokeWidth = token.width || 2.6;

        (token.strokes || []).forEach((pts) => {
          const path = document.createElementNS(SVG_NS, 'path');
          path.setAttribute('d', buildSmoothPath(pts));
          path.setAttribute('fill', 'none');
          path.setAttribute('stroke', strokeColor);
          path.setAttribute('stroke-width', String(strokeWidth));
          path.setAttribute('stroke-linecap', 'round');
          path.setAttribute('stroke-linejoin', 'round');
          path.setAttribute('vector-effect', 'non-scaling-stroke');
          svg.appendChild(path);
        });

        el.appendChild(svg);
        return el;
      }

      function updatePlaceholder() {
        if (!placeholder) return;
        const memo = kernel.getActiveMemo();
        const hasTokens = memo && memo.tokens.length > 0;
        const hasDraft = !!(kernel.state.draft && kernel.state.draft.strokes && kernel.state.draft.strokes.length);
        placeholder.classList.toggle('is-hidden', hasTokens || hasDraft);
      }

      function placeCursorAndDraft() {
        const memo = kernel.getActiveMemo();
        if (!memo) return;
        const tokens = memo.tokens;
        const cursorIdx = Math.max(0, Math.min(kernel.state.cursor, tokens.length));
        const nextToken = tokens[cursorIdx];
        const refNode = nextToken ? tokenEls.get(nextToken.id) || null : null;

        // 既に正しい位置にある場合はDOMを動かさない（エフェクト中断防止）
        if (draftEl.nextSibling !== cursorEl || cursorEl.nextSibling !== refNode) {
          stageFlow.insertBefore(draftEl, refNode);
          stageFlow.insertBefore(cursorEl, refNode);
        }
      }

      function reconcileTokens(fullReset) {
        const memo = kernel.getActiveMemo();
        if (!memo) return;

        if (fullReset) {
          tokenEls.clear();
          stageFlow.innerHTML = '';
        }

        const validIds = new Set(memo.tokens.map((t) => t.id));

        // 不要になった要素だけ削除
        for (const [id, el] of tokenEls.entries()) {
          if (!validIds.has(id)) {
            el.remove();
            tokenEls.delete(id);
          }
        }

        // トークン順に既存ノードを維持しつつ不足分のみ挿入
        let prevNode = null;
        memo.tokens.forEach((token) => {
          let el = tokenEls.get(token.id);
          if (!el) {
            el = createTokenElement(token);
            tokenEls.set(token.id, el);
            const insertRef = prevNode ? prevNode.nextSibling : stageFlow.firstChild;
            stageFlow.insertBefore(el, insertRef);
          }
          prevNode = el;
        });

        placeCursorAndDraft();
        updatePlaceholder();
      }

      function scrollCursorIntoView() {
        const wrapRect = stageWrap.getBoundingClientRect();
        const curRect = cursorEl.getBoundingClientRect();
        if (curRect.bottom > wrapRect.bottom - 12 || curRect.top < wrapRect.top + 12) {
          stageWrap.scrollTop += curRect.bottom - wrapRect.bottom + 28;
        }
      }

      function renderDraft(draft) {
        if (!draft || !draft.strokes || !draft.strokes.length) {
          draftEl.classList.add('is-hidden');
          draftSvg.innerHTML = '';
          updatePlaceholder();
          return;
        }

        draftEl.classList.remove('is-hidden');
        draftEl.style.width = 'calc(var(--glyph-size) * 0.96)';

        const strokeColor = draft.color && draft.color !== 'auto' ? draft.color : getInkDefault();
        const strokeWidth = draft.width || 2.6;

        draftSvg.innerHTML = '';
        draft.strokes.forEach((pts) => {
          const path = document.createElementNS(SVG_NS, 'path');
          path.setAttribute('d', buildSmoothPath(pts));
          path.setAttribute('fill', 'none');
          path.setAttribute('stroke', strokeColor);
          path.setAttribute('stroke-width', String(strokeWidth));
          path.setAttribute('stroke-linecap', 'round');
          path.setAttribute('stroke-linejoin', 'round');
          path.setAttribute('vector-effect', 'non-scaling-stroke');
          draftSvg.appendChild(path);
        });

        updatePlaceholder();
        scrollCursorIntoView();
      }

      function refreshAutoInkColors() {
        const inkDefault = getInkDefault();
        tokenEls.forEach((el) => {
          if (el.dataset.colorMode !== 'auto') return;
          el.querySelectorAll('path').forEach((p) => p.setAttribute('stroke', inkDefault));
        });
      }

      // ステージ上のタップでカーソル移動（ペンモード時のみ）
      stageWrap.addEventListener('click', (e) => {
        if (kernel.state.tool !== 'pen') return;
        const memo = kernel.getActiveMemo();
        if (!memo) return;

        const target = e.target.closest('[data-token-id]');
        if (!target) {
          kernel.setCursor(memo.tokens.length);
          return;
        }

        const idx = memo.tokens.findIndex((t) => t.id === target.dataset.tokenId);
        if (idx === -1) return;
        const rect = target.getBoundingClientRect();
        const isRightHalf = e.clientX > rect.left + rect.width / 2;
        kernel.setCursor(isRightHalf ? idx + 1 : idx);
      });

      kernel.on('doc:load', () => {
        reconcileTokens(true);
        renderDraft(null);
        stageWrap.scrollTop = stageWrap.scrollHeight;
      });

      kernel.on('doc:change', ({ reason }) => {
        reconcileTokens(reason === 'clear');
        if (reason === 'commit' || reason === 'newline' || reason === 'space') {
          scrollCursorIntoView();
        }
      });

      kernel.on('doc:meta', () => {
        refreshAutoInkColors();
      });

      kernel.on('cursor:change', () => {
        placeCursorAndDraft();
      });

      kernel.on('draft:update', (draft) => {
        renderDraft(draft);
      });

      kernel.on('token:update', ({ token }) => {
        const el = tokenEls.get(token.id);
        if (el) applyMarkerClass(el, token.marker);
      });
    }
  };
})();
