import { create } from 'zustand';
import { NPCS } from './config/world.js';
import { HORROR, SEALS } from './config/horror.js';

import { HUB_LINES } from './hub/state.js';

const npcById = Object.fromEntries(NPCS.map((n) => [n.id, n]));

function nodeOf(npcId, nodeId) {
  return (useGame.getState().hub && HUB_LINES[npcId]?.[nodeId]) || npcById[npcId]?.dialogue?.[nodeId];
}

export const useGame = create((set, get) => ({
  started: false,
  mapId: 'horror',
  horrorSeals: {},
  horrorHint: 'Find the three floating seals, then visit the archive before the manor. Follow the path north.',
  travel: (mapId) => {
    if (!['horror', 'village'].includes(mapId)) return;
    set({ mapId, interiorId: null, pendingTeleport: mapId === 'horror' ? HORROR.spawn : [0, 0, 12],
      nearbyNpcId: null, activeNpcId: null, nodeId: null, lineIndex: 0, panel: null, fadeKey: Date.now() });
  },
  activateHorror: (id) => {
    const s = get();
    if (!s.started || s.mapId !== 'horror' || s.inDialogue() || s.nearbyNpcId !== id) return;
    const seal = SEALS.find((item) => item.id === id);
    if (seal) {
      const horrorSeals = { ...s.horrorSeals, [id]: true };
      set({ horrorSeals, horrorHint: Object.keys(horrorSeals).length === 3
        ? 'All three seals are lit. The archive awaits at the end of the central path.' : seal.hint });
    } else if (id === 'horror:archive') {
      if (Object.keys(s.horrorSeals).length === 3) {
        set({ panel: 'project:safelah', horrorHint: 'Archive restored. SafeLah protects people from hidden threats in the real world. Explore the journal for more projects.' });
      } else set({ horrorHint: 'The archive is sealed. Find all three lights in the gardens. You can also read SafeLah directly in the Portfolio menu.' });
    }
  },
  loadingProgress: 0,

  nearbyNpcId: null, // NPC the player can interact with
  activeNpcId: null, // NPC currently in dialogue
  nodeId: null,
  lineIndex: 0,
  panel: null, // 'project:bizview' | 'skills' | 'contact' | null
  visited: {}, // { npcId: true }

  interiorId: null, // null = town; otherwise the npc id whose interior we're inside
  pendingTeleport: null, // [x,y,z] the Player should snap to
  fadeKey: 0, // bump to re-trigger the screen fade

  enterInterior: (id) => {
    const npc = npcById[id];
    if (!npc?.interior) return;
    set({
      interiorId: id,
      pendingTeleport: npc.interior.playerSpawn || [0, 0, 8],
      fadeKey: Date.now(),
      nearbyNpcId: null,
      activeNpcId: null,
      nodeId: null,
    });
  },
  exitInterior: () => {
    const id = get().interiorId;
    const npc = id ? npcById[id] : null;
    set({
      interiorId: null,
      pendingTeleport: npc ? [npc.position[0], 0, npc.position[2] + 3] : [0, 0, 12],
      fadeKey: Date.now(),
      nearbyNpcId: null,
      panel: null,
    });
  },
  consumeTeleport: () => {
    const t = get().pendingTeleport;
    if (t) set({ pendingTeleport: null });
    return t;
  },

  start: () => set({ started: true }),
  setProgress: (p) => set({ loadingProgress: p }),
  setNearby: (id) => set((s) => (s.nearbyNpcId === id ? s : { nearbyNpcId: id })),

  inDialogue: () => get().activeNpcId !== null || get().panel !== null,

  startDialogue: (npcId, nodeId = 'start') => {
    if (get().activeNpcId || get().panel) return;
    set({ activeNpcId: npcId, nodeId, lineIndex: 0, nearbyNpcId: npcId });
  },

  // Advance one line; when lines run out, resolve the node (unless it offers choices).
  advance: () => {
    const { activeNpcId, nodeId, lineIndex } = get();
    if (!activeNpcId) return;
    const node = nodeOf(activeNpcId, nodeId);
    if (!node) return get().closeDialogue();
    if (lineIndex < node.lines.length - 1) {
      set({ lineIndex: lineIndex + 1 });
      return;
    }
    // last line reached
    if (node.choices && node.choices.length) return; // wait for a choice
    get().resolveNode(node);
  },

  choose: (nextNodeId) => {
    set({ nodeId: nextNodeId, lineIndex: 0 });
  },

  resolveNode: (node) => {
    if (node.next) return set({ nodeId: node.next, lineIndex: 0 });
    // terminal: maybe open a panel, then end
    const { activeNpcId } = get();
    if (node.panel) {
      set((s) => ({
        panel: node.panel,
        activeNpcId: null,
        nodeId: null,
        visited: { ...s.visited, [activeNpcId]: true },
      }));
      return;
    }
    get().closeDialogue();
  },

  closeDialogue: () =>
    set((s) => ({
      visited: s.activeNpcId ? { ...s.visited, [s.activeNpcId]: true } : s.visited,
      activeNpcId: null,
      nodeId: null,
      lineIndex: 0,
    })),

  // ---- the new hub (src/hub). hub: null outside it; gate: the portal card on screen
  hub: null,
  gate: null,
  setHub: (hub) => set({ hub }),
  setGate: (gate) => set({ gate }),
  pickGate: (sel) => set((s) => (s.gate ? { gate: { ...s.gate, sel: (sel + s.gate.difficulties.length) % (s.gate.difficulties.length || 1) } } : s)),

  openPanel: (panel) => set({ panel }),
  closePanel: () => set({ panel: null }),
}));

export { npcById, nodeOf };
