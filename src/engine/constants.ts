import type { MapSizePreset } from './types';

/**
 * TANK ARENA 核心物理与赛制常数表
 * 注意：此文件数值与 docs/BOT_PROMPT_SPEC.md 及提示词模板保持严格一致
 */

/** 固定物理仿真步长（秒，60 FPS） */
export const FIXED_DT = 1 / 60;

/** 迷宫逻辑网格列数与行数 */
export const MAZE_COLS = 9;
export const MAZE_ROWS = 6;

/** 单个网格边长（像素） */
export const CELL_SIZE = 96;

/** 迷宫实际碰撞区域宽高（像素） */
export const ARENA_WIDTH = MAZE_COLS * CELL_SIZE; // 864
export const ARENA_HEIGHT = MAZE_ROWS * CELL_SIZE; // 576

/** 墙体碰撞厚度与半厚（像素） */
export const WALL_THICKNESS = 6;
export const WALL_HALF_THICKNESS = WALL_THICKNESS / 2; // 3

/** 画布四周留白（仅用于渲染与标签防裁切，物理坐标系仍为 [0, ARENA_WIDTH] x [0, ARENA_HEIGHT]） */
export const STAGE_PADDING = 28;

/** 迷宫打通内部墙比例（在完美生成树基础上拆墙形成战术环路） */
export const MAZE_BRAID_RATIO = 0.22;

/** 坦克实体几何与运动参数 */
export const TANK_RADIUS = 16;
export const BARREL_LENGTH = 22;
export const TANK_SPEED = 145; // 前进最大线速度 (px/s)
export const TANK_REVERSE_SPEED = 105; // 后退最大线速度 (px/s)
export const TANK_TURN_SPEED = 3.4; // 最大角速度 (rad/s)

/** 子弹物理与弹仓参数 */
export const BULLET_RADIUS = 4;
export const BULLET_SPEED = 275; // px/s
export const BULLET_LIFETIME = 8.0; // 子弹最长存活秒数
export const MAX_ACTIVE_BULLETS = 5; // 单坦克同时在飞子弹上限
export const FIRE_COOLDOWN = 0.16; // 最小开火间隔（秒）
export const SELF_HIT_GRACE_TIME = 0.15; // 直射出膛免误伤保护期（一旦 bounces > 0 立即失效）

/** 单局及多局赛制默认值 */
export const DEFAULT_TOTAL_ROUNDS = 50;
export const ROUND_TIME_LIMIT = 60.0; // 单局最长秒数
export const COUNTDOWN_DURATION = 0.8; // 开局倒计时秒数
export const POST_KILL_BUFFER = 3.0; // 仅剩 1 车后的同归于尽判定缓冲秒数
export const ROUND_OVER_DURATION = 1.8; // 局末结算横幅停留秒数

/** 碰撞微推离与子步限制 */
export const WALL_PUSH_EPSILON = 0.05;
export const MAX_BULLET_SUBSTEPS = 6;
export const TANK_WALL_RESOLVE_ITERATIONS = 4;

/** 沙盒执行保护阈值 */
export const BOT_WARN_MS = 8.0; // 单帧耗时超该值记作超时告警
export const BOT_TRIP_MS = 30.0; // 单帧超过此耗时记为严重卡顿
export const BOT_MAX_CONSECUTIVE_TRIPS = 5; // 连续严重卡顿次数达到后本局熔断
export const BOT_MAX_ERRORS_PER_ROUND = 10; // 单局异常次数上限，超过则本局熔断

/** 计分常数 */
export const WIN_SCORE = 1.0;
export const DRAW_SCORE = 0.5;

/** 参赛模型数量上下限 */
export const MIN_BOT_SLOTS = 2;
export const MAX_BOT_SLOTS = 12;

/** 12 色高对比度调色板（前 5 色与默认槽位一致，后续供新增模型自动分配） */
export const BOT_COLOR_PALETTE: readonly string[] = [
  '#10a37f',
  '#d97757',
  '#4285f4',
  '#6366f1',
  '#ef4444',
  '#0891b2',
  '#ca8a04',
  '#db2777',
  '#65a30d',
  '#ea580c',
  '#7c3aed',
  '#0f766e',
];

