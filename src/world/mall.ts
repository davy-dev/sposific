import * as THREE from 'three';
import type { Character } from '../characters/character';
import type { Accessory } from '../characters/appearance';
import { sign } from './building';
import { CATALOGUE, type FurnitureType } from './furniture';
import { Seats, type Interactable } from './interactable';
import { box, mesh, type Footprint } from './shapes';

/** Le centre commercial : largeur (le long de la rue), profondeur, hauteur. */
export const MALL_WIDTH = 36;
export const MALL_DEPTH = 22;
const HEIGHT = 5;
const SHOP_WALL = 3.5; // hauteur des cloisons entre les magasins
const T = 0.2;

/** Ce que fait un achat : changer de vêtement, recevoir un meuble à la maison, ou remplir son sac. */
export type ProductEffect =
  | { kind: 'shirt' | 'pants' | 'shoes'; color: number }
  | { kind: 'accessory'; accessory: Accessory; color: number }
  | { kind: 'furniture'; type: FurnitureType }
  | { kind: 'bag' };

export interface Product {
  name: string;
  price: number;
  shop: string;
  effect: ProductEffect;
}

/** Ce que le jeu fait quand on achète ou qu'on retire de l'argent. */
export interface ShopHandlers {
  buy(product: Product, actor: Character): void;
  withdraw(actor: Character): void;
}

/** Un article en rayon : on le vise et E l'achète. */
class ProductDisplay implements Interactable {
  readonly target: THREE.Object3D;
  private readonly product: Product;
  private readonly handlers: ShopHandlers;

  constructor(target: THREE.Object3D, product: Product, handlers: ShopHandlers) {
    this.target = target;
    this.product = product;
    this.handlers = handlers;
  }

  hint(): string {
    return `acheter ${this.product.name} (${this.product.price} €)`;
  }

  interact(actor: Character): void {
    this.handlers.buy(this.product, actor);
  }

  update(): void {}
}

/** Le distributeur de billets (pour de faux). */
class CashMachine implements Interactable {
  readonly target: THREE.Object3D;
  private readonly handlers: ShopHandlers;

  constructor(target: THREE.Object3D, handlers: ShopHandlers) {
    this.target = target;
    this.handlers = handlers;
  }

  hint(): string {
    return 'retirer de l\u2019argent';
  }

  interact(actor: Character): void {
    this.handlers.withdraw(actor);
  }

  update(): void {}
}

// --- Présentoirs ---------------------------------------------------------------

function clothesRack(color: number): THREE.Group {
  const g = new THREE.Group();
  for (const x of [-0.6, 0.6]) g.add(box(0.05, 1.5, 0.05, 0x9aa1a8, x, 0, 0));
  g.add(box(1.25, 0.04, 0.04, 0x9aa1a8, 0, 1.46, 0));
  g.add(box(1.4, 0.04, 0.5, 0x9aa1a8, 0, 0, 0));
  const shade = new THREE.Color(color);
  for (let i = 0; i < 5; i++) {
    const c = shade.clone().offsetHSL(0, 0, (i - 2) * 0.05).getHex();
    g.add(box(0.06, 0.62, 0.42, c, -0.44 + i * 0.22, 0.82, 0));
  }
  return g;
}

function foldedTable(color: number): THREE.Group {
  const g = new THREE.Group();
  g.add(box(1.2, 0.7, 0.7, 0xd9c49a, 0, 0, 0));
  for (const [x, z] of [[-0.35, -0.15], [0.05, 0.15], [0.38, -0.12]]) {
    for (let k = 0; k < 3; k++) g.add(box(0.32, 0.06, 0.26, color, x, 0.7 + k * 0.065, z));
  }
  return g;
}

function shoeStand(color: number): THREE.Group {
  const g = new THREE.Group();
  for (let level = 0; level < 3; level++) {
    g.add(box(1.2, 0.04, 0.4, 0xf4f4f4, 0, 0.3 + level * 0.45, 0));
    for (const x of [-0.35, 0.05, 0.42]) {
      const shoe = new THREE.Group();
      shoe.add(box(0.14, 0.08, 0.3, color, 0, 0, 0));
      shoe.add(box(0.13, 0.08, 0.13, color, 0, 0.08, -0.08));
      shoe.add(box(0.15, 0.025, 0.31, 0xffffff, 0, -0.02, 0));
      shoe.position.set(x, 0.34 + level * 0.45, 0);
      g.add(shoe);
    }
  }
  g.add(box(0.04, 1.4, 0.4, 0xe0e0e0, -0.6, 0, 0));
  g.add(box(0.04, 1.4, 0.4, 0xe0e0e0, 0.6, 0, 0));
  return g;
}

