/** Sacred objects of Mesopotamia, sampled as turning character sculptures. */
import { Builder, registerShape, circleOutline, starOutline, arcPoints, type Outline, type Paint, type V3 } from './shapes-core'

const gold = 0xe8c070
const brightGold = 0xffd878
const lapis = 0x4a6ad8
const clay = 0xc89a5a
const wood = 0xa86a40
const silver = 0xd0dce8
const tau = Math.PI * 2
const wrap = (v: number, period: number) => ((v % period) + period) % period

function starRelief(b: Builder, points: number, outer: number, inner: number, rim: number, peak: number) {
  const outline = starOutline(points, outer, inner)
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i]
    const c = outline[(i + 1) % outline.length]
    b.tri([0, 0, peak], [a[0], a[1], rim], [c[0], c[1], rim], brightGold)
  }
}

registerShape('seal', {
  name: 'Cylinder seal',
  category: 'sacred',
  note: 'Rolled on clay, it leaves a frieze',
  tilt: 0.38,
  build: () => {
    const frieze: Paint = ([x, y, z]) => {
      const a = Math.atan2(z, x)
      const u = wrap(a, tau / 5) / (tau / 5) - 0.5
      const head = Math.hypot(u, (y - 0.28) * 0.7) < 0.085
      const body = Math.abs(u) < 0.045 && y > -0.16 && y < 0.2
      const limbs = y > -0.34 && y < 0.12 && Math.abs(Math.abs(u) - (0.12 - y * 0.3)) < 0.032
      const star = Math.abs(u - 0.34) + Math.abs(y - 0.34) * 0.7 < 0.1
      const water = y < -0.4 && Math.abs(wrap(y + Math.sin(a * 10) * 0.025, 0.09) - 0.045) < 0.018
      return head || body || limbs || star || water ? 0x9ab8ff : lapis
    }
    return new Builder(0.019)
      .cylinder([0, -0.7, 0], [0, 0.7, 0], 0.35, frieze)
      .cylinder([0, -0.76, 0], [0, -0.67, 0], 0.375, gold)
      .cylinder([0, 0.67, 0], [0, 0.76, 0], 0.375, gold)
      .disc([0, 0.762, 0], [0, 1, 0], 0.105, 0x805a90)
      .torus([0, 0.765, 0], 0.12, 0.025, brightGold)
      .done()
  },
})

registerShape('tablet', {
  name: 'Clay tablet',
  category: 'sacred',
  note: 'Cuneiform pressed in wet clay',
  tilt: 0.2,
  hold: -0.3,
  build: () => {
    const writing: Paint = ([x, y, z]) => {
      if (z < 0.075 || Math.abs(x) > 0.36 || Math.abs(y) > 0.48) return clay
      const row = Math.floor((y + 0.48) / 0.16)
      const u = wrap(x + 0.36 + row * 0.035, 0.18)
      const v = wrap(y + 0.48, 0.16)
      const horizontal = u < 0.11 && Math.abs(v - 0.06) < (0.11 - u) * 0.28
      const vertical = v > 0.045 && v < 0.13 && Math.abs(u - 0.13) < (0.13 - v) * 0.28
      return horizontal || vertical || v < 0.009 ? 0x8a6038 : clay
    }
    const outline: Outline = []
    for (const [cx, cy, a] of [[0.33, 0.48, 0], [-0.33, 0.48, Math.PI / 2], [-0.33, -0.48, Math.PI], [0.33, -0.48, Math.PI * 1.5]]) {
      outline.push(...arcPoints(0.12, a, a + Math.PI / 2, 8, cx, cy))
    }
    return new Builder(0.015)
      .prism(outline, -0.065, 0.065, clay)
      .ellipsoid([0, 0, 0.035], [0.445, 0.595, 0.095], writing)
      .ellipsoid([0, 0, -0.035], [0.445, 0.595, 0.095], clay)
      .done()
  },
})

