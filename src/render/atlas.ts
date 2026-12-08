import * as THREE from 'three'
import { CHARSET, GLYPH_PATHS, POTION_GLYPH, SCROLL_GLYPH, WEDGE_GLYPHS } from '../core/term'

export interface Atlas {
  texture: THREE.CanvasTexture
  /** The same glyphs in the same cells as a hard-edged bitmap font (the 16-color era). */
  pixelTexture: THREE.CanvasTexture
  cols: number
  rows: number
  /** Cell width / height ratio of the terminal font. */
  aspect: number
}

const FONT = 'UmbralTerm'

/** Loads the bundled VT323 terminal face; falls back to the system monospace font. */
export async function loadTerminalFont(): Promise<string> {
  try {
    const face = new FontFace(FONT, `url(${import.meta.env.BASE_URL}fonts/VT323-Regular.ttf)`)
    await face.load()
    document.fonts.add(face)
    return `"${FONT}", monospace`
  } catch {
    return 'monospace'
  }
}

const BOX: Record<string, [boolean, boolean, boolean, boolean, boolean]> = {
  // up, right, down, left, double
  '─': [false, true, false, true, false],
  '│': [true, false, true, false, false],
  '┌': [false, true, true, false, false],
  '┐': [false, false, true, true, false],
  '└': [true, true, false, false, false],
  '┘': [true, false, false, true, false],
  '├': [true, true, true, false, false],
  '┤': [true, false, true, true, false],
  '═': [false, true, false, true, true],
  '║': [true, false, true, false, true],
  '╔': [false, true, true, false, true],
  '╗': [false, false, true, true, true],
  '╚': [true, true, false, false, true],
  '╝': [true, false, false, true, true],
}

function drawBox(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, spec: [boolean, boolean, boolean, boolean, boolean]): void {
  const [up, right, down, left, dbl] = spec
  const t = Math.max(2, Math.round(w * 0.14))
  const cx = x + w / 2
  const cy = y + h / 2
  const lines = dbl ? [-t * 1.1, t * 1.1] : [0]
  const reach = dbl ? t * 1.1 + t / 2 : t / 2
  for (const o of lines) {
    // Horizontal strokes
    if (left || right) {
      const x1 = left ? x : cx - reach
      const x2 = right ? x + w : cx + reach
      ctx.fillRect(x1, cy + o - t / 2, x2 - x1, t)
    }
    // Vertical strokes
    if (up || down) {
      const y1 = up ? y : cy - reach
      const y2 = down ? y + h : cy + reach
      ctx.fillRect(cx + o - t / 2, y1, t, y2 - y1)
    }
  }
}

