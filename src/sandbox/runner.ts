import {
  BARREL_LENGTH,
  BOT_MAX_CONSECUTIVE_TRIPS,
  BOT_MAX_ERRORS_PER_ROUND,
  BOT_TRIP_MS,
  BOT_WARN_MS,
  BULLET_RADIUS,
  BULLET_SPEED,
  FIXED_DT,
  MAX_ACTIVE_BULLETS,
  TANK_RADIUS,
  TANK_REVERSE_SPEED,
  TANK_SPEED,
  TANK_TURN_SPEED,
} from '../engine/constants';
import { clamp } from '../engine/math';
import {
  BotCommand,
  BotDebugOverlay,
  BotRuntimeHealth,
  BotState,
  BulletEntity,
  MazeData,
  TankEntity,
  WallSegment,
} from '../engine/types';
import { BotDecideFn } from './compiler';

const IDLE_COMMAND: BotCommand = { move: 0, turn: 0, shoot: false };

/**
 * 规范化任意 Bot 返回值，防止 NaN / 超界数值或非法 debug 数据污染引擎
 */
export function sanitizeCommand(raw: unknown): BotCommand {
  if (!raw || typeof raw !== 'object') {
    return { ...IDLE_COMMAND };
  }
  const obj = raw as Record<string, unknown>;
  const moveNum = typeof obj.move === 'number' && Number.isFinite(obj.move) ? obj.move : 0;
  const turnNum = typeof obj.turn === 'number' && Number.isFinite(obj.turn) ? obj.turn : 0;
  const shoot = Boolean(obj.shoot);

  let debug: BotDebugOverlay | undefined;
  if (obj.debug && typeof obj.debug === 'object') {
    const rawDebug = obj.debug as Record<string, unknown>;
    const overlay: BotDebugOverlay = {};
    if (Array.isArray(rawDebug.path)) {
      overlay.path = rawDebug.path
        .slice(0, 80)
        .filter(
          (p): p is { x: number; y: number } =>
            Boolean(p) &&
            typeof p === 'object' &&
            typeof (p as { x: unknown }).x === 'number' &&
            typeof (p as { y: unknown }).y === 'number' &&
            Number.isFinite((p as { x: number }).x) &&
            Number.isFinite((p as { y: number }).y)
        )
        .map((p) => ({ x: p.x, y: p.y }));
    }
    if (rawDebug.target && typeof rawDebug.target === 'object') {
      const tgt = rawDebug.target as { x?: unknown; y?: unknown };
      if (
        typeof tgt.x === 'number' &&
        typeof tgt.y === 'number' &&
        Number.isFinite(tgt.x) &&
        Number.isFinite(tgt.y)
      ) {
        overlay.target = { x: tgt.x, y: tgt.y };
      }
    }
    if (typeof rawDebug.label === 'string') {
      overlay.label = rawDebug.label.slice(0, 48);
    }
    if (overlay.path || overlay.target || overlay.label) {
      debug = overlay;
    }
  }

  return {
    move: clamp(moveNum, -1, 1),
    turn: clamp(turnNum, -1, 1),
    shoot,
    debug,
  };
}

/**
 * 为指定坦克构建独立的只读深拷贝快照，保证各 Bot 间完全隔离
 */
export function buildBotState(
  meTank: TankEntity,
  allTanks: readonly TankEntity[],
  bullets: readonly BulletEntity[],
  maze: MazeData,
  tick: number,
  round: number,
  timeRemaining: number
): BotState {
  const wallsCopy: WallSegment[] = maze.walls.map((w) => ({
    x1: w.x1,
    y1: w.y1,
    x2: w.x2,
    y2: w.y2,
  }));

  const enemiesCopy = allTanks
    .filter((t) => t.alive && t.id !== meTank.id)
    .map((t) => ({
      id: t.id,
      name: t.name,
      x: t.x,
      y: t.y,
      angle: t.angle,
      vx: t.vx,
      vy: t.vy,
      radius: TANK_RADIUS,
      cooldown: t.cooldown,
      ammo: t.ammo,
    }));

  const bulletsCopy = bullets.map((b) => ({
    id: b.id,
    ownerId: b.ownerId,
    x: b.x,
    y: b.y,
    vx: b.vx,
    vy: b.vy,
    bounces: b.bounces,
    age: b.age,
    maxAge: b.maxAge,
    radius: b.radius,
  }));

  return {
    tick,
    round,
    timeRemaining,
    arena: {
      width: maze.width,
      height: maze.height,
      cols: maze.cols,
      rows: maze.rows,
      cellSize: maze.cellSize,
      wallThickness: maze.wallHalfThickness * 2,
    },
    walls: wallsCopy,
    me: {
      id: meTank.id,
      name: meTank.name,
      x: meTank.x,
      y: meTank.y,
      angle: meTank.angle,
      vx: meTank.vx,
      vy: meTank.vy,
      radius: TANK_RADIUS,
      barrelLength: BARREL_LENGTH,
      speed: TANK_SPEED,
      reverseSpeed: TANK_REVERSE_SPEED,
      turnSpeed: TANK_TURN_SPEED,
      cooldown: meTank.cooldown,
      ammo: meTank.ammo,
      maxAmmo: MAX_ACTIVE_BULLETS,
    },
    enemies: enemiesCopy,
    bullets: bulletsCopy,
    constants: {
      dt: FIXED_DT,
      bulletSpeed: BULLET_SPEED,
      bulletRadius: BULLET_RADIUS,
      tankRadius: TANK_RADIUS,
      barrelLength: BARREL_LENGTH,
      wallHalfThickness: maze.wallHalfThickness,
    },
  };
}

