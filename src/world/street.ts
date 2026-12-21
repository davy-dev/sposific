import * as THREE from 'three';
import type { Character } from '../characters/character';
import type { Point } from '../navigation/navGrid';
import { Car, CAR_COLORS, CAR_LENGTH, CAR_WIDTH, type DriveArea } from './car';
import { box, mesh, type Footprint } from './shapes';

/** Largeurs, du jardin vers l'immeuble : trottoir, chaussée (2 voies + stationnement), trottoir. */
const SIDEWALK = 2.5;
const ROAD = 8;
export const STREET_DEPTH = SIDEWALK * 2 + ROAD;

const TRAFFIC_SPEED = 5;
const LOOK_AHEAD = 4.5; // distance où une voiture qui circule repère un obstacle

export interface Street {
  group: THREE.Group;
  obstacles: Footprint[];
  /** Les voitures garées : on peut monter dedans. */
  parked: Car[];
  /** Les voitures qui circulent seules. */
  traffic: Car[];
  /** Le centre de la rue (en z), pour la caméra. */
  centerZ: number;
  update(dt: number, characters: Character[]): void;
}

function noRaycast<T extends THREE.Object3D>(o: T): T {
  o.raycast = () => {};
  o.castShadow = false;
  return o;
}

function streetLamp(): THREE.Group {
  const g = new THREE.Group();
  g.add(box(0.12, 3.2, 0.12, 0x3b3f4a, 0, 0, 0));
  g.add(box(0.08, 0.08, 0.9, 0x3b3f4a, 0, 3.1, 0.4));
  const lamp = box(0.3, 0.12, 0.3, 0xfff3c0, 0, 3.0, 0.8);
  lamp.material = new THREE.MeshStandardMaterial({ color: 0xfff3c0, emissive: 0xfff3c0, emissiveIntensity: 0.8 });
  g.add(lamp);
  return g;
}

/**
 * La rue derrière le jardin : trottoirs, chaussée avec passage piéton face au
 * portail, lampadaires, voitures garées (qu'on peut conduire) et voitures qui
 * circulent. `gardenHalfW` : demi-largeur du terrain ; `startZ` : le bord du
 * jardin côté rue (la rue s'étend vers les z négatifs).
 */
