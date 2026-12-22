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
  /** Les cloisons entre les pièces, avec leurs portes. */
  partitions: THREE.Group;
  /** Les portes des pièces (chambres, salle de bain), avec leur nom pour la grille de déplacement. */
  innerDoors: { name: string; door: Hinged }[];
  /** Vue d'ensemble : on cache les murs avant et on abaisse les cloisons pour voir dans les pièces. */
  setOverview(overview: boolean): void;
  /** Meubles et cloisons dessinés ou non (de loin, en 1re et 3e personne, on ne les voit pas). */
  setInteriorVisible(visible: boolean): void;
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

  // Les cloisons entre les pièces, avec une porte qu'on ouvre et ferme avec E.
  const partitions = new THREE.Group();
  partitions.userData.mergeRoot = true;
  group.add(partitions);
  const innerDoors: { name: string; door: Hinged }[] = [];
  const INNER_DOOR = 1.1;
  const INNER_DOOR_HEIGHT = 2.05;
  const pt = 0.12; // épaisseur d'une cloison
  const doorColors = [0xf2f2f2, 0x9cc9e4, 0xf2f2f2, 0xf5d0a9];
  layout.walls.forEach((wall, wi) => {
    const ax = (wall.ax - 0.5) * width;
    const az = (wall.az - 0.5) * depth;
    const bx = (wall.bx - 0.5) * width;
    const bz = (wall.bz - 0.5) * depth;
    const alongX = Math.abs(bx - ax) >= Math.abs(bz - az);
    const start = alongX ? Math.min(ax, bx) : Math.min(az, bz);
    const end = alongX ? Math.max(ax, bx) : Math.max(az, bz);
    const fixed = alongX ? az : ax;
    const length = end - start;
    const doors = wall.doors.map((t) => start + t * length).sort((a, b) => a - b);
    /** Un morceau de cloison entre a et b (le long de la cloison), de la hauteur h posé à y. */
    const piece = (a: number, b: number, y: number, h: number) => {
      if (b - a < 0.01) return;
      const mid = (a + b) / 2;
      const m = alongX ? box(b - a, h, pt, wallColor, mid, y, fixed) : box(pt, h, b - a, wallColor, fixed, y, mid);
      partitions.add(m);
      if (y === 0) {
        const margin = 0.15;
        obstacles.push(
          alongX
            ? { minX: a - margin, maxX: b + margin, minZ: fixed - pt / 2 - margin, maxZ: fixed + pt / 2 + margin }
            : { minX: fixed - pt / 2 - margin, maxX: fixed + pt / 2 + margin, minZ: a - margin, maxZ: b + margin },
        );
      }
    };
    let cursor = start;
    doors.forEach((center, di) => {
      const d0 = Math.max(start, center - INNER_DOOR / 2);
      const d1 = Math.min(end, center + INNER_DOOR / 2);
      piece(cursor, d0, 0, WALL_HEIGHT);
      piece(d0, d1, INNER_DOOR_HEIGHT, WALL_HEIGHT - INNER_DOOR_HEIGHT); // au-dessus de la porte
      cursor = d1;
      // Le battant, sur sa charnière au bord de l'ouverture.
      const leaf = d1 - d0 - 0.06;
      const pivot = new THREE.Group();
      const color = doorColors[(wi + di) % doorColors.length];
      if (alongX) {
        pivot.position.set(d0 + 0.03, 0, fixed);
        pivot.add(box(leaf, INNER_DOOR_HEIGHT - 0.04, 0.05, color, leaf / 2, 0, 0));
        pivot.add(box(0.06, 0.05, 0.08, 0xd4af37, leaf - 0.1, 1.0, 0));
      } else {
        pivot.position.set(fixed, 0, d0 + 0.03);
        pivot.add(box(0.05, INNER_DOOR_HEIGHT - 0.04, leaf, color, 0, 0, leaf / 2));
        pivot.add(box(0.08, 0.05, 0.06, 0xd4af37, 0, 1.0, leaf - 0.1));
      }
      const target = new THREE.Group();
      const zone = new THREE.Mesh(
        alongX ? new THREE.BoxGeometry(d1 - d0, INNER_DOOR_HEIGHT, pt) : new THREE.BoxGeometry(pt, INNER_DOOR_HEIGHT, d1 - d0),
        new THREE.MeshBasicMaterial({ visible: false }),
      );
      zone.position.set(alongX ? (d0 + d1) / 2 : fixed, INNER_DOOR_HEIGHT / 2, alongX ? fixed : (d0 + d1) / 2);
      zone.userData.aimOnly = true;
      target.add(pivot, zone);
      partitions.add(target);
      const m = 0.15;
      // Le battant s'ouvre vers l'avant de la maison (+z) ou vers la gauche (-x).
      const door = new Hinged({
        pivot,
        target,
        axis: 'y',
        closedAngle: 0,
        openAngle: -Math.PI / 2,
        startOpen: true,
        name: 'la porte',
        footprints: alongX
          ? {
              closed: { minX: d0, maxX: d1, minZ: fixed - pt / 2 - m, maxZ: fixed + pt / 2 + m },
              open: { minX: d0 - m, maxX: d0 + 0.1 + m, minZ: fixed, maxZ: fixed + leaf + m },
            }
          : {
              closed: { minX: fixed - pt / 2 - m, maxX: fixed + pt / 2 + m, minZ: d0, maxZ: d1 },
              open: { minX: fixed - leaf - m, maxX: fixed, minZ: d0 - m, maxZ: d0 + 0.1 + m },
            },
      });
      innerDoors.push({ name: `porte-piece-${wi}-${di}`, door });
    });
    piece(cursor, end, 0, WALL_HEIGHT);
  });

  // Les meubles, posés d'après la description de la pièce.
  const interactables: Interactable[] = [frontDoor, ...innerDoors.map((d) => d.door)];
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
    partitions,
    innerDoors,
    setOverview(overview: boolean) {
      cutaway.visible = !overview;
      // Cloisons abaissées, comme dans une maison de poupée vue d'en haut.
      partitions.scale.y = overview ? 0.4 : 1;
    },
    setInteriorVisible(visible: boolean) {
      partitions.visible = visible;
      for (const item of items.values()) item.visible = visible;
    },
  };
}

/** L'emprise au sol d'un objet, avec une petite marge pour ne pas le frôler. */
export function footprintOf(object: THREE.Object3D, margin = 0.15): Footprint {
  object.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(object);
  return { minX: bounds.min.x - margin, maxX: bounds.max.x + margin, minZ: bounds.min.z - margin, maxZ: bounds.max.z + margin };
}
