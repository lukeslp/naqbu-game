/** GLSL sources. Everything renders in display space (no color-space conversion). */
import { COLS, ROWS, glyphIndex } from '../core/term'
import { MAP_H, MAP_W, MAP_X, MAP_Y } from '../game/mapgen'
import { LOOK_GLSL } from './looks'

const NOISE = /* glsl */ `
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; }
  return v;
}
`

export const GLYPH_VERT = /* glsl */ `
attribute vec2 aCell;
attribute float aGlyph;
attribute vec3 aColor;
attribute float aAlpha;
attribute float aLayer;
attribute float aFlags;
/** When the cell was last drawn in from blank (seconds, uTime clock): drives the 50 ft draw-in. */
attribute float aBorn;
/** Letter morph: the cell this letter flies from (-1 when it fades in), and its old glyph and color. */
attribute vec2 aFrom;
attribute float aFromGlyph;
attribute vec3 aFromColor;
/** Dumuzi's dream (lab theme): how far this wall has slumped off the tablet, 0..1 (see dream.ts). */
attribute float aSlump;
/** Morph progress 0..1, or -1 when no morph is running. */
uniform float uMorph;
/** Lab-only split-flap clock; negative keeps the ordinary presentation clock. */
uniform float uMorphTime;
/** Morph style (index into MORPH_STYLES in morph.ts; 0 is the original fly) and curve (MORPH_EASES). */
uniform float uMorphStyle;
uniform float uMorphEase;
/** The cell ripples, bursts and implosions center on (xy), and the farthest distance from it (z). */
uniform vec3 uMorphCenter;
/** Timing weights (see MORPH_TIMING): hash, column, row, distance; then reading order and each letter's share. */
uniform vec4 uMorphW;
uniform vec2 uMorphW2;
/** The rectangle a morph's columns, rows and reading order count across (first and last column, first and last row). */
uniform vec4 uMorphRect;
/** 1 where the running morph changes this cell (a menu's box and its buttons); 0 leaves it as drawn. */
attribute float aMorphHere;
/** Parallax trial: extra depth per layer (0 = none) and where the camera rests before the mouse moves it. */
uniform float uLayerGap;
uniform vec3 uRestCam;
/**
 * Lab themes: Dumuzi's dream (0..1), and the palace relief (0..1): solid walls (extrusion forced on,
 * the slices' spacing and the block glyph they are drawn with) and a raking light's shadows.
 */
uniform float uDream;
uniform float uRelief;
uniform float uSliceStep;
uniform float uSliceGlyph;
uniform vec2 uCellSize;
uniform vec2 uGrid;
uniform vec2 uAtlasGrid;
uniform float uTime;
uniform float uChaos;
uniform float uDepth;
uniform float uIntensity;
/** Clean display keeps the original letter, color and cell at every depth. */
uniform float uCleanDisplay;
uniform vec2 uPlayer;
uniform float uTransition;
uniform vec3 uAttract[6];
uniform float uEra;
uniform vec2 uViewport;
/** 0 draws the glyph; 1 draws one extrusion slice behind a wall (uSlice); 2 draws its shadow. */
uniform float uPass;
uniform float uSlice;
/** The boss's cell and whether he is in view (z), for the 500 ft lean and the cold of his water. */
uniform vec3 uBoss;
varying vec2 vUv;
varying vec3 vColor;
varying float vAlpha;
varying vec2 vLocal;
varying vec2 vCell;
/** x: 50 ft draw-in age (or -1), y: 350 ft weight (-1 thin .. 1 heavy), z: 450 ft recursive wall. */
varying vec3 vFx;
/** Dissolve morph: the old glyph's atlas uv and color, and how far the grains have turned (-1 = off). */
varying vec2 vUv2;
varying vec3 vColor2;
varying float vXfade;
varying float vEnchantment;
${NOISE}
const float M_PI = 3.14159265;
float bit(float flags, float b) { return mod(floor(flags / b), 2.0); }
float win(float e, float a, float b, float c, float d) { return smoothstep(a, b, e) * (1.0 - smoothstep(c, d, e)); }
/** Morph timing term: a positive weight counts v forward, a negative one backward. */
float wpick(float w, float v) { return w >= 0.0 ? w * v : -w * (1.0 - v); }
/** The morph curves, in MORPH_EASES order. Overshooting ones may pass 1 on the way. */
float easeCurve(float t, float id) {
  t = clamp(t, 0.0, 1.0);
  if (id < 0.5) return t * t * (3.0 - 2.0 * t);
  if (id < 1.5) return t;
  if (id < 2.5) return 1.0 - pow(1.0 - t, 3.0);
  if (id < 3.5) return t * t * t;
  if (id < 4.5) { float u = t - 1.0; return 1.0 + 2.70158 * u * u * u + 1.70158 * u * u; }
  if (id < 5.5) {
    if (t < 0.363636) return 7.5625 * t * t;
    if (t < 0.727273) { t -= 0.545455; return 7.5625 * t * t + 0.75; }
    if (t < 0.909091) { t -= 0.818182; return 7.5625 * t * t + 0.9375; }
    t -= 0.954545;
    return 7.5625 * t * t + 0.984375;
  }
  if (id < 6.5) return t >= 1.0 ? 1.0 : (t <= 0.0 ? 0.0 : pow(2.0, -10.0 * t) * sin((t * 10.0 - 0.75) * 2.0943951) + 1.0);
  if (id < 7.5) return t >= 1.0 ? 1.0 : 1.0 - pow(2.0, -10.0 * t);
  // Stop-motion: six held poses.
  return min(1.0, floor(t * 6.0 + 0.001) / 5.0);
}
void main() {
  vEnchantment = 0.0;
  if (uCleanDisplay > 0.5) {
    vec2 cell = vec2(aCell.x - uGrid.x * 0.5 + 0.5, uGrid.y * 0.5 - aCell.y - 0.5) * uCellSize;
    vUv = (vec2(mod(aGlyph, uAtlasGrid.x), floor(aGlyph / uAtlasGrid.x)) + vec2(uv.x, 1.0 - uv.y)) / uAtlasGrid;
    vColor = aColor;
    vAlpha = aAlpha;
    vLocal = vec2(uv.x, 1.0 - uv.y);
    vCell = aCell;
    vFx = vec3(-1.0, 0.0, 0.0);
    vUv2 = vUv;
    vColor2 = aColor;
    vXfade = -1.0;
    // Extrusion and shadows would draw the same letter again; only the main pass remains.
    gl_Position = uPass > 0.5 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * modelViewMatrix * vec4(position.xy + cell, 0.0, 1.0);
    return;
  }
  float isMap = bit(aFlags, 1.0);
  float blink = bit(aFlags, 2.0);
  float stat = bit(aFlags, 4.0);
  float glow = bit(aFlags, 8.0);
  float shimmer = bit(aFlags, 32.0);
  float legend = bit(aFlags, 64.0);
  vEnchantment = bit(aFlags, 128.0);
  vec2 cellPos = vec2(aCell.x - uGrid.x * 0.5 + 0.5, uGrid.y * 0.5 - aCell.y - 0.5) * uCellSize;
  // Letter morph. Each style sets where the letter is drawn (mPos, mZ), its size and turn, its
  // fade, and whether it still shows its old glyph and color.
  vec2 mPos = cellPos;
  vec2 mScale = vec2(1.0);
  float mZ = 0.0;
  float mRot = 0.0;
  float hingeSin = 0.0;
  float turnSin = 0.0;
  float mFade = 1.0;
  float useFrom = 0.0;
  float colT = 1.0;
  float pop = 0.0;
  float xfade = -1.0;
  float fromG = aFrom.x >= 0.0 ? aFromGlyph : 0.0;
  bool morphHere = uMorph >= 0.0 && aMorphHere > 0.5;
  if (morphHere) {
    vec2 fromPos = vec2(aFrom.x - uGrid.x * 0.5 + 0.5, uGrid.y * 0.5 - aFrom.y - 0.5) * uCellSize;
    if (uMorphStyle < 0.5) {
      // Fly (the original): each letter leaves at its own moment and flies from its old cell
      // along a low arc; letters with nowhere to come from grow in where they land.
      float delay = hash(aCell * 1.7 + 3.1) * 0.35;
      float mt = uMorphEase < 0.5 ? smoothstep(delay, delay + 0.65, uMorph) : easeCurve((uMorph - delay) / 0.65, uMorphEase);
      float flying = 0.0;
      if (aFrom.x >= 0.0) {
        flying = 1.0;
        mPos = mix(fromPos, cellPos, mt);
      }
      mScale = vec2(flying > 0.5 ? 1.0 : mix(0.4, 1.0, mt));
      mZ = flying * sin(mt * 3.14159) * 2.5;
      mFade = flying > 0.5 ? 1.0 : clamp(mt, 0.0, 1.0);
      // A flying letter changes shape halfway.
      useFrom = flying > 0.5 && mt < 0.5 ? 1.0 : 0.0;
      colT = flying > 0.5 ? clamp(mt, 0.0, 1.0) : 1.0;
    } else {
      float st = uMorphStyle;
      float hh = hash(aCell * 1.7 + 3.1);
      // Columns, rows and reading order count across the morph's own rectangle.
      vec2 span = uMorphRect.zw - uMorphRect.xy + 1.0;
      vec2 rc = aCell - uMorphRect.xy;
      vec2 nc = clamp(rc / max(span - 1.0, vec2(1.0)), 0.0, 1.0);
      float dist = clamp(length((aCell - uMorphCenter.xy) * vec2(1.0, 2.0)) / max(uMorphCenter.z, 1.0), 0.0, 1.0);
      float readOrder = clamp((rc.y * span.x + rc.x) / max(span.x * span.y - 1.0, 1.0), 0.0, 1.0);
      float delay = wpick(uMorphW.x, hh) + wpick(uMorphW.y, nc.x) + wpick(uMorphW.z, nc.y) + wpick(uMorphW.w, dist) + wpick(uMorphW2.x, readOrder);
      float lt = clamp((uMorph - delay) / max(uMorphW2.y, 0.01), 0.0, 1.0);
      float e = easeCurve(lt, uMorphEase);
      float ec = clamp(e, 0.0, 1.0);
      float arc = sin(M_PI * ec);
      vec2 cW = vec2(uMorphCenter.x - uGrid.x * 0.5 + 0.5, uGrid.y * 0.5 - uMorphCenter.y - 0.5) * uCellSize;
      bool hasFrom = aFrom.x >= 0.0;
      bool stays = hasFrom && abs(aFrom.x - aCell.x) + abs(aFrom.y - aCell.y) < 0.5 && abs(aFromGlyph - aGlyph) < 0.5;
      bool travel = (st > 2.5 && st < 5.5) || abs(st - 9.0) < 0.5 || abs(st - 13.0) < 0.5;
      if (st > 14.5 && st < 16.5) {
        // Crossfade and Aperture retain the old letter until its replacement covers it.
        // Aperture's soft front is radial, not a column sweep; neither moves a letter.
        xfade = st < 15.5 ? clamp(ec, 0.0, 1.0) : smoothstep(dist - 0.06, dist + 0.06, ec * 1.12 - 0.06);
        colT = 1.0;
      } else if (st > 19.5) {
        // Turning the tablet: the whole box turns over about its middle row, bottom edge toward
        // you, as a scribe turns a tablet to write its reverse; the new side comes round with it.
        float angle = ec < 0.5 ? ec * M_PI : (ec - 1.0) * M_PI;
        float scale = cos(angle);
        float axis = (uGrid.y * 0.5 - (uMorphRect.y + uMorphRect.w) * 0.5 - 0.5) * uCellSize.y;
        turnSin = sin(angle);
        mPos.y = axis + (cellPos.y - axis) * scale;
        mScale.y = scale;
        mZ = -(cellPos.y - axis) * turnSin;
        useFrom = ec < 0.5 ? 1.0 : 0.0;
        colT = ec < 0.5 ? 0.0 : 1.0;
        if (ec < 0.5 && !hasFrom) mFade = 0.0;
      } else if (st > 16.5 && st < 17.5) {
        // One plane folds shut about the box's center and unfolds with its new letters.
        // Every letter shares the angle, including unchanged ones; there is no stagger.
        float angle = ec < 0.5 ? ec * M_PI : (ec - 1.0) * M_PI;
        float scale = cos(angle);
        float axis = ((uMorphRect.x + uMorphRect.z) * 0.5 - uGrid.x * 0.5 + 0.5) * uCellSize.x;
        hingeSin = sin(angle);
        mPos.x = axis + (cellPos.x - axis) * scale;
        mScale.x = scale;
        mZ = -(cellPos.x - axis) * hingeSin;
        useFrom = ec < 0.5 ? 1.0 : 0.0;
        colT = ec < 0.5 ? 0.0 : 1.0;
        if (ec < 0.5 && !hasFrom) mFade = 0.0;
      } else if (stays) {
        // A letter already in place stays; its color eases over, and a ripple lifts it as it passes.
        colT = ec;
        if (abs(st - 5.0) < 0.5) mZ = sin(M_PI * lt) * 1.2;
      } else if (travel && !hasFrom) {
        // Nothing to come from: it grows in where it lands.
        mScale = vec2(mix(0.4, 1.0, ec));
        mFade = ec;
      } else if (travel) {
        useFrom = e < 0.5 ? 1.0 : 0.0;
        colT = ec;
        if (st < 3.5) {
          // Spiral: orbit in around the center, always turning the same way.
          vec2 a = fromPos - cW;
          vec2 b = cellPos - cW;
          float r0 = length(a);
          float r1 = length(b);
          float a1 = r1 > 0.001 ? atan(b.y, b.x) : 0.0;
          float a0 = r0 > 0.001 ? atan(a.y, a.x) : a1;
          float ang = a0 + mod(a1 - a0, 2.0 * M_PI) * e;
          mPos = cW + vec2(cos(ang), sin(ang)) * mix(r0, r1, e) * (1.0 - 0.3 * arc);
          mZ = arc * 1.5;
        } else if (st < 4.5) {
          // Scatter: burst outward from the center, tumbling a little, then reform.
          vec2 away = fromPos - cW;
          float L = length(away);
          vec2 dir = L > 0.5 ? away / L : normalize(vec2(hh - 0.5, hash(aCell + 4.2) - 0.5) + 0.001);
          vec2 ctrl = fromPos + dir * (4.0 + hh * 7.0) * uCellSize.x;
          float u = 1.0 - e;
          mPos = u * u * fromPos + 2.0 * u * e * ctrl + e * e * cellPos;
          mZ = arc * 4.0;
          mRot = (hh - 0.5) * arc * 2.5;
        } else if (st < 5.5) {
          // Ripple: the fly, timed by distance from the center.
          mPos = mix(fromPos, cellPos, e);
          mZ = arc * 2.0;
        } else if (st < 9.5) {
          // Implode: everything gathers in a knot at the center, then spreads to its place.
          vec2 knot = cW + (vec2(hh, hash(aCell + 9.7)) - 0.5) * vec2(3.0, 1.5) * uCellSize;
          mPos = e < 0.5 ? mix(fromPos, knot, e * 2.0) : mix(knot, cellPos, e * 2.0 - 1.0);
          mScale = vec2(mix(1.0, 0.45, arc));
          mZ = arc;
        } else {
          // Dive: down into the deep and up again in its new place.
          mPos = mix(fromPos, cellPos, e);
          mZ = -arc * 18.0;
          mFade = 1.0 - 0.5 * arc;
        }
      } else if (st > 9.5 && st < 10.5) {
        // Dissolve: no travel; the old letter breaks into grains as the new one gathers (GLYPH_FRAG).
        xfade = ec;
        colT = ec;
      } else {
        // In place: the old letter goes out in the first half, the new one comes in during the second.
        float p = clamp(lt * 2.0, 0.0, 1.0);
        float q = clamp(lt * 2.0 - 1.0, 0.0, 1.0);
        float eq = easeCurve(q, uMorphEase);
        bool isOut = lt < 0.5;
        useFrom = isOut ? 1.0 : 0.0;
        colT = isOut ? 0.0 : 1.0;
        if (isOut && !hasFrom) mFade = 0.0;
        if (st < 1.5) {
          // Fall: the old letter drops away, the new one drops in from above and settles.
          if (isOut) {
            mPos.y -= p * p * 1.5 * uCellSize.y;
            mFade *= 1.0 - p;
          } else {
            mPos.y += (1.0 - eq) * 3.0 * uCellSize.y;
            if (uMorphEase < 0.5) mPos.y -= sin(clamp((q - 0.7) / 0.3, 0.0, 1.0) * M_PI) * 0.12 * uCellSize.y;
            mFade *= smoothstep(0.0, 0.35, q);
          }
        } else if (st < 2.5) {
          // Rise: the old letter floats off like smoke, the new one rises from below.
          if (isOut) {
            mPos.y += p * 1.2 * uCellSize.y;
            mFade *= (1.0 - p) * (1.0 - p);
          } else {
            mPos.y -= (1.0 - eq) * 2.0 * uCellSize.y;
            mFade *= smoothstep(0.0, 0.5, q);
          }
        } else if (st < 6.5) {
          // Wipe: each letter turns edge-on and back, column by column.
          mScale.x = isOut ? 1.0 - p : eq;
        } else if (st < 7.5) {
          // Raster: each row folds shut and opens again, top down, a little bright as it lands.
          mScale.y = isOut ? 1.0 - p : eq;
          pop = isOut ? 0.0 : (1.0 - q) * 0.35;
        } else if (st < 8.5) {
          // Shatter: the old letter bursts away from the center, the new one grows in.
          if (isOut) {
            vec2 away = cellPos - cW;
            float L = length(away);
            vec2 dir = L > 0.5 ? away / L : normalize(vec2(hh - 0.5, hash(aCell + 4.2) - 0.5) + 0.001);
            mPos += dir * p * (1.2 + hh * 2.0) * uCellSize.x;
            mZ = p * 3.0;
            mRot = (hh - 0.5) * 8.0 * p;
            mScale = vec2(1.0 + 0.4 * p);
            mFade *= (1.0 - p) * (1.0 - p);
          } else {
            mScale = vec2(eq);
            mFade *= smoothstep(0.0, 0.25, q);
          }
        } else if (st < 11.5) {
          // Split-flap: a few random letters click past (eight a second, out of step) before the new one.
          bool shown = hasFrom || aGlyph > 0.5;
          if (lt > 0.08 && lt < 0.92 && shown) {
            float tk = (uMorphTime >= 0.0 ? uMorphTime : uTime) * 8.0 + hh * 3.0;
            fromG = floor(hash(aCell * 3.1 + floor(tk)) * 93.0) + 1.0;
            useFrom = 1.0;
            colT = lt;
            mFade = 1.0;
            mScale.y = 0.7 + 0.3 * smoothstep(0.0, 0.35, fract(tk));
          } else if (lt <= 0.08) {
            useFrom = 1.0;
            colT = 0.0;
            mFade = hasFrom ? 1.0 : 0.0;
          } else {
            useFrom = 0.0;
            colT = 1.0;
            mFade = 1.0;
          }
        } else if (st < 12.5) {
          // Typewriter: in reading order, each letter is struck in with a small stamp.
          if (isOut) mFade *= 1.0 - p;
          else {
            mScale = vec2(mix(1.35, 1.0, eq));
            pop = (1.0 - q) * 0.4;
          }
        } else if (st < 14.5) {
          // Zoom: the old letter recedes into the dark, the new one comes down from in front.
          if (isOut) {
            mZ = -p * p * 25.0;
            mFade *= 1.0 - p;
          } else {
            mZ = (1.0 - eq) * 10.0;
            mFade *= smoothstep(0.0, 0.4, q);
          }
        } else if (st < 18.5) {
          // Clay press: the old sign is pressed flat into the clay and darkens; the new one comes
          // down like a stamp, spreads a little as it meets the surface and settles, briefly bright.
          if (isOut) {
            mScale = vec2(1.0 + 0.3 * p, 1.0 - 0.85 * p);
            mZ = -p * 2.0;
            mFade *= 1.0 - p * p;
            pop = -0.5 * p;
          } else {
            float d = clamp(q / 0.55, 0.0, 1.0);
            float bump = sin(clamp((q - 0.55) / 0.45, 0.0, 1.0) * M_PI);
            mZ = (1.0 - d * d) * 6.0;
            mScale = vec2(mix(1.3, 1.0, d * d)) * vec2(1.0 + 0.14 * bump, 1.0 - 0.22 * bump);
            mFade *= smoothstep(0.0, 0.2, q);
            pop = bump * 0.3;
          }
        } else {
          // Wedge strokes: the old sign is smoothed back into the clay; a stylus wedge is cut
          // where each new letter will stand, then the letter itself, fresh and bright.
          if (isOut) {
            mScale = vec2(1.0 + 0.2 * p, 1.0 - 0.6 * p);
            mFade *= 1.0 - p;
            pop = -0.3 * p;
          } else if (q < 0.45 && aGlyph > 0.5) {
            float k = hash(aCell * 2.3 + 0.7);
            fromG = k < 0.45 ? ${glyphIndex('▼')}.0 : k < 0.8 ? ${glyphIndex('▶')}.0 : ${glyphIndex('◢')}.0;
            useFrom = 1.0;
            mScale = vec2(mix(0.4, 0.9, smoothstep(0.0, 0.3, q)));
            pop = 0.5;
          } else {
            mScale = vec2(mix(1.15, 1.0, smoothstep(0.45, 1.0, q)));
            pop = (1.0 - q) * 0.6;
          }
        }
      }
    }
  }
  // Dumuzi's dream (lab theme): floor and wall letters lean a little, each its own way, and the
  // lean breathes slowly (calm holds it still). Walls out of the light slump away from the hero
  // and slide off the side of the tablet, fading as they go. Nothing else tilts or moves: only
  // layers 0 and 1, the cells mutable() allows (lava at 0.3 is a hazard and stays put).
  vec2 slideOff = vec2(0.0);
  if (uDream > 0.0 && isMap > 0.5 && (aLayer < 0.01 || abs(aLayer - 1.0) < 0.01)) {
    float th = hash(aCell * 3.7 + 1.3);
    float per = 6.0 + 4.0 * hash(aCell * 5.1 + 2.9);
    float breathe = mix(1.0, 0.7 + 0.3 * sin(uTime * 6.2831853 / per + th * 6.2831853), step(0.5, uIntensity));
    mRot += (th * 2.0 - 1.0) * 0.14 * breathe * uDream;
    if (aSlump > 0.0) {
      vec2 away = (aCell - uPlayer) * vec2(1.0, 2.0);
      float side = abs(away.x) > 0.5 ? sign(away.x) : (th < 0.5 ? -1.0 : 1.0);
      vec2 dir = normalize(vec2(side * max(abs(away.x), 6.0), -away.y * 0.3));
      mRot -= side * smoothstep(0.0, 0.3, aSlump) * 0.5;
      float slide = smoothstep(0.15, 1.0, aSlump);
      slideOff = dir * slide * slide * 48.0 * uCellSize.x;
      mZ -= slide * 3.0;
      // Gone well before they cross the sidebar or the edge of the glass: they fade as they go,
      // and a letter whose slide carries it out of the map is gone at the map's edge, so nothing
      // drifts over the side panel, the hint line or the messages.
      mFade *= 1.0 - smoothstep(0.25, 0.7, aSlump);
      vec2 at = aCell + vec2(slideOff.x, -slideOff.y) / uCellSize;
      mFade *= smoothstep(${MAP_X - 1}.0, ${MAP_X}.0 - 0.4, at.x) * smoothstep(${MAP_Y - 1}.0, ${MAP_Y}.0 - 0.4, at.y)
        * (1.0 - smoothstep(${MAP_Y + MAP_H - 1}.0 + 0.4, ${MAP_Y + MAP_H}.0, at.y));
    }
  }
  // Legendary loot breathes: the glyph swells a little in time with its glow.
  float swell = legend * (0.5 + 0.5 * sin(uTime * 3.2 + aCell.x * 0.7));
  vec2 quad = position.xy * mScale;
  if (mRot != 0.0) quad = vec2(quad.x * cos(mRot) - quad.y * sin(mRot), quad.x * sin(mRot) + quad.y * cos(mRot));
  vec3 pos = vec3(quad * (1.0 + 0.16 * swell) + mPos + slideOff, 0.0);
  pos.z += mZ - position.x * hingeSin - position.y * turnSin;
  float h = hash(aCell);
  float dP = length((aCell - uPlayer) * vec2(1.0, 2.0));
  float safe = smoothstep(3.0, 16.0, dP);
  float w = uChaos * uIntensity;
  if (isMap > 0.5) {
    // Walls stand a little proud of the floor; nothing sways.
    pos.z += aLayer * uDepth;
    for (int i = 0; i < 6; i++) {
      vec3 a = uAttract[i];
      if (a.z <= 0.0) continue;
      vec2 d = (a.xy - aCell) * vec2(1.0, 2.0);
      float L = length(d);
      if (L < 0.5) continue;
      // The boss pulls hard; lesser void-touched things only tug at the nearest letters.
      float f = a.z >= 2.0 ? a.z * exp(-L * 0.22) * 0.8 : 0.25 * exp(-L * 0.6);
      pos.xy += normalize(vec2(d.x, -d.y)) * f * 0.45 * uCellSize.x * uIntensity;
      pos.z -= f * 2.0 * uIntensity;
    }
    // Parallax trial: floor, walls, items, monsters and the hero stand on separate planes. Each
    // letter is pulled along the ray from the camera's resting place, so seen straight on it sits
    // exactly on its cell; only a moving camera (the mouse, a tilted phone) shows the depth.
    if (uLayerGap > 0.0) {
      float z0 = pos.z;
      pos.z += aLayer * uLayerGap;
      pos.xy = uRestCam.xy + (pos.xy - uRestCam.xy) * (uRestCam.z - pos.z) / max(uRestCam.z - z0, 1.0);
    }
  }
  float isWall = isMap * step(0.95, aLayer) * step(aLayer, 1.05);
  float isItem = isMap * step(1.4, aLayer) * step(aLayer, 1.6);
  // 200 ft: items sit a little above the floor (their contact shadow is drawn in pass 2).
  float lift = win(uEra, 3.3, 3.95, 4.05, 4.7) * isItem;
  pos.y += lift * 0.1 * uCellSize.y;
  pos.z += lift * 0.4;
  // 500 ft: letters near Enki lean toward him and take on the blue-green of deep water.
  float chill = 0.0;
  if (uBoss.z > 0.0 && isMap > 0.5) {
    vec2 bd = (uBoss.xy - aCell) * vec2(1.0, 2.0);
    float BL = length(bd);
    chill = smoothstep(9.3, 9.95, uEra) * uBoss.z * exp(-BL * 0.13) * step(0.5, BL);
    vec2 bdir = BL > 0.01 ? normalize(vec2(bd.x, -bd.y)) : vec2(0.0);
    // Shear the top of the glyph toward him, so it leans rather than slides.
    float up = position.y / uCellSize.y + 0.5;
    pos.xy += bdir * up * chill * 0.45 * uCellSize.x * uIntensity;
  }
  float tr = clamp(uTransition * 1.7 - h * 0.7, 0.0, 1.0);
  pos.z -= tr * tr * 70.0;
  pos.y -= tr * 3.0;
  vAlpha = aAlpha * (1.0 - tr * 0.9) * mFade;
  float g = useFrom > 0.5 ? fromG : aGlyph;
  float tick = floor(uTime * 14.0);
  if (stat > 0.5 && hash(aCell + tick) > 0.55) g = floor(hash(aCell * 3.1 + tick) * 93.0) + 1.0;
  if (blink > 0.5) vAlpha *= 0.25 + 0.75 * step(0.45, fract(uTime * 1.6));
  vec2 uvCell = vec2(mod(g, uAtlasGrid.x), floor(g / uAtlasGrid.x));
  vUv = (uvCell + vec2(uv.x, 1.0 - uv.y)) / uAtlasGrid;
  vColor = mix(aFromColor, aColor, colT) * (1.0 + glow * 0.55) * (1.0 + pop);
  vColor = mix(vColor, vec3(0.14, 0.68, 0.80) * max(dot(aColor, vec3(0.33)), 0.45) * 1.5, chill * 0.6);
  vXfade = xfade;
  vUv2 = (vec2(mod(fromG, uAtlasGrid.x), floor(fromG / uAtlasGrid.x)) + vec2(uv.x, 1.0 - uv.y)) / uAtlasGrid;
  vColor2 = aFromColor * (1.0 + glow * 0.55);
  vLocal = vec2(uv.x, 1.0 - uv.y);
  vCell = aCell;
  vFx = vec3(-1.0, 0.0, 0.0);
  // 50 ft: newly drawn cells come in on alternate scanlines.
  if (win(uEra, 0.3, 0.95, 1.05, 1.7) > 0.5 && isMap > 0.5) vFx.x = uTime - aBorn;
  // 350 ft: letters are heavier near you and thin out toward the edge of sight.
  vFx.y = win(uEra, 6.3, 6.95, 7.05, 7.7) * isMap * mix(1.0, -1.0, smoothstep(2.0, 16.0, dP));
  // 450 ft: wall glyphs are drawn as tiny copies of the map around them.
  vFx.z = win(uEra, 8.3, 8.95, 9.05, 9.7) * isWall;
  // Rarity sheen: a bright band sweeps diagonally across rare and better items.
  float sweep = pow(max(0.0, sin(uTime * 2.2 - aCell.x * 0.35 + aCell.y * 0.2 + uv.x * 1.6 - uv.y * 0.8)), 10.0);
  vColor = mix(vColor, vec3(1.0, 0.98, 0.92) * 1.6, shimmer * sweep * 0.7);
  vColor *= 1.0 + legend * (0.35 + 0.45 * swell);
  // 150 ft: walls are solid slabs. Extra passes stack darker copies behind each wall glyph,
  // so the camera's perspective shows their sides.
  if (uPass > 0.5 && uPass < 1.5) {
    float extrude = max(win(uEra, 2.3, 2.95, 3.05, 3.7), uRelief);
    if (isMap < 0.5 || aLayer < 0.95 || aLayer > 1.3 || extrude <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    pos.z -= uSlice * uSliceStep;
    // The relief's walls are glazed brick under a lit letter: bright at the face, darker down the
    // course, not stacked copies of the letter. The shadow is a separate pass.
    if (uRelief > 0.5) vUv = (vec2(mod(uSliceGlyph, uAtlasGrid.x), floor(uSliceGlyph / uAtlasGrid.x)) + vec2(uv.x, 1.0 - uv.y)) / uAtlasGrid;
    vColor *= uRelief > 0.5 ? 0.66 - uSlice * 0.038 : 0.6 - uSlice * 0.045;
    vAlpha *= extrude;
  }
  // 300 ft: walls, doors, items and monsters cast a soft shadow away from the torch, longer
  // the further they stand from it. The player carries the light and casts none.
  if (uPass > 1.5 && uRelief > 0.0 && isMap > 0.5 && aLayer > 0.75) {
    // Palace relief: light rakes in from the upper left, so everything raised casts a short, soft
    // shadow down and to the right on the floor, longer the higher it stands. Walls cast a block.
    float hgt = aLayer * uLayerGap;
    pos = vec3(position.xy * mScale + cellPos + slideOff + vec2(0.07, -0.08) * hgt * uCellSize.x, -0.05);
    if (aLayer > 0.95 && aLayer < 1.05) vUv = (vec2(mod(uSliceGlyph, uAtlasGrid.x), floor(uSliceGlyph / uAtlasGrid.x)) + vec2(uv.x, 1.0 - uv.y)) / uAtlasGrid;
    vColor = vec3(0.0);
    vAlpha *= 0.85 * uRelief;
  } else if (uPass > 1.5 && lift > 0.0) {
    // 200 ft: a soft, squashed contact shadow under each lifted item.
    pos.xy = vec2(position.x * 0.9, position.y * 0.3 - uCellSize.y * 0.36) + cellPos;
    pos.z = -0.05;
    vColor = vec3(0.0);
    vAlpha *= 0.55 * lift;
  } else if (uPass > 1.5) {
    float shadow = win(uEra, 5.3, 5.95, 6.05, 6.7);
    if (isMap < 0.5 || aLayer < 0.75 || aLayer > 2.9 || shadow <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    vec2 away = (aCell - uPlayer) * vec2(1.0, 2.0);
    float L = length(away);
    vec2 dir = L > 0.01 ? normalize(vec2(away.x, -away.y)) : vec2(0.0);
    pos.xy += dir * min(0.12 + L * 0.035, 0.7) * uCellSize.x;
    pos.z = -0.05;
    vColor = vec3(0.0);
    vAlpha *= 0.6 * shadow;
  }
  vec4 clip = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  if (morphHere && (abs(uMorphStyle - 17.0) < 0.5 || uMorphStyle > 19.5)) {
    // Hinge and the tablet turn: receding letters stay within the projected box, even with an off-center camera.
    vec2 lo = vec2(uMorphRect.x - uGrid.x * 0.5, uGrid.y * 0.5 - uMorphRect.w - 1.0) * uCellSize;
    vec2 hi = vec2(uMorphRect.z - uGrid.x * 0.5 + 1.0, uGrid.y * 0.5 - uMorphRect.y) * uCellSize;
    vec4 ca = projectionMatrix * modelViewMatrix * vec4(lo, 0.0, 1.0);
    vec4 cb = projectionMatrix * modelViewMatrix * vec4(hi, 0.0, 1.0);
    clip.xy = clamp(clip.xy / clip.w, min(ca.xy / ca.w, cb.xy / cb.w), max(ca.xy / ca.w, cb.xy / cb.w)) * clip.w;
  }
  // The polygon era: vertices snap to a coarse screen grid and the map wobbles in depth,
  // like an early 3D console.
  float poly = smoothstep(2.3, 2.95, uEra) * (1.0 - smoothstep(3.05, 3.7, uEra));
  if (poly > 0.0 && isMap > 0.5) {
    vec2 grid = uViewport / mix(1.0, 2.5, poly);
    vec2 ndc = clip.xy / clip.w;
    clip.xy = mix(ndc, floor(ndc * grid * 0.5 + 0.5) / (grid * 0.5), poly) * clip.w;
  }
  gl_Position = clip;
}
`

