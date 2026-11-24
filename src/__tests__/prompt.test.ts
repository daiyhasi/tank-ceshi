import { describe, expect, it } from 'vitest';
import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  BULLET_SPEED,
  FIRE_COOLDOWN,
  SELF_HIT_GRACE_TIME,
  TANK_SPEED,
  TANK_TURN_SPEED,
} from '../engine/constants';
import { buildInitialBotPrompt, buildUniversalBotPrompt } from '../ui/promptTemplates';

describe('通用大模型参赛提示词生成器', () => {
  it('默认生成的提示词完整涵盖工程目的、物理常数、沙盒接口与防坑约束', () => {
    const prompt = buildUniversalBotPrompt();

    // 工程目的与架构关键词
    expect(prompt).toContain('TANK ARENA');
    expect(prompt).toContain('《坦克动荡》');
    expect(prompt).toContain('Code-as-Agent');
    expect(prompt).toContain('60 FPS');
    expect(prompt).toContain('360°');

    // 关键物理常数
    expect(prompt).toContain(`${ARENA_WIDTH} × ${ARENA_HEIGHT}`);
    expect(prompt).toContain(`${TANK_SPEED} px/s`);
    expect(prompt).toContain(`${BULLET_SPEED} px/s`);
    expect(prompt).toContain(`${TANK_TURN_SPEED} rad/s`);
    expect(prompt).toContain(`${FIRE_COOLDOWN}s`);
    expect(prompt).toContain(`${SELF_HIT_GRACE_TIME}s`);

    // 沙盒函数签名与限制
    expect(prompt).toContain('function decide(state, memory)');
    expect(prompt).toContain('state.walls');
    expect(prompt).toContain('state.enemies');
    expect(prompt).toContain('state.bullets');
    expect(prompt).toContain('禁止贴墙开火');
    expect(prompt).toContain('fetch');
  });

  it('支持传入自定义赛制配置与参赛模型名称列表', () => {
    const prompt = buildUniversalBotPrompt({
      modelName: 'DeepSeek-R1',
      config: {
        totalRounds: 20,
        roundTimeLimit: 45,
        postKillBuffer: 2.5,
        braidRatio: 0.3,
      },
      competitorNames: ['GPT-5', 'Claude', 'DeepSeek-R1'],
    });

    expect(prompt).toContain('DeepSeek-R1');
    expect(prompt).toContain('GPT-5、Claude、DeepSeek-R1');
    expect(prompt).toContain('3 辆坦克同场混战');
    expect(prompt).toContain('20 局');
    expect(prompt).toContain('45 秒');
    expect(prompt).toContain('2.5 秒');
    expect(prompt).toContain('30%');

    const slotPrompt = buildInitialBotPrompt('Gemini');
    expect(slotPrompt).toContain('Gemini');
    expect(slotPrompt).toContain('Code-as-Agent');
  });
});
