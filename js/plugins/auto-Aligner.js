(function () {
  'use strict';

  const ns = (window.FudeMemo = window.FudeMemo || { plugins: {} });

  function getBounds(strokes) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    strokes.forEach((pts) => {
      pts.forEach(([x, y]) => {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      });
    });

    if (!Number.isFinite(minX)) {
      return { minX: 0, minY: 0, maxX: 100, maxY: 100, w: 100, h: 100 };
    }
    return {
      minX,
      minY,
      maxX,
      maxY,
      w: Math.max(0.5, maxX - minX),
      h: Math.max(0.5, maxY - minY)
    };
  }

  function detectTiltAngle(strokes) {
    let weightedSum = 0;
    let totalWeight = 0;
    let allPathLen = 0;

    strokes.forEach((pts) => {
      if (pts.length < 2) return;
      let pathLen = 0;
      for (let i = 1; i < pts.length; i++) {
        pathLen += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      }
      allPathLen += pathLen;
      if (pathLen < 16) return;

      const dx = pts[pts.length - 1][0] - pts[0][0];
      const dy = pts[pts.length - 1][1] - pts[0][1];
      const chord = Math.hypot(dx, dy);
      const straightness = chord / pathLen;

      // 曲線（丸やイラスト）を誤回転させないため、直線度の高い横画のみ採用
      if (straightness < 0.86 || chord < 16) return;

      // 右向き・左向きどちらの横線も水平基準の角度に正規化
      let angle = Math.atan2(dy, dx);
      if (angle > Math.PI / 2) angle -= Math.PI;
      if (angle < -Math.PI / 2) angle += Math.PI;

      const deg = (angle * 180) / Math.PI;
      if (Math.abs(deg) <= 22) {
        weightedSum += angle * chord;
        totalWeight += chord;
      }
    });

    if (totalWeight <= 0 || allPathLen <= 0) return 0;
    // 横画成分が全体の12%未満の図形は回転させない
    if (totalWeight / allPathLen < 0.12) return 0;

    const avgAngle = weightedSum / totalWeight;
    const maxRad = (14 * Math.PI) / 180;
    return Math.max(-maxRad, Math.min(maxRad, avgAngle));
  }

  function rotateStrokes(strokes, cx, cy, rad) {
    if (Math.abs(rad) < 0.015) return strokes;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    return strokes.map((pts) =>
      pts.map(([x, y]) => {
        const dx = x - cx;
        const dy = y - cy;
        return [cx + dx * cos - dy * sin, cy + dx * sin + dy * cos];
      })
    );
  }

  function round1(n) {
    return Math.round(n * 10) / 10;
  }

  ns.plugins.autoAligner = {
    name: 'autoAligner',

    init(kernel) {
      kernel.addHook('beforeCommit', (token, ctx) => {
        if (!token || token.type !== 'char' || !token.strokes || !token.strokes.length) {
          return token;
        }

        // 自動整列OFF：元の配置・サイズ感をそのまま保持
        if (!ctx || !ctx.settings || !ctx.settings.autoAlign) {
          return {
            ...token,
            strokes: token.strokes.map((pts) => pts.map(([x, y]) => [round1(x), round1(y)])),
            metrics: { widthRatio: 0.96, viewBoxWidth: 100 }
          };
        }

        const rawBounds = getBounds(token.strokes);
        const cx = (rawBounds.minX + rawBounds.maxX) / 2;
        const cy = (rawBounds.minY + rawBounds.maxY) / 2;

        // 1. 横画の傾きを水平方向へ緩やかに補正
        const tilt = detectTiltAngle(token.strokes);
        const leveled = rotateStrokes(token.strokes, cx, cy, -tilt);
        const b = getBounds(leveled);

        // 2. 上限サイズのみ抑制（小さい文字「っ」「、」「。」は拡大しない）
        const MAX_H = 74;
        const MAX_W = 84;
        const scale = Math.min(1, MAX_H / b.h, MAX_W / b.w);

        const scaledW = b.w * scale;
        const scaledH = b.h * scale;

        // 3. 縦位置（ベースライン揃え＋句読点・記号の位置尊重）
        const BASELINE_Y = 86;
        const TOP_Y = 14;
        let offsetY;

        const isSmallMark = rawBounds.h < 34 && rawBounds.w < 42;
        const isHighMark = isSmallMark && rawBounds.maxY < 48;
        const isLowMark = isSmallMark && rawBounds.minY > 54;
        const isFlatDash = b.h < 18 && b.w > 24 && rawBounds.minY > 25 && rawBounds.maxY < 75;

        if (isHighMark) {
          offsetY = TOP_Y - b.minY * scale;
        } else if (isLowMark) {
          offsetY = BASELINE_Y + 4 - b.maxY * scale;
        } else if (isFlatDash) {
          offsetY = 52 - (b.minY + b.h / 2) * scale;
        } else {
          // 通常文字は下端をベースライン付近へ揃える
          const targetBottom = Math.min(BASELINE_Y, Math.max(TOP_Y + scaledH, BASELINE_Y));
          offsetY = targetBottom - b.maxY * scale;
        }

        // 4. 文字幅に合わせて横方向の余白を自然に詰める
        const padX = isSmallMark ? 6 : 8;
        const vbW = Math.max(26, Math.min(100, Math.round(scaledW + padX * 2)));
        const offsetX = (vbW - scaledW) / 2 - b.minX * scale;

        const alignedStrokes = leveled.map((pts) =>
          pts.map(([x, y]) => [round1(x * scale + offsetX), round1(y * scale + offsetY)])
        );

        return {
          ...token,
          strokes: alignedStrokes,
          metrics: {
            widthRatio: +(vbW / 100).toFixed(3),
            viewBoxWidth: vbW
          }
        };
      });
    }
  };
})();
