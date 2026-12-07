const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');

function setup() {
  const frames = [];
  const timeouts = [];
  class FakeMediaRecorder {
    static isTypeSupported() { return true; }
    start() { this.state = 'recording'; }
    stop() { this.state = 'inactive'; }
  }
  const context = vm.createContext({
    performance: { now: () => 0 },
    requestAnimationFrame: tick => frames.push(tick),
    setTimeout: callback => timeouts.push(callback),
    clearTimeout() {},
    MediaRecorder: FakeMediaRecorder,
    Blob,
    URL: { createObjectURL: () => 'blob:test', revokeObjectURL() {} },
    document: { createElement: () => ({ getContext: () => ({
      drawImage() {},
      getImageData: () => ({ data: new Uint8ClampedArray(4) }),
    }) }) },
    SMALL_GIF_SIZE: 128,
    resizeFrames: frames => frames,
    encodeSmallGif: async (frames, size, duration, progress) => {
      progress(0);
      progress(50);
      progress(100);
      return new Uint8Array([71, 73, 70]);
    },
    encodeGif: async (frames, size, duration, progress) => {
      progress(0);
      progress(50);
      progress(100);
      return new Uint8Array([71, 73, 70]);
    },
  });
  vm.runInContext(fs.readFileSync('js/core/Recorder.js', 'utf8') + '\nglobalThis.Recorder = Recorder;', context);
  const recorder = new context.Recorder();
  const updates = [];
  recorder.onChange = () => updates.push({ phase: recorder.phase, progress: recorder.progress, elapsed: recorder.elapsed });
  return { recorder, frames, timeouts, updates };
}

test('GIF 촬영 바는 선택한 시간에 100%에 도달하고 변환은 별도로 진행한다', async () => {
  for (const duration of [1, 2, 3, 5]) {
    const { recorder, frames, updates } = setup();
    recorder.duration = duration;
    const recording = recorder.recordGif(recorder.runId, {});
    frames.shift()(duration * 500);
    assert.equal(recorder.progress, 50);
    frames.shift()(duration * 1000);
    await recording;
    const captured = updates.filter(update => update.phase === 'recording');
    assert.equal(captured.at(-1).progress, 100);
    assert.equal(captured.at(-1).elapsed, duration);
    const encoded = updates.filter(update => update.phase === 'encoding');
    assert.equal(encoded[0].progress, 0);
    assert.equal(encoded.at(-1).progress, 100);
    assert.ok(encoded.every((update, i) => i === 0 || update.progress >= encoded[i - 1].progress));
    assert.equal(recorder.phase, 'done');
  }
});

test('영상 촬영 종료 타이머는 화면 갱신이 늦어져도 진행률을 100%로 마친다', async () => {
  const { recorder, frames, timeouts } = setup();
  recorder.purpose = 'capture';
  const canvas = { captureStream: () => ({ getTracks: () => [] }) };
  await recorder.record(recorder.runId, canvas);
  frames.shift()(recorder.duration * 500);
  assert.equal(recorder.progress, 50);
  const native = recorder.native;
  timeouts.shift()();
  assert.equal(native.state, 'inactive');
  assert.equal(recorder.progress, 100);
  assert.equal(recorder.elapsed, recorder.duration);
});
