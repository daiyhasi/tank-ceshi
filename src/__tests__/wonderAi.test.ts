import { describe, expect, it } from 'vitest';
import builtinWonderBotSource from '../wonder/ai/builtinBot.js?raw';
import { compileWonderBotSource } from '../wonder/ai/compiler';
import { buildWonderAiPrompt, buildWonderEvolutionPrompt } from '../wonder/ai/promptTemplate';
import { WonderBotRegistry } from '../wonder/ai/registry';
import { WonderBotRunner } from '../wonder/ai/runner';
import { FIXED_DT } from '../wonder/constants';
import { WonderEngine } from '../wonder/engine';

describe('Switch《超级马力欧兄弟 惊奇》AI 沙盒与内置全关通关测试', () => {
  it('沙盒支持剥离 Markdown 代码围栏与导出兼容，并拦截 eval', () => {
    const fenced = [
      '```js',
      'export function decide(state) {',
      '  return { right: true, jump: state.mario.onGround, action: false };',
      '}',
      '```',
    ].join('\n');
    const ok = compileWonderBotSource(fenced);
    expect(ok.ok).toBe(true);
    expect(typeof ok.fn).toBe('function');

    const blocked = compileWonderBotSource('function decide(){ return eval("1+1"); }');
    expect(blocked.ok).toBe(false);
  });

  it('WonderBotRunner 合成 jumpPressed / actionPressed 脉冲并隔离异常', () => {
    const runner = new WonderBotRunner();
    let n = 0;
    runner.setBot('t', 'Test', () => {
      n += 1;
      if (n >= 4) throw new Error('测试异常');
      return { right: true, jump: true, action: true };
    });

    const engine = new WonderEngine();
    engine.selectLevel(0, true);

    const i1 = runner.stepDecision(engine.getSnapshot());
    expect(i1.jumpPressed).toBe(true);
    expect(i1.actionPressed).toBe(true);

    const i2 = runner.stepDecision(engine.getSnapshot());
    expect(i2.jumpPressed).toBe(false);
    expect(i2.actionPressed).toBe(false);

    runner.stepDecision(engine.getSnapshot());
    const i4 = runner.stepDecision(engine.getSnapshot());
    expect(i4.right).toBe(false);
    expect(runner.getHealth().errorCount).toBe(1);
  });

  it('buildWonderAiPrompt 与 buildWonderEvolutionPrompt 包含 Switch 惊奇 4 关、快慢刀碰撞与全量 API 规范', () => {
    const prompt = buildWonderAiPrompt('DeepSeek');
    expect(prompt).toContain('DeepSeek');
    expect(prompt).toContain('4 大关卡');
    expect(prompt).not.toContain('3 大关卡');
    expect(prompt).toContain('W1-1');
    expect(prompt).toContain('W1-2');
    expect(prompt).toContain('W4-1');
    expect(prompt).toContain('SP-1');
    expect(prompt).toContain('55');
    expect(prompt).toContain('rhythm_frenzy');
    expect(prompt).toContain('beat');
    expect(prompt).toContain('fireBars');
    expect(prompt).toContain('elephant');
    expect(prompt).toContain('parachute');
    expect(prompt).toContain('movingPipes');
    expect(prompt).toContain('surge');
    expect(prompt).toContain('beat_shift');
    expect(prompt).toContain('pendulum');
    expect(prompt).toContain('1.18');
    expect(prompt).toContain('JUMP_BUFFER_TIME');
    expect(prompt).toContain('0.11');
    expect(prompt).toContain('COYOTE_TIME');
    expect(prompt).toContain('0.1');
    expect(prompt).toContain('balls - 1');
    expect(prompt).toContain('constants');

    const evoPrompt = buildWonderEvolutionPrompt({
      modelName: 'DeepSeek',
      source: 'function decide() { return { right: true }; }',
      record: {
        bestWorld: 'SP-1',
        bestProgressPct: 58,
        bestScore: 4400,
        clearedAll: false,
        bestTimeUsed: null,
        runs: 2,
      },
      lastDebugLabel: '等火杆',
    });
    expect(evoPrompt).toContain('尚未打通全 4 关');
    expect(evoPrompt).not.toContain('全 3 关');
    expect(evoPrompt).toContain('pendulum');
    expect(evoPrompt).toContain('surge');
    expect(evoPrompt).toContain('等火杆');
  });

  it('WonderBotRegistry 支持新增模型、更新名称与删除非内置模型', () => {
    const runner = new WonderBotRunner();
    const reg = new WonderBotRegistry(runner);
    const baseLen = reg.getAll().length;

    const added = reg.addBot({
      name: 'Kimi-Wonder',
      source: 'function decide(){ return { right: true, jump: false }; }',
    });
    expect(added.ok).toBe(true);
    expect(reg.getAll().length).toBe(baseLen + 1);

    expect(reg.updateSlotMeta(added.entry!.id, { name: 'Kimi-Pro' })).toBe(true);
    expect(reg.getActiveEntry().name).toBe('Kimi-Pro');
    expect(reg.removeBot('builtin').ok).toBe(false);
    expect(reg.removeBot(added.entry!.id).ok).toBe(true);
    expect(reg.getAll().length).toBe(baseLen);
  });

  it('内置惊奇 AI 在 60 FPS 严格 PLAYING 步进下从 W1-1 连续打通全 4 关至 VICTORY', () => {
    const compiled = compileWonderBotSource(builtinWonderBotSource);
    expect(compiled.ok).toBe(true);

    const idleInput = {
      left: false,
      right: false,
      down: false,
      jumpHeld: false,
      jumpPressed: false,
      runHeld: false,
      actionHeld: false,
      actionPressed: false,
    };

    const runner = new WonderBotRunner();
    runner.setBot('builtin', '内置惊奇AI', compiled.fn!);

    const engine = new WonderEngine();
    engine.startNewGame(0);

    let lastWorld = engine.getSnapshot().worldLabel;
    const visitedWorlds = new Set<string>([lastWorld]);
    const wonderTriggeredWorlds = new Set<string>();
    const collectedSeedWorlds = new Set<string>();

    const maxTicks = 60 * 240;
    for (let t = 0; t < maxTicks; t++) {
      const snap = engine.getSnapshot();
      visitedWorlds.add(snap.worldLabel);
      if (snap.wonderActive) wonderTriggeredWorlds.add(snap.worldLabel);
      if (snap.wonderSeedCollected) collectedSeedWorlds.add(snap.worldLabel);
      if (snap.worldLabel !== lastWorld) {
        lastWorld = snap.worldLabel;
        runner.resetEpisode();
      }
      if (snap.phase === 'VICTORY' || snap.phase === 'GAME_OVER') break;
      const input = snap.phase === 'PLAYING' ? runner.stepDecision(snap) : idleInput;
      engine.step(FIXED_DT, input);
    }

    const finalSnap = engine.getSnapshot();
    const health = runner.getHealth();
    expect(Array.from(visitedWorlds)).toEqual(['W1-1', 'W1-2', 'W4-1', 'SP-1']);
    expect(Array.from(wonderTriggeredWorlds)).toEqual(['W1-1', 'W1-2', 'W4-1', 'SP-1']);
    expect(collectedSeedWorlds.size).toBeGreaterThanOrEqual(3);
    expect(finalSnap.phase).toBe('VICTORY');
    expect(finalSnap.lives).toBeGreaterThanOrEqual(4);
    expect(health.errorCount).toBe(0);
    expect(health.avgExecMs).toBeLessThan(2);
  });

  it('直选 SP-1 在严格 PLAYING 步进与不同初始延迟下稳定通关', () => {
    const compiled = compileWonderBotSource(builtinWonderBotSource);
    expect(compiled.ok).toBe(true);

    const idleInput = {
      left: false,
      right: false,
      down: false,
      jumpHeld: false,
      jumpPressed: false,
      runHeld: false,
      actionHeld: false,
      actionPressed: false,
    };

    for (const delayAiTicks of [0, 60]) {
      const runner = new WonderBotRunner();
      runner.setBot('builtin', '内置惊奇AI', compiled.fn!);

      const engine = new WonderEngine();
      engine.selectLevel(3, false);

      let playingTicks = 0;
      let triggeredWonder = false;
      const maxTicks = 60 * 160;
      for (let t = 0; t < maxTicks; t++) {
        const snap = engine.getSnapshot();
        if (snap.wonderActive) triggeredWonder = true;
        if (snap.phase === 'VICTORY' || snap.phase === 'GAME_OVER') break;
        let input = idleInput;
        if (snap.phase === 'PLAYING') {
          playingTicks += 1;
          if (playingTicks > delayAiTicks) {
            input = runner.stepDecision(snap);
          }
        }
        engine.step(FIXED_DT, input);
      }

      const finalSnap = engine.getSnapshot();
      const health = runner.getHealth();
      expect(finalSnap.phase).toBe('VICTORY');
      expect(triggeredWonder).toBe(true);
      expect(finalSnap.lives).toBeGreaterThanOrEqual(delayAiTicks === 0 ? 4 : 3);
      expect(health.errorCount).toBe(0);
      expect(health.avgExecMs).toBeLessThan(2);
    }
  });
});
