import {
  ACCESSORIES,
  ACCESSORY_LABELS,
  BUILD_RANGE,
  HAIR_STYLES,
  HAIR_STYLE_LABELS,
  HEIGHT_RANGE,
  PALETTES,
  randomAppearance,
  type Appearance,
} from '../characters/appearance';
import type { Cast } from '../characters/cast';
import type { Character } from '../characters/character';

type ColorKey = 'skin' | 'hair' | 'shirt' | 'pants' | 'shoes' | 'accessoryColor';

const hex = (color: number) => '#' + color.toString(16).padStart(6, '0');

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

/**
 * Le panneau « Personnages » : la liste de la troupe, et l'éditeur
 * du personnage sélectionné (nom, morphologie, coiffure, couleurs, accessoire).
 */
export class CastPanel {
  private readonly panel: HTMLElement;
  private readonly roster: HTMLElement;
  private readonly editor: HTMLElement;
  private editing: Character | null = null;
  private readonly cast: Cast;

  constructor(cast: Cast, toggleButton: HTMLButtonElement) {
    this.cast = cast;
    this.panel = el('aside', 'cast-panel');
    const header = el('header');
    header.append(el('h2', undefined, 'Personnages'));
    const close = el('button', 'icon', '×');
    close.title = 'Fermer';
    close.addEventListener('click', () => this.toggle(false));
    header.append(close);
    this.roster = el('div', 'roster');
    this.editor = el('div', 'editor');
    this.panel.append(header, this.roster, this.editor);
    document.body.append(this.panel);

    toggleButton.addEventListener('click', () => this.toggle());
    cast.onChange = () => this.render();
    this.render();
  }

  get isOpen(): boolean {
    return this.panel.classList.contains('open');
  }

  toggle(open = !this.isOpen): void {
    this.panel.classList.toggle('open', open);
  }

  private render(): void {
    this.renderRoster();
    // L'éditeur n'est reconstruit qu'au changement de personnage, pour ne pas
    // perdre le curseur pendant qu'on tape un nom ou qu'on glisse un curseur.
    if (this.editing !== this.cast.selected) this.renderEditor();
  }

  private renderRoster(): void {
    this.roster.replaceChildren();
    for (const c of this.cast.characters) {
      const chip = el('button', 'chip' + (c === this.cast.selected ? ' active' : ''));
      const dot = el('span', 'dot');
      dot.style.background = hex(c.appearance.shirt);
      chip.append(dot, el('span', undefined, c.appearance.name));
      chip.title = 'Contrôler ' + c.appearance.name;
      chip.addEventListener('click', () => this.cast.select(c));
      this.roster.append(chip);
    }
    const add = el('button', 'chip add', '+ Ajouter');
    add.disabled = this.cast.isFull;
    add.title = this.cast.isFull ? 'La pièce est pleine' : 'Ajouter un personnage tiré au hasard';
    add.addEventListener('click', () => {
      const c = this.cast.add();
      if (c) this.cast.select(c);
    });
    this.roster.append(add);
  }

  private renderEditor(): void {
    const c = this.cast.selected;
    this.editing = c;
    this.editor.replaceChildren();
    const update = (changes: Partial<Appearance>) => this.cast.setAppearance(c, { ...c.appearance, ...changes });

    // Nom
    const name = el('input', 'name-input');
    name.type = 'text';
    name.maxLength = 24;
    name.value = c.appearance.name;
    name.addEventListener('input', () => update({ name: name.value.trim() || 'Sans nom' }));
    this.editor.append(this.section('Nom', name));

    // Morphologie
    this.editor.append(
      this.section('Taille', this.slider(HEIGHT_RANGE, c.appearance.height, 'Petit', 'Grand', (v) => update({ height: v }))),
      this.section('Carrure', this.slider(BUILD_RANGE, c.appearance.build, 'Fin', 'Costaud', (v) => update({ build: v }))),
      this.section('Peau', this.swatches(c, 'skin', PALETTES.skin, update)),
      this.section(
        'Coiffure',
        this.options(HAIR_STYLES, HAIR_STYLE_LABELS, c.appearance.hairStyle, (v) => update({ hairStyle: v })),
      ),
      this.section('Cheveux', this.swatches(c, 'hair', PALETTES.hair, update)),
      this.section('Haut', this.swatches(c, 'shirt', PALETTES.clothes, update)),
      this.section('Pantalon', this.swatches(c, 'pants', PALETTES.clothes, update)),
      this.section('Chaussures', this.swatches(c, 'shoes', PALETTES.shoes, update)),
      this.section(
        'Accessoire',
        this.options(ACCESSORIES, ACCESSORY_LABELS, c.appearance.accessory, (v) => update({ accessory: v })),
      ),
      this.section("Couleur de l'accessoire", this.swatches(c, 'accessoryColor', PALETTES.clothes, update)),
    );

    const actions = el('div', 'actions');
    const random = el('button', 'primary', '🎲 Au hasard');
    random.addEventListener('click', () => {
      update(randomAppearance(c.appearance.name));
      this.renderEditor();
    });
    const remove = el('button', 'danger', 'Supprimer');
    remove.disabled = this.cast.characters.length <= 1;
    remove.title = remove.disabled ? 'Il faut garder au moins un personnage' : '';
    remove.addEventListener('click', () => this.cast.remove(c));
    actions.append(random, remove);
    this.editor.append(actions);
  }

  private section(title: string, content: HTMLElement): HTMLElement {
    const section = el('section');
    section.append(el('h3', undefined, title), content);
    return section;
  }

  private slider(
    range: { min: number; max: number },
    value: number,
    minLabel: string,
    maxLabel: string,
    onChange: (v: number) => void,
  ): HTMLElement {
    const row = el('div', 'slider');
    const input = el('input');
    input.type = 'range';
    input.min = String(range.min);
    input.max = String(range.max);
    input.step = '0.01';
    input.value = String(value);
    input.addEventListener('input', () => onChange(Number(input.value)));
    row.append(el('span', undefined, minLabel), input, el('span', undefined, maxLabel));
    return row;
  }

  private options<T extends string>(
    values: readonly T[],
    labels: Record<T, string>,
    current: T,
    onChange: (v: T) => void,
  ): HTMLElement {
    const row = el('div', 'options');
    for (const value of values) {
      const button = el('button', value === current ? 'active' : '', labels[value]);
      button.addEventListener('click', () => {
        onChange(value);
        row.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === button));
      });
      row.append(button);
    }
    return row;
  }

  private swatches(
    c: Character,
    key: ColorKey,
    palette: readonly number[],
    update: (changes: Partial<Appearance>) => void,
  ): HTMLElement {
    const row = el('div', 'swatches');
    const picker = el('input');
    const markActive = (color: number) => {
      row.querySelectorAll<HTMLButtonElement>('button').forEach((b) => b.classList.toggle('active', b.dataset.color === hex(color)));
      picker.value = hex(color);
    };
    for (const color of palette) {
      const button = el('button');
      button.style.background = hex(color);
      button.dataset.color = hex(color);
      button.title = hex(color);
      button.addEventListener('click', () => {
        update({ [key]: color });
        markActive(color);
      });
      row.append(button);
    }
    picker.type = 'color';
    picker.title = 'Autre couleur';
    picker.addEventListener('input', () => {
      const color = parseInt(picker.value.slice(1), 16);
      update({ [key]: color });
      markActive(color);
    });
    row.append(picker);
    markActive(c.appearance[key]);
    return row;
  }
}
