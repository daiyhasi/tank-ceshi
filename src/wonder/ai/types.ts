import {
  WonderBadge,
  WonderEffectKind,
  WonderEnemyKind,
  WonderFireBarMode,
  WonderItemKind,
  WonderPower,
  WonderTheme,
} from '../types';

/** 传入 AI 控制函数 decide(state, memory) 的只读世界快照（Switch 惊奇版） */
export interface WonderBotState {
  tick: number;
  levelIndex: number;
  worldLabel: string;
  theme: WonderTheme;
  badge: WonderBadge;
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
    power: WonderPower;
    onGround: boolean;
    crouching: boolean;
    gliding: boolean;
    onWall: -1 | 0 | 1;
    trunkCooldown: number;
    invincible: boolean;
  };
  wonder: {
    active: boolean;
    effect: WonderEffectKind;
    flower: { x: number; y: number; collected: boolean };
    seed: { x: number; y: number; collected: boolean };
  };
  localStartCol: number;
  /** 15 行 × 21 列局部瓦片窗口 (13 为单向白云台) */
  localGrid: number[][];
  enemies: Array<{
    id: number;
    kind: WonderEnemyKind;
    x: number;
    y: number;
    vx: number;
    vy: number;
    w: number;
    h: number;
    shellState?: 'idle' | 'sliding';
    piranhaOffset?: number;
    piranhaPhase?: 'hidden' | 'rising' | 'open' | 'lowering';
    charging?: boolean;
  }>;
  items: Array<{
    kind: WonderItemKind;
    x: number;
    y: number;
    vx: number;
    vy: number;
  }>;
  movingPipes: Array<{
    x: number;
    y: number;
    w: number;
    h: number;
    vx: number;
  }>;
  purpleCoins: Array<{
    slotIndex: number;
    x: number;
    y: number;
  }>;
  fireBars: Array<{
    pivotX: number;
    pivotY: number;
    angle: number;
    angularSpeed: number;
    balls: number;
    spacing: number;
    arms: number;
    radius: number;
    mode: WonderFireBarMode;
    currentSpeedMult: number;
    cyclePeriod: number;
    cycleTimer: number;
    cyclePhase: number;
    slowMult: number;
    fastMult: number;
    surgeRatio: number;
    swingArc: number;
    baseAngle: number;
  }>;
  beat: {
    phase: 'red' | 'blue';
    progress: number;
    timeLeft: number;
  };
  checkpointActivated: boolean;
  constants: {
    dt: number;
    walkMaxSpeed: number;
    runMaxSpeed: number;
    jumpVel: number;
    runJumpVel: number;
    gravityHold: number;
    gravityFall: number;
    glideFallSpeed: number;
    lowGravityScale: number;
    wallJumpVx: number;
    wallJumpVy: number;
  };
}

export interface WonderBotDebugInfo {
  label?: string;
  targetX?: number;
  targetY?: number;
  arc?: Array<{ x: number; y: number }>;
}

export interface WonderBotScoreRecord {
  bestWorld: string;
  bestProgressPct: number;
  bestScore: number;
  clearedAll: boolean;
  bestTimeUsed: number | null;
  runs: number;
}

export interface WonderBotRuntimeHealth {
  id: string;
  name: string;
  errorCount: number;
  lastError: string | null;
  avgExecMs: number;
  tripped: boolean;
}
