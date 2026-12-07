const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const context = vm.createContext({ console, performance, document: { hidden: false }, window: {} });
vm.runInContext(['FaceTracker', 'HandTracker', 'WebShooter'].map(n => fs.readFileSync(`js/core/${n}.js`, 'utf8')).join('\n') + '\nglobalThis.HandTracker = HandTracker; globalThis.WebShooter = WebShooter;', context);
const { HandTracker, WebShooter } = context;
const hand = () => Array.from({ length: 21 }, (_, i) => ({ x: 200 + i * 10, y: 100 + i * 5 }));

test('손가락 끝은 카메라와 같은 크롭·좌우 반전을 쓴다', () => {
  const plain = HandTracker.handFromLandmarks(hand(), 640, 480, false);
  assert.equal(plain.fingers.index.x, 200); // 280 - 80(잘린 왼쪽)
  assert.equal(plain.fingers.index.y, 140);
  assert.equal(HandTracker.handFromLandmarks(hand(), 640, 480, true).fingers.index.x, 280);
  assert.equal(HandTracker.handFromLandmarks(hand(), 1280, 960, false).fingers.index.y, 70);
  assert.equal(HandTracker.handFromLandmarks([], 640, 480, false), null);
});

test('양손을 따라가고, 손이 사라지면 비운다', async () => {
  const tracker = new HandTracker();
  let hands = [{ keypoints: hand() }, { keypoints: hand() }];
  tracker.model = { detect: async () => hands };
  const camera = { on: true, video: { videoWidth: 640, videoHeight: 480 }, mirror: false };
  tracker.tick(camera, true);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(tracker.pose.length, 2);
  assert.equal(tracker.status, 'tracking');
  hands = [];
  tracker.tick(camera, true);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(tracker.pose, null);
  assert.equal(tracker.status, 'searching');
});

// bent에 든 손가락(시작 관절 번호)만 접은 손
function posed(bent) {
  const points = Array.from({ length: 21 }, () => ({ x: 240, y: 400 }));
  [1, 5, 9, 13, 17].forEach((base, f) => {
    const x = 160 + f * 40;
    [[0, 300], [0, 260], [0, bent.includes(base) ? 280 : 235], [0, bent.includes(base) ? 300 : 210]].forEach(([, y], i) => { points[base + i] = { x, y }; });
  });
  return points;
}

test('검지·새끼만 편 손만 스파이더맨 포즈로 본다', () => {
  assert.equal(HandTracker.isSpiderPose(posed([9, 13])), true);
  assert.equal(HandTracker.isSpiderPose(posed([])), false);           // 보
  assert.equal(HandTracker.isSpiderPose(posed([5, 9, 13, 17])), false); // 주먹
  assert.equal(HandTracker.isSpiderPose(posed([13, 17])), false);     // 브이
});

test('포즈를 유지하면 쏘고, 잠깐 놓친 건 무시하고, 풀면 사라진다', () => {
  const shooter = new WebShooter();
  const hand = { ...HandTracker.handFromLandmarks(posed([9, 13]), 480, 480, false), spider: true };
  shooter.update([hand], 1000);
  assert.ok(!shooter.webs[0].born);
  shooter.update([hand], 1150);
  const web = shooter.webs[0];
  assert.equal(web.born, 1150);
  assert.ok(web.hit.y < hand.points[0].y); // 손끝 방향
  shooter.update(null, 1300);
  shooter.update([hand], 1400);
  assert.equal(shooter.webs.length, 1);
  assert.equal(shooter.webs[0], web);
  assert.equal(web.released, 0);
  shooter.update(null, 1800);
  assert.equal(web.released, 1800);
  shooter.update(null, 2700);
  assert.equal(shooter.webs.length, 0);
});
