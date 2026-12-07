const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');

const context = vm.createContext({ setTimeout: callback => callback() });
vm.runInContext(fs.readFileSync('js/lib/gif.js', 'utf8') + '\nglobalThis.encodeSmallGif = encodeSmallGif;', context);
const { encodeSmallGif } = context;

function inspectGif(bytes) {
  const u16 = i => bytes[i] | bytes[i + 1] << 8;
  const info = { width: u16(6), height: u16(8), frames: 0, durationMs: 0 };
  let offset = 13;
  if (bytes[10] & 128) offset += 3 * (1 << ((bytes[10] & 7) + 1));
  const skipBlocks = () => {
    while (bytes[offset]) offset += 1 + bytes[offset];
    offset++;
  };
  while (offset < bytes.length) {
    const type = bytes[offset++];
    if (type === 0x3b) return info;
    if (type === 0x21) {
      const label = bytes[offset++];
      if (label === 0xf9) info.durationMs += u16(offset + 2) * 10;
      skipBlocks();
    } else if (type === 0x2c) {
      info.frames++;
      const packed = bytes[offset + 8];
      offset += 9;
      if (packed & 128) offset += 3 * (1 << ((packed & 7) + 1));
      offset++; // LZW minimum code size
      skipBlocks();
    } else assert.fail(`Unexpected GIF block: ${type}`);
  }
  assert.fail('Missing GIF trailer');
}

test('128×128 이모지는 최대 10fps로 줄여도 원래 재생 길이를 유지한다', async () => {
  const frame = new Uint8Array(128 * 128 * 4).buffer;
  const bytes = await encodeSmallGif(Array(30).fill(frame), 128, 2000);
  const info = inspectGif(bytes);
  assert.deepEqual(info, { width: 128, height: 128, frames: 20, durationMs: 2000 });
  assert.ok(bytes.length <= 128 * 1024);
});

test('복잡한 5초 영상도 크기·색상·길이를 유지하고 프레임 수로 128KB 이하에 맞춘다', async () => {
  const noise = new Uint8Array(128 * 128 * 4);
  let seed = 12345;
  for (let i = 0; i < noise.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    noise[i] = i % 4 === 3 ? 255 : seed >>> 24;
  }
  const progress = [];
  const bytes = await encodeSmallGif(Array(75).fill(noise.buffer), 128, 5000, p => progress.push(p));
  const info = inspectGif(bytes);
  assert.equal(info.width, 128);
  assert.equal(info.height, 128);
  assert.equal(info.durationMs, 5000);
  assert.ok(info.frames >= 2 && info.frames < 50);
  assert.ok(bytes.length <= 128 * 1024, `${bytes.length} bytes`);
  assert.equal(progress.at(-1), 100);
  assert.ok(progress.every((p, i) => i === 0 || p >= progress[i - 1]));
});

test('이모지 압축 중 취소하면 결과를 저장하지 않는다', async () => {
  let cancelled = false;
  const frame = new Uint8Array(128 * 128 * 4).buffer;
  const bytes = await encodeSmallGif([frame, frame], 128, 1000, () => { cancelled = true; }, () => cancelled);
  assert.equal(bytes, null);
});
