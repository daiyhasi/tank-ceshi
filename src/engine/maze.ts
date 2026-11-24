import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  CELL_SIZE,
  MAZE_BRAID_RATIO,
  MAZE_COLS,
  MAZE_ROWS,
  WALL_HALF_THICKNESS,
} from './constants';
import { MazeData, WallSegment } from './types';

export interface GenerateMazeOptions {
  cols?: number;
  rows?: number;
  cellSize?: number;
  braidRatio?: number;
  rng?: () => number;
}

/** 网格坐标 */
export interface GridCell {
  col: number;
  row: number;
}

/**
 * 随机整数 [0, max)
 */
function randInt(max: number, rng: () => number): number {
  return Math.floor(rng() * max);
}

/**
 * 原地 Fisher-Yates 洗牌
 */
function shuffle<T>(arr: T[], rng: () => number): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = randInt(i + 1, rng);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

/**
 * 生成随机连通迷宫（DFS 生成树 + 适度打通环路 + 共线墙段合并）
 */
export function generateMaze(options: GenerateMazeOptions = {}): MazeData {
  const cols = options.cols ?? MAZE_COLS;
  const rows = options.rows ?? MAZE_ROWS;
  const cellSize = options.cellSize ?? CELL_SIZE;
  const braidRatio = options.braidRatio ?? MAZE_BRAID_RATIO;
  const rng = options.rng ?? Math.random;

  // horizontalWalls[r][c]: 第 r 条水平网格线（r ∈ 0..rows）上，第 c 列（c ∈ 0..cols-1）是否存在墙
  const horizontalWalls: boolean[][] = Array.from({ length: rows + 1 }, () =>
    Array.from({ length: cols }, () => true)
  );
  // verticalWalls[r][c]: 第 r 行（r ∈ 0..rows-1）上，第 c 条垂直网格线（c ∈ 0..cols）是否存在墙
  const verticalWalls: boolean[][] = Array.from({ length: rows }, () =>
    Array.from({ length: cols + 1 }, () => true)
  );

  const visited: boolean[][] = Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => false)
  );

  // 使用显式栈进行随机化 DFS 生成完美迷宫（保证所有格子 100% 连通）
  const startCol = randInt(cols, rng);
  const startRow = randInt(rows, rng);
  const stack: GridCell[] = [{ col: startCol, row: startRow }];
  visited[startRow][startCol] = true;

  const dirs = [
    { dc: 0, dr: -1 }, // 上
    { dc: 1, dr: 0 }, // 右
    { dc: 0, dr: 1 }, // 下
    { dc: -1, dr: 0 }, // 左
  ];

  while (stack.length > 0) {
    const curr = stack[stack.length - 1];
    const candidates = shuffle([...dirs], rng).filter((d) => {
      const nc = curr.col + d.dc;
      const nr = curr.row + d.dr;
      return nc >= 0 && nc < cols && nr >= 0 && nr < rows && !visited[nr][nc];
    });

    if (candidates.length === 0) {
      stack.pop();
      continue;
    }

    const nextDir = candidates[0];
    const nc = curr.col + nextDir.dc;
    const nr = curr.row + nextDir.dr;

    // 拆掉两格之间的墙
    if (nextDir.dc === 1) {
      verticalWalls[curr.row][curr.col + 1] = false;
    } else if (nextDir.dc === -1) {
      verticalWalls[curr.row][curr.col] = false;
    } else if (nextDir.dr === 1) {
      horizontalWalls[curr.row + 1][curr.col] = false;
    } else if (nextDir.dr === -1) {
      horizontalWalls[curr.row][curr.col] = false;
    }

    visited[nr][nc] = true;
    stack.push({ col: nc, row: nr });
  }

  // 适度拆掉一部分剩余内部墙形成战术环路（避免死胡同过多导致卡位僵持）
  if (braidRatio > 0) {
    interface InternalWall {
      type: 'H' | 'V';
      r: number;
      c: number;
    }
    const internalWalls: InternalWall[] = [];

    for (let r = 1; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (horizontalWalls[r][c]) {
          internalWalls.push({ type: 'H', r, c });
        }
      }
    }
    for (let r = 0; r < rows; r++) {
      for (let c = 1; c < cols; c++) {
        if (verticalWalls[r][c]) {
          internalWalls.push({ type: 'V', r, c });
        }
      }
    }

    shuffle(internalWalls, rng);
    const removeCount = Math.floor(internalWalls.length * braidRatio);
    for (let i = 0; i < removeCount; i++) {
      const w = internalWalls[i];
      if (w.type === 'H') {
        horizontalWalls[w.r][w.c] = false;
      } else {
        verticalWalls[w.r][w.c] = false;
      }
    }
  }

  // 合并共线连续墙段，消除网格接缝导致的子弹幽灵 180° 反弹
  const walls: WallSegment[] = mergeCollinearWalls(
    horizontalWalls,
    verticalWalls,
    cols,
    rows,
    cellSize
  );

  return {
    cols,
    rows,
    cellSize,
    width: cols === MAZE_COLS && cellSize === CELL_SIZE ? ARENA_WIDTH : cols * cellSize,
    height: rows === MAZE_ROWS && cellSize === CELL_SIZE ? ARENA_HEIGHT : rows * cellSize,
    wallHalfThickness: WALL_HALF_THICKNESS,
    walls,
    horizontalWalls,
    verticalWalls,
  };
}

/**
 * 合并同一条水平/垂直网格线上的相邻墙段，输出最少数量的 WallSegment
 */
