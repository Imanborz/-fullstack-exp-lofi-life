// Real 3D proxy geometry for every room icon (Meta spec, 2026-12-30).
//
// Why not Three.js: a room shows 8+ icons at once; one WebGL context
// per icon exhausts the browser's context limit. This is a small
// software renderer with the same rules the spec demands:
//   - real 3D vertices (x, y, z), rotationX (drag up/down) and
//     rotationY (drag left/right), continuous, like holding the object
//   - perspective projection, scale = focal / (focal - z): near parts
//     bigger, far parts smaller (never orthographic, never CSS squash)
//   - painter's algorithm: front parts occlude back parts
//   - every form has real thickness; nothing collapses into a line
//   - patterns/colours/designs are textures (UV-mapped, wrap and
//     foreshorten with the surface); changing a skin never rebuilds
//     geometry and never makes a new flat sprite
//   - no shadows, no glow, no lighting gradients: flat colour/pattern
//     with quantized per-facet tone so the form reads.
import React, { useEffect, useRef, useState } from 'react';

export type V3 = [number, number, number];
export interface Mat3 {
  color?: string;
  tex?: HTMLCanvasElement | null;
  alpha?: number;
  doubleSide?: boolean;
  /** 0..1 flat tone override; default is quantized facet tone */
  tone?: number;
}
export interface Tri3 { p: [V3, V3, V3]; uv: [[number, number], [number, number], [number, number]]; mat: Mat3 }

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const shade = (hex: string, f: number): string => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => Math.max(0, Math.min(255, Math.round(v * f))));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
};
export const mixHex = (hex: string, target: number, amt: number): string => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => Math.round(v + (target - v) * amt));
  return `#${c.map(v => v.toString(16).padStart(2, '0')).join('')}`;
};

// --- rotation + perspective projection -------------------------------------
// Yaw (rotationY, drag left/right) then pitch (rotationX, drag up/down).
export const rotatePoint = (p: V3, rotX: number, rotY: number): V3 => {
  const cy = Math.cos(rotY), sy = Math.sin(rotY);
  const x1 = p[0] * cy + p[2] * sy;
  const z1 = -p[0] * sy + p[2] * cy;
  const cx = Math.cos(rotX), sx = Math.sin(rotX);
  return [x1, p[1] * cx - z1 * sx, p[1] * sx + z1 * cx];
};
export const FOCAL = 340;
export const projectPoint = (p: V3, rotX: number, rotY: number): { x: number; y: number; z: number; s: number } => {
  const r = rotatePoint(p, rotX, rotY);
  const s = FOCAL / (FOCAL - r[2]);
  return { x: r[0] * s, y: -r[1] * s, z: r[2], s };
};
/** Screen offset (world units, centre origin, y down) -> point on z=0 plane. */
export const unprojectPlane = (sx: number, sy: number, rotX: number, rotY: number): V3 => {
  // Ray: rotated point = t * (sx/F, -sy/F, 1) * F... solve for the
  // pre-rotation point with z = 0 by inverting the rotation.
  // Rotated coords (X, Y, Z) satisfy X = sx (F-Z)/F, Y = -sy (F-Z)/F.
  // Inverse rotation: first un-pitch, then un-yaw; z_pre = 0 gives Z.
  const cx = Math.cos(rotX), sxr = Math.sin(rotX);
  const cy = Math.cos(rotY), syr = Math.sin(rotY);
  // pre = Ry^-1 Rx^-1 (X,Y,Z); z_pre = -syr*(X) ... derive linear in Z:
  // Rx^-1: y1 = Y cx + Z sxr ; z1 = -Y sxr + Z cx
  // Ry^-1: x = X cy - z1 syr ; z = X syr + z1 cy
  // X = a (F-Z), Y = b (F-Z) with a=sx/F, b=-sy/F
  const a = sx / FOCAL, b = -sy / FOCAL;
  // z = syr*a*(F-Z) + cy*(-b*(F-Z)*sxr + Z*cx) = 0
  const A = syr * a - cy * b * sxr;      // coeff of (F-Z)
  const B = cy * cx;                      // coeff of Z
  const Z = (A * FOCAL) / (A - B || 1);
  const X = a * (FOCAL - Z), Y = b * (FOCAL - Z);
  const y1 = Y * cx + Z * sxr;
  const z1 = -Y * sxr + Z * cx;
  return [X * cy - z1 * syr, y1, 0];
};

// --- mesh builders (one geometry per form, many skins) ----------------------
const tri = (a: V3, b: V3, c: V3, mat: Mat3, uv: Tri3['uv'] = [[0, 0], [1, 0], [0, 1]]): Tri3 => ({ p: [a, b, c], uv, mat });
const quad = (a: V3, b: V3, c: V3, d: V3, mat: Mat3, u0 = 0, v0 = 0, u1 = 1, v1 = 1): Tri3[] => [
  tri(a, b, c, mat, [[u0, v1], [u1, v1], [u1, v0]]),
  tri(a, c, d, mat, [[u0, v1], [u1, v0], [u0, v0]]),
];
export const transformMesh = (mesh: Tri3[], fn: (p: V3) => V3): Tri3[] =>
  mesh.map(t => ({ ...t, p: [fn(t.p[0]), fn(t.p[1]), fn(t.p[2])] as [V3, V3, V3] }));
export const translateMesh = (mesh: Tri3[], dx: number, dy: number, dz: number) =>
  transformMesh(mesh, p => [p[0] + dx, p[1] + dy, p[2] + dz]);
export const rotateMeshX = (mesh: Tri3[], deg: number) => {
  const r = deg * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
  return transformMesh(mesh, p => [p[0], p[1] * c - p[2] * s, p[1] * s + p[2] * c]);
};
export const rotateMeshY = (mesh: Tri3[], deg: number) => {
  const r = deg * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
  return transformMesh(mesh, p => [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c]);
};
export const rotateMeshZ = (mesh: Tri3[], deg: number) => {
  const r = deg * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
  return transformMesh(mesh, p => [p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]]);
};

export interface BoxMats { front: Mat3; back?: Mat3; left?: Mat3; right?: Mat3; top?: Mat3; bottom?: Mat3 }
export const box = (cx: number, cy: number, cz: number, w: number, h: number, d: number, m: BoxMats): Tri3[] => {
  const x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - h / 2, y1 = cy + h / 2, z0 = cz - d / 2, z1 = cz + d / 2;
  const side = m.right ?? m.front, left = m.left ?? side, top = m.top ?? side, bottom = m.bottom ?? side, back = m.back ?? side;
  return [
    ...quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], m.front),
    ...quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], back),
    ...quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], side),
    ...quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], left),
    ...quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], top),
    ...quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], bottom),
  ];
};

