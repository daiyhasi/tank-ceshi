import { LevelTheme, PowerState } from './types';

/**
 * 8-bit 像素精灵图库（零外部图片依赖，纯代码绘制并自动按调色板缓存为离屏画布）
 */

type PaletteMap = Record<string, string>;

const spriteCache = new Map<string, HTMLCanvasElement>();

function getCachedGrid(
  key: string,
  rows: readonly string[],
  palette: PaletteMap,
  flipX = false
): HTMLCanvasElement {
  const fullKey = `${key}:${flipX ? 'L' : 'R'}`;
  const existing = spriteCache.get(fullKey);
  if (existing) return existing;

  const h = rows.length;
  const w = rows[0]?.length ?? 16;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  for (let y = 0; y < h; y++) {
    const line = rows[y];
    for (let x = 0; x < w; x++) {
      const ch = line[x];
      if (!ch || ch === '.') continue;
      const color = palette[ch];
      if (!color) continue;
      ctx.fillStyle = color;
      const px = flipX ? w - 1 - x : x;
      ctx.fillRect(px, y, 1, 1);
    }
  }

  spriteCache.set(fullKey, c);
  return c;
}

export function drawSprite(
  ctx: CanvasRenderingContext2D,
  key: string,
  rows: readonly string[],
  palette: PaletteMap,
  x: number,
  y: number,
  flipX = false
): void {
  const sprite = getCachedGrid(key, rows, palette, flipX);
  ctx.drawImage(sprite, Math.round(x), Math.round(y));
}

/** 调色板定义 */
export const MARIO_PALETTES: Record<PowerState, PaletteMap> = {
  small: {
    R: '#e40010', // 红帽红衣
    S: '#fca044', // 肤色
    H: '#6b4200', // 棕色头发/鞋/背带
    B: '#000000',
  },
  big: {
    R: '#e40010',
    S: '#fca044',
    H: '#6b4200',
    Y: '#ffd700', // 金色纽扣
    B: '#000000',
  },
  fire: {
    R: '#fcfcfc', // 火焰马里奥白帽白衣
    S: '#fca044',
    H: '#d82800', // 红色背带与鞋
    Y: '#ffd700',
    B: '#000000',
  },
};

/** 小马里奥 16×16 经典像素帧 */
export const SMALL_MARIO_FRAMES = {
  stand: [
    '.....RRRRRR.....',
    '....RRRRRRRRR...',
    '....HHHSSHS.....',
    '...HSHSSSHSSS...',
    '...HSHHSSSHSSS..',
    '...HHSSSSHHHH...',
    '.....SSSSSSS....',
    '....RRHRR.......',
    '...RRRHRRR......',
    '..RRRRHRRRR.....',
    '..SSRRHRRSS.....',
    '..SSSHHHHSS.....',
    '..SSHHHHHHSS....',
    '....HHH..HHH....',
    '...HHH....HHH...',
    '..HHHH....HHHH..',
  ],
  walk1: [
    '.....RRRRRR.....',
    '....RRRRRRRRR...',
    '....HHHSSHS.....',
    '...HSHSSSHSSS...',
    '...HSHHSSSHSSS..',
    '...HHSSSSHHHH...',
    '.....SSSSSSS....',
    '....RRHRRR......',
    '...RRRHRRRR.....',
    '..RRRRHHHH......',
    '..SSRRHHHSS.....',
    '....HHHHHH......',
    '...HHHHHHH......',
    '..HHH...HHH.....',
    '..HHHH...HHH....',
    '................',
  ],
  walk2: [
    '.....RRRRRR.....',
    '....RRRRRRRRR...',
    '....HHHSSHS.....',
    '...HSHSSSHSSS...',
    '...HSHHSSSHSSS..',
    '...HHSSSSHHHH...',
    '.....SSSSSSS....',
    '.....RRRRR......',
    '....RRRHRRR.....',
    '....RRRHRRR.....',
    '....SSHHHSS.....',
    '.....HHHHH......',
    '.....HHHHH......',
    '....HHH.HHH.....',
    '...HHHH.HHH.....',
    '................',
  ],
  jump: [
    '............SS..',
    '.....RRRRRRSSS..',
    '....RRRRRRRRR...',
    '....HHHSSHS.....',
    '...HSHSSSHSSS...',
    '...HSHHSSSHSSS..',
    '...HHSSSSHHHH...',
    '.....SSSSSSS....',
    '..RRRRHRRRR.....',
    '.RRRRRHRRRRR....',
    '.SS...HHHHH.....',
    '......HHHHHH....',
    '....HHHHHHHH....',
    '...HHH....HHH...',
    '..HHHH.....HHH..',
    '................',
  ],
  skid: [
    '.....RRRRRR.....',
    '....RRRRRRRRR...',
    '....HHHSSHS.....',
    '...HSHSSSHSSS...',
    '...HSHHSSSHSSS..',
    '...HHSSSSHHHH...',
    '.....SSSSSSS....',
    '...RRRRRHRR.....',
    '..RRRRRHRRRR....',
    '..SS.HHHHHH.....',
    '.....HHHHHHH....',
    '....HHHHHHHH....',
    '...HHH...HHH....',
    '..HHHH....HHH...',
    '..........HHHH..',
    '................',
  ],
  die: [
    '.....RRRRRR.....',
    '....RRRRRRRRR...',
    '....HHHSSHS.....',
    '...HSHSSSHSSS...',
    '...HSHHSSSHSSS..',
    '...HHSSSSHHHH...',
    '..SS.SSSSSSS.SS.',
    '.SSRRRRRRRRRRSS.',
    '.SS.RRHRRHRR.SS.',
    '....HHHHHHHH....',
    '...HHHHHHHHHH...',
    '...HH......HH...',
    '..HHH......HHH..',
    '.HHHH......HHHH.',
    '................',
    '................',
  ],
};

