import React, { useRef, useMemo, useEffect } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { useGame } from '../store.js';
import { playerState } from '../playerState.js';
import NormalizedModel from './NormalizedModel.jsx';
import { sceneRefs } from '../sceneRefs.js';
import { groundY } from '../floor.js';

// Procedural placeholder when no model is assigned yet (Forgemaster, Keeper).
function PlaceholderTotem({ accent, heightHint }) {
  const ref = useRef();
  useFrame((_, dt) => {
    if (ref.current) ref.current.rotation.y += dt * 0.6;
  });
  return (
    <group ref={ref}>
      <mesh position={[0, heightHint * 0.5, 0]} castShadow>
        <octahedronGeometry args={[heightHint * 0.35, 0]} />
        <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={0.6} flatShading />
      </mesh>
      <mesh position={[0, heightHint * 0.05, 0]}>
        <cylinderGeometry args={[0.5, 0.7, 0.3, 6]} />
        <meshStandardMaterial color="#333" />
      </mesh>
      <pointLight position={[0, heightHint * 0.6, 0]} distance={5} intensity={4} color={accent} />
    </group>
  );
}

export default function NPC({ npc, position = npc.position, idleYaw = 0, grounded = false }) {
  const rootRef = useRef(); // the whole NPC (gets grounded to the floor inside interiors)
  const charRef = useRef(); // only the CHARACTER bobs/turns
  const nearbyNpcId = useGame((s) => s.nearbyNpcId);
  const activeNpcId = useGame((s) => s.activeNpcId);
  const visited = useGame((s) => s.visited[npc.id]);
  const startDialogue = useGame((s) => s.startDialogue);

  const isNearby = nearbyNpcId === npc.id && activeNpcId === null;
  const isActive = activeNpcId === npc.id;

  const tmp = useMemo(() => new THREE.Vector3(), []);

  useFrame((state) => {
    const c = charRef.current;
    if (!c) return;

    // stand the character on the real interior floor
    if (grounded && rootRef.current && sceneRefs.interiorRoot) {
      rootRef.current.position.y = groundY(position[0], position[2], sceneRefs.interiorRoot, 0);
    }
    const t = state.clock.elapsedTime;
    // idle breathing bob (+ stronger when talking) — local offset
    const amp = isActive ? 0.12 : 0.05;
    c.position.y = Math.sin(t * (isActive ? 4 : 1.6)) * amp;

    // turn to face the player when nearby/talking, else return to idle facing
    let targetYaw = idleYaw;
    if (isNearby || isActive) {
      tmp.set(playerState.pos.x - position[0], 0, playerState.pos.z - position[2]);
      targetYaw = Math.atan2(tmp.x, tmp.z);
    }
    let diff = targetYaw - c.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    c.rotation.y += diff * 0.08;
  });

  return (
    <group ref={rootRef} position={position}>
      {/* the character (bobs + turns to face you) */}
      <group ref={charRef}>
        {npc.model ? (
          <NormalizedModel url={npc.model} heightHint={npc.heightHint} yaw={npc.yaw || 0} />
        ) : (
          <PlaceholderTotem accent={npc.accent} heightHint={npc.heightHint} />
        )}
      </group>

      <Html position={[0, npc.heightHint + 0.6, 0]} center distanceFactor={10} zIndexRange={[10, 0]}>
        <div className={`nametag ${isNearby ? 'near' : ''}`} style={{ '--accent': npc.accent }}>
          <span className="nametag-name">
            {visited ? '✓ ' : ''}
            {npc.name}
          </span>
          {isNearby && <span className="nametag-prompt">Press E / tap</span>}
        </div>
      </Html>

      {/* clickable proximity zone (tap to talk on mobile) */}
      {isNearby && (
        <mesh
          position={[0, npc.heightHint * 0.5, 0]}
          onClick={(e) => {
            e.stopPropagation();
            startDialogue(npc.id);
          }}
        >
          <boxGeometry args={[2, npc.heightHint, 2]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
}