export const GLYPH_FRAG = /* glsl */ `
uniform sampler2D uAtlas;
/** The same glyphs as a hard-edged 8x16 bitmap, used in the 16-color era. */
uniform sampler2D uAtlasPx;
uniform float uPixelFont;
uniform float uPass;
uniform vec2 uTexel;
uniform vec2 uAtlasGrid;
/** The terminal's glyph indices (R, 0..255), for the recursive walls. */
uniform sampler2D uTerm;
uniform vec2 uGrid;
uniform float uWallGlyph;
uniform float uMorphStyle;
varying vec2 vUv;
varying vec3 vColor;
varying float vAlpha;
varying vec2 vLocal;
varying vec2 vCell;
varying vec3 vFx;
varying vec2 vUv2;
varying vec3 vColor2;
varying float vXfade;
varying float vEnchantment;
float grain(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  // 50 ft: odd scanlines of a new cell land first, then the even ones, top to bottom.
  if (vFx.x >= 0.0) {
    float line = floor(vLocal.y * 8.0);
    if (vFx.x < (mod(line, 2.0) * 0.5 + line / 16.0) * 0.24) discard;
  }
  float smooth_ = texture2D(uAtlas, vUv).a;
  // 350 ft: heavier strokes by dilating the glyph, thinner ones by raising its threshold.
  if (vFx.y > 0.01) {
    vec2 o = uTexel * 1.6 * vFx.y;
    float d = max(max(texture2D(uAtlas, vUv + vec2(o.x, 0.0)).a, texture2D(uAtlas, vUv - vec2(o.x, 0.0)).a),
                  max(texture2D(uAtlas, vUv + vec2(0.0, o.y)).a, texture2D(uAtlas, vUv - vec2(0.0, o.y)).a));
    smooth_ = max(smooth_, d);
  } else if (vFx.y < -0.01) {
    smooth_ = smoothstep(0.5 * -vFx.y, 1.0, smooth_);
  }
  // 450 ft: a wall is a 3x3 block of the cells around it, in miniature.
  if (vFx.z > 0.01) {
    vec2 sub = floor(vLocal * 3.0);
    vec2 nc = clamp(vCell + sub - 1.0, vec2(0.0), uGrid - 1.0);
    float gi = floor(texture2D(uTerm, (nc + 0.5) / uGrid).r * 255.0 + 0.5);
    if (gi < 0.5) gi = uWallGlyph;
    vec2 gc = vec2(mod(gi, uAtlasGrid.x), floor(gi / uAtlasGrid.x));
    float mini = texture2D(uAtlas, (gc + fract(vLocal * 3.0)) / uAtlasGrid).a;
    smooth_ = mix(smooth_, max(mini, smooth_ * 0.18), vFx.z);
  }
  float px = step(0.5, texture2D(uAtlasPx, vUv).a);
  // Shadows sample a blurrier mip, so their edges are soft.
  float soft = texture2D(uAtlas, vUv, 2.5).a;
  float a = (uPass > 1.5 ? soft : mix(smooth_, px, uPixelFont)) * vAlpha;
  vec3 col = vColor;
  // Dissolve morph: the old letter breaks into grains (a few per glyph) as the new one gathers.
  if (vXfade >= 0.0 && uPass < 0.5) {
    float was = mix(texture2D(uAtlas, vUv2).a, step(0.5, texture2D(uAtlasPx, vUv2).a), uPixelFont) * vAlpha;
    float n = grain(floor(vLocal * vec2(4.0, 7.0)) + vCell * 7.13);
    float m = uMorphStyle > 14.5 ? vXfade : smoothstep(n - 0.08, n + 0.08, vXfade * 1.16 - 0.08);
    float aNew = a * m;
    float aOld = was * (1.0 - m);
    a = min(1.0, aNew + aOld);
    col = (vColor * aNew + vColor2 * aOld) / max(aNew + aOld, 0.0001);
  }
  // A sub-cell mark, never a replacement glyph or extra glow. Off unless the lab asks.
  if (vEnchantment > 0.5 && uPass < 0.5) {
    float mark = smoothstep(0.12, 0.18, vLocal.x) * (1.0 - smoothstep(0.82, 0.88, vLocal.x))
      * smoothstep(0.88, 0.90, vLocal.y) * (1.0 - smoothstep(0.93, 0.95, vLocal.y));
    a = max(a, mark * 0.3 * vAlpha);
  }
  if (a < 0.03) discard;
  gl_FragColor = vec4(col, a);
}
`

