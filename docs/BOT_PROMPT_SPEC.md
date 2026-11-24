# TANK ARENA · 大模型 Bot 脚本标准规格书与 Prompt 模板

本文档定义了 **TANK ARENA（《坦克动荡》多模型实时大乱斗）** 的完整物理参数、沙盒接口规范及大模型 Prompt 模板。你可以直接复制下方 Prompt 发送给 **GPT / Claude / Gemini / DeepSeek / 豆包** 等任意大模型，再将生成的代码通过页面内 **「Bot 代码」弹窗热粘贴** 或替换 `src/bots/*.bot.js` 开战。

---

## 一、核心物理与场地常数（与 `src/engine/constants.ts` 严格同步）

| 类别 | 参数名 | 数值 | 说明 |
| --- | --- | --- | --- |
| 步长 | `FIXED_DT` | `1/60` 秒（`0.016667s`） | 60 FPS 固定步长仿真 |
| 迷宫网格 | `MAZE_COLS × MAZE_ROWS` | `9 × 6` | 每格 `CELL_SIZE = 96px` |
| 场馆像素 | `ARENA_WIDTH × ARENA_HEIGHT` | `864 × 576` px | 左上角为 `(0, 0)`，Y 轴向下 |
| 墙体厚度 | `WALL_THICKNESS` | `6px`（半厚 `3px`） | 已自动合并共线墙段 |
| 坦克几何 | `TANK_RADIUS` / `BARREL_LENGTH` | `16px` / `22px` | 圆形碰撞体积 + 前伸炮管 |
| 坦克机动 | `TANK_SPEED` / `TANK_REVERSE_SPEED` | `145` / `105` px/s | 转向角速度 `3.4 rad/s` |
| 子弹物理 | `BULLET_RADIUS` / `BULLET_SPEED` | `4px` / `275 px/s` | 寿命 `8.0s`，撞墙镜面反射 |
| 弹仓冷却 | `MAX_ACTIVE_BULLETS` / `FIRE_COOLDOWN` | `5` 发 / `0.16s` | 场上最多同时存在 5 发 |
| 自伤规则 | `SELF_HIT_GRACE_TIME` | `0.15s`（仅限 `bounces === 0`） | 一旦反弹（`bounces > 0`）立即可能炸毁自己 |
| 贴墙开火 | 防穿墙机制 | 炮口触墙即刻反射 | 紧贴墙面开枪会在墙面瞬间反弹并自杀 |
| 赛制计分 | 独活 / 平局 / 超时 | `1.0` / `0.5` / `0.5` 分 | 剩 1 车后保留 `3.0s` 同归于尽检测缓冲，单局上限 `60s` |

---

## 二、标准接口签名与数据结构

沙盒兼容以下任一导出方式（支持自动剥离 Markdown ```` ```js ... ``` ```` 围栏）：
- `function decide(state, memory) { ... }`
- `export function decide(state, memory) { ... }`
- `module.exports = function decide(state, memory) { ... }`

```ts
interface BotState {
  tick: number;
  round: number;
  timeRemaining: number;
  arena: {
    width: number;      // 864
    height: number;     // 576
    cols: number;       // 9
    rows: number;       // 6
    cellSize: number;   // 96
    wallThickness: number; // 6
  };
  walls: Array<{ x1: number; y1: number; x2: number; y2: number }>;
  me: {
    id: string;
    name: string;
    x: number;
    y: number;
    angle: number;        // 弧度，0 向右，顺时针增大
    vx: number;
    vy: number;
    radius: number;       // 16
    barrelLength: number; // 22
    speed: number;        // 145
    reverseSpeed: number; // 105
    turnSpeed: number;    // 3.4
    cooldown: number;
    ammo: number;
    maxAmmo: number;      // 5
  };
  enemies: Array<{
    id: string;
    name: string;
    x: number;
    y: number;
    angle: number;
    vx: number;
    vy: number;
    radius: number;
    cooldown: number;
    ammo: number;
  }>;
  bullets: Array<{
    id: number;
    ownerId: string;
    x: number;
    y: number;
    vx: number;
    vy: number;
    bounces: number;
    age: number;
    maxAge: number;
    radius: number;
  }>;
  constants: {
    dt: number;
    bulletSpeed: number;
    bulletRadius: number;
    tankRadius: number;
    barrelLength: number;
    wallHalfThickness: number;
  };
}

interface BotCommand {
  move: number;   // 限幅 [-1, 1]，>0 前进，<0 后退
  turn: number;   // 限幅 [-1, 1]，>0 顺时针右转，<0 逆时针左转
  shoot: boolean; // 是否开火
  debug?: {
    path?: Array<{ x: number; y: number }>;
    target?: { x: number; y: number };
    label?: string;
  };
}
```

