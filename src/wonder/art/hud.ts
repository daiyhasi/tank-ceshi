import { VIEW_H, VIEW_W } from '../constants';
import { WonderBadge, WonderSnapshot } from '../types';
import { drawMarioHead } from './marioSprite';
import {
  drawMusicNote,
  drawOutlinedText,
  drawSparkleStar,
  roundRectPath,
} from './primitives';

export interface WonderAiOverlayState {
  enabled: boolean;
  showDebug: boolean;
  botName: string;
  label: string;
  targetX?: number;
  targetY?: number;
  arc?: Array<{ x: number; y: number }>;
}

/**
 * 纯矢量绘：3/4 侧颜马力欧小头像（复用 marioSprite 高精头部，保持角色与 UI 高度一致）
 */
function drawMarioPortrait(ctx: CanvasRenderingContext2D, cx: number, cy: number, scale = 1): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  // 柔和浅透徽章底圈
  ctx.fillStyle = 'rgba(15, 23, 42, 0.42)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, 1, 14.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.translate(0, 1.8);
  drawMarioHead(ctx, { scale: 0.9 });
  ctx.restore();
}

/**
 * 纯矢量绘：小金花币图标
 */
function drawHudGoldCoin(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
  ctx.save();
  ctx.translate(cx, cy);
  const grad = ctx.createLinearGradient(-9, -11, 9, 11);
  grad.addColorStop(0, '#fef08a');
  grad.addColorStop(0.5, '#facc15');
  grad.addColorStop(1, '#d97706');
  ctx.fillStyle = grad;
  ctx.strokeStyle = '#78350f';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.ellipse(0, 0, 8.8, 10.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#fef9c3';
  roundRectPath(ctx, -1.8, -5, 3.6, 10, 1.5);
  ctx.fill();
  ctx.restore();
}

/**
 * 纯矢量绘：8 瓣紫花币状态槽
 */
function drawHudPurpleFlowerCoin(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  collected: boolean
): void {
  ctx.save();
  ctx.translate(cx, cy);

  if (collected) {
    const grad = ctx.createRadialGradient(-3, -3, 1, 0, 0, 13);
    grad.addColorStop(0, '#f472b6');
    grad.addColorStop(0.55, '#a21caf');
    grad.addColorStop(1, '#581c87');
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#fdf4ff';
    ctx.lineWidth = 1.8;
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI * 2 * i) / 8;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 7.5, Math.sin(a) * 7.5, 4.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(0, 0, 9.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    drawOutlinedText(ctx, '10', 0, 0.8, {
      font: '900 9.5px "Nunito", system-ui, sans-serif',
      fill: '#fef08a',
      stroke: '#4a044e',
      lineWidth: 2,
      shadowOffsetY: 0,
      align: 'center',
    });
  } else {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
    ctx.strokeStyle = 'rgba(245, 208, 254, 0.65)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI * 2 * i) / 8;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 7.2, Math.sin(a) * 7.2, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(0, 0, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * 纯矢量绘：徽章圆盾牌图标（帽子滑翔伞 / 浮力高跳 / 金币磁铁）
 */
function drawHudBadgeMedal(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  badge: WonderBadge
): void {
  ctx.save();
  ctx.translate(cx, cy);

  const bg = ctx.createRadialGradient(-3, -3, 2, 0, 0, 14);
  if (badge === 'parachute') {
    bg.addColorStop(0, '#60a5fa');
    bg.addColorStop(1, '#1d4ed8');
  } else if (badge === 'float_high') {
    bg.addColorStop(0, '#fde047');
    bg.addColorStop(1, '#d97706');
  } else {
    bg.addColorStop(0, '#f472b6');
    bg.addColorStop(1, '#be185d');
  }

  ctx.fillStyle = bg;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(0, 0, 12.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (badge === 'parachute') {
    ctx.fillStyle = '#e60012';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 1, 7.5, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#fef08a';
    ctx.beginPath();
    ctx.moveTo(-5, 1);
    ctx.lineTo(0, 7);
    ctx.lineTo(5, 1);
    ctx.stroke();
  } else if (badge === 'float_high') {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(2, -8);
    ctx.lineTo(-5, 1);
    ctx.lineTo(0, 1);
    ctx.lineTo(-2, 8);
    ctx.lineTo(5, -1);
    ctx.lineTo(0, -1);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.arc(0, -1, 5.5, 0, Math.PI, true);
    ctx.stroke();
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(-7, -1, 3.2, 5.5);
    ctx.fillStyle = '#e60012';
    ctx.fillRect(3.8, -1, 3.2, 5.5);
  }
  ctx.restore();
}

/**
 * 纯矢量绘：水滴形惊奇种子槽
 */
function drawHudWonderSeed(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  collected: boolean
): void {
  ctx.save();
  ctx.translate(cx, cy);

  if (collected) {
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.ellipse(-3.5, -10.5, 3.8, 2, -0.45, 0, Math.PI * 2);
    ctx.ellipse(3.5, -10.5, 3.8, 2, 0.45, 0, Math.PI * 2);
    ctx.fill();

    const grad = ctx.createLinearGradient(-7, -10, 7, 11);
    grad.addColorStop(0, '#a5f3fc');
    grad.addColorStop(0.5, '#0ea5e9');
    grad.addColorStop(1, '#1d4ed8');
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.8;
  } else {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.32)';
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.72)';
    ctx.lineWidth = 1.6;
  }

  ctx.beginPath();
  ctx.moveTo(0, -10);
  ctx.quadraticCurveTo(9.5, -1, 8, 7);
  ctx.quadraticCurveTo(0, 12.5, -8, 7);
  ctx.quadraticCurveTo(-9.5, -1, 0, -10);
  ctx.fill();
  ctx.stroke();

  if (collected) {
    drawSparkleStar(ctx, 0, 2, 4, '#fde047', 0);
  }
  ctx.restore();
}

/**
 * 纯矢量绘：右上角 Switch 标志性半透明虹彩储备道具泡泡
 */
function drawReservePowerBubble(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  power: WonderSnapshot['player']['power']
): void {
  ctx.save();
  ctx.translate(cx, cy);

  // 外层虹彩微光
  const outer = ctx.createRadialGradient(-8, -8, 4, 0, 0, 28);
  outer.addColorStop(0, 'rgba(255, 255, 255, 0.46)');
  outer.addColorStop(0.65, 'rgba(186, 230, 253, 0.24)');
  outer.addColorStop(1, 'rgba(192, 132, 252, 0.36)');
  ctx.fillStyle = outer;
  ctx.beginPath();
  ctx.arc(0, 0, 26, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // 泡泡内的当前形态小道具矢量图
  if (power === 'elephant') {
    ctx.fillStyle = '#0ea5e9';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(-1, 2, 9.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f9a8d4';
    ctx.beginPath();
    ctx.arc(7, -1, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4ade80';
    ctx.beginPath();
    ctx.ellipse(-2, -9, 5, 2.8, -0.35, 0, Math.PI * 2);
    ctx.fill();
  } else if (power === 'fire') {
    ctx.fillStyle = '#16a34a';
    ctx.fillRect(-2, 3, 4, 8);
    ctx.fillStyle = '#f97316';
    ctx.strokeStyle = '#7c2d12';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(0, -3, 10, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.ellipse(0, -3, 5.5, 3.6, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (power === 'super') {
    ctx.fillStyle = '#fef3c7';
    roundRectPath(ctx, -6, 0, 12, 9, 4);
    ctx.fill();
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(0, 0, 10, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-4.5, -4, 2.5, 0, Math.PI * 2);
    ctx.arc(4.5, -4, 2.5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // 小马力欧时展示清晰带 M 字的小红鸭舌帽
    ctx.fillStyle = '#e60012';
    ctx.strokeStyle = '#7f1d1d';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(-0.5, 2.5, 10.5, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    roundRectPath(ctx, -10.5, 0.5, 23, 4.2, 2);
    ctx.fillStyle = '#9f1239';
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(2.2, -3.8, 3.8, 3.2, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#e60012';
    ctx.lineWidth = 1.15;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(0.4, -2.5);
    ctx.lineTo(0.8, -5.2);
    ctx.lineTo(2.2, -3.5);
    ctx.lineTo(3.6, -5.2);
    ctx.lineTo(4.0, -2.5);
    ctx.stroke();
  }

  // 左上双弧玻璃反光高光
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, 0, 20.5, Math.PI * 1.12, Math.PI * 1.45);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(-11, -14, 1.8, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();

  ctx.restore();
}

/**
 * 纯矢量绘：圆形闹钟徽标
 */
function drawHudClockIcon(ctx: CanvasRenderingContext2D, cx: number, cy: number, urgent: boolean): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = urgent ? '#ffe4e6' : '#fef9c3';
  ctx.strokeStyle = urgent ? '#9f1239' : '#0f172a';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 时针与分针
  ctx.strokeStyle = urgent ? '#e11d48' : '#0f172a';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -5);
  ctx.moveTo(0, 0);
  ctx.lineTo(4, 2);
  ctx.stroke();
  ctx.restore();
}

/**
 * 渲染正版《惊奇》无黑底通透矢量 HUD + 剧场惊奇飘带
 */
export function drawWonderHud(ctx: CanvasRenderingContext2D, snap: WonderSnapshot): void {
  const badgeNames: Record<WonderBadge, string> = {
    parachute: '滑翔伞',
    float_high: '浮力跳',
    magnet: '吸金磁',
  };

  ctx.save();
  // --- 1. 左上角通透主力区 ---
  // 马力欧 3/4 头像 + ×生命
  drawMarioPortrait(ctx, 30, 26, 1.0);
  drawOutlinedText(ctx, `×${snap.lives}`, 49, 27, {
    font: '900 17px "Nunito", system-ui, sans-serif',
    fill: '#ffffff',
    stroke: '#0f172a',
    lineWidth: 4.5,
  });

  // 金花币 + 数量
  drawHudGoldCoin(ctx, 108, 26);
  drawOutlinedText(ctx, String(snap.coins).padStart(2, '0'), 124, 27, {
    font: '900 17px "Nunito", system-ui, sans-serif',
    fill: '#fef08a',
    stroke: '#78350f',
    lineWidth: 4.2,
  });

  // 3 枚大紫花币槽
  for (let i = 0; i < 3; i++) {
    drawHudPurpleFlowerCoin(ctx, 178 + i * 28, 26, Boolean(snap.purpleCoinsCollected[i]));
  }

  // --- 左上次行：当前徽章圆盾 + 惊奇种子 ---
  drawHudBadgeMedal(ctx, 30, 58, snap.badge);
  drawOutlinedText(ctx, badgeNames[snap.badge], 48, 58, {
    font: '800 12.5px "Nunito", system-ui, "PingFang SC", sans-serif',
    fill: '#ffffff',
    stroke: '#0f172a',
    lineWidth: 3.5,
  });

  drawHudWonderSeed(ctx, 114, 58, snap.wonderSeedCollected);
  drawOutlinedText(ctx, snap.wonderSeedCollected ? '1/1' : '0/1', 129, 58.5, {
    font: '800 12.5px "Nunito", system-ui, sans-serif',
    fill: snap.wonderSeedCollected ? '#67e8f9' : '#e2e8f0',
    stroke: '#0f172a',
    lineWidth: 3.5,
  });

  // --- 2. 右上角通透区：关卡名 + 时间 + 分数 + 储备泡泡 ---
  const bubbleCx = VIEW_W - 40;
  const bubbleCy = 38;
  drawReservePowerBubble(ctx, bubbleCx, bubbleCy, snap.player.power);

  // 关卡小标签胶囊
  roundRectPath(ctx, VIEW_W - 228, 15, 58, 22, 11);
  ctx.fillStyle = snap.wonderActive ? 'rgba(147, 51, 234, 0.85)' : 'rgba(15, 23, 42, 0.48)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  drawOutlinedText(ctx, snap.worldLabel, VIEW_W - 199, 26.5, {
    font: '900 12px "Nunito", system-ui, sans-serif',
    fill: '#ffffff',
    lineWidth: 0,
    shadowOffsetY: 0,
    align: 'center',
  });

  // 矢量圆形表盘闹钟 + 时间
  const urgent = snap.time <= 100;
  drawHudClockIcon(ctx, VIEW_W - 148, 26, urgent);
  drawOutlinedText(ctx, `${snap.time}`, VIEW_W - 82, 27, {
    font: '900 17px "Nunito", system-ui, sans-serif',
    fill: urgent ? '#fda4af' : '#ffffff',
    stroke: urgent ? '#881337' : '#0f172a',
    lineWidth: 4.5,
    align: 'right',
  });

  // 精致得分（紧贴时间下方，右对齐靠近泡泡）
  drawOutlinedText(ctx, `PTS ${String(snap.score).padStart(6, '0')}`, VIEW_W - 82, 54, {
    font: '800 12.5px "Nunito", system-ui, sans-serif',
    fill: '#fde047',
    stroke: '#0f172a',
    lineWidth: 3.5,
    align: 'right',
  });

  // --- 3. 剧场级倾斜虹彩惊奇飘带 ---
  // SP-1 节拍状态指示胶囊（实时显示红/蓝激活态与切换倒数进度）
  if (snap.theme === 'special' || snap.wonderEffect === 'rhythm_frenzy') {
    const isRed = snap.beatPhase === 'red';
    const warn = snap.beatTimeLeft <= 0.45 && Math.floor(snap.tick / 4) % 2 === 0;
    ctx.save();
    roundRectPath(ctx, 18, 82, 166, 26, 13);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.fill();
    ctx.strokeStyle = warn ? '#ffffff' : isRed ? '#fb7185' : '#38bdf8';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // 红/蓝指示灯双圆点
    ctx.fillStyle = isRed ? '#f43f5e' : 'rgba(244, 63, 94, 0.24)';
    ctx.beginPath();
    ctx.arc(34, 95, isRed ? 6 : 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = !isRed ? '#38bdf8' : 'rgba(56, 189, 248, 0.24)';
    ctx.beginPath();
    ctx.arc(50, 95, !isRed ? 6 : 4.5, 0, Math.PI * 2);
    ctx.fill();

    drawOutlinedText(
      ctx,
      `${isRed ? '红拍' : '蓝拍'} ${snap.beatTimeLeft.toFixed(1)}s`,
      64,
      96,
      {
        font: '800 11.5px "Nunito", system-ui, "PingFang SC", sans-serif',
        fill: warn ? '#fef08a' : '#f8fafc',
        stroke: '#0f172a',
        lineWidth: 3,
      }
    );

    // 迷你进度条
    roundRectPath(ctx, 132, 91, 42, 8, 4);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.fill();
    const fillW = Math.max(4, 42 * (1 - snap.beatProgress));
    roundRectPath(ctx, 132, 91, fillW, 8, 4);
    ctx.fillStyle = isRed ? '#fb7185' : '#38bdf8';
    ctx.fill();
    ctx.restore();
  }

  if (snap.wonderActive) {
    const label =
      snap.wonderEffect === 'crawling_pipes'
        ? '惊奇时刻：活水管大游行！'
        : snap.wonderEffect === 'bulrush_stampede'
          ? '惊奇时刻：狂奔牦牛大拆迁！'
          : snap.wonderEffect === 'rhythm_frenzy'
            ? '惊奇时刻：节拍微重狂欢！'
            : '惊奇时刻：星夜失重漂浮！';

    ctx.save();
    ctx.translate(VIEW_W * 0.5, 32);
    ctx.rotate(-0.025 + Math.sin(snap.tick * 0.08) * 0.012);

    const ribbonGrad = ctx.createLinearGradient(-130, 0, 130, 0);
    ribbonGrad.addColorStop(0, '#db2777');
    ribbonGrad.addColorStop(0.5, '#7c3aed');
    ribbonGrad.addColorStop(1, '#0284c7');

    roundRectPath(ctx, -138, -16, 276, 32, 16);
    ctx.fillStyle = ribbonGrad;
    ctx.fill();
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    drawSparkleStar(ctx, -118, 0, 6.5, '#fef08a', snap.tick * 0.06);
    drawMusicNote(ctx, 118, 1, 13, '#fef08a', false);

    drawOutlinedText(ctx, label, 0, 1, {
      font: '900 13.5px "Nunito", system-ui, "PingFang SC", sans-serif',
      fill: '#ffffff',
      stroke: '#3b0764',
      lineWidth: 3.2,
      shadowOffsetY: 1,
      align: 'center',
    });
    ctx.restore();
  }

  ctx.restore();
}

/**
 * 轻盈磨砂 AI 视线轨迹与状态药丸（不笨重、不遮挡画面）
 */
export function drawWonderAiOverlay(
  ctx: CanvasRenderingContext2D,
  ai: WonderAiOverlayState,
  camX: number
): void {
  if (ai.arc && ai.arc.length > 0) {
    ctx.save();
    for (let i = 0; i < ai.arc.length; i++) {
      const pt = ai.arc[i];
      ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
      ctx.strokeStyle = 'rgba(2, 132, 199, 0.85)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(pt.x - camX, pt.y, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  if (ai.targetX !== undefined && ai.targetY !== undefined) {
    const tx = ai.targetX - camX;
    const ty = ai.targetY;
    ctx.save();
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(tx, ty, 7, 0, Math.PI * 2);
    ctx.moveTo(tx - 11, ty);
    ctx.lineTo(tx - 5, ty);
    ctx.moveTo(tx + 5, ty);
    ctx.lineTo(tx + 11, ty);
    ctx.moveTo(tx, ty - 11);
    ctx.lineTo(tx, ty - 5);
    ctx.moveTo(tx, ty + 5);
    ctx.lineTo(tx, ty + 11);
    ctx.stroke();
    ctx.restore();
  }

  // 左下角轻盈磨砂白胶囊
  ctx.save();
  const text = `${ai.botName} · ${ai.label || '探索中'}`;
  ctx.font = '800 11.5px "Nunito", system-ui, "PingFang SC", sans-serif';
  const tw = Math.min(310, Math.max(150, ctx.measureText(text).width + 44));
  roundRectPath(ctx, 14, VIEW_H - 36, tw, 24, 12);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(2, 132, 199, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // 矢量小机器人指示点
  ctx.fillStyle = '#16a34a';
  ctx.beginPath();
  ctx.arc(27, VIEW_H - 24, 4.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#0f172a';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 38, VIEW_H - 23.5, tw - 48);
  ctx.restore();
}

/**
 * 明朗无黑框标题画面（完整展示花朵王国实景，居中立体艺术字 Logo + 任天堂红白启动胶囊）
 */
export function renderWonderTitleOverlay(ctx: CanvasRenderingContext2D, snap: WonderSnapshot): void {
  const pulse = Math.sin(snap.tick * 0.08);
  const logoY = 175 + pulse * 3;

  ctx.save();
  // 背景柔和顶弧彩带（极轻盈、不遮挡实景地形和角色）
  const pillGrad = ctx.createLinearGradient(VIEW_W * 0.5 - 155, 0, VIEW_W * 0.5 + 155, 0);
  pillGrad.addColorStop(0, '#0284c7');
  pillGrad.addColorStop(0.5, '#7c3aed');
  pillGrad.addColorStop(1, '#e60012');
  roundRectPath(ctx, VIEW_W * 0.5 - 150, logoY - 62, 300, 26, 13);
  ctx.fillStyle = pillGrad;
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.stroke();

  drawOutlinedText(ctx, 'SUPER MARIO BROS. WONDER', VIEW_W * 0.5, logoY - 48.5, {
    font: '900 12.5px "Nunito", system-ui, sans-serif',
    fill: '#ffffff',
    lineWidth: 0,
    shadowOffsetY: 0,
    align: 'center',
  });

  // 主标题立体厚描边大字
  const titleGrad = ctx.createLinearGradient(0, logoY - 26, 0, logoY + 26);
  titleGrad.addColorStop(0, '#ffffff');
  titleGrad.addColorStop(0.55, '#fef08a');
  titleGrad.addColorStop(1, '#f59e0b');
  drawOutlinedText(ctx, '超级马力欧兄弟 · 惊奇', VIEW_W * 0.5, logoY + 2, {
    font: '900 40px "Nunito", system-ui, "PingFang SC", sans-serif',
    fill: titleGrad,
    stroke: '#1e1b4b',
    lineWidth: 7.5,
    shadowOffsetY: 4,
    shadowColor: 'rgba(15, 23, 42, 0.55)',
    align: 'center',
  });

  // Logo 两侧小星芒点缀
  drawSparkleStar(ctx, VIEW_W * 0.5 - 230, logoY - 6, 9, '#fef08a', snap.tick * 0.04);
  drawSparkleStar(ctx, VIEW_W * 0.5 + 230, logoY - 6, 9, '#67e8f9', -snap.tick * 0.04);

  // 底部任天堂红白立体「开始冒险」脉冲胶囊
  const btnScale = 1 + pulse * 0.025;
  ctx.save();
  ctx.translate(VIEW_W * 0.5, 268);
  ctx.scale(btnScale, btnScale);

  // 按钮底影
  roundRectPath(ctx, -182, -18, 364, 42, 21);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
  ctx.fill();

  const btnGrad = ctx.createLinearGradient(0, -21, 0, 21);
  btnGrad.addColorStop(0, '#ff4d5a');
  btnGrad.addColorStop(1, '#dc2626');
  roundRectPath(ctx, -182, -21, 364, 42, 21);
  ctx.fillStyle = btnGrad;
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.6;
  ctx.stroke();

  drawOutlinedText(ctx, '按 Space / 点击开始冒险   ·   按 T 开启 AI 托管', 0, 0.5, {
    font: '800 13.5px "Nunito", system-ui, "PingFang SC", sans-serif',
    fill: '#ffffff',
    stroke: '#7f1d1d',
    lineWidth: 2,
    shadowOffsetY: 0,
    align: 'center',
  });
  ctx.restore();

  ctx.restore();
}

/**
 * 任天堂明快斜纹波点 + 奶油立体名牌过场卡片
 */
export function renderWonderStageIntro(ctx: CanvasRenderingContext2D, snap: WonderSnapshot): void {
  const grad = ctx.createLinearGradient(0, 0, VIEW_W, VIEW_H);
  if (snap.theme === 'sunset') {
    grad.addColorStop(0, '#be185d');
    grad.addColorStop(1, '#ea580c');
  } else if (snap.theme === 'sky') {
    grad.addColorStop(0, '#0284c7');
    grad.addColorStop(1, '#4f46e5');
  } else if (snap.theme === 'special') {
    grad.addColorStop(0, '#312e81');
    grad.addColorStop(1, '#a21caf');
  } else {
    grad.addColorStop(0, '#e60012');
    grad.addColorStop(1, '#f97316');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // 装饰波点纹理
  ctx.save();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
  for (let y = 24; y < VIEW_H; y += 56) {
    for (let x = ((y / 56) % 2) * 28; x < VIEW_W; x += 56) {
      ctx.beginPath();
      ctx.arc(x, y, 10, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // 中央奶油白圆角立体卡片
  ctx.save();
  roundRectPath(ctx, VIEW_W * 0.5 - 265, 138, 530, 264, 28);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.24)';
  ctx.fill();

  roundRectPath(ctx, VIEW_W * 0.5 - 265, 130, 530, 264, 28);
  ctx.fillStyle = '#fffdf7';
  ctx.fill();
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 4;
  ctx.stroke();

  drawOutlinedText(ctx, 'FLOWER KINGDOM · WORLD', VIEW_W * 0.5, 172, {
    font: '900 13px "Nunito", system-ui, sans-serif',
    fill: '#0284c7',
    lineWidth: 0,
    shadowOffsetY: 0,
    align: 'center',
  });

  drawOutlinedText(ctx, `${snap.worldLabel}   ${snap.levelTitle}`, VIEW_W * 0.5, 224, {
    font: '900 34px "Nunito", system-ui, "PingFang SC", sans-serif',
    fill: '#0f172a',
    lineWidth: 0,
    shadowOffsetY: 0,
    align: 'center',
  });

  // 分隔线
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(VIEW_W * 0.5 - 150, 268);
  ctx.lineTo(VIEW_W * 0.5 + 150, 268);
  ctx.stroke();

  // 头像 + 生命 + 当前徽章
  drawMarioPortrait(ctx, VIEW_W * 0.5 - 88, 322, 1.35);
  drawOutlinedText(ctx, `× ${snap.lives}`, VIEW_W * 0.5 - 56, 324, {
    font: '900 24px "Nunito", system-ui, sans-serif',
    fill: '#e60012',
    lineWidth: 0,
    shadowOffsetY: 0,
    align: 'left',
  });

  drawHudBadgeMedal(ctx, VIEW_W * 0.5 + 62, 322, snap.badge);
  const badgeText =
    snap.badge === 'parachute' ? '滑翔伞' : snap.badge === 'float_high' ? '浮力跳' : '吸金磁';
  drawOutlinedText(ctx, badgeText, VIEW_W * 0.5 + 84, 324, {
    font: '800 16px "Nunito", system-ui, "PingFang SC", sans-serif',
    fill: '#334155',
    lineWidth: 0,
    shadowOffsetY: 0,
    align: 'left',
  });

  ctx.restore();
}

export function renderWonderVictoryOverlay(ctx: CanvasRenderingContext2D, snap: WonderSnapshot): void {
  ctx.save();
  roundRectPath(ctx, VIEW_W * 0.5 - 275, 146, 550, 224, 28);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
  ctx.fill();

  roundRectPath(ctx, VIEW_W * 0.5 - 275, 138, 550, 224, 28);
  ctx.fillStyle = '#fffdf7';
  ctx.fill();
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 4.5;
  ctx.stroke();

  drawSparkleStar(ctx, VIEW_W * 0.5 - 210, 186, 10, '#f59e0b', snap.tick * 0.05);
  drawSparkleStar(ctx, VIEW_W * 0.5 + 210, 186, 10, '#38bdf8', -snap.tick * 0.05);

  drawOutlinedText(ctx, '花王国全 4 关通关！WONDER CLEAR!', VIEW_W * 0.5, 198, {
    font: '900 28px "Nunito", system-ui, "PingFang SC", sans-serif',
    fill: '#e60012',
    stroke: '#ffffff',
    lineWidth: 2,
    shadowOffsetY: 0,
    align: 'center',
  });

  drawOutlinedText(ctx, `总得分：${snap.score}   ·   金币：${snap.coins}`, VIEW_W * 0.5, 254, {
    font: '800 20px "Nunito", system-ui, "PingFang SC", sans-serif',
    fill: '#0284c7',
    lineWidth: 0,
    shadowOffsetY: 0,
    align: 'center',
  });

  drawOutlinedText(ctx, '可切换任意徽章或修改 AI 脚本挑战更高分与更快通关！', VIEW_W * 0.5, 308, {
    font: '700 14px "Nunito", system-ui, "PingFang SC", sans-serif',
    fill: '#475569',
    lineWidth: 0,
    shadowOffsetY: 0,
    align: 'center',
  });
  ctx.restore();
}

export function renderWonderGameOver(ctx: CanvasRenderingContext2D, snap: WonderSnapshot): void {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, '#1e1b4b');
  grad.addColorStop(1, '#0f172a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  drawOutlinedText(ctx, 'GAME OVER', VIEW_W * 0.5, 232, {
    font: '900 50px "Nunito", system-ui, sans-serif',
    fill: '#fb7185',
    stroke: '#ffffff',
    lineWidth: 4,
    shadowOffsetY: 4,
    align: 'center',
  });

  drawOutlinedText(ctx, `最终得分 ${snap.score} · 点击「重开」再次挑战`, VIEW_W * 0.5, 298, {
    font: '700 17px "Nunito", system-ui, "PingFang SC", sans-serif',
    fill: '#e2e8f0',
    lineWidth: 0,
    shadowOffsetY: 0,
    align: 'center',
  });
}
