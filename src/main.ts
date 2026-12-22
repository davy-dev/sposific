import * as THREE from 'three';
import { CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import './style.css';
import { CameraRig, VIEW_LABELS, VIEW_ORDER, type ViewMode } from './camera/cameraRig';
import { Cast } from './characters/cast';
import { HEAD_LAYER, type Character } from './characters/character';
import { CastPanel } from './ui/castPanel';
import { WeatherPanel } from './ui/weatherPanel';
import { Sky } from './world/sky';
import type { Interactable } from './world/interactable';
import { RoomEditor } from './ui/roomEditor';
import { loadLayout, saveLayout, type RoomLayout } from './world/layout';
import { World } from './world/world';
import { Wallet } from './game/wallet';
import type { Product } from './world/mall';

const container = document.querySelector<HTMLDivElement>('#app')!;

// --- Rendu ---------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
container.appendChild(renderer.domElement);

// Les noms au-dessus des têtes sont de simples éléments HTML posés sur la 3D.
const labelRenderer = new CSS2DRenderer();
labelRenderer.setSize(window.innerWidth, window.innerHeight);
labelRenderer.domElement.className = 'labels';
container.appendChild(labelRenderer.domElement);

const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.05, 100);
camera.layers.enable(HEAD_LAYER);

// --- Lumières ------------------------------------------------------------
const hemi = new THREE.HemisphereLight(0xfff4e0, 0x5a4a6a, 1.1);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffe2b8, 2.2);
sun.position.set(8, 14, 9);
sun.shadow.camera.far = 60;
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
sun.shadow.camera.left = -16;
sun.shadow.camera.right = 16;
sun.shadow.camera.top = 16;
sun.shadow.camera.bottom = -16;
sun.shadow.bias = -0.0005;
sun.shadow.camera.layers.enable(HEAD_LAYER); // la tête projette aussi une ombre
scene.add(sun);

// --- Monde ---------------------------------------------------------------
const initialLayout = loadLayout();
const world = new World(scene, initialLayout, () => cast.characters, { buy: buyProduct, withdraw: withdrawCash });

const cast = new Cast(scene, world.nav);
/** Le personnage qu'on contrôle en ce moment. */
const hero = (): Character => cast.selected;

const rig = new CameraRig(camera, renderer.domElement, hero(), world.room.width, world.room.depth);
world.room.setOverview(rig.mode === 'overview');
const panel = new CastPanel(cast, document.querySelector<HTMLButtonElement>('#cast-toggle')!);

// Le ciel et la météo (nuages, pluie, neige, orage, nuit).
const sky = new Sky(scene, sun, hemi);
sky.setHouseSize(world.room.width, world.room.depth);
rig.setOccluders(() => [world.room.group, world.building.group, world.mall.group]);
function syncWorldExtras(): void {
  rig.setInteriors([
    { ...world.building.interior, ceiling: 2.85 },
    { ...world.mall.interior, ceiling: 4.8 },
  ]);
  sky.setShelters([world.building.interior, world.mall.interior]);
}
syncWorldExtras();
new WeatherPanel(sky, document.querySelector<HTMLButtonElement>('#weather-toggle')!);

// Le mode « Aménager » : la pièce change, on reconstruit la maison et le jardin.
const editorButton = document.querySelector<HTMLButtonElement>('#room-toggle')!;
const editor = new RoomEditor(initialLayout, {
  scene,
  camera,
  canvas: renderer.domElement,
  itemObject: (id) => world.room.items.get(id),
  roomGroup: () => world.room.group,
  apply: (layout: RoomLayout) => {
    world.rebuild(layout);
    cast.setNav(world.nav);
    rig.setRoomSize(layout.width, layout.depth);
    sky.setHouseSize(layout.width, layout.depth);
    syncWorldExtras();
    world.room.setOverview(rig.mode === 'overview');
    saveLayout(layout);
  },
}, editorButton);
// --- Porte-monnaie et magasins ---------------------------------------------------
const wallet = new Wallet();
const walletButton = document.querySelector<HTMLButtonElement>('#wallet')!;
const toast = document.querySelector<HTMLDivElement>('#toast')!;
let toastTimer = 0;
function showToast(text: string): void {
  toast.textContent = text;
  toast.hidden = false;
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (toast.hidden = true), 3500);
}
function refreshWallet(): void {
  const name = hero().appearance.name;
  walletButton.textContent = `👛 ${name} : ${wallet.money(name)} €`;
}
wallet.onChange = refreshWallet;
walletButton.addEventListener('click', () => {
  const name = hero().appearance.name;
  const bag = wallet.bag(name);
  showToast(bag.length === 0 ? `Le sac de ${name} est vide.` : `Le sac de ${name} : ${bag.slice(-8).join(', ')}`);
});

