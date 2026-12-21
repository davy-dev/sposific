import * as THREE from 'three';
import { Hinged, Switch, type Interactable } from './interactable';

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
  /** Le milieu de la porte d'entrée, sur le mur de devant. */
  doorway: { x: number; z: number; width: number };
  /** Ce qu'on peut ouvrir ou fermer avec la touche E. */
  interactables: Interactable[];
  /** La porte d'entrée, dont l'emprise au sol change quand on l'ouvre. */
  frontDoor: Hinged;
}

const WALL_HEIGHT = 2.6;
const WALL_THICKNESS = 0.2;
const DOOR_X = 1.2;
const DOOR_WIDTH = 1.3;
const DOOR_HEIGHT = 2.15;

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

export function mesh(geometry: THREE.BufferGeometry, color: number): THREE.Mesh {
  const m = new THREE.Mesh(geometry, mat(color));
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** Une boîte posée au sol : (x, z) est son centre, y la hauteur de sa base. */
export function box(w: number, h: number, d: number, color: number, x: number, y: number, z: number): THREE.Mesh {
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

function armchair(): THREE.Group {
  const g = new THREE.Group();
  const fabric = 0xc9714f;
  const dark = 0xa65a3d;
  g.add(box(0.85, 0.4, 0.85, fabric, 0, 0.1, 0));
  g.add(box(0.85, 0.5, 0.2, dark, 0, 0.5, -0.33));
  g.add(box(0.18, 0.3, 0.85, dark, -0.34, 0.5, 0));
  g.add(box(0.18, 0.3, 0.85, dark, 0.34, 0.5, 0));
  for (const [x, z] of [[-0.35, -0.35], [0.35, -0.35], [-0.35, 0.35], [0.35, 0.35]]) {
    g.add(box(0.07, 0.1, 0.07, 0x2a2a2a, x, 0, z));
  }
  return g;
}

function tvStand(): THREE.Group {
  const g = new THREE.Group();
  g.add(box(1.6, 0.45, 0.42, 0x6b4a32, 0, 0.05, 0));
  g.add(box(0.7, 0.02, 0.38, 0x553a27, -0.4, 0.25, 0.02)); // tiroirs
  g.add(box(0.7, 0.02, 0.38, 0x553a27, 0.4, 0.25, 0.02));
  for (const x of [-0.72, 0.72]) g.add(box(0.06, 0.05, 0.3, 0x2a2a2a, x, 0, 0));
  g.add(box(0.3, 0.04, 0.18, 0x1b1b1b, 0, 0.5, 0)); // pied de la télé
  g.add(box(0.06, 0.12, 0.04, 0x1b1b1b, 0, 0.54, 0));
  g.add(box(1.2, 0.7, 0.05, 0x1b1b1b, 0, 0.62, 0));
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(1.12, 0.62),
    new THREE.MeshStandardMaterial({ color: 0x111418, emissive: 0x000000, roughness: 0.3 }),
  );
  screen.name = 'tv-screen';
  screen.position.set(0, 0.97, 0.03);
  g.add(screen);
  // La lueur de l'écran sur la pièce, quand la télé est allumée.
  const glow = new THREE.PointLight(0x7fb2ff, 0, 4, 1.5);
  glow.name = 'tv-glow';
  glow.position.set(0, 0.97, 0.5);
  g.add(glow);
  return g;
}

function diningTable(): THREE.Group {
  const g = new THREE.Group();
  const wood = 0xc28b57;
  g.add(box(1.7, 0.06, 0.95, wood, 0, 0.72, 0));
  for (const [x, z] of [[-0.75, -0.38], [0.75, -0.38], [-0.75, 0.38], [0.75, 0.38]]) {
    g.add(box(0.07, 0.72, 0.07, 0x9a6a3e, x, 0, z));
  }
  const bowl = mesh(new THREE.CylinderGeometry(0.16, 0.1, 0.09, 7), 0xf2f2f2);
  bowl.position.set(0, 0.825, 0);
  g.add(bowl);
  const fruits: [number, number, number][] = [[0.05, 0, 0xe0574f], [-0.06, 0.04, 0xf0a23b], [0.01, -0.06, 0x5fb36a]];
  for (const [x, z, color] of fruits) {
    const fruit = mesh(new THREE.IcosahedronGeometry(0.055, 0), color);
    fruit.position.set(x, 0.89, z);
    g.add(fruit);
  }
  return g;
}

function chair(): THREE.Group {
  const g = new THREE.Group();
  const wood = 0x9a6a3e;
  g.add(box(0.44, 0.05, 0.44, wood, 0, 0.45, 0));
  g.add(box(0.44, 0.5, 0.05, wood, 0, 0.5, -0.2));
  for (const [x, z] of [[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.19], [0.19, 0.19]]) {
    g.add(box(0.05, 0.45, 0.05, 0x7a5330, x, 0, z));
  }
  g.add(box(0.38, 0.05, 0.36, 0x5fb36a, 0, 0.5, 0.02)); // coussin
  return g;
}

function sideboard(): THREE.Group {
  const g = new THREE.Group();
  g.add(box(1.5, 0.8, 0.45, 0xe8e2d6, 0, 0.08, 0));
  for (const x of [-0.37, 0.37]) {
    g.add(box(0.7, 0.66, 0.02, 0xd8d0c0, x, 0.15, 0.23));
    g.add(box(0.04, 0.12, 0.03, 0x8a6a4a, x + (x < 0 ? 0.28 : -0.28), 0.45, 0.25));
  }
  for (const x of [-0.65, 0.65]) g.add(box(0.06, 0.08, 0.38, 0x8a6a4a, x, 0, 0));
  const vase = mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.3, 6), 0x4f8fc9);
  vase.position.set(-0.45, 1.03, 0);
  g.add(vase);
  const frame = box(0.3, 0.36, 0.03, 0x2a2a2a, 0.35, 0.88, -0.1);
  frame.rotation.x = -0.15;
  g.add(frame);
  return g;
}

