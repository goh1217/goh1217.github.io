import React, { useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';

// Loads a GLB and auto-scales it, grounded (feet at y=0) and centered on x/z.
// - heightHint: scale so the model is this many metres TALL (characters/statue)
// - footprint:  scale so the larger horizontal (x/z) extent is this many metres (buildings)
// Optional yaw rotation (radians) to fix models that face the wrong way.
export default function NormalizedModel({ url, heightHint = 2.2, footprint = 0, yaw = 0 }) {
  const { scene } = useGLTF(url, true); // draco enabled
  const cloned = useMemo(() => {
    const clone = scene.clone(true);
    clone.updateMatrixWorld(true); // ensure correct bounds on the detached clone
    const box = new THREE.Box3().setFromObject(clone);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);
    const scale = footprint
      ? footprint / (Math.max(size.x, size.z) || 1)
      : heightHint / (size.y || 1);
    clone.scale.setScalar(scale);
    clone.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
    clone.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.frustumCulled = false;
      }
    });
    return clone;
  }, [scene, heightHint]);

  return (
    <group rotation={[0, yaw, 0]}>
      <primitive object={cloned} />
    </group>
  );
}
