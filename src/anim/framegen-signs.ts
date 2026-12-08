/** Frame generators: signals and games. A heartbeat, loading bars, Conway's life, a labyrinth being dug and the mušḫuššu. */
import { type FrameGen, rng, slopeChar, stepper } from './framegen'

const GROUP = 'Frames: signals and games'
const TAU = Math.PI * 2

/** A green monitor trace fades behind a sweeping head, with fixed P-QRS-T beats. */
const heartbeat: FrameGen = {
  id: 'heartbeat',
  label: 'Heartbeat (EKG)',
  title: 'heartbeat',
  group: GROUP,
  note: 'A green heartbeat trace fades behind a moving point of light.',
  colors: [0x50e070, 0xd0ffd8],
  period: 96,
  still: 70,
  make(w, h, aspect) {
    const baseline = Math.round(h * 0.62)
    const amplitude = Math.max(3, Math.floor(h * 0.32))
    const beats = Math.max(1, Math.floor(w / 22))
    const width = w / beats
    const points = [[0, 0], [0.12, 0], [0.20, -0.25], [0.28, 0], [0.35, 0],
      [0.40, 0.18], [0.46, -1], [0.52, 0.45], [0.58, 0], [0.66, 0],
      [0.74, -0.35], [0.82, -0.35], [0.90, 0], [1, 0]]
    const ys = Array.from({ length: w }, (_, x) => {
      const phase = (x % width) / width
      let i = 1
      while (points[i][0] < phase) i++
      const [a, ay] = points[i - 1]
      const [b, by] = points[i]
      return Math.round(baseline + amplitude * (ay + (by - ay) * (phase - a) / (b - a)))
    })
    return (c, n) => {
      const head = Math.floor((n % 96) * w / 96)
      for (let x = 0; x < w; x++) {
        const ahead = (x - head + w) % w
        if (ahead === 1 || ahead === 2) continue
        const age = (head - x + w) % w
        const k = 0.2 + 0.65 * (1 - age / w) ** 2
        const prev = ys[Math.max(0, x - 1)]
        const y = ys[x]
        const ch = slopeChar(1, (y - prev) / aspect)
        // Fill steep sections within this column so the erasing gap stays exactly two cells wide.
        for (let yy = Math.min(prev, y); yy <= Math.max(prev, y); yy++) c.put(x, yy, ch, k)
      }
      c.put(head, ys[head], '●', 1, 1)
    }
  },
}

/** Supply bars advance with small pauses while a bouncing block and spinner mark work in progress. */
const loadingBars: FrameGen = {
  id: 'loading-bars',
  label: 'Loading bars',
  title: 'loading',
  group: GROUP,
  note: 'Clay, reeds, and other supplies fill their bars, then rest when the work is done.',
  colors: [0x7fd08a, 0xfff0a0],
  bright: true,
  period: 120,
  still: 'last',
  make(w, h) {
    const labels = ['clay', 'reeds', 'bricks', 'grain', 'water']
    const rows = Math.min(5, Math.floor((h - 1) / 2))
    const start = 8
    const length = w - start - 6
    return (c, n) => {
      for (let i = 0; i < rows; i++) {
        const y = Math.round((i + 1) * (h - 1) / (rows + 1))
        const duration = 64 + i * 7
        const work = Math.max(0, n - i * 2)
        const active = Math.floor(work / 12) * 10 + Math.min(10, work % 12)
        const total = Math.floor(duration / 12) * 10 + Math.min(10, duration % 12)
        const progress = Math.min(1, active / total)
        const done = progress === 1
        c.text(0, y, labels[i], 0.65)
        if (i === 1 && !done) c.put(6, y, '◐◓◑◒'[Math.floor(n / 3) % 4], 0.75, 1)
        c.fill(start, y, length, 1, '░', 0.25)
        if (i === rows - 1 && !done) {
          const travel = length - 4
          const phase = (n / 2) % (travel * 2)
          const x = Math.floor(travel - Math.abs(travel - phase))
          c.fill(start + x, y, 4, 1, '▓', 0.8)
        } else c.fill(start, y, Math.floor(length * progress), 1, '█', 0.8)
        const status = done ? 'done' : i === rows - 1 ? ' ...' : `${Math.floor(progress * 100)}%`
        c.text(w - status.length, y, status, done ? 0.85 : 0.6, done ? 1 : 0)
      }
    }
  },
}

