import * as THREE from 'three';
import { CATALOGUE, FURNITURE_TYPES, type FurnitureType } from '../world/furniture';
import {
  DEPTH_RANGE,
  WIDTH_RANGE,
  defaultLayout,
  keepItemsInside,
  newItemId,
  type PlacedItem,
  type RoomLayout,
} from '../world/layout';
import { colorsFromPhotos } from '../world/photoColors';

const WALL_COLORS = [0xe8dcc8, 0xf4efe6, 0xdfe8ee, 0xe9dccf, 0xd8e4d0, 0xf2dcd4, 0xc9d3dd, 0x8a9aab];
const FLOOR_COLORS = [0xc89b6d, 0xa8774a, 0xe2c49a, 0x7a5a3e, 0xb9b4aa, 0x8c8c8c, 0xd8d0c0, 0x5f6b73];
const ROTATE_STEP = Math.PI / 4;

const hex = (color: number) => '#' + color.toString(16).padStart(6, '0');

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

/** Une copie transparente d'un meuble, qui suit la souris avant qu'on le pose. */
function makeGhost(type: FurnitureType): THREE.Object3D {
  const object = CATALOGUE[type].build().object;
  object.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      const material = (o.material as THREE.Material).clone();
      material.transparent = true;
      material.opacity = 0.55;
      material.depthWrite = false;
      o.material = material;
      o.castShadow = false;
    }
    if (o instanceof THREE.Light) o.intensity = 0;
    o.raycast = () => {};
  });
  return object;
}

interface EditorHost {
  scene: THREE.Scene;
  camera: THREE.Camera;
  canvas: HTMLCanvasElement;
  /** Le meuble posé à l'écran pour un identifiant (après reconstruction). */
  itemObject(id: string): THREE.Object3D | undefined;
  /** Les objets de la pièce, pour trouver le meuble cliqué. */
  roomGroup(): THREE.Object3D;
  /** La pièce a changé : on reconstruit le monde. */
  apply(layout: RoomLayout): void;
}

/**
 * Le mode « Aménager » : changer la taille et les couleurs de la pièce (à la
 * main ou d'après des photos), et poser, tourner, déplacer ou supprimer des
 * meubles du catalogue.
 */
export class RoomEditor {
  layout: RoomLayout;
  private readonly host: EditorHost;
  private readonly panel: HTMLElement;
  private readonly selectedBox: HTMLElement;
  private readonly selectedName: HTMLElement;
  private readonly hint: HTMLElement;
  private readonly photoResults: HTMLElement;
  private readonly widthInput: HTMLInputElement;
  private readonly depthInput: HTMLInputElement;
  private readonly sizeLabel: HTMLElement;
  private readonly wallRow: HTMLElement;
  private readonly floorRow: HTMLElement;
  private selectedId: string | null = null;
  private highlight: THREE.BoxHelper | null = null;
  /** Le meuble en train d'être posé (nouveau, ou déplacé). */
  private placing: { type: FurnitureType; rotation: number; ghost: THREE.Object3D; moving: PlacedItem | null } | null = null;
  private readonly raycaster = new THREE.Raycaster();
  private readonly groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private resetArmed = false;

