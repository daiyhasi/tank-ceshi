import {
  BARREL_LENGTH,
  BULLET_LIFETIME,
  BULLET_RADIUS,
  BULLET_SPEED,
  FIRE_COOLDOWN,
  MAX_ACTIVE_BULLETS,
  MAX_BULLET_SUBSTEPS,
  SELF_HIT_GRACE_TIME,
  TANK_RADIUS,
  TANK_REVERSE_SPEED,
  TANK_SPEED,
  TANK_TURN_SPEED,
  TANK_WALL_RESOLVE_ITERATIONS,
  WALL_HALF_THICKNESS,
  WALL_PUSH_EPSILON,
} from './constants';
import {
  clamp,
  closestPointOnSegment,
  findEarliestWallHit,
  normalizeAngle,
  sweepPointAgainstCircle,
} from './math';
import {
  BotCommand,
  BulletEntity,
  KillEvent,
  MazeData,
  TankEntity,
} from './types';

/**
 * 将坦克限制在墙体外部（圆 vs 线段胶囊推离 + 场地外框兜底）
 */
export function resolveTankWallCollisions(
  tank: TankEntity,
  maze: MazeData
): void {
  const minDist = TANK_RADIUS + maze.wallHalfThickness;
  const minDistSq = minDist * minDist;

  for (let iter = 0; iter < TANK_WALL_RESOLVE_ITERATIONS; iter++) {
    let pushed = false;
    for (let i = 0; i < maze.walls.length; i++) {
      const w = maze.walls[i];
      const cp = closestPointOnSegment(tank.x, tank.y, w.x1, w.y1, w.x2, w.y2);
      const dx = tank.x - cp.x;
      const dy = tank.y - cp.y;
      const dSq = dx * dx + dy * dy;

      if (dSq < minDistSq) {
        const d = Math.sqrt(dSq);
        if (d > 1e-6) {
          const overlap = minDist - d;
          tank.x += (dx / d) * overlap;
          tank.y += (dy / d) * overlap;
        } else {
          // 圆心正好落在墙中线上的极端情况，沿线段法线推开
          const sx = w.x2 - w.x1;
          const sy = w.y2 - w.y1;
          const len = Math.hypot(sx, sy) || 1;
          tank.x += (-sy / len) * minDist;
          tank.y += (sx / len) * minDist;
        }
        pushed = true;
      }
    }
    if (!pushed) break;
  }

  // 外框安全兜底，确保坦克中心永不越界
  const margin = TANK_RADIUS + maze.wallHalfThickness;
  tank.x = clamp(tank.x, margin, maze.width - margin);
  tank.y = clamp(tank.y, margin, maze.height - margin);
}

/**
 * 推进所有存活坦克的位置与转向，执行坦克-墙体防卡死推离与坦克-坦克圆形碰撞分离
 */
export function stepTanks(
  tanks: TankEntity[],
  commands: Record<string, BotCommand>,
  maze: MazeData,
  dt: number
): void {
  for (let i = 0; i < tanks.length; i++) {
    const tank = tanks[i];
    if (!tank.alive) {
      tank.vx = 0;
      tank.vy = 0;
      continue;
    }

    tank.aliveDuration += dt;
    if (tank.cooldown > 0) {
      tank.cooldown = Math.max(0, tank.cooldown - dt);
    }
    if (tank.recoil > 0) {
      tank.recoil = Math.max(0, tank.recoil - dt * 5.5);
    }

    const cmd = commands[tank.id];
    const move = cmd ? clamp(cmd.move, -1, 1) : 0;
    const turn = cmd ? clamp(cmd.turn, -1, 1) : 0;

    tank.angle = normalizeAngle(tank.angle + turn * TANK_TURN_SPEED * dt);

    const speed =
      move >= 0 ? move * TANK_SPEED : move * TANK_REVERSE_SPEED;
    const prevX = tank.x;
    const prevY = tank.y;
    tank.x += Math.cos(tank.angle) * speed * dt;
    tank.y += Math.sin(tank.angle) * speed * dt;

    resolveTankWallCollisions(tank, maze);

    tank.vx = (tank.x - prevX) / dt;
    tank.vy = (tank.y - prevY) / dt;
  }

  // 坦克间互撞分离后再重新压回墙内，防止彼此挤入墙中
  const minTankDist = TANK_RADIUS * 2;
  const minTankDistSq = minTankDist * minTankDist;
  for (let i = 0; i < tanks.length; i++) {
    const a = tanks[i];
    if (!a.alive) continue;
    for (let j = i + 1; j < tanks.length; j++) {
      const b = tanks[j];
      if (!b.alive) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dSq = dx * dx + dy * dy;
      if (dSq < minTankDistSq) {
        const d = Math.sqrt(dSq);
        const nx = d > 1e-6 ? dx / d : 1;
        const ny = d > 1e-6 ? dy / d : 0;
        const push = (minTankDist - d) * 0.5;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        resolveTankWallCollisions(a, maze);
        resolveTankWallCollisions(b, maze);
      }
    }
  }
}

