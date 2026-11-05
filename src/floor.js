import * as THREE from 'three';

// Reusable floor raycasting: cast straight down at (x,z) against `root` and return
// the lowest UP-FACING surface Y (ignores ceilings/roofs). Falls back if no floor.
const DOWN = new THREE.Vector3(0, -1, 0);
const _origin = new THREE.Vector3();
const _normal = new THREE.Vector3();
const _nmat = new THREE.Matrix3();
const _ray = new THREE.Raycaster();
_ray.far = 600;

export function groundY(x, z, root, fallback = 0) {
  if (!root) return fallback;
  _origin.set(x, 300, z);
  _ray.set(_origin, DOWN);
  const hits = _ray.intersectObject(root, true);
  let floorY = null;
  for (const h of hits) {
    if (!h.face) continue;
    _normal.copy(h.face.normal).applyNormalMatrix(_nmat.getNormalMatrix(h.object.matrixWorld));
    if (_normal.y > 0.3 && (floorY === null || h.point.y < floorY)) floorY = h.point.y;
  }
  return floorY !== null ? floorY : fallback;
}
