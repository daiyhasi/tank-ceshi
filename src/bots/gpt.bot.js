/**
 * GPT 基准策略 Bot：稳健战术型（网格 BFS 寻路 + 垂直闪避来袭子弹 + 安全直射/1次反弹射击）
 * 遵守 TANK ARENA 标准接口：decide(state, memory) -> { move, turn, shoot, debug? }
 */
function decide(state, memory) {
  const { me, enemies, bullets, walls, arena, constants } = state;
  if (!enemies || enemies.length === 0) {
    return { move: 0, turn: 0.4, shoot: false, debug: { label: '空闲警戒' } };
  }

  function normAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a <= -Math.PI) a += Math.PI * 2;
    return a;
  }

  // 1. 构建并缓存迷宫网格邻接图（每局仅构建一次）
  if (!memory.nav || memory.round !== state.round) {
    memory.round = state.round;
    const cols = arena.cols;
    const rows = arena.rows;
    const cs = arena.cellSize;
    const adj = Array.from({ length: cols * rows }, () => []);

    function segBlocks(ax, ay, bx, by) {
      const minX = Math.min(ax, bx) - 1;
      const maxX = Math.max(ax, bx) + 1;
      const minY = Math.min(ay, by) - 1;
      const maxY = Math.max(ay, by) + 1;
      for (let i = 0; i < walls.length; i++) {
        const w = walls[i];
        // 快速轴对齐相交判定
        if (Math.abs(w.x1 - w.x2) < 1 && Math.abs(ay - by) < 1) {
          // 垂直墙阻挡水平连线
          const wx = w.x1;
          const wy1 = Math.min(w.y1, w.y2);
          const wy2 = Math.max(w.y1, w.y2);
          if (wx >= minX && wx <= maxX && ay >= wy1 - 1 && ay <= wy2 + 1) return true;
        } else if (Math.abs(w.y1 - w.y2) < 1 && Math.abs(ax - bx) < 1) {
          // 水平墙阻挡垂直连线
          const wy = w.y1;
          const wx1 = Math.min(w.x1, w.x2);
          const wx2 = Math.max(w.x1, w.x2);
          if (wy >= minY && wy <= maxY && ax >= wx1 - 1 && ax <= wx2 + 1) return true;
        }
      }
      return false;
    }

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        const cx = (c + 0.5) * cs;
        const cy = (r + 0.5) * cs;
        if (c + 1 < cols && !segBlocks(cx, cy, cx + cs, cy)) {
          adj[idx].push(r * cols + (c + 1));
          adj[r * cols + (c + 1)].push(idx);
        }
        if (r + 1 < rows && !segBlocks(cx, cy, cx, cy + cs)) {
          adj[idx].push((r + 1) * cols + c);
          adj[(r + 1) * cols + c].push(idx);
        }
      }
    }
    memory.nav = { cols, rows, cs, adj };
  }

  const nav = memory.nav;

  // 射线与线段求交（用于视野和简单弹道检测）
  function rayWalls(ox, oy, dx, dy, maxDist) {
    let bestT = maxDist;
    let bestNx = 0;
    let bestNy = 0;
    let hit = false;
    const pad = constants.wallHalfThickness + constants.bulletRadius;
    for (let i = 0; i < walls.length; i++) {
      const w = walls[i];
      const isVert = Math.abs(w.x1 - w.x2) < 1;
      if (isVert) {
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

  function hasLineOfSight(ax, ay, bx, by) {
    const dx = bx - ax;
    const dy = by - ay;
    const dist = Math.hypot(dx, dy);
    if (dist < 1e-3) return true;
    const res = rayWalls(ax, ay, dx / dist, dy / dist, dist);
    return !res.hit;
  }

  // 2. 评估威胁子弹并寻找最高危来袭弹幕
  let dangerVecX = 0;
  let dangerVecY = 0;
  let urgentThreat = false;

  for (let i = 0; i < bullets.length; i++) {
    const b = bullets[i];
    if (b.ownerId === me.id && b.bounces === 0 && b.age < 0.14) continue;
    const bSpd = Math.hypot(b.vx, b.vy) || 1;
    const ux = b.vx / bSpd;
    const uy = b.vy / bSpd;
    const rx = me.x - b.x;
    const ry = me.y - b.y;
    const proj = rx * ux + ry * uy;
    if (proj < -12 || proj > 260) continue;
    const perpX = rx - ux * proj;
    const perpY = ry - uy * proj;
    const perpDist = Math.hypot(perpX, perpY);
    if (perpDist < me.radius + 26) {
      // 垂直于子弹方向闪避
      const cross = ux * ry - uy * rx;
      const side = cross >= 0 ? 1 : -1;
      const sx = -uy * side;
      const sy = ux * side;
      const weight = (260 - Math.max(0, proj)) / 260;
      dangerVecX += sx * weight;
      dangerVecY += sy * weight;
      if (proj < 150 && perpDist < me.radius + 18) {
        urgentThreat = true;
      }
    }
  }

  // 3. 选择目标敌人（优先最近可直线或 BFS 距离最近敌人）
  let targetEnemy = enemies[0];
  let bestScore = Infinity;
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    const d = Math.hypot(e.x - me.x, e.y - me.y);
    const losBonus = hasLineOfSight(me.x, me.y, e.x, e.y) ? 0.65 : 1.0;
    if (d * losBonus < bestScore) {
      bestScore = d * losBonus;
      targetEnemy = e;
    }
  }

  // 4. BFS 计算到目标的网格路径
  const startCol = Math.max(0, Math.min(nav.cols - 1, Math.floor(me.x / nav.cs)));
  const startRow = Math.max(0, Math.min(nav.rows - 1, Math.floor(me.y / nav.cs)));
  const goalCol = Math.max(0, Math.min(nav.cols - 1, Math.floor(targetEnemy.x / nav.cs)));
  const goalRow = Math.max(0, Math.min(nav.rows - 1, Math.floor(targetEnemy.y / nav.cs)));
  const startIdx = startRow * nav.cols + startCol;
  const goalIdx = goalRow * nav.cols + goalCol;

  const parent = new Int32Array(nav.cols * nav.rows).fill(-1);
  const visited = new Uint8Array(nav.cols * nav.rows);
  const queue = [startIdx];
  visited[startIdx] = 1;
  let head = 0;
  while (head < queue.length) {
    const u = queue[head++];
    if (u === goalIdx) break;
    const neighbors = nav.adj[u];
    for (let i = 0; i < neighbors.length; i++) {
      const v = neighbors[i];
      if (!visited[v]) {
        visited[v] = 1;
        parent[v] = u;
        queue.push(v);
      }
    }
  }

  const path = [];
  if (visited[goalIdx]) {
    let cur = goalIdx;
    while (cur !== -1) {
      const r = Math.floor(cur / nav.cols);
      const c = cur % nav.cols;
      path.push({ x: (c + 0.5) * nav.cs, y: (r + 0.5) * nav.cs });
      if (cur === startIdx) break;
      cur = parent[cur];
    }
    path.reverse();
  }

  let navPoint = { x: targetEnemy.x, y: targetEnemy.y };
  if (path.length >= 2) {
    navPoint = path[1];
  }

  // 5. 开火校验：确保炮口前没有紧贴墙面避免贴墙反弹炸自己，并检查直射或 1 次反弹命中
  let shoot = false;
  let desiredAimAngle = Math.atan2(targetEnemy.y - me.y, targetEnemy.x - me.x);
  const directLoS = hasLineOfSight(me.x, me.y, targetEnemy.x, targetEnemy.y);

  const dirX = Math.cos(me.angle);
  const dirY = Math.sin(me.angle);
  const muzzleWall = rayWalls(me.x, me.y, dirX, dirY, me.barrelLength + 16);

  if (me.cooldown <= 0 && me.ammo > 0 && !muzzleWall.hit) {
    // 预测敌人轻微位移进行提前量瞄准
    const distToEnemy = Math.hypot(targetEnemy.x - me.x, targetEnemy.y - me.y);
    const flightT = distToEnemy / constants.bulletSpeed;
    const leadX = targetEnemy.x + targetEnemy.vx * flightT * 0.55;
    const leadY = targetEnemy.y + targetEnemy.vy * flightT * 0.55;
    if (directLoS) {
      desiredAimAngle = Math.atan2(leadY - me.y, leadX - me.x);
    }

    // 模拟当前朝向的 1 次反弹轨迹，确认打敌不误伤自己
    let sx = me.x + dirX * me.barrelLength;
    let sy = me.y + dirY * me.barrelLength;
    let vx = dirX;
    let vy = dirY;
    let willHitEnemy = false;
    let willHitSelf = false;
    for (let bounce = 0; bounce <= 1; bounce++) {
      const wHit = rayWalls(sx, sy, vx, vy, 560);
      const maxSeg = wHit.hit ? wHit.t : 560;

      // 检查敌人在本段轨迹的距离
      for (let ei = 0; ei < enemies.length; ei++) {
        const e = enemies[ei];
        const rx = e.x - sx;
        const ry = e.y - sy;
        const proj = rx * vx + ry * vy;
        if (proj > 0 && proj <= maxSeg) {
          const perp = Math.hypot(rx - vx * proj, ry - vy * proj);
          if (perp <= e.radius + constants.bulletRadius + 4) {
            willHitEnemy = true;
          }
        }
      }

      if (bounce >= 1) {
        const rx = me.x - sx;
        const ry = me.y - sy;
        const proj = rx * vx + ry * vy;
        if (proj > 0 && proj <= maxSeg) {
          const perp = Math.hypot(rx - vx * proj, ry - vy * proj);
          if (perp <= me.radius + 14) {
            willHitSelf = true;
          }
        }
      }

      if (!wHit.hit || willHitEnemy) break;
      sx = sx + vx * (wHit.t - 0.1);
      sy = sy + vy * (wHit.t - 0.1);
      const dot = vx * wHit.nx + vy * wHit.ny;
      vx = vx - 2 * dot * wHit.nx;
      vy = vy - 2 * dot * wHit.ny;
    }

    if (willHitEnemy && !willHitSelf) {
      shoot = true;
    }
  }

  // 6. 结合躲弹与追击决定转向与前进油门
  let steerX = navPoint.x - me.x;
  let steerY = navPoint.y - me.y;
  if (urgentThreat) {
    steerX = dangerVecX;
    steerY = dangerVecY;
  } else if (Math.hypot(dangerVecX, dangerVecY) > 0.2) {
    const nLen = Math.hypot(steerX, steerY) || 1;
    steerX = (steerX / nLen) * 0.55 + dangerVecX * 1.4;
    steerY = (steerY / nLen) * 0.55 + dangerVecY * 1.4;
  } else if (directLoS) {
    // 直视敌人时保持合适距离同时偏转瞄准
    const d = Math.hypot(targetEnemy.x - me.x, targetEnemy.y - me.y);
    if (d < 130) {
      steerX = Math.cos(desiredAimAngle);
      steerY = Math.sin(desiredAimAngle);
    }
  }

  // 优先满足开火瞄准角度
  const targetMoveAngle =
    directLoS && !urgentThreat ? desiredAimAngle : Math.atan2(steerY, steerX);
  const diff = normAngle(targetMoveAngle - me.angle);
  const turn = Math.max(-1, Math.min(1, diff * 2.6));

  let move = 0.92;
  if (urgentThreat) {
    // 如果背向逃跑方向更快则直接倒车闪避
    const moveAngle = Math.atan2(steerY, steerX);
    const moveDiff = Math.abs(normAngle(moveAngle - me.angle));
    if (moveDiff > Math.PI * 0.65) {
      move = -1.0;
    } else {
      move = 1.0;
    }
  } else if (directLoS && Math.hypot(targetEnemy.x - me.x, targetEnemy.y - me.y) < 110) {
    move = -0.35;
  } else if (Math.abs(diff) > 1.2) {
    move = 0.2;
  }

  return {
    move,
    turn,
    shoot,
    debug: {
      path,
      target: navPoint,
      label: urgentThreat ? '闪避来袭弹' : directLoS ? '直瞄锁定' : '战术寻路',
    },
  };
}