/** Draws every glyph of CHARSET into a cols-wide grid of cw x ch cells. */
function drawGlyphs(ctx: CanvasRenderingContext2D, fontFamily: string, fontSize: number, cw: number, ch: number, cols: number): void {
  ctx.fillStyle = '#fff'
  ctx.font = `${fontSize}px ${fontFamily}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (let i = 0; i < CHARSET.length; i++) {
    const c = CHARSET[i]
    const x = (i % cols) * cw
    const y = Math.floor(i / cols) * ch
    if (BOX[c]) {
      drawBox(ctx, x, y, cw, ch, BOX[c])
      continue
    }
    switch (c) {
      case '█': ctx.fillRect(x + 1, y + 1, cw - 2, ch - 2); continue
      case '▌': ctx.fillRect(x + 1, y + 1, cw / 2, ch - 2); continue
      case '▐': ctx.fillRect(x + cw / 2, y + 1, cw / 2 - 1, ch - 2); continue
      case '▀': ctx.fillRect(x + 1, y + 1, cw - 2, ch / 2 - 1); continue
      case '▄': ctx.fillRect(x + 1, y + ch / 2, cw - 2, ch / 2 - 1); continue
      case '◆': case '◇': {
        const r = cw * 0.4
        ctx.beginPath()
        ctx.moveTo(x + cw / 2, y + ch / 2 - r)
        ctx.lineTo(x + cw / 2 + r, y + ch / 2)
        ctx.lineTo(x + cw / 2, y + ch / 2 + r)
        ctx.lineTo(x + cw / 2 - r, y + ch / 2)
        ctx.closePath()
        if (c === '◆') ctx.fill()
        else {
          ctx.lineWidth = Math.max(2, cw * 0.12)
          ctx.strokeStyle = '#fff'
          ctx.stroke()
        }
        continue
      }
      case '●': case '○': case '◉': {
        const r = cw * 0.36
        ctx.beginPath()
        ctx.arc(x + cw / 2, y + ch / 2, r, 0, Math.PI * 2)
        if (c === '●') ctx.fill()
        else {
          ctx.lineWidth = Math.max(2, cw * 0.12)
          ctx.strokeStyle = '#fff'
          ctx.stroke()
        }
        if (c === '◉') {
          ctx.beginPath()
          ctx.arc(x + cw / 2, y + ch / 2, r * 0.45, 0, Math.PI * 2)
          ctx.fill()
        }
        continue
      }
      case WEDGE_GLYPHS.lowerRight: case WEDGE_GLYPHS.lowerLeft: case WEDGE_GLYPHS.upperLeft: case WEDGE_GLYPHS.upperRight: {
        // The same inset rectangle as █, cut corner to corner, so a triangle meets a block cleanly.
        const l = x + 1, t = y + 1, r = x + cw - 1, b = y + ch - 1
        const corners: [number, number][] = c === WEDGE_GLYPHS.lowerRight ? [[r, t], [r, b], [l, b]]
          : c === WEDGE_GLYPHS.lowerLeft ? [[l, t], [r, b], [l, b]]
            : c === WEDGE_GLYPHS.upperLeft ? [[l, t], [r, t], [l, b]] : [[l, t], [r, t], [r, b]]
        ctx.beginPath()
        corners.forEach(([px, py], k) => (k ? ctx.lineTo(px, py) : ctx.moveTo(px, py)))
        ctx.closePath()
        ctx.fill()
        continue
      }
      case POTION_GLYPH: case SCROLL_GLYPH: {
        // Picture glyphs (term.ts GLYPH_PATHS): the 10 x 16 path, as large as the cell allows, centered.
        const s = Math.min((cw * 0.92) / 10, (ch * 0.86) / 16)
        ctx.save()
        ctx.translate(x + (cw - 10 * s) / 2, y + (ch - 16 * s) / 2)
        ctx.scale(s, s)
        ctx.fill(new Path2D(GLYPH_PATHS[c]), 'evenodd')
        ctx.restore()
        continue
      }
      case '▓': case '▒': case '░': {
        const step = Math.max(2, Math.round(cw / 6))
        const keep = c === '▓' ? 0.75 : c === '▒' ? 0.5 : 0.25
        for (let py = 0; py < ch; py += step) {
          for (let px = 0; px < cw; px += step) {
            const on = ((px / step + py / step) % 4) / 4 < keep
            if (on) ctx.fillRect(x + px, y + py, step - 1, step - 1)
          }
        }
        continue
      }
    }
    ctx.fillText(c, x + cw / 2, y + ch * 0.54)
  }
}

function texture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(canvas)
  t.flipY = false
  t.colorSpace = THREE.NoColorSpace
  t.generateMipmaps = true
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.magFilter = THREE.LinearFilter
  t.anisotropy = 4
  return t
}

export function buildAtlas(fontFamily: string): Atlas {
  const fontSize = 72
  const probe = document.createElement('canvas').getContext('2d')!
  probe.font = `${fontSize}px ${fontFamily}`
  const cw = Math.ceil(probe.measureText('M').width) + 2
  const ch = Math.ceil(fontSize * 0.98)
  const cols = 16
  const rows = Math.ceil(CHARSET.length / cols)
  const canvas = document.createElement('canvas')
  canvas.width = cols * cw
  canvas.height = rows * ch
  drawGlyphs(canvas.getContext('2d')!, fontFamily, fontSize, cw, ch, cols)

  // The bitmap face: draw at 16 px into 8x16-ish cells, snap every pixel on or off, then
  // scale up without smoothing so each source pixel becomes a crisp block.
  // 28 px: smaller sources (16, 20) lose the middle strokes of M and W when snapped to pixels.
  const small = 28
  const sw = Math.max(6, Math.round((cw * small) / fontSize))
  const sh = Math.max(12, Math.round((ch * small) / fontSize))
  const tiny = document.createElement('canvas')
  tiny.width = cols * sw
  tiny.height = rows * sh
  const tctx = tiny.getContext('2d')!
  drawGlyphs(tctx, fontFamily, small, sw, sh, cols)
  const img = tctx.getImageData(0, 0, tiny.width, tiny.height)
  for (let i = 3; i < img.data.length; i += 4) img.data[i] = img.data[i] >= 100 ? 255 : 0
  tctx.putImageData(img, 0, 0)
  const pixel = document.createElement('canvas')
  pixel.width = canvas.width
  pixel.height = canvas.height
  const pctx = pixel.getContext('2d')!
  pctx.imageSmoothingEnabled = false
  for (let i = 0; i < CHARSET.length; i++) {
    const cx = i % cols
    const cy = Math.floor(i / cols)
    pctx.drawImage(tiny, cx * sw, cy * sh, sw, sh, cx * cw, cy * ch, cw, ch)
  }
  return { texture: texture(canvas), pixelTexture: texture(pixel), cols, rows, aspect: cw / ch }
}
