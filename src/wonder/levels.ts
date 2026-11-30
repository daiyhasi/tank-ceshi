import { LEVEL_ROWS, TILE } from './constants';
import {
  PurpleCoin,
  TalkingFlower,
  WonderBlockContent,
  WonderEnemy,
  WonderFireBar,
  WonderFireBarMode,
  WonderLevelData,
  WonderMovingPipe,
  WonderSpecialBlock,
  WonderTileType,
  WorldCoinEntity,
} from './types';

export function wonderTileKey(col: number, row: number): string {
  return `${col},${row}`;
}

class WonderLevelBuilder {
  readonly cols: number;
  readonly rows = LEVEL_ROWS;
  readonly tiles: Uint8Array;
  readonly specialBlocks = new Map<string, WonderSpecialBlock>();
  readonly enemies: WonderEnemy[] = [];
  readonly purpleCoins: PurpleCoin[] = [];
  readonly worldCoins: WorldCoinEntity[] = [];
  readonly talkingFlowers: TalkingFlower[] = [];
  readonly movingPipes: WonderMovingPipe[] = [];
  readonly fireBars: WonderFireBar[] = [];
  private nextId = 1;

  constructor(cols: number) {
    this.cols = cols;
    this.tiles = new Uint8Array(cols * this.rows);
  }

  set(col: number, row: number, t: WonderTileType): void {
    const c = Math.round(col);
    const r = Math.round(row);
    if (c < 0 || c >= this.cols || r < 0 || r >= this.rows) return;
    this.tiles[r * this.cols + c] = t;
  }

  fillRect(c1: number, r1: number, c2: number, r2: number, t: WonderTileType): void {
    for (let r = r1; r <= r2; r++) {
      for (let c = c1; c <= c2; c++) {
        this.set(c, r, t);
      }
    }
  }

  clearRect(c1: number, r1: number, c2: number, r2: number): void {
    this.fillRect(c1, r1, c2, r2, WonderTileType.EMPTY);
  }

  addSpecial(
    col: number,
    row: number,
    tile: WonderTileType.QUESTION | WonderTileType.BRICK | WonderTileType.HIDDEN,
    content: WonderBlockContent,
    remainingHits = 1
  ): void {
    this.set(col, row, tile);
    this.specialBlocks.set(wonderTileKey(col, row), { content, remainingHits });
  }

  addPipe(col: number, topRow: number, bottomRow = 12, hasPiranha = false): void {
    this.set(col, topRow, WonderTileType.PIPE_TL);
    this.set(col + 1, topRow, WonderTileType.PIPE_TR);
    for (let r = topRow + 1; r <= bottomRow; r++) {
      this.set(col, r, WonderTileType.PIPE_BL);
      this.set(col + 1, r, WonderTileType.PIPE_BR);
    }
    if (hasPiranha) {
      const pipeTopY = topRow * TILE;
      this.enemies.push({
        id: this.nextId++,
        kind: 'piranha',
        x: col * TILE + 20,
        y: pipeTopY,
        vx: 0,
        vy: 0,
        w: 32,
        h: 44,
        alive: true,
        active: true,
        squishTimer: 0,
        facing: -1,
        animTimer: 0,
        piranhaBaseY: pipeTopY,
        piranhaOffset: 46,
        piranhaPhase: 'hidden',
        piranhaTimer: 0.75,
      });
    }
  }

  addCloudPlatform(c1: number, c2: number, row: number): void {
    for (let c = c1; c <= c2; c++) {
      this.set(c, row, WonderTileType.CLOUD_PLATFORM);
    }
  }

  addBeatRun(c1: number, c2: number, row: number, color: 'red' | 'blue'): void {
    const t = color === 'red' ? WonderTileType.BEAT_RED : WonderTileType.BEAT_BLUE;
    for (let c = c1; c <= c2; c++) {
      this.set(c, row, t);
    }
  }

  addBounceNote(col: number, row: number): void {
    this.set(col, row, WonderTileType.BOUNCE_NOTE);
  }

  addDashPad(c1: number, c2: number, row: number): void {
    for (let c = c1; c <= c2; c++) {
      this.set(c, row, WonderTileType.DASH_PAD);
    }
  }

  addStairAsc(startCol: number, height: number, baseRow = 12): void {
    for (let i = 0; i < height; i++) {
      for (let h = 0; h <= i; h++) {
        this.set(startCol + i, baseRow - h, WonderTileType.HARD);
      }
    }
  }

  addFlagpole(col: number, topRow = 3, baseRow = 12): void {
    this.set(col, baseRow, WonderTileType.HARD);
    this.set(col, topRow, WonderTileType.FLAG_TOP);
    for (let r = topRow + 1; r < baseRow; r++) {
      this.set(col, r, WonderTileType.FLAG_POLE);
    }
  }

  addEnemy(kind: 'goomba' | 'koopa' | 'hoppycat', col: number, groundRow = 13): void {
    const h = kind === 'koopa' ? 42 : kind === 'hoppycat' ? 36 : 30;
    const w = kind === 'hoppycat' ? 32 : 30;
    this.enemies.push({
      id: this.nextId++,
      kind,
      x: col * TILE,
      y: groundRow * TILE - h,
      vx: 0,
      vy: 0,
      w,
      h,
      alive: true,
      active: false,
      squishTimer: 0,
      facing: -1,
      animTimer: 0,
      hopCooldown: 0,
    });
  }