export const PANEL_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`

export const PANEL_FRAG = /* glsl */ `
uniform float uTime;
uniform float uChaos;
uniform float uIntensity;
uniform vec3 uTint;
uniform float uEra;
uniform vec2 uSize;
uniform float uRelief;
uniform float uCedarFloor;
uniform float uSandFloor;
/** 1 while the glass fills the window (the title): an even glow, so no rectangle shows. */
uniform float uFill;
varying vec2 vUv;
${NOISE}
// Still, broad moss patches and soft needle grain; no time or gameplay randomness.
vec3 cedarGround(vec2 at) {
  float moss = noise(at * 0.19 + vec2(8.2, 3.7));
  float needles = noise(vec2(at.x * 2.4 + at.y * 1.6, at.y * 0.42));
  float grain = noise(at * 1.7 + 23.0) - 0.5;
  return vec3(0.023, 0.029, 0.018) + vec3(0.008, 0.019, 0.010) * moss
    + vec3(0.015, 0.009, 0.003) * needles + grain * 0.005;
}
// Weathered ground, fixed to the tablet: low ridges and fine sand, without a pulse or glow.
vec3 sandGround(vec2 at) {
  float dune = noise(at * vec2(0.13, 0.28) + 7.0);
  float ridge = 0.5 + 0.5 * sin(at.y * 1.9 + noise(at * 0.12) * 6.0 + at.x * 0.17);
  float grain = noise(at * vec2(3.7, 5.1) + 31.0) - 0.5;
  return vec3(0.034, 0.025, 0.016) + vec3(0.027, 0.018, 0.009) * dune
    + vec3(0.012, 0.008, 0.004) * ridge + grain * 0.009;
}
void main() {
  vec2 p = vUv;
  float glass = smoothstep(4.3, 4.95, uEra);
  // Rounded corners and a lit rim once the tube becomes a pane of glass.
  vec2 q = abs(p - 0.5) * uSize;
  vec2 hb = uSize * 0.5 - 1.6;
  float sd = length(max(q - hb, 0.0)) - 1.6;
  float edge = min(min(p.x, 1.0 - p.x), min(p.y, 1.0 - p.y));
  float frame = mix(smoothstep(0.0, 0.03, edge), smoothstep(0.0, -0.25, sd), glass);
  vec3 col = vec3(0.012, 0.022, 0.016) + uTint * 0.02;
  col += vec3(0.02, 0.05, 0.03) * mix(1.0 - length(p - 0.5) * 1.3, 0.8, uFill);
  float w = uChaos * uIntensity;
  // Hairline cracks in the glass deeper down.
  float n = fbm(p * vec2(9.0, 5.0) + 3.0);
  float crack = smoothstep(0.012, 0.0, abs(n - 0.5)) * smoothstep(0.45, 0.9, w);
  col += vec3(0.8, 0.3, 1.0) * crack * 0.25;
  float alpha = mix(0.97, 0.62, smoothstep(0.1, 1.0, w)) * frame;
  alpha = max(alpha, crack * 0.6);
  // Frosted: thinner, cooler, grained, with a bright edge.
  float rim = smoothstep(-0.6, -0.05, sd) * smoothstep(0.1, -0.05, sd);
  col = mix(col, vec3(0.03, 0.035, 0.06) + uTint * 0.02 + (fbm(p * 90.0) - 0.5) * 0.02, glass);
  col += vec3(0.6, 0.75, 1.0) * rim * 0.5 * glass;
  alpha = mix(alpha, max(0.78 * frame, rim * 0.9), glass);
  // The palace relief: the map becomes a slab of gypsum, lit from the upper left like the carving
  // on it, with a fine chisel grain, so the raised letters' shadows have stone to fall on. The slab
  // is the map's own rectangle, set into the dark glass: the side panel, the status and hint lines
  // and the messages keep their dark ground, where dim text still reads.
  if (uRelief > 0.0) {
    vec2 cell = vec2((uSize.x - 3.0) / ${COLS}.0, (uSize.y - 2.0) / ${ROWS}.0);
    vec2 at = (p - 0.5) * uSize;
    float left = ${MAP_X - COLS / 2}.0 * cell.x;
    float top = ${ROWS / 2 - MAP_Y}.0 * cell.y;
    float bottom = ${ROWS / 2 - MAP_Y - MAP_H}.0 * cell.y;
    float slab = smoothstep(left - 0.35 * cell.x, left + 0.05 * cell.x, at.x)
      * smoothstep(bottom - 0.2 * cell.y, bottom + 0.05 * cell.y, at.y) * (1.0 - smoothstep(top - 0.05 * cell.y, top + 0.2 * cell.y, at.y));
    float grain = fbm(p * vec2(150.0, 90.0)) * 0.55 + fbm(p * vec2(16.0, 10.0)) * 0.45;
    float rake = clamp(1.0 - 0.6 * (p.x + (1.0 - p.y)), 0.0, 1.0);
    vec3 stone = vec3(0.24, 0.215, 0.18) * (0.7 + 0.45 * rake) * (0.82 + 0.36 * grain);
    col = mix(col, stone, uRelief * slab);
    alpha = mix(alpha, 0.98 * frame, uRelief * slab);
  }
  // Keep ground textures inside the map: the sidebar, messages and border stay plain.
  if (uCedarFloor > 0.0 || uSandFloor > 0.0) {
    vec2 cell = vec2((uSize.x - 3.0) / ${COLS}.0, (uSize.y - 2.0) / ${ROWS}.0);
    vec2 at = (p - 0.5) * uSize / cell + vec2(${COLS / 2}.0, ${ROWS / 2}.0);
    float ground = smoothstep(${MAP_X}.0, ${MAP_X}.3, at.x)
      * (1.0 - smoothstep(${MAP_X + MAP_W}.0 - 0.3, ${MAP_X + MAP_W}.0, at.x))
      * smoothstep(${ROWS - MAP_Y - MAP_H}.0, ${ROWS - MAP_Y - MAP_H}.3, at.y)
      * (1.0 - smoothstep(${ROWS - MAP_Y}.0 - 0.3, ${ROWS - MAP_Y}.0, at.y));
    vec3 material = uCedarFloor > 0.0 ? cedarGround(at) : sandGround(at);
    float amount = max(uCedarFloor, uSandFloor) * ground;
    col = mix(col, material, amount);
    alpha = mix(alpha, 0.98 * frame, amount);
  }
  gl_FragColor = vec4(col, alpha);
}
`

/** The abyss behind the glass: a still, dark gradient in the level's colors. */
export const VOID_FRAG = /* glsl */ `
#define EYE_SCALE 2.6
uniform float uChaos;
uniform float uEye;
uniform vec3 uA;
uniform vec3 uB;
varying vec2 vUv;
${NOISE}
void main() {
  vec2 p = (vUv - 0.5) * vec2(3.2, 2.0);
  float rad = length(p);
  float ang = atan(p.y, p.x);
  vec3 col = mix(uB, uA, smoothstep(0.0, 1.6, rad)) * (0.18 + 0.3 * uChaos);
  // The eye beneath the bridge, open and unmoving. It sits whole inside the screen, so it reads as
  // an eye (an almond lid, an iris, a slit pupil) and not as a dark seam down the glass.
  if (uEye > 0.0) {
    vec2 q = p * EYE_SCALE;
    float halfH = 0.5 * max(0.0, 1.0 - q.x * q.x);
    float across = step(abs(q.x), 1.0);
    float lid = smoothstep(1.0, 0.8, abs(q.y) / max(halfH, 1e-3)) * across;
    float rim = exp(-pow((abs(q.y) - halfH) / 0.02, 2.0)) * across;
    float r = length(q);
    float irisR = 0.42;
    float iris = lid * smoothstep(irisR, irisR - 0.06, r) * (0.55 + 0.45 * fbm(vec2(atan(q.y, q.x) * 5.0, r * 9.0)));
    // Enki's eye in the Abzu: cold sweet water, not fire.
    col += uEye * vec3(0.1, 0.55, 0.75) * (iris * 0.6 + lid * 0.06 + rim * 0.16);
    float slit = smoothstep(0.06, 0.025, abs(q.x) / max(0.02, 1.0 - pow(q.y / irisR, 2.0))) * smoothstep(irisR, irisR - 0.04, abs(q.y));
    col *= 1.0 - uEye * slit * lid * 0.9;
  }
  gl_FragColor = vec4(col, 1.0);
}
`

/** CPU-driven glyph particles (hits, deaths, embers, bolts). */
export const PARTICLE_VERT = /* glsl */ `
attribute vec3 aPos;
attribute float aGlyph;
attribute vec4 aColor;
attribute vec2 aScaleRot;
uniform vec2 uAtlasGrid;
varying vec2 vUv;
varying vec4 vColor;
void main() {
  float c = cos(aScaleRot.y), s = sin(aScaleRot.y);
  vec2 v = position.xy * aScaleRot.x;
  v = vec2(v.x * c - v.y * s, v.x * s + v.y * c);
  vec2 uvCell = vec2(mod(aGlyph, uAtlasGrid.x), floor(aGlyph / uAtlasGrid.x));
  vUv = (uvCell + vec2(uv.x, 1.0 - uv.y)) / uAtlasGrid;
  vColor = aColor;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(aPos + vec3(v, 0.0), 1.0);
}
`

export const PARTICLE_FRAG = /* glsl */ `
uniform sampler2D uAtlas;
varying vec2 vUv;
varying vec4 vColor;
void main() {
  float a = texture2D(uAtlas, vUv).a * vColor.a;
  if (a < 0.02) discard;
  gl_FragColor = vec4(vColor.rgb, a);
}
`

/**
 * Background-only era effects. Runs on the abyss behind the glass before the terminal text is
 * drawn, so nothing here can duplicate, streak or bury the map. `uEvent` (0..1) is the envelope of
 * an arrival or a rare burst: the strong effects live there, not in every frame.
 */
export const BG_FRAG = /* glsl */ `
uniform sampler2D tDiffuse;
uniform float uTime;
uniform float uEra;
uniform float uIntensity;
uniform float uEvent;
uniform vec2 uPlayer;
uniform float uAspect;
varying vec2 vUv;
${NOISE}
void main() {
  float e = uEra;
  vec2 uv = vUv;
  vec2 asp = vec2(uAspect, 1.0);
  // 8: a few blocks of the abyss slip out of place, only during an event.
  float mosh = smoothstep(7.3, 7.95, e) * uEvent * uIntensity;
  if (mosh > 0.0) {
    vec2 blk = floor(uv * vec2(18.0, 10.0));
    float t8 = floor(uTime * 4.0);
    float on = step(0.86, hash(blk + t8 * 0.173));
    uv += (vec2(hash(blk + 3.1 + t8), hash(blk + 7.7 - t8)) - 0.5) * vec2(0.08, 0.04) * on * mosh;
  }
  vec3 col = texture2D(tDiffuse, uv).rgb;
  // 6+: light shafts from the torch, falling through the dust behind the glass. Short and soft.
  float rt = smoothstep(5.3, 5.95, e);
  if (rt > 0.0) {
    vec2 dir = uPlayer - uv;
    vec3 acc = vec3(0.0);
    float decay = 1.0;
    float jit = hash(gl_FragCoord.xy);
    for (int i = 0; i < 16; i++) {
      vec2 sp = uv + dir * (float(i) + jit) / 16.0 * 0.4;
      acc += max(texture2D(tDiffuse, sp).rgb - 0.12, 0.0) * decay;
      decay *= 0.9;
    }
    float fall = exp(-length((uv - uPlayer) * asp) * 3.0);
    col += acc / 16.0 * vec3(1.0, 0.8, 0.55) * 0.9 * rt * fall;
  }
  // 300 ft: a warm pool of torchlight on the floor behind the glass, for the glyph shadows
  // to fall across.
  float pool = smoothstep(5.3, 5.95, e) * (1.0 - smoothstep(6.05, 6.7, e));
  if (pool > 0.0) {
    vec2 d = (uv - uPlayer) * asp;
    col += vec3(1.0, 0.82, 0.58) * exp(-dot(d, d) * 26.0) * 0.16 * pool;
  }
  // 7+: during an event the abyss dissolves into noise and is denoised back.
  float nn = smoothstep(6.3, 6.95, e);
  if (nn > 0.0) {
    vec3 z = vec3(hash(gl_FragCoord.xy + uTime), hash(gl_FragCoord.yx - uTime), hash(gl_FragCoord.xy * 1.3 + uTime * 2.0));
    col = mix(col, z * 0.35, nn * uEvent * 0.7);
  }
  gl_FragColor = vec4(col, 1.0);
}
`

/**
 * The final pass: the screen itself, over background and text alike, so it stays quiet. As
 * `uEra` (0..10, one per depth) rises, the display moves through graphics history: phosphor CRT,
 * interlaced raster, 16-color palette, early-3D banding, an HD glow around the torch, a pane of
 * glass, and gravitational lensing around the boss (Enki). Each era loads a level its own way
 * (`uResolve`, 1 -> 0 after arrival); the louder era effects live in BG_FRAG. Motion scales with
 * `uIntensity` (calm mode) and distortions stay clear of the player (`uPlayer`, screen uv).
 */
export const CRT_FRAG = /* glsl */ `
uniform sampler2D tDiffuse;
uniform float uTime;
uniform float uChaos;
uniform float uIntensity;
uniform float uGlitch;
uniform float uHurt;
uniform float uFlash;
uniform float uPower;
uniform float uCurve;
/** The tube's darkened corners: 1 normally, 0 while the glass fills the window (the title). */
uniform float uVignette;
uniform float uCleanDisplay;
uniform vec2 uRes;
uniform float uEra;
uniform float uResolve;
uniform vec2 uPlayer;
uniform float uAspect;
uniform float uPixelRatio;
uniform float uEvent;
uniform vec4 uLens[4];
/** Lab screen look (LOOKS in looks.ts); 0 is none. */
uniform float uLook;
uniform float uLookMix;
varying vec2 vUv;
${NOISE}
${LOOK_GLSL}
vec2 curve(vec2 uv) {
  uv = uv * 2.0 - 1.0;
  vec2 off = abs(uv.yx) * vec2(0.22, 0.28);
  uv += uv * off * off * uCurve;
  return uv * 0.5 + 0.5;
}
float win(float e, float a, float b, float c, float d) { return smoothstep(a, b, e) * (1.0 - smoothstep(c, d, e)); }
float bayer2(vec2 a) { a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
vec3 ega(vec3 c) {
  // Nearest of the sixteen EGA colors.
  vec3 pal[16] = vec3[16](
    vec3(0.0), vec3(0.0, 0.0, 0.667), vec3(0.0, 0.667, 0.0), vec3(0.0, 0.667, 0.667),
    vec3(0.667, 0.0, 0.0), vec3(0.667, 0.0, 0.667), vec3(0.667, 0.333, 0.0), vec3(0.667),
    vec3(0.333), vec3(0.333, 0.333, 1.0), vec3(0.333, 1.0, 0.333), vec3(0.333, 1.0, 1.0),
    vec3(1.0, 0.333, 0.333), vec3(1.0, 0.333, 1.0), vec3(1.0, 1.0, 0.333), vec3(1.0));
  vec3 best = pal[0];
  float bd = 9.0;
  for (int i = 0; i < 16; i++) {
    vec3 d = (c - pal[i]) * vec3(0.9, 1.2, 0.7);
    float dd = dot(d, d);
    if (dd < bd) { bd = dd; best = pal[i]; }
  }
  return best;
}
bool inside(vec2 uv) { return uv.x >= 0.0 && uv.x <= 1.0 && uv.y >= 0.0 && uv.y <= 1.0; }
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
void main() {
  if (uCleanDisplay > 0.5) {
    vec3 plain = texture2D(tDiffuse, vUv).rgb;
    // Keep the useful warning of a hit without splitting, shaking or obscuring the letters.
    plain = mix(plain, plain * vec3(1.3, 0.75, 0.75), clamp(uHurt, 0.0, 1.0) * 0.3);
    gl_FragColor = vec4(plain, 1.0);
    return;
  }
  float e = uEra;
  float k = uIntensity;
  float crt = 1.0 - smoothstep(3.3, 3.95, e);
  vec2 uv = curve(vUv);
  uv.y = (uv.y - 0.5) / max(uPower, 0.004) + 0.5;
  uv.x = (uv.x - 0.5) / max(0.02, min(1.0, uPower * 6.0)) + 0.5;
  vec2 frame = uv;
  vec2 asp = vec2(uAspect, 1.0);
  float safe = smoothstep(0.05, 0.2, length((uv - uPlayer) * asp));
  float w = uChaos * k;

  // ── Where to look: lensing, arrival datamosh, interlace, level-entry mosaic ────────────
  float ring = 0.0;
  float faintRing = 0.0;
  float core = 1.0;
  for (int i = 0; i < 4; i++) {
    vec4 L = uLens[i];
    if (L.z <= 0.0) continue;
    vec2 d = (uv - L.xy) * asp;
    float r = max(length(d), 1e-4);
    float R = L.z;
    // Thin-lens point mass: light seen at r left the source at r - R^2 / r.
    float defl = R * R / max(r, R * 0.45);
    uv -= (d / r) / asp * defl * mix(0.35, 1.0, safe) * (0.5 + 0.5 * k);
    // Only the boss wears the bright Einstein ring; lesser lenses keep a faint, warm one.
    float ringAt = exp(-pow((r - R) / (R * 0.16), 2.0));
    ring += ringAt * L.w;
    faintRing += ringAt * 0.18 * (1.0 - L.w);
    core *= mix(1.0, smoothstep(R * 0.28, R * 0.62, r), L.w);
  }
  // 8: arriving, the whole screen datamoshes for a moment.
  float mosh = smoothstep(7.3, 7.95, e) * uResolve;
  if (mosh > 0.0) {
    vec2 blk = floor(uv * vec2(26.0, 15.0));
    float t8 = floor(uTime * 3.0);
    float on = step(1.0 - 0.5 * mosh, hash(blk + t8 * 0.173)) * safe;
    vec2 mv = (vec2(hash(blk + 3.1 + t8), hash(blk + 7.7 - t8)) - 0.5) * vec2(0.06, 0.03);
    uv += mv * on * k;
  }
  float il = win(e, 0.3, 0.95, 1.05, 1.7);
  float odd = mod(floor(gl_FragCoord.y / 2.0), 2.0);
  uv.x += il * odd * 0.0008;
  float mosaicE = smoothstep(1.3, 1.7, e) * (1.0 - smoothstep(6.3, 6.7, e));
  float egaE = win(e, 1.3, 1.95, 2.05, 2.7);
  float px = max(mix(1.0, 56.0, uResolve * uResolve) * mosaicE, 1.0);
  if (px > 1.5) uv = (floor(uv * uRes / px) + 0.5) * px / uRes;

  // ── What it looks like ────────────────────────────────────────────────────────────────
  float row = floor(uv.y * 48.0);
  float tick = floor(uTime * 18.0);
  float g = uGlitch + w * 0.12 * step(0.985, hash(vec2(tick * 0.37, 1.0)));
  float band = step(1.0 - g * 0.35, hash(vec2(row, tick)));
  uv.x += band * (hash(vec2(row * 1.3, tick)) - 0.5) * 0.09 * (g + 0.2);
  uv = clamp(uv, 0.0, 1.0);
  float ab = 0.0004 * crt + g * 0.006 + uHurt * 0.004;
  vec3 col;
  col.r = texture2D(tDiffuse, uv + vec2(ab, 0.0)).r;
  col.g = texture2D(tDiffuse, uv).g;
  col.b = texture2D(tDiffuse, uv - vec2(ab, ab * 0.5)).b;

  // 2: sixteen colors, the way a DOS screen looked: crisp text snapped to the EGA palette on a
  // clean black. Only bright pixels snap; glow and glass in between sink toward black, so
  // nothing in the background turns into gray blocks.
  if (egaE > 0.01) {
    float lum = dot(col, vec3(0.3, 0.5, 0.2));
    float lit = smoothstep(0.3, 0.45, lum);
    // Push the color away from gray first, so pale green text lands on EGA green, gold on yellow
    // and so on, instead of everything snapping to gray and white.
    float grey = dot(col, vec3(0.3, 0.59, 0.11));
    vec3 vivid = max(vec3(0.0), vec3(grey) + (col - vec3(grey)) * 2.2);
    col = mix(col, mix(col * 0.3, ega(vivid * 1.1), lit), egaE);
  }
  // 3: 15-bit color banding of the polygon era.
  float poly = win(e, 2.3, 2.95, 3.05, 3.7);
  col = mix(col, floor(col * 24.0 + bayer4(gl_FragCoord.xy) - 0.5) / 24.0, poly * 0.8);
  // 4+: HD: no ghosts or streaks over the text; just a faint warmth around the torch.
  float hd = smoothstep(3.3, 3.95, e);
  if (hd > 0.0) {
    vec2 d = (uv - uPlayer) * asp;
    // A barely-there warmth around the torch; it tints the floor, never washes out a glyph.
    float halo = exp(-dot(d, d) * 40.0) * 0.035;
    col += vec3(1.0, 0.86, 0.62) * halo * hd;
  }
  // 5+: glass: a specular gleam sweeps across a frosted pane.
  float glass = smoothstep(4.3, 4.95, e);
  if (glass > 0.0) {
    float s = fract((uv.x * 0.8 + uv.y * 0.45) * 0.5 - uTime * 0.035);
    float sheen = smoothstep(0.035, 0.0, abs(s - 0.5)) + 0.35 * smoothstep(0.12, 0.0, abs(s - 0.46));
    col += vec3(0.85, 0.92, 1.0) * sheen * 0.08 * glass * uEvent;
  }
  // 7: arriving, the whole screen resolves out of noise like a diffusion model's last steps.
  float denoise = smoothstep(6.3, 6.95, e) * (1.0 - smoothstep(7.05, 7.7, e)) * uResolve;
  if (denoise > 0.0) {
    vec3 z = vec3(hash(gl_FragCoord.xy + uTime), hash(gl_FragCoord.yx - uTime), hash(gl_FragCoord.xy * 1.3 + uTime * 2.0));
    col = mix(col, z * 0.7, denoise);
  }
  // 10: the Einstein ring around the boss (Enki), blue-green like deep water, and the dark at his heart.
  col = col * core + (ring * vec3(0.16, 0.68, 0.84) + faintRing * vec3(1.0, 0.5, 0.18)) * 0.55 * (0.6 + 0.4 * sin(uTime * 2.3));

  // ── The tube itself, fading as the eras modernise ─────────────────────────────────────
  float scan = 0.93 + 0.07 * sin(uv.y * uRes.y * 1.05);
  col *= mix(1.0, scan, crt);
  col *= 1.0 - il * odd * 0.15;
  col *= 1.0 - 0.012 * (0.5 + 0.5 * sin(uTime * 60.0)) * crt;
  // A little phosphor grain in the tube eras only.
  col += (hash(vUv * uRes + fract(uTime) * 100.0) - 0.5) * 0.012 * crt;
  float v = smoothstep(1.25, 0.25, length((vUv - 0.5) * vec2(1.25, 1.1)) * 1.4);
  col *= mix(1.0, mix(mix(0.8, 0.66, crt), 1.0, v), uVignette);
  // 0-1: on arrival, the raster beam paints the screen top to bottom.
  float beamE = 1.0 - smoothstep(1.3, 1.7, e);
  if (uResolve > 0.0 && beamE > 0.0) {
    float y = 1.0 - (1.0 - uResolve) * 1.08;
    col *= mix(1.0, step(y, uv.y), beamE);
    col += vec3(0.5, 1.0, 0.7) * exp(-abs(uv.y - y) * 180.0) * 0.6 * beamE;
  }
  // From the HD era on, a filmic tone curve keeps the deep levels from blowing out.
  col = mix(col, aces(col * 0.9), hd);
  // A still grade from the lab (off in the game); the hurt tint and flashes stay on top of it.
  // The game blends the grade part way, so monsters and health keep enough of their own colors.
  if (uLook > 0.5) col = mix(col, applyLook(col, uv, uLook, tDiffuse, 1.0 / uRes), uLookMix);
  if (!inside(frame)) col = vec3(0.0);
  col = mix(col, col * vec3(1.5, 0.35, 0.35) + vec3(0.16, 0.0, 0.0), clamp(uHurt, 0.0, 1.0) * (1.0 - v * 0.5));
  col += uFlash * vec3(0.85, 1.0, 0.9);
  gl_FragColor = vec4(col, 1.0);
}
`
