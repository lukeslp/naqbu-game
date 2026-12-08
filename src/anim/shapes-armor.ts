/** Bronze shields, beaten gold headgear and a scale coat turning in characters. */
import { Builder, registerShape, type V3, type Outline, type Paint } from './shapes-core'

const gold = 0xe8c070
const bronze = 0xc88a48

registerShape('round-shield', {
  name: 'Round shield',
  category: 'armor',
  note: 'A bronze boss and rim on a wooden shield',
  tilt: 0.15,
  hold: -0.3,
  build: () => {
    const b = new Builder(0.02)
    const wood: Paint = p => {
      const plank = (p[0] + 1) / 0.23
      if (plank % 1 < 0.07) return 0x8a5a3a
      return Math.floor(plank) % 2 ? 0xc89a5a : 0xa86a40
    }
    b.at([0, 0, 0], [Math.PI / 2, 0, 0], b => {
      b.turned([[-0.1, 0], [-0.1, 0.84], [-0.04, 0.9], [0.03, 0.9], [0.12, 0.68], [0.19, 0.38], [0.21, 0]], wood)
      b.ellipsoid([0, 0.2, 0], [0.25, 0.22, 0.25], gold, Math.PI / 2)
    })
    b.torus([0, 0, 0.01], 0.88, 0.055, bronze, 'z')
    b.torus([0, 0, 0.205], 0.25, 0.035, bronze, 'z')
    b.tube([[-0.22, 0, -0.1], [-0.18, 0, -0.25], [0.18, 0, -0.25], [0.22, 0, -0.1]], 0.045, bronze)
    return b.done()
  },
})

registerShape('tower-shield', {
  name: 'Tower shield',
  category: 'armor',
  note: 'The tall shield on the Vulture Stele',
  tilt: 0.16,
  hold: -0.3,
  build: () => {
    const b = new Builder(0.02)
    const curve = (x: number) => 0.16 - 0.7 * x * x
    // Narrow closed strips approximate the shield's cylindrical bend.
    for (let i = 0; i < 12; i++) {
      const x0 = -0.45 + i * 0.075
      const x1 = x0 + 0.075
      const z0 = curve(x0)
      const z1 = curve(x1)
      b.quad([x0, -0.9, z0], [0.075, 0, z1 - z0], [0, 1.8, 0], 0xc89a5a)
      b.quad([x1, -0.9, z1 - 0.1], [-0.075, 0, z0 - z1], [0, 1.8, 0], 0xa86a40)
      for (const y of [-0.9, 0.9]) {
        b.cylinder([x0, y, z0 - 0.04], [x1, y, z1 - 0.04], 0.055, bronze)
      }
    }
    for (const x of [-0.45, 0.45]) {
      b.cylinder([x, -0.9, curve(x) - 0.04], [x, 0.9, curve(x) - 0.04], 0.055, bronze)
    }
    for (let row = 0; row < 6; row++) {
      for (let col = 0; col < 4; col++) {
        const x = -0.33 + col * 0.22
        b.ellipsoid([x, -0.73 + row * 0.29, curve(x)], [0.055, 0.055, 0.045], gold)
      }
    }
    b.tube([[-0.2, 0, 0], [-0.16, 0, -0.2], [0.16, 0, -0.2], [0.2, 0, 0]], 0.045, bronze)
    return b.done()
  },
})

registerShape('helmet', {
  name: 'Gold helmet',
  category: 'armor',
  note: "Meskalamdug's wig-helmet of beaten gold",
  tilt: 0.26,
  hold: 0.65,
  build: () => {
    const b = new Builder(0.021)
    const hair: Paint = p => {
      const wave = p[1] * 34 + 1.5 * Math.sin(Math.atan2(p[2], p[0]) * 9)
      return Math.sin(wave) > 0.64 ? 0xb88a40 : gold
    }
    b.ellipsoid([0, 0.02, 0], [0.59, 0.7, 0.56], hair, Math.PI / 2)
    b.ellipsoid([0, 0.02, 0], [0.54, 0.64, 0.51], 0xb88a40, Math.PI / 2)
    b.torus([0, 0.02, 0], 0.55, 0.045, gold)
    b.ellipsoid([0, 0.17, -0.65], [0.3, 0.26, 0.25], hair)
    b.torus([0, 0.17, -0.72], 0.23, 0.045, gold, 'z')
    for (const side of [-1, 1]) {
      const guard: Outline = [[-0.15, 0.08], [0.18, 0.06], [0.15, -0.46], [-0.08, -0.55], [-0.18, -0.28]]
      b.at([side * 0.48, 0, 0.16], [0, side * Math.PI / 2, 0], b => {
        b.prism(guard, -0.055, 0.055, gold)
      })
      b.ellipsoid([side * 0.58, -0.07, -0.02], [0.09, 0.16, 0.11], gold)
      b.ellipsoid([side * 0.645, -0.07, 0], [0.03, 0.09, 0.055], 0xb88a40)
    }
    return b.done()
  },
})

