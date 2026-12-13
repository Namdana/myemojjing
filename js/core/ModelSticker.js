// ml5 tracks the face; p5 renders the original mesh. No Three.js dependency.
// 얼굴 추적 3D 모델. 좌표는 tools/convert_face_models.py 기준(두 눈 사이가 원점, pose.width가 1).
const DEFAULT_FACE_MODEL = { obj: 'assets/low_poly_orange_sunglasses.obj', texture: 'assets/sunglasses-texture.png' };

class FaceGlassesSticker extends ImageSticker {
  constructor(image, manager, model = DEFAULT_FACE_MODEL) {
    super(image);
    this.manager = manager;
    this.model = model;
    this.isFaceGlasses = true;
    this.scale = 1.65;
    this.y = 190;
  }
  get faceAttached() { return this.manager.followFace; }
  getBounds() {
    const pose = this.faceAttached && this.manager.faceTracker.pose;
    return pose ? { x: pose.x, y: pose.y, width: pose.width, height: pose.width * this.height / this.width } : super.getBounds();
  }
  draw(p) {
    if (!this.faceAttached) { super.draw(p); return; }
    const pose = this.manager.faceTracker.pose;
    if (!pose) {
      if (this.manager.faceTracker.status !== 'searching') super.draw(p);
      return;
    }
    const renderer = this.manager.glassesRenderers?.get(this.model.obj);
    const ctx = p.drawingContext;
    if (renderer?.ready) {
      try {
        const canvas = renderer.draw(pose);
        const size = renderer.size;
        ctx.drawImage(canvas, pose.x - size / 2, pose.y - size / 2, size, size);
        return;
      } catch (error) {
        console.warn('입체 표시 실패, 이미지로 표시합니다:', error);
        renderer.ready = false;
        renderer.failed = true;
        renderer.onChange();
      }
    }
    {
      // Keep following the eyes even on devices without a WebGL renderer.
      ctx.save();
      ctx.translate(pose.x, pose.y);
      ctx.transform(pose.right[0], pose.right[1], pose.down[0], pose.down[1], 0, 0);
      const height = pose.width * this.height / this.width;
      ctx.drawImage(this.image, -pose.width / 2, -height / 2, pose.width, height);
      ctx.restore();
    }
  }
}

class GlassesRenderer {
  constructor(p, onChange, model = DEFAULT_FACE_MODEL) {
    this.p = p;
    this.model = model;
    // 마스크처럼 얼굴보다 큰 모델은 더 넓은 캔버스에 그린다.
    this.size = model.size || 480;
    this.ready = false;
    this.failed = false;
    this.onChange = onChange;
  }
  async load() {
    if (window.location?.protocol === 'file:') {
      this.failed = true;
      this.onChange();
      return;
    }
    try {
      const p = this.p;
      [this.geometry, this.texture] = await Promise.all([
        new Promise((resolve,reject)=>p.loadModel(this.model.obj, false, resolve, reject)),
        new Promise((resolve,reject)=>p.loadImage(this.model.texture, resolve, reject)),
      ]);
      this.output = document.createElement('canvas');
      this.output.width = this.output.height = this.size;
      this.outputContext = this.output.getContext('2d');
      this.graphics = p.createGraphics(this.size, this.size, p.WEBGL);
      this.graphics.canvas.addEventListener('webglcontextlost', event => {
        event.preventDefault();
        this.ready = false;
        this.failed = true;
        this.onChange();
      });
      this.graphics.pixelDensity(1);
      this.graphics.noStroke();
      this.graphics.textureMode(p.NORMAL);
      this.ready = true;
    } catch (error) {
      console.warn('입체 렌더링을 사용할 수 없어 이미지로 눈 위치를 따라갑니다:', error);
      this.failed = true;
    }
    this.onChange();
  }
  draw(pose) {
    if (this.lastPose === pose) return this.output;
    const g = this.graphics;
    g.clear();
    g.resetMatrix();
    const half = this.size / 2;
    g.camera(0, 0, 600, 0, 0, 0, 0, 1, 0);
    g.ortho(-half, half, -half, half, .1, 2000);
    g.push();
    const { right: x, down: y, front: z } = pose;
    g.applyMatrix(x[0],x[1],x[2],0, y[0],y[1],y[2],0, z[0],z[1],z[2],0, 0,0,0,1);
    g.scale(pose.width);
    g.texture(this.texture);
    g.model(this.geometry);
    g.pop();
    this.outputContext.clearRect(0, 0, this.size, this.size);
    this.outputContext.drawImage(g.canvas, 0, 0);
    this.lastPose = pose;
    return this.output;
  }
}
