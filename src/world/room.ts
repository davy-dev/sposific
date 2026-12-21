import * as THREE from 'three';
import { CATALOGUE, type CatalogueEntry } from './furniture';
import { Hinged, type Interactable } from './interactable';
import type { RoomLayout } from './layout';
import { box, mesh, type Footprint } from './shapes';

export type { Footprint } from './shapes';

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
  /** Ce qu'on peut ouvrir, allumer ou utiliser avec la touche E. */
  interactables: Interactable[];
  /** La porte d'entrée, dont l'emprise au sol change quand on l'ouvre. */
  frontDoor: Hinged;
  /** Les meubles posés, par identifiant. */
  items: Map<string, THREE.Object3D>;
}

export const WALL_HEIGHT = 2.6;
const WALL_THICKNESS = 0.2;
const DOOR_WIDTH = 1.3;
const DOOR_HEIGHT = 2.15;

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
 * Construit la pièce décrite par `layout`, centrée sur l'origine : sol, murs,
 * porte d'entrée, fenêtres, puis chaque meuble du catalogue.
 * En vue d'ensemble, seuls les murs du fond et de gauche sont visibles, comme
 * une maison de poupée, pour que la caméra voie toujours l'intérieur.
 */
export function createRoom(layout: RoomLayout): Room {
  const { width, depth } = layout;
  const group = new THREE.Group();
  const obstacles: Footprint[] = [];
  const halfW = width / 2;
  const halfD = depth / 2;

  // Sol en parquet : des lattes de deux teintes.
  const plankColor = new THREE.Color(layout.floorColor).multiplyScalar(0.92).getHex();
  const floor = mesh(new THREE.BoxGeometry(width, 0.1, depth), layout.floorColor);
  floor.position.y = -0.05;
  floor.castShadow = false;
  floor.name = 'floor';
  group.add(floor);
  for (let i = 0; i < width / 0.5; i++) {
    if (i % 2 === 0) continue;
    const plankWidth = Math.min(0.5, width - i * 0.5);
    const plank = box(plankWidth, 0.005, depth, plankColor, -halfW + i * 0.5 + plankWidth / 2, 0, 0);
    plank.castShadow = false;
    plank.raycast = () => {}; // les clics passent au travers, jusqu'au sol
    group.add(plank);
  }

  // Murs
  const wallColor = layout.wallColor;
  group.add(box(width + WALL_THICKNESS, WALL_HEIGHT, WALL_THICKNESS, wallColor, -WALL_THICKNESS / 2, 0, -halfD - WALL_THICKNESS / 2));
  group.add(box(WALL_THICKNESS, WALL_HEIGHT, depth, wallColor, -halfW - WALL_THICKNESS / 2, 0, 0));
  // Plinthes
  group.add(box(width, 0.1, 0.03, 0xffffff, 0, 0, -halfD + 0.015));
  group.add(box(0.03, 0.1, depth, 0xffffff, -halfW + 0.015, 0, 0));

  // Murs amovibles. Ils ne projettent pas d'ombre, sinon ils cacheraient le soleil.
  const cutaway = new THREE.Group();
  cutaway.name = 'cutaway';
  cutaway.userData.mergeRoot = true;
  const noShadow = (m: THREE.Mesh) => {
    m.castShadow = false;
    return m;
  };
  // Mur de devant, en deux morceaux autour de l'ouverture de la porte.
  const T = WALL_THICKNESS;
  // La porte reste près du milieu, même dans une petite pièce.
  const DOOR_X = Math.min(1.2, halfW - DOOR_WIDTH / 2 - 0.4);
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
  sideWindow.position.set(halfW - 0.02, 0.9, Math.max(-halfD + 1, -1.4));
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
  win.position.set(Math.min(0.4, halfW - 1), 0.9, -halfD + 0.02);
  group.add(win);

  // Les meubles, posés d'après la description de la pièce.
  const interactables: Interactable[] = [frontDoor];
  const items = new Map<string, THREE.Object3D>();
  for (const placed of layout.items) {
    const entry: CatalogueEntry = CATALOGUE[placed.type];
    const built = entry.build();
    const object = built.object;
    object.position.set(placed.x, 0, placed.z);
    object.rotation.y = placed.rotation;
    object.userData.itemId = placed.id; // pour retrouver le meuble depuis un clic
    group.add(object);
    items.set(placed.id, object);
    if (built.interactables) interactables.push(...built.interactables);
    if (!entry.walkable) obstacles.push(footprintOf(object));
  }

  return {
    group,
    floor,
    width,
    depth,
    obstacles,
    cutaway,
    doorway: { x: DOOR_X, z: halfD + T, width: DOOR_WIDTH },
    interactables,
    frontDoor,
    items,
  };
}

/** L'emprise au sol d'un objet, avec une petite marge pour ne pas le frôler. */
export function footprintOf(object: THREE.Object3D, margin = 0.15): Footprint {
  object.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(object);
  return { minX: bounds.min.x - margin, maxX: bounds.max.x + margin, minZ: bounds.min.z - margin, maxZ: bounds.max.z + margin };
}
