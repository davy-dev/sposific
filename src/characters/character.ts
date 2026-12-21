import * as THREE from 'three';
import type { Point } from '../navigation/navGrid';

/** Ce qui rend un personnage unique. L'étape 2 ajoutera un éditeur pour le modifier. */
export interface Appearance {
  skin: number;
  hair: number;
  shirt: number;
  pants: number;
  shoes: number;
}

export const defaultAppearance: Appearance = {
  skin: 0xf1c27d,
  hair: 0x3b2a1e,
  shirt: 0xe0574f,
  pants: 0x34495e,
  shoes: 0x222222,
};

const WALK_SPEED = 1.6; // mètres par seconde

/**
 * Calque 3D de la tête : la caméra à la première personne ne le dessine pas,
 * pour ne pas voir l'intérieur de la tête du personnage.
 */
export const HEAD_LAYER = 1;

/** Hauteur des yeux, utilisée par la caméra à la première personne. */
export const EYE_HEIGHT = 1.42;
const TURN_SPEED = 10; // vitesse de rotation (plus grand = plus vif)

function part(geometry: THREE.BufferGeometry, color: number): THREE.Mesh {
  const m = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.8 }));
  m.castShadow = true;
  return m;
}

/** Un membre qui pivote depuis son sommet (épaule ou hanche). */
function limb(width: number, length: number, color: number, endColor?: number): THREE.Group {
  const pivot = new THREE.Group();
  const segment = part(new THREE.BoxGeometry(width, length, width), color);
  segment.position.y = -length / 2;
  pivot.add(segment);
  if (endColor !== undefined) {
    const end = part(new THREE.BoxGeometry(width * 1.1, width * 0.9, width * 1.5), endColor);
    end.position.set(0, -length, width * 0.2);
    pivot.add(end);
  }
  return pivot;
}

/**
 * Personnage low-poly construit à partir de formes simples, avec une petite
 * animation de marche. Il suit un chemin (une liste de points au sol).
 */
export class Character {
  readonly root = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly leftArm: THREE.Group;
  private readonly rightArm: THREE.Group;
  private readonly leftLeg: THREE.Group;
  private readonly rightLeg: THREE.Group;
  private path: Point[] = [];
  /** Direction demandée au clavier (null si aucune touche n'est enfoncée). */
  private steering: Point | null = null;
  /** Indique si le personnage peut se tenir à un endroit (murs, meubles). */
  canStandAt: (p: Point) => boolean = () => true;
  private walkCycle = 0;
  private heading = 0;

  constructor(appearance: Appearance = defaultAppearance) {
    const a = appearance;
    this.root.add(this.body);

    const torso = part(new THREE.BoxGeometry(0.42, 0.5, 0.24), a.shirt);
    torso.position.y = 0.95;
    this.body.add(torso);

    const head = part(new THREE.IcosahedronGeometry(0.17, 1), a.skin);
    head.position.y = 1.38;
    head.scale.set(1, 1.08, 1);
    this.body.add(head);

    const hair = part(new THREE.IcosahedronGeometry(0.18, 1), a.hair);
    hair.position.set(0, 1.45, -0.03);
    hair.scale.set(1.02, 0.75, 1.02);
    this.body.add(hair);

    for (const side of [-1, 1]) {
      const eye = part(new THREE.BoxGeometry(0.04, 0.05, 0.02), 0x1b1b1b);
      eye.castShadow = false;
      eye.position.set(side * 0.065, 1.39, 0.16);
      this.body.add(eye);
    }

    this.leftArm = limb(0.11, 0.46, a.shirt);
    this.rightArm = limb(0.11, 0.46, a.shirt);
    this.leftArm.position.set(-0.27, 1.17, 0);
    this.rightArm.position.set(0.27, 1.17, 0);
    for (const arm of [this.leftArm, this.rightArm]) {
      const hand = part(new THREE.BoxGeometry(0.1, 0.1, 0.1), a.skin);
      hand.position.y = -0.5;
      arm.add(hand);
      this.body.add(arm);
    }

    this.leftLeg = limb(0.14, 0.62, a.pants, a.shoes);
    this.rightLeg = limb(0.14, 0.62, a.pants, a.shoes);
    this.leftLeg.position.set(-0.11, 0.7, 0);
    this.rightLeg.position.set(0.11, 0.7, 0);
    this.body.add(this.leftLeg, this.rightLeg);

    // Tête, cheveux et yeux sont les seules pièces placées au-dessus de 1,3 m.
    for (const headPart of this.body.children.filter((c) => c.position.y > 1.3)) {
      headPart.layers.set(HEAD_LAYER);
    }
  }

