import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import type { Point } from '../navigation/navGrid';
import { defaultAppearance, type Appearance } from './appearance';

/**
 * Calque 3D de la tête du personnage qu'on contrôle : la caméra à la première
 * personne ne le dessine pas, pour ne pas voir l'intérieur de sa tête.
 */
export const HEAD_LAYER = 1;

/** Hauteur des yeux pour une taille de 1, utilisée par la caméra à la première personne. */
const EYE_HEIGHT = 1.42;
const HEAD_Y = 1.38;
const LABEL_Y = 1.82;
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

/** Les cheveux, construits autour du centre de la tête. */
function buildHair(a: Appearance): THREE.Object3D[] {
  if (a.hairStyle === 'chauve') return [];
  const parts: THREE.Object3D[] = [];
  const cap = part(new THREE.IcosahedronGeometry(0.18, 1), a.hair);
  cap.position.set(0, 0.07, -0.03);
  cap.scale.set(1.02, 0.75, 1.02);
  parts.push(cap);

  if (a.hairStyle === 'long') {
    const back = part(new THREE.BoxGeometry(0.34, 0.42, 0.12), a.hair);
    back.position.set(0, -0.1, -0.12);
    parts.push(back);
  } else if (a.hairStyle === 'queue') {
    const tie = part(new THREE.IcosahedronGeometry(0.07, 0), a.hair);
    tie.position.set(0, 0.06, -0.21);
    const tail = part(new THREE.ConeGeometry(0.07, 0.26, 5), a.hair);
    tail.position.set(0, -0.08, -0.25);
    tail.rotation.x = Math.PI + 0.35;
    parts.push(tie, tail);
  } else if (a.hairStyle === 'herisse') {
    const spikes: [number, number, number][] = [
      [0, 0.17, 0.02], [0.08, 0.15, -0.02], [-0.08, 0.15, -0.02], [0.04, 0.14, -0.1], [-0.04, 0.14, -0.1], [0, 0.12, 0.1],
    ];
    for (const [x, y, z] of spikes) {
      const spike = part(new THREE.ConeGeometry(0.045, 0.15, 4), a.hair);
      spike.position.set(x, y, z);
      spike.rotation.set(z * 3, 0, -x * 4);
      parts.push(spike);
    }
  }
  return parts;
}

function buildAccessory(a: Appearance): THREE.Object3D[] {
  const c = a.accessoryColor;
  switch (a.accessory) {
    case 'lunettes': {
      const parts: THREE.Object3D[] = [];
      for (const side of [-1, 1]) {
        const lens = part(new THREE.BoxGeometry(0.09, 0.07, 0.02), c);
        lens.position.set(side * 0.068, 0.01, 0.175);
        const arm = part(new THREE.BoxGeometry(0.015, 0.015, 0.16), c);
        arm.position.set(side * 0.16, 0.02, 0.09);
        parts.push(lens, arm);
      }
      const bridge = part(new THREE.BoxGeometry(0.05, 0.015, 0.015), c);
      bridge.position.set(0, 0.025, 0.178);
      parts.push(bridge);
      return parts;
    }
    case 'casquette': {
      const dome = part(new THREE.SphereGeometry(0.19, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2), c);
      dome.position.set(0, 0.07, -0.01);
      const visor = part(new THREE.BoxGeometry(0.26, 0.02, 0.16), c);
      visor.position.set(0, 0.08, 0.19);
      visor.rotation.x = 0.12;
      return [dome, visor];
    }
    case 'chapeau': {
      const brim = part(new THREE.CylinderGeometry(0.3, 0.3, 0.025, 8), c);
      brim.position.y = 0.13;
      const crown = part(new THREE.CylinderGeometry(0.15, 0.17, 0.18, 8), c);
      crown.position.y = 0.23;
      const band = part(new THREE.CylinderGeometry(0.172, 0.172, 0.035, 8), 0x1b1b1b);
      band.position.y = 0.16;
      return [brim, crown, band];
    }
    case 'noeud': {
      const parts: THREE.Object3D[] = [];
      for (const side of [-1, 1]) {
        const wing = part(new THREE.ConeGeometry(0.05, 0.09, 4), c);
        wing.position.set(0.12 + side * 0.05, 0.16, -0.02);
        wing.rotation.z = (side * Math.PI) / 2;
        parts.push(wing);
      }
      const knot = part(new THREE.BoxGeometry(0.035, 0.035, 0.035), c);
      knot.position.set(0.12, 0.16, -0.02);
      parts.push(knot);
      return parts;
    }
    default:
      return [];
  }
}

