import { Vec2, WallSegment } from './types';
import { WALL_HALF_THICKNESS } from './constants';

const EPS = 1e-6;

/** 将数值限制到 [min, max] 区间 */
export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

/** 将角度归一化到 (-PI, PI] */
export function normalizeAngle(angle: number): number {
  let a = angle % (Math.PI * 2);
  if (a > Math.PI) a -= Math.PI * 2;
  if (a <= -Math.PI) a += Math.PI * 2;
  return a;
}

/** 两点距离平方 */
export function distSq(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

/** 求点 P 到线段 AB 的最近点及归一化参数 u */
export function closestPointOnSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): { x: number; y: number; u: number } {
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby;
  if (lenSq <= 1e-12) {
    return { x: ax, y: ay, u: 0 };
  }
  const u = clamp(((px - ax) * abx + (py - ay) * aby) / lenSq, 0, 1);
  return {
    x: ax + abx * u,
    y: ay + aby * u,
    u,
  };
}

/** 求点到线段的最短距离平方 */
export function distSqPointToSegment(
  px: number,
  py: number,
  seg: WallSegment
): number {
  const cp = closestPointOnSegment(px, py, seg.x1, seg.y1, seg.x2, seg.y2);
  return distSq(px, py, cp.x, cp.y);
}

/** 连续碰撞检测命中结果 */
export interface SweepHit {
  t: number; // 碰撞时间（秒）
  x: number; // 碰撞时刻圆心 X
  y: number; // 碰撞时刻圆心 Y
  nx: number; // 碰撞表面单位外法线 X
  ny: number; // 碰撞表面单位外法线 Y
}

/**
 * 连续检测运动点 (p0 + v * t, t ∈ [0, maxT]) 与静态圆 (center, radius) 的最早碰撞
 * 仅检测朝圆内逼近的碰撞（dot(v, n) < -1e-6）
 */
export function sweepPointAgainstCircle(
  p0x: number,
  p0y: number,
  vx: number,
  vy: number,
  maxT: number,
  cx: number,
  cy: number,
  radius: number
): SweepHit | null {
  const rx = p0x - cx;
  const ry = p0y - cy;
  const a = vx * vx + vy * vy;
  if (a <= 1e-12) return null;

  const rSq = radius * radius;
  const c = rx * rx + ry * ry - rSq;
  const b = rx * vx + ry * vy;

  // 若初始已经略微压入圆内，但仍朝圆心靠近，则在 t=0 立即触发碰撞
  if (c <= 0) {
    if (b < -EPS) {
      const dist = Math.hypot(rx, ry);
      const nx = dist > 1e-9 ? rx / dist : -vx / Math.sqrt(a);
      const ny = dist > 1e-9 ? ry / dist : -vy / Math.sqrt(a);
      return { t: 0, x: p0x, y: p0y, nx, ny };
    }
    return null;
  }

  // 解二次方程 a*t^2 + 2*b*t + c = 0
  if (b >= 0) return null; // 正在远离
  const disc = b * b - a * c;
  if (disc < 0) return null;

  const t = (-b - Math.sqrt(disc)) / a;
  if (t < -1e-9 || t > maxT) return null;

  const clampedT = Math.max(0, t);
  const hx = p0x + vx * clampedT;
  const hy = p0y + vy * clampedT;
  const dx = hx - cx;
  const dy = hy - cy;
  const len = Math.hypot(dx, dy);
  if (len <= 1e-9) return null;
  const nx = dx / len;
  const ny = dy / len;

  if (vx * nx + vy * ny >= -EPS) return null;
  return { t: clampedT, x: hx, y: hy, nx, ny };
}

/**
 * 连续检测运动圆（等价于运动点与半径扩大为 radius 的胶囊体）与墙体线段的最早碰撞
 * 胶囊体 = 线段两侧平行平移线 + 两个端点圆弧，保证 360° 与斜角/端点反射绝对精确
 */