/** Conway's Life wraps around the box, with soft births and one-generation traces of deaths. */
const life: FrameGen = {
  id: 'life',
  label: "Conway's life",
  title: 'life',
  group: GROUP,
  note: "Cells live and die by Conway's rules; a new glider drops in when the field goes still.",
  colors: [0x9fe8b0, 0xe8ffe8, 0x719680],
  period: 160,
  still: 0,
  make(w, h) {
    const glider = (grid: Uint8Array, x: number, y: number) => {
      for (const [dx, dy] of [[1, 0], [2, 1], [0, 2], [1, 2], [2, 2]]) grid[((y + dy) % h) * w + (x + dx) % w] = 1
    }
    const state = stepper(() => {
      const rand = rng(0x11fe)
      const live = Uint8Array.from({ length: w * h }, () => rand() < 0.22 ? 1 : 0)
      glider(live, 1, 1)
      glider(live, Math.floor(w / 2), Math.floor(h / 2))
      return { live, previous: live.slice(), quiet: 0 }
    }, (s, n) => {
      const next = new Uint8Array(w * h)
      let changes = 0
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        let neighbors = 0
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          if (dx || dy) neighbors += s.live[((y + dy + h) % h) * w + (x + dx + w) % w]
        }
        const i = y * w + x
        next[i] = neighbors === 3 || (neighbors === 2 && s.live[i]) ? 1 : 0
        if (next[i] !== s.live[i]) changes++
      }
      s.quiet = changes ? 0 : s.quiet + 1
      if (s.quiet >= 3) {
        const rand = rng(0x611de + n)
        glider(next, Math.floor(rand() * w), Math.floor(rand() * h))
        s.quiet = 0
      }
      s.previous = s.live
      s.live = next
    })
    return (c, n) => {
      const s = state(n)
      for (let i = 0; i < s.live.length; i++) {
        if (s.live[i]) c.put(i % w, Math.floor(i / w), s.previous[i] ? '●' : '◉', s.previous[i] ? 0.55 : 0.6, s.previous[i] ? 0 : 1)
        else if (s.previous[i]) c.put(i % w, Math.floor(i / w), '·', 0.2, 2)
      }
    }
  },
}

