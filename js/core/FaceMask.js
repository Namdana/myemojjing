// 인터랙션을 고르면 얼굴 추적(FaceTracker.pose)을 따라 3D 가면을 씌운다.
// 처음 얼굴을 찾으면 가면이 이마에서 턱까지 당겨 내려오듯 씌워진다.
// 모델 좌표 기준은 tools/convert_face_models.py 참고 (두 눈 사이가 원점, pose.width가 1).
const INTERACTION_MASK_MODEL = { obj: 'assets/spiderman_mask.obj', texture: 'assets/spiderman-mask-texture.jpg', size: 720 };

// 얼굴 윤곽보다 얼마나 넓게 덮을지 (얼굴 높이·너비 대비 비율)
const FACE_COVER_MARGIN = { top: 0.28, bottom: 0.06, side: 0.12 };

class FaceMask {
  constructor(model = INTERACTION_MASK_MODEL, margin = FACE_COVER_MARGIN) {
    this.model = model;
    this.margin = margin;
    this.duration = 650;   // 쓰는 연출 길이(ms)
    this.starts = [];      // 사람(왼쪽부터 순서)마다 얼굴을 처음 찾은 시각. 이때부터 연출을 재생한다.
    this.buffer = null;
  }

  get started() { return this.starts[0] ?? null; }
  set started(time) { this.starts[0] = time; }

  restart() { this.starts = []; }

  // 화면에서 사라진 사람 자리는 비워, 다시 나타나면 가면 쓰는 연출부터 재생한다.
  keep(count) { this.starts.length = Math.min(this.starts.length, count); }

  progress(now, slot = 0) {
    const started = this.starts[slot];
    return started == null ? 0 : Math.min(1, Math.max(0, (now - started) / this.duration));
  }

  // 끝에서 살짝 넘쳤다 돌아오는 ease-out-back. 손으로 당겨 쓰는 느낌을 준다.
  static ease(t) {
    const c = 1.5;
    return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
  }

  // 내려오는 경계선의 위치 (얼굴 방향 축 기준 픽셀, 아래가 +)
  static revealEdge(eased, top, bottom, feather) {
    return top + (bottom - top + feather) * eased;
  }

  // 모델 범위(bounds)를 얼굴 윤곽 + 여백에 맞추는 이동·배율. 이마부터 턱, 양 볼까지 덮는다.
  static fit(face, bounds, margin = FACE_COVER_MARGIN) {
    if (!face || !bounds) return null;
    const height = face.bottom - face.top, width = face.right - face.left;
    if (!(height > 0 && width > 0) || bounds.maxY <= bounds.minY || bounds.maxX <= bounds.minX) return null;
    const top = face.top - height * margin.top, bottom = face.bottom + height * margin.bottom;
    const left = face.left - width * margin.side, right = face.right + width * margin.side;
    const sy = (bottom - top) / (bounds.maxY - bounds.minY);
    const sx = (right - left) / (bounds.maxX - bounds.minX);
    return { sx, sy, sz: (sx + sy) / 2, tx: left - bounds.minX * sx, ty: top - bounds.minY * sy, top, bottom };
  }

  draw(ctx, pose, renderer, now, slot = 0) {
    if (!pose || !renderer?.ready) return;
    if (this.starts[slot] == null) this.starts[slot] = now;
    const bounds = renderer.bounds || { minX: -0.5, maxX: 0.5, minY: -0.7, maxY: 0.9 };
    const fit = FaceMask.fit(pose.face, renderer.bounds, this.margin);
    let image;
    try {
      image = renderer.draw(pose, fit);
    } catch (error) {
      console.warn('가면을 그리지 못했어요:', error);
      renderer.ready = false;
      renderer.failed = true;
      renderer.onChange?.();
      return;
    }
    const size = renderer.size;
    const originX = pose.x - size / 2, originY = pose.y - size / 2;
    const t = this.progress(now, slot);
    if (t >= 1) { ctx.drawImage(image, originX, originY); return; }

    const eased = FaceMask.ease(t);
    const top = fit ? fit.top : bounds.minY * pose.width;
    const bottom = fit ? fit.bottom : bounds.maxY * pose.width;
    const h = bottom - top;
    const feather = 0.15 * h;
    const edge = FaceMask.revealEdge(eased, top, bottom, feather);

    if (!this.buffer || this.buffer.width !== size) {
      this.buffer = document.createElement('canvas');
      this.buffer.width = this.buffer.height = size;
    }
    const b = this.buffer.getContext('2d');
    b.setTransform(1, 0, 0, 1, 0, 0);
    b.globalCompositeOperation = 'source-over';
    b.clearRect(0, 0, size, size);
    b.drawImage(image, 0, 0);
    // 얼굴 방향 기준으로 경계선 위쪽만 남기고, 경계는 부드럽게 흐린다.
    b.globalCompositeOperation = 'destination-in';
    b.setTransform(pose.right[0], pose.right[1], pose.down[0], pose.down[1], size / 2, size / 2);
    const gradient = b.createLinearGradient(0, edge - feather, 0, edge);
    gradient.addColorStop(0, '#000');
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    b.fillStyle = gradient;
    b.fillRect(-size * 2, -size * 2, size * 4, size * 4);
    b.setTransform(1, 0, 0, 1, 0, 0);
    b.globalCompositeOperation = 'source-over';

    // 위에서 끌어내리듯 얼굴 아래 방향으로 미끄러진다.
    const drop = (1 - eased) * 0.25 * h;
    ctx.drawImage(this.buffer, originX - pose.down[0] * drop, originY - pose.down[1] * drop);
  }
}
