/** Babylonian gates, towers and inscribed stone monuments turning in characters. */
import { Builder, registerShape, arcPoints, type Outline, type Paint } from './shapes-core'

const mod = (x: number, period: number) => ((x % period) + period) % period

const glazedBrick: Paint = ([x, y, z], n) => {
  if (n[2] > 0.8) {
    const u = mod(x + 0.14, 0.28) - 0.14
    const v = mod(y + 0.78, 0.36) - 0.18
    const body = Math.abs(u) < 0.085 && Math.abs(v) < 0.032
    const head = u > 0.055 && u < 0.115 && v > 0.015 && v < 0.072
    const legs = (Math.abs(u + 0.06) < 0.015 || Math.abs(u - 0.05) < 0.015) && v > -0.085 && v < 0
    const tail = u < -0.075 && u > -0.115 && Math.abs(v - (u + 0.1)) < 0.013
    if (body || head || legs || tail) return 0xe8c070
  }
  const course = Math.floor((y + 0.9) / 0.09)
  const along = Math.abs(n[0]) > 0.8 ? z : x
  if (mod(y + 0.9, 0.09) < 0.01 || mod(along + (course % 2) * 0.09, 0.18) < 0.009) return 0x2a50c0
  return 0x3a6ae0
}

function merlon(b: Builder, x: number, y: number, z: number) {
  b.box(x - 0.065, y, z - 0.065, x + 0.065, y + 0.07, z + 0.065, 0x3a6ae0)
  b.box(x - 0.035, y + 0.07, z - 0.035, x + 0.035, y + 0.135, z + 0.035, 0x6a90ec)
}

registerShape('ishtar-gate', {
  name: 'Ištar Gate',
  category: 'architecture',
  note: 'Blue glazed brick, an arch, two towers',
  tilt: 0.25,
  hold: -0.35,
  build: () => {
    const b = new Builder(0.023)
    const wall: Outline = [[-0.64, -0.9], [0.64, -0.9], [0.64, 0.49], [-0.64, 0.49]]
    const arch: Outline = [[-0.32, -0.9], [0.32, -0.9], ...arcPoints(0.32, 0, Math.PI, 24, 0, -0.12)]
    b.prism(wall, -0.22, 0.22, glazedBrick, [arch])
    // A gold archivolt outlines the empty passage without filling it.
    const rim: Outline = [
      ...arcPoints(0.38, 0, Math.PI, 24, 0, -0.12),
      ...arcPoints(0.32, Math.PI, 0, 24, 0, -0.12),
    ]
    b.prism(rim, 0.221, 0.245, 0xe8c070)
    for (const side of [-1, 1]) {
      const x = side * 0.74
      b.box(x - 0.24, -0.9, -0.36, x + 0.24, 0.78, 0.36, glazedBrick)
      for (const dx of [-0.17, 0, 0.17]) {
        merlon(b, x + dx, 0.78, -0.295)
        merlon(b, x + dx, 0.78, 0.295)
      }
      for (const z of [-0.1, 0.1]) {
        merlon(b, x - 0.175, 0.78, z)
        merlon(b, x + 0.175, 0.78, z)
      }
    }
    for (const x of [-0.4, -0.2, 0, 0.2, 0.4]) {
      merlon(b, x, 0.49, -0.155)
      merlon(b, x, 0.49, 0.155)
    }
    return b.done()
  },
})

registerShape('etemenanki', {
  name: 'Etemenanki',
  category: 'architecture',
  note: 'The seven-stage tower of Babylon',
  tilt: 0.28,
  hold: 0.5,
  build: () => {
    const b = new Builder(0.025)
    const colors = [0xb8783c, 0xc08044, 0xc88a4c, 0xd09456, 0xd89e60, 0xe0a86a, 0xe8b474]
    for (let i = 0; i < 7; i++) {
      const r = 0.72 - i * 0.085
      const y = -1 + i * 0.25
      b.box(-r, y, -r, r, y + 0.25, r, colors[i])
    }
    const temple: Paint = ([x, y], n) => n[2] > 0.8 && Math.abs(x) < 0.06 && y < 0.91 ? 0x8088a0 : 0x3a6ae0
    b.box(-0.15, 0.75, -0.15, 0.15, 0.97, 0.15, temple)
    b.box(-0.18, 0.97, -0.18, 0.18, 1.025, 0.18, 0xe8c070)
    // Twelve treads reach the top of stage two, with converging side flights.
    for (let i = 0; i < 12; i++) {
      const z = 1.08 - i * 0.04
      b.box(-0.105, -1, z - 0.04, 0.105, -1 + (i + 1) / 24, z, 0xe0b078)
    }
    for (const side of [-1, 1]) {
      for (let i = 0; i < 9; i++) {
        const x = side * (0.64 - i * 0.067)
        const z = 0.88 - i * 0.027
        b.box(x - 0.045, -1, z - 0.065, x + 0.045, -1 + (i + 1) / 18, z + 0.065, 0xd8a068)
      }
    }
    return b.done()
  },
})