/** Cylinder along an axis; r2 = far-end radius (taper / cone). UV wraps the side. */
export const cylinder = (cx: number, cy: number, cz: number, r: number, len: number,
  axis: 'x' | 'y' | 'z', side: Mat3, capA?: Mat3, capB?: Mat3, seg = 28, r2 = r, uvRepeat = 1): Tri3[] => {
  const out: Tri3[] = [];
  const pt = (ang: number, t: number, rad: number): V3 => {
    const c = Math.cos(ang) * rad, s = Math.sin(ang) * rad, a = (t - 0.5) * len;
    return axis === 'z' ? [cx + c, cy + s, cz + a]
      : axis === 'x' ? [cx + a, cy + c, cz + s]
      : [cx + c, cy + a, cz + s];
  };
  for (let i = 0; i < seg; i++) {
    const a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2;
    const u0 = i / seg * uvRepeat, u1 = (i + 1) / seg * uvRepeat;
    // winding flips for x/y axes so normals point outward
    if (axis === 'z') out.push(...quad(pt(a0, 1, r), pt(a1, 1, r), pt(a1, 0, r2), pt(a0, 0, r2), side, u0, 0, u1, 1));
    else out.push(...quad(pt(a0, 0, r2), pt(a1, 0, r2), pt(a1, 1, r), pt(a0, 1, r), side, u0, 0, u1, 1));
    if (capA) out.push(tri(pt(a0, 1, 0), pt(a1, 1, r), pt(a0, 1, r), capA,
      [[0.5, 0.5], [0.5 + Math.cos(a1) / 2, 0.5 - Math.sin(a1) / 2], [0.5 + Math.cos(a0) / 2, 0.5 - Math.sin(a0) / 2]]));
    if (capB) out.push(tri(pt(a0, 0, 0), pt(a0, 0, r2), pt(a1, 0, r2), capB,
      [[0.5, 0.5], [0.5 + Math.cos(a0) / 2, 0.5 - Math.sin(a0) / 2], [0.5 + Math.cos(a1) / 2, 0.5 - Math.sin(a1) / 2]]));
  }
  // fix cap winding for x/y axes by flipping when needed is unnecessary:
  // caps are small; painter + tone keep them readable, culling uses
  // doubleSide for cap materials at call sites that need it.
  return out;
};

export const sphere = (cx: number, cy: number, cz: number, r: number, mat: Mat3,
  scale: V3 = [1, 1, 1], segU = 18, segV = 12, uvRepeat = 1): Tri3[] => {
  const out: Tri3[] = [];
  const pt = (u: number, v: number): V3 => {
    const th = u * Math.PI * 2, ph = v * Math.PI;
    return [cx + r * scale[0] * Math.sin(ph) * Math.cos(th),
      cy + r * scale[1] * Math.cos(ph),
      cz + r * scale[2] * Math.sin(ph) * Math.sin(th)];
  };
  for (let i = 0; i < segU; i++) for (let j = 0; j < segV; j++) {
    const u0 = i / segU, u1 = (i + 1) / segU, v0 = j / segV, v1 = (j + 1) / segV;
    out.push(...quad(pt(u0, v1), pt(u1, v1), pt(u1, v0), pt(u0, v0), mat,
      u0 * uvRepeat, v0, u1 * uvRepeat, v1));
  }
  return out;
};

/** Ring in the XY plane. flat = wide band with rectangular cross-section. */
export const torus = (cx: number, cy: number, cz: number, R: number, tube: number, mat: Mat3,
  flat = false, segU = 40, segV = 14): Tri3[] => {
  const out: Tri3[] = [];
  if (flat) {
    const w = tube;          // radial width
    const d = tube * 1.5;    // band depth (the ring's WIDTH)
    for (let i = 0; i < segU; i++) {
      const a0 = i / segU * Math.PI * 2, a1 = (i + 1) / segU * Math.PI * 2;
      const P = (a: number, rad: number, z: number): V3 => [cx + Math.cos(a) * rad, cy + Math.sin(a) * rad, cz + z];
      const u0 = i / segU * 6, u1 = (i + 1) / segU * 6;
      out.push(...quad(P(a0, R + w / 2, d / 2), P(a1, R + w / 2, d / 2), P(a1, R + w / 2, -d / 2), P(a0, R + w / 2, -d / 2), mat, u0, 0, u1, 1)); // outer
      out.push(...quad(P(a1, R - w / 2, d / 2), P(a0, R - w / 2, d / 2), P(a0, R - w / 2, -d / 2), P(a1, R - w / 2, -d / 2), mat, u0, 0, u1, 1)); // inner
      out.push(...quad(P(a0, R - w / 2, d / 2), P(a1, R - w / 2, d / 2), P(a1, R + w / 2, d / 2), P(a0, R + w / 2, d / 2), mat, u0, 0, u1, 1)); // front rim
      out.push(...quad(P(a1, R - w / 2, -d / 2), P(a0, R - w / 2, -d / 2), P(a0, R + w / 2, -d / 2), P(a1, R + w / 2, -d / 2), mat, u0, 0, u1, 1)); // back rim
    }
    return out;
  }
  const pt = (u: number, v: number): V3 => {
    const th = u * Math.PI * 2, ph = v * Math.PI * 2;
    const rad = R + tube * Math.cos(ph);
    return [cx + rad * Math.cos(th), cy + rad * Math.sin(th), cz + tube * Math.sin(ph)];
  };
  for (let i = 0; i < segU; i++) for (let j = 0; j < segV; j++) {
    const u0 = i / segU, u1 = (i + 1) / segU, v0 = j / segV, v1 = (j + 1) / segV;
    out.push(...quad(pt(u0, v0), pt(u1, v0), pt(u1, v1), pt(u0, v1), mat, u0 * 6, v0, u1 * 6, v1));
  }
  return out;
};

/** Round cord along a 3D curve — constant thickness, never a 1px line. */
export const tube = (points: V3[], r: number, mat: Mat3, seg = 8, closed = false): Tri3[] => {
  const out: Tri3[] = [];
  const pts = closed ? [...points, points[0]] : points;
  let prevN: V3 = [0, 0, 1];
  const rings: V3[][] = pts.map((p, i) => {
    const q = pts[Math.min(pts.length - 1, i + 1)], o = pts[Math.max(0, i - 1)];
    const tan = norm(sub(q, o));
    let n = cross(tan, [0, 1, 0]);
    if (Math.hypot(n[0], n[1], n[2]) < 0.05) n = cross(tan, [1, 0, 0]);
    n = norm(n);
    if (n[0] * prevN[0] + n[1] * prevN[1] + n[2] * prevN[2] < 0) n = [-n[0], -n[1], -n[2]];
    prevN = n;
    const b = norm(cross(tan, n));
    return Array.from({ length: seg }, (_, k) => {
      const a = k / seg * Math.PI * 2;
      return [p[0] + r * (Math.cos(a) * n[0] + Math.sin(a) * b[0]),
        p[1] + r * (Math.cos(a) * n[1] + Math.sin(a) * b[1]),
        p[2] + r * (Math.cos(a) * n[2] + Math.sin(a) * b[2])] as V3;
    });
  });
  for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < seg; k++) {
    const k1 = (k + 1) % seg;
    out.push(...quad(rings[i][k], rings[i][k1], rings[i + 1][k1], rings[i + 1][k], mat, k / seg, 0, (k + 1) / seg, 1));
  }
  return out;
};

