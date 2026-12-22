// Mounts RealmHost with the React portfolio panels layered on top. Used by game-entry for ?realm=<id>.
import React from 'react';
import { createRoot } from 'react-dom/client';
import { RealmHost } from './host.js';
import { loadRealm } from '../realms/registry.js';
import Panel from '../ui/Panel.jsx';
import { useGame } from '../store.js';

export function mountRealms(element, { id = 'hub', params = new URLSearchParams(location.search) } = {}) {
  const stage = document.createElement('div'), overlay = document.createElement('div'); overlay.className = 'ui-layer'; overlay.style.zIndex = 60; element.append(stage, overlay);
  const root = createRoot(overlay); root.render(<Panel />);
  const flags = { debug: params.get('debug') === '1', difficulty: params.get('difficulty') || undefined, quality: params.get('quality') || undefined, intro: params.get('intro') === '1' };
  const host = new RealmHost({ container: stage, load: loadRealm, onPortfolio: (p = 'about') => useGame.getState().openPanel(p), onExit: (result, from) => (from === 'hub' ? location.assign('/') : host.run('hub', { from, result, quality: flags.quality })) });
  host.run(id, flags);
  return { host, unmount: () => { host.dispose(); root.unmount(); element.replaceChildren(); } };
}