  constructor(layout: RoomLayout, host: EditorHost, toggleButton: HTMLButtonElement) {
    this.layout = layout;
    this.host = host;
    this.panel = el('aside', 'cast-panel room-panel');

    const header = el('header');
    header.append(el('h2', undefined, 'Aménager la pièce'));
    const close = el('button', 'icon', '×');
    close.title = 'Fermer';
    close.addEventListener('click', () => this.toggle(false));
    header.append(close);

    // Le meuble sélectionné
    this.selectedBox = el('section', 'selected-item');
    this.selectedName = el('h3');
    const actions = el('div', 'options');
    const rotate = el('button', '', '↻ Tourner (R)');
    rotate.addEventListener('click', () => this.rotateSelected());
    const move = el('button', '', '✥ Déplacer');
    move.addEventListener('click', () => this.moveSelected());
    const remove = el('button', '', '🗑 Supprimer');
    remove.addEventListener('click', () => this.deleteSelected());
    actions.append(rotate, move, remove);
    this.selectedBox.append(this.selectedName, actions);
    this.selectedBox.hidden = true;

    this.hint = el('p', 'editor-hint', 'Cliquez sur un meuble pour le choisir, ou ajoutez-en un.');

    // Ajouter un meuble
    const catalogue = el('div', 'options catalogue');
    for (const type of FURNITURE_TYPES) {
      const b = el('button', '', CATALOGUE[type].label);
      b.addEventListener('click', () => this.startPlacing(type, 0, null));
      catalogue.append(b);
    }

    // Taille
    this.widthInput = this.rangeInput(WIDTH_RANGE, layout.width);
    this.depthInput = this.rangeInput(DEPTH_RANGE, layout.depth);
    this.sizeLabel = el('p', 'editor-hint');
    const size = el('div', 'size-inputs');
    const widthRow = el('label', 'slider');
    widthRow.append(el('span', undefined, 'Largeur'), this.widthInput);
    const depthRow = el('label', 'slider');
    depthRow.append(el('span', undefined, 'Profondeur'), this.depthInput);
    size.append(widthRow, depthRow, this.sizeLabel);
    const onSize = () => this.change(keepItemsInside({ ...this.layout, width: Number(this.widthInput.value), depth: Number(this.depthInput.value) }));
    this.widthInput.addEventListener('change', onSize);
    this.depthInput.addEventListener('change', onSize);
    for (const input of [this.widthInput, this.depthInput]) input.addEventListener('input', () => this.updateSizeLabel());

    // Couleurs
    this.wallRow = this.swatches(WALL_COLORS, (c) => this.change({ ...this.layout, wallColor: c }));
    this.floorRow = this.swatches(FLOOR_COLORS, (c) => this.change({ ...this.layout, floorColor: c }));

    // Depuis des photos
    const photoInput = el('input');
    photoInput.type = 'file';
    photoInput.accept = 'image/*';
    photoInput.multiple = true;
    photoInput.id = 'room-photos';
    const photoButton = el('label', 'photo-button', '📷 Choisir des photos de la pièce');
    photoButton.htmlFor = 'room-photos';
    this.photoResults = el('div', 'photo-results');
    photoInput.addEventListener('change', () => {
      const files = [...(photoInput.files ?? [])].filter((f) => f.type.startsWith('image/'));
      photoInput.value = '';
      if (files.length > 0) void this.usePhotos(files);
    });
    const photoHelp = el(
      'p',
      'editor-hint',
      'Prenez vos photos debout, face aux murs, avec un peu de sol en bas de l\'image. Les couleurs sont calculées sur votre ordinateur : les photos ne partent nulle part.',
    );

    // Recommencer
    const reset = el('button', 'danger', 'Revenir à la maison de départ');
    reset.addEventListener('click', () => {
      if (!this.resetArmed) {
        this.resetArmed = true;
        reset.textContent = 'Sûr ? Cliquez encore pour tout remettre';
        window.setTimeout(() => {
          this.resetArmed = false;
          reset.textContent = 'Revenir à la maison de départ';
        }, 4000);
        return;
      }
      this.resetArmed = false;
      reset.textContent = 'Revenir à la maison de départ';
      this.select(null);
      this.change(defaultLayout());
    });
    const resetRow = el('div', 'actions');
    resetRow.append(reset);

    this.panel.append(
      header,
      this.selectedBox,
      this.hint,
      this.section('Ajouter un meuble', catalogue),
      this.section('Depuis des photos', photoHelp, photoButton, photoInput, this.photoResults),
      this.section('Taille de la pièce', size),
      this.section('Murs', this.wallRow),
      this.section('Sol', this.floorRow),
      resetRow,
    );
    document.body.append(this.panel);
    toggleButton.addEventListener('click', () => this.toggle());

    host.canvas.addEventListener('pointermove', (e) => this.movePointer(e));
    this.refreshControls();
  }

  get isOpen(): boolean {
    return this.panel.classList.contains('open');
  }

  toggle(open = !this.isOpen): void {
    this.panel.classList.toggle('open', open);
    if (!open) {
      this.cancelPlacing();
      this.select(null);
    }
  }

  /** Un clic dans la scène pendant qu'on aménage. */
  click(event: PointerEvent): void {
    if (this.placing) {
      const point = this.groundPoint(event);
      if (point) this.placeAt(point);
      return;
    }
    this.raycaster.setFromCamera(this.pointer(event), this.host.camera);
    const hits = this.raycaster.intersectObject(this.host.roomGroup(), true);
    for (const hit of hits) {
      for (let o: THREE.Object3D | null = hit.object; o; o = o.parent) {
        if (typeof o.userData.itemId === 'string') {
          this.select(o.userData.itemId);
          return;
        }
      }
    }
    this.select(null);
  }

