/**
 * Tire de vos photos la couleur des murs et celle du sol, sans IA et sans rien
 * envoyer sur internet : tout se passe dans le navigateur.
 *
 * L'idée : sur une photo de pièce prise debout, le haut de l'image montre
 * surtout les murs, et le bas surtout le sol. On cherche la couleur la plus
 * fréquente dans chaque zone.
 */

export interface PhotoColors {
  wall: number;
  floor: number;
}

export interface PhotoResult extends PhotoColors {
  /** Adresse locale de l'image, pour l'afficher en vignette. */
  url: string;
}

const SIZE = 96; // on réduit la photo : pas besoin de tous les pixels
const WALL_ZONE = [0.05, 0.45]; // de 5 % à 45 % de la hauteur
const FLOOR_ZONE = [0.72, 1.0];

/** Compte les couleurs par « paquets » de teintes proches (16 niveaux par canal). */
type Histogram = Map<number, { count: number; r: number; g: number; b: number }>;

function addZone(data: Uint8ClampedArray, from: number, to: number, histogram: Histogram): void {
  const startRow = Math.floor(from * SIZE);
  const endRow = Math.floor(to * SIZE);
  for (let y = startRow; y < endRow; y++) {
    for (let x = 0; x < SIZE; x++) {
      const i = (y * SIZE + x) * 4;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      // On ignore les ombres très noires et les reflets brûlés.
      const max = Math.max(r, g, b);
      if (max < 25 || Math.min(r, g, b) > 248) continue;
      const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
      const bucket = histogram.get(key) ?? { count: 0, r: 0, g: 0, b: 0 };
      bucket.count++;
      bucket.r += r;
      bucket.g += g;
      bucket.b += b;
      histogram.set(key, bucket);
    }
  }
}

/** La couleur moyenne du paquet le plus fréquent. */
function dominant(histogram: Histogram, fallback: number): number {
  let best: { count: number; r: number; g: number; b: number } | null = null;
  for (const bucket of histogram.values()) if (!best || bucket.count > best.count) best = bucket;
  if (!best) return fallback;
  const r = Math.round(best.r / best.count);
  const g = Math.round(best.g / best.count);
  const b = Math.round(best.b / best.count);
  return (r << 16) | (g << 8) | b;
}

async function pixelsOf(file: File): Promise<Uint8ClampedArray> {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  context.drawImage(bitmap, 0, 0, SIZE, SIZE);
  bitmap.close();
  return context.getImageData(0, 0, SIZE, SIZE).data;
}

/**
 * Analyse une ou plusieurs photos. Renvoie la couleur de chaque photo, et une
 * couleur d'ensemble qui tient compte de toutes les photos à la fois.
 */
export async function colorsFromPhotos(
  files: File[],
  fallback: PhotoColors,
): Promise<{ overall: PhotoColors; photos: PhotoResult[] }> {
  const allWalls: Histogram = new Map();
  const allFloors: Histogram = new Map();
  const photos: PhotoResult[] = [];
  for (const file of files) {
    const data = await pixelsOf(file);
    const walls: Histogram = new Map();
    const floors: Histogram = new Map();
    addZone(data, WALL_ZONE[0], WALL_ZONE[1], walls);
    addZone(data, FLOOR_ZONE[0], FLOOR_ZONE[1], floors);
    addZone(data, WALL_ZONE[0], WALL_ZONE[1], allWalls);
    addZone(data, FLOOR_ZONE[0], FLOOR_ZONE[1], allFloors);
    photos.push({ url: URL.createObjectURL(file), wall: dominant(walls, fallback.wall), floor: dominant(floors, fallback.floor) });
  }
  return { overall: { wall: dominant(allWalls, fallback.wall), floor: dominant(allFloors, fallback.floor) }, photos };
}