  addBulrush(col: number, groundRow = 13, charging = false, patrolHalfCols = 3): void {
    const w = 44;
    const h = 36;
    this.enemies.push({
      id: this.nextId++,
      kind: 'bulrush',
      x: col * TILE,
      y: groundRow * TILE - h,
      vx: 0,
      vy: 0,
      w,
      h,
      alive: true,
      active: false,
      squishTimer: 0,
      facing: charging ? 1 : -1,
      animTimer: 0,
      charging,
      patrolMinX: Math.max(TILE, (col - patrolHalfCols) * TILE),
      patrolMaxX: Math.min((this.cols - 2) * TILE, (col + patrolHalfCols) * TILE),
      stompBounceCount: 0,
    });
  }

  addPurpleCoin(slotIndex: number, col: number, row: number): void {
    this.purpleCoins.push({
      id: this.nextId++,
      slotIndex,
      x: col * TILE + 2,
      y: row * TILE + 2,
      collected: false,
    });
  }

  addCoin(col: number, row: number): void {
    this.worldCoins.push({
      id: this.nextId++,
      x: col * TILE + 9,
      y: row * TILE + 8,
      collected: false,
    });
  }

  addCoinArc(startCol: number, count: number, baseRow: number, step = 1.2): void {
    for (let i = 0; i < count; i++) {
      const lift = Math.sin((i / Math.max(1, count - 1)) * Math.PI) * 1.1;
      this.addCoin(startCol + i * step, baseRow - lift);
    }
  }

  addTalkingFlower(col: number, groundRow: number, normalLine: string, wonderLine: string): void {
    this.talkingFlowers.push({
      id: this.nextId++,
      x: col * TILE + 8,
      y: groundRow * TILE - 32,
      normalLine,
      wonderLine,
      spokenTimer: 0,
    });
  }

  addMovingPipe(
    col: number,
    row: number,
    minCol: number,
    maxCol: number,
    vx: number,
    waveAmp = 10,
    waveFreq = 1.8,
    phase = 0
  ): void {
    this.movingPipes.push({
      id: this.nextId++,
      x: col * TILE,
      y: row * TILE,
      baseY: row * TILE,
      w: 136,
      h: 72,
      vx,
      minX: minCol * TILE,
      maxX: maxCol * TILE,
      waveAmp,
      waveFreq,
      phase,
    });
  }

  addFireBar(
    col: number,
    row: number,
    opts: {
      balls: number;
      angularSpeed: number;
      spacing?: number;
      arms?: number;
      startAngle?: number;
      mountHard?: boolean;
      mode?: WonderFireBarMode;
      cyclePeriod?: number;
      cyclePhase?: number;
      slowMult?: number;
      fastMult?: number;
      surgeRatio?: number;
      swingArc?: number;
      baseAngle?: number;
    }
  ): void {
    const mountHard = opts.mountHard ?? true;
    if (mountHard) {
      this.set(col, row, WonderTileType.HARD);
    }
    const baseAngle = opts.baseAngle ?? opts.startAngle ?? 0;
    this.fireBars.push({
      id: this.nextId++,
      pivotX: col * TILE + TILE * 0.5,
      pivotY: row * TILE + TILE * 0.5,
      angle: opts.startAngle ?? baseAngle,
      angularSpeed: opts.angularSpeed,
      balls: opts.balls,
      spacing: opts.spacing ?? 21,
      arms: opts.arms ?? 1,
      mode: opts.mode ?? 'steady',
      cyclePeriod: opts.cyclePeriod,
      cyclePhase: opts.cyclePhase,
      slowMult: opts.slowMult,
      fastMult: opts.fastMult,
      surgeRatio: opts.surgeRatio,
      swingArc: opts.swingArc,
      baseAngle,
    });
  }
}

/**
 * W1-1：水管大游行广场（花王国草甸 + 大象果 + 跳跳花 + 活水管惊奇派对）
 */
