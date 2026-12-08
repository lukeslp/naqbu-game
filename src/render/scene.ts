import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { COLS, ROWS, glyphIndex, type Term } from '../core/term'
import type { Presentation } from '../game/game'
import { MONSTERS } from '../game/data/monsters'
import type { Atlas } from './atlas'
import {
  IN_PLACE_STYLES, MORPH_EASES, MORPH_STYLES, MORPH_TIMING, maskOf, matchCells, matchInPlace, maxDistance, onlyMasked, rectCenter, timingSpan, wholeGrid,
  type MorphEase, type MorphRect, type MorphStyle,
} from './morph'
import { FlashBudget } from './flash'
import { DEFAULT_TUNING, cameraFov, tiltVector, type ViewTuning } from './tuning'
import { stepDream } from './dream'
import { SHEET_GLYPHS } from '../anim/sheet'
import { ease, hash1 } from '../anim/layer'
import { DRIFT, RELIEF_DRIFT_TURN, SWELL, driftAt, swellAt, swellPeaks, waterAt } from './swell'
import {
  BG_FRAG, CRT_FRAG, GLYPH_FRAG, GLYPH_VERT, PANEL_FRAG, PANEL_VERT,
  PARTICLE_FRAG, PARTICLE_VERT, VOID_FRAG,
} from './shaders'

const N = COLS * ROWS
const MAX_PARTICLES = 900
/** The boss's letter, drawn huge behind the glass while he is in view. */
const BOSS_GLYPH = MONSTERS.find(m => m.flags?.includes('boss'))?.glyph ?? '?'
const EXTRUDE_SLICES = 8
const AXIS_X = new THREE.Vector3(1, 0, 0)
const AXIS_Y = new THREE.Vector3(0, 1, 0)
const ZERO2 = new THREE.Vector2()

interface Particle {
  x: number; y: number; z: number
  vx: number; vy: number; vz: number
  life: number; max: number; delay: number
  glyph: number; r: number; g: number; b: number
  scale: number; rot: number; spin: number; gravity: number
}

