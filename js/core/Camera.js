// 카메라와 업로드 영상을 같은 정사각형 소스로 다룬다.
class Camera {
  constructor() {
    this.video = null;
    this.stream = null;
    this.objectUrl = null;
    this.sourceType = null;
    this.facingMode = 'user';
    this.mirror = true;
    this.busy = false;
    this.permissionDenied = false;
    this.onEnded = () => {};
  }

  get on() { return this.video !== null && this.video.readyState >= 2; }

  makeVideo() {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:0;pointer-events:none';
    document.body.append(video);
    return video;
  }

  async start(facing = this.facingMode) {
    if (this.busy) return;
    this.busy = true;
    this.permissionDenied = false;
    this.stop(); // 모바일은 기존 카메라를 해제해야 전/후면 전환이 된다.
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('카메라는 localhost 또는 HTTPS에서 사용할 수 있어요. 영상 업로드도 가능해요.');
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: facing }, width: { ideal: 720 }, height: { ideal: 720 } }, audio: false,
      });
      this.video = this.makeVideo();
      this.video.srcObject = this.stream;
      await this.video.play();
      this.facingMode = facing;
      this.mirror = facing === 'user';
      this.sourceType = 'camera';
      const stream = this.stream;
      stream.getVideoTracks()[0].addEventListener('ended', () => {
        if (this.stream !== stream) return;
        this.stop();
        this.onEnded();
      });
    } catch (error) {
      // 재생 정책으로 play()가 거부된 경우는 카메라 권한 거부와 구분한다.
      this.permissionDenied = !this.stream && ['NotAllowedError', 'PermissionDeniedError'].includes(error.name);
      const playbackBlocked = !!this.stream && error.name === 'NotAllowedError';
      this.stop();
      throw new Error(playbackBlocked ? '카메라 영상 재생이 차단됐어요. 브라우저에서 다시 시도해 주세요.' : this.describeError(error));
    } finally { this.busy = false; }
  }

  async loadFile(file) {
    if (this.busy) throw new Error('영상 연결이 끝난 뒤 다시 시도해 주세요.');
    this.busy = true;
    const url = URL.createObjectURL(file);
    const video = this.makeVideo();
    video.loop = true;
    video.src = url;
    try {
      await video.play();
      if (!video.videoWidth) throw new Error('지원하지 않는 영상이에요. MP4 또는 WebM 파일을 사용해 주세요.');
      this.stop();
      this.video = video;
      this.objectUrl = url;
      this.sourceType = 'file';
      this.mirror = false;
    } catch (error) {
      video.pause();
      video.removeAttribute('src');
      video.load();
      video.remove();
      URL.revokeObjectURL(url);
      throw new Error('영상을 열지 못했어요. MP4 또는 WebM 파일을 사용해 주세요.');
    } finally { this.busy = false; }
  }

  async rewind() {
    if (!this.video || this.sourceType !== 'file') return;
    if (this.video.currentTime > 0.001) {
      await new Promise((resolve, reject) => {
        const cleanup = () => { clearTimeout(timer); this.video?.removeEventListener('seeked', done); };
        const done = () => { cleanup(); resolve(); };
        const timer = setTimeout(() => { cleanup(); reject(new Error('영상의 시작 위치를 찾지 못했어요. 다시 시도해 주세요.')); }, 5000);
        this.video.addEventListener('seeked', done, { once: true });
        this.video.currentTime = 0;
      });
    }
    await this.video.play();
  }

  stop() {
    const stream = this.stream;
    this.stream = null;
    stream?.getTracks().forEach(track => track.stop());
    if (this.video) {
      this.video.pause();
      this.video.srcObject = null;
      this.video.removeAttribute('src');
      this.video.load();
      this.video.remove();
    }
    if (this.objectUrl) URL.revokeObjectURL(this.objectUrl);
    this.objectUrl = null;
    this.video = null;
    this.sourceType = null;
  }

  describeError(error) {
    if (error.name === 'NotAllowedError') return '카메라 권한을 허용해 주세요. 카메라 대신 영상을 업로드해도 돼요.';
    if (error.name === 'NotFoundError') return '카메라를 찾지 못했어요. 영상을 업로드해 주세요.';
    if (error.name === 'NotReadableError') return '카메라를 열지 못했어요. 다른 앱에서 사용 중인지 확인해 주세요.';
    return error.message || '카메라 연결에 실패했어요.';
  }

  draw(g) {
    const video = this.video;
    if (!video || video.readyState < 2 || !video.videoWidth) return;
    const size = g.width;
    const scale = Math.max(size / video.videoWidth, size / video.videoHeight);
    const width = video.videoWidth * scale;
    const height = video.videoHeight * scale;
    const ctx = g.drawingContext;
    ctx.save();
    if (this.mirror) { ctx.translate(size, 0); ctx.scale(-1, 1); }
    ctx.drawImage(video, (size - width) / 2, (size - height) / 2, width, height);
    ctx.restore();
  }
}
