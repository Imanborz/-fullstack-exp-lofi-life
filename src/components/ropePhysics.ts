// Hair / noodle rope physics (Meta spec, 2026-12-30): a tassel is
// NOT one rigid fan shape. It is many separate strands, each a chain
// of particles simulated with Verlet integration, like hair.
//
//   - Particle 0 of each strand is pinned to the root (the bottom of
//     the gold imam piece). Every other particle is free.
//   - Gravity always pulls DOWN. There is no spring back to a default
//     fan shape, no target angle, no shape memory. The only shape is
//     gravity + collisions + root position.
//   - Bending resistance is (almost) zero: wet hair / cooked noodle,
//     folding at any particle.
//   - Distance constraints keep the total strand length fixed: a
//     strand never stretches or shrinks, so lowering the root toward
//     the floor lays more and more of each strand flat on the floor,
//     spreading and splitting apart, instead of compressing it.
//   - EVERY particle collides with the floor, walls, ceiling and
//     sphere colliders (beads, the gold piece itself, other objects),
//     with friction, so a strand bends exactly at the contact point
//     and drapes over edges.
//   - Strands push each other apart a little, so on the floor they
//     lay side by side / over each other like hairs, not one blob,
//     and each strand has its own preferred spread direction.
//
// The simulation runs in CAMERA space (x right, y up, z toward the
// viewer): "down" is screen down no matter how the object itself is
// rotated. Rotating/flipping the gold piece only moves the root;
// the strands still fall down from wherever the root now is, folding
// over the gold piece if needed. Callers convert the root and the
// colliders into camera space and convert the rendered strands back.
//
// One reusable system everywhere — tassel, plain strings, chain
// endings, fringe, cables. Only the parameters change.

export type Vec3 = [number, number, number];

export interface RopeStrandOptions {
  strandCount: number;
  /** total length of one strand, world units */
  strandLength: number;
  /** particles per strand = segmentsPerStrand + 1 */
  segmentsPerStrand: number;
  /** rendered tube radius, world units */
  thickness: number;
  color?: string;
  /** world units / s^2, always downward */
  gravity?: number;
  /** gravity direction (default straight down [0,-1,0]); fringe on a
   *  mat lying flat uses the mat-local outward direction instead */
  gravityDir?: Vec3;
  /** velocity kept per step, 0.92-0.96 */
  damping?: number;
  /** tangential velocity killed on contact, 0.6-0.8 */
  friction?: number;
  /** how eagerly strands spread sideways once laying on the floor */
  spreadAmount?: number;
  /** width of the root bundle the strands are pinned across */
  rootSpread?: number;
  /** particle collision radius (strand-strand separation, colliders) */
  particleRadius?: number;
  /** deterministic seed: root offsets / length jitter / spread dirs */
  seed?: number;
}

export interface SphereCollider { center: Vec3; radius: number }
export interface RopeBounds { min: Vec3; max: Vec3 }

interface Particle { p: Vec3; prev: Vec3; contact: boolean }

