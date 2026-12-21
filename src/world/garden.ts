import * as THREE from 'three';
import type { Character } from '../characters/character';
import { Seats, type Interactable } from './interactable';
import { box, mesh, type Footprint } from './shapes';

export interface Garden {
  group: THREE.Group;
  /** Taille totale du terrain (maison comprise), en mètres. */
  width: number;
  depth: number;
  obstacles: Footprint[];
  /** Ce qu'on peut utiliser avec la touche E (la balançoire). */
  interactables: Interactable[];
  /** Distance au bord du terrain où l'on ne peut pas aller (la clôture). */
  edgeMargin: number;
  /** Le portail du fond, qui donne sur la rue. */
  backGateX: number;
}

const FENCE_INSET = 0.5;

function tree(scale: number, leafColor: number): THREE.Group {
  const g = new THREE.Group();
  const trunk = mesh(new THREE.CylinderGeometry(0.12, 0.18, 1.3, 6), 0x7a5330);
  trunk.position.y = 0.65;
  g.add(trunk);
  const layers: [number, number][] = [[1.0, 1.5], [0.8, 2.1], [0.55, 2.6]];
  for (const [radius, y] of layers) {
    const crown = mesh(new THREE.IcosahedronGeometry(radius, 0), leafColor);
    crown.position.y = y;
    crown.rotation.set(y, y * 2, 0);
    g.add(crown);
  }
  g.scale.setScalar(scale);
  return g;
}

function pine(scale: number): THREE.Group {
  const g = new THREE.Group();
  const trunk = mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.8, 5), 0x6b4a32);
  trunk.position.y = 0.4;
  g.add(trunk);
  for (const [radius, height, y] of [[0.9, 1.3, 1.2], [0.7, 1.1, 1.9], [0.45, 0.9, 2.5]]) {
    const cone = mesh(new THREE.ConeGeometry(radius, height, 6), 0x2f7d4a);
    cone.position.y = y;
    g.add(cone);
  }
  g.scale.setScalar(scale);
  return g;
}

function bush(): THREE.Group {
  const g = new THREE.Group();
  for (const [x, z, r] of [[0, 0, 0.42], [0.35, 0.1, 0.3], [-0.3, 0.08, 0.32]]) {
    const leaf = mesh(new THREE.IcosahedronGeometry(r, 0), 0x4c9a52);
    leaf.position.set(x, r * 0.8, z);
    g.add(leaf);
  }
  return g;
}

function flowers(color: number): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < 7; i++) {
    const angle = i * 2.4;
    const r = 0.1 + (i % 3) * 0.12;
    const stem = mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.25, 3), 0x3f8a46);
    stem.position.set(Math.cos(angle) * r, 0.125, Math.sin(angle) * r);
    stem.castShadow = false;
    const bloom = mesh(new THREE.IcosahedronGeometry(0.05, 0), i % 2 ? color : 0xf2d34f);
    bloom.position.set(stem.position.x, 0.27, stem.position.z);
    g.add(stem, bloom);
  }
  return g;
}

function bench(): THREE.Group {
  const g = new THREE.Group();
  const wood = 0xb07a4a;
  for (const z of [-0.12, 0, 0.12]) g.add(box(1.4, 0.04, 0.1, wood, 0, 0.42, z));
  for (const y of [0.6, 0.75]) g.add(box(1.4, 0.1, 0.04, wood, 0, y, -0.2));
  for (const x of [-0.6, 0.6]) {
    g.add(box(0.06, 0.42, 0.4, 0x2f2f35, x, 0, 0));
    g.add(box(0.06, 0.5, 0.06, 0x2f2f35, x, 0.42, -0.2));
  }
  return g;
}

const SWING_BAR_Y = 2.15;
const SWING_SEAT_Y = 0.52;

