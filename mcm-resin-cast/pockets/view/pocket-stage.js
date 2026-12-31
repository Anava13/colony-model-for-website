/* Browser view: the ring with one pocket marked, that pocket alone, and the list's thumbnails.

   createPocketStage is the only entry point. It returns the functions that
   change what is drawn. It holds no page state. */

import * as THREE from '../../vendor/three.module.min.js';

const FIELD_OF_VIEW = 26, RING_REACH = 82;      // degrees; Angstroms from the ring's middle to its edge
const THUMB_SPAN = 54, THUMB_PIXELS = 168;      // Angstroms across every thumbnail, so sizes compare
const GRAY = '#c9d0db', PARTNER = '#5f7088';

const VERTEX = `
out vec3 vNormal, vView, vPlace;
void main() {
  vec4 place = modelMatrix * vec4(position, 1.0);
  vPlace = place.xyz; vNormal = normal;
  vView = isOrthographic ? vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]) : cameraPosition - place.xyz;
  gl_Position = projectionMatrix * viewMatrix * place;
}`;

const FRAGMENT = `
precision highp float;
in vec3 vNormal, vView, vPlace;
uniform vec3 uTint, uNear; uniform float uSolid, uRim, uNearReach;
out vec4 outColor;
void main() {
  if (uNearReach > 0.0 && distance(vPlace, uNear) > uNearReach) discard;   // close up, keep the partner near the pocket
  vec3 v = normalize(vView), n = normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0);
  vec3 right = normalize(cross(vec3(0, 1, 0), v) + 1e-5);
  vec3 key = normalize(v * 0.7 + vec3(0, 0.9, 0) - right * 0.6);
  float light = 0.52 + 0.2 * n.y + 0.42 * max(dot(n, key), 0.0);
  float shine = pow(max(dot(n, normalize(key + v)), 0.0), 40.0) * 0.18;
  outColor = vec4(uTint * light + shine, uSolid + uRim * pow(1.0 - max(dot(n, v), 0.0), 2.0));
}`;

