import React, { useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { input } from '../input.js';
import { useGame } from '../store.js';

export default function Adventurer() {
  const { scene } = useGLTF('/models/characters/wayfarer.glb');
  const { model, limbs } = useMemo(() => {
    const model = scene.clone(true);
    model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return { model, limbs: ['armL', 'armR', 'legL', 'legR'].map((n) => model.getObjectByName(n)) };
  }, [scene]);
  useFrame(({ clock }, dt) => {
    const s = useGame.getState();
    const moving = s.started && !s.inDialogue() && (input.forward || input.strafe);
    const swing = moving ? Math.sin(clock.elapsedTime * 10) * .48 : 0;
    limbs.forEach((limb, i) => {
      if (limb) limb.rotation.x += (swing * (i === 0 || i === 3 ? 1 : -1) - limb.rotation.x) * Math.min(1, dt * 14);
    });
  });
  return <group><primitive object={model} /><pointLight position={[.43, .6, .15]} color="#ffc16b" intensity={2} distance={4} /></group>;
}
