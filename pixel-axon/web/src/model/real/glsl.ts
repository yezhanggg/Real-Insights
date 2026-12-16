// GLSL for the real look (realLook.ts): the photo with its close-up tiles and lift, filtered window masks, rooms
// behind the glass, the facade, and the glass's reflection of the environment.
import { TREE_SHADE } from "./treeShade";

/** The photo and helpers, shared by the buildings and the ground. */
export const COMMON = /* glsl */ `
uniform sampler2D uPhoto;
uniform vec4 uPhotoBounds;
uniform vec3 uPhotoWB;
uniform sampler2D uTile0;
uniform sampler2D uTile1;
uniform sampler2D uTile2;
uniform sampler2D uTile3;
uniform vec4 uTileSlot[4]; // per slot: col (from the west), row (from the north), weight 0..1, -
uniform float uTileGrid;
uniform sampler2D uLiftMask;
uniform vec3 uLiftR;
uniform vec3 uLiftH;
uniform float uLive;     // 0: as flown (the photo unlit, its own shadows); 1: live sun (the lifted photo, lit)
uniform float uAlbedoK;  // the lifted photo to albedo: pi / (sun + sky irradiance on level ground when it was flown)
uniform float uSky;      // fallback sky brightness, when there is no environment map
uniform vec3 uSunW;      // toward the sun, world
uniform float uDay;      // 1 by day, 0 at night (the sun tool's sun below the horizon)
uniform float uNight;    // 0 by day, 1 once it is dark: the lights in the buildings
${TREE_SHADE}
// the photo graded as a photographer would grade the flight (a correction of the image, not of what it shows): white
// balanced on its lit surfaces (uPhotoWB, realLook.ts photoWhiteBalance; the shadows were already neutral), a touch of
// contrast around mid grey, the deepest shadows lifted, and a little more colour (1.12; the Blender renders' 1.08).
// As flown (unlit) it sits at the exposure where a white roof in full sun is 0.92 (realLook.ts FULL).
const float RL_FULL = 0.92;
vec3 photoLook(vec3 c) {
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c *= mix(vec3(1.0), uPhotoWB, smoothstep(0.02, 0.12, l));
  vec3 s = sqrt(max(c, 0.0));             // about perceptual
  s = (s - 0.42) * 1.07 + 0.42;           // contrast, pivot at mid grey
  s = max(s, s * 0.85 + 0.05);            // shadows lifted (below ~11 % linear)
  c = s * s;
  l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  return max(mix(vec3(l), c, 1.12), 0.0);
}
vec2 photoUV(vec2 xz) {
  return vec2((xz.x - uPhotoBounds.x) / (uPhotoBounds.z - uPhotoBounds.x), (-xz.y - uPhotoBounds.y) / (uPhotoBounds.w - uPhotoBounds.y));
}
// the photo as flown at uv, with explicit gradients (safe inside branches): the full-resolution tile where one is in
float rl_tileHit(vec4 s, vec2 key) { return s.z > 0.0 && abs(s.x - key.x) + abs(s.y - key.y) < 0.5 ? s.z : 0.0; }
vec3 photoGrad(vec2 uv, vec2 dx, vec2 dy) {
  uv = clamp(uv, 0.0, 1.0);
  vec3 c = textureGrad(uPhoto, uv, dx, dy).rgb;
  vec2 g = uv * uTileGrid;
  vec2 cell = min(floor(g), vec2(uTileGrid - 1.0));
  vec2 key = vec2(cell.x, uTileGrid - 1.0 - cell.y); // file rows run from the north
  vec2 t = g - cell;
  vec2 tdx = dx * uTileGrid;
  vec2 tdy = dy * uTileGrid;
  float w0 = rl_tileHit(uTileSlot[0], key);
  float w1 = rl_tileHit(uTileSlot[1], key);
  float w2 = rl_tileHit(uTileSlot[2], key);
  float w3 = rl_tileHit(uTileSlot[3], key);
  if (w0 > 0.0) c = mix(c, textureGrad(uTile0, t, tdx, tdy).rgb, w0);
  else if (w1 > 0.0) c = mix(c, textureGrad(uTile1, t, tdx, tdy).rgb, w1);
  else if (w2 > 0.0) c = mix(c, textureGrad(uTile2, t, tdx, tdy).rgb, w2);
  else if (w3 > 0.0) c = mix(c, textureGrad(uTile3, t, tdx, tdy).rgb, w3);
  return c;
}
// the photo with its shadows lifted (model3d/ortho.py lift(), linear light), times the albedo scale: for live sun
vec3 photoAlbedo(vec3 c, vec2 uv, vec2 dx, vec2 dy) {
  float m = textureGrad(uLiftMask, clamp(uv, 0.0, 1.0), dx, dy).r;
  return photoLook(max((c - uLiftH) * (1.0 + (uLiftR - 1.0) * m) + uLiftH, 0.0)) * uAlbedoK;
}
float rl_hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float rl_noise(vec3 p) {
  vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  float a = mix(mix(rl_hash(i), rl_hash(i + vec3(1,0,0)), f.x), mix(rl_hash(i + vec3(0,1,0)), rl_hash(i + vec3(1,1,0)), f.x), f.y);
  float b = mix(mix(rl_hash(i + vec3(0,0,1)), rl_hash(i + vec3(1,0,1)), f.x), mix(rl_hash(i + vec3(0,1,1)), rl_hash(i + vec3(1,1,1)), f.x), f.y);
  return mix(a, b, f.z);
}
float rl_fbm(vec3 p) { return 0.6 * rl_noise(p) + 0.3 * rl_noise(p * 2.03) + 0.1 * rl_noise(p * 4.1); }
// the Hue/Saturation/Value node with the hue left alone: saturation and value multiplied
vec3 rl_hsv(vec3 c, float s, float v) { float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); return max(mix(vec3(l), c, s) * v, 0.0); }
// a city sky, for when there is no environment map
vec3 rl_sky(vec3 d) {
  vec3 hor = vec3(0.80, 0.80, 0.78);
  vec3 zen = vec3(0.26, 0.42, 0.68);
  return uSky * mix(hor, zen, pow(max(d.y, 0.0), 0.55));
}
// Box-filtered pulses, so a grid of windows stays sharp up close and turns into its own average far away without
// shimmering. rl_fp: 1 on [a, b] of every unit period, averaged over w periods; rl_fb: one box [a, b], over w.
float rl_pi(float x, float a, float b) { return floor(x) * (b - a) + clamp(fract(x), a, b) - a; }
float rl_fp(float x, float a, float b, float w) { w = max(w, 1e-4); return clamp((rl_pi(x + 0.5 * w, a, b) - rl_pi(x - 0.5 * w, a, b)) / w, 0.0, 1.0); }
float rl_fb(float x, float a, float b, float w) { w = max(w, 1e-4); return clamp((min(x + 0.5 * w, b) - max(x - 0.5 * w, a)) / w, 0.0, 1.0); }
`;

