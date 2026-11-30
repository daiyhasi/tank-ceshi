/**
 * Switch《超级马力欧兄弟 惊奇》HD 2D 核心逻辑分辨率与现代动作物理常数
 */
export const VIEW_W = 960;
export const VIEW_H = 540;
export const TILE = 36;
export const LEVEL_ROWS = 15; // 15 * 36 = 540，刚好铺满 16:9 高清视野

export const FIXED_DT = 1 / 60;

// 马里奥不同形态的碰撞盒尺寸
export const MARIO_WIDTH = 26;
export const MARIO_SMALL_HEIGHT = 34;
export const MARIO_BIG_WIDTH = 28;
export const MARIO_BIG_HEIGHT = 52;
export const MARIO_CROUCH_HEIGHT = 34;
export const MARIO_ELEPHANT_WIDTH = 36;
export const MARIO_ELEPHANT_HEIGHT = 54;
export const MARIO_ELEPHANT_CROUCH_HEIGHT = 36;

// 水平移动物理（16:9 宽屏下的流畅现代体感）
export const WALK_MAX_SPEED = 220;
export const RUN_MAX_SPEED = 330;
export const GROUND_ACCEL = 1100;
export const RUN_ACCEL = 1450;
export const SKID_DECEL = 2200;
export const FRICTION_DECEL = 1500;
export const AIR_ACCEL = 980;

// 跳跃、帽子滑翔伞、蹬墙跳与月球失重物理
export const JUMP_VEL = -575;
export const RUN_JUMP_VEL = -625;
export const FLOAT_HIGH_JUMP_MULT = 1.12;
export const GRAVITY_HOLD = 1050;
export const GRAVITY_FALL = 2400;
export const MAX_FALL_SPEED = 660;
export const GLIDE_FALL_SPEED = 115;
export const WALL_SLIDE_SPEED = 125;
export const WALL_JUMP_VX = 285;
export const WALL_JUMP_VY = -595;
export const LOW_GRAVITY_SCALE = 0.38;

// 土狼时间、输入缓冲与无敌保护
export const COYOTE_TIME = 0.1;
export const JUMP_BUFFER_TIME = 0.11;
export const WALL_COYOTE_TIME = 0.12;
export const INVINCIBLE_DURATION = 1.8;

// 大象象鼻挥舞与火球参数
export const TRUNK_SWING_DURATION = 0.24;
export const TRUNK_COOLDOWN = 0.38;
export const FIREBALL_SPEED = 420;
export const FIREBALL_BOUNCE_VEL = -290;
export const FIREBALL_GRAVITY = 1250;
export const MAX_FIREBALLS = 2;

// 敌人与道具移动常数
export const GOOMBA_SPEED = 66;
export const KOOPA_SPEED = 74;
export const SHELL_SPEED = 320;
export const HOPPYCAT_JUMP_VEL = -510;
export const BULRUSH_PATROL_SPEED = 56;
export const BULRUSH_CHARGE_SPEED = 255;
export const MUSHROOM_SPEED = 105;

// SP-1 特级趣味新奇机关常数（节拍砖 / 双档音符跳板 / 加速带 / 狂欢微重力）
export const BOUNCE_NOTE_VEL = -610;
export const BOUNCE_NOTE_HIGH_VEL = -790;
export const DASH_PAD_MAX_SPEED = 425;
export const BEAT_INTERVAL_NORMAL = 1.45;
export const BEAT_INTERVAL_WONDER = 1.05;
export const RHYTHM_FRENZY_GRAVITY_SCALE = 0.58;

export const INITIAL_TIME = 400;
export const INITIAL_LIVES = 5;
export const STAGE_INTRO_DURATION = 1.5;

export const STOMP_SCORES = [100, 200, 400, 800, 1000, 2000, 4000, 8000] as const;
export const FLAG_SCORES = [100, 400, 800, 2000, 5000] as const;

export const FIREBAR_WONDER_SPEED_MULT = 1.18;
export const FIREBAR_BALL_HITBOX_HALF = 6;

/** 关卡总数：3 个 Switch 惊奇特色关卡 + 1 个特级高难试炼关 */
export const WONDER_LEVEL_COUNT = 4;

export const WONDER_LEVEL_META = [
  {
    index: 0,
    id: 'W1-1',
    shortLabel: 'W1-1 水管',
    title: '水管大游行广场',
    themeLabel: '花王国草甸',
    wonderName: '活水管蠕动派对',
  },
  {
    index: 1,
    id: 'W1-2',
    shortLabel: 'W1-2 奔牛',
    title: '落日狂奔牦牛峡谷',
    themeLabel: '金橙落日峡谷',
    wonderName: '牦牛冲锋大拆迁',
  },
  {
    index: 2,
    id: 'W4-1',
    shortLabel: 'W4-1 星夜',
    title: '星夜失重云端塔',
    themeLabel: '奇幻云海',
    wonderName: '星夜低重力奇境',
  },
  {
    index: 3,
    id: 'SP-1',
    shortLabel: 'SP-1 试炼',
    title: '惊奇终极试炼',
    themeLabel: '特级霓虹星域',
    wonderName: '节拍微重狂欢',
  },
] as const;

export const BADGE_META = [
  {
    id: 'parachute' as const,
    name: '🧢 帽子滑翔伞',
    shortName: '滑翔伞',
    desc: '空中下落按住跳键展开红帽滑翔伞，缓慢飘浮跨越宽谷',
  },
  {
    id: 'float_high' as const,
    name: '⚡ 浮力高跳',
    shortName: '浮力跳',
    desc: '起跳初速度与上升浮力显著增强，轻松跃上高处浮台',
  },
  {
    id: 'magnet' as const,
    name: '🧲 金币磁铁',
    shortName: '吸金磁',
    desc: '自动吸引周边金币与 10 紫花币飞向身旁',
  },
] as const;
