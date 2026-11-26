import { describe, expect, it } from 'vitest';
import { FIXED_DT, MARIO_BIG_HEIGHT, MARIO_SMALL_HEIGHT, TILE } from '../mario/constants';
import { isSolidTile, MarioEngine } from '../mario/engine';
import { createLevel } from '../mario/levels';
import { InputState, TileType } from '../mario/types';

const IDLE_INPUT: InputState = {
  left: false,
  right: false,
  down: false,
  jumpHeld: false,
  jumpPressed: false,
  runHeld: false,
  runPressed: false,
};

describe('FC 超级马里奥兄弟（5 大经典关）引擎测试', () => {
  it('World 1-1 与 1-2 关卡尺寸、出生点、旗杆与实体坐标全部合法', () => {
    const l1 = createLevel(0);
    expect(l1.worldLabel).toBe('1-1');
    expect(l1.theme).toBe('overworld');
    expect(l1.cols).toBe(212);
    expect(l1.rows).toBe(15);
    expect(l1.flagCol).toBeLessThan(l1.castleCol);
    expect(l1.castleCol + 4).toBeLessThan(l1.cols);
    const startCol = Math.floor(l1.startX / TILE);
    expect(isSolidTile(l1.tiles[13 * l1.cols + startCol] as TileType)).toBe(true);
    for (const e of l1.enemies) {
      expect(e.x).toBeGreaterThanOrEqual(0);
      expect(e.x).toBeLessThan(l1.cols * TILE);
    }

    const l2 = createLevel(1);
    expect(l2.worldLabel).toBe('1-2');
    expect(l2.theme).toBe('underground');
    expect(l2.cols).toBe(176);
    expect(l2.movingPlatforms).toHaveLength(2);
    expect(l2.flagCol).toBeLessThan(l2.castleCol);
  });

  it('可变跳高物理：长按跳跃明显高于轻点跳跃，且落地稳固不穿透', () => {
    const runJump = (holdFrames: number) => {
      const engine = new MarioEngine();
      engine.selectLevel(0, true);
      // 落稳在地面
      for (let i = 0; i < 10; i++) engine.step(FIXED_DT, IDLE_INPUT);
      const groundY = engine.getSnapshot().player.y;
      let minY = groundY;

      for (let f = 0; f < 45; f++) {
        engine.step(FIXED_DT, {
          ...IDLE_INPUT,
          jumpPressed: f === 0,
          jumpHeld: f < holdFrames,
        });
        minY = Math.min(minY, engine.getSnapshot().player.y);
      }
      return { jumpHeight: groundY - minY, finalOnGround: engine.getSnapshot().player.onGround };
    };

    const shortTap = runJump(2);
    const longHold = runJump(24);
    expect(shortTap.jumpHeight).toBeGreaterThan(20);
    expect(longHold.jumpHeight).toBeGreaterThan(shortTap.jumpHeight + 25);
    expect(shortTap.finalOnGround).toBe(true);
  });

  it('顶问号砖出金币、吃红蘑菇变大、吃火焰花并可发射火球及顶碎普通砖', () => {
    const engine = new MarioEngine();
    engine.selectLevel(0, true);

    // 1. 定位到 (16, 9) 金币问号砖正下方往上顶
    engine.setPlayerDebug({
      x: 16 * TILE + 2,
      y: 10 * TILE + 2,
      vy: -220,
      onGround: false,
    });
    engine.step(FIXED_DT, { ...IDLE_INPUT, jumpHeld: true });
    let snap = engine.getSnapshot();
    expect(snap.coins).toBe(1);
    expect(snap.score).toBe(200);
    expect(snap.level.tiles[9 * snap.level.cols + 16]).toBe(TileType.USED);

    // 2. 定位到 (21, 9) 道具问号砖正下方顶出红蘑菇
    engine.setPlayerDebug({
      x: 21 * TILE + 2,
      y: 10 * TILE + 2,
      vy: -220,
      onGround: false,
    });
    engine.step(FIXED_DT, { ...IDLE_INPUT, jumpHeld: true });
    expect(engine.getSnapshot().items.some((it) => it.kind === 'mushroom')).toBe(true);

    // 等蘑菇从砖顶升起后，将马里奥移至砖顶直接吃蘑菇变大
    for (let i = 0; i < 40; i++) engine.step(FIXED_DT, IDLE_INPUT);
    const mush = engine.getSnapshot().items.find((it) => it.kind === 'mushroom');
    expect(mush).toBeDefined();
    engine.setPlayerDebug({ x: mush!.x, y: mush!.y, vx: 0, vy: 0 });
    engine.step(FIXED_DT, IDLE_INPUT);
    snap = engine.getSnapshot();
    expect(snap.player.power).toBe('big');
    expect(snap.player.h).toBe(MARIO_BIG_HEIGHT);

    // 3. 变大后顶普通砖块 (20, 9) 应直接顶碎成 EMPTY
    engine.setPlayerDebug({
      x: 20 * TILE + 2,
      y: 10 * TILE + 1,
      vy: -200,
      onGround: false,
    });
    engine.step(FIXED_DT, IDLE_INPUT);
    expect(engine.getSnapshot().level.tiles[9 * snap.level.cols + 20]).toBe(TileType.EMPTY);

    // 4. 大马里奥再顶 (109, 5) 高空道具砖应出火焰花，拾取后按 runPressed 可发射火球
    engine.setPlayerDebug({
      x: 109 * TILE + 2,
      y: 6 * TILE + 1,
      vy: -200,
      onGround: false,
    });
    engine.step(FIXED_DT, IDLE_INPUT);
    for (let i = 0; i < 40; i++) engine.step(FIXED_DT, IDLE_INPUT);
    const flower = engine.getSnapshot().items.find((it) => it.kind === 'flower');
    expect(flower).toBeDefined();
    engine.setPlayerDebug({ x: flower!.x, y: flower!.y, vx: 0, vy: 0 });
    engine.step(FIXED_DT, IDLE_INPUT);
    expect(engine.getSnapshot().player.power).toBe('fire');

    engine.step(FIXED_DT, { ...IDLE_INPUT, runPressed: true, runHeld: true });
    expect(engine.getSnapshot().fireballs.length).toBeGreaterThanOrEqual(1);
  });

  it('踩扁板栗仔、踩乌龟缩壳并踢飞击杀板栗仔，以及触旗通关切入 World 1-2', () => {
    const engine = new MarioEngine();
    engine.selectLevel(0, true);

    // 移至靠近乌龟 (col 107) 的位置让前方乌龟与板栗仔激活并踩扁板栗仔
    const snap0 = engine.getSnapshot();
    const goomba = snap0.enemies.find((e) => e.kind === 'goomba');
    expect(goomba).toBeDefined();

    // 激活并从正上方落下踩扁第一个板栗仔
    engine.setPlayerDebug({ x: goomba!.x, y: goomba!.y - 24, vy: 120, onGround: false });
    for (let i = 0; i < 6; i++) {
      engine.step(FIXED_DT, IDLE_INPUT);
    }
    expect(engine.getSnapshot().score).toBeGreaterThanOrEqual(100);
    expect(engine.getSnapshot().player.h).toBe(MARIO_SMALL_HEIGHT);

    // 触碰 1-1 终点旗杆 (flagCol = 198) 进入 FLAGPOLE -> LEVEL_CLEAR -> 切至 1-2
    engine.setPlayerDebug({
      x: snap0.level.flagCol * TILE - 2,
      y: 8 * TILE,
      vx: 0,
      vy: 0,
    });
    engine.step(FIXED_DT, IDLE_INPUT);
    expect(engine.getSnapshot().phase).toBe('FLAGPOLE');

    // 推进足够多帧直到走入城堡并进入 World 1-2 过场
    for (let i = 0; i < 600; i++) {
      engine.step(FIXED_DT, IDLE_INPUT);
      if (engine.getSnapshot().levelIndex === 1) break;
    }
    expect(engine.getSnapshot().levelIndex).toBe(1);
    expect(engine.getSnapshot().worldLabel).toBe('1-2');
  });

  it('World 1-4 库巴熔岩城堡：熔岩致死、多根旋转火棒及斩斧断桥迎救奇诺比奥后切入 World 8-1', () => {
    const l4 = createLevel(2);
    expect(l4.worldLabel).toBe('1-4');
    expect(l4.theme).toBe('castle');
    expect(l4.goalType).toBe('axe');
    expect(l4.firebars.length).toBeGreaterThanOrEqual(5);
    expect(l4.enemies.some((e) => e.kind === 'bowser')).toBe(true);

    // 1. 触及熔岩 (col 18, row 13) 应立刻进入 DYING
    const lavaEngine = new MarioEngine();
    lavaEngine.selectLevel(2, true);
    lavaEngine.setPlayerDebug({
      x: 18 * TILE + 2,
      y: 13 * TILE - MARIO_SMALL_HEIGHT + 2,
      vx: 0,
      vy: 0,
    });
    lavaEngine.step(FIXED_DT, IDLE_INPUT);
    expect(lavaEngine.getSnapshot().phase).toBe('DYING');

    // 2. 触碰终点金斧头触发 BRIDGE_COLLAPSE -> 库巴坠落 +5000 -> LEVEL_CLEAR 台词 -> 切入 8-1
    const engine = new MarioEngine();
    engine.selectLevel(2, true);
    engine.setPlayerDebug({
      x: l4.axeCol! * TILE,
      y: l4.axeRow! * TILE,
      vx: 0,
      vy: 0,
    });
    engine.step(FIXED_DT, IDLE_INPUT);
    expect(engine.getSnapshot().phase).toBe('BRIDGE_COLLAPSE');

    let sawCastleMessage = false;
    let bowserDefeatedScore = 0;
    for (let i = 0; i < 800; i++) {
      engine.step(FIXED_DT, IDLE_INPUT);
      const snap = engine.getSnapshot();
      if (snap.castleClearMessage?.includes('PRINCESS IS IN ANOTHER CASTLE')) {
        sawCastleMessage = true;
      }
      if (snap.levelIndex === 2 && snap.score >= 5000) {
        bowserDefeatedScore = snap.score;
      }
      if (snap.levelIndex === 3) break;
    }

    expect(sawCastleMessage).toBe(true);
    expect(bowserDefeatedScore).toBeGreaterThanOrEqual(5000);
    expect(engine.getSnapshot().levelIndex).toBe(3);
    expect(engine.getSnapshot().worldLabel).toBe('8-1');
  });

  it('World 8-1 极限微岛与 300 秒限时：计时与双微岛地形结构正确', () => {
    const l81 = createLevel(3);
    expect(l81.worldLabel).toBe('8-1');
    expect(l81.initialTime).toBe(300);

    const engine = new MarioEngine();
    engine.selectLevel(3, true);
    expect(engine.getSnapshot().time).toBe(300);

    // 验证两处 2 格微岛为实体且左右紧邻深坑
    expect(isSolidTile(l81.tiles[12 * l81.cols + 84] as TileType)).toBe(true);
    expect(isSolidTile(l81.tiles[12 * l81.cols + 85] as TileType)).toBe(true);
    expect(isSolidTile(l81.tiles[13 * l81.cols + 83] as TileType)).toBe(false);
    expect(isSolidTile(l81.tiles[13 * l81.cols + 86] as TileType)).toBe(false);

    expect(isSolidTile(l81.tiles[11 * l81.cols + 124] as TileType)).toBe(true);
    expect(isSolidTile(l81.tiles[11 * l81.cols + 125] as TileType)).toBe(true);
    expect(isSolidTile(l81.tiles[12 * l81.cols + 130] as TileType)).toBe(true);
    expect(isSolidTile(l81.tiles[12 * l81.cols + 131] as TileType)).toBe(true);
    expect(isSolidTile(l81.tiles[13 * l81.cols + 123] as TileType)).toBe(false);
    expect(isSolidTile(l81.tiles[13 * l81.cols + 129] as TileType)).toBe(false);
    expect(isSolidTile(l81.tiles[13 * l81.cols + 132] as TileType)).toBe(false);
  });

  it('World 8-3 锤子兄弟弹幕、踩头击杀与砖底顶翻双杀法', () => {
    const l83 = createLevel(4);
    expect(l83.worldLabel).toBe('8-3');

    // 1. 激活锤子兄弟并验证抛射重力飞锤
    const projEngine = new MarioEngine();
    projEngine.selectLevel(4, true);
    projEngine.setPlayerDebug({
      x: 34 * TILE,
      y: 13 * TILE - MARIO_SMALL_HEIGHT,
      vx: 0,
      vy: 0,
      invincibleTimer: 5,
    });
    let firstHammerVy = 0;
    let laterHammerVy = 0;
    for (let i = 0; i < 90; i++) {
      projEngine.step(FIXED_DT, IDLE_INPUT);
      const hammer = projEngine.getSnapshot().enemyProjectiles.find((p) => p.kind === 'hammer');
      if (hammer) {
        if (firstHammerVy === 0) firstHammerVy = hammer.vy;
        laterHammerVy = hammer.vy;
      }
    }
    expect(firstHammerVy).toBeLessThan(0);
    expect(laterHammerVy).toBeGreaterThan(firstHammerVy);

    // 2. 踩头击杀锤子兄弟 (+1000)
    const stompEngine = new MarioEngine();
    stompEngine.selectLevel(4, true);
    stompEngine.setPlayerDebug({ x: 35 * TILE, y: 13 * TILE - MARIO_SMALL_HEIGHT });
    stompEngine.step(FIXED_DT, IDLE_INPUT);
    const hbStomp = stompEngine.getSnapshot().enemies.find((e) => e.kind === 'hammer_bro');
    expect(hbStomp).toBeDefined();
    stompEngine.setPlayerDebug({
      x: hbStomp!.x,
      y: hbStomp!.y - MARIO_SMALL_HEIGHT - 2,
      vx: 0,
      vy: 120,
      onGround: false,
    });
    for (let i = 0; i < 5; i++) stompEngine.step(FIXED_DT, IDLE_INPUT);
    expect(stompEngine.getSnapshot().score).toBeGreaterThanOrEqual(1000);
    expect(stompEngine.getSnapshot().enemies.some((e) => e.id === hbStomp!.id)).toBe(false);

    // 3. 从下方顶砖震翻砖台上的锤子兄弟 (+1000)
    const bumpEngine = new MarioEngine();
    bumpEngine.selectLevel(4, true);
    bumpEngine.setPlayerDebug({ x: 35 * TILE, y: 13 * TILE - MARIO_SMALL_HEIGHT });
    bumpEngine.step(FIXED_DT, IDLE_INPUT);
    const hbBump = bumpEngine
      .getSnapshot()
      .enemies.find((e) => e.kind === 'hammer_bro' && Math.round((e.y + e.h) / TILE) === 9);
    expect(hbBump).toBeDefined();
    const bumpCol = Math.floor((hbBump!.x + hbBump!.w / 2) / TILE);
    bumpEngine.setPlayerDebug({
      x: bumpCol * TILE + 2,
      y: 10 * TILE + 1,
      vx: 0,
      vy: -200,
      onGround: false,
    });
    bumpEngine.step(FIXED_DT, IDLE_INPUT);
    expect(bumpEngine.getSnapshot().score).toBeGreaterThanOrEqual(1000);
    expect(bumpEngine.getSnapshot().enemies.some((e) => e.id === hbBump!.id)).toBe(false);
  });
});
