/**
 * DeepSeek 基准策略 Bot：激进压制者
 * 核心思路：使用网格最短路强追最近敌人，走廊内连续高频开火压制，接近贴墙自动倒车调头
 */
function decide(state, memory) {
  const { me, enemies, bullets, walls, arena, constants } = state;
  if (!enemies || enemies.length === 0) {
    return { move: 0, turn: 0.5, shoot: false, debug: { label: '待机' } };
  }

  function normAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a <= -Math.PI) a += Math.PI * 2;
    return a;
  }

  function rayDist(ox, oy, angle, maxD) {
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

  // 构建缓存网格图
  if (!memory.grid || memory.round !== state.round) {
    memory.round = state.round;
    const cols = arena.cols;
    const rows = arena.rows;
    const cs = arena.cellSize;
    const adj = Array.from({ length: cols * rows }, () => []);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        const cx = (c + 0.5) * cs;
        const cy = (r + 0.5) * cs;
        if (c + 1 < cols && !rayDist(cx, cy, 0, cs).hit) {
          adj[idx].push(r * cols + c + 1);
          adj[r * cols + c + 1].push(idx);
        }
        if (r + 1 < rows && !rayDist(cx, cy, Math.PI / 2, cs).hit) {
          adj[idx].push((r + 1) * cols + c);
          adj[(r + 1) * cols + c].push(idx);
        }
      }
    }
    memory.grid = { cols, rows, cs, adj };
  }

  const g = memory.grid;

  // 找最近敌人
  let target = enemies[0];
  let targetDist = Infinity;
  for (let i = 0; i < enemies.length; i++) {
    const d = Math.hypot(enemies[i].x - me.x, enemies[i].y - me.y);
    if (d < targetDist) {
      targetDist = d;
      target = enemies[i];
    }
  }

  // BFS 求下一步路标
  const sc = Math.max(0, Math.min(g.cols - 1, Math.floor(me.x / g.cs)));
  const sr = Math.max(0, Math.min(g.rows - 1, Math.floor(me.y / g.cs)));
  const gc = Math.max(0, Math.min(g.cols - 1, Math.floor(target.x / g.cs)));
  const gr = Math.max(0, Math.min(g.rows - 1, Math.floor(target.y / g.cs)));
  const sIdx = sr * g.cols + sc;
  const gIdx = gr * g.cols + gc;

  const prev = new Int32Array(g.cols * g.rows).fill(-1);
  const vis = new Uint8Array(g.cols * g.rows);
  const q = [sIdx];
  vis[sIdx] = 1;
  for (let h = 0; h < q.length; h++) {
    const u = q[h];
    if (u === gIdx) break;
    const ns = g.adj[u];
    for (let k = 0; k < ns.length; k++) {
      if (!vis[ns[k]]) {
        vis[ns[k]] = 1;
        prev[ns[k]] = u;
        q.push(ns[k]);
      }
    }
  }

  const path = [];
  if (vis[gIdx]) {
    let cur = gIdx;
    while (cur !== -1) {
      path.push({
        x: ((cur % g.cols) + 0.5) * g.cs,
        y: (Math.floor(cur / g.cols) + 0.5) * g.cs,
      });
      if (cur === sIdx) break;
      cur = prev[cur];
    }
    path.reverse();
  }

  const waypoint = path.length >= 2 ? path[1] : { x: target.x, y: target.y };

  // 危险躲避
  let evadeX = 0;
  let evadeY = 0;
  let underFire = false;
  for (let i = 0; i < bullets.length; i++) {
    const b = bullets[i];
    if (b.ownerId === me.id && b.bounces === 0 && b.age < 0.14) continue;
    const spd = Math.hypot(b.vx, b.vy) || 1;
    const ux = b.vx / spd;
    const uy = b.vy / spd;
    const rx = me.x - b.x;
    const ry = me.y - b.y;
    const proj = rx * ux + ry * uy;
    if (proj > 0 && proj < 180) {
      const perp = Math.hypot(rx - ux * proj, ry - uy * proj);
      if (perp < me.radius + 18) {
        const cross = ux * ry - uy * rx;
        const side = cross >= 0 ? 1 : -1;
        evadeX += -uy * side;
        evadeY += ux * side;
        underFire = true;
      }
    }
  }

  const enemyAngle = Math.atan2(target.y - me.y, target.x - me.x);
  const directCheck = rayDist(me.x, me.y, enemyAngle, targetDist);
  const hasLoS = !directCheck.hit;

  // 防贴墙误伤开火检查
  const muzzleSafe = !rayDist(me.x, me.y, me.angle, me.barrelLength + 18).hit;
  let shoot = false;
  if (me.cooldown <= 0 && me.ammo > 0 && muzzleSafe) {
    const angleDiff = Math.abs(normAngle(enemyAngle - me.angle));
    if (hasLoS && angleDiff < 0.28) {
      shoot = true;
    } else if (!hasLoS && targetDist < 240 && angleDiff < 0.45 && state.tick % 18 === 0) {
      // 近距离绕墙火力压制
      shoot = true;
    }
  }

  let steerAngle = Math.atan2(waypoint.y - me.y, waypoint.x - me.x);
  let move = 1.0;
  let label = '全速突进';

  if (underFire) {
    steerAngle = Math.atan2(evadeY, evadeX);
    label = '紧急闪避';
  } else if (hasLoS) {
    steerAngle = enemyAngle;
    move = targetDist < 90 ? -0.4 : 0.85;
    label = '正面压制';
  }

  // 卡墙检测与快速倒车脱困
  const frontWall = rayDist(me.x, me.y, me.angle, me.radius + 12);
  if (frontWall.hit && !hasLoS) {
    move = -0.7;
  }

  const diff = normAngle(steerAngle - me.angle);
  const turn = Math.max(-1, Math.min(1, diff * 2.9));
  if (Math.abs(diff) > 1.35 && !frontWall.hit) {
    move = 0.25;
  }

  return {
    move,
    turn,
    shoot,
    debug: {
      path,
      target: waypoint,
      label,
    },
  };
}