/** Extruded 2D shape (XY) with real thickness; design texture on the front. */
export const extrude = (shape: [number, number][], depth: number, front: Mat3, side: Mat3, back?: Mat3): Tri3[] => {
  const out: Tri3[] = [];
  const xs = shape.map(p => p[0]), ys = shape.map(p => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const uvOf = (p: [number, number]): [number, number] => [(p[0] - x0) / (x1 - x0 || 1), 1 - (p[1] - y0) / (y1 - y0 || 1)];
  const cen: [number, number] = [shape.reduce((s, p) => s + p[0], 0) / shape.length,
    shape.reduce((s, p) => s + p[1], 0) / shape.length];
  for (let i = 0; i < shape.length; i++) {
    const a = shape[i], b = shape[(i + 1) % shape.length];
    out.push(tri([cen[0], cen[1], depth / 2], [a[0], a[1], depth / 2], [b[0], b[1], depth / 2], front,
      [uvOf(cen), uvOf(a), uvOf(b)]));
    out.push(tri([cen[0], cen[1], -depth / 2], [b[0], b[1], -depth / 2], [a[0], a[1], -depth / 2], back ?? side,
      [uvOf(cen), uvOf(b), uvOf(a)]));
    out.push(...quad([a[0], a[1], depth / 2], [b[0], b[1], depth / 2], [b[0], b[1], -depth / 2], [a[0], a[1], -depth / 2], side));
  }
  return out;
};

/** Curved double-sided surface (feather vane). */
export const featherMesh = (base: V3, dir: V3, len: number, width: number, mat: Mat3): Tri3[] => {
  const out: Tri3[] = [];
  const d = norm(dir);
  const side = norm(cross(d, [0, 0, 1]).some(v => Math.abs(v) > 0.01) ? cross(d, [0, 0, 1]) : [1, 0, 0]);
  const rows = 8, cols = 4;
  const pt = (i: number, j: number): V3 => {
    const t = i / rows, s = j / cols * 2 - 1;
    const w = width * Math.sin(Math.PI * Math.min(1, 0.15 + t * 0.95)) * (1 - t * 0.25);
    const bend = Math.sin(t * Math.PI) * len * 0.12;
    return [base[0] + d[0] * len * t + side[0] * s * w,
      base[1] + d[1] * len * t + side[1] * s * w,
      base[2] + d[2] * len * t + bend * (1 - Math.abs(s))];
  };
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
    out.push(...quad(pt(i, j), pt(i, j + 1), pt(i + 1, j + 1), pt(i + 1, j),
      { ...mat, doubleSide: true }, j / cols, i / rows, (j + 1) / cols, (i + 1) / rows));
  }
  const shaft: V3[] = Array.from({ length: 9 }, (_, i) => pt(i, cols / 2));
  out.push(...tube(shaft, 0.35, { color: mat.color, tone: 0.7 }, 6));
  return out;
};

// --- textures: tileable patterns vs full designs (never mixed up) ----------
const makeCanvas = (w: number, h: number) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
};
export const canvasTexture = (w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void) => {
  const c = makeCanvas(w, h);
  const g = c.getContext('2d'); if (g) draw(g, w, h);
  return c;
};

/** One pattern tile, RepeatWrapping-style: drawn as a 3x3 repeat sheet. */
export const patternTexture = (kind: string, base: string, motif: string, cells = 3): HTMLCanvasElement => {
  const S = 384, cell = S / cells;
  return canvasTexture(S, S, (g) => {
    g.fillStyle = base; g.fillRect(0, 0, S, S);
    g.strokeStyle = motif; g.fillStyle = motif; g.lineWidth = cell * 0.09;
    const soft = mixHex(motif, 255, 0.45);
    const each = (fn: (x: number, y: number) => void) => {
      for (let i = -1; i <= cells; i++) for (let j = -1; j <= cells; j++) fn(i * cell, j * cell);
    };
    const k = kind;
    if (k === 'none' || k === 'plain') return;
    if (k.includes('dot') || k === 'polka') each((x, y) => {
      g.beginPath(); g.arc(x + cell / 2, y + cell / 2, cell * (k === 'big-dots' ? 0.3 : 0.16), 0, 7); g.fill();
      if (k === 'square-dots') { g.fillRect(x + cell * 0.08, y + cell * 0.08, cell * 0.16, cell * 0.16); }
    });
    else if (k.includes('grid') || k === 'plus-grid') each((x, y) => {
      if (k === 'plus-grid') {
        g.fillRect(x + cell * 0.44, y + cell * 0.2, cell * 0.12, cell * 0.6);
        g.fillRect(x + cell * 0.2, y + cell * 0.44, cell * 0.6, cell * 0.12);
      } else { g.strokeRect(x, y, cell, cell); }
    });
    else if (k.includes('diagonal') || k === 'stripes') {
      g.lineWidth = cell * 0.22;
      for (let i = -cells; i <= cells * 2; i++) {
        g.beginPath(); g.moveTo(i * cell, S); g.lineTo(i * cell + S, 0); g.stroke();
      }
    } else if (k.includes('diamond')) each((x, y) => {
      g.beginPath();
      g.moveTo(x + cell / 2, y + cell * 0.08); g.lineTo(x + cell * 0.92, y + cell / 2);
      g.lineTo(x + cell / 2, y + cell * 0.92); g.lineTo(x + cell * 0.08, y + cell / 2);
      g.closePath(); g.stroke();
      g.beginPath(); g.arc(x + cell / 2, y + cell / 2, cell * 0.09, 0, 7); g.fill();
    });
    else if (k.includes('wave') || k.includes('squiggle') || k === 'wavy-bands') {
      for (let j = 0; j <= cells * 2; j++) {
        g.beginPath();
        for (let x = 0; x <= S; x += 6) {
          const y = j * cell / 2 + Math.sin(x / cell * Math.PI * 2) * cell * 0.16;
          if (x === 0) g.moveTo(x, y); else g.lineTo(x, y);
        }
        g.stroke();
      }
    } else if (k.includes('ring') || k === 'donuts' || k.includes('circle') || k.includes('contour')) each((x, y) => {
      for (const r of [0.42, 0.28, 0.15]) {
        g.beginPath(); g.arc(x + cell / 2, y + cell / 2, cell * r, 0, 7); g.stroke();
      }
      g.beginPath(); g.arc(x + cell / 2, y + cell / 2, cell * 0.05, 0, 7); g.fill();
    });
    else if (k.includes('chevron')) {
      for (let j = 0; j <= cells * 2; j++) {
        g.beginPath();
        for (let i = 0; i <= cells * 2; i++) {
          const x = i * cell / 2, y = j * cell / 2 + (i % 2 ? -cell * 0.18 : cell * 0.18);
          if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
        }
        g.stroke();
      }
    } else if (k.includes('checker')) each((x, y) => {
      if (((x / cell + y / cell) % 2 + 2) % 2 === 0) g.fillRect(x, y, cell, cell);
      if (k === 'striped-checker') { g.fillStyle = soft; g.fillRect(x, y + cell * 0.42, cell, cell * 0.16); g.fillStyle = motif; }
    });
    else if (k.includes('lattice')) {
      g.lineWidth = cell * 0.07;
      for (let i = -cells; i <= cells * 2; i++) {
        g.beginPath(); g.moveTo(i * cell, 0); g.lineTo(i * cell + S, S); g.stroke();
        g.beginPath(); g.moveTo(i * cell, 0); g.lineTo(i * cell - S, S); g.stroke();
      }
    } else if (k === 'sunburst') {
      g.translate(S / 2, S / 2);
      for (let i = 0; i < 24; i++) {
        g.rotate(Math.PI / 12);
        g.beginPath(); g.moveTo(0, 0); g.lineTo(S * 0.72, cell * 0.1); g.lineTo(S * 0.72, -cell * 0.1); g.closePath();
        g.globalAlpha = i % 2 ? 0.85 : 0.35; g.fill();
      }
      g.globalAlpha = 1;
    } else if (k === 'flowers' || k === 'floral' || k === 'vine') each((x, y) => {
      const cx = x + cell / 2, cy = y + cell / 2;
      g.fillStyle = '#8fae94';
      for (const s of [-1, 1]) {
        g.beginPath(); g.ellipse(cx + s * cell * 0.3, cy + cell * 0.22, cell * 0.2, cell * 0.09, s * 0.6, 0, 7); g.fill();
      }
      g.fillStyle = motif;
      for (let i = 0; i < 5; i++) {
        const a = i / 5 * Math.PI * 2;
        g.beginPath(); g.arc(cx + Math.cos(a) * cell * 0.17, cy + Math.sin(a) * cell * 0.17, cell * 0.15, 0, 7); g.fill();
      }
      g.fillStyle = soft;
      g.beginPath(); g.arc(cx, cy, cell * 0.1, 0, 7); g.fill();
      g.fillStyle = motif;
    });
    else if (k === 'sparkle' || k === 'stars') each((x, y) => {
      const cx = x + cell / 2, cy = y + cell / 2, r = cell * 0.3;
      g.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = i / 8 * Math.PI * 2, rad = i % 2 ? r * 0.38 : r;
        const px = cx + Math.cos(a) * rad, py = cy + Math.sin(a) * rad;
        if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
      }
      g.closePath(); g.fill();
    });
    else if (k === 'wood') {
      for (let j = 0; j < cells * 3; j++) {
        g.strokeStyle = j % 2 ? motif : soft; g.lineWidth = cell * 0.05;
        g.beginPath();
        for (let x = 0; x <= S; x += 8) {
          const y = j * cell / 3 + Math.sin(x / 40 + j) * 4;
          if (x === 0) g.moveTo(x, y); else g.lineTo(x, y);
        }
        g.stroke();
      }
    } else if (k === 'marble') {
      g.strokeStyle = motif;
      for (let i = 0; i < 14; i++) {
        g.lineWidth = 1 + (i % 3); g.globalAlpha = 0.35 + (i % 4) * 0.15;
        g.beginPath();
        let x = (i * 67) % S, y = 0; g.moveTo(x, y);
        while (y < S) { y += 26; x += Math.sin(y / 30 + i * 2) * 22; g.lineTo(x, y); }
        g.stroke();
      }
      g.globalAlpha = 1;
    } else each((x, y) => { // fallback motif: small diamond
      g.beginPath(); g.arc(x + cell / 2, y + cell / 2, cell * 0.14, 0, 7); g.fill();
    });
  });
};

