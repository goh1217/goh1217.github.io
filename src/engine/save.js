// Versioned localStorage save. Works without storage (private mode, node) by falling back to memory.
const KEY = 'pq.realms.v1';
export class SaveStore {
  constructor(storage = globalThis.localStorage, key = KEY) {
    this.key = key; this.storage = storage; this.data = {};
    try { const d = JSON.parse(storage?.getItem(key) || '{}'); if (d && typeof d === 'object' && !Array.isArray(d)) this.data = d; } catch { /* corrupt save: start clean */ }
  }
  /** A namespaced view: scope('cinderfall').get('souls', 0) */
  scope(ns) {
    const bag = () => (this.data[ns] && typeof this.data[ns] === 'object' ? this.data[ns] : (this.data[ns] = {}));
    return {
      get: (k, d) => { const v = bag()[k]; return v === undefined ? d : structuredClone(v); },
      set: (k, v) => { bag()[k] = v === undefined ? undefined : structuredClone(v); this.flush(); return v; },
      delete: (k) => { delete bag()[k]; this.flush(); },
      clear: () => { this.data[ns] = {}; this.flush(); },
      all: () => structuredClone(bag()),
    };
  }
  flush() { try { this.storage?.setItem(this.key, JSON.stringify(this.data)); } catch { /* quota or blocked */ } }
  /** Best result per realm and difficulty; returns {best, isBest, first}. Better rank wins, then lower time. */
  record(realm, difficulty, result) {
    const s = this.scope('records'), k = `${realm}:${difficulty}`, old = s.get(k);
    const score = (r) => RANKS.indexOf(r?.rank) * -1e6 - (r?.time ?? 1e5);
    const isBest = !old || score(result) > score(old);
    const best = { ...(isBest ? result : old), clears: (old?.clears || 0) + 1, at: isBest ? Date.now() : old.at };
    s.set(k, best);
    const done = this.scope('progress'), embers = done.get('embers', {}); const first = !embers[realm];
    embers[realm] = true; done.set('embers', embers);
    return { best, isBest, first };
  }
  /** { hollowbrook: true, ... } for finished realms */
  embers() { return this.scope('progress').get('embers', {}); }
  /** { standard: {rank,time,stats,clears}, ... } */
  records(realm) { const out = {}; for (const [k, v] of Object.entries(this.data.records || {})) if (k.startsWith(realm + ':')) out[k.slice(realm.length + 1)] = structuredClone(v); return out; }
}
export const RANKS = ['S', 'A', 'B', 'C', 'D'];
export const DEFAULT_SETTINGS = { master: 0.8, music: 0.6, sfx: 0.9, sensitivity: 1, invertY: false, shake: 1, reducedMotion: false, quality: 'auto', subtitles: 'normal', fov: 0 };
