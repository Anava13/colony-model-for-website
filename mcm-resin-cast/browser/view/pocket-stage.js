/* Browser view: the ring with one pocket marked, that pocket alone, and the list's thumbnails.

   createPocketStage is the only entry point. It returns the functions that
   change what is drawn. It holds no page state. */

import * as THREE from '../../vendor/three.module.min.js';
import { CLASSES, FEATURES, FIRST, OPEN_RING, PARTNERS, NEUTRAL } from '../model/palette.js';

const FIELD_OF_VIEW = 26, RING_REACH = 82;      // degrees; Angstroms from the ring's middle to its edge
const PAIR_ROOM = 1.12;                         // margin around the rings when a feature that spans several subunits is on show
const THUMB_SPAN = 54, THUMB_PIXELS = 168;      // Angstroms across every thumbnail, so sizes compare
const RINGS = ['#8fb0d9', '#d9a96b'];           // the two hexamers, drawn as glass behind everything else

const VERTEX = `
in float lining; in float touched;
out vec3 vNormal, vView, vPlace;
out float vLining, vTouched;
void main() {
  vLining = lining; vTouched = touched;
  vec4 place = modelMatrix * vec4(position, 1.0);
  vPlace = place.xyz; vNormal = normal;
  vView = isOrthographic ? vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]) : cameraPosition - place.xyz;
  gl_Position = projectionMatrix * viewMatrix * place;
}`;

const FRAGMENT = `
precision highp float;
in vec3 vNormal, vView, vPlace;
in float vLining, vTouched;
uniform vec3 uTint, uNear, uCutTint, uBehindAt, uBehindDir; uniform float uSolid, uRim, uNearReach, uBehindOn;
uniform vec3 uClassColors[5], uPartnerColors[${PARTNERS.length}];
uniform int uColoring;                 // 0 one color, 1 amino acid class, 2 charge, 3 partner contact
uniform float uPartnerShown[${PARTNERS.length}];
out vec4 outColor;
void main() {
  if (uNearReach > 0.0 && distance(vPlace, uNear) > uNearReach) discard;   // close up, keep the partner near the pocket
  if (uBehindOn > 0.5 && dot(vPlace - uBehindAt, uBehindDir) > 0.0) discard;   // cut away what stands between the reader and the pocket
  vec3 v = normalize(vView), n = normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0);
  vec3 tint = uTint;
  int lining = int(vLining + 0.5);
  bool open_face = lining == 4;
  if (uColoring == 1) tint = uClassColors[lining];
  else if (uColoring == 2) tint = lining == 2 ? uClassColors[2] : lining == 3 ? uClassColors[3] : uCutTint;
  else if (uColoring == 3) {
    tint = uCutTint;
    int touched = int(vTouched + 0.5);
    for (int i = 0; i < ${PARTNERS.length}; i++) if (uPartnerShown[i] > 0.5 && (touched & (1 << i)) != 0) tint = uPartnerColors[i];
  }
  // Where the resin ended without a protein beside it, no scheme has anything to say
  if (open_face && uColoring > 0) tint = uClassColors[4];
  vec3 right = normalize(cross(vec3(0, 1, 0), v) + 1e-5);
  vec3 key = normalize(v * 0.7 + vec3(0, 0.9, 0) - right * 0.6);
  float light = 0.52 + 0.2 * n.y + 0.42 * max(dot(n, key), 0.0);
  float shine = pow(max(dot(n, normalize(key + v)), 0.0), 40.0) * 0.18;
  outColor = vec4(tint * light + shine, uSolid + uRim * pow(1.0 - max(dot(n, v), 0.0), 2.0));
}`;

