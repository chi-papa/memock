(function () {
  'use strict';

  document.addEventListener('DOMContentLoaded', () => {
    const ns = window.FudeMemo;
    const kernel = new ns.MemoKernel();
    ns.kernel = kernel;

    // プラグイン登録順（依存なし・疎結合）
    const order = [
      'stationery',
      'storage',
      'autoAligner',
      'stageRenderer',
      'padInput',
      'commitEffect',
      'marker',
      'controls',
      'home'
    ];

    order.forEach((key) => {
      if (ns.plugins[key]) {
        kernel.use(ns.plugins[key]);
      }
    });

    // 画面切り替え制御
    const viewHome = document.getElementById('view-home');
    const viewEditor = document.getElementById('view-editor');
    kernel.on('view:change', (view) => {
      viewHome.classList.toggle('is-active', view === 'home');
      viewEditor.classList.toggle('is-active', view === 'editor');
    });

    // 初期設定の反映とホーム表示
    kernel.updateSettings({});
    kernel.goHome();
  });
})();
