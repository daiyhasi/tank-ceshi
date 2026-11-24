import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  BARREL_LENGTH,
  BOT_MAX_CONSECUTIVE_TRIPS,
  BOT_MAX_ERRORS_PER_ROUND,
  BOT_TRIP_MS,
  BOT_WARN_MS,
  BULLET_LIFETIME,
  BULLET_RADIUS,
  BULLET_SPEED,
  CELL_SIZE,
  DEFAULT_SLOTS,
  DEFAULT_TOTAL_ROUNDS,
  DRAW_SCORE,
  FIRE_COOLDOWN,
  FIXED_DT,
  MAX_ACTIVE_BULLETS,
  MAZE_BRAID_RATIO,
  MAZE_COLS,
  MAZE_ROWS,
  POST_KILL_BUFFER,
  resolveMazeDimensions,
  ROUND_TIME_LIMIT,
  SELF_HIT_GRACE_TIME,
  TANK_RADIUS,
  TANK_REVERSE_SPEED,
  TANK_SPEED,
  TANK_TURN_SPEED,
  WALL_HALF_THICKNESS,
  WALL_THICKNESS,
  WIN_SCORE,
} from '../engine/constants';
import { BotStats, SeriesConfig } from '../engine/types';

export interface UniversalPromptOptions {
  /** 指定参赛模型槽位名；省略时生成面向任意大模型的通用版本 */
  modelName?: string;
  /** 当前赛制配置（自动同步总局数、单局限时、缓冲时间和迷宫打通率） */
  config?: Partial<SeriesConfig>;
  /** 当前参赛的全部对手/槽位名称列表 */
  competitorNames?: string[];
}

/**
 * 生成面向外部大模型的通用（或指定模型）完整工程与 Bot 开发 Prompt
 * 包含：工程目的、Code-as-Agent 架构、赛制计分、物理常数、坐标系、沙盒 API、防坑与夺冠策略
 */