function createPocketStage(canvas, files, colors) {
  // CONTROLLER: Build the scene once, then hand back the functions that draw it
  THREE.ColorManagement.enabled = false;
  const size = { width: 1, height: 1 };
  const renderer = createRenderer(canvas);
  const thumbnails = createRenderer(document.createElement('canvas'));
  thumbnails.setSize(THUMB_PIXELS, THUMB_PIXELS, false);
  const wide = new THREE.PerspectiveCamera(FIELD_OF_VIEW, 1, 50, 2000);
  const close = new THREE.OrthographicCamera(-1, 1, 1, -1, -500, 1000);
  const scene = new THREE.Scene();
  const { scene: sceneFile, partners: partnerFile, pockets: pocketFile, marks, features: featureFiles, open: openFile } = files;
  const chains = collectChains();
  const featureParts = featureFiles.flatMap(([file, fileMarks]) => collectFeature(file, fileMarks));
  const shapes = featureParts.filter(part => part.kind !== 'pocket');
  const pockets = [...collectPockets(), ...featureParts.filter(part => part.kind === 'pocket')];
  const byKey = new Map(pockets.map(part => [part.key, part]));
  const partners = collectPartners();
  const sample = createSample();
  return { draw, resize, pick, faceOn, drawThumbnail, prepare };

  async function prepare() {
    // VIEW: Compile the one program both canvases use beside the page, which stays free to scroll (TERMINAL)
    await Promise.all([renderer, thumbnails].map(one => one.compileAsync(sample, close)));
  }

  function createSample() {
    // MODEL: One part's materials, kept so that the thumbnails' program outlives each thumbnail.
    //        Without a lasting user it was discarded and compiled again for every card (TERMINAL)
    const [depth, color] = chains[0].group.children;
    return new THREE.Scene().add(...[depth, color].map(mesh => new THREE.Mesh(mesh.geometry, mesh.material.clone())));
  }

  function draw({ view, group, entry, ring, subunit, pocket, partner, partners: shown, reached, shades, coloring, yaw, pitch, off, pane = 'both', zoom = 1 }) {
    // SUB-CONTROLLER: The ring on the left, one pocket, one partner or the pockets of a feature on the right,
    // or a ring with its gate shut on the left and one with its gate open on the right;
    // group names that feature, and shades holds a color for each of its pockets while the reader is on it;
    // pane is the one picture on show where a phone gives it the full width;
    // returns the length of 10 Angstroms on the page
    const half = pane === 'both' ? Math.floor(size.width / 2) : size.width;
    wide.zoom = close.zoom = zoom;
    size.pane = pane;
    const chosen = byKey.get(`${entry}/${ring}/${subunit}/${pocket}`);
    const gathered = [...shades.keys()].map(key => byKey.get(key));
    const held = reached.map(row => byKey.get(row.key)).filter(Boolean);
    setColoring();
    const partnerView = view === 'partner' && partners.some(part => part.name === partner);
    renderer.setScissorTest(false);
    renderer.clear();
    renderer.setScissorTest(true);
    shapes.forEach(part => { part.group.visible = false; });
    if (view === 'open') return drawGates();
    if (partnerView) showReachedOnRing();
    else if (view === 'feature') showFeatureOnRings();
    else showRing();
    placeWide();
    drawPanel(0, wide);
    if (partnerView) showPartner();
    else if (view === 'feature') showFeaturePockets();
    else showPocket();
    const span = partnerView ? placeOnPartner() : view === 'feature' ? placeOnFeature() : placeClose();
    drawPanel(half, close);
    return pane === 'left' ? 0 : half * 10 * zoom / span;   // the ring is drawn in perspective, so it has no one scale

    function drawGates() {
      // SUB-CONTROLLER: Ring 1 of this structure and the open ring, by one camera so that they share angle and scale
      const span = placeOnRing();
      showGate(entry);
      drawPanel(0, wide);
      showGate(OPEN_RING.entry);
      drawPanel(half, wide);
      return half * 10 * zoom / span;
    }

    function showGate(shownEntry) {
      // VIEW: One ring as glass, with the two subunits of the gate in their own colors (TERMINAL)
      [...pockets, ...partners].forEach(part => { part.group.visible = false; });
      chains.forEach(chain => {
        const beside = isSide(chain);
        chain.group.visible = chain.entry === shownEntry && chain.ring !== 2 && !hidden(beside ? `side:${chain.subunit}` : 'ring:1');
        paint(chain, beside ? colors[chain.subunit] : ringColor(1), beside ? 0.92 : 0.1, beside ? 0.1 : 0.5);
        chain.uniforms.uNearReach.value = 0;
        chain.uniforms.uBehindOn.value = 0;
      });
    }

    function placeOnRing() {
      // VIEW: Fit one ring in a panel; returns the panel's width in Angstroms at the middle of the ring (TERMINAL)
      const both = new THREE.Box3();
      chains.filter(chain => chain.entry === entry && chain.ring !== 2).forEach(chain => both.union(chain.geometry.boundingBox));
      const aim = new THREE.Vector3(0, both.getCenter(new THREE.Vector3()).y, 0);
      const slope = Math.tan(FIELD_OF_VIEW * Math.PI / 360);
      wide.aspect = half / size.height;
      wide.updateProjectionMatrix();
      const distance = RING_REACH / (slope * Math.min(1, wide.aspect)) + 20;
      wide.position.copy(aim).add(new THREE.Vector3(Math.cos(pitch) * Math.cos(yaw), Math.sin(pitch), Math.cos(pitch) * Math.sin(yaw)).multiplyScalar(distance));
      wide.lookAt(aim);
      wide.updateMatrixWorld();
      return 2 * slope * distance * wide.aspect;
    }

    function isSide(chain) {
      // MODEL: Whether a chain is one of the two subunits of the gate while the gate is on show (TERMINAL)
      const { sides } = FEATURES.find(one => one.id === group) || {};
      return Boolean(sides) && chain.ring !== 2 && sides.includes(chain.subunit);
    }

    function glassColor(chain) {
      // MODEL: The glass of one chain: its subunit's color where the reader asked for that, else its ring's (TERMINAL)
      return hidden('subunits') ? ringColor(chain.ring) : colors[chain.subunit];
    }

    function hidden(id) {
      // MODEL: Whether the reader has switched this element off in a caption (TERMINAL)
      return Boolean(off && off.has(id));
    }

    function setColoring() {
      // VIEW: Which scheme every pocket's surface follows, and which partners it may show (TERMINAL)
      [...pockets, ...shapes].forEach(part => {
        const isChosen = view === 'feature' ? gathered.includes(part) || part.kind === group : part === chosen;
        part.uniforms.uColoring.value = isChosen ? ['subunit', 'class', 'charge', 'contact'].indexOf(coloring) : 0;
        PARTNERS.forEach((entry, i) => { part.uniforms.uPartnerShown.value[i] = shown.includes(entry.name) ? 1 : 0; });
      });
    }

    function showRing() {
      // VIEW: Glass ring, the subunit's pockets, the chosen one solid (TERMINAL)
      pockets.forEach(part => inFront(part, false));
      chains.forEach(chain => {
        chain.group.visible = chain.entry === entry && !hidden(`ring:${chain.ring}`);
        paint(chain, glassColor(chain), 0.08, 0.5);   // glass, so the only full color is the pocket
        chain.uniforms.uNearReach.value = 0;
        chain.uniforms.uBehindOn.value = 0;
      });
      pockets.forEach(part => {
        const isChosen = part === chosen;
        const beside = gathered.length ? gathered.includes(part)
          : part.entry === entry && part.ring === ring && part.subunit === subunit;
        part.group.visible = beside && !hidden(isChosen ? 'pocket' : 'neighbors');
        part.group.children[0].visible = true;
        part.group.children.forEach(mesh => { mesh.renderOrder = isChosen ? 0 : mesh.userData.order; });
        paint(part, castColor(part), isChosen ? 1 : 0.16, isChosen ? 0 : 0.35);
      });
      partners.forEach(part => {
        part.group.visible = part.name === partner && !hidden(`partner:${part.name}`);
        part.group.children[0].visible = true;
        paint(part, partnerColor(part.name), 0.3, 0.5);
        part.uniforms.uNearReach.value = 0;
        inFront(part, false);
      });
    }

    function castColor(part) {
      // MODEL: The color of one cast: its shade in the feature, or its subunit's (TERMINAL)
      return shades.get(part.key) || colors[part.subunit];
    }

    function showFeatureOnRings() {
      // VIEW: The rings as glass, with the feature as one shape, or its pockets, or the shape inside them (TERMINAL)
      const { shape } = FEATURES.find(one => one.id === group);
      const together = !hidden(shape ? 'feature:pockets' : 'pocket'), inside = shape && !hidden('feature');
      chains.forEach(chain => {
        const beside = isSide(chain);
        chain.group.visible = chain.entry === entry && !hidden(beside ? `side:${chain.subunit}` : `ring:${chain.ring}`);
        paint(chain, beside ? colors[chain.subunit] : glassColor(chain), beside ? 0.14 : 0.05, 0.45);
        chain.uniforms.uNearReach.value = 0;
        chain.uniforms.uBehindOn.value = 0;
      });
      pockets.forEach(part => {
        inFront(part, false);
        part.group.visible = together && gathered.includes(part) && !hidden(`pocket:${part.key}`);
        paint(part, castColor(part), inside ? 0.3 : 1, inside ? 0.3 : 0);
      });
      shapes.filter(part => part.entry === entry).forEach(part => {
        const mine = part.kind === group;
        part.group.visible = mine ? inside : !hidden(`other:${part.kind}`);
        paint(part, FEATURES.find(one => one.id === part.kind).color, 1, 0);
        inFront(part, mine && together);  // its pockets share its walls, so it is drawn over them
      });
      partners.forEach(part => { part.group.visible = false; });
    }

    function showFeaturePockets() {
      // VIEW: The pockets of the feature alone, each in its own shade (TERMINAL)
      chains.forEach(chain => { chain.group.visible = false; });
      shapes.forEach(part => { part.group.visible = false; });
      pockets.forEach(part => { part.group.visible = gathered.includes(part) && !hidden(`pocket:${part.key}`); });
      gathered.forEach(part => paint(part, castColor(part), 1, 0));
    }

    function placeOnFeature() {
      // VIEW: Fit the pockets of the feature in the right panel; returns the panel's width in Angstroms (TERMINAL)
      const box = new THREE.Box3();
      gathered.forEach(part => box.union(part.geometry.boundingBox));
      const middleOf = box.getCenter(new THREE.Vector3()), reach = box.getSize(new THREE.Vector3()).length() / 2 * 0.86;
      const aspect = half / size.height;
      const across = reach * Math.max(1, aspect), up = reach * Math.max(1, 1 / aspect);
      Object.assign(close, { left: -across, right: across, top: up, bottom: -up });
      close.updateProjectionMatrix();
      close.position.copy(middleOf).add(new THREE.Vector3(Math.cos(pitch) * Math.cos(yaw), Math.sin(pitch),
        Math.cos(pitch) * Math.sin(yaw)).multiplyScalar(400));
      close.lookAt(middleOf);
      close.updateMatrixWorld();
      return 2 * across;
    }

    function showReachedOnRing() {
      // VIEW: The whole ring as glass, with the partner in place and every pocket it reaches solid (TERMINAL)
      chains.forEach(chain => {
        chain.group.visible = chain.entry === entry && !hidden(`ring:${chain.ring}`);
        paint(chain, glassColor(chain), 0.05, 0.45);
        chain.uniforms.uNearReach.value = 0;
        chain.uniforms.uBehindOn.value = 0;
      });
      pockets.forEach(part => {
        inFront(part, false);
        part.group.visible = held.includes(part) && !hidden('pocket');
        part.group.children[0].visible = true;
        part.group.children.forEach(mesh => { mesh.renderOrder = mesh.userData.order; });
        paint(part, colors[part.subunit], 1, 0);
      });
      partners.forEach(part => {
        part.group.visible = part.name === partner && !hidden(`partner:${part.name}`);
        part.group.children[0].visible = true;
        paint(part, partnerColor(part.name), 0.38, 0.45);
        part.uniforms.uNearReach.value = 0;
        inFront(part, false);
      });
    }

    function showPartner() {
      // VIEW: The partner alone, with the pockets its atoms reach (TERMINAL)
      chains.forEach(chain => { chain.group.visible = false; chain.uniforms.uBehindOn.value = 0; });
      pockets.forEach(part => { part.group.visible = held.includes(part) && !hidden('pocket'); });
      held.forEach(part => paint(part, colors[part.subunit], 1, 0));
      partners.filter(part => part.name === partner).forEach(part => {
        part.group.visible = !hidden(`partner:${part.name}`);
        paint(part, partnerColor(part.name), 0.4, 0.4);
        inFront(part, false);
      });
    }

    function placeOnPartner() {
      // VIEW: Fit the partner and its pockets in the right panel; returns the panel's width in Angstroms (TERMINAL)
      const shownPart = partners.find(part => part.name === partner);
      const middleOf = shownPart.center.clone();
      const reach = Math.max(shownPart.reach, ...held.map(part => part.center.distanceTo(middleOf) + part.reach)) * 0.92;
      const aspect = half / size.height;
      const across = reach * Math.max(1, aspect), up = reach * Math.max(1, 1 / aspect);
      Object.assign(close, { left: -across, right: across, top: up, bottom: -up });
      close.updateProjectionMatrix();
      close.position.copy(middleOf).add(new THREE.Vector3(Math.cos(pitch) * Math.cos(yaw), Math.sin(pitch),
        Math.cos(pitch) * Math.sin(yaw)).multiplyScalar(400));
      close.lookAt(middleOf);
      close.updateMatrixWorld();
      return 2 * across;
    }

    function showPocket() {
      // VIEW: The pocket against the piece of protein it sits on, so the two read apart (TERMINAL)
      chains.forEach(chain => { chain.group.visible = false; chain.uniforms.uBehindOn.value = 0; });
      pockets.forEach(part => { part.group.visible = part === chosen && !hidden('pocket'); });
      paint(chosen, castColor(chosen), 1, 0);
      inFront(chosen, true);              // the cast is the subject here: the partner's glass never hides it
      partners.filter(part => part.name === partner).forEach(part => {
        part.group.visible = !hidden(`partner:${part.name}`);
        paint(part, partnerColor(part.name), 0.38, 0.45);   // glass over the cast, which is drawn in front of it
        part.uniforms.uNear.value.copy(chosen.center);
        part.uniforms.uNearReach.value = chosen.reach * 1.05;
        inFront(part, false);
      });
    }

    function placeWide() {
      // VIEW: Fit the structure on show in the left panel, closer in for a feature that spans several subunits (TERMINAL)
      const both = new THREE.Box3();
      chains.filter(chain => chain.entry === entry).forEach(chain => both.union(chain.geometry.boundingBox));
      const heart = both.getCenter(new THREE.Vector3());
      const aim = gathered.length ? heart : new THREE.Vector3(0, heart.y, 0);       // a single ring sits in the middle too
      const reach = gathered.length ? Math.max(...both.getSize(new THREE.Vector3()).toArray()) / 2 * PAIR_ROOM : Math.max(RING_REACH, ...partnersReach(aim));
      const slope = Math.tan(FIELD_OF_VIEW * Math.PI / 360);
      wide.aspect = half / size.height;
      wide.updateProjectionMatrix();
      const tall = wide.aspect > 0.9 ? both.getSize(new THREE.Vector3()).y / 2 * PAIR_ROOM : 0;   // two rings are taller than wide, which a low, wide picture would cut off
      const distance = Math.max(reach / (slope * Math.min(1, wide.aspect)), tall / slope) + 20;
      wide.position.copy(aim).add(new THREE.Vector3(Math.cos(pitch) * Math.cos(yaw), Math.sin(pitch), Math.cos(pitch) * Math.sin(yaw)).multiplyScalar(distance));
      wide.lookAt(aim);
      wide.updateMatrixWorld();
    }

    function partnersReach(aim) {
      // MODEL: How far each partner on show stretches from the middle of the picture, so that Cdt1, which stands clear of the ring, fits (TERMINAL)
      return partners.filter(part => part.group.visible).map(part => {
        const { min, max } = part.geometry.boundingBox;
        return Math.max(...[min.x, max.x].flatMap(x => [min.z, max.z].map(z => Math.hypot(x - aim.x, z - aim.z))));
      });
    }

    function placeClose() {
      // VIEW: Fit the pocket in the right panel at the same angle; returns the panel's width in Angstroms (TERMINAL)
      const aspect = half / size.height;
      const reach = Math.max(chosen.reach, 9) * 1.18;
      const across = reach * Math.max(1, aspect), up = reach * Math.max(1, 1 / aspect);
      Object.assign(close, { left: -across, right: across, top: up, bottom: -up });
      close.updateProjectionMatrix();
      close.position.copy(chosen.center).add(new THREE.Vector3(Math.cos(pitch) * Math.cos(yaw), Math.sin(pitch),
        Math.cos(pitch) * Math.sin(yaw)).multiplyScalar(200));
      close.lookAt(chosen.center);
      close.updateMatrixWorld();
      return 2 * across;
    }

    function drawPanel(x, camera) {
      // VIEW: Render the visible parts in one half of the canvas, or all of it where one picture is on show (TERMINAL)
      if (pane === (x ? 'left' : 'right')) return;
      const at = pane === 'both' ? x : 0;
      renderer.setViewport(at, 0, half, size.height);
      renderer.setScissor(at, 0, half, size.height);
      renderer.render(scene, camera);
    }
  }

  function drawThumbnail(target, key, tint) {
    // VIEW: One pocket as seen from outside the ring, at the scale every thumbnail shares (TERMINAL)
    const part = byKey.get(key);
    const camera = new THREE.OrthographicCamera(-THUMB_SPAN / 2, THUMB_SPAN / 2, THUMB_SPAN / 2, -THUMB_SPAN / 2, 0, 600);
    camera.position.copy(part.center).add(new THREE.Vector3(part.center.x, 0, part.center.z).setLength(-280)).add(new THREE.Vector3(0, 60, 0));
    camera.lookAt(part.center);
    const material = part.group.children[1].material.clone();
    material.uniforms = { ...part.uniforms, uTint: { value: new THREE.Color(tint) },
      uSolid: { value: 1 }, uRim: { value: 0 }, uNearReach: { value: 0 }, uBehindOn: { value: 0 },
      uColoring: { value: 0 } };
    const alone = new THREE.Scene().add(new THREE.Mesh(part.geometry, material));
    thumbnails.clear();
    thumbnails.render(alone, camera);
    target.width = target.height = THUMB_PIXELS;
    target.getContext('2d').drawImage(thumbnails.domElement, 0, 0);
    material.dispose();
  }

  function pick(x, y, keys) {
    // MODEL: Address of the pocket under a point in the left picture, or null (TERMINAL)
    if (size.pane === 'right') return null;
    const half = size.pane === 'left' ? size.width : Math.floor(size.width / 2);
    if (x > half) return null;
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(x / half * 2 - 1, 1 - y / size.height * 2), wide);
    const found = keys.map(key => byKey.get(key)).filter(Boolean)
      .map(part => ({ key: part.key, hit: ray.intersectObject(part.group.children[1], false)[0] }))
      .filter(one => one.hit).sort((a, b) => a.hit.distance - b.hit.distance);
    return found.length ? found[0].key : null;
  }

  function faceOn(keys) {
    // MODEL: Angle that turns a pocket, or the middle of several, toward the reader (TERMINAL)
    const center = new THREE.Vector3();
    [keys].flat().forEach(key => center.add(byKey.get(key).center));
    return Math.atan2(center.z, center.x);
  }

  function resize(width, height, density) {
    // VIEW: Match the drawing buffer to the canvas (TERMINAL)
    Object.assign(size, { width, height });
    renderer.setPixelRatio(density);
    renderer.setSize(width, height, false);
  }

  function collectChains() {
    // MODEL: One Mcm2-7 ring per state: ring 1 of the first cast, and the fitted rings beside it (TERMINAL)
    const first = sceneFile.parts.filter(part => part.kind === 'chain')
      .map(part => createPart({ ...part, entry: FIRST }, 5));
    const fitted = partnerFile.parts.filter(part => part.kind === 'scaffold').map(part => createPart(part, 5));
    const open = openFile.parts.map(part => createPart(part, 5));       // the ring with its gate open
    return [...first, ...fitted, ...open];
  }

  function collectPockets() {
    // MODEL: Every pocket of every state, in front of the glass, with its surface marks (TERMINAL)
    const source = pocketFile
      ? pocketFile.parts
      : sceneFile.parts.filter(part => part.kind === 'pocket').map(part => ({ ...part, entry: FIRST }));
    let point = 0;
    return source.map(part => {
      const mine = marks.subarray(point * 2, (point + part.points) * 2);
      point += part.points;
      const ring = part.ring || 1;
      return createPart({ ...part, ring, key: `${part.entry}/${ring}/${part.subunit}/${part.pocket}` }, 3, mine);
    });
  }

  function collectFeature(file, fileMarks) {
    // MODEL: One feature as a shape, and those of its pockets the main file does not hold (TERMINAL)
    let point = 0;
    return file.parts.map(part => {
      const mine = fileMarks.subarray(point * 2, (point + part.points) * 2);
      point += part.points;
      return createPart({ ...part, key: `${part.entry}/${part.ring}/${part.subunit}/${part.pocket}` }, 3, mine);
    });
  }

  function collectPartners() {
    // MODEL: The placed partner proteins, drawn last (TERMINAL)
    return partnerFile.parts.filter(part => part.kind === 'partner').map(part => createPart(part, 7));
  }

  // === SHARED FUNCTIONS ===

  function ringColor(ring) {
    // MODEL: The glass color of one hexamer, which its caption word repeats (TERMINAL)
    return RINGS[(ring || 1) - 1] || RINGS[0];
  }

  function partnerColor(name) {
    // MODEL: The color one partner is drawn in, which its caption word repeats (TERMINAL)
    const entry = PARTNERS.find(one => one.name === name);
    return entry ? entry.color : RINGS[0];
  }

  function createRenderer(target) {
    // VIEW: A WebGL renderer; throws when the browser has no WebGL 2 (TERMINAL)
    const made = new THREE.WebGLRenderer({ canvas: target, antialias: true, preserveDrawingBuffer: true });
    made.outputColorSpace = THREE.LinearSRGBColorSpace;   // the shader already works in display color
    made.autoClear = false;
    made.setClearColor(0xffffff, 1);
    target.addEventListener('webglcontextrestored', () => made.setClearColor(0xffffff, 1));   // a picture a phone dropped comes back with a black ground
    return made;
  }

  function createPart(part, order, mine) {
    // MODEL: A mesh that writes depth, then one that colors only the nearest surface (TERMINAL)
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(part.positions, 3));
    geometry.setIndex(new THREE.BufferAttribute(part.indices, 1));
    geometry.setAttribute('lining', markAttribute(part.points, mine, 0));
    geometry.setAttribute('touched', markAttribute(part.points, mine, 1));
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    const uniforms = { uTint: { value: new THREE.Color() }, uSolid: { value: 1 }, uRim: { value: 0 },
      uNear: { value: new THREE.Vector3() }, uNearReach: { value: 0 },
      uBehindAt: { value: new THREE.Vector3() }, uBehindDir: { value: new THREE.Vector3() }, uBehindOn: { value: 0 },
      uColoring: { value: 0 }, uCutTint: { value: new THREE.Color(NEUTRAL) },
      uClassColors: { value: CLASSES.map(entry => new THREE.Color(entry.color)) },
      uPartnerColors: { value: PARTNERS.map(entry => new THREE.Color(entry.color)) },
      uPartnerShown: { value: PARTNERS.map(() => 0) } };
    const shared = { glslVersion: THREE.GLSL3, vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms, side: THREE.DoubleSide, transparent: true };
    const depth = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ ...shared, colorWrite: false }));
    const color = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ ...shared, depthFunc: THREE.LessEqualDepth }));
    depth.userData.order = depth.renderOrder = order - 1;
    color.userData.order = color.renderOrder = order;
    const group = new THREE.Group().add(depth, color);
    scene.add(group);
    geometry.computeBoundingBox();
    const box = geometry.boundingBox;
    return { ...part, geometry, uniforms, group, center: box.getCenter(new THREE.Vector3()), reach: box.getSize(new THREE.Vector3()).length() / 2 };
  }

  function markAttribute(points, mine, column) {
    // MODEL: One value per surface point, zero where the file has no marks (TERMINAL)
    const values = new Float32Array(points);
    if (mine) for (let i = 0; i < points; i++) values[i] = mine[i * 2 + column];
    return new THREE.BufferAttribute(values, 1);
  }

  function inFront(part, on) {
    // VIEW: Whether this part is drawn over everything else or takes its turn by depth (TERMINAL)
    const [depth, color] = part.group.children;
    depth.renderOrder = on ? 19 : depth.userData.order;
    color.renderOrder = on ? 20 : color.userData.order;
    depth.onBeforeRender = on ? () => renderer.clearDepth() : () => {};   // forgets what is nearer, and still sorts its own faces
  }

  function paint(part, tint, solid, rim) {
    // VIEW: Color and opacity of one part (TERMINAL)
    part.uniforms.uTint.value.set(tint);
    part.uniforms.uSolid.value = solid;
    part.uniforms.uRim.value = rim;
  }
}

export { createPocketStage };