function buyProduct(product: Product, actor: Character): void {
  const name = actor.appearance.name;
  const money = wallet.money(name);
  if (money < product.price) {
    showToast(`Il manque ${product.price - money} € pour ${product.name}. Va au distributeur du hall d'entrée !`);
    return;
  }
  const effect = product.effect;
  if (effect.kind === 'furniture') {
    const spot = freeSpotInHouse();
    if (!spot) {
      showToast("Plus de place dans la maison pour l'instant !");
      return;
    }
    wallet.pay(name, product.price, product.name);
    editor.addItem(effect.type, spot.x, spot.z);
    showToast(`${name} a acheté ${product.name} chez ${product.shop} (−${product.price} €). Livré à la maison !`);
    return;
  }
  wallet.pay(name, product.price, product.name);
  const a = actor.appearance;
  if (effect.kind === 'shirt') cast.setAppearance(actor, { ...a, shirt: effect.color });
  if (effect.kind === 'pants') cast.setAppearance(actor, { ...a, pants: effect.color });
  if (effect.kind === 'shoes') cast.setAppearance(actor, { ...a, shoes: effect.color });
  if (effect.kind === 'accessory') cast.setAppearance(actor, { ...a, accessory: effect.accessory, accessoryColor: effect.color });
  const worn = effect.kind === 'bag' ? '' : ' C\u2019est déjà mis !';
  showToast(`${name} a acheté ${product.name} chez ${product.shop} (−${product.price} €).${worn}`);
}

function withdrawCash(actor: Character): void {
  const name = actor.appearance.name;
  const amount = wallet.withdraw(name);
  showToast(amount > 0 ? `${name} retire ${amount} € (pour de faux). ${name} a maintenant ${wallet.money(name)} €.` : 'Le porte-monnaie est plein !');
}

/** Une place libre dans la maison pour un meuble livré, de préférence près de l'entrée. */
function freeSpotInHouse(): { x: number; z: number } | null {
  const halfW = world.room.width / 2 - 1;
  const halfD = world.room.depth / 2 - 1;
  const spots: { x: number; z: number }[] = [];
  for (let x = -halfW; x <= halfW; x += 0.5) for (let z = -halfD; z <= halfD; z += 0.5) spots.push({ x, z });
  spots.sort((p, q) => Math.hypot(p.x - 1.2, p.z - halfD) - Math.hypot(q.x - 1.2, q.z - halfD));
  const roomy = (p: { x: number; z: number }) => {
    for (let dx = -1; dx <= 1; dx += 0.5) for (let dz = -1; dz <= 1; dz += 0.5) if (!world.nav.isWalkable({ x: p.x + dx, z: p.z + dz })) return false;
    return true;
  };
  // On laisse libre le passage juste devant la porte d'entrée.
  return spots.find((p) => roomy(p) && Math.hypot(p.x - world.room.doorway.x, p.z - halfD) > 2) ?? null;
}

