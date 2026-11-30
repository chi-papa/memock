(function () {
  'use strict';

  const ns = (window.FudeMemo = window.FudeMemo || { plugins: {} });

  const EFFECTS = [
    { id: 'snap', label: '吸着' },
    { id: 'bounce', label: 'ぽよん' },
    { id: 'ink', label: 'インク' },
    { id: 'sparkle', label: 'きらり' },
    { id: 'stamp', label: 'ハンコ' },
    { id: 'none', label: 'なし' }
  ];

  const ANIM_CLASSES = ['anim-snap', 'anim-bounce', 'anim-stamp'];

  function applyGlyphAnim(el, className, durationMs) {
    if (!el) return;
    el.classList.remove(...ANIM_CLASSES);
    void el.offsetWidth;
    el.classList.add(className);
    setTimeout(() => el.classList.remove(className), durationMs + 40);
  }

  function spawnFxNode(layer, styles, lifetimeMs) {
    const node = document.createElement('div');
    Object.assign(node.style, {
      position: 'fixed',
      pointerEvents: 'none',
      ...styles
    });
    layer.appendChild(node);
    setTimeout(() => node.remove(), lifetimeMs);
    return node;
  }

  ns.plugins.commitEffect = {
    name: 'commitEffect',

    init(kernel) {
      const fxLayer = document.getElementById('fx-layer');
      const badgeBtn = document.getElementById('btn-effect-badge');
      const gridEl = document.getElementById('setting-effect-grid');
      const previewBox = document.getElementById('effect-preview-box');
      const previewChar = document.getElementById('effect-preview-char');

      function getEffectMeta(id) {
        return EFFECTS.find((e) => e.id === id) || EFFECTS[0];
      }

      function playEffect(effectId, targetEl, color) {
        if (!targetEl || effectId === 'none') return;
        const rect = targetEl.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;

        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const accent = color || '#24211d';

        if (effectId === 'snap') {
          applyGlyphAnim(targetEl, 'anim-snap', 260);
          if (fxLayer) {
            spawnFxNode(fxLayer, {
              left: `${rect.left}px`,
              top: `${rect.bottom - 2}px`,
              width: `${rect.width}px`,
              height: '2px',
              background: accent,
              borderRadius: '2px',
              transformOrigin: 'center',
              animation: 'fx-baseline-flash 320ms ease-out forwards'
            }, 360);
          }
          return;
        }

        if (effectId === 'bounce') {
          applyGlyphAnim(targetEl, 'anim-bounce', 380);
          return;
        }

        if (effectId === 'ink') {
          applyGlyphAnim(targetEl, 'anim-snap', 240);
          if (!fxLayer) return;
          const size = Math.max(rect.width, rect.height) * 0.9;
          [0, 90].forEach((delay, idx) => {
            setTimeout(() => {
              spawnFxNode(fxLayer, {
                left: `${cx}px`,
                top: `${cy}px`,
                width: `${size}px`,
                height: `${size}px`,
                borderRadius: '50%',
                border: `${idx === 0 ? 2 : 1.5}px solid ${accent}`,
                animation: 'fx-ring-expand 440ms ease-out forwards'
              }, 480);
            }, delay);
          });
          return;
        }

        if (effectId === 'sparkle') {
          applyGlyphAnim(targetEl, 'anim-snap', 260);
          if (!fxLayer) return;
          const count = 8;
          const palette = ['#f59e0b', '#fbbf24', '#f472b6', '#38bdf8', accent];
          for (let i = 0; i < count; i++) {
            const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
            const dist = 20 + Math.random() * 18;
            const dx = `${(Math.cos(angle) * dist).toFixed(1)}px`;
            const dy = `${(Math.sin(angle) * dist).toFixed(1)}px`;
            const size = 4 + Math.round(Math.random() * 3);
            const node = spawnFxNode(fxLayer, {
              left: `${cx}px`,
              top: `${cy}px`,
              width: `${size}px`,
              height: `${size}px`,
              borderRadius: i % 2 === 0 ? '50%' : '1px',
              background: palette[i % palette.length],
              animation: 'fx-spark-fly 460ms cubic-bezier(0.15, 0.85, 0.25, 1) forwards'
            }, 500);
            node.style.setProperty('--dx', dx);
            node.style.setProperty('--dy', dy);
          }
          return;
        }

        if (effectId === 'stamp') {
          applyGlyphAnim(targetEl, 'anim-stamp', 260);
          if (!fxLayer) return;
          const boxSize = Math.max(rect.width, rect.height) + 8;
          spawnFxNode(fxLayer, {
            left: `${cx}px`,
            top: `${cy}px`,
            width: `${boxSize}px`,
            height: `${boxSize}px`,
            borderRadius: '4px',
            border: '2px solid #c53030',
            boxShadow: 'inset 0 0 0 1px rgba(197, 48, 48, 0.25)',
            animation: 'fx-stamp-box 520ms ease-out forwards'
          }, 560);
        }
      }

      function syncEffectUI() {
        const current = kernel.state.settings.effect || 'snap';
        const meta = getEffectMeta(current);

        if (badgeBtn) {
          badgeBtn.textContent = `✦ ${meta.label}`;
        }
        if (gridEl) {
          gridEl.querySelectorAll('.opt-btn').forEach((btn) => {
            btn.classList.toggle('is-active', btn.dataset.effectId === current);
          });
        }
      }

      // 設定画面内のエフェクト選択ボタンを生成
      if (gridEl) {
        gridEl.innerHTML = '';
        EFFECTS.forEach((ef) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'opt-btn';
          btn.dataset.effectId = ef.id;
          btn.textContent = ef.label;
          btn.addEventListener('click', () => {
            kernel.updateSettings({ effect: ef.id });
            if (previewChar) {
              playEffect(ef.id, previewChar, '#24211d');
            }
          });
          gridEl.appendChild(btn);
        });
      }

      // プレビュー枠タップで再再生
      if (previewBox && previewChar) {
        previewBox.addEventListener('click', () => {
          playEffect(kernel.state.settings.effect || 'snap', previewChar, '#24211d');
        });
      }

      // ヘッダーのバッジタップで順番に切り替え
      if (badgeBtn) {
        badgeBtn.addEventListener('click', () => {
          const idx = EFFECTS.findIndex((e) => e.id === kernel.state.settings.effect);
          const next = EFFECTS[(idx + 1) % EFFECTS.length];
          kernel.updateSettings({ effect: next.id });
        });
      }

      // 文字確定時に最前面レイヤーで発動
      kernel.on('glyph:committed', ({ token }) => {
        const effectId = kernel.state.settings.effect || 'snap';
        if (effectId === 'none' || !token) return;

        requestAnimationFrame(() => {
          const el = ns.getGlyphElement && ns.getGlyphElement(token.id);
          if (!el) return;
          const memo = kernel.getActiveMemo();
          const st = kernel.getStationery(memo && memo.stationeryId);
          const color = token.color && token.color !== 'auto' ? token.color : st.inkDefault;
          playEffect(effectId, el, color);
        });
      });

      kernel.on('settings:change', syncEffectUI);
      syncEffectUI();
    }
  };
})();
