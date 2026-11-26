import { TILE } from './constants';
import {
  BlockContent,
  EnemyEntity,
  FirebarEntity,
  LevelData,
  MovingPlatform,
  SceneryProp,
  SpecialBlockInfo,
  TileType,
} from './types';

export function tileKey(col: number, row: number): string {
  return `${col},${row}`;
}

class LevelBuilder {
  readonly cols: number;
  readonly rows = 15;
  readonly tiles: Uint8Array;
  readonly specialBlocks = new Map<string, SpecialBlockInfo>();
  readonly enemies: EnemyEntity[] = [];
  readonly firebars: FirebarEntity[] = [];
  readonly movingPlatforms: MovingPlatform[] = [];
  readonly scenery: SceneryProp[] = [];
  private nextEnemyId = 1;

  constructor(cols: number) {
    this.cols = cols;
    this.tiles = new Uint8Array(cols * this.rows);
  }

  set(col: number, row: number, t: TileType): void {
    if (col < 0 || col >= this.cols || row < 0 || row >= this.rows) return;
    this.tiles[row * this.cols + col] = t;
  }

  fillRect(c1: number, r1: number, c2: number, r2: number, t: TileType): void {
    for (let r = r1; r <= r2; r++) {
      for (let c = c1; c <= c2; c++) {
        this.set(c, r, t);
      }
    }
  }

  clearRect(c1: number, r1: number, c2: number, r2: number): void {
    this.fillRect(c1, r1, c2, r2, TileType.EMPTY);
  }

  addSpecial(
    col: number,
    row: number,
    tile: TileType.QUESTION | TileType.BRICK | TileType.HIDDEN,
    content: BlockContent,
    remainingHits = 1
  ): void {
    this.set(col, row, tile);
    this.specialBlocks.set(tileKey(col, row), { content, remainingHits });
  }

  addPipe(col: number, topRow: number, bottomRow = 12, hasPiranha = false): void {
    this.set(col, topRow, TileType.PIPE_TL);
    this.set(col + 1, topRow, TileType.PIPE_TR);
    for (let r = topRow + 1; r <= bottomRow; r++) {
      this.set(col, r, TileType.PIPE_BL);
      this.set(col + 1, r, TileType.PIPE_BR);
    }
    if (hasPiranha) {
      const pipeTopY = topRow * TILE;
      this.enemies.push({
        id: this.nextEnemyId++,
        kind: 'piranha',
        x: col * TILE + 8,
        y: pipeTopY,
        vx: 0,
        vy: 0,
        w: 14,
        h: 22,
        alive: true,
        active: true,
        squishTimer: 0,
        facing: -1,
        animTimer: 0,
        piranhaBaseY: pipeTopY,
        piranhaOffset: 24,
        piranhaPhase: 'hidden',
        piranhaTimer: 0.7,
      });
    }
  }

  addStairAsc(startCol: number, height: number, baseRow = 12): void {
    for (let i = 0; i < height; i++) {
      for (let h = 0; h <= i; h++) {
        this.set(startCol + i, baseRow - h, TileType.HARD);
      }
    }
  }

  addStairDesc(startCol: number, height: number, baseRow = 12): void {
    for (let i = 0; i < height; i++) {
      const hMax = height - 1 - i;
      for (let h = 0; h <= hMax; h++) {
        this.set(startCol + i, baseRow - h, TileType.HARD);
      }
    }
  }

  addFlagpole(col: number, topRow = 2, baseRow = 12): void {
    this.set(col, baseRow, TileType.HARD);
    this.set(col, topRow, TileType.FLAG_TOP);
    for (let r = topRow + 1; r < baseRow; r++) {
      this.set(col, r, TileType.FLAG_POLE);
    }
  }

  addEnemy(kind: 'goomba' | 'koopa', col: number, groundRow = 13): void {
    const h = kind === 'koopa' ? 22 : 16;
    this.enemies.push({
      id: this.nextEnemyId++,
      kind,
      x: col * TILE,
      y: groundRow * TILE - h,
      vx: 0,
      vy: 0,
      w: 14,
      h,
      alive: true,
      active: false,
      squishTimer: 0,
      shellState: undefined,
      facing: -1,
      animTimer: 0,
    });
  }

