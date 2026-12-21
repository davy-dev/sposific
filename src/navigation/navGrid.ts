import type { Footprint } from '../world/shapes';

export interface Point {
  x: number;
  z: number;
}

/**
 * Grille de déplacement : la pièce est découpée en cases, marquées libres ou
 * bloquées par les meubles. Un A* y trouve le chemin le plus court.
 */
export class NavGrid {
  private readonly cols: number;
  private readonly rows: number;
  private readonly blocked: Uint8Array;
  /** Cases bloquées par les murs et les meubles, qui ne bougent jamais. */
  private readonly fixedBlocked: Uint8Array;
  private readonly originX: number;
  private readonly originZ: number;
  private readonly cell: number;
  /** Obstacles qui changent (une porte ouverte ou fermée), rangés par nom. */
  private readonly dynamic = new Map<string, Footprint>();

  /** (centerX, centerZ) : le centre de la zone couverte, si elle n'est pas centrée sur la maison. */
  constructor(width: number, depth: number, obstacles: Footprint[], cell = 0.25, wallMargin = 0.25, centerX = 0, centerZ = 0) {
    this.cell = cell;
    this.cols = Math.round(width / cell);
    this.rows = Math.round(depth / cell);
    this.originX = centerX - width / 2;
    this.originZ = centerZ - depth / 2;
    this.fixedBlocked = new Uint8Array(this.cols * this.rows);

    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const { x, z } = this.cellCenter(c, r);
        const nearWall =
          x < this.originX + wallMargin ||
          x > this.originX + width - wallMargin ||
          z < this.originZ + wallMargin ||
          z > this.originZ + depth - wallMargin;
        if (nearWall || obstacles.some((o) => this.contains(o, x, z))) this.fixedBlocked[r * this.cols + c] = 1;
      }
    }
    this.blocked = this.fixedBlocked.slice();
  }

  /** Ajoute, déplace ou retire (null) un obstacle qui change, comme une porte. */
  setDynamicObstacle(name: string, footprint: Footprint | null): void {
    if (footprint) this.dynamic.set(name, footprint);
    else this.dynamic.delete(name);
    this.blocked.set(this.fixedBlocked);
    for (const o of this.dynamic.values()) {
      const c0 = Math.max(0, Math.floor((o.minX - this.originX) / this.cell));
      const c1 = Math.min(this.cols - 1, Math.floor((o.maxX - this.originX) / this.cell));
      const r0 = Math.max(0, Math.floor((o.minZ - this.originZ) / this.cell));
      const r1 = Math.min(this.rows - 1, Math.floor((o.maxZ - this.originZ) / this.cell));
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          const { x, z } = this.cellCenter(c, r);
          if (this.contains(o, x, z)) this.blocked[r * this.cols + c] = 1;
        }
      }
    }
  }

  private contains(o: Footprint, x: number, z: number): boolean {
    return x > o.minX && x < o.maxX && z > o.minZ && z < o.maxZ;
  }

  /** Un point libre tiré au hasard, éventuellement à moins de `maxDistance` d'un point. */
  randomWalkablePoint(near?: Point, maxDistance = Infinity): Point | null {
    for (let attempt = 0; attempt < 60; attempt++) {
      const c = Math.floor(Math.random() * this.cols);
      const r = Math.floor(Math.random() * this.rows);
      if (this.blocked[r * this.cols + c]) continue;
      const p = this.cellCenter(c, r);
      if (near && Math.hypot(p.x - near.x, p.z - near.z) > maxDistance) continue;
      return p;
    }
    return null;
  }

  isWalkable(p: Point): boolean {
    const cell = this.toCell(p);
    return cell !== null && !this.blocked[cell.r * this.cols + cell.c];
  }

  /** Renvoie la liste des points à suivre de `from` à `to`, ou null si c'est impossible. */
  findPath(from: Point, to: Point): Point[] | null {
    const start = this.toCell(from);
    if (!start) return null;
    // Clic sur un meuble ou trop près d'un mur : on vise la case libre la plus proche.
    const goal = this.nearestWalkableCell(to);
    if (!goal) return null;
    const goalIndex = goal.r * this.cols + goal.c;
    if (!this.isWalkable(to)) to = this.cellCenter(goal.c, goal.r);
    const startIndex = start.r * this.cols + start.c;

    const n = this.cols * this.rows;
    const g = new Float32Array(n).fill(Infinity);
    const cameFrom = new Int32Array(n).fill(-1);
    const closed = new Uint8Array(n);
    const open: number[] = [startIndex];
    const f = new Float32Array(n).fill(Infinity);
    g[startIndex] = 0;
    f[startIndex] = this.heuristic(startIndex, goalIndex);

    while (open.length > 0) {
      // La grille est petite : une recherche linéaire du meilleur nœud suffit.
      let best = 0;
      for (let i = 1; i < open.length; i++) if (f[open[i]] < f[open[best]]) best = i;
      const current = open[best];
      open.splice(best, 1);
      if (current === goalIndex) return this.buildPath(cameFrom, current, from, to);
      closed[current] = 1;

      const cc = current % this.cols;
      const cr = Math.floor(current / this.cols);
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          const nc = cc + dc;
          const nr = cr + dr;
          if (nc < 0 || nr < 0 || nc >= this.cols || nr >= this.rows) continue;
          const next = nr * this.cols + nc;
          // Le départ peut être dans une case bloquée (personnage poussé contre un meuble).
          if (closed[next] || (this.blocked[next] && next !== startIndex)) continue;
          // Pas de diagonale qui coupe le coin d'un meuble.
          if (dr !== 0 && dc !== 0 && (this.blocked[cr * this.cols + nc] || this.blocked[nr * this.cols + cc])) continue;
          const cost = g[current] + (dr !== 0 && dc !== 0 ? Math.SQRT2 : 1);
          if (cost < g[next]) {
            cameFrom[next] = current;
            g[next] = cost;
            f[next] = cost + this.heuristic(next, goalIndex);
            if (!open.includes(next)) open.push(next);
          }
        }
      }
    }
    return null;
  }

  private buildPath(cameFrom: Int32Array, end: number, from: Point, to: Point): Point[] {
    const cells: number[] = [];
    for (let i = end; i !== -1; i = cameFrom[i]) cells.push(i);
    cells.reverse();
    const points = cells.map((i) => this.cellCenter(i % this.cols, Math.floor(i / this.cols)));
    points[points.length - 1] = { ...to };
    return this.smooth([from, ...points.slice(1)]);
  }

  /** Retire les points intermédiaires quand on peut aller en ligne droite. */
  private smooth(points: Point[]): Point[] {
    if (points.length <= 2) return points.slice(1);
    const result: Point[] = [];
    let anchor = points[0];
    for (let i = 1; i < points.length - 1; i++) {
      if (!this.lineIsClear(anchor, points[i + 1])) {
        result.push(points[i]);
        anchor = points[i];
      }
    }
    result.push(points[points.length - 1]);
    return result;
  }

  private lineIsClear(a: Point, b: Point): boolean {
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / (this.cell / 3));
    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      if (!this.isWalkable({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t })) return false;
    }
    return true;
  }

  private heuristic(a: number, b: number): number {
    const dx = Math.abs((a % this.cols) - (b % this.cols));
    const dz = Math.abs(Math.floor(a / this.cols) - Math.floor(b / this.cols));
    return dx + dz + (Math.SQRT2 - 2) * Math.min(dx, dz);
  }

  private nearestWalkableCell(p: Point, maxDistance = 1.5): { c: number; r: number } | null {
    const pc = (p.x - this.originX) / this.cell;
    const pr = (p.z - this.originZ) / this.cell;
    const reach = Math.ceil(maxDistance / this.cell);
    let best: { c: number; r: number } | null = null;
    let bestDistance = Infinity;
    for (let r = Math.floor(pr) - reach; r <= Math.floor(pr) + reach; r++) {
      for (let c = Math.floor(pc) - reach; c <= Math.floor(pc) + reach; c++) {
        if (c < 0 || r < 0 || c >= this.cols || r >= this.rows || this.blocked[r * this.cols + c]) continue;
        const d = Math.hypot(c + 0.5 - pc, r + 0.5 - pr);
        if (d < bestDistance) {
          bestDistance = d;
          best = { c, r };
        }
      }
    }
    return best;
  }

  private toCell(p: Point): { c: number; r: number } | null {
    const c = Math.floor((p.x - this.originX) / this.cell);
    const r = Math.floor((p.z - this.originZ) / this.cell);
    if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) return null;
    return { c, r };
  }

  private cellCenter(c: number, r: number): Point {
    return { x: this.originX + (c + 0.5) * this.cell, z: this.originZ + (r + 0.5) * this.cell };
  }
}
