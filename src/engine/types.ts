/**
 * TANK ARENA 核心领域与接口类型定义
 */

/** 二维向量 / 坐标点 */
export interface Vec2 {
  x: number;
  y: number;
}

/** 迷宫墙体线段 */
export interface WallSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/** 迷宫完整数据（含网格连通邻接表与合并后墙体线段） */
export interface MazeData {
  cols: number;
  rows: number;
  cellSize: number;
  width: number;
  height: number;
  wallHalfThickness: number;
  walls: WallSegment[];
  /** 每个网格的水平墙是否存在：[row][col]，row ∈ [0..rows]，col ∈ [0..cols-1] */
  horizontalWalls: boolean[][];
  /** 每个网格的垂直墙是否存在：[row][col]，row ∈ [0..rows-1]，col ∈ [0..cols] */
  verticalWalls: boolean[][];
}

/** 坦克实体（引擎内部状态） */
export interface TankEntity {
  id: string;
  name: string;
  color: string;
  x: number;
  y: number;
  angle: number; // 弧度，0 向右，顺时针增大（Canvas 坐标系）
  vx: number;
  vy: number;
  alive: boolean;
  cooldown: number; // 距离下次可开火的剩余秒数
  ammo: number; // 当前可用弹药数 = MAX_ACTIVE_BULLETS - activeBullets
  activeBullets: number;
  killsThisRound: number;
  recoil: number; // 炮管后坐动画进度 [0..1]
  aliveDuration: number; // 本局已存活秒数
}

/** 子弹实体（引擎内部状态） */
export interface BulletEntity {
  id: number;
  ownerId: string;
  color: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  bounces: number;
  age: number;
  maxAge: number;
  radius: number;
}

/** Bot 调试可视化叠加数据 */
export interface BotDebugOverlay {
  path?: Vec2[];
  target?: Vec2;
  label?: string;
}

/** Bot 每帧返回的标准化控制指令 */
export interface BotCommand {
  /** 前后移动油门：[-1, 1]，>0 前进，<0 后退 */
  move: number;
  /** 左右转向速度：[-1, 1]，>0 顺时针右转，<0 逆时针左转 */
  turn: number;
  /** 是否尝试开火 */
  shoot: boolean;
  /** 可选调试绘制数据 */
  debug?: BotDebugOverlay;
}

/** 传给 Bot 脚本的只读环境快照 */
export interface BotState {
  tick: number;
  round: number;
  timeRemaining: number;
  arena: {
    width: number;
    height: number;
    cols: number;
    rows: number;
    cellSize: number;
    wallThickness: number;
  };
  walls: WallSegment[];
  me: {
    id: string;
    name: string;
    x: number;
    y: number;
    angle: number;
    vx: number;
    vy: number;
    radius: number;
    barrelLength: number;
    speed: number;
    reverseSpeed: number;
    turnSpeed: number;
    cooldown: number;
    ammo: number;
    maxAmmo: number;
  };
  enemies: Array<{
    id: string;
    name: string;
    x: number;
    y: number;
    angle: number;
    vx: number;
    vy: number;
    radius: number;
    cooldown: number;
    ammo: number;
  }>;
  bullets: Array<{
    id: number;
    ownerId: string;
    x: number;
    y: number;
    vx: number;
    vy: number;
    bounces: number;
    age: number;
    maxAge: number;
    radius: number;
  }>;
  constants: {
    dt: number;
    bulletSpeed: number;
    bulletRadius: number;
    tankRadius: number;
    barrelLength: number;
    wallHalfThickness: number;
  };
}

/** 击杀 / 自杀事件 */
export interface KillEvent {
  tick: number;
  time: number; // 发生时剩余或经过时间（使用局内已过秒数）
  victimId: string;
  victimName: string;
  victimColor: string;
  killerId: string;
  killerName: string;
  killerColor: string;
  isSuicide: boolean;
  bounces: number;
  x: number;
  y: number;
}

/** 单局状态机阶段 */
export type RoundPhase =
  | 'COUNTDOWN'
  | 'PLAYING'
  | 'POST_KILL_BUFFER'
  | 'ROUND_OVER'
  | 'SERIES_OVER';

/** 单局最终结算记录 */
export interface RoundResult {
  round: number;
  outcome: 'WIN' | 'DRAW';
  reason: 'LAST_STANDING' | 'MUTUAL_KILL' | 'TIMEOUT';
  winnerIds: string[];
  scoreAwards: Record<string, number>;
  duration: number;
  kills: KillEvent[];
}

/** 累计模型战绩统计 */
export interface BotStats {
  id: string;
  name: string;
  color: string;
  score: number;
  wins: number;
  draws: number;
  kills: number;
  suicides: number;
  deaths: number;
  ricochetKills: number; // 反弹击杀数（不含自杀）
  totalAliveTime: number;
  roundsPlayed: number;
}

/** 单个 Bot 沙盒健康与性能监控指标 */
export interface BotRuntimeHealth {
  id: string;
  sourceName: string;
  lastExecMs: number;
  avgExecMs: number;
  maxExecMs: number;
  callCount: number;
  errorCount: number;
  timeoutCount: number;
  tripped: boolean; // 本局是否触发熔断
  lastError: string | null;
}

/** 地图尺寸预设：auto 会随参赛坦克数自动扩容 */
export type MapSizePreset = 'auto' | 'compact' | 'standard' | 'large' | 'xlarge';

/** 赛程配置 */
export interface SeriesConfig {
  totalRounds: number;
  roundTimeLimit: number;
  postKillBuffer: number;
  braidRatio: number;
  mapSize: MapSizePreset;
}

/** 提供给渲染层与 HUD 的只读视图快照 */
export interface ArenaSnapshot {
  round: number;
  totalRounds: number;
  tick: number;
  phase: RoundPhase;
  phaseRemaining: number;
  roundTimeRemaining: number;
  roundElapsed: number;
  paused: boolean;
  speedMultiplier: number;
  humanControlledId: string | null;
  maze: MazeData;
  tanks: TankEntity[];
  bullets: BulletEntity[];
  roundKills: KillEvent[];
  lastRoundResult: RoundResult | null;
  roundHistory: RoundResult[];
  stats: BotStats[];
  health: Record<string, BotRuntimeHealth>;
  botDebugs: Record<string, BotDebugOverlay | undefined>;
}