export interface FireResult {
  bullet: BulletEntity | null;
  muzzleX: number;
  muzzleY: number;
  immediateBounce: boolean;
}

/**
 * 尝试为指定坦克开火：内置炮管到炮口防穿墙扫描
 * 若贴墙开火导致炮口越过墙体，则在接触面微退位置生成子弹并立即镜面反射（bounces = 1）
 */
export function tryFireBullet(
  tank: TankEntity,
  maze: MazeData,
  nextBulletId: number
): FireResult {
  if (!tank.alive || tank.cooldown > 0 || tank.activeBullets >= MAX_ACTIVE_BULLETS) {
    return { bullet: null, muzzleX: tank.x, muzzleY: tank.y, immediateBounce: false };
  }

  const dirX = Math.cos(tank.angle);
  const dirY = Math.sin(tank.angle);
  const combinedRadius = BULLET_RADIUS + (maze.wallHalfThickness ?? WALL_HALF_THICKNESS);

  // 从坦克中心沿炮管方向扫掠至炮口，检测炮管是否顶进墙内
  const wallHit = findEarliestWallHit(
    tank.x,
    tank.y,
    dirX,
    dirY,
    BARREL_LENGTH,
    maze.walls,
    combinedRadius
  );

  let spawnX = tank.x + dirX * BARREL_LENGTH;
  let spawnY = tank.y + dirY * BARREL_LENGTH;
  let vx = dirX * BULLET_SPEED;
  let vy = dirY * BULLET_SPEED;
  let bounces = 0;
  let immediateBounce = false;

  if (wallHit) {
    // 炮口顶墙：在碰撞点沿法线微退生成，并立刻反射方向（bounces = 1，不再享受自伤保护）
    spawnX = wallHit.x + wallHit.nx * WALL_PUSH_EPSILON;
    spawnY = wallHit.y + wallHit.ny * WALL_PUSH_EPSILON;
    const dot = vx * wallHit.nx + vy * wallHit.ny;
    vx = vx - 2 * dot * wallHit.nx;
    vy = vy - 2 * dot * wallHit.ny;
    bounces = 1;
    immediateBounce = true;
  }

  tank.cooldown = FIRE_COOLDOWN;
  tank.activeBullets += 1;
  tank.ammo = Math.max(0, MAX_ACTIVE_BULLETS - tank.activeBullets);
  tank.recoil = 1;

  const bullet: BulletEntity = {
    id: nextBulletId,
    ownerId: tank.id,
    color: tank.color,
    x: spawnX,
    y: spawnY,
    vx,
    vy,
    bounces,
    age: 0,
    maxAge: BULLET_LIFETIME,
    radius: BULLET_RADIUS,
  };

  return {
    bullet,
    muzzleX: spawnX,
    muzzleY: spawnY,
    immediateBounce,
  };
}

export interface WallBounceEvent {
  x: number;
  y: number;
  nx: number;
  ny: number;
  color: string;
}

export interface StepBulletsResult {
  kills: KillEvent[];
  bounces: WallBounceEvent[];
}

/**
 * 推进所有子弹的连续运动、墙面多次镜面反射、命中坦克与寿命消散
 */