/** 大马里奥 / 火焰马里奥 16×32 像素帧 */
export const BIG_MARIO_FRAMES = {
  stand: [
    '......RRRRRR....',
    '.....RRRRRRRR...',
    '.....RRRRRRRRR..',
    '.....HHHSSHS....',
    '....HSHSSSHSSS..',
    '....HSHSSSHSSS..',
    '....HSHHSSSHSSS.',
    '....HHSSSSHHHH..',
    '......SSSSSSS...',
    '.....RRHRRR.....',
    '....RRRHRRRR....',
    '...RRRRHRRRRR...',
    '...RRRRHRRRRR...',
    '..SSRRRYRRRYSS..',
    '..SSSHHHHHHHSS..',
    '..SSHHHHHHHHSS..',
    '....HHHHHHHH....',
    '....HHHHHHHH....',
    '....HHHHHHHH....',
    '....HHH..HHH....',
    '....HHH..HHH....',
    '....HHH..HHH....',
    '....HHH..HHH....',
    '...HHHH..HHHH...',
    '..HHHHH..HHHHH..',
    '..HHHHH..HHHHH..',
    '................',
    '................',
    '................',
    '................',
  ],
  walk1: [
    '......RRRRRR....',
    '.....RRRRRRRR...',
    '.....RRRRRRRRR..',
    '.....HHHSSHS....',
    '....HSHSSSHSSS..',
    '....HSHSSSHSSS..',
    '....HSHHSSSHSSS.',
    '....HHSSSSHHHH..',
    '......SSSSSSS...',
    '....RRRRRRR.....',
    '...RRRRHRRRR....',
    '..RRRRRHRRRRR...',
    '..SSRRRYRRRSS...',
    '...SSHHHHHHSS...',
    '....HHHHHHHH....',
    '....HHHHHHHH....',
    '....HHHHHHHH....',
    '...HHHHHHHHHH...',
    '..HHHH....HHHH..',
    '..HHH......HHH..',
    '.HHHH......HHHH.',
    '.HHHH......HHHH.',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
  walk2: [
    '......RRRRRR....',
    '.....RRRRRRRR...',
    '.....RRRRRRRRR..',
    '.....HHHSSHS....',
    '....HSHSSSHSSS..',
    '....HSHSSSHSSS..',
    '....HSHHSSSHSSS.',
    '....HHSSSSHHHH..',
    '......SSSSSSS...',
    '.....RRRRRR.....',
    '....RRRHRRRR....',
    '....RRRHRRRR....',
    '....SSRYRRRSS...',
    '.....SHHHHHSS...',
    '.....HHHHHHHH...',
    '.....HHHHHHHH...',
    '.....HHHHHHHH...',
    '....HHHH..HHHH..',
    '....HHH....HHH..',
    '....HHH....HHH..',
    '...HHHH....HHHH.',
    '...HHHH....HHHH.',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
  jump: [
    '.............SS.',
    '......RRRRRRSSS.',
    '.....RRRRRRRR...',
    '.....RRRRRRRRR..',
    '.....HHHSSHS....',
    '....HSHSSSHSSS..',
    '....HSHHSSSHSSS.',
    '....HHSSSSHHHH..',
    '......SSSSSSS...',
    '...RRRRRRRRRR...',
    '..RRRRRHRRRRR...',
    '.SS.RRRYRRRYSS..',
    '.....HHHHHHHH...',
    '....HHHHHHHHHH..',
    '...HHHHHHHHHHH..',
    '...HHHH....HHH..',
    '..HHHH......HHH.',
    '..HHHH......HHH.',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
  crouch: [
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '......RRRRRR....',
    '.....RRRRRRRR...',
    '.....RRRRRRRRR..',
    '.....HHHSSHS....',
    '....HSHSSSHSSS..',
    '....HSHHSSSHSSS.',
    '....HHSSSSHHHH..',
    '......SSSSSSS...',
    '...RRRRRRRRRR...',
    '..RRRRHRRRRRRR..',
    '..SSRRRYRRRRSS..',
    '...HHHHHHHHHH...',
    '...HHHHHHHHHH...',
    '..HHHH....HHHH..',
    '..HHHH....HHHH..',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
};

/** 板栗仔 Goomba 像素帧 */
export const GOOMBA_PALETTE: PaletteMap = {
  B: '#c84c0c',
  D: '#000000',
  W: '#fcfcfc',
  S: '#fcbcb0',
};

export const GOOMBA_UG_PALETTE: PaletteMap = {
  B: '#008088',
  D: '#000000',
  W: '#fcfcfc',
  S: '#a4e4fc',
};

export const GOOMBA_FRAMES = {
  walk1: [
    '......BBBB......',
    '.....BBBBBB.....',
    '....BBBBBBBB....',
    '...BBBBBBBBBB...',
    '..BBDDDBBBBDDDB.',
    '..BBWDWBBBBWDWB.',
    '.BBBWDWBBBBWDWBB',
    '.BBBBBBBBBBBBBBB',
    '.BBBBBBBBBBBBBBB',
    '..BBBBSSSSSSBBB.',
    '....SSSSSSSS....',
    '....SSSSSSSS....',
    '...DDDD..DDDD...',
    '..DDDDD..DDDDD..',
    '..DDDD....DDDD..',
    '................',
  ],
  walk2: [
    '......BBBB......',
    '.....BBBBBB.....',
    '....BBBBBBBB....',
    '...BBBBBBBBBB...',
    '..BBDDDBBBBDDDB.',
    '..BBWDWBBBBWDWB.',
    '.BBBWDWBBBBWDWBB',
    '.BBBBBBBBBBBBBBB',
    '.BBBBBBBBBBBBBBB',
    '..BBBBSSSSSSBBB.',
    '....SSSSSSSS....',
    '....SSSSSSSS....',
    '....DDD..DDDDD..',
    '...DDDD..DDDDD..',
    '...DDD....DDD...',
    '................',
  ],
  squished: [
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '....BBBBBBBB....',
    '..BBDDDBBBDDBB..',
    '.BBBWDWBBBWDBBB.',
    '.BBBBBBBBBBBBBB.',
    '.BBBBSSSSSSBBBB.',
    '..DDDD....DDDD..',
    '................',
    '................',
  ],
};

/** 绿乌龟 Koopa 像素帧 */
export const KOOPA_PALETTE: PaletteMap = {
  G: '#00a800',
  L: '#80d010',
  Y: '#fcbcb0',
  W: '#fcfcfc',
  D: '#000000',
};

export const KOOPA_FRAMES = {
  walk1: [
    '..........YYYY..',
    '.........YYYYYY.',
    '........YYWWYDY.',
    '........YYWWYDY.',
    '.........YYYYYY.',
    '....GGGG..YYYY..',
    '...GGGGGGYYYY...',
    '..GGGGGGGGYY....',
    '.GLLGGGGGGGL....',
    '.GLLLGGGGLLLL...',
    '.GGGGGGGGGGGG...',
    '..YYYYYYYYYY....',
    '..YYYYYYYYYY....',
    '...YYYY..YYYY...',
    '..YYYY....YYYY..',
    '..DDD.....DDD...',
  ],
  walk2: [
    '..........YYYY..',
    '.........YYYYYY.',
    '........YYWWYDY.',
    '........YYWWYDY.',
    '.........YYYYYY.',
    '....GGGG..YYYY..',
    '...GGGGGGYYYY...',
    '..GGGGGGGGYY....',
    '.GLLGGGGGGGL....',
    '.GLLLGGGGLLLL...',
    '.GGGGGGGGGGGG...',
    '..YYYYYYYYYY....',
    '..YYYYYYYYYY....',
    '....YYY..YYY....',
    '...YYYY..YYYY...',
    '...DDD....DDD...',
  ],
  shell: [
    '................',
    '.....GGGGGG.....',
    '...GGGGGGGGGG...',
    '..GGLLGGGGLLGG..',
    '.GGLLLGGGGLLLGG.',
    '.GGGGGGGGGGGGGG.',
    '.GGGGLLLLLLGGGG.',
    '.GGGGGGGGGGGGGG.',
    '..DDDDDDDDDDDD..',
    '..YYYYYYYYYYYY..',
    '...YYYYYYYYYY...',
    '....DDDDDDDD....',
    '................',
    '................',
    '................',
    '................',
  ],
};

/** 食人花 Piranha Plant */
export const PIRANHA_PALETTE: PaletteMap = {
  R: '#e40010',
  W: '#fcfcfc',
  G: '#00a800',
  D: '#005800',
};

export const PIRANHA_FRAMES = {
  open: [
    '..RR........RR..',
    '.RRRR......RRRR.',
    '.RRWRR....RRWRR.',
    '.RRRRW....WRRRR.',
    '.RRRRW....WRRRR.',
    '.RRRRRW..WRRRRR.',
    '..RRRRW..WRRRR..',
    '..RRRWWWWWRRRR..',
    '...RRRRRRRRRR...',
    '....RRRRRRRR....',
    '......GGGG......',
    '....GGGGGGGG....',
    '...GGGDDDDGGG...',
    '....GGDDDDGG....',
    '......GGGG......',
    '......GGGG......',
  ],
  closed: [
    '................',
    '.....RRRRRR.....',
    '...RRRRWRRRRR...',
    '..RRRRWWWRRRRR..',
    '..RRWRRWWWRRWR..',
    '..RRRRWWWWWRRR..',
    '...RRRRWWWRRRR..',
    '....RRRRRRRR....',
    '.....RRRRRR.....',
    '......GGGG......',
    '....GGGGGGGG....',
    '...GGGDDDDGGG...',
    '....GGDDDDGG....',
    '......GGGG......',
    '......GGGG......',
    '......GGGG......',
  ],
};

/** 道具精灵：红蘑菇 / 1-UP绿蘑菇 / 火焰花 / 金币 / 火球 */
export const MUSHROOM_GRID = [
  '.....RRRRRR.....',
  '...RRRRWWRRRR...',
  '..RRRWWWWWWRRR..',
  '.RRRRWWWWWWRRRR.',
  '.RRWWRRRRRRWWWR.',
  'RRRWWWRRRRWWWRRR',
  'RRRRRRRRRRRRRRRR',
  'DDDDDDDDDDDDDDDD',
  '...SSSSSSSSSS...',
  '...SSSDSSSDSS...',
  '...SSSDSSSDSS...',
  '...SSSSSSSSSS...',
  '....SSSSSSSS....',
  '.....DDDDDD.....',
  '................',
  '................',
];

export const MUSHROOM_RED_PALETTE: PaletteMap = {
  R: '#e40010',
  W: '#fcfcfc',
  S: '#fcbcb0',
  D: '#000000',
};

export const MUSHROOM_GREEN_PALETTE: PaletteMap = {
  R: '#00a800',
  W: '#fcfcfc',
  S: '#fcbcb0',
  D: '#000000',
};

export const FLOWER_GRID = [
  '....OOOOOOOO....',
  '..OOYYYYYYYYOO..',
  '.OYYWWWWWWWWYYO.',
  '.OYWWDDDDDDWWYO.',
  '.OYWWDWWWWWDWYO.',
  '.OYYWWWWWWWWYYO.',
  '..OOYYYYYYYYOO..',
  '....OOOOOOOO....',
  '.......GG.......',
  '...GGG.GG.GGG...',
  '..GGGGGGGGGGGG..',
  '...GGGGGGGGGG...',
  '....GGG..GGG....',
  '.......GG.......',
  '.......GG.......',
  '................',
];

export const FLOWER_PALETTE_A: PaletteMap = {
  O: '#e40010',
  Y: '#ffa000',
  W: '#fcfcfc',
  D: '#000000',
  G: '#00a800',
};

export const FLOWER_PALETTE_B: PaletteMap = {
  O: '#ffa000',
  Y: '#fcfcfc',
  W: '#80d010',
  D: '#000000',
  G: '#80d010',
};

export const COIN_PALETTE: PaletteMap = {
  Y: '#ffd700',
  O: '#c84c0c',
  W: '#fcfcfc',
};

export const COIN_FRAMES = [
  [
    '....YYYY....',
    '..YYWWWWYY..',
    '.YYWWYYYYOY.',
    '.YWWYYYYYOY.',
    '.YWWYYOYYOY.',
    '.YWWYYOYYOY.',
    '.YWWYYOYYOY.',
    '.YWWYYOYYOY.',
    '.YWWYYYYYOY.',
    '..YYOOOOYY..',
    '....OOOO....',
    '............',
  ],
  [
    '.....YY.....',
    '....YWWY....',
    '....YWYO....',
    '....YWYO....',
    '....YWYO....',
    '....YWYO....',
    '....YWYO....',
    '....YWYO....',
    '....YWYO....',
    '....YOOY....',
    '.....OO.....',
    '............',
  ],
];

export const FIREBALL_GRID = [
  '..OOOO..',
  '.OYYYYO.',
  'OYYWWYYO',
  'OYWWWWYO',
  'OYWWWWYO',
  'OYYWWYYO',
  '.OYYYYO.',
  '..OOOO..',
];

export const FIREBALL_PALETTE: PaletteMap = {
  O: '#e40010',
  Y: '#ffa000',
  W: '#fcfcfc',
};

/** 8-3 锤子兄弟 Hammer Bro（16×24） */
export const HAMMER_BRO_PALETTE: PaletteMap = {
  G: '#00a800',
  L: '#80d010',
  W: '#fcfcfc',
  S: '#fca044',
  D: '#000000',
};

export const HAMMER_BRO_FRAMES = {
  walk1: [
    '.....GGGGGG.....',
    '....GGGGGGGG....',
    '...GGLGGGGLLG...',
    '...GGWWWWWWGG...',
    '...GGWDWWWDGG...',
    '....SSSSSSSS....',
    '.....SDSSDS.....',
    '...GGGGGGGGGG...',
    '..GGLLLLLLLLGG..',
    '.GGWWLLLLLLWWGG.',
    '.GGWWGGGGGGWWGG.',
    '.GGGGGGGGGGGGGG.',
    '..GGSSSSSSSSGG..',
    '...GSSSSSSSSG...',
    '....WWWWWWWW....',
    '...GGG....GGG...',
    '..GGGG....GGGG..',
    '..DDDD....DDDD..',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
  walk2: [
    '.....GGGGGG.....',
    '....GGGGGGGG....',
    '...GGLGGGGLLG...',
    '...GGWWWWWWGG...',
    '...GGWDWWWDGG...',
    '....SSSSSSSS....',
    '.....SDSSDS.....',
    '...GGGGGGGGGG...',
    '..GGLLLLLLLLGG..',
    '.GGWWLLLLLLWWGG.',
    '.GGWWGGGGGGWWGG.',
    '.GGGGGGGGGGGGGG.',
    '..GGSSSSSSSSGG..',
    '...GSSSSSSSSG...',
    '....WWWWWWWW....',
    '....GGG..GGG....',
    '....GGG..GGGG...',
    '....DDD...DDDD..',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
};

/** 飞锤投射物（8×8） */
export const HAMMER_PALETTE: PaletteMap = {
  H: '#cbd5e1',
  W: '#8b4513',
  D: '#000000',
};

export const HAMMER_GRID = [
  '.HHHHHH.',
  'HHHHHHHH',
  'HHHHHHHH',
  '.DDWWDD.',
  '...WW...',
  '...WW...',
  '...WW...',
  '...DD...',
];

/** 1-4 库巴大魔王（26×30） */
export const BOWSER_PALETTE: PaletteMap = {
  G: '#00a800',
  L: '#80d010',
  Y: '#fca044',
  W: '#fcfcfc',
  R: '#e40010',
  D: '#000000',
};

export const BOWSER_FRAMES = {
  walk1: [
    '......RRRR................',
    '.....RRRRRR....WWW........',
    '....GGGGGGGG..WWWWW.......',
    '...GGGGGGGGGGGGGGGGGG.....',
    '..GGRRGWWWWGGGDDDDGGGG....',
    '.GGGWWWWWWWWGGGGGGGGGGG...',
    '.GGGGGGGGGGGGWWGGGGGGGGG..',
    '..GGGGWWWWWWWGGGGGGGGGGG..',
    '...GGGGGGGGGGGGGG..WWW....',
    '....YYYYYYYYGGGG..WWWWW...',
    '...YYYYYYYYYYGGGGGGGGGG...',
    '..YYYYYYYYYYYYGGGGGGGGGG..',
    '..YYYYYYYYYYYYGGGGGGGGWW..',
    '..YYYYYYYYYYYYGGGGGGGGGG..',
    '...YYYYYYYYYYGGGGGGGGGWW..',
    '...YYYYYYYYYYGGGGGGGGGGG..',
    '....YYYYYYYYGGGGGGGGGGG...',
    '.....YYYYYYGGGGGGGGGGG....',
    '.....GGGGGGGGGGGGGGGG.....',
    '....GGGGGGGGGGGGGGGG......',
    '....GGGGGGGG..GGGGGG......',
    '...GGGGGGG....GGGGGG......',
    '...GGGGG......GGGGG.......',
    '..WWWWW.......WWWWW.......',
    '..DDDDD.......DDDDD.......',
    '..........................',
    '..........................',
    '..........................',
    '..........................',
    '..........................',
  ],
  walk2: [
    '......RRRR................',
    '.....RRRRRR....WWW........',
    '....GGGGGGGG..WWWWW.......',
    '...GGGGGGGGGGGGGGGGGG.....',
    '..GGRRGWWWWGGGDDDDGGGG....',
    '.GGGWWWWWWWWGGGGGGGGGGG...',
    '.GGGGGGGGGGGGWWGGGGGGGGG..',
    '..GGGGWWWWWWWGGGGGGGGGGG..',
    '...GGGGGGGGGGGGGG..WWW....',
    '....YYYYYYYYGGGG..WWWWW...',
    '...YYYYYYYYYYGGGGGGGGGG...',
    '..YYYYYYYYYYYYGGGGGGGGGG..',
    '..YYYYYYYYYYYYGGGGGGGGWW..',
    '..YYYYYYYYYYYYGGGGGGGGGG..',
    '...YYYYYYYYYYGGGGGGGGGWW..',
    '...YYYYYYYYYYGGGGGGGGGGG..',
    '....YYYYYYYYGGGGGGGGGGG...',
    '.....YYYYYYGGGGGGGGGGG....',
    '.....GGGGGGGGGGGGGGGG.....',
    '....GGGGGGGGGGGGGGGG......',
    '.....GGGGGG....GGGGGG.....',
    '.....GGGGGG.....GGGGG.....',
    '.....GGGGG......WWWWW.....',
    '.....WWWWW......DDDDD.....',
    '.....DDDDD................',
    '..........................',
    '..........................',
    '..........................',
    '..........................',
    '..........................',
  ],
};

/** 库巴横向吐息火焰（16×10） */
export const BOWSER_FIRE_GRID = [
  '.....RRRR.......',
  '...RRRRYYRR.....',
  '..RRRYYYYYYRRR..',
  'RRRYYYYWWYYYYRRR',
  'RRYYYWWWWWWYYYRR',
  'RRRYYYYWWYYYYRRR',
  '..RRRYYYYYYRRR..',
  '...RRRRYYRR.....',
  '.....RRRR.......',
  '................',
];

/** 1-4 城堡关底奇诺比奥（蘑菇侍卫，16×22） */
export const TOAD_PALETTE: PaletteMap = {
  W: '#fcfcfc',
  R: '#e40010',
  S: '#fca044',
  B: '#2563eb',
  D: '#000000',
};

export const TOAD_GRID = [
  '....WWWWWWWW....',
  '..WWWRRRRWWWWW..',
  '.WWWWRRRRRWWWWW.',
  '.WWRRWWWWWRRWWW.',
  'WWRRRWWWWWRRRWWW',
  'WWWRRWWWWWRRWWWW',
  '.WWWWWWWWWWWWWW.',
  '..SSSSSSSSSSSS..',
  '...SSSDSSSDSS...',
  '...SSSDSSSDSS...',
  '....SSSSSSSS....',
  '...BBBBBBBBBB...',
  '..WWBBBBBBBBWW..',
  '..WWBBBBBBBBWW..',
  '..SSBBBBBBBBSS..',
  '....BBBBBBBB....',
  '....WWWWWWWW....',
  '....WWWWWWWW....',
  '....SSS..SSS....',
  '...DDDD..DDDD...',
  '................',
  '................',
];

/**
 * 绘制单个地形瓦片（支持地上、地下与城堡三套主题及岩浆/铁桥/斧头）
 */
export function drawTileSprite(
  ctx: CanvasRenderingContext2D,
  tileType: number,
  theme: LevelTheme,
  x: number,
  y: number,
  animTick: number
): void {
  const px = Math.round(x);
  const py = Math.round(y);
  const isUg = theme === 'underground';
  const isCastle = theme === 'castle';

  switch (tileType) {
    case 1: {
      // 地面砖块（地上橘红 / 地下青蓝 / 城堡灰石）
      const base = isCastle ? '#64748b' : isUg ? '#007880' : '#c84c0c';
      const hi = isCastle ? '#e2e8f0' : isUg ? '#64fcfc' : '#fcbcb0';
      const dark = '#000000';
      ctx.fillStyle = base;
      ctx.fillRect(px, py, 16, 16);
      ctx.fillStyle = hi;
      ctx.fillRect(px, py, 15, 1);
      ctx.fillRect(px, py, 1, 15);
      ctx.fillRect(px + 9, py + 8, 6, 1);
      ctx.fillStyle = dark;
      ctx.fillRect(px, py + 15, 16, 1);
      ctx.fillRect(px + 15, py, 1, 16);
      ctx.fillRect(px + 8, py, 1, 8);
      ctx.fillRect(px, py + 7, 16, 1);
      ctx.fillRect(px + 4, py + 8, 1, 7);
      break;
    }
    case 2: {
      // 普通砖块
      const base = isCastle ? '#94a3b8' : isUg ? '#007880' : '#c84c0c';
      const line = '#000000';
      const hi = isCastle ? '#f1f5f9' : isUg ? '#64fcfc' : '#fca044';
      ctx.fillStyle = base;
      ctx.fillRect(px, py, 16, 16);
      ctx.fillStyle = hi;
      ctx.fillRect(px, py, 16, 1);
      ctx.fillStyle = line;
      ctx.fillRect(px, py + 3, 16, 1);
      ctx.fillRect(px, py + 7, 16, 1);
      ctx.fillRect(px, py + 11, 16, 1);
      ctx.fillRect(px, py + 15, 16, 1);
      ctx.fillRect(px + 7, py, 1, 4);
      ctx.fillRect(px + 3, py + 4, 1, 4);
      ctx.fillRect(px + 11, py + 4, 1, 4);
      ctx.fillRect(px + 7, py + 8, 1, 4);
      ctx.fillRect(px + 3, py + 12, 1, 4);
      ctx.fillRect(px + 11, py + 12, 1, 4);
      break;
    }
    case 3: {
      // 问号砖块（3 档呼吸高亮）
      const phase = Math.floor(animTick / 12) % 4;
      const bodyColors = ['#ffa000', '#ffd000', '#fcfcfc', '#ffd000'];
      const body = bodyColors[phase];
      ctx.fillStyle = body;
      ctx.fillRect(px + 1, py + 1, 14, 14);
      ctx.fillStyle = '#000000';
      ctx.fillRect(px, py, 16, 1);
      ctx.fillRect(px, py + 15, 16, 1);
      ctx.fillRect(px, py, 1, 16);
      ctx.fillRect(px + 15, py, 1, 16);
      // 四角铆钉
      ctx.fillRect(px + 2, py + 2, 1, 1);
      ctx.fillRect(px + 13, py + 2, 1, 1);
      ctx.fillRect(px + 2, py + 13, 1, 1);
      ctx.fillRect(px + 13, py + 13, 1, 1);
      // 像素问号图案（居中）
      ctx.fillStyle = '#883000';
      ctx.fillRect(px + 6, py + 4, 4, 2);
      ctx.fillRect(px + 5, py + 5, 2, 2);
      ctx.fillRect(px + 9, py + 5, 2, 3);
      ctx.fillRect(px + 7, py + 8, 2, 2);
      ctx.fillRect(px + 7, py + 11, 2, 2);
      break;
    }
    case 4: {
      // 顶完变空的褐砖
      ctx.fillStyle = isCastle ? '#475569' : isUg ? '#004850' : '#9c4a00';
      ctx.fillRect(px + 1, py + 1, 14, 14);
      ctx.fillStyle = '#000000';
      ctx.fillRect(px, py, 16, 1);
      ctx.fillRect(px, py + 15, 16, 1);
      ctx.fillRect(px, py, 1, 16);
      ctx.fillRect(px + 15, py, 1, 16);
      ctx.fillRect(px + 2, py + 2, 1, 1);
      ctx.fillRect(px + 13, py + 2, 1, 1);
      ctx.fillRect(px + 2, py + 13, 1, 1);
      ctx.fillRect(px + 13, py + 13, 1, 1);
      break;
    }
    case 5: {
      // 阶梯硬石块（城堡关为灰白石块）
      ctx.fillStyle = isCastle ? '#94a3b8' : isUg ? '#007880' : '#c84c0c';
      ctx.fillRect(px, py, 16, 16);
      ctx.fillStyle = isCastle ? '#f8fafc' : isUg ? '#a4e4fc' : '#fcbcb0';
      ctx.fillRect(px, py, 15, 2);
      ctx.fillRect(px, py, 2, 15);
      ctx.fillStyle = '#000000';
      ctx.fillRect(px + 1, py + 14, 15, 2);
      ctx.fillRect(px + 14, py + 1, 2, 15);
      ctx.fillRect(px + 4, py + 4, 8, 8);
      ctx.fillStyle = isCastle ? '#475569' : isUg ? '#005058' : '#a03800';
      ctx.fillRect(px + 5, py + 5, 6, 6);
      break;
    }
    case 7:
    case 8: {
      // 水管顶帽左/右
      const isLeft = tileType === 7;
      ctx.fillStyle = '#00a800';
      ctx.fillRect(px, py, 16, 16);
      ctx.fillStyle = '#80d010';
      if (isLeft) {
        ctx.fillRect(px + 2, py + 2, 5, 12);
        ctx.fillRect(px + 9, py + 2, 2, 12);
      } else {
        ctx.fillRect(px + 1, py + 2, 3, 12);
      }
      ctx.fillStyle = '#005800';
      if (!isLeft) {
        ctx.fillRect(px + 10, py + 2, 4, 12);
      }
      ctx.fillStyle = '#000000';
      ctx.fillRect(px, py, 16, 1);
      ctx.fillRect(px, py + 15, 16, 1);
      if (isLeft) ctx.fillRect(px, py, 1, 16);
      else ctx.fillRect(px + 15, py, 1, 16);
      break;
    }
    case 9:
    case 10: {
      // 水管管身左/右（向内缩 2px）
      const isLeft = tileType === 9;
      ctx.fillStyle = '#00a800';
      ctx.fillRect(px + (isLeft ? 2 : 0), py, 14, 16);
      ctx.fillStyle = '#80d010';
      if (isLeft) {
        ctx.fillRect(px + 4, py, 4, 16);
        ctx.fillRect(px + 10, py, 2, 16);
      } else {
        ctx.fillRect(px + 1, py, 2, 16);
        ctx.fillStyle = '#005800';
        ctx.fillRect(px + 9, py, 4, 16);
      }
      ctx.fillStyle = '#000000';
      if (isLeft) ctx.fillRect(px + 2, py, 1, 16);
      else ctx.fillRect(px + 13, py, 1, 16);
      break;
    }
    case 11: {
      // 旗杆顶绿球
      ctx.fillStyle = '#00a800';
      ctx.fillRect(px + 4, py + 4, 8, 8);
      ctx.fillStyle = '#80d010';
      ctx.fillRect(px + 5, py + 5, 3, 3);
      ctx.fillStyle = '#005800';
      ctx.fillRect(px + 7, py + 12, 2, 4);
      break;
    }
    case 12: {
      // 旗杆竖杆
      ctx.fillStyle = '#80d010';
      ctx.fillRect(px + 7, py, 2, 16);
      break;
    }
    case 13: {
      // 城堡致命熔岩池（动态波浪高亮）
      ctx.fillStyle = '#b91c1c';
      ctx.fillRect(px, py + 2, 16, 14);
      const waveShift = Math.floor(animTick / 8) % 2;
      ctx.fillStyle = '#f97316';
      for (let i = 0; i < 4; i++) {
        const wx = px + i * 4 + (waveShift ? 1 : 0);
        ctx.fillRect(wx, py + 1, 3, 2);
      }
      ctx.fillStyle = '#facc15';
      ctx.fillRect(px + (waveShift ? 3 : 7), py + 2, 3, 1);
      break;
    }
    case 14: {
      // 库巴铁桥桥面
      ctx.fillStyle = '#b45309';
      ctx.fillRect(px, py + 2, 16, 6);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(px, py, 16, 2);
      ctx.fillStyle = '#000000';
      ctx.fillRect(px + 3, py + 3, 2, 4);
      ctx.fillRect(px + 11, py + 3, 2, 4);
      break;
    }
    case 15: {
      // 终点金斧头（闪耀呼吸效果）
      const flash = Math.floor(animTick / 10) % 2 === 0;
      // 木柄
      ctx.fillStyle = '#92400e';
      ctx.fillRect(px + 7, py + 3, 2, 12);
      // 双面斧刃
      ctx.fillStyle = flash ? '#facc15' : '#f97316';
      ctx.fillRect(px + 2, py + 3, 5, 7);
      ctx.fillRect(px + 9, py + 3, 5, 7);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(px + 3, py + 4, 2, 4);
      ctx.fillRect(px + 11, py + 4, 2, 4);
      break;
    }
    default:
      break;
  }
}