  /** Ajoute un meuble à cet endroit (un achat livré à la maison). */
  addItem(type: FurnitureType, x: number, z: number, rotation = 0): void {
    this.change({ ...this.layout, items: [...this.layout.items, { id: newItemId(), type, x, z, rotation }] });
  }

  /** Les touches du mode aménager. Renvoie vrai si la touche a servi. */
  handleKey(e: KeyboardEvent): boolean {
    if (!this.isOpen) return false;
    if (e.code === 'KeyR') {
      if (this.placing) {
        this.placing.rotation += ROTATE_STEP;
        this.placing.ghost.rotation.y = this.placing.rotation;
      } else this.rotateSelected();
      return true;
    }
    if (e.code === 'Delete' || e.code === 'Backspace') {
      this.deleteSelected();
      return true;
    }
    if (e.code === 'Escape') {
      if (this.placing) this.cancelPlacing();
      else this.select(null);
      return true;
    }
    return false;
  }

  /** Après une reconstruction du monde, on remet le cadre autour du meuble choisi. */
  afterRebuild(): void {
    this.updateHighlight();
  }

  private section(title: string, ...content: HTMLElement[]): HTMLElement {
    const s = el('section');
    s.append(el('h3', undefined, title), ...content);
    return s;
  }

  private rangeInput(range: { min: number; max: number }, value: number): HTMLInputElement {
    const input = el('input');
    input.type = 'range';
    input.min = String(range.min);
    input.max = String(range.max);
    input.step = '0.5';
    input.value = String(value);
    return input;
  }

  private swatches(palette: number[], onPick: (c: number) => void): HTMLElement {
    const row = el('div', 'swatches');
    for (const color of palette) {
      const b = el('button');
      b.style.background = hex(color);
      b.dataset.color = hex(color);
      b.addEventListener('click', () => onPick(color));
      row.append(b);
    }
    const picker = el('input');
    picker.type = 'color';
    picker.title = 'Autre couleur';
    picker.addEventListener('change', () => onPick(parseInt(picker.value.slice(1), 16)));
    row.append(picker);
    return row;
  }

  private updateSizeLabel(): void {
    const w = Number(this.widthInput.value);
    const d = Number(this.depthInput.value);
    this.sizeLabel.textContent = `${w} × ${d} m, soit ${Math.round(w * d)} m²`;
  }

  private refreshControls(): void {
    this.widthInput.value = String(this.layout.width);
    this.depthInput.value = String(this.layout.depth);
    this.updateSizeLabel();
    const mark = (row: HTMLElement, color: number) => {
      row.querySelectorAll<HTMLButtonElement>('button').forEach((b) => b.classList.toggle('active', b.dataset.color === hex(color)));
      row.querySelector<HTMLInputElement>('input')!.value = hex(color);
    };
    mark(this.wallRow, this.layout.wallColor);
    mark(this.floorRow, this.layout.floorColor);
  }

  private change(layout: RoomLayout): void {
    this.layout = layout;
    this.host.apply(layout);
    if (this.selectedId && !layout.items.some((i) => i.id === this.selectedId)) this.selectedId = null;
    this.refreshControls();
    this.updateSelectedBox();
    this.updateHighlight();
  }

  private async usePhotos(files: File[]): Promise<void> {
    this.photoResults.replaceChildren(el('p', 'editor-hint', 'Analyse des photos…'));
    try {
      const { overall, photos } = await colorsFromPhotos(files, { wall: this.layout.wallColor, floor: this.layout.floorColor });
      this.photoResults.replaceChildren();
      for (const p of photos) {
        const card = el('div', 'photo-card');
        const img = el('img');
        img.src = p.url;
        img.alt = '';
        const dots = el('div', 'photo-dots');
        for (const [label, color] of [['Mur', p.wall], ['Sol', p.floor]] as const) {
          const dot = el('span', 'dot');
          dot.style.background = hex(color);
          dot.title = `${label} ${hex(color)}`;
          dots.append(dot);
        }
        card.append(img, dots);
        this.photoResults.append(card);
      }
      this.photoResults.append(el('p', 'editor-hint', `Couleurs appliquées : murs ${hex(overall.wall)}, sol ${hex(overall.floor)}. Vous pouvez les retoucher plus bas.`));
      this.change({ ...this.layout, wallColor: overall.wall, floorColor: overall.floor });
    } catch {
      this.photoResults.replaceChildren(el('p', 'editor-hint', 'Je n\'ai pas pu lire ces photos. Essayez avec des images JPEG ou PNG.'));
    }
  }

