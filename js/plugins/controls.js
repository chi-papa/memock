(function () {
  'use strict';

  const ns = (window.FudeMemo = window.FudeMemo || { plugins: {} });

  const PEN_COLORS = [
    { id: 'auto', label: '標準' },
    { id: '#c53030', label: '赤' },
    { id: '#2563eb', label: '青' },
    { id: '#15803d', label: '緑' },
    { id: '#d97706', label: 'オレンジ' },
    { id: '#7c3aed', label: '紫' }
  ];

  const PEN_WIDTHS = [
    { value: 1.8, dot: 5, label: '細' },
    { value: 2.6, dot: 8, label: '中' },
    { value: 4.0, dot: 12, label: '太' }
  ];

  const MARKER_RGBA = {
    yellow: 'rgba(255, 232, 80, 0.58)',
    pink: 'rgba(255, 148, 194, 0.52)',
    blue: 'rgba(116, 206, 255, 0.52)',
    lime: 'rgba(148, 235, 118, 0.52)'
  };

  function drawStationeryBg(ctx, st, w, h, glyphSize) {
    ctx.fillStyle = st.bgHex || '#fbf8f1';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = st.lineColor || 'rgba(0,0,0,0.12)';
    ctx.fillStyle = st.lineColor || 'rgba(0,0,0,0.12)';
    ctx.lineWidth = 1;

    if (st.pattern === 'ruled') {
      const step = glyphSize + 12;
      for (let y = 12 + step; y < h; y += step) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
    } else if (st.pattern === 'grid') {
      for (let x = 20; x < w; x += 20) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 20; y < h; y += 20) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
    } else if (st.pattern === 'washi') {
      for (let x = 48; x < w; x += 48) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 48; y < h; y += 48) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
    } else if (st.pattern === 'dots') {
      for (let y = 10; y < h; y += 14) {
        for (let x = 10; x < w; x += 14) {
          ctx.fillRect(x, y, 1.5, 1.5);
        }
      }
    }
  }

  function exportMemoPng(kernel, memo) {
    if (!memo) return;
    const st = kernel.getStationery(memo.stationeryId);
    const glyphSize = kernel.state.settings.glyphSize || 38;
    const padX = 24;
    const padTop = memo.title ? 52 : 24;
    const padBottom = 32;
    const logicalW = 460;
    const rowGap = 12;
    const colGap = 1;
    const maxLineW = logicalW - padX * 2;

    // 1. レイアウト計算
    const placed = [];
    let x = padX;
    let y = padTop;

    (memo.tokens || []).forEach((t) => {
      if (t.type === 'newline') {
        x = padX;
        y += glyphSize + rowGap;
        return;
      }
      if (t.type === 'space') {
        const sw = glyphSize * 0.55;
        if (x + sw > padX + maxLineW) {
          x = padX;
          y += glyphSize + rowGap;
        }
        x += sw + colGap;
        return;
      }

      const ratio = (t.metrics && t.metrics.widthRatio) || 0.9;
      const gw = glyphSize * ratio;
      if (x > padX && x + gw > padX + maxLineW) {
        x = padX;
        y += glyphSize + rowGap;
      }
      placed.push({ token: t, x, y, w: gw, h: glyphSize });
      x += gw + colGap;
    });

    const logicalH = Math.max(320, y + glyphSize + padBottom);
    const scale = 2;

    const canvas = document.createElement('canvas');
    canvas.width = logicalW * scale;
    canvas.height = logicalH * scale;
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);

    // 2. 便箋背景＆タイトル
    drawStationeryBg(ctx, st, logicalW, logicalH, glyphSize);

    if (memo.title) {
      ctx.fillStyle = st.inkDefault;
      ctx.font = '600 15px -apple-system, BlinkMacSystemFont, "Hiragino Sans", sans-serif';
      ctx.fillText(memo.title, padX, 30);
    }

    // 3. 蛍光マーカー＆ストローク描画
    placed.forEach(({ token, x: gx, y: gy, w: gw, h: gh }) => {
      if (token.marker && MARKER_RGBA[token.marker]) {
        ctx.fillStyle = MARKER_RGBA[token.marker];
        ctx.fillRect(gx, gy + gh * 0.38, gw, gh * 0.54);
      }

      const vbW = (token.metrics && token.metrics.viewBoxWidth) || Math.round(((token.metrics && token.metrics.widthRatio) || 0.9) * 100);
      const sx = gw / vbW;
      const sy = gh / 100;
      const strokeColor = token.color && token.color !== 'auto' ? token.color : st.inkDefault;
      const strokeWidth = token.width || 2.6;

      ctx.strokeStyle = strokeColor;
      ctx.fillStyle = strokeColor;
      ctx.lineWidth = strokeWidth;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      (token.strokes || []).forEach((pts) => {
        if (!pts.length) return;
        if (pts.length === 1) {
          ctx.beginPath();
          ctx.arc(gx + pts[0][0] * sx, gy + pts[0][1] * sy, strokeWidth / 2, 0, Math.PI * 2);
          ctx.fill();
          return;
        }
        ctx.beginPath();
        ctx.moveTo(gx + pts[0][0] * sx, gy + pts[0][1] * sy);
        for (let i = 1; i < pts.length - 1; i++) {
          const x1 = gx + pts[i][0] * sx;
          const y1 = gy + pts[i][1] * sy;
          const mx = gx + ((pts[i][0] + pts[i + 1][0]) / 2) * sx;
          const my = gy + ((pts[i][1] + pts[i + 1][1]) / 2) * sy;
          ctx.quadraticCurveTo(x1, y1, mx, my);
        }
        const last = pts[pts.length - 1];
        ctx.lineTo(gx + last[0] * sx, gy + last[1] * sy);
        ctx.stroke();
      });
    });

    // 4. ダウンロード
    const titleSafe = (memo.title || 'fudememo').replace(/[\\/:*?"<>|]/g, '_');
    const triggerDownload = (url, revoke) => {
      const a = document.createElement('a');
      a.href = url;
      a.download = `${titleSafe}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      if (revoke) setTimeout(() => URL.revokeObjectURL(url), 1000);
    };

    if (canvas.toBlob) {
      canvas.toBlob((blob) => {
        if (!blob) return;
        triggerDownload(URL.createObjectURL(blob), true);
      }, 'image/png');
    } else {
      triggerDownload(canvas.toDataURL('image/png'), false);
    }
  }

  ns.plugins.controls = {
    name: 'controls',

    init(kernel) {
      const btnBack = document.getElementById('btn-back-home');
      const titleInput = document.getElementById('editor-title-input');

      const penColorsEl = document.getElementById('pen-colors');
      const penWidthsEl = document.getElementById('pen-widths');

      const btnAuto = document.getElementById('btn-toggle-auto');
      const btnCommit = document.getElementById('btn-commit');
      const btnSpace = document.getElementById('btn-space');
      const btnNewline = document.getElementById('btn-newline');
      const btnBackspace = document.getElementById('btn-backspace');

      const btnOpenSettings = document.getElementById('btn-open-settings');
      const btnCloseSettings = document.getElementById('btn-close-settings');
      const backdrop = document.getElementById('settings-backdrop');
      const drawer = document.getElementById('settings-drawer');

      const inputDelay = document.getElementById('setting-delay');
      const valDelay = document.getElementById('setting-delay-val');
      const inputAlign = document.getElementById('setting-align');
      const inputSize = document.getElementById('setting-size');
      const valSize = document.getElementById('setting-size-val');
      const miniStationeryGrid = document.getElementById('setting-stationery-grid');

      const btnExportPng = document.getElementById('btn-export-png');
      const btnExportJson = document.getElementById('btn-export-json');
      const btnClearMemo = document.getElementById('btn-clear-memo');

      /* ---------- Header ---------- */
      if (btnBack) {
        btnBack.addEventListener('click', () => {
          kernel.emit('pad:commit');
          kernel.goHome();
        });
      }

      if (titleInput) {
        titleInput.addEventListener('input', () => {
          const memo = kernel.getActiveMemo();
          if (memo) kernel.updateMemoMeta(memo.id, { title: titleInput.value });
        });
      }

      /* ---------- Pen Palette ---------- */
      function renderPenPalette() {
        if (penColorsEl) {
          penColorsEl.innerHTML = '';
          PEN_COLORS.forEach((c) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'color-dot';
            btn.dataset.colorId = c.id;
            btn.title = c.label;
            btn.setAttribute('aria-label', `ペン色 ${c.label}`);
            if (c.id !== 'auto') btn.style.background = c.id;
            btn.addEventListener('click', () => kernel.setPenColor(c.id));
            penColorsEl.appendChild(btn);
          });
        }

        if (penWidthsEl) {
          penWidthsEl.innerHTML = '';
          PEN_WIDTHS.forEach((w) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'width-btn';
            btn.dataset.widthVal = String(w.value);
            btn.title = `太さ ${w.label}`;
            btn.setAttribute('aria-label', `ペン太さ ${w.label}`);

            const dot = document.createElement('span');
            dot.className = 'width-dot';
            dot.style.width = `${w.dot}px`;
            dot.style.height = `${w.dot}px`;
            btn.appendChild(dot);

            btn.addEventListener('click', () => kernel.setPenWidth(w.value));
            penWidthsEl.appendChild(btn);
          });
        }
      }

      function syncPenPalette() {
        const memo = kernel.getActiveMemo();
        const st = kernel.getStationery(memo && memo.stationeryId);

        if (penColorsEl) {
          penColorsEl.querySelectorAll('.color-dot').forEach((btn) => {
            const id = btn.dataset.colorId;
            if (id === 'auto') {
              btn.style.background = st.inkDefault;
              btn.style.boxShadow = st.dark ? 'inset 0 0 0 1px rgba(0,0,0,0.25)' : 'none';
            }
            btn.classList.toggle('is-active', kernel.state.penColor === id);
          });
        }

        if (penWidthsEl) {
          penWidthsEl.querySelectorAll('.width-btn').forEach((btn) => {
            btn.classList.toggle('is-active', Number(btn.dataset.widthVal) === kernel.state.penWidth);
          });
        }
      }

      /* ---------- Main Toolbar ---------- */
      if (btnAuto) {
        btnAuto.addEventListener('click', () => {
          kernel.updateSettings({ autoCommit: !kernel.state.settings.autoCommit });
        });
      }

      if (btnCommit) {
        btnCommit.addEventListener('click', () => kernel.emit('pad:commit'));
      }

      if (btnSpace) {
        btnSpace.addEventListener('click', () => {
          if (kernel.state.draft) kernel.emit('pad:commit');
          kernel.insertControlToken('space');
        });
      }

      if (btnNewline) {
        btnNewline.addEventListener('click', () => {
          if (kernel.state.draft) kernel.emit('pad:commit');
          kernel.insertControlToken('newline');
        });
      }

      if (btnBackspace) {
        btnBackspace.addEventListener('click', () => {
          if (kernel.state.draft) {
            kernel.emit('pad:clear');
          } else {
            kernel.deleteBackward();
          }
        });
      }

      /* ---------- Settings Drawer ---------- */
      function setDrawerOpen(open) {
        if (backdrop) backdrop.classList.toggle('is-hidden', !open);
        if (drawer) drawer.classList.toggle('is-hidden', !open);
        if (open) syncStationeryPicker();
      }

      if (btnOpenSettings) btnOpenSettings.addEventListener('click', () => setDrawerOpen(true));
      if (btnCloseSettings) btnCloseSettings.addEventListener('click', () => setDrawerOpen(false));
      if (backdrop) backdrop.addEventListener('click', () => setDrawerOpen(false));

      if (inputDelay) {
        inputDelay.addEventListener('input', () => {
          kernel.updateSettings({ delayMs: Number(inputDelay.value) });
        });
      }

      if (inputAlign) {
        inputAlign.addEventListener('change', () => {
          kernel.updateSettings({ autoAlign: inputAlign.checked });
        });
      }

      if (inputSize) {
        inputSize.addEventListener('input', () => {
          kernel.updateSettings({ glyphSize: Number(inputSize.value) });
        });
      }

      function syncStationeryPicker() {
        if (!miniStationeryGrid) return;
        const memo = kernel.getActiveMemo();
        const activeId = memo ? memo.stationeryId : null;
        miniStationeryGrid.innerHTML = '';

        kernel.stationeries.forEach((st) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `mini-stationery-btn${st.id === activeId ? ' is-active' : ''}`;
          btn.textContent = st.name;
          btn.style.background = st.bgHex;
          btn.style.color = st.inkDefault;
          btn.addEventListener('click', () => {
            if (!memo) return;
            kernel.updateMemoMeta(memo.id, { stationeryId: st.id });
            syncStationeryPicker();
          });
          miniStationeryGrid.appendChild(btn);
        });
      }

      function syncSettingsUI(settings) {
        const sec = (settings.delayMs / 1000).toFixed(1);

        if (btnAuto) {
          btnAuto.textContent = settings.autoCommit ? `自動 ${sec}s` : '手動 無制限';
          btnAuto.classList.toggle('is-auto', settings.autoCommit);
        }
        if (btnCommit) {
          btnCommit.classList.toggle('is-emphasized', !settings.autoCommit);
        }
        if (inputDelay) inputDelay.value = String(settings.delayMs);
        if (valDelay) valDelay.textContent = `${sec}秒`;
        if (inputAlign) inputAlign.checked = !!settings.autoAlign;
        if (inputSize) inputSize.value = String(settings.glyphSize);
        if (valSize) valSize.textContent = `${settings.glyphSize}px`;
      }

      if (btnExportPng) {
        btnExportPng.addEventListener('click', () => {
          exportMemoPng(kernel, kernel.getActiveMemo());
        });
      }

      if (btnExportJson) {
        btnExportJson.addEventListener('click', () => {
          if (ns.exportSingleMemoJson) {
            ns.exportSingleMemoJson(kernel.getActiveMemo());
          }
        });
      }

      if (btnClearMemo) {
        btnClearMemo.addEventListener('click', () => {
          if (confirm('このメモの本文をすべて消去しますか？')) {
            kernel.clearActiveMemo();
            setDrawerOpen(false);
          }
        });
      }

      /* ---------- Kernel Subscriptions ---------- */
      kernel.on('doc:load', (memo) => {
        if (titleInput) titleInput.value = (memo && memo.title) || '';
        syncPenPalette();
        syncStationeryPicker();
      });

      kernel.on('doc:meta', () => {
        syncPenPalette();
      });

      kernel.on('tool:change', syncPenPalette);
      kernel.on('settings:change', syncSettingsUI);

      renderPenPalette();
      syncPenPalette();
      syncSettingsUI(kernel.state.settings);
    }
  };
})();
