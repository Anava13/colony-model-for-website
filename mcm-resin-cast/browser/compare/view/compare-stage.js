/* Compare view: one group of pockets in two or three structures, side by side at one scale and one angle.

   createCompareStage is the only entry point. It returns the functions that change what is
   drawn, and holds no page state. */

import * as THREE from '../../../vendor/three.module.min.js';

const FIELD_OF_VIEW = 26, PAIR_REACH = 118;      // degrees; Angstroms from the middle of the two rings to their edge
const GLASS = ['#8fb0d9', '#d9a96b'];            // the two hexamers, as in the browser above
const CONTEXT_REACH = 1.15;                      // how far past a missing pocket its protein is drawn

const VERTEX = `
in vec3 tint;
out vec3 vNormal, vView, vPlace, vTint;
void main() {
  vec4 place = modelMatrix * vec4(position, 1.0);
  vPlace = place.xyz; vNormal = normal; vTint = tint;
  vView = isOrthographic ? vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]) : cameraPosition - place.xyz;
  gl_Position = projectionMatrix * viewMatrix * place;
}`;

const FRAGMENT = `
precision highp float;
in vec3 vNormal, vView, vPlace, vTint;
uniform vec3 uNear; uniform float uSolid, uRim, uNearReach;
out vec4 outColor;
void main() {
  if (uNearReach > 0.0 && distance(vPlace, uNear) > uNearReach) discard;
  vec3 v = normalize(vView), n = normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0);
  vec3 right = normalize(cross(vec3(0, 1, 0), v) + 1e-5);
  vec3 key = normalize(v * 0.7 + vec3(0, 0.9, 0) - right * 0.6);
  float light = 0.52 + 0.2 * n.y + 0.42 * max(dot(n, key), 0.0);
  float shine = pow(max(dot(n, normalize(key + v)), 0.0), 40.0) * 0.18;
  outColor = vec4(vTint * light + shine, uSolid + uRim * pow(1.0 - max(dot(n, v), 0.0), 2.0));
}`;