function disposeMeshes(object: THREE.Object3D): void {
  object.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.geometry.dispose();
      (o.material as THREE.Material).dispose();
    }
  });
}

/**
 * Personnage low-poly construit à partir de formes simples, avec une petite
 * animation de marche. Il suit un chemin (une liste de points au sol) ou une
 * direction donnée au clavier. Son apparence peut changer à tout moment.
 */
export class Character {
  readonly root = new THREE.Group();
  appearance: Appearance;
  /** Mètres par seconde. */
  walkSpeed = 1.6;
  /** Indique si le personnage peut se tenir à un endroit (murs, meubles). */
  canStandAt: (p: Point) => boolean = () => true;

  private body = new THREE.Group();
  private head = new THREE.Group();
  private leftArm = new THREE.Group();
  private rightArm = new THREE.Group();
  private leftLeg = new THREE.Group();
  private rightLeg = new THREE.Group();
  private readonly label: CSS2DObject;
  private readonly labelElement: HTMLDivElement;
  private path: Point[] = [];
  /** Direction demandée au clavier (null si aucune touche n'est enfoncée). */
  private steering: Point | null = null;
  private walkCycle = 0;
  private heading = 0;
  private headHidden = false;
  /** Le siège où le personnage est assis (balançoire), ou null. */
  private seat: THREE.Object3D | null = null;
  /** Pour faire descendre le personnage de son siège (donné par le siège lui-même). */
  leaveSeat: (() => void) | null = null;
  private readonly worldPos = new THREE.Vector3();

  constructor(appearance: Appearance = defaultAppearance) {
    this.appearance = { ...appearance };
    this.labelElement = document.createElement('div');
    this.labelElement.className = 'name-label';
    this.label = new CSS2DObject(this.labelElement);
    this.root.add(this.label);
    this.root.userData.character = this; // pour retrouver le personnage depuis un clic
    this.build();
  }

  /** Change l'apparence et reconstruit le modèle 3D. */
  setAppearance(appearance: Appearance): void {
    this.appearance = { ...appearance };
    this.build();
  }

  private build(): void {
    const a = this.appearance;
    this.root.remove(this.body);
    disposeMeshes(this.body);

    this.body = new THREE.Group();
    this.body.scale.setScalar(a.height);
    this.root.add(this.body);
    const w = a.build;

    const torso = part(new THREE.BoxGeometry(0.42 * w, 0.5, 0.24 * w), a.shirt);
    torso.position.y = 0.95;
    this.body.add(torso);

    this.head = new THREE.Group();
    this.head.position.y = HEAD_Y;
    const skull = part(new THREE.IcosahedronGeometry(0.17, 1), a.skin);
    skull.scale.set(1, 1.08, 1);
    this.head.add(skull);
    for (const side of [-1, 1]) {
      const eye = part(new THREE.BoxGeometry(0.04, 0.05, 0.02), 0x1b1b1b);
      eye.castShadow = false;
      eye.position.set(side * 0.065, 0.01, 0.16);
      this.head.add(eye);
    }
    const extras = [...buildHair(a), ...buildAccessory(a)];
    if (extras.length > 0) this.head.add(...extras);
    this.body.add(this.head);

    const armWidth = 0.11 * Math.sqrt(w);
    this.leftArm = limb(armWidth, 0.46, a.shirt);
    this.rightArm = limb(armWidth, 0.46, a.shirt);
    this.leftArm.position.set(-(0.21 * w + armWidth / 2 + 0.01), 1.17, 0);
    this.rightArm.position.set(0.21 * w + armWidth / 2 + 0.01, 1.17, 0);
    for (const arm of [this.leftArm, this.rightArm]) {
      const hand = part(new THREE.BoxGeometry(0.1, 0.1, 0.1), a.skin);
      hand.position.y = -0.5;
      arm.add(hand);
      this.body.add(arm);
    }

    const legWidth = 0.14 * Math.sqrt(w);
    this.leftLeg = limb(legWidth, 0.62, a.pants, a.shoes);
    this.rightLeg = limb(legWidth, 0.62, a.pants, a.shoes);
    this.leftLeg.position.set(-0.11 * w, 0.7, 0);
    this.rightLeg.position.set(0.11 * w, 0.7, 0);
    this.body.add(this.leftLeg, this.rightLeg);

    this.labelElement.textContent = a.name;
    this.label.position.y = LABEL_Y * a.height;
    this.setHeadHidden(this.headHidden);
  }

