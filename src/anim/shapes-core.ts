/**
 * Turning objects drawn in characters, the donut.c way: sample points over each surface, rotate
 * them, keep the nearest point per cell, and pick a character from a brightness ramp by how much
 * that point faces the light.
 *
 * This file is the engine: the point builder, the shape registry and the rasterizer. The shapes
 * themselves live in the shapes-*.ts category files, and shapes.ts loads them all.
 */
import type { Term } from '../core/term'
import { F } from '../core/term'

// ── Vectors ──────────────────────────────────────────────────────────────────────────────────

export type V3 = [number, number, number]
export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]
export const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const len = (a: V3): number => Math.hypot(a[0], a[1], a[2])
export const norm = (a: V3): V3 => {
  const l = len(a) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
const col = (c: number): V3 => [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255]

/** A surface color: one 0xRRGGBB, or a function of the local point and normal (stripes, inlay, marks). */
export type Paint = number | ((p: V3, n: V3) => number)

/** Points packed as x y z, nx ny nz, r g b. */
export type Points = Float32Array

/** A 2D outline (x right, y up) for `prism`. */
export type Outline = [number, number][]

/** A circle (or regular polygon) as an outline. */
export function circleOutline(r: number, n = 48, cx = 0, cy = 0, phase = 0): Outline {
  const out: Outline = []
  for (let i = 0; i < n; i++) {
    const a = phase + (i / n) * Math.PI * 2
    out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r])
  }
  return out
}

/** A star with `n` points, alternating outer and inner radius; the first point faces up. */
export function starOutline(n: number, outer: number, inner: number, cx = 0, cy = 0): Outline {
  const out: Outline = []
  for (let i = 0; i < n * 2; i++) {
    const a = Math.PI / 2 + (i / (n * 2)) * Math.PI * 2
    const r = i % 2 ? inner : outer
    out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r])
  }
  return out
}

/** An arc of a circle from angle a0 to a1 (radians, counterclockwise), as points. */
export function arcPoints(r: number, a0: number, a1: number, n = 24, cx = 0, cy = 0): Outline {
  const out: Outline = []
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n
    out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r])
  }
  return out
}

function inPoly(x: number, y: number, poly: Outline): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]
    const [xj, yj] = poly[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi || 1e-9) + xi) inside = !inside
  }
  return inside
}

function area(poly: Outline): number {
  let a = 0
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) a += poly[j][0] * poly[i][1] - poly[i][0] * poly[j][1]
  return a / 2
}

/** Rotation about x, then y, then z, as a row-major 3x3. */
function rotation(rx: number, ry: number, rz: number): number[] {
  const [cx, sx, cy, sy, cz, sz] = [Math.cos(rx), Math.sin(rx), Math.cos(ry), Math.sin(ry), Math.cos(rz), Math.sin(rz)]
  // Rz * Ry * Rx
  return [
    cz * cy, cz * sy * sx - sz * cx, cz * sy * cx + sz * sx,
    sz * cy, sz * sy * sx + cz * cx, sz * sy * cx - cz * sx,
    -sy, cy * sx, cy * cx,
  ]
}
const mat3 = (a: number[], b: number[]): number[] => {
  const o = new Array(9).fill(0)
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) for (let k = 0; k < 3; k++) o[r * 3 + c] += a[r * 3 + k] * b[k * 3 + c]
  return o
}
const apply = (m: number[], v: V3): V3 => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]]

/** Two unit vectors at right angles to `d` (and to each other). */
function frame(d: V3): [V3, V3] {
  const helper: V3 = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]
  const e1 = norm(cross(d, helper))
  return [e1, cross(d, e1)]
}

// ── Builder ──────────────────────────────────────────────────────────────────────────────────

/**
 * Samples surfaces into points. Coordinates: x right, y up, z toward the viewer; objects turn
 * around the y axis, so center them on it. Keep shapes within about -1..1 (the view fits them to
 * the box anyway). `step` is the sample spacing; 0.02 suits a shape about 2 units tall.
 */
export class Builder {
  readonly out: number[] = []
  private m = [1, 0, 0, 0, 1, 0, 0, 0, 1]
  private t: V3 = [0, 0, 0]
  private s = 1
  constructor(readonly step = 0.02) {}

  /** The sample spacing in the current local units. */
  get ls(): number {
    return this.step / this.s
  }

  /** Adds one point (local coordinates) with its outward normal. */
  emit(p: V3, n: V3, paint: Paint): void {
    const c = col(typeof paint === 'number' ? paint : paint(p, n))
    const q = apply(this.m, p)
    const nn = apply(this.m, n)
    this.out.push(q[0] * this.s + this.t[0], q[1] * this.s + this.t[1], q[2] * this.s + this.t[2], nn[0], nn[1], nn[2], c[0], c[1], c[2])
  }

  /**
   * Runs `fn` with a moved, turned and scaled frame: points inside land at `offset`, turned by
   * `rot` (radians about x, then y, then z), scaled by `scale`. Frames nest.
   */
  at(offset: V3, rot: V3 | null, fn: (b: this) => void, scale = 1): this {
    const saved = { m: this.m, t: this.t, s: this.s }
    const o = apply(this.m, offset)
    this.t = [this.t[0] + o[0] * this.s, this.t[1] + o[1] * this.s, this.t[2] + o[2] * this.s]
    if (rot) this.m = mat3(this.m, rotation(rot[0], rot[1], rot[2]))
    this.s *= scale
    fn(this)
    this.m = saved.m
    this.t = saved.t
    this.s = saved.s
    return this
  }

  /** A flat quad from `o` along `u` and `v`; its normal is u × v. */
  quad(o: V3, u: V3, v: V3, paint: Paint): this {
    const n = norm(cross(u, v))
    const nu = Math.max(2, Math.ceil(len(u) / this.ls))
    const nv = Math.max(2, Math.ceil(len(v) / this.ls))
    for (let i = 0; i <= nu; i++) {
      for (let j = 0; j <= nv; j++) {
        const a = i / nu
        const b = j / nv
        this.emit([o[0] + u[0] * a + v[0] * b, o[1] + u[1] * a + v[1] * b, o[2] + u[2] * a + v[2] * b], n, paint)
      }
    }
    return this
  }

