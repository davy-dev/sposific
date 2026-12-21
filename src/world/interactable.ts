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