  get position(): Point {
    return { x: this.root.position.x, z: this.root.position.z };
  }

  setPosition(p: Point): void {
    this.root.position.set(p.x, 0, p.z);
  }

  /** Tourne le personnage vers un angle (0 = vers +z), sans animation. */
  faceTowards(angle: number): void {
    this.heading = angle;
    this.root.rotation.y = angle;
  }

  /** Remplace le chemin en cours par un nouveau. */
  followPath(path: Point[]): void {
    this.path = path;
  }

  /** Direction orientée en mètres au sol ; null pour s'arrêter. Annule le chemin en cours. */
  steer(direction: Point | null): void {
    this.steering = direction;
    if (direction) this.path = [];
  }

  get isWalking(): boolean {
    return this.path.length > 0 || this.steering !== null;
  }

  /** L'angle vers lequel le personnage regarde (0 = vers +z). */
  get facing(): number {
    return this.root.rotation.y;
  }

  update(dt: number): void {
    const target = this.path[0];
    if (this.steering) {
      const { x: sx, z: sz } = this.steering;
      const step = WALK_SPEED * dt;
      const { x, z } = this.root.position;
      // On essaie d'avancer, sinon de glisser le long de l'obstacle.
      if (this.canStandAt({ x: x + sx * step, z: z + sz * step })) {
        this.root.position.x += sx * step;
        this.root.position.z += sz * step;
      } else if (this.canStandAt({ x: x + sx * step, z })) {
        this.root.position.x += sx * step;
      } else if (this.canStandAt({ x, z: z + sz * step })) {
        this.root.position.z += sz * step;
      }
      this.heading = Math.atan2(sx, sz);
    } else if (target) {
      const dx = target.x - this.root.position.x;
      const dz = target.z - this.root.position.z;
      const distance = Math.hypot(dx, dz);
      const step = WALK_SPEED * dt;
      if (distance <= step) {
        this.root.position.x = target.x;
        this.root.position.z = target.z;
        this.path.shift();
      } else {
        this.root.position.x += (dx / distance) * step;
        this.root.position.z += (dz / distance) * step;
        this.heading = Math.atan2(dx, dz);
      }
    }

    // Rotation douce vers la direction de marche.
    let delta = this.heading - this.root.rotation.y;
    delta = Math.atan2(Math.sin(delta), Math.cos(delta));
    this.root.rotation.y += delta * Math.min(1, TURN_SPEED * dt);

    // Balancement des bras et des jambes, qui revient au repos à l'arrêt.
    if (this.isWalking) {
      this.walkCycle += dt * WALK_SPEED * 5.5;
    } else {
      this.walkCycle = THREE.MathUtils.lerp(this.walkCycle, Math.round(this.walkCycle / Math.PI) * Math.PI, Math.min(1, dt * 10));
    }
    const swing = Math.sin(this.walkCycle) * 0.6;
    this.leftLeg.rotation.x = swing;
    this.rightLeg.rotation.x = -swing;
    this.leftArm.rotation.x = -swing * 0.8;
    this.rightArm.rotation.x = swing * 0.8;
    // Les hanches descendent un peu quand les jambes s'écartent.
    this.body.position.y = (Math.abs(Math.cos(this.walkCycle)) - 1) * 0.04;
  }
}