function buildWonder11(): WonderLevelData {
  const cols = 152;
  const b = new WonderLevelBuilder(cols);

  // 1. 草甸地面（cols 72..118 为活水管花谷深渊）
  b.fillRect(0, 13, 71, 14, WonderTileType.GROUND);
  b.fillRect(119, 13, cols - 1, 14, WonderTileType.GROUND);

  // 2. 前段大象果教学、砖壁与金币
  b.addTalkingFlower(9, 13, '嗨！敲问号砖试试大象果吧！', '哇啊！水管全扭起来啦！');
  b.addSpecial(13, 9, WonderTileType.QUESTION, 'coin');
  b.addSpecial(14, 9, WonderTileType.QUESTION, 'elephant');
  b.set(15, 9, WonderTileType.BRICK);
  b.addSpecial(16, 9, WonderTileType.QUESTION, 'coin');
  b.addCoinArc(18.5, 4, 11.2);

  // 可用象鼻一击扫碎的砖墙（上方敞开，小马里奥亦可轻松跃过）
  b.fillRect(25, 10, 25, 12, WonderTileType.BRICK);
  b.addPipe(29, 11, 12, true);

  b.addEnemy('goomba', 22, 13);
  b.addEnemy('goomba', 34, 13);
  b.addEnemy('hoppycat', 38, 13);

  // 第 1 枚 10 紫花币（云台上方）
  b.addCloudPlatform(40, 42, 10);
  b.addPurpleCoin(0, 41, 8.2);

  b.addEnemy('koopa', 47, 13);
  b.addPipe(52, 10, 12, false);
  b.addEnemy('hoppycat', 56, 13);
  b.addSpecial(58, 9, WonderTileType.QUESTION, 'powerup');
  b.addTalkingFlower(61, 13, '前方蓝紫色的花在发光！', '踩上活水管跳起来！');

  // 3. 中段必经惊奇花 -> 触发活水管游行（col 64）
  b.fillRect(67, 12, 71, 12, WonderTileType.HARD);

  // 4. cols 72..118：4 根波浪蠕动活水管 + 高空云台彩蛋
  b.addMovingPipe(73.5, 12, 72.3, 77.2, 42, 10, 1.8, 0);
  b.addCloudPlatform(78, 80, 9);
  b.addCoinArc(77.5, 4, 7.6);

  b.addMovingPipe(84.5, 11, 83.2, 88.5, -46, 12, 2.0, 1.4);
  b.addCloudPlatform(90, 92, 8);
  b.addPurpleCoin(1, 91, 6.2);

  b.addMovingPipe(96.0, 10.5, 94.5, 100.2, 48, 13, 2.2, 2.8);
  b.addCloudPlatform(102, 104, 8.5);
  b.addCoinArc(101.5, 4, 7.1);

  b.addMovingPipe(107.5, 11.5, 106.0, 112.5, -44, 11, 1.9, 4.1);
  b.addPurpleCoin(2, 110, 8.0);

  // 5. 对岸惊奇种子 + 闲聊花 + 终点阶梯旗杆
  b.addTalkingFlower(126, 13, '冲呀！前面就是终点旗杆！', '抓紧拿到惊奇种子吧！');
  b.addStairAsc(131, 6);
  const flagCol = 141;
  b.addFlagpole(flagCol, 3, 12);
  const castleCol = 145;

  return {
    index: 0,
    id: 'W1-1',
    title: '水管大游行广场',
    theme: 'meadow',
    cols,
    rows: b.rows,
    tiles: b.tiles,
    specialBlocks: b.specialBlocks,
    startX: 3 * TILE,
    startY: 13 * TILE - 34,
    initialTime: 400,
    flagCol,
    flagTopRow: 3,
    flagBaseRow: 12,
    castleCol,
    castleDoorX: (castleCol + 1) * TILE + 12,
    wonderEffect: 'crawling_pipes',
    wonderFlower: { x: 64 * TILE, y: 11.8 * TILE, collected: false, pulse: 0 },
    wonderSeed: { x: 122 * TILE, y: 11.8 * TILE, collected: false },
    purpleCoins: b.purpleCoins,
    worldCoins: b.worldCoins,
    talkingFlowers: b.talkingFlowers,
    movingPipes: b.movingPipes,
    fireBars: b.fireBars,
    enemies: b.enemies,
  };
}

/**
 * W1-2：落日狂奔牦牛峡谷（金橙晚霞 + 蹬墙跳高台 + 滑翔跨谷 + 狂奔牦牛冲锋拆砖）
 */
function buildWonder12(): WonderLevelData {
  const cols = 156;
  const b = new WonderLevelBuilder(cols);

  // 1. 地面与两处峡谷深渊（5 格宽谷：助跑或滑翔伞轻松飞越）
  b.fillRect(0, 13, 25, 14, WonderTileType.GROUND);
  b.fillRect(31, 13, 79, 14, WonderTileType.GROUND);
  b.fillRect(85, 13, 95, 14, WonderTileType.GROUND);
  b.fillRect(102, 13, cols - 1, 14, WonderTileType.GROUND);

  // 2. 前段：支持蹬墙跳高台 + 象果 + 峡谷滑翔教学
  b.addTalkingFlower(8, 13, '贴墙按跳还能蹬墙攀高哦！', '牛群大暴走！快跟着冲！');
  // 双面岩墙通道：既能蹬墙上去拿秘密紫花币，也能直接跳过去
  b.fillRect(15, 10, 16, 12, WonderTileType.HARD);
  b.addCloudPlatform(11, 14, 7);
  b.addPurpleCoin(0, 12.5, 5.2);

  b.addSpecial(20, 9, WonderTileType.QUESTION, 'elephant');
  b.addSpecial(21, 9, WonderTileType.QUESTION, 'coin');
  b.addCoinArc(26, 5, 9.5, 1.0); // cols 26..30 宽谷滑翔指引金币

  b.addEnemy('koopa', 35, 13);
  b.addEnemy('hoppycat', 41, 13);
  b.addBulrush(48, 13, false, 2.5);
  b.addPipe(54, 10, 12, true);
  b.addSpecial(58, 9, WonderTileType.QUESTION, 'powerup');

  // 3. 中段惊奇花 -> 召唤狂奔牦牛群向前冲锋并撞碎三道脆砖壁！
  b.addBulrush(68, 13, true, 18);
  b.fillRect(74, 9, 75, 12, WonderTileType.BRICK);
  b.addCoinArc(80, 5, 9.0, 1.0); // cols 80..84 峡谷滑翔
  b.addPurpleCoin(1, 82, 7.6);

  b.addBulrush(88, 13, true, 16);
  b.fillRect(92, 9, 93, 12, WonderTileType.BRICK);
  b.addCoinArc(96, 6, 8.8, 1.0); // cols 96..101 宽谷滑翔
  b.addPurpleCoin(2, 98.5, 7.2);

  b.addBulrush(105, 13, true, 12);
  b.fillRect(112, 9, 113, 12, WonderTileType.BRICK);
  b.addEnemy('goomba', 117, 13);
  b.addTalkingFlower(121, 13, '峡谷的落日可真壮观！', '真是畅快无比的大拆迁！');

  // 4. 末端惊奇种子 + 终点阶梯旗杆
  b.addStairAsc(134, 6);
  const flagCol = 144;
  b.addFlagpole(flagCol, 3, 12);
  const castleCol = 148;

  return {
    index: 1,
    id: 'W1-2',
    title: '落日狂奔牦牛峡谷',
    theme: 'sunset',
    cols,
    rows: b.rows,
    tiles: b.tiles,
    specialBlocks: b.specialBlocks,
    startX: 3 * TILE,
    startY: 13 * TILE - 34,
    initialTime: 400,
    flagCol,
    flagTopRow: 3,
    flagBaseRow: 12,
    castleCol,
    castleDoorX: (castleCol + 1) * TILE + 12,
    wonderEffect: 'bulrush_stampede',
    wonderFlower: { x: 64 * TILE, y: 11.8 * TILE, collected: false, pulse: 0 },
    wonderSeed: { x: 126 * TILE, y: 11.8 * TILE, collected: false },
    purpleCoins: b.purpleCoins,
    worldCoins: b.worldCoins,
    talkingFlowers: b.talkingFlowers,
    movingPipes: b.movingPipes,
    fireBars: b.fireBars,
    enemies: b.enemies,
  };
}

