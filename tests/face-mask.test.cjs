const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');

function setup() {
  const context = vm.createContext({ console });
  vm.runInContext(fs.readFileSync('js/core/FaceMask.js', 'utf8') + '\nglobalThis.FaceMask = FaceMask; globalThis.MODEL = INTERACTION_MASK_MODEL;', context);
  return context;
}

test('가면 쓰기 연출은 얼굴을 찾은 순간부터 재생되고 끝나면 1에 머문다', () => {
  const { FaceMask } = setup();
  const mask = new FaceMask({ obj: 'a.obj', texture: 'a.jpg', size: 720 });
  assert.equal(mask.progress(5000), 0);
  mask.started = 1000;
  assert.ok(mask.progress(1000 + mask.duration / 2) > 0.4);
  assert.equal(mask.progress(1000 + mask.duration * 3), 1);
  assert.ok(Math.abs(FaceMask.ease(0)) < 1e-9);
  assert.ok(Math.abs(FaceMask.ease(1) - 1) < 1e-9);
  assert.ok(Math.max(...[.6, .7, .8, .9].map(FaceMask.ease)) > 1, '끝에서 살짝 넘쳐야 당겨 쓰는 느낌이 난다');
});

test('경계선은 가면 위쪽 끝에서 시작해 흐림 폭까지 아래 끝을 지나간다', () => {
  const { FaceMask } = setup();
  assert.equal(FaceMask.revealEdge(0, -100, 150, 30), -100);
  assert.equal(FaceMask.revealEdge(1, -100, 150, 30), 180);
});

test('가면은 이마 위부터 턱 아래, 양 볼 바깥까지 얼굴 윤곽 전체를 덮는다', () => {
  const { FaceMask } = setup();
  const bounds = { minX: -0.5, maxX: 0.5, minY: -0.6, maxY: 0.7 };
  const face = { top: -120, bottom: 180, left: -110, right: 110 };
  const margin = { top: 0.2, bottom: 0.05, side: 0.1 };
  const fit = FaceMask.fit(face, bounds, margin);
  const map = (x, y) => [fit.tx + x * fit.sx, fit.ty + y * fit.sy];
  const [left, top] = map(bounds.minX, bounds.minY), [right, bottom] = map(bounds.maxX, bounds.maxY);
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);
  near(top, -120 - 300 * 0.2); near(bottom, 180 + 300 * 0.05);
  near(left, -110 - 220 * 0.1); near(right, 110 + 220 * 0.1);
  assert.ok(top < face.top && bottom > face.bottom && left < face.left && right > face.right);
  assert.equal(FaceMask.fit(null, bounds), null);
  assert.equal(FaceMask.fit({ top: 10, bottom: 0, left: -1, right: 1 }, bounds), null);
});

test('렌더러가 준비되지 않았거나 얼굴이 없으면 그리지 않고 연출도 시작하지 않는다', () => {
  const { FaceMask } = setup();
  const mask = new FaceMask();
  let draws = 0;
  const ctx = { drawImage: () => draws++ };
  mask.draw(ctx, null, { ready: true }, 1000);
  mask.draw(ctx, { x: 0, y: 0, width: 100 }, { ready: false }, 1000);
  assert.equal(draws, 0);
  assert.equal(mask.started, null);
});

test('인터랙션 가면 모델과 텍스처 파일이 함께 들어 있다', () => {
  const { MODEL } = setup();
  for (const file of [MODEL.obj, MODEL.texture]) assert.ok(fs.existsSync(file), file);
  assert.doesNotMatch(fs.readFileSync(MODEL.obj, 'utf8'), /^mtllib/m);
});

test('가면 쓰기 연출은 사람마다 따로 시작하고, 사라진 자리는 다시 처음부터 재생한다', () => {
  const { FaceMask } = setup();
  const mask = new FaceMask();
  mask.starts = [1000];
  mask.starts[1] = 2000;
  assert.equal(mask.progress(2000, 0), 1);
  assert.equal(mask.progress(2000, 1), 0);
  mask.keep(1);
  assert.equal(mask.starts.length, 1);
  assert.equal(mask.progress(5000, 1), 0);
  mask.restart();
  assert.equal(mask.started, null);
});
