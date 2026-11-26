import { describe, expect, it } from 'vitest';
import builtinWonderBotSource from '../wonder/ai/builtinBot.js?raw';
import { compileWonderBotSource } from '../wonder/ai/compiler';
import { buildWonderAiPrompt } from '../wonder/ai/promptTemplate';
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

  it('buildWonderAiPrompt 包含 Switch 惊奇 3 关与滑翔伞/大象/活水管 API 规范', () => {
    const prompt = buildWonderAiPrompt('DeepSeek');
    expect(prompt).toContain('DeepSeek');
    expect(prompt).toContain('W1-1');
    expect(prompt).toContain('W1-2');
    expect(prompt).toContain('W4-1');
    expect(prompt).toContain('elephant');
    expect(prompt).toContain('parachute');
    expect(prompt).toContain('movingPipes');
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

  it('内置惊奇 AI 在 60 FPS 无头仿真下从 W1-1 连续打通全 3 关至 VICTORY', () => {
    const compiled = compileWonderBotSource(builtinWonderBotSource);
    expect(compiled.ok).toBe(true);

    const runner = new WonderBotRunner();
    runner.setBot('builtin', '内置惊奇AI', compiled.fn!);

    const engine = new WonderEngine();
    engine.startNewGame(0);

    let lastWorld = engine.getSnapshot().worldLabel;
    const visitedWorlds = new Set<string>([lastWorld]);
    const wonderTriggeredWorlds = new Set<string>();
    const collectedSeedWorlds = new Set<string>();

    const maxTicks = 60 * 140;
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
      engine.step(FIXED_DT, runner.stepDecision(snap));
    }

    const finalSnap = engine.getSnapshot();
    const health = runner.getHealth();
    expect(Array.from(visitedWorlds)).toEqual(['W1-1', 'W1-2', 'W4-1']);
    expect(Array.from(wonderTriggeredWorlds)).toEqual(['W1-1', 'W1-2', 'W4-1']);
    expect(collectedSeedWorlds.size).toBeGreaterThanOrEqual(2);
    expect(finalSnap.phase).toBe('VICTORY');
    expect(finalSnap.lives).toBeGreaterThanOrEqual(1);
    expect(health.errorCount).toBe(0);
    expect(health.avgExecMs).toBeLessThan(2);
  });
});
