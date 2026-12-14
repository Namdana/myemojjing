// p5 캔버스 하나와 그 위에 올라가는 것들을 전부 들고 있는 관리자 (싱글톤).
//
// 부품(camera, effect, caption …)은 서로를 모른다.
//   - 그릴 곳(p5)은 draw()의 인자로 받는다.
//   - 부품 사이의 조율(카메라가 끊기면 녹화 취소 등)은 전부 이 클래스에서 한다.
//
// 쓰는 법:
//   const emoji = EmojiManager.getInstance();
//   emoji.caption.text = '안녕';   ← 값만 바꾸면 다음 프레임에 반영
//   emoji.capture();
//
// 캔버스에 새 요소를 추가하려면:
//   draw(p)가 있는 클래스를 만들고, 아래 constructor에 한 줄 + draw()에 한 줄.
class EmojiManager {
  static instance = null;

  static getInstance() {
    if (!EmojiManager.instance) EmojiManager.instance = new EmojiManager();
    return EmojiManager.instance;
  }

  constructor() {
    this.size = 480;
    this.p = null;        // p5 인스턴스. 미리보기이자 GIF로 저장하는 캔버스
    this.source = null;   // 효과를 입히기 전 원본(카메라 영상)이 그려지는 p5.Graphics
    this.preview = null;  // 효과 처리한 배경. 드래그할 때는 이 배경을 재사용한다.

    // 캔버스에 올라가는 것들
    this.camera = new Camera();
    this.effect = new Effect();
    this.caption = new Caption();
    this.stickers = [];
    this.layerOrder = [this.caption];
    this.editor = null;
    this.followFace = true;
    this.faceTracker = new FaceTracker(() => this.onChange());
    this.template = 'none';
    this.handTracker = new HandTracker(() => this.onChange());
    this.webShooter = new WebShooter();
    this.mjolnir = new Mjolnir();
    this.mjolnirRenderer = null;
    this.mask = new FaceMask();   // 인터랙션에서 쓰는 가면 (스파이더맨)
    this.glassesRenderers = new Map(); // 모델 OBJ 경로 → GlassesRenderer
    this.mode = 'edit';
    this.animation = 'none';
    this.fade = 'both';
    this.motionPreview = false;
    this.previewStarted = 0;

    this.recorder = new Recorder();

    this.error = '';            // 화면에 보여줄 오류 문구
    this.onChange = () => {};   // 화면(UI)을 다시 그려야 할 때 호출. main.js에서 연결한다.

    this.recorder.onChange = () => this.onChange();
    this.recorder.onError = message => this.setError(message);
    this.recorder.beforeRecord = async () => {
      await this.camera.rewind();
      if (this.faceTracking) await this.faceTracker.prepare(this.camera);
      if (this.handInteractionActive) await this.handTracker.prepare(this.camera);
      if (this.template === 'mjolnir') await this.mjolnirRenderer?.loading;
      if (this.maskActive) { await this.maskRenderer?.loading; this.mask.restart(); } // GIF에 가면 쓰는 장면부터 담는다.
      this.draw(this.p);
    };
    this.recorder.renderFrame = () => this.draw(this.p);
    this.recorder.onCapture = async blob => {
      await this.camera.loadFile(blob);
      this.mode = 'edit';
    };
    this.camera.onEnded = () => {
      this.recorder.cancel();
      this.setError('카메라 연결이 끊겼어요. 다시 연결해 주세요.');
    };
  }

  // host 안에 p5 캔버스를 만든다. (인스턴스 모드: 전역 함수 대신 p.xxx 로 쓴다)
  mount(host) {
    new p5(p => {
      p.setup = () => {
        p.createCanvas(this.size, this.size);
        p.pixelDensity(this.previewDensity);
        p.frameRate(30);
        this.source = p.createGraphics(this.size, this.size);
        this.source.pixelDensity(1);
        this.preview = p.createGraphics(this.size, this.size);
        this.preview.pixelDensity(1);
        this.p = p;
        this.editor = new CanvasEditor(this, host);
        this.onChange();
      };
      p.draw = () => this.draw(p);
    }, host);
  }

