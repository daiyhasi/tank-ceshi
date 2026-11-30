import {
  FIREBAR_WONDER_SPEED_MULT,
  FIXED_DT,
  GLIDE_FALL_SPEED,
  GRAVITY_FALL,
  GRAVITY_HOLD,
  JUMP_VEL,
  LOW_GRAVITY_SCALE,
  RUN_JUMP_VEL,
  RUN_MAX_SPEED,
  TILE,
  WALK_MAX_SPEED,
  WALL_JUMP_VX,
  WALL_JUMP_VY,
} from '../constants';
import { WonderInputState, WonderSnapshot } from '../types';
import { WonderBotDecideFn } from './compiler';
import { WonderBotDebugInfo, WonderBotRuntimeHealth, WonderBotState } from './types';

const SAFE_IDLE_INPUT: WonderInputState = {
  left: false,
  right: false,
  down: false,
  jumpHeld: false,
  jumpPressed: false,
  runHeld: false,
  actionHeld: false,
  actionPressed: false,
};

/**
 * Switch 惊奇 AI 沙盒执行器：构建 15×21 视野快照并合成跳/攻击上升沿
 */
export class WonderBotRunner {
  private botId = 'builtin';
  private botName = '内置惊奇AI';
  private decideFn: WonderBotDecideFn | null = null;
  private memory: Record<string, unknown> = {};
  private prevJump = false;
  private prevAction = false;
  private errorCount = 0;
  private lastError: string | null = null;
  private tripped = false;
  private totalMs = 0;
  private callCount = 0;
  private lastDebug: WonderBotDebugInfo | null = null;

  setBot(id: string, name: string, fn: WonderBotDecideFn | null): void {
    this.botId = id;
    this.botName = name;
    this.decideFn = fn;
    this.resetEpisode();
    this.errorCount = 0;
    this.lastError = null;
    this.tripped = false;
    this.totalMs = 0;
    this.callCount = 0;
  }

  resetEpisode(): void {
    this.memory = {};
    this.prevJump = false;
    this.prevAction = false;
    this.lastDebug = null;
  }

  getLastDebug(): WonderBotDebugInfo | null {
    return this.lastDebug;
  }

  getHealth(): WonderBotRuntimeHealth {
    return {
      id: this.botId,
      name: this.botName,
      errorCount: this.errorCount,
      lastError: this.lastError,
      avgExecMs: this.callCount > 0 ? this.totalMs / this.callCount : 0,
      tripped: this.tripped,
    };
  }