  /** 添加 1-4 熔岩池（填充至屏幕底行） */
  addLavaPit(c1: number, c2: number, topRow = 13): void {
    this.clearRect(c1, topRow, c2, 14);
    this.fillRect(c1, topRow, c2, 14, TileType.LAVA);
  }

  /** 添加旋转火焰棒（中心轴通常锚定在砖/硬石块中心） */
  addFirebar(
    col: number,
    row: number,
    balls = 5,
    angularSpeed = 1.65,
    initialAngle = 0
  ): void {
    this.firebars.push({
      id: this.nextEnemyId++,
      pivotX: col * TILE + TILE / 2,
      pivotY: row * TILE + TILE / 2,
      balls,
      spacing: 8,
      angle: initialAngle,
      angularSpeed,
    });
  }

  /** 添加 8-3 锤子兄弟（支持双层砖台纵跳与定时抛锤） */
  addHammerBro(col: number, groundRow = 13, patrolHalfCols = 2.5): void {
    const x = col * TILE;
    const h = 24;
    this.enemies.push({
      id: this.nextEnemyId++,
      kind: 'hammer_bro',
      x,
      y: groundRow * TILE - h,
      vx: 0,
      vy: 0,
      w: 16,
      h,
      alive: true,
      active: false,
      squishTimer: 0,
      facing: -1,
      animTimer: 0,
      patrolMinX: Math.max(TILE, (col - patrolHalfCols) * TILE),
      patrolMaxX: Math.min((this.cols - 2) * TILE, (col + patrolHalfCols) * TILE),
      throwTimer: 0.9,
      jumpTimer: 1.8,
      dropThroughTimer: 0,
    });
  }

  /** 添加 1-4 关底铁桥库巴 Boss */
  addBowser(col: number, bridgeRow = 10, patrolMinCol = 133, patrolMaxCol = 141): void {
    const h = 30;
    this.enemies.push({
      id: this.nextEnemyId++,
      kind: 'bowser',
      x: col * TILE,
      y: bridgeRow * TILE - h,
      vx: 0,
      vy: 0,
      w: 26,
      h,
      alive: true,
      active: false,
      squishTimer: 0,
      facing: -1,
      animTimer: 0,
      hp: 5,
      patrolMinX: patrolMinCol * TILE,
      patrolMaxX: patrolMaxCol * TILE,
      throwTimer: 1.4,
      jumpTimer: 1.9,
    });
  }
}

/**
 * 构建经典 World 1-1（地上晴空关卡，212×15 瓦片）
 */