  /** A flat triangle; its normal is (b - a) × (c - a), so list the corners counterclockwise as seen from outside. */
  tri(a: V3, b: V3, c: V3, paint: Paint): this {
    const u = sub(b, a)
    const v = sub(c, a)
    const n = norm(cross(u, v))
    const k = Math.max(2, Math.ceil(Math.max(len(u), len(v), len(sub(c, b))) / this.ls))
    for (let i = 0; i <= k; i++) {
      for (let j = 0; j <= k - i; j++) this.emit(add(a, add(mul(u, i / k), mul(v, j / k))), n, paint)
    }
    return this
  }

  /**
   * A convex polyhedron from corners and faces (each face a list of corner indexes, any winding:
   * normals are turned to face away from the center). `paint` may be one per face.
   */
  polyhedron(verts: V3[], faces: number[][], paint: Paint | Paint[]): this {
    const c = mul(verts.reduce((s, v) => add(s, v), [0, 0, 0] as V3), 1 / verts.length)
    faces.forEach((f, fi) => {
      const p = Array.isArray(paint) ? paint[fi % paint.length] : paint
      let idx = f
      const n = cross(sub(verts[f[1]], verts[f[0]]), sub(verts[f[2]], verts[f[0]]))
      if (dot(n, sub(verts[f[0]], c)) < 0) idx = [...f].reverse()
      for (let i = 1; i < idx.length - 1; i++) this.tri(verts[idx[0]], verts[idx[i]], verts[idx[i + 1]], p)
    })
    return this
  }

  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, paint: Paint): this {
    const dx = x1 - x0
    const dy = y1 - y0
    const dz = z1 - z0
    this.quad([x0, y0, z1], [dx, 0, 0], [0, dy, 0], paint) // front (+z)
    this.quad([x1, y0, z0], [-dx, 0, 0], [0, dy, 0], paint) // back
    this.quad([x1, y0, z1], [0, 0, -dz], [0, dy, 0], paint) // right (+x)
    this.quad([x0, y0, z0], [0, 0, dz], [0, dy, 0], paint) // left
    this.quad([x0, y1, z1], [dx, 0, 0], [0, 0, -dz], paint) // top (+y)
    this.quad([x0, y0, z0], [dx, 0, 0], [0, 0, dz], paint) // bottom
    return this
  }

  /**
   * A surface of revolution around the y axis from a profile of [y, radius] pairs, bottom to top.
   * Start and end at radius 0 to close it. `sides` makes it faceted (a cut gem, an octagonal
   * column) instead of round.
   */
  turned(profile: [number, number][], paint: Paint, opts: { sides?: number; phase?: number } = {}): this {
    const sides = opts.sides
    const phase = opts.phase ?? 0
    const apo = sides ? Math.cos(Math.PI / sides) : 1
    for (let k = 0; k < profile.length - 1; k++) {
      const [y0, r0] = profile[k]
      const [y1, r1] = profile[k + 1]
      const segLen = Math.hypot(y1 - y0, r1 - r0)
      // Outward normal in the (r, y) plane.
      const nl = Math.hypot(y1 - y0, (r1 - r0) * apo) || 1
      const nr = (y1 - y0) / nl
      const ny = -((r1 - r0) * apo) / nl
      const along = Math.max(2, Math.ceil(segLen / this.ls))
      for (let i = 0; i <= along; i++) {
        const t = i / along
        const y = y0 + (y1 - y0) * t
        const r = r0 + (r1 - r0) * t
        const around = Math.max(6, Math.ceil((Math.PI * 2 * r) / this.ls))
        for (let j = 0; j < around; j++) {
          const u = j / around
          if (sides) {
            const f = Math.floor(u * sides)
            const a0 = phase + (f / sides) * Math.PI * 2
            const a1 = phase + ((f + 1) / sides) * Math.PI * 2
            const w = u * sides - f
            const am = (a0 + a1) / 2
            const px = r * (Math.cos(a0) * (1 - w) + Math.cos(a1) * w)
            const pz = r * (Math.sin(a0) * (1 - w) + Math.sin(a1) * w)
            this.emit([px, y, pz], [Math.cos(am) * nr, ny, Math.sin(am) * nr], paint)
          } else {
            const a = phase + u * Math.PI * 2
            this.emit([Math.cos(a) * r, y, Math.sin(a) * r], [Math.cos(a) * nr, ny, Math.sin(a) * nr], paint)
          }
        }
      }
    }
    return this
  }

  /** A flat disc (or ring, with `inner`) centered at `c`, facing along `n`. */
  disc(c: V3, n: V3, r: number, paint: Paint, inner = 0): this {
    const d = norm(n)
    const [e1, e2] = frame(d)
    const rings = Math.max(1, Math.ceil((r - inner) / this.ls))
    for (let i = 0; i <= rings; i++) {
      const rr = inner + ((r - inner) * i) / rings
      const around = Math.max(1, Math.ceil((Math.PI * 2 * rr) / this.ls))
      for (let j = 0; j < around; j++) {
        const a = (j / around) * Math.PI * 2
        this.emit(add(c, add(mul(e1, Math.cos(a) * rr), mul(e2, Math.sin(a) * rr))), d, paint)
      }
    }
    return this
  }

  /** A cone frustum from `a` (radius r0) to `b` (radius r1), any direction, with end caps. */
  frustum(a: V3, b: V3, r0: number, r1: number, paint: Paint, caps = true): this {
    const axis = sub(b, a)
    const L = len(axis)
    const d = norm(axis)
    const [e1, e2] = frame(d)
    const slope = (r0 - r1) / (L || 1)
    const along = Math.max(2, Math.ceil(Math.hypot(L, r1 - r0) / this.ls))
    for (let i = 0; i <= along; i++) {
      const t = i / along
      const r = r0 + (r1 - r0) * t
      const center = add(a, mul(axis, t))
      const around = Math.max(6, Math.ceil((Math.PI * 2 * Math.max(r, 0.001)) / this.ls))
      for (let j = 0; j < around; j++) {
        const ang = (j / around) * Math.PI * 2
        const radial = add(mul(e1, Math.cos(ang)), mul(e2, Math.sin(ang)))
        this.emit(add(center, mul(radial, r)), norm(add(radial, mul(d, slope))), paint)
      }
    }
    if (caps) {
      if (r0 > 0) this.disc(a, mul(d, -1), r0, paint)
      if (r1 > 0) this.disc(b, d, r1, paint)
    }
    return this
  }

  /** A round rod from `a` to `b`. */
  cylinder(a: V3, b: V3, r: number, paint: Paint, caps = true): this {
    return this.frustum(a, b, r, r, paint, caps)
  }

  /** An ellipsoid. `upTo` (radians from the top, default pi) cuts it off for a dome or a bowl. */
  ellipsoid(c: V3, radii: V3, paint: Paint, upTo = Math.PI): this {
    const [rx, ry, rz] = radii
    const big = Math.max(rx, ry, rz)
    const rings = Math.max(4, Math.ceil((upTo * big) / this.ls))
    for (let i = 0; i <= rings; i++) {
      const phi = (i / rings) * upTo
      const sp = Math.sin(phi)
      const cp = Math.cos(phi)
      const around = Math.max(1, Math.ceil((Math.PI * 2 * Math.max(rx, rz) * sp) / this.ls))
      for (let j = 0; j < around; j++) {
        const a = (j / around) * Math.PI * 2
        const ux = sp * Math.cos(a)
        const uz = sp * Math.sin(a)
        this.emit([c[0] + ux * rx, c[1] + cp * ry, c[2] + uz * rz], norm([ux / rx, cp / ry, uz / rz]), paint)
      }
    }
    return this
  }

  sphere(c: V3, r: number, paint: Paint, upTo = Math.PI): this {
    return this.ellipsoid(c, [r, r, r], paint, upTo)
  }

  /** A torus: a ring of radius `R` with a round section of radius `r`, around the given axis. */
  torus(c: V3, R: number, r: number, paint: Paint, axis: 'x' | 'y' | 'z' = 'y'): this {
    const nu = Math.max(12, Math.ceil((Math.PI * 2 * (R + r)) / this.ls))
    const nv = Math.max(6, Math.ceil((Math.PI * 2 * r) / this.ls))
    for (let i = 0; i < nu; i++) {
      const u = (i / nu) * Math.PI * 2
      for (let j = 0; j < nv; j++) {
        const v = (j / nv) * Math.PI * 2
        // Built around y, then swapped into place.
        const n: V3 = [Math.cos(u) * Math.cos(v), Math.sin(v), Math.sin(u) * Math.cos(v)]
        const p: V3 = [Math.cos(u) * (R + r * Math.cos(v)), r * Math.sin(v), Math.sin(u) * (R + r * Math.cos(v))]
        const sw = (q: V3): V3 => (axis === 'y' ? q : axis === 'z' ? [q[0], q[2], q[1]] : [q[1], q[0], q[2]])
        this.emit(add(c, sw(p)), sw(n), paint)
      }
    }
    return this
  }

  /**
   * A flat shape cut from a plank: `outline` (x right, y up) extruded from z0 to z1. `holes` are
   * cut out. Good for blades, shield faces, stars, crescents, tablets and gates.
   */
  prism(outline: Outline, z0: number, z1: number, paint: Paint, holes: Outline[] = []): this {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
    for (const [x, y] of outline) {
      minX = Math.min(minX, x)
      minY = Math.min(minY, y)
      maxX = Math.max(maxX, x)
      maxY = Math.max(maxY, y)
    }
    const st = this.ls
    for (let y = minY + st / 2; y <= maxY; y += st) {
      for (let x = minX + st / 2; x <= maxX; x += st) {
        if (!inPoly(x, y, outline) || holes.some(h => inPoly(x, y, h))) continue
        this.emit([x, y, z1], [0, 0, 1], paint)
        this.emit([x, y, z0], [0, 0, -1], paint)
      }
    }
    const wall = (poly: Outline, outward: boolean) => {
      // For a counterclockwise outline the outward normal of edge (dx, dy) is (dy, -dx).
      const sign = (area(poly) > 0) === outward ? 1 : -1
      const m = Math.max(1, Math.ceil(Math.abs(z1 - z0) / st))
      for (let i = 0; i < poly.length; i++) {
        const [x0, y0] = poly[i]
        const [x1, y1] = poly[(i + 1) % poly.length]
        const dx = x1 - x0
        const dy = y1 - y0
        const l = Math.hypot(dx, dy)
        if (l < 1e-9) continue
        const n: V3 = [(dy / l) * sign, (-dx / l) * sign, 0]
        const k = Math.max(1, Math.ceil(l / st))
        for (let j = 0; j <= k; j++) {
          const px = x0 + (dx * j) / k
          const py = y0 + (dy * j) / k
          for (let q = 0; q <= m; q++) this.emit([px, py, z0 + ((z1 - z0) * q) / m], n, paint)
          // A rim on both faces, its normal halfway round, keeps the silhouette crisp.
          this.emit([px, py, z1], norm([n[0], n[1], 1.4]), paint)
          this.emit([px, py, z0], norm([n[0], n[1], -1.4]), paint)
        }
      }
    }
    wall(outline, true)
    for (const h of holes) wall(h, false)
    return this
  }

  /** A round tube along a path of points (a bow limb, a lyre arm, a chain). */
  tube(path: V3[], r: number, paint: Paint, caps = true): this {
    for (let i = 0; i < path.length - 1; i++) {
      this.cylinder(path[i], path[i + 1], r, paint, false)
      if (i > 0) this.sphere(path[i], r, paint)
    }
    if (caps && path.length > 1) {
      this.sphere(path[0], r, paint)
      this.sphere(path[path.length - 1], r, paint)
    }
    return this
  }

  done(): Points {
    return new Float32Array(this.out)
  }
}

