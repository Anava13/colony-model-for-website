/* Animation model: reads data/scene.bin.gz and the other 3D files (written by pipeline/build_scene.py
   and its neighbors, in the form pipeline/packing.py describes). */

const kept = new Map();          // files already asked for, since parts 2 and 3 share theirs

function loadSceneFile(url, download) {
  // CONTROLLER: One 3D file, read once however many parts ask for it
  //             download is a response already on its way, where the page asked early
  const name = String(url);
  if (!kept.has(name)) {
    kept.set(name, readScene());
    kept.get(name).catch(() => kept.delete(name));   // a failed download can be tried again
  }
  return kept.get(name);

  async function readScene() {
    // SUB-CONTROLLER: Unzip the file, undo its packing, then split it into parts
    const bytes = await unzipFile();
    unpackSteps(bytes);
    return splitParts(bytes);
  }

  async function unzipFile() {
    // MODEL: Fetch and unzip (TERMINAL)
    const response = await (download || fetch(url, { cache: 'no-cache' }));
    if (!response.ok) throw new Error(`The 3D data did not load (${response.status}).`);
    const packed = await response.arrayBuffer();
    const start = new Uint8Array(packed, 0, 2);
    const zipped = start[0] === 0x1f && start[1] === 0x8b;   // a server may have unzipped it already
    return zipped
      ? await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
      : packed;
  }

  function unpackSteps(bytes) {
    // MODEL: Add the stored differences up again, in place, which returns the exact numbers (TERMINAL)
    const view = new DataView(bytes), first = view.getUint32(0, true);
    if (first < 0x80000000) return;                         // a plain file
    const length = first - 0x80000000;
    view.setUint32(0, length, true);
    const header = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 4, length)));
    let start = 4 + length;
    ['points', 'triangles'].forEach(kind => {
      const rows = header.parts.reduce((sum, part) => sum + part[kind], 0);
      const coded = new Uint8Array(bytes.slice(start, start + rows * 6)), plain = new Uint16Array(bytes, start, rows * 3);
      for (let column = 0; column < 3; column++) {
        const low = column * 2 * rows, high = low + rows;
        for (let row = 0, value = 0; row < rows; row++) {
          const folded = coded[low + row] | coded[high + row] << 8;
          value += (folded >> 1) ^ -(folded & 1);
          plain[row * 3 + column] = value;                  // wraps at 16 bits, as the encoder did
        }
      }
      start += rows * 6;
    });
    if (!header.trim) return;
    const [nx, ny, nz] = header.trim.shape, layer = nx * ny;
    const cells = new Uint8Array(bytes, start + header.closed.shape.reduce((product, n) => product * n, 1), layer * nz);
    for (let i = layer; i < cells.length; i++) cells[i] += cells[i - layer];
    for (let i = 0; i < cells.length; i++) if (i % layer >= nx) cells[i] += cells[i - nx];
    for (let i = 0; i < cells.length; i++) if (i % nx) cells[i] += cells[i - 1];
  }

  function splitParts(bytes) {
    // MODEL: Each mesh, and the maps of the resin, as arrays over the file (TERMINAL)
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
}

export { loadSceneFile };
