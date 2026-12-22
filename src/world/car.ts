import * as THREE from 'three';
import type { Character } from '../characters/character';
import type { Point } from '../navigation/navGrid';
import type { Interactable } from './interactable';
import { box, mat, mesh, type Footprint } from './shapes';

/** Dimensions d'une voiture, à l'échelle des personnages (un adulte mesure environ 1 m). */
export const CAR_LENGTH = 3.2;
export const CAR_WIDTH = 1.6;

const MAX_SPEED = 9; // m/s en marche avant
const MAX_REVERSE = 3.5;
const ACCELERATION = 6;
const BRAKING = 12;
const TURN_RATE = 1.6; // rad/s à pleine vitesse

const glass = new THREE.MeshStandardMaterial({
  color: 0xa9d4ec,
  transparent: true,
  opacity: 0.35,
  roughness: 0.1,
  depthWrite: false,
  flatShading: true,
});

/** Une voiture low-poly. L'avant regarde vers +z ; retourne aussi les roues et le siège du conducteur. */
function carModel(color: number): { group: THREE.Group; wheels: THREE.Object3D[]; seat: THREE.Object3D } {
  const g = new THREE.Group();
  const w = CAR_WIDTH;
  const l = CAR_LENGTH;
  // Caisse : le bas, le capot et le coffre.
  g.add(box(w, 0.45, l, color, 0, 0.22, 0));
  g.add(box(w - 0.04, 0.12, l * 0.3, color, 0, 0.67, l * 0.33)); // capot
  g.add(box(w - 0.04, 0.12, l * 0.2, color, 0, 0.67, -l * 0.38)); // coffre
  // Habitacle : montants et toit, vitres transparentes pour voir dedans et dehors.
  const roofY = 1.2;
  for (const sx of [-1, 1]) {
    for (const z of [0.55, -0.75]) {
      const pillar = box(0.07, roofY - 0.67, 0.07, color, sx * (w / 2 - 0.08), 0.67, z);
      pillar.castShadow = false;
      g.add(pillar);
    }
  }
  g.add(box(w - 0.1, 0.07, 1.45, color, 0, roofY, -0.1));
  const panes: [number, number, number, number, number, number, number][] = [
    // largeur, hauteur, épaisseur, x, y, z, rotation x
    [w - 0.2, 0.5, 0.02, 0, 0.92, 0.6, -0.35], // pare-brise
    [w - 0.2, 0.45, 0.02, 0, 0.92, -0.8, 0.3], // lunette arrière
  ];
  for (const [pw, ph, pd, x, y, z, rx] of panes) {
    const pane = new THREE.Mesh(new THREE.BoxGeometry(pw, ph, pd), glass);
    pane.position.set(x, y, z);
    pane.rotation.x = rx;
    g.add(pane);
  }
  for (const sx of [-1, 1]) {
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.48, 1.3), glass);
    side.position.set(sx * (w / 2 - 0.06), 0.93, -0.1);
    g.add(side);
  }
  // Intérieur : sièges et volant.
  for (const sx of [-1, 1]) {
    g.add(box(0.5, 0.12, 0.5, 0x3a3f4a, sx * 0.38, 0.45, -0.05));
    g.add(box(0.5, 0.5, 0.1, 0x3a3f4a, sx * 0.38, 0.5, -0.32));
  }
  g.add(box(w - 0.2, 0.4, 0.5, 0x3a3f4a, 0, 0.45, -0.75)); // banquette arrière
  const wheel = mesh(new THREE.TorusGeometry(0.13, 0.03, 4, 8), 0x222222);
  wheel.position.set(-0.38, 0.85, 0.3);
  wheel.rotation.x = -0.5;
  g.add(wheel);
  // Phares et feux.
  for (const sx of [-1, 1]) {
    const light = box(0.3, 0.12, 0.04, 0xfff3c0, sx * (w / 2 - 0.25), 0.42, l / 2);
    (light.material as THREE.MeshStandardMaterial) = new THREE.MeshStandardMaterial({ color: 0xfff3c0, emissive: 0xfff3c0, emissiveIntensity: 0.6 });
    g.add(light);
    g.add(box(0.28, 0.1, 0.04, 0xd23b3b, sx * (w / 2 - 0.25), 0.42, -l / 2));
  }
  g.add(box(w * 0.5, 0.12, 0.05, 0xd8d8d8, 0, 0.18, l / 2 + 0.01)); // pare-chocs
  g.add(box(w * 0.5, 0.12, 0.05, 0xd8d8d8, 0, 0.18, -l / 2 - 0.01));
  // Roues.
  const wheels: THREE.Object3D[] = [];
  for (const sx of [-1, 1]) {
    for (const z of [l * 0.32, -l * 0.32]) {
      const holder = new THREE.Group();
      holder.userData.mergeRoot = true; // la roue tourne : regroupée à part
      holder.position.set(sx * (w / 2 - 0.05), 0.24, z);
      const tyre = mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.22, 8), 0x1f1f1f);
      tyre.rotation.z = Math.PI / 2;
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.24, 6), mat(0xbfc5cc));
      hub.rotation.z = Math.PI / 2;
      holder.add(tyre, hub);
      g.add(holder);
      wheels.push(holder);
    }
  }
  // Le siège du conducteur (à gauche) : l'origine est le dessus de l'assise.
  const seat = new THREE.Object3D();
  seat.position.set(-0.38, 0.51, -0.05);
  seat.userData.arms = -1.3; // mains sur le volant
  g.add(seat);
  return { group: g, wheels, seat };
}