const mulberry32 = (seed: number) => {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

export class RopeStrands {
  readonly options: Required<Omit<RopeStrandOptions, 'color'>> & { color?: string };
  /** particles[strand][index], index 0 = pinned root */
  private strands: Particle[][] = [];
  private rootOffsets: Vec3[] = [];
  private spreadDirs: [number, number][] = [];
  private segLens: number[] = [];
  private lastRoots: Vec3[] = [];
  private rootMoved = true;
  private maxSpeed = Infinity;
  private calmFrames = 0;
  private started = false;
  /** Particles currently held by the user's finger (extras are
   *  movable: grab the tassel/strings/feather tip and pull; on
   *  release gravity takes them again). */
  private grab: { target: Vec3; lastTarget: Vec3;
    parts: { s: number; i: number; offset: Vec3 }[] } | null = null;

  constructor(options: RopeStrandOptions) {
    this.options = {
      gravity: 460,
      gravityDir: [0, -1, 0],
      damping: 0.945,
      friction: 0.72,
      spreadAmount: 1,
      rootSpread: 2.4,
      particleRadius: 0.55,
      seed: 7,
      ...options,
    };
    const rnd = mulberry32(this.options.seed);
    const { strandCount, segmentsPerStrand, strandLength, rootSpread } = this.options;
    for (let s = 0; s < strandCount; s++) {
      // Tiny random offset at the root, within the gold piece width,
      // and a tiny random length difference (+-5%), so the strands
      // never move identically.
      const ang = rnd() * Math.PI * 2;
      const rad = Math.sqrt(rnd()) * rootSpread / 2;
      this.rootOffsets.push([Math.cos(ang) * rad, (rnd() - 0.5) * 0.6, Math.sin(ang) * rad]);
      this.segLens.push(strandLength * (0.95 + rnd() * 0.1) / segmentsPerStrand);
      const sa = rnd() * Math.PI * 2;
      this.spreadDirs.push([Math.cos(sa), Math.sin(sa)]);
      this.strands.push(Array.from({ length: segmentsPerStrand + 1 },
        () => ({ p: [0, 0, 0] as Vec3, prev: [0, 0, 0] as Vec3, contact: false })));
    }
  }

  /** Strand polylines, root first — render a smooth tube through these. */
  points(): Vec3[][] {
    return this.strands.map(strand => strand.map(pt => pt.p));
  }

  tip(strand = 0): Vec3 {
    const s = this.strands[strand];
    return s[s.length - 1].p;
  }

  pointAt(strand: number, index: number): Vec3 {
    const s = this.strands[strand];
    return s[Math.max(0, Math.min(s.length - 1, index))].p;
  }

  /** True while the strands are still swinging / the root is moving. */
  awake(): boolean {
    return !this.started || this.rootMoved || this.calmFrames < 18 || this.grab !== null;
  }

  /** Grab every free particle within `radius` of `center` (optionally
   *  only one strand, e.g. one feather chain). Held particles follow
   *  the finger; the rest of each strand hangs/bends from them under
   *  gravity, so extras can be pulled anywhere and settle naturally. */
  grabAt(center: Vec3, radius: number, onlyStrand?: number): boolean {
    const parts: { s: number; i: number; offset: Vec3 }[] = [];
    this.strands.forEach((strand, si) => {
      if (onlyStrand !== undefined && si !== onlyStrand) return;
      strand.forEach((pt, i) => {
        if (i === 0) return;
        const d = Math.hypot(pt.p[0]-center[0], pt.p[1]-center[1], pt.p[2]-center[2]);
        if (d <= radius) parts.push({ s: si, i,
          offset: [pt.p[0]-center[0], pt.p[1]-center[1], pt.p[2]-center[2]] });
      });
    });
    if (!parts.length) {
      // Nothing in reach: grab the single nearest free particle so a
      // press on the extra always does something.
      let best: { s: number; i: number; offset: Vec3 } | null = null; let bd = Infinity;
      this.strands.forEach((strand, si) => {
        if (onlyStrand !== undefined && si !== onlyStrand) return;
        strand.forEach((pt, i) => {
          if (i === 0) return;
          const d = Math.hypot(pt.p[0]-center[0], pt.p[1]-center[1], pt.p[2]-center[2]);
          if (d < bd) { bd = d; best = { s: si, i,
            offset: [pt.p[0]-center[0], pt.p[1]-center[1], pt.p[2]-center[2]] }; }
        });
      });
      if (best) parts.push(best);
    }
    if (!parts.length) return false;
    this.grab = { target: [...center] as Vec3, lastTarget: [...center] as Vec3, parts };
    this.calmFrames = 0;
    return true;
  }
  moveGrab(target: Vec3) {
    if (!this.grab) return;
    this.grab.lastTarget = this.grab.target;
    this.grab.target = [...target] as Vec3;
    this.calmFrames = 0;
  }
  releaseGrab() { this.grab = null; this.calmFrames = 0; }
  get grabbing() { return this.grab !== null; }
  private applyGrab(bounds: RopeBounds) {
    if (!this.grab) return;
    const { target, lastTarget, parts } = this.grab;
    // Finger velocity, so letting go mid-swing throws the extra.
    const vx = (target[0]-lastTarget[0]) * 0.55;
    const vy = (target[1]-lastTarget[1]) * 0.55;
    for (const { s, i, offset } of parts) {
      const pt = this.strands[s][i];
      pt.p[0] = Math.min(bounds.max[0], Math.max(bounds.min[0], target[0] + offset[0]));
      pt.p[1] = Math.min(bounds.max[1], Math.max(bounds.min[1], target[1] + offset[1]));
      pt.p[2] = Math.min(bounds.max[2], Math.max(bounds.min[2], target[2] + offset[2]));
      pt.prev[0] = pt.p[0] - vx; pt.prev[1] = pt.p[1] - vy; pt.prev[2] = pt.p[2];
    }
  }

  private rootFor(roots: Vec3 | Vec3[], s: number): Vec3 {
    const base = Array.isArray(roots[0]) ? (roots as Vec3[])[Math.min(s, roots.length - 1)] : roots as Vec3;
    const o = this.rootOffsets[s];
    // Per-strand roots (fringe pinned along an edge) already carry
    // their own position; the bundle offset only applies to a single
    // shared root.
    return Array.isArray(roots[0]) ? base : [base[0] + o[0], base[1] + o[1], base[2] + o[2]];
  }

  /** Place every strand hanging straight down from its root. */
  reset(roots: Vec3 | Vec3[]) {
    this.strands.forEach((strand, s) => {
      const root = this.rootFor(roots, s);
      const gd = this.options.gravityDir;
      const gl = Math.hypot(gd[0], gd[1], gd[2]) || 1;
      strand.forEach((pt, i) => {
        pt.p = [root[0] + gd[0] / gl * this.segLens[s] * i,
          root[1] + gd[1] / gl * this.segLens[s] * i,
          root[2] + gd[2] / gl * this.segLens[s] * i];
        pt.prev = [...pt.p] as Vec3;
        pt.contact = false;
      });
    });
    this.lastRoots = this.strands.map((_, s) => this.rootFor(roots, s));
    this.started = true;
    this.rootMoved = true;
    this.maxSpeed = Infinity;
    this.calmFrames = 0;
  }

  /**
   * Advance the simulation. `roots` is one shared root point (tassel,
   * strings, cable) or one root per strand (fringe). dt = 0 only
   * re-pins the roots and reports movement (used on static renders).
   */
  step(dt: number, roots: Vec3 | Vec3[], bounds: RopeBounds, colliders: SphereCollider[] = []) {
    if (!this.started) this.reset(roots);
    const rootPts = this.strands.map((_, s) => this.rootFor(roots, s));
    const rootChanged = rootPts.some((r, s) => {
      const last = this.lastRoots[s];
      return !last || Math.hypot(r[0] - last[0], r[1] - last[1], r[2] - last[2]) > 0.02;
    });
    // A dt=0 re-pin (static render) must NOT consume the movement:
    // renders happen between the drag and the animation frame, and
    // clearing the flag there left the sim asleep with the root
    // already moved — strands stretched/stuck instead of following
    // the gold piece. Only a real physics step clears it.
    this.rootMoved = dt <= 0 ? (this.rootMoved || rootChanged) : rootChanged;
    if (rootChanged) this.calmFrames = 0;
    this.lastRoots = rootPts;
    if (dt <= 0) {
      // Re-pin roots so a static render already shows them attached.
      this.strands.forEach((strand, s) => {
        const r = rootPts[s];
        strand[0].p[0] = r[0]; strand[0].p[1] = r[1]; strand[0].p[2] = r[2];
      });
      return;
    }
    const { gravity, damping, friction, spreadAmount, particleRadius } = this.options;
    const gd = this.options.gravityDir;
    const gl = Math.hypot(gd[0], gd[1], gd[2]) || 1;
    const gx = gd[0] / gl * gravity, gy = gd[1] / gl * gravity, gz = gd[2] / gl * gravity;
    const substeps = 2;
    const h = Math.min(dt, 1 / 30) / substeps;
    const iterations = 5;
    for (let sub = 0; sub < substeps; sub++) {
      // Verlet integration: inertia + gravity. No spring, no target.
      for (const strand of this.strands) {
        for (let i = 1; i < strand.length; i++) {
          const pt = strand[i];
          const vx = (pt.p[0] - pt.prev[0]) * damping;
          const vy = (pt.p[1] - pt.prev[1]) * damping;
          const vz = (pt.p[2] - pt.prev[2]) * damping;
          pt.prev[0] = pt.p[0]; pt.prev[1] = pt.p[1]; pt.prev[2] = pt.p[2];
          pt.p[0] += vx + gx * h * h; pt.p[1] += vy + gy * h * h; pt.p[2] += vz + gz * h * h;
          pt.contact = false;
        }
      }
      for (let iter = 0; iter < iterations; iter++) {
        this.pinRoots(rootPts);
        this.satisfyDistances();
        this.applyGrab(bounds);
        if (iter >= iterations - 2) this.collide(bounds, colliders, particleRadius);
        this.applyGrab(bounds);
        if (iter === iterations - 2) this.separate(particleRadius, bounds);
      }
      this.pinRoots(rootPts);
      this.applyFrictionAndSpread(bounds, friction, spreadAmount, h);
    }
    // Sleep detection: fastest free particle, units/second.
    this.maxSpeed = 0;
    const invDt = 1 / Math.max(Math.min(dt, 1 / 30), 1e-4);
    for (const strand of this.strands) {
      for (let i = 1; i < strand.length; i++) {
        const pt = strand[i];
        const sp = Math.hypot(pt.p[0] - pt.prev[0], pt.p[1] - pt.prev[1], pt.p[2] - pt.prev[2]) * invDt;
        if (sp > this.maxSpeed) this.maxSpeed = sp;
      }
    }
    // Settled = slow for a while AND root still: then the caller may
    // stop stepping/rendering until the root moves again.
    if (this.maxSpeed < 5 && !this.rootMoved) this.calmFrames++;
    else this.calmFrames = 0;
  }

  private pinRoots(rootPts: Vec3[]) {
    this.strands.forEach((strand, s) => {
      const r = rootPts[s], pt = strand[0];
      pt.p[0] = r[0]; pt.p[1] = r[1]; pt.p[2] = r[2];
      pt.prev[0] = r[0]; pt.prev[1] = r[1]; pt.prev[2] = r[2];
    });
  }

  private satisfyDistances() {
    this.strands.forEach((strand, s) => {
      const rest = this.segLens[s];
      for (let i = 0; i < strand.length - 1; i++) {
        const a = strand[i], b = strand[i + 1];
        let dx = b.p[0] - a.p[0], dy = b.p[1] - a.p[1], dz = b.p[2] - a.p[2];
        const len = Math.hypot(dx, dy, dz) || 1e-6;
        const diff = (len - rest) / len;
        dx *= diff; dy *= diff; dz *= diff;
        if (i === 0) {
          // Root is pinned: the free particle takes the whole fix.
          b.p[0] -= dx; b.p[1] -= dy; b.p[2] -= dz;
        } else {
          a.p[0] += dx * 0.5; a.p[1] += dy * 0.5; a.p[2] += dz * 0.5;
          b.p[0] -= dx * 0.5; b.p[1] -= dy * 0.5; b.p[2] -= dz * 0.5;
        }
      }
    });
  }

  private collide(bounds: RopeBounds, colliders: SphereCollider[], r: number) {
    const { min, max } = bounds;
    for (const strand of this.strands) {
      for (let i = 1; i < strand.length; i++) {
        const pt = strand[i];
        // Floor / ceiling / side walls: stop at the surface, never
        // through it; the rest of the strand keeps falling and bends
        // at this contact point.
        if (pt.p[1] < min[1] + r) { pt.p[1] = min[1] + r; pt.contact = true; }
        if (pt.p[1] > max[1] - r) { pt.p[1] = max[1] - r; pt.contact = true; }
        if (pt.p[0] < min[0] + r) { pt.p[0] = min[0] + r; pt.contact = true; }
        if (pt.p[0] > max[0] - r) { pt.p[0] = max[0] - r; pt.contact = true; }
        if (pt.p[2] < min[2] + r) { pt.p[2] = min[2] + r; pt.contact = true; }
        if (pt.p[2] > max[2] - r) { pt.p[2] = max[2] - r; pt.contact = true; }
        // Objects (beads, gold piece, mat/book/box approximations):
        // push out along the collision normal, drape over the edge.
        for (const c of colliders) {
          const dx = pt.p[0] - c.center[0], dy = pt.p[1] - c.center[1], dz = pt.p[2] - c.center[2];
          const rr = c.radius + r;
          const d2 = dx * dx + dy * dy + dz * dz;
          if (d2 < rr * rr) {
            const d = Math.sqrt(d2) || 1e-6;
            const push = (rr - d) / d;
            pt.p[0] += dx * push; pt.p[1] += dy * push; pt.p[2] += dz * push;
            pt.contact = true;
          }
        }
      }
    }
  }

  /** Strand-strand separation: hairs lay beside each other, no blob. */
  private separate(r: number, bounds: RopeBounds) {
    const minDist = r * 2;
    const cell = Math.max(minDist, 0.5);
    const inv = 1 / cell;
    // Numeric spatial hash; each pair is visited once by only
    // checking the same cell (higher flat index) plus the 13
    // "forward" neighbour cells.
    const grid = new Map<number, number[]>();
    const flat: Particle[] = [];
    const flatStrand: number[] = [];
    const flatIndex: number[] = [];
    this.strands.forEach((strand, s) => {
      strand.forEach((pt, i) => {
        if (i === 0) return;
        // Only where strands lay on a surface / pile up: in the
        // hanging bundle the roots sit closer than the separation
        // distance by design, and pushing there never settles.
        if (!pt.contact && pt.p[1] > bounds.min[1] + 9) return;
        const id = flat.length;
        flat.push(pt); flatStrand.push(s); flatIndex.push(i);
        const key = (Math.floor(pt.p[0] * inv) + 512)
          + (Math.floor(pt.p[1] * inv) + 512) * 2048
          + (Math.floor(pt.p[2] * inv) + 512) * 2048 * 2048;
        const bucket = grid.get(key);
        if (bucket) bucket.push(id); else grid.set(key, [id]);
      });
    });
    const pushApart = (ia: number, ib: number) => {
      const sa = flatStrand[ia], sb = flatStrand[ib];
      if (sa === sb && Math.abs(flatIndex[ia] - flatIndex[ib]) <= 2) return;
      const pa = flat[ia], pb = flat[ib];
      let dx = pb.p[0] - pa.p[0], dy = pb.p[1] - pa.p[1], dz = pb.p[2] - pa.p[2];
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 >= minDist * minDist) return;
      const d = Math.sqrt(d2);
      if (d < 1e-6) { dx = 0.01; dy = 0; dz = 0; }
      const push = (minDist - Math.max(d, 0.01)) / Math.max(d, 0.01) * 0.5;
      pa.p[0] -= dx * push; pa.p[1] -= dy * push; pa.p[2] -= dz * push;
      pb.p[0] += dx * push; pb.p[1] += dy * push; pb.p[2] += dz * push;
    };
    for (const [key, bucket] of grid) {
      for (let a = 0; a < bucket.length; a++) {
        for (let b = a + 1; b < bucket.length; b++) pushApart(bucket[a], bucket[b]);
      }
      // forward neighbours: dz>0 any dx,dy; dz=0, dy>0; dz=dy=0, dx>0
      for (let gz = 0; gz <= 1; gz++) for (let gy = -1; gy <= 1; gy++) for (let gx = -1; gx <= 1; gx++) {
        if (gz === 0 && (gy < 0 || (gy === 0 && gx <= 0))) continue;
        const other = grid.get(key + gx + gy * 2048 + gz * 2048 * 2048);
        if (!other) continue;
        for (const ia of bucket) for (const ib of other) pushApart(ia, ib);
      }
    }
  }

  private applyFrictionAndSpread(bounds: RopeBounds, friction: number, spreadAmount: number, h: number) {
    const floorY = bounds.min[1];
    this.strands.forEach((strand, s) => {
      const root = strand[0].p;
      // Extra length pushed onto the floor: the more of the strand
      // cannot hang, the more it spreads out laying flat.
      const excess = Math.max(0, this.segLens[s] * (strand.length - 1) - (root[1] - floorY));
      const [sx, sz] = this.spreadDirs[s];
      for (let i = 1; i < strand.length; i++) {
        const pt = strand[i];
        if (!pt.contact) continue;
        // Friction: kill most tangential sliding, keep the bend.
        const keep = 1 - friction;
        pt.prev[0] = pt.p[0] - (pt.p[0] - pt.prev[0]) * keep;
        pt.prev[1] = pt.p[1] - (pt.p[1] - pt.prev[1]) * keep;
        pt.prev[2] = pt.p[2] - (pt.p[2] - pt.prev[2]) * keep;
        // Laying on the floor with slack to spare: creep outward in
        // this strand's own direction (separation keeps neighbours
        // from merging), so lowering the root spreads the tassel
        // gradually instead of compressing it.
        if (pt.p[1] <= floorY + this.options.particleRadius + 0.05 && excess > 0) {
          const push = Math.min(excess, 14) * spreadAmount * h * 0.55;
          pt.p[0] += sx * push; pt.p[2] += sz * push;
        }
      }
    });
  }
}

export const makeRopeStrands = (options: RopeStrandOptions): RopeStrands =>
  new RopeStrands(options);

/** Silk tassel preset: 40 thin strands, low bending, high spread. */
export const makeTassel = (options: Partial<RopeStrandOptions> & Pick<RopeStrandOptions, 'strandLength' | 'thickness'>): RopeStrands =>
  makeRopeStrands({
    strandCount: 40,
    segmentsPerStrand: 14,
    gravity: 460,
    damping: 0.945,
    friction: 0.72,
    spreadAmount: 1,
    rootSpread: 2.6,
    particleRadius: 0.5,
    ...options,
  });
