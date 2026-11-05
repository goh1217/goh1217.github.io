import React from 'react';
import { useGame, npcById } from '../store.js';

export default function InteriorBar() {
  const interiorId = useGame((s) => s.interiorId);
  const exitInterior = useGame((s) => s.exitInterior);
  const npc = interiorId ? npcById[interiorId] : null;
  const label = npc?.interior?.label || npc?.name || '';
  return (
    <div className="interior-bar">
      <span className="interior-label">🏛️ Inside: {label}</span>
      <button className="interior-exit" onClick={exitInterior}>
        Exit building ✕
      </button>
    </div>
  );
}