/** Un coffre à jouets, pour les enfants de la famille. Son couvercle s'ouvre. */
function toyBox(): { group: THREE.Group; lid: THREE.Group } {
  const g = new THREE.Group();
  g.add(box(0.8, 0.45, 0.5, 0x4f8fc9, 0, 0, 0));
  // Des jouets à l'intérieur, qu'on voit quand le couvercle est levé.
  g.add(box(0.72, 0.3, 0.42, 0x2f5f8f, 0, 0.12, 0));
  const teddy = mesh(new THREE.IcosahedronGeometry(0.1, 0), 0xb07a4a);
  teddy.position.set(-0.15, 0.47, 0);
  g.add(teddy);
  g.add(box(0.12, 0.12, 0.12, 0xe0574f, 0.15, 0.42, 0.05));
  // Le couvercle pivote sur une charnière à l'arrière.
  const lid = new THREE.Group();
  lid.position.set(0, 0.45, -0.27);
  lid.add(box(0.84, 0.06, 0.54, 0xf2d34f, 0, 0, 0.27));
  g.add(lid);
  const ball = mesh(new THREE.IcosahedronGeometry(0.13, 1), 0xe0574f);
  ball.position.set(0.6, 0.13, 0.25);
  g.add(ball);
  const cube = box(0.16, 0.16, 0.16, 0x5fb36a, -0.55, 0, 0.3);
  cube.rotation.y = 0.5;
  g.add(cube);
  return { group: g, lid };
}