// Un seul panneau ouvert à la fois sur la gauche.
editorButton.addEventListener('click', () => panel.toggle(false));
document.querySelector('#cast-toggle')!.addEventListener('click', () => editor.toggle(false));
const refreshPanel = cast.onChange;
let lastSelected = cast.selected;
cast.onChange = () => {
  refreshPanel();
  if (cast.selected !== lastSelected) {
    lastSelected = cast.selected;
    onSelectionChange();
  }
  updateLabels(); // un personnage a pu être ajouté
  refreshWallet(); // le nom a pu changer
};
refreshWallet();

// Anneau au sol sous le personnage contrôlé.
const selectionRing = new THREE.Mesh(
  new THREE.RingGeometry(0.32, 0.4, 6),
  new THREE.MeshBasicMaterial({ color: 0xe0574f, transparent: true, opacity: 0.9 }),
);
selectionRing.rotation.x = -Math.PI / 2;
selectionRing.position.y = 0.015;
selectionRing.raycast = () => {}; // ne bloque pas les clics
scene.add(selectionRing);

// --- Choix de la vue -----------------------------------------------------
const viewButtons = document.querySelector<HTMLDivElement>('#views')!;
const buttons = new Map<ViewMode, HTMLButtonElement>();
for (const mode of VIEW_ORDER) {
  const button = document.createElement('button');
  button.textContent = VIEW_LABELS[mode];
  button.addEventListener('click', () => setView(mode));
  viewButtons.appendChild(button);
  buttons.set(mode, button);
}
buttons.get(rig.mode)!.classList.add('active');

function setView(mode: ViewMode): void {
  rig.setMode(mode);
  world.room.setOverview(mode === 'overview');
  for (const [m, b] of buttons) b.classList.toggle('active', m === mode);
  updateLabels();
  // En 1re personne, le repère au sol gêne plus qu'il n'aide.
  marker.visible = marker.visible && mode !== 'first-person';
}

/** En 1re personne, on cache son propre nom (il serait collé à la caméra). */
function updateLabels(): void {
  for (const c of cast.characters) c.setLabelVisible(!(rig.mode === 'first-person' && c === hero()));
}

function onSelectionChange(): void {
  refreshWallet();
  rig.follow(hero());
  marker.visible = false;
  updateLabels();
}

// --- Clavier : ZQSD (ou WASD) et flèches pour marcher, V pour changer de vue ---
const pressed = new Set<string>();
const FORWARD = ['KeyW', 'ArrowUp']; // KeyW = la touche Z sur un clavier AZERTY
const BACKWARD = ['KeyS', 'ArrowDown'];
const LEFT = ['KeyA', 'ArrowLeft']; // KeyA = la touche Q en AZERTY
const RIGHT = ['KeyD', 'ArrowRight'];

window.addEventListener('keydown', (e) => {
  // Pendant qu'on tape un nom, les touches ne pilotent pas le personnage.
  if (e.target instanceof HTMLInputElement && e.target.type === 'text') return;
  if (editor.handleKey(e)) {
    e.preventDefault();
    return;
  }
  if (e.code === 'KeyM' && !e.repeat) {
    panel.toggle(false);
    editor.toggle();
    return;
  }
  if (e.code === 'KeyP' && !e.repeat) {
    editor.toggle(false);
    panel.toggle();
    return;
  }
  if (e.code === 'KeyE' && !e.repeat) {
    aimed?.interact(hero());
    return;
  }
  if (e.code === 'KeyV' && !e.repeat) {
    const next = VIEW_ORDER[(VIEW_ORDER.indexOf(rig.mode) + 1) % VIEW_ORDER.length];
    setView(next);
    return;
  }
  if ([...FORWARD, ...BACKWARD, ...LEFT, ...RIGHT].includes(e.code)) {
    pressed.add(e.code);
    e.preventDefault(); // les flèches ne doivent pas faire défiler la page
  }
});
window.addEventListener('keyup', (e) => pressed.delete(e.code));
window.addEventListener('blur', () => pressed.clear());

function axis(positive: string[], negative: string[]): number {
  return (positive.some((k) => pressed.has(k)) ? 1 : 0) - (negative.some((k) => pressed.has(k)) ? 1 : 0);
}

