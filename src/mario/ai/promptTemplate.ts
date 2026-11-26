import { MarioBotScoreRecord } from './types';
import {
  FIXED_DT,
  GRAVITY_FALL,
  GRAVITY_HOLD,
  JUMP_VEL,
  MARIO_WIDTH,
  RUN_JUMP_VEL,
  RUN_MAX_SPEED,
  TILE,
  WALK_MAX_SPEED,
} from '../constants';

/**
 * 生成供外部大模型编写 FC 超级马里奥 AI 的完整规格说明与开发 Prompt
 */
export function buildMarioAiPrompt(modelName?: string): string {
  const targetDesc = modelName
    ? `本次请你为参赛槽位 **${modelName}** 编写一套全自动通关 AI 脚本`
    : `请你编写一套全自动通关 AI 控制脚本，挑战在网页端一命打通 5 大经典关`;

  return `# FC 红白机《超级马里奥兄弟》（5 大经典关全集）自动通关 AI 编程任务

## 一、工程目的与挑战背景
这是一个基于原生 NES 分辨率（\`256 × 240\`）和 **60 FPS** 物理引擎复刻的网页版《超级马里奥兄弟》，共还原 5 个极具代表性的经典与高难度关卡：
- **World 1-1**（地上晴空起点，212 格宽）
- **World 1-2**（地下洞穴与双移动升降平台，176 格宽）
- **World 1-4**（库巴熔岩城堡，旋转火棒 + 铁桥库巴 + 金斧头，162 格宽）
- **World 8-1**（300 秒限时暗夜长跑，高密度怪群与微岛深渊极限连跳，204 格宽）
- **World 8-3**（城堡外墙与双层砖台锤子兄弟飞锤弹幕战，186 格宽）

我们采用 **Code-as-Agent** 模式测试不同大模型编写实时横版动作 AI 的能力。${targetDesc}，代码将被粘贴进页面内的安全沙盒中实时 60 FPS 自动通关打榜（按最远进度、得分与 5 关通关总用时排名）。

---

## 二、精确物理常数与五关核心难点
- **步长与瓦片**：\`dt = 1/60 ≈ ${FIXED_DT.toFixed(6)}s\`，每格 \`tileSize = ${TILE}px\`，总高 \`15\` 行（\`y = 0..239\`，地面通常在 \`row 13..14\`，顶面 \`y = 208\`）。
- **马里奥参数**：碰撞宽 \`${MARIO_WIDTH}px\`，小高 \`16px\`、大/火焰高 \`30px\`；步行 \`${WALK_MAX_SPEED} px/s\`、冲刺 \`${RUN_MAX_SPEED} px/s\`。
- **跳跃物理（极为重要！）**：
  - 跳跃初速度：步行跳 \`${JUMP_VEL} px/s\`，冲刺跳 \`${RUN_JUMP_VEL} px/s\`。
  - **可变跳高**：上升期（\`vy < 0\`）持续按住 \`jump: true\` 时重力为轻重力 \`${GRAVITY_HOLD} px/s²\`（可跳约 \`5\` 格高）；一旦松开 \`jump: false\` 立即切换为强重力 \`${GRAVITY_FALL} px/s²\`。
  - **触发机制（必读防坑！）**：引擎**仅在落地后 \`jump\` 从 \`false\` 变为 \`true\` 的上升沿**才会重新起跳！因此当 \`mario.onGround === true\` 且上一帧输出过 \`jump: true\` 时，**必须主动输出 1 帧 \`jump: false\`** 才能完成连续跳跃！
- **关卡难点提醒**：
  1. **World 1-1**：含 3 处深坑、4 根高低绿水管（第 3 根内有定时伸缩的 **食人花 \`piranha\`**）、板栗仔/绿乌龟及终点 8 级台阶与旗杆。
  2. **World 1-2**：第 \`2\` 行（\`row 2\`）存在**青蓝地下天花板**（扫描前方障碍物时**必须忽略 \`row <= 2\`**！）；末段有 **15 格超宽深渊（仅靠 \`movingPlatforms\` 跨越）**，需在岸边与平台中心等待合适高度窗再跳跃。
  3. **World 1-4（库巴城堡）**：有**致命熔岩 \`13\`（必须当坑跨过）**、多根**旋转火焰棒（\`firebars\` / \`hazards\` 中的 \`fireball_node\`）**，以及铁桥 \`14\` 上的 **喷火库巴 \`bowser\`**（不可踩头，只能用 5 发火球击杀，或等库巴跳起时钻过并触碰桥末金斧头 \`15\` 砍桥过关）。
  4. **World 8-1**：仅有 \`300\` 秒紧迫时间，多处 3～4 格宽深渊与 **2 格宽独立微岛** 连跳，落地瞬间需极快释放再起跳。
  5. **World 8-3**：公认最难常规关，包含两组站在上下双层砖台间跳换并持续丢飞锤（\`hazards\` 中的 \`hammer\`）的 **\`hammer_bro\`（锤子兄弟）**；可通过等待高跳钻过、从下顶砖反杀或低跳迎上踩头应对。

---

## 三、TileType 瓦片编码与沙盒函数签名
### 瓦片数字枚举（\`state.localGrid[row][colOffset]\`）
- \`0\`：空气（可穿过，未顶出的隐藏砖也显示为 \`0\`）
- \`1\`：地面砖（实体）
- \`2\`：普通砖块（实体，大马里奥可顶碎）
- \`3\`：问号砖块（实体，顶出金币/蘑菇/火焰花）
- \`4\`：空砖（实体）
- \`5\`：阶梯/城堡硬石块（实体）
- \`7, 8, 9, 10\`：绿色水管四块（实体）
- \`11, 12\`：终点旗杆顶球与竖杆（非阻挡，触碰过关）
- \`13\`：城堡熔岩（致命危险区域，严禁踩踏）
- \`14\`：城堡铁桥（实体可站立）
- \`15\`：城堡终点金斧头（非阻挡，触碰即拆桥击败库巴过关）

### 函数签名
\`\`\`js
function decide(state, memory) {
  // state 包含（只读快照）：
  // - tick, levelIndex (0=1-1, 1=1-2, 2=1-4, 3=8-1, 4=8-3), worldLabel, theme ('overworld'|'underground'|'castle')
  // - score, coins, lives, time, cameraX, tileSize (16), levelCols, levelRows (15), flagX (终点旗杆或斧头 X)
  // - mario: { x, y, vx, vy, w, h, facing, power ('small'|'big'|'fire'), onGround, crouching, invincible }
  // - localStartCol: number          // localGrid 第 0 列对应的全局列号 (通常为马里奥列 - 2)
  // - localGrid: number[15][17]      // 马里奥周围 15 行 × 17 列瓦片矩阵！
  //   取全局 (globalCol, row) 瓦片写法：localGrid[row][globalCol - localStartCol]
  // - enemies: Array<{ id, kind ('goomba'|'koopa'|'piranha'|'hammer_bro'|'bowser'), x, y, vx, vy, w, h, hp?, shellState?, piranhaOffset?, piranhaPhase? }>
  // - items: Array<{ kind ('mushroom'|'flower'|'oneup'), x, y, vx, vy }>
  // - movingPlatforms: Array<{ x, y, w, h, vy, minY, maxY }>
  // - firebars: Array<{ pivotX, pivotY, balls, spacing, angle, angularSpeed }>
  // - hazards: Array<{ kind ('fireball_node'|'hammer'|'bowser_fire'), x, y, vx, vy, w, h }>
  // - constants: { dt, walkMaxSpeed, runMaxSpeed, jumpVel, runJumpVel, gravityHold, gravityFall }
  // memory: 当前运行私有持久化对象（换关或重开自动清空）

  return {
    left: false,   // 向左移动
    right: true,   // 向右移动
    down: false,   // 下蹲
    jump: false,   // 跳跃（上升期持续 true 跳得更高；落地后需先 false 一帧再 true 才能连跳）
    run: true,     // 冲刺加速
    shoot: false,  // 火焰形态发射火球
    debug: {       // 可选：打开「AI 视线」后在屏幕实时绘制
      label: '冲刺',
      targetX: state.mario.x + 32,
      targetY: state.mario.y,
      arc: []      // Array<{ x, y }> 预测轨迹点
    }
  };
}
\`\`\`

---

## 四、沙盒安全与性能要求
1. 必须为纯同步零依赖 JavaScript，禁止使用 \`window\`、\`document\`、\`fetch\`、\`localStorage\`、\`eval\`、\`Function\`、\`import\`、\`require\` 或异步定时器。
2. 单帧耗时建议 **< 1ms**，严禁死循环。
3. 务必加入**卡墙脱困逻辑**（如连续 40 帧右向位置无进展时后退几帧再大跳）。
4. 请直接输出完整可运行的单个 \`function decide(state, memory) { ... }\` JavaScript 代码块。`;
}