export function sweepPointAgainstCapsule(
  p0x: number,
  p0y: number,
  vx: number,
  vy: number,
  maxT: number,
  wall: WallSegment,
  radius: number
): SweepHit | null {
  const sx = wall.x2 - wall.x1;
  const sy = wall.y2 - wall.y1;
  const segLen = Math.hypot(sx, sy);

  let best: SweepHit | null = null;
  const consider = (hit: SweepHit | null) => {
    if (!hit) return;
    if (!best || hit.t < best.t) {
      best = hit;
    }
  };

  if (segLen > 1e-9) {
    // 线段单位切向量 (tx, ty) 与两侧法向量 ±(nx, ny)
    const tx = sx / segLen;
    const ty = sy / segLen;
    const baseNx = -ty;
    const baseNy = tx;

    // 分别检查胶囊体的正面和背面两条平移线段
    for (const sign of [1, -1] as const) {
      const nx = baseNx * sign;
      const ny = baseNy * sign;
      const vn = vx * nx + vy * ny;
      // 只在速度朝向该侧面时可能碰撞
      if (vn >= -EPS) continue;

      // 从墙体任意点到初始点的法向带符号距离
      const relX = p0x - wall.x1;
      const relY = p0y - wall.y1;
      const dist = relX * nx + relY * ny;

      let tHit: number | null = null;
      if (dist >= radius - 1e-7) {
        const t = (radius - dist) / vn;
        if (t >= -1e-9 && t <= maxT) {
          tHit = Math.max(0, t);
        }
      } else if (dist > -radius * 0.5) {
        // 轻微渗透且正在往墙内运动，立即在 t=0 反射
        tHit = 0;
      }

      if (tHit !== null) {
        const hx = p0x + vx * tHit;
        const hy = p0y + vy * tHit;
        const proj = (hx - wall.x1) * tx + (hy - wall.y1) * ty;
        if (proj >= -1e-6 && proj <= segLen + 1e-6) {
          consider({ t: tHit, x: hx, y: hy, nx, ny });
        }
      }
    }
  }

  // 检查两个端点圆弧
  consider(
    sweepPointAgainstCircle(p0x, p0y, vx, vy, maxT, wall.x1, wall.y1, radius)
  );
  consider(
    sweepPointAgainstCircle(p0x, p0y, vx, vy, maxT, wall.x2, wall.y2, radius)
  );

  return best;
}

/**
 * 在墙体集合中查找运动圆的最早碰撞点
 */
export function findEarliestWallHit(
  p0x: number,
  p0y: number,
  vx: number,
  vy: number,
  maxT: number,
  walls: readonly WallSegment[],
  radius: number
): SweepHit | null {
  let best: SweepHit | null = null;
  for (let i = 0; i < walls.length; i++) {
    const hit = sweepPointAgainstCapsule(p0x, p0y, vx, vy, maxT, walls[i], radius);
    if (hit && (!best || hit.t < best.t)) {
      best = hit;
      maxT = hit.t; // 缩窄后续搜索上界
    }
  }
  return best;
}

/**
 * 预测子弹沿给定方向发射后的折线轨迹（供 Canvas 调试弹道预测线与 Bot 辅助使用）
 */
export function traceBulletPath(
  originX: number,
  originY: number,
  angle: number,
  walls: readonly WallSegment[],
  maxBounces = 2,
  maxDistance = 900,
  bulletRadius = 4,
  wallHalfThickness = WALL_HALF_THICKNESS
): Vec2[] {
  const points: Vec2[] = [{ x: originX, y: originY }];
  const combinedRadius = bulletRadius + wallHalfThickness;
  let x = originX;
  let y = originY;
  let dx = Math.cos(angle);
  let dy = Math.sin(angle);
  let remainingDist = maxDistance;

  for (let b = 0; b <= maxBounces; b++) {
    if (remainingDist <= 1e-3) break;
    const hit = findEarliestWallHit(
      x,
      y,
      dx,
      dy,
      remainingDist,
      walls,
      combinedRadius
    );
    if (!hit) {
      points.push({
        x: x + dx * remainingDist,
        y: y + dy * remainingDist,
      });
      break;
    }

    const hx = hit.x + hit.nx * 0.05;
    const hy = hit.y + hit.ny * 0.05;
    points.push({ x: hx, y: hy });

    remainingDist -= hit.t;
    const dot = dx * hit.nx + dy * hit.ny;
    dx = dx - 2 * dot * hit.nx;
    dy = dy - 2 * dot * hit.ny;
    const len = Math.hypot(dx, dy);
    if (len > 1e-9) {
      dx /= len;
      dy /= len;
    }
    x = hx;
    y = hy;
  }

  return points;
}
