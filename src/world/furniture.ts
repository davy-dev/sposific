import * as THREE from 'three';
import { Hinged, Seats, Switch, type Interactable } from './interactable';
import { box, mesh } from './shapes';

/*
 * Le catalogue des meubles low-poly. Chaque meuble est construit à partir de
 * formes simples, centré sur l'origine, posé au sol et tourné vers +z.
 */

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


function bed(): THREE.Group {
  const g = new THREE.Group();
  g.add(box(1.5, 0.3, 2.0, 0x8a5c34, 0, 0.1, 0)); // cadre
  for (const [x, z] of [[-0.68, -0.92], [0.68, -0.92], [-0.68, 0.92], [0.68, 0.92]]) g.add(box(0.1, 0.1, 0.1, 0x6b4a32, x, 0, z));
  g.add(box(1.4, 0.18, 1.9, 0xf4efe6, 0, 0.4, 0)); // matelas
  g.add(box(1.42, 0.06, 1.3, 0x4f8fc9, 0, 0.56, 0.3)); // couette
  for (const x of [-0.35, 0.35]) g.add(box(0.55, 0.12, 0.35, 0xffffff, x, 0.58, -0.7)); // oreillers
  g.add(box(1.5, 0.9, 0.08, 0x8a5c34, 0, 0.1, -1.0)); // tête de lit
  return g;
}

function desk(): THREE.Group {
  const g = new THREE.Group();
  g.add(box(1.3, 0.05, 0.65, 0xe8e2d6, 0, 0.72, 0));
  for (const x of [-0.6, 0.6]) g.add(box(0.05, 0.72, 0.6, 0xd8d0c0, x, 0, 0));
  g.add(box(0.5, 0.32, 0.03, 0x1b1b1b, 0, 0.82, -0.2)); // écran
  g.add(box(0.12, 0.08, 0.1, 0x1b1b1b, 0, 0.77, -0.2));
  g.add(box(0.4, 0.02, 0.14, 0x2a2a2a, 0, 0.77, 0.08)); // clavier
  return g;
}

/** Ce qu'un meuble apporte une fois construit : l'objet 3D et, parfois, des actions (E). */
export interface FurnitureBuild {
  object: THREE.Object3D;
  interactables?: Interactable[];
}

export interface CatalogueEntry {
  label: string;
  /** Un tapis : on marche dessus, ce n'est pas un obstacle. */
  walkable?: boolean;
  build(): FurnitureBuild;
}

const simple = (builder: () => THREE.Object3D) => () => ({ object: builder() });

/** Un meuble où l'on s'assoit avec E : `places` donne le dessus de chaque assise. */
const sittable = (builder: () => THREE.Object3D, places: [number, number, number][], name: string) => (): FurnitureBuild => {
  const object = builder();
  const seats = places.map(([x, y, z]) => {
    const p = new THREE.Object3D();
    p.position.set(x, y, z);
    object.add(p);
    return p;
  });
  // On se relève dans la scène, quel que soit le groupe qui contient le meuble.
  const scene = () => {
    let o: THREE.Object3D = object;
    while (o.parent) o = o.parent;
    return o;
  };
  return { object, interactables: [new Seats(object, seats, scene, name)] };
};

/** La télé sur son meuble, avec sa télécommande : on vise l'une ou l'autre et E l'allume. */
function tvWithRemote(): FurnitureBuild {
  const tv = tvStand();
  const remote = new THREE.Group();
  remote.add(box(0.07, 0.025, 0.18, 0x2a2a2a, 0, 0, 0));
  remote.add(box(0.025, 0.01, 0.025, 0xe0574f, 0, 0.025, 0.06)); // bouton rouge
  for (const z of [-0.01, -0.045]) remote.add(box(0.04, 0.008, 0.02, 0x9d9ab0, 0, 0.025, z));
  remote.position.set(0.62, 0.5, 0.1);
  remote.rotation.y = 0.4;
  tv.add(remote);
  const screen = tv.getObjectByName('tv-screen') as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
  const glow = tv.getObjectByName('tv-glow') as THREE.PointLight;
  let showTime = 0;
  const tvSwitch = new Switch({
    target: tv,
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
  return { object: tv, interactables: [tvSwitch] };
}

function toyChest(): FurnitureBuild {
  const toys = toyBox();
  const chest = new Hinged({ pivot: toys.lid, target: toys.group, axis: 'x', closedAngle: 0, openAngle: -1.7, startOpen: false, name: 'le coffre à jouets' });
  return { object: toys.group, interactables: [chest] };
}

export const CATALOGUE = {
  canape: { label: 'Canapé', build: sittable(sofa, [[-0.5, 0.6, 0.1], [0.5, 0.6, 0.1]], 'le canapé') },
  fauteuil: { label: 'Fauteuil', build: sittable(armchair, [[0, 0.5, 0.05]], 'le fauteuil') },
  'table-basse': { label: 'Table basse', build: simple(coffeeTable) },
  tele: { label: 'Télé', build: tvWithRemote },
  bibliotheque: { label: 'Bibliothèque', build: simple(bookshelf) },
  lampe: { label: 'Lampadaire', build: simple(floorLamp) },
  plante: { label: 'Plante', build: simple(plant) },
  'table-repas': { label: 'Table à manger', build: simple(diningTable) },
  chaise: { label: 'Chaise', build: sittable(chair, [[0, 0.53, 0.02]], 'la chaise') },
  buffet: { label: 'Buffet', build: simple(sideboard) },
  lit: { label: 'Lit', build: simple(bed) },
  bureau: { label: 'Bureau', build: simple(desk) },
  'coffre-jouets': { label: 'Coffre à jouets', build: toyChest },
  tapis: { label: 'Grand tapis', walkable: true, build: simple(() => rug(1.7)) },
  'tapis-vert': { label: 'Tapis vert', walkable: true, build: simple(() => rug(1.4, 0xb8c4a8)) },
  'tapis-bleu': { label: 'Petit tapis bleu', walkable: true, build: simple(() => rug(1.1, 0x9fc7e8)) },
} satisfies Record<string, CatalogueEntry>;

export type FurnitureType = keyof typeof CATALOGUE;

export const FURNITURE_TYPES = Object.keys(CATALOGUE) as FurnitureType[];

export function isFurnitureType(value: unknown): value is FurnitureType {
  return typeof value === 'string' && value in CATALOGUE;
}