function buildWorld11(): LevelData {
  const cols = 212;
  const b = new LevelBuilder(cols);

  // 1. 地面与 3 处经典深坑
  b.fillRect(0, 13, cols - 1, 14, TileType.GROUND);
  b.clearRect(69, 13, 70, 14);
  b.clearRect(86, 13, 88, 14);
  b.clearRect(153, 13, 154, 14);

  // 2. 起手砖块与问号组合（首块道具 ? 出蘑菇/火焰花）
  b.addSpecial(16, 9, TileType.QUESTION, 'coin');
  b.set(20, 9, TileType.BRICK);
  b.addSpecial(21, 9, TileType.QUESTION, 'powerup');
  b.set(22, 9, TileType.BRICK);
  b.addSpecial(23, 9, TileType.QUESTION, 'coin');
  b.set(24, 9, TileType.BRICK);
  b.addSpecial(22, 5, TileType.QUESTION, 'coin');

  // 3. 四根高度递进的经典绿色水管（第 3 根含定时食人花）
  b.addPipe(28, 11);
  b.addPipe(38, 10);
  b.addPipe(46, 9, 12, true);
  b.addPipe(57, 9);

  // 4. 经典隐藏 1-UP 绿蘑菇砖块彩蛋
  b.addSpecial(64, 8, TileType.HIDDEN, 'oneup');

  // 5. 深坑后中段砖群、高空双层走廊与多连击顶砖
  b.set(77, 9, TileType.BRICK);
  b.addSpecial(78, 9, TileType.QUESTION, 'powerup');
  b.set(79, 9, TileType.BRICK);

  b.fillRect(80, 5, 87, 5, TileType.BRICK);
  b.fillRect(91, 5, 93, 5, TileType.BRICK);
  b.addSpecial(94, 5, TileType.QUESTION, 'coin');
  b.addSpecial(94, 9, TileType.BRICK, 'multi_coin', 6);

  b.set(100, 9, TileType.BRICK);
  b.addSpecial(101, 9, TileType.BRICK, 'coin');

  b.addSpecial(106, 9, TileType.QUESTION, 'coin');
  b.addSpecial(109, 9, TileType.QUESTION, 'coin');
  b.addSpecial(109, 5, TileType.QUESTION, 'powerup');
  b.addSpecial(112, 9, TileType.QUESTION, 'coin');

  b.set(118, 9, TileType.BRICK);
  b.fillRect(121, 5, 123, 5, TileType.BRICK);

  b.set(128, 5, TileType.BRICK);
  b.addSpecial(129, 5, TileType.QUESTION, 'coin');
  b.addSpecial(130, 5, TileType.QUESTION, 'coin');
  b.set(131, 5, TileType.BRICK);
  b.fillRect(129, 9, 130, 9, TileType.BRICK);

  // 6. 经典对称金字塔阶梯与深坑
  b.addStairAsc(134, 4);
  b.addStairDesc(140, 4);

  b.addStairAsc(148, 4);
  b.fillRect(152, 9, 152, 12, TileType.HARD);
  b.addStairDesc(155, 4);

  // 7. 末段水管、砖块与 8 级终极冲刺台阶
  b.addPipe(163, 11);
  b.set(168, 9, TileType.BRICK);
  b.set(169, 9, TileType.BRICK);
  b.addSpecial(170, 9, TileType.QUESTION, 'coin');
  b.set(171, 9, TileType.BRICK);
  b.addPipe(179, 11);

  b.addStairAsc(181, 8);
  b.fillRect(189, 5, 189, 12, TileType.HARD);

  // 8. 终点旗杆与城堡
  const flagCol = 198;
  b.addFlagpole(flagCol, 2, 12);
  const castleCol = 202;

  // 9. 经典敌人编排（含板栗仔队列与绿乌龟）
  b.addEnemy('goomba', 22, 13);
  b.addEnemy('goomba', 40, 13);
  b.addEnemy('goomba', 51, 13);
  b.addEnemy('goomba', 52.5, 13);
  b.addEnemy('goomba', 80, 5);
  b.addEnemy('goomba', 82, 5);
  b.addEnemy('goomba', 97, 13);
  b.addEnemy('goomba', 98.5, 13);
  b.addEnemy('koopa', 107, 13);
  b.addEnemy('goomba', 114, 13);
  b.addEnemy('goomba', 115.5, 13);
  b.addEnemy('goomba', 124, 13);
  b.addEnemy('goomba', 125.5, 13);
  b.addEnemy('goomba', 128.5, 13);
  b.addEnemy('goomba', 130, 13);
  b.addEnemy('goomba', 174, 13);
  b.addEnemy('goomba', 175.5, 13);

  // 10. 远景云朵、山丘与灌木装饰（以 48 格为周期循环）
  for (let base = 0; base < cols - 12; base += 48) {
    b.scenery.push({ kind: 'hill', x: (base + 0) * TILE, y: 13 * TILE, size: 2 });
    b.scenery.push({ kind: 'bush', x: (base + 11.5) * TILE, y: 13 * TILE, size: 3 });
    b.scenery.push({ kind: 'hill', x: (base + 16) * TILE, y: 13 * TILE, size: 1 });
    b.scenery.push({ kind: 'bush', x: (base + 23.5) * TILE, y: 13 * TILE, size: 1 });
    b.scenery.push({ kind: 'bush', x: (base + 41.5) * TILE, y: 13 * TILE, size: 2 });

    b.scenery.push({ kind: 'cloud', x: (base + 8.5) * TILE, y: 3.2 * TILE, size: 1 });
    b.scenery.push({ kind: 'cloud', x: (base + 19.5) * TILE, y: 2.2 * TILE, size: 1 });
    b.scenery.push({ kind: 'cloud', x: (base + 27.5) * TILE, y: 3.2 * TILE, size: 3 });
    b.scenery.push({ kind: 'cloud', x: (base + 36.5) * TILE, y: 2.2 * TILE, size: 2 });
  }

  return {
    id: '1-1',
    worldLabel: '1-1',
    theme: 'overworld',
    cols,
    rows: b.rows,
    tiles: b.tiles,
    specialBlocks: b.specialBlocks,
    startX: 3 * TILE,
    startY: 13 * TILE - 16,
    goalType: 'flagpole',
    flagCol,
    flagTopRow: 2,
    flagBaseRow: 12,
    castleCol,
    castleDoorX: (castleCol + 2) * TILE + 8,
    enemies: b.enemies,
    firebars: b.firebars,
    movingPlatforms: b.movingPlatforms,
    scenery: b.scenery,
  };
}

