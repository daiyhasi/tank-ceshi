import {
  COUNTDOWN_DURATION,
  DEFAULT_SLOTS,
  DEFAULT_TOTAL_ROUNDS,
  DRAW_SCORE,
  FIXED_DT,
  MAZE_BRAID_RATIO,
  MAX_ACTIVE_BULLETS,
  POST_KILL_BUFFER,
  resolveMazeDimensions,
  ROUND_OVER_DURATION,
  ROUND_TIME_LIMIT,
  WIN_SCORE,
  BotSlotConfig,
} from './constants';
import { generateMaze, pickSpawnPoints } from './maze';
import { stepBullets, stepTanks, tryFireBullet, WallBounceEvent } from './physics';
import {
  ArenaSnapshot,
  BotCommand,
  BotDebugOverlay,
  BotStats,
  BulletEntity,
  KillEvent,
  MazeData,
  RoundPhase,
  RoundResult,
  SeriesConfig,
  TankEntity,
} from './types';
import { BotSandboxRunner } from '../sandbox/runner';

export interface ArenaFrameEvents {
  kills: KillEvent[];
  bounces: WallBounceEvent[];
  fires: Array<{ x: number; y: number; angle: number; color: string }>;
  roundStarted: boolean;
  roundEnded: RoundResult | null;
}

/**
 * 单局状态机与多局自动连战裁判引擎
 * 核心规则：
 * - 单局倒计时 0.8s 后进入 PLAYING
 * - 当存活坦克首次从 >=2 降为 1 时，启动 3.0s POST_KILL_BUFFER
 *   - 缓冲结束时若唯一存活者仍存活：独得 1 分
 *   - 缓冲期内唯一存活者也阵亡（如踩到残留反弹弹幕）：判定与引发缓冲的那批最后对手同归于尽，各得 0.5 分
 * - 若同一帧内直接从 >=2 变为 0 存活：同帧最后阵亡的多车平局各得 0.5 分
 * - 60s 超时未分胜负：所有仍存活坦克平局各得 0.5 分
 */
export class ArenaEngine {
  private slots: BotSlotConfig[];
  private config: SeriesConfig;
  private sandbox: BotSandboxRunner;
  private rng: () => number;

  private round = 1;
  private tick = 0;
  private phase: RoundPhase = 'COUNTDOWN';
  private phaseRemaining = COUNTDOWN_DURATION;
  private roundTimeRemaining = ROUND_TIME_LIMIT;
  private roundElapsed = 0;

  private paused = false;
  private speedMultiplier = 1;
  private humanControlledId: string | null = null;
  private humanInputProvider: (() => BotCommand) | null = null;

  private maze: MazeData;
  private tanks: TankEntity[] = [];
  private bullets: BulletEntity[] = [];
  private nextBulletId = 1;

  private roundKills: KillEvent[] = [];
  private roundHistory: RoundResult[] = [];
  private lastRoundResult: RoundResult | null = null;
  private statsMap = new Map<string, BotStats>();
  private botDebugs: Record<string, BotDebugOverlay | undefined> = {};

  /** 进入 POST_KILL_BUFFER 时的最后存活者 ID 与触发进入缓冲时阵亡的最近对手 ID 列表 */
  private bufferSurvivorId: string | null = null;
  private bufferCounterpartIds: string[] = [];

  constructor(options: {
    slots?: BotSlotConfig[];
    config?: Partial<SeriesConfig>;
    sandbox: BotSandboxRunner;
    rng?: () => number;
  }) {
    this.slots = [...(options.slots ?? DEFAULT_SLOTS)];
    this.config = {
      totalRounds: options.config?.totalRounds ?? DEFAULT_TOTAL_ROUNDS,
      roundTimeLimit: options.config?.roundTimeLimit ?? ROUND_TIME_LIMIT,
      postKillBuffer: options.config?.postKillBuffer ?? POST_KILL_BUFFER,
      braidRatio: options.config?.braidRatio ?? MAZE_BRAID_RATIO,
      mapSize: options.config?.mapSize ?? 'auto',
    };
    this.sandbox = options.sandbox;
    this.rng = options.rng ?? Math.random;

    this.initStats();
    const dims = resolveMazeDimensions(this.config.mapSize, this.slots.length);
    this.maze = generateMaze({
      cols: dims.cols,
      rows: dims.rows,
      braidRatio: this.config.braidRatio,
      rng: this.rng,
    });
    this.setupRound(1);
  }