interface BotSlotRuntime {
  fn: BotDecideFn | null;
  memory: Record<string, unknown>;
  consecutiveTrips: number;
  totalExecMs: number;
  health: BotRuntimeHealth;
}

/**
 * 沙盒执行管理器：管理每个槽位的编译后函数、每局 memory、异常捕获与耗时熔断
 */
export class BotSandboxRunner {
  private slots = new Map<string, BotSlotRuntime>();

  registerSlot(id: string, sourceName: string, fn: BotDecideFn | null, initError?: string): void {
    this.slots.set(id, {
      fn,
      memory: {},
      consecutiveTrips: 0,
      totalExecMs: 0,
      health: {
        id,
        sourceName,
        lastExecMs: 0,
        avgExecMs: 0,
        maxExecMs: 0,
        callCount: 0,
        errorCount: initError ? 1 : 0,
        timeoutCount: 0,
        tripped: fn === null,
        lastError: initError ?? null,
      },
    });
  }

  /** 移除不再参赛的槽位 */
  unregisterSlot(id: string): void {
    this.slots.delete(id);
  }

  /** 新一局开始时重置各 Bot 的 memory 与本局熔断标记 */
  resetRound(): void {
    for (const runtime of this.slots.values()) {
      runtime.memory = {};
      runtime.consecutiveTrips = 0;
      runtime.health.tripped = runtime.fn === null;
      if (runtime.fn !== null) {
        runtime.health.lastError = null;
      }
    }
  }

  /** 完全重置整个赛程的健康统计 */
  resetSeriesStats(): void {
    for (const runtime of this.slots.values()) {
      runtime.memory = {};
      runtime.consecutiveTrips = 0;
      runtime.totalExecMs = 0;
      runtime.health.lastExecMs = 0;
      runtime.health.avgExecMs = 0;
      runtime.health.maxExecMs = 0;
      runtime.health.callCount = 0;
      runtime.health.errorCount = runtime.fn === null ? 1 : 0;
      runtime.health.timeoutCount = 0;
      runtime.health.tripped = runtime.fn === null;
    }
  }

  runDecision(
    id: string,
    meTank: TankEntity,
    allTanks: readonly TankEntity[],
    bullets: readonly BulletEntity[],
    maze: MazeData,
    tick: number,
    round: number,
    timeRemaining: number
  ): BotCommand {
    const runtime = this.slots.get(id);
    if (!runtime || !runtime.fn || runtime.health.tripped) {
      return { ...IDLE_COMMAND };
    }

    const state = buildBotState(
      meTank,
      allTanks,
      bullets,
      maze,
      tick,
      round,
      timeRemaining
    );

    const t0 = performance.now();
    try {
      const rawCmd = runtime.fn(state, runtime.memory);
      const elapsed = performance.now() - t0;

      runtime.health.lastExecMs = elapsed;
      runtime.health.callCount += 1;
      runtime.totalExecMs += elapsed;
      runtime.health.avgExecMs = runtime.totalExecMs / runtime.health.callCount;
      if (elapsed > runtime.health.maxExecMs) {
        runtime.health.maxExecMs = elapsed;
      }

      if (elapsed > BOT_WARN_MS) {
        runtime.health.timeoutCount += 1;
      }
      if (elapsed > BOT_TRIP_MS) {
        runtime.consecutiveTrips += 1;
        if (runtime.consecutiveTrips >= BOT_MAX_CONSECUTIVE_TRIPS) {
          runtime.health.tripped = true;
          runtime.health.lastError = `连续 ${BOT_MAX_CONSECUTIVE_TRIPS} 帧耗时超过 ${BOT_TRIP_MS}ms，本局已熔断`;
        }
      } else {
        runtime.consecutiveTrips = 0;
      }

      return sanitizeCommand(rawCmd);
    } catch (err) {
      const elapsed = performance.now() - t0;
      runtime.health.lastExecMs = elapsed;
      runtime.health.errorCount += 1;
      runtime.health.lastError =
        err instanceof Error ? `${err.name}: ${err.message}` : String(err);

      if (runtime.health.errorCount >= BOT_MAX_ERRORS_PER_ROUND) {
        runtime.health.tripped = true;
      }
      return { ...IDLE_COMMAND };
    }
  }

  getHealthSnapshot(): Record<string, BotRuntimeHealth> {
    const out: Record<string, BotRuntimeHealth> = {};
    for (const [id, runtime] of this.slots.entries()) {
      out[id] = { ...runtime.health };
    }
    return out;
  }
}
