import { PowerState, LevelTheme } from '../types';

/** 马里奥 AI 调试叠加信息（用于画布渲染视线与决策标签） */
export interface MarioBotDebug {
  label?: string;
  targetX?: number;
  targetY?: number;
  arc?: Array<{ x: number; y: number }>;
}

/** Bot 每帧返回的标准化控制指令 */
export interface MarioBotCommand {
  left: boolean;
  right: boolean;
  down: boolean;
  jump: boolean;
  run: boolean;
  shoot: boolean;
  debug?: MarioBotDebug;
}

/** 传入 Bot 脚本的局部环境只读快照 */
export interface MarioBotState {
  tick: number;
  levelIndex: number;
  worldLabel: string;
  theme: LevelTheme;
  score: number;
  coins: number;
  lives: number;
  time: number;
  cameraX: number;
  tileSize: number;
  levelCols: number;
  levelRows: number;
  flagX: number;
  mario: {
    x: number;
    y: number;
    vx: number;
    vy: number;
    w: number;
    h: number;
    facing: 1 | -1;
    power: PowerState;
    onGround: boolean;
    crouching: boolean;
    invincible: boolean;
  };
  /** localGrid 第 0 列对应的关卡全局列索引（默认马里奥所在列 - 2） */
  localStartCol: number;
  /** 15 行 × 17 列的局部瓦片矩阵（TileType 枚举数字） */
  localGrid: number[][];
  enemies: Array<{
    id: number;
    kind: 'goomba' | 'koopa' | 'piranha' | 'hammer_bro' | 'bowser';
    x: number;
    y: number;
    vx: number;
    vy: number;
    w: number;
    h: number;
    hp?: number;
    shellState?: 'idle' | 'sliding';
    piranhaOffset?: number;
    piranhaPhase?: 'hidden' | 'rising' | 'open' | 'lowering';
  }>;
  items: Array<{
    kind: 'mushroom' | 'flower' | 'oneup' | 'popup_coin';
    x: number;
    y: number;
    vx: number;
    vy: number;
  }>;
  movingPlatforms: Array<{
    x: number;
    y: number;
    w: number;
    h: number;
    vy: number;
    minY: number;
    maxY: number;
  }>;
  firebars: Array<{
    pivotX: number;
    pivotY: number;
    balls: number;
    spacing: number;
    angle: number;
    angularSpeed: number;
  }>;
  hazards: Array<{
    kind: 'fireball_node' | 'hammer' | 'bowser_fire';
    x: number;
    y: number;
    vx: number;
    vy: number;
    w: number;
    h: number;
  }>;
  constants: {
    dt: number;
    walkMaxSpeed: number;
    runMaxSpeed: number;
    jumpVel: number;
    runJumpVel: number;
    gravityHold: number;
    gravityFall: number;
  };
}

/** 沙盒运行健康与耗时监控 */
export interface MarioBotHealth {
  id: string;
  sourceName: string;
  lastExecMs: number;
  avgExecMs: number;
  maxExecMs: number;
  callCount: number;
  errorCount: number;
  tripped: boolean;
  lastError: string | null;
}

/** 单个模型槽位在马里奥双关中的打榜战绩记录 */
export interface MarioBotScoreRecord {
  bestWorld: string; // 如 '1-1' 或 '1-2'
  bestProgressPct: number; // 0 ~ 100
  bestScore: number;
  clearedAll: boolean;
  bestTimeUsed: number | null; // 全通时的总用时（秒）
  runs: number;
}