const steleStone: Paint = ([x, y], n) => {
  if (n[2] > 0.8 && y < 0.23 && y > -0.86 && Math.abs(x) < 0.295) {
    const row = Math.floor((y + 0.86) / 0.064)
    if (mod(y + 0.86, 0.064) < 0.032 && mod(x + row * 0.023, 0.081) < 0.054) return 0x70788e
  }
  return 0x9098b0
}

registerShape('stele', {
  name: 'Law stele',
  category: 'architecture',
  note: 'A basalt stele of laws, round-topped',
  tilt: 0.16,
  hold: -0.35,
  build: () => {
    const b = new Builder(0.016)
    const outline: Outline = [[-0.35, -0.95], [0.35, -0.95], ...arcPoints(0.35, 0, Math.PI, 32, 0, 0.6)]
    b.prism(outline, -0.15, 0.15, steleStone)
    b.box(-0.285, 0.28, 0.151, 0.285, 0.76, 0.178, 0x8088a0)
    b.box(-0.29, 0.265, 0.15, 0.29, 0.3, 0.205, 0xb0b8c8)
    const king: Outline = [
      [-0.235, 0.31], [-0.08, 0.31], [-0.105, 0.5], [-0.045, 0.57],
      [-0.055, 0.65], [-0.09, 0.65], [-0.09, 0.59], [-0.15, 0.54],
      [-0.145, 0.62], [-0.12, 0.66], [-0.13, 0.72], [-0.2, 0.735],
      [-0.22, 0.69], [-0.2, 0.625], [-0.225, 0.55],
    ]
    const god: Outline = [
      [0.04, 0.31], [0.235, 0.31], [0.235, 0.35], [0.16, 0.37],
      [0.17, 0.47], [0.23, 0.5], [0.21, 0.64], [0.22, 0.7],
      [0.18, 0.755], [0.13, 0.72], [0.115, 0.655], [0.145, 0.6],
      [0.1, 0.55], [0.015, 0.6], [-0.005, 0.57], [0.09, 0.51],
      [0.065, 0.47], [0.065, 0.36], [0.04, 0.35],
    ]
    b.box(0.175, 0.32, 0.18, 0.25, 0.55, 0.215, 0xa0a8c0)
    b.prism(king, 0.18, 0.225, 0xc0c8d8)
    b.prism(god, 0.18, 0.225, 0xb8c0d0)
    return b.done()
  },
})

const obeliskStone: Paint = ([x, y, z], n) => {
  if (Math.abs(n[1]) > 0.5 || y < -0.96 || y > 0.56) return 0x8088a0
  const u = Math.abs(n[0]) > 0.5 ? z : x
  const band = mod(y + 0.96, 0.3)
  if (Math.abs(u) < 0.215 && band > 0.055 && band < 0.265) {
    if (Math.abs(u) > 0.19 || band < 0.079 || band > 0.24) return 0xc0c8dc
    const figure = mod(u + 0.16, 0.14) - 0.07
    const head = figure * figure + (band - 0.205) ** 2 < 0.025 ** 2
    const robe = Math.abs(figure) < 0.019 + (0.18 - band) * 0.23 && band > 0.105 && band < 0.184
    const arm = Math.abs(band - 0.16 - figure * 0.5) < 0.012 && Math.abs(figure) < 0.055
    return head || robe || arm ? 0xd0d8e8 : 0xa8b0c8
  }
  if (band < 0.032 && Math.abs(u) < 0.22 && mod(u, 0.062) < 0.035) return 0xb0b8cc
  return 0x8088a0
}

registerShape('obelisk', {
  name: 'Black obelisk',
  category: 'architecture',
  note: 'Four sides of reliefs, a stepped top',
  tilt: 0.22,
  build: () => {
    const b = new Builder(0.018)
    b.box(-0.25, -1, -0.25, 0.25, 0.56, 0.25, obeliskStone)
    b.box(-0.205, 0.56, -0.205, 0.205, 0.72, 0.205, 0x9098b0)
    b.box(-0.15, 0.72, -0.15, 0.15, 0.86, 0.15, 0xa0a8c0)
    b.box(-0.09, 0.86, -0.09, 0.09, 1, 0.09, 0xb0b8cc)
    return b.done()
  },
})