/** A seeded backtracker digs a maze, then lights the route from entrance to exit. */
const labyrinth: FrameGen = {
  id: 'labyrinth',
  label: 'Maze digging (labyrinth)',
  title: 'labyrinth',
  group: GROUP,
  note: 'A digger cuts passages through rock, then a blue trail finds the far exit.',
  colors: [0x9fd0ff, 0xffd27a, 0x6a6a7a],
  period: 120,
  still: 'last',
  make(w, h) {
    const cols = Math.floor((w - 1) / 2)
    const rows = Math.floor((h - 1) / 2)
    const count = cols * rows
    const cell = (i: number) => (2 * Math.floor(i / cols) + 1) * w + 2 * (i % cols) + 1
    const state = stepper(() => {
      const dug = new Uint8Array(w * h)
      dug[cell(0)] = 1
      dug[1] = 1
      const visited = new Uint8Array(count)
      visited[0] = 1
      return { dug, visited, stack: [0], parents: new Int32Array(count).fill(-1), rand: rng(0x1ab), head: cell(0), path: [] as number[] }
    }, (s, n) => {
      // A backtracker takes exactly 2 * count - 1 pushes/pops; finish by frame 84 at every size.
      const budget = Math.floor(n * (2 * count - 1) / 84) - Math.floor((n - 1) * (2 * count - 1) / 84)
      for (let j = 0; j < budget && s.stack.length; j++) {
        const current = s.stack[s.stack.length - 1]
        const x = current % cols
        const y = Math.floor(current / cols)
        const options: number[] = []
        if (x > 0 && !s.visited[current - 1]) options.push(current - 1)
        if (x + 1 < cols && !s.visited[current + 1]) options.push(current + 1)
        if (y > 0 && !s.visited[current - cols]) options.push(current - cols)
        if (y + 1 < rows && !s.visited[current + cols]) options.push(current + cols)
        if (options.length) {
          const next = options[Math.floor(s.rand() * options.length)]
          s.visited[next] = 1
          s.parents[next] = current
          s.dug[cell(next)] = 1
          s.dug[(cell(current) + cell(next)) / 2] = 1
          s.stack.push(next)
          s.head = cell(next)
        } else {
          s.stack.pop()
          if (s.stack.length) s.head = cell(s.stack[s.stack.length - 1])
        }
      }
      if (!s.stack.length && !s.path.length) {
        const reverse = [cell(count - 1)]
        let at = count - 1
        while (s.parents[at] >= 0) {
          const parent = s.parents[at]
          reverse.push((cell(at) + cell(parent)) / 2, cell(parent))
          at = parent
        }
        s.path = [1, ...reverse.reverse()]
        // Even boxes can leave an extra rock row; continue the exit through it.
        for (let y = 2 * rows; y < h; y++) {
          const exit = y * w + 2 * cols - 1
          s.dug[exit] = 1
          s.path.push(exit)
        }
      }
    })
    return (c, n) => {
      const s = state(n)
      for (let i = 0; i < w * h; i++) c.put(i % w, Math.floor(i / w), s.dug[i] ? '·' : '▒', s.dug[i] ? 0.18 : 0.35, 2)
      const traced = Math.floor(s.path.length * Math.max(0, Math.min(1, (n - 84) / 19)))
      for (let i = 0; i < traced; i++) c.put(s.path[i] % w, Math.floor(s.path[i] / w), '•', 0.8)
      if (n < 84) c.put(s.head % w, Math.floor(s.head / w), '◉', 0.9, 1)
    }
  },
}

/** A red-gold and lapis serpent follows a closed curve, tapering from head to tail. */
const serpent: FrameGen = {
  id: 'serpent',
  label: 'Serpent (mušḫuššu)',
  title: 'mušḫuššu',
  group: GROUP,
  note: 'The mušḫuššu, a serpent-dragon, winds along a looping path in red-gold and lapis scales.',
  colors: [0xd86a3a, 0xffe08a, 0x4a6ad8],
  period: 120,
  still: 20,
  make(w, h) {
    const segments = Math.min(30, Math.max(16, Math.round(w * h / 50)))
    const spacing = 2.6 / segments
    const point = (t: number): [number, number] => [
      (w - 1) / 2 + (w - 5) / 2 * Math.sin(t),
      (h - 1) / 2 + (h - 3) / 2 * Math.sin(t * 2 + Math.PI / 4),
    ]
    return (c, n) => {
      for (let i = segments - 1; i >= 0; i--) {
        const t = TAU * n / 120 - i * spacing
        const [x, y] = point(t)
        const fraction = i / segments
        const ch = i === 0 ? '◉' : fraction < 0.6 ? '●' : fraction < 0.85 ? '•' : '·'
        const slot = i === 0 ? 1 : Math.floor(i / 3) % 2 === 0 ? 0 : 2
        const k = 0.9 - fraction * 0.55
        if (i > 0) {
          const [nx, ny] = point(t + spacing)
          c.line(x, y, nx, ny, ch, k, slot)
        } else {
          c.put(Math.round(x) - 1, y, '▲', 0.65, 1)
          c.put(Math.round(x) + 1, y, '▲', 0.65, 1)
          c.put(x, y, ch, 1, slot)
        }
      }
    }
  },
}

export const GENS: FrameGen[] = [heartbeat, loadingBars, life, labyrinth, serpent]
