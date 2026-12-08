/** Ordinary objects for the city, using the same turning-character renderer. */
import { WOLF } from '../game/pack'
import { Builder, registerShape } from './shapes-core'

if (WOLF) {
  const steel = 0xb1bac1, rubber = 0x383e42, wood = 0x9a7550, cloth = 0x547083
  const shape = (id: string, name: string, build: (b: Builder) => void) => registerShape(`city-${id}`, {
    name, category: 'city', tilt: 0.2, hold: 0.5,
    build: () => { const b = new Builder(0.022); build(b); return b.done() },
  })
  shape('knife', 'Kitchen knife', b => {
    b.box(-0.09, -0.95, -0.07, 0.09, -0.2, 0.07, rubber)
    b.prism([[-0.09, -0.2], [0.22, -0.2], [0.21, 0.58], [-0.09, 1]], -0.025, 0.025, steel)
  })
  shape('cleaver', 'Meat cleaver', b => {
    b.box(-0.1, -0.9, -0.07, 0.1, -0.1, 0.07, rubber)
    b.box(-0.1, -0.1, -0.025, 0.55, 0.85, 0.025, steel)
  })
  shape('hammer', 'Hammer', b => {
    b.cylinder([0, -1, 0], [0, 0.6, 0], 0.09, wood)
    b.box(-0.48, 0.5, -0.15, 0.4, 0.8, 0.15, steel)
  })
  shape('shovel', 'Shovel', b => {
    b.cylinder([0, -0.7, 0], [0, 0.55, 0], 0.05, wood)
    b.prism([[-0.3, 0.48], [0.3, 0.48], [0.29, 0.9], [0, 1.1], [-0.29, 0.9]], -0.025, 0.025, steel)
    b.box(-0.2, -1, -0.05, 0.2, -0.87, 0.05, rubber)
    b.cylinder([-0.2, -0.9, 0], [0, -0.65, 0], 0.04, steel)
    b.cylinder([0.2, -0.9, 0], [0, -0.65, 0], 0.04, steel)
  })
  shape('axe', 'Axe', b => {
    b.cylinder([0, -1, 0], [0, 0.83, 0], 0.07, wood)
    b.prism([[-0.1, 0.45], [0.52, 0.25], [0.62, 0.95], [-0.1, 0.85]], -0.05, 0.05, steel)
  })
  shape('bat', 'Baseball bat', b => {
    b.cylinder([0, -1, 0], [0, -0.35, 0], 0.06, wood)
    b.frustum([0, -0.4, 0], [0, 0.4, 0], 0.06, 0.14, wood)
    b.cylinder([0, 0.4, 0], [0, 1, 0], 0.14, wood)
  })
  shape('crowbar', 'Crowbar', b => {
    b.tube([[0, -1, 0], [0, 0.75, 0], [0.12, 0.98, 0], [0.32, 0.98, 0], [0.4, 0.8, 0]], 0.055, steel)
  })
  shape('pipe', 'Steel pipe', b => { b.cylinder([0, -1, 0], [0, 1, 0], 0.1, steel, false) })
  shape('jacket', 'Jacket', b => {
    b.prism([[-0.26, 0.68], [-0.64, 0.5], [-0.86, -0.55], [-0.6, -0.6], [-0.4, 0.05], [-0.42, -0.9], [0.42, -0.9], [0.4, 0.05], [0.6, -0.6], [0.86, -0.55], [0.64, 0.5], [0.26, 0.68], [0.14, 0.46], [-0.14, 0.46]], -0.17, 0.17, cloth)
    b.box(-0.015, -0.86, 0.17, 0.015, 0.43, 0.2, steel)
    b.box(-0.34, -0.58, 0.17, -0.08, -0.35, 0.19, 0x3c5365)
    b.box(0.08, -0.58, 0.17, 0.34, -0.35, 0.19, 0x3c5365)
  })
  shape('vest', 'Protective vest', b => {
    b.prism([[-0.45, -0.9], [0.45, -0.9], [0.45, 0.3], [0.32, 0.75], [0.15, 0.75], [0.12, 0.46], [-0.12, 0.46], [-0.15, 0.75], [-0.32, 0.75], [-0.45, 0.3]], -0.2, 0.2, rubber)
    for (const y of [-0.5, -0.2, 0.1]) b.box(-0.4, y, 0.2, 0.4, y + 0.07, 0.23, 0x647267)
  })
  shape('flashlight', 'Flashlight', b => {
    b.cylinder([0, -0.9, 0], [0, 0.5, 0], 0.16, rubber)
    b.frustum([0, 0.4, 0], [0, 0.76, 0], 0.16, 0.3, steel)
    b.cylinder([0, 0.76, 0], [0, 0.84, 0], 0.29, 0xe2ddb8)
  })
  shape('slingshot', 'Slingshot', b => {
    b.cylinder([0, -0.9, 0], [0, 0.08, 0], 0.11, wood)
    for (const x of [-0.5, 0.5]) b.cylinder([0, 0.08, 0], [x, 0.82, 0], 0.07, wood)
    b.tube([[-0.5, 0.82, 0], [0, 0.55, -0.5], [0.5, 0.82, 0]], 0.025, rubber)
  })
  shape('tool', 'Hand-held tool', b => {
    b.box(-0.65, 0.1, -0.16, 0.5, 0.6, 0.16, 0xc28a39)
    b.box(-0.12, -0.8, -0.13, 0.14, 0.15, 0.13, rubber)
    b.cylinder([0.5, 0.35, 0], [0.88, 0.35, 0], 0.11, steel)
  })
  shape('spray', 'Spray canister', b => {
    b.cylinder([0, -0.85, 0], [0, 0.6, 0], 0.25, 0xa66a4e)
    b.cylinder([0, 0.6, 0], [0, 0.82, 0], 0.13, rubber)
    b.box(-0.05, 0.72, 0.08, 0.05, 0.8, 0.22, steel)
  })
}