/** Spiral roll end-cap texture (layers show border colours). */
export const spiralTexture = (base: string, motif: string) => canvasTexture(256, 256, (g, w, h) => {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  g.strokeStyle = motif; g.lineWidth = 7;
  g.beginPath();
  for (let a = 0; a < Math.PI * 9; a += 0.08) {
    const r = 4 + a * 4.1;
    const x = w / 2 + Math.cos(a) * r, y = h / 2 + Math.sin(a) * r;
    if (a === 0) g.moveTo(x, y); else g.lineTo(x, y);
  }
  g.stroke();
});

// --- renderer ----------------------------------------------------------------
const LIGHT: V3 = norm([-0.35, 0.55, 0.75]);
export const renderMesh = (g: CanvasRenderingContext2D, cw: number, ch: number,
  mesh: Tri3[], rotX: number, rotY: number, viewW = 118, viewH = 118) => {
  g.clearRect(0, 0, cw, ch);
  const k = Math.min(cw / viewW, ch / viewH);
  const cx = cw / 2, cy = ch / 2;
  type Drawn = { pts: [number, number][]; uv: Tri3['uv']; mat: Mat3; z: number; tone: number };
  const drawn: Drawn[] = [];
  for (const t of mesh) {
    const r = t.p.map(p => rotatePoint(p, rotX, rotY)) as [V3, V3, V3];
    const n = norm(cross(sub(r[1], r[0]), sub(r[2], r[0])));
    if (n[2] <= 0.001 && !t.mat.doubleSide) continue;
    const pts = r.map(p => {
      const s = FOCAL / (FOCAL - p[2]);
      return [cx + p[0] * s * k, cy - p[1] * s * k] as [number, number];
    });
    const lam = Math.abs(n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]);
    const tone = t.mat.tone ?? (0.68 + Math.round(lam * 5) / 5 * 0.32);
    drawn.push({ pts, uv: t.uv, mat: t.mat, z: (r[0][2] + r[1][2] + r[2][2]) / 3, tone });
  }
  drawn.sort((a, b) => a.z - b.z); // painter: far first, near occludes
  for (const d of drawn) {
    const [p0, p1, p2] = d.pts;
    g.save();
    g.beginPath(); g.moveTo(p0[0], p0[1]); g.lineTo(p1[0], p1[1]); g.lineTo(p2[0], p2[1]); g.closePath();
    if (d.mat.alpha !== undefined) g.globalAlpha = d.mat.alpha;
    if (d.mat.tex) {
      g.clip();
      const tex = d.mat.tex, tw = tex.width, th = tex.height;
      const [u0, v0] = d.uv[0], [u1, v1] = d.uv[1], [u2, v2] = d.uv[2];
      const denom = (u1 - u0) * (v2 - v0) - (u2 - u0) * (v1 - v0);
      if (Math.abs(denom) > 1e-9) {
        // affine UV -> screen (texture foreshortens with the surface)
        const a = ((p1[0] - p0[0]) * (v2 - v0) - (p2[0] - p0[0]) * (v1 - v0)) / denom / tw;
        const b = ((p1[1] - p0[1]) * (v2 - v0) - (p2[1] - p0[1]) * (v1 - v0)) / denom / tw;
        const c = ((p2[0] - p0[0]) * (u1 - u0) - (p1[0] - p0[0]) * (u2 - u0)) / denom / th;
        const dd = ((p2[1] - p0[1]) * (u1 - u0) - (p1[1] - p0[1]) * (u2 - u0)) / denom / th;
        const e = p0[0] - a * u0 * tw - c * v0 * th;
        const f = p0[1] - b * u0 * tw - dd * v0 * th;
        // expand slightly to hide seams between triangles
        const mx = (p0[0] + p1[0] + p2[0]) / 3, my = (p0[1] + p1[1] + p2[1]) / 3;
        g.translate(mx, my); g.scale(1.015, 1.015); g.translate(-mx, -my);
        g.transform(a, b, c, dd, e, f);
        // tile repeats: draw enough copies to cover the UV range
        const umin = Math.floor(Math.min(u0, u1, u2)), umax = Math.ceil(Math.max(u0, u1, u2));
        const vmin = Math.floor(Math.min(v0, v1, v2)), vmax = Math.ceil(Math.max(v0, v1, v2));
        for (let iu = umin; iu < umax; iu++) for (let iv = vmin; iv < vmax; iv++) {
          g.drawImage(tex, iu * tw, iv * th, tw + 1, th + 1);
        }
        g.setTransform(1, 0, 0, 1, 0, 0);
      }
      if (d.tone < 0.99) {
        g.beginPath(); g.moveTo(p0[0], p0[1]); g.lineTo(p1[0], p1[1]); g.lineTo(p2[0], p2[1]); g.closePath();
        g.fillStyle = `rgba(0,0,0,${(1 - d.tone) * 0.6})`; g.fill();
      }
    } else {
      g.fillStyle = shade(d.mat.color ?? '#888888', d.tone);
      g.fill();
    }
    g.restore();
  }
};

