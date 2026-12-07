// 스파이더맨 포즈를 하면 손목에서 거미줄을 쏘고, 닿은 한 점에서 거미줄이 퍼진다.
class WebShooter {
  static HOLD = 120;     // 포즈를 이만큼(ms) 유지해야 쏜다
  static RELEASE = 300;  // 포즈가 이만큼 끊기면 푼 것으로 본다 (잠깐 놓친 건 무시)
  static SHOOT = 160;    // 줄이 날아가는 시간
  static GROW = 700;     // 거미줄이 다 퍼지는 시간
  static FADE = 800;     // 포즈를 푼 뒤 사라지는 시간

  constructor() { this.webs = []; }
  reset() { this.webs = []; }

  // hands: HandTracker.pose
  update(hands, now) {
    const open = this.webs.filter(web => !web.released);
    for (const hand of hands || []) {
      if (!hand.spider) continue;
      const wrist = hand.points[0];
      const distance = web => Math.hypot(web.wrist.x - wrist.x, web.wrist.y - wrist.y);
      // 검출 결과의 양손 순서는 프레임마다 달라질 수 있다.
      // 가장 가까운 손목에 연결해야 기존 고정점이 다른 손으로 옮겨 붙지 않는다.
      const near = open.filter(web => web.seen !== now && distance(web) < 160)
        .sort((a, b) => distance(a) - distance(b));
      let web = near[0];
      if (!web) { web = { since: now, born: 0, released: 0 }; this.webs.push(web); }
      web.wrist = wrist;
      web.seen = now;
      if (!web.born && now - web.since >= WebShooter.HOLD) {
        web.born = now;
        web.hit = WebShooter.aim(hand);
        web.shape = WebShooter.makeShape();
      }
    }
    for (const web of this.webs) if (!web.released && now - web.seen > WebShooter.RELEASE) web.released = now;
    this.webs = this.webs.filter(web => !web.released || (web.born && now - web.released < WebShooter.FADE));
  }

  // 손목에서 검지·새끼 사이로 뻗은 방향의 화면 안쪽 한 점
  static aim({ points, fingers }, size = 480) {
    const wrist = points[0];
    const dx = (fingers.index.x + fingers.pinky.x) / 2 - wrist.x, dy = (fingers.index.y + fingers.pinky.y) / 2 - wrist.y;
    const length = Math.hypot(dx, dy) || 1;
    const reach = Math.max(length * 1.6, 230);
    const clamp = n => Math.max(70, Math.min(size - 70, n));
    return { x: clamp(wrist.x + dx / length * reach), y: clamp(wrist.y + dy / length * reach) };
  }

  // 쏠 때마다 조금씩 다른 거미줄 모양
  static makeShape() {
    const count = 13, turn = Math.random() * Math.PI * 2;
    return Array.from({ length: count }, (_, i) => ({
      angle: turn + (i + (Math.random() - .5) * .5) / count * Math.PI * 2,
      length: 150 + Math.random() * 70,
    }));
  }

  draw(ctx, now) {
    for (const web of this.webs) {
      if (!web.born) continue;
      const age = now - web.born;
      const ease = n => 1 - Math.pow(1 - Math.max(0, Math.min(1, n)), 3);
      const shoot = ease(age / WebShooter.SHOOT), grow = ease((age - WebShooter.SHOOT) / WebShooter.GROW);
      const path = new Path2D();
      this.addStrand(path, web, shoot);
      if (grow > 0) this.addWeb(path, web, grow);
      ctx.save();
      ctx.globalAlpha *= web.released ? Math.max(0, 1 - (now - web.released) / WebShooter.FADE) : 1;
      ctx.lineCap = ctx.lineJoin = 'round';
      // 밝은 배경에서도 보이게 어두운 테두리를 먼저 깐다.
      ctx.strokeStyle = 'rgba(20,22,30,.45)'; ctx.lineWidth = 4; ctx.stroke(path);
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.8; ctx.stroke(path);
      ctx.restore();
    }
  }

  // 손목 → 닿는 점: 두 가닥을 꼰 줄
  addStrand(path, { wrist, hit }, amount) {
    const dx = hit.x - wrist.x, dy = hit.y - wrist.y, length = Math.hypot(dx, dy) || 1;
    for (const side of [-1, 1]) {
      for (let i = 0; i <= 32; i++) {
        const t = i / 32 * amount, wave = side * Math.sin(t * length / 9) * 2.5;
        const x = wrist.x + dx * t - dy / length * wave, y = wrist.y + dy * t + dx / length * wave;
        if (i) path.lineTo(x, y); else path.moveTo(x, y);
      }
    }
  }

  // 닿은 점에서 퍼지는 거미줄: 바깥으로 뻗는 줄 + 안쪽으로 처진 고리
  addWeb(path, { hit, shape }, grow) {
    const at = (spoke, ratio) => ({ x: hit.x + Math.cos(spoke.angle) * spoke.length * ratio, y: hit.y + Math.sin(spoke.angle) * spoke.length * ratio });
    for (const spoke of shape) {
      const end = at(spoke, grow);
      path.moveTo(hit.x, hit.y);
      path.lineTo(end.x, end.y);
    }
    const rings = 7;
    for (let ring = 1; ring <= rings; ring++) {
      const ratio = Math.pow(ring / (rings + .5), 1.25);
      if (ratio > grow) break;
      shape.forEach((spoke, i) => {
        const a = at(spoke, ratio), b = at(shape[(i + 1) % shape.length], ratio);
        path.moveTo(a.x, a.y);
        path.quadraticCurveTo(((a.x + b.x) / 2 - hit.x) * .8 + hit.x, ((a.y + b.y) / 2 - hit.y) * .8 + hit.y, b.x, b.y);
      });
    }
  }
}
