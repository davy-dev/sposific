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

/** Tout ce qui décrit la pièce : c'est ce que l'éditeur modifie et ce qu'on sauvegarde. */
export interface RoomLayout {
  width: number;
  depth: number;
  wallColor: number;
  floorColor: number;
  items: PlacedItem[];
}

export const WIDTH_RANGE = { min: 6, max: 16 };
export const DEPTH_RANGE = { min: 5, max: 12 };

let nextId = 1;
export function newItemId(): string {
  return `m${Date.now().toString(36)}${(nextId++).toString(36)}`;
}

const item = (type: FurnitureType, x: number, z: number, rotation = 0): PlacedItem => ({ id: newItemId(), type, x, z, rotation });

/** La grande pièce à vivre de départ : coin salon, coin repas, coin jeux. */
export function defaultLayout(): RoomLayout {
  const halfW = 6;
  const halfD = 4.5;
  return {
    width: 12,
    depth: 9,
    wallColor: 0xe8dcc8,
    floorColor: 0xc89b6d,
    items: [
      // Coin salon, à gauche
      item('tapis', -3, -2.3),
      item('canape', -3, -halfD + 0.6),
      item('table-basse', -3, -2.5),
      item('tele', -3, -0.6, Math.PI),
      item('fauteuil', -5.1, -2.4, Math.PI / 2),
      item('lampe', -4.7, -halfD + 0.4),
      item('bibliotheque', -halfW + 0.3, 1.2, Math.PI / 2),
      // Coin repas, à droite
      item('tapis-vert', 3, -1.6),
      item('table-repas', 3, -1.6),
      item('chaise', 2.5, -2.45),
      item('chaise', 3.5, -2.45),
      item('chaise', 2.5, -0.75, Math.PI),
      item('chaise', 3.5, -0.75, Math.PI),
      item('chaise', 1.75, -1.6, Math.PI / 2),
      item('chaise', 4.25, -1.6, -Math.PI / 2),
      item('buffet', 3.2, -halfD + 0.3),
      // Coin jeux et plantes
      item('tapis-bleu', 4, 2.6),
      item('coffre-jouets', 4.6, 3.6),
      item('plante', halfW - 0.6, -halfD + 0.5),
      item('plante', -halfW + 0.45, halfD - 0.6),
      item('plante', halfW - 0.5, halfD - 0.5),
      item('plante', -0.9, -halfD + 0.45),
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

const STORAGE_KEY = 'sposific.room.v1';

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
