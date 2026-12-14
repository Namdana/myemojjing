const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const context = vm.createContext({ console });
vm.runInContext(fs.readFileSync('js/core/FaceTracker.js', 'utf8') + '\n' + fs.readFileSync('js/core/HandTracker.js', 'utf8') + '\n' +
  fs.readFileSync('js/core/Mjolnir.js', 'utf8') + '\nglobalThis.Mjolnir = Mjolnir; globalThis.HandTracker = HandTracker; globalThis.MjolnirRenderer = MjolnirRenderer;', context);
const { Mjolnir, HandTracker, MjolnirRenderer } = context;

function hand(x = 240, open = true) {
  const points = Array.from({ length: 21 }, () => ({ x, y: 320 }));
  for (const [finger, base] of [1, 5, 9, 13, 17].entries()) {
    const dx = (finger - 2) * 20;
    for (let i = 0; i < 4; i++) points[base + i] = { x: x + dx,
      y: open || base === 1 ? 280 - i * 25 : [280, 255, 285, 310][i] };
  }
  return { points, open, closed: !open };
}

test('편 손바닥으로만 묠니르를 소환한다', () => {
  assert.equal(HandTracker.isOpenPalm(hand().points), true);
  assert.equal(HandTracker.isOpenPalm(hand(240, false).points), false);
  assert.equal(HandTracker.isOpenPalm([]), false);
  assert.equal(HandTracker.isFist(hand(240, false).points), true);
  assert.equal(HandTracker.isFist(hand().points), false);
  assert.equal(HandTracker.isFist([]), false);
  const hammer = new Mjolnir();
  hammer.update([hand(240, false)], 0);
  hammer.update([hand(240, false)], 1000);
  assert.equal(hammer.state, 'idle');
  hammer.update([hand()], 1100);
  hammer.update([hand()], 1200);
  assert.equal(hammer.state, 'idle');
  hammer.update([hand()], 1300);
  assert.equal(hammer.state, 'flying');
  assert.ok(hammer.pose.x < 0 || hammer.pose.x > 480);
});

test('화면 밖에서 움직이는 손으로 날아온 뒤 주먹을 쥐어도 따라간다', () => {
  const hammer = new Mjolnir();
  hammer.update([hand()], 0);
  hammer.update([hand()], 200);
  hammer.update([hand(280)], 600);
  assert.equal(hammer.state, 'flying');
  hammer.update([hand(300, false)], 1050);
  assert.equal(hammer.state, 'held');
  assert.equal(hammer.pose.x, Mjolnir.grip(hand(300, false)).x);
  assert.equal(hammer.pose.y, Mjolnir.grip(hand(300, false)).y);
  hammer.update([hand(330, false), hand(160)], 1200);
  assert.equal(hammer.pose.x, Mjolnir.grip(hand(330, false)).x);
  hammer.update([hand(160), hand(335, false)], 1250);
  assert.equal(hammer.pose.x, Mjolnir.grip(hand(335, false)).x);
});

test('잠깐 놓친 손은 유지하고 사라진 손은 해제한 뒤 재소환한다', () => {
  const hammer = new Mjolnir();
  hammer.update([hand()], 0);
  hammer.update([hand()], 200);
  hammer.update([hand(240, false)], 1100);
  hammer.update(null, 1400);
  assert.equal(hammer.state, 'held');
  hammer.update(null, 1800);
  assert.equal(hammer.state, 'idle');
  assert.equal(hammer.pose, null);
  hammer.update([hand(180)], 2000);
  hammer.update([hand(180)], 2200);
  assert.equal(hammer.state, 'flying');
});