export const CAR_COLORS = [0xd94b3d, 0x3d7dd9, 0xf2c14e, 0x4caf7a, 0xf4f4f4, 0x3b3f4a, 0xe8873a, 0x8e5fc9];

/** La zone où une voiture peut rouler (la chaussée). */
export interface DriveArea {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/**
 * Une voiture. Garée, on peut y monter avec E et la conduire (Z/S pour avancer
 * et reculer, Q/D pour tourner) ; E encore pour descendre. Sinon, elle peut
 * circuler toute seule sur sa voie.
 */
export class Car implements Interactable {
  readonly target: THREE.Group;
  readonly seat: THREE.Object3D;
  driver: Character | null = null;
  speed = 0;
  /** Angle de la voiture : 0 = vers +z, comme les personnages. */
  heading: number;
  /** Appelé quand la voiture s'arrête ailleurs : son emprise au sol change. */
  onFootprintChange?: (footprint: Footprint | null) => void;
  private readonly wheels: THREE.Object3D[];
  private readonly area: DriveArea;
  private readonly scene: () => THREE.Object3D;
  private readonly isFree: (p: Point, self: Car) => boolean;
  private readonly canStand: (p: Point) => boolean;
  private reportedAt = new THREE.Vector2(Infinity, Infinity);
  private reportedHeading = 0;

  constructor(options: {
    color: number;
    x: number;
    z: number;
    heading: number;
    area: DriveArea;
    scene: () => THREE.Object3D;
    /** Vrai si la voiture peut aller à cet endroit (pas d'autre voiture ni de personnage). */
    isFree: (p: Point, self: Car) => boolean;
    /** Vrai si un personnage peut se tenir là (case libre de la grille de déplacement). */
    canStand: (p: Point) => boolean;
  }) {
    const model = carModel(options.color);
    this.target = model.group;
    this.seat = model.seat;
    this.wheels = model.wheels;
    this.area = options.area;
    this.scene = options.scene;
    this.isFree = options.isFree;
    this.canStand = options.canStand;
    this.heading = options.heading;
    this.target.position.set(options.x, 0, options.z);
    this.target.rotation.y = this.heading;
  }

  get position(): Point {
    return { x: this.target.position.x, z: this.target.position.z };
  }

  get forward(): Point {
    return { x: Math.sin(this.heading), z: Math.cos(this.heading) };
  }

  /** L'emprise au sol (un carré qui contient la voiture, quelle que soit sa direction). */
  get footprint(): Footprint {
    const { x, z } = this.position;
    const c = Math.abs(Math.cos(this.heading));
    const s = Math.abs(Math.sin(this.heading));
    const hx = (CAR_WIDTH * c + CAR_LENGTH * s) / 2 + 0.15;
    const hz = (CAR_WIDTH * s + CAR_LENGTH * c) / 2 + 0.15;
    return { minX: x - hx, maxX: x + hx, minZ: z - hz, maxZ: z + hz };
  }

  hint(actor: Character): string {
    return this.driver === actor ? 'descendre de la voiture' : 'monter dans la voiture';
  }

  interact(actor: Character): void {
    if (this.driver === actor) {
      this.getOut();
      return;
    }
    if (this.driver) return; // quelqu'un conduit déjà
    this.driver = actor;
    actor.sitOn(this.seat, () => this.getOut());
  }

