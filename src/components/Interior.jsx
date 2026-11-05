import React, { useRef, useEffect, Suspense } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import NormalizedModel from './NormalizedModel.jsx';
import NPC from './NPC.jsx';
import { npcById } from '../store.js';
import { useGame } from '../store.js';
import { sceneRefs } from '../sceneRefs.js';
import { groundY } from '../floor.js';

function ExitPad({ position, accent = '#ffffff' }) {
  const groupRef = useRef();
  const ringRef = useRef();
  const nearbyNpcId = useGame((s) => s.nearbyNpcId);
  const exitInterior = useGame((s) => s.exitInterior);
  const isNear = nearbyNpcId === 'exit';
  useFrame((_, dt) => {
    if (ringRef.current) ringRef.current.rotation.z += dt * 1.2;
    if (groupRef.current && sceneRefs.interiorRoot) {
      groupRef.current.position.y = groundY(position[0], position[2], sceneRefs.interiorRoot, 0);
    }
  });
  return (
    <group ref={groupRef} position={position}>
      <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[1.3, 32]} />
        <meshStandardMaterial color="#ffd166" emissive="#ffd166" emissiveIntensity={isNear ? 1.2 : 0.5} transparent opacity={0.8} />
      </mesh>
      <mesh ref={ringRef} position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.9, 1.2, 24]} />
        <meshStandardMaterial color="#fff" emissive="#fff" emissiveIntensity={0.8} transparent opacity={0.6} />
      </mesh>
      <pointLight position={[0, 1.5, 0]} distance={6} intensity={6} color="#ffd166" />
      <Html position={[0, 2.4, 0]} center distanceFactor={11} zIndexRange={[10, 0]}>
        <div className={`nametag ${isNear ? 'near' : ''}`} style={{ '--accent': '#ffd166' }}>
          <span className="nametag-name">🚪 Exit</span>
          {isNear && <span className="nametag-prompt">Press E / tap — leave</span>}
        </div>
      </Html>
      {isNear && (
        <mesh position={[0, 1, 0]} onClick={(e) => { e.stopPropagation(); exitInterior(); }}>
          <boxGeometry args={[2.6, 2, 2.6]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
}

export default function Interior({ id }) {
  const modelRef = useRef();
  const npc = npcById[id];

  useEffect(() => {
    sceneRefs.interiorRoot = modelRef.current;
    return () => {
      sceneRefs.interiorRoot = null;
    };
  }, [id]);

  if (!npc?.interior) return null;
  const it = npc.interior;
  const spawn = it.playerSpawn || [0, 0, 8];
  const exitPos = it.exit || [spawn[0], 0, spawn[2] + 2];

  return (
    <>
      <color attach="background" args={['#0c0d16']} />
      <fog attach="fog" args={['#0c0d16', 18, 60]} />

      {/* indoor lighting */}
      <ambientLight intensity={0.55} />
      <hemisphereLight args={['#cfd8ff', '#30303a', 0.5]} />
      <pointLight position={[0, 8, 0]} intensity={40} distance={50} color="#fff2dd" castShadow />
      <pointLight position={[8, 5, 8]} intensity={18} distance={40} color={npc.accent} />
      <pointLight position={[-8, 5, -8]} intensity={18} distance={40} color="#8fb7ff" />

      {/* catch-floor under the room in case the model has gaps */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[120, 120]} />
        <meshStandardMaterial color="#15151f" />
      </mesh>

      {/* the interior model (Player raycasts against this to find the floor) */}
      <group ref={modelRef}>
        <Suspense fallback={null}>
          <NormalizedModel url={it.model} footprint={it.footprint || 26} yaw={it.yaw || 0} />
        </Suspense>
      </group>

      {/* the character inside (grounded to the room floor) */}
      <NPC npc={npc} position={it.npcPos || [0, 0, -3]} idleYaw={it.npcYaw || 0} grounded />

      <ExitPad position={exitPos} accent={npc.accent} />
    </>
  );
}
