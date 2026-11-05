import React, { useState } from 'react';
import { useGame } from '../store.js';
import { NPCS, PROFILE } from '../config/world.js';

export default function HUD() {
  const visited = useGame((s) => s.visited);
  const count = Object.keys(visited).length;
  const [showHelp, setShowHelp] = useState(false);

  return (
    <>
      <div className="hud-top-left">
        <button className="hud-pill" onClick={() => setShowHelp((v) => !v)}>
          ❔ Controls
        </button>
        {showHelp && (
          <div className="help-card">
            <strong>How to play</strong>
            <ul>
              <li><b>WASD</b> / arrows — walk</li>
              <li><b>Drag mouse</b> — look around</li>
              <li><b>E / Space / click</b> — talk & continue</li>
              <li>On phone: <b>joystick</b> + <b>tap</b></li>
            </ul>
            <p>Talk to all {NPCS.length} characters to learn about Chang Zhe.</p>
          </div>
        )}
      </div>

      <div className="hud-top-right">
        <div className="hud-pill counter">
          Met {count}/{NPCS.length}
        </div>
        <a className="hud-pill link" href={PROFILE.classicSite}>
          Back to portfolio →
        </a>
      </div>
    </>
  );
}
