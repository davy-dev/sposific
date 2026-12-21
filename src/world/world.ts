import * as THREE from 'three';
import { NavGrid } from '../navigation/navGrid';
import { createGarden, type Garden } from './garden';
import type { Interactable } from './interactable';
import type { RoomLayout } from './layout';
import { createRoom, type Room } from './room';
import { mergeStatic } from './merge';
import { BUILDING_DEPTH, createBuilding, type Building } from './building';
import type { Car } from './car';
import { createStreet, STREET_DEPTH, type Street } from './street';
import type { Character } from '../characters/character';

/**
 * Le monde : la maison (construite d'après sa description) et le jardin autour,
 * avec la grille de déplacement. On le reconstruit à chaque changement de la pièce.
 */
export class World {
  room!: Room;
  garden!: Garden;
  street!: Street;
  building!: Building;
  nav!: NavGrid;
  /** Tout ce qu'on peut utiliser avec E : porte, coffre, télé, balançoire. */
  interactables: Interactable[] = [];
  private readonly scene: THREE.Scene;
  private readonly characters: () => Character[];

  constructor(scene: THREE.Scene, layout: RoomLayout, characters: () => Character[]) {
    this.scene = scene;
    this.characters = characters;
    this.build(layout);
  }

  rebuild(layout: RoomLayout): void {
    // Avant de tout jeter, on fait descendre ceux qui sont sur la balançoire.
    for (const i of this.interactables) i.dispose?.();
    for (const group of this.groups) {
      this.scene.remove(group);
      group.traverse((o) => {
        if (o instanceof THREE.Mesh) o.geometry.dispose(); // les matériaux sont partagés, on les garde
      });
    }
    this.build(layout);
  }

  private build(layout: RoomLayout): void {
    this.room = createRoom(layout);
    this.garden = createGarden(this.room.width, this.room.depth, this.room.doorway);
    const halfW = this.garden.width / 2;
    const halfD = this.garden.depth / 2;
    // Derrière le jardin : la rue, puis l'immeuble de l'autre côté.
    this.street = createStreet(halfW, -halfD, this.garden.backGateX, this.characters, (p) => this.nav.isWalkable(p));
    const buildingZ = -halfD - STREET_DEPTH - BUILDING_DEPTH / 2;
    this.building = createBuilding(0, buildingZ);
    this.scene.add(...this.groups);
    // La grille de déplacement couvre tout : maison, jardin, rue et immeuble.
    const minZ = buildingZ - BUILDING_DEPTH / 2 - 2;
    this.nav = new NavGrid(
      this.garden.width,
      halfD - minZ,
      [...this.room.obstacles, ...this.garden.obstacles, ...this.street.obstacles, ...this.building.obstacles],
      0.25,
      this.garden.edgeMargin,
      0,
      (halfD + minZ) / 2,
    );
    // La porte bloque le passage différemment selon qu'elle est ouverte ou fermée.
    this.nav.setDynamicObstacle('porte', this.room.frontDoor.footprint);
    this.room.frontDoor.onFootprintChange = (footprint) => this.nav.setDynamicObstacle('porte', footprint);
    for (const { name, door } of [...this.building.doors, ...this.room.innerDoors]) {
      this.nav.setDynamicObstacle(name, door.footprint);
      door.onFootprintChange = (footprint) => this.nav.setDynamicObstacle(name, footprint);
    }
    // Une voiture garée bloque le passage ; on la met à jour quand elle a bougé.
    this.street.parked.forEach((car, i) => {
      const name = `voiture-${i}`;
      this.nav.setDynamicObstacle(name, car.footprint);
      car.onFootprintChange = (footprint) => this.nav.setDynamicObstacle(name, footprint);
    });
    this.interactables = [
      ...this.room.interactables,
      ...this.garden.interactables,
      ...this.building.interactables,
      ...this.street.parked,
    ];
    // Le décor immobile est regroupé pour être dessiné bien plus vite ;
    // ce qui bouge ou qu'on utilise reste à part.
    for (const i of this.interactables) i.target.userData.noMerge = true;
    for (const car of this.street.traffic) car.target.userData.noMerge = true;
    for (const group of this.groups) mergeStatic(group);
    // Puis, dans chaque objet laissé à part, ses propres petits morceaux.
    const objects = new Set<THREE.Object3D>([...this.interactables.map((i) => i.target), ...this.street.traffic.map((c) => c.target), ...this.room.items.values()]);
    for (const o of objects) mergeStatic(o);
  }

  /** Tous les groupes 3D du monde (pour les clics et la visée). */
  get groups(): THREE.Group[] {
    return [this.room.group, this.garden.group, this.street.group, this.building.group];
  }

  /** La voiture que conduit ce personnage, s'il conduit. */
  carDrivenBy(character: Character): Car | null {
    return this.street.parked.find((c) => c.driver === character) ?? null;
  }

  update(dt: number): void {
    this.street.update(dt, this.characters());
    for (const i of this.interactables) i.update(dt);
  }
}
