import * as THREE from 'three';
import type { Character } from '../characters/character';
import type { Footprint } from './room';

/** Un objet avec lequel on peut agir en le visant et en appuyant sur E. */
export interface Interactable {
  /** Ce qu'on vise : le rayon de la caméra doit toucher cet objet. */
  readonly target: THREE.Object3D;
  /** Le texte affiché quand on vise l'objet, par exemple « ouvrir la porte ». */
  hint(actor: Character): string;
  /** Agir sur l'objet ; `actor` est le personnage qu'on contrôle. */
  interact(actor: Character): void;
  update(dt: number): void;
  /** Appelé avant que l'objet disparaisse (la pièce est reconstruite). */
  dispose?(): void;
  /** Appelé quand l'objet bloque le passage différemment (porte ouverte ou fermée). */
  onFootprintChange?: (footprint: Footprint | null) => void;
}

interface HingedOptions {
  /** Le groupe qui pivote, placé sur la charnière. */
  pivot: THREE.Object3D;
  /** Ce qu'on vise pour agir, si ce n'est pas seulement la partie qui pivote. */
  target?: THREE.Object3D;
  /** Axe de rotation : 'y' pour une porte, 'x' pour un couvercle. */
  axis: 'x' | 'y';
  closedAngle: number;
  openAngle: number;
  startOpen: boolean;
  /** Nom de l'objet dans les textes : « la porte », « le coffre ». */
  name: string;
  /** Ce qui bloque le passage selon l'état (pour une porte). */
  footprints?: { open: Footprint | null; closed: Footprint | null };
}

const SPEED = 4; // vitesse d'ouverture (plus grand = plus rapide)

/** Tout ce qui s'ouvre en pivotant sur une charnière : porte, couvercle, placard. */
export class Hinged implements Interactable {
  readonly target: THREE.Object3D;
  isOpen: boolean;
  onFootprintChange?: (footprint: Footprint | null) => void;
  private readonly options: HingedOptions;

  constructor(options: HingedOptions) {
    this.options = options;
    this.target = options.target ?? options.pivot;
    options.pivot.userData.mergeRoot = true; // la partie qui pivote est regroupée à part
    this.isOpen = options.startOpen;
    options.pivot.rotation[options.axis] = this.isOpen ? options.openAngle : options.closedAngle;
  }

  /** L'emprise au sol dans l'état actuel. */
  get footprint(): Footprint | null {
    const f = this.options.footprints;
    return f ? (this.isOpen ? f.open : f.closed) : null;
  }

  hint(_actor?: Character): string {
    return `${this.isOpen ? 'fermer' : 'ouvrir'} ${this.options.name}`;
  }

  interact(_actor?: Character): void {
    this.isOpen = !this.isOpen;
    this.onFootprintChange?.(this.footprint);
  }

  update(dt: number): void {
    const { pivot, axis, openAngle, closedAngle } = this.options;
    const goal = this.isOpen ? openAngle : closedAngle;
    pivot.rotation[axis] = THREE.MathUtils.damp(pivot.rotation[axis], goal, SPEED, dt);
  }
}

/** Un interrupteur : allume ou éteint quelque chose (la télé avec sa télécommande). */
export class Switch implements Interactable {
  readonly target: THREE.Object3D;
  isOn: boolean;
  private readonly name: string;
  private readonly onChange: (on: boolean) => void;
  private readonly onUpdate?: (on: boolean, dt: number) => void;

  constructor(options: {
    target: THREE.Object3D;
    name: string;
    startOn?: boolean;
    onChange: (on: boolean) => void;
    onUpdate?: (on: boolean, dt: number) => void;
  }) {
    this.target = options.target;
    this.name = options.name;
    this.isOn = options.startOn ?? false;
    this.onChange = options.onChange;
    this.onUpdate = options.onUpdate;
    this.onChange(this.isOn);
  }

  hint(_actor?: Character): string {
    return `${this.isOn ? 'éteindre' : 'allumer'} ${this.name}`;
  }

  interact(_actor?: Character): void {
    this.isOn = !this.isOn;
    this.onChange(this.isOn);
  }

  update(dt: number): void {
    this.onUpdate?.(this.isOn, dt);
  }
}

/**
 * Des places assises (un banc, un canapé) : E pour s'asseoir à la place libre la
 * plus proche, E encore (ou une touche de déplacement) pour se relever devant.
 * Chaque place est un objet dont l'origine est le dessus de l'assise et qui regarde vers +z.
 */
export class Seats implements Interactable {
  readonly target: THREE.Object3D;
  private readonly places: THREE.Object3D[];
  private readonly sitters: (Character | null)[];
  private readonly scene: () => THREE.Object3D;
  private readonly name: string;

  constructor(target: THREE.Object3D, places: THREE.Object3D[], scene: () => THREE.Object3D, name: string) {
    this.target = target;
    this.places = places;
    for (const p of places) p.userData.arms = -0.5; // mains sur les genoux
    this.sitters = places.map(() => null);
    this.scene = scene;
    this.name = name;
  }

  hint(actor: Character): string {
    if (this.sitters.includes(actor)) return 'se lever';
    return this.sitters.includes(null) ? `s'asseoir sur ${this.name}` : `${this.name} est pris`;
  }

  interact(actor: Character): void {
    const current = this.sitters.indexOf(actor);
    if (current !== -1) {
      this.release(current);
      return;
    }
    const free = this.sitters
      .map((s, i) => ({ s, i, d: this.places[i].getWorldPosition(new THREE.Vector3()).distanceTo(actor.worldPosition) }))
      .filter((p) => p.s === null)
      .sort((a, b) => a.d - b.d)[0];
    if (!free) return;
    this.sitters[free.i] = actor;
    actor.sitOn(this.places[free.i], () => this.release(free.i));
  }

  private release(i: number): void {
    const sitter = this.sitters[i];
    if (!sitter) return;
    this.sitters[i] = null;
    const place = this.places[i];
    const front = new THREE.Vector3(0, 0, 0.75).applyQuaternion(place.getWorldQuaternion(new THREE.Quaternion()));
    const p = place.getWorldPosition(new THREE.Vector3());
    const facing = Math.atan2(front.x, front.z);
    sitter.standUp(this.scene(), { x: p.x + front.x, z: p.z + front.z }, facing);
  }

  dispose(): void {
    this.sitters.forEach((_, i) => this.release(i));
  }

  update(_dt: number): void {}
}
