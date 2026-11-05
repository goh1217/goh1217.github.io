import colliders from './horror-colliders.json';

export const HORROR = {
  name: 'Hollowbrook Manor',
  spawn: [0, 0, 16],
  bound: 20,
  colliders,
};

export const SEALS = [
  { id: 'horror:watch', name: 'Watch', position: [-10, 0, 7], hint: 'The Watch seal wakes. Follow the amber lights to the other side of the path.' },
  { id: 'horror:truth', name: 'Truth', position: [10, 0, 7], hint: 'The Truth seal wakes. The final seal waits beside the western graves.' },
  { id: 'horror:ward', name: 'Ward', position: [-12, 0, -1], hint: 'The Ward seal wakes. Bring all three lights to the archive in front of the manor.' },
];
export const HORROR_INTERACTABLES = [
  ...SEALS,
  { id: 'horror:archive', name: 'The sealed archive', position: [0, 0, -7] },
];

// Expanded AABBs give the character a 0.4-unit radius. Resolve the smallest
// penetration so movement slides along walls instead of entering visible meshes.
export function resolveHorrorCollision(position) {
  for (const c of colliders) {
    const dx = position.x - c.x;
    const dz = position.z - c.z;
    const px = c.w / 2 + .4 - Math.abs(dx);
    const pz = c.d / 2 + .4 - Math.abs(dz);
    if (px > 0 && pz > 0) {
      if (px < pz) position.x += (dx >= 0 ? 1 : -1) * px;
      else position.z += (dz >= 0 ? 1 : -1) * pz;
    }
  }
}
