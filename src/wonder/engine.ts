import { WonderSoundEngine } from './audio';
import {
  AIR_ACCEL,
  BEAT_INTERVAL_NORMAL,
  BEAT_INTERVAL_WONDER,
  BOUNCE_NOTE_HIGH_VEL,
  BOUNCE_NOTE_VEL,
  BULRUSH_CHARGE_SPEED,
  BULRUSH_PATROL_SPEED,
  COYOTE_TIME,
  DASH_PAD_MAX_SPEED,
  FIREBALL_BOUNCE_VEL,
  FIREBALL_GRAVITY,
  FIREBALL_SPEED,
  FIREBAR_BALL_HITBOX_HALF,
  FIREBAR_WONDER_SPEED_MULT,
  FLAG_SCORES,
  FLOAT_HIGH_JUMP_MULT,
  FRICTION_DECEL,
  GLIDE_FALL_SPEED,
  GOOMBA_SPEED,
  GRAVITY_FALL,
  GRAVITY_HOLD,
  GROUND_ACCEL,
  HOPPYCAT_JUMP_VEL,
  INITIAL_LIVES,
  INITIAL_TIME,
  INVINCIBLE_DURATION,
  JUMP_BUFFER_TIME,
  JUMP_VEL,
  KOOPA_SPEED,
  LOW_GRAVITY_SCALE,
  MARIO_BIG_HEIGHT,
  MARIO_BIG_WIDTH,
  MARIO_CROUCH_HEIGHT,
  MARIO_ELEPHANT_CROUCH_HEIGHT,
  MARIO_ELEPHANT_HEIGHT,
  MARIO_ELEPHANT_WIDTH,
  MARIO_SMALL_HEIGHT,
  MARIO_WIDTH,
  MAX_FALL_SPEED,
  MAX_FIREBALLS,
  MUSHROOM_SPEED,
  RHYTHM_FRENZY_GRAVITY_SCALE,
  RUN_ACCEL,
  RUN_JUMP_VEL,
  RUN_MAX_SPEED,
  SHELL_SPEED,
  SKID_DECEL,
  STAGE_INTRO_DURATION,
  STOMP_SCORES,
  TILE,
  TRUNK_COOLDOWN,
  TRUNK_SWING_DURATION,
  VIEW_H,
  VIEW_W,
  WALK_MAX_SPEED,
  WALL_COYOTE_TIME,
  WALL_JUMP_VX,
  WALL_JUMP_VY,
  WALL_SLIDE_SPEED,
  WONDER_LEVEL_COUNT,
} from './constants';
import { createWonderLevel, wonderTileKey } from './levels';
import { stepFireBarState } from './firebarMath';
import {
  WonderBadge,
  WonderBumpingTile,
  WonderEnemy,
  WonderFireBar,
  WonderFireball,
  WonderFloatingText,
  WonderGamePhase,
  WonderInputState,
  WonderItem,
  WonderLevelData,
  WonderParticle,
  WonderPlayer,
  WonderPower,
  WonderSnapshot,
  WonderTileType,
} from './types';