registerShape('horned-crown', {
  name: 'Horned crown',
  category: 'armor',
  note: 'Tiers of horns: the crown of a god',
  tilt: 0.22,
  hold: 0.5,
  build: () => {
    const b = new Builder(0.02)
    const ivory = 0xf0e4c8
    b.turned([[-0.78, 0], [-0.78, 0.44], [0.5, 0.38], [0.6, 0.3], [0.64, 0]], 0x4a6ad8)
    b.torus([0, -0.76, 0], 0.44, 0.05, gold)
    b.sphere([0, 0.7, 0], 0.11, gold)
    // Four tiers. Each horn starts at the back, sweeps round one side and curls up at the front,
    // where it meets its partner.
    for (let tier = 0; tier < 4; tier++) {
      const y = -0.6 + tier * 0.3
      const r = 0.48 - tier * 0.015
      for (const side of [-1, 1]) {
        const path: V3[] = []
        for (let j = 0; j <= 10; j++) {
          const a = -Math.PI / 2 + (j / 10) * (Math.PI - 0.22)
          path.push([side * r * Math.cos(a), y + (j / 10) * 0.08, r * Math.sin(a)])
        }
        const [x, , z] = path[path.length - 1]
        path.push([x * 0.8, y + 0.2, z + 0.04])
        b.tube(path, 0.065, ivory)
      }
    }
    return b.done()
  },
})

registerShape('cuirass', {
  name: 'Siriam coat',
  category: 'armor',
  note: 'Bronze scales sewn on a leather coat',
  item: 'leatherscale',
  tilt: 0.25,
  hold: -0.4,
  build: () => {
    const b = new Builder(0.02)
    const scales: Paint = p => {
      const row = Math.floor((p[1] + 1) / 0.16)
      const x = ((p[0] + 2 + (row % 2) * 0.1) % 0.2) / 0.2 - 0.5
      const y = ((p[1] + 1) % 0.16) / 0.16
      if (y < 0.16 + 1.6 * x * x) return 0x8a5a3a
      return row % 2 ? 0xd8a458 : bronze
    }
    const torso: Outline = [
      [-0.57, -0.86], [0.57, -0.86], [0.45, -0.25], [0.52, 0.18],
      [0.43, 0.34], [0.43, 0.73], [0.24, 0.79], [0.21, 0.48],
      [0, 0.36], [-0.21, 0.48], [-0.24, 0.79], [-0.43, 0.73],
      [-0.43, 0.34], [-0.52, 0.18], [-0.45, -0.25],
    ]
    b.prism(torso, 0.2, 0.29, scales)
    b.prism(torso, -0.29, -0.2, scales)
    for (const side of [-1, 1]) {
      b.prism([[side * 0.45, -0.25], [side * 0.57, -0.86], [side * 0.48, -0.86], [side * 0.38, -0.25], [side * 0.44, 0.18], [side * 0.52, 0.18]], -0.2, 0.2, scales)
      b.box(side * 0.335 - 0.095, 0.7, -0.24, side * 0.335 + 0.095, 0.79, 0.24, bronze)
    }
    b.box(-0.47, -0.3, -0.31, 0.47, -0.18, 0.31, 0x8a5a3a)
    b.box(-0.12, -0.32, 0.31, 0.12, -0.16, 0.36, gold)
    b.box(-0.06, -0.28, 0.36, 0.06, -0.2, 0.37, 0xb88a40)
    return b.done()
  },
})

registerShape('robe', {
  name: 'Kusītu robe',
  category: 'armor',
  note: 'A long linen robe with a fringed hem',
  item: 'robe',
  tilt: 0.2,
  hold: -0.35,
  build: () => {
    const b = new Builder(0.02)
    // Linen, with the fringed hem of a Mesopotamian robe in a darker band.
    const linen: Paint = p => (p[1] < -0.74 ? (Math.floor((p[0] + 2) / 0.06) % 2 ? 0x8a6a40 : 0xb08a58) : 0xd8ccb0)
    const robe: Outline = [
      [-0.32, 0.86], [0.32, 0.86], [0.78, 0.62], [0.88, 0.22], [0.62, 0.16], [0.46, 0.44],
      [0.52, -0.9], [-0.52, -0.9], [-0.46, 0.44], [-0.62, 0.16], [-0.88, 0.22], [-0.78, 0.62],
    ]
    b.prism(robe, -0.12, 0.12, linen)
    b.box(-0.47, -0.08, -0.14, 0.47, 0.02, 0.14, 0x6a8aff)
    b.box(-0.14, 0.78, 0.12, 0.14, 0.86, 0.15, gold)
    return b.done()
  },
})