function hatStand(color: number, accessory: Accessory): THREE.Group {
  const g = new THREE.Group();
  g.add(box(0.5, 0.05, 0.5, 0x3b3f4a, 0, 0, 0));
  g.add(box(0.05, 1.3, 0.05, 0x3b3f4a, 0, 0, 0));
  for (const y of [0.8, 1.05, 1.3]) {
    if (accessory === 'chapeau') {
      const brim = mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.02, 8), color);
      brim.position.y = y;
      const crown = mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.12, 8), color);
      crown.position.y = y + 0.07;
      g.add(brim, crown);
    } else {
      const dome = mesh(new THREE.SphereGeometry(0.12, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2), color);
      dome.position.y = y;
      g.add(dome, box(0.17, 0.015, 0.1, color, 0, y, 0.13));
    }
  }
  return g;
}

/** Une étagère remplie de petits produits de couleur. */
function shelf(colors: number[]): THREE.Group {
  const g = new THREE.Group();
  // Un meuble ouvert : le fond, les côtés et le dessus ; les produits sont bien visibles.
  g.add(box(1.6, 1.6, 0.04, 0xe8e2d6, 0, 0, -0.23));
  g.add(box(0.04, 1.6, 0.45, 0xe8e2d6, -0.78, 0, -0.03));
  g.add(box(0.04, 1.6, 0.45, 0xe8e2d6, 0.78, 0, -0.03));
  g.add(box(1.6, 0.04, 0.45, 0xe8e2d6, 0, 1.58, -0.03));
  for (let level = 0; level < 4; level++) {
    const y = 0.12 + level * 0.38;
    g.add(box(1.5, 0.03, 0.42, 0xd8d0c0, 0, y, 0.02));
    for (let i = 0; i < 6; i++) {
      const c = colors[(i + level) % colors.length];
      const h = 0.14 + ((i * 7 + level * 3) % 5) * 0.03;
      g.add(box(0.18, h, 0.2, c, -0.62 + i * 0.25, y + 0.03, 0.05));
    }
  }
  return g;
}

function fruitStand(color: number): THREE.Group {
  const g = new THREE.Group();
  g.add(box(1.2, 0.6, 0.7, 0xb08a5a, 0, 0, 0));
  for (let i = 0; i < 14; i++) {
    const fruit = mesh(new THREE.IcosahedronGeometry(0.075, 0), color);
    fruit.position.set(-0.45 + (i % 7) * 0.15, 0.66 + Math.floor(i / 7) * 0.08, -0.12 + Math.floor(i / 7) * 0.2);
    g.add(fruit);
  }
  return g;
}

/** Un meuble du catalogue sur une estrade, pour le magasin de meubles. */
function furnitureDisplay(type: FurnitureType): THREE.Group {
  const g = new THREE.Group();
  g.add(box(2.1, 0.08, 1.9, 0xf2d15c, 0, 0, 0));
  const item = CATALOGUE[type].build().object;
  item.position.y = 0.08;
  g.add(item);
  return g;
}

function checkout(color: number): THREE.Group {
  const g = new THREE.Group();
  g.add(box(1.6, 0.9, 0.6, color, 0, 0, 0));
  g.add(box(1.6, 0.04, 0.62, 0x5a5f66, 0, 0.9, 0));
  g.add(box(0.35, 0.25, 0.3, 0x2b2b2b, 0.4, 0.94, 0)); // caisse enregistreuse
  g.add(box(0.3, 0.2, 0.03, 0x6aa6c9, 0.4, 1.2, -0.05));
  return g;
}

// --- Les magasins ----------------------------------------------------------------

interface ShopItem {
  name: string;
  price: number;
  effect: ProductEffect;
  display: () => THREE.Group;
  /** Rayon (pour Zara et H&M) : HOMME, FEMME, ENFANT. */
  section?: string;
}

interface ShopSpec {
  name: string;
  signBackground: string;
  signColor: string;
  floor: number;
  items: ShopItem[];
}

