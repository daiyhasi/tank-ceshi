import {
  FIXED_DT,
  GRAVITY_FALL,
  GRAVITY_HOLD,
  JUMP_VEL,
  RUN_JUMP_VEL,
  RUN_MAX_SPEED,
  SCREEN_W,
  TILE,
  WALK_MAX_SPEED,
} from '../constants';
import { GameSnapshot, InputState, TileType } from '../types';
import { MarioBotDecideFn } from './compiler';
import {
  MarioBotCommand,
  MarioBotDebug,
  MarioBotHealth,
  MarioBotState,
} from './types';

const IDLE_BOT_CMD: MarioBotCommand = {
  left: false,
  right: false,
  down: false,
  jump: false,
  run: false,
  shoot: false,
};

export const IDLE_INPUT_STATE: InputState = {
  left: false,
  right: false,
  down: false,
  jumpHeld: false,
  jumpPressed: false,
  runHeld: false,
  runPressed: false,
};

/** 规范化任意 Bot 返回值 */
export function sanitizeMarioBotCommand(raw: unknown): MarioBotCommand {
  if (!raw || typeof raw !== 'object') {
    return { ...IDLE_BOT_CMD };
  }
  const obj = raw as Record<string, unknown>;
  let debug: MarioBotDebug | undefined;

  if (obj.debug && typeof obj.debug === 'object') {
    const d = obj.debug as Record<string, unknown>;
    const clean: MarioBotDebug = {};
    if (typeof d.label === 'string') {
      clean.label = d.label.slice(0, 32);
    }
    if (typeof d.targetX === 'number' && Number.isFinite(d.targetX)) {
      clean.targetX = d.targetX;
    }
    if (typeof d.targetY === 'number' && Number.isFinite(d.targetY)) {
      clean.targetY = d.targetY;
    }
    if (Array.isArray(d.arc)) {
      clean.arc = d.arc
        .slice(0, 36)
        .filter(
          (pt): pt is { x: number; y: number } =>
            Boolean(pt) &&
            typeof pt === 'object' &&
            typeof (pt as { x?: unknown }).x === 'number' &&
            typeof (pt as { y?: unknown }).y === 'number' &&
            Number.isFinite((pt as { x: number }).x) &&
            Number.isFinite((pt as { y: number }).y)
        )
        .map((pt) => ({ x: pt.x, y: pt.y }));
    }
    if (
      clean.label ||
      clean.targetX !== undefined ||
      clean.targetY !== undefined ||
      clean.arc
    ) {
      debug = clean;
    }
  }

  return {
    left: Boolean(obj.left),
    right: Boolean(obj.right),
    down: Boolean(obj.down),
    jump: Boolean(obj.jump),
    run: Boolean(obj.run),
    shoot: Boolean(obj.shoot),
    debug,
  };
}

/**
 * 提取马里奥周围 15×17 局部瓦片网格与附近动态实体，构建只读快照
 * 隐藏砖块在未顶出前对外仍按 EMPTY (0) 呈现（保持公平视野）
 */