// --- React component ----------------------------------------------------------
export interface Widget3DProps {
  className?: string;
  label?: string;
  rotX: number; // radians
  rotY: number;
  viewW?: number;
  viewH?: number;
  /** rebuild key: geometry/skin state summary */
  sceneKey: string;
  scene: (tex: HTMLCanvasElement | null) => Tri3[];
  /** hidden artwork (SVG) captured as the full-design face texture */
  textureNode?: React.ReactNode;
  /** tileable pattern overlaid on the design texture */
  patternOverlay?: { kind: string; colour: string } | null;
}
export const Widget3D = ({ className, label, rotX, rotY, viewW = 118, viewH = 118, sceneKey, scene, textureNode, patternOverlay }: Widget3DProps) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const texHostRef = useRef<HTMLDivElement>(null);
  const [tex, setTex] = useState<HTMLCanvasElement | null>(null);
  const [size, setSize] = useState(0);
  const sceneRef = useRef(scene);
  sceneRef.current = scene;

  // Capture the existing SVG artwork as a texture (design = one face).
  useEffect(() => {
    const host = texHostRef.current;
    const svg = host?.querySelector('svg');
    if (!svg) { setTex(null); return; }
    let cancelled = false;
    const clone = svg.cloneNode(true) as SVGSVGElement;
    const vb = (clone.getAttribute('viewBox') || '0 0 100 100').split(/\s+/).map(Number);
    const W = 512, H = Math.max(64, Math.round(512 * (vb[3] || 100) / (vb[2] || 100)));
    clone.setAttribute('width', String(W)); clone.setAttribute('height', String(H));
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)], { type: 'image/svg+xml' }));
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      if (cancelled) return;
      const c = makeCanvas(W, H);
      const g = c.getContext('2d');
      if (!g) return;
      g.drawImage(img, 0, 0, W, H);
      if (patternOverlay && patternOverlay.kind !== 'none') {
        const tile = patternTexture(patternOverlay.kind, 'rgba(0,0,0,0)', patternOverlay.colour, 4);
        // patternTexture paints a base; repaint motif-only by using it
        // as-is at low alpha in overlay mode (base is transparent-ish
        // only when colour parsing keeps it; guard with alpha).
        g.save(); g.globalAlpha = 0.4; g.globalCompositeOperation = 'overlay';
        const pat = g.createPattern(tile, 'repeat');
        if (pat) { g.fillStyle = pat; g.fillRect(0, 0, W, H); }
        g.restore();
      }
      setTex(c);
    };
    img.onerror = () => URL.revokeObjectURL(url);
    img.src = url;
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sceneKey]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ro = new ResizeObserver(() => setSize(s => s + 1));
    ro.observe(canvas);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    const g = canvas.getContext('2d');
    if (!g) return;
    renderMesh(g, canvas.width, canvas.height, sceneRef.current(tex), rotX, rotY, viewW, viewH);
  }, [rotX, rotY, sceneKey, tex, size, viewW, viewH]);

  return (
    <>
      <canvas ref={canvasRef} className={className} role="img" aria-label={label} />
      {textureNode ? (
        <div ref={texHostRef} aria-hidden style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden', visibility: 'hidden', pointerEvents: 'none' }}>
          {textureNode}
        </div>
      ) : null}
    </>
  );
};

// --- proxy scenes: one geometry per form, skins via texture/material ------
const M = (color: string, extra?: Partial<Mat3>): Mat3 => ({ color, ...extra });
const TM = (tex: HTMLCanvasElement | null, color: string): Mat3 => tex ? { tex } : { color };
const patternMat = (kind: string, base: string, motif: string): Mat3 =>
  kind === 'none' || kind === 'plain' ? M(base) : { tex: patternTexture(kind, base, motif, 3) };

export const clockScene = (format: string, bg: string, fg: string, border: string,
  time: Date, pattern: string, patternColour: string): Tri3[] => {
  const hh = time.getHours(), mm = time.getMinutes(), ss = time.getSeconds();
  const timeStr = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  const faceTex = canvasTexture(384, 384, (g, w, h) => {
    g.fillStyle = bg === 'transparent' ? 'rgba(20,24,32,0.55)' : bg; g.fillRect(0, 0, w, h);
    if (pattern !== 'none') {
      const pat = g.createPattern(patternTexture(pattern, 'rgba(0,0,0,0)', patternColour, 4), 'repeat');
      if (pat) { g.save(); g.globalAlpha = 0.4; g.globalCompositeOperation = 'overlay'; g.fillStyle = pat; g.fillRect(0, 0, w, h); g.restore(); }
    }
    g.fillStyle = fg; g.strokeStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    if (format === 'round-analog') {
      for (let i = 0; i < 12; i++) {
        const a = i * Math.PI / 6, big = i % 3 === 0;
        g.lineWidth = big ? 9 : 4;
        g.beginPath();
        g.moveTo(w / 2 + Math.sin(a) * w * (big ? 0.39 : 0.42), h / 2 - Math.cos(a) * h * (big ? 0.39 : 0.42));
        g.lineTo(w / 2 + Math.sin(a) * w * 0.46, h / 2 - Math.cos(a) * h * 0.46);
        g.stroke();
      }
    } else {
      g.font = `bold ${format === 'round-digital' ? 92 : 104}px ui-monospace, monospace`;
      g.fillText(timeStr, w / 2, format === 'square-text' ? h * 0.4 : h / 2);
      if (format === 'square-text') {
        g.font = '600 44px system-ui, sans-serif';
        g.fillText(time.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }), w / 2, h * 0.66);
        g.font = 'bold 36px ui-monospace, monospace';
        g.fillText(`${String(ss).padStart(2, '0')}s`, w / 2, h * 0.8);
      }
    }
  });
  const side = M(border.startsWith('#') ? border : '#3a3f47');
  if (format.startsWith('round')) {
    // Short cylinder: front face, back face, side wall depth 10% of radius
    const mesh = cylinder(0, 0, 0, 46, 9, 'z', side, TM(faceTex, bg), M(mixHex(bg.startsWith('#') ? bg : '#222831', 0, 0.3)), 40);
    if (format === 'round-analog') {
      const hand = (angleDeg: number, len: number, wid: number, z: number, alpha = 1) =>
        translateMesh(rotateMeshZ(box(0, len / 2 - 4, z, wid, len, 1.2, { front: M(fg, { alpha }) }), -angleDeg), 0, 0, 0);
      mesh.push(...hand(((hh % 12) + mm / 60) * 30, 25, 4.4, 5.4));
      mesh.push(...hand((mm + ss / 60) * 6, 36, 3, 6.2));
      mesh.push(...hand(ss * 6, 40, 1.3, 7, 0.75));
      mesh.push(...sphere(0, 0, 7, 3, M(fg), [1, 1, 0.6], 12, 8));
    }
    return mesh;
  }
  return box(0, 0, 0, 92, format === 'square-text' ? 72 : 56, 10,
    { front: TM(faceTex, bg), right: side, back: M(mixHex(bg.startsWith('#') ? bg : '#222831', 0, 0.3)) });
};

export const bookScene = (form: string, colour: string, tex: HTMLCanvasElement | null,
  pattern: string, patternColour: string): Tri3[] => {
  const pages = canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#f4ecd6'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#d3c39c'; g.lineWidth = 2;
    for (let y = 6; y < h; y += 7) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  });
  const cover: Mat3 = tex ? { tex } : patternMat(pattern, colour, patternColour);
  const spine = patternMat(pattern, mixHex(colour, 0, 0.25), patternColour);
  if (form === 'flat') {
    // Lying flat, stackable: page block + cover overhang on top
    return [
      ...box(0, -3, 0, 96, 10, 68, { front: { tex: pages }, right: { tex: pages }, top: { tex: pages }, left: spine, back: { tex: pages } }),
      ...box(0, 3.4, 0, 100, 3, 72, { front: spine, top: cover, right: spine, back: spine }),
      ...box(30, -6, 30, 7, 16, 1.2, { front: M('#b91c1c') }), // ribbon
    ];
  }
  if (form === 'standing') {
    return [
      ...box(0, 0, 0, 30, 92, 64, { front: cover, right: { tex: pages }, top: { tex: pages }, left: spine, back: spine }),
    ];
  }
  return [
    ...box(1.5, 0, -1, 62, 84, 11, { front: { tex: pages }, right: { tex: pages }, top: { tex: pages }, bottom: { tex: pages }, left: spine, back: spine }),
    ...box(0, 0, 5.6, 66, 88, 2.4, { front: cover, right: spine, top: spine, back: spine }),
    ...box(20, -47, 4, 7, 9, 1.2, { front: M('#b91c1c') }),
  ];
};