const clothes = (name: string, price: number, kind: 'shirt' | 'pants', color: number, section?: string): ShopItem => ({
  name,
  price,
  effect: { kind, color },
  display: () => (kind === 'shirt' ? clothesRack(color) : foldedTable(color)),
  section,
});
const shoes = (name: string, price: number, color: number): ShopItem => ({ name, price, effect: { kind: 'shoes', color }, display: () => shoeStand(color) });
const hat = (name: string, price: number, accessory: Accessory, color: number): ShopItem => ({
  name,
  price,
  effect: { kind: 'accessory', accessory, color },
  display: () => hatStand(color, accessory),
});
const goods = (name: string, price: number, colors: number[]): ShopItem => ({ name, price, effect: { kind: 'bag' }, display: () => shelf(colors) });
const fruit = (name: string, price: number, color: number): ShopItem => ({ name, price, effect: { kind: 'bag' }, display: () => fruitStand(color) });
const furniture = (name: string, price: number, type: FurnitureType): ShopItem => ({ name, price, effect: { kind: 'furniture', type }, display: () => furnitureDisplay(type) });

/** Les enseignes : leur nom écrit sur la façade, avec des couleurs qui leur ressemblent (sans logo). */
const SHOPS: ShopSpec[] = [
  {
    name: 'Carrefour',
    signBackground: '#ffffff',
    signColor: '#1d4f9c',
    floor: 0xe9eef5,
    items: [
      fruit('des pommes', 2, 0xd23b3b),
      fruit('des bananes', 2, 0xf2d15c),
      goods('une baguette', 1, [0xd9a35b, 0xc88a45]),
      goods('du lait', 1, [0xf4f4f4, 0x6aa6c9]),
      goods('une pizza', 4, [0xe0574f, 0xf2c14e, 0x4caf7a]),
      goods('du chocolat', 2, [0x6b3e26, 0x8a5c34, 0xe8e2d6]),
    ],
  },
  {
    name: 'IKEA',
    signBackground: '#0058a3',
    signColor: '#ffdb00',
    floor: 0xdfe8f2,
    items: [
      furniture('un canapé', 299, 'canape'),
      furniture('un lit', 199, 'lit'),
      furniture('un fauteuil', 89, 'fauteuil'),
      furniture('une bibliothèque', 59, 'bibliotheque'),
    ],
  },
  {
    name: 'Action',
    signBackground: '#0071ce',
    signColor: '#ffffff',
    floor: 0xeef2f6,
    items: [
      goods('un ballon', 4, [0xf4f4f4, 0x1b1b1b, 0xe0574f]),
      goods('une peluche', 6, [0xc8a27a, 0xf5d0a9, 0x8e5fc9]),
      furniture('une plante', 5, 'plante'),
      furniture('un lampadaire', 15, 'lampe'),
    ],
  },
  {
    name: 'Normal',
    signBackground: '#ffffff',
    signColor: '#1b1b1b',
    floor: 0xf4f4f4,
    items: [
      goods('du gel douche', 3, [0x6aa6c9, 0x4caf7a, 0xf5d0a9]),
      goods('une brosse à dents', 2, [0xe0574f, 0x3d7dd9, 0xf2c14e]),
      goods('du maquillage', 5, [0xd9a3b5, 0xb5344c, 0x1b1b1b]),
      goods('des bonbons', 2, [0xff8fb1, 0x8e5fc9, 0xf0a23b]),
    ],
  },
  {
    name: 'Lefties',
    signBackground: '#1b1b1b',
    signColor: '#ffffff',
    floor: 0xf2ebe4,
    items: [
      clothes('un sweat orange', 18, 'shirt', 0xe8873a),
      clothes('un jogging gris', 15, 'pants', 0x8c949c),
      hat('un chapeau de paille', 10, 'chapeau', 0xd9c49a),
    ],
  },
  {
    name: 'NIKE',
    signBackground: '#111111',
    signColor: '#ffffff',
    floor: 0xe6e6e6,
    items: [
      shoes('des baskets Nike', 90, 0xf4f4f4),
      clothes('un t-shirt Nike', 30, 'shirt', 0x1b1b1b),
      hat('une casquette Nike', 20, 'casquette', 0x1b1b1b),
    ],
  },
  {
    name: 'adidas',
    signBackground: '#111111',
    signColor: '#ffffff',
    floor: 0xe6e6e6,
    items: [
      shoes('des baskets Adidas', 80, 0x1f4fa8),
      clothes('un survêtement Adidas', 50, 'pants', 0x1b1b1b),
      clothes('un t-shirt Adidas', 25, 'shirt', 0xf4f4f4),
    ],
  },
  {
    name: 'ZARA',
    signBackground: '#111111',
    signColor: '#ffffff',
    floor: 0xf2efea,
    items: [
      clothes('une chemise homme', 40, 'shirt', 0x6b8fb5, 'HOMME'),
      clothes('un pantalon homme', 45, 'pants', 0x3b3f4a, 'HOMME'),
      clothes('un pull femme', 35, 'shirt', 0xd9a3b5, 'FEMME'),
    ],
  },
  {
    name: 'H&M',
    signBackground: '#ffffff',
    signColor: '#e50010',
    floor: 0xf2efea,
    items: [
      clothes('un t-shirt homme', 15, 'shirt', 0x4caf7a, 'HOMME'),
      clothes('un jean homme', 30, 'pants', 0x3d5a80, 'HOMME'),
      clothes('un t-shirt femme', 15, 'shirt', 0xf2c14e, 'FEMME'),
      clothes('un pyjama enfant', 12, 'shirt', 0x8e5fc9, 'ENFANT'),
    ],
  },
];

