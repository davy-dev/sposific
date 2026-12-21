import * as THREE from 'three';
import { box, mesh, type Footprint } from './room';

export interface Garden {
  group: THREE.Group;
  /** Taille totale du terrain (maison comprise), en mètres. */
  width: number;
  depth: number;
  obstacles: Footprint[];
  /** Distance au bord du terrain où l'on ne peut pas aller (la clôture). */
  edgeMargin: number;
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

function swing(): THREE.Group {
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
  bar.position.y = 2.15;
  g.add(bar);
  for (const x of [-0.4, 0.4]) {
    for (const ropeX of [-0.18, 0.18]) {
      const rope = mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.6, 3), 0xd8d0c0);
      rope.position.set(x + ropeX, 1.35, 0);
      rope.castShadow = false;
      g.add(rope);
    }
    g.add(box(0.44, 0.04, 0.2, 0x4f8fc9, x, 0.52, 0));
  }
  return g;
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
    patch.position.set(x, -0.005, z);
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
  const place = (object: THREE.Object3D, x: number, z: number, rotationY = 0, footprint?: number) => {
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
    bed.position.set(x, 0, z);
    group.add(bed); // on peut marcher dans les fleurs
  });
  place(bench(), -5, 8.3, Math.PI);
  place(swing(), 7.5, 8.3);

  // Clôture tout autour, avec un portail ouvert face à l'allée.
  const f = FENCE_INSET;
  const gateHalf = 0.9;
  group.add(
    fence(-halfW + f, -halfD + f, halfW - f, -halfD + f),
    fence(-halfW + f, -halfD + f, -halfW + f, halfD - f),
    fence(halfW - f, -halfD + f, halfW - f, halfD - f),
    fence(-halfW + f, halfD - f, door.x - gateHalf, halfD - f),
    fence(door.x + gateHalf, halfD - f, halfW - f, halfD - f),
  );

  return { group, width, depth, obstacles, edgeMargin: FENCE_INSET + 0.35 };
}
