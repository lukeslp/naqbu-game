/** Frame generators: tablets and towers. Nabû's signs, a scribe's tablet, a ziggurat, the hours and counting in sixties. */
import { type FrameGen, noise3, slopeChar } from './framegen'

const GROUP = 'Frames: tablets and towers'
const WEDGES = '▼▶◀◢◣◤◥<∇'
const LETTERS = 'ŠšḫṭĀā'

/** Nabû's wedges fall in airy columns, leaving stationary gold trails. */
const nabuSigns: FrameGen = {
  id: 'nabu-signs',
  label: 'Falling cuneiform',
  title: 'Nabû',
  group: GROUP,
  note: 'Columns of wedges fall at their own pace, leaving faint clay-gold trails.',
  colors: [0xd8a85a, 0xffe7a0, 0x8a6a3a],
  period: 96,
  still: 24,
  make(w, h) {
    const columns = Array.from({ length: Math.floor(w / 2) }, (_, i) => ({
      x: 1 + i * 2,
      cycle: noise3(i, h, 1) < 0.7 ? 96 : 48,
      offset: Math.floor(noise3(i, h, 2) * 96),
      length: 4 + Math.floor(noise3(i, h, 3) * 7),
    }))
    return (c, n) => {
      for (const col of columns) {
        // Include an offscreen tail so each head enters and leaves naturally.
        const travel = h + col.length
        const head = Math.floor(((n + col.offset) % col.cycle) * travel / col.cycle)
        for (let y = 0; y < h; y++) {
          const age = head - y
          if (age < 0 || age > col.length) continue
          const seed = noise3(col.x, y, 9)
          const glyph = seed < 0.045
            ? LETTERS[Math.floor(noise3(col.x, y, 10) * LETTERS.length)]
            : WEDGES[Math.floor(seed * WEDGES.length)]
          c.put(col.x, y, glyph, age === 0 ? 1 : 0.75 - 0.55 * age / col.length,
            age === 0 ? 1 : age < col.length / 2 ? 0 : 2)
        }
      }
    }
  },
}

type Mark = { x: number; y: number; ch: string }
// Each entry is one wedge, possibly made from a head and a stem.
const SIGNS: string[][] = [
  ['▼│', '▶─'], ['◀', '▼│', '◢'], ['▶─', '◣'],
  ['▼│', '▼│', '◀'], ['◤', '▶─', '◥'], ['◀', '◀'],
]

/** A stylus presses small clusters of wedges into the ruled face of a clay tablet. */
const tablet: FrameGen = {
  id: 'tablet',
  label: 'Tablet inscribed',
  title: 'ṭuppu',
  group: GROUP,
  note: 'A stylus presses signs into ruled clay, then rests at the end of the last line.',
  colors: [0xffd890, 0xffffff, 0xb08a5a],
  period: 120,
  still: 'last',
  make(w, h) {
    const left = 2
    const right = w - 3
    const bottom = h - 2
    const presses: Mark[][] = []
    for (let y = 2; y + 1 < bottom; y += 3) {
      for (let x = left + 2; x + 3 < right; x += 5) {
        const sign = SIGNS[Math.floor(noise3(x, y, 17) * SIGNS.length)]
        let dx = 0
        for (const wedge of sign) {
          const vertical = wedge === '▼│'
          const marks = [{ x: x + dx, y, ch: wedge[0] }]
          if (wedge.length === 2) marks.push({ x: x + dx + (vertical ? 0 : 1), y: y + (vertical ? 1 : 0), ch: wedge[1] })
          presses.push(marks)
          dx += vertical || wedge.length === 1 ? 1 : 2
        }
      }
    }
    return (c, n) => {
      for (let y = 1; y <= bottom; y++) {
        const inset = y === 1 || y === bottom ? 2 : 0
        for (let x = left + inset; x <= right - inset; x++) {
          c.put(x, y, '░', 0.3, 2)
          if (y > 2 && y < bottom && (y - 1) % 3 === 0 && x > left && x < right) c.put(x, y, '─', 0.25, 2)
        }
      }
      const count = Math.min(presses.length, Math.floor(n * presses.length / 103))
      for (let i = 0; i < count; i++) for (const mark of presses[i]) c.put(mark.x, mark.y, mark.ch, 0.9)
      const current = presses[Math.min(count, presses.length - 1)]
      const tip = current[current.length - 1]
      c.put(Math.min(right - 1, tip.x + 1), tip.y, '/', 0.95, 1)
    }
  },
}

