// ml5.js FaceMesh predictions use the original video coordinates (no double mirroring).
// 얼굴은 최대 MAX_FACES명까지 찾는다. pose는 가장 왼쪽 사람, poses는 찾은 사람 모두(왼쪽부터).
const MAX_FACES = 4;

class FaceTracker {
  constructor(onChange = () => {}) {
    this.onChange = onChange;
    this.model = null;
    this.loading = null;
    this.status = 'idle';
    this.pose = null;
    this.video = null;
    this.mirror = false;
    this.lastSeen = 0;
    this.inFlight = false;
    this.inference = null;
    this.generation = 0;
    this.error = '';
  }

  setStatus(status) {
    if (this.status === status) return;
    this.status = status;
    this.onChange();
  }

  // 손 추적(HandTracker)은 아래 둘과 문구만 바꿔 쓴다.
  createDetector() {
    return ml5.faceMesh({
      runtime: 'tfjs', maxFaces: MAX_FACES, refineLandmarks: false, flipHorizontal: false,
      detectorModelUrl: 'assets/models/face-detector/model.json',
      landmarkModelUrl: 'assets/models/face-mesh/model.json',
    });
  }
  readPose(faces, video) {
    // 화면 왼쪽부터 정렬해 프레임마다 사람 순서가 크게 뒤바뀌지 않게 한다.
    this.found = faces.slice(0, MAX_FACES)
      .map(face => FaceTracker.poseFromLandmarks(face.keypoints, video.videoWidth, video.videoHeight, this.mirror))
      .filter(Boolean)
      .sort((a, b) => a.x - b.x);
    return this.found[0] || null;
  }
  // 찾은 얼굴 모두. pose를 직접 넣은 경우(테스트 등)에도 그 하나는 돌려준다.
  get poses() {
    if (!this.pose) return [];
    return this.found?.[0] === this.pose ? this.found : [this.pose];
  }
  get label() { return '얼굴'; }
  get loadHint() { return 'GitHub Pages에서 모델 파일이 함께 올라갔는지'; }
  get fallbackNote() { return ' 선글라스는 고정 표시합니다.'; }

  async load() {
    if (window.location?.protocol === 'file:') {
      this.error = `파일로 직접 열어 추적 모델을 읽을 수 없어요. GitHub Pages 주소 또는 개발용 python3 tools/run_local.py로 실행해 주세요.${this.fallbackNote}`;
      this.setStatus('error');
      return null;
    }
    if (this.model) return this.model;
    if (!this.loading) {
      this.setStatus('loading');
      this.loading = (async () => {
        if (!window.ml5) throw new Error(`${this.label} 추적 라이브러리를 불러오지 못했어요. 새로고침해 주세요.`);
        // Accelerated CPU inference without competing with the p5 WebGL renderer.
        let accelerated = ml5.tf.getBackend() === 'wasm';
        if (!accelerated && window.tf?.wasm) {
          try {
            window.tf.wasm.setWasmPaths(new URL('js/lib/tfjs-wasm/', document.baseURI).href);
            window.tf.wasm.setThreadsCount(1); // Works on Pages without isolation headers.
            accelerated = await ml5.tf.setBackend('wasm');
          } catch (error) { console.warn('WASM 초기화 실패, CPU로 처리합니다:', error); }
        }
        if (!accelerated) await ml5.tf.setBackend('cpu');
        await ml5.tf.ready();
        const detector = this.createDetector();
        await detector.ready;
        this.model = detector;
        this.error = '';
        this.setStatus('searching');
        return detector;
      })().catch(error => {
        console.error(`ml5 ${this.label} 추적:`, error);
        this.error = `${this.label} 추적 모델을 읽지 못했어요.${this.fallbackNote} ${this.loadHint} 확인한 뒤 다시 시도해 주세요.`;
        this.setStatus('error');
        return null;
      }).finally(() => { this.loading = null; });
    }
    return this.loading;
  }

  reset(video = null, mirror = false) {
    this.generation++;
    this.video = video;
    this.mirror = mirror;
    this.pose = null;
    this.found = null;
    this.lastSeen = 0;
  }

