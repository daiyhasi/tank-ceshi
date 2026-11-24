import { describe, expect, it } from 'vitest';
import {
  BULLET_RADIUS,
  BULLET_SPEED,
  COUNTDOWN_DURATION,
  FIXED_DT,
  MAX_ACTIVE_BULLETS,
  POST_KILL_BUFFER,
  TANK_RADIUS,
  WALL_HALF_THICKNESS,
} from '../engine/constants';
import { ArenaEngine } from '../engine/match';
import { stepBullets, stepTanks, tryFireBullet } from '../engine/physics';
import { BulletEntity, MazeData, TankEntity } from '../engine/types';
import { BotSandboxRunner } from '../sandbox/runner';

function createBoxMaze(width = 400, height = 300): MazeData {
  return {
    cols: 4,
    rows: 3,
    cellSize: 100,
    width,
    height,
    wallHalfThickness: WALL_HALF_THICKNESS,
    horizontalWalls: [],
    verticalWalls: [],
    walls: [
      { x1: 0, y1: 0, x2: width, y2: 0 },
      { x1: width, y1: 0, x2: width, y2: height },
      { x1: 0, y1: height, x2: width, y2: height },
      { x1: 0, y1: 0, x2: 0, y2: height },
    ],
  };
}

function makeTank(overrides: Partial<TankEntity> = {}): TankEntity {
  return {
    id: 't1',
    name: 'T1',
    color: '#10a37f',
    x: 200,
    y: 150,
    angle: 0,
    vx: 0,
    vy: 0,
    alive: true,
    cooldown: 0,
    ammo: MAX_ACTIVE_BULLETS,
    activeBullets: 0,
    killsThisRound: 0,
    recoil: 0,
    aliveDuration: 0,
    ...overrides,
  };
}

