// 텍스트 컬러 선택 팝오버 (Figma: ColorPicker / Solid · Gradient).
// 값을 바꿀 때마다 onChange(state)로 알려 캔버스에 바로 반영하고, 닫을 때 onClose(state)를 부른다.
//   state = { mode: 'solid' | 'gradient', colors: [시작, 끝], direction: 'vertical' | 'horizontal' | 'diagonal' }
class ColorPicker {
  constructor(root) {
    this.root = root;
    this.sv = root.querySelector('#cp-sv');
    this.svThumb = root.querySelector('#cp-sv-thumb');
    this.hue = root.querySelector('#cp-hue');
    this.hueThumb = root.querySelector('#cp-hue-thumb');
    this.preview = root.querySelector('#cp-gradient-preview');
    this.state = { mode: 'solid', colors: ['#4e46c5', '#ffffff'], direction: 'vertical' };
    this.active = 0;
    this.hsv = ColorPicker.hexToHsv(this.state.colors[0]);
    this.onChange = () => {};
    this.onClose = () => {};

    for (const button of root.querySelectorAll('.segmented button')) {
      button.onclick = () => { this.state.mode = button.dataset.mode; this.select(0); this.emit(); this.place(this.anchor); };
    }
    for (const button of root.querySelectorAll('.cp-direction-group button')) {
      button.onclick = () => { this.state.direction = button.dataset.direction; this.emit(); };
    }
    for (const stop of root.querySelectorAll('[data-stop]')) {
      stop.addEventListener('pointerdown', () => this.select(Number(stop.dataset.stop)));
    }
    for (const index of [0, 1]) {
      const input = root.querySelector(`#cp-hex-${index}`);
      input.addEventListener('focus', () => this.select(index));
      input.addEventListener('change', () => {
        const hex = ColorPicker.normalizeHex(input.value);
        if (hex) { this.state.colors[index] = hex; this.select(index); this.emit(); } else this.render();
      });
      input.addEventListener('keydown', event => { if (event.key === 'Enter') input.blur(); });
    }
    this.drag(this.sv, (x, y) => { this.hsv.s = x; this.hsv.v = 1 - y; this.commitHsv(); });
    this.drag(this.hue, x => { this.hsv.h = x * 360; this.commitHsv(); });
    this.sv.addEventListener('keydown', event => this.nudge(event, 's', 'v'));
    this.hue.addEventListener('keydown', event => this.nudge(event, 'h'));
    root.querySelector('#cp-close').onclick = () => this.close();
    // 바깥을 누르면 닫는다. pointerdown이 아니라 click(캡처 단계)에서 닫아야
    // 닫히면서 스와치 목록이 다시 그려져도 방금 누른 스와치의 클릭이 사라지지 않는다.
    // 색 영역을 끌다가 팝오버 밖에서 손을 떼는 경우는 닫지 않는다.
    let pressedInside = false;
    document.addEventListener('pointerdown', event => { pressedInside = root.contains(event.target); }, true);
    document.addEventListener('click', event => {
      if (this.isOpen && !pressedInside && !root.contains(event.target) && !event.target.closest('.swatch-custom')) this.close();
    }, true);
    document.addEventListener('keydown', event => { if (event.key === 'Escape' && this.isOpen) this.close(); });
  }

  get isOpen() { return !this.root.hidden; }

  open(state, anchor) {
    this.state = { ...this.state, ...state, colors: [...(state.colors || this.state.colors)] };
    this.anchor = anchor;
    this.root.hidden = false;
    this.select(0);
    this.place(anchor);
  }

  close() {
    if (!this.isOpen) return;
    this.root.hidden = true;
    this.onClose(this.snapshot());
  }