export function mergeCollinearWalls(
  horizontalWalls: boolean[][],
  verticalWalls: boolean[][],
  cols: number,
  rows: number,
  cellSize: number
): WallSegment[] {
  const walls: WallSegment[] = [];

  // 1. 扫描所有水平网格线
  for (let r = 0; r <= rows; r++) {
    const y = r * cellSize;
    let runStart: number | null = null;
    for (let c = 0; c <= cols; c++) {
      const hasWall = c < cols ? horizontalWalls[r][c] : false;
      if (hasWall && runStart === null) {
        runStart = c;
      } else if (!hasWall && runStart !== null) {
        walls.push({
          x1: runStart * cellSize,
          y1: y,
          x2: c * cellSize,
          y2: y,
        });
        runStart = null;
      }
    }
  }

  // 2. 扫描所有垂直网格线
  for (let c = 0; c <= cols; c++) {
    const x = c * cellSize;
    let runStart: number | null = null;
    for (let r = 0; r <= rows; r++) {
      const hasWall = r < rows ? verticalWalls[r][c] : false;
      if (hasWall && runStart === null) {
        runStart = r;
      } else if (!hasWall && runStart !== null) {
        walls.push({
          x1: x,
          y1: runStart * cellSize,
          x2: x,
          y2: r * cellSize,
        });
        runStart = null;
      }
    }
  }

  return walls;
}

/**
 * 列出指定网格的可直接通行邻居
 */
export function getOpenNeighbors(maze: MazeData, col: number, row: number): GridCell[] {
  const res: GridCell[] = [];
  if (row > 0 && !maze.horizontalWalls[row][col]) {
    res.push({ col, row: row - 1 });
  }
  if (row < maze.rows - 1 && !maze.horizontalWalls[row + 1][col]) {
    res.push({ col, row: row + 1 });
  }
  if (col > 0 && !maze.verticalWalls[row][col]) {
    res.push({ col: col - 1, row });
  }
  if (col < maze.cols - 1 && !maze.verticalWalls[row][col + 1]) {
    res.push({ col: col + 1, row });
  }
  return res;
}

/**
 * BFS 验证迷宫从 (0, 0) 到所有网格的连通性
 */
export function isMazeConnected(maze: MazeData): boolean {
  const total = maze.cols * maze.rows;
  const visited = new Uint8Array(total);
  const queue: GridCell[] = [{ col: 0, row: 0 }];
  visited[0] = 1;
  let head = 0;

  while (head < queue.length) {
    const curr = queue[head++];
    const neighbors = getOpenNeighbors(maze, curr.col, curr.row);
    for (const next of neighbors) {
      const idx = next.row * maze.cols + next.col;
      if (!visited[idx]) {
        visited[idx] = 1;
        queue.push(next);
      }
    }
  }

  return queue.length === total;
}

/**
 * 计算迷宫从指定起点到所有格子的最短步数矩阵
 */
function bfsDistances(maze: MazeData, startCol: number, startRow: number): Int32Array {
  const total = maze.cols * maze.rows;
  const dist = new Int32Array(total).fill(-1);
  const queue: GridCell[] = [{ col: startCol, row: startRow }];
  dist[startRow * maze.cols + startCol] = 0;
  let head = 0;

  while (head < queue.length) {
    const curr = queue[head++];
    const currDist = dist[curr.row * maze.cols + curr.col];
    const neighbors = getOpenNeighbors(maze, curr.col, curr.row);
    for (const next of neighbors) {
      const idx = next.row * maze.cols + next.col;
      if (dist[idx] === -1) {
        dist[idx] = currDist + 1;
        queue.push(next);
      }
    }
  }

  return dist;
}

export interface SpawnPoint {
  x: number;
  y: number;
  angle: number;
  col: number;
  row: number;
}

/**
 * 基于网格最短路距离做贪心最远点采样，挑选彼此分散的安全出生点
 */
export function pickSpawnPoints(
  maze: MazeData,
  count: number,
  rng: () => number = Math.random
): SpawnPoint[] {
  const total = maze.cols * maze.rows;
  const chosenIndices: number[] = [];

  // 第一个出生点随机挑选
  const firstIdx = randInt(total, rng);
  chosenIndices.push(firstIdx);

  const minDistToChosen = new Int32Array(total).fill(Number.MAX_SAFE_INTEGER);

  for (let k = 1; k < count; k++) {
    const prevIdx = chosenIndices[chosenIndices.length - 1];
    const prevRow = Math.floor(prevIdx / maze.cols);
    const prevCol = prevIdx % maze.cols;
    const distFromPrev = bfsDistances(maze, prevCol, prevRow);

    let bestDist = -1;
    let candidates: number[] = [];

    for (let idx = 0; idx < total; idx++) {
      if (distFromPrev[idx] >= 0 && distFromPrev[idx] < minDistToChosen[idx]) {
        minDistToChosen[idx] = distFromPrev[idx];
      }
      if (chosenIndices.includes(idx)) continue;

      const d = minDistToChosen[idx];
      if (d > bestDist) {
        bestDist = d;
        candidates = [idx];
      } else if (d === bestDist) {
        candidates.push(idx);
      }
    }

    if (candidates.length === 0) {
      chosenIndices.push(randInt(total, rng));
    } else {
      const pick = candidates[randInt(candidates.length, rng)];
      chosenIndices.push(pick);
    }
  }

  return chosenIndices.map((idx) => {
    const row = Math.floor(idx / maze.cols);
    const col = idx % maze.cols;
    return {
      col,
      row,
      x: (col + 0.5) * maze.cellSize,
      y: (row + 0.5) * maze.cellSize,
      angle: rng() * Math.PI * 2 - Math.PI,
    };
  });
}