export function createStreet(
  gardenHalfW: number,
  startZ: number,
  gateX: number,
  characters: () => Character[],
  canStand: (p: Point) => boolean,
  driveMaxX: number,
): Street {
  const group = new THREE.Group();
  const obstacles: Footprint[] = [];
  const length = gardenHalfW * 2 + 80; // la chaussée continue loin des deux côtés
  const roadNear = startZ - SIDEWALK; // bord de la chaussée côté jardin
  const roadFar = roadNear - ROAD;
  const roadCenter = (roadNear + roadFar) / 2;
  const laneEast = roadNear - 1.6; // voie vers +x
  const laneWest = roadNear - 4.4; // voie vers -x
  const parkingZ = roadFar + 1.2; // stationnement le long du trottoir d'en face

  // Trottoirs (un peu surélevés) et chaussée.
  for (const z of [startZ - SIDEWALK / 2, roadFar - SIDEWALK / 2]) {
    const walk = mesh(new THREE.BoxGeometry(length, 0.12, SIDEWALK), 0xc9c4bb);
    walk.position.set(0, -0.04, z);
    walk.castShadow = false;
    group.add(walk);
    const curb = mesh(new THREE.BoxGeometry(length, 0.14, 0.15), 0xe2ded6);
    curb.position.set(0, -0.03, z + (z > roadCenter ? -SIDEWALK / 2 : SIDEWALK / 2));
    curb.castShadow = false;
    group.add(noRaycast(curb));
  }
  const road = mesh(new THREE.BoxGeometry(length, 0.1, ROAD), 0x4a4d54);
  road.position.set(0, -0.07, roadCenter);
  road.castShadow = false;
  group.add(road);
  // Ligne blanche discontinue entre les deux voies, et ligne du stationnement.
  for (let x = -length / 2; x < length / 2; x += 3) {
    group.add(noRaycast(box(1.5, 0.01, 0.12, 0xf4f4f4, x, -0.02, (laneEast + laneWest) / 2)));
  }
  group.add(noRaycast(box(length, 0.01, 0.1, 0xf4f4f4, 0, -0.02, parkingZ + 1.2)));
  // Passage piéton face au portail du jardin.
  for (let i = 0; i < 6; i++) {
    group.add(noRaycast(box(2.2, 0.012, 0.5, 0xf4f4f4, gateX, -0.02, roadNear - 0.6 - i * 1.0)));
  }
  // Le terrain derrière l'immeuble, pour ne pas finir dans le vide.
  const ground = mesh(new THREE.BoxGeometry(length, 0.2, 40), 0x6aa84f);
  ground.position.set(0, -0.14, roadFar - SIDEWALK - 20);
  ground.castShadow = false;
  group.add(noRaycast(ground));

  // Et de l'herbe côté jardin, au-delà du terrain (vers le centre commercial).
  const north = mesh(new THREE.BoxGeometry(length, 0.2, 60), 0x6aa84f);
  north.position.set(0, -0.16, startZ + 30);
  north.castShadow = false;
  group.add(noRaycast(north));

  // Lampadaires sur le trottoir côté jardin.
  for (let x = -gardenHalfW + 3; x < gardenHalfW; x += 9) {
    if (Math.abs(x - gateX) < 2) continue;
    const lamp = streetLamp();
    lamp.position.set(x, 0, startZ - 0.5);
    lamp.rotation.y = Math.PI; // la lampe penche vers la chaussée
    group.add(lamp);
    obstacles.push({ minX: x - 0.3, maxX: x + 0.3, minZ: startZ - 0.8, maxZ: startZ - 0.2 });
  }

  // --- Voitures -------------------------------------------------------------
  const scene = () => group.parent ?? group;
  const all: Car[] = [];
  const isFree = (p: Point, self: Car): boolean => {
    for (const other of all) {
      if (other === self) continue;
      // Le point, dans le repère de l'autre voiture.
      const dx = p.x - other.target.position.x;
      const dz = p.z - other.target.position.z;
      const c = Math.cos(other.heading);
      const s = Math.sin(other.heading);
      const lx = dx * c - dz * s;
      const lz = dx * s + dz * c;
      if (Math.abs(lx) < CAR_WIDTH / 2 + 0.2 && Math.abs(lz) < CAR_LENGTH / 2 + 0.2) return false;
    }
    for (const ch of characters()) {
      if (ch === self.driver || ch.isSeated) continue;
      const q = ch.worldPosition;
      if (Math.hypot(q.x - p.x, q.z - p.z) < 0.6) return false;
    }
    return true;
  };
  // On conduit sur la chaussée, sans sortir du terrain où marchent les personnages.
  const playerArea: DriveArea = { minX: -gardenHalfW + 2.2, maxX: driveMaxX, minZ: roadFar + 0.9, maxZ: roadNear - 0.9 };
  const trafficArea: DriveArea = { minX: -length / 2, maxX: length / 2, minZ: roadFar, maxZ: roadNear };

  const parked: Car[] = [];
  const parkedXs = [-gardenHalfW + 4, -gardenHalfW + 8.5, gardenHalfW - 8, gardenHalfW - 4];
  parkedXs.forEach((x, i) => {
    const car = new Car({ color: CAR_COLORS[i], x, z: parkingZ, heading: Math.PI / 2, area: playerArea, scene, isFree, canStand });
    group.add(car.target);
    parked.push(car);
    all.push(car);
  });

  const traffic: Car[] = [];
  const spawn: [number, number, number][] = [
    [-20, laneEast, Math.PI / 2],
    [10, laneEast, Math.PI / 2],
    [15, laneWest, -Math.PI / 2],
    [-12, laneWest, -Math.PI / 2],
  ];
  spawn.forEach(([x, z, heading], i) => {
    const car = new Car({ color: CAR_COLORS[(i + 4) % CAR_COLORS.length], x, z, heading, area: trafficArea, scene, isFree, canStand });
    group.add(car.target);
    traffic.push(car);
    all.push(car);
  });

  const wrap = length / 2 - 4;
  return {
    group,
    obstacles,
    parked,
    traffic,
    centerZ: roadCenter,
    update(dt: number) {
      for (const car of traffic) {
        // Quelqu'un ou quelque chose devant ? On s'arrête et on attend.
        const f = car.forward;
        const p = car.position;
        let blocked = false;
        for (let d = CAR_LENGTH / 2 + 0.5; d <= CAR_LENGTH / 2 + LOOK_AHEAD && !blocked; d += 0.75) {
          for (const side of [-0.6, 0, 0.6]) {
            const probe = { x: p.x + f.x * d - f.z * side, z: p.z + f.z * d + f.x * side };
            if (!isFree(probe, car)) {
              blocked = true;
              break;
            }
          }
        }
        car.cruise(blocked ? 0 : TRAFFIC_SPEED, dt);
        // Au bout de la rue, la voiture repart de l'autre côté.
        if (car.target.position.x > wrap) car.target.position.x = -wrap;
        if (car.target.position.x < -wrap) car.target.position.x = wrap;
      }
    },
  };
}
