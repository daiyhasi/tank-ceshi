import { VIEW_H, VIEW_W } from '../constants';
import { WonderSnapshot, WonderTheme } from '../types';
import { drawMusicNote, drawSparkleStar, roundRectPath } from './primitives';

/**
 * 绘制带平坦底影与柔和顶光弧线的绘本卡通云
 */
function drawStorybookCloud(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  theme: WonderTheme,
  wonderFade: number
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  const shadowCol =
    wonderFade > 0.5
      ? 'rgba(139, 92, 246, 0.45)'
      : theme === 'sunset'
        ? 'rgba(251, 146, 60, 0.48)'
        : '#bae6fd';
  const bodyCol =
    wonderFade > 0.5
      ? 'rgba(243, 232, 255, 0.85)'
      : theme === 'sunset'
        ? 'rgba(255, 237, 213, 0.9)'
        : 'rgba(255, 255, 255, 0.96)';

  // 底部淡影轮廓
  ctx.fillStyle = shadowCol;
  ctx.beginPath();
  ctx.moveTo(-26, 22);
  ctx.quadraticCurveTo(-36, 22, -36, 12);
  ctx.arc(-18, 10, 18, Math.PI * 0.9, Math.PI * 1.9);
  ctx.arc(8, 2, 24, Math.PI * 1.05, Math.PI * 1.92);
  ctx.arc(36, 9, 17, Math.PI * 1.25, Math.PI * 0.25);
  ctx.quadraticCurveTo(54, 22, 42, 22);
  ctx.closePath();
  ctx.fill();

  // 主体高光蓬松云团（略上移形成立体阴影裙边）
  ctx.fillStyle = bodyCol;
  ctx.beginPath();
  ctx.moveTo(-24, 17);
  ctx.quadraticCurveTo(-34, 17, -34, 9);
  ctx.arc(-18, 8, 17, Math.PI * 0.9, Math.PI * 1.9);
  ctx.arc(8, 0, 23, Math.PI * 1.05, Math.PI * 1.92);
  ctx.arc(35, 8, 16, Math.PI * 1.25, Math.PI * 0.25);
  ctx.quadraticCurveTo(52, 17, 40, 17);
  ctx.closePath();
  ctx.fill();

  // 顶部柔美微高光
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(8, 1, 19, Math.PI * 1.18, Math.PI * 1.72);
  ctx.stroke();

  ctx.restore();
}

/**
 * 远景斜插进山丘的《惊奇》水管岩高原彩色装饰大水管
 */
function drawHorizonTiltedPipe(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  w: number,
  h: number,
  tint: 'teal' | 'coral' | 'gold'
): void {
  const palette =
    tint === 'teal'
      ? { a: 'rgba(20, 184, 166, 0.36)', b: 'rgba(153, 246, 228, 0.45)', c: 'rgba(13, 148, 136, 0.36)' }
      : tint === 'coral'
        ? { a: 'rgba(244, 114, 182, 0.34)', b: 'rgba(251, 207, 232, 0.42)', c: 'rgba(219, 39, 119, 0.34)' }
        : { a: 'rgba(234, 179, 8, 0.34)', b: 'rgba(254, 240, 138, 0.42)', c: 'rgba(202, 138, 4, 0.34)' };

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, palette.a);
  grad.addColorStop(0.32, palette.b);
  grad.addColorStop(1, palette.c);
  ctx.fillStyle = grad;
  roundRectPath(ctx, 4, 12, w - 8, h, 4);
  ctx.fill();
  roundRectPath(ctx, 0, 0, w, 16, 5);
  ctx.fill();
  ctx.restore();
}

/**
 * 绘制马力欧圆润山丘（带受光亮边、斑点与顶部树丛点缀）
 */