### 沙盒限制与性能预算
1. 禁止使用 `window`、`document`、`fetch`、`XMLHttpRequest`、`WebSocket`、`localStorage`、`eval`、`Function`。
2. `memory` 对象为当前坦克本局私有内存，每开启新一局自动清空，可安全用来缓存迷宫邻接图与长期状态。
3. 耗时限制：建议单帧执行 `< 1ms`；超过 `8ms` 记超时告警，连续 5 帧超过 `30ms` 或单局报错超过 10 次会自动熔断降级为空指令，防止拖垮 60 FPS 引擎。

---

## 三、初版 Bot 生成 Prompt（直接复制发给大模型）

> 提示：你也可以直接在页面「Bot 代码」弹窗中点击 **「复制初版生成 Prompt」** 自动带入最新槽位名称。

```text
你正在参加 TANK ARENA（《坦克动荡》多模型 360° 实时大乱斗）。
请编写一个独立可运行的 JavaScript 控制脚本，只输出单个 `function decide(state, memory)` 函数（不得使用外部依赖、DOM、网络请求或异步定时器）。

【核心物理与规则】
- 60 FPS 固定步长 dt = 1/60s；场地 864x576 像素（9x6 格，每格 96px，墙体半厚 3px）。
- Canvas 坐标系：左上角 (0,0)，Y 轴向下，angle = 0 向右，正角顺时针旋转。
- 坦克半径 16px，炮管长 22px；前进 145 px/s，后退 105 px/s，转向 3.4 rad/s。
- 子弹半径 4px，速度 275 px/s，寿命 8s，单车同时最多 5 发，冷却 0.16s。
- 关键防坑：子弹反弹后（bounces > 0）或贴墙开火会立刻反弹误伤自己！
- 胜利条件：单局 60s，剩 1 车后保留 3s 同归于尽检测期；独活 1 分，平局各 0.5 分。

【函数签名】
function decide(state, memory) -> { move: [-1..1], turn: [-1..1], shoot: boolean, debug?: { path?, target?, label? } }

【策略设计建议】
1. 在第 1 帧通过 `memory` 缓存 9x6 迷宫网格邻接图，实现低耗时 BFS 寻路。
2. 实时计算每颗在飞子弹与自身轨迹的垂直距离，危险接近时垂直方向加速或倒车躲避。
3. 开火前先做炮管防贴墙检测 + 1~2 次墙面镜面反弹轨迹校验，确认不会反弹炸到自己再开炮。
4. 追求极高效率，单帧耗时保持在 1ms 以内。
```

---

## 四、战绩复盘进化 Prompt 模板

打完一轮（例如 20~50 局）后，在页面「Bot 代码」弹窗点击 **「复制当前战绩复盘 Prompt」**，系统会自动填入实时总分榜、该模型的胜率/击杀/自杀率以及当前完整代码，直接发给对应大模型即可获得针对性升级版脚本，再粘贴回弹窗点击 **「校验并立即热更新」** 即可验证进化效果。
