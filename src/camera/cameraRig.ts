import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { HEAD_LAYER, type Character } from '../characters/character';

export type ViewMode = 'overview' | 'third-person' | 'first-person';

export const VIEW_LABELS: Record<ViewMode, string> = {
  overview: "Vue d'ensemble",
  'third-person': '3e personne',
  'first-person': '1re personne',
};

export const VIEW_ORDER: ViewMode[] = ['overview', 'third-person', 'first-person'];

const LOOK_SENSITIVITY = 0.005; // radians par pixel glissé
const FOLLOW_SMOOTHING = 8; // plus grand = caméra plus collée au personnage

/**
 * Gère les trois façons de regarder la pièce :
 * - vue d'ensemble : la caméra tourne autour de la pièce (OrbitControls) ;
 * - 3e personne : la caméra suit le personnage, un peu derrière et au-dessus ;
 * - 1re personne : la caméra est dans les yeux du personnage.
 * En 3e et 1re personne, glisser la souris fait tourner le regard.
 */
export class CameraRig {
  mode: ViewMode = 'overview';
  /** Angle horizontal du regard en 3e et 1re personne. */
  private yaw = 0;
  /** Angle vertical du regard (positif = vers le bas). */
  private pitch = 0.35;
  private followDistance = 3.2;
  private readonly orbit: OrbitControls;
  private readonly smoothedTarget = new THREE.Vector3();
  /** Position de la caméra en vue d'ensemble, retrouvée quand on y revient. */
  private readonly savedOverviewPosition = new THREE.Vector3();
  private dragging: { x: number; y: number } | null = null;
  private roomLimits: { halfW: number; halfD: number };
  private readonly camera: THREE.PerspectiveCamera;
  private hero: Character;
  /** Autres intérieurs où la caméra reste entre les murs (l'immeuble), avec leur hauteur de plafond. */
  private interiors: { minX: number; maxX: number; minZ: number; maxZ: number; ceiling: number }[] = [];
  /** Où la vue d'ensemble doit se recentrer (elle y glisse doucement). */
  private overviewGoal: THREE.Vector3 | null = null;
  /** Ce qui peut se trouver entre le personnage et la caméra (murs, cloisons). */
  private occluders: () => THREE.Object3D[] = () => [];
  private readonly occlusionRay = new THREE.Raycaster();
  /** En voiture : la caméra se replace derrière, dans cette direction. */
  private chaseHeading: number | null = null;

  constructor(camera: THREE.PerspectiveCamera, dom: HTMLElement, hero: Character, roomWidth: number, roomDepth: number) {
    this.camera = camera;
    this.hero = hero;
    this.roomLimits = { halfW: roomWidth / 2, halfD: roomDepth / 2 };

    this.orbit = new OrbitControls(camera, dom);
    this.orbit.target.set(0, 0.5, 0.5);
    this.orbit.enableDamping = true;
    this.orbit.minDistance = 3;
    this.orbit.maxDistance = 35;
    this.orbit.maxPolarAngle = Math.PI / 2.15; // ne pas passer sous le sol
    camera.position.set(10, 11, 14);
    this.orbit.update();

    dom.addEventListener('pointerdown', (e) => {
      if (e.button === 0) this.dragging = { x: e.clientX, y: e.clientY };
    });
    window.addEventListener('pointerup', () => (this.dragging = null));
    window.addEventListener('pointermove', (e) => {
      if (!this.dragging || this.mode === 'overview') return;
      const dx = e.clientX - this.dragging.x;
      const dy = e.clientY - this.dragging.y;
      this.dragging = { x: e.clientX, y: e.clientY };
      this.yaw -= dx * LOOK_SENSITIVITY;
      // Glisser vers le bas fait regarder vers le bas, comme dans un jeu à la souris.
      this.pitch = THREE.MathUtils.clamp(this.pitch + dy * LOOK_SENSITIVITY, -1.2, 1.2);
      if (this.mode === 'third-person') this.pitch = Math.max(this.pitch, -0.1);
    });
    dom.addEventListener(
      'wheel',
      (e) => {
        if (this.mode !== 'third-person') return;
        this.followDistance = THREE.MathUtils.clamp(this.followDistance + e.deltaY * 0.003, 1.5, 7);
      },
      { passive: true },
    );
  }

  /** En 3e personne, la caméra se rapproche si un mur la cache. */
  setOccluders(get: () => THREE.Object3D[]): void {
    this.occluders = get;
  }

  setInteriors(list: { minX: number; maxX: number; minZ: number; maxZ: number; ceiling: number }[]): void {
    this.interiors = list;
  }

  /** Recentre doucement la vue d'ensemble sur un point (la maison, ou la rue). */
  centerOverview(point: THREE.Vector3): void {
    if (this.overviewGoal && this.overviewGoal.distanceTo(point) < 0.01) return;
    this.overviewGoal = point.clone();
  }

  /** Pendant qu'on conduit, la caméra se met derrière la voiture (null : on arrête). */
  chase(heading: number | null): void {
    this.chaseHeading = heading;
  }

  setMode(mode: ViewMode): void {
    if (mode === this.mode) return;
    if (this.mode === 'overview') this.savedOverviewPosition.copy(this.camera.position);
    this.mode = mode;
    this.orbit.enabled = mode === 'overview';

    if (mode === 'overview') {
      this.camera.layers.enable(HEAD_LAYER);
      this.camera.position.copy(this.savedOverviewPosition);
      this.camera.lookAt(this.orbit.target);
      this.orbit.update();
      return;
    }
    // On part du regard du personnage pour que la transition soit naturelle.
    this.yaw = this.hero.facing + Math.PI;
    this.pitch = mode === 'third-person' ? 0.35 : 0;
    if (mode === 'first-person') this.camera.layers.disable(HEAD_LAYER);
    else this.camera.layers.enable(HEAD_LAYER);
    this.smoothedTarget.copy(this.hero.worldPosition);
    this.update(1); // place la caméra tout de suite, sans glissement
  }