// ── Registry ─────────────────────────────────────────────────────────────────────────────────

export type ShapeId = string

export interface ShapeDef {
  /** Short display name, e.g. "Khopesh". */
  name: string
  /** How far the view tips toward the viewer, in radians (0 = side on, 0.5 = looking down a bit). */
  tilt: number
  build: () => Points
  /** The shelf it sits on in the lab: classic, weapons, armor, treasures, sacred, architecture, geometry. */
  category?: string
  /** One line for the caption. */
  note?: string
  /** An item id whose inspect screen this object suits. */
  item?: string
  /** The angle it rests at after a turn (radians around y; default 0.65, a three-quarter view). */
  hold?: number
}

/** Every registered shape by id, in registration order. */
export const SHAPES: Record<ShapeId, ShapeDef> = {}

export const CATEGORIES = ['classic', 'weapons', 'armor', 'treasures', 'sacred', 'architecture', 'geometry'] as const

export function registerShape(id: ShapeId, def: ShapeDef): void {
  if (SHAPES[id]) throw new Error(`shape "${id}" is already registered`)
  SHAPES[id] = { category: 'classic', ...def }
}

/** Shape ids, optionally for one category, in shelf order then registration order. */
export function shapeIds(category?: string): ShapeId[] {
  const ids = Object.keys(SHAPES)
  const rank = (c = '') => {
    const i = (CATEGORIES as readonly string[]).indexOf(c)
    return i < 0 ? CATEGORIES.length : i
  }
  return ids
    .map((id, i) => ({ id, i, r: rank(SHAPES[id].category) }))
    .filter(e => !category || SHAPES[e.id].category === category)
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .map(e => e.id)
}

