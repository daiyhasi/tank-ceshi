import { MarioAudio } from './audio';
import {
  AIR_ACCEL,
  BOWSER_FIRE_SPEED,
  BOWSER_SPEED,
  COYOTE_TIME,
  FIREBALL_BOUNCE_VEL,
  FIREBALL_SPEED,
  FIXED_DT,
  FLAG_SCORES,
  FRICTION_DECEL,
  GOOMBA_SPEED,
  GRAVITY_FALL,
  GRAVITY_HOLD,
  GROUND_ACCEL,
  HAMMER_BRO_SPEED,
  INITIAL_LIVES,
  INITIAL_TIME,
  INVINCIBLE_DURATION,
  JUMP_BUFFER_TIME,
  JUMP_VEL,
  KOOPA_SPEED,
  LEVEL_COUNT,
  MARIO_BIG_HEIGHT,
  MARIO_CROUCH_HEIGHT,
  MARIO_SMALL_HEIGHT,
  MARIO_WIDTH,
  MAX_FALL_SPEED,
  MAX_FIREBALLS,
  MUSHROOM_SPEED,
  RUN_ACCEL,
  RUN_JUMP_VEL,
  RUN_MAX_SPEED,
  SCREEN_H,
  SCREEN_W,
  SHELL_SPEED,
  SKID_DECEL,
  STAGE_INTRO_DURATION,
  STOMP_SCORES,
  TILE,
  WALK_MAX_SPEED,
} from './constants';
import { createLevel, tileKey } from './levels';
import {
  BumpingTile,
  EnemyEntity,
  EnemyProjectile,
  FireballEntity,
  FirebarEntity,
  FloatingScore,
  GamePhase,
  GameSnapshot,
  InputState,
  ItemEntity,
  LevelData,
  MarioPlayer,
  ParticleEntity,
  PowerState,
  TileType,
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

export function isSolidTile(t: TileType): boolean {
  return (
    t === TileType.GROUND ||
    t === TileType.BRICK ||
    t === TileType.QUESTION ||
    t === TileType.USED ||
    t === TileType.HARD ||
    t === TileType.PIPE_TL ||
    t === TileType.PIPE_TR ||
    t === TileType.PIPE_BL ||
    t === TileType.PIPE_BR ||
    t === TileType.BRIDGE
  );
}

/**
 * FC 超级马里奥兄弟 60 FPS 物理引擎与完整关卡状态机
 */
export class MarioEngine {
  private audio: MarioAudio;
  private phase: GamePhase = 'TITLE';
  private levelIndex = 0;
  private level: LevelData;

  private score = 0;
  private coins = 0;
  private lives = INITIAL_LIVES;
  private time = INITIAL_TIME;
  private timeAccum = 0;
  private cameraX = 0;
  private tick = 0;

  private phaseTimer = 0;
  private flagY = 0;
  private castleFlagOffset = 0;
  private marioVisible = true;
  private levelClearStage: 'walk' | 'score_drain' | 'done' = 'walk';
  private shellKickGraceMap = new Map<number, number>();
  private bridgeCollapseCol = 0;
  private bridgeCollapseTimer = 0;
  private castleClearMessage: string | undefined = undefined;

  private player: MarioPlayer;
  private enemies: EnemyEntity[] = [];
  private firebars: FirebarEntity[] = [];
  private enemyProjectiles: EnemyProjectile[] = [];
  private items: ItemEntity[] = [];
  private fireballs: FireballEntity[] = [];
  private bumpingTiles: BumpingTile[] = [];
  private particles: ParticleEntity[] = [];
  private floatingScores: FloatingScore[] = [];

  private nextEntityId = 1000;

  constructor(audio: MarioAudio = new MarioAudio()) {
    this.audio = audio;
    this.level = createLevel(0);
    this.player = this.createInitialPlayer(this.level, 'small');
    this.loadLevelData(0, 'small', true);
    this.phase = 'TITLE';
  }

  private createInitialPlayer(level: LevelData, power: PowerState): MarioPlayer {
    const h = power === 'small' ? MARIO_SMALL_HEIGHT : MARIO_BIG_HEIGHT;
    return {
      x: level.startX,
      y: level.startY - (h - MARIO_SMALL_HEIGHT),
      vx: 0,
      vy: 0,
      w: MARIO_WIDTH,
      h,
      facing: 1,
      power,
      onGround: false,
      crouching: false,
      skidding: false,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      invincibleTimer: 0,
      transformTimer: 0,
      animTimer: 0,
      stompCombo: 0,
      fireCooldown: 0,
    };
  }

  private loadLevelData(index: number, keepPower: PowerState, resetStats: boolean): void {
    this.levelIndex = Math.max(0, Math.min(LEVEL_COUNT - 1, index));
    this.level = createLevel(this.levelIndex);
    this.enemies = this.level.enemies.map((e) => ({ ...e }));
    this.firebars = this.level.firebars.map((fb) => ({ ...fb }));
    this.enemyProjectiles = [];
    this.items = [];
    this.fireballs = [];
    this.bumpingTiles = [];
    this.particles = [];
    this.floatingScores = [];
    this.shellKickGraceMap.clear();
    this.castleClearMessage = undefined;

    if (resetStats) {
      this.score = 0;
      this.coins = 0;
      this.lives = INITIAL_LIVES;
    }

    this.time = this.level.initialTime ?? INITIAL_TIME;
    this.timeAccum = 0;
    this.cameraX = 0;
    this.marioVisible = true;
    this.flagY = (this.level.flagTopRow + 0.5) * TILE;
    this.castleFlagOffset = 0;
    this.levelClearStage = 'walk';
    this.player = this.createInitialPlayer(this.level, keepPower);
    this.audio.resetMusic(this.level.theme);
  }

  /** 从标题画面正式开玩（重置生命与分数） */
  startNewGame(levelIndex = 0): void {
    this.audio.unlock();
    this.loadLevelData(levelIndex, 'small', true);
    this.phase = 'STAGE_INTRO';
    this.phaseTimer = STAGE_INTRO_DURATION;
  }

  /** 切换关卡（供顶部选关按钮或测试使用） */
  selectLevel(levelIndex: number, skipIntro = false): void {
    this.audio.unlock();
    const keepPower = this.phase === 'TITLE' ? 'small' : this.player.power;
    this.loadLevelData(levelIndex, keepPower, this.phase === 'GAME_OVER' || this.phase === 'VICTORY');
    if (skipIntro) {
      this.phase = 'PLAYING';
      this.phaseTimer = 0;
    } else {
      this.phase = 'STAGE_INTRO';
      this.phaseTimer = STAGE_INTRO_DURATION;
    }
  }

  /** 重开当前关卡 */
  restartCurrentLevel(): void {
    this.audio.unlock();
    this.loadLevelData(this.levelIndex, 'small', this.lives <= 0);
    this.phase = 'STAGE_INTRO';
    this.phaseTimer = STAGE_INTRO_DURATION;
  }

  togglePause(): void {
    if (this.phase === 'PLAYING') {
      this.phase = 'PAUSED';
      this.audio.playPause();
    } else if (this.phase === 'PAUSED') {
      this.phase = 'PLAYING';
      this.audio.playPause();
    }
  }

  getPhase(): GamePhase {
    return this.phase;
  }

  /** 推进一帧固定物理步长 */
  step(dt: number = FIXED_DT, input: InputState): void {
    this.tick += 1;

    if (this.phase === 'TITLE' || this.phase === 'PAUSED') {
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
      this.updateParticlesAndFloats(dt);
      return;
    }

    if (this.phase === 'DYING') {
      this.phaseTimer -= dt;
      if (this.phaseTimer < 2.25) {
        this.player.vy = Math.min(MAX_FALL_SPEED, this.player.vy + GRAVITY_FALL * 0.72 * dt);
        this.player.y += this.player.vy * dt;
      }
      if (this.phaseTimer <= 0) {
        this.lives -= 1;
        if (this.lives <= 0) {
          this.phase = 'GAME_OVER';
          this.audio.playGameOver();
        } else {
          this.loadLevelData(this.levelIndex, 'small', false);
          this.phase = 'STAGE_INTRO';
          this.phaseTimer = STAGE_INTRO_DURATION;
        }
      }
      return;
    }

    if (this.phase === 'FLAGPOLE') {
      const targetBottom = this.level.flagBaseRow * TILE - this.player.h;
      const flagBottom = this.level.flagBaseRow * TILE - 12;
      let doneSliding = true;

      if (this.player.y < targetBottom) {
        this.player.y = Math.min(targetBottom, this.player.y + 115 * dt);
        doneSliding = false;
      } else if (this.player.y > targetBottom) {
        this.player.y = targetBottom;
      }
      if (this.flagY < flagBottom) {
        this.flagY = Math.min(flagBottom, this.flagY + 125 * dt);
        doneSliding = false;
      }

      this.updateParticlesAndFloats(dt);
      if (doneSliding) {
        this.phase = 'LEVEL_CLEAR';
        this.levelClearStage = 'walk';
        this.phaseTimer = 0.5;
        this.player.facing = 1;
        this.audio.playStageClear();
      }
      return;
    }

    if (this.phase === 'BRIDGE_COLLAPSE') {
      this.phaseTimer -= dt;
      this.bridgeCollapseTimer -= dt;
      const bridgeStart = this.level.bridgeCols?.[0] ?? 130;
      const bridgeRow = this.level.bridgeRow ?? 10;

      if (this.bridgeCollapseTimer <= 0 && this.bridgeCollapseCol >= bridgeStart) {
        this.bridgeCollapseTimer = 0.06;
        if (this.getTile(this.bridgeCollapseCol, bridgeRow) === TileType.BRIDGE) {
          this.setTile(this.bridgeCollapseCol, bridgeRow, TileType.EMPTY);
          this.spawnDebris(
            this.bridgeCollapseCol * TILE + 8,
            bridgeRow * TILE + 8,
            '#94a3b8',
            4
          );
          this.audio.playBump();
        }
        this.bridgeCollapseCol -= 1;
      }

      // 桥拆完后让库巴受重力坠入熔岩
      let bowserStillFalling = false;
      for (const e of this.enemies) {
        if (!e.alive || e.kind !== 'bowser') continue;
        const c1 = Math.floor((e.x + 2) / TILE);
        const c2 = Math.floor((e.x + e.w - 2) / TILE);
        const belowRow = Math.floor((e.y + e.h + 1) / TILE);
        const supported =
          isSolidTile(this.getTile(c1, belowRow)) || isSolidTile(this.getTile(c2, belowRow));
        if (!supported) {
          e.vy = Math.min(MAX_FALL_SPEED, e.vy + GRAVITY_FALL * dt);
          e.y += e.vy * dt;
          if (e.y > SCREEN_H + 24) {
            e.alive = false;
            this.addScore(5000, e.x + 12, 160);
          } else {
            bowserStillFalling = true;
          }
        }
      }

      this.updateParticlesAndFloats(dt);
      if (this.bridgeCollapseCol < bridgeStart && (!bowserStillFalling || this.phaseTimer <= 0)) {
        this.phase = 'LEVEL_CLEAR';
        this.levelClearStage = 'walk';
        this.phaseTimer = 0.5;
        this.player.facing = 1;
        this.castleClearMessage =
          'THANK YOU MARIO!\nBUT OUR PRINCESS IS IN ANOTHER CASTLE!';
        this.audio.playStageClear();
      }
      return;
    }

    if (this.phase === 'LEVEL_CLEAR') {
      this.updateParticlesAndFloats(dt);
      if (this.levelClearStage === 'walk') {
        this.player.vx = WALK_MAX_SPEED * 0.8;
        this.player.animTimer += dt;
        this.movePlayerHorizontal(dt);
        this.applySimpleGravity(dt);
        if (this.player.x + this.player.w / 2 >= this.level.castleDoorX) {
          if (this.level.goalType !== 'axe') {
            this.marioVisible = false;
          } else {
            this.player.vx = 0;
          }
          this.levelClearStage = 'score_drain';
          this.phaseTimer = 0.8;
        }
      } else if (this.levelClearStage === 'score_drain') {
        this.castleFlagOffset = Math.min(16, this.castleFlagOffset + 32 * dt);
        if (this.time > 0) {
          const drain = Math.min(this.time, Math.max(1, Math.ceil(dt * 120)));
          this.time -= drain;
          this.score += drain * 50;
          if (this.tick % 4 === 0) {
            this.audio.playCoin();
          }
        } else {
          this.phaseTimer -= dt;
          if (this.phaseTimer <= 0) {
            this.levelClearStage = 'done';
          }
        }
      } else {
        if (this.levelIndex + 1 < LEVEL_COUNT) {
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
    this.audio.stepMusic(dt, this.level.theme, true, this.time <= 100);

    // 倒计时流逝（约每 0.4 秒减 1）
    this.timeAccum += dt;
    if (this.timeAccum >= 0.4) {
      this.timeAccum -= 0.4;
      if (this.time > 0) {
        this.time -= 1;
      }
      if (this.time <= 0) {
        this.triggerMarioDeath();
        return;
      }
    }

    this.updateBumpingTiles(dt);
    this.updateMovingPlatforms(dt);
    this.updatePlayer(dt, input);
    if (this.phase !== 'PLAYING') return;

    this.updateItems(dt);
    this.updateFireballs(dt);
    this.updateEnemies(dt);
    if (this.phase !== 'PLAYING') return;

    this.updateFirebars(dt);
    if (this.phase !== 'PLAYING') return;

    this.updateEnemyProjectiles(dt);
    if (this.phase !== 'PLAYING') return;

    this.updateParticlesAndFloats(dt);
    this.updateCamera();

    // 掉出屏幕底部或触及熔岩立即死亡
    if (this.player.y > SCREEN_H + 16 || this.touchesTileType(TileType.LAVA)) {
      this.triggerMarioDeath();
      return;
    }

    // 触碰终点金斧头（城堡关）或终点旗杆（地上/地下关）
    if (this.level.goalType === 'axe' && this.level.axeCol !== undefined && this.level.axeRow !== undefined) {
      const axeX = this.level.axeCol * TILE;
      const axeY = this.level.axeRow * TILE;
      if (
        this.getTile(this.level.axeCol, this.level.axeRow) === TileType.AXE &&
        aabbOverlap(this.player.x, this.player.y, this.player.w, this.player.h, axeX + 2, axeY + 2, TILE - 4, TILE - 4)
      ) {
        this.enterAxeSequence();
      }
    } else {
      const poleCenterX = this.level.flagCol * TILE + 8;
      if (
        this.player.x + this.player.w >= poleCenterX - 3 &&
        this.player.x <= poleCenterX + 4 &&
        this.player.y + this.player.h >= this.level.flagTopRow * TILE &&
        this.player.y <= (this.level.flagBaseRow + 1) * TILE
      ) {
        this.enterFlagpoleSequence();
      }
    }
  }

  private getTile(col: number, row: number): TileType {
    if (col < 0 || col >= this.level.cols || row < 0 || row >= this.level.rows) {
      return TileType.EMPTY;
    }
    return this.level.tiles[row * this.level.cols + col] as TileType;
  }

  private setTile(col: number, row: number, t: TileType): void {
    if (col < 0 || col >= this.level.cols || row < 0 || row >= this.level.rows) return;
    this.level.tiles[row * this.level.cols + col] = t;
  }

  private addScore(points: number, worldX: number, worldY: number, showPopup = true): void {
    this.score += points;
    if (showPopup && points > 0) {
      this.floatingScores.push({
        x: worldX,
        y: worldY,
        text: String(points),
        life: 0.75,
      });
    }
  }

  private updatePlayer(dt: number, input: InputState): void {
    const p = this.player;
    if (p.invincibleTimer > 0) p.invincibleTimer = Math.max(0, p.invincibleTimer - dt);
    if (p.transformTimer > 0) p.transformTimer = Math.max(0, p.transformTimer - dt);
    if (p.fireCooldown > 0) p.fireCooldown = Math.max(0, p.fireCooldown - dt);

    // 变身闪烁瞬间短暂停顿手感
    const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);

    // 蹲下逻辑（仅大/火焰马里奥）
    if (p.power !== 'small') {
      if (input.down && p.onGround) {
        if (!p.crouching) {
          p.y += p.h - MARIO_CROUCH_HEIGHT;
          p.h = MARIO_CROUCH_HEIGHT;
          p.crouching = true;
        }
      } else if (p.crouching) {
        // 检查站起时头顶是否有空位
        const diff = MARIO_BIG_HEIGHT - MARIO_CROUCH_HEIGHT;
        if (!this.rectCollidesSolid(p.x, p.y - diff, p.w, MARIO_BIG_HEIGHT)) {
          p.y -= diff;
          p.h = MARIO_BIG_HEIGHT;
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
      const opposing = effectiveDir * p.vx < -10;
      if (opposing) {
        if (p.onGround) {
          p.skidding = true;
          p.vx += effectiveDir * SKID_DECEL * dt;
        } else {
          p.vx += effectiveDir * AIR_ACCEL * dt;
        }
      } else if (Math.abs(p.vx) < maxSpeed) {
        const accel = p.onGround ? (input.runHeld ? RUN_ACCEL : GROUND_ACCEL) : AIR_ACCEL;
        p.vx += effectiveDir * accel * dt;
        if (Math.abs(p.vx) > maxSpeed) {
          p.vx = effectiveDir * maxSpeed;
        }
      } else {
        // 已超当前目标上限（如空中松开冲刺键）：仅向 maxSpeed 平滑减速，不再继续累加
        const decel = p.onGround ? FRICTION_DECEL : 120;
        const sign = Math.sign(p.vx);
        const nextMag = Math.max(maxSpeed, Math.abs(p.vx) - decel * dt);
        p.vx = sign * nextMag;
      }
    } else if (p.onGround) {
      if (Math.abs(p.vx) <= FRICTION_DECEL * dt) {
        p.vx = 0;
      } else {
        p.vx -= Math.sign(p.vx) * FRICTION_DECEL * dt;
      }
    }

    // 火焰马里奥发射火球
    if (
      p.power === 'fire' &&
      !p.crouching &&
      input.runPressed &&
      p.fireCooldown <= 0 &&
      this.fireballs.filter((f) => f.alive).length < MAX_FIREBALLS
    ) {
      p.fireCooldown = 0.16;
      this.fireballs.push({
        id: this.nextEntityId++,
        x: p.facing === 1 ? p.x + p.w : p.x - 8,
        y: p.y + 8,
        vx: p.facing * FIREBALL_SPEED,
        vy: 60,
        alive: true,
        animTimer: 0,
      });
      this.audio.playFireball();
    }

    // 跳跃缓冲 & 土狼时间
    if (p.onGround) {
      p.coyoteTimer = COYOTE_TIME;
      p.stompCombo = 0;
    } else {
      p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
    }

    if (input.jumpPressed) {
      p.jumpBufferTimer = JUMP_BUFFER_TIME;
    } else {
      p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);
    }

    if (p.jumpBufferTimer > 0 && p.coyoteTimer > 0) {
      p.vy = Math.abs(p.vx) > WALK_MAX_SPEED + 12 ? RUN_JUMP_VEL : JUMP_VEL;
      p.onGround = false;
      p.coyoteTimer = 0;
      p.jumpBufferTimer = 0;
      this.audio.playJump(p.power !== 'small');
    }

    // 可变重力（上升期长按跳跃键使用低重力）
    const grav = p.vy < 0 && input.jumpHeld ? GRAVITY_HOLD : GRAVITY_FALL;
    p.vy = Math.min(MAX_FALL_SPEED, p.vy + grav * dt);

    // 分轴移动 + 碰撞求解
    this.movePlayerHorizontal(dt);
    this.movePlayerVertical(dt);

    // 防止走出相机左边界
    if (p.x < this.cameraX) {
      p.x = this.cameraX;
      if (p.vx < 0) p.vx = 0;
    }

    if (p.onGround && Math.abs(p.vx) > 6) {
      p.animTimer += dt * (1 + Math.abs(p.vx) / WALK_MAX_SPEED);
    } else if (p.onGround) {
      p.animTimer = 0;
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

    const topRow = Math.floor((p.y + 1) / TILE);
    const botRow = Math.floor((p.y + p.h - 1) / TILE);

    if (p.vx > 0) {
      const rightCol = Math.floor((p.x + p.w) / TILE);
      for (let r = topRow; r <= botRow; r++) {
        if (isSolidTile(this.getTile(rightCol, r))) {
          p.x = rightCol * TILE - p.w;
          p.vx = 0;
          break;
        }
      }
    } else if (p.vx < 0) {
      const leftCol = Math.floor(p.x / TILE);
      for (let r = topRow; r <= botRow; r++) {
        if (isSolidTile(this.getTile(leftCol, r))) {
          p.x = (leftCol + 1) * TILE;
          p.vx = 0;
          break;
        }
      }
    }
  }

  private movePlayerVertical(dt: number): void {
    const p = this.player;
    const prevY = p.y;
    p.y += p.vy * dt;
    p.onGround = false;

    const leftCol = Math.floor((p.x + 1) / TILE);
    const rightCol = Math.floor((p.x + p.w - 1) / TILE);

    if (p.vy >= 0) {
      const botRow = Math.floor((p.y + p.h) / TILE);
      for (let c = leftCol; c <= rightCol; c++) {
        if (isSolidTile(this.getTile(c, botRow))) {
          p.y = botRow * TILE - p.h;
          p.vy = 0;
          p.onGround = true;
          break;
        }
      }

      // 移动升降平台着陆判定
      if (!p.onGround) {
        for (const plat of this.level.movingPlatforms) {
          if (
            p.x + p.w > plat.x + 1 &&
            p.x < plat.x + plat.w - 1 &&
            prevY + p.h <= plat.y + 5 &&
            p.y + p.h >= plat.y
          ) {
            p.y = plat.y - p.h;
            p.vy = 0;
            p.onGround = true;
            break;
          }
        }
      }
    } else {
      // 向上顶砖检测（含隐藏砖块检测 + 擦角 5px 自动纠正）
      const topRow = Math.floor(p.y / TILE);
      const hitCols: number[] = [];
      for (let c = leftCol; c <= rightCol; c++) {
        const t = this.getTile(c, topRow);
        if (isSolidTile(t) || t === TileType.HIDDEN) {
          hitCols.push(c);
        }
      }

      if (hitCols.length > 0) {
        // 如果仅单侧擦碰 <= 5px 且相邻格为空，自动推开过拐角
        if (hitCols.length === 1) {
          const hc = hitCols[0];
          const t = this.getTile(hc, topRow);
          if (t !== TileType.HIDDEN) {
            const tileLeft = hc * TILE;
            const tileRight = (hc + 1) * TILE;
            if (
              p.x + p.w - tileLeft <= 5 &&
              !isSolidTile(this.getTile(hc - 1, topRow))
            ) {
              p.x = tileLeft - p.w;
              return;
            }
            if (
              tileRight - p.x <= 5 &&
              !isSolidTile(this.getTile(hc + 1, topRow))
            ) {
              p.x = tileRight;
              return;
            }
          }
        }

        // 选择离马里奥中心最近的那块砖触发受击
        const centerX = p.x + p.w / 2;
        let primaryCol = hitCols[0];
        let bestDist = Infinity;
        for (const c of hitCols) {
          const d = Math.abs(c * TILE + 8 - centerX);
          if (d < bestDist) {
            bestDist = d;
            primaryCol = c;
          }
        }

        p.y = (topRow + 1) * TILE;
        p.vy = 0;
        this.hitBlock(primaryCol, topRow);
      }
    }
  }

  private applySimpleGravity(dt: number): void {
    const p = this.player;
    p.vy = Math.min(MAX_FALL_SPEED, p.vy + GRAVITY_FALL * dt);
    p.y += p.vy * dt;
    const leftCol = Math.floor((p.x + 1) / TILE);
    const rightCol = Math.floor((p.x + p.w - 1) / TILE);
    const botRow = Math.floor((p.y + p.h) / TILE);
    for (let c = leftCol; c <= rightCol; c++) {
      if (isSolidTile(this.getTile(c, botRow))) {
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
        if (isSolidTile(this.getTile(c, r))) return true;
      }
    }
    return false;
  }

  /** 马里奥从下方顶撞砖块 */
  private hitBlock(col: number, row: number): void {
    const tile = this.getTile(col, row);
    const key = tileKey(col, row);
    const special = this.level.specialBlocks.get(key);

    // 震翻砖块上方正在踩踏的敌人（含 8-3 砖台上的锤子兄弟）
    const tileTopY = row * TILE;
    for (const enemy of this.enemies) {
      if (
        !enemy.alive ||
        enemy.kind === 'piranha' ||
        enemy.kind === 'bowser' ||
        enemy.squishTimer > 0
      ) {
        continue;
      }
      if (
        enemy.x + enemy.w > col * TILE &&
        enemy.x < (col + 1) * TILE &&
        Math.abs(enemy.y + enemy.h - tileTopY) <= 4
      ) {
        enemy.alive = false;
        const pts = enemy.kind === 'hammer_bro' ? 1000 : 100;
        this.addScore(pts, enemy.x, enemy.y - 8);
        this.spawnDebris(enemy.x + 6, enemy.y + 8, '#c84c0c', 4);
      }
    }

    if (special && (tile === TileType.QUESTION || tile === TileType.BRICK || tile === TileType.HIDDEN)) {
      this.bumpingTiles.push({ col, row, timer: 0, duration: 0.18 });
      if (special.content === 'coin' || special.content === 'multi_coin') {
        this.coins += 1;
        if (this.coins >= 100) {
          this.coins -= 100;
          this.lives += 1;
          this.audio.playOneUp();
        } else {
          this.audio.playCoin();
        }
        this.addScore(200, col * TILE + 8, row * TILE - 12);
        this.items.push({
          id: this.nextEntityId++,
          kind: 'popup_coin',
          x: col * TILE + 2,
          y: row * TILE - 14,
          vx: 0,
          vy: -220,
          w: 12,
          h: 14,
          spawning: false,
          spawnTargetY: 0,
          life: 0.42,
        });

        const leftHits = (special.remainingHits ?? 1) - 1;
        if (leftHits <= 0) {
          this.level.specialBlocks.delete(key);
          this.setTile(col, row, TileType.USED);
        } else {
          special.remainingHits = leftHits;
        }
      } else {
        const spawnKind =
          special.content === 'oneup'
            ? 'oneup'
            : this.player.power === 'small'
              ? 'mushroom'
              : 'flower';
        this.level.specialBlocks.delete(key);
        this.setTile(col, row, TileType.USED);
        this.audio.playPowerupAppear();
        this.items.push({
          id: this.nextEntityId++,
          kind: spawnKind,
          x: col * TILE,
          y: row * TILE,
          vx: spawnKind === 'flower' ? 0 : MUSHROOM_SPEED,
          vy: 0,
          w: 16,
          h: 16,
          spawning: true,
          spawnTargetY: (row - 1) * TILE,
          life: 999,
        });
      }
      return;
    }

    if (tile === TileType.BRICK) {
      if (this.player.power === 'small') {
        this.bumpingTiles.push({ col, row, timer: 0, duration: 0.16 });
        this.audio.playBump();
      } else {
        // 大/火马里奥直接顶碎砖块
        this.setTile(col, row, TileType.EMPTY);
        this.audio.playBreakBrick();
        this.addScore(50, col * TILE + 8, row * TILE, false);
        const color = this.level.theme === 'underground' ? '#007880' : '#c84c0c';
        this.spawnDebris(col * TILE + 8, row * TILE + 8, color, 4);
      }
      return;
    }

    if (tile === TileType.USED || tile === TileType.HARD) {
      this.audio.playBump();
    }
  }

  private spawnDebris(cx: number, cy: number, color: string, count: number): void {
    const vels = [
      { vx: -70, vy: -220 },
      { vx: 70, vy: -220 },
      { vx: -50, vy: -140 },
      { vx: 50, vy: -140 },
    ];
    for (let i = 0; i < count; i++) {
      const v = vels[i % vels.length];
      this.particles.push({
        x: cx,
        y: cy,
        vx: v.vx,
        vy: v.vy,
        size: 4,
        color,
        life: 0.75,
        maxLife: 0.75,
        gravity: 780,
      });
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

  private updateMovingPlatforms(dt: number): void {
    for (const plat of this.level.movingPlatforms) {
      const oldY = plat.y;
      plat.y += plat.vy * dt;
      if (plat.y <= plat.minY) {
        plat.y = plat.minY;
        plat.vy = Math.abs(plat.vy);
      } else if (plat.y >= plat.maxY) {
        plat.y = plat.maxY;
        plat.vy = -Math.abs(plat.vy);
      }
      const dy = plat.y - oldY;

      // 站在移动平台上的马里奥随平台同步升降
      if (
        this.player.onGround &&
        this.player.x + this.player.w > plat.x + 1 &&
        this.player.x < plat.x + plat.w - 1 &&
        Math.abs(this.player.y + this.player.h - oldY) <= 3
      ) {
        this.player.y += dy;
      }
    }
  }

  private updateItems(dt: number): void {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const item = this.items[i];
      if (item.kind === 'popup_coin') {
        item.life -= dt;
        item.vy += 880 * dt;
        item.y += item.vy * dt;
        if (item.life <= 0) {
          this.items.splice(i, 1);
        }
        continue;
      }

      if (item.spawning) {
        item.y -= 36 * dt;
        if (item.y <= item.spawnTargetY) {
          item.y = item.spawnTargetY;
          item.spawning = false;
        }
        continue;
      }

      if (item.kind === 'mushroom' || item.kind === 'oneup') {
        item.x += item.vx * dt;
        // 墙体转向
        const checkCol =
          item.vx > 0
            ? Math.floor((item.x + item.w) / TILE)
            : Math.floor(item.x / TILE);
        const rTop = Math.floor((item.y + 2) / TILE);
        const rBot = Math.floor((item.y + item.h - 2) / TILE);
        for (let r = rTop; r <= rBot; r++) {
          if (isSolidTile(this.getTile(checkCol, r))) {
            item.x = item.vx > 0 ? checkCol * TILE - item.w : (checkCol + 1) * TILE;
            item.vx = -item.vx;
            break;
          }
        }

        item.vy = Math.min(MAX_FALL_SPEED, item.vy + GRAVITY_FALL * dt);
        item.y += item.vy * dt;
        const botRow = Math.floor((item.y + item.h) / TILE);
        const c1 = Math.floor((item.x + 2) / TILE);
        const c2 = Math.floor((item.x + item.w - 2) / TILE);
        for (let c = c1; c <= c2; c++) {
          if (isSolidTile(this.getTile(c, botRow))) {
            item.y = botRow * TILE - item.h;
            item.vy = 0;
            break;
          }
        }
      }

      if (item.y > SCREEN_H + 32) {
        this.items.splice(i, 1);
        continue;
      }

      // 与马里奥拾取判定
      const p = this.player;
      if (aabbOverlap(p.x, p.y, p.w, p.h, item.x, item.y, item.w, item.h)) {
        if (item.kind === 'mushroom') {
          if (p.power === 'small') {
            p.y -= MARIO_BIG_HEIGHT - MARIO_SMALL_HEIGHT;
            p.h = MARIO_BIG_HEIGHT;
            p.power = 'big';
            p.transformTimer = 0.4;
          }
          this.addScore(1000, item.x + 8, item.y);
          this.audio.playPowerup();
        } else if (item.kind === 'flower') {
          if (p.power === 'small') {
            p.y -= MARIO_BIG_HEIGHT - MARIO_SMALL_HEIGHT;
            p.h = MARIO_BIG_HEIGHT;
          }
          p.power = 'fire';
          p.transformTimer = 0.4;
          this.addScore(1000, item.x + 8, item.y);
          this.audio.playPowerup();
        } else if (item.kind === 'oneup') {
          this.lives += 1;
          this.floatingScores.push({ x: item.x + 8, y: item.y, text: '1UP', life: 0.9 });
          this.audio.playOneUp();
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

      // 撞墙即爆
      const col = fb.vx > 0 ? Math.floor((fb.x + 8) / TILE) : Math.floor(fb.x / TILE);
      const row = Math.floor((fb.y + 4) / TILE);
      if (isSolidTile(this.getTile(col, row))) {
        this.spawnDebris(fb.x + 4, fb.y + 4, '#ffa000', 3);
        this.fireballs.splice(i, 1);
        continue;
      }

      fb.vy = Math.min(MAX_FALL_SPEED, fb.vy + GRAVITY_FALL * 0.85 * dt);
      fb.y += fb.vy * dt;
      const botRow = Math.floor((fb.y + 8) / TILE);
      const fbCol = Math.floor((fb.x + 4) / TILE);
      if (fb.vy > 0 && isSolidTile(this.getTile(fbCol, botRow))) {
        fb.y = botRow * TILE - 8;
        fb.vy = FIREBALL_BOUNCE_VEL;
      }

      if (
        fb.y > SCREEN_H + 16 ||
        fb.x < this.cameraX - 32 ||
        fb.x > this.cameraX + SCREEN_W + 48
      ) {
        this.fireballs.splice(i, 1);
        continue;
      }

      // 命中敌人
      let hitEnemy = false;
      for (const e of this.enemies) {
        if (!e.alive || e.squishTimer > 0) continue;
        if (e.kind === 'piranha' && (e.piranhaOffset ?? 24) >= 18) continue;
        if (aabbOverlap(fb.x, fb.y, 8, 8, e.x, e.y, e.w, e.h)) {
          if (e.kind === 'bowser') {
            e.hp = (e.hp ?? 5) - 1;
            this.spawnDebris(fb.x + 4, fb.y + 4, '#ffa000', 4);
            this.audio.playKick();
            if (e.hp <= 0) {
              e.alive = false;
              this.addScore(5000, e.x + 12, e.y);
              this.spawnDebris(e.x + 12, e.y + 14, '#e40010', 8);
            }
          } else {
            e.alive = false;
            const pts = e.kind === 'hammer_bro' ? 1000 : 200;
            this.addScore(pts, e.x + 6, e.y);
            this.spawnDebris(e.x + 6, e.y + 8, '#ffa000', 4);
            this.audio.playKick();
          }
          hitEnemy = true;
          break;
        }
      }
      if (hitEnemy) {
        this.fireballs.splice(i, 1);
      }
    }
  }

  private updateEnemies(dt: number): void {
    for (const [eid, timer] of this.shellKickGraceMap.entries()) {
      if (timer - dt <= 0) this.shellKickGraceMap.delete(eid);
      else this.shellKickGraceMap.set(eid, timer - dt);
    }

    const p = this.player;

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e.alive) {
        this.enemies.splice(i, 1);
        continue;
      }

      if (e.squishTimer > 0) {
        e.squishTimer -= dt;
        if (e.squishTimer <= 0) {
          this.enemies.splice(i, 1);
        }
        continue;
      }

      // 食人花单独伸缩逻辑
      if (e.kind === 'piranha') {
        this.updatePiranha(e, dt);
        if (
          (e.piranhaOffset ?? 24) < 16 &&
          p.invincibleTimer <= 0 &&
          aabbOverlap(p.x + 1, p.y + 2, p.w - 2, p.h - 2, e.x + 2, e.y + 2, e.w - 4, e.h - 4)
        ) {
          this.damageMario();
          return;
        }
        continue;
      }

      // 视野激活机制
      if (!e.active) {
        if (e.x <= this.cameraX + SCREEN_W + 40) {
          e.active = true;
          if (e.kind === 'hammer_bro') {
            e.vx = -HAMMER_BRO_SPEED;
          } else if (e.kind === 'bowser') {
            e.vx = -BOWSER_SPEED;
          } else {
            e.vx = e.kind === 'koopa' ? -KOOPA_SPEED : -GOOMBA_SPEED;
          }
        } else {
          continue;
        }
      }

      e.animTimer += dt;

      // 锤子兄弟专属 AI：巡逻范围内往复、双层砖台纵跳切换与抛物线飞锤
      if (e.kind === 'hammer_bro') {
        e.facing = p.x + p.w / 2 >= e.x + e.w / 2 ? 1 : -1;
        e.x += e.vx * dt;
        const minX = e.patrolMinX ?? e.x - 40;
        const maxX = e.patrolMaxX ?? e.x + 40;
        if (e.x <= minX) {
          e.x = minX;
          e.vx = HAMMER_BRO_SPEED;
        } else if (e.x >= maxX) {
          e.x = maxX;
          e.vx = -HAMMER_BRO_SPEED;
        }

        if ((e.dropThroughTimer ?? 0) > 0) {
          e.dropThroughTimer = Math.max(0, (e.dropThroughTimer ?? 0) - dt);
        }

        e.throwTimer = (e.throwTimer ?? 1.5) - dt;
        if (e.throwTimer <= 0 && Math.abs(e.x - p.x) < SCREEN_W + 24) {
          e.throwTimer = 1.65;
          const throwDir = p.x + p.w / 2 >= e.x + e.w / 2 ? 1 : -1;
          this.enemyProjectiles.push({
            id: this.nextEntityId++,
            kind: 'hammer',
            x: e.x + e.w / 2 - 4,
            y: e.y + 2,
            vx: throwDir * 68,
            vy: -215,
            w: 8,
            h: 8,
            gravity: 520,
            animTimer: 0,
          });
        }

        e.jumpTimer = (e.jumpTimer ?? 2.2) - dt;
        if (e.jumpTimer <= 0 && Math.abs(e.vy) < 1) {
          e.jumpTimer = 2.25;
          const standingFootRow = Math.round((e.y + e.h) / TILE);
          if (standingFootRow >= 8 && standingFootRow <= 10 && e.animTimer % 2 > 1) {
            // 在高砖台上有机会直接向下穿透落下到地面
            e.dropThroughTimer = 0.28;
            e.vy = 20;
          } else {
            e.vy = -270;
          }
        }
      } else if (e.kind === 'bowser') {
        // 库巴铁桥 AI：面向马里奥巡逻、大跳留钻胯窗口、水平喷火
        e.facing = p.x + p.w / 2 > e.x + e.w / 2 + 12 ? 1 : -1;
        e.x += e.vx * dt;
        const minX = e.patrolMinX ?? e.x - 48;
        const maxX = e.patrolMaxX ?? e.x + 48;
        if (e.x <= minX) {
          e.x = minX;
          e.vx = BOWSER_SPEED;
        } else if (e.x >= maxX) {
          e.x = maxX;
          e.vx = -BOWSER_SPEED;
        }

        e.jumpTimer = (e.jumpTimer ?? 2.0) - dt;
        if (e.jumpTimer <= 0 && Math.abs(e.vy) < 1) {
          e.jumpTimer = 2.05;
          e.vy = -315;
        }

        e.throwTimer = (e.throwTimer ?? 1.8) - dt;
        if (e.throwTimer <= 0 && Math.abs(e.x - p.x) < SCREEN_W + 32) {
          e.throwTimer = 2.2;
          const highShot = Math.floor(e.animTimer) % 2 === 0;
          this.enemyProjectiles.push({
            id: this.nextEntityId++,
            kind: 'bowser_fire',
            x: e.facing === -1 ? e.x - 16 : e.x + e.w,
            y: highShot ? e.y + 4 : e.y + e.h - 14,
            vx: e.facing * BOWSER_FIRE_SPEED,
            vy: 0,
            w: 16,
            h: 10,
            gravity: 0,
            animTimer: 0,
          });
        }
      } else {
        e.x += e.vx * dt;
        if (e.vx !== 0) e.facing = e.vx > 0 ? 1 : -1;

        // 水平撞墙折返
        const checkCol = e.vx > 0 ? Math.floor((e.x + e.w) / TILE) : Math.floor(e.x / TILE);
        const rTop = Math.floor((e.y + 2) / TILE);
        const rBot = Math.floor((e.y + e.h - 2) / TILE);
        for (let r = rTop; r <= rBot; r++) {
          if (isSolidTile(this.getTile(checkCol, r))) {
            e.x = e.vx > 0 ? checkCol * TILE - e.w : (checkCol + 1) * TILE;
            e.vx = -e.vx;
            break;
          }
        }
      }

      // 重力与落地
      e.vy = Math.min(MAX_FALL_SPEED, e.vy + GRAVITY_FALL * dt);
      e.y += e.vy * dt;
      const botRow = Math.floor((e.y + e.h) / TILE);
      const ignoreDropLayer =
        e.kind === 'hammer_bro' && (e.dropThroughTimer ?? 0) > 0 && botRow <= 11;
      if (e.vy >= 0 && !ignoreDropLayer) {
        const c1 = Math.floor((e.x + 1) / TILE);
        const c2 = Math.floor((e.x + e.w - 1) / TILE);
        for (let c = c1; c <= c2; c++) {
          if (isSolidTile(this.getTile(c, botRow))) {
            e.y = botRow * TILE - e.h;
            e.vy = 0;
            break;
          }
        }
      }

      if (e.y > SCREEN_H + 32 || e.x < this.cameraX - 80) {
        this.enemies.splice(i, 1);
        continue;
      }

      // 滑行龟壳撞飞其它敌人
      if (e.kind === 'koopa' && e.shellState === 'sliding') {
        for (const other of this.enemies) {
          if (
            other === e ||
            !other.alive ||
            other.squishTimer > 0 ||
            other.kind === 'piranha'
          ) {
            continue;
          }
          if (aabbOverlap(e.x, e.y, e.w, e.h, other.x, other.y, other.w, other.h)) {
            other.alive = false;
            this.addScore(500, other.x + 6, other.y);
            this.spawnDebris(other.x + 6, other.y + 8, '#00a800', 4);
            this.audio.playKick();
          }
        }
      }

      // 与马里奥碰撞：踩踏 vs 踢壳 vs 受伤
      if (!aabbOverlap(p.x, p.y, p.w, p.h, e.x, e.y, e.w, e.h)) {
        continue;
      }

      if (this.shellKickGraceMap.has(e.id)) {
        continue;
      }

      const prevBottom = p.y + p.h - p.vy * dt;
      const isStomp = p.vy > 0 && prevBottom <= e.y + e.h * 0.68 && e.kind !== 'bowser';

      if (e.kind === 'koopa' && e.shellState === 'idle') {
        // 踢动静止龟壳
        const kickRight = p.x + p.w / 2 < e.x + e.w / 2;
        e.vx = kickRight ? SHELL_SPEED : -SHELL_SPEED;
        e.shellState = 'sliding';
        this.shellKickGraceMap.set(e.id, 0.14);
        this.addScore(400, e.x + 6, e.y);
        this.audio.playKick();
        continue;
      }

      if (isStomp) {
        const pts =
          e.kind === 'hammer_bro'
            ? 1000
            : STOMP_SCORES[Math.min(p.stompCombo, STOMP_SCORES.length - 1)];
        p.stompCombo += 1;
        p.vy = -220;
        p.onGround = false;

        if (e.kind === 'goomba') {
          e.squishTimer = 0.45;
          e.vx = 0;
          this.addScore(pts, e.x + 6, e.y);
          this.audio.playStomp();
        } else if (e.kind === 'hammer_bro') {
          e.alive = false;
          this.addScore(pts, e.x + 6, e.y);
          this.spawnDebris(e.x + 8, e.y + 10, '#00a800', 4);
          this.audio.playStomp();
        } else if (e.kind === 'koopa') {
          if (e.shellState === undefined) {
            e.shellState = 'idle';
            e.y += e.h - 14;
            e.h = 14;
            e.vx = 0;
            this.addScore(pts, e.x + 6, e.y);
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

  private updatePiranha(e: EnemyEntity, dt: number): void {
    e.animTimer += dt;
    const base = e.piranhaBaseY ?? e.y;
    let offset = e.piranhaOffset ?? 24;
    let phase = e.piranhaPhase ?? 'hidden';
    let timer = (e.piranhaTimer ?? 1.0) - dt;

    const marioNearPipe = Math.abs(this.player.x + this.player.w / 2 - (e.x + 8)) < 24;

    if (phase === 'hidden') {
      if (timer <= 0 && !marioNearPipe) {
        phase = 'rising';
      }
    } else if (phase === 'rising') {
      offset -= 32 * dt;
      if (offset <= 0) {
        offset = 0;
        phase = 'open';
        timer = 1.35;
      }
    } else if (phase === 'open') {
      if (timer <= 0) {
        phase = 'lowering';
      }
    } else if (phase === 'lowering') {
      offset += 32 * dt;
      if (offset >= 24) {
        offset = 24;
        phase = 'hidden';
        timer = 1.2;
      }
    }

    e.piranhaOffset = offset;
    e.piranhaPhase = phase;
    e.piranhaTimer = timer;
    e.y = base - (22 - offset);
  }

  private damageMario(): void {
    const p = this.player;
    if (p.power !== 'small') {
      p.y += p.h - MARIO_SMALL_HEIGHT;
      p.h = MARIO_SMALL_HEIGHT;
      p.power = 'small';
      p.crouching = false;
      p.invincibleTimer = INVINCIBLE_DURATION;
      this.audio.playShrink();
    } else {
      this.triggerMarioDeath();
    }
  }

  private triggerMarioDeath(): void {
    if (this.phase === 'DYING') return;
    this.phase = 'DYING';
    this.phaseTimer = 2.6;
    this.player.vx = 0;
    this.player.vy = -270;
    this.player.power = 'small';
    this.player.h = MARIO_SMALL_HEIGHT;
    this.audio.playDie();
  }

  private enterFlagpoleSequence(): void {
    this.phase = 'FLAGPOLE';
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.x = this.level.flagCol * TILE - 5;
    this.player.facing = 1;

    // 按抓旗杆相对高度折算 100 ~ 5000 分
    const poleTopY = this.level.flagTopRow * TILE;
    const poleBotY = (this.level.flagBaseRow + 1) * TILE;
    const ratio = Math.max(
      0,
      Math.min(1, (poleBotY - (this.player.y + this.player.h)) / Math.max(1, poleBotY - poleTopY))
    );
    const tierIdx = Math.min(FLAG_SCORES.length - 1, Math.floor(ratio * FLAG_SCORES.length));
    this.addScore(FLAG_SCORES[tierIdx], this.player.x + 12, this.player.y);
    this.audio.playFlagpole();
  }

  private touchesTileType(targetTile: TileType): boolean {
    const p = this.player;
    const c1 = Math.floor((p.x + 2) / TILE);
    const c2 = Math.floor((p.x + p.w - 2) / TILE);
    const r1 = Math.floor((p.y + 2) / TILE);
    const r2 = Math.floor((p.y + p.h - 1) / TILE);
    for (let r = r1; r <= r2; r++) {
      for (let c = c1; c <= c2; c++) {
        if (this.getTile(c, r) === targetTile) return true;
      }
    }
    return false;
  }

  private updateFirebars(dt: number): void {
    const p = this.player;
    for (const fb of this.firebars) {
      fb.angle += fb.angularSpeed * dt;
      if (p.invincibleTimer > 0) continue;
      if (fb.pivotX < this.cameraX - 64 || fb.pivotX > this.cameraX + SCREEN_W + 64) {
        continue;
      }
      const cosA = Math.cos(fb.angle);
      const sinA = Math.sin(fb.angle);
      for (let k = 0; k < fb.balls; k++) {
        const bx = fb.pivotX + cosA * k * fb.spacing - 3;
        const by = fb.pivotY + sinA * k * fb.spacing - 3;
        if (aabbOverlap(p.x + 1, p.y + 1, p.w - 2, p.h - 2, bx, by, 6, 6)) {
          this.damageMario();
          return;
        }
      }
    }
  }

  private updateEnemyProjectiles(dt: number): void {
    const p = this.player;
    for (let i = this.enemyProjectiles.length - 1; i >= 0; i--) {
      const proj = this.enemyProjectiles[i];
      proj.animTimer += dt;
      proj.x += proj.vx * dt;
      proj.vy += proj.gravity * dt;
      proj.y += proj.vy * dt;

      if (
        proj.y > SCREEN_H + 24 ||
        proj.x < this.cameraX - 48 ||
        proj.x > this.cameraX + SCREEN_W + 64
      ) {
        this.enemyProjectiles.splice(i, 1);
        continue;
      }

      if (
        p.invincibleTimer <= 0 &&
        aabbOverlap(p.x + 1, p.y + 1, p.w - 2, p.h - 2, proj.x, proj.y, proj.w, proj.h)
      ) {
        this.damageMario();
        return;
      }
    }
  }

  private enterAxeSequence(): void {
    if (this.level.axeCol !== undefined && this.level.axeRow !== undefined) {
      this.setTile(this.level.axeCol, this.level.axeRow, TileType.EMPTY);
    }
    this.enemyProjectiles = [];
    this.phase = 'BRIDGE_COLLAPSE';
    this.bridgeCollapseCol = this.level.bridgeCols?.[1] ?? 142;
    this.bridgeCollapseTimer = 0.05;
    this.phaseTimer = 2.4;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.facing = 1;
    this.audio.playKick();
  }

  private updateParticlesAndFloats(dt: number): void {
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

    for (let i = this.floatingScores.length - 1; i >= 0; i--) {
      const fs = this.floatingScores[i];
      fs.life -= dt;
      fs.y -= 28 * dt;
      if (fs.life <= 0) {
        this.floatingScores.splice(i, 1);
      }
    }
  }

  private updateCamera(): void {
    const target = this.player.x - SCREEN_W * 0.4;
    const maxCam = Math.max(0, this.level.cols * TILE - SCREEN_W);
    if (target > this.cameraX) {
      this.cameraX = Math.min(maxCam, target);
    }
  }

  /** 供测试直接设置马里奥状态与坐标 */
  setPlayerDebug(partial: Partial<MarioPlayer>): void {
    this.player = { ...this.player, ...partial };
  }

  getSnapshot(): GameSnapshot {
    return {
      phase: this.phase,
      levelIndex: this.levelIndex,
      worldLabel: this.level.worldLabel,
      theme: this.level.theme,
      score: this.score,
      coins: this.coins,
      lives: this.lives,
      time: this.time,
      cameraX: this.cameraX,
      tick: this.tick,
      flagY: this.flagY,
      castleFlagOffset: this.castleFlagOffset,
      marioVisible: this.marioVisible,
      player: { ...this.player },
      level: this.level,
      enemies: this.enemies.map((e) => ({ ...e })),
      firebars: this.firebars.map((fb) => ({ ...fb })),
      enemyProjectiles: this.enemyProjectiles.map((ep) => ({ ...ep })),
      items: this.items.map((it) => ({ ...it })),
      fireballs: this.fireballs.map((f) => ({ ...f })),
      movingPlatforms: this.level.movingPlatforms.map((mp) => ({ ...mp })),
      bumpingTiles: this.bumpingTiles.map((bt) => ({ ...bt })),
      particles: this.particles.map((pt) => ({ ...pt })),
      floatingScores: this.floatingScores.map((fs) => ({ ...fs })),
      castleClearMessage: this.castleClearMessage,
    };
  }
}