test('묠니르 OBJ는 텍스처 UV와 노멀을 가진 삼각형 메시다', () => {
  const lines = fs.readFileSync('assets/mjolnir.obj', 'utf8').split('\n');
  const vertices = lines.filter(line => line.startsWith('v '));
  const uv = lines.filter(line => line.startsWith('vt '));
  const normals = lines.filter(line => line.startsWith('vn '));
  const faces = lines.filter(line => line.startsWith('f '));
  assert.equal(vertices.length, 853);
  assert.equal(faces.length, 1550);
  for (const line of faces) {
    const corners = line.split(' ').slice(1);
    assert.equal(corners.length, 3);
    for (const corner of corners) {
      const [v, t, n] = corner.split('/').map(Number);
      assert.ok(v >= 1 && v <= vertices.length);
      assert.ok(t >= 1 && t <= uv.length);
      assert.ok(n >= 1 && n <= normals.length);
    }
  }
  const y = vertices.map(line => Number(line.split(' ')[2]));
  assert.ok(Math.abs(Math.max(...y) - Math.min(...y) - 1) < 1e-6);
});

test('손바닥의 좌우 회전과 앞뒤 기울기를 3D 축에 반영한다', () => {
  const angle = .7, c = Math.cos(angle), s = Math.sin(angle);
  const yaw = hand().points.map(p => ({ x: (p.x - 240) * c, y: p.y - 320, z: -(p.x - 240) * s }));
  const pitch = hand().points.map(p => ({ x: p.x - 240, y: (p.y - 320) * c, z: (p.y - 320) * s }));
  const close = (a, b) => a.forEach((n, i) => assert.ok(Math.abs(n - b[i]) < 1e-6));
  const yawAxes = HandTracker.orientation(yaw);
  close(yawAxes.right, [c, 0, s]);
  close(yawAxes.front, [-s, 0, c]);
  const pitchAxes = HandTracker.orientation(pitch);
  close(pitchAxes.down, [0, c, -s]);
  close(pitchAxes.front, [0, s, c]);
  const mirrored = HandTracker.orientation(yaw, true);
  close(mirrored.right, [-c, 0, s]);
  for (const axes of [yawAxes, pitchAxes, mirrored]) {
    for (const axis of Object.values(axes)) assert.ok(Math.abs(Math.hypot(...axis) - 1) < 1e-6);
    assert.ok(Math.abs(axes.right.reduce((sum, n, i) => sum + n * axes.down[i], 0)) < 1e-6);
  }
});

test('비행 중과 손에 잡힌 상태 모두 손의 3D 방향을 유지하고 렌더러에 전달한다', () => {
  const axes = HandTracker.orientation(hand().points);
  const palm = { ...hand(), orientation: axes };
  const hammer = new Mjolnir();
  hammer.update([palm], 0);
  hammer.update([palm], 200);
  const grip = Mjolnir.grip(palm);
  assert.deepEqual(hammer.pose.orientation, grip.orientation);
  hammer.update([palm], 1100);
  assert.deepEqual(hammer.pose.orientation, grip.orientation);
  const calls = [];
  const graphics = new Proxy({ canvas: {} }, { get: (target, key) => key in target ? target[key] : (...args) => calls.push([key, ...args]) });
  const renderer = new MjolnirRenderer({}, () => {});
  renderer.ready = true;
  renderer.graphics = graphics;
  renderer.overlay = {};
  renderer.overlayContext = { clearRect() {}, drawImage() {} };
  renderer.draw({ drawImage() {} }, hammer.pose);
  const matrix = calls.find(([name]) => name === 'applyMatrix');
  assert.ok(matrix);
  assert.deepEqual(matrix.slice(1, 4), Array.from(grip.orientation.right));
  assert.ok(!calls.some(([name]) => name === 'rotateY'));
  assert.equal(HandTracker.orientation([]), null);
});

function heldHammer() {
  const hammer = new Mjolnir();
  hammer.update([hand()], 0);
  hammer.update([hand()], 200);
  hammer.update([hand(240, false)], 1100);
  assert.equal(hammer.state, 'held');
  return hammer;
}