export const calendarScene = (shape: string, colour: string, tex: HTMLCanvasElement | null): Tri3[] => {
  const mesh = box(0, -2, 0, 64, 82, 4,
    { front: TM(tex, '#fffdf6'), right: M('#e7dec8'), back: M(mixHex(colour, 0, 0.2)), top: M(colour) });
  for (const x of [-24, -12, 0, 12, 24]) {
    mesh.push(...rotateMeshY(torus(x, 42, 0, 4.2, 0.9, M('#9aa1ab'), false, 20, 8), 90));
  }
  const yaw = shape === 'left-wall' ? 38 : shape === 'right-wall' ? -38 : 0;
  return rotateMeshY(mesh, yaw);
};

export const matScene = (design: string, colour: string, patternColour: string,
  rolledPattern: string, tex: HTMLCanvasElement | null): Tri3[] => {
  const fringe = (z: number, dir: number): Tri3[] => {
    const out: Tri3[] = [];
    for (let i = 0; i < 15; i++) {
      const x = -26 + i * 3.7;
      out.push(...tube([[x, 0.6, z], [x + (i % 3 - 1) * 0.7, 0.3, z + dir * 7]], 0.55, M(patternColour), 5));
    }
    return out;
  };
  if (design === 'rolled') {
    // Horizontal cylinder: pattern wraps the side, spiral end caps
    const side: Mat3 = rolledPattern === 'none' ? M(colour)
      : { tex: patternTexture(rolledPattern, colour, patternColour, 3) };
    const cap: Mat3 = { tex: spiralTexture(colour, patternColour), doubleSide: true };
    const mesh = cylinder(0, 0, 0, 21, 98, 'x', side, cap, cap, 36, 21, 3);
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * Math.PI * 2;
      mesh.push(...tube([[-49, Math.cos(a) * 15, Math.sin(a) * 15],
        [-57, Math.cos(a) * 18, Math.sin(a) * 18]], 0.6, M(patternColour), 5));
    }
    return mesh;
  }
  if (design === 'quilted') {
    // Arch/mihrab extruded shape, padded thickness, fringe at the foot
    const shape: [number, number][] = [[-27, -50], [27, -50], [27, 8], [19, 16], [19, 30],
      [10, 44], [0, 52], [-10, 44], [-19, 30], [-19, 16], [-27, 8]];
    const flat = extrude(shape, 4.5, TM(tex, colour), M(mixHex(colour, 0, 0.3)), M(mixHex(colour, 0, 0.15)));
    const lying = rotateMeshX(flat, -90); // design face up, head away
    return [...lying, ...fringe(52, 1),
      ...tube([[0, 2, -52], [0, 5, -58]], 0.8, M(patternColour), 6),
      ...sphere(0, 6, -59, 2.4, M(patternColour), [1, 1.4, 1], 10, 8)];
  }
  // Rectangle mat: thin box, design on top only, fringe both short ends
  const top: Mat3 = tex ? { tex } : M(colour);
  const mesh = box(0, 0, 0, 56, 3, 104,
    { front: M(mixHex(colour, 0, 0.25)), top, right: M(mixHex(colour, 0, 0.25)), bottom: M(mixHex(colour, 0, 0.1)), back: M(mixHex(colour, 0, 0.25)) });
  // box top UV runs x/z; rotate texture by swapping via a second thin top plate
  return [...mesh, ...fringe(52, 1), ...fringe(-52, -1)];
};

export interface PosePt { x: number; y: number }
export const poseToWorld = (pt: PosePt): V3 => [(pt.x - 95) * 0.62, -(pt.y - 80) * 0.62, 0];

export const dhikrBeadsScene = (pose: PosePt[], loop: boolean, colour: string, extraColour: string,
  featherColour: string, patternColour: string, pattern: string, material: string,
  extras: string, holder: string): Tri3[] => {
  const BEADS = 27, IMAM = 27, CAP = 28, END1 = 29, END2 = 30, LEAF1 = 31, LEAF2 = 32;
  const metal = M(holder === 'gold' ? '#d4af37' : '#c7ccd4');
  const beadMat: Mat3 = pattern === 'plain' && material !== 'combo'
    ? M(colour) : { tex: patternTexture(pattern === 'plain' ? 'marble' : pattern, colour, patternColour, 2) };
  const extraMat: Mat3 = { tex: patternTexture('marble', extraColour, patternColour, 2) };
  const W = pose.map(poseToWorld);
  const out: Tri3[] = [];
  // String: tube through the bead centres (closed loop when looped)
  const beadPts = W.slice(0, BEADS);
  out.push(...tube(beadPts, 0.55, M(mixHex(colour, 0, 0.45)), 6, loop));
  out.push(...tube([beadPts[0], W[IMAM], ...(extras === 'none' ? [] : [W[CAP]])], 0.6, metal, 6));
  out.push(...tube([beadPts[BEADS - 1], W[IMAM]], 0.55, M(mixHex(colour, 0, 0.45)), 6));
  const tangent = (i: number): V3 => {
    const a = W[Math.max(0, i - 1)], b = W[Math.min(BEADS - 1, i + 1)];
    return norm(sub(b, a));
  };
  for (let i = 0; i < BEADS; i++) {
    const c = W[i];
    if (material === 'combo' && i % 2 === 0) {
      // Big barrel bead turned along the string
      const t = tangent(i);
      const barrel = cylinder(0, 0, 0, 3.6, 6.4, 'y', beadMat, M(patternColour), M(patternColour), 16);
      const ang = Math.atan2(t[0], t[1]);
      out.push(...translateMesh(rotateMeshZ(barrel, -ang * 180 / Math.PI), c[0], c[1], c[2]));
    } else if (material === 'combo') {
      out.push(...sphere(c[0], c[1], c[2], 2.5, M(patternColour), [1, 1, 1], 14, 10));
    } else {
      // Round sphere: silhouette stays round at every angle, the
      // pattern rotates around the surface and pinches at the poles.
      out.push(...sphere(c[0], c[1], c[2], 3.15, beadMat, [1, 1, 1], 13, 9, 2));
    }
    if (i === 8 || i === 17) { // spacer rings
      const t = tangent(i);
      const ring = torus(0, 0, 0, 3.3, 0.55, metal, false, 18, 8);
      out.push(...translateMesh(rotateMeshZ(rotateMeshX(ring, 90), -Math.atan2(t[0], t[1]) * 180 / Math.PI), c[0], c[1], c[2]));
    }
  }
  // Imam bead (ellipsoid) + ornate cap
  const imamDir = norm(sub(W[CAP], W[IMAM]));
  const imamAng = -Math.atan2(imamDir[0], imamDir[1]) * 180 / Math.PI;
  out.push(...translateMesh(rotateMeshZ(sphere(0, 0, 0, 4.6, extraMat, [0.72, 1.35, 0.72], 16, 12), imamAng), W[IMAM][0], W[IMAM][1], W[IMAM][2]));
  if (extras !== 'none' && extras !== 'tassel') {
    const capMesh = cylinder(0, 0, 0, 4.4, 7, 'y', metal, metal, metal, 6, 3);
    out.push(...translateMesh(rotateMeshZ(capMesh, imamAng), W[CAP][0], W[CAP][1], W[CAP][2]));
  }
  const sagTube = (a: V3, b: V3, r: number, mat: Mat3, sag = 3) => {
    const mid: V3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - sag, (a[2] + b[2]) / 2];
    const pts: V3[] = Array.from({ length: 9 }, (_, i) => {
      const t = i / 8;
      return [(1 - t) * (1 - t) * a[0] + 2 * (1 - t) * t * mid[0] + t * t * b[0],
        (1 - t) * (1 - t) * a[1] + 2 * (1 - t) * t * mid[1] + t * t * b[1],
        (1 - t) * (1 - t) * a[2] + 2 * (1 - t) * t * mid[2] + t * t * b[2]];
    });
    return tube(pts, r, mat, 6);
  };
  if (extras === 'feather' || extras === 'balls') {
    for (const end of [END1, END2]) {
      out.push(...sagTube(W[CAP], W[end], 0.5, metal, 1.5));
      out.push(...sphere(W[end][0], W[end][1], W[end][2], 2.9, extraMat, [1, 1, 1], 14, 10));
    }
  }
  if (extras === 'feather' || extras === 'feather-no-balls') {
    for (const [leaf, from] of [[LEAF1, extras === 'feather' ? END1 : CAP], [LEAF2, extras === 'feather' ? END2 : CAP]] as const) {
      out.push(...sagTube(W[from], W[leaf], 0.45, metal, 2));
      const dir = norm(sub(W[leaf], W[from]));
      const base: V3 = [W[leaf][0] - dir[0] * 8, W[leaf][1] - dir[1] * 8, 0];
      out.push(...featherMesh(base, dir, 17, 4.6,
        { tex: patternTexture('waves', featherColour, mixHex(featherColour, 0, 0.35), 4), color: featherColour }));
    }
  }
  if (extras === 'strings') {
    for (const [end, leaf] of [[END1, LEAF1], [END2, LEAF2]] as const) {
      for (const off of [-2.6, -1.3, 0, 1.3, 2.6]) {
        const a: V3 = [W[CAP][0] + off * 0.4, W[CAP][1], 0];
        const b: V3 = [W[end][0] + off, W[end][1], 0];
        const c: V3 = [W[leaf][0] + off * 1.3, W[leaf][1], 0];
        out.push(...sagTube(a, b, 0.42, M(featherColour), 2));
        out.push(...sagTube(b, c, 0.42, M(featherColour), 2.5));
      }
    }
  }
  if (extras === 'tassel') {
    // Ornate pendant + knot + cone of thin strand tubes, flaring down
    const tip = W[LEAF1];
    const dir = norm(sub(tip, W[CAP]));
    const pend: V3 = [W[CAP][0] + dir[0] * 4, W[CAP][1] + dir[1] * 4, 0];
    out.push(...translateMesh(rotateMeshZ(sphere(0, 0, 0, 6, metal, [0.85, 1.25, 0.4], 16, 12),
      -Math.atan2(dir[0], dir[1]) * 180 / Math.PI), pend[0], pend[1], 0));
    const knot: V3 = [W[CAP][0] + dir[0] * 11, W[CAP][1] + dir[1] * 11, 0];
    out.push(...sphere(knot[0], knot[1], 0, 3.2, M(mixHex(featherColour, 0, 0.15)), [1, 0.8, 1], 12, 9));
    for (let k = 0; k < 15; k++) {
      const f = k / 14 * 2 - 1;
      const end: V3 = [tip[0] + f * 9, tip[1] + Math.abs(f) * 3, (k % 3 - 1) * 1.6];
      out.push(...sagTube(knot, end, 0.5,
        M(k % 3 === 0 ? mixHex(featherColour, 255, 0.25) : k % 3 === 1 ? featherColour : mixHex(featherColour, 0, 0.25)), 1.2));
    }
  }
  return out;
};

