const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');

function setup() {
  const context = vm.createContext({ console, performance, document: { hidden: false }, window: {} });
  vm.runInContext(`
    class Camera { draw() {} }
    class Effect { draw() {} }
    class Caption {}
    class Recorder {}
  `, context);
  vm.runInContext(['FaceTracker', 'HandTracker', 'WebShooter', 'Mjolnir', 'FaceMask', 'EmojiManager']
    .map(name => fs.readFileSync(`js/core/${name}.js`, 'utf8')).join('\n') + '\nglobalThis.manager = new EmojiManager();', context);
  return context.manager;
}

test('기본 화면에서는 손 모델을 로드하지 않고 스파이더맨 선택 후에만 추적한다', () => {
  const manager = setup();
  manager.camera.on = true;
  manager.camera.sourceType = 'camera';
  manager.camera.video = { videoWidth: 480, videoHeight: 480 };
  manager.source = { background() {} };
  manager.preview = {};
  manager.drawComposition = () => {};
  let loads = 0;
  manager.handTracker.load = () => { loads++; };
  manager.draw({});
  assert.equal(manager.trackHands, false);
  assert.equal(loads, 0);
  manager.setTemplate('spider-man');
  manager.draw({});
  assert.equal(manager.trackHands, true);
  assert.equal(loads, 1);
  manager.setTemplate('none');
  manager.draw({});
  assert.equal(manager.trackHands, false);
  assert.equal(loads, 1);
  manager.camera.sourceType = 'file';
  manager.setTemplate('spider-man');
  manager.draw({});
  assert.equal(manager.handInteractionActive, false);
  assert.equal(loads, 1);
});

test('템플릿 해제 시 거미줄과 손 좌표를 지우고 진행 중이던 추적 결과도 무시한다', async () => {
  const manager = setup();
  manager.setTemplate('spider-man');
  let complete;
  manager.handTracker.model = { detect: () => new Promise(resolve => { complete = resolve; }) };
  manager.handTracker.tick({ on: true, video: { videoWidth: 480, videoHeight: 480 }, mirror: false }, true);
  manager.webShooter.webs.push({ born: 1000 });
  manager.handTracker.pose = [{ points: [] }];
  manager.setTemplate('none');
  assert.equal(manager.handTracker.pose, null);
  assert.equal(manager.webShooter.webs.length, 0);
  complete([{ keypoints: Array.from({ length: 21 }, () => ({ x: 200, y: 200 })) }]);
  await manager.handTracker.inference;
  assert.equal(manager.handTracker.pose, null);
  manager.setTemplate('spider-man');
  assert.equal(manager.webShooter.webs.length, 0);
});

test('묠니르 선택 시 손 추적을 켜고 다른 인터랙션으로 바꾸면 소환 상태를 지운다', () => {
  const manager = setup();
  manager.setTemplate('mjolnir');
  assert.equal(manager.trackHands, true);
  manager.mjolnir.state = 'held';
  manager.mjolnir.pose = { x: 240, y: 240 };
  manager.setTemplate('spider-man');
  assert.equal(manager.mjolnir.state, 'idle');
  assert.equal(manager.mjolnir.pose, null);
  manager.webShooter.webs.push({ born: 1000 });
  manager.setTemplate('mjolnir');
  assert.equal(manager.webShooter.webs.length, 0);
});

test('스파이더맨을 고르면 얼굴도 추적하고, 다시 고르면 가면 쓰기 연출을 처음부터 재생한다', () => {
  const manager = setup();
  manager.camera.on = true;
  manager.camera.sourceType = 'camera';
  assert.equal(manager.faceTracking, false);
  manager.setTemplate('spider-man');
  assert.equal(manager.maskActive, true);
  assert.equal(manager.faceTracking, true);
  manager.mask.started = 1000;
  manager.setTemplate('none');
  assert.equal(manager.faceTracking, false);
  assert.equal(manager.mask.started, null);
  manager.camera.sourceType = 'file';
  manager.setTemplate('spider-man');
  assert.equal(manager.maskActive, false);
});
