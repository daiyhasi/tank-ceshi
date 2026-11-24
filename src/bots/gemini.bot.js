/**
 * Gemini 基准策略 Bot：灵动游击手
 * 核心思路：沿迷宫走廊高速游走，优先躲避高速弹道，利用转角预判短点射压制
 */
function decide(state, memory) {
  const { me, enemies, bullets, walls, arena, constants } = state;
  if (!enemies || enemies.length === 0) {
    return { move: 0.4, turn: 0.6, shoot: false, debug: { label: '巡逻' } };
  }

  function normAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a <= -Math.PI) a += Math.PI * 2;
    return a;
  }

  function castWall(ox, oy, angle, maxDist) {
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    const pad = constants.wallHalfThickness + me.radius * 0.45;
    let bestT = maxDist;
    let hit = false;
    for (let i = 0; i < walls.length; i++) {
      const w = walls[i];
      if (Math.abs(w.x1 - w.x2) < 1) {
        if (Math.abs(dx) < 1e-6) continue;
        const wx = w.x1 + (dx > 0 ? -pad : pad);
        const t = (wx - ox) / dx;
        if (t > 0 && t < bestT) {
          const hy = oy + dy * t;
          if (hy >= Math.min(w.y1, w.y2) - pad && hy <= Math.max(w.y1, w.y2) + pad) {
            bestT = t;
            hit = true;
          }
        }
      } else {
        if (Math.abs(dy) < 1e-6) continue;
        const wy = w.y1 + (dy > 0 ? -pad : pad);
        const t = (wy - oy) / dy;
        if (t > 0 && t < bestT) {
          const hx = ox + dx * t;
          if (hx >= Math.min(w.x1, w.x2) - pad && hx <= Math.max(w.x1, w.x2) + pad) {
            bestT = t;
            hit = true;
          }
        }
      }
    }
    return { hit, dist: bestT };
  }

  // 1. 检测危险来袭子弹，向最空旷的侧向加速脱离
  let dodgeScoreX = 0;
  let dodgeScoreY = 0;
  let dodging = false;

  for (let i = 0; i < bullets.length; i++) {
    const b = bullets[i];
    if (b.ownerId === me.id && b.bounces === 0 && b.age < 0.14) continue;
    const spd = Math.hypot(b.vx, b.vy) || 1;
    const ux = b.vx / spd;
    const uy = b.vy / spd;
    const rx = me.x - b.x;
    const ry = me.y - b.y;
    const proj = rx * ux + ry * uy;
    if (proj < -10 || proj > 230) continue;
    const perp = Math.hypot(rx - ux * proj, ry - uy * proj);
    if (perp < me.radius + 25) {
      const cross = ux * ry - uy * rx;
      const side = cross >= 0 ? 1 : -1;
      dodgeScoreX += -uy * side;
      dodgeScoreY += ux * side;
      dodging = true;
    }
  }

  // 2. 寻找最近敌人并检查直线视野
  let nearest = enemies[0];
  let minDist = Infinity;
  for (let i = 0; i < enemies.length; i++) {
    const d = Math.hypot(enemies[i].x - me.x, enemies[i].y - me.y);
    if (d < minDist) {
      minDist = d;
      nearest = enemies[i];
    }
  }

  const aimToEnemy = Math.atan2(nearest.y - me.y, nearest.x - me.x);
  const losProbe = castWall(me.x, me.y, aimToEnemy, minDist);
  const hasLoS = !losProbe.hit;

  // 3. 游走选向：多扇区射线评估，偏向开阔通道并朝向目标格子
  if (!memory.turnBias || state.tick % 75 === 0) {
    memory.turnBias = Math.sin(state.tick * 0.17 + me.x) >= 0 ? 1 : -1;
  }

  let bestDirAngle = me.angle;
  let bestDirScore = -Infinity;
  const rays = [-1.4, -0.9, -0.45, 0, 0.45, 0.9, 1.4];
  for (let i = 0; i < rays.length; i++) {
    const ang = normAngle(me.angle + rays[i]);
    const probe = castWall(me.x, me.y, ang, 160);
    const enemyAlignment = Math.cos(normAngle(ang - aimToEnemy));
    const score =
      probe.dist * 1.15 +
      enemyAlignment * 55 +
      (probe.dist < 38 ? -120 : 0) +
      (Math.abs(rays[i]) < 0.1 ? 18 : 0);
    if (score > bestDirScore) {
      bestDirScore = score;
      bestDirAngle = ang;
    }
  }

  // 4. 决定瞄准与开火（仅在炮口前方安全时开枪，防止贴墙反杀自己）
  const muzzleProbe = castWall(me.x, me.y, me.angle, me.barrelLength + 20);
  let shoot = false;
  if (me.cooldown <= 0 && me.ammo > 0 && !muzzleProbe.hit) {
    const leadT = minDist / constants.bulletSpeed;
    const leadX = nearest.x + nearest.vx * leadT * 0.5;
    const leadY = nearest.y + nearest.vy * leadT * 0.5;
    const leadAngle = Math.atan2(leadY - me.y, leadX - me.x);
    const aimErr = Math.abs(normAngle(leadAngle - me.angle));

    if (hasLoS && aimErr < 0.22) {
      shoot = true;
    } else if (!hasLoS && minDist < arena.cellSize * 2.1 && muzzleProbe.dist > 54) {
      // 转角盲区每隔一段时间压制一发探测弹
      if (state.tick % 24 === 0 && Math.abs(normAngle(aimToEnemy - me.angle)) < 0.85) {
        shoot = true;
      }
    }
  }

  let desiredAngle = bestDirAngle;
  let move = 0.96;
  let label = '高速游击';

  if (dodging) {
    desiredAngle = Math.atan2(dodgeScoreY, dodgeScoreX);
    move = Math.abs(normAngle(desiredAngle - me.angle)) > Math.PI * 0.62 ? -1 : 1;
    label = '极速侧闪';
  } else if (hasLoS && minDist < 260) {
    desiredAngle = aimToEnemy;
    move = minDist < 120 ? -0.5 : 0.7;
    label = '缠斗点射';
  } else if (castWall(me.x, me.y, me.angle, 26).hit) {
    move = -0.65;
    desiredAngle = normAngle(me.angle + memory.turnBias * 1.4);
    label = '转角脱离';
  }

  const turn = Math.max(-1, Math.min(1, normAngle(desiredAngle - me.angle) * 3.0));

  return {
    move,
    turn,
    shoot,
    debug: {
      target: { x: nearest.x, y: nearest.y },
      label,
    },
  };
}
