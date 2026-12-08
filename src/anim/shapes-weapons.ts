/** Turning bronze weapons, royal lapis and a leather quiver of arrows. */
import { Builder, registerShape, arcPoints, type Outline, type Paint, type V3 } from './shapes-core'

const gold = 0xe8c070
const bright = 0xffd878
const bronze = 0xd8a058
const wood = 0xa86a40

// A closed diamond section gives both sides of a blade a raised central ridge.
function midrib(b: Builder, bottom: number, shoulder: number, top: number, width: number, depth: number) {
  b.polyhedron([
    [0, bottom, 0], [-width, shoulder, 0], [0, top, 0],
    [width, shoulder, 0], [0, shoulder, depth], [0, shoulder, -depth],
  ], [[0, 1, 4], [1, 2, 4], [2, 3, 4], [3, 0, 4],
    [1, 0, 5], [2, 1, 5], [3, 2, 5], [0, 3, 5]], [bright, gold, bronze, gold])
}

registerShape('khopesh', {
  name: 'Khopesh',
  category: 'weapons',
  note: 'The sickle-sword, hooked like a crescent',
  item: 'cutlass',
  tilt: 0.18,
  hold: -0.3,
  build: () => {
    const b = new Builder(0.015)
    const hook: Outline = [
      [-0.4, -0.48], [-0.4, 0.33],
      ...arcPoints(0.57, Math.PI, -0.55, 36, 0.17, 0.33),
      ...arcPoints(0.32, -0.55, Math.PI, 30, 0.17, 0.33),
      [-0.25, -0.48],
    ]
    b.prism(hook, -0.055, 0.055, p =>
      p[1] > 0.2 && Math.hypot(p[0] - 0.17, p[1] - 0.33) > 0.51 ? bright : bronze)
    b.cylinder([-0.325, -0.86, 0], [-0.325, -0.46, 0], 0.085, 0x8a5a3a)
    b.cylinder([-0.325, -0.51, 0], [-0.325, -0.43, 0], 0.12, gold)
    b.ellipsoid([-0.325, -0.91, 0], [0.13, 0.09, 0.12], gold)
    return b.done()
  },
})

registerShape('axe', {
  name: 'Pāšu axe',
  category: 'weapons',
  note: 'A crescent-bladed bronze battle axe',
  item: 'battleaxe',
  tilt: 0.2,
  hold: -0.3,
  build: () => {
    const b = new Builder(0.015)
    const blade: Outline = [
      [-0.12, 0.7], [0.18, 0.73], [0.46, 0.95],
      ...arcPoints(0.64, 0.85, -0.85, 24, 0.04, 0.46),
      [0.46, -0.03], [0.18, 0.21], [-0.12, 0.25],
    ]
    b.cylinder([-0.19, -0.96, 0], [-0.19, 0.88, 0], 0.065, wood)
    b.cylinder([-0.19, 0.23, 0], [-0.19, 0.74, 0], 0.125, gold)
    b.prism(blade, -0.075, 0.075, p => p[0] > 0.53 ? bright : bronze)
    b.frustum([-0.23, 0.48, 0], [-0.62, 0.48, 0], 0.12, 0.025, bronze)
    b.cylinder([-0.19, -0.97, 0], [-0.19, -0.87, 0], 0.085, bronze)
    return b.done()
  },
})

registerShape('sarur', {
  name: 'Šarur',
  category: 'weapons',
  note: "Ninurta's mace, the smasher of thousands",
  item: 'zweihander',
  tilt: 0.3,
  build: () => {
    const b = new Builder(0.02)
    b.cylinder([0, -0.92, 0], [0, 0.35, 0], 0.085, wood)
    b.ellipsoid([0, -0.92, 0], [0.14, 0.11, 0.14], gold)
    b.cylinder([0, 0.02, 0], [0, 0.16, 0], 0.16, bright)
    b.turned([[0.13, 0], [0.13, 0.16], [0.3, 0.29], [0.52, 0.37],
      [0.72, 0.34], [0.87, 0.23], [0.94, 0.1], [0.96, 0]], bronze)
    const flange: Outline = [[0.13, 0.17], [0.34, 0.26], [0.49, 0.48],
      [0.46, 0.73], [0.24, 0.92], [0.12, 0.87]]
    for (let i = 0; i < 6; i++) {
      b.at([0, 0, 0], [0, i * Math.PI / 3, 0], f => f.prism(flange, -0.045, 0.045, gold))
    }
    b.cylinder([0, -0.1, 0], [0, -0.03, 0], 0.12, gold)
    return b.done()
  },
})

