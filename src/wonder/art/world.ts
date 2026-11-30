import { TILE, VIEW_W } from '../constants';
import {
  PurpleCoin,
  TalkingFlower,
  WonderItem,
  WonderMovingPipe,
  WonderSnapshot,
  WonderTheme,
  WonderTileType,
} from '../types';
import {
  drawContactShadow,
  drawOutlinedText,
  drawSparkleStar,
  roundRectPath,
} from './primitives';

/**
 * 连续云朵平台无缝整体绘制（告别旧版圆圈交界线）
 */
function drawContinuousCloudPlatform(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number
): void {
  const puffs = Math.max(3, Math.round(w / 22));
  const step = w / puffs;

  ctx.save();
  // 底部蓬松天蓝立体阴影
  ctx.fillStyle = '#bae6fd';
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(x + 8, y + 25);
  ctx.quadraticCurveTo(x - 4, y + 23, x - 2, y + 12);
  for (let i = 0; i < puffs; i++) {
    const cx = x + (i + 0.5) * step;
    const peak = i % 2 === 0 ? 1 : -1;
    ctx.arc(cx, y + 10 + peak, step * 0.58, Math.PI, 0);
  }
  ctx.quadraticCurveTo(x + w + 4, y + 23, x + w - 8, y + 25);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 上层纯白高光云体
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(x + 9, y + 19);
  ctx.quadraticCurveTo(x, y + 18, x, y + 11);
  for (let i = 0; i < puffs; i++) {
    const cx = x + (i + 0.5) * step;
    const peak = i % 2 === 0 ? 0 : -1.5;
    ctx.arc(cx, y + 9 + peak, step * 0.55, Math.PI, 0);
  }
  ctx.quadraticCurveTo(x + w, y + 18, x + w - 9, y + 19);
  ctx.closePath();
  ctx.fill();

  // 可爱半笑小眼睛（居中装饰点缀）
  if (w >= TILE * 2) {
    const midX = x + w * 0.5;
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(midX - 6, y + 12, 2.6, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(midX + 6, y + 12, 2.6, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * 绘制成对高光釉面陶瓷水管（横跨 2 格 = 72px，带柱面高光条与管领投影）
 */
function drawCeramicPipeSegment(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  isTopCollar: boolean,
  wonderActive: boolean
): void {
  const pad = isTopCollar ? 0 : 4;
  const px = x + pad;
  const pw = w - pad * 2;
  const ph = isTopCollar ? TILE - 10 : TILE + 0.5;

  const grad = ctx.createLinearGradient(px, 0, px + pw, 0);
  if (wonderActive) {
    grad.addColorStop(0, '#0f766e');
    grad.addColorStop(0.18, '#2dd4bf');
    grad.addColorStop(0.32, '#ccfbf1');
    grad.addColorStop(0.55, '#14b8a6');
    grad.addColorStop(0.86, '#115e59');
    grad.addColorStop(1, '#2dd4bf');
  } else {
    grad.addColorStop(0, '#15803d');
    grad.addColorStop(0.18, '#4ade80');
    grad.addColorStop(0.32, '#dcfce7');
    grad.addColorStop(0.56, '#22c55e');
    grad.addColorStop(0.87, '#166534');
    grad.addColorStop(1, '#4ade80');
  }

  ctx.save();
  if (isTopCollar) {
    // 管口底座下方先画管身短接
    const bodyGrad = ctx.createLinearGradient(x + 4, 0, x + w - 4, 0);
    bodyGrad.addColorStop(0, '#15803d');
    bodyGrad.addColorStop(0.3, '#86efac');
    bodyGrad.addColorStop(0.6, '#22c55e');
    bodyGrad.addColorStop(1, '#166534');
    ctx.fillStyle = wonderActive ? grad : bodyGrad;
    ctx.fillRect(x + 4, y + ph - 2, w - 8, TILE - ph + 2.5);
    ctx.strokeStyle = '#064e3b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 4, y + ph);
    ctx.lineTo(x + 4, y + TILE);
    ctx.moveTo(x + w - 4, y + ph);
    ctx.lineTo(x + w - 4, y + TILE);
    ctx.stroke();

    // 管领下方柔暗投影
    ctx.fillStyle = 'rgba(5, 46, 22, 0.28)';
    ctx.fillRect(x + 5, y + ph, w - 10, 6);

    // 管口宽领
    roundRectPath(ctx, px, y, pw, ph, 7);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = '#064e3b';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // 顶部边缘白高光
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px + 8, y + 3);
    ctx.lineTo(px + pw - 8, y + 3);
    ctx.stroke();
  } else {
    ctx.fillStyle = grad;
    ctx.fillRect(px, y, pw, ph);
    ctx.strokeStyle = '#064e3b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px, y);
    ctx.lineTo(px, y + TILE);
    ctx.moveTo(px + pw, y);
    ctx.lineTo(px + pw, y + TILE);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * 地形砖块、Autotile 无缝垂坠草皮、问号砖、陶土砖、高光水管
 */
export function drawWorldTiles(
  ctx: CanvasRenderingContext2D,
  snap: WonderSnapshot,
  camX: number
): void {
  const { cols, rows, tiles } = snap.level;
  const startCol = Math.max(0, Math.floor(camX / TILE) - 1);
  const endCol = Math.min(cols - 1, Math.ceil((camX + VIEW_W) / TILE) + 1);

  const bumpMap = new Map<string, number>();
  for (const bt of snap.bumpingTiles) {
    bumpMap.set(`${bt.col},${bt.row}`, -Math.sin((bt.timer / bt.duration) * Math.PI) * 9);
  }

  const tileAt = (c: number, r: number): WonderTileType => {
    if (c < 0 || c >= cols) return WonderTileType.GROUND;
    if (r >= rows) return WonderTileType.GROUND;
    if (r < 0) return WonderTileType.EMPTY;
    return tiles[r * cols + c] as WonderTileType;
  };

  for (let r = 0; r < rows; r++) {
    for (let c = startCol; c <= endCol; c++) {
      const t = tileAt(c, r);
      if (t === WonderTileType.EMPTY || t === WonderTileType.HIDDEN) continue;

      const sx = c * TILE - camX;
      const sy = r * TILE + (bumpMap.get(`${c},${r}`) ?? 0);

      // 连续云朵平台合并整段绘制
      if (t === WonderTileType.CLOUD_PLATFORM) {
        if (c > 0 && tileAt(c - 1, r) === WonderTileType.CLOUD_PLATFORM) continue;
        let cEnd = c;
        while (cEnd + 1 < cols && tileAt(cEnd + 1, r) === WonderTileType.CLOUD_PLATFORM) {
          cEnd++;
        }
        drawContinuousCloudPlatform(ctx, sx, sy, (cEnd - c + 1) * TILE);
        continue;
      }

      // 静态陶瓷水管成对绘制
      if (t === WonderTileType.PIPE_TL || t === WonderTileType.PIPE_BL) {
        const rightNeighbor = tileAt(c + 1, r);
        const expectedRight = t === WonderTileType.PIPE_TL ? WonderTileType.PIPE_TR : WonderTileType.PIPE_BR;
        if (rightNeighbor === expectedRight) {
          drawCeramicPipeSegment(ctx, sx, sy, TILE * 2, t === WonderTileType.PIPE_TL, snap.wonderActive);
          continue;
        }
      }
      if (t === WonderTileType.PIPE_TR || t === WonderTileType.PIPE_BR) {
        const leftNeighbor = tileAt(c - 1, r);
        const expectedLeft = t === WonderTileType.PIPE_TR ? WonderTileType.PIPE_TL : WonderTileType.PIPE_BL;
        if (leftNeighbor === expectedLeft) continue;
      }

      if (t === WonderTileType.GROUND) {
        const up = tileAt(c, r - 1) === WonderTileType.GROUND;
        const left = tileAt(c - 1, r) === WonderTileType.GROUND;
        const right = tileAt(c + 1, r) === WonderTileType.GROUND;
        drawGroundAutotile(ctx, sx, sy, snap.theme, snap.wonderActive, !up, !left, !right, c, r);
        continue;
      }

      if (t === WonderTileType.BRICK) {
        drawBrickTile(ctx, sx, sy, snap.theme);
        continue;
      }

      if (t === WonderTileType.QUESTION) {
        drawQuestionTile(ctx, sx, sy, snap.tick, c);
        continue;
      }

      if (t === WonderTileType.USED) {
        drawUsedTile(ctx, sx, sy);
        continue;
      }

      if (t === WonderTileType.HARD) {
        drawHardTile(ctx, sx, sy, snap.theme);
        continue;
      }

      if (t === WonderTileType.BEAT_RED || t === WonderTileType.BEAT_BLUE) {
        drawBeatTile(ctx, sx, sy, t === WonderTileType.BEAT_RED, snap);
        continue;
      }

      if (t === WonderTileType.BOUNCE_NOTE) {
        drawBounceNoteTile(ctx, sx, sy, snap.tick);
        continue;
      }

      if (t === WonderTileType.DASH_PAD) {
        drawDashPadTile(ctx, sx, sy, snap.tick);
        continue;
      }

      if (t === WonderTileType.FLAG_POLE) {
        const pGrad = ctx.createLinearGradient(sx + TILE * 0.5 - 3, 0, sx + TILE * 0.5 + 3, 0);
        pGrad.addColorStop(0, '#94a3b8');
        pGrad.addColorStop(0.45, '#f8fafc');
        pGrad.addColorStop(1, '#64748b');
        ctx.fillStyle = pGrad;
        ctx.fillRect(sx + TILE * 0.5 - 3, sy, 6, TILE + 0.5);
        continue;
      }

      if (t === WonderTileType.FLAG_TOP) {
        const pGrad = ctx.createLinearGradient(sx + TILE * 0.5 - 3, 0, sx + TILE * 0.5 + 3, 0);
        pGrad.addColorStop(0, '#94a3b8');
        pGrad.addColorStop(0.45, '#f8fafc');
        pGrad.addColorStop(1, '#64748b');
        ctx.fillStyle = pGrad;
        ctx.fillRect(sx + TILE * 0.5 - 3, sy + 14, 6, TILE - 13);

        const gGrad = ctx.createRadialGradient(
          sx + TILE * 0.5 - 3,
          sy + 9,
          2,
          sx + TILE * 0.5,
          sy + 12,
          11
        );
        gGrad.addColorStop(0, '#fef9c3');
        gGrad.addColorStop(0.5, '#facc15');
        gGrad.addColorStop(1, '#ca8a04');
        ctx.fillStyle = gGrad;
        ctx.beginPath();
        ctx.arc(sx + TILE * 0.5, sy + 12, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#92400e';
        ctx.lineWidth = 1.8;
        ctx.stroke();
      }
    }
  }
}

function drawGroundAutotile(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  theme: WonderTheme,
  wonderActive: boolean,
  hasTop: boolean,
  openLeft: boolean,
  openRight: boolean,
  col: number,
  row: number
): void {
  const dirtMain =
    theme === 'sunset'
      ? '#9a3412'
      : theme === 'sky'
        ? '#64748b'
        : theme === 'special'
          ? '#1e1b4b'
          : '#b45324';
  const dirtDeep =
    theme === 'sunset'
      ? '#6c220c'
      : theme === 'sky'
        ? '#475569'
        : theme === 'special'
          ? '#0f172a'
          : '#853814';
  const pebble =
    theme === 'sunset'
      ? '#7c2d12'
      : theme === 'sky'
        ? '#334155'
        : theme === 'special'
          ? '#312e81'
          : '#6e2c0e';

  ctx.save();
  // 泥土底体（悬崖边微微带自然圆角）
  if (openLeft || openRight) {
    const rL = openLeft && hasTop ? 6 : 0;
    const rR = openRight && hasTop ? 6 : 0;
    ctx.beginPath();
    ctx.moveTo(x + rL, y);
    ctx.lineTo(x + TILE + 0.5 - rR, y);
    if (rR) ctx.quadraticCurveTo(x + TILE + 0.5, y, x + TILE + 0.5, y + rR);
    ctx.lineTo(x + TILE + 0.5, y + TILE + 0.5);
    ctx.lineTo(x, y + TILE + 0.5);
    ctx.lineTo(x, y + rL);
    if (rL) ctx.quadraticCurveTo(x, y, x + rL, y);
    ctx.closePath();
    ctx.fillStyle = row % 2 === 0 ? dirtMain : dirtDeep;
    ctx.fill();
  } else {
    ctx.fillStyle = row % 2 === 0 ? dirtMain : dirtDeep;
    ctx.fillRect(x, y, TILE + 0.6, TILE + 0.6);
  }

  // 柔和卵石肌理（按行列散落，不显得重复死板）
  const hash = (col * 37 + row * 17) % 11;
  ctx.fillStyle = pebble;
  ctx.globalAlpha = 0.42;
  ctx.beginPath();
  ctx.ellipse(x + 8 + (hash % 6), y + 18 + (hash % 4), 5.5, 4, 0.2, 0, Math.PI * 2);
  ctx.ellipse(x + 25 - (hash % 5), y + 28 - (hash % 4), 4, 3, -0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 237, 213, 0.14)';
  ctx.beginPath();
  ctx.arc(x + 22, y + 14, 2.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  // 外露竖向悬崖内侧柔和阴影边
  if (openLeft) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.fillRect(x, y + (hasTop ? 10 : 0), 3, TILE - (hasTop ? 10 : 0));
  }
  if (openRight) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
    ctx.fillRect(x + TILE - 3, y + (hasTop ? 10 : 0), 3, TILE - (hasTop ? 10 : 0));
  }

  // 顶部露空：绘出无缝波浪垂坠草皮裙边！
  if (hasTop) {
    const capDark = wonderActive
      ? '#9333ea'
      : theme === 'sunset'
        ? '#ea580c'
        : theme === 'sky'
          ? '#cbd5e1'
          : theme === 'special'
            ? '#0891b2'
            : '#15803d';
    const capMid = wonderActive
      ? '#c084fc'
      : theme === 'sunset'
        ? '#f59e0b'
        : theme === 'sky'
          ? '#f8fafc'
          : theme === 'special'
            ? '#22d3ee'
            : '#22c55e';
    const capTop = wonderActive
      ? '#f5d0fe'
      : theme === 'sunset'
        ? '#fde047'
        : theme === 'sky'
          ? '#ffffff'
          : theme === 'special'
            ? '#a5f3fc'
            : '#86efac';

    const leftPad = openLeft ? 2 : 0;
    const rightPad = openRight ? 2 : 0;
    const w = TILE + 0.6 - leftPad - rightPad;

    // 1. 泥土上沿草皮垂坠暗影
    ctx.fillStyle = 'rgba(15, 23, 42, 0.24)';
    ctx.beginPath();
    ctx.moveTo(x + leftPad, y + 11);
    ctx.quadraticCurveTo(x + TILE * 0.25, y + 19, x + TILE * 0.5, y + 12);
    ctx.quadraticCurveTo(x + TILE * 0.75, y + 18, x + leftPad + w, y + 11);
    ctx.lineTo(x + leftPad + w, y + 4);
    ctx.lineTo(x + leftPad, y + 4);
    ctx.closePath();
    ctx.fill();

    // 2. 草皮暗底缘
    ctx.fillStyle = capDark;
    ctx.beginPath();
    ctx.moveTo(x + leftPad, y + 9);
    ctx.quadraticCurveTo(x + TILE * 0.25, y + 16, x + TILE * 0.5, y + 10);
    ctx.quadraticCurveTo(x + TILE * 0.75, y + 15.5, x + leftPad + w, y + 9);
    ctx.lineTo(x + leftPad + w, y);
    ctx.lineTo(x + leftPad, y);
    ctx.closePath();
    ctx.fill();

    // 3. 草皮鲜亮主层
    ctx.fillStyle = capMid;
    ctx.beginPath();
    ctx.moveTo(x + leftPad, y + 7);
    ctx.quadraticCurveTo(x + TILE * 0.25, y + 12.5, x + TILE * 0.5, y + 7.5);
    ctx.quadraticCurveTo(x + TILE * 0.75, y + 12, x + leftPad + w, y + 7);
    ctx.lineTo(x + leftPad + w, y);
    ctx.lineTo(x + leftPad, y);
    ctx.closePath();
    ctx.fill();

    // 4. 顶面亮光丝带
    ctx.fillStyle = capTop;
    ctx.fillRect(x + leftPad, y, w, 3.2);

    // 5. 小草簇与小花朵点缀
    if (hash % 3 === 0 && theme !== 'sky') {
      ctx.fillStyle = capMid;
      ctx.beginPath();
      ctx.moveTo(x + 12, y);
      ctx.lineTo(x + 15, y - 5);
      ctx.lineTo(x + 18, y);
      ctx.fill();
    }
    if (hash === 2 || hash === 7) {
      const fx = x + 22;
      const fy = y - 3.5;
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < 4; i++) {
        const a = (Math.PI * 2 * i) / 4;
        ctx.beginPath();
        ctx.arc(fx + Math.cos(a) * 2.4, fy + Math.sin(a) * 2.4, 2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = hash === 2 ? '#fde047' : '#f472b6';
      ctx.beginPath();
      ctx.arc(fx, fy, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawBrickTile(ctx: CanvasRenderingContext2D, x: number, y: number, theme: WonderTheme): void {
  const cTop = theme === 'sunset' ? '#ea580c' : '#d9532f';
  const cBot = theme === 'sunset' ? '#9a3412' : '#a83619';
  const grad = ctx.createLinearGradient(x, y, x, y + TILE);
  grad.addColorStop(0, cTop);
  grad.addColorStop(1, cBot);

  ctx.save();
  roundRectPath(ctx, x + 1, y + 1, TILE - 2, TILE - 2, 5);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = '#6e230d';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // 顶边受光亮线
  ctx.fillStyle = 'rgba(255, 237, 213, 0.36)';
  roundRectPath(ctx, x + 3, y + 3, TILE - 6, 4, 2);
  ctx.fill();

  // 柔和错缝灰浆凹槽
  ctx.strokeStyle = 'rgba(92, 26, 10, 0.72)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(x + 2, y + TILE * 0.5);
  ctx.lineTo(x + TILE - 2, y + TILE * 0.5);
  ctx.moveTo(x + TILE * 0.5, y + 2);
  ctx.lineTo(x + TILE * 0.5, y + TILE * 0.5);
  ctx.moveTo(x + TILE * 0.25, y + TILE * 0.5);
  ctx.lineTo(x + TILE * 0.25, y + TILE - 2);
  ctx.moveTo(x + TILE * 0.75, y + TILE * 0.5);
  ctx.lineTo(x + TILE * 0.75, y + TILE - 2);
  ctx.stroke();
  ctx.restore();
}

function drawQuestionTile(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  tick: number,
  col: number
): void {
  const grad = ctx.createLinearGradient(x, y, x, y + TILE);
  grad.addColorStop(0, '#fef08a');
  grad.addColorStop(0.42, '#f59e0b');
  grad.addColorStop(1, '#d97706');

  ctx.save();
  roundRectPath(ctx, x + 1, y + 1, TILE - 2, TILE - 2, 7);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = '#78350f';
  ctx.lineWidth = 2;
  ctx.stroke();

  // 内圈高光倒角
  roundRectPath(ctx, x + 4, y + 4, TILE - 8, TILE - 8, 4.5);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // 周期性斜向扫光动画
  const phase = (tick * 0.04 + col * 0.25) % 4;
  if (phase < 1) {
    ctx.save();
    roundRectPath(ctx, x + 2, y + 2, TILE - 4, TILE - 4, 6);
    ctx.clip();
    const sweepX = x - 18 + phase * (TILE + 36);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.beginPath();
    ctx.moveTo(sweepX, y);
    ctx.lineTo(sweepX + 10, y);
    ctx.lineTo(sweepX - 2, y + TILE);
    ctx.lineTo(sweepX - 12, y + TILE);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // 四角圆铆钉
  ctx.fillStyle = '#78350f';
  for (const [rx, ry] of [
    [x + 6.5, y + 6.5],
    [x + TILE - 6.5, y + 6.5],
    [x + 6.5, y + TILE - 6.5],
    [x + TILE - 6.5, y + TILE - 6.5],
  ]) {
    ctx.beginPath();
    ctx.arc(rx, ry, 1.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // 圆润粗描边问号
  drawOutlinedText(ctx, '?', x + TILE * 0.5, y + TILE * 0.53, {
    font: '900 22px "Nunito", system-ui, sans-serif',
    fill: '#ffffff',
    stroke: '#78350f',
    lineWidth: 3.5,
    shadowOffsetY: 1.5,
    align: 'center',
  });
  ctx.restore();
}

function drawUsedTile(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  const grad = ctx.createLinearGradient(x, y, x, y + TILE);
  grad.addColorStop(0, '#a88b6e');
  grad.addColorStop(1, '#715b47');
  ctx.save();
  roundRectPath(ctx, x + 1, y + 1, TILE - 2, TILE - 2, 6);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = '#443529';
  ctx.lineWidth = 2;
  ctx.stroke();

  roundRectPath(ctx, x + 5, y + 5, TILE - 10, TILE - 10, 3);
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.16)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#443529';
  for (const [rx, ry] of [
    [x + 6.5, y + 6.5],
    [x + TILE - 6.5, y + 6.5],
    [x + 6.5, y + TILE - 6.5],
    [x + TILE - 6.5, y + TILE - 6.5],
  ]) {
    ctx.beginPath();
    ctx.arc(rx, ry, 1.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawHardTile(ctx: CanvasRenderingContext2D, x: number, y: number, theme: WonderTheme): void {
  const base = theme === 'sky' ? '#cbd5e1' : theme === 'special' ? '#312e81' : '#b8833e';
  const light = theme === 'sky' ? '#f8fafc' : theme === 'special' ? '#6366f1' : '#e5b869';
  const dark = theme === 'sky' ? '#64748b' : theme === 'special' ? '#1e1b4b' : '#7a521f';

  ctx.save();
  roundRectPath(ctx, x + 1, y + 1, TILE - 2, TILE - 2, 5);
  ctx.fillStyle = base;
  ctx.fill();

  // 上斜高亮面
  ctx.fillStyle = light;
  ctx.beginPath();
  ctx.moveTo(x + 2, y + 2);
  ctx.lineTo(x + TILE - 2, y + 2);
  ctx.lineTo(x + TILE - 8, y + 8);
  ctx.lineTo(x + 8, y + 8);
  ctx.closePath();
  ctx.fill();

  // 下斜暗面
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.moveTo(x + 8, y + TILE - 8);
  ctx.lineTo(x + TILE - 8, y + TILE - 8);
  ctx.lineTo(x + TILE - 2, y + TILE - 2);
  ctx.lineTo(x + 2, y + TILE - 2);
  ctx.closePath();
  ctx.fill();

  roundRectPath(ctx, x + 1, y + 1, TILE - 2, TILE - 2, 5);
  ctx.strokeStyle = theme === 'sky' ? '#475569' : theme === 'special' ? '#818cf8' : '#4a310f';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  roundRectPath(ctx, x + 8, y + 8, TILE - 16, TILE - 16, 2.5);
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.18)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.restore();
}

/**
 * 红蓝交替节拍砖（实心脉冲态 / 虚线幽灵透穿态 + 切换前闪烁预警）
 */
function drawBeatTile(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  isRed: boolean,
  snap: WonderSnapshot
): void {
  const isActive = isRed ? snap.beatPhase === 'red' : snap.beatPhase === 'blue';
  const warnBlink = snap.beatTimeLeft <= 0.45 && Math.floor(snap.tick / 4) % 2 === 0;

  ctx.save();
  if (isActive) {
    const grad = ctx.createLinearGradient(x, y, x, y + TILE);
    if (isRed) {
      grad.addColorStop(0, '#fb7185');
      grad.addColorStop(1, '#e11d48');
    } else {
      grad.addColorStop(0, '#38bdf8');
      grad.addColorStop(1, '#0284c7');
    }
    roundRectPath(ctx, x + 1, y + 1, TILE - 2, TILE - 2, 6);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = warnBlink ? '#ffffff' : isRed ? '#881337' : '#0c4a6e';
    ctx.lineWidth = warnBlink ? 2.6 : 2;
    ctx.stroke();

    if (warnBlink) {
      roundRectPath(ctx, x + 2, y + 2, TILE - 4, TILE - 4, 5);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.fill();
    }

    // 区分形徽记（红=菱形，蓝=圆环）便于色彩辅助识别
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.lineWidth = 2;
    const cx = x + TILE * 0.5;
    const cy = y + TILE * 0.5;
    if (isRed) {
      ctx.beginPath();
      ctx.moveTo(cx, cy - 7);
      ctx.lineTo(cx + 7, cy);
      ctx.lineTo(cx, cy + 7);
      ctx.lineTo(cx - 7, cy);
      ctx.closePath();
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(cx, cy, 6.5, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else {
    // 休眠虚体态：虚线半透明框，可无阻穿越
    roundRectPath(ctx, x + 2, y + 2, TILE - 4, TILE - 4, 6);
    ctx.fillStyle = isRed ? 'rgba(244, 63, 94, 0.14)' : 'rgba(56, 189, 248, 0.14)';
    ctx.fill();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = warnBlink
      ? 'rgba(255, 255, 255, 0.85)'
      : isRed
        ? 'rgba(251, 113, 133, 0.68)'
        : 'rgba(56, 189, 248, 0.68)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
}

/**
 * 双档高弹音符砖（粉金软垫 + 八分音符）
 */
function drawBounceNoteTile(ctx: CanvasRenderingContext2D, x: number, y: number, tick: number): void {
  const bob = Math.sin(tick * 0.14) * 1.1;
  ctx.save();
  ctx.translate(0, bob);

  const grad = ctx.createLinearGradient(x, y, x, y + TILE);
  grad.addColorStop(0, '#fbcfe8');
  grad.addColorStop(0.35, '#f472b6');
  grad.addColorStop(1, '#db2777');

  roundRectPath(ctx, x + 1, y + 1, TILE - 2, TILE - 2, 8);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = '#fef08a';
  ctx.lineWidth = 2.4;
  ctx.stroke();

  roundRectPath(ctx, x + 3, y + 3, TILE - 6, 5, 3);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.fill();

  // 手绘音符图案（不依赖字体）
  const cx = x + TILE * 0.5 - 2;
  const cy = y + TILE * 0.62;
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#831843';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(cx, cy, 5.2, 4, -0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx + 4.2, cy - 1);
  ctx.lineTo(cx + 4.2, cy - 13);
  ctx.lineTo(cx + 10.5, cy - 9.5);
  ctx.stroke();
  ctx.restore();
}

/**
 * 冲刺加速带（滚动青金霓虹箭头 >>）
 */
function drawDashPadTile(ctx: CanvasRenderingContext2D, x: number, y: number, tick: number): void {
  ctx.save();
  const grad = ctx.createLinearGradient(x, y, x, y + TILE);
  grad.addColorStop(0, '#1e293b');
  grad.addColorStop(1, '#0f172a');

  roundRectPath(ctx, x + 1, y + 1, TILE - 2, TILE - 2, 5);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = '#22d3ee';
  ctx.lineWidth = 2;
  ctx.stroke();

  // 顶部亮青滑道表面
  ctx.fillStyle = '#06b6d4';
  roundRectPath(ctx, x + 2, y + 2, TILE - 4, 6, 3);
  ctx.fill();

  // 滚动 >> 霓虹加速箭头
  roundRectPath(ctx, x + 3, y + 9, TILE - 6, TILE - 12, 3);
  ctx.clip();
  const shift = (tick * 2.2) % 16;
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = -1; i < 3; i++) {
    const ax = x + i * 16 + shift;
    const ay = y + TILE * 0.62;
    ctx.beginPath();
    ctx.moveTo(ax - 5, ay - 6);
    ctx.lineTo(ax + 1, ay);
    ctx.lineTo(ax - 5, ay + 6);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * 惊奇活水管平台（釉面陶瓷渐变 + 可爱眨眼灵动大眼）
 */
export function drawMovingPipe(
  ctx: CanvasRenderingContext2D,
  mp: WonderMovingPipe,
  camX: number,
  wonderActive: boolean,
  tick: number
): void {
  const sx = mp.x - camX;
  if (sx + mp.w < -24 || sx > VIEW_W + 24) return;

  ctx.save();
  drawContactShadow(ctx, sx + mp.w * 0.5, mp.y + mp.h + 2, mp.w * 0.44, 5, 0.24);

  const grad = ctx.createLinearGradient(sx, 0, sx + mp.w, 0);
  if (wonderActive) {
    grad.addColorStop(0, '#0f766e');
    grad.addColorStop(0.22, '#2dd4bf');
    grad.addColorStop(0.36, '#ccfbf1');
    grad.addColorStop(0.65, '#14b8a6');
    grad.addColorStop(1, '#115e59');
  } else {
    grad.addColorStop(0, '#15803d');
    grad.addColorStop(0.22, '#4ade80');
    grad.addColorStop(0.36, '#dcfce7');
    grad.addColorStop(0.65, '#22c55e');
    grad.addColorStop(1, '#166534');
  }

  // 管身主体
  roundRectPath(ctx, sx + 5, mp.y + 18, mp.w - 10, mp.h - 18, 10);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = '#064e3b';
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // 管领正下方暗影
  ctx.fillStyle = 'rgba(6, 78, 59, 0.28)';
  ctx.fillRect(sx + 6, mp.y + 22, mp.w - 12, 6);

  // 顶部管口宽领
  roundRectPath(ctx, sx, mp.y, mp.w, 22, 8);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = '#064e3b';
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // 顶部亮高光边
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(sx + 8, mp.y + 3);
  ctx.lineTo(sx + mp.w - 8, mp.y + 3);
  ctx.stroke();

  // 灵动椭圆大眼 + 偶尔眨眼
  const blink = (tick + mp.id * 41) % 160 < 5;
  const lookDir = mp.vx >= 0 ? 2.5 : -2.5;
  const eyeY = mp.y + 40;
  for (const ex of [sx + mp.w * 0.5 - 12, sx + mp.w * 0.5 + 12]) {
    if (blink) {
      ctx.strokeStyle = '#064e3b';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(ex, eyeY + 1, 6, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, 6.8, 8.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#064e3b';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.fillStyle = wonderActive && tick % 24 < 12 ? '#7e22ce' : '#0f172a';
      ctx.beginPath();
      ctx.ellipse(ex + lookDir, eyeY, 3.2, 4.4, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex + lookDir - 1, eyeY - 2, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/**
 * 闲聊花 (Talking Flower) 与正版暖奶油尖尾漫画气泡
 */
export function drawTalkingFlowers(
  ctx: CanvasRenderingContext2D,
  flowers: TalkingFlower[],
  camX: number,
  wonderActive: boolean,
  tick: number
): void {
  for (const tf of flowers) {
    const sx = tf.x - camX;
    if (sx < -60 || sx > VIEW_W + 60) continue;
    const bounce = tf.spokenTimer > 0 ? Math.abs(Math.sin(tick * 0.25)) * -3 : 0;
    const sway = Math.sin(tick * 0.08 + tf.id) * 2.5;
    const cx = sx + 12 + sway;
    const cy = tf.y + 8 + bounce;

    ctx.save();
    // 柔韧绿茎
    ctx.strokeStyle = '#15803d';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sx + 12, tf.y + 34);
    ctx.quadraticCurveTo(sx + 12 + sway * 0.5, tf.y + 21, cx, cy + 4);
    ctx.stroke();

    // 舒展双叶
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.ellipse(sx + 5, tf.y + 24, 6, 3.2, -0.45, 0, Math.PI * 2);
    ctx.ellipse(sx + 19, tf.y + 22, 6, 3.2, 0.45, 0, Math.PI * 2);
    ctx.fill();

    // 5 片暖橘黄渐变喇叭花瓣
    for (let i = 0; i < 5; i++) {
      const a = (Math.PI * 2 * i) / 5 - Math.PI / 2;
      const px = cx + Math.cos(a) * 8.2;
      const py = cy + Math.sin(a) * 8.2;
      ctx.fillStyle = i % 2 === 0 ? '#fb923c' : '#f97316';
      ctx.beginPath();
      ctx.arc(px, py, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#c2410c';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // 亮柠檬黄小花脸
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(cx, cy, 7.2, 0, Math.PI * 2);
    ctx.fill();

    // 可爱豆豆眼与说话张合小嘴
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(cx - 2.4, cy - 1.2, 1.3, 0, Math.PI * 2);
    ctx.arc(cx + 2.4, cy - 1.2, 1.3, 0, Math.PI * 2);
    ctx.fill();
    if (tf.spokenTimer > 0 && tick % 12 < 6) {
      ctx.fillStyle = '#e11d48';
      ctx.beginPath();
      ctx.arc(cx, cy + 2.6, 2.1, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(cx, cy + 1.5, 2.4, 0.2, Math.PI - 0.2);
      ctx.stroke();
    }

    // 暖奶油色带小三角尖尾对话气泡
    if (tf.spokenTimer > 0) {
      const line = wonderActive ? tf.wonderLine : tf.normalLine;
      ctx.font = '800 12px "Nunito", system-ui, "PingFang SC", sans-serif';
      const tw = ctx.measureText(line).width + 24;
      const bh = 30;
      const bx = Math.max(8, Math.min(VIEW_W - tw - 8, cx - tw * 0.5));
      const by = cy - 48;
      const tailX = Math.max(bx + 14, Math.min(bx + tw - 14, cx));

      // 投影
      ctx.fillStyle = 'rgba(15, 23, 42, 0.18)';
      roundRectPath(ctx, bx, by + 3, tw, bh, 15);
      ctx.fill();

      // 气泡本体 + 尖尾
      ctx.fillStyle = '#fffdf7';
      ctx.strokeStyle = wonderActive ? '#9333ea' : '#f97316';
      ctx.lineWidth = 2.4;
      roundRectPath(ctx, bx, by, tw, bh, 15);
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(tailX - 6, by + bh - 1.5);
      ctx.lineTo(tailX, by + bh + 7);
      ctx.lineTo(tailX + 6, by + bh - 1.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // 抹去尖尾顶边接缝线
      ctx.fillRect(tailX - 7, by + bh - 3, 14, 3);

      ctx.fillStyle = '#1e293b';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(line, bx + tw * 0.5, by + bh * 0.5 + 0.5);
    }
    ctx.restore();
  }
}

/**
 * 世界金币、10 紫花币、惊奇花、惊奇种子
 */
export function drawCoinsAndWonderItems(
  ctx: CanvasRenderingContext2D,
  snap: WonderSnapshot,
  camX: number
): void {
  // 1. 世界 3D 自转金币
  for (const c of snap.worldCoins) {
    if (c.collected) continue;
    const sx = c.x - camX;
    if (sx < -24 || sx > VIEW_W + 24) continue;
    const bob = Math.sin(snap.tick * 0.1 + c.id) * 3;
    const spin = Math.max(0.28, Math.abs(Math.cos(snap.tick * 0.08 + c.id * 0.5)));
    const cx = sx + 9;
    const cy = c.y + 10 + bob;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(spin, 1);

    const cGrad = ctx.createLinearGradient(-9, -12, 9, 12);
    cGrad.addColorStop(0, '#fef08a');
    cGrad.addColorStop(0.5, '#facc15');
    cGrad.addColorStop(1, '#d97706');

    ctx.fillStyle = cGrad;
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 9.5, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fef9c3';
    roundRectPath(ctx, -2, -5.5, 4, 11, 1.5);
    ctx.fill();
    ctx.restore();
  }

  // 2. 10 紫花币
  for (const pc of snap.purpleCoins) {
    drawPurpleCoin(ctx, pc, camX, snap.tick);
  }

  // 3. 惊奇花 (Wonder Flower)
  const wf = snap.level.wonderFlower;
  if (!wf.collected) {
    const fx = wf.x - camX + 18;
    const fy = wf.y + 18 + Math.sin(snap.tick * 0.1) * 5;
    if (fx > -44 && fx < VIEW_W + 44) {
      ctx.save();
      ctx.translate(fx, fy);

      const halo = ctx.createRadialGradient(0, 0, 4, 0, 0, 34);
      halo.addColorStop(0, 'rgba(56, 189, 248, 0.72)');
      halo.addColorStop(0.55, 'rgba(192, 132, 252, 0.34)');
      halo.addColorStop(1, 'rgba(192, 132, 252, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, 34, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.rotate(snap.tick * 0.025);
      for (let i = 0; i < 6; i++) {
        ctx.save();
        ctx.rotate((Math.PI * 2 * i) / 6);
        const pGrad = ctx.createRadialGradient(0, -14, 1, 0, -12, 10);
        pGrad.addColorStop(0, i % 2 === 0 ? '#7dd3fc' : '#a5b4fc');
        pGrad.addColorStop(1, i % 2 === 0 ? '#0284c7' : '#4f46e5');
        ctx.fillStyle = pGrad;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, -13.5, 7.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();

      // 中央纯白圆脸 + 亮黑大眼
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#1e40af';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, 10.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.ellipse(-3.5, -0.5, 2, 3, 0, 0, Math.PI * 2);
      ctx.ellipse(3.5, -0.5, 2, 3, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-4.1, -1.6, 0.9, 0, Math.PI * 2);
      ctx.arc(2.9, -1.6, 0.9, 0, Math.PI * 2);
      ctx.fill();

      if (snap.tick % 45 < 25) {
        drawSparkleStar(ctx, 18, -16, 5, '#fef08a', snap.tick * 0.08);
      }
      ctx.restore();
    }
  }

  // 4. 惊奇种子 (Wonder Seed)
  const ws = snap.level.wonderSeed;
  if (!ws.collected) {
    const sx = ws.x - camX + 18;
    const sy = ws.y + 18 + Math.cos(snap.tick * 0.09) * 5;
    if (sx > -44 && sx < VIEW_W + 44) {
      ctx.save();
      ctx.translate(sx, sy);

      const halo = ctx.createRadialGradient(0, 0, 4, 0, 0, 32);
      halo.addColorStop(0, 'rgba(56, 189, 248, 0.65)');
      halo.addColorStop(0.6, 'rgba(74, 222, 128, 0.25)');
      halo.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, 32, 0, Math.PI * 2);
      ctx.fill();

      // 顶端嫩绿双叶
      ctx.fillStyle = '#22c55e';
      ctx.strokeStyle = '#14532d';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(-5.5, -15, 6, 3.2, -0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(5.5, -15, 6, 3.2, 0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 青蓝宝石水滴体
      const sGrad = ctx.createLinearGradient(-10, -14, 10, 16);
      sGrad.addColorStop(0, '#a5f3fc');
      sGrad.addColorStop(0.45, '#0ea5e9');
      sGrad.addColorStop(1, '#1d4ed8');
      ctx.fillStyle = sGrad;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(0, -15);
      ctx.quadraticCurveTo(14, -2, 11.5, 10);
      ctx.quadraticCurveTo(0, 19, -11.5, 10);
      ctx.quadraticCurveTo(-14, -2, 0, -15);
      ctx.fill();
      ctx.stroke();

      // 金星纹芯
      drawSparkleStar(ctx, 0, 3, 6.5, '#fde047', 0);
      ctx.restore();
    }
  }
}

function drawPurpleCoin(
  ctx: CanvasRenderingContext2D,
  pc: PurpleCoin,
  camX: number,
  tick: number
): void {
  if (pc.collected) return;
  const sx = pc.x - camX + 16;
  const sy = pc.y + 16 + Math.sin(tick * 0.09 + pc.slotIndex) * 4;
  if (sx < -34 || sx > VIEW_W + 34) return;

  ctx.save();
  ctx.translate(sx, sy);

  const grad = ctx.createRadialGradient(-4, -4, 2, 0, 0, 18);
  grad.addColorStop(0, '#f472b6');
  grad.addColorStop(0.55, '#a21caf');
  grad.addColorStop(1, '#581c87');

  // 八瓣立体花朵币外形
  ctx.fillStyle = grad;
  ctx.strokeStyle = '#fae8ff';
  ctx.lineWidth = 2;
  for (let i = 0; i < 8; i++) {
    const a = (Math.PI * 2 * i) / 8 + tick * 0.015;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * 10, Math.sin(a) * 10, 6.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(0, 0, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 内环亮边
  ctx.strokeStyle = 'rgba(254, 240, 138, 0.65)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, 0, 10.5, 0, Math.PI * 2);
  ctx.stroke();

  drawOutlinedText(ctx, '10', 0, 1, {
    font: '900 13px "Nunito", system-ui, sans-serif',
    fill: '#fef08a',
    stroke: '#4a044e',
    lineWidth: 2.5,
    shadowOffsetY: 0,
    align: 'center',
  });

  if ((tick + pc.slotIndex * 20) % 50 < 20) {
    drawSparkleStar(ctx, 13, -13, 4.5, '#ffffff', tick * 0.08);
  }
  ctx.restore();
}

/**
 * 立体道具（大象果、蘑菇、火焰花、弹出金币）
 */
export function drawWonderItem(
  ctx: CanvasRenderingContext2D,
  item: WonderItem,
  camX: number,
  tick: number
): void {
  const sx = item.x - camX;
  if (sx < -40 || sx > VIEW_W + 40) return;

  if (item.kind === 'popup_coin') {
    ctx.save();
    const spin = Math.max(0.3, Math.abs(Math.cos(tick * 0.35)));
    ctx.translate(sx + 10, item.y + 11);
    ctx.scale(spin, 1);
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(0, 0, 8, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (item.kind === 'elephant_fruit') {
    ctx.save();
    ctx.translate(sx + 14, item.y + 15);
    const fGrad = ctx.createRadialGradient(-4, -3, 2, 0, 2, 14);
    fGrad.addColorStop(0, '#7dd3fc');
    fGrad.addColorStop(0.6, '#0284c7');
    fGrad.addColorStop(1, '#1e3a8a');

    ctx.fillStyle = fGrad;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(-1, 2, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 粉红可爱卷曲小象鼻
    ctx.fillStyle = '#f9a8d4';
    ctx.strokeStyle = '#be185d';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(10, -2, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 绿叶
    ctx.fillStyle = '#4ade80';
    ctx.beginPath();
    ctx.ellipse(-3, -12, 7.5, 4, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#15803d';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    // 萌系大眼
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(3, 1, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(3.5, 1, 1.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (item.kind === 'mushroom' || item.kind === 'oneup') {
    ctx.save();
    ctx.translate(sx + 14, item.y + 15);
    ctx.fillStyle = '#fef3c7';
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 1.8;
    roundRectPath(ctx, -8, -1, 16, 13, 6);
    ctx.fill();
    ctx.stroke();

    // 小眼
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-3.5, 2, 2, 4.5);
    ctx.fillRect(1.5, 2, 2, 4.5);

    ctx.fillStyle = item.kind === 'oneup' ? '#22c55e' : '#ef4444';
    ctx.beginPath();
    ctx.arc(0, -1, 13.5, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-6, -6, 3.6, 0, Math.PI * 2);
    ctx.arc(6, -6, 3.6, 0, Math.PI * 2);
    ctx.arc(0, -10.5, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (item.kind === 'flower') {
    ctx.save();
    ctx.translate(sx + 14, item.y + 14);
    ctx.fillStyle = '#16a34a';
    ctx.strokeStyle = '#14532d';
    ctx.lineWidth = 1.5;
    roundRectPath(ctx, -2.5, 3, 5, 11, 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#4ade80';
    ctx.beginPath();
    ctx.ellipse(-6, 9, 5, 2.6, -0.4, 0, Math.PI * 2);
    ctx.ellipse(6, 9, 5, 2.6, 0.4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = tick % 12 < 6 ? '#f97316' : '#ef4444';
    ctx.strokeStyle = '#7c2d12';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(0, -4, 13, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.ellipse(0, -4, 8, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-3, -6, 2, 4);
    ctx.fillRect(1, -6, 2, 4);
    ctx.restore();
  }
}

/**
 * 飘扬丝绸红旗与童话花朵王国城堡
 */
export function drawCastleAndFlag(
  ctx: CanvasRenderingContext2D,
  snap: WonderSnapshot,
  camX: number
): void {
  // 1. 飘扬三角红旗
  const fsx = snap.level.flagCol * TILE - camX - 18;
  const fsy = snap.flagY;
  const wave = Math.sin(snap.tick * 0.14) * 3;
  ctx.save();
  const flagGrad = ctx.createLinearGradient(fsx - 24, fsy, fsx + 18, fsy + 28);
  flagGrad.addColorStop(0, '#fb7185');
  flagGrad.addColorStop(0.5, '#e11d48');
  flagGrad.addColorStop(1, '#be123c');
  ctx.fillStyle = flagGrad;
  ctx.strokeStyle = '#881337';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(fsx + 18, fsy);
  ctx.quadraticCurveTo(fsx - 2, fsy + 4 + wave, sxMinus(fsx, 26), fsy + 14 + wave * 0.5);
  ctx.quadraticCurveTo(fsx - 2, fsy + 24 + wave, fsx + 18, fsy + 28);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#fde047';
  ctx.beginPath();
  ctx.arc(fsx + 5, fsy + 14, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 2. 花朵王国童话城堡
  const cx = snap.level.castleCol * TILE - camX;
  if (cx > VIEW_W + 60 || cx + 190 < -40) return;
  const baseY = 13 * TILE;

  ctx.save();
  // 通关升旗
  if (snap.castleFlagOffset > 0) {
    const fy = baseY - 158 - snap.castleFlagOffset;
    ctx.fillStyle = '#334155';
    ctx.fillRect(cx + 80, fy, 4, 38);
    ctx.fillStyle = '#e11d48';
    roundRectPath(ctx, cx + 84, fy + 2, 28, 17, 3);
    ctx.fill();
    drawSparkleStar(ctx, cx + 98, fy + 10.5, 4.5, '#fde047');
  }

  // 主体暖白石城墙
  const wallGrad = ctx.createLinearGradient(cx, baseY - 98, cx, baseY);
  wallGrad.addColorStop(0, '#fff7ed');
  wallGrad.addColorStop(1, '#fed7aa');
  roundRectPath(ctx, cx + 4, baseY - 96, 152, 96, 8);
  ctx.fillStyle = wallGrad;
  ctx.fill();
  ctx.strokeStyle = '#9a3412';
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // 城堡垛口
  for (let i = 0; i < 6; i++) {
    roundRectPath(ctx, cx + 6 + i * 26, baseY - 106, 18, 14, 3);
    ctx.fillStyle = '#e11d48';
    ctx.fill();
    ctx.stroke();
  }

  // 中央高塔 + 红蓝锥顶
  roundRectPath(ctx, cx + 38, baseY - 150, 84, 54, 6);
  ctx.fillStyle = wallGrad;
  ctx.fill();
  ctx.stroke();

  // 蓝艳主塔尖顶
  ctx.fillStyle = '#0284c7';
  ctx.strokeStyle = '#075985';
  ctx.beginPath();
  ctx.moveTo(cx + 30, baseY - 148);
  ctx.lineTo(cx + 80, baseY - 196);
  ctx.lineTo(cx + 130, baseY - 148);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 尖顶金色宝珠
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.arc(cx + 80, baseY - 198, 6, 0, Math.PI * 2);
  ctx.fill();

  // 圆拱深木城门
  roundRectPath(ctx, cx + 60, baseY - 58, 40, 58, 20);
  ctx.fillStyle = '#1e1b4b';
  ctx.fill();
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 3;
  ctx.stroke();

  // 左右小圆窗
  for (const wx of [cx + 26, cx + 134]) {
    ctx.fillStyle = '#38bdf8';
    ctx.strokeStyle = '#9a3412';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(wx, baseY - 56, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function sxMinus(sx: number, delta: number): number {
  return sx - delta;
}

/**
 * 绘制中途存盘旗杆（未激活为灰紫休眠旗，激活后展开亮红 M 徽记随风飘扬）
 */
export function drawCheckpointFlag(
  ctx: CanvasRenderingContext2D,
  snap: WonderSnapshot,
  camX: number
): void {
  const cp = snap.level.checkpoint;
  if (!cp) return;

  const sx = cp.x - camX;
  if (sx < -60 || sx > VIEW_W + 60) return;

  const baseY = cp.y;
  const activated = snap.checkpointActivated;

  ctx.save();
  // 底座与直立旗杆
  roundRectPath(ctx, sx - 10, baseY - 10, 20, 10, 3);
  ctx.fillStyle = activated ? '#7c3aed' : '#334155';
  ctx.fill();
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2;
  ctx.stroke();

  const poleGrad = ctx.createLinearGradient(sx - 3, 0, sx + 3, 0);
  poleGrad.addColorStop(0, '#94a3b8');
  poleGrad.addColorStop(0.45, '#f8fafc');
  poleGrad.addColorStop(1, '#475569');
  ctx.fillStyle = poleGrad;
  ctx.fillRect(sx - 3, baseY - 82, 6, 72);
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(sx - 3, baseY - 82, 6, 72);

  // 旗杆顶珠（激活时附带暖金光晕）
  if (activated) {
    ctx.fillStyle = 'rgba(253, 224, 71, 0.32)';
    ctx.beginPath();
    ctx.arc(sx, baseY - 85, 13 + Math.sin(snap.tick * 0.15) * 2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = activated ? '#facc15' : '#94a3b8';
  ctx.beginPath();
  ctx.arc(sx, baseY - 85, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // 飘动三角旗帜
  const wave = Math.sin(snap.tick * (activated ? 0.15 : 0.05)) * (activated ? 4 : 1.5);
  const fy = baseY - 77;
  ctx.fillStyle = activated ? '#e11d48' : '#475569';
  ctx.strokeStyle = activated ? '#fde047' : '#1e293b';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(sx + 3, fy);
  ctx.quadraticCurveTo(sx + 20, fy + 4 + wave, sx + 36, fy + 13 + wave * 0.6);
  ctx.quadraticCurveTo(sx + 20, fy + 22 + wave, sx + 3, fy + 26);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  drawOutlinedText(ctx, activated ? 'M' : 'P', sx + 14, fy + 14.5 + wave * 0.25, {
    font: '900 12px "Nunito", system-ui, sans-serif',
    fill: activated ? '#ffffff' : '#cbd5e1',
    stroke: '#0f172a',
    lineWidth: 2.4,
    align: 'center',
  });
  ctx.restore();
}