registerShape('scroll', {
  name: 'Scroll',
  category: 'sacred',
  note: 'A rolled scroll on two rods',
  item: 'light',
  tilt: 0.22,
  hold: -0.3,
  build: () => {
    const writing: Paint = ([x, y, z]) => {
      const row = Math.floor((y + 0.46) / 0.15)
      return z > 0 && Math.abs(y) < 0.46 && Math.abs(x) < 0.4 && wrap(y + 0.46, 0.15) < 0.035 && wrap(x + row * 0.045, 0.19) < 0.125 ? 0x8a6038 : 0xe8dcc0
    }
    const b = new Builder(0.019).box(-0.52, -0.62, -0.035, 0.52, 0.62, 0.035, writing)
    for (const x of [-0.55, 0.55]) {
      b.cylinder([x, -0.79, 0], [x, 0.79, 0], 0.055, wood)
      b.cylinder([x, -0.64, 0], [x, 0.64, 0], 0.135, 0xf4e4b8)
      for (const y of [-0.8, 0.8]) b.ellipsoid([x, y, 0], [0.115, 0.065, 0.115], gold)
    }
    return b.done()
  },
})

registerShape('wand', {
  name: 'Wand',
  category: 'sacred',
  note: 'A wand tipped with lapis',
  item: 'wmissile',
  tilt: 0.18,
  build: () => {
    const spiral: Paint = ([x, y, z]) => wrap(Math.atan2(z, x) - y * 26, tau) < 1.5 ? gold : wood
    const b = new Builder(0.015)
      .frustum([0, -0.95, 0], [0, 0.52, 0], 0.06, 0.085, spiral)
      .cylinder([0, 0.44, 0], [0, 0.57, 0], 0.12, gold)
      .sphere([0, 0.72, 0], 0.205, lapis)
    for (let i = 0; i < 4; i++) {
      const a = i * tau / 4
      const path: V3[] = [[0.09, 0.52], [0.2, 0.65], [0.18, 0.8]].map(([r, y]) => [Math.cos(a) * r, y, Math.sin(a) * r])
      b.tube(path, 0.03, brightGold)
    }
    return b.done()
  },
})

registerShape('lyre', {
  name: 'Lyre of Ur',
  category: 'sacred',
  note: 'A bull-headed lyre from the royal tombs',
  tilt: 0.2,
  hold: -0.35,
  build: () => {
    const b = new Builder(0.019)
      .box(-0.68, -0.78, -0.19, 0.68, -0.34, 0.19, wood)
      .box(-0.69, -0.79, -0.2, 0.69, -0.7, 0.2, gold)
      .box(-0.69, -0.4, -0.2, 0.69, -0.32, 0.2, gold)
    for (const side of [-1, 1]) {
      b.tube([[side * 0.56, -0.4, 0], [side * 0.64, 0.72, 0]], 0.075, wood)
      b.sphere([side * 0.64, 0.76, 0], 0.105, gold)
    }
    b.cylinder([-0.74, 0.72, 0], [0.74, 0.72, 0], 0.075, gold)
    for (let i = 0; i < 6; i++) {
      const x = -0.43 + i * 0.172
      b.cylinder([x, -0.34, 0.055], [x, 0.7, 0.055], 0.025, 0xe8dcc0)
    }
    b.box(-0.54, -0.59, 0.2, -0.26, -0.24, 0.43, gold)
    b.ellipsoid([-0.4, -0.46, 0.46], [0.18, 0.1, 0.1], brightGold)
    b.prism([[-0.55, -0.53], [-0.25, -0.53], [-0.3, -0.82], [-0.5, -0.82]], 0.22, 0.39, lapis)
    for (const side of [-1, 1]) {
      b.tube([[-0.4 + side * 0.1, -0.27, 0.32], [-0.4 + side * 0.24, -0.13, 0.32], [-0.4 + side * 0.25, 0.05, 0.32]], 0.04, brightGold)
      b.sphere([-0.4 + side * 0.09, -0.34, 0.44], 0.028, lapis)
    }
    return b.done()
  },
})

registerShape('sun-disk', {
  name: 'Sun of Šamaš',
  category: 'sacred',
  note: 'A four-pointed star and wavy rays',
  tilt: 0.22,
  hold: -0.3,
  build: () => {
    const b = new Builder(0.019)
      .prism(circleOutline(0.78), -0.1, 0.04, gold)
      .prism(starOutline(4, 0.73, 0.18), 0.04, 0.15, brightGold)
    for (let i = 0; i < 4; i++) {
      const outline: Outline = []
      for (const side of [1, -1]) {
        for (let j = 0; j <= 20; j++) {
          const t = (side === 1 ? j : 20 - j) / 20
          const r = 0.23 + t * 0.49
          const a = Math.PI / 4 + i * Math.PI / 2 + Math.sin(t * tau * 1.4) * 0.12
          const width = 0.035 * (1 - t * 0.6) * side
          outline.push([Math.cos(a) * r - Math.sin(a) * width, Math.sin(a) * r + Math.cos(a) * width])
        }
      }
      b.prism(outline, 0.04, 0.13, brightGold)
    }
    starRelief(b, 4, 0.73, 0.18, 0.15, 0.3)
    return b.ellipsoid([0, 0, 0.3], [0.105, 0.105, 0.055], gold).done()
  },
})

