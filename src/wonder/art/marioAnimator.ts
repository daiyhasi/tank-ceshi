import { FIXED_DT, RUN_MAX_SPEED, WALK_MAX_SPEED } from '../constants';
import { WonderSnapshot } from '../types';

export type MarioExpression = 'neutral' | 'happy' | 'effort' | 'surprised';

export interface MarioAnimPose {
  /** 头部 2.5D 水平朝向 (-1 左 .. 0 正面 .. +1 右)，转头先行 */
  headYaw: number;
  /** 躯干 2.5D 水平朝向 (-1 .. +1)，稍滞后于头部以呈现拧身美感 */
  bodyYaw: number;
  /** 转身瞬间活跃脉冲 (0..1) */
  turnPulse: number;
  /** 转身时的轻盈一踮偏移 (px, 负值向上) */
  turnHopY: number;

  /** 连续步态权重：移动混合 (0 站立 .. 1 移动) */
  speedBlend: number;
  /** 全速冲刺飞人权重 (0..1) */
  sprintBlend: number;
  /** 急刹后仰权重 (0..1) */
  skidBlend: number;
  /** 下蹲权重 (0..1) */
  crouchBlend: number;
  /** 滑翔伞权重 (0..1) */
  glideBlend: number;
  /** 贴墙滑落权重 (0..1) */
  wallBlend: number;
  /** 贴墙方向 (-1 左墙 / 0 无 / 1 右墙) */
  wallDir: number;
  /** 滞空权重 (0..1) */
  airBlend: number;
  /** 连续跳跃弧度 (+1 猛烈上升 .. 0 最高点 .. -1 高速俯冲) */
  airArc: number;

  /** 连续奔跑步伐相位 (弧度) */
  runPhase: number;
  /** 连续站立呼吸与微动计时 (秒) */
  idleTime: number;

  /** 表现层二阶欠阻尼弹簧挤压拉伸 */
  scaleX: number;
  scaleY: number;

  /** 红帽独立次级惯性 (Cap Lag & Tilt) */
  capLiftY: number;
  capShiftX: number;
  capTilt: number;

  /** 滑翔伞摇曳偏角 */
  glideSway: number;
  /** 大象甩鼻扭腰脉冲 (0..1) */
  trunkBurst: number;
  /** 角色情境表情 */
  expression: MarioExpression;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function expSmooth(current: number, target: number, rate: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-rate * dt));
}

function stepSpring(
  val: number,
  vel: number,
  target: number,
  stiffness: number,
  damping: number,
  dt: number
): [number, number] {
  const steps = Math.max(1, Math.min(4, Math.ceil(dt / 0.017)));
  const h = dt / steps;
  let x = val;
  let v = vel;
  for (let i = 0; i < steps; i++) {
    const acc = (target - x) * stiffness - v * damping;
    v += acc * h;
    x += v * h;
  }
  return [x, v];
}

/**
 * Switch《超级马力欧兄弟 惊奇》二阶弹簧 2.5D 角色动画器
 * 在渲染层独立驱动转头先行拧身、弯膝步态连续混合、红帽惯性滞后与弹性着陆
 */
export class MarioAnimator {
  private initialized = false;
  private lastTick = -1;
  private lastLevelIdx = -1;
  private lastX = 0;
  private lastY = 0;
  private wasOnGround = true;
  private prevVy = 0;
  private prevVx = 0;
  private lastTargetFacing = 1;

  // 2.5D 立体转身弹簧状态
  private headYaw = 1;
  private headYawVel = 0;
  private bodyYaw = 1;
  private bodyYawVel = 0;
  private turnPulse = 0;

  // 连续混合权重
  private speedBlend = 0;
  private sprintBlend = 0;
  private skidBlend = 0;
  private crouchBlend = 0;
  private glideBlend = 0;
  private wallBlend = 0;
  private wallDir = 0;
  private airBlend = 0;
  private airArc = 0;