const cache = new Map<ShapeId, Points>()
export function shapePoints(id: ShapeId): Points {
  let p = cache.get(id)
  if (!p) {
    const def = SHAPES[id]
    if (!def) throw new Error(`unknown shape "${id}"`)
    cache.set(id, (p = def.build()))
  }
  return p
}

// ── Rendering ────────────────────────────────────────────────────────────────────────────────

/**
 * Brightness ramps, darkest first. 'halves' draws with half blocks at twice the height, and
 * 'wedges' points a wedge the way each surface faces; their strings are the glyphs they use.
 */
export const RAMPS = {
  ascii: '.,-~:;=!*#$@',
  fine: ".'`^\",:;Il!i><~+_-?][}{1)(|/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$",
  heavy: ':-=+*%#&$@M',
  blocks: '░░▒▒▓▓██',
  halves: '▄▀█▓▒',
  dots: '·.:•◌◍●',
  stars: '·⋆✧✦✶✷✸✹★',
  squares: '·▫▪□■',
  diamonds: '·◊◇♢◆♦',
  wedges: '·◁▷△▽◀▶▲▼◇◆',
  solid: '█',
} as const
export type RampId = keyof typeof RAMPS

export const RAMP_NAMES: Record<RampId, string> = {
  ascii: 'ASCII ramp',
  fine: 'Fine ASCII (68 steps)',
  heavy: 'Heavy ASCII',
  blocks: 'Block shading',
  halves: 'Half blocks (twice as tall)',
  dots: 'Dots · • ●',
  stars: 'Stars ⋆ ✦ ★',
  squares: 'Squares ▫ □ ■',
  diamonds: 'Diamonds ◇ ◆',
  wedges: 'Wedges (point the way it faces)',
  solid: 'Solid (shaded blocks, like a tiny 3D render)',
}

/** Where the light comes from. 'orbit' circles the object; 'glint' adds star highlights. */
export const LIGHTS = {
  key: 'Top-left key light',
  soft: 'Soft wrap light',
  top: 'Overhead',
  front: 'Front (flat)',
  rim: 'Rim light',
  under: 'Under-light (campfire)',
  orbit: 'Moving light',
  glint: 'Key light with glints',
} as const
export type LightId = keyof typeof LIGHTS

export const COLOR_MODES = {
  material: 'Material colors',
  phosphor: 'Phosphor green',
  amber: 'Amber monitor',
  tint: 'Single tint',
  height: 'By height (clay to gold)',
  heat: 'Heat (by brightness)',
  normals: 'Normals (rainbow)',
} as const
export type ColorMode = keyof typeof COLOR_MODES

export const EDGE_MODES = {
  off: 'No edges',
  outline: 'Shaded with edges',
  wire: 'Edges only (wireframe)',
} as const
export type EdgeMode = keyof typeof EDGE_MODES

export interface RenderOpts {
  ramp?: RampId
  light?: LightId
  color?: ColorMode
  /** The color for 'tint' (0xRRGGBB). */
  tint?: number
  edges?: EdgeMode
  /** Seconds, for the moving light. */
  time?: number
  /** Turn about the screen axis, after angle and tilt. */
  roll?: number
  /** 'turn' fits the silhouette for a turn around y; 'sphere' fits any orientation (tumbling). */
  fit?: 'turn' | 'sphere'
  /** Cells per unit, overriding the fit (the rolled seal needs a fixed scale). */
  scale?: number
  /**
   * Samples per cell side. 1 is the classic donut.c look: the nearest point decides each cell, so
   * a turning object flickers as the winner changes. 3 renders the surface properly (a depth-tested
   * 3x3 grid in every cell, averaged), so shading and outlines move smoothly.
   */
  samples?: number
  /** Kept between frames by a moving object, so a cell's character only changes once its shade has clearly moved. */
  memory?: RasterMemory
  /** Half blocks only: solid blocks throughout, with the shading in the color (no dithered ▓ ▒). */
  flat?: boolean
  /**
   * Size and center the view by these points instead of the ones drawn, so a shape that changes
   * (a word scrambling) keeps one size and place, and no new fit is measured for every change.
   */
  fitTo?: Points
}

