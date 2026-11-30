(function () {
  'use strict';

  const ns = (window.FudeMemo = window.FudeMemo || { plugins: {} });

  const MARKER_COLORS = [
    { id: 'yellow', label: '黄', swatch: '#ffe850' },
    { id: 'pink', label: 'ピンク', swatch: '#ff94c2' },
    { id: 'blue', label: '水色', swatch: '#74ceff' },
    { id: 'lime', label: 'ライム', swatch: '#94eb76' },
    { id: null, label: '消す', erase: true }
  ];

  ns.plugins.marker = {
    name: 'marker',

    init(kernel) {
      const stageWrap = document.getElementById('stage-wrap');
      const penPalette = document.getElementById('pen-palette');
      const markerPalette = document.getElementById('marker-palette');
      const markerColorsEl = document.getElementById('marker-colors');
      const toggleBtn = document.getElementById('btn-toggle-marker');
      if (!stageWrap || !markerColorsEl) return;

      let isSwiping = false;
      let swipePointerId = null;
      let sessionMarker = 'yellow';
      const touchedIds = new Set();

      function renderPalette() {
        markerColorsEl.innerHTML = '';
        MARKER_COLORS.forEach((item) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `color-dot${item.erase ? ' is-erase' : ''}`;
          btn.dataset.markerId = item.id === null ? 'erase' : item.id;
          btn.title = item.label;
          btn.setAttribute('aria-label', `マーカー ${item.label}`);
          if (item.erase) {
            btn.textContent = '✕';
          } else {
            btn.style.background = item.swatch;
          }
          btn.addEventListener('click', () => {
            kernel.setMarkerColor(item.id);
          });
          markerColorsEl.appendChild(btn);
        });
      }

      function syncToolUI() {
        const isMarker = kernel.state.tool === 'marker';
        stageWrap.classList.toggle('is-marker-mode', isMarker);
        if (penPalette) penPalette.classList.toggle('is-hidden', isMarker);
        if (markerPalette) markerPalette.classList.toggle('is-hidden', !isMarker);
        if (toggleBtn) toggleBtn.classList.toggle('is-active', isMarker);

        const activeKey = kernel.state.markerColor === null ? 'erase' : kernel.state.markerColor;
        markerColorsEl.querySelectorAll('.color-dot').forEach((btn) => {
          btn.classList.toggle('is-active', btn.dataset.markerId === activeKey);
        });
      }

      function findGlyphAt(clientX, clientY) {
        const hit = document.elementFromPoint(clientX, clientY);
        if (!hit) return null;
        return hit.closest('.glyph-item[data-token-id]');
      }

      function applyToElement(el) {
        if (!el) return;
        const id = el.dataset.tokenId;
        if (!id || touchedIds.has(id)) return;
        touchedIds.add(id);
        kernel.updateToken(id, { marker: sessionMarker });
      }

      if (toggleBtn) {
        toggleBtn.addEventListener('click', () => {
          kernel.setTool(kernel.state.tool === 'marker' ? 'pen' : 'marker');
        });
      }

      // ステージ上のタップ＆なぞりで蛍光マーカーを塗る／消す
      stageWrap.addEventListener('pointerdown', (e) => {
        if (kernel.state.tool !== 'marker') return;
        e.preventDefault();

        isSwiping = true;
        swipePointerId = e.pointerId;
        touchedIds.clear();

        const firstEl = findGlyphAt(e.clientX, e.clientY);
        const selected = kernel.state.markerColor;

        // 同じ色の文字をタップ開始した場合はトグルOFF（消しモード）にする
        sessionMarker = selected;
        if (firstEl && selected !== null) {
          const memo = kernel.getActiveMemo();
          const token = memo && memo.tokens.find((t) => t.id === firstEl.dataset.tokenId);
          if (token && token.marker === selected) {
            sessionMarker = null;
          }
        }

        applyToElement(firstEl);
      });

      stageWrap.addEventListener('pointermove', (e) => {
        if (!isSwiping || e.pointerId !== swipePointerId) return;
        e.preventDefault();
        applyToElement(findGlyphAt(e.clientX, e.clientY));
      });

      function endSwipe(e) {
        if (e.pointerId !== swipePointerId) return;
        isSwiping = false;
        swipePointerId = null;
        touchedIds.clear();
      }

      stageWrap.addEventListener('pointerup', endSwipe);
      stageWrap.addEventListener('pointercancel', endSwipe);

      kernel.on('tool:change', syncToolUI);

      renderPalette();
      syncToolUI();
    }
  };
})();