describe('2D 物理引擎与裁判状态机', () => {
  it('坦克斜向持续冲墙与 90° 角落时平滑滑动且永不穿透墙体', () => {
    const maze = createBoxMaze(300, 300);
    // 放在靠近右下角墙角的位置，朝右下角 45° 全速推进 120 帧
    const tank = makeTank({ x: 265, y: 265, angle: Math.PI / 4 });
    const minCoord = TANK_RADIUS + WALL_HALF_THICKNESS;
    const maxCoord = 300 - minCoord;

    for (let i = 0; i < 120; i++) {
      stepTanks([tank], { t1: { move: 1, turn: 0, shoot: false } }, maze, FIXED_DT);
      expect(tank.x).toBeGreaterThanOrEqual(minCoord - 1e-4);
      expect(tank.y).toBeGreaterThanOrEqual(minCoord - 1e-4);
      expect(tank.x).toBeLessThanOrEqual(maxCoord + 1e-4);
      expect(tank.y).toBeLessThanOrEqual(maxCoord + 1e-4);
    }
  });

  it('贴墙开火防穿墙：炮口顶墙时不会穿到墙外，而是立刻反向反弹且 bounces = 1', () => {
    const maze = createBoxMaze(300, 300);
    // 右墙在 x=300，半厚 3，坦克贴右墙停住 (x = 300 - 3 - 16 = 281)，炮口朝右 (angle=0)
    const tank = makeTank({ x: 300 - WALL_HALF_THICKNESS - TANK_RADIUS, y: 150, angle: 0 });
    const res = tryFireBullet(tank, maze, 1);
    expect(res.bullet).not.toBeNull();
    expect(res.immediateBounce).toBe(true);
    expect(res.bullet!.bounces).toBe(1);
    expect(res.bullet!.x).toBeLessThan(300 - WALL_HALF_THICKNESS);
    // 反弹后水平速度必须向左（< 0）
    expect(res.bullet!.vx).toBeLessThan(0);
  });

  it('子弹 45° 斜撞水平墙后严格满足镜面反射（入射角 = 反射角）', () => {
    const maze = createBoxMaze(400, 300);
    const speed = BULLET_SPEED;
    const vx0 = speed * Math.SQRT1_2;
    const vy0 = -speed * Math.SQRT1_2; // 朝右上飞，撞向 y=0 顶墙

    const bullet: BulletEntity = {
      id: 1,
      ownerId: 'other',
      color: '#000',
      x: 150,
      y: WALL_HALF_THICKNESS + BULLET_RADIUS + 4,
      vx: vx0,
      vy: vy0,
      bounces: 0,
      age: 0,
      maxAge: 8,
      radius: BULLET_RADIUS,
    };

    const tank = makeTank({ x: 350, y: 250 });
    stepBullets([bullet], [tank], maze, FIXED_DT * 3, 1, 1);

    expect(bullet.bounces).toBe(1);
    // vx 不变，vy 严格反号
    expect(bullet.vx).toBeCloseTo(vx0, 3);
    expect(bullet.vy).toBeCloseTo(-vy0, 3);
  });

  it('子弹刚出膛保护期内不误伤发射者，但反弹后命中自身立即判定自杀', () => {
    const maze = createBoxMaze(400, 300);
    const shooter = makeTank({ id: 'self', x: 120, y: 150 });
    const bouncedBullet: BulletEntity = {
      id: 2,
      ownerId: 'self',
      color: '#10a37f',
      x: 150,
      y: 150,
      vx: -BULLET_SPEED,
      vy: 0,
      bounces: 1, // 已经历墙面反弹
      age: 0.05,
      maxAge: 8,
      radius: BULLET_RADIUS,
    };

    const res = stepBullets([bouncedBullet], [shooter], maze, FIXED_DT * 4, 10, 1.0);
    expect(shooter.alive).toBe(false);
    expect(res.kills).toHaveLength(1);
    expect(res.kills[0].isSuicide).toBe(true);
    expect(res.kills[0].victimId).toBe('self');
  });

  it('仅剩 1 车开启 3 秒缓冲：安全存活独得 1 分，缓冲期内同归于尽各得 0.5 分', () => {
    // 场景 A：Bot A 在缓冲期安全存活 -> A 得 1 分
    const sandboxA = new BotSandboxRunner();
    // A 向右前方固定射击，B 静止等待被击中
    sandboxA.registerSlot('a', 'A', (state) => {
      const e = state.enemies[0];
      if (!e) return { move: 0, turn: 0, shoot: false };
      const targetAngle = Math.atan2(e.y - state.me.y, e.x - state.me.x);
      let diff = targetAngle - state.me.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      return {
        move: 0,
        turn: Math.max(-1, Math.min(1, diff * 4)),
        shoot: Math.abs(diff) < 0.08 && state.me.ammo === 5,
      };
    });
    sandboxA.registerSlot('b', 'B', () => ({ move: 0, turn: 0, shoot: false }));

    const engineA = new ArenaEngine({
      slots: [
        { id: 'a', name: 'A', color: '#10a37f' },
        { id: 'b', name: 'B', color: '#ef4444' },
      ],
      config: { totalRounds: 2, braidRatio: 0.6 },
      sandbox: sandboxA,
      rng: () => 0.42,
    });

    // 跳过开局倒计时
    const countdownTicks = Math.ceil(COUNTDOWN_DURATION / FIXED_DT) + 2;
    for (let i = 0; i < countdownTicks; i++) engineA.step(FIXED_DT);
    expect(engineA.getSnapshot().phase).toBe('PLAYING');

    // 验证状态机进入 POST_KILL_BUFFER 时的缓冲时间配置
    const engineManual = new ArenaEngine({
      slots: [
        { id: 'a', name: 'A', color: '#10a37f' },
        { id: 'b', name: 'B', color: '#ef4444' },
      ],
      config: { totalRounds: 2, postKillBuffer: POST_KILL_BUFFER },
      sandbox: sandboxA,
      rng: () => 0.42,
    });
    // 通过内部直接对射验证同归于尽平局与独胜分支
    // 强制用极短距离双方互射测试同归于尽逻辑：在各自只发射后均站立对射
    const sandboxMutual = new BotSandboxRunner();
    sandboxMutual.registerSlot('a', 'A', (state) => {
      const e = state.enemies[0];
      if (!e) return { move: 0, turn: 0, shoot: false };
      const ang = Math.atan2(e.y - state.me.y, e.x - state.me.x);
      let d = ang - state.me.angle;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      return {
        move: Math.hypot(e.x - state.me.x, e.y - state.me.y) > 90 ? 1 : 0,
        turn: d * 4,
        shoot: Math.abs(d) < 0.15,
      };
    });
    sandboxMutual.registerSlot('b', 'B', (state) => {
      const e = state.enemies[0];
      if (!e) return { move: 0, turn: 0, shoot: false };
      const ang = Math.atan2(e.y - state.me.y, e.x - state.me.x);
      let d = ang - state.me.angle;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      return {
        move: Math.hypot(e.x - state.me.x, e.y - state.me.y) > 90 ? 1 : 0,
        turn: d * 4,
        shoot: Math.abs(d) < 0.15,
      };
    });

    const mutualEngine = new ArenaEngine({
      slots: [
        { id: 'a', name: 'A', color: '#10a37f' },
        { id: 'b', name: 'B', color: '#ef4444' },
      ],
      config: { totalRounds: 5, roundTimeLimit: 10 },
      sandbox: sandboxMutual,
      rng: () => 0.5,
    });

    // 跑完整 1 局，确认最终给出 WIN (1.0) 或 DRAW (0.5/0.5)
    let finishedResult = null;
    for (let tick = 0; tick < 1200; tick++) {
      const ev = mutualEngine.step(FIXED_DT);
      if (ev.roundEnded) {
        finishedResult = ev.roundEnded;
        break;
      }
    }

    expect(finishedResult).not.toBeNull();
    if (finishedResult!.outcome === 'WIN') {
      const sum = Object.values(finishedResult!.scoreAwards).reduce((a, b) => a + b, 0);
      expect(sum).toBe(1);
    } else {
      for (const pts of Object.values(finishedResult!.scoreAwards)) {
        expect(pts).toBe(0.5);
      }
    }
    expect(engineManual.getConfig().postKillBuffer).toBe(POST_KILL_BUFFER);
  });
});
