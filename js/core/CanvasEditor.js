// 편집 테두리는 DOM으로 표시한다. 녹화하는 캔버스에는 그려지지 않는다.
class CanvasEditor {
  constructor(manager, host) {
    this.manager = manager;
    this.selected = null;
    this.drag = null;
    this.host = host;
    this.layer = document.createElement('div');
    this.layer.className = 'canvas-editor';
    this.layer.setAttribute('aria-label', '캔버스 요소 편집');
    this.box = document.createElement('div');
    this.box.className = 'selection-box';
    this.box.hidden = true;
    for (const direction of ['nw', 'ne', 'se', 'sw']) {
      const handle = document.createElement('span');
      handle.className = `resize-handle handle-${direction}`;
      handle.dataset.handle = direction;
      this.box.append(handle);
    }
    const rotate = document.createElement('button');
    rotate.type = 'button';
    rotate.className = 'rotate-handle';
    rotate.dataset.handle = 'rotate';
    rotate.title = '회전 · 드래그하거나 방향키로 5°씩 회전';
    rotate.setAttribute('aria-label', '선택한 요소 방향 회전');
    rotate.addEventListener('keydown', event => {
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key) || this.locked || !this.selected || this.selected.faceAttached) return;
      event.preventDefault();
      const direction = ['ArrowLeft', 'ArrowDown'].includes(event.key) ? -1 : 1;
      this.selected.rotation = (this.selected.rotation || 0) + direction * Math.PI / 36;
      this.constrain(this.selected);
      this.manager.drawComposition();
    });
    this.box.append(rotate);
    this.layer.append(this.box);
    host.append(this.layer);
    this.layer.addEventListener('pointerdown', event => this.start(event));
    this.layer.addEventListener('pointermove', event => this.move(event));
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      this.layer.addEventListener(type, () => { this.drag = null; });
    }
    document.addEventListener('keydown', event => {
      if (/INPUT|TEXTAREA|SELECT/.test(event.target.tagName) || event.target.isContentEditable) return;
      if (event.key === 'Escape') this.select(null);
      if (event.key === 'Delete' || event.key === 'Backspace') {
        if (this.selected && !this.locked) { event.preventDefault(); this.remove(); }
      }
    });
  }

  get locked() { return this.manager.recorder.busy || this.manager.recorder.phase === 'done' || this.manager.mode === 'shoot' || this.manager.motionPreview; }
  get items() { return this.manager.layers.filter(item => item instanceof ImageSticker || item.text.trim()); }

  canReorder(direction) {
    const items = this.items;
    const index = items.indexOf(this.selected);
    return !this.locked && index >= 0 && !!items[index + direction];
  }

  reorder(direction) {
    if (!this.canReorder(direction)) return;
    const items = this.items;
    const neighbor = items[items.indexOf(this.selected) + direction];
    const layers = this.manager.layers;
    const from = layers.indexOf(this.selected), to = layers.indexOf(neighbor);
    [layers[from], layers[to]] = [layers[to], layers[from]];
    this.manager.drawComposition();
    this.manager.onChange();
  }

  select(item) {
    this.selected = item;
    this.update();
    this.manager.onChange();
  }

  remove() {
    if (this.locked || !this.selected) return;
    if (this.selected === this.manager.caption) this.selected.text = '';
    else this.manager.stickers = this.manager.stickers.filter(item => item !== this.selected);
    this.select(null);
  }

  point(event) {
    const rect = this.layer.getBoundingClientRect();
    return { x: (event.clientX - rect.left) * 480 / rect.width, y: (event.clientY - rect.top) * 480 / rect.height };
  }

  start(event) {
    if (this.locked || event.button !== 0 || this.drag) return;
    const point = this.point(event);
    const handle = event.target.dataset.handle;
    let item = this.selected;
    if (!handle) {
      item = [...this.items].reverse().find(candidate => {
        const b = candidate.getBounds(this.manager.p);
        const local = this.localDelta(point.x - b.x, point.y - b.y, candidate.rotation || 0);
        return Math.abs(local.x) <= b.width / 2 && Math.abs(local.y) <= b.height / 2;
      });
    }
    this.select(item || null);
    if (!item || item.faceAttached) return;
    event.preventDefault();
    this.layer.setPointerCapture(event.pointerId);
    const bounds = item.getBounds(this.manager.p);
    const dx = handle?.includes('e') ? 1 : handle?.includes('w') ? -1 : 0;
    const dy = handle?.includes('s') ? 1 : handle?.includes('n') ? -1 : 0;
    const rotation = item.rotation || 0;
    this.drag = { item, pointerId: event.pointerId, point, bounds, handle, dx, dy, scale: item.scale, rotation,
      angle: Math.atan2(point.y - bounds.y, point.x - bounds.x) };
    if (handle === 'rotate') { item.x = bounds.x; item.y = bounds.y; }
  }

  localDelta(x, y, rotation) {
    return { x: x * Math.cos(rotation) + y * Math.sin(rotation), y: -x * Math.sin(rotation) + y * Math.cos(rotation) };
  }

  constrain(item) {
    const b = item.getBounds(this.manager.p);
    const angle = item.rotation || 0;
    const width = Math.abs(b.width * Math.cos(angle)) + Math.abs(b.height * Math.sin(angle));
    const height = Math.abs(b.width * Math.sin(angle)) + Math.abs(b.height * Math.cos(angle));
    const halfWidth = Math.min(240, width / 2), halfHeight = Math.min(240, height / 2);
    item.x = Math.max(halfWidth, Math.min(480 - halfWidth, item.x ?? b.x));
    item.y = Math.max(halfHeight, Math.min(480 - halfHeight, item.y ?? b.y));
  }

  move(event) {
    if (!this.drag || event.pointerId !== this.drag.pointerId) return;
    if (this.locked) { this.drag = null; return; }
    const point = this.point(event);
    const { item, bounds: b, handle, dx, dy, scale, rotation, angle, point: start } = this.drag;
    if (handle === 'rotate') {
      const delta = Math.atan2(point.y - b.y, point.x - b.x) - angle;
      item.rotation = rotation + delta;
    } else if (handle) {
      const vector = this.localDelta(dx * b.width, dy * b.height, -rotation);
      const vx = vector.x;
      const vy = vector.y;
      // 반대쪽 핸들을 고정한 채 비율을 유지하며 확대/축소한다.
      const anchor = { x: b.x - vx / 2, y: b.y - vy / 2 };
      let ratio = 1 + ((point.x - start.x) * vx + (point.y - start.y) * vy) / (vx * vx + vy * vy);
      ratio = Math.max(16 / Math.max(b.width, b.height), Math.min(ratio, 460 / b.width, 460 / b.height));
      item.scale = scale * ratio;
      item.x = anchor.x + vx * ratio / 2;
      item.y = anchor.y + vy * ratio / 2;
    } else {
      item.x = b.x + point.x - start.x;
      item.y = b.y + point.y - start.y;
    }
    this.constrain(item);
    this.manager.drawComposition();
  }

  update() {
    this.layer.hidden = this.locked;
    const visible = this.selected && !this.selected.faceAttached && this.items.includes(this.selected) && this.manager.p;
    this.box.hidden = !visible;
    if (!visible) return;
    const b = this.selected.getBounds(this.manager.p);
    const angle = this.selected.rotation || 0;
    const screenScale = this.layer.getBoundingClientRect().width / 480;
    const reach = b.height / 2 + 26 / screenScale;
    const handleX = b.x + Math.sin(angle) * reach;
    const handleY = b.y - Math.cos(angle) * reach;
    const margin = 12 / screenScale;
    this.box.classList.toggle('rotation-inset', handleX < margin || handleX > 480 - margin || handleY < margin || handleY > 480 - margin);
    Object.assign(this.box.style, {
      left: `${(b.x - b.width / 2) / 480 * 100}%`, top: `${(b.y - b.height / 2) / 480 * 100}%`,
      width: `${b.width / 480 * 100}%`, height: `${b.height / 480 * 100}%`,
      transform: `rotate(${this.selected.rotation || 0}rad)`,
    });
  }
}
