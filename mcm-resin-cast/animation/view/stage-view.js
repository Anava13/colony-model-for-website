/* Animation view: draws one state of the scene on a canvas with three.js.

   createStage is the only entry point. It builds the GPU objects once and
   returns draw(scene, turn), resize(), isReady(scene) and prepare(). draw reports where
   each subunit is on the canvas, so the page can label it. It holds no timing or page state. */

import * as THREE from '../../vendor/three.module.min.js';
import { MESH_VERTEX, MESH_FRAGMENT, CAST_VERTEX, CAST_FRAGMENT } from './shaders.js';

const POCKET_SPREAD = 34, NUT_SPREAD = 20;   // Angstroms the pieces move out at the end
const CAN_RADIUS = 88.75, MCM_HULL = 79, NUT_HULL = 66;   // Angstroms from the axis
const DNA_TRAVEL = 330;                      // Angstroms the DNA slides out of the channel
const HALF_HEIGHT = 130, HALF_WIDTH = 104, FIELD_OF_VIEW = 26;

function createStage(canvas, sceneFile, colors) {
  // CONTROLLER: Build the scene, then hand back the functions that draw it
  THREE.ColorManagement.enabled = false;
  const renderer = createRenderer();
  const canvasSize = { width: 1, height: 1, density: 1 };
  const camera = new THREE.PerspectiveCamera(FIELD_OF_VIEW, 1, 100, 3000);
  const closed = createClosedMap();
  const protein = createLayer(collectProtein(), closed, 0.75);
  const pockets = createLayer(collectPockets(), closed, 0);
  pockets.material.uniforms.uPocketLayer.value = 1;
  pockets.material.side = THREE.DoubleSide;
  const centers = collectCenters();
  const cast = createCast(closed, createNutMap());
  const programs = listPrograms();
  return { draw, resize, isReady, prepare };

  function isReady(scene) {
    // MODEL: Whether every program one moment needs has been compiled (TERMINAL)
    const needed = ['protein', scene.mcm.resin > 0 ? 'mcmResin' : 'mcm'];
    if (scene.core > -116) needed.push('pockets');
    if (scene.nuts.object > 0 || scene.nuts.resin > 0) needed.push(scene.nuts.resin > 0 ? 'nutsResin' : 'nuts');
    return needed.every(name => programs[name].ready);
  }

  async function prepare(names) {
    // VIEW: Compile some programs beside the page, which stays free to draw and scroll (TERMINAL)
    await Promise.all(names.map(async name => {
      await renderer.compileAsync(programs[name].scene, camera);
      programs[name].ready = true;
    }));
  }

  function listPrograms() {
    // MODEL: Every program with a scene that uses it. The resin's take seconds on Direct3D, so
    //        the page starts on the short ones (TERMINAL)
    const casts = Object.fromEntries(Object.entries(cast.materials).map(([name, material]) =>
      [name, { scene: new THREE.Scene().add(new THREE.Mesh(cast.mesh.geometry, material)), ready: false }]));
    return { protein: { scene: protein.scene, ready: false }, pockets: { scene: pockets.scene, ready: false }, ...casts };
  }

  function draw(scene, turn) {
    // SUB-CONTROLLER: MCM fills the canvas, or the right half once the castle nuts share it
    const { width, height } = canvasSize;
    const edge = Math.round(scene.split * width / 2);
    const mcm = { x: edge, width: width - edge, height };
    renderer.setRenderTarget(null);
    renderer.clear();
    placeCamera(mcm);
    if (scene.mcm.object > 0 || scene.mcm.ghost > 0) drawLayer(protein, mcm, scene.mcm.dna * DNA_TRAVEL);
    if (scene.core > -116) drawLayer(pockets, mcm, scene.mcm.spread * POCKET_SPREAD);
    drawCast(mcm, scene.mcm, true);
    const places = locateSubunits(mcm);
    const callouts = locateCallouts(mcm, 'mcm');
    if (scene.nuts.object > 0 || scene.nuts.resin > 0) {
      const half = Math.round(width / 2);
      const nuts = { x: edge - half, width: half, height };   // slides in as MCM moves over
      placeCamera(nuts);
      drawCast(nuts, scene.nuts, false);
      callouts.push(...locateCallouts(nuts, 'nuts'));
    }
    return { subunits: places, callouts };

    function placeCamera(panel) {
      // VIEW: Fit the cylinder in the panel, then turn around it (TERMINAL)
      const slope = Math.tan(FIELD_OF_VIEW * Math.PI / 360);
      camera.aspect = panel.width / panel.height;
      camera.zoom = turn.zoom;
      camera.updateProjectionMatrix();
      const distance = Math.max(HALF_HEIGHT / slope, HALF_WIDTH / (slope * camera.aspect)) + 70;
      const yaw = scene.yaw + turn.yaw;
      const pitch = Math.max(-1.5, Math.min(1.5, scene.pitch + turn.pitch));
      camera.position.set(distance * Math.cos(pitch) * Math.cos(yaw), distance * Math.sin(pitch),
        distance * Math.cos(pitch) * Math.sin(yaw));
      camera.lookAt(0, 0, 0);
      camera.updateMatrixWorld();
    }

    function drawLayer(layer, panel, spread) {
      // VIEW: One set of meshes into its own color and depth textures (TERMINAL)
      const u = layer.material.uniforms;
      u.uSpread.value = spread;
      u.uColor.value = layer === protein ? scene.mcm.color : 1;
      u.uFocus.value = layer === protein ? scene.mcm.focus : scene.mcm.chosen;
      u.uCore.value = scene.core;
      u.uPocketShow.value = scene.mcm.pockets;
      layer.target.viewport.set(0, 0, panel.width * canvasSize.density, panel.height * canvasSize.density);
      renderer.setRenderTarget(layer.target);
      renderer.clear();
      renderer.render(layer.scene, camera);
    }

    function drawCast(panel, state, showsProtein) {
      // VIEW: Resin, castle nuts and glass in one panel, with the solid layers behind them (TERMINAL)
      const u = cast.uniforms;
      cast.mesh.material = cast.materials[(showsProtein ? 'mcm' : 'nuts') + (state.resin > 0 ? 'Resin' : '')];
      u.uUnproject.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
      u.uEye.value.copy(camera.position);
      u.uScale.value.set(panel.width / canvasSize.width, 1);
      u.uNut.value = showsProtein ? 0 : state.object;
      u.uProtein.value = showsProtein ? state.object : 0;
      u.uGhost.value = showsProtein ? state.ghost : 0;
      u.uPockets.value = showsProtein && scene.core > -116 ? 1 : 0;
      u.uCore.value = scene.core;
      u.uSpread.value = showsProtein ? 0 : state.spread * NUT_SPREAD;
      u.uGlass.value = scene.glass;
      u.uStream.value = scene.stream;
      u.uCut.value = scene.cut;
      u.uWall.value = scene.wall;
      u.uTrim.value = scene.trim;
      placeBall(u, sceneFile.rolling[showsProtein ? 'mcm' : 'nuts']);
      u.uResin.value = state.resin;
      u.uLevel.value = state.level;
      u.uFloor.value = -115.8;
      u.uRadius.value = Math.min(CAN_RADIUS, (showsProtein ? MCM_HULL : NUT_HULL) + scene.trim);   // march no wider than the resin left
      u.uSectors.value = showsProtein ? 0 : state.sectors;
      renderer.setRenderTarget(null);
      renderer.setViewport(panel.x, 0, panel.width, panel.height);
      renderer.render(cast.scene, camera);
      renderer.setViewport(0, 0, canvasSize.width, canvasSize.height);
    }

    function placeBall(u, { height, path }) {
      // VIEW: Put the rolling ball where it rests on this object at the current turn (TERMINAL)
      const turn = ((scene.roll / (2 * Math.PI)) % 1 + 1) % 1 * path.length;
      const before = Math.floor(turn), after = (before + 1) % path.length;
      const reach = path[before] + (path[after] - path[before]) * (turn - before);
      u.uBallShow.value = scene.ball;
      u.uBall.value.set(reach * Math.cos(scene.roll), height, reach * Math.sin(scene.roll), sceneFile.rolling.radius);
    }

    function locateCallouts(panel, picture) {
      // MODEL: Canvas position of each label that points at this picture (TERMINAL)
      return scene.callouts.filter(callout => callout.picture === picture).map(callout => {
        const point = new THREE.Vector3(...callout.at).project(camera);
        return { text: callout.text, x: panel.x + (point.x + 1) / 2 * panel.width, y: (1 - point.y) / 2 * panel.height };
      });
    }

    function locateSubunits(panel) {
      // MODEL: Canvas position of each subunit, and whether it faces the reader (TERMINAL)
      const toEye = camera.position.clone().normalize();
      return centers.map(({ subunit, ring, center, outward }) => {
        const point = center.clone().project(camera);
        const endOn = Math.abs(toEye.y) > 0.8;
        return {
          subunit, ring,
          x: panel.x + (point.x + 1) / 2 * panel.width, y: (1 - point.y) / 2 * panel.height,
          faces: endOn ? center.y * toEye.y > 0 : outward.dot(toEye) > 0.45
        };
      });
    }
  }

  function resize(width, height, density) {
    // VIEW: Match the drawing buffers to the canvas, and say whether anything moved (TERMINAL)
    if (canvasSize.width === width && canvasSize.height === height && canvasSize.density === density) return false;
    Object.assign(canvasSize, { width, height, density });
    renderer.setPixelRatio(density);
    renderer.setSize(width, height, false);
    [protein, pockets].forEach(layer => layer.target.setSize(Math.round(width * density), Math.round(height * density)));
    return true;
  }

  function createRenderer() {
    // VIEW: The WebGL renderer; throws when the browser has no WebGL 2 (TERMINAL)
    const made = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    made.outputColorSpace = THREE.LinearSRGBColorSpace;   // the shaders already work in display color
    made.autoClear = false;
    made.setClearColor(0xffffff, 1);
    canvas.addEventListener('webglcontextrestored', () => made.setClearColor(0xffffff, 1));   // a picture a phone dropped comes back with a black ground
    return made;
  }

  function createClosedMap() {
    // MODEL: Closed space in red and distance past the ball's limit in green, as one 3D texture (TERMINAL)
    const { cells, shape, step, origin } = sceneFile.closed;
    const pairs = new Uint8Array(cells.length * 2);
    for (let i = 0; i < cells.length; i++) { pairs[2 * i] = cells[i]; pairs[2 * i + 1] = sceneFile.trim.cells[i]; }
    const texture = new THREE.Data3DTexture(pairs, ...shape);
    texture.format = THREE.RGFormat;
    texture.minFilter = texture.magFilter = THREE.LinearFilter;
    texture.unpackAlignment = 1;
    texture.needsUpdate = true;
    return {
      uClosed: { value: texture },
      uClosedOrigin: { value: new THREE.Vector3(...origin.map(v => v - step / 2)) },
      uClosedSize: { value: new THREE.Vector3(...shape.map(n => n * step)) }
    };
  }

  function createNutMap() {
    // MODEL: The ball's limit around the castle nuts, as a 3D texture (TERMINAL)
    const texture = new THREE.Data3DTexture(sceneFile.nutTrim.cells, ...sceneFile.nutTrim.shape);
    texture.format = THREE.RedFormat;
    texture.minFilter = texture.magFilter = THREE.LinearFilter;
    texture.unpackAlignment = 1;
    texture.needsUpdate = true;
    return texture;
  }

  function collectProtein() {
    // MODEL: Every chain in its subunit color, and the DNA; focus marks Mcm2 and Mcm5 (TERMINAL)
    return sceneFile.parts.filter(part => part.kind === 'chain' || part.kind === 'dna').map(part => ({
      ...part, outward: part.kind === 'dna' ? [0, 1, 0] : [0, 0, 0],
      focus: part.kind === 'dna' ? -1 : [2, 5].includes(part.subunit) ? 1 : 0,
      tint: new THREE.Color(part.kind === 'dna' ? '#4a5468' : colors[part.subunit]).toArray()
    }));
  }

  function collectCenters() {
    // MODEL: Middle of each chain and its direction from the axis, for the labels (TERMINAL)
    return sceneFile.parts.filter(part => part.kind === 'chain').map(part => {
      const center = new THREE.Vector3();
      for (let i = 0; i < part.positions.length; i += 3) {
        center.x += part.positions[i]; center.y += part.positions[i + 1]; center.z += part.positions[i + 2];
      }
      center.divideScalar(part.points);
      return { subunit: part.subunit, ring: part.ring, center, outward: new THREE.Vector3(center.x, 0, center.z).normalize() };
    });
  }

  function collectPockets() {
    // MODEL: Pockets in their subunit color, each subunit moving out as one group (TERMINAL)
    const outward = {};
    sceneFile.parts.filter(part => part.kind === 'chain' && part.ring === 1).forEach(part => {
      let x = 0, z = 0;
      for (let i = 0; i < part.positions.length; i += 3) { x += part.positions[i]; z += part.positions[i + 2]; }
      const length = Math.hypot(x, z);
      outward[part.subunit] = [x / length, 0, z / length];
    });
    return sceneFile.parts.filter(part => part.kind === 'pocket' || part.kind === 'channel').map(part => ({
      ...part, outward: outward[part.subunit] || [0, 0, 0],
      focus: part.kind === 'channel' ? -1 : [2, 5].includes(part.subunit) ? 1 : 0,
      tint: new THREE.Color(part.kind === 'channel' ? '#1a9ea1' : colors[part.subunit])
        .offsetHSL(0, 0, part.pocket ? ((part.pocket * 7) % 5 - 2) * 0.028 : 0).toArray()
    }));
  }

  function createLayer(parts, closedMap, shade) {
    // MODEL: One merged mesh with its material and render target (TERMINAL)
    const points = parts.reduce((sum, part) => sum + part.points, 0);
    const triangles = parts.reduce((sum, part) => sum + part.triangles, 0);
    const position = new Float32Array(points * 3), tint = new Float32Array(points * 3);
    const outward = new Float32Array(points * 3), index = new Uint32Array(triangles * 3);
    const focus = new Float32Array(points);
    let point = 0, corner = 0;
    parts.forEach(part => {
      position.set(part.positions, point * 3);
      for (let i = 0; i < part.points; i++) {
        tint.set(part.tint, (point + i) * 3);
        outward.set(part.outward, (point + i) * 3);
        focus[point + i] = part.focus || 0;
      }
      part.indices.forEach(value => { index[corner++] = value + point; });
      point += part.points;
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
    geometry.setAttribute('tint', new THREE.BufferAttribute(tint, 3));
    geometry.setAttribute('outward', new THREE.BufferAttribute(outward, 3));
    geometry.setAttribute('focus', new THREE.BufferAttribute(focus, 1));
    geometry.setIndex(new THREE.BufferAttribute(index, 1));
    geometry.computeVertexNormals();
    const material = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: MESH_VERTEX, fragmentShader: MESH_FRAGMENT,
      uniforms: { ...closedMap, uShade: { value: shade }, uSpread: { value: 0 }, uColor: { value: 1 }, uFocus: { value: 0 },
        uPocketLayer: { value: 0 }, uCore: { value: 0 }, uPocketShow: { value: 0 } }
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    const target = new THREE.WebGLRenderTarget(1, 1, { samples: 4 });
    target.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
    return { scene: new THREE.Scene().add(mesh), material, target };
  }

  function createCast(closedMap, nutMap) {
    // MODEL: The full-screen pass that marches through the resin, one program per picture with and without it (TERMINAL)
    const uniforms = {
      ...closedMap, uUnproject: { value: new THREE.Matrix4() }, uEye: { value: new THREE.Vector3() },
      uProteinColor: { value: protein.target.texture }, uProteinDepth: { value: protein.target.depthTexture },
      uPocketColor: { value: pockets.target.texture }, uPocketDepth: { value: pockets.target.depthTexture },
      uScale: { value: new THREE.Vector2(1, 1) }, uCutTurn: { value: 1.25 * Math.PI }, uNutTrim: { value: nutMap },
      uTints: { value: [2, 6, 4, 7, 3, 5].map(subunit => new THREE.Color(colors[subunit])) }, uBall: { value: new THREE.Vector4() }
    };
    ['uNut', 'uProtein', 'uGhost', 'uResin', 'uGlass', 'uLevel', 'uFloor', 'uRadius', 'uStream', 'uCut', 'uSpread',
      'uSectors', 'uPockets', 'uCore', 'uWall', 'uTrim', 'uBallShow'].forEach(name => { uniforms[name] = { value: 0 }; });
    const materials = Object.fromEntries([['nuts', 0, 0], ['mcm', 1, 0], ['nutsResin', 0, 1], ['mcmResin', 1, 1]].map(([name, PICTURE, RESIN]) =>
      [name, new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3, vertexShader: CAST_VERTEX, fragmentShader: CAST_FRAGMENT, defines: { PICTURE, RESIN },
        uniforms, depthTest: false, depthWrite: false
      })]));
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), materials.mcm);
    mesh.frustumCulled = false;
    return { scene: new THREE.Scene().add(mesh), mesh, materials, uniforms };
  }
}

export { createStage };
