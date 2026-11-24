/**
 * 豆包基准策略 Bot：谨慎潜伏收割者
 * 核心思路：前期规避混战与密集子弹区，保持安全距离，对残局或落单近距目标精准击杀
 */
function decide(state, memory) {
  const { me, enemies, bullets, walls, arena, constants } = state;
  if (!enemies || enemies.length === 0) {
    return { move: 0, turn: 0.2, shoot: false, debug: { label: '安全待命' } };
  }

  function normAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a <= -Math.PI) a += Math.PI * 2;
    return a;
  }

  function rayWalls(ox, oy, angle, maxD) {
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    const pad = constants.wallHalfThickness + constants.bulletRadius;
    let best = maxD;
    let hit = false;
    for (let i = 0; i < walls.length; i++) {
      const w = walls[i];
      if (Math.abs(w.x1 - w.x2) < 1) {
        if (Math.abs(dx) < 1e-6) continue;
        const wx = w.x1 + (dx > 0 ? -pad : pad);
        const t = (wx - ox) / dx;
        if (t > 0 && t < best) {
          const hy = oy + dy * t;
          if (hy >= Math.min(w.y1, w.y2) - pad && hy <= Math.max(w.y1, w.y2) + pad) {
            best = t;
            hit = true;
          }
        }
      } else {
        if (Math.abs(dy) < 1e-6) continue;
        const wy = w.y1 + (dy > 0 ? -pad : pad);
        const t = (wy - oy) / dy;
        if (t > 0 && t < best) {
          const hx = ox + dx * t;
          if (hx >= Math.min(w.x1, w.x2) - pad && hx <= Math.max(w.x1, w.x2) + pad) {
            best = t;
            hit = true;
          }
        }
      }
    }
    return { hit, dist: best };
  }

  // 1. 强力子弹与拥挤敌群避让势场
  let forceX = 0;
  let forceY = 0;
  let bulletThreat = false;

  for (let i = 0; i < bullets.length; i++) {
    const b = bullets[i];
    if (b.ownerId === me.id && b.bounces === 0 && b.age < 0.14) continue;
    const spd = Math.hypot(b.vx, b.vy) || 1;
    const ux = b.vx / spd;
    const uy = b.vy / spd;
    const rx = me.x - b.x;
    const ry = me.y - b.y;
    const proj = rx * ux + ry * uy;
    if (proj >= -16 && proj <= 280) {
      const perp = Math.hypot(rx - ux * proj, ry - uy * proj);
      if (perp < me.radius + 32) {
        const cross = ux * ry - uy * rx;
        const side = cross >= 0 ? 1 : -1;
        const w = (280 - Math.max(0, proj)) / 280;
        forceX += -uy * side * w * 3.0;
        forceY += ux * side * w * 3.0;
        bulletThreat = true;
      }
    }
  }

  // 2. 分析每个敌人的视野与威胁
  let nearest = enemies[0];
  let nearestDist = Infinity;
  let visibleEnemy = null;
  let visibleDist = Infinity;

  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    const d = Math.hypot(e.x - me.x, e.y - me.y);
    if (d < nearestDist) {
      nearestDist = d;
      nearest = e;
    }
    const ang = Math.atan2(e.y - me.y, e.x - me.x);
    if (!rayWalls(me.x, me.y, ang, d).hit && d < visibleDist) {
      visibleDist = d;
      visibleEnemy = e;
    }

    // 当场上敌人还很多时，适度保持安全距离不扎堆
    if (enemies.length >= 3 && d < 180) {
      const away = Math.atan2(me.y - e.y, me.x - e.x);
      forceX += Math.cos(away) * ((180 - d) / 180) * 1.4;
      forceY += Math.sin(away) * ((180 - d) / 180) * 1.4;
    }
  }

  // 3. 避开墙体近距撞击
  const probeAngles = [-1.1, -0.55, 0, 0.55, 1.1];
  for (let i = 0; i < probeAngles.length; i++) {
    const a = normAngle(me.angle + probeAngles[i]);
    const p = rayWalls(me.x, me.y, a, 70);
    if (p.hit && p.dist < 56) {
      const repulse = (56 - p.dist) / 56;
      forceX -= Math.cos(a) * repulse * 1.5;
      forceY -= Math.sin(a) * repulse * 1.5;
    }
  }

  // 4. 目标方向：有威胁避险，无威胁时挑安全开阔格潜伏，残局主动收割
  if (!memory.anchor || state.tick % 120 === 0) {
    const cs = arena.cellSize;
    const c = Math.floor(((Math.sin(state.tick * 0.13) + 1) * 0.5) * (arena.cols - 1));
    const r = Math.floor(((Math.cos(state.tick * 0.19) + 1) * 0.5) * (arena.rows - 1));
    memory.anchor = { x: (c + 0.5) * cs, y: (r + 0.5) * cs };
  }

  if (enemies.length <= 2) {
    // 残局切换收割模式，逼近最近敌人
    const toE = Math.atan2(nearest.y - me.y, nearest.x - me.x);
    forceX += Math.cos(toE) * 1.1;
    forceY += Math.sin(toE) * 1.1;
  } else {
    const toAnchor = Math.atan2(memory.anchor.y - me.y, memory.anchor.x - me.x);
    forceX += Math.cos(toAnchor) * 0.7;
    forceY += Math.sin(toAnchor) * 0.7;
  }

  // 5. 高把握射击：有直视视野且炮口前留有充足防反弹空间时才开枪
  const muzzleFree = !rayWalls(me.x, me.y, me.angle, me.barrelLength + 24).hit;
  let shoot = false;
  let desiredAngle = Math.atan2(forceY, forceX);
  let move = 0.75;
  let label = enemies.length <= 2 ? '残局收割' : '谨慎游走';

  if (bulletThreat) {
    label = '避险优先';
    move = Math.abs(normAngle(desiredAngle - me.angle)) > Math.PI * 0.65 ? -1 : 1;
  } else if (visibleEnemy) {
    const leadT = visibleDist / constants.bulletSpeed;
    const lx = visibleEnemy.x + visibleEnemy.vx * leadT * 0.55;
    const ly = visibleEnemy.y + visibleEnemy.vy * leadT * 0.55;
    const aimAngle = Math.atan2(ly - me.y, lx - me.x);
    desiredAngle = aimAngle;
    move = visibleDist < 170 ? -0.4 : 0.45;
    label = '稳健偷袭';
    if (
      me.cooldown <= 0 &&
      me.ammo > 0 &&
      muzzleFree &&
      Math.abs(normAngle(aimAngle - me.angle)) < 0.16
    ) {
      shoot = true;
    }
  } else if (Math.hypot(forceX, forceY) < 0.05) {
    desiredAngle = normAngle(me.angle + 0.8);
    move = 0.5;
  }

  const diff = normAngle(desiredAngle - me.angle);
  const turn = Math.max(-1, Math.min(1, diff * 2.5));
  if (Math.abs(diff) > 1.4 && !bulletThreat) {
    move = 0.2;
  }

  return {
    move,
    turn,
    shoot,
    debug: {
      target: visibleEnemy
        ? { x: visibleEnemy.x, y: visibleEnemy.y }
        : memory.anchor,
      label,
    },
  };
}
