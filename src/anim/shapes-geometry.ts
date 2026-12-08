/** Turning Platonic solids, a tilted donut, a striped ball, a pyramid and a trefoil. */
import { Builder, registerShape, add, sub, mul, norm, cross, dot, type V3, type Paint } from './shapes-core'

const phi = (1 + Math.sqrt(5)) / 2
const icoVerts: V3[] = []
for (const a of [-1, 1]) {
  for (const b of [-phi, phi]) {
    icoVerts.push(norm([0, a, b]), norm([a, b, 0]), norm([b, 0, a]))
  }
}

const icoFaces: number[][] = []
const edgeSquared = 4 / (1 + phi * phi)
const neighbors = (a: number, b: number) => {
  const d = sub(icoVerts[a], icoVerts[b])
  return Math.abs(dot(d, d) - edgeSquared) < 1e-8
}
for (let a = 0; a < icoVerts.length; a++) {
  for (let b = a + 1; b < icoVerts.length; b++) {
    for (let c = b + 1; c < icoVerts.length; c++) {
      if (neighbors(a, b) && neighbors(b, c) && neighbors(c, a)) icoFaces.push([a, b, c])
    }
  }
}

// The dual's corners are face centers; sort each pentagon around its outward axis.
const dodecaVerts = icoFaces.map(face => norm(face.reduce<V3>((sum, i) => add(sum, icoVerts[i]), [0, 0, 0])))
const dodecaFaces = icoVerts.map((axis, i) => {
  const face = icoFaces.flatMap((f, j) => f.includes(i) ? [j] : [])
  const u = norm(sub(dodecaVerts[face[0]], mul(axis, dot(dodecaVerts[face[0]], axis))))
  const v = cross(axis, u)
  const angle = (j: number) => Math.atan2(dot(dodecaVerts[j], v), dot(dodecaVerts[j], u))
  return face.sort((a, b) => angle(a) - angle(b))
})

registerShape('d20', {
  name: 'D20',
  category: 'geometry',
  note: 'Icosahedron: twenty faces',
  tilt: 0.45,
  hold: -0.2,
  build: () => new Builder(0.024).polyhedron(icoVerts, icoFaces, [0xe85a5a, 0xf06a64]).done(),
})

registerShape('d12', {
  name: 'D12',
  category: 'geometry',
  note: 'Dodecahedron: twelve faces',
  tilt: 0.45,
  hold: 0,
  build: () => new Builder(0.025).polyhedron(dodecaVerts, dodecaFaces, 0x6ac8ff).done(),
})

registerShape('d8', {
  name: 'D8',
  category: 'geometry',
  note: 'Octahedron: eight faces',
  tilt: 0.4,
  build: () => new Builder(0.024).polyhedron(
    [[0, 1, 0], [1, 0, 0], [0, 0, 1], [-1, 0, 0], [0, 0, -1], [0, -1, 0]],
    [[0, 1, 2], [0, 2, 3], [0, 3, 4], [0, 4, 1], [5, 2, 1], [5, 3, 2], [5, 4, 3], [5, 1, 4]],
    0x9fe8b0,
  ).done(),
})

registerShape('torus', {
  name: 'Torus',
  category: 'geometry',
  note: 'The donut, after donut.c',
  tilt: 0.35,
  hold: -0.3,
  build: () => new Builder(0.022)
    .at([0, 0, 0], [35 * Math.PI / 180, 0, 0], b => {
      b.torus([0, 0, 0], 0.75, 0.3, 0xffb060)
    })
    .done(),
})

registerShape('sphere', {
  name: 'Sphere',
  category: 'geometry',
  note: 'A ball in gold and lapis segments',
  tilt: 0.35,
  build: () => {
    const segments: Paint = p => {
      const longitude = Math.atan2(p[2], p[0]) + Math.PI
      return Math.floor(longitude / (Math.PI / 4)) % 2 === 0 ? 0xe8c070 : 0x4a6ad8
    }
    return new Builder(0.022).sphere([0, 0, 0], 1, segments).done()
  },
})

registerShape('pyramid', {
  name: 'Pyramid',
  category: 'geometry',
  note: 'Four triangles and a square',
  tilt: 0.35,
  hold: 0.3,
  build: () => {
    const stone: Paint = (p, n) => {
      const course = (p[1] + 0.65) / 0.2
      return n[1] > 0 && course - Math.floor(course) < 0.09 ? 0xd2ad65 : 0xe8c070
    }
    return new Builder(0.025).polyhedron(
      [[-0.8, -0.65, -0.8], [0.8, -0.65, -0.8], [0.8, -0.65, 0.8], [-0.8, -0.65, 0.8], [0, 0.65, 0]],
      [[0, 1, 2, 3], [0, 4, 1], [1, 4, 2], [2, 4, 3], [3, 4, 0]],
      stone,
    ).done()
  },
})

registerShape('knot', {
  name: 'Trefoil knot',
  category: 'geometry',
  note: 'A tube tied in a trefoil',
  tilt: 0.25,
  hold: 0.3,
  build: () => {
    const path: V3[] = []
    for (let i = 0; i < 90; i++) {
      const t = i * Math.PI * 2 / 90
      // The unscaled y extrema are -3 and 33/16; shift their midpoint to zero.
      path.push([
        0.29 * (Math.sin(t) + 2 * Math.sin(2 * t)),
        0.29 * (Math.cos(t) - 2 * Math.cos(2 * t) + 15 / 32),
        -0.29 * Math.sin(3 * t),
      ])
    }
    path.push(path[0])
    return new Builder(0.025).tube(path, 0.13, 0xc890ff).done()
  },
})