/** What a moving object drew last frame, per cell. */
export interface RasterMemory {
  w: number
  h: number
  /** Ramp index per cell, -1 where empty. */
  k: Int8Array
}

export function rasterMemory(): RasterMemory {
  return { w: 0, h: 0, k: new Int8Array(0) }
}

export interface Raster {
  w: number
  h: number
  chars: string
  /** Ramp index per cell, -1 where empty. */
  ramp: Int8Array
  color: Float32Array
  /** The final glyph per cell ('' where empty). */
  text: string[]
  /** Points facing the viewer that fell outside the block (0 when the object fits). */
  clipped: number
}

/** Horizontal radius, vertical range and full radius, so an object can fill its box whatever its shape. */
const boundsCache = new Map<Points, { rh: number; ylo: number; yhi: number; r: number }>()
export function bounds(points: Points) {
  let b = boundsCache.get(points)
  if (b) return b
  b = { rh: 0, ylo: Infinity, yhi: -Infinity, r: 0 }
  for (let k = 0; k < points.length; k += 9) {
    b.rh = Math.max(b.rh, Math.hypot(points[k], points[k + 2]))
    b.ylo = Math.min(b.ylo, points[k + 1])
    b.yhi = Math.max(b.yhi, points[k + 1])
  }
  const mid = (b.ylo + b.yhi) / 2
  for (let k = 0; k < points.length; k += 9) b.r = Math.max(b.r, Math.hypot(points[k], points[k + 1] - mid, points[k + 2]))
  boundsCache.set(points, b)
  return b
}

/** How strongly nearer points grow: a point at depth z is drawn 1 / (1 - z * PERSP) times larger. */
const PERSP = 0.18

/**
 * Over a whole turn at one tilt: the widest reach across and the half height, after perspective,
 * and the two vertical centers the projection uses (before and after perspective). Sampled at 24
 * angles and cached per tilt, with a little room for the angles in between.
 */
const extentCache = new Map<Points, Map<number, { x: number; y: number; mid: number; off: number }>>()
function turnExtent(points: Points, tilt: number) {
  let byTilt = extentCache.get(points)
  if (!byTilt) extentCache.set(points, (byTilt = new Map()))
  const key = Math.round(tilt * 1e4)
  let e = byTilt.get(key)
  if (e) return e
  const b = bounds(points)
  const ct = Math.cos(tilt)
  const st = Math.sin(tilt)
  const top = Math.max(b.yhi * ct, b.ylo * ct) + b.rh * Math.abs(st)
  const bottom = Math.min(b.yhi * ct, b.ylo * ct) - b.rh * Math.abs(st)
  const mid = (top + bottom) / 2
  let xMax = 0
  let yMin = Infinity
  let yMax = -Infinity
  const N = 24
  for (let a = 0; a < N; a++) {
    const ca = Math.cos((a / N) * Math.PI * 2)
    const sa = Math.sin((a / N) * Math.PI * 2)
    for (let k = 0; k < points.length; k += 9) {
      const x = points[k] * ca + points[k + 2] * sa
      const z = -points[k] * sa + points[k + 2] * ca
      const y = points[k + 1]
      const persp = 1 / (1 - (y * st + z * ct) * PERSP)
      const py = (y * ct - z * st - mid) * persp
      xMax = Math.max(xMax, Math.abs(x * persp))
      if (py < yMin) yMin = py
      if (py > yMax) yMax = py
    }
  }
  e = { x: xMax * 1.02 || 1, y: ((yMax - yMin) / 2) * 1.02 || 1, mid, off: (yMax + yMin) / 2 }
  if (byTilt.size > 64) byTilt.clear()
  byTilt.set(key, e)
  return e
}

/**
 * The scale (cells per unit) a view uses and where it centers the object: `mid` is subtracted
 * before perspective and `off` after. 'turn' fits every angle of a turn around y at this tilt;
 * 'sphere' fits any orientation (tumbling).
 */
export function fitScale(points: Points, tilt: number, w: number, h: number, aspect: number, fit: 'turn' | 'sphere' = 'turn'): { scale: number; mid: number; off: number } {
  if (fit === 'sphere') {
    const b = bounds(points)
    const mid = (b.ylo + b.yhi) / 2
    // Its farthest point, grown by the most perspective any point can get.
    const R = b.r / Math.max(0.3, 1 - PERSP * (b.r + Math.abs(mid)))
    return { scale: Math.min(((w / 2) * 0.92) / R, ((h / 2) * 0.92) / aspect / R), mid: mid * Math.cos(tilt), off: 0 }
  }
  const e = turnExtent(points, tilt)
  return { scale: Math.min(((w / 2) * 0.92) / e.x, ((h / 2) * 0.92) / aspect / e.y), mid: e.mid, off: e.off }
}

const KEY: V3 = norm([-0.45, 0.65, 0.62])
function lightDir(light: LightId, time: number): V3 {
  switch (light) {
    case 'top': return norm([0, 1, 0.3])
    case 'front': return norm([0, 0.15, 1])
    case 'under': return norm([0.2, -0.85, 0.5])
    case 'orbit': return norm([Math.sin(time * 0.8) * 0.9, 0.45, Math.cos(time * 0.8) * 0.9])
    default: return KEY
  }
}

const HEIGHT_STOPS = [col(0x5a3a22), col(0xb07a3e), col(0xe8c070), col(0xfff4d0)]
const HEAT_STOPS = [col(0x1a0606), col(0x8a1a0a), col(0xe8601a), col(0xffd040), col(0xfffbe8)]
function gradient(stops: V3[], t: number): V3 {
  const x = Math.max(0, Math.min(1, t)) * (stops.length - 1)
  const i = Math.min(stops.length - 2, Math.floor(x))
  const f = x - i
  return [stops[i][0] + (stops[i + 1][0] - stops[i][0]) * f, stops[i][1] + (stops[i + 1][1] - stops[i][1]) * f, stops[i][2] + (stops[i + 1][2] - stops[i][2]) * f]
}