  // 문구와 스티커가 그려지는 순서를 유지하고 추가/삭제를 반영한다.
  // 지금 캔버스에 있는 얼굴 추적 스티커의 3D 렌더러
  get glassesRenderer() {
    const sticker = this.stickers.find(item => item.isFaceGlasses);
    return sticker ? this.glassesRenderers.get(sticker.model.obj) : null;
  }

  // 같은 OBJ는 렌더러 하나를 같이 쓴다.
  ensureFaceRenderer(p, model) {
    if (this.glassesRenderers.has(model.obj) || typeof GlassesRenderer === 'undefined') return;
    const renderer = new GlassesRenderer(p, () => this.onChange(), model);
    this.glassesRenderers.set(model.obj, renderer);
    renderer.loading = renderer.load();
  }

  get maskRenderer() { return this.glassesRenderers.get(this.mask.model.obj) || null; }

  get layers() {
    const current = [this.caption, ...this.stickers];
    this.layerOrder = this.layerOrder.filter(item => current.includes(item));
    for (const item of current) {
      if (!this.layerOrder.includes(item)) this.layerOrder.push(item);
    }
    return this.layerOrder;
  }

  // 매 프레임: 원본(source)을 그리고 → 효과를 입혀 캔버스에 옮기고 → 문구를 얹는다.
  draw(p) {
    if (!p || !this.source || !this.preview) return;
    const tracking = this.faceTracking;
    this.faceTracker.tick(this.camera, tracking);
    this.handTracker.tick(this.camera, this.handInteractionActive);
    if (this.template === 'mjolnir' && this.handInteractionActive && !this.mjolnirRenderer) {
      this.mjolnirRenderer = new MjolnirRenderer(p, () => this.onChange());
      this.mjolnirRenderer.loading = this.mjolnirRenderer.load();
    }
    const faceSticker = tracking && this.camera.on && this.stickers.find(item => item.isFaceGlasses);
    if (faceSticker) this.ensureFaceRenderer(p, faceSticker.model);
    if (this.maskActive) this.ensureFaceRenderer(p, this.mask.model);
    this.source.background('#191b18');
    if (this.camera.on) this.camera.draw(this.source);

    this.effect.draw(this.preview, this.source);
    this.drawComposition();
  }

  // 포인터 이동 시에도 즉시 호출해서 글자/이미지와 선택 테두리를 같은 화면에 반영한다.
  // 배경 효과는 재계산하지 않아 드래그 응답 속도를 유지한다.
  get previewDensity() {
    // 브라우저 확대와 실제 표시 크기까지 반영해 글자를 다시 그린다.
    const displaySize = this.p?.canvas.clientWidth || this.size;
    return Math.max(1, Math.min(2, Math.ceil(displaySize * (window.devicePixelRatio || 1) / this.size)));
  }

