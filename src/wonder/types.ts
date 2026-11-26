/**
 * Switch《超级马力欧兄弟 惊奇》HD 2D 核心类型系统
 */

export type WonderGamePhase =
  | 'TITLE'
  | 'STAGE_INTRO'
  | 'PLAYING'
  | 'DYING'
  | 'FLAGPOLE'
  | 'LEVEL_CLEAR'
  | 'GAME_OVER'
  | 'VICTORY';

export type WonderPower = 'small' | 'super' | 'fire' | 'elephant';

export type WonderBadge = 'parachute' | 'float_high' | 'magnet';

export type WonderTheme = 'meadow' | 'sunset' | 'sky';

export type WonderEffectKind =
  | 'none'
  | 'crawling_pipes'
  | 'bulrush_stampede'
  | 'low_gravity';

export enum WonderTileType {
  EMPTY = 0,
  GROUND = 1,
  BRICK = 2,
  QUESTION = 3,
  USED = 4,
  HARD = 5,
  HIDDEN = 6,
  PIPE_TL = 7,
  PIPE_TR = 8,
  PIPE_BL = 9,
  PIPE_BR = 10,
  FLAG_TOP = 11,
  FLAG_POLE = 12,
  CLOUD_PLATFORM = 13, // 单向穿行云朵平台：可从下方顶穿站上
}

export type WonderBlockContent =
  | 'coin'
  | 'multi_coin'
  | 'powerup'
  | 'elephant'
  | 'oneup';

export interface WonderSpecialBlock {
  content: WonderBlockContent;
  remainingHits: number;
}

export interface WonderInputState {
  left: boolean;
  right: boolean;
  down: boolean;
  jumpHeld: boolean;
  jumpPressed: boolean;
  runHeld: boolean;
  actionHeld: boolean; // 象鼻挥扫 / 火球攻击
  actionPressed: boolean;
}

export interface WonderPlayer {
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
  skidding: boolean;
  gliding: boolean; // 是否正打开帽子滑翔伞
  onWall: -1 | 0 | 1; // -1 贴左墙，1 贴右墙
  wallCoyoteTimer: number;
  lastWallDir: -1 | 0 | 1;
  invincibleTimer: number;
  transformTimer: number;
  coyoteTimer: number;
  jumpBufferTimer: number;
  stompCombo: number;
  fireCooldown: number;
  trunkSwingTimer: number; // 大象甩鼻剩余动画时间
  trunkCooldown: number;
  animTimer: number;
  squashX: number; // 现代 Q 弹缩放横轴
  squashY: number; // 现代 Q 弹缩放纵轴
  blinkTimer: number; // 眨眼计数
}

export type WonderEnemyKind = 'goomba' | 'koopa' | 'piranha' | 'hoppycat' | 'bulrush';

export interface WonderEnemy {
  id: number;
  kind: WonderEnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  alive: boolean;
  active: boolean;
  squishTimer: number;
  facing: 1 | -1;
  animTimer: number;
  shellState?: 'idle' | 'sliding';
  // 食人花参数
  piranhaBaseY?: number;
  piranhaOffset?: number;
  piranhaPhase?: 'hidden' | 'rising' | 'open' | 'lowering';
  piranhaTimer?: number;
  // 跳跳花同步状态
  hopCooldown?: number;
  // 狂奔牦牛冲锋与巡逻范围
  charging?: boolean;
  patrolMinX?: number;
  patrolMaxX?: number;
  stompBounceCount?: number;
}

export type WonderItemKind =
  | 'mushroom'
  | 'flower'
  | 'elephant_fruit'
  | 'oneup'
  | 'popup_coin';

export interface WonderItem {
  id: number;
  kind: WonderItemKind;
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

export interface WorldCoinEntity {
  id: number;
  x: number;
  y: number;
  collected: boolean;
}

export interface PurpleCoin {
  id: number;
  slotIndex: number; // 每关 3 枚大紫花币 (0, 1, 2)
  x: number;
  y: number;
  collected: boolean;
}

export interface WonderFlowerEntity {
  x: number;
  y: number;
  collected: boolean;
  pulse: number;
}

export interface WonderSeedEntity {
  x: number;
  y: number;
  collected: boolean;
  appearsOnWonderOnly?: boolean;
}

export interface WonderMovingPipe {
  id: number;
  x: number;
  y: number;
  baseY: number;
  w: number;
  h: number;
  vx: number;
  minX: number;
  maxX: number;
  waveAmp: number;
  waveFreq: number;
  phase: number;
}

export interface TalkingFlower {
  id: number;
  x: number;
  y: number;
  normalLine: string;
  wonderLine: string;
  spokenTimer: number;
}

export interface WonderFireball {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  alive: boolean;
  animTimer: number;
}

export interface WonderBumpingTile {
  col: number;
  row: number;
  timer: number;
  duration: number;
}

export interface WonderParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
  kind?: 'spark' | 'confetti' | 'leaf' | 'dust' | 'note';
}

export interface WonderFloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

export interface WonderLevelData {
  index: number;
  id: string;
  title: string;
  theme: WonderTheme;
  cols: number;
  rows: number;
  tiles: Uint8Array;
  specialBlocks: Map<string, WonderSpecialBlock>;
  startX: number;
  startY: number;
  initialTime: number;
  flagCol: number;
  flagTopRow: number;
  flagBaseRow: number;
  castleCol: number;
  castleDoorX: number;
  wonderEffect: WonderEffectKind;
  wonderFlower: WonderFlowerEntity;
  wonderSeed: WonderSeedEntity;
  purpleCoins: PurpleCoin[];
  worldCoins: WorldCoinEntity[];
  talkingFlowers: TalkingFlower[];
  movingPipes: WonderMovingPipe[];
  enemies: WonderEnemy[];
}

export interface WonderSnapshot {
  phase: WonderGamePhase;
  levelIndex: number;
  worldLabel: string;
  levelTitle: string;
  theme: WonderTheme;
  badge: WonderBadge;
  score: number;
  coins: number;
  lives: number;
  time: number;
  cameraX: number;
  tick: number;
  flagY: number;
  castleFlagOffset: number;
  marioVisible: boolean;
  wonderActive: boolean;
  wonderEffect: WonderEffectKind;
  wonderTimer: number;
  wonderTransition: number; // 0..1 惊奇视觉融合过渡进度
  wonderShockwave: number; // >0 全屏彩环冲击波半径进度
  wonderSeedCollected: boolean;
  purpleCoinsCollected: [boolean, boolean, boolean];
  player: WonderPlayer;
  level: WonderLevelData;
  enemies: WonderEnemy[];
  items: WonderItem[];
  fireballs: WonderFireball[];
  movingPipes: WonderMovingPipe[];
  worldCoins: WorldCoinEntity[];
  purpleCoins: PurpleCoin[];
  talkingFlowers: TalkingFlower[];
  bumpingTiles: WonderBumpingTile[];
  particles: WonderParticle[];
  floatingTexts: WonderFloatingText[];
}