  private initStats(): void {
    this.statsMap.clear();
    for (const slot of this.slots) {
      this.statsMap.set(slot.id, {
        id: slot.id,
        name: slot.name,
        color: slot.color,
        score: 0,
        wins: 0,
        draws: 0,
        kills: 0,
        suicides: 0,
        deaths: 0,
        ricochetKills: 0,
        totalAliveTime: 0,
        roundsPlayed: 0,
      });
    }
  }

  updateSlotMeta(id: string, name: string, color?: string): void {
    const slot = this.slots.find((s) => s.id === id);
    if (slot) {
      slot.name = name;
      if (color) slot.color = color;
    }
    const st = this.statsMap.get(id);
    if (st) {
      st.name = name;
      if (color) st.color = color;
    }
    const tank = this.tanks.find((t) => t.id === id);
    if (tank) {
      tank.name = name;
      if (color) tank.color = color;
    }
  }

  setConfig(partial: Partial<SeriesConfig>): { mazeConfigChanged: boolean } {
    const mazeConfigChanged =
      (partial.mapSize !== undefined && partial.mapSize !== this.config.mapSize) ||
      (partial.braidRatio !== undefined && partial.braidRatio !== this.config.braidRatio);
    this.config = { ...this.config, ...partial };
    return { mazeConfigChanged };
  }

  /** 同步最新参赛模型列表（增删/改名/改色后更新战绩表并按需重开当前局或整轮） */
  syncSlots(
    newSlots: BotSlotConfig[],
    options: { restartSeries?: boolean } = {}
  ): void {
    this.slots = newSlots.map((s) => ({ ...s }));
    if (
      this.humanControlledId &&
      !this.slots.some((s) => s.id === this.humanControlledId)
    ) {
      this.humanControlledId = null;
      this.humanInputProvider = null;
    }

    if (options.restartSeries) {
      this.restartSeries();
      return;
    }

    const nextIds = new Set(this.slots.map((s) => s.id));
    for (const existingId of Array.from(this.statsMap.keys())) {
      if (!nextIds.has(existingId)) {
        this.statsMap.delete(existingId);
      }
    }
    for (const slot of this.slots) {
      const prev = this.statsMap.get(slot.id);
      if (prev) {
        prev.name = slot.name;
        prev.color = slot.color;
      } else {
        this.statsMap.set(slot.id, {
          id: slot.id,
          name: slot.name,
          color: slot.color,
          score: 0,
          wins: 0,
          draws: 0,
          kills: 0,
          suicides: 0,
          deaths: 0,
          ricochetKills: 0,
          totalAliveTime: 0,
          roundsPlayed: 0,
        });
      }
    }

    if (this.phase === 'SERIES_OVER') {
      this.restartSeries();
    } else {
      this.setupRound(this.round);
    }
  }

