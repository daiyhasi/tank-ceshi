/**
 * FC 经典超级马里奥兄弟核心领域类型定义
 */

export type GamePhase =
  | 'TITLE'
  | 'STAGE_INTRO'
  | 'PLAYING'
  | 'PAUSED'
  | 'DYING'
  | 'FLAGPOLE'
  | 'BRIDGE_COLLAPSE'
  | 'LEVEL_CLEAR'
  | 'GAME_OVER'
  | 'VICTORY';

export type PowerState = 'small' | 'big' | 'fire';

export type LevelTheme = 'overworld' | 'underground' | 'castle';

/** 瓦片类型常量表 */
export const enum TileType {
  EMPTY = 0,
  GROUND = 1,      // 地面砖块
  BRICK = 2,       // 可顶碎普通砖块
  QUESTION = 3,    // 问号砖块
  USED = 4,        // 顶完变空的褐砖
  HARD = 5,        // 阶梯硬石块
  HIDDEN = 6,      // 隐藏砖块（默认透明，从下顶出后变 USED）
  PIPE_TL = 7,     // 水管左上
  PIPE_TR = 8,     // 水管右上
  PIPE_BL = 9,     // 水管左身
  PIPE_BR = 10,    // 水管右身
  FLAG_TOP = 11,   // 旗杆顶球
  FLAG_POLE = 12,  // 旗杆柱
  LAVA = 13,       // 熔岩（接触即死）
  BRIDGE = 14,     // 库巴铁桥（实体，砍斧后逐格坍塌）
  AXE = 15,        // 终点金斧头（触碰触发拆桥通关）
}

/** 问号/隐藏砖内含奖励类型 */
export type BlockContent = 'coin' | 'powerup' | 'oneup' | 'multi_coin';

export interface SpecialBlockInfo {
  content: BlockContent;
  remainingHits?: number;
}

export interface BumpingTile {
  col: number;
  row: number;
  timer: number;
  duration: number;
}

export interface MarioPlayer {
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
  skidding: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  invincibleTimer: number;
  transformTimer: number;
  animTimer: number;
  stompCombo: number;
  fireCooldown: number;
}

export type EnemyKind = 'goomba' | 'koopa' | 'piranha' | 'hammer_bro' | 'bowser';

export interface EnemyEntity {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  alive: boolean;
  active: boolean; // 进入视野后才激活巡逻
  squishTimer: number; // 板栗仔被踩扁后的残留计时
  shellState?: 'idle' | 'sliding'; // 乌龟缩壳状态
  facing: 1 | -1;
  animTimer: number;
  // 食人花专属伸缩状态
  piranhaBaseY?: number;
  piranhaOffset?: number;
  piranhaPhase?: 'hidden' | 'rising' | 'open' | 'lowering';
  piranhaTimer?: number;
  // 锤子兄弟与库巴专属状态
  hp?: number;
  throwTimer?: number;
  jumpTimer?: number;
  patrolMinX?: number;
  patrolMaxX?: number;
  dropThroughTimer?: number;
}

export interface FirebarEntity {
  id: number;
  pivotX: number;
  pivotY: number;
  balls: number;
  spacing: number;
  angle: number;
  angularSpeed: number;
}

export interface EnemyProjectile {
  id: number;
  kind: 'hammer' | 'bowser_fire';
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  gravity: number;
  animTimer: number;
}

export type ItemKind = 'mushroom' | 'flower' | 'oneup' | 'popup_coin';

export interface ItemEntity {
  id: number;
  kind: ItemKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  spawning: boolean;
  spawnTargetY: number;
  life: number;
}

export interface FireballEntity {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  alive: boolean;
  animTimer: number;
}

export interface MovingPlatform {
  x: number;
  y: number;
  w: number;
  h: number;
  minY: number;
  maxY: number;
  vy: number;
}

export interface ParticleEntity {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
}

export interface FloatingScore {
  x: number;
  y: number;
  text: string;
  life: number;
}

export interface SceneryProp {
  kind: 'cloud' | 'hill' | 'bush';
  x: number;
  y: number;
  size: 1 | 2 | 3;
}

export interface LevelData {
  id: string;
  worldLabel: string;
  theme: LevelTheme;
  cols: number;
  rows: number;
  tiles: Uint8Array;
  specialBlocks: Map<string, SpecialBlockInfo>;
  startX: number;
  startY: number;
  initialTime?: number;
  goalType?: 'flagpole' | 'axe';
  flagCol: number;
  flagTopRow: number;
  flagBaseRow: number;
  castleCol: number;
  castleDoorX: number;
  axeCol?: number;
  axeRow?: number;
  bridgeCols?: [number, number];
  bridgeRow?: number;
  toadX?: number;
  toadY?: number;
  enemies: EnemyEntity[];
  firebars: FirebarEntity[];
  movingPlatforms: MovingPlatform[];
  scenery: SceneryProp[];
}

export interface InputState {
  left: boolean;
  right: boolean;
  down: boolean;
  jumpHeld: boolean;
  jumpPressed: boolean;
  runHeld: boolean;
  runPressed: boolean;
}

export interface GameSnapshot {
  phase: GamePhase;
  levelIndex: number;
  worldLabel: string;
  theme: LevelTheme;
  score: number;
  coins: number;
  lives: number;
  time: number;
  cameraX: number;
  tick: number;
  flagY: number;
  castleFlagOffset: number;
  marioVisible: boolean;
  player: MarioPlayer;
  level: LevelData;
  enemies: EnemyEntity[];
  firebars: FirebarEntity[];
  enemyProjectiles: EnemyProjectile[];
  items: ItemEntity[];
  fireballs: FireballEntity[];
  movingPlatforms: MovingPlatform[];
  bumpingTiles: BumpingTile[];
  particles: ParticleEntity[];
  floatingScores: FloatingScore[];
  castleClearMessage?: string;
}
