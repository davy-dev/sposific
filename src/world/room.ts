import * as THREE from 'three';

/** Rectangle au sol (en mètres) que les personnages ne peuvent pas traverser. */
export interface Footprint {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface Room {
  group: THREE.Group;
  /** Le sol, utilisé pour détecter les clics. */
  floor: THREE.Mesh;
  width: number;
  depth: number;
  obstacles: Footprint[];
  /**
   * Murs de devant, de droite et plafond : cachés en vue d'ensemble (effet
   * maison de poupée), affichés en 1re et 3e personne pour fermer la pièce.
   */
  cutaway: THREE.Group;
}

const WALL_HEIGHT = 2.6;
const WALL_THICKNESS = 0.2;

const materials = new Map<number, THREE.MeshStandardMaterial>();

/** Matériau mat à facettes visibles : c'est ce qui donne le rendu low-poly. */
function mat(color: number): THREE.MeshStandardMaterial {
  let m = materials.get(color);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.9 });
    materials.set(color, m);
  }
  return m;
}

function mesh(geometry: THREE.BufferGeometry, color: number): THREE.Mesh {
  const m = new THREE.Mesh(geometry, mat(color));
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** Une boîte posée au sol : (x, z) est son centre, y la hauteur de sa base. */
function box(w: number, h: number, d: number, color: number, x: number, y: number, z: number): THREE.Mesh {
  const m = mesh(new THREE.BoxGeometry(w, h, d), color);
  m.position.set(x, y + h / 2, z);
  return m;
}

function sofa(): THREE.Group {
  const g = new THREE.Group();
  const fabric = 0x4f6d8f;
  const dark = 0x3d5672;
  g.add(box(2.2, 0.4, 0.9, fabric, 0, 0.1, 0)); // assise
  g.add(box(2.2, 0.55, 0.22, dark, 0, 0.5, -0.34)); // dossier
  g.add(box(0.22, 0.35, 0.9, dark, -1.0, 0.5, 0)); // accoudoirs
  g.add(box(0.22, 0.35, 0.9, dark, 1.0, 0.5, 0));
  g.add(box(0.95, 0.12, 0.62, 0x6886a8, -0.5, 0.5, 0.08)); // coussins
  g.add(box(0.95, 0.12, 0.62, 0x6886a8, 0.5, 0.5, 0.08));
  for (const [x, z] of [[-1, -0.38], [1, -0.38], [-1, 0.38], [1, 0.38]]) {
    g.add(box(0.08, 0.1, 0.08, 0x2a2a2a, x, 0, z));
  }
  return g;
}

function coffeeTable(): THREE.Group {
  const g = new THREE.Group();
  const wood = 0xb07a4a;
  g.add(box(1.2, 0.06, 0.6, wood, 0, 0.38, 0));
  for (const [x, z] of [[-0.52, -0.24], [0.52, -0.24], [-0.52, 0.24], [0.52, 0.24]]) {
    g.add(box(0.06, 0.38, 0.06, 0x8a5c34, x, 0, z));
  }
  const mug = mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.1, 6), 0xe9e4d8);
  mug.position.set(0.25, 0.49, 0.05);
  g.add(mug);
  return g;
}

function plant(): THREE.Group {
  const g = new THREE.Group();
  const pot = mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.4, 6), 0xc0623f);
  pot.position.y = 0.2;
  g.add(pot);
  const leaves: [number, number, number, number][] = [
    [0, 0.75, 0, 0.32],
    [0.15, 0.95, 0.05, 0.22],
    [-0.12, 1.05, -0.06, 0.2],
  ];
  for (const [x, y, z, r] of leaves) {
    const leaf = mesh(new THREE.IcosahedronGeometry(r, 0), 0x4c9a52);
    leaf.position.set(x, y, z);
    leaf.rotation.set(x * 3, y, z * 3);
    g.add(leaf);
  }
  return g;
}

