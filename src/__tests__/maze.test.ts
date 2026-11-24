import { describe, expect, it } from 'vitest';
import {
  CELL_SIZE,
  MAZE_COLS,
  MAZE_ROWS,
  resolveMazeDimensions,
  TANK_RADIUS,
  WALL_HALF_THICKNESS,
} from '../engine/constants';
import { distSqPointToSegment } from '../engine/math';
import {
  generateMaze,
  isMazeConnected,
  mergeCollinearWalls,
  pickSpawnPoints,
} from '../engine/maze';

/** 可复现伪随机数生成器（Mulberry32） */
function makeSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('随机迷宫生成与共线墙段合并', () => {
  it('生成的多个随机迷宫全部 100% 连通且尺寸正确', () => {
    for (let i = 1; i <= 20; i++) {
      const maze = generateMaze({ rng: makeSeededRng(i * 97) });
      expect(maze.cols).toBe(MAZE_COLS);
      expect(maze.rows).toBe(MAZE_ROWS);
      expect(maze.width).toBe(MAZE_COLS * CELL_SIZE);
      expect(maze.height).toBe(MAZE_ROWS * CELL_SIZE);
      expect(isMazeConnected(maze)).toBe(true);
    }
  });

  it('四周边界墙体严格闭合（4 条完整外边界）', () => {
    const maze = generateMaze({ rng: makeSeededRng(2026) });
    // 上边、下边、左边、右边每条连续外墙都应存在
    const hasTop = maze.walls.some(
      (w) => w.y1 === 0 && w.y2 === 0 && w.x1 === 0 && w.x2 === maze.width
    );
    const hasBottom = maze.walls.some(
      (w) =>
        w.y1 === maze.height &&
        w.y2 === maze.height &&
        w.x1 === 0 &&
        w.x2 === maze.width
    );
    const hasLeft = maze.walls.some(
      (w) => w.x1 === 0 && w.x2 === 0 && w.y1 === 0 && w.y2 === maze.height
    );
    const hasRight = maze.walls.some(
      (w) =>
        w.x1 === maze.width &&
        w.x2 === maze.width &&
        w.y1 === 0 &&
        w.y2 === maze.height
    );
    expect(hasTop).toBe(true);
    expect(hasBottom).toBe(true);
    expect(hasLeft).toBe(true);
    expect(hasRight).toBe(true);
  });

  it('共线相邻墙段正确合并为单条长线段', () => {
    const hWalls = [
      [true, true, true],
      [false, false, false],
    ];
    const vWalls = [
      [true, false, false, true],
    ];
    const merged = mergeCollinearWalls(hWalls, vWalls, 3, 1, 100);
    // 顶部 3 格合并成 1 条 [0, 300]，左右各 1 条垂直墙，共 3 条
    expect(merged).toHaveLength(3);
    expect(merged).toContainEqual({ x1: 0, y1: 0, x2: 300, y2: 0 });
  });

  it('挑选的 5 个出生点互不重叠且远离所有墙体', () => {
    const maze = generateMaze({ rng: makeSeededRng(888) });
    const spawns = pickSpawnPoints(maze, 5, makeSeededRng(888));
    expect(spawns).toHaveLength(5);

    const minClearanceSq = (TANK_RADIUS + WALL_HALF_THICKNESS) ** 2;
    for (let i = 0; i < spawns.length; i++) {
      const s = spawns[i];
      for (const w of maze.walls) {
        expect(distSqPointToSegment(s.x, s.y, w)).toBeGreaterThanOrEqual(
          minClearanceSq
        );
      }
      for (let j = i + 1; j < spawns.length; j++) {
        const d = Math.hypot(s.x - spawns[j].x, s.y - spawns[j].y);
        expect(d).toBeGreaterThan(TANK_RADIUS * 2);
      }
    }
  });

  it('resolveMazeDimensions 按人数自动扩缩且 14×9 超大地图下 12 车出生点安全不重叠', () => {
    expect(resolveMazeDimensions('auto', 5)).toEqual({
      cols: 9,
      rows: 6,
      width: 864,
      height: 576,
    });
    expect(resolveMazeDimensions('auto', 6)).toEqual({
      cols: 11,
      rows: 7,
      width: 1056,
      height: 672,
    });
    expect(resolveMazeDimensions('auto', 8)).toEqual({
      cols: 12,
      rows: 8,
      width: 1152,
      height: 768,
    });
    expect(resolveMazeDimensions('auto', 12)).toEqual({
      cols: 14,
      rows: 9,
      width: 1344,
      height: 864,
    });
    expect(resolveMazeDimensions('large', 3)).toEqual({
      cols: 12,
      rows: 8,
      width: 1152,
      height: 768,
    });

    const xlDims = resolveMazeDimensions('auto', 12);
    const largeMaze = generateMaze({
      cols: xlDims.cols,
      rows: xlDims.rows,
      rng: makeSeededRng(4242),
    });
    expect(isMazeConnected(largeMaze)).toBe(true);
    const spawns12 = pickSpawnPoints(largeMaze, 12, makeSeededRng(4242));
    expect(spawns12).toHaveLength(12);
    for (let i = 0; i < spawns12.length; i++) {
      for (let j = i + 1; j < spawns12.length; j++) {
        const d = Math.hypot(spawns12[i].x - spawns12[j].x, spawns12[i].y - spawns12[j].y);
        expect(d).toBeGreaterThan(TANK_RADIUS * 2);
      }
    }
  });
});