/** A room behind a window (interior mapping): the eye ray through the glass into a box, its ceiling, floor, side
 *  walls and back wall, lit by daylight through the window (and, at night or now and then by day, by its own lamps). */
export const ROOM = /* glsl */ `
// g: the glass point in the room's frame (x across from its left wall, y up from its floor; metres), d: the ray into
// the room (z < 0), W x H x D the room. Returns radiance.
vec3 rl_room(vec2 g, vec3 d, float W, float H, float D, float r1, float r2, float r3, float office) {
  d.z = min(d.z, -0.05);
  float tx = d.x > 0.0 ? (W - g.x) / d.x : g.x / max(-d.x, 1e-4);
  float ty = d.y > 0.0 ? (H - g.y) / d.y : g.y / max(-d.y, 1e-4);
  float tz = D / -d.z;
  float t = min(min(tx, ty), tz);
  vec3 p = vec3(g, 0.0) + d * t;
  float depth = clamp(-p.z / D, 0.0, 1.0);
  vec3 wallC = mix(mix(vec3(0.62, 0.58, 0.52), vec3(0.50, 0.52, 0.54), r1), vec3(0.66, 0.64, 0.60), office);
  vec3 floorC = mix(mix(vec3(0.30, 0.21, 0.14), vec3(0.20, 0.19, 0.18), r2), vec3(0.24, 0.24, 0.25), office);
  vec3 c;
  float lamp = 0.0;
  if (t == tz) {
    c = wallC * 0.9;
    // something against the back wall: a dark shelf, desk or sofa below, a lighter band above
    float fx = p.x / W;
    float furn = step(p.y, mix(0.75, 1.05, r3)) * step(0.15 + 0.3 * r1, fx) * step(fx, 0.55 + 0.4 * r2);
    c = mix(c, mix(vec3(0.12, 0.10, 0.09), vec3(0.30, 0.28, 0.26), r3), furn);
  } else if (t == ty) {
    if (d.y > 0.0) {
      c = vec3(0.78, 0.77, 0.75); // ceiling
      // office ceilings: a grid of light panels
      vec2 q = fract(p.xz / vec2(1.2, 1.2) + r1);
      lamp = office * step(0.25, q.x) * step(q.x, 0.75) * step(0.3, q.y) * step(q.y, 0.7);
    } else {
      c = floorC; // floor
    }
  } else {
    c = wallC; // side walls
  }
  // daylight through the window, falling off into the room; a little bounce everywhere
  float day = uDay * (0.42 / (1.0 + 5.0 * depth * depth)) + 0.015;
  // lamps: offices often by day, homes at night
  float on = step(1.0 - mix(0.12 + 0.3 * office, 0.45, 1.0 - uDay), r3);
  vec3 lampC = mix(vec3(1.0, 0.78, 0.52), vec3(0.95, 0.97, 1.0), office);
  // after dark the eye adapts: a lamp-lit room reads bright against the night
  float lampI = 0.35 + 0.9 * uNight;
  return c * (day + on * lampI * lampC * (1.0 - 0.6 * depth)) + lamp * on * lampC * (1.4 + 1.6 * uNight);
}
`;

