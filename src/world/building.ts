import * as THREE from 'three';
import { CATALOGUE, type CatalogueEntry, type FurnitureType } from './furniture';
import { Hinged, type Interactable } from './interactable';
import { box, mesh, type Footprint } from './shapes';

/** Taille de l'immeuble (largeur le long de la rue, profondeur) et hauteur d'un étage. */
export const BUILDING_WIDTH = 16;
export const BUILDING_DEPTH = 10;
const FLOOR_HEIGHT = 3;
const FLOORS = 3;
const T = 0.2; // épaisseur des murs
const DOOR_HEIGHT = 2.15;

const FACADE = 0xe9d8c4;
const FACADE_DARK = 0xcdb8a2;
const INSIDE = 0xf3efe6;
const TRIM = 0xffffff;

export interface Building {
  group: THREE.Group;
  /** L'intérieur du rez-de-chaussée, pour la caméra et la vue « maison de poupée ». */
  interior: Footprint;
  obstacles: Footprint[];
  interactables: Interactable[];
  /** Portes : leur emprise change quand on les ouvre ou les ferme. */
  doors: { name: string; door: Hinged }[];
  /** Cache les étages et la façade, pour voir dans l'appartement d'en haut. */
  setOpenView(open: boolean): void;
  /** L'intérieur n'est dessiné que quand on est dedans ou tout près (on ne le voit pas d'ailleurs). */
  setInteriorVisible(visible: boolean): void;
}

function noShadow<T extends THREE.Object3D>(o: T): T {
  o.castShadow = false;
  return o;
}

/** Une fenêtre vue des deux côtés : vitre bleutée et encadrement blanc. */
function windowPane(w: number, h: number): THREE.Group {
  const g = new THREE.Group();
  const glass = mesh(new THREE.BoxGeometry(w, h, T + 0.02), 0x9cc9e4);
  glass.castShadow = false;
  g.add(glass);
  for (const side of [-1, 1]) {
    g.add(noShadow(box(w + 0.16, 0.08, 0.06, TRIM, 0, -h / 2 - 0.08, side * (T / 2 + 0.03))));
    g.add(noShadow(box(w + 0.16, 0.08, 0.06, TRIM, 0, h / 2, side * (T / 2 + 0.03))));
    g.add(noShadow(box(0.06, h, 0.06, TRIM, 0, -h / 2, side * (T / 2 + 0.03))));
  }
  return g;
}

