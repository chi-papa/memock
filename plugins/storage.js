(function () {
  'use strict';

  const ns = (window.FudeMemo = window.FudeMemo || { plugins: {} });

  const KEY_MEMOS = 'fudememo_memos_v1';
  const KEY_SETTINGS = 'fudememo_settings_v1';

  function safeRead(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return parsed ?? fallback;
    } catch (err) {
      console.warn(`[Storage:read:${key}]`, err);
      return fallback;
    }
  }

  function safeWrite(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (err) {
      console.warn(`[Storage:write:${key}]`, err);
      return false;
    }
  }

  function downloadJson(filename, data) {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function formatStamp() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}`;
  }

  ns.plugins.storage = {
    name: 'storage',

    init(kernel) {
      let saveTimer = null;
      let isBooting = true;

      // 初期ロード
      const savedSettings = safeRead(KEY_SETTINGS, null);
      if (savedSettings && typeof savedSettings === 'object') {
        kernel.updateSettings(savedSettings);
      }

      const savedMemos = safeRead(KEY_MEMOS, []);
      if (Array.isArray(savedMemos)) {
        kernel.setMemos(savedMemos);
      }
      isBooting = false;

      function flushMemos() {
        if (saveTimer) {
          clearTimeout(saveTimer);
          saveTimer = null;
        }
        safeWrite(KEY_MEMOS, kernel.state.memos);
      }

      kernel.on('memos:change', () => {
        if (isBooting) return;
        if (saveTimer) clearTimeout(saveTimer);
        saveTimer = setTimeout(flushMemos, 180);
      });

      kernel.on('settings:change', (settings) => {
        if (isBooting) return;
        safeWrite(KEY_SETTINGS, settings);
      });

      window.addEventListener('pagehide', flushMemos);
      window.addEventListener('beforeunload', flushMemos);

      // 単体メモJSON保存ヘルパー（controls.jsから利用）
      ns.exportSingleMemoJson = (memo) => {
        if (!memo) return;
        const titleSafe = (memo.title || 'memo').replace(/[\\/:*?"<>|]/g, '_');
        downloadJson(`fudememo_${titleSafe}_${formatStamp()}.json`, {
          app: 'fudememo',
          version: 1,
          type: 'single',
          exportedAt: Date.now(),
          memo
        });
      };

      // 全バックアップ書き出し／復元
      const btnExport = document.getElementById('btn-backup-export');
      const btnImport = document.getElementById('btn-backup-import');
      const inputFile = document.getElementById('input-backup-file');

      if (btnExport) {
        btnExport.addEventListener('click', () => {
          downloadJson(`fudememo_backup_${formatStamp()}.json`, {
            app: 'fudememo',
            version: 1,
            type: 'backup',
            exportedAt: Date.now(),
            memos: kernel.state.memos,
            settings: kernel.state.settings
          });
        });
      }

      if (btnImport && inputFile) {
        btnImport.addEventListener('click', () => {
          inputFile.value = '';
          inputFile.click();
        });

        inputFile.addEventListener('change', (e) => {
          const file = e.target.files && e.target.files[0];
          if (!file) return;

          const reader = new FileReader();
          reader.onload = () => {
            try {
              const data = JSON.parse(String(reader.result || '{}'));
              let incoming = [];

              if (Array.isArray(data.memos)) {
                incoming = data.memos;
              } else if (data.memo && typeof data.memo === 'object') {
                incoming = [data.memo];
              } else {
                alert('筆メモのバックアップ形式ではありません。');
                return;
              }

              const map = new Map(kernel.state.memos.map((m) => [m.id, m]));
              let addedOrUpdated = 0;

              incoming.forEach((m) => {
                if (!m || !m.id || !Array.isArray(m.tokens)) return;
                const existing = map.get(m.id);
                if (!existing || (m.updatedAt || 0) >= (existing.updatedAt || 0)) {
                  map.set(m.id, m);
                  addedOrUpdated++;
                }
              });

              const merged = Array.from(map.values()).sort(
                (a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)
              );
              kernel.setMemos(merged);
              flushMemos();
              alert(`${addedOrUpdated}件のメモを読み込みました。`);
            } catch (err) {
              console.error('[Storage:import]', err);
              alert('JSONファイルの読み込みに失敗しました。');
            }
          };
          reader.readAsText(file);
        });
      }
    }
  };
})();