function drawClassicHill(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  halfW: number,
  height: number,
  fillTop: string,
  fillBottom: string,
  rimColor: string,
  spotColor: string,
  seed: number
): void {
  ctx.save();
  const topY = baseY - height;
  const grad = ctx.createLinearGradient(0, topY, 0, baseY);
  grad.addColorStop(0, fillTop);
  grad.addColorStop(1, fillBottom);

  ctx.beginPath();
  ctx.moveTo(cx - halfW, baseY);
  ctx.bezierCurveTo(
    cx - halfW * 0.72,
    baseY,
    cx - halfW * 0.52,
    topY,
    cx,
    topY
  );
  ctx.bezierCurveTo(
    cx + halfW * 0.52,
    topY,
    cx + halfW * 0.72,
    baseY,
    cx + halfW,
    baseY
  );
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  // 裁剪在山丘内部：先沿山丘轮廓描受光高光亮边，再分别填充经典装饰圆点
  ctx.clip();

  ctx.strokeStyle = rimColor;
  ctx.lineWidth = 4.5;
  ctx.stroke();

  ctx.fillStyle = spotColor;
  for (const [ox, oy, or] of [
    [-halfW * 0.25, topY + height * 0.44, Math.max(8, halfW * 0.1)],
    [halfW * 0.28, topY + height * 0.62, Math.max(6, halfW * 0.08)],
    [seed % 2 === 0 ? 12 : -14, topY + height * 0.76, Math.max(5, halfW * 0.07)],
  ] as const) {
    ctx.beginPath();
    ctx.arc(cx + ox, oy, or, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();

  // 山丘脊背小蘑菇灌木点缀
  if (seed % 2 === 0) {
    ctx.save();
    ctx.fillStyle = rimColor;
    ctx.globalAlpha = 0.55;
    for (const [bx, by, br] of [
      [-10, topY + 3, 8],
      [0, topY - 1, 10],
      [10, topY + 4, 7.5],
    ] as const) {
      ctx.beginPath();
      ctx.arc(cx + bx, by, br, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

/**
 * 渲染 Switch《惊奇》三主题多层绘本视差背景与惊奇极光派对特效
 */
export function drawBackdrop(
  ctx: CanvasRenderingContext2D,
  snap: WonderSnapshot,
  camX: number
): void {
  // 1. 天空基调渐变
  const skyGrad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  if (snap.theme === 'meadow') {
    skyGrad.addColorStop(0, '#1ea7fd');
    skyGrad.addColorStop(0.55, '#68d2ff');
    skyGrad.addColorStop(1, '#dff4ff');
  } else if (snap.theme === 'sunset') {
    skyGrad.addColorStop(0, '#3b0764');
    skyGrad.addColorStop(0.4, '#be185d');
    skyGrad.addColorStop(0.78, '#fb923c');
    skyGrad.addColorStop(1, '#fef08a');
  } else if (snap.theme === 'special') {
    skyGrad.addColorStop(0, '#0b1026');
    skyGrad.addColorStop(0.52, '#2e1065');
    skyGrad.addColorStop(1, '#701a75');
  } else {
    skyGrad.addColorStop(0, '#0c63b8');
    skyGrad.addColorStop(0.55, '#38bdf8');
    skyGrad.addColorStop(1, '#e0f2fe');
  }
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // 晴空柔和太阳辉光 / 落日暖阳
  if (snap.theme === 'meadow' && snap.wonderTransition < 0.85) {
    ctx.save();
    ctx.globalAlpha = 1 - snap.wonderTransition;
    const sunHalo = ctx.createRadialGradient(780, 92, 12, 780, 92, 160);
    sunHalo.addColorStop(0, 'rgba(255, 251, 214, 0.82)');
    sunHalo.addColorStop(0.35, 'rgba(254, 249, 195, 0.35)');
    sunHalo.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = sunHalo;
    ctx.beginPath();
    ctx.arc(780, 92, 160, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (snap.theme === 'sunset' && snap.wonderTransition < 0.85) {
    ctx.save();
    ctx.globalAlpha = 1 - snap.wonderTransition;
    const sunGrad = ctx.createRadialGradient(730, 168, 16, 730, 168, 118);
    sunGrad.addColorStop(0, '#fefce8');
    sunGrad.addColorStop(0.38, '#fde047');
    sunGrad.addColorStop(0.68, 'rgba(251, 146, 60, 0.45)');
    sunGrad.addColorStop(1, 'rgba(251, 146, 60, 0)');
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(730, 168, 118, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 2. 惊奇触发时融合剧场极光夜空与舞台光线
  if (snap.wonderTransition > 0.01) {
    ctx.save();
    ctx.globalAlpha = snap.wonderTransition * 0.9;
    const wGrad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    wGrad.addColorStop(0, '#130738');
    wGrad.addColorStop(0.48, '#4c1d95');
    wGrad.addColorStop(1, '#9d174d');
    ctx.fillStyle = wGrad;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    // 柔和旋转舞台聚光束
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < 4; i++) {
      const baseAngle = -0.35 + i * 0.24 + Math.sin(snap.tick * 0.025 + i * 1.4) * 0.1;
      const originX = 160 + i * 220;
      const spread = 95;
      const beamGrad = ctx.createLinearGradient(originX, VIEW_H, originX, 40);
      beamGrad.addColorStop(0, i % 2 === 0 ? 'rgba(56, 189, 248, 0.16)' : 'rgba(244, 114, 182, 0.16)');
      beamGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.moveTo(originX - 24, VIEW_H);
      ctx.lineTo(originX + Math.sin(baseAngle) * 440 - spread, 0);
      ctx.lineTo(originX + Math.sin(baseAngle) * 440 + spread, 0);
      ctx.lineTo(originX + 24, VIEW_H);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // 闪烁星芒与漂浮音符
    ctx.save();
    for (let i = 0; i < 28; i++) {
      const sx = (((i * 179 - camX * 0.11) % (VIEW_W + 40)) + VIEW_W + 40) % (VIEW_W + 40) - 20;
      const sy = 36 + ((i * 97) % 310);
      const tw = 0.4 + 0.6 * Math.sin(snap.tick * 0.08 + i * 0.9);
      const col = i % 3 === 0 ? '#fde047' : i % 3 === 1 ? '#67e8f9' : '#f9a8d4';
      ctx.globalAlpha = snap.wonderTransition * (0.28 + tw * 0.65);
      if (i % 7 === 0) {
        drawMusicNote(ctx, sx, sy + Math.sin(snap.tick * 0.06 + i) * 6, 12, col, i % 2 === 0);
      } else {
        drawSparkleStar(ctx, sx, sy, i % 4 === 0 ? 5.5 : 3.2, col, snap.tick * 0.02 + i);
      }
    }
    ctx.restore();
  }

  // 3. 主题定制多层远景地貌
  if (snap.theme === 'meadow') {
    // 3a. 最远淡青蓝山丘 + 斜插进山体的彩色大水管 (Pipe-Rock Plateau 标志)
    const farPeriod = 380;
    const firstFar = Math.floor((camX * 0.14) / farPeriod) - 1;
    for (let i = firstFar; i < firstFar + 5; i++) {
      const fx = i * farPeriod - camX * 0.14 + 90;
      const fh = 225 + (Math.abs(i) % 3) * 35;
      drawClassicHill(
        ctx,
        fx,
        VIEW_H,
        195,
        fh,
        snap.wonderTransition > 0.5 ? 'rgba(91, 33, 182, 0.55)' : 'rgba(125, 211, 252, 0.55)',
        snap.wonderTransition > 0.5 ? 'rgba(59, 7, 100, 0.62)' : 'rgba(56, 189, 248, 0.42)',
        'rgba(255, 255, 255, 0.35)',
        'rgba(255, 255, 255, 0.14)',
        i
      );
      if (Math.abs(i) % 2 === 0) {
        drawHorizonTiltedPipe(
          ctx,
          fx - 38,
          VIEW_H - fh + 14,
          i % 4 === 0 ? -0.26 : 0.24,
          44,
          120,
          i % 4 === 0 ? 'teal' : 'coral'
        );
      }
    }
  } else if (snap.theme === 'sunset') {
    // 红岩平顶峡谷 Mesa + 剪影拱门
    const mesaPeriod = 360;
    const firstMesa = Math.floor((camX * 0.18) / mesaPeriod) - 1;
    for (let i = firstMesa; i < firstMesa + 5; i++) {
      const mx = i * mesaPeriod - camX * 0.18;
      const mh = 180 + (Math.abs(i) % 2) * 55;
      ctx.save();
      ctx.fillStyle = snap.wonderTransition > 0.5 ? 'rgba(88, 28, 135, 0.65)' : 'rgba(136, 19, 55, 0.52)';
      ctx.beginPath();
      ctx.moveTo(mx + 12, VIEW_H);
      ctx.lineTo(mx + 56, VIEW_H - mh);
      ctx.lineTo(mx + 220, VIEW_H - mh);
      ctx.lineTo(mx + 270, VIEW_H);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  } else if (snap.theme === 'sky') {
    // 远景柔和彩虹与星星小浮岛
    if (snap.wonderTransition < 0.7) {
      ctx.save();
      ctx.globalAlpha = (1 - snap.wonderTransition) * 0.32;
      const rx = 560 - (camX * 0.05) % 280;
      const colors = ['#f87171', '#fb923c', '#facc15', '#4ade80', '#38bdf8'];
      for (let c = 0; c < colors.length; c++) {
        ctx.strokeStyle = colors[c];
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.arc(rx, VIEW_H + 60, 420 - c * 7, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // 4. 远景绘本白云（视差 0.24x）
  const cloudPeriod = 330;
  const firstCloud = Math.floor((camX * 0.24) / cloudPeriod) - 1;
  for (let i = firstCloud; i < firstCloud + 5; i++) {
    const cx = i * cloudPeriod - camX * 0.24 + 80;
    const cy = 62 + ((Math.abs(i) * 43) % 3) * 38;
    drawStorybookCloud(ctx, cx, cy, 0.95 + (Math.abs(i) % 2) * 0.22, snap.theme, snap.wonderTransition);
  }

  // 5. 中近景丘陵或云海波浪
  if (snap.theme === 'meadow') {
    const midPeriod = 430;
    const firstMid = Math.floor((camX * 0.38) / midPeriod) - 1;
    for (let i = firstMid; i < firstMid + 5; i++) {
      const mx = i * midPeriod - camX * 0.38 + 160;
      const mh = i % 2 === 0 ? 180 : 138;
      drawClassicHill(
        ctx,
        mx,
        VIEW_H,
        165,
        mh,
        snap.wonderTransition > 0.5 ? '#6b21a8' : '#4ade80',
        snap.wonderTransition > 0.5 ? '#3b0764' : '#16a34a',
        snap.wonderTransition > 0.5 ? '#c084fc' : '#bbf7d0',
        'rgba(255, 255, 255, 0.16)',
        i
      );
    }
  } else if (snap.theme === 'sunset') {
    const dunePeriod = 380;
    const firstDune = Math.floor((camX * 0.4) / dunePeriod) - 1;
    for (let i = firstDune; i < firstDune + 5; i++) {
      const dx = i * dunePeriod - camX * 0.4 + 140;
      const dh = i % 2 === 0 ? 150 : 112;
      drawClassicHill(
        ctx,
        dx,
        VIEW_H,
        175,
        dh,
        snap.wonderTransition > 0.5 ? '#701a75' : '#c2410c',
        snap.wonderTransition > 0.5 ? '#3b0764' : '#7c2d12',
        snap.wonderTransition > 0.5 ? '#f472b6' : '#fdba74',
        'rgba(254, 215, 170, 0.14)',
        i
      );
    }
  } else if (snap.theme === 'special') {
    // SP-1 霓虹夜空星符、节拍光环与两层合成波阶梯山峦
    ctx.save();
    const isRedBeat = snap.beatPhase === 'red';
    const beatPulse = 0.55 + 0.45 * Math.sin(snap.beatProgress * Math.PI);
    const nebula = ctx.createRadialGradient(
      VIEW_W * 0.65,
      VIEW_H * 0.32,
      20,
      VIEW_W * 0.65,
      VIEW_H * 0.32,
      360
    );
    nebula.addColorStop(0, isRedBeat ? 'rgba(244, 63, 94, 0.28)' : 'rgba(56, 189, 248, 0.28)');
    nebula.addColorStop(0.55, 'rgba(168, 85, 247, 0.16)');
    nebula.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = nebula;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    // 霓虹同心节拍脉冲环
    const ringX = VIEW_W * 0.72 - (camX * 0.06) % 240;
    const ringY = 128;
    for (let rIdx = 0; rIdx < 2; rIdx++) {
      const rRadius = 46 + rIdx * 36 + (1 - snap.beatProgress) * 14;
      ctx.strokeStyle = isRedBeat
        ? `rgba(251, 113, 133, ${(0.28 - rIdx * 0.08) * beatPulse})`
        : `rgba(56, 189, 248, ${(0.28 - rIdx * 0.08) * beatPulse})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(ringX, ringY, rRadius, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 闪烁星光与音符微粒
    for (let i = 0; i < 18; i++) {
      const sx = (((i * 173 - camX * 0.1) % (VIEW_W + 60)) + VIEW_W + 60) % (VIEW_W + 60) - 30;
      const sy = 38 + ((i * 59) % 210);
      const tw = 0.4 + 0.6 * Math.abs(Math.sin(snap.tick * 0.05 + i * 1.3));
      ctx.globalAlpha = tw * 0.85;
      ctx.fillStyle = i % 3 === 0 ? '#67e8f9' : i % 3 === 1 ? '#f9a8d4' : '#fef08a';
      ctx.beginPath();
      ctx.moveTo(sx, sy - 4);
      ctx.lineTo(sx + 3.5, sy);
      ctx.lineTo(sx, sy + 4);
      ctx.lineTo(sx - 3.5, sy);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 远景阶梯合成波山峦（0.18x 视差）
    const farPeriod = 220;
    const farStart = Math.floor((camX * 0.18) / farPeriod) - 1;
    ctx.fillStyle = 'rgba(30, 27, 75, 0.72)';
    ctx.beginPath();
    ctx.moveTo(-40, VIEW_H);
    for (let i = farStart; i < farStart + 8; i++) {
      const mx = i * farPeriod - camX * 0.18;
      const mh = 135 + ((Math.abs(i) * 43) % 75);
      ctx.lineTo(mx, VIEW_H - mh);
      ctx.lineTo(mx + farPeriod * 0.55, VIEW_H - mh);
      ctx.lineTo(mx + farPeriod * 0.55, VIEW_H - mh + 34);
      ctx.lineTo(mx + farPeriod, VIEW_H - mh + 34);
    }
    ctx.lineTo(VIEW_W + 80, VIEW_H);
    ctx.closePath();
    ctx.fill();

    // 中景霓虹描边阶梯山脊（0.40x 视差）
    const midPeriod = 190;
    const midStart = Math.floor((camX * 0.4) / midPeriod) - 1;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.beginPath();
    ctx.moveTo(-40, VIEW_H);
    for (let i = midStart; i < midStart + 9; i++) {
      const mx = i * midPeriod - camX * 0.4;
      const mh = 78 + ((Math.abs(i) * 53) % 58);
      ctx.lineTo(mx, VIEW_H - mh);
      ctx.lineTo(mx + midPeriod * 0.62, VIEW_H - mh);
      ctx.lineTo(mx + midPeriod, VIEW_H - mh + 26);
    }
    ctx.lineTo(VIEW_W + 80, VIEW_H);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = isRedBeat ? 'rgba(244, 63, 94, 0.48)' : 'rgba(56, 189, 248, 0.48)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  } else {
    // W4-1 底部两层蓬松云海波浪
    const wavePeriod = 150;
    const firstWave = Math.floor((camX * 0.32) / wavePeriod) - 2;
    ctx.save();
    ctx.fillStyle = snap.wonderTransition > 0.5 ? 'rgba(91, 33, 182, 0.55)' : 'rgba(186, 230, 253, 0.78)';
    ctx.beginPath();
    ctx.moveTo(-40, VIEW_H);
    for (let i = firstWave; i < firstWave + 10; i++) {
      const wx = i * wavePeriod - camX * 0.32;
      ctx.arc(wx, VIEW_H - 36 + (i % 2) * 10, 86, Math.PI, 0);
    }
    ctx.lineTo(VIEW_W + 80, VIEW_H);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = snap.wonderTransition > 0.5 ? 'rgba(192, 132, 252, 0.42)' : 'rgba(255, 255, 255, 0.88)';
    ctx.beginPath();
    ctx.moveTo(-40, VIEW_H);
    for (let i = firstWave; i < firstWave + 10; i++) {
      const wx = i * wavePeriod - camX * 0.45 + 48;
      ctx.arc(wx, VIEW_H - 18 + (i % 2) * 8, 72, Math.PI, 0);
    }
    ctx.lineTo(VIEW_W + 80, VIEW_H);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // 6. 柔和漂浮花瓣 / 空气光尘（极轻盈、增强景深）
  ctx.save();
  for (let i = 0; i < 14; i++) {
    const px = (((i * 211 - camX * 0.65 + snap.tick * 0.35) % (VIEW_W + 40)) + VIEW_W + 40) % (VIEW_W + 40) - 20;
    const py = 95 + ((i * 73 + Math.sin(snap.tick * 0.03 + i) * 18) % 340);
    ctx.globalAlpha = 0.25 + 0.15 * Math.sin(snap.tick * 0.05 + i);
    ctx.fillStyle =
      snap.theme === 'sunset' ? '#fde047' : snap.theme === 'special' ? '#67e8f9' : '#ffffff';
    ctx.beginPath();
    ctx.arc(px, py, i % 3 === 0 ? 2.4 : 1.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 7. 重做惊奇触发冲击波：柔和透明的虹彩光晕涟漪（不刺眼、不遮挡画面）
  if (snap.wonderShockwave > 0) {
    const p = snap.wonderShockwave;
    const r = p * VIEW_W * 0.82;
    const fade = Math.max(0, 1 - p);
    ctx.save();
    const ringGrad = ctx.createRadialGradient(
      VIEW_W * 0.5,
      VIEW_H * 0.5,
      Math.max(0, r - 48),
      VIEW_W * 0.5,
      VIEW_H * 0.5,
      r + 24
    );
    ringGrad.addColorStop(0, 'rgba(56, 189, 248, 0)');
    ringGrad.addColorStop(0.55, `rgba(232, 121, 249, ${fade * 0.32})`);
    ringGrad.addColorStop(0.8, `rgba(56, 189, 248, ${fade * 0.24})`);
    ringGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = ringGrad;
    ctx.beginPath();
    ctx.arc(VIEW_W * 0.5, VIEW_H * 0.5, r + 24, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = `rgba(255, 255, 255, ${fade * 0.5})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(VIEW_W * 0.5, VIEW_H * 0.5, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}