test('편 손에 도착한 망치는 주먹을 쥐어야 잡힌다', () => {
  const hammer = new Mjolnir();
  hammer.update([hand()], 0);
  hammer.update([hand()], 200);
  hammer.update([hand()], 1100);
  assert.equal(hammer.state, 'ready');
  hammer.update([hand(240, false)], 1200);
  assert.equal(hammer.state, 'held');
});

test('잡은 채 휘두르다가 손을 펴면 이동 방향으로 던져지고 손과 분리된다', () => {
  const hammer = heldHammer();
  hammer.update([hand(270, false)], 1150);
  hammer.update([hand(300, false)], 1200);
  assert.equal(hammer.state, 'held');
  hammer.update([hand(350)], 1230);
  assert.equal(hammer.state, 'thrown');
  assert.ok(hammer.velocity.x > 600);
  const release = hammer.pose.x;
  hammer.update(null, 1400);
  assert.equal(hammer.state, 'thrown');
  assert.ok(hammer.pose.x > release);
  assert.ok(hammer.pose.spin > 0);
  hammer.update([hand(50)], 1450);
  assert.ok(hammer.pose.x > release);
});

test('잡았던 주먹은 움직임 없이 천천히 펴도 던져진다', () => {
  const hammer = heldHammer();
  hammer.update([hand(240, false)], 1300);
  assert.equal(hammer.state, 'held');
  hammer.update([hand(240)], 1450);
  assert.equal(hammer.state, 'thrown');
});

test('왼쪽으로 휘둘러 던진 뒤 손을 다시 쥐었다 펴야 재소환된다', () => {
  const hammer = heldHammer();
  hammer.update([hand(200, false)], 1150);
  hammer.update([hand(130)], 1220);
  assert.equal(hammer.state, 'thrown');
  assert.ok(hammer.velocity.x < -600);
  hammer.update([hand(130)], 2800);
  assert.equal(hammer.state, 'idle');
  hammer.update([hand(130)], 3000);
  hammer.update([hand(130)], 3300);
  assert.equal(hammer.state, 'idle');
  hammer.update([hand(130, false)], 3400);
  hammer.update([hand(130)], 3500);
  hammer.update([hand(130)], 3700);
  assert.equal(hammer.state, 'flying');
});

test('손잡이는 주먹의 첫 관절 안에 놓이고 검지에서 새끼 방향을 따른다', () => {
  const fist = hand(240, false);
  fist.orientation = HandTracker.orientation(fist.points);
  const grip = Mjolnir.grip(fist);
  const middle = [5, 6, 9, 10, 13, 14, 17, 18].map(i => fist.points[i]);
  assert.equal(grip.x, middle.reduce((sum, p) => sum + p.x, 0) / 8);
  assert.equal(grip.y, middle.reduce((sum, p) => sum + p.y, 0) / 8);
  assert.deepEqual(grip.orientation.down, fist.orientation.right);
  assert.ok(grip.handMask);
  assert.equal(Mjolnir.grip(hand()).handMask, null);
});

test('손 가림은 망치 레이어만 지우고 소환·던지기 중에는 적용하지 않는다', () => {
  const hammer = heldHammer();
  assert.ok(hammer.pose.handMask);
  const operations = [];
  const ctx = {
    globalCompositeOperation: 'source-over',
    save() { this.saved = this.globalCompositeOperation; },
    restore() { this.globalCompositeOperation = this.saved; },
    beginPath() {}, moveTo() {}, lineTo() {}, closePath() {},
    fill() { operations.push(this.globalCompositeOperation); },
    stroke() { operations.push(this.globalCompositeOperation); },
  };
  MjolnirRenderer.maskHand(ctx, hammer.pose.handMask);
  assert.deepEqual(operations, ['destination-out', 'destination-out']);
  assert.equal(ctx.globalCompositeOperation, 'source-over');
  hammer.update([hand(270, false)], 1150);
  hammer.update([hand(300, false)], 1200);
  hammer.update([hand(350)], 1230);
  hammer.update(null, 1300);
  assert.equal(hammer.state, 'thrown');
  assert.equal(hammer.pose.handMask, null);
  const incoming = new Mjolnir();
  incoming.update([hand()], 0);
  incoming.update([hand()], 200);
  incoming.update([hand(240, false)], 300);
  assert.equal(incoming.state, 'flying');
  assert.equal(incoming.pose.handMask, null);
});