/** The geometry buffer: what is nearest in each cell, before it becomes a character. */
interface GBuf {
  w: number
  h: number
  depth: Float32Array
  lum: Float32Array
  /** Screen-space normal per cell (x right, y up, z out). */
  n: Float32Array
  rgb: Float32Array
  spec: Float32Array
  hit: Uint8Array
  /** How much of each cell the surface covers, 0..1 (sampled renders only). */
  cov?: Float32Array
  clipped: number
}

/**
 * Geometry buffers are reused between frames (one per role and size), so a turning object makes
 * no garbage. A buffer is only read within the rasterize call that filled it.
 */
const gbufs = new Map<string, GBuf>()
function gbuf(role: string, w: number, h: number, withCov: boolean): GBuf {
  const key = `${role}:${w}x${h}`
  let g = gbufs.get(key)
  if (!g) {
    if (gbufs.size > 24) gbufs.clear()
    g = {
      w, h,
      depth: new Float32Array(w * h),
      lum: new Float32Array(w * h),
      n: new Float32Array(w * h * 3),
      rgb: new Float32Array(w * h * 3),
      spec: new Float32Array(w * h),
      hit: new Uint8Array(w * h),
      cov: withCov ? new Float32Array(w * h) : undefined,
      clipped: 0,
    }
    gbufs.set(key, g)
  }
  g.depth.fill(-Infinity)
  g.lum.fill(0)
  g.n.fill(0)
  g.rgb.fill(0)
  g.spec.fill(0)
  g.hit.fill(0)
  g.cov?.fill(0)
  g.clipped = 0
  return g
}

/**
 * Projects the points into a w x h grid, keeping the nearest per cell. With `splat` (a radius in
 * object units), each point covers the samples within that radius instead of one, so a fine grid
 * shows a closed surface.
 */
function project(points: Points, angle: number, tilt: number, w: number, h: number, aspect: number, o: RenderOpts, splat = 0): GBuf {
  const g = gbuf(splat > 0 ? 'fine' : 'cells', w, h, false)
  const ca = Math.cos(angle)
  const sa = Math.sin(angle)
  const ct = Math.cos(tilt)
  const st = Math.sin(tilt)
  const roll = o.roll ?? 0
  const cr = Math.cos(roll)
  const sr = Math.sin(roll)
  const b = bounds(o.fitTo ?? points)
  const fit = fitScale(o.fitTo ?? points, tilt, w, h, aspect, o.fit)
  const scale = o.scale ?? fit.scale
  const mid = fit.mid
  const off = fit.off
  const light = o.light ?? 'key'
  const L = lightDir(light, o.time ?? 0)
  const H = norm(add(L, [0, 0, 1]))
  const mode = o.color ?? 'material'
  const tint = col(o.tint ?? 0xe8c070)
  const yspan = b.yhi - b.ylo || 1
  for (let k = 0; k < points.length; k += 9) {
    // Turn around y, tip toward the viewer around x, then roll around the view axis.
    let x = points[k] * ca + points[k + 2] * sa
    let z = -points[k] * sa + points[k + 2] * ca
    let y = points[k + 1]
    const y2 = y * ct - z * st
    z = y * st + z * ct
    y = y2 - mid
    let nx = points[k + 3] * ca + points[k + 5] * sa
    let nz = -points[k + 3] * sa + points[k + 5] * ca
    let ny = points[k + 4]
    const ny2 = ny * ct - nz * st
    nz = ny * st + nz * ct
    ny = ny2
    if (nz < -0.05) continue
    if (roll) {
      const xr = x * cr - y * sr
      y = x * sr + y * cr
      x = xr
      const nxr = nx * cr - ny * sr
      ny = nx * sr + ny * cr
      nx = nxr
    }
    const persp = 1 / (1 - z * PERSP)
    const px = w / 2 + x * scale * persp
    const py = h / 2 - (y * persp - off) * scale * aspect
    const cx = Math.floor(px)
    const cy = Math.floor(py)
    if (cx < 0 || cy < 0 || cx >= w || cy >= h) {
      g.clipped++
      continue
    }
    let x0 = cx
    let x1 = cx
    let y0 = cy
    let y1 = cy
    if (splat > 0) {
      const rx = Math.max(0.5, splat * scale * persp)
      const ry = Math.max(0.5, splat * scale * persp * aspect)
      x0 = Math.max(0, Math.round(px - rx))
      x1 = Math.min(w - 1, Math.max(x0, Math.round(px + rx) - 1))
      y0 = Math.max(0, Math.round(py - ry))
      y1 = Math.min(h - 1, Math.max(y0, Math.round(py + ry) - 1))
    }
    let nearest = false
    for (let yy = y0; yy <= y1; yy++) {
      for (let xx = x0; xx <= x1; xx++) {
        if (z > g.depth[yy * w + xx]) {
          nearest = true
          break
        }
      }
      if (nearest) break
    }
    if (!nearest) continue
    const d = nx * L[0] + ny * L[1] + nz * L[2]
    let lum: number
    if (light === 'rim') lum = Math.min(1, 0.12 * Math.max(0, nx * KEY[0] + ny * KEY[1] + nz * KEY[2]) + 1.15 * Math.pow(1 - Math.max(0, nz), 1.6))
    else if (light === 'soft') lum = Math.max(0, (d + 0.6) / 1.6)
    else lum = Math.max(0, d)
    const spec = light === 'glint' ? Math.pow(Math.max(0, nx * H[0] + ny * H[1] + nz * H[2]), 60) : 0
    const shade = 0.3 + 0.7 * lum
    let c: V3
    switch (mode) {
      case 'phosphor': c = [0.2 * shade, 1 * shade, 0.45 * shade]; break
      case 'amber': c = [1 * shade, 0.69 * shade, 0.12 * shade]; break
      case 'tint': c = mul(tint, shade); break
      case 'height': c = mul(gradient(HEIGHT_STOPS, (points[k + 1] - b.ylo) / yspan), shade); break
      case 'heat': c = gradient(HEAT_STOPS, 0.15 + lum * 0.85); break
      case 'normals': c = mul([nx * 0.5 + 0.5, ny * 0.5 + 0.5, nz * 0.5 + 0.5], 0.55 + 0.45 * lum); break
      default: c = [points[k + 6] * shade, points[k + 7] * shade, points[k + 8] * shade]
    }
    for (let yy = y0; yy <= y1; yy++) {
      for (let xx = x0; xx <= x1; xx++) {
        const i = yy * w + xx
        if (z <= g.depth[i]) continue
        g.depth[i] = z
        g.hit[i] = 1
        g.lum[i] = lum
        g.spec[i] = spec
        g.n[i * 3] = nx
        g.n[i * 3 + 1] = ny
        g.n[i * 3 + 2] = nz
        g.rgb[i * 3] = c[0]
        g.rgb[i * 3 + 1] = c[1]
        g.rgb[i * 3 + 2] = c[2]
      }
    }
  }
  return g
}

