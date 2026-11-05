import * as THREE from 'three';

// Live player world position, written by Player each frame, read by NPCs/camera.
export const playerState = {
  pos: new THREE.Vector3(0, 0, 0),
};