registerShape('spear', {
  name: 'Šukur spear',
  category: 'weapons',
  note: 'A leaf-bladed spear on a long shaft',
  item: 'broadsword',
  tilt: 0.12,
  hold: 0.35,
  build: () => {
    const b = new Builder(0.015)
    b.cylinder([0, -0.9, 0], [0, 0.4, 0], 0.065, wood)
    b.frustum([0, -1.04, 0], [0, -0.85, 0], 0, 0.085, bronze)
    b.cylinder([0, 0.28, 0], [0, 0.46, 0], 0.1, gold)
    b.prism([[0, 0.37], [-0.18, 0.58], [-0.2, 0.72], [0, 1.08],
      [0.2, 0.72], [0.18, 0.58]], -0.035, 0.035, bronze)
    midrib(b, 0.38, 0.68, 1.08, 0.12, 0.09)
    return b.done()
  },
})

registerShape('dagger', {
  name: 'Patru dagger',
  category: 'weapons',
  note: 'The gold dagger from the tombs of Ur',
  item: 'dagger',
  tilt: 0.2,
  hold: -0.3,
  build: () => {
    const b = new Builder(0.017)
    const studs: Paint = p => {
      const around = Math.atan2(p[2], p[0]) * 6 / Math.PI
      const row = (p[1] + 0.72) / 0.13
      return Math.abs(around - Math.round(around)) < 0.19 &&
        Math.abs(row - Math.round(row)) < 0.2 ? bright : 0x4a6ad8
    }
    b.cylinder([0, -0.74, 0], [0, -0.28, 0], 0.12, studs)
    b.turned([[-0.9, 0], [-0.9, 0.17], [-0.84, 0.22], [-0.75, 0.13], [-0.71, 0]], gold)
    b.box(-0.29, -0.3, -0.115, 0.29, -0.19, 0.115, gold)
    b.prism([[0, -0.2], [-0.2, -0.13], [-0.28, 0.24], [-0.24, 0.48],
      [0, 0.98], [0.24, 0.48], [0.28, 0.24], [0.2, -0.13]], -0.035, 0.035, gold)
    midrib(b, -0.2, 0.3, 0.98, 0.19, 0.11)
    return b.done()
  },
})

registerShape('bow', {
  name: 'Qaštu bow',
  category: 'weapons',
  note: 'A recurved composite bow, strung',
  item: 'shortbow',
  tilt: 0.12,
  hold: -0.3,
  build: () => {
    const b = new Builder(0.015)
    for (const sign of [-1, 1]) {
      const path: V3[] = [[-0.3, 0, 0], [-0.33, 0.22 * sign, 0],
        [-0.28, 0.43 * sign, 0], [-0.12, 0.65 * sign, 0],
        [0.15, 0.81 * sign, 0], [0.24, 0.94 * sign, 0], [0.16, 1.03 * sign, 0]]
      b.tube(path, 0.065, 0xe8dcc0)
    }
    b.tube([[0.16, -1.03, 0], [0.16, 1.03, 0]], 0.027, 0xe8dcc0)
    b.cylinder([-0.3, -0.19, 0], [-0.3, 0.19, 0], 0.09,
      p => Math.floor((p[1] + 0.2) / 0.045) % 2 ? 0x8a5a3a : wood)
    return b.done()
  },
})