  // 相位与计时
  private runPhase = 0;
  private idleTime = 0;

  // 挤压拉伸二阶弹簧
  private stretchVal = 1;
  private stretchVel = 0;

  // 红帽独立次级惯性弹簧
  private capLiftY = 0;
  private capLiftVel = 0;
  private capShiftX = 0;
  private capShiftVel = 0;
  private capTilt = 0;
  private capTiltVel = 0;

  private glideSway = 0;
  private lastPose: MarioAnimPose = this.snapshotPose(0, 'neutral');

  private reset(snap: WonderSnapshot): void {
    const p = snap.player;
    const face = p.facing;
    this.initialized = true;
    this.lastTick = snap.tick;
    this.lastLevelIdx = snap.levelIndex;
    this.lastX = p.x;
    this.lastY = p.y;
    this.wasOnGround = p.onGround;
    this.prevVy = p.vy;
    this.prevVx = p.vx;
    this.lastTargetFacing = face;

    this.headYaw = face;
    this.headYawVel = 0;
    this.bodyYaw = face;
    this.bodyYawVel = 0;
    this.turnPulse = 0;

    this.speedBlend = 0;
    this.sprintBlend = 0;
    this.skidBlend = 0;
    this.crouchBlend = p.crouching ? 1 : 0;
    this.glideBlend = p.gliding ? 1 : 0;
    this.wallBlend = !p.onGround && p.onWall !== 0 ? 1 : 0;
    this.wallDir = p.onWall;
    this.airBlend = p.onGround ? 0 : 1;
    this.airArc = clamp(-p.vy / 460, -1, 1);

    this.runPhase = 0;
    this.idleTime = 0;
    this.stretchVal = 1;
    this.stretchVel = 0;

    this.capLiftY = 0;
    this.capLiftVel = 0;
    this.capShiftX = 0;
    this.capShiftVel = 0;
    this.capTilt = 0;
    this.capTiltVel = 0;
    this.glideSway = 0;

    this.lastPose = this.snapshotPose(0, 'neutral');
  }

