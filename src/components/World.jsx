import React, { useMemo } from 'react';
import { Sky, Clouds, Cloud } from '@react-three/drei';
import * as THREE from 'three';
import { WORLD, NPCS } from '../config/world.js';
import Statue from './Statue.jsx';
import Portal from './Portal.jsx';

// ---- small procedural props -------------------------------------------------
function Tree({ position, scale = 1 }) {
  return (
    <group position={position} scale={scale}>
      <mesh castShadow position={[0, 0.6, 0]}>
        <cylinderGeometry args={[0.12, 0.16, 1.2, 6]} />
        <meshStandardMaterial color="#7a5230" />
      </mesh>
      <mesh castShadow position={[0, 1.5, 0]}>
        <coneGeometry args={[0.7, 1.4, 7]} />
        <meshStandardMaterial color="#3f8a4d" />
      </mesh>
      <mesh castShadow position={[0, 2.1, 0]}>
        <coneGeometry args={[0.55, 1.1, 7]} />
        <meshStandardMaterial color="#4a9d59" />
      </mesh>
    </group>
  );
}

function Lamp({ position }) {
  return (
    <group position={position}>
      <mesh position={[0, 1.1, 0]}>
        <cylinderGeometry args={[0.06, 0.08, 2.2, 6]} />
        <meshStandardMaterial color="#444" />
      </mesh>
      <mesh position={[0, 2.3, 0]}>
        <sphereGeometry args={[0.18, 12, 12]} />
        <meshStandardMaterial color="#fff3b0" emissive="#ffcc55" emissiveIntensity={1.4} />
      </mesh>
      <pointLight position={[0, 2.3, 0]} distance={7} intensity={6} color="#ffd27f" />
    </group>
  );
}

// A simple themed building (box body + pyramid roof + accent banner).
function Building({ position, color = '#cdb89a', roof = '#8a4b3a', w = 6, d = 6, h = 4, accent }) {
  return (
    <group position={position}>
      <mesh castShadow receiveShadow position={[0, h / 2, 0]}>
        <boxGeometry args={[w, h, d]} />
        <meshStandardMaterial color={color} />
      </mesh>
      <mesh castShadow position={[0, h + Math.min(w, d) * 0.28, 0]} rotation={[0, Math.PI / 4, 0]}>
        <coneGeometry args={[Math.max(w, d) * 0.72, Math.min(w, d) * 0.55, 4]} />
        <meshStandardMaterial color={roof} />
      </mesh>
      {accent && (
        <mesh position={[0, h * 0.55, d / 2 + 0.05]}>
          <planeGeometry args={[w * 0.5, 0.5]} />
          <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={0.4} />
        </mesh>
      )}
    </group>
  );
}

function GateArch({ position }) {
  return (
    <group position={position}>
      {[-2.6, 2.6].map((x) => (
        <mesh key={x} castShadow position={[x, 2.5, 0]}>
          <boxGeometry args={[0.9, 5, 0.9]} />
          <meshStandardMaterial color="#6b5b95" />
        </mesh>
      ))}
      <mesh castShadow position={[0, 5.2, 0]}>
        <boxGeometry args={[6.8, 0.9, 1.1]} />
        <meshStandardMaterial color="#7209b7" emissive="#7209b7" emissiveIntensity={0.25} />
      </mesh>
    </group>
  );
}

// Colored ground pad marking each zone
function ZonePad({ position, color }) {
  return (
    <mesh position={[position[0], 0.02, position[2]]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <circleGeometry args={[3.2, 32]} />
      <meshStandardMaterial color={color} transparent opacity={0.35} />
    </mesh>
  );
}

export default function World() {
  const half = WORLD.size / 2;

  const trees = useMemo(() => {
    const arr = [];
    for (let i = 0; i < 60; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = half - 2 - Math.random() * 8; // ring them near the border
      arr.push([Math.cos(a) * r, 0, Math.sin(a) * r, 0.8 + Math.random() * 0.7]);
    }
    return arr;
  }, [half]);

  return (
    <>
      <Sky sunPosition={[20, 30, 10]} turbidity={6} rayleigh={1.2} />
      <fog attach="fog" args={[WORLD.fogColor, 30, half + 18]} />

      {/* Drifting clouds — no model needed (drei volumetric clouds) */}
      <Clouds material={THREE.MeshBasicMaterial} position={[0, 22, 0]}>
        <Cloud seed={1} bounds={[18, 3, 18]} volume={7} color="#ffffff" opacity={0.55} speed={0.2} position={[-16, 0, -10]} />
        <Cloud seed={2} bounds={[20, 3, 20]} volume={8} color="#f3f7ff" opacity={0.5} speed={0.15} position={[14, 2, 8]} />
        <Cloud seed={3} bounds={[16, 3, 16]} volume={6} color="#ffffff" opacity={0.5} speed={0.18} position={[2, -1, 18]} />
        <Cloud seed={4} bounds={[22, 3, 22]} volume={9} color="#eef4ff" opacity={0.45} speed={0.12} position={[-10, 1, 16]} />
      </Clouds>

      <hemisphereLight args={['#bfe3ff', '#6b7a52', 0.8]} />
      <ambientLight intensity={0.35} />
      <directionalLight
        position={[18, 28, 12]}
        intensity={1.6}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-half}
        shadow-camera-right={half}
        shadow-camera-top={half}
        shadow-camera-bottom={-half}
        shadow-camera-far={80}
      />

      {/* Ground */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[WORLD.size, WORLD.size]} />
        <meshStandardMaterial color="#6aa84f" />
      </mesh>

      {/* Central crossroads path */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]} receiveShadow>
        <planeGeometry args={[5, WORLD.size]} />
        <meshStandardMaterial color="#cbb58c" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]} receiveShadow>
        <planeGeometry args={[WORLD.size, 5]} />
        <meshStandardMaterial color="#cbb58c" />
      </mesh>

      {/* Zone pads under each NPC */}
      {NPCS.map((n) => (
        <ZonePad key={n.id} position={n.position} color={n.accent} />
      ))}

      {/* Themed buildings */}
      <Building position={[-18, 0, -22]} color="#e8e0cf" roof="#b5179e" w={8} d={6} h={4.5} accent="#b5179e" />
      <Building position={[18, 0, -22]} color="#efe3e3" roof="#f72585" w={8} d={6} h={4.5} accent="#f72585" />
      <Building position={[27, 0, 2]} color="#d9c4a0" roof="#ff8800" w={6} d={6} h={4} accent="#ff8800" />
      {/* doorways into enter-able interiors */}
      {NPCS.filter((n) => n.interior).map((n) => (
        <Portal key={n.id} npc={n} />
      ))}

      {/* project kiosks — one per project NPC that isn't an enter-able interior */}
      {NPCS.filter((n) => n.id.startsWith('proj_') && !n.interior).map((n) => (
        <Building
          key={n.id}
          position={[n.position[0], 0, n.position[2] + 3]}
          color="#cdb89a"
          roof={n.accent}
          w={3.5}
          d={3}
          h={2.6}
          accent={n.accent}
        />
      ))}
      <GateArch position={[0, 0, 29]} />

      {/* Centerpiece statue at the spawn / born place */}
      <Statue />

      {/* Props */}
      {trees.map((t, i) => (
        <Tree key={i} position={[t[0], 0, t[2]]} scale={t[3]} />
      ))}
      {[[-3, 3], [3, 3], [-3, -3], [3, -3], [0, 12], [0, 22]].map(([x, z], i) => (
        <Lamp key={i} position={[x, 0, z]} />
      ))}

      {/* Invisible border walls handled in Player via clamping */}
    </>
  );
}