/**
 * 构建经典 World 1-2（地下洞穴关卡，含青蓝天花板、双移动升降平台与地下水管，176×15 瓦片）
 */
function buildWorld12(): LevelData {
  const cols = 176;
  const b = new LevelBuilder(cols);

  // 1. 地下地面与 4 处深渊
  b.fillRect(0, 13, cols - 1, 14, TileType.GROUND);
  b.clearRect(79, 13, 81, 14);
  b.clearRect(89, 13, 91, 14);
  b.clearRect(120, 13, 122, 14);
  b.clearRect(135, 13, 149, 14); // 经典双垂直移动平台深渊

  // 2. 地下青蓝砖天花板（位于第 2 行，完整避开顶部 NES HUD 区域，入口与终点处敞开）
  b.fillRect(6, 2, 155, 2, TileType.BRICK);

  // 3. 开局经典 5 连问号砖（第 1 块必出蘑菇/火焰花）
  b.addSpecial(10, 9, TileType.QUESTION, 'powerup');
  b.addSpecial(11, 9, TileType.QUESTION, 'coin');
  b.addSpecial(12, 9, TileType.QUESTION, 'coin');
  b.addSpecial(13, 9, TileType.QUESTION, 'coin');
  b.addSpecial(14, 9, TileType.QUESTION, 'coin');

  // 4. 经典高低错落硬石柱台阶
  b.fillRect(17, 12, 17, 12, TileType.HARD);
  b.fillRect(19, 11, 19, 12, TileType.HARD);
  b.fillRect(21, 10, 21, 12, TileType.HARD);
  b.fillRect(23, 9, 23, 12, TileType.HARD);
  b.fillRect(25, 9, 25, 12, TileType.HARD);
  b.fillRect(27, 10, 27, 12, TileType.HARD);
  b.fillRect(29, 11, 29, 12, TileType.HARD);

  // 5. 地下连环多顶金币砖与上层暗道砖群
  b.addSpecial(29, 7, TileType.BRICK, 'multi_coin', 5);
  b.fillRect(39, 9, 43, 9, TileType.BRICK);
  b.fillRect(41, 5, 42, 8, TileType.BRICK);
  b.addSpecial(45, 9, TileType.HIDDEN, 'oneup');

  // 6. 中段大砖块腔室（含高空可穿行砖顶通道）
  b.fillRect(52, 5, 58, 5, TileType.BRICK);
  b.fillRect(52, 9, 55, 9, TileType.BRICK);
  b.addSpecial(56, 9, TileType.QUESTION, 'powerup');
  b.set(57, 9, TileType.BRICK);

  b.fillRect(63, 6, 68, 6, TileType.BRICK);
  b.fillRect(63, 10, 68, 10, TileType.BRICK);
  b.addSpecial(69, 6, TileType.QUESTION, 'coin');
  b.fillRect(72, 9, 76, 9, TileType.BRICK);

  // 7. 越过两处小沟后的地下大通道
  b.fillRect(83, 8, 86, 8, TileType.BRICK);
  b.addSpecial(84, 8, TileType.QUESTION, 'coin');
  b.addSpecial(85, 8, TileType.QUESTION, 'coin');

  // 8. 地下三连经典水管（第 1、2 根带食人花）
  b.addPipe(102, 10, 12, true);
  b.addPipe(108, 9, 12, true);
  b.addPipe(114, 11, 12, false);

  b.addSpecial(125, 9, TileType.QUESTION, 'powerup');
  b.fillRect(126, 9, 130, 9, TileType.BRICK);

  // 9. 双垂直往复升降移动平台飞跃深渊 (col 135..149)
  b.movingPlatforms.push(
    {
      x: 138 * TILE,
      y: 11 * TILE,
      w: 40,
      h: 8,
      minY: 5.5 * TILE,
      maxY: 12.2 * TILE,
      vy: -42,
    },
    {
      x: 143.5 * TILE,
      y: 7 * TILE,
      w: 40,
      h: 8,
      minY: 5.5 * TILE,
      maxY: 12.2 * TILE,
      vy: 42,
    }
  );

  // 10. 冲出地下阶梯与终点旗杆城堡
  b.addStairAsc(151, 5);
  b.fillRect(156, 8, 156, 12, TileType.HARD);

  const flagCol = 163;
  b.addFlagpole(flagCol, 2, 12);
  const castleCol = 167;

  // 11. 地下怪物分布
  b.addEnemy('goomba', 15, 13);
  b.addEnemy('goomba', 16.5, 13);
  b.addEnemy('goomba', 33, 13);
  b.addEnemy('koopa', 46, 13);
  b.addEnemy('goomba', 54, 9);
  b.addEnemy('goomba', 60, 13);
  b.addEnemy('goomba', 65, 13);
  b.addEnemy('koopa', 75, 13);
  b.addEnemy('goomba', 96, 13);
  b.addEnemy('goomba', 98, 13);
  b.addEnemy('koopa', 129, 13);
  b.addEnemy('goomba', 131, 13);

  return {
    id: '1-2',
    worldLabel: '1-2',
    theme: 'underground',
    cols,
    rows: b.rows,
    tiles: b.tiles,
    specialBlocks: b.specialBlocks,
    startX: 3 * TILE,
    startY: 13 * TILE - 16,
    goalType: 'flagpole',
    flagCol,
    flagTopRow: 2,
    flagBaseRow: 12,
    castleCol,
    castleDoorX: (castleCol + 2) * TILE + 8,
    enemies: b.enemies,
    firebars: b.firebars,
    movingPlatforms: b.movingPlatforms,
    scenery: [],
  };
}