function floorLamp(): THREE.Group {
  const g = new THREE.Group();
  const base = mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.05, 8), 0x2f2f35);
  base.position.y = 0.025;
  g.add(base);
  const pole = mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.5, 5), 0x2f2f35);
  pole.position.y = 0.8;
  g.add(pole);
  const shade = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.3, 0.32, 6, 1, true),
    new THREE.MeshStandardMaterial({
      color: 0xf3dfb0,
      emissive: 0xf3c36b,
      emissiveIntensity: 0.6,
      flatShading: true,
      side: THREE.DoubleSide,
    }),
  );
  shade.position.y = 1.62;
  g.add(shade);
  const light = new THREE.PointLight(0xffc979, 6, 5, 1.6);
  light.position.y = 1.5;
  g.add(light);
  return g;
}

function bookshelf(): THREE.Group {
  const g = new THREE.Group();
  const wood = 0x8e6a4a;
  const w = 1.0;
  const d = 0.35;
  const h = 1.8;
  g.add(box(0.05, h, d, wood, -w / 2, 0, 0));
  g.add(box(0.05, h, d, wood, w / 2, 0, 0));
  g.add(box(w, 0.04, d, wood, 0, h - 0.04, 0));
  g.add(box(w, 0.04, 0.04, wood, 0, 0, -d / 2 + 0.02));
  const bookColors = [0xc94f4f, 0x4f8fc9, 0xe0b443, 0x6fb36a, 0x9a6fc9, 0xe07f43];
  for (let shelf = 0; shelf < 4; shelf++) {
    const y = shelf * 0.45;
    g.add(box(w, 0.04, d, wood, 0, y, 0));
    let x = -w / 2 + 0.06;
    let i = shelf;
    while (x < w / 2 - 0.15) {
      const bw = 0.06 + ((i * 7) % 5) * 0.012;
      const bh = 0.26 + ((i * 3) % 4) * 0.03;
      g.add(box(bw, bh, 0.24, bookColors[i % bookColors.length], x + bw / 2, y + 0.04, 0));
      x += bw + 0.01;
      i++;
    }
  }
  return g;
}

function rug(): THREE.Mesh {
  const m = mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.02, 8), 0xd7a86e);
  m.scale.z = 0.7;
  m.position.y = 0.01;
  m.castShadow = false;
  return m;
}

function windowFrame(): THREE.Group {
  const g = new THREE.Group();
  const frame = 0xf1ede4;
  g.add(box(1.4, 0.08, 0.08, frame, 0, 0, 0));
  g.add(box(1.4, 0.08, 0.08, frame, 0, 1.12, 0));
  g.add(box(0.08, 1.2, 0.08, frame, -0.66, 0, 0));
  g.add(box(0.08, 1.2, 0.08, frame, 0.66, 0, 0));
  g.add(box(0.05, 1.2, 0.05, frame, 0, 0, 0));
  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(1.28, 1.06),
    new THREE.MeshStandardMaterial({ color: 0x9fd3ff, emissive: 0x6fb2e8, emissiveIntensity: 0.5 }),
  );
  glass.position.set(0, 0.6, -0.01);
  g.add(glass);
  return g;
}

/**
 * Construit un salon low-poly de `width` x `depth` mètres, centré sur l'origine.
 * Seuls les murs du fond et de gauche sont posés, comme une maison de poupée,
 * pour que la caméra voie toujours l'intérieur.
 */
