(function () {
  'use strict';

  const ns = (window.FudeMemo = window.FudeMemo || { plugins: {} });

  function uid(prefix) {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  class MemoKernel {
    constructor() {
      this._listeners = new Map();
      this._hooks = new Map();
      this._plugins = new Map();
      this.stationeries = [];

      this.state = {
        view: 'home',
        memos: [],
        activeMemoId: null,
        cursor: 0,
        draft: null,
        tool: 'pen',          // 'pen' | 'marker'
        penColor: 'auto',     // 'auto' | hex
        penWidth: 2.6,
        markerColor: 'yellow',
        settings: {
          autoCommit: true,
          delayMs: 900,
          autoAlign: true,
          glyphSize: 38,
          effect: 'snap'
        }
      };
    }

    /* ---------- Event Bus ---------- */
    on(event, handler) {
      if (!this._listeners.has(event)) this._listeners.set(event, new Set());
      this._listeners.get(event).add(handler);
      return () => this._listeners.get(event)?.delete(handler);
    }

    emit(event, payload) {
      const set = this._listeners.get(event);
      if (!set) return;
      set.forEach((fn) => {
        try {
          fn(payload);
        } catch (err) {
          console.error(`[Kernel:${event}]`, err);
        }
      });
    }

    /* ---------- Hook Pipeline ---------- */
    addHook(name, fn) {
      if (!this._hooks.has(name)) this._hooks.set(name, []);
      this._hooks.get(name).push(fn);
    }

    runHooks(name, value, ctx) {
      const list = this._hooks.get(name) || [];
      return list.reduce((acc, fn) => fn(acc, ctx), value);
    }

    /* ---------- Plugins ---------- */
    use(plugin) {
      if (!plugin || !plugin.name) return this;
      if (this._plugins.has(plugin.name)) return this;
      this._plugins.set(plugin.name, plugin);
      if (typeof plugin.init === 'function') {
        plugin.init(this);
      }
      return this;
    }

    registerStationeries(list) {
      this.stationeries = list.slice();
      this.emit('stationeries:change', this.stationeries);
    }

    getStationery(id) {
      return this.stationeries.find((s) => s.id === id) || this.stationeries[0] || {
        id: 'ivory',
        name: '生成り罫線',
        className: 'stationery-ivory',
        inkDefault: '#24211d',
        bgHex: '#fbf8f1',
        dark: false
      };
    }

    /* ---------- Memo & Navigation ---------- */
    getActiveMemo() {
      return this.state.memos.find((m) => m.id === this.state.activeMemoId) || null;
    }

    setMemos(memos) {
      this.state.memos = Array.isArray(memos) ? memos : [];
      this.emit('memos:change', this.state.memos);
    }

    createMemo(stationeryId) {
      const now = Date.now();
      const st = this.getStationery(stationeryId);
      const memo = {
        id: uid('m'),
        title: '',
        stationeryId: st.id,
        tokens: [],
        createdAt: now,
        updatedAt: now
      };
      this.state.memos.unshift(memo);
      this.emit('memos:change', this.state.memos);
      this.openMemo(memo.id);
      return memo;
    }

    openMemo(id) {
      const memo = this.state.memos.find((m) => m.id === id);
      if (!memo) return;
      this.state.activeMemoId = memo.id;
      this.state.view = 'editor';
      this.state.cursor = memo.tokens.length;
      this.state.draft = null;
      this.state.tool = 'pen';
      this.emit('view:change', 'editor');
      this.emit('tool:change', this.state);
      this.emit('doc:load', memo);
    }

    goHome() {
      this.state.view = 'home';
      this.state.draft = null;
      this.emit('draft:update', null);
      this.emit('view:change', 'home');
      this.emit('memos:change', this.state.memos);
    }

    updateMemoMeta(id, patch) {
      const memo = this.state.memos.find((m) => m.id === id);
      if (!memo) return;
      Object.assign(memo, patch, { updatedAt: Date.now() });
      this.emit('doc:meta', memo);
      this.emit('memos:change', this.state.memos);
    }

    deleteMemo(id) {
      this.state.memos = this.state.memos.filter((m) => m.id !== id);
      if (this.state.activeMemoId === id) {
        this.state.activeMemoId = null;
        this.state.view = 'home';
        this.emit('view:change', 'home');
      }
      this.emit('memos:change', this.state.memos);
    }

    clearActiveMemo() {
      const memo = this.getActiveMemo();
      if (!memo) return;
      memo.tokens = [];
      memo.updatedAt = Date.now();
      this.state.cursor = 0;
      this.state.draft = null;
      this.emit('draft:update', null);
      this.emit('doc:change', { memo, reason: 'clear' });
      this.emit('memos:change', this.state.memos);
    }

    /* ---------- Document Operations ---------- */
    setDraft(draft) {
      this.state.draft = draft;
      this.emit('draft:update', draft);
    }

    setCursor(index) {
      const memo = this.getActiveMemo();
      if (!memo) return;
      const clamped = Math.max(0, Math.min(index, memo.tokens.length));
      if (this.state.cursor === clamped) return;
      this.state.cursor = clamped;
      this.emit('cursor:change', clamped);
    }

    commitGlyph(rawGlyph) {
      const memo = this.getActiveMemo();
      if (!memo || !rawGlyph || !rawGlyph.strokes || !rawGlyph.strokes.length) return null;

      const baseToken = {
        id: uid('g'),
        type: 'char',
        strokes: rawGlyph.strokes,
        color: rawGlyph.color || this.state.penColor,
        width: rawGlyph.width || this.state.penWidth,
        marker: null,
        metrics: { widthRatio: 0.9 }
      };

      const finalToken = this.runHooks('beforeCommit', baseToken, {
        settings: this.state.settings,
        memo
      });

      const insertIndex = this.state.cursor;
      memo.tokens.splice(insertIndex, 0, finalToken);
      memo.updatedAt = Date.now();
      this.state.cursor = insertIndex + 1;
      this.state.draft = null;

      this.emit('draft:update', null);
      this.emit('doc:change', { memo, reason: 'commit', token: finalToken, index: insertIndex });
      this.emit('glyph:committed', { token: finalToken, index: insertIndex });
      this.emit('memos:change', this.state.memos);
      return finalToken;
    }

    insertControlToken(type) {
      const memo = this.getActiveMemo();
      if (!memo) return;
      const token = { id: uid('t'), type };
      const idx = this.state.cursor;
      memo.tokens.splice(idx, 0, token);
      memo.updatedAt = Date.now();
      this.state.cursor = idx + 1;
      this.emit('doc:change', { memo, reason: type, token, index: idx });
      this.emit('memos:change', this.state.memos);
    }

    deleteBackward() {
      const memo = this.getActiveMemo();
      if (!memo || this.state.cursor <= 0) return;
      const removeIdx = this.state.cursor - 1;
      memo.tokens.splice(removeIdx, 1);
      memo.updatedAt = Date.now();
      this.state.cursor = removeIdx;
      this.emit('doc:change', { memo, reason: 'delete', index: removeIdx });
      this.emit('memos:change', this.state.memos);
    }

    updateToken(tokenId, patch) {
      const memo = this.getActiveMemo();
      if (!memo) return;
      const token = memo.tokens.find((t) => t.id === tokenId);
      if (!token) return;
      Object.assign(token, patch);
      memo.updatedAt = Date.now();
      this.emit('token:update', { token, memo });
      this.emit('memos:change', this.state.memos);
    }

    /* ---------- Tools & Settings ---------- */
    setTool(tool) {
      if (this.state.tool === tool) return;
      this.state.tool = tool;
      this.emit('tool:change', this.state);
    }

    setPenColor(color) {
      this.state.penColor = color;
      this.state.tool = 'pen';
      this.emit('tool:change', this.state);
    }

    setPenWidth(width) {
      this.state.penWidth = width;
      this.state.tool = 'pen';
      this.emit('tool:change', this.state);
    }

    setMarkerColor(color) {
      this.state.markerColor = color;
      this.state.tool = 'marker';
      this.emit('tool:change', this.state);
    }

    updateSettings(patch) {
      Object.assign(this.state.settings, patch);
      document.documentElement.style.setProperty('--glyph-size', `${this.state.settings.glyphSize}px`);
      this.emit('settings:change', this.state.settings);
    }
  }

  ns.MemoKernel = MemoKernel;
})();
