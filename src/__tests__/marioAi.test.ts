import { describe, expect, it } from 'vitest';
import builtinBotSource from '../mario/ai/builtinBot.js?raw';
import { compileMarioBotSource } from '../mario/ai/compiler';
import { buildMarioAiPrompt, buildMarioEvolutionPrompt } from '../mario/ai/promptTemplate';
import { MarioBotRegistry } from '../mario/ai/registry';
import { MarioBotRunner } from '../mario/ai/runner';
import { FIXED_DT } from '../mario/constants';
import { MarioEngine } from '../mario/engine';

describe('超级马里奥 AI 沙盒与内置全自动通关测试', () => {
  it('支持剥离 Markdown 代码块并兼容 export / module.exports，拦截 eval 及语法错误', () => {
    const fenced = [
      '```js',
      'export function decide(state) {',
      '  return { right: true, jump: state.mario.onGround, run: true };',
      '}',
      '```',
    ].join('\n');
    const res = compileMarioBotSource(fenced);
    expect(res.ok).toBe(true);
    expect(typeof res.fn).toBe('function');

    const bad = compileMarioBotSource(`function decide() { eval("1+1"); }`);
    expect(bad.ok).toBe(false);
  });

  it('MarioBotRunner 自动合成 jumpPressed 脉冲并隔离运行期异常', () => {
    const runner = new MarioBotRunner();
    let count = 0;
    runner.setBot('test', 'Test', () => {
      count += 1;
      if (count >= 4) throw new Error('模拟故障');
      return { right: true, jump: true, run: true };
    });

    const engine = new MarioEngine();
    engine.selectLevel(0, true);

    const in1 = runner.stepDecision(engine.getSnapshot());
    expect(in1.jumpHeld).toBe(true);
    expect(in1.jumpPressed).toBe(true);

    const in2 = runner.stepDecision(engine.getSnapshot());
    expect(in2.jumpHeld).toBe(true);
    expect(in2.jumpPressed).toBe(false);

    // 抛异常不崩溃
    runner.stepDecision(engine.getSnapshot());
    const in4 = runner.stepDecision(engine.getSnapshot());
    expect(in4.right).toBe(false);
    expect(runner.getHealth().errorCount).toBe(1);
  });

  it('buildMarioAiPrompt 完整输出物理常数、瓦片表与 5 大经典关难点说明', () => {
    const prompt = buildMarioAiPrompt('DeepSeek');
    expect(prompt).toContain('DeepSeek');
    expect(prompt).toContain('World 1-1');
    expect(prompt).toContain('World 1-2');
    expect(prompt).toContain('World 1-4');
    expect(prompt).toContain('World 8-1');
    expect(prompt).toContain('World 8-3');
    expect(prompt).toContain('movingPlatforms');
    expect(prompt).toContain('firebars');
    expect(prompt).toContain('hazards');
    expect(prompt).toContain('localGrid');
    expect(prompt).toContain('function decide(state, memory)');
    expect(prompt).toContain('jump: false');
  });

  it('内置通关 AI 在 60 FPS 无头仿真下从 World 1-1 连续打通全部 5 大经典关至 VICTORY', () => {
    const compiled = compileMarioBotSource(builtinBotSource);
    expect(compiled.ok).toBe(true);

    const runner = new MarioBotRunner();
    runner.setBot('builtin', '内置通关AI', compiled.fn!);

    const engine = new MarioEngine();
    engine.startNewGame(0);

    let lastWorld = engine.getSnapshot().worldLabel;
    const visitedWorlds = new Set<string>([lastWorld]);
    const maxTicks = 60 * 220; // 最多 220 秒全 5 关仿真

    for (let t = 0; t < maxTicks; t++) {
      const snap = engine.getSnapshot();
      visitedWorlds.add(snap.worldLabel);
      if (snap.worldLabel !== lastWorld) {
        lastWorld = snap.worldLabel;
        runner.resetEpisode();
      }
      if (snap.phase === 'VICTORY' || snap.phase === 'GAME_OVER') {
        break;
      }
      const input = runner.stepDecision(snap);
      engine.step(FIXED_DT, input);
    }

    const finalSnap = engine.getSnapshot();
    const health = runner.getHealth();
    expect(Array.from(visitedWorlds)).toEqual(['1-1', '1-2', '1-4', '8-1', '8-3']);
    expect(finalSnap.phase).toBe('VICTORY');
    expect(finalSnap.lives).toBeGreaterThanOrEqual(1);
    expect(health.errorCount).toBe(0);
    expect(health.avgExecMs).toBeLessThan(2);
  });

  it('MarioBotRegistry 支持动态新增自定义模型、修改名称颜色及安全移除模型', () => {
    const runner = new MarioBotRunner();
    const registry = new MarioBotRegistry(runner);
    const initialCount = registry.getAll().length;

    const badAdd = registry.addBot({
      name: 'BadBot',
      source: 'function broken() {',
    });
    expect(badAdd.ok).toBe(false);

    const added = registry.addBot({
      name: 'Qwen-Turbo',
      source: 'function decide() { return { right: true, jump: false }; }',
    });
    expect(added.ok).toBe(true);
    expect(added.entry?.name).toBe('Qwen-Turbo');
    expect(added.entry?.isCustomModel).toBe(true);
    expect(registry.getAll().length).toBe(initialCount + 1);
    expect(registry.getActiveId()).toBe(added.entry!.id);

    const renamed = registry.updateSlotMeta(added.entry!.id, {
      name: 'Qwen3-Coder',
      color: '#ec4899',
    });
    expect(renamed).toBe(true);
    expect(registry.getActiveEntry().name).toBe('Qwen3-Coder');
    expect(registry.getActiveEntry().color).toBe('#ec4899');
    expect(runner.getHealth().sourceName).toBe('Qwen3-Coder');

    // 禁止移除内置通关基准 builtin
    const removeBuiltin = registry.removeBot('builtin');
    expect(removeBuiltin.ok).toBe(false);

    // 移除自定义模型后回退到 builtin
    const removed = registry.removeBot(added.entry!.id);
    expect(removed.ok).toBe(true);
    expect(registry.getAll().length).toBe(initialCount);
    expect(registry.getActiveId()).toBe('builtin');
  });

  it('buildMarioEvolutionPrompt 正确汇总战绩进度、异常信息与当前源码', () => {
    const evo = buildMarioEvolutionPrompt({
      modelName: 'Grok',
      source: 'function decide() { return { right: true }; }',
      record: {
        bestWorld: '1-2',
        bestProgressPct: 68,
        bestScore: 12400,
        clearedAll: false,
        bestTimeUsed: null,
        runs: 2,
      },
      lastError: 'TypeError: Cannot read properties of undefined',
      lastDebugLabel: '冲刺前进',
    });
    expect(evo).toContain('Grok');
    expect(evo).toContain('1-2');
    expect(evo).toContain('68%');
    expect(evo).toContain('12400');
    expect(evo).toContain('TypeError: Cannot read properties of undefined');
    expect(evo).toContain('冲刺前进');
    expect(evo).toContain('function decide() { return { right: true }; }');
  });
});
