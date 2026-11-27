/**
 * Switch《超级马力欧兄弟 惊奇》2D 绘本美术共用矢量基元
 */

export function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

export interface OutlinedTextOptions {
  font: string;
  fill: string | CanvasGradient;
  stroke?: string;
  lineWidth?: number;
  shadowOffsetY?: number;
  shadowColor?: string;
  align?: CanvasTextAlign;
  baseline?: CanvasTextBaseline;
  maxWidth?: number;
}

/**
 * 绘制圆润立体描边文字（以双层偏移阴影取代高开销 shadowBlur，保证 2x HiDPI 满帧流畅）
 */
export function drawOutlinedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  opts: OutlinedTextOptions
): void {
  const strokeColor = opts.stroke ?? '#1e1b4b';
  const lw = opts.lineWidth ?? 4;
  const shadowY = opts.shadowOffsetY ?? 2;
  const shadowColor = opts.shadowColor ?? 'rgba(15, 23, 42, 0.42)';

  ctx.save();
  ctx.font = opts.font;
  ctx.textAlign = opts.align ?? 'left';
  ctx.textBaseline = opts.baseline ?? 'middle';
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (shadowY !== 0) {
    ctx.lineWidth = lw;
    ctx.strokeStyle = shadowColor;
    ctx.fillStyle = shadowColor;
    if (opts.maxWidth !== undefined) {
      ctx.strokeText(text, x, y + shadowY, opts.maxWidth);
      ctx.fillText(text, x, y + shadowY, opts.maxWidth);
    } else {
      ctx.strokeText(text, x, y + shadowY);
      ctx.fillText(text, x, y + shadowY);
    }
  }

  if (lw > 0) {
    ctx.lineWidth = lw;
    ctx.strokeStyle = strokeColor;
    if (opts.maxWidth !== undefined) ctx.strokeText(text, x, y, opts.maxWidth);
    else ctx.strokeText(text, x, y);
  }

  ctx.fillStyle = opts.fill;
  if (opts.maxWidth !== undefined) ctx.fillText(text, x, y, opts.maxWidth);
  else ctx.fillText(text, x, y);
  ctx.restore();
}

/**
 * 绘制精致四角星芒
 */
export function drawSparkleStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
  rotation = 0
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.fillStyle = color;
  ctx.beginPath();
  const inner = r * 0.28;
  for (let i = 0; i < 4; i++) {
    const a = (Math.PI * i) / 2;
    const na = a + Math.PI / 4;
    if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    ctx.lineTo(Math.cos(na) * inner, Math.sin(na) * inner);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * 绘制纯矢量跳动音符
 */
export function drawMusicNote(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string,
  doubleNote = false
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.8, size * 0.14);
  ctx.lineCap = 'round';

  if (doubleNote) {
    ctx.beginPath();
    ctx.ellipse(-size * 0.35, size * 0.25, size * 0.24, size * 0.18, -0.35, 0, Math.PI * 2);
    ctx.ellipse(size * 0.25, size * 0.15, size * 0.24, size * 0.18, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-size * 0.16, size * 0.2);
    ctx.lineTo(-size * 0.16, -size * 0.45);
    ctx.lineTo(size * 0.44, -size * 0.55);
    ctx.lineTo(size * 0.44, size * 0.1);
    ctx.stroke();
    ctx.lineWidth = Math.max(2.4, size * 0.2);
    ctx.beginPath();
    ctx.moveTo(-size * 0.16, -size * 0.42);
    ctx.lineTo(size * 0.44, -size * 0.52);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.ellipse(-size * 0.12, size * 0.22, size * 0.26, size * 0.19, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(size * 0.08, size * 0.18);
    ctx.lineTo(size * 0.08, -size * 0.48);
    ctx.quadraticCurveTo(size * 0.46, -size * 0.34, size * 0.34, -size * 0.06);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * 实体着地接触阴影
 */
export function drawContactShadow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  footY: number,
  rx: number,
  ry = 4,
  alpha = 0.25
): void {
  ctx.save();
  ctx.fillStyle = `rgba(15, 23, 42, ${alpha})`;
  ctx.beginPath();
  ctx.ellipse(cx, footY, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
