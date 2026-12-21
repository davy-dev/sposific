import type * as THREE from 'three';
import type { NavGrid, Point } from '../navigation/navGrid';
import { randomAppearance, sanitizeAppearance, starterCast, type Appearance } from './appearance';
import { Character } from './character';

// v3 : la famille Camron, Keyliah, Rudy et Leila (avec la bonne orthographe).
const STORAGE_KEY = 'sposific.cast.v3';
const MAX_CHARACTERS = 12;
const CONTROLLED_SPEED = 1.6;
const WANDER_SPEED = 1.0;

interface SavedCast {
  selected: number;
  characters: { appearance: Appearance; x: number; z: number }[];
}

/**
 * La troupe de personnages de la pièce. Un seul est contrôlé à la fois
 * (clavier, clic, caméra) ; les autres se promènent tout seuls.
 */
export class Cast {
  readonly characters: Character[] = [];
  selected!: Character;
  /** Appelé quand la liste ou la sélection change (pour rafraîchir le panneau). */
  onChange: () => void = () => {};
  /** Temps de pause restant avant la prochaine promenade, par personnage. */
  private readonly pauses = new Map<Character, number>();
  private readonly scene: THREE.Scene;
  private nav: NavGrid;

  constructor(scene: THREE.Scene, nav: NavGrid) {
    this.scene = scene;
    this.nav = nav;
    if (!this.load()) {
      starterCast.forEach((appearance, i) => {
        const spots: Point[] = [{ x: 0, z: 1.5 }, { x: 3.6, z: 2.4 }, { x: -2.2, z: 1.8 }, { x: 1.2, z: -2.6 }];
        this.add(appearance, spots[i]);
      });
      this.characters[0].faceTowards(Math.PI * 1.2); // regarde vers le canapé
      this.select(this.characters[0]);
    }
  }

  /** La pièce a changé : nouvelle grille, et on déplace ceux qui se retrouvent dans un meuble. */
  setNav(nav: NavGrid): void {
    this.nav = nav;
    for (const c of this.characters) {
      c.stop();
      if (!c.isSeated && !nav.isWalkable(c.position)) c.setPosition(this.freeSpot());
    }
  }

  get isFull(): boolean {
    return this.characters.length >= MAX_CHARACTERS;
  }

  add(appearance: Appearance = randomAppearance(), position?: Point): Character | null {
    if (this.isFull) return null;
    const character = new Character(appearance);
    character.canStandAt = (p) => this.nav.isWalkable(p);
    character.walkSpeed = WANDER_SPEED;
    const spot = position && this.nav.isWalkable(position) ? position : this.freeSpot();
    character.setPosition(spot);
    character.faceTowards(Math.random() * Math.PI * 2);
    this.scene.add(character.root);
    this.characters.push(character);
    this.pauses.set(character, 1 + Math.random() * 3);
    this.changed();
    return character;
  }

  /** Supprime un personnage. On garde toujours au moins un personnage. */
  remove(character: Character): void {
    if (this.characters.length <= 1) return;
    const index = this.characters.indexOf(character);
    if (index === -1) return;
    this.characters.splice(index, 1);
    this.pauses.delete(character);
    character.leaveSeat?.();
    character.dispose();
    if (this.selected === character) this.select(this.characters[Math.max(0, index - 1)]);
    else this.changed();
  }

  select(character: Character): void {
    if (this.selected) {
      this.selected.setHeadHidden(false);
      this.selected.setLabelHighlighted(false);
      this.selected.walkSpeed = WANDER_SPEED;
      this.pauses.set(this.selected, 2 + Math.random() * 3);
    }
    this.selected = character;
    character.stop();
    character.setHeadHidden(true);
    character.setLabelHighlighted(true);
    character.walkSpeed = CONTROLLED_SPEED;
    this.changed();
  }

  setAppearance(character: Character, appearance: Appearance): void {
    character.setAppearance(appearance);
    this.changed();
  }

  update(dt: number): void {
    for (const c of this.characters) {
      if (c !== this.selected && !c.isWalking) {
        const pause = (this.pauses.get(c) ?? 0) - dt;
        if (pause <= 0) {
          // Assis sur la balançoire : il finit par descendre, puis repart se promener.
          if (c.isSeated) c.leaveSeat?.();
          else this.wander(c);
          this.pauses.set(c, 2 + Math.random() * 5); // la pause commencera à l'arrivée
        } else {
          this.pauses.set(c, pause);
        }
      }
      c.update(dt);
    }
  }

  /** Envoie un personnage vers un endroit libre pas trop loin. */
  private wander(c: Character): void {
    const target = this.nav.randomWalkablePoint(c.position, 3.5);
    if (!target) return;
    const path = this.nav.findPath(c.position, target);
    if (path) c.followPath(path);
  }

  /** Un endroit libre, si possible pas collé aux autres personnages. */
  private freeSpot(): Point {
    let best: Point = { x: 0, z: 1.5 };
    let bestDistance = -1;
    for (let i = 0; i < 20; i++) {
      const p = this.nav.randomWalkablePoint();
      if (!p) continue;
      const nearest = Math.min(Infinity, ...this.characters.map((c) => Math.hypot(c.position.x - p.x, c.position.z - p.z)));
      if (nearest > bestDistance) {
        best = p;
        bestDistance = nearest;
      }
      if (nearest > 1.5) break;
    }
    return best;
  }

  private changed(): void {
    this.save();
    this.onChange();
  }

  /** Sauvegarde dans le navigateur, pour retrouver la troupe au prochain lancement. */
  save(): void {
    if (!this.selected) return; // pas encore fini de charger
    const data: SavedCast = {
      selected: this.characters.indexOf(this.selected),
      characters: this.characters.map((c) => ({ appearance: c.appearance, x: c.position.x, z: c.position.z })),
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Stockage plein ou désactivé : tant pis, on continue sans sauvegarder.
    }
  }

  private load(): boolean {
    let data: SavedCast;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      data = JSON.parse(raw) as SavedCast;
    } catch {
      return false;
    }
    if (!Array.isArray(data.characters) || data.characters.length === 0) return false;
    for (const saved of data.characters.slice(0, MAX_CHARACTERS)) {
      const position = typeof saved.x === 'number' && typeof saved.z === 'number' ? { x: saved.x, z: saved.z } : undefined;
      this.add(sanitizeAppearance(saved.appearance), position);
    }
    const index = Number.isInteger(data.selected) ? data.selected : 0;
    this.select(this.characters[index] ?? this.characters[0]);
    return true;
  }
}
