(function () {
  'use strict';

  const ns = (window.FudeMemo = window.FudeMemo || { plugins: {} });

  const SVG_NS = 'http://www.w3.org/2000/svg';

  function formatDate(ts) {
    if (!ts) return '';
    const d = new Date(ts);
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function buildStrokePath(points) {
    if (!points || !points.length) return '';
    if (points.length === 1) {
      const [x, y] = points[0];
      return `M ${x} ${y} L ${x + 0.1} ${y + 0.1}`;
    }
    let d = `M ${points[0][0]} ${points[0][1]}`;
    for (let i = 1; i < points.length; i++) {
      d += ` L ${points[i][0]} ${points[i][1]}`;
    }
    return d;
  }

  function createThumbGlyph(token, inkDefault) {
    if (token.type === 'newline') {
      const br = document.createElement('div');
      br.style.flexBasis = '100%';
      br.style.height = '0';
      return br;
    }
    if (token.type === 'space') {
      const sp = document.createElement('span');
      sp.style.width = '9px';
      sp.style.height = '18px';
      return sp;
    }

    const ratio = (token.metrics && token.metrics.widthRatio) || 0.9;
    const vbW = (token.metrics && token.metrics.viewBoxWidth) || Math.round(ratio * 100);
    const wrap = document.createElement('span');
    wrap.style.display = 'inline-flex';
    wrap.style.height = '18px';
    wrap.style.width = `${Math.max(6, Math.round(18 * ratio))}px`;
    wrap.style.borderRadius = '2px';

    if (token.marker) {
      wrap.className = `glyph-item mark-${token.marker}`;
    }

    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${vbW} 100`);
    svg.style.width = '100%';
    svg.style.height = '100%';
    svg.style.overflow = 'visible';

    const strokeColor = token.color && token.color !== 'auto' ? token.color : inkDefault;
    const strokeWidth = Math.max(1.2, (token.width || 2.6) * 0.55);

    (token.strokes || []).forEach((pts) => {
      const path = document.createElementNS(SVG_NS, 'path');
      path.setAttribute('d', buildStrokePath(pts));
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', strokeColor);
      path.setAttribute('stroke-width', String(strokeWidth));
      path.setAttribute('stroke-linecap', 'round');
      path.setAttribute('stroke-linejoin', 'round');
      path.setAttribute('vector-effect', 'non-scaling-stroke');
      svg.appendChild(path);
    });

    wrap.appendChild(svg);
    return wrap;
  }

  ns.plugins.home = {
    name: 'home',

    init(kernel) {
      const gridEl = document.getElementById('stationery-grid');
      const listEl = document.getElementById('memo-list');
      const countEl = document.getElementById('memo-count');

      function renderStationeries() {
        if (!gridEl) return;
        gridEl.innerHTML = '';

        kernel.stationeries.forEach((st) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'stationery-card';
          btn.addEventListener('click', () => kernel.createMemo(st.id));

          const preview = document.createElement('div');
          preview.className = `stationery-preview ${st.className}`;

          const name = document.createElement('div');
          name.className = 'stationery-name';
          name.textContent = st.name;

          btn.appendChild(preview);
          btn.appendChild(name);
          gridEl.appendChild(btn);
        });
      }

      function renderMemos(memos) {
        if (!listEl) return;
        const sorted = memos.slice().sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));

        if (countEl) {
          countEl.textContent = `${sorted.length}件`;
        }

        listEl.innerHTML = '';
        if (!sorted.length) {
          const empty = document.createElement('div');
          empty.className = 'memo-empty';
          empty.textContent = '上の便箋をタップして、最初のメモを書いてみよう';
          listEl.appendChild(empty);
          return;
        }

        sorted.forEach((memo) => {
          const st = kernel.getStationery(memo.stationeryId);
          const card = document.createElement('div');
          card.className = 'memo-card';
          card.addEventListener('click', () => kernel.openMemo(memo.id));

          const thumb = document.createElement('div');
          thumb.className = `memo-thumb ${st.className}`;

          const tokens = memo.tokens || [];
          if (!tokens.length) {
            const blank = document.createElement('span');
            blank.textContent = '（白紙）';
            blank.style.fontSize = '11px';
            blank.style.opacity = '0.45';
            thumb.appendChild(blank);
          } else {
            tokens.slice(0, 28).forEach((t) => {
              thumb.appendChild(createThumbGlyph(t, st.inkDefault));
            });
          }

          const foot = document.createElement('div');
          foot.className = 'memo-card-foot';

          const meta = document.createElement('div');
          meta.className = 'memo-card-meta';

          const title = document.createElement('div');
          title.className = 'memo-card-title';
          title.textContent = memo.title || '無題のメモ';

          const date = document.createElement('div');
          date.className = 'memo-card-date';
          date.textContent = `${st.name} ・ ${formatDate(memo.updatedAt)}`;

          meta.appendChild(title);
          meta.appendChild(date);

          const delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.className = 'memo-del-btn';
          delBtn.setAttribute('aria-label', 'メモを削除');
          delBtn.textContent = '✕';
          delBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            const label = memo.title || '無題のメモ';
            if (confirm(`「${label}」を削除しますか？`)) {
              kernel.deleteMemo(memo.id);
            }
          });

          foot.appendChild(meta);
          foot.appendChild(delBtn);

          card.appendChild(thumb);
          card.appendChild(foot);
          listEl.appendChild(card);
        });
      }

      kernel.on('stationeries:change', renderStationeries);
      kernel.on('memos:change', renderMemos);

      renderStationeries();
      renderMemos(kernel.state.memos);
    }
  };
})();
