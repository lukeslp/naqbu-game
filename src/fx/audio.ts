import type { SoundId } from '../game/types'

export type Sfx = SoundId | 'roar' | 'die' | 'win'

/** Tiny procedural synth: retro square-wave blips above, a modern chime, and a drone that deepens. */
export class Synth {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private drone: { osc: OscillatorNode[]; gain: GainNode; filter: BiquadFilterNode } | null = null
  private lastStep = 0
  muted = false

  /** Must be called from a user gesture. */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume()
      return
    }
    try {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      this.ctx = new Ctor()
    } catch {
      return
    }
    this.master = this.ctx.createGain()
    this.master.gain.value = this.muted ? 0 : 0.5
    this.master.connect(this.ctx.destination)
    this.startDrone()
  }

  setMuted(m: boolean): void {
    this.muted = m
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.5, this.ctx.currentTime, 0.05)
  }

  private startDrone(): void {
    const ctx = this.ctx!
    const gain = ctx.createGain()
    gain.gain.value = 0
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 220
    filter.Q.value = 4
    filter.connect(gain)
    gain.connect(this.master!)
    const osc = [55, 55.4, 82.4].map(f => {
      const o = ctx.createOscillator()
      o.type = 'sawtooth'
      o.frequency.value = f
      o.connect(filter)
      o.start()
      return o
    })
    this.drone = { osc, gain, filter }
  }

  /** chaos 0..1: the drone gets louder, lower, wider and more dissonant. */
  setChaos(chaos: number): void {
    const ctx = this.ctx
    const d = this.drone
    if (!ctx || !d) return
    const t = ctx.currentTime
    d.gain.gain.setTargetAtTime(0.012 + chaos * 0.07, t, 1.5)
    d.filter.frequency.setTargetAtTime(160 + chaos * 700, t, 1.5)
    d.osc[0].frequency.setTargetAtTime(55 - chaos * 14, t, 2)
    d.osc[1].frequency.setTargetAtTime(55.4 + chaos * 3.1, t, 2)
    d.osc[2].frequency.setTargetAtTime(82.4 + chaos * 9.5, t, 2)
  }

  private tone(freq: number, dur: number, type: OscillatorType, vol: number, slide = 0, delay = 0): void {
    const ctx = this.ctx!
    const t = ctx.currentTime + delay
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = type
    o.frequency.setValueAtTime(freq, t)
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    o.connect(g)
    g.connect(this.master!)
    o.start(t)
    o.stop(t + dur + 0.05)
  }

  private noise(dur: number, vol: number, freq: number, delay = 0): void {
    const ctx = this.ctx!
    const t = ctx.currentTime + delay
    const len = Math.ceil(ctx.sampleRate * dur)
    const buf = ctx.createBuffer(1, len, ctx.sampleRate)
    const data = buf.getChannelData(0)
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len)
    const src = ctx.createBufferSource()
    src.buffer = buf
    const f = ctx.createBiquadFilter()
    f.type = 'bandpass'
    f.frequency.value = freq
    const g = ctx.createGain()
    g.gain.value = vol
    src.connect(f)
    f.connect(g)
    g.connect(this.master!)
    src.start(t)
  }

  play(id: Sfx): void {
    if (!this.ctx || this.muted) return
    switch (id) {
      case 'step': {
        const now = performance.now()
        if (now - this.lastStep < 60) return
        this.lastStep = now
        this.tone(90 + Math.random() * 20, 0.03, 'square', 0.015)
        return
      }
      case 'bump': return this.tone(70, 0.08, 'square', 0.04, 0.6)
      case 'hit': this.noise(0.08, 0.25, 1800); return this.tone(220, 0.07, 'square', 0.05, 0.5)
      case 'miss': return this.noise(0.1, 0.08, 3000)
      case 'hurt': this.tone(160, 0.22, 'sawtooth', 0.09, 0.4); return this.noise(0.12, 0.2, 600)
      case 'kill': [440, 330, 220, 110].forEach((f, i) => this.tone(f, 0.09, 'square', 0.05, 1, i * 0.05)); return
      case 'pickup': this.tone(880, 0.05, 'square', 0.04); return this.tone(1320, 0.07, 'square', 0.04, 1, 0.05)
      case 'buy': this.tone(1568, 0.06, 'triangle', 0.06); return this.tone(2093, 0.12, 'triangle', 0.06, 1, 0.06)
      case 'stairs': this.tone(110, 0.8, 'sawtooth', 0.06, 0.35); return this.noise(0.7, 0.12, 300)
      case 'quaff': [600, 720, 540, 800].forEach((f, i) => this.tone(f, 0.05, 'sine', 0.05, 1.3, i * 0.04)); return
      case 'magic': return this.tone(400, 0.35, 'sine', 0.07, 3)
      case 'door': return this.noise(0.25, 0.12, 400)
      case 'level': [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.12, 'square', 0.05, 1, i * 0.08)); return
      case 'roar':
        this.tone(55, 2.2, 'sawtooth', 0.18, 0.5)
        this.tone(58, 2.2, 'sawtooth', 0.14, 0.45)
        return this.noise(2, 0.35, 200)
      case 'die': [392, 370, 349, 330, 196].forEach((f, i) => this.tone(f, 0.35, 'square', 0.05, 1, i * 0.22)); return
      case 'win': [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => this.tone(f, 0.4, 'triangle', 0.06, 1, i * 0.12)); return
    }
  }
}