  update(snap: WonderSnapshot): MarioAnimPose {
    const p = snap.player;
    if (
      !this.initialized ||
      snap.levelIndex !== this.lastLevelIdx ||
      snap.tick < this.lastTick ||
      snap.tick - this.lastTick > 60 ||
      Math.hypot(p.x - this.lastX, p.y - this.lastY) > 160
    ) {
      this.reset(snap);
      return this.lastPose;
    }

    const deltaTicks = snap.tick - this.lastTick;
    // 暂停时 tick 不变：精准冻结当前动画帧
    if (deltaTicks <= 0) {
      return this.lastPose;
    }

    const dt = Math.min(0.08, deltaTicks * FIXED_DT);
    this.lastTick = snap.tick;
    this.lastX = p.x;
    this.lastY = p.y;

    this.idleTime += dt;

    // 1. 决定头部与身体的期望朝向（贴墙时脸朝反方向准备蹬墙跳）
    const isWalled = !p.onGround && p.onWall !== 0;
    const targetHeadFacing = isWalled ? -p.onWall : p.facing;
    const targetBodyFacing = isWalled ? -p.onWall : p.facing;

    if (targetHeadFacing !== this.lastTargetFacing) {
      this.turnPulse = 1;
      this.lastTargetFacing = targetHeadFacing;
      // 转身瞬间注入一点水平帽檐滞后感
      this.capShiftVel -= targetHeadFacing * 18;
    }

    // 头先转（高刚度高响应），躯干随后拧转
    [this.headYaw, this.headYawVel] = stepSpring(
      this.headYaw,
      this.headYawVel,
      targetHeadFacing,
      540,
      34,
      dt
    );
    [this.bodyYaw, this.bodyYawVel] = stepSpring(
      this.bodyYaw,
      this.bodyYawVel,
      targetBodyFacing,
      275,
      27,
      dt
    );
    this.headYaw = clamp(this.headYaw, -1.08, 1.08);
    this.bodyYaw = clamp(this.bodyYaw, -1.08, 1.08);

    const turnAngleDiff = Math.abs(this.headYaw - this.bodyYaw);
    this.turnPulse = Math.max(expSmooth(this.turnPulse, 0, 9.5, dt), clamp(turnAngleDiff * 0.85, 0, 1));

    // 2. 起跳/落地二阶欠阻尼弹性冲量
    if (this.wasOnGround && !p.onGround && p.vy < -150) {
      this.stretchVel += 4.6;
      this.capLiftVel += 18; // 帽子比身体慢一拍向上起飞（先略微下压再弹起）
    } else if (!this.wasOnGround && p.onGround) {
      const impact = clamp(this.prevVy / 600, 0.25, 1.18);
      this.stretchVel -= 6.4 * impact;
      this.capLiftVel += 26 * impact; // 落地时帽檐因惯性向下点一下头再弹起
    } else if (!p.onGround && this.prevVy > 80 && p.vy < -260) {
      // 空中踩怪反弹拉伸
      this.stretchVel += 3.8;
    }

    [this.stretchVal, this.stretchVel] = stepSpring(this.stretchVal, this.stretchVel, 1, 340, 22, dt);

    // 3. 各动作状态连续权重平滑混合
    const absVx = Math.abs(p.vx);
    const accelX = clamp((p.vx - this.prevVx) / Math.max(0.008, dt), -1800, 1800);

    const targetSpeedBlend = clamp(absVx / 55, 0, 1);
    const targetSprint =
      absVx > WALK_MAX_SPEED + 20 && p.onGround && !p.skidding && !p.crouching
        ? clamp((absVx - WALK_MAX_SPEED) / (RUN_MAX_SPEED - WALK_MAX_SPEED), 0, 1)
        : 0;
    const targetSkid = p.skidding ? 1 : 0;
    const targetCrouch = p.crouching ? 1 : 0;
    const targetGlide = p.gliding ? 1 : 0;
    const targetWall = isWalled ? 1 : 0;
    const targetAir = p.onGround ? 0 : 1;
    const targetAirArc = p.onGround ? 0 : clamp(-p.vy / 440, -1, 1);

    this.speedBlend = expSmooth(this.speedBlend, targetSpeedBlend, 18, dt);
    this.sprintBlend = expSmooth(this.sprintBlend, targetSprint, 10, dt);
    this.skidBlend = expSmooth(this.skidBlend, targetSkid, 24, dt);
    this.crouchBlend = expSmooth(this.crouchBlend, targetCrouch, 22, dt);
    this.glideBlend = expSmooth(this.glideBlend, targetGlide, 18, dt);
    this.wallBlend = expSmooth(this.wallBlend, targetWall, 22, dt);
    if (isWalled) {
      this.wallDir = p.onWall;
    } else if (this.wallBlend < 0.05) {
      this.wallDir = 0;
    }
    this.airBlend = expSmooth(this.airBlend, targetAir, 19, dt);
    this.airArc = expSmooth(this.airArc, targetAirArc, 17, dt);

    // 4. 连续步伐相位（随真实水平速度无缝升频）
    if (p.onGround && !p.skidding && absVx > 10) {
      const speedNorm = absVx / WALK_MAX_SPEED;
      const freq = 7.8 + speedNorm * 10.2;
      this.runPhase += freq * dt;
    } else if (!p.onGround && !p.gliding && !isWalled && absVx > 45) {
      // 空中轻微缓慢过渡腿部动态
      this.runPhase += 2.2 * dt;
    }

    // 5. 独立红帽惯性弹簧 (Cap Lag & Tilt)
    let targetLiftY = 0;
    if (!p.onGround) {
      if (p.vy > 40) {
        // 下落时气流轻托帽檐浮起
        targetLiftY = -clamp((p.vy - 40) / 380, 0, 1) * 3.4;
      } else if (p.vy < -160) {
        // 起跳飙升瞬间帽子稍微压滞
        targetLiftY = 1.2;
      }
    } else if (p.crouching) {
      targetLiftY = 0.6;
    }

    const headDir = this.headYaw >= 0 ? 1 : -1;
    // 转成局部视角(+X 为前方)的帽子前后位移与倾角
    const targetCapShiftX = clamp(-accelX * 0.0014 * headDir - p.vx * 0.003 * headDir, -2.2, 2.2);
    let targetCapTilt = 0;
    if (p.skidding) {
      targetCapTilt = 0.16; // 急刹惯性向前甩斜
    } else if (this.sprintBlend > 0.2) {
      targetCapTilt = -0.1 * this.sprintBlend; // 迎风冲刺帽檐微仰
    } else if (!p.onGround) {
      targetCapTilt = clamp(-p.vy / 2600, -0.14, 0.14);
    }

    [this.capLiftY, this.capLiftVel] = stepSpring(this.capLiftY, this.capLiftVel, targetLiftY, 270, 16, dt);
    [this.capShiftX, this.capShiftVel] = stepSpring(this.capShiftX, this.capShiftVel, targetCapShiftX, 240, 18, dt);
    [this.capTilt, this.capTiltVel] = stepSpring(this.capTilt, this.capTiltVel, targetCapTilt, 250, 16, dt);

    // 6. 滑翔伞摇曳摆幅
    const targetGlideSway = p.gliding
      ? clamp(-p.vx / 520, -0.22, 0.22) + Math.sin(this.idleTime * 4.2) * 0.08
      : 0;
    this.glideSway = expSmooth(this.glideSway, targetGlideSway, 12, dt);

    // 7. 情境表情计算
    let expression: MarioExpression = 'neutral';
    if (this.skidBlend > 0.35 || this.wallBlend > 0.45 || p.trunkSwingTimer > 0.03) {
      expression = 'effort';
    } else if (!p.onGround && !p.gliding && p.vy > 440) {
      expression = 'surprised';
    } else if (this.sprintBlend > 0.45 || (!p.onGround && p.vy < -190 && !p.gliding)) {
      expression = 'happy';
    }

    this.wasOnGround = p.onGround;
    this.prevVy = p.vy;
    this.prevVx = p.vx;

    const trunkBurst = p.trunkSwingTimer > 0 ? clamp(p.trunkSwingTimer / 0.24, 0, 1) : 0;
    this.lastPose = this.snapshotPose(trunkBurst, expression);
    return this.lastPose;
  }

  private snapshotPose(trunkBurst: number, expression: MarioExpression): MarioAnimPose {
    const sy = clamp(this.stretchVal, 0.72, 1.32);
    const sx = 1 / Math.sqrt(sy);
    return {
      headYaw: this.headYaw,
      bodyYaw: this.bodyYaw,
      turnPulse: this.turnPulse,
      turnHopY: -Math.sin(clamp(this.turnPulse, 0, 1) * Math.PI) * 3.2,
      speedBlend: this.speedBlend,
      sprintBlend: this.sprintBlend,
      skidBlend: this.skidBlend,
      crouchBlend: this.crouchBlend,
      glideBlend: this.glideBlend,
      wallBlend: this.wallBlend,
      wallDir: this.wallDir,
      airBlend: this.airBlend,
      airArc: this.airArc,
      runPhase: this.runPhase,
      idleTime: this.idleTime,
      scaleX: sx,
      scaleY: sy,
      capLiftY: clamp(this.capLiftY, -4.5, 3.5),
      capShiftX: clamp(this.capShiftX, -2.5, 2.5),
      capTilt: clamp(this.capTilt, -0.26, 0.26),
      glideSway: this.glideSway,
      trunkBurst,
      expression,
    };
  }
}