/** La balançoire : deux sièges qui pendent à une barre, chacun sur son pivot. */
function swingFrame(): { group: THREE.Group; seats: THREE.Group[]; pivots: THREE.Group[] } {
  const g = new THREE.Group();
  const metal = 0xe0574f;
  for (const x of [-0.9, 0.9]) {
    for (const z of [-0.5, 0.5]) {
      const leg = mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.3, 5), metal);
      leg.position.set(x * 0.95, 1.1, z * 0.7);
      leg.rotation.x = -z * 0.45;
      g.add(leg);
    }
  }
  const bar = mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.9, 6), metal);
  bar.rotation.z = Math.PI / 2;
  bar.position.y = SWING_BAR_Y;
  g.add(bar);
  const seats: THREE.Group[] = [];
  const pivots: THREE.Group[] = [];
  for (const x of [-0.4, 0.4]) {
    const pivot = new THREE.Group();
    pivot.userData.mergeRoot = true; // il se balance : regroupé à part
    pivot.position.set(x, SWING_BAR_Y, 0);
    const ropeLength = SWING_BAR_Y - SWING_SEAT_Y;
    for (const ropeX of [-0.18, 0.18]) {
      const rope = mesh(new THREE.CylinderGeometry(0.012, 0.012, ropeLength, 3), 0xd8d0c0);
      rope.position.set(ropeX, -ropeLength / 2, 0);
      rope.castShadow = false;
      pivot.add(rope);
    }
    pivot.add(box(0.44, 0.04, 0.2, 0x4f8fc9, 0, -ropeLength - 0.02, 0));
    // Le point où l'on s'assoit : le dessus de l'assise.
    const seat = new THREE.Group();
    seat.position.set(0, -ropeLength + 0.02, 0);
    pivot.add(seat);
    g.add(pivot);
    seats.push(seat);
    pivots.push(pivot);
  }
  return { group: g, seats, pivots };
}

/** On s'assoit sur la balançoire avec E, elle se balance, et E à nouveau pour descendre. */
class Swing implements Interactable {
  readonly target: THREE.Object3D;
  private readonly seats: THREE.Group[];
  private readonly pivots: THREE.Group[];
  private readonly riders: (Character | null)[];
  private readonly time: number[];
  private readonly amplitude: number[];
  private readonly scene: () => THREE.Object3D;

  constructor(frame: ReturnType<typeof swingFrame>, scene: () => THREE.Object3D) {
    this.target = frame.group;
    this.seats = frame.seats;
    this.pivots = frame.pivots;
    this.riders = frame.seats.map(() => null);
    this.time = frame.seats.map((_, i) => i * 1.3);
    this.amplitude = frame.seats.map(() => 0);
    this.scene = scene;
  }

  hint(actor: Character): string {
    if (this.riders.includes(actor)) return 'descendre de la balançoire';
    return this.riders.includes(null) ? "s'asseoir sur la balançoire" : 'la balançoire est prise';
  }

  interact(actor: Character): void {
    const current = this.riders.indexOf(actor);
    if (current !== -1) {
      this.release(current);
      return;
    }
    // Le siège libre le plus proche du personnage.
    const free = this.riders
      .map((rider, i) => ({ rider, i, d: this.seats[i].getWorldPosition(new THREE.Vector3()).distanceTo(actor.worldPosition) }))
      .filter((s) => s.rider === null)
      .sort((a, b) => a.d - b.d)[0];
    if (!free) return;
    this.riders[free.i] = actor;
    actor.sitOn(this.seats[free.i], () => this.release(free.i));
  }

  dispose(): void {
    this.riders.forEach((_, i) => this.release(i));
  }

  private release(i: number): void {
    const rider = this.riders[i];
    if (!rider) return;
    this.riders[i] = null;
    // On descend devant la balançoire.
    const front = new THREE.Vector3(0, 0, 1.25).applyQuaternion(this.target.quaternion);
    const seatPos = this.pivots[i].getWorldPosition(new THREE.Vector3());
    rider.standUp(this.scene(), { x: seatPos.x + front.x, z: seatPos.z + front.z }, this.target.rotation.y);
  }

  update(dt: number): void {
    this.pivots.forEach((pivot, i) => {
      // Avec quelqu'un dessus, la balançoire prend de l'élan ; vide, elle s'arrête.
      const goal = this.riders[i] ? 0.55 : 0;
      this.amplitude[i] = THREE.MathUtils.damp(this.amplitude[i], goal, 0.8, dt);
      this.time[i] += dt;
      pivot.rotation.x = Math.sin(this.time[i] * 2.2) * this.amplitude[i];
    });
  }
}

