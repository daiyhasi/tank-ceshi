import { VIEW_W } from '../constants';
import { WonderEnemy, WonderSnapshot } from '../types';
import { MarioAnimPose } from './marioAnimator';
import { drawMarioSprite } from './marioSprite';
import { drawContactShadow, drawMusicNote, drawOutlinedText, roundRectPath } from './primitives';

/**
 * 管道食人花（斑点圆头 + 厚白锯齿唇 + 双叶花茎）
 */
export function drawPiranhaPlant(
  ctx: CanvasRenderingContext2D,
  e: WonderEnemy,
  camX: number
): void {
  const sx = e.x - camX;
  const baseY = e.piranhaBaseY ?? e.y;
  if (sx < -40 || sx > VIEW_W + 40 || e.y >= baseY) return;

  ctx.save();
  ctx.beginPath();
  ctx.rect(sx - 10, baseY - 58, e.w + 20, 58);
  ctx.clip();

  const cx = sx + e.w * 0.5;
  // 花茎 + 双叶
  ctx.fillStyle = '#16a34a';
  ctx.strokeStyle = '#064e3b';
  ctx.lineWidth = 1.6;
  roundRectPath(ctx, cx - 4.5, e.y + 18, 9, 32, 3);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#4ade80';
  ctx.beginPath();
  ctx.ellipse(cx - 9, e.y + 29, 7, 3.6, -0.45, 0, Math.PI * 2);
  ctx.ellipse(cx + 9, e.y + 27, 7, 3.6, 0.45, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 红艳圆球花头 + 白点
  const headGrad = ctx.createRadialGradient(cx - 4, e.y + 10, 2, cx, e.y + 15, 16);
  headGrad.addColorStop(0, '#fb7185');
  headGrad.addColorStop(0.55, '#e11d48');
  headGrad.addColorStop(1, '#881337');
  ctx.fillStyle = headGrad;
  ctx.strokeStyle = '#4c0519';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(cx, e.y + 15, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 白斑点
  ctx.fillStyle = '#ffffff';
  for (const [ox, oy, r] of [
    [-7, -5, 3.2],
    [6, -6, 2.8],
    [-2, -10, 2.2],
    [7, 3, 2.4],
  ]) {
    ctx.beginPath();
    ctx.arc(cx + ox, e.y + 15 + oy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 厚白大嘴与利齿
  const mouthOpen = e.piranhaPhase === 'open' ? 0.42 : 0.22;
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#4c0519';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(cx, e.y + 15, 13, 6.5, 0, Math.PI * (1 - mouthOpen), Math.PI * mouthOpen);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(cx - 10, e.y + 12);
  ctx.lineTo(cx - 6, e.y + 16);
  ctx.lineTo(cx - 2, e.y + 12);
  ctx.lineTo(cx + 2, e.y + 16);
  ctx.lineTo(cx + 6, e.y + 12);
  ctx.lineTo(cx + 10, e.y + 16);
  ctx.stroke();

  ctx.restore();
}

/**
 * 绘制各类型怪物（板栗仔、慢慢龟、跳跳花、狂奔牦牛）
 */
export function drawWonderEnemy(
  ctx: CanvasRenderingContext2D,
  e: WonderEnemy,
  camX: number,
  tick: number
): void {
  const sx = e.x - camX;
  if (sx + e.w < -44 || sx > VIEW_W + 44) return;

  ctx.save();
  if (e.vy === 0 && e.squishTimer <= 0) {
    drawContactShadow(ctx, sx + e.w * 0.5, e.y + e.h + 1, e.w * 0.44, 3.8, 0.24);
  }

  if (e.kind === 'goomba') {
    const squished = e.squishTimer > 0;
    const sy = squished ? e.y + 17 : e.y;
    const sh = squished ? 13 : e.h;

    if (!squished) {
      const step = Math.sin(tick * 0.24 + e.id) * 2.5;
      ctx.fillStyle = '#451a03';
      ctx.strokeStyle = '#1c0a00';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(sx + 8.5, sy + sh - 3.5 + step, 6, 4.2, -0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(sx + e.w - 8.5, sy + sh - 3.5 - step, 6, 4.2, 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 奶油小躯干
      ctx.fillStyle = '#fde68a';
      ctx.strokeStyle = '#78350f';
      roundRectPath(ctx, sx + 6, sy + sh * 0.5, e.w - 12, sh * 0.4, 6);
      ctx.fill();
      ctx.stroke();
    }

    // 栗子伞帽头部
    const capGrad = ctx.createRadialGradient(
      sx + e.w * 0.4,
      sy + 6,
      2,
      sx + e.w * 0.5,
      sy + sh * 0.36,
      16
    );
    capGrad.addColorStop(0, '#d97706');
    capGrad.addColorStop(0.65, '#92400e');
    capGrad.addColorStop(1, '#5c2607');
    ctx.fillStyle = capGrad;
    ctx.strokeStyle = '#3b1502';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(sx + 2, sy + sh * 0.64);
    ctx.quadraticCurveTo(sx - 1, sy + sh * 0.2, sx + e.w * 0.5, sy);
    ctx.quadraticCurveTo(sx + e.w + 1, sy + sh * 0.2, sx + e.w - 2, sy + sh * 0.64);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (!squished) {
      // 白眼 + 怒八字眉 + 小尖牙
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(sx + 10.5, sy + 12, 3.2, 4.5, 0, 0, Math.PI * 2);
      ctx.ellipse(sx + e.w - 10.5, sy + 12, 3.2, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(sx + 11, sy + 12.5, 1.7, 0, Math.PI * 2);
      ctx.arc(sx + e.w - 11, sy + 12.5, 1.7, 0, Math.PI * 2);
      ctx.fill();
      // 怒眉
      ctx.strokeStyle = '#1c0a00';
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sx + 7, sy + 7);
      ctx.lineTo(sx + 14.5, sy + 10);
      ctx.moveTo(sx + e.w - 7, sy + 7);
      ctx.lineTo(sx + e.w - 14.5, sy + 10);
      ctx.stroke();
      // 一对小萌牙
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(sx + 9, sy + 18.5);
      ctx.lineTo(sx + 11, sy + 15.5);
      ctx.lineTo(sx + 13, sy + 18.5);
      ctx.moveTo(sx + e.w - 13, sy + 18.5);
      ctx.lineTo(sx + e.w - 11, sy + 15.5);
      ctx.lineTo(sx + e.w - 9, sy + 18.5);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  if (e.kind === 'koopa') {
    const shellGrad = ctx.createLinearGradient(sx, e.y, sx, e.y + e.h);
    shellGrad.addColorStop(0, '#4ade80');
    shellGrad.addColorStop(0.55, '#16a34a');
    shellGrad.addColorStop(1, '#14532d');

    if (e.shellState !== undefined) {
      // 缩壳形态（带白色裙边与龟壳六角纹）
      roundRectPath(ctx, sx + 1, e.y + 4, e.w - 2, e.h - 4, 12);
      ctx.fillStyle = shellGrad;
      ctx.fill();
      ctx.strokeStyle = '#052e16';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(sx + 3, e.y + e.h - 5);
      ctx.lineTo(sx + e.w - 3, e.y + e.h - 5);
      ctx.stroke();
    } else {
      // 行走慢慢龟
      const face = e.facing;
      const headX = face === 1 ? sx + e.w - 7 : sx + 7;
      // 脚鞋
      const step = Math.sin(tick * 0.24 + e.id) * 2.5;
      ctx.fillStyle = '#ea580c';
      ctx.strokeStyle = '#431407';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(sx + 9 + step, e.y + e.h - 3, 5.5, 3.8, 0, 0, Math.PI * 2);
      ctx.ellipse(sx + e.w - 9 - step, e.y + e.h - 3, 5.5, 3.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 龟壳
      roundRectPath(ctx, sx + 3, e.y + 13, e.w - 6, e.h - 17, 10);
      ctx.fillStyle = shellGrad;
      ctx.fill();
      ctx.strokeStyle = '#064e3b';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      // 白边腹甲
      ctx.fillStyle = '#fef9c3';
      ctx.fillRect(sx + 4, e.y + e.h - 10, e.w - 8, 4.5);

      // 嫩黄龟头
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = '#713f12';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(headX, e.y + 11, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(headX + face * 2.5, e.y + 9.5, 2.8, 3.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(headX + face * 3.2, e.y + 9.5, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  if (e.kind === 'hoppycat') {
    const sy = e.squishTimer > 0 ? e.y + 18 : e.y;
    const sh = e.squishTimer > 0 ? 12 : e.h - 12;
    const cx = sx + e.w * 0.5;

    // 蓝青色弹性小身躯
    const bodyGrad = ctx.createLinearGradient(sx, sy + 10, sx, sy + e.h);
    bodyGrad.addColorStop(0, '#22d3ee');
    bodyGrad.addColorStop(1, '#0891b2');
    roundRectPath(ctx, sx + 4, sy + 11, e.w - 8, sh, 10);
    ctx.fillStyle = bodyGrad;
    ctx.fill();
    ctx.strokeStyle = '#155e75';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // 头顶盛开鲜橙 5 瓣花冠
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#fb923c' : '#f97316';
      ctx.strokeStyle = '#9a3412';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(sx + 6 + i * 6.5, sy + 7, 6.2, 7.5, (i - 1.5) * 0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 呆萌大白眼
    for (const ex of [cx - 5.5, cx + 5.5]) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex, sy + 18.5, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(ex, sy + 18.5, 1.9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  if (e.kind === 'bulrush') {
    const charging = Math.abs(e.vx) > 130;
    const bob = charging ? Math.sin(tick * 0.55) * 2.5 : Math.sin(tick * 0.16) * 1;
    const face = e.facing >= 0 ? 1 : -1;

    // 四蹄踏地
    const stride = charging ? Math.sin(tick * 0.65) * 5 : Math.sin(tick * 0.2) * 2;
    ctx.fillStyle = '#271206';
    roundRectPath(ctx, sx + 6 + stride, e.y + e.h - 7 + bob, 9, 7, 3);
    ctx.fill();
    roundRectPath(ctx, sx + e.w - 16 - stride, e.y + e.h - 7 + bob, 9, 7, 3);
    ctx.fill();

    // 壮硕赤褐身躯
    const furGrad = ctx.createLinearGradient(sx, e.y, sx, e.y + e.h);
    furGrad.addColorStop(0, '#b45309');
    furGrad.addColorStop(0.55, '#7c2d12');
    furGrad.addColorStop(1, '#451a03');
    roundRectPath(ctx, sx, e.y + 4 + bob, e.w, e.h - 8, 13);
    ctx.fillStyle = furGrad;
    ctx.fill();
    ctx.strokeStyle = '#271206';
    ctx.lineWidth = 2;
    ctx.stroke();

    // 蓬松深黑棕鬃毛头部
    const headX = face === 1 ? sx + e.w - 20 : sx;
    roundRectPath(ctx, headX, e.y + 3 + bob, 20, 23, 8);
    ctx.fillStyle = '#3b1506';
    ctx.fill();
    ctx.stroke();

    // 尖锐象牙弯角
    const hornX = face === 1 ? sx + e.w - 4 : sx + 4;
    ctx.strokeStyle = '#fef9c3';
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(hornX, e.y + 9 + bob, 9.5, Math.PI * 0.9, Math.PI * 1.95);
    ctx.stroke();

    // 怒眼 + 金鼻环
    ctx.fillStyle = charging ? '#fb7185' : '#fef08a';
    ctx.beginPath();
    ctx.arc(face === 1 ? sx + e.w - 7 : sx + 7, e.y + 13 + bob, 2.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(face === 1 ? sx + e.w - 1 : sx + 1, e.y + 21 + bob, 3.6, 0, Math.PI * 2);
    ctx.stroke();

    if (charging) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      const tailX = face === 1 ? sx - 6 : sx + e.w + 6;
      const dir = -face;
      ctx.moveTo(tailX, e.y + 12);
      ctx.lineTo(tailX + dir * 18, e.y + 12);
      ctx.moveTo(tailX, e.y + 23);
      ctx.lineTo(tailX + dir * 24, e.y + 23);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/**
 * 精绘马力欧本体（含标准、超级、火焰、滑翔伞、贴墙蹬墙与大象变身形态）
 */
export function drawWonderMario(
  ctx: CanvasRenderingContext2D,
  snap: WonderSnapshot,
  camX: number,
  animPose?: MarioAnimPose
): void {
  drawMarioSprite(ctx, snap, camX, animPose);
}

/**
 * 火球、粒子与浮空加分文字
 */
export function drawEffectsAndParticles(
  ctx: CanvasRenderingContext2D,
  snap: WonderSnapshot,
  camX: number
): void {
  // 火球
  for (const fb of snap.fireballs) {
    const sx = fb.x - camX;
    ctx.save();
    const grad = ctx.createRadialGradient(sx + 7, fb.y + 7, 1, sx + 7, fb.y + 7, 11);
    grad.addColorStop(0, '#fef9c3');
    grad.addColorStop(0.45, '#fb923c');
    grad.addColorStop(0.8, '#ef4444');
    grad.addColorStop(1, 'rgba(239, 68, 68, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(sx + 7, fb.y + 7, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 粒子
  for (const pt of snap.particles) {
    const sx = pt.x - camX;
    ctx.save();
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = pt.color;
    if (pt.kind === 'note') {
      drawMusicNote(ctx, sx, pt.y, 13, pt.color, false);
    } else if (pt.kind === 'confetti') {
      ctx.translate(sx, pt.y);
      ctx.rotate(pt.life * 8);
      roundRectPath(ctx, -pt.size * 0.5, -pt.size * 0.3, pt.size, pt.size * 0.6, 1.5);
      ctx.fill();
    } else if (pt.kind === 'dust') {
      const progress = 1 - Math.max(0, pt.life / pt.maxLife);
      const radius = pt.size * (0.45 + progress * 0.65);
      ctx.globalAlpha = Math.max(0, (pt.life / pt.maxLife) * 0.78);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(sx, pt.y, radius, 0, Math.PI * 2);
      ctx.arc(sx + radius * 0.52, pt.y + radius * 0.16, radius * 0.68, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(sx, pt.y, pt.size * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 圆润粗描边浮空加分
  for (const ft of snap.floatingTexts) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, ft.life * 2);
    drawOutlinedText(ctx, ft.text, ft.x - camX, ft.y, {
      font: '900 16px "Nunito", system-ui, sans-serif',
      fill: ft.color,
      stroke: '#0f172a',
      lineWidth: 4,
      shadowOffsetY: 1.5,
      align: 'center',
    });
    ctx.restore();
  }
}

/**
 * 绘制 Switch《惊奇》高清旋转火焰杆（金属铆钉轴座 + 双层火焰光束 + 动态火舌火球）
 */
export function drawWonderFireBars(
  ctx: CanvasRenderingContext2D,
  snap: WonderSnapshot,
  camX: number
): void {
  const bars = snap.fireBars;
  if (!bars || bars.length === 0) return;

  // 统计同一轴心上的火杆数量，用于渲染 SMM2 招牌“同轴套娃双火杆”识别环并去重底盘绘制
  const pivotCounts = new Map<string, number>();
  for (const fb of bars) {
    const key = `${Math.round(fb.pivotX)},${Math.round(fb.pivotY)}`;
    pivotCounts.set(key, (pivotCounts.get(key) ?? 0) + 1);
  }
  const drawnHubs = new Set<string>();

  for (const fb of bars) {
    const px = fb.pivotX - camX;
    const py = fb.pivotY;
    const armLen = Math.max(0, fb.balls - 1) * fb.spacing;
    const maxR = armLen + 26;
    if (px + maxR < -24 || px - maxR > VIEW_W + 24) continue;

    const mode = fb.mode ?? 'steady';
    const multVal = fb.currentSpeedMult ?? 1;
    const absMult = Math.abs(multVal);
    const isSlowCharge = mode !== 'steady' && absMult < 0.55;
    const isFastSlash = mode !== 'steady' && absMult >= 1.45;
    const isWindupTip = mode !== 'steady' && absMult < 0.25;
    const spinSign = Math.sign(fb.angularSpeed * (multVal || 1)) || 1;
    const key = `${Math.round(fb.pivotX)},${Math.round(fb.pivotY)}`;
    const isStacked = (pivotCounts.get(key) ?? 1) >= 2;

    ctx.save();

    // 0. pendulum 回马枪摆动扇形虚线警示区
    if (mode === 'pendulum' && armLen > 12) {
      const base = fb.baseAngle ?? 0;
      const arc = fb.swingArc ?? 1.2;
      ctx.save();
      ctx.strokeStyle = isFastSlash ? 'rgba(56, 189, 248, 0.55)' : 'rgba(250, 204, 21, 0.42)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.arc(px, py, armLen, base - arc, base + arc);
      ctx.stroke();
      ctx.setLineDash([]);
      for (const boundA of [base - arc, base + arc]) {
        const bx = px + Math.cos(boundA) * armLen;
        const by = py + Math.sin(boundA) * armLen;
        ctx.fillStyle = 'rgba(250, 204, 21, 0.75)';
        ctx.beginPath();
        ctx.arc(bx, by, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 1. 旋转金属转轴底盘（同轴套娃只在第一次绘制底盘与外框警示环）
    if (!drawnHubs.has(key)) {
      drawnHubs.add(key);
      if (isSlowCharge) {
        const pulse = 15 + Math.sin(snap.tick * 0.35) * 3.5;
        ctx.strokeStyle = isWindupTip ? 'rgba(56, 189, 248, 0.88)' : 'rgba(248, 113, 113, 0.78)';
        ctx.lineWidth = isWindupTip ? 2.6 : 1.8;
        ctx.beginPath();
        ctx.arc(px, py, pulse, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (isStacked) {
        ctx.strokeStyle = '#c084fc';
        ctx.lineWidth = 2.4;
        roundRectPath(ctx, px - 14, py - 14, 28, 28, 7);
        ctx.stroke();
      }

      roundRectPath(ctx, px - 11, py - 11, 22, 22, 5);
      const hubGrad = ctx.createLinearGradient(px - 11, py - 11, px + 11, py + 11);
      hubGrad.addColorStop(0, '#475569');
      hubGrad.addColorStop(1, '#0f172a');
      ctx.fillStyle = hubGrad;
      ctx.fill();
      ctx.strokeStyle = isFastSlash
        ? '#38bdf8'
        : isStacked
          ? '#facc15'
          : snap.wonderActive
            ? '#e879f9'
            : '#f97316';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // 四角小铆钉
      ctx.fillStyle = isWindupTip ? '#38bdf8' : '#cbd5e1';
      for (const [rx, ry] of [
        [px - 7, py - 7],
        [px + 7, py - 7],
        [px - 7, py + 7],
        [px + 7, py + 7],
      ]) {
        ctx.beginPath();
        ctx.arc(rx, ry, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 2. 逐条火臂绘制（含快刀刀光残影）与三态火球节点
    for (let arm = 0; arm < fb.arms; arm++) {
      const armAngle = fb.angle + (arm * Math.PI * 2) / fb.arms;
      const cosA = Math.cos(armAngle);
      const sinA = Math.sin(armAngle);
      const tailX = px + cosA * armLen;
      const tailY = py + sinA * armLen;

      // 快刀暴走残影拖尾（3 层递减透明度）
      if (isFastSlash && fb.balls > 1) {
        for (let t = 3; t >= 1; t--) {
          const ghostAngle = armAngle - spinSign * 0.1 * t;
          const gCos = Math.cos(ghostAngle);
          const gSin = Math.sin(ghostAngle);
          ctx.save();
          ctx.globalAlpha = 0.28 / t;
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 8 - t * 1.4;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(px + gCos * fb.spacing * 0.6, py + gSin * fb.spacing * 0.6);
          ctx.lineTo(px + gCos * armLen, py + gSin * armLen);
          ctx.stroke();
          for (let k = 1; k < fb.balls; k++) {
            ctx.fillStyle = t === 1 ? '#e879f9' : '#38bdf8';
            ctx.beginPath();
            ctx.arc(px + gCos * k * fb.spacing, py + gSin * k * fb.spacing, 6.2 - t, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
      }

      if (fb.balls > 1) {
        ctx.lineCap = 'round';
        ctx.strokeStyle = isFastSlash
          ? 'rgba(56, 189, 248, 0.56)'
          : isSlowCharge
            ? 'rgba(220, 38, 38, 0.32)'
            : snap.wonderActive
              ? 'rgba(232, 121, 249, 0.34)'
              : 'rgba(251, 146, 60, 0.36)';
        ctx.lineWidth = isFastSlash ? 8.5 : 7;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(tailX, tailY);
        ctx.stroke();

        ctx.strokeStyle = isFastSlash
          ? 'rgba(224, 242, 254, 0.9)'
          : isSlowCharge
            ? 'rgba(253, 186, 116, 0.45)'
            : 'rgba(254, 240, 138, 0.6)';
        ctx.lineWidth = isFastSlash ? 2.8 : 2.2;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(tailX, tailY);
        ctx.stroke();
      }

      const scale = isFastSlash ? 1.12 : isSlowCharge ? 0.86 : 1;
      for (let k = 0; k < fb.balls; k++) {
        const bx = px + cosA * k * fb.spacing;
        const by = py + sinA * k * fb.spacing;
        const r = (k === 0 ? 7.2 : 8.5) * scale;

        // 外围炽热辉光
        const glowR = r + (isFastSlash ? 6.5 : 5) + Math.sin(snap.tick * 0.25 + k) * 1.2;
        const glowGrad = ctx.createRadialGradient(bx, by, 1.5, bx, by, glowR);
        glowGrad.addColorStop(0, '#ffffff');
        if (isFastSlash) {
          glowGrad.addColorStop(0.32, '#e0f2fe');
          glowGrad.addColorStop(0.65, '#38bdf8');
          glowGrad.addColorStop(0.9, 'rgba(232, 121, 249, 0.65)');
          glowGrad.addColorStop(1, 'rgba(232, 121, 249, 0)');
        } else if (isSlowCharge) {
          glowGrad.addColorStop(0.28, '#fed7aa');
          glowGrad.addColorStop(0.62, '#dc2626');
          glowGrad.addColorStop(0.9, 'rgba(153, 27, 27, 0.52)');
          glowGrad.addColorStop(1, 'rgba(153, 27, 27, 0)');
        } else {
          glowGrad.addColorStop(0.28, '#fef08a');
          glowGrad.addColorStop(0.62, '#fb923c');
          glowGrad.addColorStop(0.88, snap.wonderActive ? 'rgba(236, 72, 153, 0.55)' : 'rgba(239, 68, 68, 0.58)');
          glowGrad.addColorStop(1, 'rgba(239, 68, 68, 0)');
        }
        ctx.fillStyle = glowGrad;
        ctx.beginPath();
        ctx.arc(bx, by, glowR, 0, Math.PI * 2);
        ctx.fill();

        // 核心亮火球体 + 旋转火舌
        ctx.fillStyle = isFastSlash
          ? k === 0
            ? '#e0f2fe'
            : '#0ea5e9'
          : isSlowCharge
            ? k === 0
              ? '#fca5a5'
              : '#b91c1c'
            : k === 0
              ? '#fed7aa'
              : '#f97316';
        ctx.strokeStyle = isFastSlash ? '#4c1d95' : '#991b1b';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(bx, by, r * 0.72, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = isFastSlash ? '#ffffff' : isSlowCharge ? '#ffedd5' : '#fef9c3';
        ctx.beginPath();
        ctx.arc(bx - 1.4, by - 1.6, r * 0.36, 0, Math.PI * 2);
        ctx.fill();

        if (k > 0) {
          const swirl = snap.tick * (isFastSlash ? 0.55 : isSlowCharge ? 0.14 : 0.28) + k * 1.1;
          ctx.fillStyle = isFastSlash
            ? 'rgba(186, 230, 253, 0.92)'
            : isSlowCharge
              ? 'rgba(251, 146, 60, 0.72)'
              : 'rgba(253, 224, 71, 0.8)';
          for (let f = 0; f < 2; f++) {
            const fa = swirl + f * Math.PI;
            ctx.beginPath();
            ctx.arc(bx + Math.cos(fa) * 6.2, by + Math.sin(fa) * 6.2, isFastSlash ? 2.6 : 2.2, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }
    ctx.restore();
  }
}
