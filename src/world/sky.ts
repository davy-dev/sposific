import * as THREE from 'three';
import { mergeStatic } from './merge';

export const WEATHERS = ['soleil', 'nuageux', 'couvert', 'brouillard', 'pluie', 'neige', 'orage'] as const;
export type Weather = (typeof WEATHERS)[number];

export const WEATHER_LABELS: Record<Weather, string> = {
  soleil: '☀️ Soleil',
  nuageux: '⛅ Nuageux',
  couvert: '☁️ Couvert',
  brouillard: '🌫️ Brouillard',
  pluie: '🌧️ Pluie',
  neige: '❄️ Neige',
  orage: '⛈️ Orage',
};

/** Les réglages d'un temps : ciel, lumière, nuages, pluie ou neige. */
interface Look {
  sky: number;
  sunIntensity: number;
  sunColor: number;
  hemiIntensity: number;
  cloudCount: number;
  cloudColor: number;
  fogNear: number;
  fogFar: number;
  rain: number; // 0 à 1
  snow: number; // 0 à 1
  lightning: boolean;
}

const LOOKS: Record<Weather, Look> = {
  soleil: { sky: 0xa8d8f0, sunIntensity: 2.2, sunColor: 0xffe2b8, hemiIntensity: 1.1, cloudCount: 6, cloudColor: 0xffffff, fogNear: 30, fogFar: 80, rain: 0, snow: 0, lightning: false },
  nuageux: { sky: 0x9ec6e0, sunIntensity: 1.5, sunColor: 0xfff0d8, hemiIntensity: 1.05, cloudCount: 16, cloudColor: 0xf4f6f8, fogNear: 30, fogFar: 75, rain: 0, snow: 0, lightning: false },
  couvert: { sky: 0xa3acb6, sunIntensity: 0.55, sunColor: 0xe8ecf0, hemiIntensity: 1.15, cloudCount: 30, cloudColor: 0xc4c8ce, fogNear: 25, fogFar: 65, rain: 0, snow: 0, lightning: false },
  brouillard: { sky: 0xc6ccd2, sunIntensity: 0.5, sunColor: 0xeef0f2, hemiIntensity: 1.1, cloudCount: 10, cloudColor: 0xdfe3e6, fogNear: 4, fogFar: 32, rain: 0, snow: 0, lightning: false },
  pluie: { sky: 0x8c97a3, sunIntensity: 0.4, sunColor: 0xdfe6ee, hemiIntensity: 0.95, cloudCount: 30, cloudColor: 0x9da3ab, fogNear: 18, fogFar: 55, rain: 1, snow: 0, lightning: false },
  neige: { sky: 0xc9d2dc, sunIntensity: 0.6, sunColor: 0xf0f4ff, hemiIntensity: 1.2, cloudCount: 26, cloudColor: 0xe3e7ec, fogNear: 15, fogFar: 55, rain: 0, snow: 1, lightning: false },
  orage: { sky: 0x5d6672, sunIntensity: 0.25, sunColor: 0xc8d0dc, hemiIntensity: 0.7, cloudCount: 34, cloudColor: 0x6f7682, fogNear: 15, fogFar: 50, rain: 1, snow: 0, lightning: true },
};

/** La nuit assombrit tout et donne une lumière de lune bleutée. */
const NIGHT_SKY = 0x101a2e;
const MAX_CLOUDS = 34;
const HORIZON_CLOUDS = 22; // nuages bas tout autour, qu'on voit à l'horizon
const SHADOW_BLOBS = 10; // ombres de nuages qui glissent sur le jardin (visibles en vue d'ensemble)
const SHADOW_AREA = 26;
const RAIN_DROPS = 1800;
const SNOW_FLAKES = 1400;
const AREA = 22; // demi-largeur de la zone où tombent pluie et neige
const TRANSITION = 1.2; // vitesse de passage d'un temps à l'autre

function cloud(material: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const puffs = 3 + Math.floor(Math.random() * 3);
  for (let i = 0; i < puffs; i++) {
    const r = 1.2 + Math.random() * 1.3;
    const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), material);
    puff.position.set((i - puffs / 2) * 1.6 + Math.random() * 0.6, Math.random() * 0.8, Math.random() * 1.2 - 0.6);
    puff.rotation.set(Math.random() * 3, Math.random() * 3, 0);
    puff.scale.y = 0.65;
    g.add(puff);
  }
  return g;
}

/**
 * Le ciel : couleur, soleil, nuages qui passent, pluie, neige, éclairs et nuit.
 * Les changements de temps se font en douceur.
 */