  buildStateView(snap: WonderSnapshot): WonderBotState {
    const { level, player } = snap;
    const marioCol = Math.floor((player.x + player.w * 0.5) / TILE);
    const localStartCol = marioCol - 2;
    const windowCols = 21;

    const localGrid: number[][] = [];
    for (let r = 0; r < level.rows; r++) {
      const rowArr: number[] = [];
      for (let dc = 0; dc < windowCols; dc++) {
        const c = localStartCol + dc;
        if (c < 0 || c >= level.cols) {
          rowArr.push(0);
        } else {
          const raw = level.tiles[r * level.cols + c];
          rowArr.push(raw === 6 ? 0 : raw); // 隐藏砖未顶出前对外表现为空气
        }
      }
      localGrid.push(rowArr);
    }

    return {
      tick: snap.tick,
      levelIndex: snap.levelIndex,
      worldLabel: snap.worldLabel,
      theme: snap.theme,
      badge: snap.badge,
      score: snap.score,
      coins: snap.coins,
      lives: snap.lives,
      time: snap.time,
      cameraX: snap.cameraX,
      tileSize: TILE,
      levelCols: level.cols,
      levelRows: level.rows,
      flagX: level.flagCol * TILE,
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
        gliding: player.gliding,
        onWall: player.onWall,
        trunkCooldown: player.trunkCooldown,
        invincible: player.invincibleTimer > 0,
      },
      wonder: {
        active: snap.wonderActive,
        effect: snap.wonderEffect,
        flower: {
          x: level.wonderFlower.x,
          y: level.wonderFlower.y,
          collected: level.wonderFlower.collected,
        },
        seed: {
          x: level.wonderSeed.x,
          y: level.wonderSeed.y,
          collected: level.wonderSeed.collected,
        },
      },
      localStartCol,
      localGrid,
      enemies: snap.enemies
        .filter((e) => e.alive && e.squishTimer <= 0 && e.x > snap.cameraX - 80 && e.x < snap.cameraX + 1060)
        .map((e) => ({
          id: e.id,
          kind: e.kind,
          x: e.x,
          y: e.y,
          vx: e.vx,
          vy: e.vy,
          w: e.w,
          h: e.h,
          shellState: e.shellState,
          piranhaOffset: e.piranhaOffset,
          piranhaPhase: e.piranhaPhase,
          charging: e.charging,
        })),
      items: snap.items
        .filter((it) => it.kind !== 'popup_coin')
        .map((it) => ({
          kind: it.kind,
          x: it.x,
          y: it.y,
          vx: it.vx,
          vy: it.vy,
        })),
      movingPipes: snap.movingPipes.map((mp) => ({
        x: mp.x,
        y: mp.y,
        w: mp.w,
        h: mp.h,
        vx: mp.vx,
      })),
      purpleCoins: snap.purpleCoins
        .filter((pc) => !pc.collected)
        .map((pc) => ({ slotIndex: pc.slotIndex, x: pc.x, y: pc.y })),
      fireBars: (snap.fireBars || [])
        .filter((fb) => fb.pivotX > snap.cameraX - 180 && fb.pivotX < snap.cameraX + 1140)
        .map((fb) => {
          const wonderMult =
            snap.wonderActive && snap.wonderEffect === 'rhythm_frenzy'
              ? FIREBAR_WONDER_SPEED_MULT
              : 1;
          return {
            pivotX: fb.pivotX,
            pivotY: fb.pivotY,
            angle: fb.angle,
            angularSpeed: fb.angularSpeed * wonderMult,
            balls: fb.balls,
            spacing: fb.spacing,
            arms: fb.arms,
            radius: Math.max(0, fb.balls - 1) * fb.spacing,
            mode: fb.mode ?? 'steady',
            currentSpeedMult: fb.currentSpeedMult ?? 1,
            cyclePeriod: fb.cyclePeriod ?? 2.4,
            cycleTimer: fb.cycleTimer ?? 0,
            cyclePhase: fb.cyclePhase ?? 0,
            slowMult: fb.slowMult ?? 0.28,
            fastMult: fb.fastMult ?? 2.45,
            surgeRatio: fb.surgeRatio ?? 0.34,
            swingArc: fb.swingArc ?? 1.2,
            baseAngle: fb.baseAngle ?? fb.angle,
          };
        }),
      beat: {
        phase: snap.beatPhase,
        progress: snap.beatProgress,
        timeLeft: snap.beatTimeLeft,
      },
      checkpointActivated: snap.checkpointActivated,
      constants: {
        dt: FIXED_DT,
        walkMaxSpeed: WALK_MAX_SPEED,
        runMaxSpeed: RUN_MAX_SPEED,
        jumpVel: JUMP_VEL,
        runJumpVel: RUN_JUMP_VEL,
        gravityHold: GRAVITY_HOLD,
        gravityFall: GRAVITY_FALL,
        glideFallSpeed: GLIDE_FALL_SPEED,
        lowGravityScale: LOW_GRAVITY_SCALE,
        wallJumpVx: WALL_JUMP_VX,
        wallJumpVy: WALL_JUMP_VY,
      },
    };
  }

  stepDecision(snap: WonderSnapshot): WonderInputState {
    if (!this.decideFn || this.tripped) return SAFE_IDLE_INPUT;

    const view = this.buildStateView(snap);
    const t0 = performance.now();
    try {
      const raw = this.decideFn(view, this.memory) as Record<string, unknown> | null | undefined;
      this.totalMs += performance.now() - t0;
      this.callCount += 1;
      if (!raw || typeof raw !== 'object') return SAFE_IDLE_INPUT;

      const left = Boolean(raw.left);
      const right = Boolean(raw.right);
      const down = Boolean(raw.down);
      const jumpHeld = Boolean(raw.jump);
      const runHeld = raw.run !== undefined ? Boolean(raw.run) : true;
      const actionHeld = Boolean(raw.action ?? raw.shoot);

      const jumpPressed = jumpHeld && !this.prevJump;
      const actionPressed = actionHeld && !this.prevAction;
      this.prevJump = jumpHeld;
      this.prevAction = actionHeld;

      if (raw.debug && typeof raw.debug === 'object') {
        const d = raw.debug as Record<string, unknown>;
        this.lastDebug = {
          label: typeof d.label === 'string' ? d.label : undefined,
          targetX: typeof d.targetX === 'number' ? d.targetX : undefined,
          targetY: typeof d.targetY === 'number' ? d.targetY : undefined,
          arc: Array.isArray(d.arc)
            ? (d.arc as Array<{ x: number; y: number }>).filter(
                (pt) => pt && typeof pt.x === 'number' && typeof pt.y === 'number'
              )
            : undefined,
        };
      } else {
        this.lastDebug = null;
      }

      return { left, right, down, jumpHeld, jumpPressed, runHeld, actionHeld, actionPressed };
    } catch (err) {
      this.totalMs += performance.now() - t0;
      this.callCount += 1;
      this.errorCount += 1;
      this.lastError = err instanceof Error ? err.message : String(err);
      if (this.errorCount >= 12) this.tripped = true;
      this.prevJump = false;
      this.prevAction = false;
      return SAFE_IDLE_INPUT;
    }
  }
}