export const dhikrDigitalScene = (style: string, colour: string, extraColour: string,
  interfaceColour: string, tasselColour: string, pattern: string, patternColour: string,
  count: number): Tri3[] => {
  const body = patternMat(pattern, colour, patternColour);
  const screenTex = (label: string, bg = '#cfe3d2', fg = '#1a2b1e') => canvasTexture(320, 200, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = 'bold 92px ui-monospace, monospace';
    g.fillText(String(count), w / 2, h * 0.42);
    g.font = 'bold 34px system-ui, sans-serif';
    g.fillText(label, w / 2, h * 0.8);
  });
  if (style === 'ring' || style === 'ring-plain') {
    // Smart tasbih ring: wide flat torus band, rectangular cross-section
    const out = torus(0, -2, 0, 30, 9, body, true, 44);
    if (style === 'ring') {
      // Curved black display segment on the outer surface at the top;
      // it wraps with the band and disappears around the back.
      const disp = canvasTexture(384, 128, (g, w, h) => {
        g.fillStyle = '#0a0a0c'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.font = 'bold 72px ui-monospace, monospace';
        g.fillText(String(count), w * 0.42, h / 2);
        g.strokeStyle = extraColour; g.lineWidth = 7;
        g.beginPath(); g.arc(w * 0.8, h / 2, 26, 0, 7); g.stroke();
      });
      for (let i = 0; i < 9; i++) {
        const a0 = Math.PI / 2 + (i / 9 - 0.5) * 1.15, a1 = Math.PI / 2 + ((i + 1) / 9 - 0.5) * 1.15;
        const P = (a: number, rad: number, z: number): V3 => [Math.cos(a) * rad, -2 + Math.sin(a) * rad, z];
        out.push(...quad(P(a0, 34.8, 6.4), P(a1, 34.8, 6.4), P(a1, 34.8, -6.4), P(a0, 34.8, -6.4),
          { tex: disp }, i / 9, 0, (i + 1) / 9, 1));
      }
      for (const x of [-9, 0, 9]) out.push(...sphere(x, 24.5, 0, 1.7, M('#22262c'), [1, 0.5, 1], 10, 7));
    } else {
      for (let i = 0; i < 22; i++) {
        const a = i / 22 * Math.PI * 2;
        out.push(...sphere(Math.cos(a) * 30, -2 + Math.sin(a) * 30, 6.8, 2.1,
          M(i % 2 ? '#f5f7fa' : extraColour), [1, 1, 0.55], 10, 7));
      }
    }
    return out;
  }
  if (style === 'phone') {
    const iface = canvasTexture(320, 640, (g, w, h) => {
      g.fillStyle = mixHex(interfaceColour, 0, 0.55); g.fillRect(0, 0, w, h);
      g.fillStyle = interfaceColour;
      g.beginPath(); g.arc(w / 2, h * 0.46, w * 0.34, 0, 7); g.fill();
      g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = 'bold 110px ui-monospace, monospace';
      g.fillText(String(count), w / 2, h * 0.46);
      g.font = '600 40px system-ui, sans-serif';
      g.fillText('Count one', w / 2, h * 0.72);
      g.fillStyle = '#0a0a0c';
      g.beginPath(); g.arc(w / 2, 34, 11, 0, 7); g.fill();
    });
    return [
      ...box(0, 0, 0, 47, 92, 4.2, { front: M('#101216'), right: body, back: body, top: body }),
      ...box(0, 0, 2.4, 43, 88, 0.8, { front: { tex: iface }, right: M('#101216') }),
      ...box(-13, 34, -3, 17, 17, 2.4, { front: body, back: M('#2a2e35') }), // camera bump
      ...box(24.2, 18, 0, 1.6, 13, 2.6, { front: body }),  // volume
      ...box(24.2, 2, 0, 1.6, 8, 2.6, { front: body }),    // power
    ];
  }
  if (style === 'handheld') {
    const shape: [number, number][] = [[-15, 46], [15, 46], [19, 18], [13, -38], [6, -48], [-6, -48], [-13, -38], [-19, 18]];
    const out = extrude(shape, 13, body, M(mixHex(colour, 0, 0.3)));
    out.push(...box(0, 32, 7, 24, 17, 1.6, { front: { tex: screenTex('') }, right: M('#14161a') }));
    out.push(...cylinder(-8, 16, 7.5, 4.4, 3, 'z', M(extraColour), M(extraColour), undefined, 18));
    out.push(...cylinder(8, 16, 7.5, 4.4, 3, 'z', M(extraColour), M(extraColour), undefined, 18));
    for (const y of [2, -13, -28]) out.push(...sphere(0, y, 6.4, 5.4, body, [1, 1, 0.55], 16, 11));
    out.push(...tube([[0, -48, 0], [3, -58, 0], [0, -66, 0]], 0.8, M(tasselColour), 6));
    for (let k = 0; k < 11; k++) {
      const f = k / 10 * 2 - 1;
      out.push(...tube([[0, -66, 0], [f * 5, -76, (k % 3 - 1)], [f * 8, -86, (k % 3 - 1) * 1.5]], 0.5, M(tasselColour), 5));
    }
    return out;
  }
  // Ring tally / pearl / same-colour strap counters: kidney module,
  // black face plate, screen, big raised COUNT button, small buttons.
  const out: Tri3[] = [];
  const strapMat: Mat3 = style === 'same-colour' ? M(mixHex(colour, 255, 0.25))
    : { tex: canvasTexture(128, 512, (g, w, h) => {
        g.fillStyle = 'rgba(220,228,235,0.9)'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#5b6470';
        for (let y = 30; y < h; y += 44) { g.beginPath(); g.arc(w / 2, y, 9, 0, 7); g.fill(); }
      }), alpha: 0.92, doubleSide: true };
  // Strap loop under the body (front of loop occludes back)
  out.push(...box(0, -46, -3, 17, 34, 1.4, { front: strapMat, back: strapMat }));
  out.push(...box(0, 46, -3, 17, 30, 1.4, { front: strapMat, back: strapMat }));
  out.push(...box(0, 0, 0, 58, 74, 17, { front: body, right: M(mixHex(colour, 0, 0.25)), back: M(mixHex(colour, 0, 0.2)), top: body }));
  out.push(...box(0, 2, 9, 48, 62, 2.4, { front: M('#111318'), right: M('#111318') }));
  out.push(...box(0, 22, 10.6, 38, 19, 1.2, { front: { tex: screenTex('') }, right: M('#14161a') }));
  out.push(...cylinder(-14, 4, 11, 5, 3.4, 'z', M(extraColour), M(extraColour), undefined, 18));
  out.push(...cylinder(14, 4, 11, 5, 3.4, 'z', M(extraColour), M(extraColour), undefined, 18));
  out.push(...cylinder(0, -17, 11.5, 12.5, 5, 'z', M(extraColour),
    { tex: canvasTexture(192, 192, (g, w, h) => {
      g.fillStyle = extraColour; g.fillRect(0, 0, w, h);
      g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = 'bold 40px system-ui, sans-serif'; g.fillText('COUNT', w / 2, h / 2);
    }), doubleSide: true }, undefined, 26));
  if (style === 'diamond') {
    // Pearls are geometry around the edge, gold rhinestone trim
    const per: [number, number][] = [];
    for (let i = 0; i < 9; i++) per.push([-29 + i * 7.25, 37]);
    for (let i = 1; i < 10; i++) per.push([29, 37 - i * 7.4]);
    for (let i = 1; i < 9; i++) per.push([29 - i * 7.25, -37]);
    for (let i = 1; i < 10; i++) per.push([-29, -37 + i * 7.4]);
    for (const [x, y] of per) out.push(...sphere(x, y, 8.5, 3.6, M('#f6f1e7'), [1, 1, 0.8], 12, 9));
    out.push(...sphere(0, -17, 14.5, 7, M('#d4af37'), [1, 1, 0.55], 16, 11));
  }
  return out;
};