  getConfig(): SeriesConfig {
    return { ...this.config };
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  isPaused(): boolean {
    return this.paused;
  }

  setSpeedMultiplier(speed: number): void {
    this.speedMultiplier = speed;
  }

  getSpeedMultiplier(): number {
    return this.speedMultiplier;
  }

  setHumanControl(slotId: string | null, provider: (() => BotCommand) | null): void {
    this.humanControlledId = slotId;
    this.humanInputProvider = provider;
  }

  /** 开启指定局（生成新迷宫与分散出生点） */
  setupRound(roundNumber: number): void {
    this.round = roundNumber;
    this.tick = 0;
    this.phase = 'COUNTDOWN';
    this.phaseRemaining = COUNTDOWN_DURATION;
    this.roundTimeRemaining = this.config.roundTimeLimit;
    this.roundElapsed = 0;
    this.bullets = [];
    this.roundKills = [];
    this.botDebugs = {};
    this.bufferSurvivorId = null;
    this.bufferCounterpartIds = [];

    const dims = resolveMazeDimensions(this.config.mapSize, this.slots.length);
    this.maze = generateMaze({
      cols: dims.cols,
      rows: dims.rows,
      braidRatio: this.config.braidRatio,
      rng: this.rng,
    });
    const spawns = pickSpawnPoints(this.maze, this.slots.length, this.rng);

    this.tanks = this.slots.map((slot, idx) => ({
      id: slot.id,
      name: slot.name,
      color: slot.color,
      x: spawns[idx].x,
      y: spawns[idx].y,
      angle: spawns[idx].angle,
      vx: 0,
      vy: 0,
      alive: true,
      cooldown: 0,
      ammo: MAX_ACTIVE_BULLETS,
      activeBullets: 0,
      killsThisRound: 0,
      recoil: 0,
      aliveDuration: 0,
    }));

    this.sandbox.resetRound();
  }

  /** 重开当前局（不重置总分） */
  restartCurrentRound(): void {
    this.setupRound(this.round);
  }

  /** 跳过并立即开始下一局（若当前未结算，则不加分直接跳过；若已结束系列赛则重置） */
  skipToNextRound(): void {
    if (this.phase === 'SERIES_OVER' || this.round >= this.config.totalRounds) {
      this.restartSeries();
      return;
    }
    this.setupRound(this.round + 1);
  }

  /** 完全重置整个多局赛程 */
  restartSeries(): void {
    this.roundHistory = [];
    this.lastRoundResult = null;
    this.initStats();
    this.sandbox.resetSeriesStats();
    this.setupRound(1);
  }

  /** 推进一帧固定物理步长（dt 默认 FIXED_DT = 1/60） */
  step(dt = FIXED_DT): ArenaFrameEvents {
    const events: ArenaFrameEvents = {
      kills: [],
      bounces: [],
      fires: [],
      roundStarted: false,
      roundEnded: null,
    };

    if (this.phase === 'SERIES_OVER') {
      return events;
    }

    if (this.phase === 'COUNTDOWN') {
      this.phaseRemaining -= dt;
      if (this.phaseRemaining <= 0) {
        this.phase = 'PLAYING';
        this.phaseRemaining = 0;
        events.roundStarted = true;
      }
      return events;
    }

    if (this.phase === 'ROUND_OVER') {
      this.phaseRemaining -= dt;
      if (this.phaseRemaining <= 0) {
        if (this.round >= this.config.totalRounds) {
          this.phase = 'SERIES_OVER';
          this.phaseRemaining = 0;
        } else {
          this.setupRound(this.round + 1);
        }
      }
      return events;
    }

    // PLAYING 或 POST_KILL_BUFFER 阶段进行真实物理与决策步进
    this.tick += 1;
    this.roundElapsed += dt;
    this.roundTimeRemaining = Math.max(0, this.roundTimeRemaining - dt);

    const aliveBefore = this.tanks.filter((t) => t.alive).map((t) => t.id);

    // 1. 收集每个存活坦克的决策指令
    const commands: Record<string, BotCommand> = {};
    for (const tank of this.tanks) {
      if (!tank.alive) continue;
      let cmd: BotCommand;
      if (this.humanControlledId === tank.id && this.humanInputProvider) {
        cmd = this.humanInputProvider();
      } else {
        cmd = this.sandbox.runDecision(
          tank.id,
          tank,
          this.tanks,
          this.bullets,
          this.maze,
          this.tick,
          this.round,
          this.roundTimeRemaining
        );
      }
      commands[tank.id] = cmd;
      this.botDebugs[tank.id] = cmd.debug;
    }

    // 2. 坦克移动与防卡墙碰撞
    stepTanks(this.tanks, commands, this.maze, dt);

    // 3. 尝试开火
    for (const tank of this.tanks) {
      if (!tank.alive) continue;
      const cmd = commands[tank.id];
      if (cmd?.shoot) {
        const fireRes = tryFireBullet(tank, this.maze, this.nextBulletId);
        if (fireRes.bullet) {
          this.nextBulletId += 1;
          this.bullets.push(fireRes.bullet);
          events.fires.push({
            x: fireRes.muzzleX,
            y: fireRes.muzzleY,
            angle: tank.angle,
            color: tank.color,
          });
        }
      }
    }

    // 4. 子弹推进、反射与命中判定
    const bulletStep = stepBullets(
      this.bullets,
      this.tanks,
      this.maze,
      dt,
      this.tick,
      this.roundElapsed
    );
    events.bounces.push(...bulletStep.bounces);
    events.kills.push(...bulletStep.kills);
    this.roundKills.push(...bulletStep.kills);

    // 立即记录击杀/自杀基础统计（即便平局也会保留实际击杀数）
    for (const k of bulletStep.kills) {
      const victimStat = this.statsMap.get(k.victimId);
      if (victimStat) {
        victimStat.deaths += 1;
      }
      const killerStat = this.statsMap.get(k.killerId);
      if (killerStat) {
        if (k.isSuicide) {
          killerStat.suicides += 1;
        } else {
          killerStat.kills += 1;
          if (k.bounces > 0) {
            killerStat.ricochetKills += 1;
          }
        }
      }
    }

    // 5. 胜负与 3 秒同归于尽缓冲判定
    const aliveAfter = this.tanks.filter((t) => t.alive).map((t) => t.id);

    if (this.phase === 'PLAYING') {
      if (aliveAfter.length === 1 && aliveBefore.length >= 2) {
        // 仅剩最后 1 名存活者，开启 3 秒缓冲窗口以检测在飞子弹是否导致同归于尽
        const survivorId = aliveAfter[0];
        this.bufferSurvivorId = survivorId;
        this.bufferCounterpartIds = aliveBefore.filter((id) => id !== survivorId);
        this.phase = 'POST_KILL_BUFFER';
        this.phaseRemaining = this.config.postKillBuffer;
      } else if (aliveAfter.length === 0) {
        // 同帧所有人全部阵亡：同帧最后一批存活者平局各得 0.5 分
        const participants =
          aliveBefore.length > 0 ? aliveBefore : this.slots.map((s) => s.id);
        events.roundEnded = this.finishRound(
          'DRAW',
          'MUTUAL_KILL',
          participants
        );
        return events;
      } else if (this.roundTimeRemaining <= 0) {
        // 60 秒耗尽：仍存活的所有坦克平局各得 0.5 分
        events.roundEnded = this.finishRound('DRAW', 'TIMEOUT', aliveAfter);
        return events;
      }
    } else if (this.phase === 'POST_KILL_BUFFER') {
      if (aliveAfter.length === 0) {
        // 缓冲期内最后存活者也被击毁/自爆 -> 同归于尽平局
        const drawIds = new Set<string>();
        if (this.bufferSurvivorId) drawIds.add(this.bufferSurvivorId);
        for (const cid of this.bufferCounterpartIds) {
          drawIds.add(cid);
        }
        events.roundEnded = this.finishRound(
          'DRAW',
          'MUTUAL_KILL',
          Array.from(drawIds)
        );
        return events;
      }

      this.phaseRemaining -= dt;
      if (this.phaseRemaining <= 0) {
        // 缓冲期满依然存活 -> 独得 1 分
        events.roundEnded = this.finishRound(
          'WIN',
          'LAST_STANDING',
          aliveAfter
        );
        return events;
      }
    }

    return events;
  }

  private finishRound(
    outcome: 'WIN' | 'DRAW',
    reason: RoundResult['reason'],
    winnerIds: string[]
  ): RoundResult {
    const scoreAwards: Record<string, number> = {};
    const awardAmount = outcome === 'WIN' ? WIN_SCORE : DRAW_SCORE;

    for (const id of winnerIds) {
      scoreAwards[id] = awardAmount;
      const st = this.statsMap.get(id);
      if (st) {
        st.score += awardAmount;
        if (outcome === 'WIN') {
          st.wins += 1;
        } else {
          st.draws += 1;
        }
      }
    }

    for (const tank of this.tanks) {
      const st = this.statsMap.get(tank.id);
      if (st) {
        st.roundsPlayed += 1;
        st.totalAliveTime += tank.aliveDuration;
      }
    }

    const result: RoundResult = {
      round: this.round,
      outcome,
      reason,
      winnerIds: [...winnerIds],
      scoreAwards,
      duration: this.roundElapsed,
      kills: [...this.roundKills],
    };

    this.lastRoundResult = result;
    this.roundHistory.push(result);
    this.phase = 'ROUND_OVER';
    this.phaseRemaining = ROUND_OVER_DURATION;

    return result;
  }

  /** 直接执行指定次数的物理步进（供无头测试与高速倍速调度使用） */
  getSnapshot(): ArenaSnapshot {
    return {
      round: this.round,
      totalRounds: this.config.totalRounds,
      tick: this.tick,
      phase: this.phase,
      phaseRemaining: this.phaseRemaining,
      roundTimeRemaining: this.roundTimeRemaining,
      roundElapsed: this.roundElapsed,
      paused: this.paused,
      speedMultiplier: this.speedMultiplier,
      humanControlledId: this.humanControlledId,
      maze: this.maze,
      tanks: this.tanks.map((t) => ({ ...t })),
      bullets: this.bullets.map((b) => ({ ...b })),
      roundKills: [...this.roundKills],
      lastRoundResult: this.lastRoundResult,
      roundHistory: [...this.roundHistory],
      stats: Array.from(this.statsMap.values()).map((s) => ({ ...s })),
      health: this.sandbox.getHealthSnapshot(),
      botDebugs: { ...this.botDebugs },
    };
  }
}