/** 地图尺寸档位定义 */
export const MAP_SIZE_PRESETS: Record<
  Exclude<MapSizePreset, 'auto'>,
  { cols: number; rows: number; label: string }
> = {
  compact: { cols: 9, rows: 6, label: '标准紧凑 9×6 (864×576)' },
  standard: { cols: 11, rows: 7, label: '中大型 11×7 (1056×672)' },
  large: { cols: 12, rows: 8, label: '大型 12×8 (1152×768)' },
  xlarge: { cols: 14, rows: 9, label: '超大型 14×9 (1344×864)' },
};

/**
 * 根据地图预设与参赛坦克数解析实际迷宫行列与像素宽高
 * auto 模式下始终保持约 10~12 格/车，避免多人混战过分拥挤或开局秒杀
 */
export function resolveMazeDimensions(
  mapSize: MapSizePreset,
  tankCount: number
): { cols: number; rows: number; width: number; height: number } {
  let key: Exclude<MapSizePreset, 'auto'>;
  if (mapSize === 'auto') {
    if (tankCount <= 5) key = 'compact';
    else if (tankCount <= 7) key = 'standard';
    else if (tankCount <= 10) key = 'large';
    else key = 'xlarge';
  } else {
    key = mapSize;
  }
  const preset = MAP_SIZE_PRESETS[key];
  return {
    cols: preset.cols,
    rows: preset.rows,
    width: preset.cols * CELL_SIZE,
    height: preset.rows * CELL_SIZE,
  };
}