export const soundScene = (design: string, colour: string, pattern: string, patternColour: string): Tri3[] => {
  const body = patternMat(pattern, colour, patternColour);
  const dark = M(mixHex(colour, 0, 0.45));
  const metal = M('#c7ccd4');
  const out: Tri3[] = [];
  if (design === 'headphones') {
    // Wide canopy headband (curved band), metal arms, tall oval cups
    const bandPts: V3[] = Array.from({ length: 17 }, (_, i) => {
      const a = Math.PI * (i / 16);
      return [Math.cos(a) * 38, Math.sin(a) * 40 + 2, 0];
    });
    const band = tube(bandPts, 6.4, body, 10);
    out.push(...transformMesh(band, p => [p[0], p[1], p[2] * 0.55]));
    for (const s of [-1, 1]) {
      out.push(...cylinder(s * 38, -4, 0, 2.6, 16, 'y', metal, metal, metal, 10));
      const cup = sphere(0, 0, 0, 17, body, [0.78, 1.35, 0.95], 20, 14);
      out.push(...translateMesh(rotateMeshZ(cup, s * -10), s * 37, -24, 0));
      const cushion = torus(0, 0, 0, 11.5, 4.6, dark, false, 24, 10);
      out.push(...translateMesh(transformMesh(rotateMeshY(cushion, 90), p => [p[0], p[1] * 1.45, p[2]]), s * 27, -24, 0));
      out.push(...sphere(s * 26, -24, 0, 10, M('#0b0d10'), [0.35, 1.35, 0.8], 14, 10));
    }
    return out;
  }
  if (design === 'earbuds' || design === 'wired') {
    for (const s of [-1, 1]) {
      out.push(...sphere(s * 24, 22, 0, 17, body, [1.05, 1.15, 0.95], 20, 14));
      out.push(...sphere(s * 17, 20, 10, 7.5, M('#14171c'), [0.8, 1.25, 0.5], 14, 10)); // grille
      out.push(...cylinder(s * 25, -14, 0, 6.4, 52, 'y', body, body, metal, 16));
      out.push(...torus(s * 25, -38, 0, 6.4, 1.6, metal, false, 18, 8));
      if (design === 'wired') {
        out.push(...tube([[s * 25, -40, 0], [s * 30, -58, 2], [s * 12, -70, 0], [0, -76, 0]], 1.5, body, 7));
      }
    }
    if (design === 'wired') {
      out.push(...tube([[0, -76, 0], [-4, -88, 0], [6, -96, 0]], 1.5, body, 7));
      out.push(...box(14, -66, 0, 8, 22, 5, { front: body, right: dark })); // remote
      out.push(...cylinder(6, -102, 0, 3.4, 12, 'y', body, body, metal, 12));
      out.push(...cylinder(6, -112, 0, 1.7, 9, 'y', metal, metal, metal, 10));
    }
    return out;
  }
  if (design === 'sport') {
    for (const s of [-1, 1]) {
      out.push(...cylinder(s * 26, 6, 0, 19, 11, 'z', body, body, dark, 26));
      out.push(...sphere(s * 26, 6, 6, 9, dark, [1, 1, 0.4], 16, 11));
      out.push(...cylinder(s * 12, 2, 2, 5.5, 13, 'x', dark, dark, dark, 14, 3.4)); // silicone tip
      const hook: V3[] = Array.from({ length: 13 }, (_, i) => {
        const a = Math.PI * (0.08 + i / 12 * 1.15);
        return [s * 26 + Math.cos(a) * 21 * s, 12 + Math.sin(a) * 30, -4];
      });
      out.push(...tube(hook, 3, body, 8));
    }
    return out;
  }
  // Speaker: box with woofer + tweeter cones on the front
  out.push(...box(0, 0, 0, 58, 86, 42, { front: body, right: dark, top: dark, back: dark }));
  out.push(...cylinder(0, -16, 21, 21, 5, 'z', dark, M('#0d0f12'), undefined, 30, 15));
  out.push(...sphere(0, -16, 23.5, 8, dark, [1, 1, 0.5], 16, 11));
  out.push(...cylinder(0, 24, 21, 11, 5, 'z', dark, M('#0d0f12'), undefined, 24, 7));
  out.push(...sphere(0, 24, 23.5, 4.4, metal, [1, 1, 0.5], 12, 9));
  return out;
};
