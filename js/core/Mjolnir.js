// 편 손으로 소환 → 주먹으로 잡기 → 손을 펴서 던지기.
class Mjolnir {
  static HOLD = 180;
  static FLIGHT = 850;
  static LOST = 650;
  static THROW_WINDOW = 500;
  static THROW_SPEED = 240; // 캔버스 좌표 기준 px/s
  static IMPACT_DELAY = 340;
  static IMPACT_DURATION = 1000;

  constructor() { this.reset(); }
  reset() {
    this.state = 'idle';
    this.target = null;
    this.pose = null;
    this.since = null;
    this.lastSeen = null;
    this.samples = [];
    this.lastHand = null;
    this.needsClose = false;
    this.owner = null;
    this.impact = null;
  }

  static grip(hand) {
    const points = hand.points;
    // 손목이 아닌, 주먹을 감싸는 첫 관절 사이에 손잡이를 넣는다.
    const palm = [5, 6, 9, 10, 13, 14, 17, 18].map(i => points[i]);
    const x = palm.reduce((sum, p) => sum + p.x, 0) / palm.length;
    const y = palm.reduce((sum, p) => sum + p.y, 0) / palm.length;
    const width = Math.hypot(points[5].x - points[17].x, points[5].y - points[17].y);
    // 손잡이는 손가락이 향하는 쪽이 아니라 검지→새끼 관절을 가로질러야 한다.
    const axes = hand.orientation;
    const orientation = axes ? { right: axes.down.map(n => -n), down: axes.right, front: axes.front } : null;
    return { x, y, height: Math.max(100, Math.min(240, width * 2.1)), orientation,
      handMask: !hand.open ? { points, radius: Math.max(3, Math.min(12, width * .1)) } : null,
      rotation: Math.atan2(points[17].y - points[5].y, points[17].x - points[5].x) - Math.PI / 2 };
  }

  update(hands, now) {
    if (this.state === 'impact') {
      if (hands?.some(hand => hand.closed)) this.needsClose = false;
      if (now - this.impact.born >= Mjolnir.IMPACT_DURATION) this.finishThrow();
      return;
    }
    if (this.state === 'thrown') {
      if (hands?.some(hand => hand.closed)) this.needsClose = false;
      const seconds = (now - this.thrownAt) / 1000;
      const t = Math.min(1, (now - this.thrownAt) / Mjolnir.IMPACT_DELAY);
      this.pose = { ...this.throwOrigin,
        handMask: null,
        x: this.throwOrigin.x + (this.hit.x - this.throwOrigin.x) * t,
        y: this.throwOrigin.y + (this.hit.y - this.throwOrigin.y) * t,
        height: this.throwOrigin.height * (1 + 1.4 * t * t),
        spin: Math.sign(this.velocity.x || 1) * seconds * 12 };
      if (t === 1) {
        this.state = 'impact';
        this.impact = { ...this.hit, born: this.thrownAt + Mjolnir.IMPACT_DELAY,
          rays: Array.from({ length: 12 }, (_, i) => ({ angle: (i + Math.random() * .45) / 12 * Math.PI * 2,
            length: 130 + Math.random() * 190, bend: (Math.random() - .5) * .35 })) };
        if (now - this.impact.born >= Mjolnir.IMPACT_DURATION) this.finishThrow();
      }
      return;
    }
    // 던진 손을 계속 펴고 있어도 자동으로 재소환되지 않게 한다.
    if (this.needsClose) {
      if (hands?.some(hand => hand.closed)) this.needsClose = false;
      return;
    }
    // 검출 순서가 바뀌어도 처음 선택한 손을 유지한다.
    const candidates = (hands || []).map(hand => ({ hand, grip: Mjolnir.grip(hand) }));
    const distance = candidate => Math.hypot(candidate.grip.x - this.target.x, candidate.grip.y - this.target.y);
    // 손이 여러 개(두 사람)면 같은 쪽 손이 둘일 수 있어, 그중 원래 위치에 가까운 손을 고른다.
    const sameSide = this.owner ? candidates.filter(c => c.hand.handedness === this.owner) : [];
    const owned = this.target && sameSide.length > 1
      ? sameSide.sort((a, b) => distance(a) - distance(b))[0]
      : sameSide[0];
    const candidate = owned || (this.target
      ? (candidates.length === 1 ? candidates[0] : candidates.filter(c => distance(c) < 260).sort((a, b) => distance(a) - distance(b))[0])
      : candidates.find(c => c.hand.open));
    if (!candidate) {
      if (this.state === 'idle') this.since = null;
      if (this.lastSeen !== null && now - this.lastSeen > Mjolnir.LOST) this.reset();
      return;
    }
    const { hand, grip } = candidate;
    this.lastSeen = now;
    this.target = grip;
    this.owner = hand.handedness || this.owner;
    if (this.state === 'idle') {
      if (!hand.open) { this.since = null; this.target = null; return; }
      if (this.since === null) this.since = now;
      if (now - this.since < Mjolnir.HOLD) return;
      this.state = 'flying';
      this.born = now;
      this.origin = { x: grip.x < 240 ? 650 : -170, y: -130 };
    }
    if (this.state === 'flying') {
      const t = Math.min(1, (now - this.born) / Mjolnir.FLIGHT);
      const eased = 1 - Math.pow(1 - t, 3);
      this.pose = { ...grip, x: this.origin.x + (grip.x - this.origin.x) * eased,
        handMask: null,
        y: this.origin.y + (grip.y - this.origin.y) * eased,
        height: grip.height * (.45 + .55 * eased), spin: (1 - eased) * Math.PI * 6 };
      if (t === 1) {
        this.pose.handMask = grip.handMask;
        this.state = hand.closed ? 'held' : 'ready';
        this.grabbedAt = now;
        this.samples = [];
      }
    } else {
      this.pose = grip;
      if (this.state === 'ready' && hand.closed) {
        this.state = 'held';
        this.grabbedAt = now;
        this.samples = [];
      }
    }
    if (this.state === 'held') {
      // 추적 결과가 새로 도착했을 때만 기록한다. 같은 결과를 다시 그린 프레임은 제외한다.
      if (hand !== this.lastHand) {
        if (this.samples.length && now - this.samples.at(-1).time > 600) this.samples = [];
        this.samples.push({ x: grip.x, y: grip.y, height: grip.height, time: now });
        this.samples = this.samples.filter(sample => now - sample.time <= Mjolnir.THROW_WINDOW);
        this.lastHand = hand;
      }
      // 쥐었던 손을 완전히 펴는 동작만 발사 조건이다.
      // 속도와 크기 변화는 방향 계산에만 쓰고, 추적 누락이나 흔들림으로 발사하지 않는다.
      if (hand.open && !hand.closed && now - this.grabbedAt >= 80) {
        this.launch(grip, this.throwMotion() || { x: 0, y: -650 }, now);
      }
    }
  }

