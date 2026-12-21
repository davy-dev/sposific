import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import './style.css';
import { Character } from './characters/character';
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

const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 100);
camera.position.set(6, 6.5, 8);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(-0.5, 0.6, -0.5);
controls.enableDamping = true;
controls.minDistance = 3;
controls.maxDistance = 18;
controls.maxPolarAngle = Math.PI / 2.15; // ne pas passer sous le sol
controls.update();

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
scene.add(sun);

// --- Monde ---------------------------------------------------------------
const room = createRoom();
scene.add(room.group);
const nav = new NavGrid(room.width, room.depth, room.obstacles);

const hero = new Character();
hero.setPosition({ x: 1.5, z: 1.5 });
scene.add(hero.root);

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
  const hit = raycaster.intersectObject(room.group, true)[0];
  if (!hit) return;

  const target = { x: hit.point.x, z: hit.point.z };
  const path = nav.findPath(hero.position, target);
  if (!path) return; // aucun endroit accessible près du clic
  hero.followPath(path);
  const destination = path[path.length - 1] ?? target;
  marker.position.x = destination.x;
  marker.position.z = destination.z;
  marker.visible = true;
});

// --- Boucle principale -----------------------------------------------------
const timer = new THREE.Timer();
timer.connect(document); // met le temps en pause quand l'onglet est caché

renderer.setAnimationLoop((time) => {
  timer.update(time);
  const dt = Math.min(timer.getDelta(), 0.1);
  hero.update(dt);
  if (!hero.isWalking) marker.visible = false;
  marker.rotation.z += dt * 1.5;
  controls.update();
  renderer.render(scene, camera);
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
