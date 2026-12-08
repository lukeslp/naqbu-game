/** Turning treasures: gold, carved bone, cut stone and sealed vessels. */
import { Builder, registerShape, circleOutline, arcPoints, type Outline, type Paint, type V3 } from './shapes-core'

const gold = 0xe8c070
const bronze = 0xc88a48
const bone = 0xe8dcc0

registerShape('ring', {
  name: 'Gold ring',
  category: 'treasures',
  note: 'A gold band set with a carnelian',
  tilt: 0.25,
  hold: -0.4,
  build: () => new Builder(0.018)
    .torus([0, -0.14, 0], 0.55, 0.115, gold, 'z')
    .turned([[0.37, 0], [0.37, 0.22], [0.49, 0.3], [0.57, 0.3], [0.57, 0]], gold)
    .ellipsoid([0, 0.57, 0], [0.26, 0.2, 0.26], 0xe0583a)
    .done(),
})

registerShape('amulet', {
  name: 'Lapis amulet',
  category: 'treasures',
  note: 'A lapis pendant on a gold chain',
  tilt: 0.25,
  hold: -0.3,
  build: () => {
    const b = new Builder(0.016)
    const oval: Outline = circleOutline(1, 48).map(([x, y]) => [x * 0.37, y * 0.47 - 0.43])
    const inset: Outline = oval.map(([x, y]) => [x * 0.83, (y + 0.43) * 0.86 - 0.43])
    b.prism(oval, -0.1, 0.1, gold)
    b.prism(inset, 0.1, 0.13, 0x4a6ad8)
    b.ellipsoid([0, -0.43, 0.12], [0.28, 0.37, 0.13], 0x4a6ad8)
    b.torus([0, 0.1, 0], 0.105, 0.04, gold, 'z')
    // The open arch meets the bail at its two low ends.
    const chain: Outline = [[0.1, 0.16], [0.2, 0.23], [0.3, 0.31], [0.36, 0.42],
      ...arcPoints(0.36, 0, Math.PI, 10, 0, 0.55),
      [-0.36, 0.42], [-0.3, 0.31], [-0.2, 0.23], [-0.1, 0.16]]
    chain.forEach(([x, y], i) => {
      b.at([x, y, 0], [0, i % 2 ? 0.95 : 0, 0], link => {
        link.torus([0, 0, 0], 0.067, 0.028, gold, 'z')
      })
    })
    return b.done()
  },
})

registerShape('gem', {
  name: 'Cut gem',
  category: 'treasures',
  note: 'A brilliant-cut gem',
  tilt: 0.45,
  build: () => {
    const facets: Paint = (_p, n) => {
      if (n[1] > 0.95) return 0xa0ffd0
      const face = Math.round((Math.atan2(n[2], n[0]) - Math.PI / 8) / (Math.PI / 4))
      return face % 2 === 0 ? 0x42e898 : 0x269e78
    }
    return new Builder(0.02)
      .turned([[-0.73, 0], [0.04, 0.82], [0.13, 0.82], [0.46, 0.44], [0.46, 0]], facets, { sides: 8 })
      .done()
  },
})

registerShape('chest', {
  name: 'Chest',
  category: 'treasures',
  note: 'A cedar chest bound in bronze',
  tilt: 0.35,
  hold: -0.65,
  build: () => {
    const b = new Builder(0.025)
    const wood: Paint = p => {
      const plank = (p[1] + 0.62) / 0.22
      return plank - Math.floor(plank) < 0.09 ? 0x8a5a3a : Math.floor(plank) % 2 ? 0xc08048 : 0xa86a40
    }
    b.box(-0.82, -0.62, -0.48, 0.82, 0.1, 0.48, wood)
    const lid = arcPoints(0.48, 0, Math.PI, 24, 0, 0.1)
    b.at([0, 0, 0], [0, Math.PI / 2, 0], part => {
      part.prism(lid, -0.82, 0.82, wood)
      const strap = arcPoints(0.51, 0, Math.PI, 24, 0, 0.1)
        .concat(arcPoints(0.48, Math.PI, 0, 24, 0, 0.1))
      for (const x of [-0.56, 0.56]) part.prism(strap, x - 0.065, x + 0.065, bronze)
    })
    for (const x of [-0.56, 0.56]) {
      for (const z of [-0.5, 0.5]) b.box(x - 0.065, -0.63, z - 0.02, x + 0.065, 0.11, z + 0.02, bronze)
    }
    for (const x of [-0.76, 0.76]) {
      for (const z of [-0.43, 0.43]) b.box(x - 0.08, -0.64, z - 0.07, x + 0.08, -0.43, z + 0.07, bronze)
    }
    b.box(-0.13, -0.23, 0.49, 0.13, 0.2, 0.55, gold)
    b.box(-0.035, -0.13, 0.55, 0.035, 0.02, 0.57, 0x8a5a3a)
    return b.done()
  },
})