  throwMotion() {
    const last = this.samples.at(-1);
    if (!last) return null;
    // 직전의 멈춘 프레임 때문에 휘두른 동작이 사라지지 않게 가장 강한 구간을 쓴다.
    for (const first of this.samples) {
      const dt = (last.time - first.time) / 1000;
      if (dt < .04 || dt > .5) continue;
      const dx = last.x - first.x, dy = last.y - first.y, distance = Math.hypot(dx, dy);
      const speed = distance / dt;
      if (distance >= 28 && speed >= Mjolnir.THROW_SPEED) {
        const scale = Math.min(speed, 1800) / distance;
        return { x: dx * scale, y: dy * scale };
      }
      // 카메라를 향해 던져 화면 좌표 이동이 작을 때는 손의 크기 변화도 본다.
      if (last.height > first.height * 1.25) return { x: dx / dt, y: dy / dt };
    }
    return null;
  }

  launch(grip, velocity, now) {
    this.velocity = velocity;
    this.throwOrigin = { ...grip, handMask: null };
    this.pose = this.throwOrigin;
    this.hit = { x: Math.max(90, Math.min(390, grip.x + velocity.x * .16)),
      y: Math.max(90, Math.min(390, grip.y + velocity.y * .16)) };
    this.thrownAt = now;
    this.state = 'thrown';
    this.needsClose = true;
  }

  finishThrow() {
    const needsClose = this.needsClose;
    this.reset();
    this.needsClose = needsClose;
  }

  shake(now) {
    const t = this.impact ? now - this.impact.born : 1000;
    const power = t >= 0 && t < 260 ? 12 * (1 - t / 260) : 0;
    return { x: Math.sin(t * .17) * power, y: Math.cos(t * .23) * power };
  }