  /**
   * Place la tête sur le calque que la caméra à la 1re personne ignore.
   * À n'activer que pour le personnage qu'on contrôle.
   */
  setHeadHidden(hidden: boolean): void {
    this.headHidden = hidden;
    this.head.traverse((o) => o.layers.set(hidden ? HEAD_LAYER : 0));
  }

  setLabelVisible(visible: boolean): void {
    this.label.visible = visible;
  }

  setLabelHighlighted(highlighted: boolean): void {
    this.labelElement.classList.toggle('selected', highlighted);
  }

  get eyeHeight(): number {
    return EYE_HEIGHT * this.appearance.height;
  }

  /** Position au sol, dans le monde (même assis sur une balançoire qui bouge). */
  get position(): Point {
    const p = this.worldPosition;
    return { x: p.x, z: p.z };
  }

  get worldPosition(): THREE.Vector3 {
    return this.root.getWorldPosition(this.worldPos);
  }

  get isSeated(): boolean {
    return this.seat !== null;
  }

  /**
   * S'asseoir sur un siège : le personnage devient un enfant du siège et suit
   * ses mouvements. Le siège est un objet dont l'origine est le dessus de l'assise.
   */
  sitOn(seat: THREE.Object3D, leave: () => void): void {
    this.stop();
    this.seat = seat;
    this.leaveSeat = leave;
    seat.add(this.root);
    // Les hanches (à 0,7 × la taille) se posent sur l'assise.
    this.root.position.set(0, -0.7 * this.appearance.height + 0.02, -0.06);
    this.root.rotation.set(0, 0, 0);
    this.heading = 0;
  }

  /** Se lever et revenir dans la scène, à l'endroit donné. */
  standUp(scene: THREE.Object3D, spot: Point, facing: number): void {
    if (!this.seat) return;
    this.seat = null;
    this.leaveSeat = null;
    scene.add(this.root);
    this.root.position.set(spot.x, 0, spot.z);
    this.faceTowards(facing);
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
    this.steering = null;
  }

  /** Direction orientée en mètres au sol ; null pour s'arrêter. Annule le chemin en cours. */
  steer(direction: Point | null): void {
    this.steering = direction;
    if (direction) this.path = [];
  }

  stop(): void {
    this.path = [];
    this.steering = null;
  }

  get isWalking(): boolean {
    return this.path.length > 0 || this.steering !== null;
  }

  /** L'angle vers lequel le personnage regarde (0 = vers +z). */
  get facing(): number {
    // Dans le monde : assis sur une balançoire tournée, le siège compte aussi.
    const forward = this.root.getWorldDirection(new THREE.Vector3());
    return Math.atan2(forward.x, forward.z);
  }

  update(dt: number): void {
    if (this.seat) {
      // Assis : jambes tendues vers l'avant, mains sur les cordes.
      this.path = [];
      this.steering = null;
      this.leftLeg.rotation.x = this.rightLeg.rotation.x = -1.45;
      this.leftArm.rotation.x = this.rightArm.rotation.x = -2.7;
      this.body.position.y = 0;
      return;
    }
    const target = this.path[0];
    const step = this.walkSpeed * dt;
    if (this.steering) {
      const { x: sx, z: sz } = this.steering;
      const { x, z } = this.root.position;
      // Coincé dans un obstacle (une porte vient de se fermer) : on le laisse en sortir.
      const stuck = !this.canStandAt({ x, z });
      // On essaie d'avancer, sinon de glisser le long de l'obstacle.
      if (stuck || this.canStandAt({ x: x + sx * step, z: z + sz * step })) {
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
      if (distance <= step) {
        this.root.position.x = target.x;
        this.root.position.z = target.z;
        this.path.shift();
      } else {
        const next = { x: this.root.position.x + (dx / distance) * step, z: this.root.position.z + (dz / distance) * step };
        const here = this.position;
        // Le chemin a été barré en route (porte fermée) : on s'arrête.
        if (!this.canStandAt(next) && this.canStandAt(here)) {
          this.path = [];
        } else {
          this.root.position.x = next.x;
          this.root.position.z = next.z;
          this.heading = Math.atan2(dx, dz);
        }
      }
    }

    // Rotation douce vers la direction de marche.
    let delta = this.heading - this.root.rotation.y;
    delta = Math.atan2(Math.sin(delta), Math.cos(delta));
    this.root.rotation.y += delta * Math.min(1, TURN_SPEED * dt);

    // Balancement des bras et des jambes, qui revient au repos à l'arrêt.
    if (this.isWalking) {
      this.walkCycle += dt * this.walkSpeed * 5.5;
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

  dispose(): void {
    this.root.removeFromParent();
    this.labelElement.remove();
    disposeMeshes(this.body);
  }
}
