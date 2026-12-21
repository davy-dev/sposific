import { isFurnitureType, type FurnitureType } from './furniture';

/** Un meuble posé dans la pièce. */
export interface PlacedItem {
  id: string;
  type: FurnitureType;
  x: number;
  z: number;
  /** Rotation autour de la verticale, en radians (0 = tourné vers le jardin). */
  rotation: number;
}

/**
 * Une cloison à l'intérieur de la maison, droite (horizontale ou verticale).
 * Les positions sont des fractions de la largeur et de la profondeur (de 0 à 1),
 * pour que les pièces suivent quand on agrandit la maison. `doors` : position de
 * chaque porte le long de la cloison (de 0 à 1).
 */
export interface InteriorWall {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  doors: number[];
}

/** Tout ce qui décrit la pièce : c'est ce que l'éditeur modifie et ce qu'on sauvegarde. */
export interface RoomLayout {
  width: number;
  depth: number;
  wallColor: number;
  floorColor: number;
  /** Les cloisons qui séparent les pièces (chambres, salle de bain). */
  walls: InteriorWall[];
  items: PlacedItem[];
}

export const WIDTH_RANGE = { min: 6, max: 16 };
export const DEPTH_RANGE = { min: 5, max: 12 };

let nextId = 1;
export function newItemId(): string {
  return `m${Date.now().toString(36)}${(nextId++).toString(36)}`;
}

const item = (type: FurnitureType, x: number, z: number, rotation = 0): PlacedItem => ({ id: newItemId(), type, x, z, rotation });

/**
 * La maison de départ : à l'arrière, la chambre des enfants, la salle de bain et
 * la chambre des parents ; à l'avant, le salon et la cuisine avec le coin repas.
 */
export function defaultLayout(): RoomLayout {
  const width = 14;
  const depth = 10;
  // Cloisons, en mètres : z = -0.8 sur toute la largeur, x = -2 et x = 1.5 vers le fond.
  const fx = (x: number) => x / width + 0.5;
  const fz = (z: number) => z / depth + 0.5;
  const along = (x: number) => (x + width / 2) / width;
  return {
    width,
    depth,
    wallColor: 0xe8dcc8,
    floorColor: 0xc89b6d,
    walls: [
      { ax: 0, az: fz(-0.8), bx: 1, bz: fz(-0.8), doors: [along(-5.3), along(-0.25), along(2.4)] },
      { ax: fx(-2), az: 0, bx: fx(-2), bz: fz(-0.8), doors: [] },
      { ax: fx(1.5), az: 0, bx: fx(1.5), bz: fz(-0.8), doors: [] },
    ],
    items: [
      // Chambre des enfants (Camron et Keyliah)
      item('lit-enfant', -6.3, -4.05),
      item('lit-enfant', -4.9, -4.05),
      item('coffre-jouets', -3.1, -4.5),
      item('armoire', -6.7, -1.8, Math.PI / 2),
      item('tapis-bleu', -4.5, -2.5),
      item('plante', -2.45, -3.6),
      // Salle de bain
      item('baignoire', -1.1, -4.55, Math.PI / 2),
      item('toilettes', 1.0, -4.7),
      item('lavabo', -1.75, -2.4, Math.PI / 2),
      item('machine-laver', 1.18, -2.0, -Math.PI / 2),
      // Chambre des parents (Rudy et Leila)
      item('lit', 4.6, -3.95),
      item('table-de-nuit', 3.45, -4.7),
      item('table-de-nuit', 5.75, -4.7),
      item('armoire', 6.7, -2.2, -Math.PI / 2),
      item('plante', 6.6, -4.6),
      // Salon
      item('tapis', -3.0, 1.8),
      item('canape', -3.0, -0.25),
      item('table-basse', -3.0, 1.6),
      item('tele', -3.0, 3.7, Math.PI),
      item('fauteuil', -6.1, 1.6, Math.PI / 2),
      item('lampe', -6.5, -0.3),
      item('bibliotheque', -6.7, 3.6, Math.PI / 2),
      item('plante', -6.5, 4.5),
      item('plante', -0.3, 4.5),
      // Cuisine et coin repas
      item('frigo', 6.64, -0.25, -Math.PI / 2),
      item('plan-travail', 6.68, 0.85, -Math.PI / 2),
      item('evier', 6.68, 2.05, -Math.PI / 2),
      item('cuisiniere', 6.67, 3.0, -Math.PI / 2),
      item('plan-travail', 6.68, 4.0, -Math.PI / 2),
      item('tapis-vert', 3.8, 2.2),
      item('table-repas', 3.8, 2.2),
      item('chaise', 3.3, 1.35),
      item('chaise', 4.3, 1.35),
      item('chaise', 3.3, 3.05, Math.PI),
      item('chaise', 4.3, 3.05, Math.PI),
    ],
  };
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** Garde chaque meuble à l'intérieur de la pièce (après un changement de taille). */
export function keepItemsInside(layout: RoomLayout): RoomLayout {
  const mx = layout.width / 2 - 0.4;
  const mz = layout.depth / 2 - 0.4;
  return { ...layout, items: layout.items.map((i) => ({ ...i, x: clamp(i.x, -mx, mx), z: clamp(i.z, -mz, mz) })) };
}

/** Répare une pièce lue depuis la sauvegarde (champ manquant ou abîmé). */
export function sanitizeLayout(raw: unknown): RoomLayout | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const num = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
  const color = (v: unknown, fallback: number) => (typeof v === 'number' && v >= 0 && v <= 0xffffff ? Math.round(v) : fallback);
  const d = defaultLayout();
  const items = Array.isArray(r.items) ? r.items : [];
  return keepItemsInside({
    width: clamp(num(r.width, d.width), WIDTH_RANGE.min, WIDTH_RANGE.max),
    depth: clamp(num(r.depth, d.depth), DEPTH_RANGE.min, DEPTH_RANGE.max),
    wallColor: color(r.wallColor, d.wallColor),
    floorColor: color(r.floorColor, d.floorColor),
    walls: Array.isArray(r.walls) ? r.walls.filter(isWall).slice(0, 30) : d.walls,
    items: items
      .filter((i): i is Record<string, unknown> => typeof i === 'object' && i !== null && isFurnitureType((i as Record<string, unknown>).type))
      .slice(0, 200)
      .map((i) => ({
        id: typeof i.id === 'string' ? i.id : newItemId(),
        type: i.type as FurnitureType,
        x: num(i.x, 0),
        z: num(i.z, 0),
        rotation: num(i.rotation, 0),
      })),
  });
}

function isWall(w: unknown): w is InteriorWall {
  if (typeof w !== 'object' || w === null) return false;
  const v = w as Record<string, unknown>;
  const frac = (n: unknown) => typeof n === 'number' && n >= 0 && n <= 1;
  return frac(v.ax) && frac(v.az) && frac(v.bx) && frac(v.bz) && Array.isArray(v.doors) && v.doors.every(frac);
}

// v2 : la maison a maintenant des pièces séparées par des cloisons.
const STORAGE_KEY = 'sposific.room.v2';

export function loadLayout(): RoomLayout {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return sanitizeLayout(JSON.parse(raw)) ?? defaultLayout();
  } catch {
    // Sauvegarde illisible : on repart de la maison de départ.
  }
  return defaultLayout();
}

export function saveLayout(layout: RoomLayout): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(layout));
  } catch {
    // Stockage plein ou désactivé : tant pis.
  }
}