/**
 * 构建经典 World 1-4（库巴熔岩城堡，含熔岩池、旋转火焰棒、铁桥库巴与斧头救奇诺比奥，162×15 瓦片）
 */
function buildWorld14(): LevelData {
  const cols = 162;
  const b = new LevelBuilder(cols);

  // 1. 城堡石地面与顶部石堡天花板（row 2~3 留出 row 0..1 HUD）
  b.fillRect(0, 13, cols - 1, 14, TileType.GROUND);
  b.fillRect(0, 2, cols - 1, 2, TileType.HARD);

  // 2. 开局石阶降落至熔岩前厅
  b.fillRect(0, 11, 7, 12, TileType.HARD);
  b.fillRect(8, 12, 11, 12, TileType.HARD);

  // 第 1 处熔岩池 + 首块 ? 道具砖（红蘑菇/火焰花）
  b.addLavaPit(18, 20, 13);
  b.addSpecial(24, 9, TileType.QUESTION, 'powerup');

  // 第 1 根顺时针旋转火棒（ anchored at 31, 11 石墩上）
  b.set(31, 11, TileType.HARD);
  b.set(31, 12, TileType.HARD);
  b.addFirebar(31, 11, 5, 1.55, 0.2);

  // 3. 连环熔岩与双层石廊火棒群
  b.addLavaPit(36, 38, 13);
  b.set(44, 12, TileType.HARD);
  b.addFirebar(44, 12, 5, -1.65, 1.4);

  b.addLavaPit(49, 51, 13);
  b.fillRect(54, 7, 60, 7, TileType.HARD);
  b.set(57, 7, TileType.HARD);
  b.addFirebar(57, 7, 5, 1.7, 2.8);

  b.addLavaPit(65, 67, 13);
  b.set(74, 11, TileType.HARD);
  b.set(74, 12, TileType.HARD);
  b.addFirebar(74, 11, 5, 1.6, 0.6);

  // 4. 中段隐藏砖彩蛋厅（顶出金币与补给道具）
  b.fillRect(82, 5, 93, 5, TileType.HARD);
  b.addSpecial(85, 9, TileType.HIDDEN, 'coin');
  b.addSpecial(88, 9, TileType.HIDDEN, 'powerup');
  b.addSpecial(91, 9, TileType.HIDDEN, 'coin');

  // 5. 后段石廊熔岩飞跃 + 压轴火棒
  b.addLavaPit(98, 100, 13);
  b.set(107, 12, TileType.HARD);
  b.addFirebar(107, 12, 5, -1.6, 2.1);
  b.addLavaPit(114, 116, 13);

  // 铁桥前高石台衔接（台阶平缓升到桥高 row 10）
  b.fillRect(122, 12, 129, 12, TileType.HARD);
  b.fillRect(125, 11, 129, 11, TileType.HARD);
  b.fillRect(128, 10, 129, 10, TileType.HARD);

  // 6. 终极库巴铁桥与金斧头机关 (cols 130..143 底部全是熔岩)
  b.addLavaPit(130, 143, 13);
  b.fillRect(130, 10, 142, 10, TileType.BRIDGE);
  // 桥上方石砖走廊（供跳过/绕过库巴用）
  b.fillRect(134, 6, 139, 6, TileType.HARD);

  const axeCol = 143;
  const axeRow = 9;
  b.set(axeCol, axeRow, TileType.AXE);

  // 铁桥后室：奇诺比奥迎接大厅
  b.fillRect(144, 11, cols - 1, 14, TileType.GROUND);
  b.fillRect(144, 3, cols - 1, 10, TileType.EMPTY);
  // 斧头正后方还原原版城堡隔墙（高 row 3..8），防止从上方石台跃下时飞越金斧头
  b.fillRect(144, 3, 144, 8, TileType.HARD);
  b.fillRect(144, 2, cols - 1, 2, TileType.HARD);

  // 7. Boss 库巴守桥
  b.addBowser(139, 10, 133, 141);

  return {
    id: '1-4',
    worldLabel: '1-4',
    theme: 'castle',
    cols,
    rows: b.rows,
    tiles: b.tiles,
    specialBlocks: b.specialBlocks,
    startX: 3 * TILE,
    startY: 11 * TILE - 16,
    initialTime: 300,
    goalType: 'axe',
    flagCol: axeCol,
    flagTopRow: 2,
    flagBaseRow: 10,
    castleCol: 148,
    castleDoorX: 150 * TILE,
    axeCol,
    axeRow,
    bridgeCols: [130, 142],
    bridgeRow: 10,
    toadX: 153 * TILE,
    toadY: 11 * TILE - 22,
    enemies: b.enemies,
    firebars: b.firebars,
    movingPlatforms: b.movingPlatforms,
    scenery: [],
  };
}

