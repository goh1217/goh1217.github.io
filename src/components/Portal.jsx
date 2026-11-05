import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { useGame } from '../store.js';

// The town-side door for an enter-able building. Stands at npc.position.
// Walk up + press E / tap to load that NPC's interior.
export default function Portal({ npc }) {
  const ringRef = useRef();
  const nearbyNpcId = useGame((s) => s.nearbyNpcId);
  const enterInterior = useGame((s) => s.enterInterior);
  const visited = useGame((s) => s.visited[npc.id]);
  const isNear = nearbyNpcId === `portal:${npc.id}`;
  const label = npc.interior?.label || npc.name;

  useFrame((_, dt) => {
    if (ringRef.current) ringRef.current.rotation.z += dt * 0.8;
  });

  return (
    <group position={npc.position}>
      {/* archway */}
      {[-1.6, 1.6].map((x) => (
        <mesh key={x} castShadow position={[x, 1.6, 0]}>
          <boxGeometry args={[0.5, 3.2, 0.5]} />
          <meshStandardMaterial color="#2b2b3a" />
        </mesh>
      ))}
      <mesh castShadow position={[0, 3.4, 0]}>
        <boxGeometry args={[4, 0.5, 0.5]} />
        <meshStandardMaterial color={npc.accent} emissive={npc.accent} emissiveIntensity={0.4} />
      </mesh>

      {/* glowing entry pad */}
      <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[1.5, 32]} />
        <meshStandardMaterial color={npc.accent} emissive={npc.accent} emissiveIntensity={isNear ? 1.2 : 0.5} transparent opacity={0.8} />
      </mesh>
      <mesh ref={ringRef} position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.1, 1.4, 24]} />
        <meshStandardMaterial color="#ffffff" emissive="#ffffff" emissiveIntensity={0.6} transparent opacity={0.5} />
      </mesh>
      <pointLight position={[0, 1, 0]} distance={6} intensity={isNear ? 8 : 4} color={npc.accent} />

      <Html position={[0, 4.1, 0]} center distanceFactor={11} zIndexRange={[10, 0]}>
        <div className={`nametag ${isNear ? 'near' : ''}`} style={{ '--accent': npc.accent }}>
          <span className="nametag-name">{visited ? '✓ ' : '🚪 '}{label}</span>
          {isNear && <span className="nametag-prompt">Press E / tap — enter</span>}
        </div>
      </Html>

      {isNear && (
        <mesh position={[0, 1.5, 0]} onClick={(e) => { e.stopPropagation(); enterInterior(npc.id); }}>
          <boxGeometry args={[3.2, 3.2, 1]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
}
