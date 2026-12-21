import * as THREE from 'three';
import { CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import './style.css';
import { CameraRig, VIEW_LABELS, VIEW_ORDER, type ViewMode } from './camera/cameraRig';
import { Cast } from './characters/cast';
import { HEAD_LAYER, type Character } from './characters/character';
import { CastPanel } from './ui/castPanel';
import { NavGrid } from './navigation/navGrid';
import { createGarden } from './world/garden';
import { createRoom } from './world/room';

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
scene.background = new THREE.Color(0xa8d8f0); // ciel
scene.fog = new THREE.Fog(0xa8d8f0, 30, 70);

const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.05, 100);
camera.layers.enable(HEAD_LAYER);

// --- Lumières ------------------------------------------------------------
scene.add(new THREE.HemisphereLight(0xfff4e0, 0x5a4a6a, 1.1));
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
const room = createRoom();
scene.add(room.group);
const garden = createGarden(room.width, room.depth, room.doorway);
scene.add(garden.group);
// La grille de déplacement couvre tout le terrain : maison et jardin.
const nav = new NavGrid(garden.width, garden.depth, [...room.obstacles, ...garden.obstacles], 0.25, garden.edgeMargin);

const cast = new Cast(scene, nav);
/** Le personnage qu'on contrôle en ce moment. */
const hero = (): Character => cast.selected;

const rig = new CameraRig(camera, renderer.domElement, hero(), room.width, room.depth);
const panel = new CastPanel(cast, document.querySelector<HTMLButtonElement>('#cast-toggle')!);
const refreshPanel = cast.onChange;
let lastSelected = cast.selected;
cast.onChange = () => {
  refreshPanel();
  if (cast.selected !== lastSelected) {
    lastSelected = cast.selected;
    onSelectionChange();
  }
  updateLabels(); // un personnage a pu être ajouté
};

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
  room.cutaway.visible = mode !== 'overview';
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
  if (e.code === 'KeyP' && !e.repeat) {
    panel.toggle();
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
  const hit = raycaster.intersectObjects([room.group, garden.group], true).find((h) => isShown(h.object));
  if (!hit) return;

  const target = { x: hit.point.x, z: hit.point.z };
  const path = nav.findPath(hero().position, target);
  if (!path) return; // aucun endroit accessible près du clic
  hero().followPath(path);
  if (rig.mode === 'first-person') return;
  const destination = path[path.length - 1] ?? target;
  marker.position.x = destination.x;
  marker.position.z = destination.z;
  marker.visible = true;
});

/** Vrai si l'objet et tous ses parents sont visibles. */
function isShown(object: THREE.Object3D): boolean {
  for (let o: THREE.Object3D | null = object; o; o = o.parent) if (!o.visible) return false;
  return true;
}

// --- Boucle principale -----------------------------------------------------
const timer = new THREE.Timer();
timer.connect(document); // met le temps en pause quand l'onglet est caché

renderer.setAnimationLoop((time) => {
  timer.update(time);
  const dt = Math.min(timer.getDelta(), 0.1);

  const direction = rig.toGroundDirection(axis(FORWARD, BACKWARD), axis(RIGHT, LEFT));
  if (direction) {
    hero().steer(direction);
    marker.visible = false;
  } else if (pressed.size === 0) {
    hero().steer(null);
  }

  cast.update(dt);
  if (!hero().isWalking) marker.visible = false;
  marker.rotation.z += dt * 1.5;
  selectionRing.position.x = hero().root.position.x;
  selectionRing.position.z = hero().root.position.z;
  selectionRing.visible = rig.mode !== 'first-person';
  rig.update(dt);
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