/**
 * W4-1：星夜失重云端塔（单向穿行云台 + 星夜低重力浮岛奇境）
 */
function buildWonder41(): WonderLevelData {
  const cols = 160;
  const b = new WonderLevelBuilder(cols);

  // 1. 云海前段路面（含一处 4 格裂谷与单向云台）
  b.fillRect(0, 13, 23, 14, WonderTileType.GROUND);
  b.fillRect(28, 13, 67, 14, WonderTileType.GROUND);

  b.addTalkingFlower(8, 13, '白云可以从下面直接顶上去！', '失重了！轻轻一跳就能飞！');
  b.addCloudPlatform(14, 17, 10);
  b.addCoinArc(14.5, 3, 8.6);
  b.addSpecial(18, 9, WonderTileType.QUESTION, 'elephant');
  b.addEnemy('hoppycat', 20, 13);

  b.addCoinArc(24, 4, 10.2, 1.0);
  b.addCloudPlatform(29, 32, 8);
  b.addPurpleCoin(0, 30.5, 6.2);
  b.addEnemy('koopa', 32, 13);

  b.addPipe(38, 10, 12, true);
  b.addEnemy('hoppycat', 44, 13);
  b.addSpecial(50, 9, WonderTileType.QUESTION, 'powerup');
  b.addCloudPlatform(54, 57, 10);
  b.addEnemy('goomba', 56, 10);

  // 2. 中段失重星夜 5 大浮岛裂谷（cols 68..125 为深空裂谷）
  b.fillRect(70, 12, 75, 14, WonderTileType.GROUND);
  b.addCoinArc(71, 4, 9.2);

  b.fillRect(80, 11, 85, 14, WonderTileType.GROUND);
  b.addEnemy('hoppycat', 82, 11);
  b.addCloudPlatform(82, 84, 7);
  b.addPurpleCoin(1, 83, 5.2);

  b.fillRect(91, 10, 96, 14, WonderTileType.GROUND);
  b.addCoinArc(86.5, 4, 8.0);
  b.addCloudPlatform(92, 95, 6.5);

  b.fillRect(102, 11, 108, 14, WonderTileType.GROUND);
  b.addEnemy('koopa', 105, 11);
  b.addCloudPlatform(104, 107, 6.8);
  b.addPurpleCoin(2, 105.5, 5.0);

  b.fillRect(114, 12, 120, 14, WonderTileType.GROUND);
  b.addTalkingFlower(116, 12, '前方云桥尽头在等你！', '星夜真是太梦幻啦！');
  b.addCoinArc(121, 4, 9.4, 1.0);

  // 3. 末端对岸：惊奇种子 + 终点旗杆
  b.fillRect(126, 13, cols - 1, 14, WonderTileType.GROUND);
  b.addStairAsc(137, 6);
  const flagCol = 148;
  b.addFlagpole(flagCol, 3, 12);
  const castleCol = 152;

  return {
    index: 2,
    id: 'W4-1',
    title: '星夜失重云端塔',
    theme: 'sky',
    cols,
    rows: b.rows,
    tiles: b.tiles,
    specialBlocks: b.specialBlocks,
    startX: 3 * TILE,
    startY: 13 * TILE - 34,
    initialTime: 400,
    flagCol,
    flagTopRow: 3,
    flagBaseRow: 12,
    castleCol,
    castleDoorX: (castleCol + 1) * TILE + 12,
    wonderEffect: 'low_gravity',
    wonderFlower: { x: 62 * TILE, y: 11.8 * TILE, collected: false, pulse: 0 },
    wonderSeed: { x: 128 * TILE, y: 11.8 * TILE, collected: false },
    purpleCoins: b.purpleCoins,
    worldCoins: b.worldCoins,
    talkingFlowers: b.talkingFlowers,
    movingPipes: b.movingPipes,
    fireBars: b.fireBars,
    enemies: b.enemies,
  };
}

/**
 * SP-1：惊奇终极试炼（296 格变态火海：55 根多态快慢刀 × 同轴套娃双杆 × 节拍反相变速 × 折返摆动）
 */
