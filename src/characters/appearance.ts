/** Tout ce qui rend un personnage unique. C'est ce que l'éditeur modifie et ce qu'on sauvegarde. */
export interface Appearance {
  name: string;
  /** Taille : 0.7 (enfant) à 1.1 (grand). */
  height: number;
  /** Carrure : 0.8 (fin) à 1.3 (costaud). */
  build: number;
  skin: number;
  hairStyle: HairStyle;
  hair: number;
  shirt: number;
  pants: number;
  shoes: number;
  accessory: Accessory;
  accessoryColor: number;
}

export const HAIR_STYLES = [
  'court', 'long', 'lisses', 'carre', 'queue', 'chignon', 'couettes', 'tresses', 'tresses-longues',
  'nattes-collees', 'afro', 'macarons', 'boucles', 'dreadlocks', 'herisse', 'iroquoise', 'chauve',
] as const;
export type HairStyle = (typeof HAIR_STYLES)[number];
export const HAIR_STYLE_LABELS: Record<HairStyle, string> = {
  court: 'Court',
  long: 'Long',
  lisses: 'Longs et lisses',
  carre: 'Carré à frange',
  queue: 'Queue de cheval',
  chignon: 'Chignon',
  couettes: 'Couettes',
  tresses: 'Deux tresses',
  'tresses-longues': 'Tresses longues',
  'nattes-collees': 'Nattes collées',
  afro: 'Afro',
  macarons: 'Macarons afro',
  boucles: 'Bouclés',
  dreadlocks: 'Dreadlocks',
  herisse: 'Hérissé',
  iroquoise: 'Iroquoise',
  chauve: 'Chauve',
};

export const ACCESSORIES = ['aucun', 'lunettes', 'casquette', 'chapeau', 'noeud'] as const;
export type Accessory = (typeof ACCESSORIES)[number];
export const ACCESSORY_LABELS: Record<Accessory, string> = {
  aucun: 'Aucun',
  lunettes: 'Lunettes',
  casquette: 'Casquette',
  chapeau: 'Chapeau',
  noeud: 'Nœud',
};

export const HEIGHT_RANGE = { min: 0.7, max: 1.1 };
export const BUILD_RANGE = { min: 0.8, max: 1.3 };

/** Couleurs proposées dans l'éditeur (on peut aussi choisir n'importe quelle couleur). */
export const PALETTES = {
  skin: [0xffdbac, 0xf1c27d, 0xe0ac69, 0xc68642, 0x8d5524, 0x5c3a1e],
  hair: [0x1c1c1c, 0x3b2a1e, 0x7a4a2a, 0xc98a3c, 0xe8d18a, 0xb0b0b0, 0xd94f4f, 0x5b6ee1],
  clothes: [0xe0574f, 0xf0a23b, 0xf2d34f, 0x5fb36a, 0x4f8fc9, 0x34495e, 0x8e5fc9, 0xf2f2f2, 0x2a2a2a],
  shoes: [0x222222, 0xf2f2f2, 0x7a4a2a, 0xe0574f, 0x4f8fc9],
} as const;

export const defaultAppearance: Appearance = {
  name: 'Camron',
  height: 0.9,
  build: 1,
  skin: 0xf1c27d,
  hairStyle: 'court',
  hair: 0x3b2a1e,
  shirt: 0xe0574f,
  pants: 0x34495e,
  shoes: 0x222222,
  accessory: 'aucun',
  accessoryColor: 0x2a2a2a,
};

/** La famille présente au tout premier lancement. */
export const starterCast: Appearance[] = [
  // Camron, le grand frère au t-shirt rouge
  defaultAppearance,
  // Keyliah, la petite sœur
  {
    name: 'Keyliah',
    height: 0.78,
    build: 0.9,
    skin: 0xc68642,
    hairStyle: 'queue',
    hair: 0x1c1c1c,
    shirt: 0xf2d34f,
    pants: 0x4f8fc9,
    shoes: 0xf2f2f2,
    accessory: 'noeud',
    accessoryColor: 0xe0574f,
  },
  // Rudy, le papa
  {
    name: 'Rudy',
    height: 1.06,
    build: 1.2,
    skin: 0xe0ac69,
    hairStyle: 'court',
    hair: 0x1c1c1c,
    shirt: 0x5fb36a,
    pants: 0x7a4a2a,
    shoes: 0x7a4a2a,
    accessory: 'lunettes',
    accessoryColor: 0x2a2a2a,
  },
  // Leila, la maman
  {
    name: 'Leila',
    height: 1.0,
    build: 0.9,
    skin: 0xe0ac69,
    hairStyle: 'long',
    hair: 0x7a4a2a,
    shirt: 0x8e5fc9,
    pants: 0x2a2a2a,
    shoes: 0xe0574f,
    accessory: 'aucun',
    accessoryColor: 0xf2d34f,
  },
];

const NAMES = ['Nina', 'Tom', 'Zoé', 'Hugo', 'Lina', 'Noé', 'Jade', 'Sacha', 'Inès', 'Malo', 'Rose', 'Gaspard'];

function pick<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

function between(min: number, max: number): number {
  return Math.round((min + Math.random() * (max - min)) * 100) / 100;
}

/** Un personnage tiré au hasard. On garde le nom si on en donne un. */
export function randomAppearance(name = pick(NAMES)): Appearance {
  return {
    name,
    height: between(HEIGHT_RANGE.min, HEIGHT_RANGE.max),
    build: between(BUILD_RANGE.min, BUILD_RANGE.max),
    skin: pick(PALETTES.skin),
    hairStyle: pick(HAIR_STYLES),
    hair: pick(PALETTES.hair),
    shirt: pick(PALETTES.clothes),
    pants: pick(PALETTES.clothes),
    shoes: pick(PALETTES.shoes),
    accessory: pick(ACCESSORIES),
    accessoryColor: pick(PALETTES.clothes),
  };
}

/** Répare une apparence lue depuis la sauvegarde (champ manquant ou abîmé). */
export function sanitizeAppearance(raw: unknown): Appearance {
  const a = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const d = defaultAppearance;
  const color = (v: unknown, fallback: number) => (typeof v === 'number' && v >= 0 && v <= 0xffffff ? v : fallback);
  const range = (v: unknown, r: { min: number; max: number }, fallback: number) =>
    typeof v === 'number' && v >= r.min && v <= r.max ? v : fallback;
  return {
    name: typeof a.name === 'string' && a.name.trim() ? a.name.slice(0, 24) : d.name,
    height: range(a.height, HEIGHT_RANGE, d.height),
    build: range(a.build, BUILD_RANGE, d.build),
    skin: color(a.skin, d.skin),
    hairStyle: HAIR_STYLES.includes(a.hairStyle as HairStyle) ? (a.hairStyle as HairStyle) : d.hairStyle,
    hair: color(a.hair, d.hair),
    shirt: color(a.shirt, d.shirt),
    pants: color(a.pants, d.pants),
    shoes: color(a.shoes, d.shoes),
    accessory: ACCESSORIES.includes(a.accessory as Accessory) ? (a.accessory as Accessory) : d.accessory,
    accessoryColor: color(a.accessoryColor, d.accessoryColor),
  };
}
