/** Still screen grades available for auditioning in the lab. */
export interface LookDef { id: string; label: string; note: string }

/** Index 0 is "none"; the shader receives the index as a float uniform. */
export const LOOKS: LookDef[] = [
  { id: 'none', label: 'No look', note: 'The screen as the depth draws it.' },
  { id: 'clay', label: 'Baked clay', note: 'Warm letters are pressed into dark clay, like writing on a tablet.' },
  { id: 'lapis', label: 'Lapis and gold', note: 'Glazed lapis stays blue, gold stays gold, and the gypsum between them stays stone.' },
  { id: 'moon', label: 'Moonlight of Sin', note: 'Soft silver light cools the letters to blue.' },
  { id: 'sunset', label: 'Sunset of Šamaš', note: 'Letters pass from rose below to gold above.' },
  { id: 'ink', label: 'Bitumen and ink', note: 'Warm white letters stand sharply against black.' },
  { id: 'abzu', label: 'Night of the Abzu', note: 'Cyan letters cast a faint halo over deep navy.' },
  { id: 'fresco', label: 'Faded fresco', note: 'Warm pigments fade unevenly over dark plaster.' },
  { id: 'copper', label: 'Copper and verdigris', note: 'Bronze and copper give way to pale green patina.' },
  { id: 'basalt', label: 'Basalt stele', note: 'Pale letters are carved into dark gray stone.' },
  { id: 'carnelian', label: 'Carnelian and gold', note: 'Red-orange letters turn gold where they are brightest.' },
]

