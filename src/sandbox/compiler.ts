import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  BARREL_LENGTH,
  BULLET_RADIUS,
  BULLET_SPEED,
  CELL_SIZE,
  FIXED_DT,
  MAX_ACTIVE_BULLETS,
  MAZE_COLS,
  MAZE_ROWS,
  TANK_RADIUS,
  TANK_REVERSE_SPEED,
  TANK_SPEED,
  TANK_TURN_SPEED,
  WALL_HALF_THICKNESS,
  WALL_THICKNESS,
} from '../engine/constants';
import { BotCommand, BotState } from '../engine/types';

export type BotDecideFn = (
  state: BotState,
  memory: Record<string, unknown>
) => BotCommand | unknown;

export interface CompileBotResult {
  ok: boolean;
  fn?: BotDecideFn;
  smokeMs?: number;
  error?: string;
}

/** 构造用于冒烟检测的合法 BotState 快照 */
export function createSmokeBotState(): BotState {
  return {
    tick: 1,
    round: 1,
    timeRemaining: 60,
    arena: {
      width: ARENA_WIDTH,
      height: ARENA_HEIGHT,
      cols: MAZE_COLS,
      rows: MAZE_ROWS,
      cellSize: CELL_SIZE,
      wallThickness: WALL_THICKNESS,
    },
    walls: [
      { x1: 0, y1: 0, x2: ARENA_WIDTH, y2: 0 },
      { x1: ARENA_WIDTH, y1: 0, x2: ARENA_WIDTH, y2: ARENA_HEIGHT },
      { x1: 0, y1: ARENA_HEIGHT, x2: ARENA_WIDTH, y2: ARENA_HEIGHT },
      { x1: 0, y1: 0, x2: 0, y2: ARENA_HEIGHT },
    ],
    me: {
      id: 'smoke-me',
      name: 'Smoke',
      x: 144,
      y: 144,
      angle: 0,
      vx: 0,
      vy: 0,
      radius: TANK_RADIUS,
      barrelLength: BARREL_LENGTH,
      speed: TANK_SPEED,
      reverseSpeed: TANK_REVERSE_SPEED,
      turnSpeed: TANK_TURN_SPEED,
      cooldown: 0,
      ammo: MAX_ACTIVE_BULLETS,
      maxAmmo: MAX_ACTIVE_BULLETS,
    },
    enemies: [
      {
        id: 'smoke-enemy',
        name: 'Target',
        x: 432,
        y: 288,
        angle: Math.PI,
        vx: 0,
        vy: 0,
        radius: TANK_RADIUS,
        cooldown: 0,
        ammo: MAX_ACTIVE_BULLETS,
      },
    ],
    bullets: [],
    constants: {
      dt: FIXED_DT,
      bulletSpeed: BULLET_SPEED,
      bulletRadius: BULLET_RADIUS,
      tankRadius: TANK_RADIUS,
      barrelLength: BARREL_LENGTH,
      wallHalfThickness: WALL_HALF_THICKNESS,
    },
  };
}

/**
 * 预处理大模型输出的脚本源码：
 * 1. 自动剥离 Markdown 代码块围栏（如 ```js ... ```）
 * 2. 兼容 export function decide / export default / module.exports 写法
 */
export function preprocessBotSource(rawSource: string): string {
  let code = rawSource.trim();

  // 若整体被 ```...``` 包裹则抽取内部代码块
  const fenceMatch = code.match(/^```(?:[a-zA-Z0-9_-]+)?\s*\n([\s\S]*?)\n```\s*$/);
  if (fenceMatch) {
    code = fenceMatch[1].trim();
  } else {
    // 处理首尾单行围栏或仅有部分注释后跟围栏的情况
    code = code
      .replace(/^```(?:[a-zA-Z0-9_-]+)?\s*/gm, '')
      .replace(/^```\s*$/gm, '')
      .trim();
  }

  // 移除 ESM import（沙盒内不支持外部模块导入）
  // 兼容 export function decide / export const decide / export default
  code = code
    .replace(/\bexport\s+default\s+function\s+decide\b/g, 'function decide')
    .replace(/\bexport\s+default\s+function\b/g, 'const __default_export = function')
    .replace(/\bexport\s+default\s+/g, 'const __default_export = ')
    .replace(/\bexport\s+(async\s+)?function\b/g, '$1function')
    .replace(/\bexport\s+(const|let|var)\b/g, '$1');

  return code;
}

/**
 * 将 Bot 脚本编译为沙盒执行函数，并完成一次冒烟调用验证
 */
export function compileBotSource(rawSource: string): CompileBotResult {
  if (!rawSource || !rawSource.trim()) {
    return { ok: false, error: '脚本内容为空，请先粘贴或恢复默认 Bot 代码。' };
  }

  const transformed = preprocessBotSource(rawSource);

  if (/\beval\s*\(/.test(transformed)) {
    return { ok: false, error: '沙盒禁止在 Bot 脚本中调用 eval()。' };
  }

  try {
    // 遮蔽危险全局对象，避免脚本访问网络/本地存储/DOM（strict mode 下不可将 eval 作为形参名）
    const wrappedBody = `
      "use strict";
      const module = { exports: {} };
      const exports = module.exports;
      let __default_export = undefined;
      ${transformed}
      if (typeof decide === "function") return decide;
      if (typeof module.exports === "function") return module.exports;
      if (module.exports && typeof module.exports.decide === "function") return module.exports.decide;
      if (typeof __default_export === "function") return __default_export;
      if (__default_export && typeof __default_export.decide === "function") return __default_export.decide;
      return null;
    `;

    const factory = new Function(
      'window',
      'document',
      'globalThis',
      'self',
      'fetch',
      'XMLHttpRequest',
      'WebSocket',
      'localStorage',
      'sessionStorage',
      'indexedDB',
      'Function',
      wrappedBody
    );

    const candidate = factory(
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined
    );

    if (typeof candidate !== 'function') {
      return {
        ok: false,
        error: '未找到有效的 decide(state, memory) 函数导出。',
      };
    }

    const decideFn = candidate as BotDecideFn;
    const smokeState = createSmokeBotState();
    const smokeMem: Record<string, unknown> = {};

    const t0 = performance.now();
    const out = decideFn(smokeState, smokeMem);
    const smokeMs = performance.now() - t0;

    if (out === null || typeof out !== 'object') {
      return {
        ok: false,
        error: 'decide(state, memory) 必须返回包含 { move, turn, shoot } 的对象。',
      };
    }

    return { ok: true, fn: decideFn, smokeMs };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? `${err.name}: ${err.message}` : String(err),
    };
  }
}
