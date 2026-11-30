import {
  AIR_ACCEL,
  BEAT_INTERVAL_NORMAL,
  BEAT_INTERVAL_WONDER,
  BOUNCE_NOTE_HIGH_VEL,
  BOUNCE_NOTE_VEL,
  COYOTE_TIME,
  DASH_PAD_MAX_SPEED,
  FIREBAR_BALL_HITBOX_HALF,
  FIREBAR_WONDER_SPEED_MULT,
  FIXED_DT,
  GLIDE_FALL_SPEED,
  GRAVITY_FALL,
  GRAVITY_HOLD,
  JUMP_BUFFER_TIME,
  JUMP_VEL,
  LOW_GRAVITY_SCALE,
  MAX_FALL_SPEED,
  RHYTHM_FRENZY_GRAVITY_SCALE,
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
    : `请你编写一套全自动通关 AI 脚本，挑战打通全部 4 个 Switch 惊奇关卡`;

  return `# Switch《超级马力欧兄弟 惊奇》(HD 2D) 自动通关 AI 编程任务

## 一、挑战背景与 4 大关卡
本项目基于 **960 × 540（16:9 Switch 逻辑画布，TILE = ${TILE}px，共 15 行）** 与 **60 FPS** 物理引擎打造，还原《超级马力欧兄弟 惊奇》四大代表关卡：
1. **W1-1 水管大游行广场**（花王国草甸）：包含大象果变身、跳跳花 \`hoppycat\`、惊奇花触发 **\`crawling_pipes\`（活水管蠕动游行，4 根 \`movingPipes\` 越过深渊）** 与惊奇种子。
2. **W1-2 落日狂奔牦牛峡谷**（金橙晚霞）：包含蹬墙跳高台、5~6 格宽谷（可助跑跳或用 **帽子滑翔伞** 飞越），惊奇花触发 **\`bulrush_stampede\`（狂奔牦牛 \`bulrush\` 撞碎脆砖墙）**。
3. **W4-1 星夜失重云端塔**（奇幻云海）：包含单向穿行云台（Tile \`13\`）、惊奇花触发 **\`low_gravity\`（重力降为 ${LOW_GRAVITY_SCALE} 倍的失重浮岛跃进）**。
4. **SP-1 惊奇终极试炼**（296 列特级霓虹长关）：共布置 **55 根高密快慢刀旋转火杆（\`fireBars\`）**，串联 5 大试炼区域：音符弹跳 + 同轴套娃 + 折返摆锤 → SMM2 极密火海长廊 + 红蓝反相节拍快慢刀 → 垂直蹬墙烟囱 + 7+4 球同轴套娃 + 三叶风车 + 中途存盘旗 → 惊奇花触发 **\`rhythm_frenzy\`（快拍微重狂欢，重力降为 ${RHYTHM_FRENZY_GRAVITY_SCALE} 倍且火杆提速 ${FIREBAR_WONDER_SPEED_MULT}x）** + 活水管深渊三叶快慢车 → 三连地火快慢海 + 终盘同轴双大风车。

我们采用 **Code-as-Agent** 模式测评各大模型的控制脚本能力。${target}，沙盒将按 W1-1 → W1-2 → W4-1 → SP-1 顺序实时托管运行并计入排行榜。

---

## 二、现代 Switch 核心机制、物理常数与快慢刀精准模型
- **分辨率与运动常数**：\`dt = ${FIXED_DT.toFixed(6)}s\`，\`tileSize = ${TILE}px\`，地面通常在 \`row 13\`（\`y = 468\`）；步行 \`${WALK_MAX_SPEED}\` / 冲刺 \`${RUN_MAX_SPEED} px/s\`，空中水平加速度 \`AIR_ACCEL = ${AIR_ACCEL}\`；起跳初速度 \`${JUMP_VEL}\` / 助跑跳 \`${RUN_JUMP_VEL} px/s\`；轻重力 \`${GRAVITY_HOLD}\`，强重力 \`${GRAVITY_FALL}\`，最大下落速度 \`MAX_FALL_SPEED = ${MAX_FALL_SPEED}\`。
- **上升沿防坑（极为重要！）**：
  - 落地后只有 \`jump\` 从 \`false\` 变为 \`true\` 的上升沿才会重新起跳（\`mario.onGround\` 时若上一帧为 \`true\`，请务必输出 1 帧 \`jump: false\`）。
  - 挥动大象鼻或发火球（\`action: true\`）同样采用上升沿触发 \`actionPressed\`，发完下一帧需归 \`false\`。
- **Switch 独占特技与特殊瓦片**：
  - **帽子滑翔伞（\`badge === 'parachute'\`）**：空中下落（\`vy > 0\`）且按住 \`jump: true\` 会开伞将下落速度限制在 \`${GLIDE_FALL_SPEED} px/s\`，轻松飞越宽谷或降落在移动活水管上；松开 \`jump: false\` 立刻收伞下落。
  - **蹬墙跳（\`mario.onWall !== 0\`）**：空中贴墙时会减速滑行，输出 \`jump: true\` 上升沿即以 \`vx = ±${WALL_JUMP_VX}, vy = ${WALL_JUMP_VY}\` 反向弹出；\`SP-1\` 烟囱墙外紧邻悬空火杆时建议先预判蹬出轨迹。
  - **大象形态（\`power === 'elephant'\`）**：\`action: true\` 挥舞长鼻直接拍碎前方 \`BRICK (2)\` 或打飞 \`46px\` 内敌人！
  - **单向白云平台（Tile \`13\`）**：只从上方承重，可从正下方直接穿过跃上。
  - **红蓝节拍砖（Tile \`14\` 红 / \`15\` 蓝）**：随 \`state.beat.phase\`（\`'red'\` / \`'blue'\`）交替成为实体或虚线穿行态；常态切换周期 \`${BEAT_INTERVAL_NORMAL}s\`，\`rhythm_frenzy\` 惊奇时刻缩短为 \`${BEAT_INTERVAL_WONDER}s\`，在 \`state.beat.timeLeft <= 0.45s\` 时会发出切换倒数预警。
  - **双档音符砖（Tile \`16\`）**：踩上立刻以 \`BOUNCE_NOTE_VEL = ${BOUNCE_NOTE_VEL}\` 自动弹起；按住 \`jump: true\` 则触发超级冲天高弹（\`BOUNCE_NOTE_HIGH_VEL = ${BOUNCE_NOTE_HIGH_VEL}\`）。
  - **冲刺加速带（Tile \`17\`）**：踩上向右高速助推（可达 \`DASH_PAD_MAX_SPEED = ${DASH_PAD_MAX_SPEED} px/s\`）。
- **旋转火焰杆（\`fireBars\`）真实碰撞与 4 种快慢刀预测**：
  - **真实受击盒**：每根火杆有 \`arms\`（\`1 | 2 | 3\`）条对称火臂，第 \`arm\` 条臂角为 \`angle + arm * 2π / arms\`；**\`k = 0\` 底座石墩中心不伤人**，仅 \`k = 1 .. balls - 1\` 的外臂火球致伤（火球中心 \`(pivotX + cos * k * spacing, pivotY + sin * k * spacing)\`，半宽 \`FIREBAR_BALL_HITBOX_HALF = ${FIREBAR_BALL_HITBOX_HALF}px\`），而马力欧引擎实际受击箱四边各内缩 \`4px\`（\`[x + 4, x + w - 4] × [y + 4, y + h - 4]\`）。
  - **4 种快慢刀速度预测**：\`state.fireBars[].angularSpeed\` **已由执行器乘好 \`wonderSpeedMult\`**（\`rhythm_frenzy\` 时为 \`${FIREBAR_WONDER_SPEED_MULT}\`），勿重复相乘；但 \`surge\` / \`pendulum\` 的内部周期计时 \`cycleTimer\` 在 \`rhythm_frenzy\` 时按 \`${FIREBAR_WONDER_SPEED_MULT}\` 倍推进：
    1. \`'steady'\`：恒速 \`angle + angularSpeed * dt\`。
    2. \`'surge'\`：周期 \`cyclePeriod\` 内先按 \`slowMult\` 慢拖蓄力（临近 \`1 - surgeRatio\` 处减速停顿），最后 \`surgeRatio\` 段骤然按 \`fastMult\` 暴起快斩。
    3. \`'beat_shift'\`：随 \`state.beat.phase\` 与 \`cyclePhase\`（\`>= 0\` 为红拍高速、\`< 0\` 为蓝拍高速）在 \`slowMult\` 与 \`fastMult\` 间随拍切换。
    4. \`'pendulum'\`：以 \`baseAngle\` 为中心 ±\`swingArc\` 来回摆动；归一化相位 \`u < 0.62\` 余弦慢拉至端点，\`0.62..0.72\` 端点短暂蓄力悬停，\`>= 0.72\` 回马枪高速反向抽回。
- **高难度通关核心避坑要点**：
  1. **跳跃缓冲陷阱（\`JUMP_BUFFER_TIME = ${JUMP_BUFFER_TIME}s\`）**：落地前 \`${JUMP_BUFFER_TIME}s\`（约 6~7 帧）内若新按 \`jump: true\` 试图开伞，落地瞬间会自动消耗跳跃缓冲弹起，极易撞入头顶火杆；贴地前请谨慎新按跳键。
  2. **土狼跳机制（\`COYOTE_TIME = ${COYOTE_TIME}s\`）**：走下平台或单格火杆底座后的前 5~6 帧（\`${COYOTE_TIME}s\` 内）输出 \`jump: true\` 会触发真实土狼跳而非开伞，关键时刻可用于悬崖火杆前紧急拉起救场；要稳开滑翔伞则应在离地 \`>= 8\` 帧或保持按住状态。
  3. **严格 \`PLAYING\` 步进与重生重置**：引擎仅在 \`PLAYING\` 阶段调用 \`decide(state, memory)\`（进关动画与阵亡动画期间暂停调用）；当检测到 \`state.tick - memory.lastTick > 10\` 或 \`Math.abs(mario.x - memory.lastX) > 120\`（重生回退到 \`col 3\` 或存盘旗 \`col 148\`）时，务必清零 \`memory\` 计时器。
  4. **多动作前向物理推演**：推荐在密集火杆区针对上升期（\`0.25s\`）与下落期（\`0.42s\`）并行仿真多套键位（如全速滑翔、原地滞空、左拉刹车、速降下切、土狼跃火等），按安全裕度与最大存活时间择优。

---

## 三、TileType 与 Decide 函数签名
- \`0\`：空气；\`1\`：草皮泥土；\`2\`：可碎砖块；\`3\`：问号砖；\`4\`：已顶空砖；\`5\`：硬石阶梯；\`7,8,9,10\`：绿水管；\`11,12\`：终点旗杆；\`13\`：单向穿行白云台；\`14\`：红拍砖；\`15\`：蓝拍砖；\`16\`：双档音符砖；\`17\`：冲刺加速带。

\`\`\`js
function decide(state, memory) {
  // state:
  // - tick, levelIndex (0..3), worldLabel ('W1-1'|'W1-2'|'W4-1'|'SP-1'), theme, badge
  // - score, coins, lives, time, cameraX, tileSize (36), levelCols, levelRows (15), flagX
  // - mario: { x, y, vx, vy, w, h, facing, power ('small'|'super'|'fire'|'elephant'), onGround, crouching, gliding, onWall, trunkCooldown, invincible }
  // - wonder: { active, effect ('crawling_pipes'|'bulrush_stampede'|'low_gravity'|'rhythm_frenzy'), flower: { x, y, collected }, seed: { x, y, collected } }
  // - localStartCol, localGrid[15][21] -> 读写：localGrid[row][globalCol - localStartCol]
  // - enemies: Array<{ id, kind ('goomba'|'koopa'|'piranha'|'hoppycat'|'bulrush'), x, y, vx, vy, w, h, shellState?, piranhaOffset?, piranhaPhase?, charging? }>
  // - items: Array<{ kind ('mushroom'|'flower'|'elephant_fruit'|'oneup'), x, y, vx, vy }>
  // - movingPipes: Array<{ x, y, w, h, vx }>
  // - purpleCoins: Array<{ slotIndex, x, y }>
  // - fireBars: Array<{ pivotX, pivotY, angle, angularSpeed, balls, spacing, arms, radius, mode ('steady'|'surge'|'beat_shift'|'pendulum'), currentSpeedMult, cyclePeriod, cycleTimer, cyclePhase, slowMult, fastMult, surgeRatio, swingArc, baseAngle }>
  // - beat: { phase ('red'|'blue'), progress (0..1), timeLeft }, checkpointActivated
  // - constants: { dt, walkMaxSpeed, runMaxSpeed, jumpVel, runJumpVel, gravityHold, gravityFall, glideFallSpeed, lowGravityScale, wallJumpVx, wallJumpVy }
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

请帮我优化参赛模型 **${opts.modelName}** 的控制脚本，冲击 W1-1 → W1-2 → W4-1 → SP-1 一命通关与更高 10 紫花币 / 惊奇种子收集分！

## 当前战绩
- **最远到达关卡**：\`${opts.record.bestWorld}\`（本关进度 \`${opts.record.bestProgressPct}%\`）
- **历史最高分**：\`${opts.record.bestScore}\`
- **通关状态**：${opts.record.clearedAll ? `已全部通关（${opts.record.bestTimeUsed?.toFixed(1) ?? '-'}s）` : '尚未打通全 4 关'}${errorLine}${debugLine}

## 当前脚本源码
\`\`\`js
${opts.source.trim()}
\`\`\`

请分析最可能卡住的位置（SP-1 高密快慢刀火杆 \`steady/surge/beat_shift/pendulum\` 预测、同轴/三叶风车避让、红蓝节拍砖与双档音符跳板衔接、活水管空中避火、\`JUMP_BUFFER_TIME\` 缓冲误跳与 \`COYOTE_TIME\` 土狼跳控制，以及狂奔牦牛或失重裂谷节奏），并返回优化后的完整 \`function decide(state, memory)\` JavaScript 代码。`;
}
