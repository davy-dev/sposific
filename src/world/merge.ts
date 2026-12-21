import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Regroupe les morceaux immobiles d'un décor (clôture, murs, trottoirs…) en
 * quelques gros objets, un par matériau. La carte graphique dessine alors une
 * fois chaque matériau au lieu de chaque petite boîte : beaucoup plus rapide,
 * et rien ne change à l'écran.
 *
 * On ne touche pas à ce qui bouge ou qu'on utilise (portes, voitures, meubles
 * avec une action, balançoire) : ces objets portent `userData.noMerge`. Un
 * groupe qu'on cache ou montre à part (étages de l'immeuble) porte
 * `userData.mergeRoot` : il est regroupé séparément, dans lui-même.
 */
export function mergeStatic(root: THREE.Object3D): void {
  root.updateMatrixWorld(true);
  const inverseRoot = root.matrixWorld.clone().invert();
  const buckets = new Map<string, { material: THREE.Material; cast: boolean; receive: boolean; ray: boolean; geometries: THREE.BufferGeometry[] }>();
  const toRemove: THREE.Mesh[] = [];
  const subRoots: THREE.Object3D[] = [];

  const visit = (o: THREE.Object3D) => {
    for (const child of o.children) {
      if (child.userData.noMerge || child.userData.itemId) continue;
      if (child.userData.mergeRoot) {
        subRoots.push(child);
        continue;
      }
      if (child instanceof THREE.Mesh && !Array.isArray(child.material) && child.children.length === 0 && child.visible && isPlain(child)) {
        const ray = child.raycast === THREE.Mesh.prototype.raycast;
        const key = `${child.material.uuid}|${child.castShadow}|${child.receiveShadow}|${ray}`;
        let bucket = buckets.get(key);
        if (!bucket) {
          bucket = { material: child.material, cast: child.castShadow, receive: child.receiveShadow, ray, geometries: [] };
          buckets.set(key, bucket);
        }
        const g = child.geometry.index ? child.geometry.toNonIndexed() : child.geometry.clone();
        for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
        if (!g.attributes.uv) continue; // forme sans coordonnées de texture : on la laisse telle quelle
        g.applyMatrix4(inverseRoot.clone().multiply(child.matrixWorld));
        bucket.geometries.push(g);
        toRemove.push(child);
      } else {
        visit(child);
      }
    }
  };
  visit(root);

  for (const mesh of toRemove) {
    mesh.removeFromParent();
    mesh.geometry.dispose();
  }
  for (const b of buckets.values()) {
    if (b.geometries.length === 0) continue;
    const merged = b.geometries.length === 1 ? b.geometries[0] : mergeGeometries(b.geometries, false);
    if (b.geometries.length > 1) for (const g of b.geometries) g.dispose();
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, b.material);
    mesh.castShadow = b.cast;
    mesh.receiveShadow = b.receive;
    if (!b.ray) mesh.raycast = () => {};
    root.add(mesh);
  }
  for (const sub of subRoots) mergeStatic(sub);
}

/** Un objet sans réglage particulier (pas de nom recherché, pas de données attachées). */
function isPlain(mesh: THREE.Mesh): boolean {
  return mesh.name === '' && Object.keys(mesh.userData).length === 0 && mesh.layers.mask === 1;
}