const hex = (c: number) => new THREE.Color(((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255)

export interface Theme {
  voidA: number
  voidB: number
  wall: number
}

/** An optional background owned by a preview; the game keeps its original void shader. */
export interface SceneBackground {
  fragmentShader: string
  uniforms: Record<string, { value: unknown }>
  update(dt: number, live: number, still: boolean): void
  dispose(): void
}

type SceneMargin = TerminalScene['margin']

export class TerminalScene {
  readonly renderer: THREE.WebGLRenderer
  /** Everything behind the glass: a still abyss, the giant, and the panel. */
  readonly scene = new THREE.Scene()
  /** The terminal text and its particles, composited after the background effects so they stay crisp. */
  readonly fg = new THREE.Scene()
  readonly camera = new THREE.PerspectiveCamera(26, 1, 0.1, 400)
  readonly cellW = 1
  readonly cellH: number
  intensity = 1
  /** Plain, still glyphs on black, without the glass or a depth's distortions. */
  cleanDisplay = false
  /**
   * A reading screen is up: the depth keeps its look (era, colors, the boss behind the glass), while
   * camera motion, lenses, flashes and the place's events ease to rest so the text holds still.
   */
  tabletDisplay = false
  /** The lab's Cedar Forest ground: still moss and needles beneath the map. */
  cedarFloor = false
  /** Still windblown grain beneath the Road of No Return and the lab's Sand drift look. */
  sandFloor = false
  /** Lab-only view tuning (parallax, layers, lens, screen look, morph style); the defaults draw what the game draws. */
  readonly tuning: ViewTuning = { ...DEFAULT_TUNING }
  /** Renderer themes, each on or off: the lab's palace relief and Dumuzi's dream (150, 350 and 500 ft). */
  readonly themes = { relief: false, dream: false }
  /** The palace relief: height per layer number, how close the camera comes (0..1), and the most the view turns (degrees). */
  readonly relief = { gap: 4.2, close: 0.7, turn: RELIEF_DRIFT_TURN }
  private reliefAmt = 0
  private dreamAmt = 0
  /** Dumuzi's dream: seconds each wall has been out of the light, and how far it has slumped. */
  private dreamDark = new Float32Array(N)
  private dreamLive = false
  /** Cells in the hero's light (1) for the dream; null counts everything as lit. */
  private litMask: ArrayLike<number> | null = null
  /** The view's turn toward the mouse or tilt (-1..1), the last pointer move, and the phone's pose. */
  private orbit = new THREE.Vector2()
  private lastPointer = -Infinity
  private tiltRaw: [number, number] | null = null
  private tiltBase: [number, number] | null = null
  private tiltNow = new THREE.Vector2()
  private tiltAngle = 0
  /**
   * A swell in progress (swell.ts): when it started and how long it lasts (performance.now ms), its
   * strength, the axis it rocks along (y up), whether it tips the map, and the far points reported.
   */
  private swellNow: { t0: number; dur: number; amp: number; ax: number; ay: number; heavy: boolean; peaks: number } | null = null
  /** A drift (swell.ts): 1 where the place has one (100 ft), 0 elsewhere; it eases in and out. */
  drift = 0
  private driftAmt = 0
  /** Called at each far point of a swell's rock that tips the map, with the way it leans (y up); the host slides things. */
  onSwellPeak: ((dx: number, dy: number) => void) | null = null
  /** Brief lenses a spell puts on the glass (pulseLens): terminal cell, peak strength, start and length in seconds. */
  private lensPulses: { cx: number; cy: number; s: number; t0: number; dur: number }[] = []
  /** Fill the window instead of fitting it (the title page's full-bleed sheet); eases like the frame. */
  cover = false
  /** The frame cuts to its place instead of gliding: calm visuals, a reduced-motion setting, or a drag. */
  cutMotion = false
  /** An audition can pause swells and lenses. Flash safety and pointer activity keep real time. */
  effectClock: (() => number) | null = null
  private effectNow(): number { return this.effectClock?.() ?? performance.now() }
  /**
   * Stretch the terminal's glass to fill the whole window, wherever the frame puts the letters (a
   * portrait phone's title, so the splash fills the screen instead of floating in black).
   */
  fillGlass = false
  private glassFill = 0
  private panel!: THREE.Mesh
  private coverNow = 0
  private composer: EffectComposer
  private bloom: UnrealBloomPass
  private crt: ShaderPass
  private bg: ShaderPass
  private glyphGeo: THREE.InstancedBufferGeometry
  private glyphMat: THREE.ShaderMaterial
  private panelMat: THREE.ShaderMaterial
  private voidMat: THREE.ShaderMaterial
  private particleGeo: THREE.InstancedBufferGeometry
  private particles: Particle[] = []
  private giant: THREE.Mesh
  private giantMat: THREE.ShaderMaterial
  private attrs: Record<'glyph' | 'color' | 'alpha' | 'layer' | 'flags' | 'born' | 'from' | 'fromGlyph' | 'fromColor' | 'slump' | 'here', THREE.InstancedBufferAttribute>
  /** The screen a morph starts from, waiting for the next frame to know where it goes. */
  private morphFrom: { glyph: Float32Array; color: Float32Array; seconds: number; style: MorphStyle; ease: MorphEase; rect: MorphRect | null; cells: readonly MorphRect[] | null; center: [number, number] | null } | null = null
  private morphT = -1
  private morphLen = 0.5
  /** Lab audition keeps the prepared letters available even after seeking to the end. */
  private morphPrepared = false
  private morphSource: { glyph: Float32Array; color: Float32Array } | null = null
  private morphProgress: number | null = null
  private morphTime: number | null = null
  private lastRenderTime = 0
  private auditionTime = 0
  /** The cells the running morph changes (1); the whole terminal unless a box narrowed it. */
  private morphMask: Uint8Array = new Uint8Array(COLS * ROWS).fill(1)
  /** 0 while the map is live, 1 on a still reading screen: camera motion and events ease between. */
  private stillAmt = 0
  /** Last frame's glyphs, to spot cells that were blank and are now drawn (the 50 ft draw-in). */
  private prevGlyph = new Float32Array(N)
  /** The terminal's glyph indices as a texture, so a wall can draw its neighbors (450 ft). */
  private termTex: THREE.DataTexture
  private termData = new Uint8Array(N)
  private pAttrs: Record<'pos' | 'glyph' | 'color' | 'sr', THREE.InstancedBufferAttribute>
  private mouse = new THREE.Vector2()
  private frameTarget = { x0: 0, y0: 0, x1: COLS, y1: ROWS }
  private frameNow = { x0: 0, y0: 0, x1: COLS, y1: ROWS }
  private band = { top: 0, bottom: 0, left: 0, right: 0 }
  private rowNow = ROWS / 2
  private viewport = new THREE.Vector2(1, 1)
  private mouseSmooth = new THREE.Vector2()
  private shake = 0
  private hurt = 0
  private glitch = 0
  private flash = 0
  private transition = 0
  private power = 1
  private powerTarget = 1
  private chaos = 0
  /** Rendering era, 0..10: follows the depth so each level looks one generation newer. */
  private era = 0
  private resolve = 0
  private chaosTarget = 0
  private eye = 0
  private emberTimer = 0
  private voidA = new THREE.Color(0x0a1410)
  private voidB = new THREE.Color(0x14241c)
  private voidATarget = new THREE.Color(0x0a1410)
  private voidBTarget = new THREE.Color(0x14241c)
  private giantPos = new THREE.Vector3()
  private giantAlpha = 0
  /** Last cell of each moving glyph (player 0, monsters by uid), for the 400 ft afterimages. */
  private moverAt = new Map<number, [number, number]>()
  private lastArrival = -Infinity
  private hurtTarget = 0

  private readonly inputEvents = new AbortController()

  /** Defaults keep game behavior; companion stages may share flash safety and own their pointer surface. */
  constructor(readonly canvas: HTMLCanvasElement, readonly atlas: Atlas, private readonly flashes = new FlashBudget(), inputRoot?: HTMLElement, private readonly background?: SceneBackground) {
    this.cellH = 1 / atlas.aspect
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace
    this.renderer.setClearColor(0x000000, 1)
    const atlasGrid = new THREE.Vector2(atlas.cols, atlas.rows)
    const cellSize = new THREE.Vector2(this.cellW, this.cellH)

    // Background void, far behind the glass.
    this.voidMat = new THREE.ShaderMaterial({
      vertexShader: PANEL_VERT, fragmentShader: background?.fragmentShader ?? VOID_FRAG, depthWrite: false,
      uniforms: { uChaos: { value: 0 }, uEye: { value: 0 }, uA: { value: this.voidA }, uB: { value: this.voidB }, ...background?.uniforms },
    })
    const voidMesh = new THREE.Mesh(new THREE.PlaneGeometry(COLS * 4.2, ROWS * this.cellH * 4.2), this.voidMat)
    voidMesh.position.z = -110
    voidMesh.renderOrder = -10
    this.scene.add(voidMesh)

    // One quad, shared by every glyph-drawing mesh.
    const base = new THREE.PlaneGeometry(this.cellW, this.cellH)

    // The giant behind the glass (the boss's true size).
    this.giantMat = new THREE.ShaderMaterial({
      vertexShader: PARTICLE_VERT, fragmentShader: PARTICLE_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uAtlas: { value: atlas.texture }, uAtlasGrid: { value: atlasGrid } },
    })
    const giantGeo = new THREE.InstancedBufferGeometry()
    giantGeo.index = base.index
    giantGeo.setAttribute('position', base.getAttribute('position'))
    giantGeo.setAttribute('uv', base.getAttribute('uv'))
    giantGeo.setAttribute('aPos', new THREE.InstancedBufferAttribute(new Float32Array(3), 3))
    giantGeo.setAttribute('aGlyph', new THREE.InstancedBufferAttribute(new Float32Array([glyphIndex(BOSS_GLYPH)]), 1))
    giantGeo.setAttribute('aColor', new THREE.InstancedBufferAttribute(new Float32Array([0.08, 0.52, 0.76, 0]), 4))
    giantGeo.setAttribute('aScaleRot', new THREE.InstancedBufferAttribute(new Float32Array([22, 0]), 2))
    giantGeo.instanceCount = 1
    this.giant = new THREE.Mesh(giantGeo, this.giantMat)
    this.giant.frustumCulled = false
    this.giant.renderOrder = -6
    this.scene.add(this.giant)

    // Terminal glass.
    this.panelMat = new THREE.ShaderMaterial({
      vertexShader: PANEL_VERT, fragmentShader: PANEL_FRAG, transparent: true, depthWrite: false,
      uniforms: {
        uTime: { value: 0 }, uChaos: { value: 0 }, uIntensity: { value: 1 }, uEra: { value: 0 }, uTint: { value: new THREE.Color(0x203020) }, uRelief: { value: 0 },
        uSize: { value: new THREE.Vector2(COLS * this.cellW + 3, ROWS * this.cellH + 2) },
        uCedarFloor: { value: 0 },
        uSandFloor: { value: 0 },
        uFill: { value: 0 },
      },
    })
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(COLS * this.cellW + 3, ROWS * this.cellH + 2), this.panelMat)
    panel.position.z = -0.6
    panel.renderOrder = -5
    this.scene.add(panel)
    this.panel = panel

    // Glyph grid.
    this.glyphGeo = new THREE.InstancedBufferGeometry()
    this.glyphGeo.index = base.index
    this.glyphGeo.setAttribute('position', base.getAttribute('position'))
    this.glyphGeo.setAttribute('uv', base.getAttribute('uv'))
    const cells = new Float32Array(N * 2)
    for (let i = 0; i < N; i++) {
      cells[i * 2] = i % COLS
      cells[i * 2 + 1] = Math.floor(i / COLS)
    }
    this.glyphGeo.setAttribute('aCell', new THREE.InstancedBufferAttribute(cells, 2))
    const mk = (n: number) => new THREE.InstancedBufferAttribute(new Float32Array(N * n), n).setUsage(THREE.DynamicDrawUsage)
    this.attrs = { glyph: mk(1), color: mk(3), alpha: mk(1), layer: mk(1), flags: mk(1), born: mk(1), from: mk(2), fromGlyph: mk(1), fromColor: mk(3), slump: mk(1), here: mk(1) }
    this.attrs.born.array.fill(-100)
    this.attrs.here.array.fill(1)
    this.glyphGeo.setAttribute('aGlyph', this.attrs.glyph)
    this.glyphGeo.setAttribute('aColor', this.attrs.color)
    this.glyphGeo.setAttribute('aAlpha', this.attrs.alpha)
    this.glyphGeo.setAttribute('aLayer', this.attrs.layer)
    this.glyphGeo.setAttribute('aFlags', this.attrs.flags)
    this.glyphGeo.setAttribute('aBorn', this.attrs.born)
    this.glyphGeo.setAttribute('aFrom', this.attrs.from)
    this.glyphGeo.setAttribute('aFromGlyph', this.attrs.fromGlyph)
    this.glyphGeo.setAttribute('aFromColor', this.attrs.fromColor)
    this.glyphGeo.setAttribute('aSlump', this.attrs.slump)
    this.glyphGeo.setAttribute('aMorphHere', this.attrs.here)
    this.termTex = new THREE.DataTexture(this.termData, COLS, ROWS, THREE.RedFormat, THREE.UnsignedByteType)
    this.termTex.magFilter = THREE.NearestFilter
    this.termTex.minFilter = THREE.NearestFilter
    this.termTex.needsUpdate = true
    this.glyphGeo.instanceCount = N
    const attract = Array.from({ length: 6 }, () => new THREE.Vector3())
    const uniforms = () => ({
      uAtlas: { value: atlas.texture }, uAtlasGrid: { value: atlasGrid }, uCellSize: { value: cellSize }, uGrid: { value: new THREE.Vector2(COLS, ROWS) },
      uTime: { value: 0 }, uChaos: { value: 0 }, uDepth: { value: 0.2 }, uIntensity: { value: 1 }, uCleanDisplay: { value: 0 }, uPlayer: { value: new THREE.Vector2(40, 15) },
      uTransition: { value: 0 }, uAttract: { value: attract }, uEra: { value: 0 }, uViewport: { value: this.viewport },
      uAtlasPx: { value: atlas.pixelTexture }, uPixelFont: { value: 0 }, uPass: { value: 0 }, uSlice: { value: 0 },
      uBoss: { value: new THREE.Vector3() }, uMorph: { value: -1 }, uMorphTime: { value: -1 }, uTerm: { value: this.termTex }, uWallGlyph: { value: glyphIndex('#') },
      uTexel: { value: new THREE.Vector2(1 / atlas.texture.image.width, 1 / atlas.texture.image.height) },
      uMorphStyle: { value: 0 }, uMorphEase: { value: 0 }, uMorphCenter: { value: new THREE.Vector3(40, 15, 40) },
      uMorphW: { value: new THREE.Vector4() }, uMorphW2: { value: new THREE.Vector2(0, 1) }, uMorphRect: { value: new THREE.Vector4(0, 0, COLS - 1, ROWS - 1) },
      uLayerGap: { value: 0 }, uRestCam: { value: new THREE.Vector3() },
      uDream: { value: 0 }, uRelief: { value: 0 }, uSliceStep: { value: 0.3 }, uSliceGlyph: { value: glyphIndex('█') },
    })
    this.glyphMat = new THREE.ShaderMaterial({ vertexShader: GLYPH_VERT, fragmentShader: GLYPH_FRAG, transparent: true, depthWrite: false, uniforms: uniforms() })
    const glyphs = new THREE.Mesh(this.glyphGeo, this.glyphMat)
    glyphs.frustumCulled = false
    glyphs.renderOrder = 0
    this.fg.add(glyphs)
    // Extra passes over the same glyphs: shadows (300 ft) and extrusion slices (150 ft). They share
    // every uniform object with the main pass except which pass and slice they draw, and draw first.
    const pass = (passId: number, slice: number, order: number) => {
      const mat = new THREE.ShaderMaterial({
        vertexShader: GLYPH_VERT, fragmentShader: GLYPH_FRAG, transparent: true, depthWrite: false,
        uniforms: { ...this.glyphMat.uniforms, uPass: { value: passId }, uSlice: { value: slice } },
      })
      const mesh = new THREE.Mesh(this.glyphGeo, mat)
      mesh.frustumCulled = false
      mesh.renderOrder = order
      this.fg.add(mesh)
    }
    pass(2, 0, -30)
    for (let i = EXTRUDE_SLICES; i >= 1; i--) pass(1, i, -20 + EXTRUDE_SLICES - i)
    // Foreground particles.
    this.particleGeo = new THREE.InstancedBufferGeometry()
    this.particleGeo.index = base.index
    this.particleGeo.setAttribute('position', base.getAttribute('position'))
    this.particleGeo.setAttribute('uv', base.getAttribute('uv'))
    const pk = (n: number) => new THREE.InstancedBufferAttribute(new Float32Array(MAX_PARTICLES * n), n).setUsage(THREE.DynamicDrawUsage)
    this.pAttrs = { pos: pk(3), glyph: pk(1), color: pk(4), sr: pk(2) }
    this.particleGeo.setAttribute('aPos', this.pAttrs.pos)
    this.particleGeo.setAttribute('aGlyph', this.pAttrs.glyph)
    this.particleGeo.setAttribute('aColor', this.pAttrs.color)
    this.particleGeo.setAttribute('aScaleRot', this.pAttrs.sr)
    this.particleGeo.instanceCount = 0
    const pMesh = new THREE.Mesh(this.particleGeo, new THREE.ShaderMaterial({
      vertexShader: PARTICLE_VERT, fragmentShader: PARTICLE_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uAtlas: { value: atlas.texture }, uAtlasGrid: { value: atlasGrid } },
    }))
    pMesh.frustumCulled = false
    pMesh.renderOrder = 5
    this.fg.add(pMesh)

    // Post-processing, in the order games use so the HUD is never caught in the effects:
    // background -> background-only era effects (and trails) -> the terminal text on top ->
    // a gentle glow over everything -> the screen finish (curvature, scanlines, palette, reveals).
    this.composer = new EffectComposer(this.renderer)
    this.composer.addPass(new RenderPass(this.scene, this.camera))
    this.bg = new ShaderPass({
      uniforms: {
        tDiffuse: { value: null }, uTime: { value: 0 }, uEra: { value: 0 }, uIntensity: { value: 1 }, uEvent: { value: 0 },
        uPlayer: { value: new THREE.Vector2(0.5, 0.5) }, uAspect: { value: 1 },
      },
      vertexShader: PANEL_VERT,
      fragmentShader: BG_FRAG,
    })
    this.composer.addPass(this.bg)
    const fgPass = new RenderPass(this.fg, this.camera)
    fgPass.clear = false
    // The terminal is always in front: depth left by the background must never hide it.
    fgPass.clearDepth = true
    this.composer.addPass(fgPass)
    // A faint phosphor edge, not a haze: only the brightest strokes bloom, and only a little.
    this.bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.2, 0.25, 0.62)
    this.composer.addPass(this.bloom)
    this.crt = new ShaderPass({
      uniforms: {
        tDiffuse: { value: null }, uTime: { value: 0 }, uChaos: { value: 0 }, uIntensity: { value: 1 }, uGlitch: { value: 0 }, uHurt: { value: 0 },
        uFlash: { value: 0 }, uPower: { value: 1 }, uCurve: { value: 0.22 }, uVignette: { value: 1 }, uCleanDisplay: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) },
        uEra: { value: 0 }, uResolve: { value: 0 }, uPlayer: { value: new THREE.Vector2(0.5, 0.5) }, uAspect: { value: 1 }, uPixelRatio: { value: 1 }, uEvent: { value: 0 },
        uLens: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) }, uLook: { value: 0 }, uLookMix: { value: 1 },
      },
      vertexShader: PANEL_VERT,
      fragmentShader: CRT_FRAG,
    })
    this.composer.addPass(this.crt)

    const signal = this.inputEvents.signal
    window.addEventListener('resize', () => this.resize(), { signal })
    // The view leans toward the pointer: the camera swings the other way, so the raised layers
    // (walls, items, monsters, you) follow the cursor across the floor, as a card tilts toward it.
    const pointer = (event: Event) => {
      const e = event as PointerEvent
      const bounds = inputRoot?.getBoundingClientRect()
      this.mouse.set(-(((e.clientX - (bounds?.left ?? 0)) / (bounds?.width || this.viewport.x)) * 2 - 1), ((e.clientY - (bounds?.top ?? 0)) / (bounds?.height || this.viewport.y)) * 2 - 1)
      this.lastPointer = performance.now()
    }
    ;(inputRoot ?? window).addEventListener('pointermove', pointer, { signal })
    // Phone tilt steers the view when the lab turns it on (iOS asks permission first).
    window.addEventListener('deviceorientation', e => {
      if (!this.tuning.tilt || e.gamma === null || e.beta === null) return
      this.tiltRaw = [e.gamma, e.beta]
    }, { signal })
    this.resize()
  }

  /** A discarded preview releases its listeners and GPU resources. */
  dispose(): void {
    this.inputEvents.abort()
    this.background?.dispose()
    for (const root of [this.scene, this.fg]) root.traverse(object => {
      const mesh = object as THREE.Mesh
      mesh.geometry?.dispose()
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      for (const material of materials) material?.dispose()
    })
    this.composer.dispose(); this.renderer.dispose(); this.renderer.forceContextLoss()
  }

  resize(): void {
    // The canvas as laid out, not the window: after a rotation iOS can report the window's old
    // size for a moment, and taps would then land on the wrong cells.
    const box = this.renderer.domElement.getBoundingClientRect()
    const w = Math.round(box.width) || window.innerWidth
    const h = Math.round(box.height) || window.innerHeight
    this.renderer.setSize(w, h, false)
    this.composer.setSize(w, h)
    this.bloom.resolution.set(w / 2, h / 2)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    const pr = this.renderer.getPixelRatio()
    ;(this.crt.uniforms.uRes.value as THREE.Vector2).set(w * pr, h * pr)
    this.viewport.set(w, h)
    this.crt.uniforms.uAspect.value = w / h
    this.crt.uniforms.uPixelRatio.value = pr
    this.bg.uniforms.uAspect.value = w / h
  }

  /**
   * Frames part of the terminal. A portrait phone frames a window of the map, or a menu's box,
   * inside the band between its strips. A desktop, zoomed in, frames a window of the whole
   * terminal. `null` is the whole terminal on the whole screen. The band may also leave room at
   * the sides (the effects lab's side panel); left and right default to 0.
   */
  setFrame(frame: { x0: number; y0: number; x1: number; y1: number } | null, band: { top: number; bottom: number; left?: number; right?: number } = { top: 0, bottom: 0 }, fit?: { centerRow: number; minRow: number; maxRow: number }): void {
    this.frameTarget = frame ?? { x0: 0, y0: 0, x1: COLS, y1: ROWS }
    this.band = { top: band.top, bottom: band.bottom, left: band.left ?? 0, right: band.right ?? 0 }
    this.fitWidth = fit ?? null
  }

  /** When set, the frame's width alone sets the zoom, and the view centers on this row. */
  private fitWidth: { centerRow: number; minRow: number; maxRow: number } | null = null

  /**
   * The terminal cells on screen once the camera settles on its frame: the frame itself, or on a
   * phone (where the width sets the zoom) the rows that fit the band around its center row. A
   * small frame near the hero keeps inside this, so it is never cut off.
   */
  visibleCells(): { x0: number; y0: number; x1: number; y1: number } {
    const f = this.frameTarget
    if (!this.fitWidth) return { ...f }
    const tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))
    const bandFrac = Math.max(0.2, (this.viewport.y - this.band.top - this.band.bottom) / this.viewport.y)
    const bandFracW = Math.max(0.2, (this.viewport.x - this.band.left - this.band.right) / this.viewport.x)
    const halfW = ((f.x1 - f.x0) * this.cellW) / 2 + 0.24
    const d = halfW / (tan * this.camera.aspect * bandFracW)
    const halfRows = (tan * d * bandFrac) / this.cellH
    const { centerRow: want, minRow, maxRow } = this.fitWidth
    const c = maxRow - minRow <= halfRows * 2 ? (minRow + maxRow) / 2 : Math.max(minRow + halfRows, Math.min(maxRow - halfRows, want))
    return { x0: f.x0, x1: f.x1, y0: c - halfRows, y1: c + halfRows }
  }

  /** Distance at which the current frame fits the band. */
  private fitDistance(): number {
    const tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))
    const f = this.frameNow
    const pad = this.band.top || this.band.bottom || this.band.left || this.band.right ? 0.2 : 1.0
    const halfH = ((f.y1 - f.y0) * this.cellH) / 2 + pad
    const halfW = ((f.x1 - f.x0) * this.cellW) / 2 + pad * 1.2
    const bandFrac = Math.max(0.2, (this.viewport.y - this.band.top - this.band.bottom) / this.viewport.y)
    const bandFracW = Math.max(0.2, (this.viewport.x - this.band.left - this.band.right) / this.viewport.x)
    if (this.fitWidth) return halfW / (tan * this.camera.aspect * bandFracW)
    const byH = halfH / (tan * bandFrac)
    const byW = halfW / (tan * this.camera.aspect * bandFracW)
    // Contain fits the whole terminal; cover fills the window and crops whichever side overflows.
    return Math.max(byH, byW) + (Math.min(byH, byW) - Math.max(byH, byW)) * this.coverNow
  }

  setTheme(t: Theme): void {
    this.voidATarget.set(t.voidA)
    this.voidBTarget.set(t.voidB)
  }

  // ── Events from the game ──────────────────────────────────────────────────────────
  levelTransition(): void {
    if (this.morphProgress !== null) return
    this.transition = 1
    this.resolve = 1
    // The arrival flash, at most once a second and within the flash budget.
    const now = performance.now()
    if (now - this.lastArrival > 1000 && this.flashes.take(now)) {
      this.flash = 0.35
      this.glitch = 0.6
    }
    this.lastArrival = now
  }

  /**
   * Being hit: the red tint rises over ~80 ms toward a target and fades slowly, so blows traded
   * several times a second hold a steady tint instead of flickering it on and off.
   */
  hurtPulse(amount: number): void {
    if (this.morphProgress !== null) return
    this.hurtTarget = Math.min(0.75, Math.max(this.hurtTarget, this.hurt) + 0.25 + amount * 1.5)
    this.shake = Math.min(1.2, this.shake + 0.35 + amount * 3)
    if (this.flashes.take(performance.now())) this.glitch = Math.min(1, this.glitch + amount * 2)
  }

  glitchPulse(v = 1): void {
    if (this.morphProgress !== null) return
    if (!this.flashes.take(performance.now())) return
    this.glitch = Math.min(1.5, this.glitch + v)
  }

  flashPulse(v = 0.6): void {
    if (this.morphProgress !== null) return
    if (!this.flashes.take(performance.now())) return
    this.flash = Math.max(this.flash, v)
  }

  powerCycle(): void {
    if (this.morphProgress !== null) return
    this.power = 0.01
    this.powerTarget = 1
  }

  /**
   * The title's field of script, carried past the terminal into the margins of a tall phone or a
   * wide screen (formSheet draws the field inside it). Each margin cell holds a dim mark that comes
   * loose when the sheet's wave, still spreading outward from the same center, reaches it, and
   * falls away fading, so the whole screen forms the page and is left clean.
   */
  private margin: {
    geo: THREE.InstancedBufferGeometry
    attrs: { pos: THREE.InstancedBufferAttribute; glyph: THREE.InstancedBufferAttribute; color: THREE.InstancedBufferAttribute; sr: THREE.InstancedBufferAttribute }
    cells: Int16Array
    arrive: Float32Array
    pull: Float32Array
    t0: number
    rgb: [number, number, number]
  } | null = null

  /** Start the margin field with the title sheet (same span, color and center row as formSheet). */
  startMarginSheet(opts: { seconds?: number; color?: number; centerRow?: number } = {}): void {
    if (this.morphProgress !== null) return
    const m = this.margin ?? this.buildMargin()
    const span = opts.seconds ?? 2.6
    const cy = opts.centerRow ?? 9
    const pass = 0.45
    // The terminal's own letters take their hex as is; THREE.Color would convert it from sRGB to
    // linear, and with this renderer's linear output the margin script came out several times fainter.
    const c = hex(opts.color ?? 0x2e6a46)
    m.rgb = [c.r, c.g, c.b]
    for (let k = 0; k < m.arrive.length; k++) {
      const x = m.cells[k * 2]
      const y = m.cells[k * 2 + 1]
      // The sheet's own ring, unclamped: past the terminal's edge the wave keeps going.
      const d = Math.hypot((x - COLS / 2) / (COLS / 2), ((y - cy) * 2) / (COLS / 2)) / 1.25
      m.arrive[k] = 0.15 + d * (span - pass - 0.15) + (hash1(k * 3.7 + 0.5) - 0.5) * 0.18
      ;(m.attrs.glyph.array as Float32Array)[k] = SHEET_GLYPHS[Math.floor(hash1(k * 1.31 + 0.25) * SHEET_GLYPHS.length)]
      m.pull[k] = 26 * (0.7 + 0.6 * hash1(k * 5.3 + 0.75))
    }
    m.attrs.glyph.needsUpdate = true
    // Started on the next frame, on the clock render() is given (the sheet's own).
    m.t0 = -2
  }

  /** End the margin field at once (a key, a button, calm). */
  stopMarginSheet(): void {
    if (!this.margin) return
    this.margin.t0 = -1
    this.margin.geo.instanceCount = 0
  }

  private buildMargin(): NonNullable<SceneMargin> {
    // Wide enough for a phone held upright or a cinema-shaped window.
    const [mx, my] = [26, 22]
    const list: number[] = []
    for (let y = -my; y < ROWS + my; y++) for (let x = -mx; x < COLS + mx; x++) if (x < 0 || x >= COLS || y < 0 || y >= ROWS) list.push(x, y)
    const n = list.length / 2
    const base = new THREE.PlaneGeometry(this.cellW, this.cellH)
    const geo = new THREE.InstancedBufferGeometry()
    geo.index = base.index
    geo.setAttribute('position', base.getAttribute('position'))
    geo.setAttribute('uv', base.getAttribute('uv'))
    const pk = (k: number) => new THREE.InstancedBufferAttribute(new Float32Array(n * k), k).setUsage(THREE.DynamicDrawUsage)
    const attrs = { pos: pk(3), glyph: pk(1), color: pk(4), sr: pk(2) }
    geo.setAttribute('aPos', attrs.pos)
    geo.setAttribute('aGlyph', attrs.glyph)
    geo.setAttribute('aColor', attrs.color)
    geo.setAttribute('aScaleRot', attrs.sr)
    geo.instanceCount = 0
    const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      vertexShader: PARTICLE_VERT, fragmentShader: PARTICLE_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uAtlas: { value: this.atlas.texture }, uAtlasGrid: { value: new THREE.Vector2(this.atlas.cols, this.atlas.rows) } },
    }))
    mesh.frustumCulled = false
    mesh.renderOrder = -1
    this.fg.add(mesh)
    this.margin = { geo, attrs, cells: Int16Array.from(list), arrive: new Float32Array(n), pull: new Float32Array(n), t0: -1, rgb: [0, 0, 0] }
    return this.margin
  }

  private stepMargin(time: number): void {
    const m = this.margin
    if (!m || m.t0 === -1) return
    if (m.t0 === -2) m.t0 = time
    const t = time - m.t0
    const fade = ease(Math.min(1, t / 0.35))
    const fall = 1.1
    const pos = m.attrs.pos.array as Float32Array
    const col = m.attrs.color.array as Float32Array
    const sr = m.attrs.sr.array as Float32Array
    let live = 0
    for (let k = 0; k < m.arrive.length; k++) {
      const since = t - m.arrive[k]
      let drop = 0
      let a = 0.85 * fade
      if (since > 0) {
        if (since >= fall) {
          col[k * 4 + 3] = 0
          continue
        }
        // Loose: it falls, gathering speed, and fades.
        drop = 0.5 * m.pull[k] * since * since
        a *= (1 - since / fall) ** 2
      }
      live++
      const w = this.cellToWorld(m.cells[k * 2], m.cells[k * 2 + 1] + drop)
      pos[k * 3] = w.x
      pos[k * 3 + 1] = w.y
      pos[k * 3 + 2] = w.z
      col[k * 4] = m.rgb[0]
      col[k * 4 + 1] = m.rgb[1]
      col[k * 4 + 2] = m.rgb[2]
      col[k * 4 + 3] = a
      sr[k * 2] = 1
      sr[k * 2 + 1] = 0
    }
    m.geo.instanceCount = m.arrive.length
    m.attrs.pos.needsUpdate = true
    m.attrs.color.needsUpdate = true
    m.attrs.sr.needsUpdate = true
    if (!live) this.stopMarginSheet()
  }

  private cellToWorld(x: number, y: number, z = 0): THREE.Vector3 {
    return new THREE.Vector3((x - COLS / 2 + 0.5) * this.cellW, (ROWS / 2 - y - 0.5) * this.cellH, z)
  }

  private spawn(p: Partial<Particle> & { x: number; y: number; z: number }): void {
    if (this.cleanDisplay || this.morphProgress !== null) return
    if (this.particles.length >= MAX_PARTICLES) this.particles.shift()
    this.particles.push({
      vx: 0, vy: 0, vz: 0, life: 0, max: 1, delay: 0, glyph: glyphIndex('*'), r: 1, g: 1, b: 1, scale: 0.5, rot: 0, spin: 0, gravity: 0, ...p,
    })
  }

  burst(cx: number, cy: number, glyph: string, color: number, count: number, power: number, big = false): void {
    const o = this.cellToWorld(cx, cy, 2.2)
    const c = hex(color)
    const shards = ['.', ',', "'", '`', glyph, glyph, '*', '+', '·']
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2
      const s = (0.4 + Math.random()) * power
      this.spawn({
        x: o.x, y: o.y, z: o.z,
        vx: Math.cos(a) * s * 6, vy: Math.sin(a) * s * 6 + 2, vz: (Math.random() * 1.2 + 0.2) * s * (big ? 22 : 12),
        max: 0.8 + Math.random() * (big ? 1.8 : 0.9), glyph: glyphIndex(shards[i % shards.length]),
        r: c.r * 1.6, g: c.g * 1.6, b: c.b * 1.6, scale: big ? 0.9 + Math.random() : 0.45 + Math.random() * 0.4,
        spin: (Math.random() - 0.5) * 12, gravity: -14,
      })
    }
  }

  /**
   * One glyph particle at a terminal cell, for character effects (the lab, monster styles).
   * Velocities are in cells per second; `z` lifts it toward the viewer.
   */
  particle(cx: number, cy: number, o: { glyph: string; color: number; life: number; vx?: number; vy?: number; vz?: number; z?: number; scale?: number; spin?: number; gravity?: number; delay?: number; ox?: number; oy?: number }): void {
    const p = this.cellToWorld(cx + (o.ox ?? 0), cy + (o.oy ?? 0), o.z ?? 1)
    const c = hex(o.color)
    this.spawn({
      x: p.x, y: p.y, z: p.z, vx: (o.vx ?? 0) * this.cellW, vy: -(o.vy ?? 0) * this.cellH, vz: o.vz ?? 0,
      max: o.life, delay: o.delay ?? 0, glyph: glyphIndex(o.glyph), r: c.r, g: c.g, b: c.b,
      scale: o.scale ?? 1, spin: o.spin ?? 0, gravity: o.gravity ?? 0,
    })
  }

  /**
   * A spell's pull on the glass: a gravitational lens at terminal cell (cx, cy) that swells and
   * lets go over `seconds`. Any era; calm has none. Monsters' own lenses keep their slots first.
   */
  pulseLens(cx: number, cy: number, strength: number, seconds: number): void {
    if (this.cleanDisplay || this.intensity < 0.5 || this.morphProgress !== null) return
    this.lensPulses.push({ cx, cy, s: strength, t0: this.effectNow() / 1000, dur: seconds })
    if (this.lensPulses.length > 4) this.lensPulses.shift()
  }

  hitSpark(cx: number, cy: number, color: number, crit = false): void {
    this.burst(cx, cy, '*', color, crit ? 18 : 7, crit ? 1 : 0.5)
  }

  bolt(path: [number, number][], color: number): void {
    const c = hex(color)
    path.forEach(([x, y], i) => {
      const p = this.cellToWorld(x, y, 1.8)
      for (let k = 0; k < 3; k++) {
        this.spawn({
          x: p.x + (Math.random() - 0.5) * 0.3, y: p.y + (Math.random() - 0.5) * 0.6, z: p.z, delay: i * 0.025 + k * 0.01, max: 0.35,
          glyph: glyphIndex(k === 0 ? '*' : '·'), r: c.r * 2, g: c.g * 2, b: c.b * 2, scale: k === 0 ? 0.9 : 0.5, vz: 4,
        })
      }
    })
  }

  // ── Letter morph ──────────────────────────────────────────────────────────────────────
  /**
   * Morph from the screen in `from` to whatever the next frame draws: call it just before the
   * screen changes. Input is never held up; `snapMorph` jumps to the end.
   */
  beginMorph(
    from: Pick<Term, 'glyph' | 'color'>, seconds = 0.5, style: MorphStyle = this.tuning.morphStyle, ease: MorphEase = this.tuning.morphEase,
    where: { rect?: MorphRect | null; cells?: readonly MorphRect[] | null; center?: [number, number] | null } = {},
  ): void {
    if (this.cleanDisplay) return
    this.morphFrom = { glyph: from.glyph.slice(), color: from.color.slice(), seconds, style, ease, rect: where.rect ?? null, cells: where.cells ?? null, center: where.center ?? null }
  }

  /**
   * Narrows the morph about to start to one box, centered on it (or on `center`): a menu over the
   * map changes only inside its edges, while the place around it stays as it is.
   */
  morphWithin(rect: MorphRect | null, center: [number, number] | null = null, cells: readonly MorphRect[] | null = null): void {
    if (!this.morphFrom) return
    this.morphFrom.rect = rect
    this.morphFrom.cells = cells
    this.morphFrom.center = center ?? (rect ? rectCenter(rect) : null)
  }

  /**
   * Dumuzi's dream: which terminal cells the hero's light reaches (1) this frame. Walls outside it
   * slump away; null counts every cell as lit.
   */
  setLitMask(mask: ArrayLike<number> | null): void {
    this.litMask = mask
  }

  /**
   * Starts a swell (swell.ts): `amp` 0..1, rocking along `angle` (radians, 0 is left and right),
   * tipping the map at its far points when `heavy`. Calm has none; one at a time.
   */
  startSwell(o: { amp: number; angle: number; heavy: boolean; seconds?: number }): boolean {
    if (this.cleanDisplay || this.intensity < 0.5 || this.swellNow || this.morphProgress !== null) return false
    this.swellNow = { t0: this.effectNow(), dur: (o.seconds ?? SWELL.seconds) * 1000, amp: Math.max(0, Math.min(1, o.amp)), ax: Math.cos(o.angle), ay: Math.sin(o.angle), heavy: o.heavy, peaks: 0 }
    return true
  }

  get swelling(): boolean {
    return !!this.swellNow
  }

  /** Ends a swell at once (the lab's Reset scene, or a new swell asked for in its place). */
  stopSwell(): void {
    this.swellNow = null
  }

  /** This frame's swell: how far the deep camera has come in, and the view's lean (-1..1 each way). */
  private stepSwell(calm: boolean, time: number): { e: number; x: number; y: number } {
    const s = this.swellNow
    if (!s) return { e: 0, x: 0, y: 0 }
    const f = (this.effectNow() - s.t0) / s.dur
    if (calm || f >= 1) {
      this.swellNow = null
      return { e: 0, x: 0, y: 0 }
    }
    const { e, p } = swellAt(f)
    // Each far point once: the map tips toward the side it leans to wherever the lean is strong,
    // and at every far point of a heavy swell.
    const peaks = swellPeaks()
    while (s.peaks < peaks.length && f >= peaks[s.peaks].f) {
      const pk = peaks[s.peaks++]
      if (s.heavy || swellAt(pk.f).e * s.amp >= SWELL.tip) this.onSwellPeak?.(s.ax * pk.side, s.ay * pk.side)
    }
    // The water's own sway runs across the rock, so the swell never moves in a straight line.
    const [wx, wy] = waterAt(time)
    return { e, x: (s.ax * p + wx * SWELL.cross) * s.amp, y: (s.ay * p + wy * SWELL.cross) * s.amp }
  }

  snapMorph(): void {
    this.morphFrom = null
    this.morphProgress = null
    this.morphTime = null
    this.morphPrepared = false
    this.morphSource = null
    if (this.morphT >= 0) this.morphT = 1
  }

  /** Seek letters only. The caller holds its terminal picture; the backdrop does not rewind. */
  setMorphProgress(progress: number | null): void {
    if (progress !== null && !Number.isFinite(progress)) return
    if (progress !== null && this.morphProgress === null) {
      this.auditionTime = this.lastRenderTime
      this.particles.length = 0
      this.particleGeo.instanceCount = 0
      this.lensPulses.length = 0
      this.stopSwell()
      this.stopMarginSheet()
    }
    this.morphProgress = progress === null ? null : Math.max(0, Math.min(1, progress))
  }

  /** Split-flap's local clock can follow the scrubber independently of the frozen backdrop. */
  setMorphTime(timeSeconds: number | null): void {
    if (timeSeconds !== null && !Number.isFinite(timeSeconds)) return
    this.morphTime = timeSeconds === null ? null : Math.max(0, timeSeconds)
  }

  /** The lab starts a complete treatment before opening a reader, which otherwise preserves
   * the previous depth behind its glass. The playable game never calls this audition hook. */
  primeAudition(pres: Presentation): void {
    this.era = pres.depth
    this.chaos = this.chaosTarget = pres.chaos
    this.eye = pres.depth >= 10 ? 1 : 0
    this.reliefAmt = this.themes.relief ? 1 : 0
    this.dreamAmt = this.themes.dream ? 1 : 0
    this.driftAmt = this.intensity < 0.5 ? 0 : this.drift
    this.stillAmt = 0
    this.voidA.copy(this.voidATarget)
    this.voidB.copy(this.voidBTarget)
    this.giantAlpha = pres.boss ? 1 : 0
    if (pres.boss) {
      this.giantPos.copy(this.cellToWorld(pres.boss.x, pres.boss.y, -22))
      this.giantPos.y *= 0.4
    } else this.giantPos.set(0, 0, 0)
    this.orbit.set(0, 0)
    this.mouseSmooth.set(0, 0)
  }

  /** Clear yesterday's demonstration, without giving bright flashes a fresh safety budget. */
  clearTransientEffects(): void {
    this.snapMorph()
    this.morphT = -1
    this.glyphMat.uniforms.uMorph.value = -1
    this.glyphMat.uniforms.uMorphTime.value = -1
    this.particles.length = 0
    this.particleGeo.instanceCount = 0
    this.lensPulses.length = 0
    for (const lens of this.crt.uniforms.uLens.value as THREE.Vector4[]) lens.set(0, 0, 0, 0)
    this.stopSwell()
    this.stopMarginSheet()
    this.moverAt.clear()
    this.emberTimer = 0
    this.shake = this.hurt = this.hurtTarget = this.glitch = this.flash = this.transition = this.resolve = 0
    this.power = this.powerTarget = 1
    this.prevGlyph.fill(0)
    this.attrs.born.array.fill(-100)
    this.dreamDark.fill(0)
    this.attrs.slump.array.fill(0)
    this.dreamLive = false
    this.reliefAmt = this.dreamAmt = this.driftAmt = this.stillAmt = 0
    this.chaos = this.chaosTarget = this.eye = this.giantAlpha = this.era = 0
    this.orbit.set(0, 0)
    this.mouseSmooth.set(0, 0)
  }

  get morphing(): boolean {
    return (this.morphT >= 0 && this.morphT < 1) || !!this.morphFrom
  }

  private startMorph(term: Term, hero: readonly [number, number]): void {
    const old = this.morphFrom!
    this.morphFrom = null
    // Calm is a hard limit: no letters fly; the new screen is simply there.
    if (this.intensity < 0.5) return
    this.morphSource = old
    const style = old.style
    const rect = old.rect ?? wholeGrid(COLS, ROWS)
    const center = old.center ?? (old.rect ? rectCenter(rect) : hero)
    // Only a box's own cells change (it and its buttons); timing counts across its rectangle.
    this.morphMask = old.rect ? maskOf(old.cells ?? [rect], COLS, ROWS) : new Uint8Array(COLS * ROWS).fill(1)
    // A live change touches only replacement letters or colours. Stable borders, headings and
    // map cells never join a transition just because they lie inside its rectangle. The lab's
    // scrubber retains the complete source/destination pair for inspecting a chosen effect.
    if (this.morphProgress === null) for (let i = 0; i < N; i++) {
      if (old.glyph[i] === term.glyph[i] && (term.glyph[i] === 0 ||
        old.color[i * 3] === term.color[i * 3] && old.color[i * 3 + 1] === term.color[i * 3 + 1] && old.color[i * 3 + 2] === term.color[i * 3 + 2])) this.morphMask[i] = 0
    }
    ;(this.attrs.here.array as Float32Array).set(this.morphMask)
    const u = this.glyphMat.uniforms
    u.uMorphStyle.value = MORPH_STYLES.indexOf(style)
    u.uMorphEase.value = Math.max(0, MORPH_EASES.indexOf(old.ease))
    const t = MORPH_TIMING[style]
    ;(u.uMorphW.value as THREE.Vector4).set(t.hash, t.col, t.row, t.dist)
    ;(u.uMorphW2.value as THREE.Vector2).set(t.read, 1 - timingSpan(t))
    ;(u.uMorphCenter.value as THREE.Vector3).set(center[0], center[1], maxDistance(center[0], center[1], COLS, ROWS, rect))
    ;(u.uMorphRect.value as THREE.Vector4).set(rect.x0, rect.y0, rect.x1 - 1, rect.y1 - 1)
    // A box's letters come only from inside the box, so nothing flies in across the map.
    const oldGlyph = onlyMasked(old.glyph, this.morphMask)
    const newGlyph = onlyMasked(term.glyph, this.morphMask)
    const { from, orphans } = IN_PLACE_STYLES.has(style) ? matchInPlace(oldGlyph, COLS) : matchCells(oldGlyph, newGlyph, COLS)
    const fg = this.attrs.fromGlyph.array as Float32Array
    const fc = this.attrs.fromColor.array as Float32Array
    ;(this.attrs.from.array as Float32Array).set(from)
    for (let i = 0; i < N; i++) {
      if (from[i * 2] < 0) continue
      const s = from[i * 2 + 1] * COLS + from[i * 2]
      fg[i] = old.glyph[s]
      fc[i * 3] = old.color[s * 3]
      fc[i * 3 + 1] = old.color[s * 3 + 1]
      fc[i * 3 + 2] = old.color[s * 3 + 2]
    }
    for (const key of ['from', 'fromGlyph', 'fromColor'] as const) this.attrs[key].needsUpdate = true
    // Letters that go nowhere sink and fade where they stood (a capped number, at random).
    const keep = Math.min(1, 500 / Math.max(1, orphans.length))
    for (const s of orphans) {
      if (Math.random() > keep) continue
      const p = this.cellToWorld(s % COLS, Math.floor(s / COLS), 0.2)
      this.spawn({
        x: p.x, y: p.y, z: p.z, vy: -1.5 - Math.random() * 2, max: old.seconds * (0.5 + Math.random() * 0.5),
        glyph: old.glyph[s], r: old.color[s * 3] * 0.8, g: old.color[s * 3 + 1] * 0.8, b: old.color[s * 3 + 2] * 0.8, scale: 1,
      })
    }
    this.morphLen = old.seconds
    this.morphT = 0
    this.morphPrepared = true
  }

  private stepMorph(term: Term, player: readonly [number, number], dt: number): void {
    if (this.morphFrom) this.startMorph(term, player)
    if (this.intensity < 0.5 || this.cleanDisplay) {
      this.morphT = -1
      this.morphPrepared = false
    } else if (this.morphProgress !== null && this.morphPrepared) {
      this.morphT = this.morphProgress
    } else if (this.morphT >= 0) {
      this.morphT += dt / this.morphLen
      if (this.morphT >= 1) this.morphT = -1
    }
    this.glyphMat.uniforms.uMorph.value = this.morphT >= 0 ? this.morphT : -1
    this.glyphMat.uniforms.uMorphTime.value = this.morphTime ?? -1
  }

  /** At the scrubber's start show the complete source, including unmatched old letters.
   * Between endpoints travel styles omit their transient orphan particles by design. */
  private holdMorphSource(): void {
    if (!this.morphPrepared) return
    this.attrs.here.array.set(this.morphMask)
    if (this.morphProgress !== 0 || !this.morphSource) return
    this.attrs.glyph.array.set(this.morphSource.glyph)
    this.attrs.color.array.set(this.morphSource.color)
    // Keep the reported progress at zero while bypassing the old-to-new letter matching.
    this.attrs.here.array.fill(0)
  }

  // ── Frame ─────────────────────────────────────────────────────────────────────────
  render(term: Term, pres: Presentation, dt: number, time: number): void {
    const audition = this.morphProgress !== null
    if (audition) {
      dt = 0
      time = this.auditionTime
    } else this.lastRenderTime = time
    const k = this.intensity
    const clean = this.cleanDisplay
    const tablet = this.tabletDisplay
    // Only Clean display drops the depth's look. A reading screen keeps it: the camera's motion,
    // a fight's flashes and the place's events settle over a moment instead, and come back after.
    const flat = clean
    const settle = clean || this.intensity < 0.5 ? 1 : Math.min(1, dt * 5)
    this.stillAmt += ((tablet ? 1 : 0) - this.stillAmt) * settle
    if (Math.abs(this.stillAmt - (tablet ? 1 : 0)) < 1e-3) this.stillAmt = tablet ? 1 : 0
    const live = 1 - this.stillAmt
    this.scene.visible = !clean
    this.bg.enabled = !clean
    this.bloom.enabled = !clean
    if (clean) {
      this.morphFrom = null
      this.morphT = -1
      this.dreamDark.fill(0)
      this.attrs.slump.array.fill(0)
      this.dreamLive = false
    }
    if (flat) {
      this.particles.length = 0
      this.lensPulses.length = 0
    }
    if (tablet && live === 0) this.stopSwell()
    // Upload the terminal.
    this.attrs.glyph.array.set(term.glyph)
    this.attrs.color.array.set(term.color)
    this.attrs.alpha.array.set(term.alpha)
    this.attrs.layer.array.set(term.layer)
    this.attrs.flags.array.set(term.flags)
    this.stepMorph(term, pres.player, dt)
    this.holdMorphSource()
    const born = this.attrs.born.array as Float32Array
    for (let i = 0; i < N; i++) {
      const gl = term.glyph[i]
      // Letters arriving by morph are already drawn; only cells that appear on their own draw in.
      if (gl !== 0 && this.prevGlyph[i] === 0) born[i] = this.morphT >= 0 && this.morphMask[i] ? -100 : time
      this.prevGlyph[i] = gl
      // Only map cells: a wall must not copy the message line or the sidebar.
      this.termData[i] = term.flags[i] % 2 === 1 ? gl : 0
    }
    this.termTex.needsUpdate = true
    // Lab themes ease in and out (at once in calm).
    const calm = clean || this.intensity < 0.5
    const themeRate = calm ? 1 : Math.min(1, dt * 2.5)
    const toward = (v: number, on: boolean) => {
      const n = v + ((on ? 1 : 0) - v) * themeRate
      return Math.abs(n - (on ? 1 : 0)) < 1e-3 ? (on ? 1 : 0) : n
    }
    if (!tablet) {
      this.reliefAmt = clean ? 0 : toward(this.reliefAmt, this.themes.relief)
      this.dreamAmt = clean ? 0 : toward(this.dreamAmt, this.themes.dream)
    }
    // While reading, the dream's slumped walls hold where they are.
    if (!flat && !tablet && (this.themes.dream || this.dreamLive)) {
      const slump = this.attrs.slump.array as Float32Array
      stepDream(this.dreamDark, slump, term, this.litMask, dt, { on: this.themes.dream, calm, player: pres.player })
      this.dreamLive = this.themes.dream || slump.some(v => v > 0)
    }
    for (const a of Object.values(this.attrs)) a.needsUpdate = true

    this.chaosTarget = pres.chaos
    if (!tablet) this.chaos += (this.chaosTarget - this.chaos) * Math.min(1, dt * 1.5)
    if (!tablet) this.eye += ((pres.depth >= 10 ? 1 : 0) - this.eye) * Math.min(1, dt * 0.5)
    this.voidA.lerp(this.voidATarget, Math.min(1, dt * 1.2))
    this.voidB.lerp(this.voidBTarget, Math.min(1, dt * 1.2))
    this.transition = Math.max(0, this.transition - dt * 0.9)
    this.resolve = Math.max(0, this.resolve - dt * 0.75)
    // Snap the era on arrival (the level-entry reveal hides the change), drift otherwise.
    if (!tablet) this.era += (pres.depth - this.era) * Math.min(1, this.resolve > 0.9 ? 1 : dt * 2)
    const era = this.era
    // The hurt tint eases up to its target, then both fade slowly.
    this.hurt += (this.hurtTarget - this.hurt) * Math.min(1, dt * 12)
    this.hurtTarget = Math.max(0, this.hurtTarget - dt * 0.9)
    this.hurt = Math.max(0, this.hurt - dt * 0.2)
    this.glitch = Math.max(0, this.glitch - dt * 1.8)
    this.flash = Math.max(0, this.flash - dt * 1.6)
    this.shake = Math.max(0, this.shake - dt * 2.5)
    // Calm (F, or a reduced-motion setting) is a hard limit: no flash, glitch, shake, flying
    // letters or arrival reveal at all. Being hurt shows as a faint tint only.
    if (this.intensity < 0.5) {
      this.flash = 0
      this.glitch = 0
      this.shake = 0
      this.transition = 0
      this.resolve = 0
    }
    this.power += (this.powerTarget - this.power) * Math.min(1, dt * 2.5)
    const chaos = this.chaos * live

    for (const m of [this.glyphMat]) {
      const u = m.uniforms
      u.uTime.value = time
      u.uChaos.value = chaos
      u.uIntensity.value = k
      u.uCleanDisplay.value = clean ? 1 : 0
      u.uDepth.value = (0.12 + chaos * 1.6) * (0.4 + 0.6 * k)
      ;(u.uPlayer.value as THREE.Vector2).set(pres.player[0], pres.player[1])
      u.uTransition.value = this.transition * live
      u.uEra.value = era
      // 100 ft draws in the hard-edged bitmap face.
      u.uPixelFont.value = clean ? 0 : THREE.MathUtils.smoothstep(era, 1.3, 1.95) * (1 - THREE.MathUtils.smoothstep(era, 2.05, 2.7))
      if (!tablet) (u.uBoss.value as THREE.Vector3).set(pres.boss?.x ?? 0, pres.boss?.y ?? 0, pres.boss ? 1 : 0)
      u.uDream.value = flat ? 0 : this.dreamAmt
      u.uRelief.value = flat ? 0 : this.reliefAmt
    }
    const att = this.glyphMat.uniforms.uAttract.value as THREE.Vector3[]
    for (let i = 0; i < 6; i++) {
      const a = pres.attractors[i]
      att[i].set(a?.x ?? 0, a?.y ?? 0, a ? a.s : 0)
    }
    this.panelMat.uniforms.uTime.value = time
    this.panelMat.uniforms.uChaos.value = chaos
    this.panelMat.uniforms.uIntensity.value = k
    this.panelMat.uniforms.uEra.value = era
    this.panelMat.uniforms.uRelief.value = flat ? 0 : this.reliefAmt
    // Ground grain never lies under reading text: it fades while a reading screen is up.
    this.panelMat.uniforms.uCedarFloor.value = !flat && this.cedarFloor ? live : 0
    this.panelMat.uniforms.uSandFloor.value = !flat && this.sandFloor ? live : 0
    this.voidMat.uniforms.uChaos.value = Math.max(0.05, chaos)
    this.voidMat.uniforms.uEye.value = this.eye * k
    this.background?.update(dt, live, clean || k < 0.5)
    // The boss, life-size, behind the glass.
    // A reading screen keeps the boss where it stands behind the glass.
    const ga = pres.boss ? 1 : 0
    if (!tablet) this.giantAlpha += (ga - this.giantAlpha) * Math.min(1, dt * 0.8)
    if (pres.boss && !tablet) {
      const t = this.cellToWorld(pres.boss.x, pres.boss.y, -22)
      t.y *= 0.4
      this.giantPos.lerp(t, Math.min(1, dt * 0.6))
    }
    const gp = this.giant.geometry.getAttribute('aPos') as THREE.InstancedBufferAttribute
    gp.setXYZ(0, this.giantPos.x, this.giantPos.y, this.giantPos.z)
    gp.needsUpdate = true
    const gc = this.giant.geometry.getAttribute('aColor') as THREE.InstancedBufferAttribute
    gc.setXYZW(0, 0.08, 0.52, 0.76, this.giantAlpha * (0.5 + 0.4 * k))
    gc.needsUpdate = true
    const gs = this.giant.geometry.getAttribute('aScaleRot') as THREE.InstancedBufferAttribute
    gs.setXY(0, 26, 0)
    gs.needsUpdate = true

    // Ambient emitters: embers, the floating eye's recording light.
    this.emberTimer += dt
    if (!audition && this.emberTimer > 0.05) {
      this.emberTimer = 0
      for (const e of pres.embers) {
        const c = hex(e.color)
        const p = this.cellToWorld(e.x, e.y, 2)
        this.spawn({
          x: p.x + (Math.random() - 0.5) * 0.8, y: p.y, z: p.z, vy: 2 + Math.random() * 3, vx: (Math.random() - 0.5), vz: Math.random() * 4,
          max: 0.9 + Math.random() * 0.6, glyph: glyphIndex(Math.random() < 0.5 ? '·' : '.'), r: c.r * 2.2, g: c.g * 1.6, b: c.b, scale: 0.6, gravity: 1,
        })
      }
      // Cold motes rise past the giant like bubbles in deep water.
      if (pres.boss && this.giantAlpha > 0.3) {
        for (let i = 0; i < 3; i++) {
          this.spawn({
            x: this.giantPos.x + (Math.random() - 0.5) * 30, y: this.giantPos.y - 8 + Math.random() * 6, z: this.giantPos.z + Math.random() * 8,
            vy: 3 + Math.random() * 5, vz: Math.random() * 3, max: 1.6 + Math.random(), glyph: glyphIndex('.'), r: 0.25, g: 1.35, b: 1.6, scale: 1.4, gravity: 2,
          })
        }
      }
      for (const l of pres.loot) {
        // A legendary piece pulls on the glass now and then, a small lens over it.
        if (l.tier >= 4 && Math.random() < 0.012) this.pulseLens(l.x, l.y, 0.022, 1.4)
        // An upgrade for you sends bright sparks up off it, like rare magic, whatever its tier.
        if (l.upgrade && Math.random() < 0.55) {
          const p = this.cellToWorld(l.x, l.y, 2.3)
          this.spawn({
            x: p.x + (Math.random() - 0.5) * 0.6, y: p.y, z: p.z, vy: 1.4 + Math.random() * 1.2, vz: Math.random() * 0.5,
            max: 0.7 + Math.random() * 0.5, glyph: glyphIndex(Math.random() < 0.5 ? '+' : '✦'),
            r: 1.9, g: 1.8, b: 0.9, scale: 0.38 + Math.random() * 0.2, spin: (Math.random() - 0.5) * 4,
          })
        }
        if (l.tier < 3 || Math.random() > (l.tier >= 4 ? 0.9 : 0.45)) continue
        const c = hex(l.color)
        const p = this.cellToWorld(l.x, l.y, 2.3)
        const a = Math.random() * Math.PI * 2
        const r = 0.25 + Math.random() * 0.5
        this.spawn({
          x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r * this.cellH, z: p.z, vy: 0.6 + Math.random(), vz: Math.random(),
          max: 0.5 + Math.random() * 0.5, glyph: glyphIndex(Math.random() < 0.6 ? '·' : '*'),
          r: c.r * 2, g: c.g * 2, b: c.b * 2, scale: 0.3 + Math.random() * 0.25, spin: (Math.random() - 0.5) * 6,
        })
      }
      for (const e of pres.eyes) {
        const p = this.cellToWorld(e.x + 0.45, e.y - 0.35, 2.4)
        if (Math.sin(time * 4) > 0) this.spawn({ x: p.x, y: p.y, z: p.z, max: 0.08, glyph: glyphIndex('•'), r: 2.4, g: 0.15, b: 0.15, scale: 0.55 })
      }
    }

    // 400 ft: anything that moves leaves its glyph behind for a moment, fading where it stood.
    const trail = THREE.MathUtils.smoothstep(era, 7.3, 7.95) * (1 - THREE.MathUtils.smoothstep(era, 8.05, 8.7))
    // Town: the green phosphor holds a moving letter for a blink after it leaves, like a P31 tube.
    const persist = 1 - THREE.MathUtils.smoothstep(era, 0.05, 0.7)
    const seenNow = new Set<number>()
    for (const m of pres.movers) {
      seenNow.add(m.id)
      const last = this.moverAt.get(m.id)
      // A step, not a jump: the view scrolling, the stairs or a teleport leave no ghost.
      const stepped = !!last && (last[0] !== m.x || last[1] !== m.y) && Math.max(Math.abs(last[0] - m.x), Math.abs(last[1] - m.y)) <= 2
      if (last && stepped && trail > 0.5) {
        const c = hex(m.color)
        const p = this.cellToWorld(last[0], last[1], 0.6)
        this.spawn({ x: p.x, y: p.y, z: p.z, max: 0.9, glyph: glyphIndex(m.glyph), r: c.r * 0.9, g: c.g * 0.9, b: c.b * 0.9, scale: 1 })
      } else if (last && stepped && persist > 0.5) {
        const p = this.cellToWorld(last[0], last[1], 0.4)
        this.spawn({ x: p.x, y: p.y, z: p.z, max: 0.45, glyph: glyphIndex(m.glyph), r: 0.25, g: 0.75, b: 0.4, scale: 1 })
      }
      this.moverAt.set(m.id, [m.x, m.y])
    }
    for (const id of this.moverAt.keys()) if (!seenNow.has(id)) this.moverAt.delete(id)
    if (!audition) {
      this.stepParticles(dt)
      this.stepMargin(time)
    }

    // Camera: fitted and still, apart from a little mouse parallax and the shake when hit.
    const T = this.tuning
    // While reading, every camera motion below eases to rest (live 0) and back (live 1).
    const relief = (flat ? 0 : this.reliefAmt) * live
    // A swell (swell.ts): a camera a tier past Deep comes in and the view rocks along one axis.
    const swell = this.stepSwell(calm, time)
    const sw = { e: swell.e * live, x: swell.x * live, y: swell.y * live }
    // A drift (100 ft): the Diorama camera, rocking slowly all the while.
    if (!tablet) this.driftAmt = clean ? 0 : this.driftAmt + ((calm ? 0 : this.drift) - this.driftAmt) * Math.min(1, dt * 0.8)
    const dr = (flat ? 0 : this.driftAmt) * live
    // A closer camera with a wider lens (lab tuning, the palace relief, a drift or a swell); the frame stays fitted.
    const fov = cameraFov(flat ? 0 : Math.max(T.cameraClose * live, relief * this.relief.close, sw.e * SWELL.close, dr * DRIFT.close))
    if (Math.abs(this.camera.fov - fov) > 1e-4) {
      this.camera.fov = fov
      this.camera.updateProjectionMatrix()
    }
    // Where the mouse points, -1..1, or a tilted phone when the lab turns tilt on.
    let steer = this.mouse
    if (!T.tilt) {
      this.tiltRaw = null
      this.tiltBase = null
    } else if (this.tiltRaw) {
      // Turning the phone between portrait and landscape is a new resting pose.
      const angle = screen.orientation?.angle ?? 0
      if (angle !== this.tiltAngle) {
        this.tiltAngle = angle
        this.tiltBase = null
      }
      const base = (this.tiltBase ??= [this.tiltRaw[0], this.tiltRaw[1]])
      // The resting pose follows slowly, so holding the phone still eases the view back to center.
      base[0] += (this.tiltRaw[0] - base[0]) * Math.min(1, dt * 0.35)
      base[1] += (this.tiltRaw[1] - base[1]) * Math.min(1, dt * 0.35)
      const [tx, ty] = tiltVector(this.tiltRaw[0] - base[0], this.tiltRaw[1] - base[1], screen.orientation?.angle ?? 0)
      steer = this.tiltNow.set(tx, ty)
    }
    this.mouseSmooth.lerp(steer, Math.min(1, dt * 3))
    // Ease toward the target frame, so following the player or opening a menu glides.
    // Calm visuals, a reduced-motion setting and a drag cut there instead.
    const ease = flat || this.cutMotion ? 1 : Math.min(1, dt * 6)
    this.coverNow += ((this.cover ? 1 : 0) - this.coverNow) * (clean ? 1 : Math.min(1, dt * 2.5))
    for (const key of ['x0', 'y0', 'x1', 'y1'] as const) this.frameNow[key] += (this.frameTarget[key] - this.frameNow[key]) * ease
    const d = this.fitDistance()
    const fc = this.frameNow
    const cx = ((fc.x0 + fc.x1) / 2 - COLS / 2) * this.cellW
    let centerRow = (fc.y0 + fc.y1) / 2
    if (this.fitWidth) {
      // Rows visible in the band at this zoom; keep the view inside the map rows.
      const tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))
      const bandFrac = Math.max(0.2, (this.viewport.y - this.band.top - this.band.bottom) / this.viewport.y)
      const halfRows = (tan * d * bandFrac) / this.cellH
      const { centerRow: want, minRow, maxRow } = this.fitWidth
      centerRow = maxRow - minRow <= halfRows * 2 ? (minRow + maxRow) / 2 : Math.max(minRow + halfRows, Math.min(maxRow - halfRows, want))
      this.rowNow += (centerRow - this.rowNow) * ease
      centerRow = this.rowNow
    }
    const cy = (ROWS / 2 - centerRow) * this.cellH
    // Shift the projection so the frame's center sits in the middle of the band, not the screen.
    const W = this.viewport.x
    const H = this.viewport.y
    const shift = (this.band.top - this.band.bottom) / 2
    const shiftX = (this.band.right - this.band.left) / 2
    if (shift || shiftX) this.camera.setViewOffset(W, H, shiftX, -shift, W, H)
    else if (this.camera.view?.enabled) this.camera.clearViewOffset()
    // Calm never sways more than the game does, and holds the relief's view still.
    const par = flat ? 0 : 0.6 * k * live * (calm ? Math.min(1, T.parallax) * (1 - relief) : T.parallax)
    const s = flat ? 0 : this.shake * live
    // 150 ft looks down on the map from a little above and to the side, so the slab walls show
    // their depth; every other level faces it squarely (and so does the relief, a carving seen face on).
    const slab = flat ? 0 : THREE.MathUtils.smoothstep(era, 2.3, 2.95) * (1 - THREE.MathUtils.smoothstep(era, 3.05, 3.7)) * (1 - relief) * live
    // The view may also turn toward the pointer (a few degrees at most), easing back to center
    // when the pointer rests or leaves. Never in calm.
    const turn = Math.max(T.turn * live, relief * this.relief.turn, sw.e * SWELL.turn, dr * DRIFT.turn)
    const idle = !T.tilt && performance.now() - this.lastPointer > 2500
    if (flat || calm || turn <= 0) this.orbit.set(0, 0)
    else if (sw.e > 0) this.orbit.set(sw.x, sw.y)
    else if (dr > 0.001 && T.turn <= 0) {
      const [lx, ly] = driftAt(time)
      this.orbit.set(lx * dr, ly * dr)
    }
    // The palace relief rocks gently the same way while no pointer moves (always, on a phone), so its
    // raised layers show; a moving pointer turns it instead.
    else if (relief > 0.001 && idle && T.turn <= 0) {
      const [lx, ly] = driftAt(time)
      this.orbit.lerp(new THREE.Vector2(lx * relief, ly * relief), Math.min(1, dt * 2.5))
    }
    else this.orbit.lerp(idle ? ZERO2 : this.mouseSmooth, Math.min(1, dt * 2.5))
    const rest = new THREE.Vector3(slab * 9, slab * 12, d)
    const off = rest.clone()
    if (this.orbit.x || this.orbit.y) {
      const rad = THREE.MathUtils.degToRad(turn)
      off.applyAxisAngle(AXIS_Y, this.orbit.x * rad * live).applyAxisAngle(AXIS_X, -this.orbit.y * rad * 0.8 * live)
    }
    if (!audition) {
      this.camera.position.set(cx + off.x + this.mouseSmooth.x * par + (Math.random() - 0.5) * s, cy + off.y + this.mouseSmooth.y * par * 0.6 + (Math.random() - 0.5) * s, off.z)
      this.camera.up.set(0, 1, 0)
      this.camera.lookAt(cx, cy, 0)
    }
    // A tall reader in a short phone band can need more than the old 400-unit far plane.
    // Keep the fitted view intact and include its abyss rather than cropping the letters.
    const far = Math.max(400, this.camera.position.length() + 160)
    if (Math.abs(this.camera.far - far) > 0.01) {
      this.camera.far = far
      this.camera.updateProjectionMatrix()
    }
    // The glass: the terminal's own size, or (eased) the whole view at its distance.
    this.glassFill += ((this.fillGlass ? 1 : 0) - this.glassFill) * Math.min(1, dt * 3)
    {
      const halfH = (off.z + 0.6) * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * 1.08
      const halfW = halfH * this.camera.aspect
      const pw = (COLS * this.cellW + 3) / 2
      const ph = (ROWS * this.cellH + 2) / 2
      const f = this.glassFill
      // Filled, it reaches well past the window, so neither its rim nor an off-centre camera shows an edge.
      this.panel.scale.set(1 + (Math.max(1, halfW / pw) * 1.25 - 1) * f, 1 + (Math.max(1, halfH / ph) * 1.25 - 1) * f, 1)
      this.panel.position.x = cx * f
      this.panel.position.y = cy * f
      // A filled glass is one even pane: no glow fading from the terminal, no darkened corners.
      // Both go at once when the glass fills (the title opens on an even field), and ease back
      // with the glass when it leaves.
      const even = this.fillGlass ? 1 : f
      this.panelMat.uniforms.uFill.value = even
      this.crt.uniforms.uVignette.value = 1 - even
    }
    // Layers on separate planes (lab tuning or the relief), lined up on their cells from the resting camera.
    const gap = flat ? 0 : Math.max(T.layerGap * live, relief * this.relief.gap, sw.e * SWELL.layerGap, dr * DRIFT.layerGap)
    const gu = this.glyphMat.uniforms
    gu.uLayerGap.value = gap
    ;(gu.uRestCam.value as THREE.Vector3).set(cx + rest.x, cy + rest.y, rest.z)
    // The relief's walls are solid blocks from their tops down to the floor.
    gu.uSliceStep.value = THREE.MathUtils.lerp(0.3, (gap + gu.uDepth.value) / EXTRUDE_SLICES, relief)

    // The only strong effect is the arrival on a level.
    const event = this.resolve * live
    const bu = this.bg.uniforms
    bu.uTime.value = time
    bu.uEra.value = era
    bu.uIntensity.value = k
    bu.uEvent.value = event
    // The same at every depth: deeper levels must not get blurrier.
    this.bloom.strength = 0.2 * (0.6 + 0.4 * k)
    const u = this.crt.uniforms
    u.uTime.value = time
    u.uChaos.value = chaos
    u.uIntensity.value = k
    u.uCleanDisplay.value = clean ? 1 : 0
    u.uGlitch.value = this.glitch * (0.4 + 0.6 * k) * live
    u.uHurt.value = this.hurt * (this.intensity < 0.5 ? 0.3 : 1) * live
    u.uFlash.value = this.flash * live
    u.uPower.value = this.power
    // The tube flattens into a panel as the eras modernise.
    const crt = 1 - THREE.MathUtils.smoothstep(era, 3.3, 3.95)
    u.uCurve.value = flat ? 0 : 0.12 * (0.08 + 0.92 * crt)
    u.uEra.value = era
    u.uResolve.value = this.resolve * live
    u.uEvent.value = event
    u.uLook.value = T.look
    u.uLookMix.value = T.lookMix ?? 1
    const pv = this.cellToWorld(pres.player[0], pres.player[1]).project(this.camera)
    ;(u.uPlayer.value as THREE.Vector2).set(pv.x * 0.5 + 0.5, pv.y * 0.5 + 0.5)
    ;(bu.uPlayer.value as THREE.Vector2).copy(u.uPlayer.value as THREE.Vector2)
    // Gravitational lenses: void-touched monsters from the glass era on, and the boss.
    const lenses = u.uLens.value as THREE.Vector4[]
    const lensOn = THREE.MathUtils.smoothstep(era, 4.3, 4.95)
    for (let i = 0; i < 4; i++) {
      const a = pres.attractors[i]
      if (!a || lensOn <= 0) {
        lenses[i].set(0, 0, 0, 0)
        continue
      }
      const lp = this.cellToWorld(a.x, a.y).project(this.camera)
      const boss = a.s >= 2
      // Reading text is never bent: a lens eases flat while a reading screen is up.
      lenses[i].set(lp.x * 0.5 + 0.5, lp.y * 0.5 + 0.5, (boss ? 0.075 : 0.018) * lensOn * live * (0.92 + 0.08 * Math.sin(time * 1.7 + i)), boss ? 1 : 0)
    }
    // Spells' brief lenses take whatever slots are left.
    const nowS = this.effectNow() / 1000
    this.lensPulses = this.intensity < 0.5 ? [] : this.lensPulses.filter(q => nowS - q.t0 < q.dur)
    let slot = 0
    for (const q of this.lensPulses) {
      while (slot < 4 && lenses[slot].z > 0) slot++
      if (slot >= 4) break
      const f = Math.max(0, (nowS - q.t0) / q.dur)
      const lp = this.cellToWorld(q.cx, q.cy).project(this.camera)
      lenses[slot].set(lp.x * 0.5 + 0.5, lp.y * 0.5 + 0.5, q.s * live * Math.sin(Math.PI * Math.min(1, f)) ** 1.5, 0)
      slot++
    }
    this.composer.render(dt)
  }

  private stepParticles(dt: number): void {
    const list = this.particles
    let n = 0
    const pos = this.pAttrs.pos.array as Float32Array
    const gl = this.pAttrs.glyph.array as Float32Array
    const col = this.pAttrs.color.array as Float32Array
    const sr = this.pAttrs.sr.array as Float32Array
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i]
      if (p.delay > 0) {
        p.delay -= dt
        continue
      }
      p.life += dt
      if (p.life >= p.max) {
        list.splice(i, 1)
        continue
      }
      p.vy += p.gravity * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.z += p.vz * dt
      p.vx *= 0.985
      p.vz *= 0.97
      p.rot += p.spin * dt
      const t = p.life / p.max
      const a = (1 - t) * (1 - t)
      pos[n * 3] = p.x
      pos[n * 3 + 1] = p.y
      pos[n * 3 + 2] = p.z
      gl[n] = p.glyph
      col[n * 4] = p.r
      col[n * 4 + 1] = p.g
      col[n * 4 + 2] = p.b
      col[n * 4 + 3] = a
      sr[n * 2] = p.scale
      sr[n * 2 + 1] = p.rot
      n++
    }
    this.particleGeo.instanceCount = n
    for (const a of Object.values(this.pAttrs)) a.needsUpdate = true
  }

  /** Maps a client pixel to a terminal cell, honoring the screen's curve. */
  pick(clientX: number, clientY: number): [number, number] | null {
    const c = this.cellAt(clientX, clientY)
    if (!c) return null
    const col = Math.floor(c.x)
    const row = Math.floor(c.y)
    if (col < 0 || row < 0 || col >= COLS || row >= ROWS) return null
    return [col, row]
  }

  /** The cell under a client pixel, as a fraction of the column and row. Null off the glass. */
  cellAt(clientX: number, clientY: number): { x: number; y: number } | null {
    const hit = this.planeAt(clientX, clientY)
    if (!hit) return null
    const x = hit.x / this.cellW + COLS / 2
    const y = ROWS / 2 - hit.y / this.cellH
    if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return null
    return { x, y }
  }

  /** Approximate on-screen pixel position of a terminal cell. */
  cellToScreen(col: number, row: number): { x: number; y: number } {
    const v = this.cellToWorld(col, row, 0).project(this.camera)
    return { x: (v.x * 0.5 + 0.5) * this.viewport.x, y: (0.5 - v.y * 0.5) * this.viewport.y }
  }

  /** Where a client pixel lands on the glass, after the screen's curve. */
  private planeAt(clientX: number, clientY: number): THREE.Vector3 | null {
    const vx = clientX / this.viewport.x
    const vy = 1 - clientY / this.viewport.y
    // Same warp as the CRT shader: the screen shows texel curve(uv).
    let ux = vx * 2 - 1
    let uy = vy * 2 - 1
    const curve = this.crt.uniforms.uCurve.value as number
    const ox = Math.abs(uy) * 0.22
    const oy = Math.abs(ux) * 0.28
    ux += ux * ox * ox * curve
    uy += uy * oy * oy * curve
    const ray = new THREE.Raycaster()
    ray.setFromCamera(new THREE.Vector2(ux, uy), this.camera)
    const hit = new THREE.Vector3()
    if (!ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), hit)) return null
    return hit
  }
}