function createCompareStage(canvas, files, unclaimed) {
  // CONTROLLER: Build the parts once, then hand back the functions that draw them
  THREE.ColorManagement.enabled = false;
  const size = { width: 1, height: 1 };
  const renderer = createRenderer();
  const wide = new THREE.PerspectiveCamera(FIELD_OF_VIEW, 1, 50, 2000);
  const close = new THREE.OrthographicCamera(-1, 1, 1, -1, -500, 1000);
  const scene = new THREE.Scene();
  const pockets = collectPockets();
  const chains = collectChains();
  const middle = new THREE.Vector3(0, chains.filter(chain => chain.entry === '5BK4')
    .reduce((sum, chain, i, all) => sum + chain.center.y / all.length, 0), 0);
  let shown = null;
  return { show, draw, resize, faceOn, prepare };

  async function prepare() {
    // VIEW: Compile the program every part uses beside the page, which stays free to scroll (TERMINAL)
    await renderer.compileAsync(chains[0].group, close, scene);
  }

  function show(entries, group, paint) {
    // SUB-CONTROLLER: Color and place the parts of one group, which draw then turns
    const sides = entries.map((entry, side) => group.pockets[side].map(id => pockets.get(`${entry}/${id}`)).filter(Boolean));
    const holder = group.subject !== undefined ? group.subject : paint.findIndex(Boolean);
    const owners = countOwners(sides[holder]);
    sides.forEach((parts, side) => parts.forEach(part => {
      if (paint[side]) paintWhole(part, paint[side][part.id]);
      else paintByOwner(part, owners, paint[holder]);
    }));
    shown = { entries, sides: sides.map(parts => (parts.length ? parts : sides[holder])), missing: sides.map(parts => !parts.length) };
    shown.centers = shown.sides.map(findCenter);
    shown.reach = Math.max(...shown.sides.map((parts, side) => Math.max(...parts.map(part =>
      part.center.distanceTo(shown.centers[side]) + part.reach))), 9);

    function countOwners(parts) {
      // MODEL: For every amino acid, the pocket of the group it lines most (TERMINAL)
      const counts = new Map();
      parts.forEach(part => part.residues.forEach(residue => {
        if (!counts.has(residue)) counts.set(residue, {});
        const found = counts.get(residue);
        found[part.id] = (found[part.id] || 0) + 1;
      }));
      return new Map([...counts].map(([residue, found]) =>
        [residue, Object.keys(found).reduce((best, id) => (found[id] > found[best] ? id : best))]));
    }

    function paintWhole(part, color) {
      // VIEW: One color over a whole pocket (TERMINAL)
      const tint = new THREE.Color(color), values = part.geometry.getAttribute('tint');
      for (let i = 0; i < values.count; i++) values.setXYZ(i, tint.r, tint.g, tint.b);
      values.needsUpdate = true;
    }

    function paintByOwner(part, found, colors) {
      // VIEW: Each point in the color of the pocket its amino acid lines in the other structure (TERMINAL)
      const tints = new Map(Object.entries(colors).map(([id, color]) => [id, new THREE.Color(color)]));
      const plain = new THREE.Color(unclaimed), values = part.geometry.getAttribute('tint');
      part.residues.forEach((residue, i) => {
        const tint = tints.get(found.get(residue)) || plain;
        values.setXYZ(i, tint.r, tint.g, tint.b);
      });
      values.needsUpdate = true;
    }

    function findCenter(parts) {
      // MODEL: Middle of the box around some pockets (TERMINAL)
      const box = new THREE.Box3();
      parts.forEach(part => box.union(part.geometry.boundingBox));
      return box.getCenter(new THREE.Vector3());
    }
  }

  function draw({ yaw, pitch, onRing, off, stacked = false, zoom = 1 }) {
    // SUB-CONTROLLER: Every panel from one angle, side by side or stacked where the page is narrow; returns the length of 10 Angstroms on the page, or 0 on the ring
    if (!shown) return 0;
    const many = shown.sides.length;
    const panel = stacked ? size.width : Math.floor(size.width / many);
    const tall = stacked ? Math.floor(size.height / many) : size.height;
    wide.zoom = close.zoom = zoom;
    const turn = new THREE.Vector3(Math.cos(pitch) * Math.cos(yaw), Math.sin(pitch), Math.cos(pitch) * Math.sin(yaw));
    renderer.setScissorTest(false);
    renderer.clear();
    renderer.setScissorTest(true);
    let across = 0;
    shown.sides.forEach((_, side) => {
      choose(side);
      across = onRing ? placeWide() : placeClose(side);
      drawPanel(stacked ? 0 : side * panel, stacked ? size.height - (side + 1) * tall : 0, onRing ? wide : close);
    });
    return onRing ? 0 : panel * 10 * zoom / (2 * across);

    function choose(side) {
      // VIEW: The group in one structure, with the protein where the pocket is missing or on the ring (TERMINAL)
      const absent = shown.missing[side];
      pockets.forEach(part => {
        part.group.visible = shown.sides[side].includes(part) && !off.has(`${side}:${part.id}`);
        part.uniforms.uSolid.value = absent ? 0.45 : 1;
        part.uniforms.uRim.value = absent ? 0.3 : 0;
      });
      chains.forEach(chain => {
        chain.group.visible = chain.entry === shown.entries[side] && (onRing || absent)
          && !off.has(`${side}:ring ${chain.ring}`);
        chain.uniforms.uSolid.value = 0.08;
        chain.uniforms.uRim.value = onRing ? 0.5 : 0.35;
        chain.uniforms.uNear.value.copy(shown.centers[side]);
        chain.uniforms.uNearReach.value = onRing ? 0 : shown.reach * CONTEXT_REACH;
      });
    }

    function placeWide() {
      // VIEW: Fit both rings in a panel, so one ring and two are drawn at one scale (TERMINAL)
      wide.aspect = panel / tall;
      wide.updateProjectionMatrix();
      const slope = Math.tan(FIELD_OF_VIEW * Math.PI / 360);
      wide.position.copy(middle).addScaledVector(turn, PAIR_REACH / (slope * Math.min(1, wide.aspect)) + 20);
      wide.lookAt(middle);
      wide.updateMatrixWorld();
      return PAIR_REACH;
    }

    function placeClose(side) {
      // VIEW: Fit the group in a panel at the scale both share; returns half the width in Angstroms (TERMINAL)
      const aspect = panel / tall;
      const wideReach = shown.reach * Math.max(1, aspect), up = shown.reach * Math.max(1, 1 / aspect);
      Object.assign(close, { left: -wideReach, right: wideReach, top: up, bottom: -up });
      close.updateProjectionMatrix();
      close.position.copy(shown.centers[side]).addScaledVector(turn, 200);
      close.lookAt(shown.centers[side]);
      close.updateMatrixWorld();
      return wideReach;
    }

    function drawPanel(x, y, camera) {
      // VIEW: Render the visible parts in one panel of the canvas (TERMINAL)
      renderer.setViewport(x, y, panel, tall);
      renderer.setScissor(x, y, panel, tall);
      renderer.render(scene, camera);
    }
  }

  function faceOn() {
    // MODEL: Angle that turns the group toward the reader (TERMINAL)
    return Math.atan2(shown.centers[0].z, shown.centers[0].x);
  }

  function resize(width, height, density) {
    // VIEW: Match the drawing buffer to the canvas (TERMINAL)
    Object.assign(size, { width, height });
    renderer.setPixelRatio(density);
    renderer.setSize(width, height, false);
  }

  function collectPockets() {
    // MODEL: Every ring 1 pocket by structure and ID, with the amino acid nearest each point (TERMINAL)
    const found = new Map();
    let point = 0;
    files.pockets.parts.forEach(part => {
      const residues = files.residues.subarray(point, point + part.points);
      point += part.points;
      if ((part.ring || 1) !== 1) return;
      const id = `M${part.subunit}-${String(part.pocket).padStart(3, '0')}`;
      found.set(`${part.entry}/${id}`, { ...createPart(part, 3), id, residues });
    });
    return found;
  }

  function collectChains() {
    // MODEL: The protein of each structure, in the glass of its ring (TERMINAL)
    return [...files.scene.parts.filter(part => part.kind === 'chain').map(part => ({ ...part, entry: '5BK4' })),
      ...files.partners.parts.filter(part => part.kind === 'scaffold')]
      .map(part => createPart({ ...part, ring: part.ring || 1 }, 5, GLASS[(part.ring || 1) - 1]));
  }

  // === SHARED FUNCTIONS ===

  function createRenderer() {
    // VIEW: A WebGL renderer; throws when the browser has no WebGL 2 (TERMINAL)
    const made = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
    made.outputColorSpace = THREE.LinearSRGBColorSpace;   // the shader already works in display color
    made.autoClear = false;
    made.setClearColor(0xffffff, 1);
    canvas.addEventListener('webglcontextrestored', () => made.setClearColor(0xffffff, 1));   // a picture a phone dropped comes back with a black ground
    return made;
  }

  function createPart(part, order, color = unclaimed) {
    // MODEL: A mesh that writes depth, then one that colors only the nearest surface (TERMINAL)
    const geometry = new THREE.BufferGeometry();
    const tint = new THREE.Color(color), tints = new Float32Array(part.points * 3);
    for (let i = 0; i < part.points; i++) tints.set([tint.r, tint.g, tint.b], i * 3);
    geometry.setAttribute('position', new THREE.BufferAttribute(part.positions, 3));
    geometry.setAttribute('tint', new THREE.BufferAttribute(tints, 3));
    geometry.setIndex(new THREE.BufferAttribute(part.indices, 1));
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    const uniforms = { uSolid: { value: 1 }, uRim: { value: 0 }, uNear: { value: new THREE.Vector3() }, uNearReach: { value: 0 } };
    const shared = { glslVersion: THREE.GLSL3, vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms, side: THREE.DoubleSide, transparent: true };
    const depth = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ ...shared, colorWrite: false }));
    const surface = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ ...shared, depthFunc: THREE.LessEqualDepth }));
    depth.renderOrder = order - 1;
    surface.renderOrder = order;
    const group = new THREE.Group().add(depth, surface);
    group.visible = false;
    scene.add(group);
    const box = geometry.boundingBox;
    return { entry: part.entry, ring: part.ring, geometry, uniforms, group,
      center: box.getCenter(new THREE.Vector3()), reach: box.getSize(new THREE.Vector3()).length() / 2 };
  }
}

export { createCompareStage };