// Repère qui montre où le personnage se rend.
const marker = new THREE.Mesh(
  new THREE.RingGeometry(0.12, 0.2, 6),
  new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }),
);
marker.rotation.x = -Math.PI / 2;
marker.position.y = 0.02;
marker.visible = false;
scene.add(marker);

// --- Clic pour se déplacer -------------------------------------------------
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let pointerDown: { x: number; y: number } | null = null;

renderer.domElement.addEventListener('pointerdown', (e) => {
  if (e.button === 0) pointerDown = { x: e.clientX, y: e.clientY };
});

renderer.domElement.addEventListener('pointerup', (e) => {
  if (e.button !== 0 || !pointerDown) return;
  // Un glissé sert à tourner la caméra : on ne le compte pas comme un clic.
  const moved = Math.hypot(e.clientX - pointerDown.x, e.clientY - pointerDown.y);
  pointerDown = null;
  if (moved > 5) return;
  // Pendant qu'on aménage, un clic sert à choisir ou poser un meuble.
  if (editor.isOpen) {
    editor.click(e);
    return;
  }

  pointer.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);

  // Clic sur un personnage : on en prend le contrôle.
  const characterHit = raycaster.intersectObjects(cast.characters.map((c) => c.root), true)[0];
  if (characterHit) {
    let o: THREE.Object3D | null = characterHit.object;
    while (o && !o.userData.character) o = o.parent;
    if (o) {
      cast.select(o.userData.character as Character);
      return;
    }
  }

  // On accepte un clic sur le sol, un meuble ou un mur : le personnage va au plus près.
  // Les murs cachés en vue d'ensemble ne doivent pas intercepter le clic.
  const hit = raycaster
    .intersectObjects(world.groups, true)
    .find((h) => isShown(h.object) && !h.object.userData.aimOnly);
  if (!hit) return;

  const target = { x: hit.point.x, z: hit.point.z };
  hero().leaveSeat?.(); // descendre de la balançoire pour aller ailleurs
  const path = world.nav.findPath(hero().position, target);
  if (!path) return; // aucun endroit accessible près du clic
  hero().followPath(path);
  if (rig.mode === 'first-person') return;
  const destination = path[path.length - 1] ?? target;
  marker.position.x = destination.x;
  marker.position.z = destination.z;
  marker.visible = true;
});

function contains(r: { minX: number; maxX: number; minZ: number; maxZ: number }, p: { x: number; z: number }): boolean {
  return p.x > r.minX && p.x < r.maxX && p.z > r.minZ && p.z < r.maxZ;
}

/** Distance d'un point à un rectangle au sol (0 dedans). */
function distanceTo(r: { minX: number; maxX: number; minZ: number; maxZ: number }, p: { x: number; z: number }): number {
  const dx = Math.max(r.minX - p.x, 0, p.x - r.maxX);
  const dz = Math.max(r.minZ - p.z, 0, p.z - r.maxZ);
  return Math.hypot(dx, dz);
}

/** Vrai si l'objet et tous ses parents sont visibles. */
function isShown(object: THREE.Object3D): boolean {
  for (let o: THREE.Object3D | null = object; o; o = o.parent) if (!o.visible) return false;
  return true;
}

// --- Viser et agir : un petit rond au centre de l'écran, E pour ouvrir ou fermer ---
const REACH = 2.2; // distance maximale, en mètres, entre le personnage et l'objet
const crosshair = document.querySelector<HTMLDivElement>('#crosshair')!;
const actionHint = document.querySelector<HTMLDivElement>('#action-hint')!;
let aimed: Interactable | null = null;
const screenCenter = new THREE.Vector2(0, 0);

function findInteractable(object: THREE.Object3D): Interactable | null {
  for (let o: THREE.Object3D | null = object; o; o = o.parent) {
    const found = world.interactables.find((i) => i.target === o);
    if (found) return found;
  }
  return null;
}

function centerOf(i: Interactable): THREE.Vector3 {
  return new THREE.Box3().setFromObject(i.target).getCenter(new THREE.Vector3());
}