/**
 * 基于当前闯关表现与历史错误，生成给外部大模型迭代升级 AI 脚本的复盘 Prompt
 */
export function buildMarioEvolutionPrompt(params: {
  modelName: string;
  source: string;
  record: MarioBotScoreRecord;
  lastError?: string | null;
  lastDebugLabel?: string;
}): string {
  const { modelName, source, record, lastError, lastDebugLabel } = params;
  const clearStatus = record.clearedAll
    ? record.bestTimeUsed !== null
      ? `已全 5 关通关（最快用时 ${record.bestTimeUsed.toFixed(1)}s）`
      : '已全 5 关通关'
    : '尚未打通全部 5 关（1-1 → 1-2 → 1-4 → 8-1 → 8-3）';

  const errorLine = lastError
    ? `- **最近运行异常**：\`${lastError}\`（务必修复，避免累计 15 次异常触发沙盒熔断）`
    : '- **最近运行异常**：无';

  const debugLine = lastDebugLabel
    ? `- **最后决策状态标签**：\`${lastDebugLabel}\``
    : '- **最后决策状态标签**：无';

  return `# FC《超级马里奥兄弟》（5 大经典关全集）AI 脚本战绩复盘与升级任务

请你协助优化参赛槽位 **${modelName}** 当前的自动通关脚本，目标是以更快、更稳的方式连续打通 **1-1 → 1-2 → 1-4 → 8-1 → 8-3**。

## 一、当前实测战绩诊断
- **最远到达关卡与进度**：\`${record.bestWorld}\`（进度 \`${record.bestProgressPct}%\`）
- **历史最高分**：\`${record.bestScore}\`
- **全关挑战状态**：${clearStatus}（累计完赛/阵亡记账 ${record.runs} 次）
${errorLine}
${debugLine}

## 二、重点排查的经典高难失误点
1. **起跳上升沿漏触发**：\`mario.onGround === true\` 且上一帧 \`memory.prevJump === true\` 时，必须强制返回 1 帧 \`jump: false\`，否则下帧无法连跳（8-1 微岛连跳极依赖此条）。
2. **1-2 地下低砖 / 天花板误判与双垂直升降平台**：扫描墙体时忽略 \`row <= 2\`；低空砖下收窄迎敌距离并短跳；双平台用岸边停等 + 空中 \`centerX + vx * 0.16\` 前瞻减速对齐。
3. **1-4 城堡熔岩、旋转火棒与库巴铁桥**：
   - 将 \`TileType.LAVA (13)\` 当致命坑处理，绝不触碰；
   - 利用 \`state.hazards\` 中 \`fireball_node\` 的位置与线速度避开扫射角度后再冲；
   - 遇到 \`bowser\` 禁止踩头，优先火焰射杀或等其跳起 \`vy < 0\` / 高度留空时直接冲刺砍斧头 \`15\`。
4. **8-3 锤子兄弟飞锤弹幕**：跟踪 \`hazards\` 里 \`kind === 'hammer'\` 的落点预判，正面飞锤密集时先微退或停等避锤，待空档跃过或从下顶砖击杀。

## 三、当前脚本源码（请在此基础上重构强化）
\`\`\`javascript
${source.trim()}
\`\`\`

## 四、输出要求
请保留 \`function decide(state, memory)\` 签名（同步零依赖纯 JS，不调用 \`eval\`/\`window\`/\`fetch\`），直接输出升级后的完整代码块，并返回 \`debug: { label, targetX, targetY, arc }\` 方便在画面上观察调试视线。`;
}