test('주먹을 쥔 채 빠르게 흔들거나 추적이 끊겨도 던져지지 않는다', () => {
  const hammer = heldHammer();
  hammer.update([hand(430, false)], 1250);
  assert.equal(hammer.state, 'held');
  hammer.update([hand(160, false)], 1400);
  assert.equal(hammer.state, 'held');
  hammer.update(null, 1530);
  assert.equal(hammer.state, 'held');
  hammer.update(null, 2200);
  assert.equal(hammer.state, 'idle');
});

test('일부 손가락만 펴거나 주먹 판정이 남아 있으면 발사하지 않는다', () => {
  const hammer = heldHammer();
  hammer.update([{ ...hand(430, false), released: true, closed: false }], 1450);
  assert.equal(hammer.state, 'held');
  hammer.update([{ ...hand(430), closed: true }], 1500);
  assert.equal(hammer.state, 'held');
  hammer.update([hand(430)], 1600);
  assert.equal(hammer.state, 'thrown');
});

test('카메라 쪽으로 주먹을 내밀어 크기가 커져도 펴기 전에는 발사하지 않는다', () => {
  const hammer = heldHammer();
  const enlarged = hand(240, false);
  enlarged.points = enlarged.points.map(p => ({ x: 250 + (p.x - 250) * 1.4, y: 270 + (p.y - 270) * 1.4 }));
  hammer.update([enlarged], 1250);
  assert.equal(hammer.state, 'held');
  hammer.update([{ ...enlarged, open: true, closed: false }], 1400);
  assert.equal(hammer.state, 'thrown');
});

test('던진 망치는 화면에서 충돌하고 균열·충격파·흔들림을 만든 뒤 사라진다', () => {
  const hammer = heldHammer();
  hammer.update([hand(350)], 1230);
  assert.equal(hammer.state, 'thrown');
  hammer.update(null, 1230 + Mjolnir.IMPACT_DELAY);
  assert.equal(hammer.state, 'impact');
  assert.equal(hammer.impact.rays.length, 12);
  assert.ok(hammer.pose.height > hammer.throwOrigin.height * 2);
  assert.ok(Math.hypot(...Object.values(hammer.shake(hammer.impact.born + 30))) > 0);
  assert.equal(hammer.shake(hammer.impact.born + 300).x, 0);
  const calls = [];
  const ctx = new Proxy({ globalAlpha: 1 }, { get: (target, key) => key in target ? target[key] : (...args) => calls.push([key, ...args]) });
  hammer.draw(ctx, { draw() {} }, hammer.impact.born + 30);
  assert.ok(calls.some(([name]) => name === 'fillRect'));
  assert.ok(calls.some(([name]) => name === 'lineTo'));
  assert.ok(calls.some(([name]) => name === 'arc'));
  hammer.update(null, hammer.impact.born + Mjolnir.IMPACT_DURATION);
  assert.equal(hammer.state, 'idle');
  assert.equal(hammer.impact, null);
});

test('두 사람이라 같은 쪽 손이 둘이어도 망치를 잡은 손에서 다른 사람 손으로 옮겨가지 않는다', () => {
  assert.equal(HandTracker.MAX_HANDS, 4);
  const hammer = new Mjolnir();
  hammer.owner = 'Right';
  hammer.target = Mjolnir.grip(hand(100));
  const mine = { ...hand(100), handedness: 'Right' }, other = { ...hand(400), handedness: 'Right' };
  hammer.update([other, mine], 0);
  assert.ok(Math.abs(hammer.target.x - Mjolnir.grip(mine).x) < 1e-9);
});