  setRoomSize(width: number, depth: number): void {
    this.roomLimits = { halfW: width / 2, halfD: depth / 2 };
  }

  /** Change le personnage suivi par la caméra (en 1re et 3e personne). */
  follow(hero: Character): void {
    if (hero === this.hero) return;
    this.hero = hero;
    if (this.mode !== 'overview') {
      this.yaw = hero.facing + Math.PI;
      this.smoothedTarget.copy(hero.worldPosition);
    }
  }

  /**
   * Convertit une direction du clavier (avant/droite) en direction au sol,
   * par rapport à l'endroit où regarde la caméra.
   */
  toGroundDirection(forward: number, right: number): { x: number; z: number } | null {
    if (forward === 0 && right === 0) return null;
    const view = new THREE.Vector3();
    this.camera.getWorldDirection(view);
    view.y = 0;
    view.normalize();
    const side = new THREE.Vector3(-view.z, 0, view.x); // à droite du regard
    const move = view.multiplyScalar(forward).add(side.multiplyScalar(right)).normalize();
    return { x: move.x, z: move.z };
  }

  update(dt: number): void {
    if (this.mode === 'overview') {
      if (this.overviewGoal) {
        const step = this.overviewGoal.clone().sub(this.orbit.target).multiplyScalar(Math.min(1, dt * 2.5));
        this.orbit.target.add(step);
        this.camera.position.add(step);
        if (step.lengthSq() < 1e-6) this.overviewGoal = null;
      }
      this.orbit.update();
      return;
    }
    if (this.chaseHeading !== null && !this.dragging) {
      // Le chemin le plus court vers l'angle « derrière la voiture ».
      const goal = this.chaseHeading + Math.PI;
      const diff = Math.atan2(Math.sin(goal - this.yaw), Math.cos(goal - this.yaw));
      this.yaw += diff * Math.min(1, dt * 3);
    }

    const heroPos = this.hero.worldPosition.clone();
    this.smoothedTarget.lerp(heroPos, Math.min(1, dt * FOLLOW_SMOOTHING));

    if (this.mode === 'first-person') {
      // Pas de lissage ici : la caméra doit rester exactement dans la tête.
      this.camera.position.set(heroPos.x, heroPos.y + this.hero.eyeHeight, heroPos.z);
      // yaw pointe derrière le personnage en 3e personne : on regarde à l'opposé.
      const lookYaw = this.yaw + Math.PI;
      const look = new THREE.Vector3(
        Math.sin(lookYaw) * Math.cos(this.pitch),
        -Math.sin(this.pitch),
        Math.cos(lookYaw) * Math.cos(this.pitch),
      );
      this.camera.lookAt(this.camera.position.clone().add(look));
      return;
    }

    // 3e personne : la caméra est sur une sphère autour du personnage (plus loin en voiture).
    const distance = this.chaseHeading !== null ? Math.max(this.followDistance, 6.5) : this.followDistance;
    const focus = this.smoothedTarget.clone().setY(this.smoothedTarget.y + 1.2 * this.hero.appearance.height);
    const offset = new THREE.Vector3(
      Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      Math.cos(this.yaw) * Math.cos(this.pitch),
    ).multiplyScalar(distance);
    let position = focus.clone().add(offset);
    // Un mur entre le personnage et la caméra ? On rapproche la caméra devant le mur.
    const toCamera = offset.clone().normalize();
    this.occlusionRay.set(focus, toCamera);
    this.occlusionRay.far = distance;
    const blocker = this.occlusionRay.intersectObjects(this.occluders(), true).find((h) => isSolid(h.object));
    if (blocker) position = focus.clone().addScaledVector(toCamera, Math.max(0.3, blocker.distance - 0.25));
    // Dans la maison, rester entre les murs et sous le plafond.
    const { halfW, halfD } = this.roomLimits;
    const m = 0.15;
    const indoors = Math.abs(focus.x) < halfW && Math.abs(focus.z) < halfD;
    const room = this.interiors.find((r) => focus.x > r.minX && focus.x < r.maxX && focus.z > r.minZ && focus.z < r.maxZ);
    if (indoors) {
      position.x = THREE.MathUtils.clamp(position.x, -halfW + m, halfW - m);
      position.z = THREE.MathUtils.clamp(position.z, -halfD + m, halfD - m);
      position.y = THREE.MathUtils.clamp(position.y, 0.3, 2.6 - m);
    } else if (room) {
      position.x = THREE.MathUtils.clamp(position.x, room.minX + m, room.maxX - m);
      position.z = THREE.MathUtils.clamp(position.z, room.minZ + m, room.maxZ - m);
      position.y = THREE.MathUtils.clamp(position.y, 0.3, room.ceiling - m);
    } else {
      position.y = Math.max(position.y, 0.3);
    }
    this.camera.position.copy(position);
    this.camera.lookAt(focus);
  }
}

/** Un objet visible et opaque : il cache ce qui est derrière lui. */
function isSolid(object: THREE.Object3D): boolean {
  if (object.userData.aimOnly) return false;
  const material = (object as THREE.Mesh).material as THREE.Material | undefined;
  if (material && !Array.isArray(material) && material.transparent) return false;
  for (let o: THREE.Object3D | null = object; o; o = o.parent) {
    if (!o.visible || o.userData.character) return false;
  }
  return true;
}