function createPocketStage(canvas, sceneFile, partnerFile, colors) {
  // CONTROLLER: Build the scene once, then hand back the functions that draw it
  THREE.ColorManagement.enabled = false;
  const size = { width: 1, height: 1 };
  const renderer = createRenderer(canvas);
  const thumbnails = createRenderer(document.createElement('canvas'));
  thumbnails.setSize(THUMB_PIXELS, THUMB_PIXELS, false);
  const wide = new THREE.PerspectiveCamera(FIELD_OF_VIEW, 1, 50, 2000);
  const close = new THREE.OrthographicCamera(-1, 1, 1, -1, -500, 1000);
  const scene = new THREE.Scene();
  const chains = collectChains();
  const pockets = collectPockets();
  const partners = collectPartners();
  const middle = new THREE.Vector3(0, chains.reduce((sum, chain) => sum + chain.center.y, 0) / chains.length, 0);
  return { draw, resize, pick, faceOn, drawThumbnail };

  function draw({ subunit, pocket, partner, yaw, pitch }) {
    // SUB-CONTROLLER: Ring on the left, the chosen pocket on the right; returns the length of 10 Angstroms on the page
    const half = Math.floor(size.width / 2);
    const chosen = pockets.find(part => part.subunit === subunit && part.pocket === pocket);
    renderer.setScissorTest(false);
    renderer.clear();
    renderer.setScissorTest(true);
    showRing();
    placeWide();
    drawPanel(0, wide);
    showPocket();
    const span = placeClose();
    drawPanel(half, close);
    return half * 10 / span;

    function showRing() {
      // VIEW: Glass ring, the subunit's pockets, the chosen one solid (TERMINAL)
      chains.forEach(chain => {
        chain.group.visible = true;
        paint(chain, chain.subunit === subunit ? colors[subunit] : GRAY, 0.10, chain.subunit === subunit ? 0.75 : 0.6);
      });
      pockets.forEach(part => {
        part.group.visible = part.subunit === subunit;
        const isChosen = part === chosen;
        part.group.children[0].visible = true;
        part.group.children.forEach(mesh => { mesh.renderOrder = isChosen ? 0 : mesh.userData.order; });
        paint(part, colors[subunit], isChosen ? 1 : 0.16, isChosen ? 0 : 0.35);
      });
      partners.forEach(part => {
        part.group.visible = part.name === partner;
        part.group.children[0].visible = true;
        paint(part, PARTNER, 0.22, 0.5);
        part.uniforms.uNearReach.value = 0;
      });
    }

    function showPocket() {
      // VIEW: The chosen pocket, clear enough to see a partner inside it (TERMINAL)
      chains.forEach(chain => { chain.group.visible = false; });
      pockets.forEach(part => { part.group.visible = part === chosen; });
      paint(chosen, colors[subunit], partner ? 0.5 : 1, partner ? 0.4 : 0);
      chosen.group.children.forEach(mesh => { mesh.renderOrder = partner ? 9 : 0; });
      partners.filter(part => part.name === partner).forEach(part => {
        paint(part, PARTNER, 1, 0);
        part.uniforms.uNear.value.copy(chosen.center);
        part.uniforms.uNearReach.value = chosen.reach * 1.05;
      });
    }

    function placeWide() {
      // VIEW: Fit the ring in the left panel (TERMINAL)
      const slope = Math.tan(FIELD_OF_VIEW * Math.PI / 360);
      wide.aspect = half / size.height;
      wide.updateProjectionMatrix();
      const distance = RING_REACH / (slope * Math.min(1, wide.aspect)) + 20;
      wide.position.copy(middle).add(new THREE.Vector3(Math.cos(pitch) * Math.cos(yaw), Math.sin(pitch), Math.cos(pitch) * Math.sin(yaw)).multiplyScalar(distance));
      wide.lookAt(middle);
      wide.updateMatrixWorld();
    }

    function placeClose() {
      // VIEW: Fit the pocket in the right panel at the same angle; returns the panel's width in Angstroms (TERMINAL)
      const aspect = half / size.height;
      const reach = Math.max(chosen.reach, 9) * 1.18;
      const across = reach * Math.max(1, aspect), up = reach * Math.max(1, 1 / aspect);
      Object.assign(close, { left: -across, right: across, top: up, bottom: -up });
      close.updateProjectionMatrix();
      close.position.copy(chosen.center).add(new THREE.Vector3(Math.cos(pitch) * Math.cos(yaw), Math.sin(pitch), Math.cos(pitch) * Math.sin(yaw)).multiplyScalar(200));
      close.lookAt(chosen.center);
      close.updateMatrixWorld();
      return 2 * across;
    }

    function drawPanel(x, camera) {
      // VIEW: Render the visible parts in one half of the canvas (TERMINAL)
      renderer.setViewport(x, 0, half, size.height);
      renderer.setScissor(x, 0, half, size.height);
      renderer.render(scene, camera);
    }
  }

  function drawThumbnail(target, subunit, pocket) {
    // VIEW: One pocket as seen from outside the ring, at the scale every thumbnail shares (TERMINAL)
    const part = pockets.find(entry => entry.subunit === subunit && entry.pocket === pocket);
    const camera = new THREE.OrthographicCamera(-THUMB_SPAN / 2, THUMB_SPAN / 2, THUMB_SPAN / 2, -THUMB_SPAN / 2, 0, 600);
    camera.position.copy(part.center).add(new THREE.Vector3(part.center.x, 0, part.center.z).setLength(280)).add(new THREE.Vector3(0, 60, 0));
    camera.lookAt(part.center);
    const material = part.group.children[1].material.clone();
    material.uniforms = { uTint: { value: new THREE.Color(colors[subunit]) }, uSolid: { value: 1 }, uRim: { value: 0 },
      uNear: { value: new THREE.Vector3() }, uNearReach: { value: 0 } };
    const alone = new THREE.Scene().add(new THREE.Mesh(part.geometry, material));
    thumbnails.clear();
    thumbnails.render(alone, camera);
    target.width = target.height = THUMB_PIXELS;
    target.getContext('2d').drawImage(thumbnails.domElement, 0, 0);
    material.dispose();
  }

  function pick(x, y, subunit) {
    // MODEL: Number of the pocket under a point in the left picture, or null (TERMINAL)
    const half = Math.floor(size.width / 2);
    if (x > half) return null;
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(x / half * 2 - 1, 1 - y / size.height * 2), wide);
    const found = pockets.filter(part => part.subunit === subunit)
      .map(part => ({ pocket: part.pocket, hit: ray.intersectObject(part.group.children[1], false)[0] }))
      .filter(entry => entry.hit).sort((a, b) => a.hit.distance - b.hit.distance);
    return found.length ? found[0].pocket : null;
  }

  function faceOn(subunit, pocket) {
    // MODEL: Angle that turns a pocket toward the reader (TERMINAL)
    const { center } = pockets.find(part => part.subunit === subunit && part.pocket === pocket);
    return Math.atan2(center.z, center.x);
  }

  function resize(width, height, density) {
    // VIEW: Match the drawing buffer to the canvas (TERMINAL)
    Object.assign(size, { width, height });
    renderer.setPixelRatio(density);
    renderer.setSize(width, height, false);
  }

  function collectChains() {
    // MODEL: The six chains of ring 1 (TERMINAL)
    return sceneFile.parts.filter(part => part.kind === 'chain' && part.ring === 1).map(part => createPart(part, 5));
  }

  function collectPockets() {
    // MODEL: Every pocket, in front of the glass (TERMINAL)
    return sceneFile.parts.filter(part => part.kind === 'pocket').map(part => createPart(part, 3));
  }

  function collectPartners() {
    // MODEL: The placed partner proteins, drawn last (TERMINAL)
    return partnerFile.parts.map(part => createPart(part, 7));
  }

  // === SHARED FUNCTIONS ===

  function createRenderer(target) {
    // VIEW: A WebGL renderer; throws when the browser has no WebGL 2 (TERMINAL)
    const made = new THREE.WebGLRenderer({ canvas: target, antialias: true, preserveDrawingBuffer: true });
    made.outputColorSpace = THREE.LinearSRGBColorSpace;   // the shader already works in display color
    made.autoClear = false;
    made.setClearColor(0xffffff, 1);
    return made;
  }

  function createPart(part, order) {
    // MODEL: A mesh that writes depth, then one that colors only the nearest surface (TERMINAL)
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(part.positions, 3));
    geometry.setIndex(new THREE.BufferAttribute(part.indices, 1));
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    const uniforms = { uTint: { value: new THREE.Color() }, uSolid: { value: 1 }, uRim: { value: 0 },
      uNear: { value: new THREE.Vector3() }, uNearReach: { value: 0 } };
    const shared = { glslVersion: THREE.GLSL3, vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms, side: THREE.DoubleSide, transparent: true };
    const depth = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ ...shared, colorWrite: false }));
    const color = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ ...shared, depthFunc: THREE.LessEqualDepth }));
    depth.userData.order = depth.renderOrder = order - 1;
    color.userData.order = color.renderOrder = order;
    const group = new THREE.Group().add(depth, color);
    scene.add(group);
    const box = new THREE.Box3().setFromBufferAttribute(geometry.getAttribute('position'));
    return { ...part, geometry, uniforms, group, center: box.getCenter(new THREE.Vector3()), reach: box.getSize(new THREE.Vector3()).length() / 2 };
  }

  function paint(part, tint, solid, rim) {
    // VIEW: Color and opacity of one part (TERMINAL)
    part.uniforms.uTint.value.set(tint);
    part.uniforms.uSolid.value = solid;
    part.uniforms.uRim.value = rim;
  }
}

export { createPocketStage };
