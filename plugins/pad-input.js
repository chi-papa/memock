(function () {
  'use strict';

  const ns = (window.FudeMemo = window.FudeMemo || { plugins: {} });

  ns.plugins.padInput = {
    name: 'padInput',

    init(kernel) {
      const padBox = document.getElementById('pad-box');
      const canvas = document.getElementById('pad-canvas');
      const timerBar = document.getElementById('pad-timer-bar');
      const btnClear = document.getElementById('btn-pad-clear');
      const btnUndo = document.getElementById('btn-pad-undo');
      if (!padBox || !canvas) return;

      const ctx = canvas.getContext('2d');
      let padSize = 240;
      let strokes = [];       // 正規化座標(0..100)の配列
      let currentStroke = null;
      let activePointerId = null;

      let timerStart = 0;
      let timerRaf = 0;

      function getPadInkColor() {
        // パッド背景は白固定のため、標準インクは濃い墨色で描画して視認性を保つ
        return kernel.state.penColor === 'auto' ? '#24211d' : kernel.state.penColor;
      }

      function updateCornerButtons() {
        const hasStrokes = strokes.length > 0;
        if (btnClear) btnClear.classList.toggle('is-hidden', !hasStrokes);
        if (btnUndo) btnUndo.classList.toggle('is-hidden', !hasStrokes);
      }

      function stopTimer() {
        if (timerRaf) {
          cancelAnimationFrame(timerRaf);
          timerRaf = 0;
        }
        if (timerBar) timerBar.style.width = '0%';
      }

      function startTimer() {
        stopTimer();
        if (!kernel.state.settings.autoCommit || !strokes.length) return;

        const duration = Math.max(250, Number(kernel.state.settings.delayMs) || 900);
        timerStart = performance.now();

        const tick = (now) => {
          const elapsed = now - timerStart;
          const progress = Math.min(1, elapsed / duration);
          if (timerBar) timerBar.style.width = `${(progress * 100).toFixed(1)}%`;

          if (progress >= 1) {
            timerRaf = 0;
            commitNow();
          } else {
            timerRaf = requestAnimationFrame(tick);
          }
        };

        timerRaf = requestAnimationFrame(tick);
      }

      function redrawCanvas() {
        ctx.clearRect(0, 0, padSize, padSize);
        if (!strokes.length) return;

        const scale = padSize / 100;
        const padLineWidth = Math.max(2.5, (kernel.state.penWidth || 2.6) * (padSize / 115));

        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = getPadInkColor();
        ctx.fillStyle = getPadInkColor();
        ctx.lineWidth = padLineWidth;

        strokes.forEach((pts) => {
          if (!pts.length) return;
          if (pts.length === 1) {
            ctx.beginPath();
            ctx.arc(pts[0][0] * scale, pts[0][1] * scale, padLineWidth / 2, 0, Math.PI * 2);
            ctx.fill();
            return;
          }

          ctx.beginPath();
          ctx.moveTo(pts[0][0] * scale, pts[0][1] * scale);
          for (let i = 1; i < pts.length - 1; i++) {
            const x1 = pts[i][0] * scale;
            const y1 = pts[i][1] * scale;
            const mx = ((pts[i][0] + pts[i + 1][0]) / 2) * scale;
            const my = ((pts[i][1] + pts[i + 1][1]) / 2) * scale;
            ctx.quadraticCurveTo(x1, y1, mx, my);
          }
          const last = pts[pts.length - 1];
          ctx.lineTo(last[0] * scale, last[1] * scale);
          ctx.stroke();
        });
      }

      function emitDraft() {
        if (!strokes.length) {
          kernel.setDraft(null);
          return;
        }
        kernel.setDraft({
          strokes,
          color: kernel.state.penColor,
          width: kernel.state.penWidth
        });
      }

      function clearPad() {
        stopTimer();
        strokes = [];
        currentStroke = null;
        activePointerId = null;
        redrawCanvas();
        updateCornerButtons();
        kernel.setDraft(null);
      }

      function commitNow() {
        stopTimer();
        if (!strokes.length) return;

        const payload = {
          strokes: strokes.map((pts) => pts.map(([x, y]) => [x, y])),
          color: kernel.state.penColor,
          width: kernel.state.penWidth
        };

        strokes = [];
        currentStroke = null;
        activePointerId = null;
        redrawCanvas();
        updateCornerButtons();

        kernel.commitGlyph(payload);
      }

      function resizeCanvas() {
        const rect = padBox.getBoundingClientRect();
        const size = Math.max(1, Math.floor(Math.min(rect.width, rect.height)));
        if (size <= 1) return;

        const dpr = Math.min(window.devicePixelRatio || 1, 3);
        padSize = size;
        canvas.width = Math.round(size * dpr);
        canvas.height = Math.round(size * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        redrawCanvas();
      }

      function toNormalizedPoint(e) {
        const rect = canvas.getBoundingClientRect();
        const w = Math.max(1, rect.width);
        const h = Math.max(1, rect.height);
        const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / w) * 100));
        const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / h) * 100));
        return [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
      }

      /* ---------- Pointer Events ---------- */
      canvas.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        e.preventDefault();

        // マーカーモード中にパッドへ書き始めたら自動でペンに戻す
        if (kernel.state.tool !== 'pen') {
          kernel.setTool('pen');
        }

        stopTimer();
        activePointerId = e.pointerId;
        try {
          canvas.setPointerCapture(e.pointerId);
        } catch (_) {}

        const pt = toNormalizedPoint(e);
        currentStroke = [pt];
        strokes.push(currentStroke);

        redrawCanvas();
        updateCornerButtons();
        emitDraft();
      });

      canvas.addEventListener('pointermove', (e) => {
        if (e.pointerId !== activePointerId || !currentStroke) return;
        e.preventDefault();

        const pt = toNormalizedPoint(e);
        const prev = currentStroke[currentStroke.length - 1];
        if (Math.hypot(pt[0] - prev[0], pt[1] - prev[1]) < 0.7) return;

        currentStroke.push(pt);
        redrawCanvas();
        emitDraft();
      });

      function finishStroke(e) {
        if (e.pointerId !== activePointerId) return;
        try {
          canvas.releasePointerCapture(e.pointerId);
        } catch (_) {}
        activePointerId = null;
        currentStroke = null;
        startTimer();
      }

      canvas.addEventListener('pointerup', finishStroke);
      canvas.addEventListener('pointercancel', finishStroke);

      /* ---------- Pad Buttons ---------- */
      if (btnClear) {
        btnClear.addEventListener('click', clearPad);
      }

      if (btnUndo) {
        btnUndo.addEventListener('click', () => {
          if (!strokes.length) return;
          stopTimer();
          strokes.pop();
          redrawCanvas();
          updateCornerButtons();
          emitDraft();
          if (strokes.length) startTimer();
        });
      }

      /* ---------- Kernel & Layout Sync ---------- */
      kernel.on('pad:commit', commitNow);
      kernel.on('pad:clear', clearPad);
      kernel.on('doc:load', clearPad);

      kernel.on('view:change', (view) => {
        if (view === 'editor') {
          requestAnimationFrame(resizeCanvas);
        } else {
          clearPad();
        }
      });

      kernel.on('tool:change', () => {
        if (strokes.length) {
          redrawCanvas();
          emitDraft();
        }
      });

      kernel.on('settings:change', (settings) => {
        if (!settings.autoCommit) {
          stopTimer();
        } else if (strokes.length && activePointerId === null && !timerRaf) {
          startTimer();
        }
      });

      if (typeof ResizeObserver !== 'undefined') {
        new ResizeObserver(() => resizeCanvas()).observe(padBox);
      }
      window.addEventListener('resize', resizeCanvas);
      requestAnimationFrame(resizeCanvas);
    }
  };
})();
