// ml5 tracks the face; p5 renders the original mesh. No Three.js dependency.
class FaceGlassesSticker extends ImageSticker {
  constructor(image, manager) {
    super(image);
    this.manager = manager;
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
    const renderer = this.manager.glassesRenderer;
    const ctx = p.drawingContext;
    if (renderer?.ready) {
      try {
        const canvas = renderer.draw(pose);
        ctx.drawImage(canvas, pose.x - 240, pose.y - 240, 480, 480);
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
  constructor(p, onChange) {
    this.p = p;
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
        new Promise((resolve,reject)=>p.loadModel('assets/low_poly_orange_sunglasses.obj', false, resolve, reject)),
        new Promise((resolve,reject)=>p.loadImage('assets/sunglasses-texture.png', resolve, reject)),
      ]);
      this.output = document.createElement('canvas');
      this.output.width = this.output.height = 480;
      this.outputContext = this.output.getContext('2d');
      this.graphics = p.createGraphics(480, 480, p.WEBGL);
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
    g.camera(0, 0, 600, 0, 0, 0, 0, 1, 0);
    g.ortho(-240, 240, -240, 240, .1, 2000);
    g.push();
    const { right: x, down: y, front: z } = pose;
    g.applyMatrix(x[0],x[1],x[2],0, y[0],y[1],y[2],0, z[0],z[1],z[2],0, 0,0,0,1);
    g.scale(pose.width);
    g.texture(this.texture);
    g.model(this.geometry);
    g.pop();
    this.outputContext.clearRect(0, 0, 480, 480);
    this.outputContext.drawImage(g.canvas, 0, 0);
    this.lastPose = pose;
    return this.output;
  }
}
