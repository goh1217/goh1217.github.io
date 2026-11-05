import React, { Suspense } from 'react';
import { Html } from '@react-three/drei';
import NormalizedModel from './NormalizedModel.jsx';
import { STATUE } from '../config/world.js';
import { useGame } from '../store.js';

// Centerpiece at the spawn / "born place". Shows your statue model when provided,
// otherwise a placeholder figure on a stone pedestal. Interacting opens the
// personal-info panel (STATUE.panel). Edit STATUE in world.js.
export default function Statue() {
  const { position, heightHint, label, model, yaw = 0, name } = STATUE;
  const nearbyNpcId = useGame((s) => s.nearbyNpcId);
  const activeNpcId = useGame((s) => s.activeNpcId);
  const openPanel = useGame((s) => s.openPanel);
  const isNearby = nearbyNpcId === 'statue' && activeNpcId === null;

  return (
    <group position={position}>
      {/* stone pedestal */}
      <mesh receiveShadow castShadow position={[0, 0.3, 0]}>
        <cylinderGeometry args={[1.6, 1.9, 0.6, 24]} />
        <meshStandardMaterial color="#9a958c" />
      </mesh>
      <mesh receiveShadow castShadow position={[0, 0.75, 0]}>
        <cylinderGeometry args={[1.3, 1.5, 0.3, 24]} />
        <meshStandardMaterial color="#b8b2a7" />
      </mesh>

      {/* the statue itself */}
      <group position={[0, 0.9, 0]}>
        {model ? (
          <Suspense fallback={null}>
            <NormalizedModel url={model} heightHint={heightHint} yaw={yaw} />
          </Suspense>
        ) : (
          <group>
            <mesh castShadow position={[0, heightHint * 0.45, 0]}>
              <capsuleGeometry args={[0.32, heightHint * 0.5, 6, 12]} />
              <meshStandardMaterial color="#d4af37" metalness={0.7} roughness={0.3} />
            </mesh>
            <mesh castShadow position={[0, heightHint * 0.9, 0]}>
              <sphereGeometry args={[0.28, 16, 16]} />
              <meshStandardMaterial color="#d4af37" metalness={0.7} roughness={0.3} />
            </mesh>
          </group>
        )}
      </group>

      {/* plaque + interact prompt */}
      <Html position={[0, heightHint + 1.7, 0]} center distanceFactor={12} zIndexRange={[10, 0]}>
        <div className="statue-plaque">
          {label}
          {isNearby && <div className="statue-prompt">Press E / tap — view profile</div>}
        </div>
      </Html>

      {/* tap target when nearby */}
      {isNearby && (
        <mesh
          position={[0, heightHint * 0.6 + 0.9, 0]}
          onClick={(e) => {
            e.stopPropagation();
            openPanel('about');
          }}
        >
          <boxGeometry args={[2, heightHint, 2]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
}
