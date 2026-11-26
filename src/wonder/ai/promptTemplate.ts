import {
  FIXED_DT,
  GLIDE_FALL_SPEED,
  GRAVITY_FALL,
  GRAVITY_HOLD,
  JUMP_VEL,
  LOW_GRAVITY_SCALE,
  RUN_JUMP_VEL,
  RUN_MAX_SPEED,
  TILE,
  WALK_MAX_SPEED,
  WALL_JUMP_VX,
  WALL_JUMP_VY,
} from '../constants';
import { WonderBotScoreRecord } from './types';

export function buildWonderAiPrompt(modelName?: string): string {
  const target = modelName
    ? `本次请你为参赛槽位 **${modelName}** 编写一套全自动通关 AI 脚本`
    : `请你编写一套全自动通关 AI 脚本，挑战打通全部 3 个 Switch 惊奇关卡`;

  return `# Switch《超级马力欧兄弟 惊奇》(HD 2D) 自动通关 AI 编程任务

## 一、挑战背景与 3 大关卡
本项目基于 **960 × 540（16:9 Switch 逻辑画布，TILE = ${TILE}px，共 15 行）** 与 **60 FPS** 物理引擎打造，还原《超级马力欧兄弟 惊奇》三大代表关卡：
1. **W1-1 水管大游行广场**（花王国草甸）：包含大象果变身、跳跳花 \`hoppycat\`、惊奇花触发 **\`crawling_pipes\`（活水管蠕动游行，4 根 \`movingPipes\` 越过深渊）** 与惊奇种子。
2. **W1-2 落日狂奔牦牛峡谷**（金橙晚霞）：包含蹬墙跳高台、5~6 格宽谷（可助跑跳或用 **帽子滑翔伞** 飞越），惊奇花触发 **\`bulrush_stampede\`（狂奔牦牛 \`bulrush\` 撞碎脆砖墙）**。
3. **W4-1 星夜失重云端塔**（奇幻云海）：包含单向穿行云台（Tile \`13\`）、惊奇花触发 **\`low_gravity\`（重力降为 ${LOW_GRAVITY_SCALE} 倍的失重浮岛跃进）**。

我们采用 **Code-as-Agent** 模式测评各大模型的控制脚本能力。${target}，沙盒将按 W1-1 → W1-2 → W4-1 顺序实时托管运行并计入排行榜。

---

## 二、现代 Switch 核心机制与物理常数
- **分辨率与步长**：\`dt = ${FIXED_DT.toFixed(6)}s\`，\`tileSize = ${TILE}px\`，地面通常在 \`row 13\`（\`y = 468\`）。
- **速度与跳跃**：步行 \`${WALK_MAX_SPEED}\` / 冲刺 \`${RUN_MAX_SPEED} px/s\`；起跳初速度 \`${JUMP_VEL}\` / \`${RUN_JUMP_VEL} px/s\`；轻重力 \`${GRAVITY_HOLD}\`，强重力 \`${GRAVITY_FALL}\`。
- **上升沿防坑（极为重要！）**：
  - 落地后只有 \`jump\` 从 \`false\` 变为 \`true\` 的上升沿才会重新起跳（\`mario.onGround\` 时若上一帧为 \`true\`，请务必输出 1 帧 \`jump: false\`）。
  - 挥动大象鼻或发火球（\`action: true\`）同样采用上升沿触发 \`actionPressed\`，发完下一帧需归 \`false\`。
- **Switch 独占特技**：
  - **帽子滑翔伞（\`badge === 'parachute'\`）**：空中下落（\`vy > 0\`）且按住 \`jump: true\` 会开伞将下落速度限制在 \`${GLIDE_FALL_SPEED} px/s\`，轻松飞越宽谷或降落在移动活水管上；松开 \`jump: false\` 立刻收伞下落。
  - **蹬墙跳（\`mario.onWall !== 0\`）**：空中贴墙时会减速滑行，输出 \`jump: true\` 上升沿即以 \`vx = ±${WALL_JUMP_VX}, vy = ${WALL_JUMP_VY}\` 反向弹出。
  - **大象形态（\`power === 'elephant'\`）**：\`action: true\` 挥舞长鼻直接拍碎前方 \`BRICK (2)\` 或打飞 \`46px\` 内敌人！
  - **单向白云平台（Tile \`13\`）**：只从上方承重，可从正下方直接穿过跃上。

---

## 三、TileType 与 Decide 函数签名
- \`0\`：空气；\`1\`：草皮泥土；\`2\`：可碎砖块；\`3\`：问号砖；\`4\`：已顶空砖；\`5\`：硬石阶梯；\`7,8,9,10\`：绿水管；\`11,12\`：终点旗杆；\`13\`：单向穿行白云台。

\`\`\`js
function decide(state, memory) {
  // state:
  // - levelIndex (0..2), worldLabel ('W1-1'|'W1-2'|'W4-1'), badge, flagX, tileSize (36), levelRows (15)
  // - mario: { x, y, vx, vy, w, h, facing, power ('small'|'super'|'fire'|'elephant'), onGround, gliding, onWall, trunkCooldown, invincible }
  // - wonder: { active, effect ('crawling_pipes'|'bulrush_stampede'|'low_gravity'), flower: { x, y, collected }, seed: { x, y, collected } }
  // - localStartCol, localGrid[15][21] -> 读写：localGrid[row][globalCol - localStartCol]
  // - enemies: Array<{ kind ('goomba'|'koopa'|'piranha'|'hoppycat'|'bulrush'), x, y, vx, vy, w, h, shellState?, piranhaOffset?, piranhaPhase?, charging? }>
  // - items: Array<{ kind ('mushroom'|'flower'|'elephant_fruit'|'oneup'), x, y, vx, vy }>
  // - movingPipes: Array<{ x, y, w, h, vx }>
  // - purpleCoins: Array<{ slotIndex, x, y }>
  return {
    left: false,
    right: true,
    down: false,
    jump: false,
    run: true,
    action: false, // 象鼻挥扫或发射火球（需要 false -> true 上升沿）
    debug: { label: '冲刺', targetX: state.mario.x + 72, targetY: state.mario.y, arc: [] }
  };
}
\`\`\`

---

## 四、输出格式要求
- 请只输出完整、可直接运行的 JavaScript \`function decide(state, memory) { ... }\` 代码，禁止调用 \`fetch/window/eval\`，并确保单帧执行均值远小于 \`1ms\`。`;
}