registerShape('crescent', {
  name: 'Moon of Sin',
  category: 'sacred',
  note: 'The crescent of Sin, the moon god',
  tilt: 0.2,
  hold: -0.3,
  build: () => {
    // Both arcs meet at (+/-0.72, 0.57), leaving an open bowl above.
    const r = Math.hypot(0.72, 0.37)
    const a = Math.atan2(0.37, 0.72)
    const innerR = Math.hypot(0.72, 0.1)
    const innerA = Math.atan2(-0.1, 0.72)
    const outline = [
      ...arcPoints(r, Math.PI - a, tau + a, 48, 0, 0.2),
      ...arcPoints(innerR, innerA, -Math.PI - innerA, 40, 0, 0.67),
    ]
    return new Builder(0.018)
      .prism(outline, -0.09, 0.09, silver)
      .cylinder([0, -0.81, 0], [0, -0.57, 0], 0.075, silver)
      .turned([[-0.91, 0], [-0.91, 0.3], [-0.84, 0.3], [-0.8, 0.2], [-0.8, 0]], silver)
      .done()
  },
})

registerShape('star', {
  name: 'Star of Ištar',
  category: 'sacred',
  note: 'The eight-pointed star of Ištar',
  tilt: 0.22,
  hold: -0.15,
  build: () =>
    new Builder(0.018)
      .prism(starOutline(8, 0.95, 0.4), -0.08, 0.08, gold)
      .prism(starOutline(8, 0.62, 0.3), 0.08, 0.15, brightGold)
      .ellipsoid([0, 0, 0.15], [0.2, 0.2, 0.09], gold)
      .done(),
})

registerShape('lamp', {
  name: 'Oil lamp',
  category: 'sacred',
  note: 'A clay lamp with a lit wick',
  tilt: 0.42,
  hold: -0.65,
  build: () => {
    const b = new Builder(0.018)
      .ellipsoid([-0.06, -0.3, 0], [0.48, 0.22, 0.38], clay)
      .frustum([0.23, -0.32, 0], [0.77, -0.15, 0], 0.21, 0.095, clay)
      .torus([-0.66, -0.24, 0], 0.22, 0.065, clay, 'z')
      .disc([-0.06, -0.077, 0], [0, 1, 0], 0.14, 0x8a6038)
      .torus([-0.06, -0.065, 0], 0.15, 0.035, 0xe0af70)
      .cylinder([0.77, -0.15, 0], [0.77, -0.015, 0], 0.03, 0x8a5a3a)
    b.at([0.77, -0.04, 0], null, flame => {
      flame.turned([[0, 0], [0.045, 0.08], [0.16, 0.11], [0.3, 0.07], [0.51, 0]], ([, y]) => y < 0.12 ? 0xffa040 : 0xffd860)
    })
    return b.done()
  },
})

registerShape('torch', {
  name: 'Torch',
  category: 'sacred',
  note: 'Reeds soaked in pitch on a wooden haft',
  item: 'torch',
  tilt: 0.18,
  build: () => {
    const reeds: Paint = ([x, y, z]) => {
      if (Math.abs(y - 0.05) < 0.035 || Math.abs(y - 0.26) < 0.035) return 0x8a5a3a
      return wrap(Math.atan2(z, x), tau / 12) < 0.13 ? 0xb8884c : 0xe0b878
    }
    const b = new Builder(0.015)
      .frustum([0, -0.97, 0], [0, 0.09, 0], 0.065, 0.115, wood)
      .frustum([0, -0.08, 0], [0, 0.34, 0], 0.14, 0.19, reeds)
    for (let i = 0; i < 3; i++) {
      const a = i * tau / 3
      b.at([Math.cos(a) * 0.08, 0.27, Math.sin(a) * 0.08], [0, a, -0.16 + i * 0.16], flame => {
        const height = i === 1 ? 0.78 : 0.57
        flame.turned([[0, 0], [0.07, 0.13], [0.2, 0.14], [height * 0.6, 0.08], [height, 0]], ([, y]) => y < 0.19 ? 0xffa040 : y < 0.36 ? 0xffc050 : 0xffe080)
      })
    }
    return b.done()
  },
})
