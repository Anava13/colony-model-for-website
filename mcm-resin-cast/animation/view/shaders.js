/* Animation view: the shaders.
   MESH_* draw the protein, pockets and channel. CAST_* march through the
   cylinder and draw the resin and the castle nuts, so the resin's shape is
   found from the object it surrounds.

   CAST_FRAGMENT is built as four programs: PICTURE is 0 for the castle nuts and 1
   for MCM, and RESIN is 0 where no resin is drawn. Each holds only the code its
   picture runs. As one program, Direct3D took 12 to 23 seconds to prepare it. */

const MESH_VERTEX = `
in vec3 tint; in vec3 outward; in float focus;
uniform float uSpread, uColor, uFocus;
out vec3 vNormal, vView, vWorld, vTint; out float vPart;
void main() {
  vec3 p = position + outward * uSpread;
  vPart = focus; vWorld = p; vTint = mix(vec3(0.79, 0.815, 0.86), tint, max(uColor * mix(1.0, focus, uFocus), focus < 0.0 ? 1.0 : 0.0)); vNormal = normal;
  vView = cameraPosition - p;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

const MESH_FRAGMENT = `
precision highp float; precision highp sampler3D;
in vec3 vNormal, vView, vWorld, vTint; in float vPart;
uniform sampler3D uClosed; uniform vec3 uClosedOrigin, uClosedSize; uniform float uShade, uPocketLayer, uCore, uPocketShow;
out vec4 outColor;
void main() {
  bool channel = uPocketLayer > 0.5 && vPart < -0.5;
  if (channel && vWorld.y > uCore) discard;                       // the channel fills from the bottom
  if (uPocketLayer > 0.5 && !channel && uPocketShow < 0.01) discard;
  vec3 n = gl_FrontFacing ? normalize(vNormal) : vec3(0, 1, 0), v = normalize(vView);
  float open = 1.0;
  if (uShade > 0.0) {
    float hidden = 0.0;
    for (int i = 1; i <= 4; i++) {
      float reach = float(i) * 4.0;
      hidden += texture(uClosed, (vWorld + n * reach - uClosedOrigin) / uClosedSize).r / float(i);
    }
    open = 1.0 - uShade * clamp(hidden / 1.6, 0.0, 1.0);
  }
  vec3 right = normalize(cross(vec3(0, 1, 0), v));
  vec3 key = normalize(v * 0.7 + vec3(0, 0.9, 0) - right * 0.6);
  float light = 0.52 + 0.2 * n.y + 0.42 * max(dot(n, key), 0.0);
  float shine = pow(max(dot(n, normalize(key + v)), 0.0), 40.0) * 0.18;
  float rim = pow(1.0 - max(dot(n, v), 0.0), 2.5);
  outColor = vec4(vTint * light * open + shine * open, uPocketLayer < 0.5 ? rim : channel ? 1.0 : uPocketShow);
}`;

const CAST_VERTEX = `
out vec2 vUv;
void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const CAST_FRAGMENT = `
precision highp float; precision highp sampler3D;
in vec2 vUv;
uniform mat4 uUnproject; uniform vec3 uEye;
uniform sampler2D uProteinColor, uProteinDepth, uPocketColor, uPocketDepth;
uniform sampler3D uClosed; uniform vec3 uClosedOrigin, uClosedSize;
uniform sampler3D uNutTrim; uniform vec4 uBall; uniform float uBallShow;
uniform float uNut, uProtein, uGhost, uResin, uGlass, uLevel, uFloor, uRadius, uStream, uCut, uCutTurn, uSectors, uPockets, uCore, uWall, uTrim;
uniform float uSpread; uniform vec2 uScale;
uniform vec3 uTints[6];
out vec4 outColor;

const bool SHOWS_PROTEIN = PICTURE == 1;
const float CAN = 88.75, HALF = 115.8, FAR = 1e5;
const vec3 AMBER = vec3(0.93, 0.60, 0.16), CORE = vec3(0.10, 0.62, 0.63), WALL = vec3(0.80, 0.13, 0.47);
const float TRIM_LOW = -6.0, TRIM_SPAN = 51.0, UNTRIMMED = 44.0;
const vec2 POUR = vec2(-74.0, 20.0);

float hexagon(vec2 p, float apothem) {
  const vec3 k = vec3(-0.8660254, 0.5, 0.5773503);
  p = abs(p);
  p -= 2.0 * min(dot(k.xy, p), 0.0) * k.xy;
  p -= vec2(clamp(p.x, -k.z * apothem, k.z * apothem), apothem);
  return length(p) * sign(p.y);
}

float nutDistance(vec3 p) {                       // two castle nuts, crown to crown
  float r = length(p.xz), y = abs(p.y);
  float body = max(hexagon(p.xz, 55.0), abs(y - 69.0) - 31.0);
  body = max(body, (r - 63.5 + max(y - 69.0, 69.0 - y) - 24.0) * 0.7071);   // chamfered corners
  float crown = max(r - 49.0, abs(y - 21.0) - 19.6);
  float around = atan(p.z, p.x);
  float notch = (fract(around / 1.0471976) - 0.5) * 1.0471976;
  float slot = max(abs(r * sin(notch)) - 7.5, y - 27.0);
  crown = max(crown, -slot);
  float thread = 28.0 + 1.3 * (abs(fract(p.y / 7.0 - around / 6.2831853) * 2.0 - 1.0) * 2.0 - 1.0);
  float shape = max(min(body, crown), thread - r);
  return max(shape, (28.0 - r + y - 96.0) * 0.7071);
}

float closedDistance(vec3 p) {                    // negative where resin can't go
  if (!SHOWS_PROTEIN) return nutDistance(p);
  return (0.5 - textureLod(uClosed, (p - uClosedOrigin) / uClosedSize, 0.0).r) * 5.0;
}

float nutPastLimit(vec3 p) {                      // how far past the rolling ball's limit, from the folded map
  float turn = abs(fract(atan(p.z, p.x) / 1.0471976) - 0.5) * 2.0;
  vec3 cell = vec3((length(p.xz) - 30.0) / 2.0, abs(p.y) / 2.0, turn * 23.0);
  return textureLod(uNutTrim, (cell + 0.5) / vec3(32.0, 60.0, 24.0), 0.0).r * TRIM_SPAN + TRIM_LOW;
}

float resinDistance(vec3 p) {                     // negative inside the resin
  float r = length(p.xz);
  float block = max(max(r - uRadius, p.y - uLevel), uFloor - p.y);
  float front = dot(p.xz, vec2(cos(uCutTurn), sin(uCutTurn))) - uCut;   // the half facing the reader is cut away
  block = max(block, front);
  if (!SHOWS_PROTEIN) {                            // the hole is filled apart from the outside; later, six sectors sawn apart and moved out from the core
    float middle = (floor(atan(p.z, p.x) / 1.0471976) + 0.5) * 1.0471976;
    vec3 moved = p - uSpread * vec3(cos(middle), 0.0, sin(middle));
    float reach = length(moved.xz), side = 0.5235988 - abs(mod(atan(moved.z, moved.x) - middle + 3.1415927, 6.2831853) - 3.1415927);
    float ends = max(p.y - uLevel, uFloor - p.y);
    float tall = abs(p.y) - 100.0;
    float core = max(max(max(r - 30.4, tall), p.y - uCore), -nutDistance(p));
    float sector = max(max(reach - uRadius, -max(reach - 31.0 - 0.8 * uSectors, tall - 0.6)), uSectors > 0.0 ? 1.6 * uSectors - reach * sin(side) : -1.0);
    float stream = max(length(p.xz - POUR) - 3.2 * uStream, max(uLevel - 1.0 - p.y, 0.1 - uStream));
    float outer = max(max(sector, ends), front);
    if (uTrim < UNTRIMMED) outer = max(outer, nutPastLimit(moved) + 1.5 - uTrim);   // 1.5 hides grid steps on the flat faces
    return min(core, max(min(outer, stream), -nutDistance(moved)));
  }
  float stream = max(length(p.xz - POUR) - 3.2 * uStream, max(uLevel - 1.0 - p.y, 0.1 - uStream));
  vec2 room = textureLod(uClosed, (p - uClosedOrigin) / uClosedSize, 0.0).rg;
  if (uTrim < UNTRIMMED) block = max(block, room.g * TRIM_SPAN + TRIM_LOW - uTrim);
  return max(min(block, stream), (room.r - 0.5) * 5.0);
}

vec3 resinNormal(vec3 p) {
  vec3 slope = vec3(0.0);
  for (int i = 0; i < 6; i++) {                   // one copy of the field for the compiler, where six written out cost it seconds
    vec3 axis = vec3(i / 2 == 0, i / 2 == 1, i / 2 == 2) * (i % 2 == 0 ? 1.0 : -1.0);
    slope += axis * resinDistance(p + axis * 0.9);
  }
  return normalize(slope + 1e-6);
}

vec3 resinColor(vec3 p) {
  if (!SHOWS_PROTEIN && length(p.xz) < 30.7 && abs(p.y) < 100.4) return CORE;
  if (SHOWS_PROTEIN || uSectors <= 0.0) return AMBER;
  int piece = int(clamp(floor(atan(p.z, p.x) / 1.0471976) + 3.0, 0.0, 5.0));   // one piece per notch
  return mix(AMBER, uTints[piece], uSectors);
}

vec3 studio(vec3 d) {                             // soft boxes for the metal to reflect
  float sky = smoothstep(-0.7, 0.9, d.y);
  vec3 c = mix(vec3(0.20, 0.23, 0.28), vec3(0.80, 0.84, 0.90), sky);
  c += 0.75 * smoothstep(0.55, 0.8, sin(atan(d.z, d.x) * 2.0 + 0.6)) * smoothstep(-0.35, 0.3, d.y);
  return c;
}

vec3 shadeNut(vec3 p, vec3 v) {
  vec3 slope = vec3(0.0);
  for (int i = 0; i < 6; i++) {
    vec3 axis = vec3(i / 2 == 0, i / 2 == 1, i / 2 == 2) * (i % 2 == 0 ? 1.0 : -1.0);
    slope += axis * nutDistance(p + axis * 0.25);
  }
  vec3 n = normalize(slope);
  float open = clamp(0.35 + 0.65 * nutDistance(p + n * 9.0) / 9.0, 0.0, 1.0);
  vec3 bounce = studio(reflect(-v, n));
  float light = 0.45 + 0.3 * n.y + 0.35 * max(dot(n, normalize(v + vec3(0, 0.8, 0))), 0.0);
  return (vec3(0.60, 0.64, 0.70) * light * 0.75 + bounce * vec3(0.40, 0.42, 0.45)) * open;
}

vec2 cylinderSpan(vec3 o, vec3 d, float radius, float low, float high) {
  float a = dot(d.xz, d.xz), b = dot(o.xz, d.xz), c = dot(o.xz, o.xz) - radius * radius;
  float h = b * b - a * c;
  if (h < 0.0) return vec2(1.0, 0.0);
  h = sqrt(h);
  vec2 side = vec2(-b - h, -b + h) / a, ends = (vec2(low, high) - o.y) / d.y;
  return vec2(max(max(side.x, min(ends.x, ends.y)), 0.0), min(side.y, max(ends.x, ends.y)));
}

float depthToDistance(float depth, vec2 screen) {
  if (depth >= 1.0) return FAR;
  vec4 p = uUnproject * vec4(screen, depth * 2.0 - 1.0, 1.0);
  return length(p.xyz / p.w - uEye);
}

void main() {
  vec2 screen = vUv * 2.0 - 1.0;
  vec4 ahead = uUnproject * vec4(screen, 1.0, 1.0);
  vec3 ray = normalize(ahead.xyz / ahead.w - uEye);
  if (abs(ray.y) < 1e-4) ray.y = 1e-4;

  vec3 color = vec3(0.0); float clear = 1.0;      // light gathered, light still passing

  // Up to four solid layers, each with its distance and opacity
  vec3 solid[4]; float far[4]; float cover[4];
  far[0] = far[1] = far[2] = far[3] = FAR;
#if PICTURE == 0
  if (uNut > 0.0) {
    vec2 span = cylinderSpan(uEye, ray, 66.0, -101.0, 101.0);
    float t = span.x;
    for (int i = 0; i < 90 && t < span.y; i++) {
      float d = nutDistance(uEye + ray * t);
      if (d < 0.06) { far[0] = t; break; }
      t += d * 0.8;
    }
    if (far[0] < FAR) { solid[0] = shadeNut(uEye + ray * far[0], -ray); cover[0] = uNut; }
  }
#else
  if (uProtein > 0.0 || uGhost > 0.0) {
    vec4 texel = textureLod(uProteinColor, vUv * uScale, 0.0);
    far[1] = depthToDistance(textureLod(uProteinDepth, vUv * uScale, 0.0).r, screen);
    solid[1] = texel.rgb; cover[1] = max(uProtein, uGhost * (0.05 + 0.5 * texel.a));
  }
  if (uPockets > 0.0) {
    far[2] = depthToDistance(textureLod(uPocketDepth, vUv * uScale, 0.0).r, screen);
    vec4 texel = textureLod(uPocketColor, vUv * uScale, 0.0);
    solid[2] = texel.rgb; cover[2] = texel.a;
  }
#endif

  if (uBallShow > 0.0) {                          // the ball that sets where the resin ends
    vec3 o = uEye - uBall.xyz;
    float b = dot(o, ray), h = b * b - dot(o, o) + uBall.w * uBall.w;
    if (h > 0.0) {
      far[3] = -b - sqrt(h);
      vec3 n = normalize(o + ray * far[3]);
      solid[3] = vec3(0.24, 0.45, 0.78) * (0.55 + 0.25 * n.y + 0.35 * max(dot(n, -ray), 0.0)) + 0.35 * pow(max(dot(n, normalize(vec3(0.0, 0.8, 0.0) - ray)), 0.0), 40.0);
      cover[3] = 0.88 * uBallShow;
    }
  }

  vec2 can = cylinderSpan(uEye, ray, CAN, -HALF, HALF);
  if (uGlass > 0.0 && can.x < can.y) {
    vec3 p = uEye + ray * can.x;
    float edge = abs(p.y) > HALF - 0.01 ? 0.10 : 0.04 + 0.5 * pow(1.0 - abs(dot(normalize(vec3(p.x, 0.0, p.z)), ray)), 3.0);
    color += clear * edge * uGlass * vec3(0.62, 0.70, 0.80); clear *= 1.0 - edge * uGlass;
  }

#if RESIN == 1
  vec2 span = uResin <= 0.0 ? vec2(1.0, 0.0)
    : uStream > 0.0 ? cylinderSpan(uEye, ray, CAN, -HALF, HALF + 60.0)
    : cylinderSpan(uEye, ray, uRadius + uSpread, uFloor, SHOWS_PROTEIN ? uLevel : max(uLevel, min(uCore, 100.0)));
  float t = span.x, stepSize = clamp((span.y - span.x) / 16.0, 0.05, 1.7);
  float march = stepSize;      // how far the next step reaches: further where the resin is far off
  bool inside = false;
  float since = t;
  for (int i = 0; i < 210; i++) {
    if (t > span.y || clear < 0.03) break;
    float next = min(t + march, span.y + 0.01);
    float d = resinDistance(uEye + ray * next);
    bool nowInside = d < 0.0 && next < span.y;
    float reach = next;
    if (nowInside != inside && next < span.y) {
      float a = t, b = next;
      for (int j = 0; j < 5; j++) {
        float m = 0.5 * (a + b);
        if ((resinDistance(uEye + ray * m) < 0.0) == inside) a = m; else b = m;
      }
      reach = 0.5 * (a + b);
    }
    // Solid surfaces crossed since the last step
    for (int k = 0; k < 4; k++) if (far[k] >= t && far[k] < reach) {
      if (inside) { float pass = exp(-0.011 * uResin * (far[k] - since)); color += clear * (1.0 - pass) * resinColor(uEye + ray * since); clear *= pass; since = far[k]; }
      color += clear * cover[k] * solid[k]; clear *= 1.0 - cover[k]; far[k] = FAR;
    }
    if (nowInside != inside || next > span.y) {
      vec3 p = uEye + ray * reach;
      if (inside) { float pass = exp(-0.011 * uResin * (reach - since)); color += clear * (1.0 - pass) * resinColor(p - ray); clear *= pass; }
      if (nowInside != inside) {
        vec3 n = resinNormal(p); if (dot(n, ray) > 0.0) n = -n;
        vec3 key = normalize(-ray * 0.7 + vec3(0, 0.9, 0) - normalize(cross(vec3(0, 1, 0), -ray)) * 0.6);
        float light = 0.62 + 0.18 * n.y + 0.36 * max(dot(n, key), 0.0);
        // Walls left by the object are darker than cut faces
        vec3 hollow = mix(vec3(1.0), vec3(0.66, 0.50, 0.40), (1.0 - uSectors) * smoothstep(0.7, 0.2, abs(closedDistance(p))));
        float shine = pow(max(dot(n, normalize(key - ray)), 0.0), 50.0) * 0.35;
        float faces = nowInside ? mix(0.42, 0.72, max(max(max(smoothstep(80.0, 5.0, uCut), uWall), uSectors), !SHOWS_PROTEIN && length(p.xz) < 30.7 ? 1.0 : 0.0)) : 0.30;
        faces *= uResin;
        vec3 paint = resinColor(p + (nowInside ? ray : -ray)) * hollow;
        bool core = !SHOWS_PROTEIN && length(p.xz) < 30.7;
        if (uWall > 0.0 && !core) {                  // the wall of the cavity
          float wall = uWall * smoothstep(0.7, 0.2, abs(closedDistance(p)));
          paint = mix(paint, WALL, wall);
          faces = mix(faces, nowInside ? 0.95 : 0.5, wall * uResin);
        }
        color += clear * faces * (paint * light + shine); clear *= 1.0 - faces;
      }
      since = reach; inside = nowInside;
    }
    t = next;
    // Outside the resin nothing is being absorbed, so the next step can clear the distance the field reports
    march = !nowInside && nowInside == inside ? clamp(d * 0.7, stepSize, 8.0) : stepSize;
  }
#endif
  // Solid surfaces the march did not reach, nearest first
  for (int pass = 0; pass < 4; pass++) {
    int k = 0;
    if (far[1] < far[k]) k = 1;
    if (far[2] < far[k]) k = 2;
    if (far[3] < far[k]) k = 3;
    if (far[k] < FAR) { color += clear * cover[k] * solid[k]; clear *= 1.0 - cover[k]; far[k] = FAR; }
  }
  outColor = vec4(color + clear, 1.0);
}`;

export { MESH_VERTEX, MESH_FRAGMENT, CAST_VERTEX, CAST_FRAGMENT };