/** The facade (blender/real_look.py facade_material), per fragment, in the colour stage. Sets diffuseColor and the
 *  rl* globals the later stages read: roughness, coat (glass reflection) and its tint, the glass normal, emissive
 *  (rooms behind the glass), a shading normal (texture relief, window reveals), and for roofs the photo. */
export const FACADE = /* glsl */ `
{
  vec4 p0 = texelFetch(uFacade, ivec2(0, vFidR), 0); // fh gfh ww wh
  vec4 p1 = texelFetch(uFacade, ivec2(1, vFidR), 0); // sill shop seed bay
  vec4 p2 = texelFetch(uFacade, ivec2(2, vFidR), 0); // style fseed cornice
  vec3 cWall = texelFetch(uFacade, ivec2(3, vFidR), 0).rgb;
  vec3 cFrame = texelFetch(uFacade, ivec2(4, vFidR), 0).rgb;
  vec3 cGlass = texelFetch(uFacade, ivec2(5, vFidR), 0).rgb;
  float fh = p0.x, gfh = p0.y, ww = p0.z, wh = p0.w;
  float sill = p1.x, shopOn = p1.y, seed = p1.z, bay = max(p1.w, 0.1);
  float st = p2.x, fseed = p2.y, cornice = p2.z;
  float u = vFA.x, v = vFA.y, uspan = vFA.z, vtop = vFA.w, vbot = vFB.x;
  float kind = vFB.y;
  float tint = vHi > 1.5 ? 0.62 : (vHi > 0.5 ? 0.3 : 0.0);
  // derivatives first: everything below branches
  vec3 dpx = dFdx(vWP);
  vec3 dpy = dFdy(vWP);
  vec2 puv = photoUV(vXZ);
  vec2 pdx = dFdx(puv);
  vec2 pdy = dFdy(puv);
  vec2 uvx = dFdx(vec2(u, v));
  vec2 uvy = dFdy(vec2(u, v));
  float fwu = max(abs(uvx.x) + abs(uvy.x), 1e-4);
  float fwv = max(abs(uvx.y) + abs(uvy.y), 1e-4);
  vec3 nW = normalize(cross(dpx, dpy));
  vec3 Vw = inverseTransformDirection(isOrthographic ? vec3(0.0, 0.0, 1.0) : normalize(vViewPosition), viewMatrix);
  rlGN = nW;
  if (kind < 0.5) {
    // a roof: the photo, as flown (unlit) or lifted and lit by the live sun
    vec3 ph = photoGrad(puv, pdx, pdy);
    if (uLive > 0.5) {
      diffuseColor.rgb = mix(mix(photoAlbedo(ph, puv, pdx, pdy), vFeat, 0.7 * uTint), uHi, tint);
      rlRough = 0.92;
    } else {
      rlRoof = 1.0;
      rlPhoto = mix(mix(photoLook(ph) * RL_FULL * mix(vec3(1.0), 1.0 / uLiftR, treeShade(vWP)), vFeat, 0.7 * uTint), uHi, tint);
      diffuseColor.rgb = vec3(0.0);
    }
  } else {
    float curtain = abs(st - 5.0) < 0.5 ? 1.0 : 0.0;
    float garage = abs(st - 6.0) < 0.5 ? 1.0 : 0.0;
    float brick = abs(st - 0.0) < 0.5 ? 1.0 : 0.0;
    float ribbon = abs(st - 4.0) < 0.5 ? 1.0 : 0.0;
    float concrete = (abs(st - 3.0) < 0.5 || ribbon > 0.5 || garage > 0.5) ? 1.0 : 0.0;
    float office = (curtain > 0.5 || ribbon > 0.5 || abs(st - 2.0) < 0.5) ? 1.0 : 0.0;
    float fw = max(fwu, fwv); // metres per pixel
    // the wall's frame: t along u, up, nW out of the wall; the eye and the sun in it
    vec3 tW = normalize(vec3(-nW.z, 0.0, nW.x));
    vec3 Vt = vec3(dot(Vw, tW), Vw.y, dot(Vw, nW));
    vec3 Lt = vec3(dot(uSunW, tW), uSunW.y, dot(uSunW, nW));
    // bays and floors
    float cu = u / bay; float ci = floor(cu);
    float vc = v - gfh; float cv = vc / fh; float fi = floor(cv);
    float fbot = fi * fh + gfh;
    float wtop = (sill + wh) * fh + fbot;
    float wbot = sill * fh + fbot;
    float in_v = (vc > 0.0 && wtop < vtop - 0.45 && wbot > vbot + 0.15 && vtop - vbot > 2.4) ? 1.0 : 0.0;
    float in_u = rl_fb(u, 0.0, uspan, fwu);
    float wu = fwu / bay * 1.2;
    float wv = fwv / fh * 1.2;
    float hw = ww * 0.5;
    float fw_u = 0.07 / bay; float fw_v = 0.07 / fh;
    // close up: the window is set back in the wall. Where the eye ray meets the glass plane, and whether it hits a
    // reveal (jamb, sill, head) on the way.
    float near = (1.0 - smoothstep(0.035, 0.11, fw)) * (1.0 - curtain);
    float recess = mix(0.2, 0.12, max(concrete, office));
    vec2 q = vec2(u, v);
    float reveal = 0.0;
    vec3 revealN = nW;
    float headShade = 0.0;
    float opening = in_u * in_v * rl_fp(cu, 0.5 - hw, 0.5 + hw, wu) * rl_fp(cv, sill, sill + wh, wv);
    if (near > 0.0 && opening > 0.0) {
      float x0 = (ci + 0.5 - hw) * bay, x1 = (ci + 0.5 + hw) * bay;
      vec2 g = q - Vt.xy / max(Vt.z, 0.08) * recess;
      vec4 over = vec4(x0 - g.x, g.x - x1, wbot - g.y, g.y - wtop); // > 0: past that edge
      float m = max(max(over.x, over.y), max(over.z, over.w));
      if (m > 0.0) {
        reveal = near;
        revealN = over.x == m ? tW : (over.y == m ? -tW : (over.z == m ? vec3(0.0, 1.0, 0.0) : vec3(0.0, -1.0, 0.0)));
      } else {
        q = mix(q, g, near);
        // the head and jambs shade the glass from the sun
        if (Lt.z > 0.0) {
          vec2 s = g + Lt.xy / max(Lt.z, 0.05) * recess;
          headShade = near * (s.x < x0 || s.x > x1 || s.y < wbot || s.y > wtop ? 1.0 : 0.0);
        }
      }
    }
    // the window grid at q (on the glass plane when close up), box-filtered over the pixel
    float qcu = q.x / bay; float qci = floor(qcu);
    float qcv = (q.y - gfh) / fh;
    float window = in_u * in_v * rl_fp(qcu, 0.5 - hw, 0.5 + hw, wu) * rl_fp(qcv, sill, sill + wh, wv);
    float mid = ww > 0.55 ? rl_fp(qcu, 0.5 - fw_u * 0.45, 0.5 + fw_u * 0.45, wu) : 0.0;
    float glass = in_u * in_v * rl_fp(qcu, 0.5 - hw + fw_u, 0.5 + hw - fw_u, wu) * rl_fp(qcv, sill + fw_v, sill + wh - fw_v, wv) * (1.0 - mid);
    // storefront
    float shopV = shopOn * in_u * rl_fb(v, 0.35, gfh - 0.7, fwv);
    float shop = shopV * rl_fp(cu, 0.06, 0.94, wu);
    float shopGlass = shopOn * in_u * rl_fb(v, 0.43, gfh - 0.78, fwv) * rl_fp(cu, 0.1, 0.9, wu);
    // curtain wall: mullions at every bay, a spandrel at every floor
    float cwMull = 1.0 - rl_fp(cu, 0.05 / bay, 1.0 - 0.05 / bay, wu);
    float cwSpan = 1.0 - rl_fp(cv, 0.16, 1.0, wv);
    float cwGlass = rl_fb(v, 0.6, vtop - 0.3, fwv) * (1.0 - cwMull) * (1.0 - cwSpan);
    float cwFrame = rl_fb(v, 0.6, 1e5, fwv) * (1.0 - cwGlass);
    float garOpen = window * garage;
    float isGlass = mix(max(glass, shopGlass), cwGlass, curtain) * (1.0 - garage);
    float isFrame = clamp(mix(max(window - glass, shop - shopGlass), cwFrame, curtain) * (1.0 - garage), 0.0, 1.0);
    isGlass *= 1.0 - reveal;
    isFrame *= 1.0 - reveal;
    // per window: blinds, rooms; fades to the average as several windows share a pixel
    float vary = 1.0 - smoothstep(0.3, 0.9, max(wu, wv));
    float rnd = rl_hash(vec3(qci, fi, seed));
    float rnd2 = rl_hash(vec3(fi, qci, seed + 0.5));
    float rnd3 = rl_hash(vec3(qci + 0.37, fi, seed + 2.1));
    float blind = (rnd > 0.82 ? 1.0 : 0.0) * (1.0 - curtain);
    float blindV = qcv - floor(qcv) > sill + wh * (1.0 - rnd2 * 0.8) ? 1.0 : 0.0;
    float blindOn = mix(0.18 * 0.6, blind * blindV, vary) * (1.0 - curtain);
    // the room behind (radiance), and what the glass lets through
    vec3 roomC = vec3(0.04, 0.037, 0.034) * (0.3 + 0.7 * uDay) + vec3(0.03, 0.025, 0.02) * (1.0 - uDay) * 0.4;
    // rooms one to three bays wide, a floor high, 4-7 m deep; each lamp-lit or not as a whole (rl_room's own share),
    // so the lit windows seen from afar are the lit rooms seen close up
    float nb = 1.0 + floor(rl_hash(vec3(fi, seed, 3.3)) * 3.0);
    float ri = floor(qci / nb);
    float rr3 = rl_hash(vec3(ri + 0.5, fi, seed + 6.0));
    float share = mix(0.12 + 0.3 * office, 0.45, 1.0 - uDay);
    // far away, where single windows are under a pixel, the lit share still varies by patch (a few bays across, a
    // couple of floors up), so a lit city reads as scattered light rather than an even glow
    float pu = 4.0 * bay, pv = 2.0 * fh;
    float varyP = 1.0 - smoothstep(0.3, 0.9, max(fwu / pu, fwv / pv) * 1.2);
    float pHash = rl_hash(vec3(floor(u / pu), floor(max(vc, 0.0) / pv), seed + 13.0));
    float patchLit = clamp(share + (pHash - 0.5) * 1.8, 0.0, 1.0);
    float lit = mix(mix(share, patchLit, varyP), step(1.0 - share, rr3), vary);
    // after dark, a lit room's glow through the glass (warm homes, cooler offices), each lamp its own brightness;
    // blinds down glow too, softer. Curtain walls let less through: their rooms are lit brighter to read the same.
    vec3 lampC = mix(vec3(1.0, 0.74, 0.46), vec3(1.0, 0.88, 0.7), office);
    float lampK = mix(0.6, 0.95, office) * mix(1.0, 0.6 + 0.8 * rl_hash(vec3(ri, fi, seed + 8.0)), vary) * mix(1.0, 1.6, curtain);
    roomC += uNight * lit * lampC * lampK;
    float roomNear = (1.0 - smoothstep(0.05, 0.16, fw));
    if (roomNear > 0.0 && isGlass > 0.0) {
      float ru = q.x - ri * nb * bay;
      float fl = q.y - (fi * fh + gfh);
      float rr1 = rl_hash(vec3(ri, fi, seed + 4.0)), rr2 = rl_hash(vec3(fi, ri, seed + 5.0));
      vec3 d = -Vt;
      vec3 rc = rl_room(vec2(ru, fl), d, nb * bay, fh, mix(4.0, 7.0, rr2), rr1, rr2, rr3, office);
      roomC = mix(roomC, rc, roomNear * vary);
    }
    float transmit = mix(0.75, 0.3, curtain); // tinted, coated curtain-wall glass lets less through
    vec3 glassTint = mix(vec3(0.92, 0.95, 0.96), rl_hsv(cGlass, 0.9, 1.6), curtain);
    // wall: brick or stone, weathering, coping, cornice
    vec3 wallCol = cWall;
    // drawn bricks: each its own shade, then their average as they shrink below a pixel
    vec3 b2 = rl_hsv(cWall, 1.05, 0.82);
    vec3 brickAvg = mix(mix(cWall, b2, 0.5), vec3(0.46, 0.45, 0.42), 0.16);
    if (brick > 0.5) {
      float bfar = smoothstep(0.008, 0.03, fw);
      wallCol = brickAvg;
      if (bfar < 1.0) {
        float row = floor(v / 0.075);
        float bx = (u + mod(row, 2.0) * 0.1075) / 0.215;
        float mort = (fract(bx) * 0.215 < 0.012 || fract(v / 0.075) * 0.075 < 0.012) ? 1.0 : 0.0;
        vec3 bc = mix(mix(cWall, b2, rl_hash(vec3(floor(bx), row, fseed))), vec3(0.46, 0.45, 0.42), mort);
        wallCol = mix(bc, brickAvg, bfar);
      }
    }
    // close-up texture (CC0 tiling maps): albedo detail and relief
    float dn = (1.0 - smoothstep(0.025, 0.09, fw)) * uDetailOn;
    vec3 det = vec3(0.5);
    if (dn > 0.0) {
      vec2 o = vec2(fseed * 7.31, fseed * 3.17);
      if (brick > 0.5) det = textureGrad(uDetBrick, vec2(u, v) * uDetScale.x + o, uvx * uDetScale.x, uvy * uDetScale.x).rgb;
      else if (concrete > 0.5) det = textureGrad(uDetConcrete, vec2(u, v) * uDetScale.z + o, uvx * uDetScale.z, uvy * uDetScale.z).rgb;
      else det = textureGrad(uDetStone, vec2(u, v) * uDetScale.y + o, uvx * uDetScale.y, uvy * uDetScale.y).rgb;
      // the texture's own bricks replace the drawn ones close up
      wallCol = mix(wallCol, mix(wallCol, cWall, brick), dn);
      float k = det.r * 2.0;
      wallCol *= mix(1.0, k, dn * mix(0.55, 0.9, brick));
      wallCol = mix(wallCol, vec3(dot(wallCol, vec3(0.2126, 0.7152, 0.0722))) * 1.05, brick * dn * smoothstep(1.15, 1.5, k) * 0.7); // mortar
    }
    // stone mottling and rain streaks: noise finer than a pixel far away, so there its average (and no cost)
    float nfar = smoothstep(0.12, 0.3, fw);
    float stone = nfar < 1.0 ? mix(rl_fbm(vec3(u * 0.9 * 2.5, v * 0.9 * 2.5, fseed * 7.0)), 0.5, nfar) : 0.5;
    wallCol = mix(wallCol, rl_hsv(wallCol, 0.9, 0.82 + stone * 0.3), (1.0 - brick) * 0.25);
    float joints = rl_fp(v / 0.62, 0.0, 0.035, fwv / 0.62);
    wallCol = mix(wallCol, rl_hsv(wallCol, 1.0, 0.7), joints * (1.0 - brick) * 0.35 * (1.0 - concrete));
    // weathering, light: a well-kept city, rain streaks only close up and a little soiling at the base
    float grime = 0.04;
    if (nfar < 1.0) {
      float streak = rl_fbm(vec3(u * 1.3 * 3.0, v * 0.05 * 3.0, fseed * 5.0));
      grime = mix(clamp(streak * 1.6 - 0.55, 0.0, 1.0) * 0.22, 0.04, nfar);
    }
    float low = clamp(1.0 - v / 3.0, 0.0, 1.0);
    wallCol = mix(wallCol, rl_hsv(wallCol, 0.92, 0.72), clamp(grime + low * 0.12, 0.0, 1.0));
    float coping = rl_fb(v, vtop - 0.3, 1e5, fwv);
    wallCol = mix(wallCol, rl_hsv(cWall, 0.6, 1.25), coping * (1.0 - curtain));
    float tall = vtop - vbot > 3.0 ? 1.0 : 0.0;
    float corn = cornice * tall * rl_fb(v, vtop - 1.1, vtop - 0.3, fwv);
    float cornSh = cornice * tall * rl_fb(v, vtop - 1.45, vtop - 1.1, fwv);
    wallCol = mix(wallCol, rl_hsv(cWall, 0.45, 1.55), corn);
    wallCol = mix(wallCol, rl_hsv(cWall, 1.0, 0.35), cornSh * 0.8);
    float belt = cornice * (vc > 0.0 ? 1.0 : 0.0) * rl_fp(cv, 0.0, 0.18 / fh, wv);
    wallCol = mix(wallCol, rl_hsv(cWall, 0.5, 1.3), belt * 0.5);
    vec3 garCol = mix(vec3(0.0844, 0.0844, 0.0844), vec3(0.0908, 0.0844, 0.0723), step(0.6, rnd) * vary + 0.5 * (1.0 - vary));
    wallCol = mix(wallCol, garCol, garOpen);
    vec3 spanCol = rl_hsv(cGlass, 0.7, 0.55);
    // reveals: the wall's own material turned into the opening; the head of each opening a little darker
    vec3 base = mix(wallCol, cFrame, isFrame);
    base = mix(base, spanCol, curtain * cwSpan * (1.0 - cwMull));
    vec3 blindCol = vec3(0.6038, 0.5647, 0.4564);
    base = mix(base, mix(vec3(0.03), blindCol, blindOn), isGlass);
    float headBand = window * (1.0 - curtain) * rl_fp(qcv, sill + wh - 0.16 / fh, sill + wh, wv) * (1.0 - near);
    base *= 1.0 - 0.45 * headBand;
    base *= 1.0 - 0.55 * headShade * max(isFrame, isGlass * blindOn);
    base = mix(base, wallCol * 0.92, reveal);
    float rough = mix(0.78 + brick * 0.1, 0.45, isFrame);
    rough = mix(rough, 0.05, isGlass * (1.0 - blindOn));
    rough = mix(rough, 0.85, reveal);
    // the glass: each pane its own coat strength and a slight tilt, so a tower reflects a patchwork of sky and city
    float panel = rl_hash(vec3(ci, fi, seed + 7.0));
    float panel2 = rl_hash(vec3(fi, ci, seed + 9.0));
    float coat = mix(mix(0.16, 0.38, rnd), mix(0.6, 0.85, panel), curtain);
    coat = mix(mix(0.27, 0.75, curtain), coat, vary) * isGlass * (1.0 - blindOn * 0.5);
    coat += curtain * cwSpan * (1.0 - cwMull) * 0.3; // spandrel glass reflects too
    vec3 tilt = tW * (panel - 0.5) * 0.09 + vec3(0.0, 1.0, 0.0) * (panel2 - 0.5) * 0.07; // panels never quite flush: each catches its own bit of sky and cloud
    rlGN = normalize(nW + tilt * vary + tW * 0.035 * sin(vWP.y * 0.21 + seed) * curtain);
    vec3 refl = mix(vec3(0.42, 0.47, 0.52), rl_hsv(cGlass, 0.35, 1.9) + 0.25, curtain); // clear, low-iron coated glass
    // relief: the texture's normal on the wall, the reveals' own faces
    vec3 n = nW;
    if (dn > 0.0) {
      vec2 nt = (det.gb * 2.0 - 1.0) * dn * mix(0.7, 1.1, brick) * (1.0 - isGlass) * (1.0 - isFrame);
      n = normalize(nW + tW * nt.x + vec3(0.0, nt.y, 0.0));
    }
    n = normalize(mix(n, revealN, reveal));
    rlN = n;
    rlNOn = max(dn, reveal);
    // sky seen from the wall: little down in the street, more up the tower (the Blender renders' path-traced
    // occlusion, which screen-space AO alone does not reach)
    // (raised from the Blender calibration's 0.16-0.6: with the screen-space AO on top, the street walls read muddy)
    rlVis = mix(0.34, 0.75, smoothstep(0.0, 140.0, v)) * (1.0 - 0.35 * reveal);
    rlBounce = (1.0 - 0.5 * smoothstep(20.0, 150.0, v)) * (1.0 - 0.35 * reveal);
    if (kind > 1.5) { base = wallCol * 0.8; coat = 0.0; rough = 0.85; isGlass = 0.0; }
    base = mix(base, vFeat, 0.7 * uTint);
    diffuseColor.rgb = mix(base, uHi, tint);
    rlRough = rough;
    rlCoat = coat * (1.0 - tint);
    rlRefl = refl;
    rlEmit = roomC * mix(glassTint, vec3(0.95), 0.4 * uNight) * transmit * isGlass * (1.0 - blindOn * (1.0 - 0.55 * uNight * lit)) * (1.0 - tint) * (1.0 - uTint * 0.7);
    // a lit shopfront after dark: most shops keep a light on in the window
    rlEmit += uNight * shopGlass * (1.0 - curtain) * step(0.25, rl_hash(vec3(ci, seed, 12.0)) * vary + 0.75 * (1.0 - vary)) * vec3(1.0, 0.82, 0.6) * 0.45 * (1.0 - tint);
  }
}
`;

