/** The first four turning objects: the title ziggurat, a flask, a blade and the classic cube. */
import { Builder, registerShape, sub, type V3 } from './shapes-core'

registerShape('ziggurat', {
  name: 'Ziggurat',
  category: 'classic',
  note: 'Three terraces, a shrine and a stair',
  tilt: 0.42,
  build: () => {
    const b = new Builder(0.022)
    const brick = 0xc89a5a
    b.box(-1, -0.7, -1, 1, -0.38, 1, brick)
    b.box(-0.72, -0.38, -0.72, 0.72, -0.08, 0.72, 0xb8884c)
    b.box(-0.46, -0.08, -0.46, 0.46, 0.2, 0.46, 0xa87a42)
    b.box(-0.2, 0.2, -0.2, 0.2, 0.42, 0.2, 0xe8c070) // the shrine on top
    // The great stair up the front, a slope from the ground to the second terrace.
    const foot: V3 = [-0.13, -0.7, 1.38]
    const head: V3 = [-0.13, -0.08, 0.72]
    b.quad(foot, [0.26, 0, 0], sub(head, foot), 0xd8aa66)
    return b.done()
  },
})

registerShape('flask', {
  name: 'Flask',
  category: 'classic',
  note: 'A round-bellied potion flask',
  item: 'ccw',
  tilt: 0.3,
  build: () =>
    new Builder(0.02)
      .turned([[-0.8, 0], [-0.8, 0.46], [-0.66, 0.66], [-0.34, 0.72], [-0.02, 0.58], [0.18, 0.26], [0.24, 0.15], [0.6, 0.15], [0.66, 0.22], [0.74, 0.22], [0.74, 0]], 0x7ab8ff)
      .done(),
})

registerShape('blade', {
  name: 'Blade',
  category: 'classic',
  note: 'A straight bronze long sword',
  item: 'bastard',
  tilt: 0.2,
  build: () =>
    new Builder(0.018)
      .box(-0.08, -0.24, -0.025, 0.08, 0.95, 0.025, 0xd0dce8)
      .box(-0.38, -0.33, -0.07, 0.38, -0.24, 0.07, 0xc8a050)
      .box(-0.055, -0.72, -0.055, 0.055, -0.33, 0.055, 0x8a5a3a)
      .box(-0.11, -0.84, -0.11, 0.11, -0.72, 0.11, 0xc8a050)
      .done(),
})

registerShape('cube', {
  name: 'Cube',
  category: 'classic',
  note: 'The classic: a cube in characters',
  tilt: 0.55,
  build: () => new Builder(0.024).box(-0.62, -0.62, -0.62, 0.62, 0.62, 0.62, 0x9fe8b0).done(),
})
