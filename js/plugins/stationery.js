(function () {
  'use strict';

  const ns = (window.FudeMemo = window.FudeMemo || { plugins: {} });

  const STATIONERIES = [
    {
      id: 'ivory',
      name: '生成り罫線',
      className: 'stationery-ivory',
      inkDefault: '#24211d',
      bgHex: '#fbf8f1',
      dark: false,
      pattern: 'ruled',
      lineColor: 'rgba(160, 145, 120, 0.28)'
    },
    {
      id: 'square',
      name: '白方眼',
      className: 'stationery-square',
      inkDefault: '#1f2429',
      bgHex: '#ffffff',
      dark: false,
      pattern: 'grid',
      lineColor: 'rgba(60, 100, 140, 0.14)'
    },
    {
      id: 'night',
      name: 'ナイト方眼',
      className: 'stationery-night',
      inkDefault: '#f1efe9',
      bgHex: '#1c1f24',
      dark: true,
      pattern: 'grid',
      lineColor: 'rgba(255, 255, 255, 0.08)'
    },
    {
      id: 'craft',
      name: 'クラフト無地',
      className: 'stationery-craft',
      inkDefault: '#2f2419',
      bgHex: '#dfd1ba',
      dark: false,
      pattern: 'dots',
      lineColor: 'rgba(105, 82, 52, 0.12)'
    },
    {
      id: 'washi',
      name: '和紙原稿風',
      className: 'stationery-washi',
      inkDefault: '#2a2420',
      bgHex: '#f6f3ea',
      dark: false,
      pattern: 'washi',
      lineColor: 'rgba(168, 120, 96, 0.24)'
    },
    {
      id: 'paleblue',
      name: 'ペールブルー',
      className: 'stationery-paleblue',
      inkDefault: '#1c2b3a',
      bgHex: '#f1f6fa',
      dark: false,
      pattern: 'ruled',
      lineColor: 'rgba(95, 142, 185, 0.24)'
    }
  ];

  ns.plugins.stationery = {
    name: 'stationery',

    init(kernel) {
      kernel.registerStationeries(STATIONERIES);

      const stageWrap = document.getElementById('stage-wrap');
      const allClasses = STATIONERIES.map((s) => s.className);

      function applyToStage(memo) {
        if (!stageWrap || !memo) return;
        const st = kernel.getStationery(memo.stationeryId);
        stageWrap.classList.remove(...allClasses);
        stageWrap.classList.add(st.className);
      }

      kernel.on('doc:load', applyToStage);
      kernel.on('doc:meta', applyToStage);
    }
  };
})();