  tick(camera, active) {
    const video = active && camera.on && !camera.busy ? camera.video : null;
    if (video !== this.video || camera.mirror !== this.mirror) this.reset(video, camera.mirror);
    if (!video) { if (!this.loading) this.setStatus('idle'); return; }
    if (this.error) return;
    if (!this.model) { this.load(); return; }
    const now = performance.now();
    if (this.lastSeen && now - this.lastSeen > (this.inFlight ? 1000 : 300)) this.pose = null;
    if (this.inFlight || document.hidden) return;
    const inferenceStarted = now;
    // FaceMesh's image-size calculator reads width/height, not videoWidth/videoHeight.
    // Hidden Camera.makeVideo() elements otherwise have width=height=0.
    video.width = video.videoWidth;
    video.height = video.videoHeight;
    const generation = this.generation;
    this.inFlight = true;
    this.inference = this.model.detect(video).then(faces => {
      if (generation !== this.generation) return;
      const next = this.readPose(faces, video);
      if (next) {
        this.pose = next;
        this.lastSeen = performance.now();
        this.setStatus('tracking');
      } else {
        this.pose = null;
        this.setStatus('searching');
      }
    }).catch(error => {
      if (generation !== this.generation) return;
      console.error(`${this.label} 추적 중단:`, error);
      this.pose = null;
      this.error = `${this.label} 추적이 중단됐어요. 다시 시도를 눌러 주세요.`;
      this.setStatus('error');
    }).finally(() => { this.lastInferenceMs = performance.now() - inferenceStarted; this.inFlight = false; });
  }

  async prepare(camera) {
    await this.load();
    if (!this.model || !camera.on) return;
    await this.inference;
    this.reset();
    this.tick(camera, true);
    await this.inference;
  }

  retry() {
    this.error = '';
    this.reset();
    this.setStatus('idle');
  }

  static normalize(v) {
    const length = Math.hypot(...v);
    return length > 1e-6 ? v.map(n => n / length) : null;
  }
  static cross(a, b) { return [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]]; }
  static basis(x, down) {
    const right = this.normalize(x);
    if (!right) return null;
    const front = this.normalize(this.cross(right, down));
    if (!front) return null;
    return { right, down: this.cross(front, right), front };
  }
  static poseFromLandmarks(points, videoWidth, videoHeight, mirror, size = 480) {
    if (!points || !videoWidth || !videoHeight) return null;
    const scale = Math.max(size / videoWidth, size / videoHeight);
    const point = i => {
      const p = points[i];
      if (!p || ![p.x, p.y, p.z].every(Number.isFinite)) return null;
      const x = (p.x - videoWidth / 2) * scale + size / 2;
      return [mirror ? size - x : x, (p.y - videoHeight / 2) * scale + size / 2, -p.z * scale];
    };
    const eyeA = [point(33), point(133)], eyeB = [point(263), point(362)];
    const forehead = point(10), chin = point(152), cheekA = point(234), cheekB = point(454);
    if ([...eyeA, ...eyeB, forehead, chin].some(p => !p)) return null;
    const average = pair => pair[0].map((n, i) => (n + pair[1][i]) / 2);
    let left = average(eyeA), right = average(eyeB);
    if (left[0] > right[0]) [left, right] = [right, left];
    const across = right.map((n, i) => n - left[i]);
    const distance = Math.hypot(...across);
    if (distance < 8 || distance > size) return null;
    const axes = this.basis(across, chin.map((n, i) => n - forehead[i]));
    if (!axes || axes.front[2] < .12) return null;
    const center = average([left, right]);
    const along = (p, axis) => p.reduce((sum, n, i) => sum + (n - center[i]) * axis[i], 0);
    // 얼굴 윤곽(두 눈 사이 기준, 얼굴 방향 축으로 잰 픽셀). 가면을 얼굴 전체에 맞출 때 쓴다.
    const sides = cheekA && cheekB ? [along(cheekA, axes.right), along(cheekB, axes.right)] : null;
    const face = sides && {
      top: along(forehead, axes.down), bottom: along(chin, axes.down),
      left: Math.min(...sides), right: Math.max(...sides),
    };
    return { x: (left[0]+right[0])/2, y: (left[1]+right[1])/2, width: distance * 2.3, ...axes, face };
  }
}