export class Sky {
  weather: Weather = 'soleil';
  isDay = true;
  private readonly sun: THREE.DirectionalLight;
  private readonly hemi: THREE.HemisphereLight;
  private readonly fog: THREE.Fog;
  private readonly background: THREE.Color;
  private readonly cloudMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true, roughness: 1, fog: false });
  private readonly clouds: THREE.Group[] = [];
  private readonly cloudSpeed: number[] = [];
  private readonly horizon: THREE.Group[] = [];
  private readonly horizonAngle: number[] = [];
  private readonly horizonRadius: number[] = [];
  private readonly shadows: THREE.Mesh[] = [];
  private readonly shadowMaterials: THREE.MeshBasicMaterial[] = [];
  private shadowStrength = 0.16;
  private readonly rain: THREE.LineSegments;
  private readonly rainPositions: Float32Array;
  private readonly snow: THREE.Points;
  private readonly snowPositions: Float32Array;
  private rainAmount = 0;
  private snowAmount = 0;
  private visibleClouds = 6;
  private flash = 0;
  private nextFlash = 3;
  private time = 0;
  /** La maison : pas de pluie ni de neige à l'intérieur. */
  private house = { halfW: 6, halfD: 4.5 };
  private shelters: { minX: number; maxX: number; minZ: number; maxZ: number }[] = [];
  private readonly center = { x: 0, z: 0 };

  constructor(scene: THREE.Scene, sun: THREE.DirectionalLight, hemi: THREE.HemisphereLight) {
    this.sun = sun;
    this.hemi = hemi;
    this.background = new THREE.Color(LOOKS.soleil.sky);
    scene.background = this.background;
    this.fog = new THREE.Fog(this.background.getHex(), 30, 80);
    scene.fog = this.fog;

    for (let i = 0; i < MAX_CLOUDS; i++) {
      const c = cloud(this.cloudMaterial);
      mergeStatic(c);
      // Bien au-dessus de la caméra la plus haute, pour ne jamais cacher la maison.
      c.position.set((Math.random() * 2 - 1) * 80, 40 + Math.random() * 10, (Math.random() * 2 - 1) * 70);
      c.scale.setScalar(2.2 + Math.random() * 1.8);
      c.visible = i < this.visibleClouds;
      scene.add(c);
      this.clouds.push(c);
      this.cloudSpeed.push(0.6 + Math.random() * 0.8);
    }

    // Nuages bas, loin derrière le jardin : on les voit à l'horizon.
    for (let i = 0; i < HORIZON_CLOUDS; i++) {
      const c = cloud(this.cloudMaterial);
      mergeStatic(c);
      // Ordre mélangé : même avec peu de nuages, ils sont répartis tout autour.
      const angle = (((i * 9) % HORIZON_CLOUDS) / HORIZON_CLOUDS) * Math.PI * 2 + Math.random() * 0.2;
      // Un sur deux flotte plus bas, au-delà du bord du jardin : c'est la bande de ciel
      // qu'on voit en vue d'ensemble. Depuis le sol, le terrain les cache.
      const low = i % 2 === 0;
      const radius = (low ? 55 : 58) + Math.random() * 14;
      const height = low ? -9 + Math.random() * 5 : 7 + Math.random() * 6;
      c.position.set(Math.cos(angle) * radius, height, Math.sin(angle) * radius);
      c.scale.setScalar(2.6 + Math.random() * 2);
      c.rotation.y = -angle + Math.PI / 2;
      scene.add(c);
      this.horizon.push(c);
      this.horizonAngle.push(angle);
      this.horizonRadius.push(radius);
    }

    // Ombres de nuages : des taches douces qui glissent sur l'herbe.
    for (let i = 0; i < SHADOW_BLOBS; i++) {
      const m = new THREE.MeshBasicMaterial({ color: 0x0b1a2a, transparent: true, opacity: 0, depthWrite: false, fog: false });
      const blob = new THREE.Mesh(new THREE.CircleGeometry(1, 14), m);
      blob.rotation.x = -Math.PI / 2;
      blob.scale.set(3 + Math.random() * 3, 2 + Math.random() * 2, 1);
      blob.position.set((Math.random() * 2 - 1) * SHADOW_AREA, 0.06, (Math.random() * 2 - 1) * SHADOW_AREA);
      blob.renderOrder = 1;
      blob.raycast = () => {}; // ne gêne pas les clics
      scene.add(blob);
      this.shadows.push(blob);
      this.shadowMaterials.push(m);
    }

    // Pluie : de petits traits qui tombent vite.
    this.rainPositions = new Float32Array(RAIN_DROPS * 6);
    for (let i = 0; i < RAIN_DROPS; i++) this.respawnDrop(i, Math.random() * 14);
    const rainGeometry = new THREE.BufferGeometry();
    rainGeometry.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    this.rain = new THREE.LineSegments(
      rainGeometry,
      new THREE.LineBasicMaterial({ color: 0xc8d6e6, transparent: true, opacity: 0 }),
    );
    this.rain.frustumCulled = false;
    this.rain.raycast = () => {};
    scene.add(this.rain);

    // Neige : des flocons qui descendent doucement en zigzag.
    this.snowPositions = new Float32Array(SNOW_FLAKES * 3);
    for (let i = 0; i < SNOW_FLAKES; i++) this.respawnFlake(i, Math.random() * 14);
    const snowGeometry = new THREE.BufferGeometry();
    snowGeometry.setAttribute('position', new THREE.BufferAttribute(this.snowPositions, 3));
    this.snow = new THREE.Points(
      snowGeometry,
      new THREE.PointsMaterial({ color: 0xffffff, size: 0.12, transparent: true, opacity: 0 }),
    );
    this.snow.frustumCulled = false;
    this.snow.raycast = () => {};
    scene.add(this.snow);
  }

  setHouseSize(width: number, depth: number): void {
    this.house = { halfW: width / 2 + 0.3, halfD: depth / 2 + 0.3 };
  }

  set(weather: Weather, isDay = true): void {
    this.weather = weather;
    this.isDay = isDay;
  }

  /** Un point au hasard au-dessus du jardin, jamais au-dessus de la maison. */
  private randomOutside(): { x: number; z: number } {
    for (let attempt = 0; ; attempt++) {
      const x = this.center.x + (Math.random() * 2 - 1) * AREA;
      const z = this.center.z + (Math.random() * 2 - 1) * AREA;
      const inHouse = Math.abs(x) < this.house.halfW && Math.abs(z) < this.house.halfD;
      const sheltered = this.shelters.some((r) => x > r.minX && x < r.maxX && z > r.minZ && z < r.maxZ);
      if ((!inHouse && !sheltered) || attempt > 20) return { x, z };
    }
  }

  /** La pluie et la neige tombent autour de ce point (le personnage qu'on suit). */
  setCenter(x: number, z: number): void {
    this.center.x = x;
    this.center.z = z;
  }

  /** D'autres toits (l'immeuble) sous lesquels il ne pleut pas. */
  setShelters(list: { minX: number; maxX: number; minZ: number; maxZ: number }[]): void {
    this.shelters = list;
  }

  private respawnDrop(i: number, y = 12 + Math.random() * 3): void {
    const { x, z } = this.randomOutside();
    const p = this.rainPositions;
    p.set([x, y, z, x + 0.03, y + 0.45, z], i * 6);
  }

  private respawnFlake(i: number, y = 12 + Math.random() * 3): void {
    const { x, z } = this.randomOutside();
    this.snowPositions.set([x, y, z], i * 3);
  }

  update(dt: number): void {
    this.time += dt;
    const look = LOOKS[this.weather];
    const k = Math.min(1, dt * TRANSITION);
    const night = this.isDay ? 0 : 1;

    // Ciel et brouillard
    const sky = new THREE.Color(look.sky).lerp(new THREE.Color(NIGHT_SKY), night * 0.85);
    this.background.lerp(sky, k);
    this.fog.color.copy(this.background);
    this.fog.near = THREE.MathUtils.lerp(this.fog.near, look.fogNear, k);
    this.fog.far = THREE.MathUtils.lerp(this.fog.far, look.fogFar, k);

    // Lumières : le soleil le jour, la lune la nuit.
    const sunGoal = this.isDay ? look.sunIntensity : 0.25;
    this.sun.intensity = THREE.MathUtils.lerp(this.sun.intensity, sunGoal, k);
    this.sun.color.lerp(new THREE.Color(this.isDay ? look.sunColor : 0x9fb4e8), k);
    const hemiGoal = this.isDay ? look.hemiIntensity : 0.22;
    this.hemi.intensity = THREE.MathUtils.lerp(this.hemi.intensity, hemiGoal, k);

    // Éclairs d'orage : un flash bref de temps en temps.
    if (look.lightning) {
      this.nextFlash -= dt;
      if (this.nextFlash <= 0) {
        this.flash = 1;
        this.nextFlash = 3 + Math.random() * 7;
      }
    }
    if (this.flash > 0) {
      this.flash = Math.max(0, this.flash - dt * 4);
      const strobe = this.flash > 0.5 || (this.flash > 0.2 && this.flash < 0.3) ? 1 : 0;
      this.hemi.intensity += strobe * 2.5;
      if (strobe) this.background.setHex(0xdfe6f2);
    }

    // Nuages : on en montre plus ou moins, ils dérivent avec le vent.
    const cloudGoal = Math.round(look.cloudCount);
    this.visibleClouds = cloudGoal;
    this.cloudMaterial.color.lerp(new THREE.Color(look.cloudColor).multiplyScalar(this.isDay ? 1 : 0.35), k);
    // Un peu de lumière propre, pour que le dessous des nuages ne soit pas sombre.
    this.cloudMaterial.emissive.copy(this.cloudMaterial.color).multiplyScalar(0.55);
    const wind = this.weather === 'orage' ? 6 : this.weather === 'pluie' ? 3.5 : 2;
    this.clouds.forEach((c, i) => {
      c.visible = i < this.visibleClouds;
      c.position.x += this.cloudSpeed[i] * wind * dt;
      if (c.position.x > 85) c.position.x = -85;
    });
    const horizonGoal = Math.max(8, Math.round((look.cloudCount / MAX_CLOUDS) * HORIZON_CLOUDS));
    this.horizon.forEach((c, i) => {
      c.visible = i < horizonGoal;
      this.horizonAngle[i] += wind * 0.0025 * dt;
      const a = this.horizonAngle[i];
      c.position.x = Math.cos(a) * this.horizonRadius[i];
      c.position.z = Math.sin(a) * this.horizonRadius[i];
      c.rotation.y = -a + Math.PI / 2;
    });

    // Ombres de nuages : nettes au soleil entre deux nuages, presque rien sous un ciel tout gris ou la nuit.
    const shadowGoal = !this.isDay ? 0
      : this.weather === 'nuageux' ? 0.2
      : this.weather === 'soleil' ? 0.15
      : this.weather === 'brouillard' ? 0
      : 0.07;
    this.shadowStrength = THREE.MathUtils.lerp(this.shadowStrength, shadowGoal, k);
    const blobCount = Math.min(SHADOW_BLOBS, Math.max(2, Math.round(look.cloudCount / 3)));
    const { halfW, halfD } = this.house;
    this.shadows.forEach((blob, i) => {
      blob.position.x += (0.6 + (i % 3) * 0.25) * wind * dt;
      if (blob.position.x > SHADOW_AREA + 6) {
        blob.position.x = -SHADOW_AREA - 6;
        blob.position.z = (Math.random() * 2 - 1) * SHADOW_AREA;
      }
      // Pas d'ombre de nuage à l'intérieur de la maison : elle s'efface en y entrant.
      const dx = Math.max(0, Math.abs(blob.position.x) - halfW);
      const dz = Math.max(0, Math.abs(blob.position.z) - halfD);
      const outside = Math.min(1, Math.hypot(dx, dz) / 3);
      const edge = 1 - Math.min(1, Math.max(0, Math.abs(blob.position.x) - SHADOW_AREA) / 6);
      this.shadowMaterials[i].opacity = i < blobCount ? this.shadowStrength * outside * edge : 0;
      blob.visible = this.shadowMaterials[i].opacity > 0.005;
    });

    // Pluie
    this.rainAmount = THREE.MathUtils.lerp(this.rainAmount, look.rain, k);
    (this.rain.material as THREE.LineBasicMaterial).opacity = this.rainAmount * 0.6;
    this.rain.visible = this.rainAmount > 0.02;
    if (this.rain.visible) {
      const p = this.rainPositions;
      const fall = 16 * dt;
      for (let i = 0; i < RAIN_DROPS; i++) {
        const o = i * 6;
        p[o + 1] -= fall;
        p[o + 4] -= fall;
        if (p[o + 1] < 0) this.respawnDrop(i);
      }
      this.rain.geometry.attributes.position.needsUpdate = true;
    }

    // Neige
    this.snowAmount = THREE.MathUtils.lerp(this.snowAmount, look.snow, k);
    (this.snow.material as THREE.PointsMaterial).opacity = this.snowAmount;
    this.snow.visible = this.snowAmount > 0.02;
    if (this.snow.visible) {
      const p = this.snowPositions;
      for (let i = 0; i < SNOW_FLAKES; i++) {
        const o = i * 3;
        p[o] += Math.sin(this.time * 1.3 + i) * 0.4 * dt;
        p[o + 1] -= 1.1 * dt;
        if (p[o + 1] < 0) this.respawnFlake(i);
      }
      this.snow.geometry.attributes.position.needsUpdate = true;
    }
  }
}