/** 新增自定义模型时的默认可运行起点脚本（自动适配任意 arena.cols/rows 与任意数量敌人） */
export const NEW_BOT_TEMPLATE = `/**
 * 自定义参赛 Bot 模板：网格 BFS 寻路 + 来袭子弹闪避 + 防贴墙自伤安全射击
 * 可直接保留运行，或全选替换为各家大模型生成的新代码
 */
function decide(state, memory) {
  const { me, enemies, bullets, walls, arena, constants } = state;
  if (!enemies || enemies.length === 0) {
    return { move: 0, turn: 0.35, shoot: false, debug: { label: '缓冲保命' } };
  }

  function normAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a <= -Math.PI) a += Math.PI * 2;
    return a;
  }

  function rayWalls(ox, oy, dx, dy, maxDist) {
    let bestT = maxDist;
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
    return { hit, t: bestT };
  }

  // 每局或地图尺寸变化时缓存迷宫邻接图
  if (!memory.nav || memory.round !== state.round || memory.cols !== arena.cols) {
    memory.round = state.round;
    memory.cols = arena.cols;
    const cols = arena.cols;
    const rows = arena.rows;
    const cs = arena.cellSize;
    const adj = Array.from({ length: cols * rows }, () => []);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        const cx = (c + 0.5) * cs;
        const cy = (r + 0.5) * cs;
        if (c + 1 < cols && !rayWalls(cx, cy, 1, 0, cs).hit) {
          adj[idx].push(r * cols + c + 1);
          adj[r * cols + c + 1].push(idx);
        }
        if (r + 1 < rows && !rayWalls(cx, cy, 0, 1, cs).hit) {
          adj[idx].push((r + 1) * cols + c);
          adj[(r + 1) * cols + c].push(idx);
        }
      }
    }
    memory.nav = { cols, rows, cs, adj };
  }

  // 1. 闪避逼近弹幕
  let dodgeX = 0;
  let dodgeY = 0;
  let danger = false;
  for (let i = 0; i < bullets.length; i++) {
    const b = bullets[i];
    if (b.ownerId === me.id && b.bounces === 0 && b.age < 0.15) continue;
    const spd = Math.hypot(b.vx, b.vy) || 1;
    const ux = b.vx / spd;
    const uy = b.vy / spd;
    const rx = me.x - b.x;
    const ry = me.y - b.y;
    const proj = rx * ux + ry * uy;
    if (proj > -10 && proj < 240) {
      const perp = Math.hypot(rx - ux * proj, ry - uy * proj);
      if (perp < me.radius + 24) {
        const side = ux * ry - uy * rx >= 0 ? 1 : -1;
        dodgeX += -uy * side;
        dodgeY += ux * side;
        danger = true;
      }
    }
  }

  // 2. 寻找最近敌人并 BFS 寻路
  let target = enemies[0];
  let bestDist = Infinity;
  for (let i = 0; i < enemies.length; i++) {
    const d = Math.hypot(enemies[i].x - me.x, enemies[i].y - me.y);
    if (d < bestDist) {
      bestDist = d;
      target = enemies[i];
    }
  }

  const nav = memory.nav;
  const sc = Math.max(0, Math.min(nav.cols - 1, Math.floor(me.x / nav.cs)));
  const sr = Math.max(0, Math.min(nav.rows - 1, Math.floor(me.y / nav.cs)));
  const gc = Math.max(0, Math.min(nav.cols - 1, Math.floor(target.x / nav.cs)));
  const gr = Math.max(0, Math.min(nav.rows - 1, Math.floor(target.y / nav.cs)));
  const sIdx = sr * nav.cols + sc;
  const gIdx = gr * nav.cols + gc;

  const prev = new Int32Array(nav.cols * nav.rows).fill(-1);
  const vis = new Uint8Array(nav.cols * nav.rows);
  const q = [sIdx];
  vis[sIdx] = 1;
  for (let h = 0; h < q.length; h++) {
    const u = q[h];
    if (u === gIdx) break;
    const ns = nav.adj[u];
    for (let k = 0; k < ns.length; k++) {
      if (!vis[ns[k]]) {
        vis[ns[k]] = 1;
        prev[ns[k]] = u;
        q.push(ns[k]);
      }
    }
  }

  let waypoint = { x: target.x, y: target.y };
  if (vis[gIdx] && sIdx !== gIdx) {
    let cur = gIdx;
    while (prev[cur] !== -1 && prev[cur] !== sIdx) {
      cur = prev[cur];
    }
    waypoint = {
      x: ((cur % nav.cols) + 0.5) * nav.cs,
      y: (Math.floor(cur / nav.cols) + 0.5) * nav.cs,
    };
  }

  const aimAngle = Math.atan2(target.y - me.y, target.x - me.x);
  const hasLoS = !rayWalls(me.x, me.y, Math.cos(aimAngle), Math.sin(aimAngle), bestDist).hit;
  const muzzleClear = !rayWalls(
    me.x,
    me.y,
    Math.cos(me.angle),
    Math.sin(me.angle),
    me.barrelLength + 18
  ).hit;

  let shoot = false;
  if (me.cooldown <= 0 && me.ammo > 0 && muzzleClear && hasLoS) {
    if (Math.abs(normAngle(aimAngle - me.angle)) < 0.2) {
      shoot = true;
    }
  }

  let steerAngle = hasLoS ? aimAngle : Math.atan2(waypoint.y - me.y, waypoint.x - me.x);
  let move = hasLoS && bestDist < 120 ? -0.3 : 0.9;
  if (danger) {
    steerAngle = Math.atan2(dodgeY, dodgeX);
    move = Math.abs(normAngle(steerAngle - me.angle)) > Math.PI * 0.6 ? -1 : 1;
  }

  const diff = normAngle(steerAngle - me.angle);
  const turn = Math.max(-1, Math.min(1, diff * 2.8));
  if (!danger && Math.abs(diff) > 1.25) move = 0.2;

  return {
    move,
    turn,
    shoot,
    debug: { target: waypoint, label: danger ? '闪避' : hasLoS ? '瞄准' : '寻路' },
  };
}
`;

/** 默认 5 个参赛模型槽位 */
export interface BotSlotConfig {
  id: string;
  name: string;
  color: string;
}

export const DEFAULT_SLOTS: readonly BotSlotConfig[] = [
  { id: 'gpt', name: 'GPT', color: '#10a37f' },
  { id: 'claude', name: 'Claude', color: '#d97757' },
  { id: 'gemini', name: 'Gemini', color: '#4285f4' },
  { id: 'deepseek', name: 'DeepSeek', color: '#6366f1' },
  { id: 'doubao', name: '豆包', color: '#ef4444' },
];