/**
 * 构建经典 World 8-1（300 秒限时极限长跑 + 高密度敌阵 + 微岛连跳深渊，204×15 瓦片）
 */
function buildWorld81(): LevelData {
  const cols = 204;
  const b = new LevelBuilder(cols);

  // 1. 远景装饰（山丘/灌木底线对齐地面 13 * TILE）
  b.scenery.push(
    { kind: 'hill', x: 16, y: 13 * TILE, size: 2 },
    { kind: 'cloud', x: 128, y: 40, size: 2 },
    { kind: 'bush', x: 260, y: 13 * TILE, size: 3 },
    { kind: 'cloud', x: 460, y: 52, size: 3 },
    { kind: 'hill', x: 640, y: 13 * TILE, size: 1 },
    { kind: 'cloud', x: 960, y: 40, size: 2 },
    { kind: 'hill', x: 1360, y: 13 * TILE, size: 2 },
    { kind: 'cloud', x: 1840, y: 44, size: 3 },
    { kind: 'bush', x: 2400, y: 13 * TILE, size: 2 }
  );

  // 2. 地面与多处连续深渊 / 微岛
  b.fillRect(0, 13, cols - 1, 14, TileType.GROUND);

  // 经典 8-1 深坑编排：宽坑 + 2 格微岛石柱连跳
  b.clearRect(34, 13, 36, 14); // 3 格坑
  b.clearRect(72, 13, 75, 14); // 4 格宽坑

  // 微岛连跳群 1：3 格坑 -> 2 格石岛 -> 4 格深渊
  b.clearRect(81, 13, 83, 14);
  b.fillRect(84, 12, 85, 14, TileType.HARD);
  b.clearRect(86, 13, 89, 14);

  // 微岛连跳群 2：4 格深渊 -> 2 格高岛 -> 4 格深渊 -> 2 格窄柱 -> 4 格深渊
  b.clearRect(120, 13, 123, 14);
  b.fillRect(124, 11, 125, 14, TileType.HARD);
  b.clearRect(126, 13, 129, 14);
  b.fillRect(130, 12, 131, 14, TileType.HARD);
  b.clearRect(132, 13, 135, 14);

  // 终点前惊险小沟
  b.clearRect(182, 13, 183, 14);

  // 3. 前段水管与隐藏 1-UP 彩蛋
  b.addPipe(20, 10, 12, true);
  b.addSpecial(25, 8, TileType.HIDDEN, 'oneup');
  b.addPipe(29, 9, 12, true);
  b.addPipe(42, 11, 12, false);

  // 4. 城墙石柱与高空补给砖（3 号砖出蘑菇/火焰花）
  b.fillRect(49, 11, 49, 12, TileType.HARD);
  b.fillRect(51, 9, 51, 12, TileType.HARD);
  b.fillRect(56, 9, 60, 9, TileType.BRICK);
  b.set(60, 5, TileType.BRICK);
  b.set(61, 5, TileType.BRICK);
  b.addSpecial(62, 5, TileType.BRICK, 'powerup');
  b.set(63, 5, TileType.BRICK);

  // 5. 后段管道与双层砖堡掩体
  b.addPipe(100, 10, 12, true);
  b.addPipe(108, 9, 12, true);
  b.fillRect(142, 9, 147, 9, TileType.BRICK);
  b.addSpecial(145, 9, TileType.QUESTION, 'powerup');
  b.addStairAsc(152, 4);
  b.addStairDesc(157, 4);

  // 6. 末段 8 级冲刺阶梯 + 断坑抓旗
  b.addStairAsc(174, 8);
  b.fillRect(181, 5, 181, 12, TileType.HARD);

  const flagCol = 190;
  b.addFlagpole(flagCol, 2, 12);
  const castleCol = 194;

  // 7. 高密度敌军编排
  b.addEnemy('koopa', 13, 13);
  b.addEnemy('goomba', 15, 13);
  b.addEnemy('goomba', 16.5, 13);
  b.addEnemy('goomba', 26, 13);
  b.addEnemy('goomba', 39, 13);
  b.addEnemy('koopa', 46, 13);
  b.addEnemy('goomba', 58, 9);
  b.addEnemy('goomba', 67, 13);
  b.addEnemy('goomba', 68.5, 13);
  b.addEnemy('koopa', 94, 13);
  b.addEnemy('goomba', 105, 13);
  b.addEnemy('goomba', 114, 13);
  b.addEnemy('koopa', 116, 13);
  b.addEnemy('goomba', 140, 13);
  b.addEnemy('koopa', 149, 13);
  b.addEnemy('goomba', 165, 13);
  b.addEnemy('goomba', 167, 13);
  b.addEnemy('koopa', 170, 13);

  return {
    id: '8-1',
    worldLabel: '8-1',
    theme: 'overworld',
    cols,
    rows: b.rows,
    tiles: b.tiles,
    specialBlocks: b.specialBlocks,
    startX: 3 * TILE,
    startY: 13 * TILE - 16,
    initialTime: 300,
    goalType: 'flagpole',
    flagCol,
    flagTopRow: 2,
    flagBaseRow: 12,
    castleCol,
    castleDoorX: (castleCol + 2) * TILE + 8,
    enemies: b.enemies,
    firebars: b.firebars,
    movingPlatforms: b.movingPlatforms,
    scenery: b.scenery,
  };
}