  /** Le conducteur descend du côté gauche (ou droit si la place manque). */
  getOut(): void {
    const driver = this.driver;
    if (!driver) return;
    this.driver = null;
    this.speed = 0;
    const left = { x: Math.cos(this.heading), z: -Math.sin(this.heading) }; // gauche de la voiture
    const p = this.position;
    // On cherche une place libre à côté, en dehors de l'emprise de la voiture garée.
    const own = this.footprint;
    let spot = { x: p.x + left.x * 1.3, z: p.z + left.z * 1.3 };
    search: for (let d = 1.3; d <= 3.5; d += 0.25) {
      for (const side of [1, -1]) {
        const s = { x: p.x + left.x * d * side, z: p.z + left.z * d * side };
        const inside = s.x > own.minX && s.x < own.maxX && s.z > own.minZ && s.z < own.maxZ;
        if (!inside && this.isFree(s, this) && this.canStand(s)) {
          spot = s;
          break search;
        }
      }
    }
    if (!this.canStand(spot)) {
      // Coincé entre deux voitures : on cherche tout autour, un peu plus loin.
      search2: for (let d = 2; d <= 6; d += 0.5) {
        for (let a = 0; a < 16; a++) {
          const angle = (a / 16) * Math.PI * 2;
          const s = { x: p.x + Math.cos(angle) * d, z: p.z + Math.sin(angle) * d };
          if (this.isFree(s, this) && this.canStand(s)) {
            spot = s;
            break search2;
          }
        }
      }
    }
    driver.standUp(this.scene(), spot, this.heading);
    this.reportFootprint(true);
  }

  dispose(): void {
    this.getOut();
  }

  /** Conduite au clavier : `throttle` de -1 (reculer) à 1, `steer` de -1 (gauche) à 1 (droite). */
  drive(throttle: number, steer: number, dt: number): void {
    if (throttle > 0) this.speed = Math.min(MAX_SPEED, this.speed + (this.speed < 0 ? BRAKING : ACCELERATION) * dt);
    else if (throttle < 0) this.speed = Math.max(-MAX_REVERSE, this.speed - (this.speed > 0 ? BRAKING : ACCELERATION) * dt);
    else this.speed = THREE.MathUtils.damp(this.speed, 0, 1.5, dt);
    if (Math.abs(this.speed) < 0.05 && throttle === 0) this.speed = 0;
    // On tourne d'autant plus vite qu'on roule vite ; en marche arrière, le volant s'inverse.
    const grip = THREE.MathUtils.clamp(Math.abs(this.speed) / 3, 0, 1) * Math.sign(this.speed);
    this.heading -= steer * TURN_RATE * grip * dt;
    this.move(dt);
  }

  /** Circule tout seul : vitesse visée, en ralentissant devant un obstacle. */
  cruise(targetSpeed: number, dt: number): void {
    const rate = targetSpeed > this.speed ? ACCELERATION * 0.5 : BRAKING;
    this.speed = targetSpeed > this.speed ? Math.min(targetSpeed, this.speed + rate * dt) : Math.max(targetSpeed, this.speed - rate * dt);
    this.move(dt);
  }

  private move(dt: number): void {
    const f = this.forward;
    const next = { x: this.target.position.x + f.x * this.speed * dt, z: this.target.position.z + f.z * this.speed * dt };
    // Le bout de la voiture, dans le sens de la marche : on vérifie qu'il ne tape rien.
    const nose = { x: next.x + f.x * Math.sign(this.speed) * CAR_LENGTH * 0.5, z: next.z + f.z * Math.sign(this.speed) * CAR_LENGTH * 0.5 };
    if (this.speed !== 0 && !this.isFree(nose, this)) {
      this.speed = 0;
    } else {
      const a = this.area;
      this.target.position.x = THREE.MathUtils.clamp(next.x, a.minX, a.maxX);
      this.target.position.z = THREE.MathUtils.clamp(next.z, a.minZ, a.maxZ);
    }
    this.target.rotation.y = this.heading;
    for (const w of this.wheels) w.children.forEach((c) => (c.rotation.x += (this.speed * dt) / 0.24));
    if (this.driver) this.reportFootprint(false);
  }

  /** Prévient la grille de déplacement quand la voiture a bougé (une voiture arrêtée est un obstacle). */
  private reportFootprint(force: boolean): void {
    const p = this.target.position;
    const moved = Math.hypot(p.x - this.reportedAt.x, p.z - this.reportedAt.y) > 0.4 || Math.abs(this.heading - this.reportedHeading) > 0.2;
    if (!force && !(moved && this.speed === 0)) return;
    this.reportedAt.set(p.x, p.z);
    this.reportedHeading = this.heading;
    // Pendant qu'on conduit, la voiture ne bloque pas les autres ; garée, si.
    this.onFootprintChange?.(this.driver ? null : this.footprint);
  }

  update(_dt: number): void {}
}
