// ml5.js HandPose로 손가락 위치를 찾는다. 준비·재시도·카메라 전환 처리는 FaceTracker와 같다.
//
// pose: 손마다 하나씩 [{ points, fingers, spider }], 손이 안 보이면 null. 좌표는 캔버스(480×480) 기준.
//   points  — 손 관절 21개 [{ x, y }]. 0번이 손목
//   fingers — 손가락 끝 { thumb, index, middle, ring, pinky }
//   spider  — 스파이더맨 포즈(검지·새끼만 펴고 중지·약지는 접기)인지
class HandTracker extends FaceTracker {
  static MAX_HANDS = 4; // 두 사람의 양손까지

  createDetector() {
    // 모델 파일은 ml5가 인터넷에서 받아온다. (카메라 영상은 밖으로 나가지 않는다)
    return ml5.handPose({
      runtime: 'tfjs', modelType: 'lite', maxHands: HandTracker.MAX_HANDS, flipHorizontal: false,
    });
  }
  readPose(hands, video) {
    const found = hands.map(hand => {
      const result = HandTracker.handFromLandmarks(hand.keypoints, video.videoWidth, video.videoHeight, this.mirror);
      const points = hand.keypoints3D?.length === 21 ? hand.keypoints3D : hand.keypoints;
      return result && { ...result, orientation: HandTracker.orientation(points, this.mirror),
        handedness: hand.handedness,
        spider: HandTracker.isSpiderPose(points), open: HandTracker.isOpenPalm(points), closed: HandTracker.isFist(points),
        released: [5, 9, 13, 17].filter(base => HandTracker.fingerStraightness(points, base) > .6).length >= 3 };
    }).filter(Boolean);
    return found.length ? found : null;
  }
  get label() { return '손'; }
  get loadHint() { return '인터넷 연결을'; }
  get fallbackNote() { return ''; }

  // 손목과 손바닥 관절로 3D 회전축을 만든다. 접히는 손끝은 사용하지 않는다.
  static orientation(points, mirror = false) {
    if (points?.length !== 21) return null;
    const point = i => {
      const p = points[i];
      if (!Number.isFinite(p?.x) || !Number.isFinite(p?.y)) return null;
      return [p.x * (mirror ? -1 : 1), p.y, -(Number.isFinite(p.z) ? p.z : 0)];
    };
    const wrist = point(0), middle = point(9), index = point(5), pinky = point(17);
    if ([wrist, middle, index, pinky].some(p => !p)) return null;
    return FaceTracker.basis(pinky.map((n, i) => n - index[i]), wrist.map((n, i) => n - middle[i]));
  }

  // Camera.draw와 똑같이 가운데를 정사각형으로 자르고 좌우를 뒤집는다.
  static handFromLandmarks(keypoints, videoWidth, videoHeight, mirror, size = 480) {
    if (keypoints?.length !== 21 || !videoWidth || !videoHeight) return null;
    if (!keypoints.every(p => Number.isFinite(p.x) && Number.isFinite(p.y))) return null;
    const scale = Math.max(size / videoWidth, size / videoHeight);
    const points = keypoints.map(p => {
      const x = (p.x - videoWidth / 2) * scale + size / 2;
      return { x: mirror ? size - x : x, y: (p.y - videoHeight / 2) * scale + size / 2 };
    });
    const fingers = { thumb: points[4], index: points[8], middle: points[12], ring: points[16], pinky: points[20] };
    return { points, fingers };
  }

  // 엄지는 펴도 접어도 된다. 손가락이 카메라를 향해도 알아보도록 3D 관절이 있으면 그걸 쓴다.
  static isSpiderPose(points) {
    if (points?.length !== 21) return false;
    const straight = base => this.fingerStraightness(points, base);
    return straight(5) > .6 && straight(17) > .6 && straight(9) < .4 && straight(13) < .4;
  }

  static isOpenPalm(points) {
    return points?.length === 21 && [5, 9, 13, 17].every(base => this.fingerStraightness(points, base) > .65);
  }

  static isFist(points) {
    return points?.length === 21 && [5, 9, 13, 17].filter(base => this.fingerStraightness(points, base) < .55).length >= 3;
  }

  // 손가락이 펴진 정도: 첫 마디와 끝 마디 방향이 같으면 1, 접히면 0 이하.
  static fingerStraightness(points, base) {
    const diff = (a, b) => ['x', 'y', 'z'].map(k => (points[b][k] || 0) - (points[a][k] || 0));
    const first = diff(base, base + 1), last = diff(base + 1, base + 3);
    const length = Math.hypot(...first) * Math.hypot(...last);
    return length ? first.reduce((sum, n, i) => sum + n * last[i], 0) / length : 0;
  }

  // 확인용: 손가락 뼈대와 끝점을 그린다.
  draw(ctx) {
    if (!this.pose) return;
    ctx.save();
    ctx.lineWidth = 1;
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.strokeStyle = ctx.fillStyle = '#e1fc62';
    for (const { points, fingers } of this.pose) {
      for (let base = 1; base < 21; base += 4) {
        ctx.beginPath();
        for (const p of [points[0], ...points.slice(base, base + 4)]) ctx.lineTo(p.x, p.y);
        ctx.stroke();
      }
      for (const tip of Object.values(fingers)) {
        ctx.beginPath();
        ctx.arc(tip.x, tip.y, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }
}