/** How far each point reaches in a sampled render, in object units: a little over half the spacing builders use (0.018 to 0.024). */
const SPLAT = 0.016

/**
 * A sampled render: the object drawn into an S-times finer grid (S x S samples per cell, each
 * point covering its neighborhood, nearest wins), then each cell averages its samples. Shading
 * is the mean of what it covers and `cov` says how much it covers, so nothing hinges on which
 * single point lands in a cell.
 */
function projectSampled(points: Points, angle: number, tilt: number, w: number, h: number, aspect: number, o: RenderOpts): GBuf {
  const S = Math.max(1, Math.min(6, Math.round(o.samples ?? 1)))
  if (S === 1) return project(points, angle, tilt, w, h, aspect, o)
  const scale = (o.scale ?? fitScale(o.fitTo ?? points, tilt, w, h, aspect, o.fit).scale) * S
  const hi = project(points, angle, tilt, w * S, h * S, aspect, { ...o, scale }, SPLAT)
  const W = w * S
  const g = gbuf('sampled', w, h, true)
  g.clipped = hi.clipped
  for (let cy = 0; cy < h; cy++) {
    for (let cx = 0; cx < w; cx++) {
      const i = cy * w + cx
      let n = 0
      let nx = 0
      let ny = 0
      let nz = 0
      for (let sy = 0; sy < S; sy++) {
        for (let sx = 0; sx < S; sx++) {
          const j = (cy * S + sy) * W + cx * S + sx
          if (!hi.hit[j]) continue
          n++
          g.lum[i] += hi.lum[j]
          if (hi.spec[j] > g.spec[i]) g.spec[i] = hi.spec[j]
          g.rgb[i * 3] += hi.rgb[j * 3]
          g.rgb[i * 3 + 1] += hi.rgb[j * 3 + 1]
          g.rgb[i * 3 + 2] += hi.rgb[j * 3 + 2]
          nx += hi.n[j * 3]
          ny += hi.n[j * 3 + 1]
          nz += hi.n[j * 3 + 2]
          if (hi.depth[j] > g.depth[i]) g.depth[i] = hi.depth[j]
        }
      }
      if (!n) continue
      g.hit[i] = 1
      g.cov![i] = n / (S * S)
      g.lum[i] /= n
      g.rgb[i * 3] /= n
      g.rgb[i * 3 + 1] /= n
      g.rgb[i * 3 + 2] /= n
      const nl = Math.hypot(nx, ny, nz) || 1
      g.n[i * 3] = nx / nl
      g.n[i * 3 + 1] = ny / nl
      g.n[i * 3 + 2] = nz / nl
    }
  }
  return g
}

/**
 * For a sampled render: which cells count as covered. A cell needs a fair share of samples to
 * appear, and once shown (per `memory`) it stays until its share is small, so outlines do not
 * flicker as they cross cell borders.
 */
function settleCoverage(g: GBuf, memory: RasterMemory | undefined): void {
  if (!g.cov) return
  const prev = memory && memory.w === g.w && memory.h === g.h ? memory.k : null
  for (let i = 0; i < g.w * g.h; i++) g.hit[i] = g.cov[i] >= (prev && prev[i] >= 0 ? 0.12 : 0.3) ? 1 : 0
}

/** How far past the middle of its step a held character's shade may drift (0.5 is no hold). */
const HOLD_MARGIN = 1.1

/** Edge cells fade by how much of them the surface covers: a soft outline instead of a hard step. */
const coverFade = (cov: number): number => Math.min(1, 0.35 + (0.65 * cov) / 0.75)

/** Which cells sit on a silhouette, a fold or a step in depth. */
function edgeCells(g: GBuf, scale: number): Uint8Array {
  const { w, h } = g
  const e = new Uint8Array(w * h)
  const jump = Math.max(0.06, 2.5 / Math.max(1, scale))
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      if (!g.hit[i]) continue
      let edge = false
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const xx = x + dx
        const yy = y + dy
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) { edge = true; break }
        const j = yy * w + xx
        if (!g.hit[j]) { edge = true; break }
        // Folds and depth steps mark only the nearer side, so lines stay one cell wide.
        if (g.depth[i] - g.depth[j] > jump) { edge = true; break }
        if ((dx > 0 || dy > 0) && g.n[i * 3] * g.n[j * 3] + g.n[i * 3 + 1] * g.n[j * 3 + 1] + g.n[i * 3 + 2] * g.n[j * 3 + 2] < 0.72) { edge = true; break }
      }
      if (edge) e[i] = 1
    }
  }
  return e
}

/** The line character for an edge cell, from which neighbors are edges too. */
function edgeGlyph(e: Uint8Array, w: number, h: number, x: number, y: number): string {
  const at = (xx: number, yy: number) => (xx >= 0 && yy >= 0 && xx < w && yy < h ? e[yy * w + xx] : 0)
  const horiz = at(x - 1, y) + at(x + 1, y)
  const vert = at(x, y - 1) + at(x, y + 1)
  const slash = at(x + 1, y - 1) + at(x - 1, y + 1)
  const back = at(x - 1, y - 1) + at(x + 1, y + 1)
  const best = Math.max(horiz, vert, slash, back)
  if (best === 0) return '+'
  if (horiz === 2 && vert === 2) return '+'
  if (horiz === best) return '-'
  if (vert === best) return '|'
  return slash >= back ? '/' : '\\'
}