function distanceToHero(point: THREE.Vector3): number {
  const p = hero().worldPosition;
  return Math.hypot(point.x - p.x, point.z - p.z);
}

/** L'objet le plus proche du personnage, s'il est assez près (et devant lui si `ahead`). */
function nearestInteractable(maxDistance: number, ahead: THREE.Vector3 | null): Interactable | null {
  let best: Interactable | null = null;
  let bestDistance = maxDistance;
  const p = hero().worldPosition;
  for (const i of world.interactables) {
    const c = centerOf(i);
    const d = distanceToHero(c);
    if (d >= bestDistance) continue;
    if (ahead) {
      const toObject = new THREE.Vector3(c.x - p.x, 0, c.z - p.z).normalize();
      if (toObject.dot(ahead) < 0.5) continue; // pas devant (plus de 60° de côté)
    }
    best = i;
    bestDistance = d;
  }
  return best;
}

/**
 * Cherche ce que vise le rond. En 1re personne, le rayon part de l'œil ; en
 * 3e personne, il part de la tête du personnage, dans la direction de la caméra.
 * Si le rayon ne touche rien d'utile, on prend un objet tout proche devant soi
 * (pratique pour un coffre posé par terre). En vue d'ensemble : l'objet le plus proche.
 */
function updateAim(): void {
  aimed = null;
  const seat = hero().isSeated ? hero().root.parent : null;
  if (seat) {
    // Assis : E sert toujours à descendre, où que l'on regarde.
    aimed = findInteractable(seat);
  } else if (rig.mode === 'overview') {
    aimed = nearestInteractable(REACH, null);
  } else {
    const direction = camera.getWorldDirection(new THREE.Vector3());
    if (rig.mode === 'first-person') {
      raycaster.setFromCamera(screenCenter, camera);
    } else {
      const eye = hero().worldPosition.clone();
      eye.y += hero().eyeHeight;
      raycaster.set(eye, direction);
    }
    // Le premier objet touché : on ne peut pas viser à travers un mur.
    const hit = raycaster.intersectObjects(world.groups, true).find((h) => isShown(h.object));
    if (hit && distanceToHero(hit.point) <= REACH) aimed = findInteractable(hit.object);
    if (!aimed) aimed = nearestInteractable(1.6, direction.setY(0).normalize());
  }
  crosshair.hidden = rig.mode === 'overview';
  crosshair.classList.toggle('active', aimed !== null);
  actionHint.hidden = aimed === null;
  if (aimed) actionHint.textContent = `E : ${aimed.hint(hero())}`;
}

// --- Qualité automatique ------------------------------------------------------
// Si l'ordinateur peine (moins de 45 images par seconde), on calcule un peu moins
// de pixels ; s'il est à l'aise, on revient à la pleine définition.
let aimTimer = 0;
const maxPixelRatio = Math.min(window.devicePixelRatio, 2);
// On démarre un peu en dessous de la définition maximale ; elle remonte si l'ordinateur suit.
let pixelRatio = Math.min(maxPixelRatio, 1.5);
renderer.setPixelRatio(pixelRatio);
// Les ombres sont recalculées une image sur deux : à l'œil, on ne voit pas la différence.
renderer.shadowMap.autoUpdate = false;
let shadowFrame = 0;
let frameTimes = 0;
let frameCount = 0;
function adaptQuality(dt: number): void {
  frameTimes += dt;
  frameCount++;
  if (frameTimes < 2) return;
  const average = frameTimes / frameCount;
  frameTimes = 0;
  frameCount = 0;
  let next = pixelRatio;
  if (average > 1 / 45 && pixelRatio > 0.75) next = Math.max(0.75, pixelRatio - 0.25);
  else if (average < 1 / 58 && pixelRatio < maxPixelRatio) next = Math.min(maxPixelRatio, pixelRatio + 0.25);
  if (next !== pixelRatio) {
    pixelRatio = next;
    renderer.setPixelRatio(pixelRatio);
  }
}