/** Un panneau avec du texte, dessiné sur une petite toile. */
export function sign(text: string, width: number, height: number, background: string, color: string): THREE.Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = Math.round((512 * height) / width);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = color;
  ctx.font = `bold ${Math.round(canvas.height * 0.55)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, canvas.width / 2, canvas.height / 2, canvas.width * 0.92);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.05), [
    ...Array.from({ length: 4 }, () => new THREE.MeshStandardMaterial({ color: background })),
    new THREE.MeshStandardMaterial({ map: texture }),
    new THREE.MeshStandardMaterial({ color: background }),
  ]);
}

/**
 * Un immeuble de trois étages, de l'autre côté de la rue. On entre au
 * rez-de-chaussée : un hall avec l'escalier et les boîtes aux lettres, puis un
 * appartement meublé (séjour avec cuisine, et une chambre). La façade donne
 * vers +z, du côté de la maison. (cx, cz) est le centre de l'immeuble.
 */
export function createBuilding(cx: number, cz: number): Building {
  const group = new THREE.Group();
  group.position.set(cx, 0, cz);
  const upper = new THREE.Group(); // étages, toit et plafond du rez-de-chaussée
  const front = new THREE.Group(); // façade du rez-de-chaussée
  upper.userData.mergeRoot = true; // on les cache à part : regroupés séparément
  front.userData.mergeRoot = true;
  group.add(upper, front);
  const hw = BUILDING_WIDTH / 2;
  const hd = BUILDING_DEPTH / 2;
  const obstacles: Footprint[] = [];
  /** Un mur (rectangle au sol, en coordonnées de l'immeuble) qui bloque le passage. */
  const block = (minX: number, maxX: number, minZ: number, maxZ: number, margin = 0.15) =>
    obstacles.push({ minX: cx + minX - margin, maxX: cx + maxX + margin, minZ: cz + minZ - margin, maxZ: cz + maxZ + margin });

  // --- Rez-de-chaussée ------------------------------------------------------
  const floor = mesh(new THREE.BoxGeometry(BUILDING_WIDTH, 0.06, BUILDING_DEPTH), 0xd9d2c5);
  floor.position.y = -0.02;
  floor.castShadow = false;
  group.add(floor);
  // Parquet dans l'appartement.
  const parquet = mesh(new THREE.BoxGeometry(hw + 2.5 - T, 0.02, BUILDING_DEPTH - T * 2), 0xc08a5a);
  parquet.position.set((hw - 2.5) / 2, 0.02, 0);
  parquet.castShadow = false;
  group.add(parquet);

  const H = FLOOR_HEIGHT;
  // Murs du fond et des côtés (l'extérieur couleur façade, l'intérieur clair).
  group.add(box(BUILDING_WIDTH, H, T, FACADE, 0, 0, -hd + T / 2));
  group.add(box(T, H, BUILDING_DEPTH, FACADE, -hw + T / 2, 0, 0));
  group.add(box(T, H, BUILDING_DEPTH, FACADE, hw - T / 2, 0, 0));
  block(-hw, hw, -hd, -hd + T);
  block(-hw, -hw + T, -hd, hd);
  block(hw - T, hw, -hd, hd);

  // Façade avec la porte d'entrée et de grandes fenêtres.
  const entranceX = -5;
  const entranceW = 1.4;
  const eL = entranceX - entranceW / 2;
  const eR = entranceX + entranceW / 2;
  const fz = hd - T / 2;
  front.add(box(eL + hw, H, T, FACADE, (-hw + eL) / 2, 0, fz));
  front.add(box(hw - eR, H, T, FACADE, (eR + hw) / 2, 0, fz));
  front.add(box(entranceW, H - DOOR_HEIGHT, T, FACADE, entranceX, DOOR_HEIGHT, fz));
  block(-hw, eL, hd - T, hd);
  block(eR, hw, hd - T, hd);
  for (const x of [-1.2, 1.8, 5.8]) {
    const w = windowPane(1.6, 1.2);
    w.position.set(x, 0.9 + 0.6, fz);
    front.add(w);
  }
  // Auvent et panneau au-dessus de l'entrée.
  front.add(box(2.4, 0.1, 1.2, 0x3b4a5a, entranceX, 2.5, hd + 0.5));
  const name = sign('Résidence Les Tilleuls', 3.2, 0.45, '#2f4858', '#ffffff');
  name.position.set(entranceX + 2.6, 2.55, hd + 0.04);
  front.add(name);

  // Porte d'entrée : elle s'ouvre vers la rue.
  const leaf = entranceW - 0.08;
  const entrancePivot = new THREE.Group();
  entrancePivot.position.set(eL + 0.04, 0, hd);
  entrancePivot.add(noShadow(box(leaf, DOOR_HEIGHT - 0.05, 0.06, 0x3d5a73, leaf / 2, 0, 0)));
  const entranceGlass = mesh(new THREE.BoxGeometry(leaf * 0.6, 1.1, 0.07), 0x9cc9e4);
  entranceGlass.position.set(leaf / 2, 1.3, 0);
  entrancePivot.add(entranceGlass);
  const entranceTarget = new THREE.Group();
  const entranceZone = new THREE.Mesh(new THREE.BoxGeometry(entranceW, DOOR_HEIGHT, T), new THREE.MeshBasicMaterial({ visible: false }));
  entranceZone.position.set(entranceX, DOOR_HEIGHT / 2, fz);
  entranceZone.userData.aimOnly = true;
  entranceTarget.add(entrancePivot, entranceZone);
  group.add(entranceTarget);
  const m = 0.15;
  const entranceDoor = new Hinged({
    pivot: entrancePivot,
    target: entranceTarget,
    axis: 'y',
    closedAngle: 0,
    openAngle: -Math.PI / 2,
    startOpen: true,
    name: "la porte de l'immeuble",
    footprints: {
      closed: { minX: cx + eL, maxX: cx + eR, minZ: cz + hd - T - m, maxZ: cz + hd + m },
      open: { minX: cx + eL - m, maxX: cx + eL + 0.1 + m, minZ: cz + hd, maxZ: cz + hd + leaf + m },
    },
  });

  // Tout ce qui suit est à l'intérieur : rangé à part, pour ne pas le dessiner de loin.
  const shellCount = group.children.length;

  // Cloison entre le hall et l'appartement, avec la porte de l'appartement.
  const wallX = -2.5;
  const aptDoorZ0 = 1.2;
  const aptDoorW = 1.2;
  group.add(box(T, H, aptDoorZ0 + hd, INSIDE, wallX, 0, (-hd + aptDoorZ0) / 2));
  group.add(box(T, H, hd - aptDoorZ0 - aptDoorW, INSIDE, wallX, 0, (aptDoorZ0 + aptDoorW + hd) / 2));
  group.add(box(T, H - DOOR_HEIGHT, aptDoorW, INSIDE, wallX, DOOR_HEIGHT, aptDoorZ0 + aptDoorW / 2));
  block(wallX - T / 2, wallX + T / 2, -hd, aptDoorZ0);
  block(wallX - T / 2, wallX + T / 2, aptDoorZ0 + aptDoorW, hd);
  const aptLeaf = aptDoorW - 0.08;
  const aptPivot = new THREE.Group();
  aptPivot.position.set(wallX, 0, aptDoorZ0 + 0.04);
  aptPivot.add(noShadow(box(0.06, DOOR_HEIGHT - 0.05, aptLeaf, 0x8a5c34, 0, 0, aptLeaf / 2)));
  const knob = box(0.08, 0.06, 0.06, 0xd4af37, 0, 1.0, aptLeaf - 0.12);
  aptPivot.add(knob);
  const aptTarget = new THREE.Group();
  const aptZone = new THREE.Mesh(new THREE.BoxGeometry(T, DOOR_HEIGHT, aptDoorW), new THREE.MeshBasicMaterial({ visible: false }));
  aptZone.position.set(wallX, DOOR_HEIGHT / 2, aptDoorZ0 + aptDoorW / 2);
  aptZone.userData.aimOnly = true;
  aptTarget.add(aptPivot, aptZone);
  group.add(aptTarget);
  const aptDoor = new Hinged({
    pivot: aptPivot,
    target: aptTarget,
    axis: 'y',
    closedAngle: 0,
    openAngle: -Math.PI / 2, // s'ouvre vers le hall
    startOpen: true,
    name: "la porte de l'appartement",
    footprints: {
      closed: { minX: cx + wallX - T / 2 - m, maxX: cx + wallX + T / 2 + m, minZ: cz + aptDoorZ0, maxZ: cz + aptDoorZ0 + aptDoorW },
      open: { minX: cx + wallX - aptLeaf - m, maxX: cx + wallX, minZ: cz + aptDoorZ0 - m, maxZ: cz + aptDoorZ0 + 0.1 + m },
    },
  });
  // Plaque « Appartement 1 ».
  const plate = sign('Appt 1', 0.5, 0.18, '#d4af37', '#2b2b2b');
  plate.rotation.y = -Math.PI / 2;
  plate.position.set(wallX - T / 2 - 0.03, 1.6, aptDoorZ0 + aptDoorW + 0.4);
  group.add(plate);

  // Cloison entre le séjour et la chambre, avec un passage.
  const bedWallX = 3.5;
  const passZ0 = -0.6;
  const passW = 1.1;
  group.add(box(T, H, passZ0 + hd, INSIDE, bedWallX, 0, (-hd + passZ0) / 2));
  group.add(box(T, H, hd - passZ0 - passW, INSIDE, bedWallX, 0, (passZ0 + passW + hd) / 2));
  group.add(box(T, H - DOOR_HEIGHT, passW, INSIDE, bedWallX, DOOR_HEIGHT, passZ0 + passW / 2));
  block(bedWallX - T / 2, bedWallX + T / 2, -hd, passZ0);
  block(bedWallX - T / 2, bedWallX + T / 2, passZ0 + passW, hd);

  // Hall : escalier, boîtes aux lettres, une plante.
  for (let i = 0; i < 10; i++) {
    group.add(box(1.6, 0.28 * (i + 1), 0.4, 0xbfb6a8, -hw + T + 0.8, 0, -hd + T + 4 - i * 0.4 - 0.2));
  }
  group.add(box(0.06, 0.9, 4, 0x6b4a2e, -hw + T + 1.65, 0.6, -hd + T + 2)); // rampe
  block(-hw, -hw + T + 1.7, -hd, -hd + T + 4);
  const mailboxes = new THREE.Group();
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      mailboxes.add(box(0.35, 0.25, 0.25, 0x8c949c, c * 0.38 - 0.38, 1.0 + r * 0.28, 0));
      mailboxes.add(noShadow(box(0.22, 0.03, 0.02, 0x2b2b2b, c * 0.38 - 0.38, 1.18 + r * 0.28, 0.13)));
    }
  }
  mailboxes.rotation.y = -Math.PI / 2;
  mailboxes.position.set(wallX - T / 2 - 0.13, 0, -2.4);
  group.add(mailboxes);
  block(wallX - 0.45, wallX, -3.1, -1.7);

  // --- L'appartement : séjour avec cuisine, et chambre ------------------------
  const interactables: Interactable[] = [entranceDoor, aptDoor];
  const place = (type: FurnitureType, x: number, z: number, rotation = 0) => {
    const entry: CatalogueEntry = CATALOGUE[type];
    const built = entry.build();
    built.object.position.set(x, 0, z);
    built.object.rotation.y = rotation;
    group.add(built.object);
    if (built.interactables) interactables.push(...built.interactables);
    if (!entry.walkable) {
      group.updateMatrixWorld(true);
      const b = new THREE.Box3().setFromObject(built.object);
      obstacles.push({ minX: b.min.x - 0.15, maxX: b.max.x + 0.15, minZ: b.min.z - 0.15, maxZ: b.max.z + 0.15 });
    }
  };
  // Cuisine le long du mur du fond.
  const kitchenZ = -hd + T + 0.32;
  for (let x = -2.1; x < 1.9; x += 0.6) group.add(box(0.58, 0.85, 0.6, 0xf4f4f4, x + 0.3, 0, kitchenZ));
  group.add(noShadow(box(4.0, 0.05, 0.64, 0x5a5f66, -0.1, 0.85, kitchenZ))); // plan de travail
  group.add(noShadow(box(0.5, 0.03, 0.4, 0x2b2b2b, 0.6, 0.9, kitchenZ))); // plaques
  group.add(noShadow(box(0.45, 0.04, 0.35, 0xbfc5cc, -1.1, 0.88, kitchenZ))); // évier
  group.add(box(0.5, 0.6, 0.35, 0xf4f4f4, -0.6, 1.6, -hd + T + 0.18)); // placards hauts
  group.add(box(0.5, 0.6, 0.35, 0xf4f4f4, 0.0, 1.6, -hd + T + 0.18));
  group.add(box(0.75, 1.9, 0.7, 0xe8ecef, 2.7, 0, -hd + T + 0.37)); // frigo
  group.add(noShadow(box(0.04, 0.5, 0.04, 0x9aa1a8, 2.4, 1.1, -hd + T + 0.74)));
  block(-2.2, 3.1, -hd, -hd + T + 0.8, 0.1);
  place('table-repas', 0.2, -2.0);
  place('chaise', -0.55, -2.0, Math.PI / 2);
  place('chaise', 0.95, -2.0, -Math.PI / 2);
  place('canape', -1.75, 2.8, Math.PI / 2);
  place('table-basse', 0.3, 2.8);
  place('tele', 3.0, 2.8, -Math.PI / 2);
  place('tapis-bleu', 0.3, 2.8);
  place('plante', -2.05, 4.45);
  // Chambre.
  place('lit', 6.6, -3.4);
  place('bureau', 7.45, 2.6, -Math.PI / 2);
  place('chaise', 6.7, 2.6, Math.PI / 2);
  place('bibliotheque', 5.2, 4.55, Math.PI);
  place('plante', 4.0, -4.5);
  place('tapis-vert', 5.6, -1.0);

  const inside = new THREE.Group();
  inside.userData.mergeRoot = true;
  for (const child of group.children.slice(shellCount)) inside.add(child);
  group.add(inside);

  // --- Étages (décor) et toit ----------------------------------------------
  for (let f = 1; f <= FLOORS; f++) {
    const y = f * H;
    const slab = mesh(new THREE.BoxGeometry(BUILDING_WIDTH + 0.3, 0.25, BUILDING_DEPTH + 0.3), f === FLOORS ? 0x8d8f94 : FACADE_DARK);
    slab.position.y = y - 0.12;
    upper.add(slab);
  }
  for (let f = 1; f < FLOORS; f++) {
    const y = f * H;
    const floorGroup = new THREE.Group();
    floorGroup.position.y = y;
    floorGroup.add(box(BUILDING_WIDTH, H, BUILDING_DEPTH, FACADE, 0, 0, 0));
    // Fenêtres sur la façade, le dos et les côtés.
    for (const x of [-6, -3, 0, 3, 6]) {
      for (const side of [1, -1]) {
        const w = windowPane(1.3, 1.3);
        w.position.set(x, 1.6, side * hd);
        floorGroup.add(w);
      }
    }
    for (const z of [-2.5, 2.5]) {
      for (const side of [1, -1]) {
        const w = windowPane(1.3, 1.3);
        w.rotation.y = Math.PI / 2;
        w.position.set(side * hw, 1.6, z);
        floorGroup.add(w);
      }
    }
    // Balcons sur la façade, avec des fleurs.
    for (const x of [-4.5, 1.5]) {
      floorGroup.add(box(2.6, 0.12, 1.0, 0xbdb3a6, x, 0, hd + 0.5));
      floorGroup.add(box(2.6, 0.7, 0.06, TRIM, x, 0.12, hd + 0.97));
      floorGroup.add(box(0.06, 0.7, 1.0, TRIM, x - 1.27, 0.12, hd + 0.5));
      floorGroup.add(box(0.06, 0.7, 1.0, TRIM, x + 1.27, 0.12, hd + 0.5));
      floorGroup.add(box(0.5, 0.25, 0.22, 0xb5651d, x + 0.7, 0.85, hd + 0.9));
      floorGroup.add(box(0.4, 0.15, 0.15, f === 1 ? 0xe0574f : 0xf0a23b, x + 0.7, 1.08, hd + 0.9));
    }
    upper.add(floorGroup);
  }
  // Toit : rebord et petits blocs techniques.
  const roofY = FLOORS * H;
  upper.add(box(BUILDING_WIDTH + 0.3, 0.5, 0.15, FACADE_DARK, 0, roofY, hd + 0.08));
  upper.add(box(BUILDING_WIDTH + 0.3, 0.5, 0.15, FACADE_DARK, 0, roofY, -hd - 0.08));
  upper.add(box(0.15, 0.5, BUILDING_DEPTH + 0.3, FACADE_DARK, hw + 0.08, roofY, 0));
  upper.add(box(0.15, 0.5, BUILDING_DEPTH + 0.3, FACADE_DARK, -hw - 0.08, roofY, 0));
  upper.add(box(1.6, 1.0, 1.4, 0xa3a7ad, -4, roofY, -2));
  upper.add(box(1.0, 0.8, 1.0, 0xa3a7ad, 4.5, roofY, 1.5));

  return {
    group,
    interior: { minX: cx - hw + T, maxX: cx + hw - T, minZ: cz - hd + T, maxZ: cz + hd - T },
    obstacles,
    interactables,
    doors: [
      { name: 'porte-immeuble', door: entranceDoor },
      { name: 'porte-appartement', door: aptDoor },
    ],
    setOpenView(open: boolean) {
      upper.visible = !open;
      front.visible = !open;
    },
    setInteriorVisible(visible: boolean) {
      inside.visible = visible;
    },
  };
}