function wedge(nx: number, ny: number, nz: number, lum: number): string {
  if (lum < 0.12) return '·'
  const strong = lum > 0.5
  if (nz > 0.86) return strong ? '◆' : '◇'
  if (Math.abs(nx) > Math.abs(ny)) return nx > 0 ? (strong ? '▶' : '▷') : strong ? '◀' : '◁'
  return ny > 0 ? (strong ? '▲' : '△') : strong ? '▼' : '▽'
}

/**
 * Projects the points into a w x h block of cells. `aspect` is a cell's width / height, so the
 * object keeps its proportions on the taller-than-wide terminal grid. The last argument is a
 * ramp id or the full render options.
 */
export function rasterize(points: Points, angle: number, tilt: number, w: number, h: number, aspect: number, opts: RampId | RenderOpts = 'ascii'): Raster {
  const o: RenderOpts = typeof opts === 'string' ? { ramp: opts } : opts
  const rampId = o.ramp ?? 'ascii'
  const chars = RAMPS[rampId] ?? RAMPS.ascii
  const ramp = new Int8Array(w * h).fill(-1)
  const color = new Float32Array(w * h * 3)
  const text: string[] = new Array(w * h).fill('')

  if (rampId === 'halves') {
    // Twice the rows, half as tall: each cell shows its top and bottom half.
    const g = projectSampled(points, angle, tilt, w, h * 2, aspect * 2, o)
    if (g.cov) for (let i = 0; i < g.w * g.h; i++) g.hit[i] = g.cov[i] >= 0.3 ? 1 : 0
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const a = (y * 2) * w + x
        const b = (y * 2 + 1) * w + x
        const i = y * w + x
        if (!g.hit[a] && !g.hit[b]) continue
        let ch: string
        let k: number
        if (g.hit[a] && g.hit[b]) {
          const l = (g.lum[a] + g.lum[b]) / 2
          ;[ch, k] = o.flat || l > 0.5 ? ['█', 2] : l > 0.25 ? ['▓', 3] : ['▒', 4]
        } else [ch, k] = g.hit[a] ? ['▀', 1] : ['▄', 0]
        const n = g.hit[a] + g.hit[b]
        for (let c = 0; c < 3; c++) color[i * 3 + c] = (g.rgb[a * 3 + c] * g.hit[a] + g.rgb[b * 3 + c] * g.hit[b]) / n
        ramp[i] = k
        text[i] = ch
      }
    }
    return { w, h, chars, ramp, color, text, clipped: g.clipped }
  }

  const g = projectSampled(points, angle, tilt, w, h, aspect, o)
  const mem = o.memory
  settleCoverage(g, mem)
  const prev = mem && mem.w === w && mem.h === h ? mem.k : null
  const edges = o.edges ?? 'off'
  const e = edges === 'off' ? null : edgeCells(g, o.scale ?? fitScale(o.fitTo ?? points, tilt, w, h, aspect, o.fit).scale)
  for (let i = 0; i < w * h; i++) {
    if (!g.hit[i]) continue
    const lum = g.lum[i]
    const v = (0.08 + lum * 0.92) * chars.length
    let k = Math.min(chars.length - 1, Math.floor(v))
    // Hold last frame's character until the shade is well past the step between them.
    if (prev && prev[i] >= 0 && Math.abs(v - (prev[i] + 0.5)) < HOLD_MARGIN) k = prev[i]
    const fade = g.cov ? coverFade(g.cov[i]) : 1
    let r = g.rgb[i * 3] * fade
    let gg = g.rgb[i * 3 + 1] * fade
    let b = g.rgb[i * 3 + 2] * fade
    let ch = rampId === 'wedges' ? wedge(g.n[i * 3], g.n[i * 3 + 1], g.n[i * 3 + 2], lum) : chars[k]
    if (e) {
      if (e[i]) {
        ch = edgeGlyph(e, w, h, i % w, Math.floor(i / w))
        // Edges read brighter than the faces they bound.
        const lift = edges === 'wire' ? 1.35 : 1.25
        r = Math.min(1, r * lift + 0.12)
        gg = Math.min(1, gg * lift + 0.12)
        b = Math.min(1, b * lift + 0.12)
      } else if (edges === 'wire') continue
    }
    if (g.spec[i] > 0.82 && (!e || !e[i])) {
      ch = g.spec[i] > 0.95 ? '✦' : '✧'
      r = Math.min(1, r * 0.4 + 0.65)
      gg = Math.min(1, gg * 0.4 + 0.65)
      b = Math.min(1, b * 0.4 + 0.6)
    }
    ramp[i] = k
    text[i] = ch
    color[i * 3] = r
    color[i * 3 + 1] = gg
    color[i * 3 + 2] = b
  }
  if (mem) {
    if (mem.w !== w || mem.h !== h) {
      mem.w = w
      mem.h = h
      mem.k = new Int8Array(w * h)
    }
    mem.k.set(ramp)
  }
  return { w, h, chars, ramp, color, text, clipped: g.clipped }
}

/** Writes a raster into the terminal. Empty cells are blanked unless `clear` is false. */
export function writeRaster(term: Term, r: Raster, x0: number, y0: number, clear = true): void {
  for (let y = 0; y < r.h; y++) {
    for (let x = 0; x < r.w; x++) {
      const i = y * r.w + x
      const ch = r.text[i]
      if (!ch) {
        if (clear) term.put(x0 + x, y0 + y, ' ', 0, 0, F.UI)
        continue
      }
      const c = ((Math.round(r.color[i * 3] * 255) << 16) | (Math.round(r.color[i * 3 + 1] * 255) << 8) | Math.round(r.color[i * 3 + 2] * 255)) >>> 0
      term.put(x0 + x, y0 + y, ch, c, 0, F.UI)
    }
  }
}