// --- Boucle principale -----------------------------------------------------
const timer = new THREE.Timer();
timer.connect(document); // met le temps en pause quand l'onglet est caché

renderer.setAnimationLoop((time) => {
  timer.update(time);
  const dt = Math.min(timer.getDelta(), 0.1);

  const car = world.carDrivenBy(hero());
  const direction = car ? null : rig.toGroundDirection(axis(FORWARD, BACKWARD), axis(RIGHT, LEFT));
  if (car) {
    // Au volant : Z/S pour avancer et reculer, Q/D pour tourner.
    car.drive(axis(FORWARD, BACKWARD), axis(RIGHT, LEFT), dt);
    rig.chase(car.heading);
    marker.visible = false;
  } else if (direction) {
    hero().leaveSeat?.(); // une touche de déplacement fait descendre de la balançoire
    hero().steer(direction);
    marker.visible = false;
  } else if (pressed.size === 0) {
    hero().steer(null);
  }

  if (!car) rig.chase(null);
  cast.update(dt);
  world.update(dt);
  sky.update(dt);
  if (!hero().isWalking) marker.visible = false;
  marker.rotation.z += dt * 1.5;
  const heroPos = hero().worldPosition;
  sky.setCenter(heroPos.x, heroPos.z);
  // Dans l'immeuble, en vue d'ensemble, on enlève les étages pour voir dedans.
  const inBuilding = contains(world.building.interior, heroPos);
  world.building.setOpenView(inBuilding && rig.mode === 'overview');
  const inMall = contains(world.mall.interior, heroPos);
  world.mall.setOpenView(inMall && rig.mode === 'overview');
  // Un intérieur qu'on ne peut pas voir d'où l'on est n'est pas dessiné du tout.
  world.mall.setInteriorVisible(distanceTo(world.mall.interior, heroPos) < 8);
  world.building.setInteriorVisible(distanceTo(world.building.interior, heroPos) < 8);
  const houseRect = { minX: -world.room.width / 2, maxX: world.room.width / 2, minZ: -world.room.depth / 2, maxZ: world.room.depth / 2 };
  world.room.setInteriorVisible(rig.mode === 'overview' ? distanceTo(houseRect, heroPos) < 30 : distanceTo(houseRect, heroPos) < 12);
  // La vue d'ensemble suit le personnage : la maison, la rue, ou le centre commercial.
  const onStreetSide = heroPos.z < -world.garden.depth / 2 + 1;
  const mallZone = world.mall.interior;
  const nearMall = onStreetSide && heroPos.x > mallZone.minX - 4;
  rig.centerOverview(
    nearMall
      ? new THREE.Vector3((mallZone.minX + mallZone.maxX) / 2, 0.5, (mallZone.minZ + mallZone.maxZ) / 2 + 4)
      : onStreetSide
        ? new THREE.Vector3(0, 0.5, world.street.centerZ - 3)
        : new THREE.Vector3(0, 0.5, 0.5),
  );
  selectionRing.position.x = heroPos.x;
  selectionRing.position.z = heroPos.z;
  selectionRing.visible = rig.mode !== 'first-person' && !hero().isSeated;
  rig.update(dt);
  // Viser ne demande pas d'être refait à chaque image : 10 fois par seconde suffit.
  aimTimer -= dt;
  if (aimTimer <= 0) {
    aimTimer = 0.1;
    updateAim();
  }
  adaptQuality(dt);
  shadowFrame = (shadowFrame + 1) % 2;
  if (shadowFrame === 0) renderer.shadowMap.needsUpdate = true;
  renderer.render(scene, camera);
  labelRenderer.render(scene, camera);
});

// Les positions changent sans arrêt : on les sauvegarde régulièrement et en quittant.
setInterval(() => cast.save(), 5000);
window.addEventListener('beforeunload', () => cast.save());

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  labelRenderer.setSize(window.innerWidth, window.innerHeight);
});
