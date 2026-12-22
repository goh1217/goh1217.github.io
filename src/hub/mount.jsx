// Puts the realm host and the React overlay (panels, dialogue, portal card) on the page and decides what comes after each realm.
import React from 'react';
import { createRoot } from 'react-dom/client';
import { RealmHost } from '../engine/host.js';
import { loadRealm } from '../realms/registry.js';
import Panel from '../ui/Panel.jsx';
import DialogueBox from '../ui/DialogueBox.jsx';
import HubOverlay from '../ui/HubOverlay.jsx';
import { useGame } from '../store.js';

/** Realms that failed while starting in this visit: their gate stays sealed. id -> message */
export const broken = {};

export function mountRealms(element, { id = 'hub', params = new URLSearchParams(location.search) } = {}) {
  const stage = document.createElement('div'), overlay = document.createElement('div'); overlay.className = 'ui-layer'; overlay.style.zIndex = 60; element.append(stage, overlay);
  const flags = { debug: params.get('debug') === '1', difficulty: params.get('difficulty') || undefined, quality: params.get('quality') || undefined, intro: params.get('intro') === '1' }, keep = { debug: flags.debug, quality: flags.quality };
  const game = useGame.getState; let auto = false, throughGate = false, host;
  // Registered before the host's own listener: an open panel owns the keyboard.
  const keys = (e) => { if (!game().panel) return; e.stopImmediatePropagation(); if (e.code === 'Escape') { e.preventDefault(); game().closePanel(); } };
  window.addEventListener('keydown', keys, true);
  const root = createRoot(overlay); root.render(<><DialogueBox /><HubOverlay /><Panel /></>);
  const home = (extra) => { throughGate = false; host.run('hub', { ...keep, ...extra }); };
  try {
    host = new RealmHost({ container: stage, load: loadRealm, onPortfolio: (p) => game().openPanel(p || 'menu'),
      onExit: (result, from) => { const next = host.next; host.next = null; if (from !== 'hub') return home({ from, result }); if (!next) return location.assign('/'); throughGate = true; host.seen = null; host.run(next.id, { ...keep, difficulty: next.difficulty }); } });
  } catch (e) { window.removeEventListener('keydown', keys, true); root.unmount(); element.replaceChildren(); throw e; }
  // The hub never captures the mouse, so the Portfolio button is always a real click away. Drag looks around.
  const lock = host.input.lockPointer.bind(host.input); host.input.lockPointer = () => { if (host.id === 'hub') host.input.dragMode = true; else lock(); };
  // A realm that breaks on the way in sends you back to the hub and its gate seals, instead of leaving an error page.
  const showError = host.ui.error.bind(host.ui); host.ui.error = (msg, retry) => { if (!throughGate || host.id === 'hub' || host.lost) return showError(msg, retry); broken[host.id] = String(msg); home({ from: host.id, failed: String(msg) }); };
  // Opening any panel pauses the world; closing it carries on where you were.
  const off = useGame.subscribe((s, was) => { if (s.panel && !was.panel && host.playing) { auto = true; host.pause(); } else if (!s.panel && was.panel) { if (auto && host.paused) host.resume(); auto = false; } if (s.panel && s.panel !== was.panel) (host.seen ||= new Set()).add(s.panel); });
  host.portfolio = (panel) => host.onPortfolio(panel);
  host.run(id, flags);
  return { host, unmount: () => { off(); window.removeEventListener('keydown', keys, true); host.dispose(); root.unmount(); element.replaceChildren(); } };
}