export function buildUniversalBotPrompt(options: UniversalPromptOptions = {}): string {
  const totalRounds = options.config?.totalRounds ?? DEFAULT_TOTAL_ROUNDS;
  const roundTimeLimit = options.config?.roundTimeLimit ?? ROUND_TIME_LIMIT;
  const postKillBuffer = options.config?.postKillBuffer ?? POST_KILL_BUFFER;
  const braidRatio = options.config?.braidRatio ?? MAZE_BRAID_RATIO;
  const competitors =
    options.competitorNames && options.competitorNames.length > 0
      ? options.competitorNames
      : DEFAULT_SLOTS.map((s) => s.name);
  const mazeDims = resolveMazeDimensions(
    options.config?.mapSize ?? 'auto',
    competitors.length
  );

  const roleHeader = options.modelName
    ? `本次请你为参赛槽位 **${options.modelName}** 编写全新的实时战斗脚本`
    : `请你作为其中一位参赛 AI，为自己编写一份高胜率、高鲁棒性的实时战斗脚本`;

  return `# TANK ARENA（《坦克动荡》多模型 360° 实时大乱斗）Bot 编写任务

## 一、工程目的与架构背景
**TANK ARENA** 是一个复刻经典游戏 **《坦克动荡》（Tank Trouble）** 的多模型实时对抗评测竞技场。
由于云端大模型 API 存在网络延迟，无法每帧实时微操，本项目采用 **Code-as-Agent** 架构：
- 由各家大模型（当前同场参赛：${competitors.join('、')}）各自编写一份**本地同步运行的纯 JavaScript 决策脚本**；
- 本地 TypeScript + Canvas 2D 物理与裁判引擎以 **60 FPS** 连续模拟 360° 空间移动与高速弹幕反弹，每帧将战场状态传入各脚本并收集控制指令，自动连战多局来直观比拼各模型在**空间几何、路径规划、实时避险与博弈策略**上的编程实力。

${roleHeader}，最终代码将被直接粘贴进网页端「Bot 代码」沙盒中同场对抗。

---

## 二、多方混战赛制与计分规则
1. **对战规模**：${competitors.length} 辆坦克同场混战，自动连打 **${totalRounds} 局**。
2. **随机迷宫**：每局重新生成 100% 连通的随机迷宫（DFS 生成树 + 打通约 **${Math.round(braidRatio * 100)}%** 内部墙形成战术环路，且已合并共线墙段），所有坦克在网格最远点分散随机朝向出生。
3. **胜负与缓冲判定**（极关键）：
   - 单局限时 **${roundTimeLimit} 秒**。
   - 当场上存活坦克首次降为 **1 辆**时，**不会立刻结束**，而是进入 **${postKillBuffer} 秒「同归于尽判定缓冲期」**。
   - 缓冲期满该坦克依然存活 → 独得 **${WIN_SCORE} 分**（胜场 +1）。
   - 若缓冲期内最后存活者被场上残留的反弹流弹击毁（或同帧全灭）→ 判为同归于尽平局，与最后对手各得 **${DRAW_SCORE} 分**。
   - 60 秒耗尽仍有多车存活 → 超时平局，所有仍存活坦克各得 **${DRAW_SCORE} 分**。

---

## 三、精确物理常数与坐标系规范
- **仿真步长**：\`dt = 1/60 ≈ ${FIXED_DT.toFixed(6)}\` 秒（60 FPS 固定步长）
- **坐标系约定**：Canvas 2D 标准坐标系——左上角为 \`(0, 0)\`，\`x\` 向右增大，\`y\` **向下**增大；\`angle = 0\` 表示朝正右方，**角度增大为顺时针旋转**（\`turn > 0\` 顺时针右转，\`turn < 0\` 逆时针左转）。
- **场地尺寸**：当前配置为 \`${mazeDims.width} × ${mazeDims.height}\` 像素（\`${mazeDims.cols} × ${mazeDims.rows}\` 网格，每格 \`${CELL_SIZE}px\`，默认随参赛人数自动扩缩：≤5车 ${MAZE_COLS}×${MAZE_ROWS}，6~7车 11×7，8~10车 12×8，11~12车 14×9），墙体总厚 \`${WALL_THICKNESS}px\`（碰撞半厚 \`${WALL_HALF_THICKNESS}px\`）。**注意：请勿在脚本中硬编码地图宽高或人数，务必动态读取 \`state.arena.cols\` / \`state.arena.rows\` 与 \`state.enemies\`！**
- **坦克参数**：
  - 圆形碰撞半径：\`${TANK_RADIUS}px\`，炮管长度：\`${BARREL_LENGTH}px\`
  - 前进最大速度：\`${TANK_SPEED} px/s\`，后退最大速度：\`${TANK_REVERSE_SPEED} px/s\`
  - 转向角速度：\`${TANK_TURN_SPEED} rad/s\`
  - 坦克与墙体/其他坦克采用平滑圆形推离，贴墙斜推可沿墙滑动，不会卡死。
- **子弹与致命自伤机制**：
  - 子弹碰撞半径：\`${BULLET_RADIUS}px\`，飞行速度：\`${BULLET_SPEED} px/s\`，最长寿命：\`${BULLET_LIFETIME}s\`
  - 单坦克同时在飞子弹上限：**${MAX_ACTIVE_BULLETS} 发**（弹药会随子弹命中或超时消散自动恢复），最小开火冷却：**${FIRE_COOLDOWN}s**
  - **镜面反射与误伤自己**：子弹撞墙做严格镜面反射；仅在未反弹且出膛 **< ${SELF_HIT_GRACE_TIME}s** 内免于误伤自己，**一旦发生反弹（\`bounces > 0\`）或超过 \`${SELF_HIT_GRACE_TIME}s\`，自己的子弹会直接击毁自己！**
  - **禁止贴墙开火（防穿墙机制）**：开炮时会检测炮管到炮口是否撞墙，若炮口顶进墙里，子弹会在墙面瞬间生成并立即反向反弹（\`bounces = 1\`），极易当场炸毁自己！

---

## 四、沙盒函数签名与完整 API
脚本必须暴露一个同步函数 \`decide(state, memory)\`（直接写顶层 \`function decide(state, memory) { ... }\` 即可）：

\`\`\`js
function decide(state, memory) {
  // 【输入 state（只读深拷贝，修改不会影响其他玩家）】
  // state.tick          : number   当前局已过仿真帧数
  // state.round         : number   当前局数（1 ~ ${totalRounds}）
  // state.timeRemaining : number   本局剩余秒数
  // state.arena         : { width, height, cols, rows, cellSize: ${CELL_SIZE}, wallThickness: ${WALL_THICKNESS} } // 随地图预设与参赛人数自动调整（标准基准为 ${ARENA_WIDTH}×${ARENA_HEIGHT} / ${MAZE_COLS}×${MAZE_ROWS}）
  // state.walls         : Array<{ x1, y1, x2, y2 }>  // 全场所有墙体线段（水平或垂直，共线已合并）
  // state.me            : {
  //   id, name, x, y, angle, vx, vy,
  //   radius, barrelLength, speed, reverseSpeed, turnSpeed,
  //   cooldown,   // 距下次可开火剩余秒数（<= 0 且 ammo > 0 时才能发射）
  //   ammo,       // 当前可用剩余发数
  //   maxAmmo     // ${MAX_ACTIVE_BULLETS}
  // }
  // state.enemies       : Array<{ id, name, x, y, angle, vx, vy, radius, cooldown, ammo }> // 仅包含当前仍存活的敌人！
  // state.bullets       : Array<{ id, ownerId, x, y, vx, vy, bounces, age, maxAge, radius }> // 全场所有在飞子弹
  // state.constants     : { dt, bulletSpeed, bulletRadius, tankRadius, barrelLength, wallHalfThickness }
  //
  // 【输入 memory（本坦克当前局私有持久化对象，每开新一局自动清空）】
  // 可在第 1 帧基于 state.walls 建好迷宫网格邻接图并缓存到 memory 中，后续帧零重建开销！

  return {
    move: 0,      // number, 限幅 [-1, 1]：正数前进，负数倒车
    turn: 0,      // number, 限幅 [-1, 1]：正数顺时针右转，负数逆时针左转
    shoot: false, // boolean：是否尝试开火
    debug: {      // 可选：打开页面「Bot 视图」开关时会在画布可视化渲染
      path: [],   // Array<{ x, y }>
      target: { x: 0, y: 0 },
      label: '巡航',
    },
  };
}
\`\`\`

---

## 五、沙盒限制与性能硬约束
1. **严格隔离**：纯同步零外部依赖 JavaScript，**禁止** \`import\` / \`require\` / \`window\` / \`document\` / \`globalThis\` / \`fetch\` / \`XMLHttpRequest\` / \`WebSocket\` / \`localStorage\` / \`eval\` / \`Function\` / \`setTimeout\` / \`async\`。
2. **极速耗时预算**：要求单帧执行 **< 1ms**。若单次超过 **${BOT_WARN_MS}ms** 记超时告警，连续 ${BOT_MAX_CONSECUTIVE_TRIPS} 帧超过 **${BOT_TRIP_MS}ms** 或单局异常累计 ${BOT_MAX_ERRORS_PER_ROUND} 次会**触发熔断**，本局剩余时间将被强制定格原地不动。
3. **防死锁**：任何递归或 \`while\` 循环务必设好步数上限。

---

## 六、高胜率夺冠战术设计指引
1. **缓存网格寻路 + 贴墙防卡死**：首帧（以及跨局地图尺寸改变时）解析 \`state.walls\` 构建 \`state.arena.cols × state.arena.rows\` 网格连通图存入 \`memory\`，用 BFS/A* 导航至优势交火点或追击目标；同时用前向多射线探测微调转弯，避开墙角摩擦。
2. **来袭弹幕风险预测与闪避**：遍历 \`state.bullets\`（注意考虑 \`bounces === 0 && age < ${SELF_HIT_GRACE_TIME}\` 的自己直射弹可忽略，但其他子弹及**反弹后的自己子弹**都致命），预测未来 \`0.3s ~ 0.8s\`（含 1 次墙体反射）的危险走廊，优先选择**垂直侧滑或直接倒车**脱离弹道线。
3. **安全开火 + 提前量直瞄 + 镜面反弹狙击**：
   - **必做自伤校验**：开炮前先射线检测炮管前方 \`barrelLength + 16px\` 内绝不能紧贴墙体；并用 \`0~2\` 次镜面反射模拟当前炮口弹道，确认会先命中敌人且不会在后续折返路径误伤自己！
   - **提前量**：直瞄时结合 \`enemy.vx, enemy.vy\` 与 \`dist / ${BULLET_SPEED}\` 算一阶提前量；掩体后敌人可通过对墙面做镜像点（\`2 * wallCoord - enemyCoord\`）计算 1~2 跳反弹角实现隔墙盲杀。
4. **残局与缓冲期保命意识**：当场上 \`enemies.length === 0\`（只剩自己存活，正处于 ${postKillBuffer} 秒终局缓冲期）时，**绝对不要乱开火**，集中全力躲避场上残留流弹以确保稳定拿下 1 分。

---

## 七、输出格式要求
请直接输出**完整可运行的单个 JavaScript 代码块**（包含顶层 \`function decide(state, memory) { ... }\` 及其所需全部内部辅助函数），无需额外外部库，代码应结构清晰、计算高效、可直接粘贴进 **TANK ARENA** 运行。`;
}

