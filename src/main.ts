import * as THREE from 'three';
import './style.css';
import { CameraRig, VIEW_LABELS, VIEW_ORDER, type ViewMode } from './camera/cameraRig';
import { Character, HEAD_LAYER } from './characters/character';
import { NavGrid } from './navigation/navGrid';
import { createRoom } from './world/room';

const container = document.querySelector<HTMLDivElement>('#app')!;

// --- Rendu ---------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1d1f2b);

const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.05, 100);
camera.layers.enable(HEAD_LAYER);

// --- Lumières ------------------------------------------------------------
scene.add(new THREE.HemisphereLight(0xfff4e0, 0x5a4a6a, 1.1));
const sun = new THREE.DirectionalLight(0xffe2b8, 2.2);
sun.position.set(4, 8, 5);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -6;
sun.shadow.camera.right = 6;
sun.shadow.camera.top = 6;
sun.shadow.camera.bottom = -6;
sun.shadow.bias = -0.0005;
sun.shadow.camera.layers.enable(HEAD_LAYER); // la tête projette aussi une ombre
scene.add(sun);

// --- Monde ---------------------------------------------------------------
const room = createRoom();
scene.add(room.group);
const nav = new NavGrid(room.width, room.depth, room.obstacles);

const hero = new Character();
hero.setPosition({ x: 1.5, z: 1.5 });
hero.faceTowards(Math.PI * 1.2); // regarde vers le canapé
hero.canStandAt = (p) => nav.isWalkable(p);
scene.add(hero.root);

const rig = new CameraRig(camera, renderer.domElement, hero, room.width, room.depth);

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
  // En 1re personne, le repère au sol gêne plus qu'il n'aide.
  marker.visible = marker.visible && mode !== 'first-person';
}

// --- Clavier : ZQSD (ou WASD) et flèches pour marcher, V pour changer de vue ---
const pressed = new Set<string>();
const FORWARD = ['KeyW', 'ArrowUp']; // KeyW = la touche Z sur un clavier AZERTY
const BACKWARD = ['KeyS', 'ArrowDown'];
const LEFT = ['KeyA', 'ArrowLeft']; // KeyA = la touche Q en AZERTY
const RIGHT = ['KeyD', 'ArrowRight'];

window.addEventListener('keydown', (e) => {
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
  // On accepte un clic sur le sol, un meuble ou un mur : le personnage va au plus près.
  // Les murs cachés en vue d'ensemble ne doivent pas intercepter le clic.
  const hit = raycaster.intersectObject(room.group, true).find((h) => isShown(h.object));
  if (!hit) return;

  const target = { x: hit.point.x, z: hit.point.z };
  const path = nav.findPath(hero.position, target);
  if (!path) return; // aucun endroit accessible près du clic
  hero.followPath(path);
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
    hero.steer(direction);
    marker.visible = false;
  } else if (hero.isWalking && pressed.size === 0) {
    hero.steer(null);
  }

  hero.update(dt);
  if (!hero.isWalking) marker.visible = false;
  marker.rotation.z += dt * 1.5;
  rig.update(dt);
  renderer.render(scene, camera);
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
