import * as THREE from 'three';
import { NavGrid } from '../navigation/navGrid';
import { createGarden, type Garden } from './garden';
import type { Interactable } from './interactable';
import type { RoomLayout } from './layout';
import { createRoom, type Room } from './room';

/**
 * Le monde : la maison (construite d'après sa description) et le jardin autour,
 * avec la grille de déplacement. On le reconstruit à chaque changement de la pièce.
 */
export class World {
  room!: Room;
  garden!: Garden;
  nav!: NavGrid;
  /** Tout ce qu'on peut utiliser avec E : porte, coffre, télé, balançoire. */
  interactables: Interactable[] = [];
  private readonly scene: THREE.Scene;

  constructor(scene: THREE.Scene, layout: RoomLayout) {
    this.scene = scene;
    this.build(layout);
  }

  rebuild(layout: RoomLayout): void {
    // Avant de tout jeter, on fait descendre ceux qui sont sur la balançoire.
    for (const i of this.interactables) i.dispose?.();
    for (const group of [this.room.group, this.garden.group]) {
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
    this.scene.add(this.room.group, this.garden.group);
    // La grille de déplacement couvre tout le terrain : maison et jardin.
    this.nav = new NavGrid(
      this.garden.width,
      this.garden.depth,
      [...this.room.obstacles, ...this.garden.obstacles],
      0.25,
      this.garden.edgeMargin,
    );
    // La porte bloque le passage différemment selon qu'elle est ouverte ou fermée.
    this.nav.setDynamicObstacle('porte', this.room.frontDoor.footprint);
    this.room.frontDoor.onFootprintChange = (footprint) => this.nav.setDynamicObstacle('porte', footprint);
    this.interactables = [...this.room.interactables, ...this.garden.interactables];
  }
}