/** Une clôture de jardin en bois, du point a au point b. */
function fence(ax: number, az: number, bx: number, bz: number): THREE.Group {
  const g = new THREE.Group();
  const length = Math.hypot(bx - ax, bz - az);
  const posts = Math.max(1, Math.round(length / 0.35));
  const white = 0xf4efe6;
  for (let i = 0; i <= posts; i++) {
    const t = i / posts;
    const picket = box(0.08, 0.75, 0.04, white, 0, 0, 0);
    picket.position.set(ax + (bx - ax) * t, 0.375, az + (bz - az) * t);
    picket.rotation.y = Math.atan2(bx - ax, bz - az);
    g.add(picket);
  }
  for (const y of [0.25, 0.55]) {
    const rail = box(0.03, 0.06, length, white, 0, 0, 0);
    rail.position.set((ax + bx) / 2, y, (az + bz) / 2);
    rail.rotation.y = Math.atan2(bx - ax, bz - az);
    g.add(rail);
  }
  return g;
}

/**
 * Le jardin autour de la maison : pelouse, allée jusqu'à la porte, arbres,
 * massifs de fleurs, un banc, une balançoire et une clôture tout autour.
 */
export function createGarden(houseWidth: number, houseDepth: number, door: { x: number; z: number; width: number }): Garden {
  const width = houseWidth + 16;
  const depth = houseDepth + 16;
  const halfW = width / 2;
  const halfD = depth / 2;
  const group = new THREE.Group();
  /**
   * Les positions ci-dessous ont été choisies pour une maison de 12 × 9 m.
   * Pour une autre taille, on décale ce qui est à côté de la maison et on
   * étire ce qui est devant ou derrière, pour garder le même jardin autour.
   */
  const houseHalfW = houseWidth / 2;
  const houseHalfD = houseDepth / 2;
  const adaptX = (x: number) => (Math.abs(x) > 6 ? x + Math.sign(x) * (houseHalfW - 6) : (x * houseHalfW) / 6);
  const adaptZ = (z: number) => (Math.abs(z) > 4.5 ? z + Math.sign(z) * (houseHalfD - 4.5) : (z * houseHalfD) / 4.5);
  const obstacles: Footprint[] = [];

  // Pelouse, avec des taches d'herbe plus foncée pour casser l'uniformité.
  const lawn = mesh(new THREE.BoxGeometry(width, 0.2, depth), 0x7cbf5a);
  lawn.position.y = -0.11;
  lawn.castShadow = false;
  lawn.name = 'lawn';
  group.add(lawn);
  const patches: [number, number, number][] = [[-9, 7, 2.2], [8, 8, 1.8], [-10, -8, 2.5], [10, -6, 2], [3, 10, 1.5], [-4, -9, 1.7]];
  for (const [x, z, r] of patches) {
    const patch = mesh(new THREE.CylinderGeometry(r, r, 0.01, 7), 0x6db04d);
    patch.position.set(adaptX(x), -0.005, adaptZ(z));
    patch.castShadow = false;
    patch.raycast = () => {};
    group.add(patch);
  }
  // Le terrain autour, au-delà de la clôture.
  const surroundings = mesh(new THREE.BoxGeometry(width + 40, 0.2, depth + 40), 0x6aa84f);
  surroundings.position.y = -0.13;
  surroundings.castShadow = false;
  surroundings.raycast = () => {};
  group.add(surroundings);

  // Allée de dalles, de la porte jusqu'au portail.
  const gateZ = halfD - FENCE_INSET;
  for (let z = door.z + 0.4; z < gateZ - 0.2; z += 0.7) {
    const slab = mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.04, 6), 0xc9c2b4);
    slab.position.set(door.x + Math.sin(z * 1.7) * 0.12, 0.0, z);
    slab.castShadow = false;
    slab.raycast = () => {};
    group.add(slab);
  }

  /** Pose un objet et enregistre son emprise au sol comme obstacle. */
  const place = (object: THREE.Object3D, baseX: number, baseZ: number, rotationY = 0, footprint?: number) => {
    const x = adaptX(baseX);
    const z = adaptZ(baseZ);
    object.position.set(x, 0, z);
    object.rotation.y = rotationY;
    group.add(object);
    object.updateMatrixWorld(true);
    if (footprint !== undefined) {
      // Pour un arbre, seul le tronc bloque le passage.
      obstacles.push({ minX: x - footprint, maxX: x + footprint, minZ: z - footprint, maxZ: z + footprint });
    } else {
      const b = new THREE.Box3().setFromObject(object);
      obstacles.push({ minX: b.min.x - 0.15, maxX: b.max.x + 0.15, minZ: b.min.z - 0.15, maxZ: b.max.z + 0.15 });
    }
  };

  const trees: [number, number, number, boolean][] = [
    [-11, -10, 1.2, false], [-7, -10.5, 1, true], [11, -10, 1.1, true], [12, -2, 1.3, false],
    [-12, 1, 1.1, true], [-11.5, 9.5, 1.2, false], [11.5, 9, 1, true], [7.5, -10.5, 0.9, false], [-12, -4.5, 0.9, false],
  ];
  for (const [x, z, scale, isPine] of trees) {
    place(isPine ? pine(scale) : tree(scale, x > 0 ? 0x5fa84a : 0x4c9a52), x, z, x * z, 0.3 * scale);
  }
  for (const [x, z] of [[-3.5, 6.2], [-6.5, 6.4], [7.8, 6.6], [-8.6, -5.8], [8.6, 3.2]]) place(bush(), x, z, x);
  const flowerColors = [0xe0574f, 0x8e5fc9, 0xf0a23b, 0xff8fb1];
  [[-1.2, 6.0], [3.6, 6.1], [-8.6, 0.6], [8.7, -4.3], [-1, -6.4], [4.5, -6.6]].forEach(([x, z], i) => {
    const bed = flowers(flowerColors[i % flowerColors.length]);
    bed.position.set(adaptX(x), 0, adaptZ(z));
    group.add(bed); // on peut marcher dans les fleurs
  });
  // Le banc : deux places, on s'y assoit avec E.
  const benchGroup = bench();
  const benchPlaces = [-0.35, 0.35].map((x) => {
    const p = new THREE.Object3D();
    p.position.set(x, 0.46, 0.02);
    benchGroup.add(p);
    return p;
  });
  place(benchGroup, -5, 8.3, Math.PI);
  const benchSeats = new Seats(benchGroup, benchPlaces, () => group.parent ?? group, 'le banc');
  const swingParts = swingFrame();
  place(swingParts.group, 7.5, 8.3, Math.PI); // les sièges regardent la maison
  // Quand on descend, on revient dans la scène (le parent du jardin).
  const swing = new Swing(swingParts, () => group.parent ?? group);

  // Clôture tout autour, avec un portail ouvert face à l'allée.
  const f = FENCE_INSET;
  const gateHalf = 0.9;
  // Portail du fond, vers la rue et l'immeuble.
  const backGateX = adaptX(2.5);
  group.add(
    fence(-halfW + f, -halfD + f, backGateX - gateHalf, -halfD + f),
    fence(backGateX + gateHalf, -halfD + f, halfW - f, -halfD + f),
    fence(-halfW + f, -halfD + f, -halfW + f, halfD - f),
    fence(halfW - f, -halfD + f, halfW - f, halfD - f),
    fence(-halfW + f, halfD - f, door.x - gateHalf, halfD - f),
    fence(door.x + gateHalf, halfD - f, halfW - f, halfD - f),
  );

  // Derrière, le terrain continue (la rue) : la clôture du fond doit bloquer elle-même le passage.
  const fz = -halfD + f;
  obstacles.push(
    { minX: -halfW, maxX: backGateX - gateHalf, minZ: fz - 0.3, maxZ: fz + 0.3 },
    { minX: backGateX + gateHalf, maxX: halfW, minZ: fz - 0.3, maxZ: fz + 0.3 },
  );
  for (let z = fz + 0.5; z < -houseHalfD - 1; z += 0.7) {
    const slab = mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.04, 6), 0xc9c2b4);
    slab.position.set(backGateX + Math.sin(z * 1.7) * 0.12, 0.0, z);
    slab.castShadow = false;
    slab.raycast = () => {};
    group.add(slab);
  }

  return { group, width, depth, obstacles, interactables: [swing, benchSeats], edgeMargin: FENCE_INSET + 0.35, backGateX };
}
