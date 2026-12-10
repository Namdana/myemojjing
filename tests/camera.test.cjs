const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');

function setup(getUserMedia, play = async () => {}) {
  let stopped = 0;
  let removed = 0;
  const track = { stop() { stopped++; }, addEventListener() {} };
  const stream = { getTracks: () => [track], getVideoTracks: () => [track] };
  const context = vm.createContext({
    navigator: { mediaDevices: { getUserMedia: () => getUserMedia(stream) } },
    document: {
      body: { append() {} },
      createElement: () => ({ style: {}, play, pause() {}, removeAttribute() {}, load() {}, remove() { removed++; } }),
    },
  });
  const Camera = vm.runInContext(fs.readFileSync('js/core/Camera.js', 'utf8') + '\nCamera;', context);
  return { camera: new Camera(), stopped: () => stopped, removed: () => removed };
}
const denied = () => Object.assign(new Error('denied'), { name: 'NotAllowedError' });

test('camera permission denial requests guidance and a successful retry clears it', async () => {
  let blocked = true;
  const { camera } = setup(async stream => { if (blocked) throw denied(); return stream; });
  await assert.rejects(camera.start(), /권한/);
  assert.equal(camera.permissionDenied, true);
  assert.equal(camera.busy, false);
  blocked = false;
  await camera.start();
  assert.equal(camera.permissionDenied, false);
  assert.equal(camera.sourceType, 'camera');
});

test('playback denial does not request camera permission guidance and releases the camera', async () => {
  const { camera, stopped, removed } = setup(async stream => stream, async () => { throw denied(); });
  await assert.rejects(camera.start(), /재생이 차단/);
  assert.equal(camera.permissionDenied, false);
  assert.equal(camera.stream, null);
  assert.equal(camera.video, null);
  assert.equal(stopped(), 1);
  assert.equal(removed(), 1);
});

test('missing camera does not request permission guidance', async () => {
  const { camera } = setup(async () => { throw Object.assign(new Error(), { name: 'NotFoundError' }); });
  await assert.rejects(camera.start(), /찾지 못했어요/);
  assert.equal(camera.permissionDenied, false);
});