function rug(radius = 1.5, color = 0xd7a86e): THREE.Mesh {
  const m = mesh(new THREE.CylinderGeometry(radius, radius, 0.02, 8), color);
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
 * Construit un grand séjour low-poly de `width` x `depth` mètres, centré sur
 * l'origine : un coin salon à gauche, un coin repas à droite, un coin jeux.
 * Seuls les murs du fond et de gauche sont posés, comme une maison de poupée,
 * pour que la caméra voie toujours l'intérieur.
 */
export function createRoom(width = 12, depth = 9): Room {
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
  // Mur de devant, en deux morceaux autour de l'ouverture de la porte.
  const T = WALL_THICKNESS;
  const doorLeft = DOOR_X - DOOR_WIDTH / 2;
  const doorRight = DOOR_X + DOOR_WIDTH / 2;
  const frontZ = halfD + T / 2;
  const leftLength = doorLeft + halfW + T;
  const rightLength = halfW + T - doorRight;
  cutaway.add(noShadow(box(leftLength, WALL_HEIGHT, T, wallColor, -halfW - T + leftLength / 2, 0, frontZ)));
  cutaway.add(noShadow(box(rightLength, WALL_HEIGHT, T, wallColor, doorRight + rightLength / 2, 0, frontZ)));
  cutaway.add(noShadow(box(DOOR_WIDTH, WALL_HEIGHT - DOOR_HEIGHT, T, wallColor, DOOR_X, DOOR_HEIGHT, frontZ)));
  cutaway.add(noShadow(box(T, WALL_HEIGHT, depth, wallColor, halfW + T / 2, 0, 0)));
  cutaway.add(noShadow(box(0.03, 0.1, depth, 0xffffff, halfW - 0.015, 0, 0)));
  // Encadrement de la porte
  const trim = 0xf1ede4;
  cutaway.add(noShadow(box(0.08, DOOR_HEIGHT, T + 0.04, trim, doorLeft - 0.04, 0, frontZ)));
  cutaway.add(noShadow(box(0.08, DOOR_HEIGHT, T + 0.04, trim, doorRight + 0.04, 0, frontZ)));
  cutaway.add(noShadow(box(DOOR_WIDTH + 0.16, 0.08, T + 0.04, trim, DOOR_X, DOOR_HEIGHT, frontZ)));
  const ceiling = noShadow(box(width + WALL_THICKNESS * 2, 0.1, depth + WALL_THICKNESS * 2, 0xf4efe6, 0, WALL_HEIGHT, 0));
  cutaway.add(ceiling);
  // La porte d'entrée : elle pivote sur sa charnière et s'ouvre vers le jardin.
  const leafWidth = DOOR_WIDTH - 0.1;
  const doorPivot = new THREE.Group();
  doorPivot.position.set(doorLeft + 0.05, 0, frontZ);
  doorPivot.add(noShadow(box(leafWidth, DOOR_HEIGHT - 0.05, 0.06, 0x8a5c34, leafWidth / 2, 0, 0)));
  for (const side of [-1, 1]) {
    doorPivot.add(noShadow(box(0.06, 0.06, 0.06, 0xd9b45a, leafWidth - 0.12, 1.0, side * 0.06)));
  }
  // On peut viser la porte même ouverte : une zone invisible remplit l'encadrement.
  const doorTarget = new THREE.Group();
  const doorwayZone = new THREE.Mesh(
    new THREE.BoxGeometry(DOOR_WIDTH, DOOR_HEIGHT, T),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  doorwayZone.position.set(DOOR_X, DOOR_HEIGHT / 2, frontZ);
  doorwayZone.userData.aimOnly = true; // sert à viser, pas à cliquer pour marcher
  doorTarget.add(doorPivot, doorwayZone);
  cutaway.add(doorTarget);
  const doorMargin = 0.1;
  const frontDoor = new Hinged({
    pivot: doorPivot,
    target: doorTarget,
    axis: 'y',
    closedAngle: 0,
    openAngle: -Math.PI / 2, // le battant tourne vers l'extérieur
    startOpen: true,
    name: 'la porte',
    footprints: {
      closed: { minX: doorLeft, maxX: doorRight, minZ: halfD - doorMargin, maxZ: halfD + T + doorMargin },
      open: { minX: doorLeft - doorMargin, maxX: doorLeft + 0.1 + doorMargin, minZ: halfD + T, maxZ: halfD + T + leafWidth + doorMargin },
    },
  });
  const sideWindow = windowFrame();
  sideWindow.position.set(halfW - 0.02, 0.9, -1.4);
  sideWindow.rotation.y = -Math.PI / 2;
  sideWindow.traverse((o) => (o.castShadow = false));
  cutaway.add(sideWindow);
  cutaway.visible = false;
  group.add(cutaway);

  // Les murs sont des obstacles (sauf l'ouverture de la porte), même cachés.
  const wallMargin = 0.15;
  const walls: Footprint[] = [
    { minX: -halfW - T, maxX: halfW + T, minZ: -halfD - T, maxZ: -halfD },
    { minX: -halfW - T, maxX: -halfW, minZ: -halfD - T, maxZ: halfD + T },
    { minX: halfW, maxX: halfW + T, minZ: -halfD - T, maxZ: halfD + T },
    { minX: -halfW - T, maxX: doorLeft, minZ: halfD, maxZ: halfD + T },
    { minX: doorRight, maxX: halfW + T, minZ: halfD, maxZ: halfD + T },
  ];
  for (const w of walls) {
    obstacles.push({ minX: w.minX - wallMargin, maxX: w.maxX + wallMargin, minZ: w.minZ - wallMargin, maxZ: w.maxZ + wallMargin });
  }

  const win = windowFrame();
  win.position.set(0.4, 0.9, -halfD + 0.02);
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

  /** Pose un tapis : on peut marcher dessus, ce n'est pas un obstacle. */
  const lay = (carpet: THREE.Mesh, x: number, z: number) => {
    carpet.position.x = x;
    carpet.position.z = z;
    group.add(carpet);
  };

  // Coin salon, à gauche
  lay(rug(1.7), -3, -2.3);
  place(sofa(), -3, -halfD + 0.6);
  place(coffeeTable(), -3, -2.5);
  const tv = tvStand();
  place(tv, -3, -0.6, Math.PI);

  // La télécommande, posée sur la table basse : elle allume et éteint la télé.
  const remote = new THREE.Group();
  remote.add(box(0.07, 0.025, 0.18, 0x2a2a2a, 0, 0, 0));
  remote.add(box(0.025, 0.01, 0.025, 0xe0574f, 0, 0.025, 0.06)); // bouton rouge
  for (const z of [-0.01, -0.045]) remote.add(box(0.04, 0.008, 0.02, 0x9d9ab0, 0, 0.025, z));
  remote.position.set(-3.3, 0.44, -2.55);
  remote.rotation.y = 0.4;
  group.add(remote);
  const screen = tv.getObjectByName('tv-screen') as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
  const glow = tv.getObjectByName('tv-glow') as THREE.PointLight;
  let showTime = 0;
  const tvSwitch = new Switch({
    target: remote,
    name: 'la télé',
    onChange: (on) => {
      screen.material.emissive.set(on ? 0x3d6fa8 : 0x000000);
      screen.material.emissiveIntensity = on ? 1 : 0;
      glow.intensity = on ? 2.5 : 0;
    },
    // Une « émission » : les couleurs de l'écran changent doucement, avec de petits scintillements.
    onUpdate: (on, dt) => {
      if (!on) return;
      showTime += dt;
      const hue = (showTime * 0.05) % 1;
      const flicker = 0.85 + 0.15 * Math.sin(showTime * 13) * Math.sin(showTime * 7.3);
      screen.material.emissive.setHSL(hue, 0.6, 0.5);
      screen.material.emissiveIntensity = flicker;
      glow.color.setHSL(hue, 0.5, 0.6);
      glow.intensity = 2.5 * flicker;
    },
  });
  place(armchair(), -5.1, -2.4, Math.PI / 2);
  place(floorLamp(), -4.7, -halfD + 0.4);
  place(bookshelf(), -halfW + 0.3, 1.2, Math.PI / 2);

  // Coin repas, à droite
  lay(rug(1.6, 0xb8c4a8), 3, -1.6);
  place(diningTable(), 3, -1.6);
  for (const [x, z, angle] of [
    [2.5, -2.45, 0], [3.5, -2.45, 0], [2.5, -0.75, Math.PI], [3.5, -0.75, Math.PI], [1.75, -1.6, Math.PI / 2], [4.25, -1.6, -Math.PI / 2],
  ]) {
    place(chair(), x, z, angle, 0.05);
  }
  place(sideboard(), 3.2, -halfD + 0.3);

  // Coin jeux et plantes
  lay(rug(1.1, 0x9fc7e8), 4, 2.6);
  const toys = toyBox();
  place(toys.group, 4.6, 3.6);
  const toyChest = new Hinged({ pivot: toys.lid, target: toys.group, axis: 'x', closedAngle: 0, openAngle: -1.7, startOpen: false, name: 'le coffre à jouets' });
  place(plant(), halfW - 0.6, -halfD + 0.5);
  place(plant(), -halfW + 0.45, halfD - 0.6);
  place(plant(), halfW - 0.5, halfD - 0.5);
  place(plant(), -0.9, -halfD + 0.45);

  return {
    group,
    floor,
    width,
    depth,
    obstacles,
    cutaway,
    doorway: { x: DOOR_X, z: halfD + T, width: DOOR_WIDTH },
    interactables: [frontDoor, toyChest, tvSwitch],
    frontDoor,
  };
}
