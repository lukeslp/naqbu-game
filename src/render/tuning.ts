/**
 * Lab-only view tuning for the renderer. The defaults leave the game's rendering exactly as it
 * is; the effects lab turns them up to audition parallax, a closer camera, screen looks and the
 * letter-morph styles.
 */
import type { MorphEase, MorphStyle } from './morph'

export interface ViewTuning {
  /** Mouse (or phone tilt) sway multiplier: 0, the game's own, holds the camera still; the lab turns it up. */
  parallax: number
  /** Extra height per layer: floor 0, walls 1, items 1.5, monsters 2.5, the hero 3 (times this). 0 is flat. */
  layerGap: number
  /** 0..1: a closer camera with a wider lens; the frame stays fitted. */
  cameraClose: number
  /** How far the view turns toward the mouse or tilt, in degrees at most (0: it only slides). */
  turn: number
  /** Phone tilt (device orientation) steers the view instead of the mouse. */
  tilt: boolean
  /** Screen look (index into LOOKS in looks.ts); 0 is none. */
  look: number
  /** How far the screen grade replaces the colors (the lab shows it whole; the game blends it). */
  lookMix?: number
  /** The letter-morph style and curve used when `beginMorph` is not given one. */
  morphStyle: MorphStyle
  morphEase: MorphEase
}

export const DEFAULT_TUNING: Readonly<ViewTuning> = {
  parallax: 0,
  layerGap: 0,
  cameraClose: 0,
  turn: 0,
  tilt: false,
  look: 0,
  morphStyle: 'fly',
  morphEase: 'smooth',
}

export type ParallaxPreset = 'off' | 'subtle' | 'diorama' | 'deep'
export type ParallaxSettings = Pick<ViewTuning, 'parallax' | 'layerGap' | 'cameraClose' | 'turn'>

/** Off holds the camera still; the others raise the layers and let the view sway and turn more. */
export const PARALLAX_PRESETS: Record<ParallaxPreset, ParallaxSettings> = {
  off: { parallax: 0, layerGap: 0, cameraClose: 0, turn: 0 },
  subtle: { parallax: 1.5, layerGap: 0.5, cameraClose: 0.15, turn: 2 },
  diorama: { parallax: 3, layerGap: 1.4, cameraClose: 0.4, turn: 5 },
  deep: { parallax: 5, layerGap: 3, cameraClose: 0.7, turn: 9 },
}

/** The game's lens is 26 degrees; a fully close camera widens it to 48. */
export const BASE_FOV = 26
export const cameraFov = (close: number): number => BASE_FOV + Math.max(0, Math.min(1, close)) * 22

/**
 * Phone tilt to a -1..1 steering vector. `gamma` (left/right) and `beta` (front/back) are relative
 * to a resting pose; `angle` is the screen's orientation, so landscape steers the same way.
 */
export function tiltVector(dGamma: number, dBeta: number, angle: number, range = 18): [number, number] {
  const c = (v: number) => Math.max(-1, Math.min(1, v / range))
  const a = ((Math.round(angle / 90) * 90) % 360 + 360) % 360
  if (a === 90) return [c(dBeta), c(dGamma)]
  if (a === 180) return [c(-dGamma), c(dBeta)]
  if (a === 270) return [c(-dBeta), c(-dGamma)]
  return [c(dGamma), c(-dBeta)]
}