/** Etemenanki rises course by course, with a central stair and a star over its shrine. */
const ziggurat: FrameGen = {
  id: 'ziggurat',
  label: 'Ziggurat built (tier by tier)',
  title: 'Etemenanki',
  group: GROUP,
  note: 'Bricks build a stepped tower; stairs climb to a shrine beneath a gold star.',
  colors: [0xc8945a, 0xfff0b0, 0x8a5a32],
  bright: true,
  period: 120,
  still: 'last',
  make(w, h) {
    const tiers = Math.min(7, Math.floor((h - 3) / 2))
    const height = Math.floor((h - 3) / tiers)
    const base = h - 1
    const cx = Math.floor(w / 2)
    const bricks: (Mark & { slot: number })[] = []
    for (let tier = 0; tier < tiers; tier++) {
      const half = Math.round((w - 4) / 2 * (1 - 0.78 * tier / Math.max(1, tiers - 1)))
      for (let row = 0; row < height; row++) {
        const y = base - tier * height - row
        for (let x = cx - half; x <= cx + half; x++) {
          const stair = Math.abs(x - cx) <= (tier === 0 ? 1 : 0)
          bricks.push({ x, y, ch: stair ? '▲' : row % 2 === 1 ? '▀' : (x + tier) % 2 ? '▓' : '█',
            slot: x > cx + half * 0.5 ? 2 : 0 })
        }
      }
    }
    const top = base - tiers * height
    return (c, n) => {
      const count = Math.min(bricks.length, Math.max(1, Math.floor(n * bricks.length / 101)))
      for (let i = 0; i < count; i++) {
        const brick = bricks[i]
        c.put(brick.x, brick.y, brick.ch, brick.slot === 2 ? 0.4 : 0.5, brick.slot)
      }
      if (n >= 102) c.put(cx, top, '⌂', 0.9)
      if (n >= 103) c.put(cx, top - 1, '✦', 1, 1)
    }
  },
}

/** Sand drains through the neck of a glass that turns over with its filled lower bulb. */
const hourglass: FrameGen = {
  id: 'hourglass',
  label: 'Hourglass (sand)',
  title: 'the hours',
  group: GROUP,
  note: 'Sand drains into a cone, then the glass turns over to begin the hours again.',
  colors: [0xe0c080, 0xffe7a0, 0x8a9ab0],
  period: 120,
  still: 48,
  make(w, h, aspect) {
    const cx = (w - 1) / 2
    const cy = (h - 1) / 2
    const length = cy / aspect
    const radius = Math.min((w - 3) / 2, length * 0.6)
    const neck = 0.6
    return (c, n) => {
      const frame = n % 120
      const turning = Math.max(0, (frame - 107) / 12)
      const angle = turning * Math.PI
      const cos = Math.cos(angle)
      const sin = turning === 1 ? 0 : Math.sin(angle)
      // Gently shrink while turning so the diagonal caps stay within the box.
      const scale = Math.min(1, cx / (Math.abs(cos) * radius + Math.abs(sin) * length),
        cy / aspect / (Math.abs(sin) * radius + Math.abs(cos) * length))
      const drained = Math.min(1, frame / 104)
      const surface = -length * Math.sqrt(1 - drained)
      const coneHeight = length * Math.sqrt(drained)
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const dx = (x - cx) / scale
          const dy = (y - cy) / aspect / scale
          const u = dx * cos + dy * sin
          const v = -dx * sin + dy * cos
          const av = Math.abs(v)
          const au = Math.abs(u)
          const width = neck + (radius - neck) * av / length
          if (av > length + 0.45 / aspect / scale) continue
          if (Math.abs(av - length) < 0.48 / aspect / scale && au <= radius + 0.3) {
            c.put(x, y, turning === 0 || turning === 1 ? '═' : slopeChar(cos, sin), 0.48, 2)
          } else if (av < length && Math.abs(au - width) < 0.65 / scale) {
            const slope = Math.sign(u * v) * (radius - neck) / length
            c.put(x, y, slopeChar(slope * cos - sin, slope * sin + cos), 0.48, 2)
          } else if (au < width - 0.5 && av < length) {
            // At full volume the cone reaches the shoulders; its reflected shape
            // is exactly the initial upper bulb, including the surface texture.
            const bottomSurface = length - coneHeight + au * (1 - drained) * 0.8
            const topSand = v < 0 && v >= surface && drained < 1
            const bottomSand = v > 0 && v >= bottomSurface && drained > 0
            if (topSand || bottomSand) {
              const depth = topSand ? Math.min(v - surface, -v) : Math.min(v - bottomSurface, length - v)
              c.put(x, y, depth < 1 / aspect ? '░' : '▒', 0.5)
            } else if (turning === 0 && drained > 0 && drained < 1 && v >= 0 && au < 0.7) {
              c.put(x, y, (y + Math.floor(frame / 2)) % 3 === 0 ? '│' : '·', 0.48)
            }
          }
        }
      }
    }
  },
}

