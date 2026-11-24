import { describe, expect, it } from 'vitest';
import { BotRegistry } from '../bots/registry';
import { FIXED_DT, NEW_BOT_TEMPLATE } from '../engine/constants';
import { ArenaEngine } from '../engine/match';
import { compileBotSource, preprocessBotSource } from '../sandbox/compiler';
import { BotSandboxRunner, sanitizeCommand } from '../sandbox/runner';
import gptSource from '../bots/gpt.bot.js?raw';
import claudeSource from '../bots/claude.bot.js?raw';
import geminiSource from '../bots/gemini.bot.js?raw';
import deepseekSource from '../bots/deepseek.bot.js?raw';
import doubaoSource from '../bots/doubao.bot.js?raw';

describe('Bot 沙盒编译器与多模型无头集成测试', () => {
  it('能正确剥离 Markdown 代码块并兼容 export / module.exports 多种写法', () => {
    const fenced = [
      '```javascript',
      'export function decide(state, memory) {',
      '  memory.seen = (memory.seen || 0) + 1;',
      '  return { move: 0.5, turn: -0.3, shoot: false };',
      '}',
      '```',
    ].join('\n');

    const cleaned = preprocessBotSource(fenced);
    expect(cleaned).not.toContain('```');

    const res = compileBotSource(fenced);
    expect(res.ok).toBe(true);
    expect(typeof res.fn).toBe('function');

    const cjs = `
      module.exports = function(state) {
        return { move: 1, turn: 0, shoot: state.me.cooldown <= 0 };
      };
    `;
    const resCjs = compileBotSource(cjs);
    expect(resCjs.ok).toBe(true);
  });

  it('沙盒异常隔离：抛出异常或返回越界指令时不影响其余槽位与引擎运行', () => {
    const sandbox = new BotSandboxRunner();
    const badRes = compileBotSource(`
      function decide() {
        throw new Error('模拟大模型代码运行时异常');
      }
    `);
    // 冒烟阶段即捕获到报错
    expect(badRes.ok).toBe(false);

    // 运行期偶发报错隔离测试
    let count = 0;
    sandbox.registerSlot('bad', 'BadBot', () => {
      count += 1;
      if (count >= 2) throw new Error('boom');
      return { move: 999, turn: -999, shoot: 1 };
    });
    sandbox.registerSlot('good', 'GoodBot', () => ({ move: 1, turn: 0, shoot: false }));

    const cmdSanitized = sanitizeCommand({ move: 99, turn: -99, shoot: 'yes' });
    expect(cmdSanitized.move).toBe(1);
    expect(cmdSanitized.turn).toBe(-1);
    expect(cmdSanitized.shoot).toBe(true);

    const engine = new ArenaEngine({
      slots: [
        { id: 'bad', name: 'Bad', color: '#ef4444' },
        { id: 'good', name: 'Good', color: '#10a37f' },
      ],
      config: { totalRounds: 1 },
      sandbox,
    });

    // 跑 80 帧应平稳推进且不崩溃
    for (let i = 0; i < 80; i++) {
      engine.step(FIXED_DT);
    }
    const snap = engine.getSnapshot();
    expect(snap.health['bad'].errorCount).toBeGreaterThan(0);
    expect(snap.health['bad'].tripped).toBe(true);
    expect(snap.health['good'].errorCount).toBe(0);
    expect(snap.health['good'].tripped).toBe(false);
  });

  it('5 个内置基准 Bot 编译成功并连续完成 5 局无头对抗：零异常且单帧总耗时合理', () => {
    const bots = [
      { id: 'gpt', name: 'GPT', color: '#10a37f', src: gptSource },
      { id: 'claude', name: 'Claude', color: '#d97757', src: claudeSource },
      { id: 'gemini', name: 'Gemini', color: '#4285f4', src: geminiSource },
      { id: 'deepseek', name: 'DeepSeek', color: '#6366f1', src: deepseekSource },
      { id: 'doubao', name: '豆包', color: '#ef4444', src: doubaoSource },
    ];

    const sandbox = new BotSandboxRunner();
    for (const b of bots) {
      const compiled = compileBotSource(b.src);
      expect(compiled.ok).toBe(true);
      sandbox.registerSlot(b.id, `${b.id}.bot.js`, compiled.fn!);
    }

    const engine = new ArenaEngine({
      slots: bots.map(({ id, name, color }) => ({ id, name, color })),
      config: { totalRounds: 5, roundTimeLimit: 25, postKillBuffer: 1.5 },
      sandbox,
    });

    // 最多推进 5 局 × (30s × 60帧)
    const maxTotalTicks = 5 * 35 * 60;
    for (let i = 0; i < maxTotalTicks; i++) {
      engine.step(FIXED_DT);
      if (engine.getSnapshot().phase === 'SERIES_OVER') {
        break;
      }
    }

    const finalSnap = engine.getSnapshot();
    expect(finalSnap.phase).toBe('SERIES_OVER');
    expect(finalSnap.roundHistory).toHaveLength(5);

    let totalAvgMs = 0;
    for (const b of bots) {
      const h = finalSnap.health[b.id];
      expect(h.errorCount).toBe(0);
      expect(h.tripped).toBe(false);
      expect(h.callCount).toBeGreaterThan(0);
      totalAvgMs += h.avgExecMs;
    }

    // 5 个 Bot 合计每帧执行平均耗时应远低于 16.6ms（正常通常 < 2ms）
    expect(totalAvgMs).toBeLessThan(10);
  });

  it('BotRegistry 支持动态新增模型、改色改名、移除与 ArenaEngine 自动扩容开战', () => {
    const sandbox = new BotSandboxRunner();
    const registry = new BotRegistry(sandbox);
    expect(registry.getAll()).toHaveLength(5);

    const added = registry.addBot({
      name: 'Qwen-Max',
      source: NEW_BOT_TEMPLATE,
    });
    expect(added.ok).toBe(true);
    expect(added.entry?.name).toBe('Qwen-Max');
    expect(registry.getAll()).toHaveLength(6);

    const added2 = registry.addBot({
      name: 'Kimi-K2',
      color: '#0891b2',
      source: NEW_BOT_TEMPLATE,
    });
    expect(added2.ok).toBe(true);
    expect(registry.getAll()).toHaveLength(7);

    // 同步到引擎，auto 模式下 7 车应自动扩容到 11×7 迷宫
    const engine = new ArenaEngine({
      slots: registry.getSlotConfigs(),
      sandbox,
    });
    let snap = engine.getSnapshot();
    expect(snap.tanks).toHaveLength(7);
    expect(snap.maze.cols).toBe(11);
    expect(snap.maze.rows).toBe(7);

    // 跑 120 帧确认 7 车新模板无任何异常
    for (let i = 0; i < 120; i++) {
      engine.step(FIXED_DT);
    }
    snap = engine.getSnapshot();
    expect(snap.health[added.entry!.id].errorCount).toBe(0);
    expect(snap.health[added2.entry!.id].errorCount).toBe(0);

    // 删掉两个新增模型后，syncSlots 应缩回 5 车与 9×6 迷宫
    expect(registry.removeBot(added.entry!.id).ok).toBe(true);
    expect(registry.removeBot(added2.entry!.id).ok).toBe(true);
    engine.syncSlots(registry.getSlotConfigs());
    snap = engine.getSnapshot();
    expect(snap.tanks).toHaveLength(5);
    expect(snap.maze.cols).toBe(9);
    expect(snap.maze.rows).toBe(6);

    // 验证最少保留 2 车限制
    for (const entry of registry.getAll().slice(0, 3)) {
      expect(registry.removeBot(entry.id).ok).toBe(true);
    }
    expect(registry.getAll()).toHaveLength(2);
    const overDelete = registry.removeBot(registry.getAll()[0].id);
    expect(overDelete.ok).toBe(false);
  });
});
