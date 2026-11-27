import { WonderSnapshot } from '../types';
import { MarioAnimPose, MarioExpression } from './marioAnimator';
import { drawContactShadow, roundRectPath } from './primitives';

export interface MarioHeadOptions {
  isFire?: boolean;
  blinking?: boolean;
  scale?: number;
  /** 2.5D 水平转向角 (-1 正左 .. 0 正对屏幕 .. +1 正右) */
  yaw?: number;
  /** 红帽独立竖直惯性偏移 */
  capLiftY?: number;
  /** 红帽独立水平惯性偏移 */
  capShiftX?: number;
  /** 红帽独立旋转滞后角度 */
  capTilt?: number;
  /** 情境面部表情 */
  expression?: MarioExpression;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * 椭圆底徽与清晰矢量粗体「M」字（支持沿曲面压扁透视与居中过渡）
 */
function drawBadgeM(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  tilt: number,
  bgColor: string,
  borderColor: string,
  letterColor: string
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(tilt);

  ctx.fillStyle = bgColor;
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = letterColor;
  ctx.lineWidth = Math.max(1.25, rx * 0.28);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-rx * 0.52, ry * 0.45);
  ctx.lineTo(-rx * 0.42, -ry * 0.44);
  ctx.lineTo(0, ry * 0.14);
  ctx.lineTo(rx * 0.42, -ry * 0.44);
  ctx.lineTo(rx * 0.52, ry * 0.45);
  ctx.stroke();

  ctx.restore();
}

/**
 * 精绘马力欧 2.5D 立体头部（支持 -1..0..+1 丝滑球面转头、独立红帽惯性弹簧与 4 种情境神情）
 */
