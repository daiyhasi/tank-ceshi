/**
 * Claude 基准策略 Bot：几何镜面反射狙击手
 * 核心思路：利用镜像点法搜索 0~2 次墙面反弹后的瞄准角，同时严格校验首跳防贴墙炸自己
 */
function decide(state, memory) {
  const { me, enemies, bullets, walls, arena, constants } = state;
  if (!enemies || enemies.length === 0) {
    return { move: 0, turn: 0.3, shoot: false, debug: { label: '扫描全图' } };
  }

  function normAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a <= -Math.PI) a += Math.PI * 2;
    return a;
  }

  function rayWalls(ox, oy, dx, dy, maxDist) {
    let bestT = maxDist;
    let bestNx = 0;
    let bestNy = 0;
    let hit = false;
    const pad = constants.wallHalfThickness + constants.bulletRadius;
    for (let i = 0; i < walls.length; i++) {
      const w = walls[i];
      if (Math.abs(w.x1 - w.x2) < 1) {
        if (Math.abs(dx) < 1e-6) continue;
        const wx = w.x1 + (dx > 0 ? -pad : pad);
        const t = (wx - ox) / dx;
        if (t > 0 && t < bestT) {
          const hy = oy + dy * t;
          const y1 = Math.min(w.y1, w.y2) - pad;
          const y2 = Math.max(w.y1, w.y2) + pad;
          if (hy >= y1 && hy <= y2) {
            bestT = t;
            bestNx = dx > 0 ? -1 : 1;
            bestNy = 0;
            hit = true;
          }
        }
      } else {
        if (Math.abs(dy) < 1e-6) continue;
        const wy = w.y1 + (dy > 0 ? -pad : pad);
        const t = (wy - oy) / dy;
        if (t > 0 && t < bestT) {
          const hx = ox + dx * t;
          const x1 = Math.min(w.x1, w.x2) - pad;
          const x2 = Math.max(w.x1, w.x2) + pad;
          if (hx >= x1 && hx <= x2) {
            bestT = t;
            bestNx = 0;
            bestNy = dy > 0 ? -1 : 1;
            hit = true;
          }
        }
      }
    }
    return { hit, t: bestT, nx: bestNx, ny: bestNy };
  }

  // 验证沿指定角度射出子弹是否能在 maxBounces 次反弹内命中某个敌人，且不会反伤自己
  function evaluateShot(angle, maxBounces) {
    let sx = me.x;
    let sy = me.y;
    let vx = Math.cos(angle);
    let vy = Math.sin(angle);

    // 炮口必须没有紧贴墙体
    const muzzleClear = rayWalls(sx, sy, vx, vy, me.barrelLength + 12);
    if (muzzleClear.hit) return null;

    sx += vx * me.barrelLength;
    sy += vy * me.barrelLength;
    let totalDist = 0;

    for (let b = 0; b <= maxBounces; b++) {
      const wHit = rayWalls(sx, sy, vx, vy, 520);
      const segLen = wHit.hit ? wHit.t : 520;

      // 先检测自身误伤（仅在发生至少 1 次反弹后）
      if (b >= 1) {
        const rx = me.x - sx;
        const ry = me.y - sy;
        const proj = rx * vx + ry * vy;
        if (proj > 0 && proj <= segLen) {
          const perp = Math.hypot(rx - vx * proj, ry - vy * proj);
          if (perp <= me.radius + constants.bulletRadius + 10) {
            return null;
          }
        }
      }

      // 检测命中敌方坦克
      let hitEnemy = null;
      let hitDist = Infinity;
      for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        const rx = e.x - sx;
        const ry = e.y - sy;
        const proj = rx * vx + ry * vy;
        if (proj > 0 && proj <= segLen) {
          const perp = Math.hypot(rx - vx * proj, ry - vy * proj);
          if (perp <= e.radius + constants.bulletRadius + 2 && proj < hitDist) {
            hitDist = proj;
            hitEnemy = e;
          }
        }
      }

      if (hitEnemy) {
        return {
          enemy: hitEnemy,
          bounces: b,
          totalDist: totalDist + hitDist,
          angle,
        };
      }

      if (!wHit.hit) break;
      totalDist += segLen;
      if (totalDist > 760) break;
      sx += vx * (segLen - 0.1);
      sy += vy * (segLen - 0.1);
      const dot = vx * wHit.nx + vy * wHit.ny;
      vx -= 2 * dot * wHit.nx;
      vy -= 2 * dot * wHit.ny;
    }

    return null;
  }

  // 1. 收集候选射击角度：直射角 + 对每堵内部/外围墙作镜像反射角
  const candidateAngles = [];
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    candidateAngles.push(Math.atan2(e.y - me.y, e.x - me.x));
    // 提前量角度
    const d = Math.hypot(e.x - me.x, e.y - me.y);
    const t = d / constants.bulletSpeed;
    candidateAngles.push(
      Math.atan2(e.y + e.vy * t * 0.6 - me.y, e.x + e.vx * t * 0.6 - me.x)
    );
    // 墙面镜像点（最多取距离最近的几堵墙减少计算量）
    for (let wi = 0; wi < walls.length; wi++) {
      const w = walls[wi];
      if (Math.abs(w.x1 - w.x2) < 1) {
        const mx = 2 * w.x1 - e.x;
        if (Math.hypot(mx - me.x, e.y - me.y) < 620) {
          candidateAngles.push(Math.atan2(e.y - me.y, mx - me.x));
        }
      } else {
        const my = 2 * w.y1 - e.y;
        if (Math.hypot(e.x - me.x, my - me.y) < 620) {
          candidateAngles.push(Math.atan2(my - me.y, e.x - me.x));
        }
      }
    }
  }

  // 同时加入当前炮口角度作为即时校验
  candidateAngles.push(me.angle);

  let bestShot = null;
  for (let i = 0; i < candidateAngles.length; i++) {
    const shot = evaluateShot(candidateAngles[i], 2);
    if (shot && (!bestShot || shot.totalDist < bestShot.totalDist)) {
      bestShot = shot;
    }
  }

  const currentAimHit = evaluateShot(me.angle, 2);
  const shoot = Boolean(currentAimHit && me.cooldown <= 0 && me.ammo > 0);

  // 2. 子弹威胁避让
  let dodgeX = 0;
  let dodgeY = 0;
  let dangerLevel = 0;
  for (let i = 0; i < bullets.length; i++) {
    const b = bullets[i];
    if (b.ownerId === me.id && b.bounces === 0 && b.age < 0.16) continue;
    const spd = Math.hypot(b.vx, b.vy) || 1;
    const ux = b.vx / spd;
    const uy = b.vy / spd;
    const rx = me.x - b.x;
    const ry = me.y - b.y;
    const proj = rx * ux + ry * uy;
    if (proj < -10 || proj > 240) continue;
    const perp = Math.hypot(rx - ux * proj, ry - uy * proj);
    if (perp < me.radius + 24) {
      const cross = ux * ry - uy * rx;
      const side = cross >= 0 ? 1 : -1;
      dodgeX += -uy * side;
      dodgeY += ux * side;
      dangerLevel += 1;
    }
  }

  // 3. 若没有可直接狙击的角度，则绕墙移动寻找更好的折角射击位置
  if (!memory.roamTarget || state.tick % 90 === 0) {
    const cs = arena.cellSize;
    const col = Math.min(arena.cols - 1, Math.max(0, Math.floor(enemies[0].x / cs)));
    const row = Math.min(arena.rows - 1, Math.max(0, Math.floor(enemies[0].y / cs)));
    memory.roamTarget = { x: (col + 0.5) * cs, y: (row + 0.5) * cs };
  }

  // 三方向前向探测防止贴墙卡死
  const frontProbe = rayWalls(me.x, me.y, Math.cos(me.angle), Math.sin(me.angle), 50);
  const leftProbe = rayWalls(
    me.x,
    me.y,
    Math.cos(me.angle - 0.6),
    Math.sin(me.angle - 0.6),
    48
  );
  const rightProbe = rayWalls(
    me.x,
    me.y,
    Math.cos(me.angle + 0.6),
    Math.sin(me.angle + 0.6),
    48
  );

  let targetAngle;
  let move = 0.85;
  let label = '镜面搜寻';

  if (dangerLevel > 0) {
    targetAngle = Math.atan2(dodgeY, dodgeX);
    move = Math.abs(normAngle(targetAngle - me.angle)) > Math.PI * 0.6 ? -1 : 1;
    label = '规避弹道';
  } else if (bestShot) {
    targetAngle = bestShot.angle;
    const angleDiff = Math.abs(normAngle(targetAngle - me.angle));
    move = angleDiff < 0.25 ? 0.15 : 0.45;
    label = bestShot.bounces > 0 ? `反弹狙击(${bestShot.bounces}跳)` : '直瞄狙击';
  } else {
    // 向目标附近走位并利用探针绕墙
    const nearest = enemies[0];
    targetAngle = Math.atan2(nearest.y - me.y, nearest.x - me.x);
    if (frontProbe.hit) {
      targetAngle = me.angle + (leftProbe.t > rightProbe.t ? -1.1 : 1.1);
      move = frontProbe.t < 24 ? -0.6 : 0.7;
    }
  }

  const turn = Math.max(-1, Math.min(1, normAngle(targetAngle - me.angle) * 2.8));

  return {
    move,
    turn,
    shoot,
    debug: {
      target: bestShot ? { x: bestShot.enemy.x, y: bestShot.enemy.y } : memory.roamTarget,
      label,
    },
  };
}
