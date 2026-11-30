import { describe, expect, it } from 'vitest';
import {
  FIXED_DT,
  GLIDE_FALL_SPEED,
  MARIO_ELEPHANT_HEIGHT,
  MARIO_SMALL_HEIGHT,
  MARIO_WIDTH,
  TILE,
} from '../wonder/constants';
import { WonderEngine } from '../wonder/engine';
import { createWonderLevel } from '../wonder/levels';
import { WonderInputState, WonderTileType } from '../wonder/types';

const IDLE_INPUT: WonderInputState = {
  left: false,
  right: false,
  down: false,
  jumpHeld: false,
  jumpPressed: false,
  runHeld: false,
  actionHeld: false,
  actionPressed: false,
};

describe('Switch《超级马力欧兄弟 惊奇》HD 2D 引擎测试', () => {
  it('四大惊奇关卡结构、紫花币、惊奇花、惊奇种子与闲聊花坐标全部合法', () => {
    const labels = ['W1-1', 'W1-2', 'W4-1', 'SP-1'];
    for (let i = 0; i < 4; i++) {
      const lvl = createWonderLevel(i);
      expect(lvl.id).toBe(labels[i]);
      expect(lvl.rows).toBe(15);
      expect(lvl.purpleCoins).toHaveLength(3);
      expect(lvl.talkingFlowers.length).toBeGreaterThanOrEqual(2);
      expect(lvl.flagCol).toBeLessThan(lvl.castleCol);
      expect(lvl.wonderFlower.x).toBeGreaterThan(0);
      expect(lvl.wonderSeed.x).toBeGreaterThan(lvl.wonderFlower.x);
      expect(lvl.wonderSeed.x).toBeLessThan(lvl.flagCol * TILE);
    }
    expect(createWonderLevel(0).movingPipes.length).toBeGreaterThanOrEqual(4);
  });

  it('大象果变身、象鼻挥扫碎砖与扫飞敌人 (+500)', () => {
    const engine = new WonderEngine();
    engine.selectLevel(0, true);

    // 1. 顶 W1-1 (14, 9) 大象果问号砖
    engine.setPlayerDebug({
      x: 14 * TILE + 4,
      y: 10 * TILE + 2,
      vy: -240,
      onGround: false,
    });
    engine.step(FIXED_DT, { ...IDLE_INPUT, jumpHeld: true });
    for (let i = 0; i < 28; i++) engine.step(FIXED_DT, IDLE_INPUT);

    const fruit = engine.getSnapshot().items.find((it) => it.kind === 'elephant_fruit');
    expect(fruit).toBeDefined();

    engine.setPlayerDebug({ x: fruit!.x, y: fruit!.y, vx: 0, vy: 0 });
    engine.step(FIXED_DT, IDLE_INPUT);
    expect(engine.getSnapshot().player.power).toBe('elephant');
    expect(engine.getSnapshot().player.h).toBe(MARIO_ELEPHANT_HEIGHT);

    // 2. 面对 col 25 砖墙按 actionPressed 挥象鼻直接打碎 BRICK
    engine.setPlayerDebug({
      x: 25 * TILE - 38,
      y: 13 * TILE - MARIO_ELEPHANT_HEIGHT,
      vx: 0,
      vy: 0,
      facing: 1,
      onGround: true,
    });
    engine.step(FIXED_DT, { ...IDLE_INPUT, actionPressed: true, actionHeld: true });
    let snap = engine.getSnapshot();
    expect(snap.level.tiles[12 * snap.level.cols + 25]).toBe(WonderTileType.EMPTY);

    // 3. 冷却后靠近 col 34 板栗仔再次挥象鼻击飞 (+500)
    for (let i = 0; i < 30; i++) engine.step(FIXED_DT, IDLE_INPUT);
    engine.setPlayerDebug({ x: 32 * TILE, y: 13 * TILE - MARIO_ELEPHANT_HEIGHT, facing: 1 });
    engine.step(FIXED_DT, IDLE_INPUT);
    const targetGoomba = engine.getSnapshot().enemies.find((e) => e.kind === 'goomba' && e.x > 30 * TILE);
    expect(targetGoomba).toBeDefined();

    const scoreBefore = engine.getSnapshot().score;
    engine.setPlayerDebug({
      x: targetGoomba!.x - 40,
      y: 13 * TILE - MARIO_ELEPHANT_HEIGHT,
      facing: 1,
    });
    engine.step(FIXED_DT, { ...IDLE_INPUT, actionPressed: true, actionHeld: true });
    expect(engine.getSnapshot().score).toBeGreaterThanOrEqual(scoreBefore + 500);
  });

  it('帽子滑翔伞限速与空中贴墙蹬墙反向起跳', () => {
    // 1. 帽子滑翔伞限速
    const glideEngine = new WonderEngine();
    glideEngine.selectLevel(0, true);
    glideEngine.setBadge('parachute');
    glideEngine.setPlayerDebug({ x: 5 * TILE, y: 4 * TILE, vy: 220, onGround: false });
    for (let i = 0; i < 15; i++) {
      glideEngine.step(FIXED_DT, { ...IDLE_INPUT, jumpHeld: true });
    }
    const gSnap = glideEngine.getSnapshot();
    expect(gSnap.player.gliding).toBe(true);
    expect(gSnap.player.vy).toBeLessThanOrEqual(GLIDE_FALL_SPEED + 0.01);

    // 2. W1-2 col 15 高石墙紧贴右侧执行蹬墙跳
    const wallEngine = new WonderEngine();
    wallEngine.selectLevel(1, true);
    wallEngine.setPlayerDebug({
      x: 15 * TILE - MARIO_WIDTH,
      y: 10.5 * TILE,
      vx: 80,
      vy: 90,
      onGround: false,
    });
    for (let i = 0; i < 2; i++) {
      wallEngine.step(FIXED_DT, { ...IDLE_INPUT, right: true });
    }
    expect(wallEngine.getSnapshot().player.onWall).toBe(1);

    wallEngine.step(FIXED_DT, { ...IDLE_INPUT, jumpPressed: true, jumpHeld: true });
    const afterJump = wallEngine.getSnapshot().player;
    expect(afterJump.vx).toBeLessThan(-100);
    expect(afterJump.vy).toBeLessThan(-200);
  });

  it('三种惊奇异变（活水管/狂奔牦牛拆砖/星夜低重力）与惊奇种子收集', () => {
    // 1. W1-1 惊奇花 & 惊奇种子
    const e1 = new WonderEngine();
    e1.selectLevel(0, true);
    const wf1 = e1.getSnapshot().level.wonderFlower;
    e1.setPlayerDebug({ x: wf1.x, y: wf1.y });
    e1.step(FIXED_DT, IDLE_INPUT);
    expect(e1.getSnapshot().wonderActive).toBe(true);

    const ws1 = e1.getSnapshot().level.wonderSeed;
    e1.setPlayerDebug({ x: ws1.x, y: ws1.y });
    e1.step(FIXED_DT, IDLE_INPUT);
    expect(e1.getSnapshot().wonderActive).toBe(false);
    expect(e1.getSnapshot().wonderSeedCollected).toBe(true);
    expect(e1.getSnapshot().score).toBeGreaterThanOrEqual(4000);

    // 2. W1-2 狂奔牦牛触发后向右撞碎 col 74 脆砖墙
    const e2 = new WonderEngine();
    e2.selectLevel(1, true);
    const wf2 = e2.getSnapshot().level.wonderFlower;
    e2.setPlayerDebug({ x: wf2.x, y: wf2.y, vx: 0, vy: 0 });
    e2.step(FIXED_DT, IDLE_INPUT);
    expect(e2.getSnapshot().wonderActive).toBe(true);
    // 确保玩家在视野左侧安全位置让 col 68 奔牛顺利冲向 col 74
    e2.setPlayerDebug({ x: 64 * TILE, y: 13 * TILE - MARIO_SMALL_HEIGHT, vx: 0, vy: 0 });
    for (let i = 0; i < 85; i++) e2.step(FIXED_DT, IDLE_INPUT);
    expect(e2.getSnapshot().level.tiles[12 * e2.getSnapshot().level.cols + 74]).toBe(
      WonderTileType.EMPTY
    );

    // 3. W4-1 星夜低重力明显提升跳跃高度
    const e3 = new WonderEngine();
    e3.selectLevel(2, true);
    for (let i = 0; i < 10; i++) e3.step(FIXED_DT, IDLE_INPUT);
    const baseGroundY = e3.getSnapshot().player.y;
    let normalMinY = baseGroundY;
    for (let f = 0; f < 30; f++) {
      e3.step(FIXED_DT, { ...IDLE_INPUT, jumpPressed: f === 0, jumpHeld: true });
      normalMinY = Math.min(normalMinY, e3.getSnapshot().player.y);
    }

    const wf3 = e3.getSnapshot().level.wonderFlower;
    e3.setPlayerDebug({ x: wf3.x, y: wf3.y, vx: 0, vy: 0 });
    e3.step(FIXED_DT, IDLE_INPUT);
    expect(e3.getSnapshot().wonderActive).toBe(true);
    e3.setPlayerDebug({ x: 62 * TILE, y: baseGroundY, vx: 0, vy: 0, onGround: true });
    e3.step(FIXED_DT, IDLE_INPUT);
    let lowGravMinY = e3.getSnapshot().player.y;
    for (let f = 0; f < 30; f++) {
      e3.step(FIXED_DT, { ...IDLE_INPUT, jumpPressed: f === 0, jumpHeld: true });
      lowGravMinY = Math.min(lowGravMinY, e3.getSnapshot().player.y);
    }
    expect(baseGroundY - lowGravMinY).toBeGreaterThan(baseGroundY - normalMinY + 45);
  });

  it('跳跳花随玩家同步起跳，触碰终点旗杆自动切换下一关', () => {
    const engine = new WonderEngine();
    engine.selectLevel(0, true);
    engine.setPlayerDebug({ x: 35 * TILE, y: 13 * TILE - MARIO_SMALL_HEIGHT, vx: 0, vy: 0, onGround: true });
    // 第 1 帧更新相机，第 2 帧激活视野内的跳跳花
    engine.step(FIXED_DT, IDLE_INPUT);
    engine.step(FIXED_DT, IDLE_INPUT);

    engine.step(FIXED_DT, { ...IDLE_INPUT, jumpPressed: true, jumpHeld: true });
    const hoppy = engine.getSnapshot().enemies.find((e) => e.kind === 'hoppycat' && e.x > 34 * TILE);
    expect(hoppy).toBeDefined();
    expect(hoppy!.vy).toBeLessThan(-200);

    // 触碰 W1-1 旗杆 -> FLAGPOLE -> W1-2
    const flagCol = engine.getSnapshot().level.flagCol;
    engine.setPlayerDebug({ x: flagCol * TILE - 8, y: 8 * TILE, vx: 0, vy: 0 });
    engine.step(FIXED_DT, IDLE_INPUT);
    expect(engine.getSnapshot().phase).toBe('FLAGPOLE');

    for (let i = 0; i < 700; i++) {
      engine.step(FIXED_DT, IDLE_INPUT);
      if (engine.getSnapshot().levelIndex === 1) break;
    }
    expect(engine.getSnapshot().levelIndex).toBe(1);
    expect(engine.getSnapshot().worldLabel).toBe('W1-2');
  });

  it('SP-1 新机关：红蓝节拍切换、音符双档高弹、加速带助推与中途存盘点复活', () => {
    // 1. 节拍砖切换与隐身穿越验证
    const engine = new WonderEngine();
    engine.selectLevel(3, true);
    expect(engine.getSnapshot().worldLabel).toBe('SP-1');
    expect(engine.getSnapshot().level.cols).toBeGreaterThanOrEqual(280);
    expect(engine.getSnapshot().beatPhase).toBe('red');

    // col 68 row 12 为 BEAT_RED（红拍激活态可站立）
    engine.setPlayerDebug({
      x: 68 * TILE + 4,
      y: 12 * TILE - MARIO_SMALL_HEIGHT,
      vx: 0,
      vy: 0,
      onGround: true,
    });
    engine.step(FIXED_DT, IDLE_INPUT);
    expect(engine.getSnapshot().player.onGround).toBe(true);

    // 推演超过一个节拍周期切换至 blue，原红拍砖变虚线透穿
    for (let i = 0; i < 95; i++) {
      engine.step(FIXED_DT, IDLE_INPUT);
      if (engine.getSnapshot().beatPhase === 'blue') break;
    }
    expect(engine.getSnapshot().beatPhase).toBe('blue');
    for (let i = 0; i < 12; i++) engine.step(FIXED_DT, IDLE_INPUT);
    expect(engine.getSnapshot().player.y).toBeGreaterThan(12 * TILE - MARIO_SMALL_HEIGHT);

    // 2. 双档高弹音符砖（col 16 row 13）
    const bounceNormal = new WonderEngine();
    bounceNormal.selectLevel(3, true);
    bounceNormal.setPlayerDebug({
      x: 16 * TILE + 4,
      y: 13 * TILE - MARIO_SMALL_HEIGHT - 2,
      vx: 0,
      vy: 140,
      onGround: false,
    });
    bounceNormal.step(FIXED_DT, IDLE_INPUT);
    const vyNormal = bounceNormal.getSnapshot().player.vy;
    expect(vyNormal).toBeLessThan(-550);
    expect(vyNormal).toBeGreaterThan(-700);

    const bounceHigh = new WonderEngine();
    bounceHigh.selectLevel(3, true);
    bounceHigh.setPlayerDebug({
      x: 16 * TILE + 4,
      y: 13 * TILE - MARIO_SMALL_HEIGHT - 2,
      vx: 0,
      vy: 160,
      onGround: false,
    });
    for (let i = 0; i < 3; i++) {
      bounceHigh.step(FIXED_DT, { ...IDLE_INPUT, jumpHeld: true });
      if (bounceHigh.getSnapshot().player.vy < -700) break;
    }
    expect(bounceHigh.getSnapshot().player.vy).toBeLessThan(-740);

    // 3. 冲刺加速带（col 10 row 13）
    const dashEngine = new WonderEngine();
    dashEngine.selectLevel(3, true);
    dashEngine.setPlayerDebug({
      x: 10 * TILE + 4,
      y: 13 * TILE - MARIO_SMALL_HEIGHT,
      vx: 60,
      vy: 0,
      onGround: true,
    });
    dashEngine.step(FIXED_DT, { ...IDLE_INPUT, right: true });
    expect(dashEngine.getSnapshot().player.vx).toBeGreaterThanOrEqual(400);

    // 4. 中途存盘旗升级 + 跌落就近复活
    const cpEngine = new WonderEngine();
    cpEngine.selectLevel(3, true);
    const cp = cpEngine.getSnapshot().level.checkpoint!;
    expect(cp).toBeDefined();
    cpEngine.setPlayerDebug({
      x: cp.x - 4,
      y: cp.y - MARIO_SMALL_HEIGHT,
      vx: 80,
      vy: 0,
      onGround: true,
    });
    cpEngine.step(FIXED_DT, IDLE_INPUT);
    expect(cpEngine.getSnapshot().checkpointActivated).toBe(true);
    expect(cpEngine.getSnapshot().player.power).toBe('super');

    // 跌入深渊死亡后应在中途存盘点附近复活
    cpEngine.setPlayerDebug({ x: cp.x + 8 * TILE, y: 16 * TILE, vx: 0, vy: 200, onGround: false });
    for (let i = 0; i < 360; i++) {
      cpEngine.step(FIXED_DT, IDLE_INPUT);
      if (cpEngine.getSnapshot().phase === 'PLAYING' && i > 10) break;
    }
    expect(cpEngine.getSnapshot().phase).toBe('PLAYING');
    expect(cpEngine.getSnapshot().player.x).toBeGreaterThan(cp.x - 2 * TILE);
  });

  it('SP-1 旋转火焰杆具备高密度、快慢刀四态模式、同轴堆叠与三叶风车，且碰火触发降级受伤', () => {
    const engine = new WonderEngine();
    engine.selectLevel(3, true);
    const snap0 = engine.getSnapshot();
    const bars = snap0.fireBars;

    // 1. 高密度与多变体设计校验（55 根火杆、4 种模式、同轴叠放、三叶风车）
    expect(bars.length).toBeGreaterThanOrEqual(45);
    const modes = new Set(bars.map((b) => b.mode ?? 'steady'));
    expect(modes.has('steady')).toBe(true);
    expect(modes.has('surge')).toBe(true);
    expect(modes.has('beat_shift')).toBe(true);
    expect(modes.has('pendulum')).toBe(true);

    const pivotCounts = new Map<string, number>();
    for (const b of bars) {
      const k = `${b.pivotX},${b.pivotY}`;
      pivotCounts.set(k, (pivotCounts.get(k) ?? 0) + 1);
    }
    expect(Array.from(pivotCounts.values()).some((cnt) => cnt >= 2)).toBe(true);

    const ballCounts = new Set(bars.map((b) => b.balls));
    const absSpeeds = new Set(bars.map((b) => Math.round(Math.abs(b.angularSpeed) * 100)));
    expect(ballCounts.size).toBeGreaterThanOrEqual(3);
    expect(absSpeeds.size).toBeGreaterThanOrEqual(4);
    expect(bars.some((b) => b.angularSpeed > 0)).toBe(true);
    expect(bars.some((b) => b.angularSpeed < 0)).toBe(true);
    expect(bars.some((b) => b.arms >= 2)).toBe(true);
    expect(bars.some((b) => b.arms >= 3)).toBe(true);

    // 2. 步进 240 帧（4 秒）验证快慢刀速度双相变化与钟摆方向反转
    const surgeIdx = bars.findIndex((b) => b.mode === 'surge');
    const pendIdx = bars.findIndex((b) => b.mode === 'pendulum');
    expect(surgeIdx).toBeGreaterThanOrEqual(0);
    expect(pendIdx).toBeGreaterThanOrEqual(0);

    const firstAngle = bars[0].angle;
    let sawSurgeSlow = false;
    let sawSurgeFast = false;
    let prevPendAngle = bars[pendIdx].angle;
    let sawPendPosDelta = false;
    let sawPendNegDelta = false;
    const pendBase = bars[pendIdx].baseAngle ?? bars[pendIdx].angle;
    const pendArc = bars[pendIdx].swingArc ?? 1.2;

    for (let i = 0; i < 240; i++) {
      engine.step(FIXED_DT, IDLE_INPUT);
      const curBars = engine.getSnapshot().fireBars;
      const sMult = curBars[surgeIdx].currentSpeedMult ?? 1;
      if (sMult < 0.5) sawSurgeSlow = true;
      if (sMult > 1.8) sawSurgeFast = true;
      const pAngle = curBars[pendIdx].angle;
      const pDelta = pAngle - prevPendAngle;
      if (pDelta > 0.002) sawPendPosDelta = true;
      if (pDelta < -0.002) sawPendNegDelta = true;
      expect(Math.abs(pAngle - pendBase)).toBeLessThanOrEqual(pendArc + 0.05);
      prevPendAngle = pAngle;
    }
    expect(engine.getSnapshot().fireBars[0].angle).not.toBe(firstAngle);
    expect(sawSurgeSlow).toBe(true);
    expect(sawSurgeFast).toBe(true);
    expect(sawPendPosDelta).toBe(true);
    expect(sawPendNegDelta).toBe(true);

    // 3. 触碰旋转火杆外臂火球节点应正确伤害降级并获得无敌帧
    const targetBar = engine.getSnapshot().fireBars[0];
    const outerBallX = targetBar.pivotX + Math.cos(targetBar.angle) * targetBar.spacing * 2;
    const outerBallY = targetBar.pivotY + Math.sin(targetBar.angle) * targetBar.spacing * 2;
    engine.setPlayerDebug({
      power: 'super',
      x: outerBallX - 12,
      y: outerBallY - 24,
      vx: 0,
      vy: 0,
      invincibleTimer: 0,
    });
    engine.step(FIXED_DT, IDLE_INPUT);
    const afterHit = engine.getSnapshot();
    expect(afterHit.player.power).toBe('small');
    expect(afterHit.player.invincibleTimer).toBeGreaterThan(0);
  });
});