export function createRoom(width = 8, depth = 6): Room {
  const group = new THREE.Group();
  const obstacles: Footprint[] = [];
  const halfW = width / 2;
  const halfD = depth / 2;

  // Sol en parquet : des lattes de deux teintes.
  const floor = mesh(new THREE.BoxGeometry(width, 0.1, depth), 0xc89b6d);
  floor.position.y = -0.05;
  floor.castShadow = false;
  floor.name = 'floor';
  group.add(floor);
  for (let i = 0; i < width / 0.5; i++) {
    if (i % 2 === 0) continue;
    const plank = box(0.5, 0.005, depth, 0xbb8e61, -halfW + 0.25 + i * 0.5, 0, 0);
    plank.castShadow = false;
    plank.raycast = () => {}; // les clics passent au travers, jusqu'au sol
    group.add(plank);
  }

  // Murs
  const wallColor = 0xe8dcc8;
  group.add(box(width + WALL_THICKNESS, WALL_HEIGHT, WALL_THICKNESS, wallColor, -WALL_THICKNESS / 2, 0, -halfD - WALL_THICKNESS / 2));
  group.add(box(WALL_THICKNESS, WALL_HEIGHT, depth, wallColor, -halfW - WALL_THICKNESS / 2, 0, 0));
  // Plinthes
  group.add(box(width, 0.1, 0.03, 0xffffff, 0, 0, -halfD + 0.015));
  group.add(box(0.03, 0.1, depth, 0xffffff, -halfW + 0.015, 0, 0));

  // Murs amovibles. Ils ne projettent pas d'ombre, sinon ils cacheraient le soleil.
  const cutaway = new THREE.Group();
  cutaway.name = 'cutaway';
  const noShadow = (m: THREE.Mesh) => {
    m.castShadow = false;
    return m;
  };
  cutaway.add(noShadow(box(width + WALL_THICKNESS * 2, WALL_HEIGHT, WALL_THICKNESS, wallColor, 0, 0, halfD + WALL_THICKNESS / 2)));
  cutaway.add(noShadow(box(WALL_THICKNESS, WALL_HEIGHT, depth, wallColor, halfW + WALL_THICKNESS / 2, 0, 0)));
  cutaway.add(noShadow(box(width, 0.1, 0.03, 0xffffff, 0, 0, halfD - 0.015)));
  cutaway.add(noShadow(box(0.03, 0.1, depth, 0xffffff, halfW - 0.015, 0, 0)));
  const ceiling = noShadow(box(width + WALL_THICKNESS * 2, 0.1, depth + WALL_THICKNESS * 2, 0xf4efe6, 0, WALL_HEIGHT, 0));
  cutaway.add(ceiling);
  // Une porte sur le mur de devant.
  const door = noShadow(box(0.95, 2.05, 0.06, 0x8a5c34, 2.4, 0, halfD - 0.03));
  cutaway.add(door);
  const knob = noShadow(box(0.06, 0.06, 0.06, 0xd9b45a, 2.05, 1.0, halfD - 0.08));
  cutaway.add(knob);
  const sideWindow = windowFrame();
  sideWindow.position.set(halfW - 0.02, 0.9, 0.3);
  sideWindow.rotation.y = -Math.PI / 2;
  sideWindow.traverse((o) => (o.castShadow = false));
  cutaway.add(sideWindow);
  cutaway.visible = false;
  group.add(cutaway);

  const win = windowFrame();
  win.position.set(1.2, 0.9, -halfD + 0.02);
  group.add(win);

  /** Pose un meuble et enregistre son emprise au sol comme obstacle. */
  const place = (object: THREE.Object3D, x: number, z: number, rotationY = 0, margin = 0.15) => {
    object.position.set(x, 0, z);
    object.rotation.y = rotationY;
    group.add(object);
    object.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(object);
    obstacles.push({
      minX: bounds.min.x - margin,
      maxX: bounds.max.x + margin,
      minZ: bounds.min.z - margin,
      maxZ: bounds.max.z + margin,
    });
  };

  group.add(rug());
  place(sofa(), -0.4, -halfD + 0.6);
  place(coffeeTable(), -0.4, 0.2);
  place(bookshelf(), -halfW + 0.3, -0.6, Math.PI / 2);
  place(plant(), halfW - 0.6, -halfD + 0.5);
  place(floorLamp(), -2.0, -halfD + 0.4);
  place(plant(), -halfW + 0.45, 2.3);

  return { group, floor, width, depth, obstacles, cutaway };
}
