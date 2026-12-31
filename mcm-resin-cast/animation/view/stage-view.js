/* Animation view: draws one state of the scene on a canvas with three.js.

   createStage is the only entry point. It builds the GPU objects once and
   returns draw(scene, turn) and resize(). It holds no timing or page state. */

import * as THREE from '../../vendor/three.module.min.js';
import { MESH_VERTEX, MESH_FRAGMENT, CAST_VERTEX, CAST_FRAGMENT } from './shaders.js';

const SPREAD = 34;               // Angstroms the pockets move out at the end
const HALF_HEIGHT = 134, HALF_WIDTH = 104, FIELD_OF_VIEW = 26;

function createStage(canvas, sceneFile, colors) {
  // CONTROLLER: Build the scene, then hand back the functions that draw it
  THREE.ColorManagement.enabled = false;
  const renderer = createRenderer();
  const camera = new THREE.PerspectiveCamera(FIELD_OF_VIEW, 1, 100, 3000);
  const closed = createClosedMap();
  const protein = createLayer(collectProtein(), closed, 0.75);
  const pockets = createLayer(collectPockets(), closed, 0);
  const cast = createCast(closed, collectSectors());
  return { draw, resize };

  function draw(scene, turn) {
    // SUB-CONTROLLER: Place the camera, draw the solid layers, then the cast over them
    placeCamera();
    if (scene.protein > 0 || scene.ghost > 0) drawLayer(protein, 0);
    if (scene.pockets > 0) drawLayer(pockets, scene.spread * SPREAD);
    drawCast();

    function placeCamera() {
      // VIEW: Fit the cylinder in the frame, then turn around it (TERMINAL)
      const slope = Math.tan(FIELD_OF_VIEW * Math.PI / 360);
      const distance = Math.max(HALF_HEIGHT / slope, HALF_WIDTH / (slope * camera.aspect)) + 70;
      const yaw = scene.yaw + turn.yaw;
      const pitch = Math.max(-1.3, Math.min(1.3, scene.pitch + turn.pitch));
      camera.position.set(distance * Math.cos(pitch) * Math.cos(yaw), distance * Math.sin(pitch),
        distance * Math.cos(pitch) * Math.sin(yaw));
      camera.lookAt(0, 0, 0);
      camera.updateMatrixWorld();
    }

    function drawLayer(layer, spread) {
      // VIEW: One set of meshes into its own color and depth textures (TERMINAL)
      layer.material.uniforms.uSpread.value = spread;
      renderer.setRenderTarget(layer.target);
      renderer.clear();
      renderer.render(layer.scene, camera);
    }

    function drawCast() {
      // VIEW: Resin, castle nuts and glass, with the solid layers behind them (TERMINAL)
      const u = cast.material.uniforms;
      u.uUnproject.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
      u.uEye.value.copy(camera.position);
      u.uShowsProtein.value = scene.showsProtein;
      for (const [uniform, track] of Object.entries({ uNut: 'nut', uProtein: 'protein', uGhost: 'ghost', uResin: 'resin',
        uGlass: 'glass', uLevel: 'level', uFloor: 'floor', uRadius: 'radius', uStream: 'stream', uCut: 'cut',
        uCutTurn: 'cutTurn', uSectors: 'sectors', uPockets: 'pockets' })) u[uniform].value = scene[track];
      renderer.setRenderTarget(null);
      renderer.render(cast.scene, camera);
    }
  }

  function resize(width, height, density) {
    // VIEW: Match the drawing buffers to the canvas (TERMINAL)
    renderer.setPixelRatio(density);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    [protein, pockets].forEach(layer => layer.target.setSize(Math.round(width * density), Math.round(height * density)));
  }

  function createRenderer() {
    // VIEW: The WebGL renderer; throws when the browser has no WebGL 2 (TERMINAL)
    const made = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    made.outputColorSpace = THREE.LinearSRGBColorSpace;   // the shaders already work in display color
    made.setClearColor(0xffffff, 1);
    return made;
  }

  function createClosedMap() {
    // MODEL: The closed-space map as a 3D texture, with its place in the scene (TERMINAL)
    const { cells, shape, step, origin } = sceneFile.closed;
    const texture = new THREE.Data3DTexture(cells, ...shape);
    texture.format = THREE.RedFormat;
    texture.minFilter = texture.magFilter = THREE.LinearFilter;
    texture.unpackAlignment = 1;
    texture.needsUpdate = true;
    return {
      uClosed: { value: texture },
      uClosedOrigin: { value: new THREE.Vector3(...origin.map(v => v - step / 2)) },
      uClosedSize: { value: new THREE.Vector3(...shape.map(n => n * step)) }
    };
  }

  function collectProtein() {
    // MODEL: Every chain in a pale tint of its subunit color (TERMINAL)
    return sceneFile.parts.filter(part => part.kind === 'chain').map(part => ({
      ...part, outward: [0, 0, 0],
      tint: new THREE.Color('#c9d0dc').lerp(new THREE.Color(colors[part.subunit]), 0.13).toArray()
    }));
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
    return sceneFile.parts.filter(part => part.kind !== 'chain').map(part => ({
      ...part, outward: outward[part.subunit] || [0, 0, 0],
      tint: new THREE.Color(part.kind === 'channel' ? '#8a95a5' : colors[part.subunit])
        .offsetHSL(0, 0, part.pocket ? ((part.pocket * 7) % 5 - 2) * 0.028 : 0).toArray()
    }));
  }

  function collectSectors() {
    // MODEL: Color and direction of each subunit, for tinting the trimmed resin (TERMINAL)
    const chains = sceneFile.parts.filter(part => part.kind === 'chain' && part.ring === 1)
      .sort((a, b) => a.subunit - b.subunit);
    return {
      tints: chains.map(part => new THREE.Color(colors[part.subunit])),
      directions: chains.map(part => {
        let x = 0, z = 0;
        for (let i = 0; i < part.positions.length; i += 3) { x += part.positions[i]; z += part.positions[i + 2]; }
        return Math.atan2(z, x);
      })
    };
  }

  function createLayer(parts, closedMap, shade) {
    // MODEL: One merged mesh with its material and render target (TERMINAL)
    const points = parts.reduce((sum, part) => sum + part.points, 0);
    const triangles = parts.reduce((sum, part) => sum + part.triangles, 0);
    const position = new Float32Array(points * 3), tint = new Float32Array(points * 3);
    const outward = new Float32Array(points * 3), index = new Uint32Array(triangles * 3);
    let point = 0, corner = 0;
    parts.forEach(part => {
      position.set(part.positions, point * 3);
      for (let i = 0; i < part.points; i++) {
        tint.set(part.tint, (point + i) * 3);
        outward.set(part.outward, (point + i) * 3);
      }
      part.indices.forEach(value => { index[corner++] = value + point; });
      point += part.points;
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
    geometry.setAttribute('tint', new THREE.BufferAttribute(tint, 3));
    geometry.setAttribute('outward', new THREE.BufferAttribute(outward, 3));
    geometry.setIndex(new THREE.BufferAttribute(index, 1));
    geometry.computeVertexNormals();
    const material = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: MESH_VERTEX, fragmentShader: MESH_FRAGMENT,
      uniforms: { ...closedMap, uShade: { value: shade }, uSpread: { value: 0 } }
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    const target = new THREE.WebGLRenderTarget(1, 1, { samples: 4 });
    target.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
    return { scene: new THREE.Scene().add(mesh), material, target };
  }

  function createCast(closedMap, sectors) {
    // MODEL: The full-screen pass that marches through the resin (TERMINAL)
    const uniforms = {
      ...closedMap, uUnproject: { value: new THREE.Matrix4() }, uEye: { value: new THREE.Vector3() },
      uProteinColor: { value: protein.target.texture }, uProteinDepth: { value: protein.target.depthTexture },
      uPocketColor: { value: pockets.target.texture }, uPocketDepth: { value: pockets.target.depthTexture },
      uShowsProtein: { value: false }, uTints: { value: sectors.tints }, uSectorTurns: { value: sectors.directions }
    };
    ['uNut', 'uProtein', 'uGhost', 'uResin', 'uGlass', 'uLevel', 'uFloor', 'uRadius', 'uStream', 'uCut', 'uCutTurn',
      'uSectors', 'uPockets'].forEach(name => { uniforms[name] = { value: 0 }; });
    const material = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: CAST_VERTEX, fragmentShader: CAST_FRAGMENT,
      uniforms, depthTest: false, depthWrite: false
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
    mesh.frustumCulled = false;
    return { scene: new THREE.Scene().add(mesh), material };
  }
}

export { createStage };
