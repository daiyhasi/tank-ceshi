import { LEVEL_ROWS, TILE } from './constants';
import {
  PurpleCoin,
  TalkingFlower,
  WonderBlockContent,
  WonderEnemy,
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
  private nextId = 1;

  constructor(cols: number) {
    this.cols = cols;
    this.tiles = new Uint8Array(cols * this.rows);
  }

  set(col: number, row: number, t: WonderTileType): void {
    if (col < 0 || col >= this.cols || row < 0 || row >= this.rows) return;
    this.tiles[row * this.cols + col] = t;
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
    enemies: b.enemies,
  };
}

/**
 * 创建指定索引的 Switch《惊奇》关卡深拷贝
 * (0 -> W1-1 水管广场, 1 -> W1-2 奔牛峡谷, 2 -> W4-1 星夜重力塔)
 */
export function createWonderLevel(levelIndex: number): WonderLevelData {
  switch (levelIndex) {
    case 1:
      return buildWonder12();
    case 2:
      return buildWonder41();
    default:
      return buildWonder11();
  }
}