/**
 * 构建经典 World 8-3（城堡外墙与锤子兄弟弹幕决战，公认常规关难度巅峰，186×15 瓦片）
 */
function buildWorld83(): LevelData {
  const cols = 186;
  const b = new LevelBuilder(cols);

  b.scenery.push(
    { kind: 'hill', x: 24, y: 13 * TILE, size: 1 },
    { kind: 'cloud', x: 180, y: 42, size: 3 },
    { kind: 'cloud', x: 520, y: 36, size: 2 },
    { kind: 'hill', x: 860, y: 13 * TILE, size: 2 },
    { kind: 'cloud', x: 1320, y: 44, size: 3 },
    { kind: 'bush', x: 1700, y: 13 * TILE, size: 3 }
  );

  // 1. 地面与石墙坑洞
  b.fillRect(0, 13, cols - 1, 14, TileType.GROUND);
  b.clearRect(58, 13, 60, 14);
  b.clearRect(76, 13, 78, 14);
  b.clearRect(122, 13, 124, 14);
  b.clearRect(134, 13, 136, 14);
  b.clearRect(164, 13, 165, 14);

  // 2. 起手石墙掩体
  b.fillRect(12, 10, 14, 12, TileType.HARD);
  b.fillRect(20, 9, 25, 9, TileType.BRICK);
  b.addSpecial(22, 9, TileType.QUESTION, 'powerup');

  // 3. 第 1 组经典双层砖台锤子兄弟二人组（上层右数第 2 块藏蘑菇/火焰花）
  b.fillRect(35, 9, 44, 9, TileType.BRICK);
  b.fillRect(35, 5, 44, 5, TileType.BRICK);
  b.addSpecial(43, 5, TileType.BRICK, 'powerup');
  b.addHammerBro(38, 9, 2.5);
  b.addHammerBro(42, 5, 2.2);

  // 4. 中段石柱 + 食人花水管 + 独行锤子兄弟把守
  b.fillRect(50, 11, 51, 12, TileType.HARD);
  b.addPipe(64, 10, 12, true);
  b.addHammerBro(71, 13, 2.0);
  b.addPipe(82, 9, 12, true);
  b.fillRect(88, 11, 89, 12, TileType.HARD);

  // 5. 第 2 组双层砖台锤子兄弟二人组（上层左数第 2 块藏蘑菇/火焰花）
  b.fillRect(97, 9, 106, 9, TileType.BRICK);
  b.fillRect(97, 5, 106, 5, TileType.BRICK);
  b.addSpecial(98, 5, TileType.BRICK, 'powerup');
  b.addHammerBro(100, 9, 2.5);
  b.addHammerBro(104, 5, 2.2);

  // 6. 末段石堡与关底守门锤子兄弟
  b.addStairAsc(114, 4);
  b.addStairDesc(128, 4);
  b.fillRect(142, 9, 148, 9, TileType.BRICK);
  b.addHammerBro(145, 9, 2.2);

  // 7. 终极阶梯与悬空断桥抓旗
  b.addStairAsc(156, 8);
  b.fillRect(163, 5, 163, 12, TileType.HARD);

  const flagCol = 172;
  b.addFlagpole(flagCol, 2, 12);
  const castleCol = 176;

  // 8. 补充城墙守军（乌龟与板栗仔）
  b.addEnemy('goomba', 16, 13);
  b.addEnemy('koopa', 24, 13);
  b.addEnemy('goomba', 54, 13);
  b.addEnemy('koopa', 92, 13);
  b.addEnemy('goomba', 110, 13);
  b.addEnemy('koopa', 139, 13);
  b.addEnemy('goomba', 151, 13);

  return {
    id: '8-3',
    worldLabel: '8-3',
    theme: 'overworld',
    cols,
    rows: b.rows,
    tiles: b.tiles,
    specialBlocks: b.specialBlocks,
    startX: 3 * TILE,
    startY: 13 * TILE - 16,
    initialTime: 300,
    goalType: 'flagpole',
    flagCol,
    flagTopRow: 2,
    flagBaseRow: 12,
    castleCol,
    castleDoorX: (castleCol + 2) * TILE + 8,
    enemies: b.enemies,
    firebars: b.firebars,
    movingPlatforms: b.movingPlatforms,
    scenery: b.scenery,
  };
}

/**
 * 根据索引创建全新可玩的关卡深拷贝实例
 * (0 -> 1-1, 1 -> 1-2, 2 -> 1-4, 3 -> 8-1, 4 -> 8-3)
 */
export function createLevel(levelIndex: number): LevelData {
  switch (levelIndex) {
    case 1:
      return buildWorld12();
    case 2:
      return buildWorld14();
    case 3:
      return buildWorld81();
    case 4:
      return buildWorld83();
    default:
      return buildWorld11();
  }
}
