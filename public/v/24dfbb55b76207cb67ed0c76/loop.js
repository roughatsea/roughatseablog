// A frame reuses the preceding frame, scrolls a rectangle, then supplies
// only the pixels that still differ. The first frame is always complete.
async function decodeLoop(buffer, canvas) {
  const stream = new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'));
  const raw = await new Response(stream).arrayBuffer();
  const view = new DataView(raw), bytes = new Uint8Array(raw);
  let p = 0;
  function short() { const value = view.getUint16(p, true); p += 2; return value; }
  function word() { const value = view.getUint32(p, true); p += 4; return value; }
  const width = short(), height = short(), count = short();
  const left = short(), top = short(), span = short(), rows = short();
  const delays = [], frames = [];
  for (let i = 0; i < count; ++i) {
    delays.push(short());
    const dx = view.getInt16(p, true), dy = view.getInt16(p + 2, true);
    p += 4;
    const colors = short(), palette = new Uint32Array(colors);
    for (let c = 0; c < colors; ++c) palette[c] = word();
    const size = word();
    frames.push({dx, dy, palette, start: p, end: p + size});
    p += size;
  }
  if (p !== raw.byteLength) throw new Error('Incomplete loop');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(width, height);
  const pixels = new Uint32Array(image.data.buffer);
  function unpack({dx, dy, palette, start, end}) {
    if (dx || dy) {
      const jump = Math.sign(dy || 1) * width;
      let dst = (top + (dy < 0 ? rows - 1 : 0)) * width + left + Math.max(0, -dx);
      for (let y = rows - Math.abs(dy); y > 0; --y, dst += jump) {
        const src = dst + dx + dy * width;
        pixels.copyWithin(dst, src, src + span - Math.abs(dx));
      }
    }
    let pos = 0, cursor = start;
    function read() {
      let result = 0, shift = 0, b;
      do {
        b = bytes[cursor++]; result |= (b & 127) << shift; shift += 7;
      } while (b & 128);
      return result;
    }
    while (cursor < end) {
      pos += read();
      const stop = pos + read();
      while (pos < stop) pixels[pos++] = palette[bytes[cursor++]];
    }
  }
  let current = -1;
  function draw(i) {
    if (!Number.isInteger(i) || i < 0 || i >= count) throw new RangeError('Unknown frame');
    if (i < current) current = -1;
    while (current < i) unpack(frames[++current]);
    ctx.putImageData(image, 0, 0);
  }
  draw(0);
  return {width, height, delays, draw};
}
