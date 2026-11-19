// 문구와 문자 이모지 모두 같은 선택/크기 조절 방식을 쓴다.
class Caption {
  constructor(text = '아이찡입니다~', isEmoji = false) {
    this.text = text;
    this.isEmoji = isEmoji;
    this.color = '#d9ff57';
    this.fontFamily = 'Arial, sans-serif';
    this.gradient = false;
    this.gradientEnd = '#ff9ac6';
    this.gradientDirection = 'vertical';
    this.fontSize = isEmoji ? 72 : 43;
    this.scale = 1;
    this.rotation = 0;
    this.position = 'bottom';
    this.x = null;
    this.y = null;
  }

  layout(p) {
    const lines = this.text.split('\n').slice(0, 2);
    const ctx = p.drawingContext;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `bold ${this.fontSize}px ${this.fontFamily}`;
    const width = Math.max(1, ...lines.map(line => ctx.measureText(line).width));
    const size = this.fontSize * Math.min(1, (p.width - 40) / width) * this.scale;
    const lineHeight = size * 1.25;
    ctx.font = `bold ${size}px ${this.fontFamily}`;
    const metrics = lines.map(line => ctx.measureText(line));
    // 폰트의 줄 높이가 아니라 실제 글리프의 외곽을 기준으로 중앙을 구한다.
    // 한글, 영문 내림획, 이모지마다 다른 기준선 여백도 함께 보정된다.
    const left = Math.max(...metrics.map(m => m.actualBoundingBoxLeft));
    const right = Math.max(...metrics.map(m => m.actualBoundingBoxRight));
    const top = Math.min(...metrics.map((m, i) => i * lineHeight - m.actualBoundingBoxAscent));
    const bottom = Math.max(...metrics.map((m, i) => i * lineHeight + m.actualBoundingBoxDescent));
    const strokeWidth = this.isEmoji ? 0 : Math.max(1, size * 8 / 43);
    ctx.restore();
    return {
      lines, size, lineHeight, strokeWidth,
      offsetX: (right - left) / 2,
      offsetY: (top + bottom) / 2,
      width: Math.max(1, left + right) + strokeWidth + 8,
      height: Math.max(1, bottom - top) + strokeWidth + 8,
    };
  }

  getBounds(p) {
    const layout = this.layout(p);
    return {
      x: this.x ?? p.width / 2,
      y: this.y ?? (this.position === 'top' ? 30 + layout.height / 2 : p.height - 30 - layout.height / 2),
      width: layout.width,
      height: layout.height,
    };
  }

  draw(p) {
    if (!this.text.trim()) return;
    const { lines, size, lineHeight, strokeWidth, offsetX, offsetY } = this.layout(p);
    const { x, y, width, height } = this.getBounds(p);
    const ctx = p.drawingContext;
    ctx.save();
    ctx.font = `bold ${size}px ${this.fontFamily}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.strokeStyle = '#10120e';
    ctx.lineWidth = strokeWidth;
    ctx.lineJoin = 'round';
    ctx.fillStyle = this.color;
    if (this.gradient && !this.isEmoji) {
      const horizontal = this.gradientDirection === 'horizontal';
      const diagonal = this.gradientDirection === 'diagonal';
      const fill = ctx.createLinearGradient(
        horizontal || diagonal ? x - width / 2 : x, horizontal ? y : y - height / 2,
        horizontal || diagonal ? x + width / 2 : x, horizontal ? y : y + height / 2,
      );
      fill.addColorStop(0, this.color);
      fill.addColorStop(1, this.gradientEnd);
      ctx.fillStyle = fill;
    }
    lines.forEach((line, i) => {
      const baseline = y - offsetY + i * lineHeight;
      if (strokeWidth) ctx.strokeText(line, x - offsetX, baseline);
      ctx.fillText(line, x - offsetX, baseline);
    });
    ctx.restore();
  }
}

class ImageSticker {
  constructor(image) {
    this.image = image;
    this.scale = 1;
    this.rotation = 0;
    this.x = 240;
    this.y = 240;
    const fit = 140 / Math.max(image.naturalWidth, image.naturalHeight);
    this.width = image.naturalWidth * fit;
    this.height = image.naturalHeight * fit;
  }

  getBounds() {
    return { x: this.x, y: this.y, width: this.width * this.scale, height: this.height * this.scale };
  }

  draw(p) {
    const { x, y, width, height } = this.getBounds();
    p.drawingContext.drawImage(this.image, x - width / 2, y - height / 2, width, height);
  }
}