export function buildMarioBotState(snap: GameSnapshot): MarioBotState {
  const { level, player } = snap;
  const marioCol = Math.floor((player.x + player.w / 2) / TILE);
  const localStartCol = Math.max(0, Math.min(level.cols - 17, marioCol - 2));

  const localGrid: number[][] = [];
  for (let r = 0; r < level.rows; r++) {
    const rowArr: number[] = [];
    for (let dc = 0; dc < 17; dc++) {
      const c = localStartCol + dc;
      if (c < 0 || c >= level.cols) {
        rowArr.push(TileType.EMPTY);
      } else {
        const raw = level.tiles[r * level.cols + c] as TileType;
        rowArr.push(raw === TileType.HIDDEN ? TileType.EMPTY : raw);
      }
    }
    localGrid.push(rowArr);
  }

  const minWorldX = snap.cameraX - 48;
  const maxWorldX = snap.cameraX + SCREEN_W + 80;

  const enemies = snap.enemies
    .filter(
      (e) =>
        e.alive &&
        e.squishTimer <= 0 &&
        e.x + e.w >= minWorldX &&
        e.x <= maxWorldX
    )
    .map((e) => ({
      id: e.id,
      kind: e.kind,
      x: e.x,
      y: e.y,
      vx: e.vx,
      vy: e.vy,
      w: e.w,
      h: e.h,
      hp: e.hp,
      shellState: e.shellState,
      piranhaOffset: e.piranhaOffset,
      piranhaPhase: e.piranhaPhase,
    }));

  const items = snap.items
    .filter((it) => it.kind !== 'popup_coin' && it.x >= minWorldX && it.x <= maxWorldX)
    .map((it) => ({
      kind: it.kind,
      x: it.x,
      y: it.y,
      vx: it.vx,
      vy: it.vy,
    }));

  const movingPlatforms = snap.movingPlatforms.map((mp) => ({
    x: mp.x,
    y: mp.y,
    w: mp.w,
    h: mp.h,
    vy: mp.vy,
    minY: mp.minY,
    maxY: mp.maxY,
  }));

  const firebars = snap.firebars
    .filter((fb) => fb.pivotX >= minWorldX - 48 && fb.pivotX <= maxWorldX + 48)
    .map((fb) => ({
      pivotX: fb.pivotX,
      pivotY: fb.pivotY,
      balls: fb.balls,
      spacing: fb.spacing,
      angle: fb.angle,
      angularSpeed: fb.angularSpeed,
    }));

  const hazards: MarioBotState['hazards'] = [];
  for (const fb of firebars) {
    const cosA = Math.cos(fb.angle);
    const sinA = Math.sin(fb.angle);
    for (let k = 0; k < fb.balls; k++) {
      const r = k * fb.spacing;
      hazards.push({
        kind: 'fireball_node',
        x: fb.pivotX + cosA * r - 3,
        y: fb.pivotY + sinA * r - 3,
        vx: -fb.angularSpeed * r * sinA,
        vy: fb.angularSpeed * r * cosA,
        w: 6,
        h: 6,
      });
    }
  }
  for (const ep of snap.enemyProjectiles) {
    if (ep.x + ep.w >= minWorldX && ep.x <= maxWorldX) {
      hazards.push({
        kind: ep.kind,
        x: ep.x,
        y: ep.y,
        vx: ep.vx,
        vy: ep.vy,
        w: ep.w,
        h: ep.h,
      });
    }
  }

  return {
    tick: snap.tick,
    levelIndex: snap.levelIndex,
    worldLabel: snap.worldLabel,
    theme: snap.theme,
    score: snap.score,
    coins: snap.coins,
    lives: snap.lives,
    time: snap.time,
    cameraX: snap.cameraX,
    tileSize: TILE,
    levelCols: level.cols,
    levelRows: level.rows,
    flagX:
      (level.goalType === 'axe' ? (level.axeCol ?? level.flagCol) : level.flagCol) * TILE,
    mario: {
      x: player.x,
      y: player.y,
      vx: player.vx,
      vy: player.vy,
      w: player.w,
      h: player.h,
      facing: player.facing,
      power: player.power,
      onGround: player.onGround,
      crouching: player.crouching,
      invincible: player.invincibleTimer > 0,
    },
    localStartCol,
    localGrid,
    enemies,
    items,
    movingPlatforms,
    firebars,
    hazards,
    constants: {
      dt: FIXED_DT,
      walkMaxSpeed: WALK_MAX_SPEED,
      runMaxSpeed: RUN_MAX_SPEED,
      jumpVel: JUMP_VEL,
      runJumpVel: RUN_JUMP_VEL,
      gravityHold: GRAVITY_HOLD,
      gravityFall: GRAVITY_FALL,
    },
  };
}

