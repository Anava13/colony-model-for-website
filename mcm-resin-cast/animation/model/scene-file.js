/* Animation model: reads data/scene.bin.gz (written by pipeline/build_scene.py). */

async function loadSceneFile(url) {
  // MODEL: Fetch, unzip and unpack the meshes and the maps of the resin (TERMINAL)
  const response = await fetch(url, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`The 3D data did not load (${response.status}).`);
  const packed = await response.arrayBuffer();
  const start = new Uint8Array(packed, 0, 2);
  const zipped = start[0] === 0x1f && start[1] === 0x8b;   // a server may have unzipped it already
  const bytes = zipped
    ? await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
    : packed;

  const headerLength = new DataView(bytes).getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 4, headerLength)));
  const pointTotal = header.parts.reduce((sum, part) => sum + part.points, 0);
  const triangleTotal = header.parts.reduce((sum, part) => sum + part.triangles, 0);
  const pointStart = 4 + headerLength;
  const triangleStart = pointStart + pointTotal * 6;
  const steps = new Int16Array(bytes, pointStart, pointTotal * 3);
  const corners = new Uint16Array(bytes, triangleStart, triangleTotal * 3);

  let point = 0, triangle = 0;
  const parts = header.parts.map(part => {
    const positions = Float32Array.from(steps.subarray(point * 3, (point + part.points) * 3), v => v * header.unit);
    const indices = corners.subarray(triangle * 3, (triangle + part.triangles) * 3);
    point += part.points; triangle += part.triangles;
    return { ...part, positions, indices };
  });
  let start3d = triangleStart + triangleTotal * 6;
  const maps = {};
  ['closed', 'trim', 'nutTrim'].filter(name => header[name]).forEach(name => {
    const size = header[name].shape.reduce((product, n) => product * n, 1);
    maps[name] = { ...header[name], cells: new Uint8Array(bytes, start3d, size) };
    start3d += size;
  });
  return { parts, rolling: header.rolling, ...maps };
}

export { loadSceneFile };
