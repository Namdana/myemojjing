// 캔버스를 소리 없는 동영상으로 저장한다. GIF 대신 브라우저 지원에 따라 MP4 / WebM.
class Recorder {
  constructor() {
    this.phase = 'idle';
    this.duration = 2;
    this.count = 3;
    this.progress = 0;
    this.elapsed = 0;
    this.result = null;
    this.blob = null;
    this.resultSize = 0;
    this.extension = 'webm';
    this.purpose = 'export';
    this.runId = 0;
    this.native = null;
    this.stream = null;
    this.timer = null;
    this.stopTimer = null;
    this.onChange = () => {};
    this.onError = () => {};
    this.onCapture = async () => {};
    this.beforeRecord = async () => {};
  }

  get busy() { return ['countdown', 'recording', 'encoding'].includes(this.phase); }
  update(values) { Object.assign(this, values); this.onChange(); }

  start(canvas, purpose = 'export') {
    if (this.phase !== 'idle') return;
    if (!window.MediaRecorder || !canvas.captureStream) {
      this.onError('이 브라우저는 동영상 저장을 지원하지 않아요. 최신 Chrome 또는 Safari에서 열어 주세요.');
      return;
    }
    const id = ++this.runId;
    this.purpose = purpose;
    this.elapsed = 0;
    if (purpose === 'capture') {
      this.update({ phase: 'countdown', count: 3, progress: 0 });
      this.timer = setInterval(() => {
        if (id !== this.runId) { clearInterval(this.timer); return; }
        if (this.count > 1) this.update({ count: this.count - 1 });
        else { clearInterval(this.timer); this.record(id, canvas); }
      }, 1000);
    } else {
      this.update({ phase: 'encoding', progress: 0 });
      this.record(id, canvas);
    }
  }

  async record(id, canvas) {
    try {
      await this.beforeRecord();
      if (id !== this.runId) return;
      const mimeType = ['video/mp4;codecs=avc1.42E01E', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/mp4', 'video/webm']
        .find(type => MediaRecorder.isTypeSupported(type));
      if (!mimeType) throw new Error('지원하는 동영상 저장 형식이 없어요. 최신 브라우저를 사용해 주세요.');
      const stream = canvas.captureStream(30);
      this.stream = stream;
      const native = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 4000000 });
      this.native = native;
      const chunks = [];
      native.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      native.onerror = () => { if (id === this.runId) this.fail('동영상 저장이 중단됐어요. 다시 시도해 주세요.'); };
      native.onstop = async () => {
        stream.getTracks().forEach(track => track.stop());
        if (this.stream === stream) this.stream = null;
        if (this.native === native) this.native = null;
        if (id !== this.runId) return;
        clearTimeout(this.stopTimer);
        try {
          const blob = new Blob(chunks, { type: native.mimeType || mimeType });
          if (!blob.size) throw new Error('영상이 비어 있어요. 다시 촬영해 주세요.');
          if (this.purpose === 'capture') {
            this.update({ phase: 'encoding', progress: 100 });
            await this.onCapture(blob);
            if (id === this.runId) this.update({ phase: 'idle', progress: 0 });
          } else {
            if (this.result) URL.revokeObjectURL(this.result);
            this.update({ phase: 'done', blob, result: URL.createObjectURL(blob), resultSize: blob.size, progress: 100, extension: blob.type.includes('mp4') ? 'mp4' : 'webm' });
          }
        } catch (error) { if (id === this.runId) this.fail(error.message); }
      };
      this.update({ phase: 'recording', progress: 0 });
      native.start(100);
      const start = performance.now();
      const durationMs = this.duration * 1000;
      this.stopTimer = setTimeout(() => { if (native.state === 'recording') native.stop(); }, durationMs);
      const tick = now => {
        if (id !== this.runId || native.state !== 'recording') return;
        this.elapsed = Math.min((now - start) / 1000, this.duration);
        this.update({ progress: Math.min(100, this.elapsed / this.duration * 100) });
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    } catch (error) { if (id === this.runId) this.fail(error.message); }
  }

  fail(message) { this.cancel(); this.onError(message); }
  cancel() {
    if (!this.busy) return;
    this.runId++;
    clearInterval(this.timer);
    clearTimeout(this.stopTimer);
    if (this.native?.state === 'recording') this.native.stop();
    this.stream?.getTracks().forEach(track => track.stop());
    this.stream = null;
    this.native = null;
    this.update({ phase: 'idle', progress: 0, elapsed: 0 });
  }
  reset() {
    this.cancel();
    if (this.result) URL.revokeObjectURL(this.result);
    this.update({ phase: 'idle', result: null, blob: null, resultSize: 0, progress: 0, elapsed: 0 });
  }
}