/**
 * 马里奥 AI 沙盒执行器：
 * - 维护当前槽位的独立 memory（跨关卡切换或死亡重开自动重置）
 * - 自动将连续电平指令 { jump, run, shoot } 转换为引擎所需的边沿脉冲 jumpPressed / runPressed
 * - 捕获脚本异常与统计耗时，超限自动熔断降级
 */
export class MarioBotRunner {
  private fn: MarioBotDecideFn | null = null;
  private memory: Record<string, unknown> = {};
  private prevJumpHeld = false;
  private prevRunHeld = false;
  private lastDebug: MarioBotDebug | undefined;

  private totalExecMs = 0;
  private health: MarioBotHealth = {
    id: 'builtin',
    sourceName: '内置通关 AI',
    lastExecMs: 0,
    avgExecMs: 0,
    maxExecMs: 0,
    callCount: 0,
    errorCount: 0,
    tripped: false,
    lastError: null,
  };

  setBot(
    id: string,
    sourceName: string,
    fn: MarioBotDecideFn | null,
    initError?: string
  ): void {
    this.fn = fn;
    this.resetEpisode();
    this.totalExecMs = 0;
    this.health = {
      id,
      sourceName,
      lastExecMs: 0,
      avgExecMs: 0,
      maxExecMs: 0,
      callCount: 0,
      errorCount: initError ? 1 : 0,
      tripped: fn === null,
      lastError: initError ?? null,
    };
  }

  /** 新一局 / 换关 / 复活重开时重置内存与脉冲历史 */
  resetEpisode(): void {
    this.memory = {};
    this.prevJumpHeld = false;
    this.prevRunHeld = false;
    this.lastDebug = undefined;
    if (this.fn !== null) {
      this.health.tripped = false;
      this.health.errorCount = 0;
      this.health.lastError = null;
    }
  }

  getLastDebug(): MarioBotDebug | undefined {
    return this.lastDebug;
  }

  getHealth(): MarioBotHealth {
    return { ...this.health };
  }

  /** 运行单帧 AI 决策并输出给 MarioEngine 的标准 InputState */
  stepDecision(snap: GameSnapshot): InputState {
    if (!this.fn || this.health.tripped || snap.phase !== 'PLAYING') {
      this.prevJumpHeld = false;
      this.prevRunHeld = false;
      return { ...IDLE_INPUT_STATE };
    }

    const botState = buildMarioBotState(snap);
    const t0 = performance.now();
    let cmd: MarioBotCommand = { ...IDLE_BOT_CMD };

    try {
      const raw = this.fn(botState, this.memory);
      const elapsed = performance.now() - t0;

      this.health.lastExecMs = elapsed;
      this.health.callCount += 1;
      this.totalExecMs += elapsed;
      this.health.avgExecMs = this.totalExecMs / this.health.callCount;
      if (elapsed > this.health.maxExecMs) {
        this.health.maxExecMs = elapsed;
      }

      cmd = sanitizeMarioBotCommand(raw);
    } catch (err) {
      this.health.lastExecMs = performance.now() - t0;
      this.health.errorCount += 1;
      this.health.lastError =
        err instanceof Error ? `${err.name}: ${err.message}` : String(err);
      if (this.health.errorCount >= 15) {
        this.health.tripped = true;
      }
      this.prevJumpHeld = false;
      this.prevRunHeld = false;
      return { ...IDLE_INPUT_STATE };
    }

    this.lastDebug = cmd.debug;

    const jumpHeld = cmd.jump;
    const jumpPressed = jumpHeld && !this.prevJumpHeld;
    this.prevJumpHeld = jumpHeld;

    const runHeld = cmd.run || cmd.shoot;
    const runPressed = cmd.shoot || (cmd.run && !this.prevRunHeld);
    this.prevRunHeld = cmd.run;

    return {
      left: cmd.left,
      right: cmd.right,
      down: cmd.down,
      jumpHeld,
      jumpPressed,
      runHeld,
      runPressed,
    };
  }
}