/** Glass: the environment reflected over what is behind it, more at grazing angles. Seen from above, a vertical pane
 *  would reflect the pavement under the camera; it is folded up to the band just over the horizon, where the
 *  environment holds the buildings and sky across the street, which is what a tower's glass shows from the air.
 *  In the real look that environment is the model's own skyline (realism/glassEnv.ts: captured from 30 m over
 *  Dilworth Park, the sky behind it), so the band holds the real towers around, not the sky's procedural blocks. */
export const GLASS = /* glsl */ `
{
  vec3 Vw = inverseTransformDirection(isOrthographic ? vec3(0.0, 0.0, 1.0) : normalize(vViewPosition), viewMatrix);
  vec3 r = reflect(-Vw, rlGN);
  r.y = abs(r.y) * 0.6 + 0.12;
  r = normalize(r);
  float fres = pow(1.0 - clamp(dot(rlGN, Vw), 0.0, 1.0), 5.0);
  float coat = clamp(rlCoat + fres * 0.35 * step(0.001, rlCoat), 0.0, 1.0);
  if (coat > 0.001) {
#ifdef ENVMAP_TYPE_PMREM
    vec3 sky = textureLod(envMap, envMapRotation * r, roughnessToMip(0.06)).rgb * envMapIntensity;
    sky = mix(vec3(dot(sky, vec3(0.2126, 0.7152, 0.0722))), sky, 0.6); // through tinted, coated glass: a little greyer
#else
    vec3 sky = rl_sky(r);
#endif
    outgoingLight = mix(outgoingLight, rlRefl * sky, coat) + rlEmit * coat * uNight;
  }
  // roofs as flown: the photo, its own light and shadows
  outgoingLight = mix(outgoingLight, rlPhoto, rlRoof);
}
`;