  draw(ctx, renderer, now) {
    const impactAge = this.impact ? now - this.impact.born : 0;
    if (this.pose && renderer && (!this.impact || impactAge < 180)) renderer.draw(ctx, this.pose);
    if (!this.impact) return;
    const { x, y, rays } = this.impact;
    const fade = Math.min(1, (Mjolnir.IMPACT_DURATION - impactAge) / 350);
    ctx.save();
    ctx.globalAlpha *= Math.max(0, fade);
    if (impactAge < 90) {
      ctx.fillStyle = `rgba(255,255,255,${.45 * (1 - impactAge / 90)})`;
      ctx.fillRect(0, 0, 480, 480);
    }
    const grow = Math.min(1, impactAge / 110);
    ctx.lineCap = ctx.lineJoin = 'round';
    // 충돌점에서 뻗어 나가는 고정된 균열 모양.
    for (const [color, width] of [['rgba(12,20,28,.65)', 3], ['rgba(230,249,255,.95)', 1.1]]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      for (const ray of rays) {
        ctx.moveTo(x, y);
        for (let step = 1; step <= 4; step++) {
          const angle = ray.angle + (step % 2 ? ray.bend : -ray.bend);
          const radius = ray.length * step / 4 * grow;
          const px = x + Math.cos(angle) * radius, py = y + Math.sin(angle) * radius;
          ctx.lineTo(px, py);
          if (step === 2) {
            ctx.moveTo(px + Math.cos(angle + .65) * 35 * grow, py + Math.sin(angle + .65) * 35 * grow);
            ctx.lineTo(px, py);
          }
        }
      }
      ctx.stroke();
    }
    if (impactAge < 300) {
      ctx.globalAlpha *= 1 - impactAge / 300;
      ctx.strokeStyle = '#e3faff'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(x, y, 15 + impactAge * .38, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  }
}

// 기존 p5 WebGL 렌더러로 원본 모델과 텍스처를 표시한다.
class MjolnirRenderer {
  constructor(p, onChange) { this.p = p; this.onChange = onChange; this.ready = false; this.failed = false; }

  async load() {
    try {
      const p = this.p;
      [this.geometry, this.texture] = await Promise.all([
        new Promise((resolve, reject) => p.loadModel('assets/mjolnir.obj', false, resolve, reject)),
        new Promise((resolve, reject) => p.loadImage('assets/T_mjolnir_hammer_D.png', resolve, reject)),
      ]);
      this.graphics = p.createGraphics(480, 480, p.WEBGL);
      this.graphics.pixelDensity(1);
      this.graphics.noStroke();
      this.graphics.textureMode(p.NORMAL);
      this.overlay = document.createElement('canvas');
      this.overlay.width = this.overlay.height = 480;
      this.overlayContext = this.overlay.getContext('2d');
      if (!this.overlayContext) throw new Error('묠니르 합성 화면을 만들지 못했어요.');
      this.graphics.canvas.addEventListener('webglcontextlost', event => {
        event.preventDefault(); this.ready = false; this.failed = true; this.onChange();
      });
      this.ready = true;
    } catch (error) {
      this.failed = true;
      console.warn('묠니르 입체 모델을 불러오지 못했어요:', error);
    }
    this.onChange();
  }

  draw(ctx, pose) {
    if (!this.ready) return;
    const g = this.graphics;
    g.clear();
    g.resetMatrix();
    g.camera(0, 0, 600, 0, 0, 0, 0, 1, 0);
    g.ortho(-240, 240, -240, 240, .1, 2000);
    g.push();
    g.noLights();
    g.ambientLight(190);
    g.directionalLight(255, 255, 255, -.4, .5, -1);
    if (pose.orientation) {
      const { right: x, down: y, front: z } = pose.orientation;
      g.applyMatrix(x[0], x[1], x[2], 0, y[0], y[1], y[2], 0, z[0], z[1], z[2], 0, 0, 0, 0, 1);
    } else g.rotateZ(pose.rotation);
    if (pose.spin) g.rotateZ(pose.spin);
    g.scale(Math.min(240, pose.height));
    // 검지 쪽으로 망치 머리가 빠져나오도록 손잡이의 쥐는 지점을 맞춘다.
    g.translate(0, -.18, 0);
    g.texture(this.texture);
    g.model(this.geometry);
    g.pop();
    const output = this.overlayContext;
    output.clearRect(0, 0, 480, 480);
    const zoom = Math.max(1, pose.height / 240);
    output.drawImage(g.canvas, pose.x - 240 * zoom, pose.y - 240 * zoom, 480 * zoom, 480 * zoom);
    if (pose.handMask) MjolnirRenderer.maskHand(output, pose.handMask);
    ctx.drawImage(this.overlay, 0, 0, 480, 480);
  }

  static maskHand(ctx, { points, radius }) {
    // 망치 레이어만 지워 아래의 실제 손가락이 손잡이 앞에 보이게 한다.
    const fingers = [3, 4, ...Array.from({ length: 16 }, (_, i) => i + 5)].map(i => points[i]);
    const sorted = fingers.slice().sort((a, b) => a.x - b.x || a.y - b.y);
    const cross = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
    const half = sequence => {
      const hull = [];
      for (const p of sequence) {
        while (hull.length > 1 && cross(hull.at(-2), hull.at(-1), p) <= 0) hull.pop();
        hull.push(p);
      }
      return hull.slice(0, -1);
    };
    const hull = [...half(sorted), ...half(sorted.slice().reverse())];
    if (hull.length < 3) return;
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = ctx.strokeStyle = '#000';
    ctx.lineWidth = radius * 2;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(hull[0].x, hull[0].y);
    for (const p of hull.slice(1)) ctx.lineTo(p.x, p.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}
