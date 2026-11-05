import React, { Suspense, useEffect } from 'react';
import { Canvas } from '@react-three/fiber';
import World from './components/World.jsx';
import HorrorWorld from './components/HorrorWorld.jsx';
import ExpeditionHUD from './ui/ExpeditionHUD.jsx';
import Interior from './components/Interior.jsx';
import Player from './components/Player.jsx';
import NPC from './components/NPC.jsx';
import DialogueBox from './ui/DialogueBox.jsx';
import Panel from './ui/Panel.jsx';
import HUD from './ui/HUD.jsx';
import StartScreen from './ui/StartScreen.jsx';
import Loader from './ui/Loader.jsx';
import TouchControls from './ui/TouchControls.jsx';
import Fade from './ui/Fade.jsx';
import InteriorBar from './ui/InteriorBar.jsx';
import { NPCS } from './config/world.js';
import { installInput } from './input.js';
import { useGame } from './store.js';

const TOWN_NPCS = NPCS.filter((n) => !n.interior);

export default function App() {
  const started = useGame((s) => s.started);
  const interiorId = useGame((s) => s.interiorId);
  const mapId = useGame((s) => s.mapId);

  useEffect(() => {
    const onInteract = () => {
      const s = useGame.getState();
      if (!s.started || s.panel) return;
      if (s.activeNpcId) return s.advance();
      const near = s.nearbyNpcId;
      if (!near) return;
      if (near.startsWith('horror:')) return s.activateHorror(near);
      if (near === 'statue') s.openPanel('about');
      else if (near === 'exit') s.exitInterior();
      else if (near.startsWith('portal:')) s.enterInterior(near.slice(7));
      else s.startDialogue(near);
    };
    return installInput(() => useGame.getState().inDialogue(), onInteract);
  }, []);

  return (
    <div className="app">
      <Canvas shadows camera={{ fov: 55, near: 0.1, far: 200, position: [0, 6, -10] }}
        fallback={<p style={{ padding: '2rem', color: '#fff', background: '#0b191f' }}>This browser cannot display the 3D world. Use “Read portfolio” to explore my work.</p>}>
        <Suspense fallback={null}>
          {mapId === 'horror' ? <HorrorWorld /> : interiorId ? (
            <Interior id={interiorId} />
          ) : (
            <>
              <color attach="background" args={['#cfe8ff']} />
              <World />
              {TOWN_NPCS.map((npc) => (
                <NPC key={npc.id} npc={npc} />
              ))}
            </>
          )}
        </Suspense>
        <Player />
      </Canvas>

      <div className="ui-layer">
        <Loader />
        <Fade />
        {!started && <StartScreen />}
        {started && (
          <>
            {mapId !== 'horror' && <HUD />}
            <ExpeditionHUD />
            {interiorId && <InteriorBar />}
            <DialogueBox />
            <Panel />
            <TouchControls />
          </>
        )}
      </div>
    </div>
  );
}