export interface Mall {
  group: THREE.Group;
  interior: Footprint;
  obstacles: Footprint[];
  interactables: Interactable[];
  setOpenView(open: boolean): void;
  /** Les magasins ne sont dessinés que quand on est dedans ou tout près. */
  setInteriorVisible(visible: boolean): void;
}

/**
 * Le centre commercial Carrefour, de l'autre côté de la rue : une grande galerie
 * avec neuf magasins (cinq au fond, quatre devant), un distributeur de billets et
 * un banc dans le hall d'entrée. La façade regarde vers +z ; (cx, cz) est son centre.
 */
export function createMall(cx: number, cz: number, handlers: ShopHandlers): Mall {
  const group = new THREE.Group();
  group.position.set(cx, 0, cz);
  const upper = new THREE.Group();
  const front = new THREE.Group();
  upper.userData.mergeRoot = true;
  front.userData.mergeRoot = true;
  group.add(upper, front);
  const hw = MALL_WIDTH / 2;
  const hd = MALL_DEPTH / 2;
  const obstacles: Footprint[] = [];
  const interactables: Interactable[] = [];
  const block = (minX: number, maxX: number, minZ: number, maxZ: number, margin = 0.15) =>
    obstacles.push({ minX: cx + minX - margin, maxX: cx + maxX + margin, minZ: cz + minZ - margin, maxZ: cz + maxZ + margin });
  const wallColor = 0xf4f1ea;

  // Sol et galerie.
  const floor = mesh(new THREE.BoxGeometry(MALL_WIDTH, 0.06, MALL_DEPTH), 0xd9d6cf);
  floor.position.y = -0.02;
  floor.castShadow = false;
  group.add(floor);
  for (let x = -hw + 1; x < hw; x += 2) {
    const tile = box(1, 0.005, 6, 0xcfccc4, x, 0.012, 0);
    tile.castShadow = false;
    tile.raycast = () => {};
    group.add(tile);
  }

  // Murs extérieurs.
  group.add(box(MALL_WIDTH, HEIGHT, T, 0xdad3c8, 0, 0, -hd + T / 2));
  group.add(box(T, HEIGHT, MALL_DEPTH, 0xdad3c8, -hw + T / 2, 0, 0));
  group.add(box(T, HEIGHT, MALL_DEPTH, 0xdad3c8, hw - T / 2, 0, 0));
  block(-hw, hw, -hd, -hd + T);
  block(-hw, -hw + T, -hd, hd);
  block(hw - T, hw, -hd, hd);
  // Façade : grande entrée vitrée au milieu.
  const entrance = 2.5;
  front.add(box(hw - entrance, HEIGHT, T, 0xdad3c8, -(hw + entrance) / 2, 0, hd - T / 2));
  front.add(box(hw - entrance, HEIGHT, T, 0xdad3c8, (hw + entrance) / 2, 0, hd - T / 2));
  front.add(box(entrance * 2, HEIGHT - 3, T, 0xdad3c8, 0, 3, hd - T / 2));
  for (const side of [-1, 1]) {
    // Les portes automatiques, déjà ouvertes.
    const glass = mesh(new THREE.BoxGeometry(1.1, 2.8, 0.06), 0x9cc9e4);
    glass.position.set(side * (entrance + 0.4), 1.4, hd - T - 0.1);
    front.add(glass);
  }
  block(-hw, -entrance, hd - T, hd);
  block(entrance, hw, hd - T, hd);
  // Le toit, et l'enseigne géante.
  const roof = mesh(new THREE.BoxGeometry(MALL_WIDTH + 0.4, 0.3, MALL_DEPTH + 0.4), 0xa3a7ad);
  roof.position.y = HEIGHT;
  roof.castShadow = false; // il ferait trop sombre dedans
  upper.add(roof);
  const bigSign = sign('Carrefour', 9, 1.6, '#ffffff', '#1d4f9c');
  bigSign.position.set(0, HEIGHT + 1.1, hd + 0.05);
  upper.add(bigSign);
  upper.add(box(9.3, 0.15, 0.3, 0xe0574f, 0, HEIGHT + 0.2, hd + 0.05));
  upper.add(box(9.3, 0.15, 0.3, 0x1d4f9c, 0, HEIGHT + 2.0, hd + 0.05));

  // Tout ce qui suit est à l'intérieur : rangé à part, pour ne pas le dessiner de loin.
  const shellCount = group.children.length;

  // Les emplacements des magasins : cinq au fond, quatre devant (le hall d'entrée au milieu).
  const backZ0 = -hd + T;
  const backZ1 = -3;
  const frontZ0 = 3;
  const frontZ1 = hd - T;
  const backWidth = MALL_WIDTH / 5;
  const slots: { x0: number; x1: number; z0: number; z1: number; facing: 1 | -1 }[] = [];
  for (let i = 0; i < 5; i++) slots.push({ x0: -hw + i * backWidth, x1: -hw + (i + 1) * backWidth, z0: backZ0, z1: backZ1, facing: 1 });
  for (const [x0, x1] of [[-hw, -10], [-10, -entrance], [entrance, 10], [10, hw]]) slots.push({ x0, x1, z0: frontZ0, z1: frontZ1, facing: -1 });

  const wall = (x0: number, x1: number, z0: number, z1: number) => {
    group.add(box(x1 - x0, SHOP_WALL, z1 - z0, wallColor, (x0 + x1) / 2, 0, (z0 + z1) / 2));
    block(x0, x1, z0, z1);
  };

  SHOPS.forEach((shop, i) => {
    const s = slots[i];
    const width = s.x1 - s.x0;
    const midX = (s.x0 + s.x1) / 2;
    const wallZ = s.facing === 1 ? s.z1 : s.z0; // la vitrine, côté galerie
    const insideZ0 = s.facing === 1 ? s.z0 : s.z0 + T;
    const insideZ1 = s.facing === 1 ? s.z1 - T : s.z1;
    // Sol du magasin.
    const shopFloor = box(width - T, 0.01, insideZ1 - insideZ0, shop.floor, midX, 0.01, (insideZ0 + insideZ1) / 2);
    shopFloor.castShadow = false;
    group.add(shopFloor);
    // Vitrine avec une large ouverture, et l'enseigne au-dessus.
    const opening = Math.min(3.6, width - 1.6);
    const o0 = midX - opening / 2;
    const o1 = midX + opening / 2;
    const wz0 = s.facing === 1 ? wallZ - T : wallZ;
    wall(s.x0, o0, wz0, wz0 + T);
    wall(o1, s.x1, wz0, wz0 + T);
    group.add(box(opening, SHOP_WALL - 2.6, T, wallColor, midX, 2.6, wz0 + T / 2));
    const label = sign(shop.name, Math.min(4, width - 1), 0.6, shop.signBackground, shop.signColor);
    label.position.set(midX, 3.0, wz0 + T / 2 + s.facing * 0.13);
    if (s.facing === -1) label.rotation.y = Math.PI;
    group.add(label);
    // Cloisons sur les côtés (entre deux magasins voisins, une seule suffit).
    if (s.x0 > -hw + 0.01) wall(s.x0 - T / 2, s.x0 + T / 2, insideZ0, insideZ1);
    if (i === 6) wall(s.x1 - T / 2, s.x1 + T / 2, insideZ0, insideZ1); // côté hall d'entrée

    // La caisse, près de l'entrée du magasin.
    const desk = checkout(0xe8e2d6);
    const deskZ = wallZ - s.facing * 1.3;
    desk.position.set(s.x1 - 1.1, 0, deskZ);
    group.add(desk);
    block(s.x1 - 1.9, s.x1 - 0.3, deskZ - 0.3, deskZ + 0.3, 0.1);

    // Les articles, alignés au fond du magasin (et sur une seconde rangée s'il le faut).
    const deep = insideZ1 - insideZ0;
    const isFurniture = shop.items[0].effect.kind === 'furniture';
    const back = isFurniture ? 1.15 : 1.0;
    const rowZ = s.facing === 1 ? insideZ0 + back : insideZ1 - back;
    const perRow = isFurniture ? 2 : 3;
    const sections = new Set<string>();
    shop.items.forEach((item, k) => {
      const row = Math.floor(k / perRow);
      const col = k % perRow;
      const countInRow = Math.min(perRow, shop.items.length - row * perRow);
      const x = s.x0 + (width * (col + 1)) / (countInRow + 1);
      const z = rowZ + s.facing * row * (isFurniture ? 2.6 : Math.min(2.4, deep / 3));
      const display = item.display();
      display.position.set(x, 0, z);
      display.rotation.y = s.facing === 1 ? 0 : Math.PI; // face à la galerie
      group.add(display);
      const tag = sign(`${item.price} €`, 0.5, 0.22, '#ffffff', '#e0574f');
      tag.position.set(0, isFurniture ? 1.6 : 1.75, 0.3);
      display.add(tag);
      if (item.section && !sections.has(item.section)) {
        sections.add(item.section);
        const sectionSign = sign(item.section, 1.2, 0.3, '#1b1b1b', '#ffffff');
        sectionSign.position.set(0, 2.3, 0);
        display.add(sectionSign);
      }
      group.updateMatrixWorld(true);
      const b = new THREE.Box3().setFromObject(display);
      obstacles.push({ minX: b.min.x - 0.15, maxX: b.max.x + 0.15, minZ: b.min.z - 0.15, maxZ: b.max.z + 0.15 });
      interactables.push(new ProductDisplay(display, { name: item.name, price: item.price, shop: shop.name, effect: item.effect }, handlers));
    });
  });

  // Hall d'entrée : distributeur de billets, banc et plantes.
  const atm = new THREE.Group();
  atm.add(box(0.8, 1.7, 0.5, 0x3b4a5a, 0, 0, 0));
  atm.add(box(0.5, 0.35, 0.03, 0x6aa6c9, 0, 1.15, 0.26));
  atm.add(box(0.35, 0.04, 0.05, 0x1b1b1b, 0, 0.85, 0.27));
  const atmSign = sign('€ BILLETS', 0.8, 0.22, '#2f8f4e', '#ffffff');
  atmSign.position.set(0, 1.85, 0.2);
  atm.add(atmSign);
  atm.position.set(-entrance + 0.5, 0, frontZ0 + 2.2);
  atm.rotation.y = Math.PI / 2;
  group.add(atm);
  block(-entrance, -entrance + 0.9, frontZ0 + 1.7, frontZ0 + 2.7);
  interactables.push(new CashMachine(atm, handlers));

  const bench = new THREE.Group();
  for (const z of [-0.12, 0, 0.12]) bench.add(box(1.4, 0.04, 0.1, 0xb07a4a, 0, 0.42, z));
  for (const x of [-0.6, 0.6]) bench.add(box(0.06, 0.42, 0.4, 0x2f2f35, x, 0, 0));
  const places = [-0.35, 0.35].map((x) => {
    const p = new THREE.Object3D();
    p.position.set(x, 0.46, 0);
    bench.add(p);
    return p;
  });
  bench.position.set(entrance - 0.5, 0, frontZ0 + 3.2);
  bench.rotation.y = -Math.PI / 2;
  group.add(bench);
  block(entrance - 0.8, entrance - 0.2, frontZ0 + 2.4, frontZ0 + 4.0);
  interactables.push(new Seats(bench, places, () => group.parent ?? group, 'le banc'));
  for (const x of [-entrance + 0.5, entrance - 0.5]) {
    const pot = box(0.5, 0.5, 0.5, 0xb5651d, x, 0, frontZ1 - 0.6);
    const leaves = mesh(new THREE.IcosahedronGeometry(0.45, 0), 0x4c9a52);
    leaves.position.set(x, 0.95, frontZ1 - 0.6);
    group.add(pot, leaves);
    block(x - 0.3, x + 0.3, frontZ1 - 0.9, frontZ1 - 0.3);
  }

  const inside = new THREE.Group();
  inside.userData.mergeRoot = true;
  for (const child of group.children.slice(shellCount)) inside.add(child);
  group.add(inside);

  return {
    group,
    interior: { minX: cx - hw + T, maxX: cx + hw - T, minZ: cz - hd + T, maxZ: cz + hd - T },
    obstacles,
    interactables,
    setOpenView(open: boolean) {
      upper.visible = !open;
      front.visible = !open;
    },
    setInteriorVisible(visible: boolean) {
      inside.visible = visible;
    },
  };
}