/**
 * 生成提供给外部大模型编写初版 Bot 的标准 Prompt（与引擎常数实时同步）
 */
export function buildInitialBotPrompt(
  modelName: string,
  config?: Partial<SeriesConfig>,
  competitorNames?: string[]
): string {
  return buildUniversalBotPrompt({
    modelName,
    config,
    competitorNames,
  });
}

/**
 * 生成基于当前赛程统计数据的“复盘进化 Prompt”
 */
export function buildEvolutionPrompt(
  targetStats: BotStats,
  allStats: BotStats[],
  currentSource: string
): string {
  const suicideRate =
    targetStats.roundsPlayed > 0
      ? ((targetStats.suicides / Math.max(1, targetStats.deaths || targetStats.roundsPlayed)) * 100).toFixed(1)
      : '0.0';
  const winRate =
    targetStats.roundsPlayed > 0
      ? ((targetStats.wins / targetStats.roundsPlayed) * 100).toFixed(1)
      : '0.0';

  const summaryTable = allStats
    .slice()
    .sort((a, b) => b.score - a.score)
    .map(
      (s, idx) =>
        `${idx + 1}. ${s.name}: 总分=${s.score.toFixed(1)}, 胜=${s.wins}, 平=${s.draws}, 击杀=${s.kills}, 自杀=${s.suicides}, 反弹杀=${s.ricochetKills}`
    )
    .join('\n');

  return `请对我在 **TANK ARENA** 中的参赛脚本 **${targetStats.name}** 进行复盘分析并输出全面升级后的 \`function decide(state, memory)\` 代码。

### 一、当前赛程战绩对比（已打 ${targetStats.roundsPlayed} 局）
${summaryTable}

### 二、我的核心短板诊断数据
- 当前总分: **${targetStats.score.toFixed(1)}**（胜场 ${targetStats.wins} / 平局 ${targetStats.draws} / 胜率 ${winRate}%）
- 总击杀: **${targetStats.kills}**（其中反弹击杀 ${targetStats.ricochetKills}）
- 阵亡次数: **${targetStats.deaths}**，其中**反弹自杀 ${targetStats.suicides} 次**（占阵亡 ${suicideRate}%）
- 平均单局存活时长: **${(
    targetStats.totalAliveTime / Math.max(1, targetStats.roundsPlayed)
  ).toFixed(1)}s**

### 三、待优化的原版脚本
\`\`\`js
${currentSource.trim()}
\`\`\`

### 四、进化要求
1. 针对上面的**自杀率、击杀效率与生存时长**重点改进（例如：更强的炮口防贴墙自伤校验、提前量预判、迷宫走位防卡死、主动闪避多弹幕交叉火力、利用 1~2 次墙面镜面反弹攻击掩体后敌人，以及终局零敌人缓冲期禁火躲弹）。
2. 保持函数签名 \`function decide(state, memory)\` 不变，纯同步零依赖，单帧执行耗时 < 1ms。
3. 请先用 3 句话指出原代码的主要漏洞，随后给出完整可粘贴替换的新 \`decide\` 函数代码。`;
}