export function stepBullets(
  bullets: BulletEntity[],
  tanks: TankEntity[],
  maze: MazeData,
  dt: number,
  tick: number,
  roundElapsed: number
): StepBulletsResult {
  const kills: KillEvent[] = [];
  const bounceEvents: WallBounceEvent[] = [];
  const tankMap = new Map<string, TankEntity>();
  for (const t of tanks) {
    tankMap.set(t.id, t);
  }

  for (let i = bullets.length - 1; i >= 0; i--) {
    const bullet = bullets[i];
    let remDt = dt;
    let destroyed = false;
    const wallCombinedRadius = bullet.radius + maze.wallHalfThickness;

    for (let step = 0; step < MAX_BULLET_SUBSTEPS && remDt > 1e-7; step++) {
      // 1. 寻找最早墙体碰撞
      const wallHit = findEarliestWallHit(
        bullet.x,
        bullet.y,
        bullet.vx,
        bullet.vy,
        remDt,
        maze.walls,
        wallCombinedRadius
      );
      const tWall = wallHit ? wallHit.t : Number.POSITIVE_INFINITY;

      // 2. 寻找最早坦克命中（仅检查存活坦克；对发射者本身需满足已反弹或超过保护期）
      let hitTank: TankEntity | null = null;
      let tTank = Number.POSITIVE_INFINITY;
      for (let ti = 0; ti < tanks.length; ti++) {
        const tank = tanks[ti];
        if (!tank.alive) continue;
        if (
          tank.id === bullet.ownerId &&
          bullet.bounces === 0 &&
          bullet.age + remDt < SELF_HIT_GRACE_TIME
        ) {
          continue;
        }

        const hit = sweepPointAgainstCircle(
          bullet.x,
          bullet.y,
          bullet.vx,
          bullet.vy,
          Math.min(remDt, tWall),
          tank.x,
          tank.y,
          TANK_RADIUS + bullet.radius
        );

        if (hit && hit.t < tTank) {
          // 额外确认若命中自己且是出膛期，则击中时刻必须满足保护期已过或已反弹
          if (
            tank.id === bullet.ownerId &&
            bullet.bounces === 0 &&
            bullet.age + hit.t < SELF_HIT_GRACE_TIME
          ) {
            continue;
          }
          tTank = hit.t;
          hitTank = tank;
        }
      }

      // 3. 命中坦克优先于同一时刻或之后的墙体碰撞
      if (hitTank && tTank <= tWall) {
        bullet.x += bullet.vx * tTank;
        bullet.y += bullet.vy * tTank;
        hitTank.alive = false;
        destroyed = true;

        const killer = tankMap.get(bullet.ownerId);
        const isSuicide = hitTank.id === bullet.ownerId;
        if (killer && !isSuicide) {
          killer.killsThisRound += 1;
        }

        kills.push({
          tick,
          time: roundElapsed,
          victimId: hitTank.id,
          victimName: hitTank.name,
          victimColor: hitTank.color,
          killerId: killer ? killer.id : bullet.ownerId,
          killerName: killer ? killer.name : bullet.ownerId,
          killerColor: killer ? killer.color : bullet.color,
          isSuicide,
          bounces: bullet.bounces,
          x: hitTank.x,
          y: hitTank.y,
        });
        break;
      }

      // 4. 若先撞墙则做镜面反射
      if (wallHit) {
        bullet.x = wallHit.x + wallHit.nx * WALL_PUSH_EPSILON;
        bullet.y = wallHit.y + wallHit.ny * WALL_PUSH_EPSILON;

        const dot = bullet.vx * wallHit.nx + bullet.vy * wallHit.ny;
        bullet.vx -= 2 * dot * wallHit.nx;
        bullet.vy -= 2 * dot * wallHit.ny;
        bullet.bounces += 1;

        // 归一化速度长度，防止浮点误差长期累计漂移
        const spd = Math.hypot(bullet.vx, bullet.vy);
        if (spd > 1e-6) {
          bullet.vx = (bullet.vx / spd) * BULLET_SPEED;
          bullet.vy = (bullet.vy / spd) * BULLET_SPEED;
        }

        bounceEvents.push({
          x: wallHit.x,
          y: wallHit.y,
          nx: wallHit.nx,
          ny: wallHit.ny,
          color: bullet.color,
        });

        bullet.age += wallHit.t;
        remDt -= wallHit.t;
        continue;
      }

      // 5. 无任何碰撞，推进完整剩余步长
      bullet.x += bullet.vx * remDt;
      bullet.y += bullet.vy * remDt;
      bullet.age += remDt;
      remDt = 0;
    }

    if (destroyed || bullet.age >= bullet.maxAge) {
      const owner = tankMap.get(bullet.ownerId);
      if (owner) {
        owner.activeBullets = Math.max(0, owner.activeBullets - 1);
        owner.ammo = Math.max(0, MAX_ACTIVE_BULLETS - owner.activeBullets);
      }
      bullets.splice(i, 1);
    }
  }

  return { kills, bounces: bounceEvents };
}
