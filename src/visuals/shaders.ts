// The pictures, one fragment shader each. They only see the uniforms in COMMON.
// Loud moments move and bend things. They hardly get brighter: a dark room full of people is no place for strobes.

import { MAP } from './voyage'

export const CORNERS = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID % 2, gl_VertexID / 2) * 4. - 1., 0, 1); }`

const COMMON = `#version 300 es
precision highp float;
out vec4 color;
uniform vec2 size;
uniform float time, flow, kick, clap, bass, lead, hats, atmos, perc, energy, tension, drop, steps, beat, awake, melt, row, words;
uniform vec4 block;
uniform int mirror;
uniform mat3 palette;
uniform sampler2D before, history, wave, code, text, lit;
const float PI = 3.14159265, TAU = 6.2831853;

mat2 turn(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
}
float fbm(vec2 p) { float v = 0., a = .5; for (int i = 0; i < 5; i++) { v += a * noise(p); p = turn(.6) * p * 2.03; a *= .5; } return v; }
/** The three colours of the track, around in a circle. */
vec3 ink(float t) {
  t = fract(t) * 3.;
  vec3 w = max(vec3(0), 1. - abs(vec3(t, t - 1., t - 2.)));
  w.x += max(0., t - 2.);
  return palette * w;
}
/** Loudness of a pitch, 0 low to 1 high, some moments ago (0 to 1, about four seconds). */
float pitch(float x, float ago) { return texture(history, vec2(clamp(x, .004, .996), row - ago * .98)).r; }
float sound(float x) { return texture(wave, vec2(x, .5)).r * 2. - 1.; }
float box(vec2 p, vec2 b) { vec2 d = abs(p) - b; return length(max(d, 0.)) + min(max(d.x, d.y), 0.); }
`

/** `draw` gets the place, y from -1 to 1. `trail` says how the last picture stays: zoom, turn, how much of it, colour drift. */
const FRAME = `
/** The running code, big enough to read. Letters that sound are lit, and as the next picture sees this one, they leave trails. */
vec3 write(vec3 c, vec2 uv) {
  vec2 cells = vec2(textureSize(lit, 0));
  vec2 b = (vec2(uv.x, 1. - uv.y) - block.xy) / block.zw;
  float line = floor(b.y * cells.y);
  b.x += (clap * .02 + drop * .25) * (hash(vec2(line, steps)) - .5) * step(.6, hash(vec2(steps, line)));
  vec2 out_ = max(abs(b - .5) - .5, 0.) * block.zw;
  c *= 1. - words * .72 * smoothstep(.05, 0., length(out_));
  if (max(out_.x, out_.y) > 0.) return c;
  vec2 cell = texelFetch(lit, ivec2(clamp(b * cells, vec2(0), cells - 1.)), 0).rg;
  vec3 tone = ink(cell.g * 1.7);
  tone /= max(max(tone.r, tone.g), max(tone.b, .01));
  tone = mix(tone, vec3(1), .12);
  float glyph = texture(text, b).r, halo = texture(lit, b).r;
  c += words * tone * halo * .25;
  c = mix(c, tone * 1.1, words * cell.r * .9);
  return mix(c, mix(mix(tone, vec3(1), .55) * .62, vec3(.01), smoothstep(.25, .6, cell.r)), glyph * words);
}
void main() {
  vec2 uv = gl_FragCoord.xy / size;
  vec2 p = (uv * 2. - 1.) * vec2(size.x / size.y, 1);
  vec2 q = p;
  if (mirror == 1 || mirror == 2) q.x = abs(q.x);
  if (mirror == 2) q.y = abs(q.y);
  if (mirror == 3) {
    float a = mod(atan(q.y, q.x) + time * .05, TAU / 6.);
    q = length(q) * vec2(cos(abs(a - PI / 6.)), sin(abs(a - PI / 6.)));
  }
  q *= 1. - kick * .07 - drop * .25 + tension * .35;
  q += tension * tension * .02 * vec2(sin(time * 61.), cos(time * 53.));
  vec3 now = max(draw(q), 0.);
  vec4 t = trail();
  // While one picture turns into the next, the old one runs away like wet paint.
  vec2 run = melt * .012 * vec2(noise(uv * 7. + time) - .5, noise(uv * 6. - time) - .3);
  vec2 back = turn(t.y * (1. - melt)) * p * (1. - t.x) / vec2(size.x / size.y, 1) * .5 + .5 + run;
  vec3 old = texture(before, back).rgb;
  old = mix(old, old.gbr, t.w);
  vec3 c = mix(max(now, old * t.z), old * .985, smoothstep(0., 1., melt) * .93);
  if (words > .01) c = write(c, uv);
  color = vec4(min(c, 12.), 1);
}`

const picture = (body: string) => COMMON + body + FRAME

const tunnel = picture(`
vec4 trail() { return vec4(.012 + kick * .02, .004, .72, .02); }
vec3 draw(vec2 p) {
  p += .35 * vec2(sin(flow * .7), cos(flow * .53)) * smoothstep(1.6, 0., length(p));
  float r = length(p) + 1e-3, a = atan(p.y, p.x) / TAU + .5;
  float z = .55 / r + flow * 1.6;
  a = fract(a + z * .035 * sin(time * .11) + time * .01);
  vec2 g = vec2(a * 24., z * 3.), id = floor(g), f = fract(g) - .5;
  float h = hash(vec2(mod(id.x, 24.), id.y));
  float loud = pitch(abs(id.x / 12. - 1.), clamp((1. - r) * .25, 0., 1.));
  float lit = step(.72 - .35 * energy - loud * .3, h);
  float wall = smoothstep(.02, -.02, max(abs(f.x), abs(f.y)) - (.18 + .28 * loud));
  float edge = smoothstep(.06, .0, abs(max(abs(f.x), abs(f.y)) - .46));
  vec3 c = ink(h * .5 + z * .04) * wall * lit * (.35 + 2.2 * loud) + ink(z * .04 + .4) * edge * (.1 + .5 * bass);
  float ring = smoothstep(.12, 0., abs(fract(z * .25 - flow * .8) - .5));
  c += ink(.33) * ring * (.15 + .5 * kick);
  return c * smoothstep(.02, .5, r);
}`)

const mandala = picture(`
vec4 trail() { return vec4(-.006, -.006, .8, .01); }
vec3 draw(vec2 p) {
  p *= turn(flow * .12);
  vec2 q = p * (1.15 + .25 * sin(time * .13));
  vec3 c = vec3(0);
  float near = 9.;
  vec2 shift = vec2(.72 + .1 * sin(flow * .31), .58 + .09 * cos(flow * .23) + .05 * bass);
  for (int i = 0; i < 8; i++) {
    q = abs(q) / clamp(dot(q, q), .08, 6.) - shift;
    q *= turn(.25 + .15 * sin(flow * .17));
    float d = min(abs(q.x), abs(q.y));
    near = min(near, length(q));
    float loud = pitch(float(i) / 8., length(p) * .12);
    c += ink(float(i) * .13 + length(p) * .2 - time * .03) * exp(-d * (26. - 12. * loud)) * (.05 + .55 * loud);
  }
  c += ink(.35 + time * .02) * exp(-near * 9.) * (.3 + kick * .5);
  return c * .75;
}`)

const bodies = picture(`
vec4 trail() { return vec4(.004, .0, .55, .0); }
vec4 ball[6];
float field(vec3 p) {
  float d = 9.;
  for (int i = 0; i < 6; i++) {
    float b = length(p - ball[i].xyz) - ball[i].w, h = clamp(.5 + .5 * (d - b) / .45, 0., 1.);
    d = mix(d, b, h) - .45 * h * (1. - h);
  }
  return d + (.035 + .05 * lead) * sin(p.x * 7. + flow * 3.) * sin(p.y * 6. - flow * 2.) * sin(p.z * 7.);
}
vec3 draw(vec2 p) {
  float loud[6] = float[6](kick, bass, lead, hats, perc, atmos);
  for (int i = 0; i < 6; i++) {
    float f = float(i), t = flow * (.5 + f * .07) + f * 1.7;
    ball[i] = vec4(vec3(sin(t) * 1.15, cos(t * 1.3 + f) * .6, sin(t * .7 + f * 2.) * .6) * (1. + drop * .8), .36 + .34 * loud[i]);
  }
  vec3 eye = vec3(0, 0, -3.4), ray = normalize(vec3(p, 1.7));
  float t = 1.2, d = 1., close = 9.;
  for (int i = 0; i < 56; i++) { d = field(eye + ray * t); close = min(close, d); if (d < .003 || t > 7.) break; t += d * .8; }
  vec3 c = ink(.66 + p.y * .1) * (.05 + .05 * atmos) + ink(.1) * .10 * exp(-close * 5.) * (1. + 2. * bass);
  if (d < .02) {
    vec3 at = eye + ray * t; vec2 e = vec2(.004, 0);
    vec3 n = normalize(vec3(field(at + e.xyy) - field(at - e.xyy), field(at + e.yxy) - field(at - e.yxy), field(at + e.yyx) - field(at - e.yyx)));
    vec3 m = reflect(ray, n);
    float rim = pow(1. - max(0., -dot(n, ray)), 2.5);
    float stripes = smoothstep(.35, .5, abs(fract(m.y * 3. + m.x + flow * .5) - .5));
    c = ink(n.y * .25 + n.x * .15 + time * .03) * (.12 + .75 * stripes * pitch(abs(m.x), 0.)) + ink(m.y * .4 + .3) * rim * 1.6;
    c += pow(max(0., dot(m, normalize(vec3(.4, .8, -.6)))), 40.) * 1.5;
  }
  return c;
}`)

const ridges = picture(`
vec4 trail() { return vec4(.0, .0, .35, .0); }
vec3 draw(vec2 p) {
  p.y += .1; p *= turn(.06 * sin(time * .1));
  vec3 c = vec3(0);
  float w = 2.2 * 2. / size.y;
  // From the front to the back: whatever stands in front hides the rest.
  for (int i = 0; i < 34; i++) {
    float f = float(i) / 34., deep = 1. / (1. - f * .72);
    float x = p.x * deep * .62;
    float rough = pitch(abs(x) * .95 + .02, f * .9) * (1. - smoothstep(.75, 1.15, abs(x)));
    float y = -1.05 + f * 1.55 + rough * rough * (.75 + .5 * bass) / deep + .012 * noise(vec2(x * 40., f * 90. + time)) * energy;
    float d = p.y - y;
    vec3 line = ink(f * .6 + rough * .35 - time * .02) * (1. - f * .6) * (.35 + 1.8 * rough);
    c += line * smoothstep(w * 1.6, 0., abs(d)) ;
    if (d < 0.) { c += line * .10 * exp(d * 9.); return c; }
  }
  float r = length(p - vec2(0, .55));
  float sun = smoothstep(.012, 0., r - .3 - .05 * kick) * step(.25 + .5 * (.9 - p.y), fract(p.y * 14. - flow * .6) + .35);
  return c + ink(.33 + p.y * .2) * sun * .9 + ink(.66) * .06 * exp(-r);
}`)

const cathedral = picture(`
vec4 trail() { return vec4(.006, .002 + .006 * clap, .6, .01); }
vec3 draw(vec2 p) {
  vec3 eye = vec3(.25 * sin(flow * .4), .25 * cos(flow * .33), flow * 1.5), ray = normalize(vec3(p, 1.25 - .4 * drop));
  ray.xy *= turn(flow * .15);
  float t = .05;
  vec3 c = vec3(0);
  for (int i = 0; i < 60; i++) {
    vec3 q = eye + ray * t;
    float cell = floor(q.z / 4.);
    q.z = mod(q.z, 4.) - 2.;
    q.xy *= turn(cell * .4);
    q.xy = abs(mod(q.xy + 2., 4.) - 2.);
    float s = 1.;
    for (int k = 0; k < 4; k++) {
      q = abs(q) - vec3(.62, .75, .55 + .1 * bass);
      q.xy *= turn(.42 + .12 * sin(flow * .2)); q.xz *= turn(.3);
      q *= 1.35; s *= 1.35;
    }
    float d = box(q.xy, vec2(.05)) / s, e = (abs(max(abs(q.x), abs(q.z)) - .5) + .02) / s;
    float step_ = max(.012, min(d, e) * .8);
    float loud = pitch(fract(cell * .37), t * .06);
    c += ink(cell * .21 + t * .05) * .0009 * (.4 + 2.6 * loud) / (.0012 + d * d * 30.) * exp(-t * .3) * .5;
    c += ink(cell * .21 + .33) * .0006 / (.0015 + e * e * 40.) * exp(-t * .4) * (.3 + 1.2 * kick) * .4;
    t += step_;
    if (t > 11.) break;
  }
  c *= .4;
  return c * c * 1.6 + c * .3;
}`)

const scope = picture(`
vec4 trail() { return vec4(.022 + .035 * kick, .012 * sin(time * .17) + .015 * clap, .93, .012); }
vec3 draw(vec2 p) {
  float r = length(p), a = atan(p.x, p.y) / PI, w = 3. / size.y;
  float s = sound(abs(a) * .9 + .05);
  float size_ = .42 + .12 * bass + .25 * s * (.4 + energy);
  float circle = abs(r - size_);
  vec2 q = p * turn(flow * .3);
  float line = abs(q.y - .5 * sound(clamp(q.x * .28 + .5, 0., 1.)) * smoothstep(1.8, .4, abs(q.x)));
  float star = abs(r - .16 - .3 * pitch(abs(fract(a * 3.) * 2. - 1.), 0.));
  vec3 c = ink(time * .05 + abs(a) * .4) * (smoothstep(w * 2., 0., circle) * 1.3 + .004 / (circle + .01));
  c += ink(time * .05 + .4) * smoothstep(w * 1.5, 0., line) * (.25 + lead);
  c += ink(time * .05 + .7) * smoothstep(w * 1.5, 0., star) * (.3 + hats);
  return c * .55;
}`)

const code = picture(`
vec4 trail() { return vec4(.02 + .05 * kick, .0, .62 + .15 * energy, .06); }
vec3 draw(vec2 p) {
  // Four walls of running code. Now and then a hit shifts some lines.
  p *= turn(.25 * sin(flow * .25));
  float slip = step(.8, hash(vec2(floor(p.y * 14.), steps))) * (kick * .22 + drop * .5);
  p.x += slip * (hash(vec2(floor(p.y * 14.), steps + 3.)) - .5);
  p -= .22 * vec2(sin(flow * .5), cos(flow * .37));
  bool side = abs(p.x) > abs(p.y) * 1.5;
  vec2 q = side ? vec2(p.x / 1.5, p.y / 1.5) : p.yx * vec2(1, 1. / 1.5);
  float deep = 1. / max(abs(q.x), .02);
  float along = deep * .42 + flow * .5, across = q.y * deep * .5 + .5;
  // Every wall the right way round for somebody who looks ahead.
  vec2 at = side ? vec2(-sign(p.x) * along, across * .5 + (p.x > 0. ? .5 : 0.)) : vec2(across, -sign(p.y) * along);
  float ink_ = texture(code, at).r;
  float loud = pitch(fract(across), clamp(deep * .07, 0., 1.));
  vec3 c = ink(along * .15 + (side ? .33 : 0.)) * ink_ * (.3 + 2.4 * loud + kick * .3);
  c *= smoothstep(9., 1.5, deep);
  return c + ink(.66) * .35 * exp(-length(q) * 9.) * (.3 + bass);
}`)

const crowd = picture(`
vec4 trail() { return vec4(.0, .0, .3, .0); }
/** The dancer from the app. Feet at zero, 68 high. x: body, y: face. */
vec2 dancer(vec2 q, float air, float arms, bool cool, bool sleep) {
  float d = box(q - vec2(0, 42), vec2(36, 26));
  for (int i = 0; i < 4; i++) {
    float x = float[4](-28., -14., 14., 28.)[i];
    d = min(d, box(q - vec2(x, 9. + (i % 2 == 0 ? air * 7. : 0.)), vec2(4, 9)));
  }
  vec2 a = vec2(abs(q.x) - 34., q.y - 42.) * turn(-arms);
  d = min(d, box(a - vec2(8, 0), vec2(8, 7)));
  vec2 e = vec2(abs(q.x) - 18.5, q.y - 47.5);
  float face = box(e, sleep ? vec2(5.5, 1.5) : vec2(3.5, 6.5));
  if (cool) face = min(box(q - vec2(0, 54), vec2(36, 2)), box(vec2(abs(q.x) - 16.5, q.y - 49.), vec2(10.5, 7)));
  return vec2(d, face);
}
vec3 draw(vec2 p) {
  vec3 c = vec3(0);
  // Light from behind the crowd.
  float a = atan(p.x, p.y + .2);
  float beam = pow(.5 + .5 * sin(a * 12. + sin(flow * .8) * 5.), 8.);
  c += ink(floor(a * 3.) * .17 + time * .05) * beam * (.12 + .5 * lead) * smoothstep(-.4, .7, p.y);
  float bars = pitch(floor(abs(p.x) * 16.) / 28., 0.);
  c += ink(.33 + p.y * .2) * step(p.y + .15, bars * 1.1) * .22 * step(.15, fract(p.x * 16.));
  bool cool = energy > .72 || drop > .1;
  for (int i = 0; i < 8; i++) {
    float f = (float(i) + fract(flow * .25)) / 8.;
    float near = mix(3.2, .28, sqrt(clamp(f, 0., 1.)));
    float id = float(i) - floor(flow * .25), ground = -near * .56;
    vec2 q = (p - vec2(0, ground)) / near;
    q.x += mod(id, 2.) * .2 + sin(flow * .4 + id) * .1;
    float col = floor(q.x / .4 + .5);
    q.x -= col * .4;
    float own = hash(vec2(col, id)), side = mod(col + steps, 2.) * 2. - 1.;
    float jump = awake * sin(PI * clamp(fract(beat + own * .06), 0., 1.)) * (.25 + .75 * energy);
    q.y -= jump * .12 * (.6 + own * .6);
    q *= turn(side * jump * .18 * step(.4, own));
    q.y /= 1. - kick * .22 * awake; q.x /= 1. + kick * .15 * awake;
    vec2 d = dancer(q * 260., jump, max(clap * 1.7, jump * .9) + .2 * hats * sin(time * 40. + own * 9.), cool, awake < .5) / 260.;
    float w = 1.6 / size.y / near;
    float body = smoothstep(w, -w, d.x);
    if (body > .01) {
      vec3 skin = mix(vec3(.69, .18, .09), ink(own * .9), step(.6, own));
      vec3 b = skin * (1.15 - f) * (.55 + .5 * kick * .4 + .4 * q.y / .26);
      b += ink(id * .2) * smoothstep(.014, .0, -d.x) * .8;
      b *= 1. - smoothstep(w, -w, d.y) * .97;
      return mix(c, b * smoothstep(1., .85, f), body);
    }
  }
  return c;
}`)

const smoke = picture(`
vec4 trail() { return vec4(.003, .001, .82, .0); }
vec3 draw(vec2 p) {
  p *= 1.1;
  float t = flow * .35 + time * .02;
  vec2 a = vec2(fbm(p + t), fbm(p + vec2(5.2, 1.3) - t));
  vec2 b = vec2(fbm(p + 3. * a + vec2(1.7, 9.2) + t * .6), fbm(p + 3. * a + vec2(8.3, 2.8)));
  float f = fbm(p + (3.2 + bass) * b);
  float vein = pow(1. - abs(2. * fract(f * 4. + pitch(length(b) * .6, 0.) * .4) - 1.), 9.);
  vec3 c = ink(a.x * .9 + time * .02) * f * f * f * 1.9 + ink(b.y + .3) * vein * (.12 + .9 * lead + .25 * kick);
  return c * smoothstep(.1, .75, length(b)) ;
}`)

const lasers = picture(`
vec4 trail() { return vec4(.002, .0, .5, .0); }
vec3 draw(vec2 p) {
  float haze = .35 + .9 * fbm(p * 1.6 + vec2(flow * .5, -time * .1));
  vec3 c = ink(.66) * haze * .06;
  for (int s = 0; s < 3; s++) {
    vec2 from = vec2(float(s - 1) * 1.15, s == 1 ? 1.15 : -1.15);
    vec2 d = p - from; if (s != 1) d.y = -d.y;
    float a = atan(d.x, -d.y), open = .35 + .55 * abs(sin(flow * .45 + float(s))) + .5 * drop;
    float sway = .5 * sin(flow * .7 + float(s) * 2.1) + (mod(steps, 2.) - .5) * .12;
    for (int i = 0; i < 9; i++) {
      float f = float(i) / 8., at = sway + (f - .5) * 2. * open;
      float loud = pitch(f, 0.), off = abs(sin(a - at)) * length(d);
      if (cos(a - at) < 0.) continue;
      c += ink(float(s) * .33 + f * .25 + time * .03) * haze * (.05 + 1.3 * loud) * (.0035 / (off + .002) * .5 + .02 * exp(-off * 18.));
    }
  }
  // A dance floor of light that answers from below.
  float r = length(p * vec2(.8, 1.)), ring = abs(fract(r * 2.5 - flow * 1.4) - .5);
  return c + ink(r * .3) * smoothstep(.07, 0., ring) * .3 * kick * haze;
}`)

const planets = picture(`
${MAP}
/** Where the camera is and how fast the comet flies. */
uniform vec4 eye;
/** The comet and its tail: place on the screen, distance, age. */
uniform vec4 path[TAIL];
uniform mat3 camera;
uniform int here;
/** The comet is drawn this much bigger. */
uniform float big;
vec4 trail() { return vec4(.002 + .03 * eye.w, .0, .3 + .5 * eye.w, .0); }
vec3 sky(vec3 ray) {
  vec3 a = abs(ray);
  vec2 q = a.x > a.y && a.x > a.z ? ray.yz / ray.x : a.y > a.z ? ray.xz / ray.y : ray.xy / ray.z;
  float face = a.x > a.y && a.x > a.z ? 1. : a.y > a.z ? 2. : 3.;
  vec3 c = vec3(0);
  for (int i = 0; i < 2; i++) {
    vec2 g = q * (22. + 26. * float(i)) + face * 31., id = floor(g), f = fract(g) - .5;
    float h = hash(id + 7.);
    vec2 off = (vec2(hash(id + 3.), hash(id + 5.)) - .5) * .7;
    float blink = .6 + 1.2 * hats * step(.5, hash(id + floor(time * 8.)));
    c += mix(vec3(1), ink(h * 9.), .5) * step(.72, h) * smoothstep(.09, .0, length(f - off)) * (h - .6) * 2.2 * blink;
  }
  float cloud = fbm(ray.xy * 2.2 + ray.z * 1.3 + 4.);
  c += ink(.66 + cloud * .3) * cloud * cloud * cloud * (.16 + .2 * atmos);
  return c;
}
/** The ground of planet i, straight out from its middle at n. */
vec3 ground(int i, vec3 n, float mine) {
  float around = atan(n.z, n.x) / TAU + .5;
  float loud = pitch(abs(n.y) * .9, 0.) * mine;
  vec2 flat_ = vec2(n.x + n.z * 1.7, n.y * 1.5 - n.z * .4);
  int kind = int(KIND[i].x);
  if (kind == 0) {
    float v = fbm(vec2(flat_.x * .7, n.y * 7. + float(i)) + .5 * noise(flat_ * 3.));
    return mix(DARK[i], BRIGHT[i], smoothstep(.25, .7, v + .25 * sin(n.y * 13.))) * (.8 + 1.4 * loud);
  }
  if (kind == 1) {
    float v = fbm(flat_ * 3. + float(i) * 4.), pits = smoothstep(.62, .75, noise(flat_ * 5. + 9.));
    vec3 c = mix(DARK[i], BRIGHT[i], v * v * 1.6) * (1. - .7 * pits);
    return c + ink(n.y * .4) * smoothstep(.05, .0, abs(fract(n.y * 6.) - .5)) * loud * 1.8;
  }
  if (kind == 2) {
    float v = fbm(flat_ * 2.6 + float(i) * 3.), crack = pow(1. - abs(2. * v - 1.), 9.);
    return DARK[i] * (.4 + v) + BRIGHT[i] * crack * (.9 + mine * (2. * bass + 1.5 * kick));
  }
  vec2 cells = kind == 3 ? vec2(28, 11) : vec2(44, 20);
  vec2 g = vec2(around, asin(clamp(n.y, -1., 1.)) / PI + .5) * cells, id = floor(g), f = abs(fract(g) - .5);
  float h = hash(id + float(i)), gap = smoothstep(.5, .4, max(f.x, f.y));
  if (kind == 3) return mix(DARK[i], BRIGHT[i], step(.5, h)) * gap * (.35 + step(.8, h) + 2. * loud * step(.3, h));
  if (kind == 4) {
    float glint = pow(hash(id + floor(time * 3. + h * 5.)), 10.);
    return gap * (mix(DARK[i], BRIGHT[i], h) * .6 + BRIGHT[i] * glint * (1.5 + 3. * hats * mine));
  }
  vec2 w = flat_ * 1.6 + 1.4 * vec2(fbm(flat_ * 1.4 + time * .06), fbm(flat_ * 1.4 - time * .05 + 5.));
  float v = fract(fbm(w) * 4. + time * .05);
  return mix(DARK[i], BRIGHT[i], smoothstep(.0, .5, v) * smoothstep(1., .6, v)) * (.8 + 1.5 * loud);
}
vec3 draw(vec2 p) {
  vec3 ray = normalize(camera * vec3(p, LENS_LENGTH));
  vec3 c = sky(ray), sun = normalize(vec3(.55, .6, -.5));
  float near = 1e5, edge = 0., pixel = 2.4 / size.y;
  int hit = -1;
  for (int i = 0; i < PLANETS; i++) {
    vec3 o = PLACE[i].xyz - eye.xyz;
    float mine = i == here ? 1. : 0., r = PLACE[i].w * (1. + .07 * kick * mine), b = dot(o, ray);
    if (b < 0.) continue;
    float off = sqrt(max(dot(o, o) - b * b, 0.));
    c += mix(BRIGHT[i], ink(.1), .3 * mine) * exp(-max(off - r, 0.) / r * 5.) * smoothstep(0., r * 2., b) * (.16 + mine * (.12 + .4 * bass));
    // Every kick sends a wave into space.
    c += ink(.3) * mine * kick * kick * smoothstep(.07, 0., abs(off / r - 1. - (1. - kick) * 1.7)) * .5;
    if (off < r) {
      float t = b - sqrt(r * r - off * off);
      if (t < near) { near = t; hit = i; edge = smoothstep(r, r - pixel * b, off); }
    }
  }
  if (hit >= 0) {
    float mine = hit == here ? 1. : 0.;
    vec3 n = normalize(eye.xyz + ray * near - PLACE[hit].xyz), m = n;
    m.xz *= turn(time * .07 + float(hit)); m.xy *= turn(.35);
    float light = max(dot(n, sun), 0.) * 1.1 + .07 + .12 * mine, rim = pow(1. - max(-dot(n, ray), 0.), 3.);
    vec3 own = ground(hit, m, mine);
    // Lava, pixels and the planet that plays shine by themselves.
    own *= light + (int(KIND[hit].x) == 2 || int(KIND[hit].x) == 3 ? .45 : 0.) + .25 * mine * energy;
    c = mix(c, own + BRIGHT[hit] * rim * (.35 + .5 * mine * lead), edge);
  }
  for (int i = 0; i < PLANETS; i++) {
    if (KIND[i].y < .5) continue;
    vec3 o = PLACE[i].xyz - eye.xyz, up = normalize(vec3(.35 * sin(float(i)), 1, .4));
    float t = dot(o, up) / dot(ray, up);
    if (t < 0. || t > near) continue;
    float far = length(ray * t - o) / PLACE[i].w;
    float band = smoothstep(1.4, 1.45, far) * smoothstep(2.05, 1.95, far);
    if (band <= 0.) continue;
    float x = (far - 1.4) / .65, loud = i == here ? pitch(x, 0.) : .25;
    float grain = .35 + .65 * noise(vec2(far * 38., float(i)));
    c = mix(c, mix(BRIGHT[i], DARK[i], x * .6) * grain * (.35 + 1.5 * loud), band * grain * .8);
  }
  // The tail is only as bright as its brightest piece, so its joints do not show.
  float glow = 0., old = 0.;
  for (int i = 0; i < TAIL - 1; i++) {
    vec4 a = path[i], b = path[i + 1];
    if (b.w > 1.) break;
    vec2 along = b.xy - a.xy;
    float h = clamp(dot(p - a.xy, along) / max(dot(along, along), 1e-7), 0., 1.);
    vec4 q = mix(a, b, h);
    if (q.z > near) continue;
    float wide = (.05 + .16 * q.w + .12 * abs(sound(q.w * .9 + .05)) * lead) * (1. - q.w * .5) * big;
    float g = exp(-length(p - q.xy) * q.z / LENS_LENGTH / wide) * pow(1. - q.w, 1.6);
    if (g > glow) { glow = g; old = q.w; }
  }
  c += mix(vec3(1), ink(old * .6 + time * .02), smoothstep(0., .25, old)) * glow * (.9 + .7 * energy);
  if (path[0].w < 1. && path[0].z < near) {
    float d = length(p - path[0].xy) * path[0].z / LENS_LENGTH / big;
    c += vec3(1) * smoothstep(.13 + .05 * kick, .05, d) * 1.5 + ink(.05) * (.025 + .03 * kick + .06 * drop) / (d * d + .03) * .8;
  }
  return c;
}`)

/** In the order of PICTURES. */
export const SHADERS = [tunnel, mandala, bodies, ridges, cathedral, scope, code, crowd, smoke, lasers, planets]

/** Glow, lens errors with the kick, film. */
export const LENS = `#version 300 es
precision highp float;
out vec4 color;
uniform vec2 size;
uniform float time, kick, clap, tension, drop;
uniform sampler2D before;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec3 at(vec2 uv) {
  vec3 glow = textureLod(before, uv, 2.).rgb * .22 + textureLod(before, uv, 4.).rgb * .2 + textureLod(before, uv, 6.).rgb * .16;
  return textureLod(before, uv, 0.).rgb + glow;
}
void main() {
  vec2 uv = gl_FragCoord.xy / size, m = uv - .5;
  float split = .0015 + .006 * kick + .008 * tension + .02 * drop;
  uv.x += clap * .006 * (hash(vec2(floor(uv.y * 60.), floor(time * 24.))) - .5);
  vec3 c = vec3(at(uv + m * split).r, at(uv).g, at(uv - m * split).b);
  // A build closes the curtain, the drop tears it open.
  c *= 1. - smoothstep(0., .03, abs(uv.y - .5) + tension * tension * .16 - .5);
  c *= 1. - dot(m, m) * .9;
  c *= 1. + drop * .5;
  c = (c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14);
  c = pow(clamp(c, 0., 1.), vec3(1. / 2.2));
  color = vec4(c + (hash(gl_FragCoord.xy + fract(time) * 91.) - .5) * .035, 1);
}`