function aabbOverlap(
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  bx: number,
  by: number,
  bw: number,
  bh: number
): boolean {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

export function isWonderSolidTile(t: WonderTileType): boolean {
  return (
    t === WonderTileType.GROUND ||
    t === WonderTileType.BRICK ||
    t === WonderTileType.QUESTION ||
    t === WonderTileType.USED ||
    t === WonderTileType.HARD ||
    t === WonderTileType.PIPE_TL ||
    t === WonderTileType.PIPE_TR ||
    t === WonderTileType.PIPE_BL ||
    t === WonderTileType.PIPE_BR ||
    t === WonderTileType.BOUNCE_NOTE ||
    t === WonderTileType.DASH_PAD
  );
}

/**
 * Switch《超级马力欧兄弟 惊奇》HD 2D 核心物理与惊奇状态机引擎
 */
export class WonderEngine {
  readonly audio = new WonderSoundEngine();

  private phase: WonderGamePhase = 'TITLE';
  private levelIndex = 0;
  private level: WonderLevelData = createWonderLevel(0);
  private badge: WonderBadge = 'parachute';

  private score = 0;
  private coins = 0;
  private lives = INITIAL_LIVES;
  private time = INITIAL_TIME;
  private timeAccum = 0;
  private phaseTimer = 0;
  private tick = 0;
  private cameraX = 0;

  private flagY = 0;
  private castleFlagOffset = 0;
  private marioVisible = true;
  private levelClearStage: 'walk' | 'score_drain' | 'done' = 'walk';
  private paused = false;

  private wonderActive = false;
  private wonderTimer = 0;
  private wonderTransition = 0;
  private wonderShockwave = 0;

  private beatPhase: 'red' | 'blue' = 'red';
  private beatTimer = 0;
  private lastBeatWarnStep = -1;
  private levelHasBeatTiles = false;
  private checkpointActivated = false;
  private dashBoostCooldown = 0;

  private player: WonderPlayer = this.createDefaultPlayer(0, 0);
  private enemies: WonderEnemy[] = [];
  private fireBars: WonderFireBar[] = [];
  private items: WonderItem[] = [];
  private fireballs: WonderFireball[] = [];
  private bumpingTiles: WonderBumpingTile[] = [];
  private particles: WonderParticle[] = [];
  private floatingTexts: WonderFloatingText[] = [];
  private nextEntityId = 1000;
  private shellKickGraceMap = new Map<number, number>();

  constructor() {
    this.loadLevelData(0, 'small', true);
    this.phase = 'TITLE';
  }

  private sizeForPower(power: WonderPower, crouching = false): { w: number; h: number } {
    if (power === 'elephant') {
      return {
        w: MARIO_ELEPHANT_WIDTH,
        h: crouching ? MARIO_ELEPHANT_CROUCH_HEIGHT : MARIO_ELEPHANT_HEIGHT,
      };
    }
    if (power === 'super' || power === 'fire') {
      return { w: MARIO_BIG_WIDTH, h: crouching ? MARIO_CROUCH_HEIGHT : MARIO_BIG_HEIGHT };
    }
    return { w: MARIO_WIDTH, h: MARIO_SMALL_HEIGHT };
  }

  private createDefaultPlayer(x: number, y: number, power: WonderPower = 'small'): WonderPlayer {
    const dim = this.sizeForPower(power, false);
    return {
      x,
      y,
      vx: 0,
      vy: 0,
      w: dim.w,
      h: dim.h,
      facing: 1,
      power,
      onGround: false,
      crouching: false,
      skidding: false,
      gliding: false,
      onWall: 0,
      wallCoyoteTimer: 0,
      lastWallDir: 0,
      invincibleTimer: 0,
      transformTimer: 0,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      stompCombo: 0,
      fireCooldown: 0,
      trunkSwingTimer: 0,
      trunkCooldown: 0,
      animTimer: 0,
      squashX: 1,
      squashY: 1,
      blinkTimer: 2.5,
    };
  }

  private applyPlayerPower(nextPower: WonderPower): void {
    const p = this.player;
    const prevBottom = p.y + p.h;
    p.power = nextPower;
    p.crouching = false;
    const dim = this.sizeForPower(nextPower, false);
    p.w = dim.w;
    p.h = dim.h;
    p.y = prevBottom - dim.h;
    p.squashX = 1.25;
    p.squashY = 0.8;
  }

  private isTileSolidNow(t: WonderTileType): boolean {
    if (t === WonderTileType.BEAT_RED) return this.beatPhase === 'red';
    if (t === WonderTileType.BEAT_BLUE) return this.beatPhase === 'blue';
    return isWonderSolidTile(t);
  }

  private getFireBarSpeedMult(): number {
    return this.wonderActive && this.level.wonderEffect === 'rhythm_frenzy'
      ? FIREBAR_WONDER_SPEED_MULT
      : 1;
  }

  private getCurrentBeatInterval(): number {
    return this.wonderActive && this.level.wonderEffect === 'rhythm_frenzy'
      ? BEAT_INTERVAL_WONDER
      : BEAT_INTERVAL_NORMAL;
  }

  private getCurrentGravityScale(): number {
    if (!this.wonderActive) return 1;
    if (this.level.wonderEffect === 'low_gravity') return LOW_GRAVITY_SCALE;
    if (this.level.wonderEffect === 'rhythm_frenzy') return RHYTHM_FRENZY_GRAVITY_SCALE;
    return 1;
  }

  private loadLevelData(
    index: number,
    keepPower: WonderPower,
    resetStats: boolean,
    respawnFromCheckpoint = false
  ): void {
    this.levelIndex = Math.max(0, Math.min(WONDER_LEVEL_COUNT - 1, index));
    this.level = createWonderLevel(this.levelIndex);
    this.levelHasBeatTiles = this.level.tiles.some(
      (t) => t === WonderTileType.BEAT_RED || t === WonderTileType.BEAT_BLUE
    );

    if (!respawnFromCheckpoint) {
      this.checkpointActivated = false;
    }

    const useCp = Boolean(respawnFromCheckpoint && this.checkpointActivated && this.level.checkpoint);
    const spawnX = useCp && this.level.checkpoint ? this.level.checkpoint.x : this.level.startX;
    const spawnFootY =
      useCp && this.level.checkpoint
        ? this.level.checkpoint.y
        : this.level.startY + MARIO_SMALL_HEIGHT;

    if (useCp && this.level.checkpoint) {
      this.level.checkpoint.activated = true;
    }

    this.enemies = this.level.enemies
      .filter((e) => !useCp || e.x >= spawnX - 36)
      .map((e) => ({ ...e }));
    this.fireBars = this.level.fireBars.map((fb) => {
      const next: WonderFireBar = {
        ...fb,
        mode: fb.mode ?? 'steady',
        baseAngle: fb.baseAngle ?? fb.angle,
        cycleTimer: fb.cycleTimer ?? 0,
        currentSpeedMult: 1,
      };
      stepFireBarState(next, 0, 1, this.beatPhase);
      return next;
    });
    this.items = [];
    this.fireballs = [];
    this.bumpingTiles = [];
    this.particles = [];
    this.floatingTexts = [];
    this.shellKickGraceMap.clear();

    if (resetStats) {
      this.score = 0;
      this.coins = 0;
      this.lives = INITIAL_LIVES;
    }

    this.time = this.level.initialTime;
    this.timeAccum = 0;
    const maxCam = Math.max(0, this.level.cols * TILE - VIEW_W);
    this.cameraX = useCp ? Math.max(0, Math.min(maxCam, spawnX - VIEW_W * 0.36)) : 0;
    this.flagY = this.level.flagTopRow * TILE + 8;
    this.castleFlagOffset = 0;
    this.marioVisible = true;
    this.wonderActive = false;
    this.wonderTimer = 0;
    this.wonderTransition = 0;
    this.wonderShockwave = 0;
    this.beatPhase = 'red';
    this.beatTimer = 0;
    this.lastBeatWarnStep = -1;
    this.dashBoostCooldown = 0;
    this.audio.resetMusic();

    const dim = this.sizeForPower(keepPower, false);
    this.player = this.createDefaultPlayer(spawnX, spawnFootY - dim.h, keepPower);
  }

  setBadge(badge: WonderBadge): void {
    this.badge = badge;
  }

  getBadge(): WonderBadge {
    return this.badge;
  }

  getPhase(): WonderGamePhase {
    return this.phase;
  }

  isPaused(): boolean {
    return this.paused;
  }

  togglePause(): boolean {
    if (this.phase === 'PLAYING' || this.paused) {
      this.paused = !this.paused;
    }
    return this.paused;
  }

  restartCurrentLevel(): void {
    this.selectLevel(this.levelIndex, false);
  }

  startNewGame(startLevelIndex = 0): void {
    this.audio.unlock();
    this.paused = false;
    this.loadLevelData(startLevelIndex, 'small', true);
    this.phase = 'STAGE_INTRO';
    this.phaseTimer = STAGE_INTRO_DURATION;
  }

  selectLevel(levelIndex: number, immediatePlay = false): void {
    this.audio.unlock();
    this.paused = false;
    this.loadLevelData(levelIndex, 'small', true);
    this.phase = immediatePlay ? 'PLAYING' : 'STAGE_INTRO';
    this.phaseTimer = immediatePlay ? 0 : STAGE_INTRO_DURATION;
  }

  setPlayerDebug(partial: Partial<WonderPlayer>): void {
    this.player = { ...this.player, ...partial };
  }

  step(dt: number, input: WonderInputState): void {
    if (this.paused) return;
    this.tick += 1;

    if (this.phase === 'TITLE') {
      if (input.jumpPressed || input.actionPressed) {
        this.startNewGame(this.levelIndex);
      }
      return;
    }

    if (this.phase === 'STAGE_INTRO') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        this.phase = 'PLAYING';
      }
      return;
    }

    if (this.phase === 'GAME_OVER' || this.phase === 'VICTORY') {
      this.updateParticlesAndTexts(dt);
      return;
    }

    if (this.phase === 'DYING') {
      this.phaseTimer -= dt;
      if (this.phaseTimer < 1.95) {
        this.player.vy = Math.min(MAX_FALL_SPEED, this.player.vy + GRAVITY_FALL * 0.72 * dt);
        this.player.y += this.player.vy * dt;
      }
      this.updateParticlesAndTexts(dt);
      if (this.phaseTimer <= 0) {
        this.lives -= 1;
        if (this.lives <= 0) {
          this.phase = 'GAME_OVER';
          this.audio.playGameOver();
        } else {
          this.loadLevelData(this.levelIndex, 'small', false, this.checkpointActivated);
          this.phase = 'STAGE_INTRO';
          this.phaseTimer = STAGE_INTRO_DURATION;
        }
      }
      return;
    }

    if (this.phase === 'FLAGPOLE') {
      const targetBottom = this.level.flagBaseRow * TILE - this.player.h;
      const flagBottom = this.level.flagBaseRow * TILE - 22;
      let done = true;
      if (this.player.y < targetBottom) {
        this.player.y = Math.min(targetBottom, this.player.y + 230 * dt);
        done = false;
      }
      if (this.flagY < flagBottom) {
        this.flagY = Math.min(flagBottom, this.flagY + 250 * dt);
        done = false;
      }
      this.updateParticlesAndTexts(dt);
      if (done) {
        this.phase = 'LEVEL_CLEAR';
        this.levelClearStage = 'walk';
        this.phaseTimer = 0.45;
        this.player.facing = 1;
        this.wonderActive = false;
        this.audio.playStageClear();
      }
      return;
    }

    if (this.phase === 'LEVEL_CLEAR') {
      this.updateParticlesAndTexts(dt);
      if (this.levelClearStage === 'walk') {
        this.player.vx = WALK_MAX_SPEED * 0.82;
        this.player.animTimer += dt;
        this.movePlayerHorizontal(dt);
        this.applySimpleGravity(dt);
        if (this.player.x + this.player.w / 2 >= this.level.castleDoorX) {
          this.marioVisible = false;
          this.levelClearStage = 'score_drain';
          this.phaseTimer = 0.65;
        }
      } else if (this.levelClearStage === 'score_drain') {
        this.castleFlagOffset = Math.min(28, this.castleFlagOffset + 56 * dt);
        if (this.time > 0) {
          const drain = Math.min(this.time, Math.max(2, Math.ceil(dt * 240)));
          this.time -= drain;
          this.score += drain * 50;
          if (this.tick % 4 === 0) this.audio.playCoin();
        } else {
          this.phaseTimer -= dt;
          if (this.phaseTimer <= 0) this.levelClearStage = 'done';
        }
      } else {
        if (this.levelIndex + 1 < WONDER_LEVEL_COUNT) {
          this.loadLevelData(this.levelIndex + 1, this.player.power, false);
          this.phase = 'STAGE_INTRO';
          this.phaseTimer = STAGE_INTRO_DURATION;
        } else {
          this.phase = 'VICTORY';
        }
      }
      return;
    }

    // === PLAYING 阶段 ===
    this.audio.stepMusic(dt, this.level.theme, this.wonderActive, true, this.time <= 100);

    // 惊奇状态视觉过渡
    if (this.wonderActive) {
      this.wonderTimer += dt;
      this.wonderTransition = Math.min(1, this.wonderTransition + dt * 2.2);
    } else {
      this.wonderTransition = Math.max(0, this.wonderTransition - dt * 2.5);
    }
    if (this.wonderShockwave > 0) {
      this.wonderShockwave += dt * 1.9;
      if (this.wonderShockwave >= 1.25) this.wonderShockwave = 0;
    }
    this.level.wonderFlower.pulse += dt * 4;

    // 倒计时
    this.timeAccum += dt;
    if (this.timeAccum >= 0.4) {
      this.timeAccum -= 0.4;
      if (this.time > 0) this.time -= 1;
      if (this.time <= 0) {
        this.triggerMarioDeath();
        return;
      }
    }

    this.updateBeatCycle(dt);
    this.updateBumpingTiles(dt);
    this.updateMovingPipes(dt);
    this.updatePlayer(dt, input);
    if (this.phase !== 'PLAYING') return;

    this.updateCollectiblesAndFlowers(dt);
    this.updateItems(dt);
    this.updateFireballs(dt);
    this.updateEnemies(dt);
    if (this.phase !== 'PLAYING') return;

    this.updateFireBars(dt);
    if (this.phase !== 'PLAYING') return;

    this.updateParticlesAndTexts(dt);
    this.updateCamera();

    if (this.player.y > VIEW_H + 32) {
      this.triggerMarioDeath();
      return;
    }

    // 终点旗杆判定
    const poleCenterX = this.level.flagCol * TILE + TILE * 0.5;
    if (
      this.player.x + this.player.w >= poleCenterX - 6 &&
      this.player.x <= poleCenterX + 8 &&
      this.player.y + this.player.h >= this.level.flagTopRow * TILE &&
      this.player.y <= (this.level.flagBaseRow + 1) * TILE
    ) {
      this.enterFlagpoleSequence();
    }
  }

  private getTile(col: number, row: number): WonderTileType {
    if (col < 0 || col >= this.level.cols || row < 0 || row >= this.level.rows) {
      return WonderTileType.EMPTY;
    }
    return this.level.tiles[row * this.level.cols + col] as WonderTileType;
  }

  private setTile(col: number, row: number, t: WonderTileType): void {
    if (col < 0 || col >= this.level.cols || row < 0 || row >= this.level.rows) return;
    this.level.tiles[row * this.level.cols + col] = t;
  }

  private addScore(points: number, worldX: number, worldY: number, color = '#ffffff', show = true): void {
    this.score += points;
    if (show && points > 0) {
      this.floatingTexts.push({ x: worldX, y: worldY, text: `+${points}`, color, life: 0.85 });
    }
  }

  private spawnBurst(
    cx: number,
    cy: number,
    colors: string[],
    count: number,
    kind: WonderParticle['kind'] = 'spark',
    speed = 180
  ): void {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + ((i % 3) - 1) * 0.15;
      const mag = speed * (0.55 + ((i * 37) % 10) / 20);
      this.particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(ang) * mag,
        vy: Math.sin(ang) * mag - 70,
        size: kind === 'confetti' ? 7 : 5,
        color: colors[i % colors.length],
        life: kind === 'confetti' ? 1.15 : 0.65,
        maxLife: kind === 'confetti' ? 1.15 : 0.65,
        gravity: kind === 'note' ? -40 : 620,
        kind,
      });
    }
  }

  private updatePlayer(dt: number, input: WonderInputState): void {
    if (this.dashBoostCooldown > 0) this.dashBoostCooldown = Math.max(0, this.dashBoostCooldown - dt);
    const p = this.player;
    const wasOnGround = p.onGround;
    if (p.invincibleTimer > 0) p.invincibleTimer = Math.max(0, p.invincibleTimer - dt);
    if (p.transformTimer > 0) p.transformTimer = Math.max(0, p.transformTimer - dt);
    if (p.fireCooldown > 0) p.fireCooldown = Math.max(0, p.fireCooldown - dt);
    if (p.trunkCooldown > 0) p.trunkCooldown = Math.max(0, p.trunkCooldown - dt);
    if (p.trunkSwingTimer > 0) p.trunkSwingTimer = Math.max(0, p.trunkSwingTimer - dt);

    p.blinkTimer -= dt;
    if (p.blinkTimer <= -0.12) p.blinkTimer = 2.4 + (this.tick % 5) * 0.35;

    // 弹性动画回弹
    const relax = Math.min(1, dt * 14);
    p.squashX += (1 - p.squashX) * relax;
    p.squashY += (1 - p.squashY) * relax;

    const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);

    // 蹲下姿态管理
    if (p.power !== 'small') {
      const dimFull = this.sizeForPower(p.power, false);
      const dimCrouch = this.sizeForPower(p.power, true);
      if (input.down && p.onGround) {
        if (!p.crouching) {
          p.y += p.h - dimCrouch.h;
          p.h = dimCrouch.h;
          p.crouching = true;
        }
      } else if (p.crouching) {
        const diff = dimFull.h - dimCrouch.h;
        if (!this.rectCollidesSolid(p.x, p.y - diff, p.w, dimFull.h)) {
          p.y -= diff;
          p.h = dimFull.h;
          p.crouching = false;
        }
      }
    } else {
      p.crouching = false;
    }

    // 水平运动
    const maxSpeed = input.runHeld ? RUN_MAX_SPEED : WALK_MAX_SPEED;
    const effectiveDir = p.crouching && p.onGround ? 0 : dir;
    p.skidding = false;

    if (effectiveDir !== 0) {
      p.facing = effectiveDir as 1 | -1;
      const opposing = effectiveDir * p.vx < -18;
      if (opposing) {
        if (p.onGround) {
          p.skidding = true;
          p.vx += effectiveDir * SKID_DECEL * dt;
          if (Math.abs(p.vx) > 95 && this.tick % 3 === 0) {
            const smokeX = p.x + p.w * 0.5 - effectiveDir * (p.w * 0.35);
            this.particles.push({
              x: smokeX,
              y: p.y + p.h - 2,
              vx: -effectiveDir * (45 + (this.tick % 4) * 14),
              vy: -32 - (this.tick % 3) * 14,
              size: 7.5,
              color: '#ffffff',
              life: 0.32,
              maxLife: 0.32,
              gravity: -18,
              kind: 'dust',
            });
          }
        } else {
          p.vx += effectiveDir * AIR_ACCEL * dt;
        }
      } else if (Math.abs(p.vx) < maxSpeed) {
        const accel = p.onGround ? (input.runHeld ? RUN_ACCEL : GROUND_ACCEL) : AIR_ACCEL;
        p.vx += effectiveDir * accel * dt;
        if (Math.abs(p.vx) > maxSpeed) p.vx = effectiveDir * maxSpeed;
      } else {
        const decel = p.onGround ? FRICTION_DECEL : 180;
        const sign = Math.sign(p.vx);
        p.vx = sign * Math.max(maxSpeed, Math.abs(p.vx) - decel * dt);
      }
    } else if (p.onGround) {
      if (Math.abs(p.vx) <= FRICTION_DECEL * dt) p.vx = 0;
      else p.vx -= Math.sign(p.vx) * FRICTION_DECEL * dt;
    }

    // 大象象鼻横扫 或 火焰花发射火球
    if (input.actionPressed && !p.crouching) {
      if (p.power === 'elephant' && p.trunkCooldown <= 0) {
        p.trunkSwingTimer = TRUNK_SWING_DURATION;
        p.trunkCooldown = TRUNK_COOLDOWN;
        p.squashX = 1.24;
        p.squashY = 0.85;
        this.audio.playTrunkSwing();
        this.performTrunkAttack();
      } else if (
        p.power === 'fire' &&
        p.fireCooldown <= 0 &&
        this.fireballs.filter((f) => f.alive).length < MAX_FIREBALLS
      ) {
        p.fireCooldown = 0.18;
        this.fireballs.push({
          id: this.nextEntityId++,
          x: p.facing === 1 ? p.x + p.w : p.x - 14,
          y: p.y + 14,
          vx: p.facing * FIREBALL_SPEED,
          vy: 110,
          alive: true,
          animTimer: 0,
        });
        this.audio.playFireball();
      }
    }

    // 跳跃缓冲、土狼时间 & 贴墙状态更新
    if (p.onGround) {
      p.coyoteTimer = COYOTE_TIME;
      p.stompCombo = 0;
      p.gliding = false;
      p.onWall = 0;
      p.wallCoyoteTimer = 0;
    } else {
      p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
      p.wallCoyoteTimer = Math.max(0, p.wallCoyoteTimer - dt);
    }

    if (input.jumpPressed) p.jumpBufferTimer = JUMP_BUFFER_TIME;
    else p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);

    // 地面跳 / 蹬墙跳判定
    const jumpMult = this.badge === 'float_high' ? FLOAT_HIGH_JUMP_MULT : 1;
    if (p.jumpBufferTimer > 0 && p.coyoteTimer > 0) {
      p.vy = (Math.abs(p.vx) > WALK_MAX_SPEED + 15 ? RUN_JUMP_VEL : JUMP_VEL) * jumpMult;
      p.onGround = false;
      p.coyoteTimer = 0;
      p.jumpBufferTimer = 0;
      p.squashX = 0.78;
      p.squashY = 1.26;
      this.audio.playJump(p.power !== 'small', this.badge === 'float_high');
      const jumpFootX = p.x + p.w * 0.5;
      const jumpFootY = p.y + p.h - 1;
      for (const dirSign of [-1, -0.4, 0.4, 1]) {
        this.particles.push({
          x: jumpFootX + dirSign * 6,
          y: jumpFootY,
          vx: dirSign * 65 - p.vx * 0.15,
          vy: -28 - Math.abs(dirSign) * 18,
          size: 6.5,
          color: '#ffffff',
          life: 0.28,
          maxLife: 0.28,
          gravity: -12,
          kind: 'dust',
        });
      }
      this.triggerHoppycatsNearPlayer();
    } else if (p.jumpBufferTimer > 0 && !p.onGround && p.wallCoyoteTimer > 0 && p.lastWallDir !== 0) {
      p.vx = -p.lastWallDir * WALL_JUMP_VX;
      p.vy = WALL_JUMP_VY * jumpMult;
      p.facing = (-p.lastWallDir) as 1 | -1;
      p.onWall = 0;
      p.wallCoyoteTimer = 0;
      p.jumpBufferTimer = 0;
      p.squashX = 0.8;
      p.squashY = 1.24;
      this.audio.playWallJump();
      this.spawnBurst(p.x + p.w * 0.5, p.y + p.h * 0.5, ['#ffffff', '#bae6fd'], 5, 'dust', 90);
      this.triggerHoppycatsNearPlayer();
    }

    // 贴墙检测（仅空中紧靠实体墙时）
    p.onWall = 0;
    if (!p.onGround && p.vy > -60) {
      const touchLeftWall =
        (input.left || p.vx <= 5) && this.rectCollidesSolid(p.x - 2, p.y + 6, 3, p.h - 12);
      const touchRightWall =
        (input.right || p.vx >= -5) && this.rectCollidesSolid(p.x + p.w - 1, p.y + 6, 3, p.h - 12);
      if (touchLeftWall) {
        p.onWall = -1;
        p.lastWallDir = -1;
        p.wallCoyoteTimer = WALL_COYOTE_TIME;
      } else if (touchRightWall) {
        p.onWall = 1;
        p.lastWallDir = 1;
        p.wallCoyoteTimer = WALL_COYOTE_TIME;
      }
    }

    // 帽子滑翔伞判定（下落时按住跳键展开红帽降落伞）
    const shouldGlide = this.badge === 'parachute' && !p.onGround && p.onWall === 0 && p.vy > 0 && input.jumpHeld;
    if (shouldGlide && !p.gliding) {
      this.audio.playGlideOpen();
    }
    p.gliding = shouldGlide;
    if (p.gliding && this.tick % 7 === 0) {
      this.particles.push({
        x: p.x + p.w * 0.5 + ((this.tick % 3) - 1) * 8,
        y: p.y + 6,
        vx: -p.vx * 0.15,
        vy: -30,
        size: 4,
        color: '#fef08a',
        life: 0.35,
        maxLife: 0.35,
        gravity: 20,
        kind: 'dust',
      });
    }

    // 重力（星夜低重力 / 特级关节拍狂欢微重力）
    const gravScale = this.getCurrentGravityScale();
    const baseGrav = p.vy < 0 && input.jumpHeld ? GRAVITY_HOLD : GRAVITY_FALL;
    p.vy = Math.min(MAX_FALL_SPEED, p.vy + baseGrav * gravScale * dt);

    if (p.onWall !== 0 && p.vy > WALL_SLIDE_SPEED) {
      p.vy = WALL_SLIDE_SPEED;
    } else if (p.gliding && p.vy > GLIDE_FALL_SPEED) {
      p.vy = GLIDE_FALL_SPEED;
    }

    if (p.onWall !== 0 && p.vy > 35 && this.tick % 5 === 0) {
      this.particles.push({
        x: p.onWall === 1 ? p.x + p.w : p.x,
        y: p.y + p.h * 0.45,
        vx: -p.onWall * (24 + (this.tick % 3) * 8),
        vy: -38,
        size: 6,
        color: '#f8fafc',
        life: 0.3,
        maxLife: 0.3,
        gravity: -10,
        kind: 'dust',
      });
    }

    this.movePlayerHorizontal(dt);
    this.movePlayerVertical(dt, input.jumpHeld);

    // 地面踩踏冲刺加速带：瞬间助推至 DASH_PAD_MAX_SPEED 并喷青金星尘
    if (p.onGround) {
      const botRow = Math.floor((p.y + p.h + 2) / TILE);
      const lc = Math.floor((p.x + 2) / TILE);
      const rc = Math.floor((p.x + p.w - 2) / TILE);
      let onDashPad = false;
      for (let c = lc; c <= rc; c++) {
        if (this.getTile(c, botRow) === WonderTileType.DASH_PAD) {
          onDashPad = true;
          break;
        }
      }
      if (onDashPad && !input.left) {
        p.facing = 1;
        if (p.vx < DASH_PAD_MAX_SPEED) p.vx = DASH_PAD_MAX_SPEED;
        if (this.dashBoostCooldown <= 0) {
          this.dashBoostCooldown = 0.35;
          this.audio.playDashBoost();
        }
        if (this.tick % 3 === 0) {
          this.particles.push({
            x: p.x + 2,
            y: p.y + p.h - 4,
            vx: -140,
            vy: -35 - (this.tick % 3) * 14,
            size: 5.5,
            color: this.tick % 6 === 0 ? '#fde047' : '#38bdf8',
            life: 0.35,
            maxLife: 0.35,
            gravity: 20,
            kind: 'spark',
          });
        }
      }
    }

    if (!wasOnGround && p.onGround) {
      p.squashX = 1.28;
      p.squashY = 0.74;
      const landX = p.x + p.w * 0.5;
      const landY = p.y + p.h - 1;
      for (const dirSign of [-1, -0.5, 0, 0.5, 1]) {
        this.particles.push({
          x: landX + dirSign * 7,
          y: landY,
          vx: dirSign * 85,
          vy: -18 - (1 - Math.abs(dirSign)) * 22,
          size: 7.2,
          color: '#ffffff',
          life: 0.34,
          maxLife: 0.34,
          gravity: -16,
          kind: 'dust',
        });
      }
    }

    if (p.x < this.cameraX) {
      p.x = this.cameraX;
      if (p.vx < 0) p.vx = 0;
    }

    if (p.onGround && Math.abs(p.vx) > 8) {
      p.animTimer += dt * (1.2 + Math.abs(p.vx) / WALK_MAX_SPEED);
      if (Math.abs(p.vx) > WALK_MAX_SPEED + 25 && this.tick % 7 === 0) {
        this.particles.push({
          x: p.x + p.w * 0.5 - Math.sign(p.vx) * 10,
          y: p.y + p.h - 2,
          vx: -Math.sign(p.vx) * 40,
          vy: -22,
          size: 6.2,
          color: '#ffffff',
          life: 0.28,
          maxLife: 0.28,
          gravity: -15,
          kind: 'dust',
        });
      }
    } else if (p.onGround) {
      p.animTimer = 0;
    }
  }

  private triggerHoppycatsNearPlayer(): void {
    const px = this.player.x;
    for (const e of this.enemies) {
      if (e.alive && e.active && e.kind === 'hoppycat' && Math.abs(e.vy) < 2 && Math.abs(e.x - px) <= 280) {
        e.vy = HOPPYCAT_JUMP_VEL;
      }
    }
  }

  private performTrunkAttack(): void {
    const p = this.player;
    const atkX = p.facing === 1 ? p.x + p.w - 4 : p.x - 42;
    const atkY = p.y + 6;
    const atkW = 46;
    const atkH = p.h - 8;

    // 1. 象鼻击碎范围内 BRICK / 触发 QUESTION
    const c1 = Math.max(0, Math.floor(atkX / TILE));
    const c2 = Math.min(this.level.cols - 1, Math.floor((atkX + atkW) / TILE));
    const r1 = Math.max(0, Math.floor(atkY / TILE));
    const r2 = Math.min(this.level.rows - 1, Math.floor((atkY + atkH) / TILE));

    for (let r = r1; r <= r2; r++) {
      for (let c = c1; c <= c2; c++) {
        const t = this.getTile(c, r);
        if (t === WonderTileType.QUESTION) {
          this.hitBlock(c, r, true);
        } else if (t === WonderTileType.BRICK) {
          this.hitBlock(c, r, true);
        }
      }
    }

    // 2. 象鼻扫飞敌人
    for (const e of this.enemies) {
      if (!e.alive || e.squishTimer > 0) continue;
      if (e.kind === 'piranha' && (e.piranhaOffset ?? 46) >= 32) continue;
      if (aabbOverlap(atkX, atkY, atkW, atkH, e.x, e.y, e.w, e.h)) {
        e.alive = false;
        this.addScore(500, e.x + e.w * 0.5, e.y - 8, '#fbbf24');
        this.spawnBurst(e.x + e.w * 0.5, e.y + e.h * 0.5, ['#fde047', '#ffffff', '#fb923c'], 8, 'confetti');
        this.audio.playKick();
      }
    }
  }

  private movePlayerHorizontal(dt: number): void {
    const p = this.player;
    p.x += p.vx * dt;
    if (p.x < 0) {
      p.x = 0;
      p.vx = 0;
    }
    const maxX = this.level.cols * TILE - p.w;
    if (p.x > maxX) {
      p.x = maxX;
      p.vx = 0;
    }

    const topRow = Math.floor((p.y + 2) / TILE);
    const botRow = Math.floor((p.y + p.h - 2) / TILE);

    if (p.vx > 0) {
      const rightCol = Math.floor((p.x + p.w) / TILE);
      for (let r = topRow; r <= botRow; r++) {
        if (this.isTileSolidNow(this.getTile(rightCol, r))) {
          p.x = rightCol * TILE - p.w;
          p.vx = 0;
          break;
        }
      }
    } else if (p.vx < 0) {
      const leftCol = Math.floor(p.x / TILE);
      for (let r = topRow; r <= botRow; r++) {
        if (this.isTileSolidNow(this.getTile(leftCol, r))) {
          p.x = (leftCol + 1) * TILE;
          p.vx = 0;
          break;
        }
      }
    }
  }

  private movePlayerVertical(dt: number, jumpHeld = false): void {
    const p = this.player;
    const prevY = p.y;
    p.y += p.vy * dt;
    p.onGround = false;

    const leftCol = Math.floor((p.x + 2) / TILE);
    const rightCol = Math.floor((p.x + p.w - 2) / TILE);

    if (p.vy >= 0) {
      const botRow = Math.floor((p.y + p.h) / TILE);
      let bounceCol = -1;
      let landedCol = -1;
      for (let c = leftCol; c <= rightCol; c++) {
        const t = this.getTile(c, botRow);
        if (t === WonderTileType.BOUNCE_NOTE) {
          bounceCol = c;
          break;
        }
        if (this.isTileSolidNow(t)) {
          if (landedCol === -1) landedCol = c;
        } else if (t === WonderTileType.CLOUD_PLATFORM && prevY + p.h <= botRow * TILE + 8) {
          if (landedCol === -1) landedCol = c;
        }
      }

      if (bounceCol !== -1) {
        p.y = botRow * TILE - p.h;
        p.vy = jumpHeld ? BOUNCE_NOTE_HIGH_VEL : BOUNCE_NOTE_VEL;
        p.onGround = false;
        p.gliding = false;
        p.squashX = 0.72;
        p.squashY = 1.32;
        this.bumpingTiles.push({ col: bounceCol, row: botRow, timer: 0, duration: 0.22 });
        this.audio.playBounceNote(jumpHeld);
        this.spawnBurst(
          bounceCol * TILE + TILE * 0.5,
          botRow * TILE,
          ['#f472b6', '#fde047', '#38bdf8'],
          5,
          'note',
          130
        );
        return;
      }

      if (landedCol !== -1) {
        p.y = botRow * TILE - p.h;
        p.vy = 0;
        p.onGround = true;
      }

      // 活水管平台站立判定
      if (!p.onGround) {
        for (const mp of this.level.movingPipes) {
          if (
            p.x + p.w > mp.x + 2 &&
            p.x < mp.x + mp.w - 2 &&
            prevY + p.h <= mp.y + 12 &&
            p.y + p.h >= mp.y
          ) {
            p.y = mp.y - p.h;
            p.vy = 0;
            p.onGround = true;
            break;
          }
        }
      }
    } else {
      const topRow = Math.floor(p.y / TILE);
      const hitCols: number[] = [];
      for (let c = leftCol; c <= rightCol; c++) {
        const t = this.getTile(c, topRow);
        if (this.isTileSolidNow(t) || t === WonderTileType.HIDDEN) {
          hitCols.push(c);
        }
      }

      if (hitCols.length > 0) {
        if (hitCols.length === 1) {
          const hc = hitCols[0];
          const t = this.getTile(hc, topRow);
          if (t !== WonderTileType.HIDDEN) {
            const tileLeft = hc * TILE;
            const tileRight = (hc + 1) * TILE;
            if (p.x + p.w - tileLeft <= 8 && !this.isTileSolidNow(this.getTile(hc - 1, topRow))) {
              p.x = tileLeft - p.w;
              return;
            }
            if (tileRight - p.x <= 8 && !this.isTileSolidNow(this.getTile(hc + 1, topRow))) {
              p.x = tileRight;
              return;
            }
          }
        }

        const centerX = p.x + p.w * 0.5;
        let primaryCol = hitCols[0];
        let bestDist = Infinity;
        for (const c of hitCols) {
          const d = Math.abs(c * TILE + TILE * 0.5 - centerX);
          if (d < bestDist) {
            bestDist = d;
            primaryCol = c;
          }
        }

        p.y = (topRow + 1) * TILE;
        p.vy = 0;
        this.hitBlock(primaryCol, topRow, false);
      }
    }
  }

  private applySimpleGravity(dt: number): void {
    const p = this.player;
    p.vy = Math.min(MAX_FALL_SPEED, p.vy + GRAVITY_FALL * dt);
    p.y += p.vy * dt;
    const c1 = Math.floor((p.x + 2) / TILE);
    const c2 = Math.floor((p.x + p.w - 2) / TILE);
    const botRow = Math.floor((p.y + p.h) / TILE);
    for (let c = c1; c <= c2; c++) {
      if (this.isTileSolidNow(this.getTile(c, botRow))) {
        p.y = botRow * TILE - p.h;
        p.vy = 0;
        p.onGround = true;
        break;
      }
    }
  }

  private rectCollidesSolid(x: number, y: number, w: number, h: number): boolean {
    const c1 = Math.floor((x + 1) / TILE);
    const c2 = Math.floor((x + w - 1) / TILE);
    const r1 = Math.floor((y + 1) / TILE);
    const r2 = Math.floor((y + h - 1) / TILE);
    for (let r = r1; r <= r2; r++) {
      for (let c = c1; c <= c2; c++) {
        if (this.isTileSolidNow(this.getTile(c, r))) return true;
      }
    }
    return false;
  }

  private hitBlock(col: number, row: number, fromTrunk: boolean): void {
    const tile = this.getTile(col, row);
    const key = wonderTileKey(col, row);
    const special = this.level.specialBlocks.get(key);

    // 震翻砖顶敌人
    const tileTopY = row * TILE;
    for (const enemy of this.enemies) {
      if (!enemy.alive || enemy.kind === 'piranha' || enemy.squishTimer > 0) continue;
      if (
        enemy.x + enemy.w > col * TILE &&
        enemy.x < (col + 1) * TILE &&
        Math.abs(enemy.y + enemy.h - tileTopY) <= 6
      ) {
        enemy.alive = false;
        this.addScore(200, enemy.x + 12, enemy.y - 12);
        this.spawnBurst(enemy.x + 14, enemy.y + 12, ['#f97316', '#fde047'], 6);
      }
    }

    if (
      special &&
      (tile === WonderTileType.QUESTION || tile === WonderTileType.BRICK || tile === WonderTileType.HIDDEN)
    ) {
      this.bumpingTiles.push({ col, row, timer: 0, duration: 0.16 });
      if (special.content === 'coin' || special.content === 'multi_coin') {
        this.collectCoinValue(1, col * TILE + 18, row * TILE - 18, 200);
        this.items.push({
          id: this.nextEntityId++,
          kind: 'popup_coin',
          x: col * TILE + 8,
          y: row * TILE - 22,
          vx: 0,
          vy: -380,
          w: 20,
          h: 22,
          spawning: false,
          spawnTargetY: 0,
          life: 0.42,
        });
        special.remainingHits -= 1;
        if (special.remainingHits <= 0) {
          this.level.specialBlocks.delete(key);
          this.setTile(col, row, WonderTileType.USED);
        }
      } else {
        const kind: WonderItem['kind'] =
          special.content === 'oneup'
            ? 'oneup'
            : special.content === 'elephant'
              ? 'elephant_fruit'
              : this.player.power === 'small'
                ? 'mushroom'
                : 'flower';
        this.level.specialBlocks.delete(key);
        this.setTile(col, row, WonderTileType.USED);
        this.audio.playPowerupAppear();
        this.items.push({
          id: this.nextEntityId++,
          kind,
          x: col * TILE + 4,
          y: row * TILE,
          vx: kind === 'flower' ? 0 : MUSHROOM_SPEED,
          vy: 0,
          w: 28,
          h: 28,
          spawning: true,
          spawnTargetY: (row - 1) * TILE + 6,
          life: 999,
        });
      }
      return;
    }

    if (tile === WonderTileType.BRICK) {
      if (this.player.power !== 'small' || fromTrunk) {
        this.setTile(col, row, WonderTileType.EMPTY);
        this.audio.playBreakBrick();
        this.addScore(50, col * TILE + 18, row * TILE, '#fb923c', false);
        this.spawnBurst(col * TILE + 18, row * TILE + 18, ['#c2410c', '#ea580c', '#fed7aa'], 7);
      } else {
        this.bumpingTiles.push({ col, row, timer: 0, duration: 0.14 });
        this.audio.playBump();
      }
      return;
    }

    if (tile === WonderTileType.USED || tile === WonderTileType.HARD) {
      this.audio.playBump();
    }
  }

  private collectCoinValue(coinAdd: number, wx: number, wy: number, scoreAdd: number): void {
    this.coins += coinAdd;
    if (this.coins >= 100) {
      this.coins -= 100;
      this.lives += 1;
      this.audio.playOneUp();
    } else {
      this.audio.playCoin();
    }
    this.addScore(scoreAdd, wx, wy, '#fde047', scoreAdd >= 200);
  }

  private updateCollectiblesAndFlowers(dt: number): void {
    const p = this.player;
    const pCx = p.x + p.w * 0.5;
    const pCy = p.y + p.h * 0.5;

    // 1. 世界悬浮金币（支持吸金磁铁徽章吸引）
    for (const c of this.level.worldCoins) {
      if (c.collected) continue;
      if (this.badge === 'magnet') {
        const dx = pCx - (c.x + 9);
        const dy = pCy - (c.y + 10);
        const dist = Math.hypot(dx, dy);
        if (dist > 1 && dist < 145) {
          c.x += (dx / dist) * 280 * dt;
          c.y += (dy / dist) * 280 * dt;
        }
      }
      if (aabbOverlap(p.x, p.y, p.w, p.h, c.x - 2, c.y - 2, 22, 24)) {
        c.collected = true;
        this.collectCoinValue(1, c.x + 8, c.y - 10, 100);
        this.spawnBurst(c.x + 9, c.y + 10, ['#fde047', '#fef08a'], 4);
      }
    }

    // 2. 10 紫花币
    for (const pc of this.level.purpleCoins) {
      if (pc.collected) continue;
      if (this.badge === 'magnet') {
        const dx = pCx - (pc.x + 16);
        const dy = pCy - (pc.y + 16);
        const dist = Math.hypot(dx, dy);
        if (dist > 1 && dist < 140) {
          pc.x += (dx / dist) * 240 * dt;
          pc.y += (dy / dist) * 240 * dt;
        }
      }
      if (aabbOverlap(p.x, p.y, p.w, p.h, pc.x, pc.y, 32, 32)) {
        pc.collected = true;
        this.coins += 10;
        if (this.coins >= 100) {
          this.coins -= 100;
          this.lives += 1;
        }
        this.audio.playPurpleCoin();
        this.addScore(1000, pc.x + 16, pc.y - 14, '#e879f9');
        this.spawnBurst(pc.x + 16, pc.y + 16, ['#c084fc', '#f472b6', '#fde047'], 10, 'confetti');
      }
    }

    // 3. 惊奇花（开启 Wonder Time 奇变）
    const wf = this.level.wonderFlower;
    if (!wf.collected && aabbOverlap(p.x - 4, p.y - 4, p.w + 8, p.h + 8, wf.x, wf.y, 36, 36)) {
      wf.collected = true;
      this.wonderActive = true;
      this.wonderTimer = 0;
      this.wonderShockwave = 0.02;
      this.audio.playWonderStart();
      this.addScore(1000, wf.x + 18, wf.y - 20, '#38bdf8');
      this.spawnBurst(wf.x + 18, wf.y + 18, ['#38bdf8', '#c084fc', '#fde047', '#f472b6'], 18, 'confetti', 260);
    }

    // 4. 惊奇种子（结束奇变 + 彩花大礼）
    const ws = this.level.wonderSeed;
    if (!ws.collected && aabbOverlap(p.x - 4, p.y - 4, p.w + 8, p.h + 8, ws.x, ws.y, 36, 36)) {
      ws.collected = true;
      this.wonderActive = false;
      this.wonderShockwave = 0.02;
      this.audio.playWonderSeed();
      this.addScore(3000, ws.x + 18, ws.y - 24, '#38bdf8');
      this.spawnBurst(ws.x + 18, ws.y + 18, ['#38bdf8', '#4ade80', '#fde047', '#fb7185'], 22, 'confetti', 290);
    }

    // 4.5. 中途存盘旗激活（免费升超级形态 + 放彩花 + 记录重生点）
    const cp = this.level.checkpoint;
    if (
      cp &&
      !cp.activated &&
      aabbOverlap(p.x, p.y, p.w, p.h, cp.x - 16, cp.y - 104, 44, 108)
    ) {
      cp.activated = true;
      this.checkpointActivated = true;
      if (p.power === 'small') this.applyPlayerPower('super');
      this.audio.playCheckpoint();
      this.score += 1000;
      this.floatingTexts.push({ x: cp.x + 8, y: cp.y - 54, text: 'CHECKPOINT! +1000', color: '#fde047', life: 1.25 });
      this.spawnBurst(cp.x + 12, cp.y - 36, ['#e60012', '#fde047', '#38bdf8', '#ffffff'], 16, 'confetti', 220);
    }

    // 5. 闲聊花靠近触发对白
    for (const tf of this.level.talkingFlowers) {
      if (tf.spokenTimer > 0) {
        tf.spokenTimer = Math.max(0, tf.spokenTimer - dt);
      } else if (Math.abs(pCx - tf.x) < 120 && Math.abs(pCy - tf.y) < 160) {
        tf.spokenTimer = 3.2;
        this.audio.playTalkingFlower();
      }
    }
  }

  private updateBeatCycle(dt: number): void {
    const interval = this.getCurrentBeatInterval();
    this.beatTimer += dt;

    const timeLeft = interval - this.beatTimer;
    if (timeLeft > 0 && timeLeft <= 0.45) {
      const warnStep = Math.floor((0.45 - timeLeft) / 0.15);
      if (warnStep > this.lastBeatWarnStep && warnStep <= 2) {
        this.lastBeatWarnStep = warnStep;
        if (this.levelHasBeatTiles) {
          this.audio.playBeatTick(warnStep);
        }
      }
    }

    if (this.beatTimer >= interval) {
      this.beatTimer -= interval;
      this.beatPhase = this.beatPhase === 'red' ? 'blue' : 'red';
      this.lastBeatWarnStep = -1;
      if (this.levelHasBeatTiles) {
        this.audio.playBeatSwitch();
      }

      // 若切换变实的节拍砖刚好覆盖住马里奥脚部/下半身，柔和上推至砖顶防止嵌入卡死
      const p = this.player;
      const newlySolid =
        this.beatPhase === 'red' ? WonderTileType.BEAT_RED : WonderTileType.BEAT_BLUE;
      const lc = Math.floor((p.x + 2) / TILE);
      const rc = Math.floor((p.x + p.w - 2) / TILE);
      const tr = Math.floor((p.y + 4) / TILE);
      const br = Math.floor((p.y + p.h - 2) / TILE);
      for (let r = br; r >= tr; r--) {
        let hitBeat = false;
        for (let c = lc; c <= rc; c++) {
          if (this.getTile(c, r) === newlySolid) {
            hitBeat = true;
            break;
          }
        }
        if (hitBeat) {
          const newY = r * TILE - p.h;
          if (!this.rectCollidesSolid(p.x, newY, p.w, p.h)) {
            p.y = newY;
            if (p.vy > 0) p.vy = 0;
            p.onGround = true;
          }
          break;
        }
      }
    }
  }

  private updateMovingPipes(dt: number): void {
    const isCrawlingWonder =
      this.wonderActive &&
      (this.level.wonderEffect === 'crawling_pipes' || this.level.wonderEffect === 'rhythm_frenzy');
    const speedMult = isCrawlingWonder ? 1.55 : 1;
    const ampMult = isCrawlingWonder ? 1.4 : 0.7;

    for (const mp of this.level.movingPipes) {
      const oldX = mp.x;
      const oldY = mp.y;

      mp.x += mp.vx * speedMult * dt;
      if (mp.x <= mp.minX) {
        mp.x = mp.minX;
        mp.vx = Math.abs(mp.vx);
      } else if (mp.x >= mp.maxX) {
        mp.x = mp.maxX;
        mp.vx = -Math.abs(mp.vx);
      }
      mp.phase += mp.waveFreq * speedMult * dt;
      mp.y = mp.baseY + Math.sin(mp.phase) * mp.waveAmp * ampMult;

      const dx = mp.x - oldX;
      const dy = mp.y - oldY;

      // 站在活水管上的马里奥随其平稳横纵同步
      if (
        this.player.onGround &&
        this.player.x + this.player.w > oldX + 2 &&
        this.player.x < oldX + mp.w - 2 &&
        Math.abs(this.player.y + this.player.h - oldY) <= 6
      ) {
        this.player.x += dx;
        this.player.y += dy;
      }

      // 惊奇时刻偶尔飘出节拍音符粒子
      if (isCrawlingWonder && this.tick % 48 === mp.id % 48) {
        this.particles.push({
          x: mp.x + mp.w * 0.5,
          y: mp.y - 6,
          vx: (mp.vx > 0 ? 1 : -1) * 18,
          vy: -42,
          size: 8,
          color: '#fde047',
          life: 0.9,
          maxLife: 0.9,
          gravity: -15,
          kind: 'note',
        });
      }
    }
  }

  private updateBumpingTiles(dt: number): void {
    for (let i = this.bumpingTiles.length - 1; i >= 0; i--) {
      this.bumpingTiles[i].timer += dt;
      if (this.bumpingTiles[i].timer >= this.bumpingTiles[i].duration) {
        this.bumpingTiles.splice(i, 1);
      }
    }
  }

  private updateItems(dt: number): void {
    const p = this.player;
    for (let i = this.items.length - 1; i >= 0; i--) {
      const item = this.items[i];
      if (item.kind === 'popup_coin') {
        item.life -= dt;
        item.vy += 1200 * dt;
        item.y += item.vy * dt;
        if (item.life <= 0) this.items.splice(i, 1);
        continue;
      }

      if (item.spawning) {
        item.y -= 72 * dt;
        if (item.y <= item.spawnTargetY) {
          item.y = item.spawnTargetY;
          item.spawning = false;
        }
        continue;
      }

      if (item.kind !== 'flower') {
        item.x += item.vx * dt;
        const wallCol = item.vx > 0 ? Math.floor((item.x + item.w) / TILE) : Math.floor(item.x / TILE);
        const rMid = Math.floor((item.y + item.h * 0.5) / TILE);
        if (this.isTileSolidNow(this.getTile(wallCol, rMid))) {
          item.x = item.vx > 0 ? wallCol * TILE - item.w : (wallCol + 1) * TILE;
          item.vx = -item.vx;
        }
        item.vy = Math.min(MAX_FALL_SPEED, item.vy + GRAVITY_FALL * dt);
        item.y += item.vy * dt;
        const botRow = Math.floor((item.y + item.h) / TILE);
        const c1 = Math.floor((item.x + 2) / TILE);
        const c2 = Math.floor((item.x + item.w - 2) / TILE);
        for (let c = c1; c <= c2; c++) {
          const t = this.getTile(c, botRow);
          if (this.isTileSolidNow(t) || t === WonderTileType.CLOUD_PLATFORM) {
            item.y = botRow * TILE - item.h;
            item.vy = 0;
            break;
          }
        }
      }

      if (item.y > VIEW_H + 40) {
        this.items.splice(i, 1);
        continue;
      }

      if (aabbOverlap(p.x, p.y, p.w, p.h, item.x, item.y, item.w, item.h)) {
        if (item.kind === 'elephant_fruit') {
          this.applyPlayerPower('elephant');
          this.audio.playElephantTransform();
          this.addScore(1000, item.x, item.y - 12, '#60a5fa');
          this.spawnBurst(p.x + p.w * 0.5, p.y + p.h * 0.5, ['#93c5fd', '#ffffff', '#fde047'], 12, 'confetti');
        } else if (item.kind === 'mushroom') {
          if (p.power === 'small') this.applyPlayerPower('super');
          this.audio.playPowerup();
          this.addScore(1000, item.x, item.y - 12, '#f87171');
        } else if (item.kind === 'flower') {
          this.applyPlayerPower('fire');
          this.audio.playPowerup();
          this.addScore(1000, item.x, item.y - 12, '#fb923c');
        } else if (item.kind === 'oneup') {
          this.lives += 1;
          this.audio.playOneUp();
          this.floatingTexts.push({ x: item.x, y: item.y - 12, text: '1UP', color: '#4ade80', life: 0.9 });
        }
        this.items.splice(i, 1);
      }
    }
  }

  private updateFireballs(dt: number): void {
    for (let i = this.fireballs.length - 1; i >= 0; i--) {
      const fb = this.fireballs[i];
      fb.animTimer += dt;
      fb.x += fb.vx * dt;
      const wallCol = fb.vx > 0 ? Math.floor((fb.x + 14) / TILE) : Math.floor(fb.x / TILE);
      const rMid = Math.floor((fb.y + 7) / TILE);
      if (this.isTileSolidNow(this.getTile(wallCol, rMid))) {
        this.spawnBurst(fb.x + 7, fb.y + 7, ['#fb923c', '#fde047'], 5);
        this.fireballs.splice(i, 1);
        continue;
      }

      fb.vy = Math.min(MAX_FALL_SPEED, fb.vy + FIREBALL_GRAVITY * dt);
      fb.y += fb.vy * dt;
      const botRow = Math.floor((fb.y + 14) / TILE);
      const col = Math.floor((fb.x + 7) / TILE);
      if (fb.vy > 0 && this.isTileSolidNow(this.getTile(col, botRow))) {
        fb.y = botRow * TILE - 14;
        fb.vy = FIREBALL_BOUNCE_VEL;
      }

      if (fb.y > VIEW_H + 30 || fb.x < this.cameraX - 40 || fb.x > this.cameraX + VIEW_W + 60) {
        this.fireballs.splice(i, 1);
        continue;
      }

      let hit = false;
      for (const e of this.enemies) {
        if (!e.alive || e.squishTimer > 0) continue;
        if (e.kind === 'piranha' && (e.piranhaOffset ?? 46) >= 32) continue;
        if (aabbOverlap(fb.x, fb.y, 14, 14, e.x, e.y, e.w, e.h)) {
          e.alive = false;
          this.addScore(300, e.x + 12, e.y - 10, '#fb923c');
          this.spawnBurst(e.x + e.w * 0.5, e.y + e.h * 0.5, ['#fb923c', '#fde047'], 6);
          this.audio.playKick();
          hit = true;
          break;
        }
      }
      if (hit) this.fireballs.splice(i, 1);
    }
  }

  private updateEnemies(dt: number): void {
    for (const [eid, timer] of this.shellKickGraceMap.entries()) {
      if (timer - dt <= 0) this.shellKickGraceMap.delete(eid);
      else this.shellKickGraceMap.set(eid, timer - dt);
    }

    const p = this.player;
    const gravScale = this.getCurrentGravityScale();

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e.alive) {
        this.enemies.splice(i, 1);
        continue;
      }

      if (e.squishTimer > 0) {
        e.squishTimer -= dt;
        if (e.squishTimer <= 0) this.enemies.splice(i, 1);
        continue;
      }

      if (e.kind === 'piranha') {
        this.updatePiranha(e, dt);
        if (
          (e.piranhaOffset ?? 46) < 28 &&
          p.invincibleTimer <= 0 &&
          aabbOverlap(p.x + 3, p.y + 4, p.w - 6, p.h - 6, e.x + 4, e.y + 4, e.w - 8, e.h - 8)
        ) {
          this.damageMario();
          return;
        }
        continue;
      }

      if (!e.active) {
        if (e.x <= this.cameraX + VIEW_W + 72) {
          e.active = true;
          if (e.kind === 'bulrush') {
            e.vx = e.charging ? BULRUSH_CHARGE_SPEED : -BULRUSH_PATROL_SPEED;
          } else if (e.kind === 'hoppycat') {
            e.vx = 0;
          } else {
            e.vx = e.kind === 'koopa' ? -KOOPA_SPEED : -GOOMBA_SPEED;
          }
        } else {
          continue;
        }
      }

      e.animTimer += dt;

      if (e.kind === 'bulrush') {
        const rushNow =
          e.charging &&
          ((this.wonderActive &&
            (this.level.wonderEffect === 'bulrush_stampede' ||
              this.level.wonderEffect === 'rhythm_frenzy')) ||
            e.charging);
        if (rushNow && Math.abs(e.vx) < BULRUSH_CHARGE_SPEED * 0.9) {
          e.vx = (e.facing || 1) * BULRUSH_CHARGE_SPEED;
        }
        e.x += e.vx * dt;
        if (e.vx !== 0) e.facing = e.vx > 0 ? 1 : -1;

        const frontCol = e.vx > 0 ? Math.floor((e.x + e.w) / TILE) : Math.floor(e.x / TILE);
        const rTop = Math.floor((e.y + 4) / TILE);
        const rBot = Math.floor((e.y + e.h - 4) / TILE);
        for (let r = rTop; r <= rBot; r++) {
          const tile = this.getTile(frontCol, r);
          if (tile === WonderTileType.BRICK && rushNow) {
            // 狂奔牦牛撞碎一切普通砖墙！
            this.setTile(frontCol, r, WonderTileType.EMPTY);
            this.audio.playBreakBrick();
            this.spawnBurst(frontCol * TILE + 18, r * TILE + 18, ['#c2410c', '#fed7aa'], 6);
          } else if (this.isTileSolidNow(tile)) {
            e.x = e.vx > 0 ? frontCol * TILE - e.w : (frontCol + 1) * TILE;
            e.vx = -e.vx;
            break;
          }
        }
        if (!rushNow) {
          if (e.patrolMinX !== undefined && e.x < e.patrolMinX) {
            e.x = e.patrolMinX;
            e.vx = BULRUSH_PATROL_SPEED;
          } else if (e.patrolMaxX !== undefined && e.x > e.patrolMaxX) {
            e.x = e.patrolMaxX;
            e.vx = -BULRUSH_PATROL_SPEED;
          }
        }
      } else {
        e.x += e.vx * dt;
        if (e.vx !== 0) e.facing = e.vx > 0 ? 1 : -1;
        const checkCol = e.vx > 0 ? Math.floor((e.x + e.w) / TILE) : Math.floor(e.x / TILE);
        const rTop = Math.floor((e.y + 4) / TILE);
        const rBot = Math.floor((e.y + e.h - 4) / TILE);
        for (let r = rTop; r <= rBot; r++) {
          if (this.isTileSolidNow(this.getTile(checkCol, r))) {
            e.x = e.vx > 0 ? checkCol * TILE - e.w : (checkCol + 1) * TILE;
            e.vx = -e.vx;
            break;
          }
        }
      }

      // 竖直重力
      e.vy = Math.min(MAX_FALL_SPEED, e.vy + GRAVITY_FALL * gravScale * dt);
      e.y += e.vy * dt;
      const botRow = Math.floor((e.y + e.h) / TILE);
      if (e.vy >= 0) {
        const c1 = Math.floor((e.x + 2) / TILE);
        const c2 = Math.floor((e.x + e.w - 2) / TILE);
        for (let c = c1; c <= c2; c++) {
          const t = this.getTile(c, botRow);
          if (this.isTileSolidNow(t) || t === WonderTileType.CLOUD_PLATFORM) {
            e.y = botRow * TILE - e.h;
            e.vy = 0;
            break;
          }
        }
      }

      if (e.y > VIEW_H + 50 || e.x < this.cameraX - 160 || e.x > this.level.cols * TILE) {
        this.enemies.splice(i, 1);
        continue;
      }

      // 滑行龟壳撞飞其它敌人
      if (e.kind === 'koopa' && e.shellState === 'sliding') {
        for (const other of this.enemies) {
          if (other === e || !other.alive || other.squishTimer > 0 || other.kind === 'piranha') continue;
          if (aabbOverlap(e.x, e.y, e.w, e.h, other.x, other.y, other.w, other.h)) {
            other.alive = false;
            this.addScore(500, other.x + 12, other.y);
            this.spawnBurst(other.x + 12, other.y + 12, ['#4ade80', '#fde047'], 6);
            this.audio.playKick();
          }
        }
      }

      if (!aabbOverlap(p.x + 2, p.y + 2, p.w - 4, p.h - 2, e.x + 2, e.y + 2, e.w - 4, e.h - 2)) {
        continue;
      }
      if (this.shellKickGraceMap.has(e.id)) continue;

      const prevBottom = p.y + p.h - p.vy * dt;
      const isStomp = p.vy > 0 && prevBottom <= e.y + e.h * 0.72;

      if (e.kind === 'koopa' && e.shellState === 'idle') {
        const kickRight = p.x + p.w * 0.5 < e.x + e.w * 0.5;
        e.vx = kickRight ? SHELL_SPEED : -SHELL_SPEED;
        e.shellState = 'sliding';
        this.shellKickGraceMap.set(e.id, 0.14);
        this.addScore(400, e.x + 12, e.y);
        this.audio.playKick();
        continue;
      }

      if (isStomp) {
        const pts = STOMP_SCORES[Math.min(p.stompCombo, STOMP_SCORES.length - 1)];
        p.stompCombo += 1;
        p.vy = e.kind === 'bulrush' ? -520 : -410;
        p.onGround = false;
        p.squashX = 0.82;
        p.squashY = 1.2;

        if (e.kind === 'goomba' || e.kind === 'hoppycat') {
          e.squishTimer = 0.35;
          e.vx = 0;
          this.addScore(pts, e.x + 12, e.y - 8);
          this.audio.playStomp();
        } else if (e.kind === 'bulrush') {
          // 狂奔牦牛被踩时给马里奥超大反弹，顺带短暂眩晕（第二次踩直接飞走）
          e.stompBounceCount = (e.stompBounceCount ?? 0) + 1;
          this.addScore(pts, e.x + 16, e.y - 10);
          this.audio.playStomp();
          if (e.stompBounceCount >= 2) {
            e.alive = false;
            this.spawnBurst(e.x + 22, e.y + 18, ['#fb923c', '#fde047'], 8);
          } else {
            this.shellKickGraceMap.set(e.id, 0.22);
          }
        } else if (e.kind === 'koopa') {
          if (e.shellState === undefined) {
            e.shellState = 'idle';
            e.y += e.h - 28;
            e.h = 28;
            e.vx = 0;
            this.addScore(pts, e.x + 12, e.y - 8);
            this.audio.playStomp();
          } else if (e.shellState === 'sliding') {
            e.shellState = 'idle';
            e.vx = 0;
            this.audio.playStomp();
          }
        }
        continue;
      }

      if (p.invincibleTimer <= 0) {
        this.damageMario();
        return;
      }
    }
  }

  private updatePiranha(e: WonderEnemy, dt: number): void {
    e.animTimer += dt;
    const base = e.piranhaBaseY ?? e.y;
    let offset = e.piranhaOffset ?? 46;
    let phase = e.piranhaPhase ?? 'hidden';
    let timer = (e.piranhaTimer ?? 1.0) - dt;
    const nearPipe = Math.abs(this.player.x + this.player.w * 0.5 - (e.x + 16)) < 42;

    if (phase === 'hidden') {
      if (timer <= 0 && !nearPipe) phase = 'rising';
    } else if (phase === 'rising') {
      offset -= 56 * dt;
      if (offset <= 0) {
        offset = 0;
        phase = 'open';
        timer = 1.35;
      }
    } else if (phase === 'open') {
      if (timer <= 0) phase = 'lowering';
    } else if (phase === 'lowering') {
      offset += 56 * dt;
      if (offset >= 46) {
        offset = 46;
        phase = 'hidden';
        timer = 1.25;
      }
    }

    e.piranhaOffset = offset;
    e.piranhaPhase = phase;
    e.piranhaTimer = timer;
    e.y = base - (44 - offset);
  }

  private updateFireBars(dt: number): void {
    const p = this.player;
    const speedMult = this.getFireBarSpeedMult();
    for (const fb of this.fireBars) {
      stepFireBarState(fb, dt, speedMult, this.beatPhase);
      if (p.invincibleTimer > 0) continue;
      const reach = (fb.balls - 1) * fb.spacing + 24;
      if (fb.pivotX < this.cameraX - reach - 80 || fb.pivotX > this.cameraX + VIEW_W + reach + 80) {
        continue;
      }
      for (let arm = 0; arm < fb.arms; arm++) {
        const armAngle = fb.angle + (arm * Math.PI * 2) / fb.arms;
        const cosA = Math.cos(armAngle);
        const sinA = Math.sin(armAngle);
        // k = 0 嵌于旋转石墩底座中心，仅外臂火球（k >= 1）参与伤害碰撞判定
        for (let k = 1; k < fb.balls; k++) {
          const bx = fb.pivotX + cosA * k * fb.spacing;
          const by = fb.pivotY + sinA * k * fb.spacing;
          if (
            aabbOverlap(
              p.x + 4,
              p.y + 4,
              p.w - 8,
              p.h - 8,
              bx - FIREBAR_BALL_HITBOX_HALF,
              by - FIREBAR_BALL_HITBOX_HALF,
              FIREBAR_BALL_HITBOX_HALF * 2,
              FIREBAR_BALL_HITBOX_HALF * 2
            )
          ) {
            this.spawnBurst(bx, by, ['#fef08a', '#fb923c', '#ef4444'], 10, 'spark', 180);
            this.damageMario();
            return;
          }
        }
      }
    }
  }

  private damageMario(): void {
    const p = this.player;
    if (p.power === 'elephant' || p.power === 'fire') {
      this.applyPlayerPower('super');
      p.invincibleTimer = INVINCIBLE_DURATION;
      this.audio.playShrink();
    } else if (p.power === 'super') {
      this.applyPlayerPower('small');
      p.invincibleTimer = INVINCIBLE_DURATION;
      this.audio.playShrink();
    } else {
      this.triggerMarioDeath();
    }
  }

  private triggerMarioDeath(): void {
    if (this.phase === 'DYING') return;
    this.phase = 'DYING';
    this.phaseTimer = 2.3;
    this.player.vx = 0;
    this.player.vy = -480;
    this.applyPlayerPower('small');
    this.wonderActive = false;
    this.audio.playDie();
  }

  private enterFlagpoleSequence(): void {
    this.phase = 'FLAGPOLE';
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.gliding = false;
    this.player.x = this.level.flagCol * TILE - 10;
    this.player.facing = 1;

    const poleTopY = this.level.flagTopRow * TILE;
    const poleBotY = (this.level.flagBaseRow + 1) * TILE;
    const ratio = Math.max(
      0,
      Math.min(1, (poleBotY - (this.player.y + this.player.h)) / Math.max(1, poleBotY - poleTopY))
    );
    const tier = Math.min(FLAG_SCORES.length - 1, Math.floor(ratio * FLAG_SCORES.length));
    this.addScore(FLAG_SCORES[tier], this.player.x + 24, this.player.y, '#fde047');
    this.spawnBurst(this.player.x + 20, this.player.y, ['#fde047', '#4ade80', '#38bdf8'], 16, 'confetti');
    this.audio.playFlagpole();
  }

  private updateParticlesAndTexts(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      pt.vy += pt.gravity * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      ft.y -= 42 * dt;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }
  }

  private updateCamera(): void {
    const target = this.player.x - VIEW_W * 0.36;
    const maxCam = Math.max(0, this.level.cols * TILE - VIEW_W);
    if (target > this.cameraX) {
      this.cameraX = Math.min(maxCam, target);
    }
  }

  getSnapshot(): WonderSnapshot {
    const interval = this.getCurrentBeatInterval();
    return {
      phase: this.phase,
      levelIndex: this.levelIndex,
      worldLabel: this.level.id,
      levelTitle: this.level.title,
      theme: this.level.theme,
      badge: this.badge,
      score: this.score,
      coins: this.coins,
      lives: this.lives,
      time: this.time,
      cameraX: this.cameraX,
      tick: this.tick,
      flagY: this.flagY,
      castleFlagOffset: this.castleFlagOffset,
      marioVisible: this.marioVisible,
      wonderActive: this.wonderActive,
      wonderEffect: this.level.wonderEffect,
      wonderTimer: this.wonderTimer,
      wonderTransition: this.wonderTransition,
      wonderShockwave: this.wonderShockwave,
      wonderSeedCollected: this.level.wonderSeed.collected,
      beatPhase: this.beatPhase,
      beatProgress: Math.max(0, Math.min(1, this.beatTimer / Math.max(0.01, interval))),
      beatTimeLeft: Math.max(0, interval - this.beatTimer),
      checkpointActivated: this.checkpointActivated,
      purpleCoinsCollected: [
        Boolean(this.level.purpleCoins[0]?.collected),
        Boolean(this.level.purpleCoins[1]?.collected),
        Boolean(this.level.purpleCoins[2]?.collected),
      ],
      player: { ...this.player },
      level: this.level,
      enemies: this.enemies.map((e) => ({ ...e })),
      items: this.items.map((it) => ({ ...it })),
      fireballs: this.fireballs.map((f) => ({ ...f })),
      movingPipes: this.level.movingPipes.map((mp) => ({ ...mp })),
      fireBars: this.fireBars.map((fb) => ({ ...fb })),
      worldCoins: this.level.worldCoins.map((c) => ({ ...c })),
      purpleCoins: this.level.purpleCoins.map((pc) => ({ ...pc })),
      talkingFlowers: this.level.talkingFlowers.map((tf) => ({ ...tf })),
      bumpingTiles: this.bumpingTiles.map((bt) => ({ ...bt })),
      particles: this.particles.map((pt) => ({ ...pt })),
      floatingTexts: this.floatingTexts.map((ft) => ({ ...ft })),
    };
  }
}