  private select(id: string | null): void {
    this.selectedId = id;
    this.updateSelectedBox();
    this.updateHighlight();
  }

  private updateSelectedBox(): void {
    const item = this.layout.items.find((i) => i.id === this.selectedId);
    this.selectedBox.hidden = !item;
    if (item) this.selectedName.textContent = CATALOGUE[item.type].label;
    this.hint.textContent = this.placing
      ? 'Cliquez sur le sol pour poser le meuble · R pour le tourner · Échap pour annuler.'
      : item
        ? 'R pour tourner, Suppr pour supprimer, Échap pour désélectionner.'
        : 'Cliquez sur un meuble pour le choisir, ou ajoutez-en un.';
  }

  private updateHighlight(): void {
    if (this.highlight) {
      this.host.scene.remove(this.highlight);
      this.highlight.geometry.dispose();
      this.highlight = null;
    }
    const object = this.selectedId ? this.host.itemObject(this.selectedId) : undefined;
    if (!object) return;
    this.highlight = new THREE.BoxHelper(object, 0xf2d34f);
    this.highlight.raycast = () => {};
    this.host.scene.add(this.highlight);
  }

  private rotateSelected(): void {
    if (!this.selectedId) return;
    this.change({
      ...this.layout,
      items: this.layout.items.map((i) => (i.id === this.selectedId ? { ...i, rotation: i.rotation + ROTATE_STEP } : i)),
    });
  }

  private deleteSelected(): void {
    if (!this.selectedId) return;
    const id = this.selectedId;
    this.selectedId = null;
    this.change({ ...this.layout, items: this.layout.items.filter((i) => i.id !== id) });
  }

  /** Déplacer : on retire le meuble et on le reprend « en main » pour le reposer. */
  private moveSelected(): void {
    const item = this.layout.items.find((i) => i.id === this.selectedId);
    if (!item) return;
    this.selectedId = null;
    this.change({ ...this.layout, items: this.layout.items.filter((i) => i.id !== item.id) });
    this.startPlacing(item.type, item.rotation, item);
  }

  private startPlacing(type: FurnitureType, rotation: number, moving: PlacedItem | null): void {
    this.cancelPlacing();
    const ghost = makeGhost(type);
    ghost.rotation.y = rotation;
    ghost.visible = false; // il apparaît quand la souris passe sur le sol
    this.host.scene.add(ghost);
    this.placing = { type, rotation, ghost, moving };
    this.select(null);
  }

  private cancelPlacing(): void {
    if (!this.placing) return;
    const { ghost, moving } = this.placing;
    this.host.scene.remove(ghost);
    this.placing = null;
    // Un déplacement annulé : le meuble revient à sa place.
    if (moving) this.change({ ...this.layout, items: [...this.layout.items, moving] });
    this.updateSelectedBox();
  }

  private placeAt(point: { x: number; z: number }): void {
    if (!this.placing) return;
    const { type, rotation, ghost, moving } = this.placing;
    this.host.scene.remove(ghost);
    this.placing = null;
    const item: PlacedItem = { id: moving?.id ?? newItemId(), type, x: point.x, z: point.z, rotation };
    this.selectedId = item.id;
    this.change({ ...this.layout, items: [...this.layout.items, item] });
  }

  private pointer(event: PointerEvent): THREE.Vector2 {
    const rect = this.host.canvas.getBoundingClientRect();
    return new THREE.Vector2(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
  }

  /** Le point du sol de la pièce sous la souris (null en dehors de la pièce). */
  private groundPoint(event: PointerEvent): { x: number; z: number } | null {
    this.raycaster.setFromCamera(this.pointer(event), this.host.camera);
    const p = this.raycaster.ray.intersectPlane(this.groundPlane, new THREE.Vector3());
    if (!p) return null;
    const mx = this.layout.width / 2 - 0.3;
    const mz = this.layout.depth / 2 - 0.3;
    if (Math.abs(p.x) > mx + 0.5 || Math.abs(p.z) > mz + 0.5) return null;
    // On arrondit au quart de mètre : c'est plus facile d'aligner les meubles.
    const snap = (v: number) => Math.round(v * 4) / 4;
    return { x: THREE.MathUtils.clamp(snap(p.x), -mx, mx), z: THREE.MathUtils.clamp(snap(p.z), -mz, mz) };
  }

  private movePointer(event: PointerEvent): void {
    if (!this.placing) return;
    const point = this.groundPoint(event);
    this.placing.ghost.visible = point !== null;
    if (point) this.placing.ghost.position.set(point.x, 0, point.z);
  }
}
