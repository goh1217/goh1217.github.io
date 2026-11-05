import React, { useRef, Suspense } from 'react';
import Adventurer from './Adventurer.jsx';
import { HORROR, HORROR_INTERACTABLES, resolveHorrorCollision } from '../config/horror.js';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { input } from '../input.js';
import { playerState } from '../playerState.js';
import { useGame, npcById } from '../store.js';
import { NPCS, WORLD, STATUE } from '../config/world.js';
import { sceneRefs } from '../sceneRefs.js';
import { groundY } from '../floor.js';

const SPEED = 7;
const INTERACT_RADIUS = 4;
const NPC_BLOCK = 1.6;
const CAM_DIST = 7;

// Build the list of things the player can be "near", depending on the scene.
function buildInteractables(interiorId) {
  if (interiorId) {
    const it = npcById[interiorId].interior;
    const spawn = it.playerSpawn || [0, 0, 8];
    const exitPos = it.exit || [spawn[0], 0, spawn[2] + 2];
    return [
      { id: interiorId, position: it.npcPos || [0, 0, -3], block: true },
      { id: 'exit', position: exitPos, block: false },
    ];
  }
  const list = NPCS.filter((n) => !n.interior).map((n) => ({ id: n.id, position: n.position, block: true }));
  list.push({ id: 'statue', position: STATUE.position, block: true });
  NPCS.filter((n) => n.interior).forEach((n) =>
    list.push({ id: `portal:${n.id}`, position: n.position, block: false })
  );
  return list;
}

export default function Player() {
  const ref = useRef();
  const avatar = useRef();
  const { camera } = useThree();

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05);
    const g = ref.current;
    if (!g) return;
    const st = useGame.getState();
    const horror = st.mapId === 'horror';
    const interiorId = st.interiorId;
    const busy = !st.started || st.activeNpcId !== null || st.panel !== null;

    // ---- consume a pending teleport (scene change) ----
    let teleported = false;
    const tp = st.pendingTeleport;
    if (tp) {
      g.position.set(tp[0], tp[1] || 0, tp[2]);
      input.lookYaw = Math.PI; // face into the room / map
      input.lookPitch = 0;
      st.consumeTeleport();
      teleported = true;
    }

    const yaw = input.lookYaw;
    const pitch = THREE.MathUtils.clamp(input.lookPitch, -0.15, 0.9);

    // ---- movement (relative to camera yaw) ----
    if (!busy && !teleported) {
      const fwd = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
      const right = new THREE.Vector3(-Math.cos(yaw), 0, Math.sin(yaw));
      const move = new THREE.Vector3()
        .addScaledVector(fwd, input.forward)
        .addScaledVector(right, input.strafe);
      if (move.lengthSq() > 0) {
        move.normalize().multiplyScalar((horror ? 4.5 : SPEED) * dt);
        g.position.add(move);
        const targetYaw = Math.atan2(move.x, move.z);
        if (avatar.current) {
          let diff = targetYaw - avatar.current.rotation.y;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          avatar.current.rotation.y += diff * 0.2;
        }
      }
    }

    // ---- bounds: world (town) or room (interior) ----
    const bound = horror ? HORROR.bound : interiorId ? npcById[interiorId].interior.bounds || 14 : WORLD.size / 2 - 1;
    g.position.x = THREE.MathUtils.clamp(g.position.x, -bound, bound);
    g.position.z = THREE.MathUtils.clamp(g.position.z, -bound, bound);
    if (horror) resolveHorrorCollision(g.position);

    // ---- proximity + blockers ----
    const interactables = horror ? HORROR_INTERACTABLES.filter((item) => !st.horrorSeals[item.id]) : buildInteractables(interiorId);
    let nearest = null;
    let nearestDist = Infinity;
    for (const n of interactables) {
      const dx = g.position.x - n.position[0];
      const dz = g.position.z - n.position[2];
      const d = Math.hypot(dx, dz);
      if (n.block && d < NPC_BLOCK && d > 0.0001) {
        const push = (NPC_BLOCK - d) / d;
        g.position.x += dx * push;
        g.position.z += dz * push;
      }
      if (d < nearestDist) {
        nearestDist = d;
        nearest = n;
      }
    }

    // ---- vertical: stand on the interior floor (raycast) or flat ground in town ----
    if (interiorId && sceneRefs.interiorRoot) {
      const fallback = npcById[interiorId].interior.floorY || 0;
      g.position.y = groundY(g.position.x, g.position.z, sceneRefs.interiorRoot, fallback);
    } else {
      g.position.y = 0;
    }

    playerState.pos.copy(g.position);
    if (avatar.current) {
      const moving = (input.forward || input.strafe) && !busy;
      avatar.current.position.y = moving ? Math.abs(Math.sin(performance.now() * 0.012)) * 0.12 : 0;
    }

    if (!busy) {
      const id = nearest && nearestDist < (horror ? 2.8 : INTERACT_RADIUS) ? nearest.id : null;
      st.setNearby(id);
    }

    // ---- third-person camera (closer indoors) ----
    const camDist = horror ? 5.5 : interiorId ? 4.5 : CAM_DIST;
    const px = g.position.x;
    const pz = g.position.z;
    const py = g.position.y;
    const cd = camDist * Math.cos(pitch);
    const desired = new THREE.Vector3(
      px - Math.sin(yaw) * cd,
      py + (interiorId ? 2.4 : 3) + Math.sin(pitch) * camDist,
      pz - Math.cos(yaw) * cd
    );
    if (teleported) camera.position.copy(desired);
    else camera.position.lerp(desired, 0.12);
    camera.lookAt(px, py + 1.6, pz);
  });

  return (
    <group ref={ref} position={HORROR.spawn}>
      <group ref={avatar} rotation={[0, Math.PI, 0]}>
        <Suspense fallback={null}><Adventurer /></Suspense>
      </group>
    </group>
  );
}