export function buildWonderEvolutionPrompt(opts: {
  modelName: string;
  source: string;
  record: WonderBotScoreRecord;
  lastError?: string | null;
  lastDebugLabel?: string;
}): string {
  const errorLine = opts.lastError ? `\n- **最近运行异常**：\`${opts.lastError}\`` : '';
  const debugLine = opts.lastDebugLabel ? `\n- **停滞前状态标签**：\`${opts.lastDebugLabel}\`` : '';
  return `# Switch《超级马力欧兄弟 惊奇》AI 脚本战绩复盘与优化请求

请帮我优化参赛模型 **${opts.modelName}** 的控制脚本，冲击 W1-1 → W1-2 → W4-1 一命通关与更高 10 紫花币 / 惊奇种子收集分！

## 当前战绩
- **最远到达关卡**：\`${opts.record.bestWorld}\`（本关进度 \`${opts.record.bestProgressPct}%\`）
- **历史最高分**：\`${opts.record.bestScore}\`
- **通关状态**：${opts.record.clearedAll ? `已全部通关（${opts.record.bestTimeUsed?.toFixed(1) ?? '-'}s）` : '尚未打通全 3 关'}${errorLine}${debugLine}

## 当前脚本源码
\`\`\`js
${opts.source.trim()}
\`\`\`

请分析最可能卡住的位置（活水管节奏、帽子滑翔时机、跃过狂奔牦牛或失重裂谷控制），并返回优化后的完整 \`function decide(state, memory)\` JavaScript 代码。`;
}