registerShape('skull', {
  name: 'Skull',
  category: 'treasures',
  note: 'What the Abzu keeps',
  tilt: 0.12,
  hold: -0.4,
  build: () => {
    const b = new Builder(0.02)
    const hole = 0x241c16
    // Sockets and the nose are painted near-black on the front, so they read as holes.
    const face: Paint = (p, n) => {
      if (n[2] < 0.15) return bone
      for (const sx of [-0.23, 0.23]) if (Math.hypot((p[0] - sx) / 0.17, (p[1] - 0.04) / 0.16) < 1) return hole
      if (p[1] < -0.1 && p[1] > -0.31 && Math.abs(p[0]) < 0.02 + ((p[1] + 0.31) / 0.21) * 0.07) return hole
      return bone
    }
    const teeth: Paint = p => (Math.abs(p[0] / 0.075 - Math.round(p[0] / 0.075)) < 0.14 ? 0x5a4a38 : 0xfff2d8)
    b.ellipsoid([0, 0.26, -0.1], [0.58, 0.6, 0.66], face)
    b.ellipsoid([0, -0.08, 0.14], [0.46, 0.34, 0.42], face)
    for (const x of [-0.4, 0.4]) b.ellipsoid([x, -0.12, 0.26], [0.12, 0.1, 0.16], bone)
    b.box(-0.21, -0.47, 0.3, 0.21, -0.36, 0.47, teeth)
    b.ellipsoid([0, -0.62, 0.14], [0.34, 0.12, 0.34], bone)
    b.box(-0.19, -0.56, 0.3, 0.19, -0.48, 0.44, teeth)
    for (const x of [-0.33, 0.33]) b.cylinder([x, -0.6, 0.02], [x * 1.15, -0.2, -0.04], 0.07, bone)
    return b.done()
  },
})

registerShape('vial', {
  name: 'Tall vial',
  category: 'treasures',
  note: 'A slender vial of quicksilver',
  item: 'speed',
  tilt: 0.25,
  build: () => new Builder(0.018)
    .turned([[-0.92, 0], [-0.9, 0.16], [-0.8, 0.25], [0.32, 0.25], [0.46, 0.14], [0.71, 0.14], [0.72, 0.2], [0.81, 0.2], [0.81, 0]], p => p[1] < 0.18 ? 0xd0dce8 : p[1] < 0.23 ? 0xf0f8ff : 0x8bbcf0)
    .turned([[0.78, 0], [0.78, 0.135], [0.96, 0.155], [0.99, 0.13], [0.99, 0]], 0xb88850)
    .done(),
})

registerShape('bottle', {
  name: 'Square bottle',
  category: 'treasures',
  note: 'A square glass bottle, stoppered',
  item: 'heroism',
  tilt: 0.3,
  hold: -0.45,
  build: () => new Builder(0.022)
    .turned([[-0.78, 0], [-0.78, 0.57], [-0.69, 0.66], [0.25, 0.66], [0.51, 0.23], [0.51, 0]], p => p[1] < 0.04 ? 0xe85848 : p[1] < 0.1 ? 0xffc088 : 0xff9270, { sides: 4, phase: Math.PI / 4 })
    .turned([[0.44, 0], [0.44, 0.18], [0.68, 0.18], [0.69, 0.24], [0.78, 0.24], [0.78, 0]], 0xffb890)
    .turned([[0.74, 0], [0.74, 0.16], [0.87, 0.16], [0.88, 0.24], [0.99, 0.24], [1.02, 0.18], [1.02, 0]], gold)
    .done(),
})

registerShape('jar', {
  name: 'Clay jar',
  category: 'treasures',
  note: 'A two-handled jar sealed with clay',
  item: 'csw',
  tilt: 0.3,
  hold: 0.3,
  build: () => {
    const b = new Builder(0.022)
    const clay: Paint = p => Math.abs(p[1] + 0.16) < 0.075 || Math.abs(p[1] + 0.39) < 0.035 ? 0xb8783c : 0xd8aa70
    b.turned([[-0.91, 0], [-0.91, 0.25], [-0.81, 0.25], [-0.65, 0.39], [-0.35, 0.57], [0.02, 0.6], [0.29, 0.48], [0.48, 0.25], [0.72, 0.24], [0.75, 0.31], [0.84, 0.31], [0.84, 0]], clay)
    for (const sign of [-1, 1]) {
      const handle: V3[] = [[0.24, 0.66, 0], [0.53, 0.7, 0], [0.74, 0.53, 0], [0.77, 0.25, 0], [0.65, 0.03, 0], [0.55, -0.03, 0]]
      b.tube(handle.map(([x, y, z]) => [x * sign, y, z]), 0.075, 0xc89a5a)
    }
    b.ellipsoid([0, 0.83, 0], [0.27, 0.13, 0.27], 0xe8c890)
    return b.done()
  },
})