registerShape('quiver', {
  name: 'Quiver',
  category: 'weapons',
  note: 'A leather quiver of fletched arrows',
  item: 'arrow',
  tilt: 0.26,
  hold: 0.3,
  build: () => {
    const b = new Builder(0.018)
    b.frustum([0, -0.95, 0], [0, 0.28, 0], 0.22, 0.32, 0xc88a48)
    b.frustum([0, -0.77, 0], [0, -0.65, 0], 0.242, 0.252, 0x8a5a3a)
    b.frustum([0, 0.09, 0], [0, 0.21, 0], 0.31, 0.32, 0x8a5a3a)
    b.disc([0, 0.285, 0], [0, 1, 0], 0.285, 0x80543a)
    b.torus([0, 0.28, 0], 0.3, 0.035, gold)
    b.torus([-0.31, -0.18, 0], 0.13, 0.04, bronze, 'z')
    for (let i = 0; i < 5; i++) {
      const x = (i - 2) * 0.105
      const y = [0.8, 1.01, 0.89, 1.07, 0.83][i]
      b.at([x, 0.12, (i % 2 ? -1 : 1) * 0.075], [0, i * 0.55, (2 - i) * 0.11], a => {
        a.cylinder([0, 0, 0], [0, y - 0.08, 0], 0.027, wood)
        const feather: Outline = [[0.015, y - 0.36], [0.12, y - 0.28],
          [0.12, y - 0.12], [0.015, y - 0.17]]
        for (let vane = 0; vane < 3; vane++) {
          a.at([0, 0, 0], [0, vane * Math.PI * 2 / 3, 0], f =>
            f.prism(feather, -0.02, 0.02, i % 2 ? 0xe8dcc0 : 0xe0583a))
        }
      })
    }
    return b.done()
  },
})

registerShape('crossbow', {
  name: 'Crossbow',
  category: 'weapons',
  note: 'A wooden stock with a bronze prod',
  item: 'lightxbow',
  tilt: 0.55,
  hold: 0.5,
  build: () => {
    const b = new Builder(0.016)
    // The stock runs front to back; the prod crosses it at the front, its arms swept back.
    b.box(-0.95, -0.07, -0.07, 0.75, 0.05, 0.07, wood)
    b.box(-0.95, -0.2, -0.08, -0.6, 0.05, 0.08, wood)
    b.tube([[0.62, 0, -0.85], [0.7, 0, -0.45], [0.74, 0, 0], [0.7, 0, 0.45], [0.62, 0, 0.85]], 0.045, bronze)
    b.tube([[0.62, 0.02, -0.85], [0.12, 0.06, 0]], 0.013, 0xe8dcc0)
    b.tube([[0.62, 0.02, 0.85], [0.12, 0.06, 0]], 0.013, 0xe8dcc0)
    b.box(0.08, 0.05, -0.05, 0.16, 0.11, 0.05, gold)
    b.box(-0.32, -0.22, -0.025, -0.26, -0.07, 0.025, bronze)
    return b.done()
  },
})

registerShape('sling', {
  name: 'Sling',
  category: 'weapons',
  note: 'A leather pouch on two plaited cords',
  item: 'sling',
  tilt: 0.1,
  hold: 0.4,
  build: () => {
    const b = new Builder(0.012)
    const leather = 0x9a6a3a
    const cord = 0xd8c8a0
    b.ellipsoid([0, -0.62, 0], [0.24, 0.12, 0.17], leather)
    // The cords hang from the pouch's two ends and meet at a loop for the finger.
    b.tube([[-0.22, -0.6, 0], [-0.25, -0.2, 0.05], [-0.14, 0.3, 0.02], [-0.04, 0.78, 0]], 0.022, cord)
    b.tube([[0.22, -0.6, 0], [0.25, -0.2, -0.05], [0.14, 0.3, -0.02], [0.04, 0.78, 0]], 0.022, cord)
    b.torus([0, 0.88, 0], 0.1, 0.022, cord, 'z')
    b.sphere([0, -0.56, 0], 0.09, 0x9a9aa8)
    return b.done()
  },
})