  drawComposition() {
    const p = this.p;
    if (!p || !this.preview) return;
    // 편집 화면의 글자는 화면 배율에 맞춰 선명하게, 녹화는 480×480으로 그린다.
    const exporting = this.recorder.busy && this.recorder.purpose === 'export';
    const density = exporting ? 1 : this.previewDensity;
    if (p.pixelDensity() !== density) p.pixelDensity(density);
    const composition = p.drawingContext;
    composition.save();
    if (this.template === 'mjolnir') {
      const shake = this.mjolnir.shake(performance.now());
      composition.fillStyle = '#191b18';
      composition.fillRect(0, 0, this.size, this.size);
      composition.translate(shake.x, shake.y);
    }
    p.image(this.preview, 0, 0);
    // 움직임·페이드는 실제 녹화 중에만 적용한다. 카운트다운(3·2·1) 동안엔 경과 시간이 0이라
    // 페이드 인 투명도가 0이 되어 글자·스티커가 사라지므로 제외한다.
    const animating = this.motionPreview || (this.recorder.phase === 'recording' && this.recorder.purpose === 'export');
    const time = this.motionPreview ? ((performance.now() - this.previewStarted) / 1000) % this.recorder.duration : this.recorder.elapsed;
    for (const item of this.layers) {
      const ctx = p.drawingContext;
      ctx.save();
      const center = item.getBounds(p);
      ctx.translate(center.x, center.y);
      ctx.rotate(item.faceAttached ? 0 : item.rotation || 0);
      ctx.translate(-center.x, -center.y);
      if (animating && !item.faceAttached) {
        const b = item.getBounds(p);
        const progress = Math.min(1, time / this.recorder.duration);
        const edge = Math.min(0.25, this.recorder.duration / 4);
        const fadeIn = ['in', 'both'].includes(this.fade) ? Math.min(1, time / edge) : 1;
        const fadeOut = ['out', 'both'].includes(this.fade) ? Math.min(1, (this.recorder.duration - time) / edge) : 1;
        ctx.globalAlpha = Math.max(0, Math.min(fadeIn, fadeOut));
        ctx.translate(b.x, b.y);
        if (this.animation === 'pop') {
          const t = Math.min(1, time / 0.4);
          const scale = 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2);
          ctx.scale(Math.max(.01, scale), Math.max(.01, scale));
        }
        if (this.animation === 'float') ctx.translate(0, Math.sin(progress * Math.PI * 4) * 12);
        if (this.animation === 'shake') ctx.rotate(Math.sin(progress * Math.PI * 12) * .08);
        if (this.animation === 'spin') ctx.rotate(progress * Math.PI * 2);
        ctx.translate(-b.x, -b.y);
      }
      item.draw(p);
      ctx.restore();
    }
    if (this.maskActive) {
      const poses = this.faceTracker.poses, now = performance.now();
      poses.forEach((pose, slot) => this.mask.draw(p.drawingContext, pose, this.maskRenderer, now, slot));
      this.mask.keep(poses.length);
    }
    if (this.handInteractionActive) {
      const now = performance.now();
      if (this.template === 'spider-man') {
        this.webShooter.update(this.handTracker.pose, now);
        this.webShooter.draw(p.drawingContext, now);
      } else if (this.template === 'mjolnir') {
        const previous = this.mjolnir.state;
        this.mjolnir.update(this.handTracker.pose, now);
        if (previous !== this.mjolnir.state) this.onChange();
        this.mjolnir.draw(p.drawingContext, this.mjolnirRenderer, now);
      }
      if (!exporting) this.handTracker.draw(p.drawingContext); // 뼈대는 GIF에 넣지 않는다.
    }
    this.editor?.update();
    composition.restore();
  }

  // ── 부품 사이 조율 ─────────────────────────────────────────

  get trackHands() { return ['spider-man', 'mjolnir'].includes(this.template); }
  get handInteractionActive() { return this.trackHands && this.camera.on && this.camera.sourceType === 'camera'; }
  // 스파이더맨 인터랙션은 손(거미줄)과 함께 얼굴(가면)도 추적한다.
  get maskActive() { return this.template === 'spider-man' && this.camera.on && this.camera.sourceType === 'camera'; }
  get faceTracking() { return (this.followFace && this.stickers.some(item => item.isFaceGlasses)) || this.maskActive; }

  setTemplate(template) {
    if (!['none', 'spider-man', 'mjolnir'].includes(template) || template === this.template) return;
    this.template = template;
    this.handTracker.retry();
    this.webShooter.reset();
    this.mjolnir.reset();
    this.mask.restart();
    this.onChange();
  }

  async startCamera(facing = this.camera.facingMode) {
    this.setError('');
    const connecting = this.camera.start(facing);
    this.onChange();   // "연결 중…" 표시
    try {
      await connecting;
    } catch (error) {
      this.error = error.message;
    }
    this.onChange();
  }

  stopCamera() {
    this.recorder.cancel();
    this.camera.stop();
    this.onChange();
  }

  // countdown이 true면 3초 센 뒤 녹화한다.
  capture(countdown = false) {
    if (!this.camera.on) return;   // 찍을 대상이 없음
    this.error = '';
    this.motionPreview = false;
    // 촬영 화면에는 꾸밈을 보여주되 원본만 녹화해, 촬영 후에도 요소를 따로 편집한다.
    const shooting = this.mode === 'shoot';
    this.recorder.start(shooting ? this.source.canvas : this.p.canvas, shooting ? 'capture' : 'export', countdown || shooting);
  }

  setError(message) {
    this.error = message;
    this.onChange();
  }
}
