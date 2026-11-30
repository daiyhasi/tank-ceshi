import {
  FIXED_DT,
  GLIDE_FALL_SPEED,
  GRAVITY_FALL,
  GRAVITY_HOLD,
  JUMP_VEL,
  LOW_GRAVITY_SCALE,
  MARIO_SMALL_HEIGHT,
  MARIO_WIDTH,
  RUN_JUMP_VEL,
  RUN_MAX_SPEED,
  TILE,
  WALK_MAX_SPEED,
  WALL_JUMP_VX,
  WALL_JUMP_VY,
} from '../constants';
import { WonderBotState } from './types';

export type WonderBotDecideFn = (
  state: WonderBotState,
  memory: Record<string, unknown>
) => unknown;

export interface CompileWonderBotResult {
  ok: boolean;
  fn?: WonderBotDecideFn;
  smokeMs?: number;
  error?: string;
}

export function createSmokeWonderState(): WonderBotState {
  const localGrid: number[][] = Array.from({ length: 15 }, (_, r) =>
    Array.from({ length: 21 }, () => (r >= 13 ? 1 : 0))
  );

  return {
    tick: 1,
    levelIndex: 0,
    worldLabel: 'W1-1',
    theme: 'meadow',
    badge: 'parachute',
    score: 0,
    coins: 0,
    lives: 5,
    time: 400,
    cameraX: 0,
    tileSize: TILE,
    levelCols: 152,
    levelRows: 15,
    flagX: 141 * TILE,
    mario: {
      x: 3 * TILE,
      y: 13 * TILE - MARIO_SMALL_HEIGHT,
      vx: 0,
      vy: 0,
      w: MARIO_WIDTH,
      h: MARIO_SMALL_HEIGHT,
      facing: 1,
      power: 'small',
      onGround: true,
      crouching: false,
      gliding: false,
      onWall: 0,
      trunkCooldown: 0,
      invincible: false,
    },
    wonder: {
      active: false,
      effect: 'crawling_pipes',
      flower: { x: 64 * TILE, y: 11.8 * TILE, collected: false },
      seed: { x: 122 * TILE, y: 11.8 * TILE, collected: false },
    },
    localStartCol: 1,
    localGrid,
    enemies: [],
    items: [],
    movingPipes: [],
    purpleCoins: [],
    fireBars: [],
    beat: { phase: 'red', progress: 0, timeLeft: 1.45 },
    checkpointActivated: false,
    constants: {
      dt: FIXED_DT,
      walkMaxSpeed: WALK_MAX_SPEED,
      runMaxSpeed: RUN_MAX_SPEED,
      jumpVel: JUMP_VEL,
      runJumpVel: RUN_JUMP_VEL,
      gravityHold: GRAVITY_HOLD,
      gravityFall: GRAVITY_FALL,
      glideFallSpeed: GLIDE_FALL_SPEED,
      lowGravityScale: LOW_GRAVITY_SCALE,
      wallJumpVx: WALL_JUMP_VX,
      wallJumpVy: WALL_JUMP_VY,
    },
  };
}

export function preprocessWonderBotSource(rawSource: string): string {
  let code = rawSource.trim();
  const fenceMatch = code.match(/^```(?:[a-zA-Z0-9_-]+)?\s*\n([\s\S]*?)\n```\s*$/);
  if (fenceMatch) {
    code = fenceMatch[1].trim();
  } else {
    code = code
      .replace(/^```(?:[a-zA-Z0-9_-]+)?\s*/gm, '')
      .replace(/^```\s*$/gm, '')
      .trim();
  }

  return code
    .replace(/\bexport\s+default\s+function\s+decide\b/g, 'function decide')
    .replace(/\bexport\s+default\s+function\b/g, 'const __default_export = function')
    .replace(/\bexport\s+default\s+/g, 'const __default_export = ')
    .replace(/\bexport\s+(async\s+)?function\b/g, '$1function')
    .replace(/\bexport\s+(const|let|var)\b/g, '$1');
}

export function compileWonderBotSource(rawSource: string): CompileWonderBotResult {
  if (!rawSource || !rawSource.trim()) {
    return { ok: false, error: '脚本内容为空，请粘贴或恢复内置惊奇 AI 代码。' };
  }

  const transformed = preprocessWonderBotSource(rawSource);
  if (/\beval\s*\(/.test(transformed)) {
    return { ok: false, error: '沙盒禁止调用 eval()。' };
  }

  try {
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
      return { ok: false, error: '未找到有效的 decide(state, memory) 函数导出。' };
    }

    const decideFn = candidate as WonderBotDecideFn;
    const t0 = performance.now();
    const out = decideFn(createSmokeWonderState(), {});
    const smokeMs = performance.now() - t0;

    if (!out || typeof out !== 'object') {
      return {
        ok: false,
        error: 'decide(state, memory) 必须返回包含控制键的对象，例如 { right: true, jump: false }。',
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
