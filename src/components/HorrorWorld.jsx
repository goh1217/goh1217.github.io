import React, { useMemo, useRef } from 'react';
import { useGLTF, Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { HORROR_INTERACTABLES } from '../config/horror.js';
import { useGame } from '../store.js';

function Seal({ item }) {
  const ref = useRef();
  const nearby = useGame((s) => s.nearbyNpcId === item.id);
  const lit = useGame((s) => !!s.horrorSeals[item.id]);
  const complete = useGame((s) => Object.keys(s.horrorSeals).length === 3);
  const archive = item.id === 'horror:archive';
  const color = (lit || (archive && complete)) ? '#f8ce83' : '#72e4d1';
  useFrame(({ clock }) => {
    if (ref.current) {
      ref.current.rotation.y = clock.elapsedTime * .6;
      ref.current.position.y = 1.55 + Math.sin(clock.elapsedTime * 1.8) * .12;
    }
  });
  return (
    <group position={item.position}>
      <mesh ref={ref} onClick={(e) => {
        e.stopPropagation();
        const s = useGame.getState();
        if (s.started && nearby && !s.inDialogue()) s.activateHorror(item.id);
      }}>
        <octahedronGeometry args={[archive ? .42 : .27]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.5} wireframe={archive && !complete} />
      </mesh>
      <pointLight position={[0, 1.7, 0]} color={color} intensity={lit ? 9 : 4} distance={5} />
      {nearby && <Html position={[0, 2.5, 0]} center zIndexRange={[5, 0]}>
        <div className="horror-tag">{archive ? 'The archive' : `${item.name} seal`}{lit ? ' · lit' : ''}<small>Press E or use Interact</small></div>
      </Html>}
    </group>
  );
}

export default function HorrorWorld() {
  const { scene } = useGLTF('/models/environment/hollowbrook-courtyard.glb');
  const model = useMemo(() => {
    const clone = scene.clone(true);
    clone.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return clone;
  }, [scene]);
  return <>
    <color attach="background" args={['#111f29']} />
    <fog attach="fog" args={['#162933', 14, 48]} />
    <hemisphereLight args={['#a9c9dd', '#364439', 1.2]} />
    <directionalLight position={[-12, 23, -5]} color="#b0d2ee" intensity={2.1} castShadow
      shadow-mapSize={[1024, 1024]} shadow-camera-left={-24} shadow-camera-right={24}
      shadow-camera-top={24} shadow-camera-bottom={-24} shadow-camera-far={65} shadow-bias={-.001} />
    <mesh position={[17, 25, -35]}><sphereGeometry args={[2.2, 24, 16]} /><meshBasicMaterial color="#d2e7dd" fog={false} /></mesh>
    <primitive object={model} />
    {[[-5, 2.7, 12], [5, 2.7, 6], [-5, 2.7, -1], [5, 2.7, -7]].map((p, i) =>
      <pointLight key={i} position={p} color="#ffb65a" intensity={15} distance={9} />)}
    <pointLight position={[0, 5, -9]} color="#69cdbb" intensity={32} distance={15} />
    {HORROR_INTERACTABLES.map((item) => <Seal key={item.id} item={item} />)}
  </>;
}