/** Included after the host shader's noise helpers; all texture coordinates are still. */
export const LOOK_GLSL: string = /* glsl */ `
float lookLuma(vec3 c) {
  return dot(max(c, vec3(0.0)), vec3(0.2126, 0.7152, 0.0722));
}

// Clamp to pixel centers so samples never wrap across opposite screen edges.
float lookSample(sampler2D src, vec2 uv, vec2 offset, vec2 texel) {
  vec2 p = clamp(uv + offset, texel * 0.5, vec2(1.0) - texel * 0.5);
  return clamp(lookLuma(texture2D(src, p).rgb), 0.0, 1.0);
}

vec3 applyLook(vec3 col, vec2 uv, float look, sampler2D src, vec2 texel) {
  // Defensive Off handling also makes the helper safe to call unconditionally.
  if (look < 0.5) return clamp(col, 0.0, 1.2);
  float y = clamp(lookLuma(col), 0.0, 1.0);
  vec3 c = vec3(0.0);
  float ceiling = 0.035 + 1.1 * y;

  if (look < 1.5) {
    // Recessed relief: the inner lower-right edge catches top-left light.
    float tl = lookSample(src, uv, texel * vec2(-1.0, 1.0), texel);
    float br = lookSample(src, uv, texel * vec2(1.0, -1.0), texel);
    float relief = (tl - br) * 0.12 * y;
    c = mix(vec3(0.035, 0.018, 0.010), vec3(1.12, 0.77, 0.49), y);
    c += vec3(1.0, 0.79, 0.57) * relief;
  } else if (look < 2.5) {
    // Keep the glaze's own colors: blue stays lapis, a warm bright letter goes gold, and stone
    // that is neither (the gypsum, a monster that is not gold or blue) stays itself.
    vec3 src = clamp(col, 0.0, 1.2);
    float warm = src.r - src.b;
    float cool = smoothstep(0.02, 0.18, src.b - src.r);
    float gilt = smoothstep(0.18, 0.42, warm) * smoothstep(0.28, 0.70, y);
    vec3 lapis = mix(vec3(0.03, 0.07, 0.20), vec3(0.28, 0.48, 1.02), smoothstep(0.08, 0.75, y));
    vec3 gold = vec3(1.08, 0.86, 0.34);
    c = mix(src, lapis, cool);
    c = mix(c, gold, gilt);
    // Staggered mortar, at most 0.008, and only on the darkest blue.
    vec2 brick = uv * vec2(24.0, 18.0);
    brick.x += mod(floor(brick.y), 2.0) * 0.5;
    vec2 edge = min(fract(brick), 1.0 - fract(brick));
    float mortar = 1.0 - smoothstep(0.015, 0.045, min(edge.x, edge.y));
    c += vec3(0.008) * mortar * cool * (1.0 - smoothstep(0.015, 0.05, y));
  } else if (look < 3.5) {
    // Retain 90 percent of the center, so thin strokes survive the softness.
    float nearY = lookSample(src, uv, vec2(texel.x, 0.0), texel);
    nearY += lookSample(src, uv, vec2(-texel.x, 0.0), texel);
    nearY += lookSample(src, uv, vec2(0.0, texel.y), texel);
    nearY += lookSample(src, uv, vec2(0.0, -texel.y), texel);
    float softY = mix(y, nearY * 0.25, 0.10);
    c = vec3(0.008, 0.014, 0.025) + softY * vec3(0.84, 0.94, 1.08);
    c += (clamp(col, 0.0, 1.0) - vec3(y)) * 0.08;
  } else if (look < 4.5) {
    vec3 tint = mix(vec3(0.94, 0.43, 0.73), vec3(1.16, 0.65, 0.25), smoothstep(0.0, 0.5, uv.y));
    tint = mix(tint, vec3(1.18, 1.03, 0.56), smoothstep(0.5, 1.0, uv.y));
    c = tint * y;
  } else if (look < 5.5) {
    float ink = smoothstep(0.05, 0.72, y);
    // Keep a fifth of the original chroma, gated by the same ink coverage.
    c = ink * (vec3(1.04, 1.00, 0.90) + 0.20 * (clamp(col, 0.0, 1.0) - vec3(y)));
  } else if (look < 6.5) {
    // Eight taps on a 2.5-pixel ring; diagonal radius is also 2.5 pixels.
    float halo = 0.0;
    for (int i = 0; i < 4; i++) {
      float a = float(i) * 1.570796327;
      vec2 axis = vec2(cos(a), sin(a));
      vec2 diagonal = vec2(axis.x - axis.y, axis.x + axis.y) * 0.707106781;
      halo += lookSample(src, uv, axis * texel * 2.5, texel);
      halo += lookSample(src, uv, diagonal * texel * 2.5, texel);
    }
    c = vec3(0.003, 0.012, 0.030) + y * vec3(0.64, 1.03, 1.12);
    c += vec3(0.25, 0.70, 0.90) * (halo * 0.125) * 0.045 * (1.0 - y);
    ceiling = 0.025 + y;
  } else if (look < 7.5) {
    float wear = clamp(fbm(uv * vec2(13.0, 9.0)), 0.0, 1.0);
    vec3 pigment = mix(vec3(y), clamp(col, 0.0, 1.0), 0.18) * vec3(1.04, 0.92, 0.78);
    c = vec3(0.119, 0.108, 0.096) + pigment * mix(0.70, 0.52, wear);
    // At y < 0.05 this stays below 0.132, even on unworn plaster.
    ceiling = 0.11 + 0.40 * y + 0.50 * y * y;
  } else if (look < 8.5) {
    c = mix(vec3(0.028, 0.019, 0.009), vec3(0.78, 0.36, 0.14), clamp(y * 2.0, 0.0, 1.0));
    c = mix(c, vec3(0.58, 1.09, 0.93), smoothstep(0.35, 1.0, y));
  } else if (look < 9.5) {
    float tl = lookSample(src, uv, texel * vec2(-1.0, 1.0), texel);
    float br = lookSample(src, uv, texel * vec2(1.0, -1.0), texel);
    float relief = (tl - br) * 0.10 * y;
    float grain = (clamp(noise(uv * vec2(640.0, 400.0)), 0.0, 1.0) - 0.5) * 0.012;
    c = vec3(0.021, 0.024, 0.029) + y * vec3(0.88, 0.93, 1.00);
    c += vec3(relief + grain * (1.0 - smoothstep(0.02, 0.12, y)));
  } else {
    c = vec3(0.023, 0.007, 0.003) + y * vec3(1.12, 0.46, 0.16);
    c = mix(c, vec3(1.18, 1.02, 0.48), smoothstep(0.65, 1.0, y));
  }

  // Limit halo/relief lift by the finished pixel, not the pre-pass samples.
  // For y < 0.05 the ordinary ceiling is < 0.09; Abzu is < 0.075.
  c = clamp(c, 0.0, 1.2);
  c *= min(1.0, ceiling / max(lookLuma(c), 0.0001));
  return c;
}
`