export function drawMarioHead(
  ctx: CanvasRenderingContext2D,
  opts: MarioHeadOptions = {}
): void {
  const {
    isFire = false,
    blinking = false,
    scale = 1,
    yaw = 1,
    capLiftY = 0,
    capShiftX = 0,
    capTilt = 0,
    expression = 'neutral',
  } = opts;

  const dir = yaw >= 0 ? 1 : -1;
  const profile = clamp(Math.abs(yaw), 0, 1); // 0 = 正面朝向镜头，1 = 标准 3/4 侧颜

  const hatTop = isFire ? '#ffffff' : '#ff2a38';
  const hatBot = isFire ? '#e2e8f0' : '#c80010';
  const hatStroke = isFire ? '#475569' : '#6e0009';
  const brimFill = isFire ? '#e60012' : '#9f1239';
  const brimStroke = isFire ? '#7f1d1d' : '#580519';

  ctx.save();
  ctx.scale(scale * dir, scale);

  // 1. 后脑 / 两侧卷曲深棕头发
  ctx.fillStyle = '#5c280a';
  ctx.strokeStyle = '#271002';
  ctx.lineWidth = 1.3;
  // 远侧头发（接近正面时渐露对称发卷）
  if (profile < 0.7) {
    const rVis = 1 - profile / 0.7;
    ctx.beginPath();
    ctx.arc(mix(10.2, 7.2, profile), 2.8, 3.2 * rVis + 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  // 近侧 / 后脑三瓣经典卷发
  for (const [fx, fy, sx, sy, sr] of [
    [-10.2, 2.5, -10.4, 2.2, 3.5],
    [-9.5, 5.8, -9.8, 5.8, 3.2],
    [-6.2, 8.2, -6.8, 8.6, 3.0],
  ] as const) {
    ctx.beginPath();
    ctx.arc(mix(fx, sx, profile), mix(fy, sy, profile), sr, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // 远侧圆耳（正面时与左耳完全对称，转侧时逐渐躲入脸后）
  if (profile < 0.58) {
    const earVis = 1 - profile / 0.58;
    const rxEar = mix(11.0, 8.0, profile);
    ctx.fillStyle = '#f9b988';
    ctx.strokeStyle = '#8c3b14';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.ellipse(rxEar, 2.5, 2.8 * (0.4 + 0.6 * earVis), 3.9, 0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // 2. 2.5D 立体脸部轮廓（正面圆润对称 <-> 3/4 侧颜曲线连续插值）
  const skinGrad = ctx.createRadialGradient(mix(0, 4, profile), -2, 2, mix(0, 1, profile), 2, 13.5);
  skinGrad.addColorStop(0, '#ffe2bf');
  skinGrad.addColorStop(0.7, '#fcc08e');
  skinGrad.addColorStop(1, '#e89d68');

  ctx.fillStyle = skinGrad;
  ctx.strokeStyle = '#8c3b14';
  ctx.lineWidth = 1.45;
  ctx.beginPath();
  ctx.moveTo(mix(-10.5, -8.5, profile), mix(-4.5, -5.5, profile));
  ctx.quadraticCurveTo(mix(0, 2, profile), -10.5, mix(10.5, 8.4, profile), mix(-4.5, -5.5, profile));
  ctx.quadraticCurveTo(mix(11.4, 9.8, profile), -1.5, mix(11.0, 9.2, profile), 2.2);
  ctx.quadraticCurveTo(mix(11.2, 11.4, profile), 5.6, mix(7.2, 8.2, profile), mix(9.4, 9.2, profile));
  ctx.quadraticCurveTo(mix(0, 2.4, profile), 12.2, mix(-7.2, -5.5, profile), 9.4);
  ctx.quadraticCurveTo(mix(-11.2, -10.2, profile), 7.2, mix(-11.0, -9.8, profile), 0.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 近侧耳朵与鬓角
  const nearEarX = mix(-11.0, -7.8, profile);
  ctx.fillStyle = '#5c280a';
  roundRectPath(ctx, nearEarX - 1.8, -3.5, 4.2, 7.5, 2.0);
  ctx.fill();

  ctx.fillStyle = '#f9b988';
  ctx.strokeStyle = '#8c3b14';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.ellipse(nearEarX, 2.7, 2.9, 3.9, -0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 3. 宝蓝双眸与神情眉毛（围绕球面随 profile 从对称正面滑向 3/4 侧颜）
  const nearEyeX = mix(-4.2, 3.0, profile);
  const nearEyeRx = mix(2.4, 2.6, profile);
  const farEyeX = mix(4.2, 7.7, profile);
  const farEyeRx = mix(2.4, 1.85, profile);
  const eyeY = expression === 'surprised' ? -1.4 : -1.0;

  if (blinking) {
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.75;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(nearEyeX, 0.0, nearEyeRx, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(farEyeX, -0.1, farEyeRx, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
  } else {
    const drawSingleEye = (ex: number, erx: number, lookBias: number) => {
      const ery = expression === 'surprised' ? 4.0 : 3.55;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, erx, ery, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      const irisScale = expression === 'surprised' ? 0.78 : 1;
      ctx.fillStyle = '#0284c7';
      ctx.beginPath();
      ctx.ellipse(ex + lookBias, eyeY + 0.1, erx * 0.64 * irisScale, ery * 0.72 * irisScale, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.ellipse(ex + lookBias * 1.15, eyeY + 0.1, erx * 0.39 * irisScale, ery * 0.46 * irisScale, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex - erx * 0.18, eyeY - 1.1, Math.max(0.65, erx * 0.34), 0, Math.PI * 2);
      ctx.fill();
    };

    // 先画远眼，再画近眼
    drawSingleEye(farEyeX, farEyeRx, mix(0, 0.25, profile));
    drawSingleEye(nearEyeX, nearEyeRx, mix(0, 0.45, profile));
  }

  // 情境眉毛
  ctx.strokeStyle = '#3f1b07';
  ctx.lineWidth = 1.8;
  ctx.lineCap = 'round';
  const browDrop = expression === 'effort' ? 1.1 : expression === 'happy' || expression === 'surprised' ? -0.6 : 0;
  ctx.beginPath();
  ctx.moveTo(nearEyeX - nearEyeRx * 0.9, -4.7 + browDrop);
  ctx.quadraticCurveTo(nearEyeX, -6.0 + (expression === 'effort' ? 0.2 : browDrop), nearEyeX + nearEyeRx * 0.9, -4.6 + browDrop * 1.3);
  ctx.moveTo(farEyeX - farEyeRx * 0.9, -4.7 + browDrop * 1.3);
  ctx.quadraticCurveTo(farEyeX, -5.8 + browDrop, farEyeX + farEyeRx * 0.9, -4.6 + browDrop);
  ctx.stroke();

  // 4. 情境嘴巴（位于大胡子下方，正面时对称，侧面时微偏前）
  const mouthCx = mix(0, 5.2, profile);
  if (expression === 'happy') {
    ctx.fillStyle = '#be123c';
    ctx.strokeStyle = '#3f1b07';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.arc(mouthCx, 7.1, 2.7, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (expression === 'surprised') {
    ctx.fillStyle = '#9f1239';
    ctx.strokeStyle = '#3f1b07';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.ellipse(mouthCx, 7.8, 1.8, 2.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (expression === 'effort') {
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#3f1b07';
    ctx.lineWidth = 0.9;
    roundRectPath(ctx, mouthCx - 2.3, 6.7, 4.6, 2.1, 0.9);
    ctx.fill();
    ctx.stroke();
  }

  // 5. 4 瓣波浪浓密大胡子（正面左右对称，侧面略移向 +X）
  const mCx = mix(0, 5.1, profile);
  const mHalfW = mix(7.2, 6.4, profile);
  ctx.fillStyle = '#3f1b07';
  ctx.strokeStyle = '#1e0a02';
  ctx.lineWidth = 1.15;
  ctx.beginPath();
  ctx.moveTo(mCx - mHalfW, 4.4);
  ctx.quadraticCurveTo(mCx, 3.0, mCx + mHalfW, mix(4.4, 3.8, profile));
  ctx.quadraticCurveTo(mCx + mHalfW * 1.08, 6.2, mCx + mHalfW * 0.72, 7.0);
  ctx.quadraticCurveTo(mCx + mHalfW * 0.5, 7.9, mCx + mHalfW * 0.25, 7.1);
  ctx.quadraticCurveTo(mCx, 8.3, mCx - mHalfW * 0.25, 7.1);
  ctx.quadraticCurveTo(mCx - mHalfW * 0.5, 7.9, mCx - mHalfW * 0.72, 7.0);
  ctx.quadraticCurveTo(mCx - mHalfW * 1.08, 6.2, mCx - mHalfW, 4.4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 6. 立体大圆鼻（随 profile 从正中平滑滑向侧面）
  const noseX = mix(0, 8.0, profile);
  const noseY = mix(2.7, 2.6, profile);
  const noseRx = mix(4.2, 4.6, profile);
  const noseRy = mix(3.5, 3.5, profile);
  const noseGrad = ctx.createRadialGradient(noseX - 1.1, noseY - 1.2, 0.8, noseX, noseY, 5.0);
  noseGrad.addColorStop(0, '#ffd8b4');
  noseGrad.addColorStop(0.6, '#f8ae7c');
  noseGrad.addColorStop(1, '#dc7b48');
  ctx.fillStyle = noseGrad;
  ctx.strokeStyle = '#8c3b14';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.ellipse(noseX, noseY, noseRx, noseRy, 0.08 * profile, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.beginPath();
  ctx.ellipse(noseX - 1.2, noseY - 1.2, 1.35, 0.82, -0.3 * profile, 0, Math.PI * 2);
  ctx.fill();

  // 7. 经典红鸭舌帽 + 独立次级弹簧偏移与滞后旋转 (Cap Lag)
  ctx.save();
  ctx.translate(capShiftX * profile, capLiftY);
  ctx.translate(0, -6);
  ctx.rotate(capTilt);
  ctx.translate(0, 6);

  const capGrad = ctx.createLinearGradient(-4, -16.5, 6, -5);
  capGrad.addColorStop(0, hatTop);
  capGrad.addColorStop(1, hatBot);
  ctx.fillStyle = capGrad;
  ctx.strokeStyle = hatStroke;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(mix(-12.2, -11.2, profile), mix(-4.2, -3.7, profile));
  ctx.bezierCurveTo(
    mix(-13.6, -13.4, profile),
    -10.2,
    mix(-7.5, -8.2, profile),
    -16.2,
    mix(0, -0.4, profile),
    -16.4
  );
  ctx.bezierCurveTo(
    mix(7.5, 6.8, profile),
    -16.4,
    mix(13.6, 10.6, profile),
    mix(-10.2, -11.6, profile),
    mix(12.2, 10.2, profile),
    mix(-4.2, -7.0, profile)
  );
  ctx.quadraticCurveTo(0, -5.5, mix(-12.2, -11.2, profile), mix(-4.2, -3.7, profile));
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 帽顶高光丝带
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(mix(0, -1.8, profile), -10.0, 5.5, Math.PI * 1.18, Math.PI * 1.62);
  ctx.stroke();

  // 鸭舌帽檐（正面为对称弯檐，转侧时向 +X 伸出）
  ctx.fillStyle = brimFill;
  ctx.strokeStyle = brimStroke;
  ctx.lineWidth = 1.35;
  ctx.beginPath();
  ctx.moveTo(mix(-11.4, -0.5, profile), mix(-5.4, -7.4, profile));
  ctx.quadraticCurveTo(mix(0, 8.5, profile), mix(-9.4, -9.0, profile), mix(11.4, 15.0, profile), mix(-5.4, -5.8, profile));
  ctx.quadraticCurveTo(mix(12.2, 15.2, profile), mix(-3.6, -4.1, profile), mix(7.0, 9.2, profile), mix(-4.0, -4.6, profile));
  ctx.quadraticCurveTo(mix(0, 4.0, profile), mix(-6.4, -5.2, profile), mix(-11.4, -1.6, profile), mix(-3.6, -5.9, profile));
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 8. 立体「M」字椭圆徽章（正面居中、侧颜随帽身前移）
  drawBadgeM(
    ctx,
    mix(0, 3.6, profile),
    mix(-11.6, -11.2, profile),
    mix(4.9, 4.6, profile),
    3.8,
    -0.14 * profile,
    '#ffffff',
    isFire ? '#e60012' : '#7f1d1d',
    '#e60012'
  );

  ctx.restore();
  ctx.restore();
}

/**
 * 带清晰大拇指凸起与袖口护腕的白手套
 */
function drawMarioGlove(ctx: CanvasRenderingContext2D, angle = 0, radius = 4.6): void {
  ctx.save();
  ctx.rotate(angle);

  ctx.fillStyle = '#e2e8f0';
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.1;
  roundRectPath(ctx, -1.5, -radius * 0.72, 2.8, radius * 1.44, 1.3);
  ctx.fill();
  ctx.stroke();

  const gGrad = ctx.createRadialGradient(radius * 0.4, -radius * 0.3, 1, radius * 0.6, 0, radius * 1.2);
  gGrad.addColorStop(0, '#ffffff');
  gGrad.addColorStop(0.75, '#f1f5f9');
  gGrad.addColorStop(1, '#cbd5e1');
  ctx.fillStyle = gGrad;
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.ellipse(radius * 0.68, 0, radius * 1.05, radius * 0.88, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(radius * 0.35, -radius * 0.72, radius * 0.42, Math.PI * 0.85, Math.PI * 2.15);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

/**
 * 弯曲关节手臂（支持自然弯肘控点与手腕手套朝向）
 */
function drawArm(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  ex: number,
  ey: number,
  sleeveColor: string,
  sleeveStroke: string,
  sleeveWidth: number,
  gloveRadius: number,
  elbowX?: number,
  elbowY?: number
): void {
  const hasElbow = elbowX !== undefined && elbowY !== undefined;
  const angle = hasElbow ? Math.atan2(ey - elbowY, ex - elbowX) : Math.atan2(ey - sy, ex - sx);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const trace = () => {
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    if (hasElbow) ctx.quadraticCurveTo(elbowX, elbowY, ex, ey);
    else ctx.lineTo(ex, ey);
  };

  ctx.strokeStyle = sleeveStroke;
  ctx.lineWidth = sleeveWidth + 2.4;
  trace();
  ctx.stroke();

  ctx.strokeStyle = sleeveColor;
  ctx.lineWidth = sleeveWidth;
  trace();
  ctx.stroke();

  ctx.translate(ex, ey);
  drawMarioGlove(ctx, angle, gloveRadius);
  ctx.restore();
}

/**
 * 真实 2-Bone 弯膝关节腿 + 厚底圆头棕皮靴（彻底告别直木棍腿）
 */
function drawLegAndBoot(
  ctx: CanvasRenderingContext2D,
  hipX: number,
  hipY: number,
  footX: number,
  footY: number,
  pantsColor: string,
  pantsStroke: string,
  bootTilt: number,
  legWidth: number,
  bootLen: number,
  bootH: number,
  kneeForwardX: number,
  kneeBendScale = 1
): void {
  const ankleX = footX;
  const ankleY = footY - bootH * 0.45;
  const midX = (hipX + ankleX) * 0.5;
  const midY = (hipY + ankleY) * 0.5;
  const dx = ankleX - hipX;
  const dy = ankleY - hipY;
  const chord = Math.hypot(dx, dy);
  const fullSpan = Math.max(chord + 2.5, Math.abs(hipY) * 0.96);
  const bend =
    (Math.sqrt(Math.max(0, fullSpan * fullSpan * 0.25 - chord * chord * 0.25)) + 1.8) * kneeBendScale;
  const kneeX = midX + kneeForwardX * bend;
  const kneeY = midY - Math.abs(dx) * 0.08;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 外描边裤腿
  ctx.strokeStyle = pantsStroke;
  ctx.lineWidth = legWidth + 2.4;
  ctx.beginPath();
  ctx.moveTo(hipX, hipY);
  ctx.quadraticCurveTo(kneeX, kneeY, ankleX, ankleY);
  ctx.stroke();

  // 填充蓝裤腿
  ctx.strokeStyle = pantsColor;
  ctx.lineWidth = legWidth;
  ctx.beginPath();
  ctx.moveTo(hipX, hipY);
  ctx.quadraticCurveTo(kneeX, kneeY, ankleX, ankleY);
  ctx.stroke();

  // 厚底圆头棕皮靴
  ctx.translate(footX, footY);
  ctx.rotate(bootTilt);

  const bootGrad = ctx.createLinearGradient(0, -bootH, 0, 0);
  bootGrad.addColorStop(0, '#9a4616');
  bootGrad.addColorStop(0.65, '#78350f');
  bootGrad.addColorStop(1, '#451a03');

  ctx.fillStyle = bootGrad;
  ctx.strokeStyle = '#271206';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-bootLen * 0.42, 0);
  ctx.lineTo(bootLen * 0.56, 0);
  ctx.quadraticCurveTo(bootLen * 0.72, -bootH * 0.4, bootLen * 0.46, -bootH * 0.92);
  ctx.quadraticCurveTo(0, -bootH * 1.05, -bootLen * 0.38, -bootH * 0.78);
  ctx.quadraticCurveTo(-bootLen * 0.54, -bootH * 0.35, -bootLen * 0.42, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#3b1502';
  roundRectPath(ctx, -bootLen * 0.4, -2.3, bootLen * 0.96, 2.3, 1);
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 237, 213, 0.32)';
  ctx.beginPath();
  ctx.ellipse(bootLen * 0.32, -bootH * 0.56, bootLen * 0.16, bootH * 0.16, -0.25, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/**
 * 精绘Switch 惊奇版大象马力欧（加入 2.5D 立体转身、急刹倾角、重量感步态与延迟扇动大耳）
 */
function drawElephantMarioSprite(
  ctx: CanvasRenderingContext2D,
  snap: WonderSnapshot,
  pose: MarioAnimPose
): void {
  const p = snap.player;
  const w = p.w;
  const h = p.h;
  const bodyDir = pose.bodyYaw >= 0 ? 1 : -1;
  const bodyProfile = clamp(Math.abs(pose.bodyYaw), 0, 1);

  const torsoLean =
    pose.skidBlend * -0.22 +
    pose.sprintBlend * 0.14 +
    pose.speedBlend * 0.05 -
    pose.trunkBurst * 0.12 +
    pose.glideSway * 0.5;
  const stepSin = Math.sin(pose.runPhase) * pose.speedBlend;
  const stepBob = Math.abs(stepSin) * 2.2 + Math.sin(pose.idleTime * 3.0) * (1 - pose.speedBlend) * 0.8;
  const earFlap = Math.sin(pose.idleTime * 4.5 + pose.runPhase * 0.4) * 0.14 - pose.airArc * 0.12;

  ctx.save();
  ctx.scale(bodyDir, 1);
  ctx.translate(0, -stepBob);
  ctx.rotate(torsoLean);

  const stride = (1 - pose.airBlend) * stepSin * 5.2 + pose.airBlend * 3.8;

  // 1. 远侧大象耳
  ctx.save();
  ctx.translate(mix(12, 8, bodyProfile), -h + 15);
  ctx.rotate(0.2 - earFlap * 0.6);
  ctx.fillStyle = '#64748b';
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(0, 0, 6.2, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // 2. 远侧粗壮象腿
  const legSpread = mix(5.5, 2, bodyProfile);
  ctx.fillStyle = '#64748b';
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 1.5;
  roundRectPath(ctx, legSpread - stride, -11, 11.5, 11, 4.5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#e2e8f0';
  ctx.beginPath();
  ctx.arc(legSpread + 8.5 - stride, -2.2, 2.1, 0, Math.PI * 2);
  ctx.fill();

  // 3. 圆胖灰蓝象躯 + 鲜红背带裤
  const bodyGrad = ctx.createRadialGradient(-4, -h * 0.48, 4, 0, -h * 0.44, 24);
  bodyGrad.addColorStop(0, '#cbd5e1');
  bodyGrad.addColorStop(0.65, '#94a3b8');
  bodyGrad.addColorStop(1, '#64748b');
  roundRectPath(ctx, -w * 0.47, -h * 0.72, w * 0.94, h * 0.56, 15);
  ctx.fillStyle = bodyGrad;
  ctx.fill();
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.75;
  ctx.stroke();

  // 近侧粗壮象腿
  ctx.fillStyle = '#94a3b8';
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 1.5;
  roundRectPath(ctx, -12 + stride * 0.85, -11, 12, 11, 4.5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(-2 + stride * 0.85, -2.2, 2.2, 0, Math.PI * 2);
  ctx.fill();

  const ovGrad = ctx.createLinearGradient(0, -h * 0.48, 0, -h * 0.14);
  ovGrad.addColorStop(0, '#ef4444');
  ovGrad.addColorStop(1, '#b91c1c');
  roundRectPath(ctx, -w * 0.45, -h * 0.46, w * 0.9, h * 0.32, 10);
  ctx.fillStyle = ovGrad;
  ctx.fill();
  ctx.strokeStyle = '#7f1d1d';
  ctx.lineWidth = 1.55;
  ctx.stroke();

  // 2.5D 透视肩背带与双金扣
  const leftBtnX = mix(-6.5, -4.8, bodyProfile);
  const rightBtnX = mix(6.5, 7.2, bodyProfile);
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(leftBtnX - 2.2, -h * 0.59, 4.5, h * 0.14);
  ctx.fillRect(rightBtnX - 2.2, -h * 0.59, 4.5, h * 0.14);
  ctx.fillStyle = '#facc15';
  ctx.strokeStyle = '#78350f';
  ctx.lineWidth = 0.9;
  for (const bx of [leftBtnX, rightBtnX]) {
    ctx.beginPath();
    ctx.arc(bx, -h * 0.41, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // 4. 象头（脱离躯干单独跟头转向差扭头，带惯性小红帽）
  const headY = -h + 15;
  const headRelAngle = (pose.headYaw - pose.bodyYaw) * 0.16;
  ctx.save();
  ctx.translate(mix(0, 2, bodyProfile), headY);
  ctx.rotate(headRelAngle);

  ctx.fillStyle = bodyGrad;
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.75;
  ctx.beginPath();
  ctx.arc(0, 0, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  const eyeShift = mix(0, 1, bodyProfile);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(mix(4.2, 7.6, eyeShift), -3, 2.8, 3.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#0284c7';
  ctx.beginPath();
  ctx.ellipse(mix(4.4, 8.0, eyeShift), -2.9, 1.8, 2.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(mix(4.5, 8.2, eyeShift), -2.9, 1.0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(mix(3.6, 7.3, eyeShift), -4.0, 0.85, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#3f1b07';
  ctx.lineWidth = 2.1;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(mix(1.5, 4.8, eyeShift), -7.8);
  ctx.quadraticCurveTo(mix(4.4, 7.8, eyeShift), -9.2, mix(7.2, 10.6, eyeShift), -7.4);
  ctx.stroke();

  // 波浪大胡子
  ctx.fillStyle = '#3f1b07';
  ctx.strokeStyle = '#1e0a02';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(mix(-3, 2, eyeShift), 4.5);
  ctx.quadraticCurveTo(mix(3, 8, eyeShift), 3, mix(9, 12, eyeShift), 5);
  ctx.quadraticCurveTo(mix(10, 13, eyeShift), 8.5, mix(7, 9.5, eyeShift), 9.2);
  ctx.quadraticCurveTo(mix(5, 7.5, eyeShift), 10.6, mix(2, 5.2, eyeShift), 9.0);
  ctx.quadraticCurveTo(mix(-1, 2.5, eyeShift), 9.8, mix(-3, 1.6, eyeShift), 6.8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 粗实象鼻 + 甩鼻白弧
  const swing = p.trunkSwingTimer > 0;
  const trunkRootX = mix(2, 12.5, bodyProfile);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(trunkRootX, 2.5);
  if (swing) {
    ctx.quadraticCurveTo(trunkRootX + 18, -1, trunkRootX + 29, 7);
  } else {
    ctx.quadraticCurveTo(trunkRootX + 11.5, 4 + stepSin * 1.5, trunkRootX + 9.5, -5);
  }
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 11.2;
  ctx.stroke();
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 8.2;
  ctx.stroke();
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  if (swing) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(trunkRootX + 14.5, 5, 26, -0.85, 0.9);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.72)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(trunkRootX + 12.5, 5, 21, -0.65, 0.75);
    ctx.stroke();
  }
  ctx.restore();

  // 头顶独立弹簧小红帽
  ctx.save();
  ctx.translate(pose.capShiftX * bodyProfile, -13 + pose.capLiftY);
  ctx.rotate(pose.capTilt);
  ctx.fillStyle = '#e60012';
  ctx.strokeStyle = '#6e0009';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-11, 2);
  ctx.bezierCurveTo(-11, -7, 8, -8, 10.5, 1.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#9f1239';
  ctx.beginPath();
  ctx.moveTo(-1, 1.5);
  ctx.quadraticCurveTo(9, 0, 14.5, 2.2);
  ctx.quadraticCurveTo(9, 3.5, -1, 2.6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  drawBadgeM(ctx, mix(0, 3.2, bodyProfile), -2.5, 3.8, 3.2, -0.1 * bodyProfile, '#ffffff', '#7f1d1d', '#e60012');
  ctx.restore();

  // 近侧粉红内耳大象耳
  ctx.save();
  ctx.translate(mix(-14, -14.5, bodyProfile), 1);
  ctx.rotate(-0.22 + earFlap);
  ctx.fillStyle = '#94a3b8';
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(0, 0, 8.2, 12.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fda4af';
  ctx.beginPath();
  ctx.ellipse(0.6, 0.5, 5.2, 8.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.restore(); // end head

  // 5. 萌系灰蓝小象短臂与白手套
  const armSwing = (1 - pose.airBlend) * stepSin * 3.8 - pose.airBlend * 3;
  drawArm(ctx, -11, -h * 0.44, -14 + armSwing, -h * 0.25, '#94a3b8', '#334155', 5.2, 4.2);

  ctx.restore();
}

/**
 * 精绘人形马力欧（2.5D 立体拧身、2-Bone 弯膝关节、全套连续状态无缝混融与红帽惯性）
 */
function drawHumanoidMarioSprite(
  ctx: CanvasRenderingContext2D,
  snap: WonderSnapshot,
  pose: MarioAnimPose
): void {
  const p = snap.player;
  const isFire = p.power === 'fire';
  const isSmall = p.power === 'small';

  const shirtFill = isFire ? '#e60012' : '#ef2b2d';
  const shirtStroke = '#7f1d1d';
  const overallTop = isFire ? '#ffffff' : '#2563eb';
  const overallBot = isFire ? '#cbd5e1' : '#1e3a8a';
  const overallStroke = isFire ? '#475569' : '#172554';

  const crouchAmt = pose.crouchBlend;
  const crouchShift = crouchAmt * (isSmall ? 6 : 11);
  const bodyScale = isSmall ? 0.84 : 1.05;
  const headScale = isSmall ? 0.91 : 1.04;

  // 步态呼吸 & 每步微弹跳
  const phase = pose.runPhase;
  const runSin = Math.sin(phase);
  const runCos = Math.cos(phase);
  const breathe = Math.sin(pose.idleTime * 3.2) * (1 - pose.speedBlend) * (1 - pose.airBlend);
  const stepBounce = Math.abs(runSin) * (1.6 + pose.sprintBlend * 1.4) * pose.speedBlend * (1 - pose.airBlend);

  // 整体躯干倾角（前倾冲刺 <-> 后仰急刹 <-> 滑翔摆荡 <-> 贴墙靠倾）
  const groundLean =
    pose.speedBlend * (0.07 + pose.sprintBlend * 0.22) * (1 - pose.skidBlend) +
    pose.skidBlend * -0.3 +
    pose.turnPulse * 0.08;
  const airLean = clamp(pose.airArc * -0.1, -0.12, 0.14) * (1 - pose.glideBlend) * (1 - pose.wallBlend);
  const torsoAngle =
    (1 - pose.airBlend) * groundLean +
    pose.airBlend * airLean +
    pose.wallBlend * 0.1 +
    pose.glideBlend * pose.glideSway * 0.7;

  const hipY = (isSmall ? -10 : -14) + crouchShift * 0.42 - stepBounce * 0.45 + breathe * 0.35;
  const shoulderY = (isSmall ? -21 : -29) + crouchShift * 0.85 - stepBounce * 0.75 + breathe * 0.85;
  const headY = (isSmall ? -30.5 : -42.5) + crouchShift - stepBounce + breathe;

  const bodyDir = pose.bodyYaw >= 0 ? 1 : -1;
  const bodyProfile = clamp(Math.abs(pose.bodyYaw), 0, 1);
  const bodyWidthFactor = 0.88 + 0.12 * (1 - bodyProfile);

  // === 计算连续混合后的四肢目标（局部身躯视角：+X 为身体朝向前方）===
  const strideSpan = (6.8 + pose.sprintBlend * 3.2) * bodyScale * bodyProfile;

  // 1) 双脚目标（站立 / 奔跑椭圆轨迹 / 急刹前蹬 / 下蹲 / 跳跃弧线 / 贴墙 / 滑翔）
  const idleBackFootX = mix(3.8, 3.0, bodyProfile) * bodyScale;
  const idleFrontFootX = mix(-3.8, -2.2, bodyProfile) * bodyScale;

  const runBackX = -runSin * strideSpan;
  const runBackY = Math.min(0, -runCos * (4.2 + pose.sprintBlend * 2.2) * bodyScale);
  const runBackTilt = -runSin * (0.24 + pose.sprintBlend * 0.14);

  const runFrontX = runSin * strideSpan;
  const runFrontY = Math.min(0, runCos * (4.2 + pose.sprintBlend * 2.2) * bodyScale);
  const runFrontTilt = runSin * (0.24 + pose.sprintBlend * 0.14);

  let backFootX = mix(idleBackFootX, runBackX, pose.speedBlend);
  let backFootY = mix(0, runBackY, pose.speedBlend);
  let backTilt = mix(0, runBackTilt, pose.speedBlend);

  let frontFootX = mix(idleFrontFootX, runFrontX, pose.speedBlend);
  let frontFootY = mix(0, runFrontY, pose.speedBlend);
  let frontTilt = mix(0, runFrontTilt, pose.speedBlend);

  if (pose.skidBlend > 0.01) {
    // 急刹后仰时前脚前跨踩住、后脚跟拖刹
    backFootX = mix(backFootX, -3.5 * bodyScale, pose.skidBlend);
    backFootY = mix(backFootY, -0.5, pose.skidBlend);
    backTilt = mix(backTilt, -0.22, pose.skidBlend);
    frontFootX = mix(frontFootX, 8.5 * bodyScale, pose.skidBlend);
    frontFootY = mix(frontFootY, -1.5, pose.skidBlend);
    frontTilt = mix(frontTilt, -0.38, pose.skidBlend);
  }

  if (crouchAmt > 0.01) {
    backFootX = mix(backFootX, 5.2 * bodyScale, crouchAmt);
    frontFootX = mix(frontFootX, -4.2 * bodyScale, crouchAmt);
  }

  if (pose.airBlend > 0.01) {
    const arcUp = clamp((pose.airArc + 1) * 0.5, 0, 1); // 1=上升, 0=下落
    const airBackX = mix(-4.2, -7.2, arcUp) * bodyScale * bodyProfile;
    const airBackY = mix(-2.0, 1.5, arcUp);
    const airBackTilt = mix(0.18, 0.42, arcUp);

    const airFrontX = mix(3.2, 7.6, arcUp) * bodyScale * bodyProfile;
    const airFrontY = mix(-1.5, -6.4, arcUp) * bodyScale;
    const airFrontTilt = mix(-0.1, -0.34, arcUp);

    backFootX = mix(backFootX, airBackX, pose.airBlend);
    backFootY = mix(backFootY, airBackY, pose.airBlend);
    backTilt = mix(backTilt, airBackTilt, pose.airBlend);
    frontFootX = mix(frontFootX, airFrontX, pose.airBlend);
    frontFootY = mix(frontFootY, airFrontY, pose.airBlend);
    frontTilt = mix(frontTilt, airFrontTilt, pose.airBlend);
  }

  if (pose.glideBlend > 0.01) {
    const gSwing = Math.sin(pose.idleTime * 6.5) * 3.2 * bodyScale;
    backFootX = mix(backFootX, -3.0 * bodyScale + gSwing, pose.glideBlend);
    backFootY = mix(backFootY, 0, pose.glideBlend);
    frontFootX = mix(frontFootX, 3.0 * bodyScale - gSwing, pose.glideBlend);
    frontFootY = mix(frontFootY, -1.5 * bodyScale, pose.glideBlend);
  }

  if (pose.wallBlend > 0.01) {
    // 贴墙时（身体面向外侧 +X，墙在 -X 背侧）：后脚紧踩墙面，外侧脚舒展微曲
    backFootX = mix(backFootX, -9.5 * bodyScale, pose.wallBlend);
    backFootY = mix(backFootY, hipY * 0.25, pose.wallBlend);
    backTilt = mix(backTilt, 0.8, pose.wallBlend);
    frontFootX = mix(frontFootX, 4.5 * bodyScale, pose.wallBlend);
    frontFootY = mix(frontFootY, -2.5 * bodyScale, pose.wallBlend);
    frontTilt = mix(frontTilt, 0.1, pose.wallBlend);
  }

  // 2) 远侧臂 & 近侧臂目标（包含绕开帽檐的弯肘举拳、飞人冲刺张臂、急刹平衡、贴墙手撑）
  const backShX = mix(8.2, 3.6, bodyProfile) * bodyScale;
  const backShY = shoulderY + 2;
  const frontShX = mix(-8.2, -5.8, bodyProfile) * bodyScale;
  const frontShY = shoulderY + 3.2;

  // 默认站立放松垂放 + 呼吸微动
  let backHandX = mix(10.5, 7.0, bodyProfile) * bodyScale;
  let backHandY = shoulderY + 9.2 + breathe * 0.6;
  let backElbX: number | undefined;
  let backElbY: number | undefined;

  let frontHandX = mix(-10.5, -8.5, bodyProfile) * bodyScale;
  let frontHandY = shoulderY + 11.2 * bodyScale + breathe * 0.6;
  let frontElbX: number | undefined;
  let frontElbY: number | undefined;

  // 正常跑动反相摆臂
  if (pose.speedBlend > 0.02) {
    const runBackHandX = mix(7.0, 4.5, bodyProfile) * bodyScale - runSin * 8.2 * bodyScale * bodyProfile;
    const runBackHandY = shoulderY + 6.5 + Math.abs(runSin) * 2.2;
    const runFrontHandX = mix(-7.0, -2.5, bodyProfile) * bodyScale + runSin * 9.5 * bodyScale * bodyProfile;
    const runFrontHandY = shoulderY + 8.5 - runSin * 2.0;

    backHandX = mix(backHandX, runBackHandX, pose.speedBlend);
    backHandY = mix(backHandY, runBackHandY, pose.speedBlend);
    frontHandX = mix(frontHandX, runFrontHandX, pose.speedBlend);
    frontHandY = mix(frontHandY, runFrontHandY, pose.speedBlend);
  }

  // 全速冲刺过渡为经典向后张开“飞人”双臂！
  if (pose.sprintBlend > 0.02) {
    const flutter = Math.sin(phase * 2) * 1.4;
    const spBackX = -12.5 * bodyScale * bodyProfile;
    const spBackY = shoulderY + 5.5 - flutter;
    const spFrontX = -15.5 * bodyScale * bodyProfile;
    const spFrontY = shoulderY + 6.5 + flutter;
    backHandX = mix(backHandX, spBackX, pose.sprintBlend);
    backHandY = mix(backHandY, spBackY, pose.sprintBlend);
    frontHandX = mix(frontHandX, spFrontX, pose.sprintBlend);
    frontHandY = mix(frontHandY, spFrontY, pose.sprintBlend);
  }

  // 急刹后仰张臂平衡
  if (pose.skidBlend > 0.02) {
    backHandX = mix(backHandX, 11.5 * bodyScale, pose.skidBlend);
    backHandY = mix(backHandY, shoulderY + 2, pose.skidBlend);
    frontHandX = mix(frontHandX, -13.5 * bodyScale, pose.skidBlend);
    frontHandY = mix(frontHandY, shoulderY + 6.5, pose.skidBlend);
  }

  if (crouchAmt > 0.02) {
    backHandX = mix(backHandX, 8.5 * bodyScale, crouchAmt);
    backHandY = mix(backHandY, hipY + 1, crouchAmt);
    frontHandX = mix(frontHandX, -1.5 * bodyScale, crouchAmt);
    frontHandY = mix(frontHandY, hipY + 3.5, crouchAmt);
  }

  // 跳跃抛物线：起跳高举单拳（弯肘绕开脸部）-> 下落平滑降下迎风伸展
  if (pose.airBlend > 0.02) {
    const upWeight = clamp((pose.airArc + 0.25) / 1.1, 0, 1); // 上升及最高点高举，大幅下落时展开
    const jumpPunchX = mix(13.5, 17.2, bodyProfile) * bodyScale;
    const jumpPunchY = headY - 12.2 * headScale;
    const fallBackX = 12.5 * bodyScale;
    const fallBackY = shoulderY - 2;

    const airBackHandX = mix(fallBackX, jumpPunchX, upWeight);
    const airBackHandY = mix(fallBackY, jumpPunchY, upWeight);
    backHandX = mix(backHandX, airBackHandX, pose.airBlend);
    backHandY = mix(backHandY, airBackHandY, pose.airBlend);

    if (pose.airBlend * upWeight > 0.25) {
      backElbX = mix(backHandX, 16.2 * bodyScale, pose.airBlend * upWeight);
      backElbY = headY + 2.2;
    }

    const airFrontHandX = mix(-14.2, -13.0, upWeight) * bodyScale;
    const airFrontHandY = mix(shoulderY + 2.5, shoulderY + 10.5 * bodyScale, upWeight);
    frontHandX = mix(frontHandX, airFrontHandX, pose.airBlend);
    frontHandY = mix(frontHandY, airFrontHandY, pose.airBlend);
  }

  // 贴墙专属手撑墙姿（背侧手撑在身后墙面，前手下展开）
  if (pose.wallBlend > 0.02) {
    backHandX = mix(backHandX, -11.5 * bodyScale, pose.wallBlend);
    backHandY = mix(backHandY, shoulderY - 8 * bodyScale, pose.wallBlend);
    backElbX = undefined;
    backElbY = undefined;
    frontHandX = mix(frontHandX, 9.5 * bodyScale, pose.wallBlend);
    frontHandY = mix(frontHandY, shoulderY + 6.5 * bodyScale, pose.wallBlend);
  }

  // 滑翔伞抓握帽檐双臂
  if (pose.glideBlend > 0.02) {
    backHandX = mix(backHandX, 8 * bodyScale, pose.glideBlend);
    backHandY = mix(backHandY, headY - 11.5, pose.glideBlend);
    backElbX = mix(backElbX ?? backHandX, 11 * bodyScale, pose.glideBlend);
    backElbY = shoulderY - 2;
    frontHandX = mix(frontHandX, -8 * bodyScale, pose.glideBlend);
    frontHandY = mix(frontHandY, headY - 11.5, pose.glideBlend);
    frontElbX = -11 * bodyScale;
    frontElbY = shoulderY - 2;
  }

  // ==================== 开始按正确 6 层顺序绘制 ====================
  const bootLen = 10.5 * bodyScale;
  const bootH = 6.2 * bodyScale;
  const legW = 5.4 * bodyScale;
  const torsoW = 19.5 * bodyScale * bodyWidthFactor;
  const torsoTop = shoulderY - 1;
  const torsoH = hipY - torsoTop + 5.5 * bodyScale;

  // 计算头中心的世界坐标（让躯干先绕腰倾转，头紧跟肩颈上方再按 headYaw 独立转向）
  ctx.save();
  ctx.scale(bodyDir, 1);

  // 图层 1：远侧手臂（在躯干与头之后）
  ctx.save();
  ctx.rotate(torsoAngle * 0.45);
  drawArm(
    ctx,
    backShX,
    backShY,
    backHandX,
    backHandY,
    shirtFill,
    shirtStroke,
    4.6 * bodyScale,
    4.2 * bodyScale,
    backElbX,
    backElbY
  );
  ctx.restore();

  // 图层 2：远侧 2-Bone 弯膝腿与厚底棕靴
  drawLegAndBoot(
    ctx,
    mix(4.2, 3.5, bodyProfile) * bodyScale,
    hipY,
    backFootX,
    backFootY,
    overallBot,
    overallStroke,
    backTilt,
    legW,
    bootLen,
    bootH,
    bodyProfile > 0.25 ? 1 : -0.6,
    bodyProfile
  );

  // 图层 3：倾转躯干（红衬衫 + 渐变蓝工装背带裤 + 2.5D 背带与金扣）
  ctx.save();
  ctx.translate(0, hipY);
  ctx.rotate(torsoAngle);
  ctx.translate(0, -hipY);

  roundRectPath(ctx, -torsoW * 0.48, torsoTop, torsoW * 0.96, torsoH * 0.72, 6.5 * bodyScale);
  ctx.fillStyle = shirtFill;
  ctx.fill();
  ctx.strokeStyle = shirtStroke;
  ctx.lineWidth = 1.45;
  ctx.stroke();

  const ovGrad = ctx.createLinearGradient(0, torsoTop + torsoH * 0.3, 0, hipY + 5);
  ovGrad.addColorStop(0, overallTop);
  ovGrad.addColorStop(1, overallBot);
  roundRectPath(
    ctx,
    -torsoW * 0.47,
    torsoTop + torsoH * 0.36,
    torsoW * 0.94,
    torsoH * 0.64,
    6 * bodyScale
  );
  ctx.fillStyle = ovGrad;
  ctx.fill();
  ctx.strokeStyle = overallStroke;
  ctx.lineWidth = 1.45;
  ctx.stroke();

  const strapW = 3.6 * bodyScale;
  const strapH = torsoH * 0.42;
  const strapLeftX = mix(-5.4, -4.6, bodyProfile) * bodyScale;
  const strapRightX = mix(1.8, 3.0, bodyProfile) * bodyScale;
  for (const sx of [strapLeftX, strapRightX]) {
    ctx.fillStyle = overallTop;
    ctx.strokeStyle = overallStroke;
    ctx.lineWidth = 1.05;
    roundRectPath(ctx, sx, torsoTop + 1, strapW, strapH, 1.5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fde047';
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.arc(sx + strapW * 0.5, torsoTop + strapH + 0.5, 2.15 * bodyScale, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  // 图层 4：近侧 2-Bone 弯膝腿与厚底棕靴
  drawLegAndBoot(
    ctx,
    mix(-4.2, -3.2, bodyProfile) * bodyScale,
    hipY,
    frontFootX,
    frontFootY,
    overallTop,
    overallStroke,
    frontTilt,
    legW,
    bootLen,
    bootH,
    1,
    bodyProfile
  );

  // 计算倾转后的颈顶头部中心点，随后脱离 bodyDir 独立绘制 2.5D 转头！
  const neckDx = mix(0, 1.2 * bodyScale, bodyProfile);
  const neckDy = headY - hipY;
  const rotNeckX = neckDx * Math.cos(torsoAngle) - neckDy * Math.sin(torsoAngle);
  const rotNeckY = hipY + neckDx * Math.sin(torsoAngle) + neckDy * Math.cos(torsoAngle);
  const headWorldX = bodyDir * rotNeckX;
  const headWorldY = rotNeckY;

  ctx.restore(); // 暂时退出 bodyDir，进入世界脚底坐标系画独立转向的头部

  // 图层 5：2.5D 先行转向的头部 + 独立弹簧红帽（永不被肢体遮挡）
  ctx.save();
  ctx.translate(headWorldX, headWorldY);
  ctx.rotate(bodyDir * torsoAngle * 0.45);
  drawMarioHead(ctx, {
    isFire,
    blinking: p.blinkTimer <= 0,
    scale: headScale,
    yaw: pose.headYaw,
    capLiftY: pose.capLiftY,
    capShiftX: pose.capShiftX,
    capTilt: pose.capTilt,
    expression: pose.expression,
  });
  ctx.restore();

  // 图层 6：近侧手臂（回到 bodyDir，在肩膀下方活动，绝不上举挡脸）
  ctx.save();
  ctx.scale(bodyDir, 1);
  ctx.translate(0, hipY);
  ctx.rotate(torsoAngle);
  ctx.translate(0, -hipY);
  drawArm(
    ctx,
    frontShX,
    frontShY,
    frontHandX,
    frontHandY,
    shirtFill,
    shirtStroke,
    4.8 * bodyScale,
    4.4 * bodyScale,
    frontElbX,
    frontElbY
  );
  ctx.restore();
}

const FALLBACK_POSE: MarioAnimPose = {
  headYaw: 1,
  bodyYaw: 1,
  turnPulse: 0,
  turnHopY: 0,
  speedBlend: 0,
  sprintBlend: 0,
  skidBlend: 0,
  crouchBlend: 0,
  glideBlend: 0,
  wallBlend: 0,
  wallDir: 0,
  airBlend: 0,
  airArc: 0,
  runPhase: 0,
  idleTime: 0,
  scaleX: 1,
  scaleY: 1,
  capLiftY: 0,
  capShiftX: 0,
  capTilt: 0,
  glideSway: 0,
  trunkBurst: 0,
  expression: 'neutral',
};

/**
 * 马力欧角色统一渲染入口（支持红帽滑翔伞、2.5D 转身、大象变身与弹性形变）
 */
export function drawMarioSprite(
  ctx: CanvasRenderingContext2D,
  snap: WonderSnapshot,
  camX: number,
  animPose?: MarioAnimPose
): void {
  const p = snap.player;
  if (p.invincibleTimer > 0 && Math.floor(snap.tick / 3) % 2 === 1) return;

  const pose: MarioAnimPose = animPose ?? { ...FALLBACK_POSE, headYaw: p.facing, bodyYaw: p.facing };
  const sx = p.x - camX;
  const footX = sx + p.w * 0.5;
  const footY = p.y + p.h;

  ctx.save();
  if (p.onGround) {
    drawContactShadow(ctx, footX, footY + 1, p.w * (0.52 + pose.sprintBlend * 0.08), 4.2, 0.28);
  }

  // 红帽滑翔伞（随 glideSway 柔和钟摆晃动）
  if (p.gliding) {
    const hatAnchorY = p.power === 'small' ? footY - 46 : footY - 58;
    ctx.save();
    ctx.translate(footX, hatAnchorY);
    ctx.rotate(pose.glideSway);

    ctx.strokeStyle = '#fef3c7';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-22, -6);
    ctx.lineTo(-6, 13);
    ctx.moveTo(22, -6);
    ctx.lineTo(6, 13);
    ctx.stroke();

    const capGrad = ctx.createRadialGradient(-6, -22, 3, 0, -12, 32);
    capGrad.addColorStop(0, '#ff6b7a');
    capGrad.addColorStop(0.55, '#e60012');
    capGrad.addColorStop(1, '#9f1239');
    ctx.fillStyle = capGrad;
    ctx.strokeStyle = '#4c0519';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, -6, 29, Math.PI, 0);
    ctx.quadraticCurveTo(0, -12, -29, -6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    drawBadgeM(ctx, 0, -21, 9, 8.2, 0, '#ffffff', '#9f1239', '#e60012');
    ctx.restore();
  }

  // 脚底锚点（叠加二阶表现层弹性形变与转身微踮）
  ctx.translate(footX, footY + pose.turnHopY);
  ctx.scale(p.squashX * pose.scaleX, p.squashY * pose.scaleY);

  if (p.power === 'elephant') {
    drawElephantMarioSprite(ctx, snap, pose);
  } else {
    drawHumanoidMarioSprite(ctx, snap, pose);
  }

  ctx.restore();
}