/** Babylonian wedges count from one to sixty, with the Arabic value beneath them. */
const sixties: FrameGen = {
  id: 'sixties',
  label: 'Counting in sixties',
  title: 'šūši',
  group: GROUP,
  note: 'Babylonian numbers from 1 to 60: corner wedges are tens, upright wedges are ones, and 60 is one wedge again.',
  colors: [0xe8c070, 0xa0a0a0, 0x8a6a3a],
  period: 120,
  still: 72,
  make(w, h) {
    // Big wedges (3 x 3 cells) when the box has room, single-cell wedges otherwise.
    const big = w >= 40 && h >= 16
    const UNIT = big ? ['◥█◤', ' │ ', ' │ '] : ['▼', '│']
    const TEN = big ? [' ◢▀', '◀█ ', ' ◥▄'] : ['◀']
    const gw = big ? 3 : 1
    const gh = big ? 3 : 2
    const px = big ? 4 : 2
    const py = big ? 4 : 3
    const gap = big ? 3 : 2
    const stamp = (x: number, y: number, rows: string[]): Mark[] =>
      rows.flatMap((row, dy) => [...row].flatMap((ch, dx) => (ch === ' ' ? [] : [{ x: x + dx, y: y + dy, ch }])))
    const numeral = (value: number): Mark[][] => {
      const tens = value === 60 ? 0 : Math.floor(value / 10)
      const units = value === 60 ? 1 : value % 10
      const tw = tens ? (Math.min(3, tens) - 1) * px + gw : 0
      const uw = units ? (Math.min(3, units) - 1) * px + gw : 0
      // Sixty is one wedge in the sixties place with an empty ones place after it.
      const span = value === 60 ? gw + gap + gw : tw + (tens && units ? gap : 0) + uw
      const rows = Math.max(Math.ceil(tens / 3), Math.ceil(units / 3))
      const left = Math.floor((w - span) / 2)
      const top = Math.max(0, Math.floor((h - 2 - ((rows - 1) * py + gh)) / 2))
      const marks: Mark[][] = []
      for (let i = 0; i < tens; i++) marks.push(stamp(left + (i % 3) * px, top + Math.floor(i / 3) * py, TEN))
      const ux = left + (tens ? tw + gap : 0)
      for (let i = 0; i < units; i++) marks.push(stamp(ux + (i % 3) * px, top + Math.floor(i / 3) * py, UNIT))
      return marks
    }
    return (c, n) => {
      const value = Math.floor((n % 120) / 2) + 1
      const wedges = numeral(value)
      // The wedge just pressed in shows dimmer for its first frame.
      wedges.forEach((wedge, i) => {
        const fresh = i === wedges.length - 1 && n % 2 === 0
        for (const mark of wedge) c.put(mark.x, mark.y, mark.ch, fresh ? 0.55 : 0.9, fresh ? 2 : 0)
      })
      c.center(h - 1, String(value), 0.5, 1)
    }
  },
}

export const GENS: FrameGen[] = [nabuSigns, tablet, ziggurat, hourglass, sixties]