function buildWonderSpecial1(): WonderLevelData {
  const cols = 296;
  const b = new WonderLevelBuilder(cols);

  // === 1 区（cols 0..50）：10 根火杆（开局蓄力快慢刀 + 交叉火柱 + 同轴正逆双杆 + 云台回马枪）===
  b.fillRect(0, 13, 24, 14, WonderTileType.GROUND);
  b.addTalkingFlower(6, 13, '前方变态快慢刀火海！别被慢拖蓄力骗了起跳节奏！', '全员暴走！节奏与快慢刀火力全开！');
  b.addDashPad(10, 13, 13);
  b.addFireBar(10, 9, {
    balls: 5,
    spacing: 20,
    angularSpeed: 2.1,
    arms: 1,
    mode: 'surge',
    cyclePeriod: 2.2,
    slowMult: 0.25,
    fastMult: 2.5,
    surgeRatio: 0.34,
    startAngle: 0.3,
  });
  b.addSpecial(12, 9, WonderTileType.QUESTION, 'coin');
  b.addSpecial(13, 9, WonderTileType.QUESTION, 'elephant');
  b.addFireBar(14, 9, { balls: 6, spacing: 21, angularSpeed: -1.85, arms: 1, startAngle: Math.PI });
  b.addBounceNote(16, 13);
  b.addBounceNote(17, 13);
  b.addCoinArc(16.5, 4, 7.2, 1.0);
  b.addFireBar(18, 13, {
    balls: 5,
    spacing: 20,
    angularSpeed: 2.0,
    arms: 1,
    mode: 'surge',
    cyclePeriod: 2.0,
    slowMult: 0.28,
    fastMult: 2.45,
    surgeRatio: 0.35,
    startAngle: -0.6,
  });
  b.addPipe(20, 11, 12, true);
  b.addBounceNote(24, 13);

  // 5 格深渊上空藏第 1 枚 10 紫花币 + 下层双臂风车封锁低空偷渡
  b.addPurpleCoin(0, 26.5, 6.2);
  b.addFireBar(27, 11, { balls: 4, spacing: 20, angularSpeed: -2.25, arms: 2, startAngle: 0.4 });

  b.fillRect(30, 13, 44, 14, WonderTileType.GROUND);
  b.addFireBar(31, 10, { balls: 4, spacing: 20, angularSpeed: -2.2, arms: 1, startAngle: 1.9 });
  b.addFireBar(32, 13, {
    balls: 4,
    spacing: 19,
    angularSpeed: 2.2,
    arms: 1,
    mode: 'surge',
    cyclePeriod: 2.1,
    slowMult: 0.25,
    fastMult: 2.5,
    surgeRatio: 0.34,
    startAngle: 0.4,
  });
  b.addEnemy('hoppycat', 33, 13);
  b.fillRect(36, 10, 36, 12, WonderTileType.BRICK);
  b.addFireBar(36, 10, { balls: 5, spacing: 21, angularSpeed: 2.45, arms: 1, startAngle: 0 });
  b.addFireBar(36, 10, {
    balls: 3,
    spacing: 18,
    angularSpeed: -3.2,
    arms: 2,
    startAngle: Math.PI * 0.5,
    mountHard: false,
  });
  b.addEnemy('koopa', 38, 13);
  b.addDashPad(40, 42, 13);
  b.addFireBar(41, 8, {
    balls: 5,
    spacing: 21,
    angularSpeed: -2.6,
    arms: 1,
    mode: 'surge',
    cyclePeriod: 2.3,
    cyclePhase: 0.8,
    slowMult: 0.26,
    fastMult: 2.4,
    surgeRatio: 0.36,
    startAngle: Math.PI,
  });
  b.addBounceNote(43, 13);
  b.addBounceNote(44, 13);
  b.addCloudPlatform(46, 48, 9.5);
  b.addCoinArc(46, 3, 7.8);
  b.addFireBar(48, 7, {
    balls: 5,
    spacing: 20,
    angularSpeed: 2.0,
    arms: 1,
    mode: 'pendulum',
    cyclePeriod: 2.4,
    swingArc: 1.15,
    baseAngle: Math.PI * 0.5,
    startAngle: 0.4,
  });

  // === 2 区（cols 51..114）：18 根火杆（SMM2 1-1 Twist 极密火海长廊 + 红蓝反相节拍快慢刀）===
  b.fillRect(51, 13, 66, 14, WonderTileType.GROUND);
  b.addTalkingFlower(53, 13, '高密旋转火杆阵！同轴套娃×快慢刀×红蓝节拍！', '电光蓝紫快刀斩来啦！踩准拍点强行突围！');
  b.addFireBar(53, 8, {
    balls: 5,
    spacing: 20,
    angularSpeed: 2.2,
    arms: 1,
    mode: 'surge',
    cyclePeriod: 2.2,
    slowMult: 0.26,
    fastMult: 2.45,
    startAngle: 0.8,
  });
  b.addFireBar(55, 13, { balls: 5, spacing: 21, angularSpeed: 2.0, arms: 1, startAngle: Math.PI * 0.5 });
  b.addFireBar(55, 13, {
    balls: 4,
    spacing: 19,
    angularSpeed: -2.5,
    arms: 1,
    mode: 'surge',
    cyclePeriod: 2.1,
    cyclePhase: 0.6,
    slowMult: 0.28,
    fastMult: 2.3,
    startAngle: -0.6,
    mountHard: false,
  });
  // 前置教学段（下方极限密度火海走廊，预留 4 格起跳净空）
  b.addBeatRun(56, 58, 9, 'red');
  b.addFireBar(58, 13, {
    balls: 4,
    spacing: 20,
    angularSpeed: -2.3,
    arms: 1,
    mode: 'beat_shift',
    cyclePhase: 0,
    slowMult: 0.34,
    fastMult: 2.1,
    startAngle: 1.2,
  });
  b.addBeatRun(60, 62, 8, 'blue');
  b.addFireBar(60, 13, { balls: 5, spacing: 20, angularSpeed: -2.35, arms: 2, startAngle: 0 });
  b.addFireBar(62, 13, {
    balls: 5,
    spacing: 20,
    angularSpeed: 2.15,
    arms: 1,
    mode: 'surge',
    cyclePeriod: 2.3,
    cyclePhase: 1.0,
    slowMult: 0.24,
    fastMult: 2.5,
    startAngle: Math.PI * 0.7,
  });
  b.addSpecial(63, 9, WonderTileType.QUESTION, 'powerup');
  b.addFireBar(65, 10, { balls: 5, spacing: 21, angularSpeed: 2.6, arms: 1, startAngle: Math.PI });
  b.addFireBar(65, 10, {
    balls: 4,
    spacing: 18,
    angularSpeed: -2.9,
    arms: 2,
    startAngle: 0.4,
    mountHard: false,
  });
  b.addFireBar(67, 7, {
    balls: 4,
    spacing: 19,
    angularSpeed: -2.1,
    arms: 1,
    mode: 'pendulum',
    cyclePeriod: 2.2,
    swingArc: 1.05,
    baseAngle: Math.PI * 0.5,
  });

  // 深渊节拍接力桥（间隔 1 格 + 红蓝反相快慢刀压制）
  b.addBeatRun(68, 71, 12, 'red');
  b.addFireBar(70, 7, {
    balls: 5,
    spacing: 20,
    angularSpeed: 2.2,
    arms: 1,
    mode: 'beat_shift',
    cyclePhase: 0,
    slowMult: 0.32,
    fastMult: 2.2,
    startAngle: -0.4,
  });
  b.addBeatRun(73, 76, 11, 'blue');
  b.addFireBar(75, 7, {
    balls: 5,
    spacing: 20,
    angularSpeed: -2.1,
    arms: 1,
    mode: 'beat_shift',
    cyclePhase: -1,
    slowMult: 0.32,
    fastMult: 2.2,
    startAngle: 0.4,
  });
  b.addBounceNote(78, 11);
  b.addBounceNote(79, 11);
  b.addFireBar(80, 7, {
    balls: 4,
    spacing: 20,
    angularSpeed: 2.4,
    arms: 2,
    mode: 'surge',
    cyclePeriod: 2.4,
    slowMult: 0.28,
    fastMult: 2.35,
    startAngle: 0.2,
  });
  b.addBeatRun(81, 84, 10, 'red');
  b.addFireBar(85, 7, {
    balls: 5,
    spacing: 20,
    angularSpeed: -2.2,
    arms: 1,
    mode: 'beat_shift',
    cyclePhase: 0,
    slowMult: 0.3,
    fastMult: 2.2,
    startAngle: 1.5,
  });
  b.addBeatRun(86, 89, 11, 'blue');
  b.addFireBar(88, 7, { balls: 5, spacing: 20, angularSpeed: 2.65, arms: 1, startAngle: 2.1 });

  // 中途安全绿石岛
  b.fillRect(91, 12, 95, 14, WonderTileType.GROUND);
  b.addPipe(92, 10, 11, true);
  b.addCloudPlatform(91, 94, 7.5);
  b.addCoinArc(91.5, 3, 6.2);
  b.addFireBar(95, 8, {
    balls: 4,
    spacing: 19,
    angularSpeed: -2.0,
    arms: 1,
    mode: 'pendulum',
    cyclePeriod: 2.3,
    swingArc: 1.1,
    baseAngle: Math.PI * 0.5,
  });

  b.addBeatRun(97, 100, 11, 'red');
  b.addFireBar(99, 7, {
    balls: 5,
    spacing: 20,
    angularSpeed: 2.3,
    arms: 1,
    mode: 'beat_shift',
    cyclePhase: -1,
    slowMult: 0.32,
    fastMult: 2.25,
    startAngle: -0.8,
  });
  b.addBeatRun(102, 105, 10, 'blue');
  b.addFireBar(103, 7, { balls: 6, spacing: 21, angularSpeed: -3.0, arms: 1, startAngle: 1.2 });
  b.addBounceNote(107, 11);
  b.addBounceNote(108, 11);
  b.addFireBar(109, 7, {
    balls: 5,
    spacing: 20,
    angularSpeed: 2.1,
    arms: 1,
    mode: 'surge',
    cyclePeriod: 2.3,
    slowMult: 0.25,
    fastMult: 2.5,
    startAngle: 0.6,
  });
  b.addBeatRun(110, 113, 11, 'red');

  // === 3 区（cols 115..154）：8 根火杆（垂直蹬墙烟囱 + 同轴 7+4 球快慢套娃 + 三叶风车）===
  b.fillRect(115, 13, 154, 14, WonderTileType.GROUND);
  b.addFireBar(117, 9, {
    balls: 5,
    spacing: 20,
    angularSpeed: 2.2,
    arms: 1,
    mode: 'surge',
    cyclePeriod: 2.2,
    slowMult: 0.28,
    fastMult: 2.4,
    startAngle: 0.2,
  });
  b.addBounceNote(118, 13);
  b.fillRect(120, 8, 121, 12, WonderTileType.HARD);
  b.addCloudPlatform(122, 123, 10.5);
  b.addCloudPlatform(124, 125, 8.0);
  b.fillRect(126, 7, 127, 12, WonderTileType.HARD);
  b.addFireBar(127, 7, { balls: 5, spacing: 20, angularSpeed: 2.3, arms: 1, startAngle: Math.PI * 0.5 });
  b.addCloudPlatform(122, 125, 5.2);
  b.addPurpleCoin(1, 123.5, 3.6);
  b.addCloudPlatform(129, 131, 9.5);
  b.addFireBar(132, 13, {
    balls: 5,
    spacing: 20,
    angularSpeed: -2.35,
    arms: 1,
    mode: 'surge',
    cyclePeriod: 2.1,
    slowMult: 0.26,
    fastMult: 2.45,
    startAngle: -0.5,
  });

  b.addBulrush(135, 13, false, 3);
  b.addFireBar(137, 13, { balls: 7, spacing: 21, angularSpeed: -1.65, arms: 1, startAngle: 0.8 });
  b.addFireBar(137, 13, {
    balls: 4,
    spacing: 20,
    angularSpeed: 2.5,
    arms: 1,
    mode: 'surge',
    cyclePeriod: 2.0,
    cyclePhase: 0.5,
    slowMult: 0.25,
    fastMult: 2.5,
    startAngle: -1.2,
    mountHard: false,
  });
  b.addEnemy('hoppycat', 140, 13);
  b.addFireBar(141, 9, {
    balls: 5,
    spacing: 20,
    angularSpeed: 2.0,
    arms: 1,
    mode: 'pendulum',
    cyclePeriod: 2.4,
    swingArc: 1.1,
    baseAngle: Math.PI * 0.5,
  });
  b.addSpecial(143, 9, WonderTileType.QUESTION, 'powerup');
  b.addFireBar(144, 13, { balls: 4, spacing: 20, angularSpeed: 2.75, arms: 3, startAngle: 0 });
  b.addFireBar(147, 13, {
    balls: 4,
    spacing: 19,
    angularSpeed: -2.2,
    arms: 1,
    mode: 'surge',
    cyclePeriod: 2.3,
    cyclePhase: 0.9,
    slowMult: 0.26,
    fastMult: 2.45,
    startAngle: 1.0,
  });
  b.addTalkingFlower(151, 13, '存盘啦！前面惊奇花将让快慢刀与三叶风车全员狂飙！', '冲起来吧！看清同轴风车与快刀蓝光残影！');

  // === 4 区（cols 155..213）：8 根火杆（惊奇花触发 节拍微重狂欢 + 活水管深渊三叶快慢车）===
  b.fillRect(155, 13, 182, 14, WonderTileType.GROUND);
  b.addDashPad(160, 165, 13);
  b.addFireBar(161, 9, {
    balls: 5,
    spacing: 20,
    angularSpeed: 2.25,
    arms: 1,
    mode: 'surge',
    cyclePeriod: 2.1,
    slowMult: 0.28,
    fastMult: 2.35,
    startAngle: 0.4,
  });
  b.addBulrush(163, 13, true, 16);
  b.addFireBar(166, 10, { balls: 5, spacing: 21, angularSpeed: -2.75, arms: 1, startAngle: 1.5 });
  b.fillRect(170, 9, 171, 12, WonderTileType.BRICK);
  b.addCloudPlatform(168, 172, 7.5);
  b.addFireBar(173, 13, {
    balls: 5,
    spacing: 20,
    angularSpeed: 2.1,
    arms: 2,
    mode: 'beat_shift',
    cyclePhase: 0,
    slowMult: 0.34,
    fastMult: 2.15,
    startAngle: 0.3,
  });
  b.addFireBar(175, 13, { balls: 5, spacing: 21, angularSpeed: 2.45, arms: 2, startAngle: 0.4 });
  b.fillRect(178, 9, 179, 12, WonderTileType.BRICK);
  b.addCloudPlatform(176, 180, 7.5);
  b.addFireBar(180, 13, {
    balls: 5,
    spacing: 20,
    angularSpeed: -2.4,
    arms: 1,
    mode: 'surge',
    cyclePeriod: 2.2,
    cyclePhase: 0.7,
    slowMult: 0.25,
    fastMult: 2.4,
    startAngle: 0.9,
  });

  // 微重深渊：交错蠕动活水管 + 回马枪 + 双臂大风车 + 三叶快慢车
  b.addMovingPipe(184.5, 11.5, 183.2, 188.5, 45, 12, 2.0, 0);
  b.addFireBar(187, 6, {
    balls: 5,
    spacing: 20,
    angularSpeed: 2.1,
    arms: 1,
    mode: 'pendulum',
    cyclePeriod: 2.4,
    swingArc: 1.15,
    baseAngle: Math.PI * 0.5,
  });
  b.addFireBar(192, 7, { balls: 6, spacing: 21, angularSpeed: -1.95, arms: 2, startAngle: 0.2 });
  b.addMovingPipe(194.5, 10.5, 193.0, 199.0, -48, 12, 2.2, 1.8);
  b.addBounceNote(201, 10);
  b.addBounceNote(202, 10);
  b.addPurpleCoin(2, 201.5, 5.0);
  b.addFireBar(203, 6, {
    balls: 5,
    spacing: 20,
    angularSpeed: 2.0,
    arms: 3,
    mode: 'surge',
    cyclePeriod: 2.5,
    cyclePhase: 0.4,
    slowMult: 0.3,
    fastMult: 2.1,
    startAngle: 0.5,
  });
  b.addMovingPipe(205.5, 11.2, 204.2, 210.5, 44, 11, 2.0, 3.2);

  // === 5 区（cols 214..295）：11 根火杆（三连地火快慢海 + 节拍反相三连 + 终盘同轴双大风车）===
  b.fillRect(214, 13, 232, 14, WonderTileType.GROUND);
  b.addFireBar(217, 13, {
    balls: 5,
    spacing: 20,
    angularSpeed: 2.2,
    arms: 1,
    mode: 'surge',
    cyclePeriod: 2.1,
    slowMult: 0.25,
    fastMult: 2.45,
    startAngle: 0.3,
  });
  b.addEnemy('koopa', 219, 13);
  b.addFireBar(221, 13, { balls: 6, spacing: 21, angularSpeed: 2.95, arms: 1, startAngle: 0 });
  b.addEnemy('hoppycat', 224, 13);
  b.addFireBar(224, 13, {
    balls: 5,
    spacing: 20,
    angularSpeed: -2.1,
    arms: 2,
    mode: 'surge',
    cyclePeriod: 2.3,
    cyclePhase: 0.8,
    slowMult: 0.28,
    fastMult: 2.35,
    startAngle: 1.1,
  });
  b.addDashPad(227, 231, 13);
  b.addFireBar(228, 9, {
    balls: 6,
    spacing: 20,
    angularSpeed: -3.1,
    arms: 1,
    mode: 'surge',
    cyclePeriod: 2.2,
    slowMult: 0.32,
    fastMult: 2.2,
    startAngle: 2.4,
  });

  b.addBeatRun(234, 237, 12, 'red');
  b.addFireBar(236, 7, {
    balls: 5,
    spacing: 20,
    angularSpeed: 2.25,
    arms: 1,
    mode: 'beat_shift',
    cyclePhase: 0,
    slowMult: 0.3,
    fastMult: 2.25,
    startAngle: 0.6,
  });
  b.addBeatRun(239, 242, 11, 'blue');
  b.addFireBar(242, 7, {
    balls: 5,
    spacing: 20,
    angularSpeed: -2.4,
    arms: 1,
    mode: 'beat_shift',
    cyclePhase: -1,
    slowMult: 0.3,
    fastMult: 2.25,
    startAngle: -0.9,
  });
  b.addBounceNote(244, 11);
  b.addBounceNote(245, 11);
  b.addBeatRun(247, 250, 10, 'red');
  b.addFireBar(249, 7, { balls: 6, spacing: 20, angularSpeed: 2.75, arms: 1, startAngle: 0.9 });
  b.addBeatRun(252, 255, 11, 'blue');
  b.addFireBar(255, 7, {
    balls: 5,
    spacing: 20,
    angularSpeed: -2.1,
    arms: 1,
    mode: 'pendulum',
    cyclePeriod: 2.3,
    swingArc: 1.1,
    baseAngle: Math.PI * 0.5,
  });
  b.addBeatRun(257, 260, 12, 'red');
  b.addCloudPlatform(256, 261, 8.5);
  b.addCoinArc(256.5, 4, 7.1);

  b.fillRect(263, 13, cols - 1, 14, WonderTileType.GROUND);
  b.addFireBar(265, 13, {
    balls: 5,
    spacing: 20,
    angularSpeed: 2.3,
    arms: 1,
    mode: 'surge',
    cyclePeriod: 2.0,
    slowMult: 0.26,
    fastMult: 2.5,
    startAngle: 1.4,
  });
  b.addFireBar(269, 13, { balls: 7, spacing: 21, angularSpeed: -2.1, arms: 2, startAngle: 0 });
  b.addFireBar(269, 13, {
    balls: 4,
    spacing: 19,
    angularSpeed: 2.5,
    arms: 2,
    mode: 'surge',
    cyclePeriod: 2.2,
    cyclePhase: 0.6,
    slowMult: 0.28,
    fastMult: 2.45,
    startAngle: Math.PI * 0.25,
    mountHard: false,
  });
  b.addTalkingFlower(271, 13, '惊人的身手！冲过最后的快慢双风车火海就是终点！', '惊奇种子到手！全速登上巅峰吧！');
  b.addStairAsc(273, 7);
  const flagCol = 284;
  b.addFlagpole(flagCol, 3, 12);
  const castleCol = 288;

  return {
    index: 3,
    id: 'SP-1',
    title: '惊奇终极试炼',
    theme: 'special',
    cols,
    rows: b.rows,
    tiles: b.tiles,
    specialBlocks: b.specialBlocks,
    startX: 3 * TILE,
    startY: 13 * TILE - 34,
    initialTime: 500,
    flagCol,
    flagTopRow: 3,
    flagBaseRow: 12,
    castleCol,
    castleDoorX: (castleCol + 1) * TILE + 12,
    wonderEffect: 'rhythm_frenzy',
    wonderFlower: { x: 156 * TILE, y: 11.8 * TILE, collected: false, pulse: 0 },
    wonderSeed: { x: 266 * TILE, y: 11.8 * TILE, collected: false },
    checkpoint: { x: 148 * TILE, y: 13 * TILE, activated: false },
    purpleCoins: b.purpleCoins,
    worldCoins: b.worldCoins,
    talkingFlowers: b.talkingFlowers,
    movingPipes: b.movingPipes,
    fireBars: b.fireBars,
    enemies: b.enemies,
  };
}

/**
 * 创建指定索引的 Switch《惊奇》关卡深拷贝
 * (0 -> W1-1 水管广场, 1 -> W1-2 奔牛峡谷, 2 -> W4-1 星夜重力塔, 3 -> SP-1 惊奇终极试炼)
 */
export function createWonderLevel(levelIndex: number): WonderLevelData {
  switch (levelIndex) {
    case 1:
      return buildWonder12();
    case 2:
      return buildWonder41();
    case 3:
      return buildWonderSpecial1();
    default:
      return buildWonder11();
  }
}
