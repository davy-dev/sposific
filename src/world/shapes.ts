import * as THREE from 'three';

/** Rectangle au sol (en mètres) que les personnages ne peuvent pas traverser. */
export interface Footprint {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

const materials = new Map<number, THREE.MeshStandardMaterial>();

/** Matériau mat à facettes visibles : c'est ce qui donne le rendu low-poly. */
export function mat(color: number): THREE.MeshStandardMaterial {
  let m = materials.get(color);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.9 });
    materials.set(color, m);
  }
  return m;
}

export function mesh(geometry: THREE.BufferGeometry, color: number): THREE.Mesh {
  const m = new THREE.Mesh(geometry, mat(color));
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** Une boîte posée au sol : (x, z) est son centre, y la hauteur de sa base. */
export function box(w: number, h: number, d: number, color: number, x: number, y: number, z: number): THREE.Mesh {
  const m = mesh(new THREE.BoxGeometry(w, h, d), color);
  m.position.set(x, y + h / 2, z);
  return m;
}