  // 왼쪽 패널 바로 오른쪽, 기준 요소 아래쪽 끝에 맞춘다.
  place(anchor = this.anchor) {
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const panel = anchor.closest('.panel')?.getBoundingClientRect() || rect;
    const box = this.root.getBoundingClientRect();
    const narrow = window.innerWidth < 860;
    let left = narrow ? (window.innerWidth - box.width) / 2 : panel.right + 8;
    let top = narrow ? rect.top - box.height - 8 : rect.bottom - box.height;
    left = Math.max(8, Math.min(left, window.innerWidth - box.width - 8));
    top = Math.max(8, Math.min(top, window.innerHeight - box.height - 8));
    this.root.style.left = `${left}px`;
    this.root.style.top = `${top}px`;
  }

  select(index) {
    this.active = this.state.mode === 'gradient' ? index : 0;
    this.hsv = ColorPicker.hexToHsv(this.state.colors[this.active]);
    this.render();
  }

  commitHsv() {
    this.state.colors[this.active] = ColorPicker.hsvToHex(this.hsv);
    this.emit();
  }

  nudge(event, ...keys) {
    const step = event.shiftKey ? .1 : .02;
    const delta = { ArrowRight: [step, 0], ArrowLeft: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[event.key];
    if (!delta) return;
    event.preventDefault();
    if (keys[0] === 'h') this.hsv.h = (this.hsv.h + delta[0] * 360 + 360) % 360;
    else { this.hsv.s = Math.min(1, Math.max(0, this.hsv.s + delta[0])); this.hsv.v = Math.min(1, Math.max(0, this.hsv.v + delta[1])); }
    this.commitHsv();
  }

  drag(element, update) {
    const move = event => {
      const rect = element.getBoundingClientRect();
      update(Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)), Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)));
    };
    element.addEventListener('pointerdown', event => {
      element.setPointerCapture(event.pointerId);
      move(event);
      const up = () => { element.removeEventListener('pointermove', move); element.removeEventListener('pointerup', up); };
      element.addEventListener('pointermove', move);
      element.addEventListener('pointerup', up);
    });
  }

  snapshot() { return { ...this.state, colors: [...this.state.colors] }; }
  emit() { this.render(); this.onChange(this.snapshot()); }

  render() {
    const { mode, colors, direction } = this.state;
    const { h, s, v } = this.hsv;
    this.root.classList.toggle('gradient', mode === 'gradient');
    for (const button of this.root.querySelectorAll('.segmented button')) {
      const on = button.dataset.mode === mode;
      button.classList.toggle('active', on); button.setAttribute('aria-selected', on);
    }
    for (const button of this.root.querySelectorAll('.cp-direction-group button')) button.classList.toggle('active', button.dataset.direction === direction);
    this.sv.style.setProperty('--hue', h);
    this.svThumb.style.left = `${s * 100}%`;
    this.svThumb.style.top = `${(1 - v) * 100}%`;
    this.hueThumb.style.left = `${h / 360 * 100}%`;
    this.preview.style.background = `linear-gradient(to right, ${colors[0]}, ${colors[1]})`;
    for (const index of [0, 1]) {
      const input = this.root.querySelector(`#cp-hex-${index}`);
      if (document.activeElement !== input) input.value = colors[index].toUpperCase();
      for (const el of this.root.querySelectorAll(`[data-stop="${index}"]`)) {
        el.style.setProperty('--stop-color', colors[index]);
        el.classList.toggle('active', mode === 'gradient' && this.active === index);
        el.querySelector('.cp-chip')?.style.setProperty('--chip', colors[index]);
      }
    }
  }

  static normalizeHex(value) {
    let hex = String(value).trim().replace(/^#/, '');
    if (/^[0-9a-f]{3}$/i.test(hex)) hex = hex.split('').map(c => c + c).join('');
    return /^[0-9a-f]{6}$/i.test(hex) ? `#${hex.toLowerCase()}` : null;
  }

  static hexToHsv(hex) {
    const n = parseInt((ColorPicker.normalizeHex(hex) || '#000000').slice(1), 16);
    const r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
    const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
    let h = 0;
    if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return { h: (h * 60 + 360) % 360, s: max ? d / max : 0, v: max };
  }

  static hsvToHex({ h, s, v }) {
    const f = n => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
    return `#${[f(5), f(3), f(1)].map(x => Math.round(x * 255).toString(16).padStart(2, '0')).join('')}`;
  }
}
