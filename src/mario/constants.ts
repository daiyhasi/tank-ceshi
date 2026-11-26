/**
 * FC 超级马里奥兄弟原生画幅与物理常数表
 */

export const SCREEN_W = 256;
export const SCREEN_H = 240;
export const TILE = 16;
export const FIXED_DT = 1 / 60;

/** 马里奥碰撞框尺寸 */
export const MARIO_WIDTH = 12;
export const MARIO_SMALL_HEIGHT = 16;
export const MARIO_BIG_HEIGHT = 30;
export const MARIO_CROUCH_HEIGHT = 16;

/** 横向移动手感参数 (px/s, px/s^2) */
export const WALK_MAX_SPEED = 98;
export const RUN_MAX_SPEED = 158;
export const GROUND_ACCEL = 420;
export const RUN_ACCEL = 540;
export const SKID_DECEL = 780;
export const FRICTION_DECEL = 360;
export const AIR_ACCEL = 320;

/** 纵向跳跃与可变重力参数 */
export const JUMP_VEL = -305;
export const RUN_JUMP_VEL = -328;
export const GRAVITY_HOLD = 560; // 长按跳跃上升时的轻重力
export const GRAVITY_FALL = 1320; // 松开跳跃或下落时的强重力
export const MAX_FALL_SPEED = 320;

/** 经典判定容错（土狼时间 & 预输入缓冲） */
export const COYOTE_TIME = 0.085;
export const JUMP_BUFFER_TIME = 0.1;

/** 实体与道具速度 */
export const GOOMBA_SPEED = 38;
export const KOOPA_SPEED = 36;
export const SHELL_SPEED = 205;
export const HAMMER_BRO_SPEED = 28;
export const BOWSER_SPEED = 24;
export const BOWSER_MAX_HP = 5;
export const BOWSER_FIRE_SPEED = 105;
export const MUSHROOM_SPEED = 56;
export const FIREBALL_SPEED = 215;
export const FIREBALL_BOUNCE_VEL = -185;
export const MAX_FIREBALLS = 2;

/** 规则与状态时长 */
export const INITIAL_LIVES = 3;
export const INITIAL_TIME = 400;
export const INVINCIBLE_DURATION = 2.0;
export const STAGE_INTRO_DURATION = 1.65;
export const LEVEL_COUNT = 5;

/** 关卡元信息表 */
export const MARIO_LEVEL_META = [
  { index: 0, id: '1-1', worldLabel: '1-1', buttonLabel: '1-1', title: 'World 1-1 · 经典地上草原起点' },
  { index: 1, id: '1-2', worldLabel: '1-2', buttonLabel: '1-2', title: 'World 1-2 · 地下洞穴与升降平台' },
  { index: 2, id: '1-4', worldLabel: '1-4', buttonLabel: '1-4 堡', title: 'World 1-4 · 熔岩城堡、旋转火棒与库巴铁桥' },
  { index: 3, id: '8-1', worldLabel: '8-1', buttonLabel: '8-1 跃', title: 'World 8-1 · 紧迫倒计时与微岛超宽深渊' },
  { index: 4, id: '8-3', worldLabel: '8-3', buttonLabel: '8-3 锤', title: 'World 8-3 · 城堡外墙与锤子兄弟弹幕' },
] as const;

/** 抓旗杆得分梯度（从低到高） */
export const FLAG_SCORES = [100, 400, 800, 2000, 5000] as const;

/** 踩怪连击得分梯度 */
export const STOMP_SCORES = [100, 200, 400, 800, 1000, 2000, 4000, 8000] as const;