// Leather, mail and plate, so each kind of armor turns as itself in an upgrade frame.
const leather = 0xa8703f
const leatherDark = 0x6e4626
const steel = 0xc8ccd8
const steelDark = 0x7c8290

/** A sleeveless leather jerkin with a laced front; studded, with rows of bronze studs. */
function jerkin(studs: boolean) {
  return () => {
    const b = new Builder(0.02)
    // Stitching runs round the edge and down the middle, where the lacing is.
    const hide: Paint = p => (Math.abs(p[0]) < 0.035 || p[1] < -0.66 ? leatherDark : leather)
    const body: Outline = [
      [-0.5, -0.74], [0.5, -0.74], [0.46, 0.1], [0.56, 0.42], [0.42, 0.74], [0.2, 0.74],
      [0, 0.34], [-0.2, 0.74], [-0.42, 0.74], [-0.56, 0.42], [-0.46, 0.1],
    ]
    b.prism(body, -0.22, 0.22, hide)
    for (let i = 0; i < 4; i++) {
      const y = 0.22 - i * 0.2
      b.tube([[-0.07, y, 0.23], [0.07, y - 0.1, 0.23]], 0.02, 0xe0c890)
      b.tube([[0.07, y, 0.23], [-0.07, y - 0.1, 0.23]], 0.02, 0xe0c890)
    }
    if (studs) {
      for (let row = 0; row < 5; row++) {
        for (const x of [-0.36, -0.22, 0.22, 0.36]) b.ellipsoid([x, -0.55 + row * 0.24, 0.23], [0.035, 0.035, 0.03], bronze)
      }
    }
    b.box(-0.5, -0.36, -0.24, 0.5, -0.26, 0.24, leatherDark)
    return b.done()
  }
}

registerShape('jerkin', {
  name: 'Jerkin',
  category: 'armor',
  note: 'Hardened hide, laced up the front',
  item: 'hardleather',
  tilt: 0.25,
  hold: -0.4,
  build: jerkin(false),
})

registerShape('studded', {
  name: 'Studded hide',
  category: 'armor',
  note: 'A leather jerkin set with bronze studs',
  item: 'studded',
  tilt: 0.25,
  hold: -0.4,
  build: jerkin(true),
})

registerShape('hauberk', {
  name: 'Chain mail',
  category: 'armor',
  note: 'A shirt of iron rings with short sleeves',
  item: 'chain',
  tilt: 0.22,
  hold: -0.4,
  build: () => {
    const b = new Builder(0.02)
    // Rings: a fine dark grid on bright iron, offset a half ring on alternate rows.
    const rings: Paint = p => {
      const row = Math.floor((p[1] + 2) / 0.07)
      const u = ((p[0] + 2 + (row % 2) * 0.035) % 0.07) / 0.07
      const v = ((p[1] + 2) % 0.07) / 0.07
      return Math.hypot(u - 0.5, v - 0.5) > 0.38 ? steelDark : steel
    }
    const shirt: Outline = [
      [-0.48, -0.9], [0.48, -0.9], [0.44, 0.3], [0.72, 0.2], [0.86, 0.5], [0.5, 0.78],
      [0.16, 0.8], [0, 0.66], [-0.16, 0.8], [-0.5, 0.78], [-0.86, 0.5], [-0.72, 0.2], [-0.44, 0.3],
    ]
    b.prism(shirt, -0.2, 0.2, rings)
    b.box(-0.46, -0.3, -0.22, 0.46, -0.2, 0.22, leatherDark)
    b.box(-0.08, -0.31, 0.22, 0.08, -0.19, 0.25, bronze)
    return b.done()
  },
})

registerShape('breastplate', {
  name: 'Full plate',
  category: 'armor',
  note: 'Breastplate, shoulder guards and bands',
  item: 'plate',
  tilt: 0.25,
  hold: -0.4,
  build: () => {
    const b = new Builder(0.02)
    // The breastplate bulges forward: a turned shell, flattened front to back.
    b.at([0, 0.12, 0], null, b => {
      b.ellipsoid([0, 0, 0], [0.46, 0.6, 0.3], steel)
    })
    b.tube([[0, -0.42, 0.27], [0, 0.1, 0.31], [0, 0.6, 0.18]], 0.025, steelDark)
    for (const side of [-1, 1]) {
      b.ellipsoid([side * 0.48, 0.56, 0], [0.24, 0.16, 0.24], steel, Math.PI / 2)
      b.torus([side * 0.48, 0.5, 0], 0.22, 0.025, gold, 'y')
    }
    for (let i = 0; i < 3; i++) {
      const y = -0.5 - i * 0.14
      const r = 0.44 + i * 0.04
      b.frustum([0, y, 0], [0, y - 0.12, 0], r, r + 0.03, i % 2 ? steelDark : steel)
    }
    b.torus([0, 0.68, 0], 0.18, 0.03, gold, 'y')
    return b.done()
  },
})
