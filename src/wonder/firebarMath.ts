import { WonderFireBar } from './types';

/**
 * 计算 pendulum 折返快慢刀在归一化相位 u ∈ [0, 1) 下的角度与瞬时倍率
 */
export function evalPendulumPhase(
  u: number,
  baseAngle: number,
  swingArc: number,
  dir: number
): { angle: number; speedMult: number } {
  if (u < 0.62) {
    // 慢速拖刀蓄力拉至一侧端点
    const p = u / 0.62;
    const s = -Math.cos(Math.PI * p);
    return {
      angle: baseAngle + dir * swingArc * s,
      speedMult: 0.45 * Math.sin(Math.PI * p),
    };
  }
  if (u < 0.72) {
    // 端点短暂悬停蓄力前摇
    return {
      angle: baseAngle + dir * swingArc,
      speedMult: 0.05,
    };
  }
  // 回马枪高速反向抽回
  const p = (u - 0.72) / 0.28;
  const s = 1 - 2 * p * p * (3 - 2 * p);
  return {
    angle: baseAngle + dir * swingArc * s,
    speedMult: -2.5 * Math.max(0.3, 6 * p * (1 - p)),
  };
}

/**
 * 步进单根旋转火杆的角度与快慢刀状态（支持 steady / surge / beat_shift / pendulum）
 */
export function stepFireBarState(
  fb: WonderFireBar,
  dt: number,
  wonderSpeedMult: number,
  beatPhase: 'red' | 'blue'
): void {
  const mode = fb.mode ?? 'steady';
  if (mode === 'steady') {
    fb.angle += fb.angularSpeed * wonderSpeedMult * dt;
    fb.currentSpeedMult = 1;
    return;
  }

  const period = Math.max(0.4, fb.cyclePeriod ?? 2.4);
  const phase = fb.cyclePhase ?? 0;

  if (mode === 'beat_shift') {
    const fastOnRed = phase >= 0;
    const isFast = fastOnRed ? beatPhase === 'red' : beatPhase === 'blue';
    const mult = isFast ? (fb.fastMult ?? 2.2) : (fb.slowMult ?? 0.32);
    fb.cycleTimer = (fb.cycleTimer ?? 0) + dt * wonderSpeedMult;
    fb.angle += fb.angularSpeed * mult * wonderSpeedMult * dt;
    fb.currentSpeedMult = mult;
    return;
  }

  fb.cycleTimer = (fb.cycleTimer ?? 0) + dt * wonderSpeedMult;
  const u = (((fb.cycleTimer + phase) % period) + period) % period / period;

  if (mode === 'surge') {
    const surgeRatio = Math.max(0.15, Math.min(0.6, fb.surgeRatio ?? 0.34));
    const slowMult = fb.slowMult ?? 0.26;
    const fastMult = fb.fastMult ?? 2.45;
    const slowEnd = 1 - surgeRatio;
    const mult =
      u < slowEnd - 0.08
        ? slowMult
        : u < slowEnd
          ? slowMult * 0.4
          : fastMult;
    fb.angle += fb.angularSpeed * mult * wonderSpeedMult * dt;
    fb.currentSpeedMult = mult;
    return;
  }

  // pendulum（回马枪折返快慢刀）
  const base = fb.baseAngle ?? 0;
  const arc = fb.swingArc ?? 1.2;
  const dir = fb.angularSpeed >= 0 ? 1 : -1;
  const { angle, speedMult } = evalPendulumPhase(u, base, arc, dir);
  fb.angle = angle;
  fb.currentSpeedMult = speedMult;
}
