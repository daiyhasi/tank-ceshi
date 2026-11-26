import { SCREEN_H, SCREEN_W, TILE } from './constants';
import {
  BIG_MARIO_FRAMES,
  BOWSER_FIRE_GRID,
  BOWSER_FRAMES,
  BOWSER_PALETTE,
  COIN_FRAMES,
  COIN_PALETTE,
  drawSprite,
  drawTileSprite,
  FIREBALL_GRID,
  FIREBALL_PALETTE,
  FLOWER_GRID,
  FLOWER_PALETTE_A,
  FLOWER_PALETTE_B,
  GOOMBA_FRAMES,
  GOOMBA_PALETTE,
  GOOMBA_UG_PALETTE,
  HAMMER_BRO_FRAMES,
  HAMMER_BRO_PALETTE,
  HAMMER_GRID,
  HAMMER_PALETTE,
  KOOPA_FRAMES,
  KOOPA_PALETTE,
  MARIO_PALETTES,
  MUSHROOM_GREEN_PALETTE,
  MUSHROOM_GRID,
  MUSHROOM_RED_PALETTE,
  PIRANHA_FRAMES,
  PIRANHA_PALETTE,
  SMALL_MARIO_FRAMES,
  TOAD_GRID,
  TOAD_PALETTE,
} from './sprites';
import { MarioBotDebug } from './ai/types';
import { GameSnapshot, SceneryProp, TileType } from './types';

/**
 * AI 托管叠加调试视线状态
 */
export interface MarioAiOverlayState {
  active: boolean;
  showOverlay: boolean;
  botName: string;
  debug?: MarioBotDebug;
}

/**
 * 原生 256×240 FC 像素渲染器
 */
export class MarioRenderer {
  private ctx: CanvasRenderingContext2D;

  constructor(canvas: HTMLCanvasElement) {
    canvas.width = SCREEN_W;
    canvas.height = SCREEN_H;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('无法创建马里奥 Canvas 2D 渲染上下文');
    }
    context.imageSmoothingEnabled = false;
    this.ctx = context;
  }

  render(snap: GameSnapshot, aiOverlay?: MarioAiOverlayState): void {
    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;

    if (snap.phase === 'STAGE_INTRO') {
      this.renderStageIntro(ctx, snap);
      return;
    }

    if (snap.phase === 'GAME_OVER') {
      this.renderGameOver(ctx, snap);
      return;
    }

    const camX = Math.round(snap.cameraX);

    // 1. 背景底色（地上蓝天 vs 地下/城堡纯黑）
    ctx.fillStyle = snap.theme === 'overworld' ? '#5c94fc' : '#000000';
    ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);

    // 2. 远景云、山丘与灌木
    if (snap.theme === 'overworld') {
      for (const prop of snap.level.scenery) {
        const sx = Math.round(prop.x - camX);
        if (sx < -96 || sx > SCREEN_W + 32) continue;
        this.drawScenery(ctx, prop, sx);
      }
    }

    // 3. 终点室外城堡 或 1-4 城堡后室奇诺比奥
    if (snap.level.goalType !== 'axe') {
      this.drawCastle(ctx, snap, camX);
    } else if (snap.level.toadX !== undefined && snap.level.toadY !== undefined) {
      const tx = Math.round(snap.level.toadX - camX);
      if (tx > -24 && tx < SCREEN_W + 24) {
        drawSprite(ctx, 'toad', TOAD_GRID, TOAD_PALETTE, tx, Math.round(snap.level.toadY));
      }
    }

    // 4. 正在顶出的道具与食人花（先于砖块/水管绘制，营造从块/管内钻出的层次感）
    for (const item of snap.items) {
      if (item.spawning) {
        this.drawItem(ctx, item, camX, snap.tick);
      }
    }
    for (const enemy of snap.enemies) {
      if (enemy.kind === 'piranha' && enemy.alive) {
        const sx = Math.round(enemy.x - camX);
        const sy = Math.round(enemy.y);
        const baseY = Math.round(enemy.piranhaBaseY ?? enemy.y);
        if (sx > -20 && sx < SCREEN_W + 20 && sy < baseY) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(sx - 2, baseY - 24, 20, 24);
          ctx.clip();
          const frame = Math.floor(enemy.animTimer * 6) % 2 === 0 ? PIRANHA_FRAMES.open : PIRANHA_FRAMES.closed;
          drawSprite(ctx, `piranha:${frame === PIRANHA_FRAMES.open ? 0 : 1}`, frame, PIRANHA_PALETTE, sx - 1, sy);
          ctx.restore();
        }
      }
    }

    // 5. 地形瓦片（仅渲染屏幕内可见列，带顶砖弹跳偏移）
    const startCol = Math.max(0, Math.floor(camX / TILE));
    const endCol = Math.min(snap.level.cols - 1, Math.ceil((camX + SCREEN_W) / TILE));
    const bumpMap = new Map<string, number>();
    for (const bt of snap.bumpingTiles) {
      const progress = bt.timer / bt.duration;
      const lift = -Math.sin(progress * Math.PI) * 5;
      bumpMap.set(`${bt.col},${bt.row}`, lift);
    }

    for (let r = 0; r < snap.level.rows; r++) {
      for (let c = startCol; c <= endCol; c++) {
        const t = snap.level.tiles[r * snap.level.cols + c] as TileType;
        if (t === TileType.EMPTY || t === TileType.HIDDEN) continue;
        const lift = bumpMap.get(`${c},${r}`) ?? 0;
        drawTileSprite(ctx, t, snap.theme, c * TILE - camX, r * TILE + lift, snap.tick);
      }
    }

    // 6. 旗杆绿色小旗（非城堡砍斧关）
    if (snap.level.goalType !== 'axe') {
      const flagScreenX = snap.level.flagCol * TILE - camX - 8;
      if (flagScreenX > -24 && flagScreenX < SCREEN_W + 24) {
        this.drawFlag(ctx, flagScreenX, Math.round(snap.flagY));
      }
    }

    // 6.5 1-4 旋转火焰棒
    for (const fb of snap.firebars) {
      const px = Math.round(fb.pivotX - camX);
      if (px < -48 || px > SCREEN_W + 48) continue;
      const cosA = Math.cos(fb.angle);
      const sinA = Math.sin(fb.angle);
      for (let k = 0; k < fb.balls; k++) {
        const bx = Math.round(fb.pivotX + cosA * k * fb.spacing - camX - 4);
        const by = Math.round(fb.pivotY + sinA * k * fb.spacing - 4);
        drawSprite(ctx, 'firebar_ball', FIREBALL_GRID, FIREBALL_PALETTE, bx, by);
      }
    }

    // 7. 移动升降平台
    for (const plat of snap.movingPlatforms) {
      const px = Math.round(plat.x - camX);
      const py = Math.round(plat.y);
      if (px + plat.w < 0 || px > SCREEN_W) continue;
      ctx.fillStyle = '#e40010';
      ctx.fillRect(px, py, plat.w, plat.h);
      ctx.fillStyle = '#ffa000';
      ctx.fillRect(px + 1, py + 1, plat.w - 2, 2);
      ctx.fillStyle = '#000000';
      ctx.fillRect(px, py + plat.h - 1, plat.w, 1);
    }

    // 8. 非生成期道具
    for (const item of snap.items) {
      if (!item.spawning) {
        this.drawItem(ctx, item, camX, snap.tick);
      }
    }

    // 9. 地面敌人（板栗仔与绿乌龟）
    for (const enemy of snap.enemies) {
      if (enemy.kind === 'piranha') continue;
      const sx = Math.round(enemy.x - camX);
      if (sx < -24 || sx > SCREEN_W + 24) continue;
      this.drawEnemy(ctx, enemy, sx, snap.theme);
    }

    // 10. 火焰弹与敌方投射物（飞锤 / 库巴火焰）
    for (const fb of snap.fireballs) {
      const sx = Math.round(fb.x - camX);
      const sy = Math.round(fb.y);
      drawSprite(ctx, 'fireball', FIREBALL_GRID, FIREBALL_PALETTE, sx, sy, Math.floor(fb.animTimer * 12) % 2 === 1);
    }

    for (const ep of snap.enemyProjectiles) {
      const sx = Math.round(ep.x - camX);
      const sy = Math.round(ep.y);
      if (sx < -24 || sx > SCREEN_W + 24) continue;
      if (ep.kind === 'hammer') {
        const spinFlip = Math.floor(ep.animTimer * 10) % 2 === 1;
        drawSprite(ctx, 'proj:hammer', HAMMER_GRID, HAMMER_PALETTE, sx, sy, spinFlip);
      } else {
        drawSprite(ctx, 'proj:bowser_fire', BOWSER_FIRE_GRID, FIREBALL_PALETTE, sx, sy, ep.vx > 0);
      }
    }

    // 11. 马里奥主角（无敌期闪烁 + 变身闪动）
    if (snap.marioVisible) {
      const invBlink = snap.player.invincibleTimer > 0 && Math.floor(snap.tick / 3) % 2 === 1;
      if (!invBlink) {
        this.drawMario(ctx, snap, camX);
      }
    }

    // 12. 碎砖粒子与漂浮得分
    for (const pt of snap.particles) {
      ctx.fillStyle = pt.color;
      ctx.fillRect(Math.round(pt.x - camX - pt.size / 2), Math.round(pt.y - pt.size / 2), pt.size, pt.size);
    }

    ctx.font = 'bold 8px ui-monospace, Menlo, Consolas, monospace';
    ctx.textAlign = 'center';
    for (const fs of snap.floatingScores) {
      const sx = Math.round(fs.x - camX);
      const sy = Math.round(fs.y);
      ctx.fillStyle = '#000000';
      ctx.fillText(fs.text, sx + 1, sy + 1);
      ctx.fillStyle = '#fcfcfc';
      ctx.fillText(fs.text, sx, sy);
    }

    // 13. 经典 4 栏 NES 顶部 HUD
    this.drawHud(ctx, snap);

    // 13.5 1-4 奇诺比奥经典过关台词
    if (snap.castleClearMessage && snap.phase === 'LEVEL_CLEAR') {
      const lines = snap.castleClearMessage.split('\n');
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 8px ui-monospace, Menlo, Consolas, monospace';
      lines.forEach((line, i) => {
        const ty = 64 + i * 16;
        ctx.fillStyle = '#000000';
        ctx.fillText(line, SCREEN_W / 2 + 1, ty + 1);
        ctx.fillStyle = '#fcfcfc';
        ctx.fillText(line, SCREEN_W / 2, ty);
      });
      ctx.restore();
    }

    // 13.6 AI 预测轨迹与左下角决策状态条
    if (aiOverlay?.active && aiOverlay.showOverlay && snap.phase === 'PLAYING') {
      this.drawAiOverlay(ctx, camX, aiOverlay);
    }

    // 14. 标题 / 暂停 / 通关覆层
    if (snap.phase === 'TITLE') {
      this.drawTitleOverlay(ctx);
    } else if (snap.phase === 'PAUSED') {
      this.drawCenterBanner(ctx, 'PAUSED', '按 P 或点击暂停继续');
    } else if (snap.phase === 'VICTORY') {
      this.drawVictoryOverlay(ctx, snap);
    }
  }

  private drawMario(ctx: CanvasRenderingContext2D, snap: GameSnapshot, camX: number): void {
    const p = snap.player;
    const drawX = Math.round(p.x - camX - 2);
    const flip = p.facing === -1;

    // 变身过渡期交替闪现大小形态
    let renderPower = p.power;
    if (p.transformTimer > 0 && Math.floor(snap.tick / 3) % 2 === 0) {
      renderPower = p.power === 'small' ? 'big' : 'small';
    }
    const palette = MARIO_PALETTES[p.power];

    if (snap.phase === 'DYING') {
      drawSprite(ctx, 'mario:die', SMALL_MARIO_FRAMES.die, MARIO_PALETTES.small, drawX, Math.round(p.y));
      return;
    }

    if (renderPower === 'small') {
      let frame = SMALL_MARIO_FRAMES.stand;
      let frameName = 'stand';
      if (snap.phase === 'FLAGPOLE') {
        frame = SMALL_MARIO_FRAMES.walk2;
        frameName = 'climb';
      } else if (!p.onGround) {
        frame = SMALL_MARIO_FRAMES.jump;
        frameName = 'jump';
      } else if (p.skidding) {
        frame = SMALL_MARIO_FRAMES.skid;
        frameName = 'skid';
      } else if (Math.abs(p.vx) > 6) {
        const idx = Math.floor(p.animTimer * 6) % 3;
        frame = idx === 0 ? SMALL_MARIO_FRAMES.walk1 : idx === 1 ? SMALL_MARIO_FRAMES.walk2 : SMALL_MARIO_FRAMES.stand;
        frameName = `w${idx}`;
      }
      drawSprite(
        ctx,
        `mario:s:${p.power}:${frameName}`,
        frame,
        palette,
        drawX,
        Math.round(p.y + p.h - 16),
        flip
      );
      return;
    }

    let frame = BIG_MARIO_FRAMES.stand;
    let frameName = 'stand';
    if (p.crouching) {
      frame = BIG_MARIO_FRAMES.crouch;
      frameName = 'crouch';
    } else if (snap.phase === 'FLAGPOLE') {
      frame = BIG_MARIO_FRAMES.walk2;
      frameName = 'climb';
    } else if (!p.onGround) {
      frame = BIG_MARIO_FRAMES.jump;
      frameName = 'jump';
    } else if (Math.abs(p.vx) > 6) {
      const idx = Math.floor(p.animTimer * 6) % 3;
      frame = idx === 0 ? BIG_MARIO_FRAMES.walk1 : idx === 1 ? BIG_MARIO_FRAMES.walk2 : BIG_MARIO_FRAMES.stand;
      frameName = `w${idx}`;
    }

    // BIG_MARIO_FRAMES 为 30px 有效高度，脚底与 p.y + p.h 对齐
    const drawY = Math.round(p.y + p.h - 26);
    drawSprite(
      ctx,
      `mario:b:${p.power}:${frameName}`,
      frame,
      palette,
      drawX,
      drawY,
      flip
    );
  }

  private drawEnemy(
    ctx: CanvasRenderingContext2D,
    enemy: GameSnapshot['enemies'][number],
    sx: number,
    theme: GameSnapshot['theme']
  ): void {
    const sy = Math.round(enemy.y);
    if (enemy.kind === 'goomba') {
      const pal = theme === 'underground' ? GOOMBA_UG_PALETTE : GOOMBA_PALETTE;
      if (enemy.squishTimer > 0) {
        drawSprite(ctx, `goomba:${theme}:sq`, GOOMBA_FRAMES.squished, pal, sx - 1, sy);
      } else {
        const f = Math.floor(enemy.animTimer * 6) % 2;
        drawSprite(
          ctx,
          `goomba:${theme}:w${f}`,
          f === 0 ? GOOMBA_FRAMES.walk1 : GOOMBA_FRAMES.walk2,
          pal,
          sx - 1,
          sy
        );
      }
      return;
    }

    if (enemy.kind === 'koopa') {
      if (enemy.shellState !== undefined) {
        drawSprite(ctx, 'koopa:shell', KOOPA_FRAMES.shell, KOOPA_PALETTE, sx - 1, sy + 2);
      } else {
        const f = Math.floor(enemy.animTimer * 5) % 2;
        drawSprite(
          ctx,
          `koopa:w${f}`,
          f === 0 ? KOOPA_FRAMES.walk1 : KOOPA_FRAMES.walk2,
          KOOPA_PALETTE,
          sx - 1,
          sy + 6,
          enemy.facing === 1
        );
      }
      return;
    }

    if (enemy.kind === 'hammer_bro') {
      const f = Math.floor(enemy.animTimer * 6) % 2;
      drawSprite(
        ctx,
        `hammer_bro:w${f}`,
        f === 0 ? HAMMER_BRO_FRAMES.walk1 : HAMMER_BRO_FRAMES.walk2,
        HAMMER_BRO_PALETTE,
        sx,
        sy + 2,
        enemy.facing === 1
      );
      return;
    }

    if (enemy.kind === 'bowser') {
      const f = Math.floor(enemy.animTimer * 4) % 2;
      drawSprite(
        ctx,
        `bowser:w${f}`,
        f === 0 ? BOWSER_FRAMES.walk1 : BOWSER_FRAMES.walk2,
        BOWSER_PALETTE,
        sx,
        sy + 3,
        enemy.facing === 1
      );
    }
  }

  private drawItem(
    ctx: CanvasRenderingContext2D,
    item: GameSnapshot['items'][number],
    camX: number,
    tick: number
  ): void {
    const sx = Math.round(item.x - camX);
    const sy = Math.round(item.y);
    if (item.kind === 'mushroom') {
      drawSprite(ctx, 'item:mush_red', MUSHROOM_GRID, MUSHROOM_RED_PALETTE, sx, sy);
    } else if (item.kind === 'oneup') {
      drawSprite(ctx, 'item:mush_green', MUSHROOM_GRID, MUSHROOM_GREEN_PALETTE, sx, sy);
    } else if (item.kind === 'flower') {
      const pal = Math.floor(tick / 4) % 2 === 0 ? FLOWER_PALETTE_A : FLOWER_PALETTE_B;
      drawSprite(ctx, `item:flower:${Math.floor(tick / 4) % 2}`, FLOWER_GRID, pal, sx, sy);
    } else if (item.kind === 'popup_coin') {
      const f = Math.floor(tick / 4) % 2;
      drawSprite(ctx, `item:coin:${f}`, COIN_FRAMES[f], COIN_PALETTE, sx, sy);
    }
  }

  private drawScenery(ctx: CanvasRenderingContext2D, prop: SceneryProp, sx: number): void {
    if (prop.kind === 'cloud') {
      const segs = prop.size;
      const w = 16 + segs * 12;
      const y = Math.round(prop.y);
      ctx.fillStyle = '#fcfcfc';
      ctx.fillRect(sx + 6, y, w - 12, 12);
      ctx.fillRect(sx + 2, y + 4, w - 4, 10);
      ctx.fillStyle = '#000000';
      ctx.fillRect(sx + 2, y + 14, w - 4, 1);
      // 经典云朵小眼睛
      ctx.fillStyle = '#000000';
      ctx.fillRect(sx + 10, y + 6, 1, 3);
      ctx.fillRect(sx + 14, y + 6, 1, 3);
    } else if (prop.kind === 'hill') {
      const h = prop.size === 2 ? 32 : 18;
      const baseW = prop.size === 2 ? 76 : 46;
      const baseY = Math.round(prop.y);
      ctx.fillStyle = '#00a800';
      ctx.beginPath();
      ctx.moveTo(sx, baseY);
      ctx.lineTo(sx + baseW / 2 - 4, baseY - h);
      ctx.lineTo(sx + baseW / 2 + 4, baseY - h);
      ctx.lineTo(sx + baseW, baseY);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#005800';
      ctx.fillRect(sx + baseW / 2 - 6, baseY - h + 8, 3, 5);
      ctx.fillRect(sx + baseW / 2 + 4, baseY - h + 13, 3, 5);
    } else if (prop.kind === 'bush') {
      const w = 16 + prop.size * 14;
      const baseY = Math.round(prop.y);
      ctx.fillStyle = '#80d010';
      ctx.fillRect(sx + 4, baseY - 12, w - 8, 12);
      ctx.fillRect(sx, baseY - 8, w, 8);
      ctx.fillStyle = '#00a800';
      ctx.fillRect(sx + 6, baseY - 10, 4, 3);
      ctx.fillRect(sx + w - 12, baseY - 7, 4, 3);
    }
  }

  private drawFlag(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    ctx.fillStyle = '#00a800';
    ctx.beginPath();
    ctx.moveTo(x + 15, y);
    ctx.lineTo(x, y + 6);
    ctx.lineTo(x + 15, y + 12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fcfcfc';
    ctx.fillRect(x + 9, y + 4, 3, 3);
  }

  private drawCastle(ctx: CanvasRenderingContext2D, snap: GameSnapshot, camX: number): void {
    const cx = snap.level.castleCol * TILE - camX;
    if (cx > SCREEN_W + 20 || cx + 80 < -20) return;
    const baseY = 13 * TILE;

    // 升起的城堡星旗
    if (snap.castleFlagOffset > 0) {
      const fy = baseY - 80 - Math.round(snap.castleFlagOffset);
      ctx.fillStyle = '#000000';
      ctx.fillRect(cx + 39, fy, 2, 20);
      ctx.fillStyle = '#e40010';
      ctx.fillRect(cx + 41, fy + 1, 12, 9);
      ctx.fillStyle = '#fcfcfc';
      ctx.fillRect(cx + 45, fy + 4, 4, 3);
    }

    // 底层城墙 (5 格宽 = 80px，3 格高 = 48px)
    ctx.fillStyle = '#c84c0c';
    ctx.fillRect(cx, baseY - 48, 80, 48);
    // 顶部塔楼 (3 格宽 = 48px，再高 32px)
    ctx.fillRect(cx + 16, baseY - 80, 48, 32);

    // 砖缝细节
    ctx.fillStyle = '#000000';
    for (let y = baseY - 48; y < baseY; y += 8) {
      ctx.fillRect(cx, y, 80, 1);
    }
    for (let y = baseY - 80; y < baseY - 48; y += 8) {
      ctx.fillRect(cx + 16, y, 48, 1);
    }

    // 城垛锯齿
    for (let i = 0; i < 5; i++) {
      if (i % 2 === 1) {
        ctx.fillStyle = snap.theme === 'underground' ? '#000000' : '#5c94fc';
        ctx.fillRect(cx + i * 16, baseY - 48, 16, 6);
      }
    }
    ctx.fillStyle = snap.theme === 'underground' ? '#000000' : '#5c94fc';
    ctx.fillRect(cx + 24, baseY - 80, 8, 6);
    ctx.fillRect(cx + 48, baseY - 80, 8, 6);

    // 拱门与窗户
    ctx.fillStyle = '#000000';
    ctx.fillRect(cx + 32, baseY - 26, 16, 26);
    ctx.fillRect(cx + 34, baseY - 30, 12, 4);
    ctx.fillRect(cx + 24, baseY - 68, 8, 12);
    ctx.fillRect(cx + 48, baseY - 68, 8, 12);
  }

  private drawHud(ctx: CanvasRenderingContext2D, snap: GameSnapshot): void {
    ctx.font = 'bold 8px ui-monospace, Menlo, Consolas, monospace';
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';

    const drawText = (txt: string, x: number, y: number) => {
      ctx.fillStyle = '#000000';
      ctx.fillText(txt, x + 1, y + 1);
      ctx.fillStyle = '#fcfcfc';
      ctx.fillText(txt, x, y);
    };

    drawText('MARIO', 20, 10);
    drawText(String(snap.score).padStart(6, '0'), 20, 19);

    // 金币图标与数量
    ctx.fillStyle = '#ffd700';
    ctx.fillRect(88, 19, 5, 7);
    ctx.fillStyle = '#c84c0c';
    ctx.fillRect(90, 20, 1, 5);
    drawText(`x${String(snap.coins).padStart(2, '0')}`, 96, 19);

    drawText('WORLD', 148, 10);
    drawText(` ${snap.worldLabel}`, 148, 19);

    drawText('TIME', 208, 10);
    drawText(String(Math.max(0, snap.time)).padStart(3, ' '), 212, 19);
  }

  private drawTitleOverlay(ctx: CanvasRenderingContext2D): void {
    // 经典红底白框标题牌
    const bx = 36;
    const by = 46;
    const bw = 184;
    const bh = 68;

    ctx.fillStyle = '#000000';
    ctx.fillRect(bx + 3, by + 3, bw, bh);
    ctx.fillStyle = '#c84c0c';
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = '#fcbcb0';
    ctx.lineWidth = 2;
    ctx.strokeRect(bx + 1, by + 1, bw - 2, bh - 2);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 16px ui-monospace, Menlo, Consolas, monospace';
    ctx.fillStyle = '#000000';
    ctx.fillText('SUPER MARIO', SCREEN_W / 2 + 2, by + 24 + 2);
    ctx.fillStyle = '#fcbcb0';
    ctx.fillText('SUPER MARIO', SCREEN_W / 2, by + 24);

    ctx.font = 'bold 11px ui-monospace, Menlo, Consolas, monospace';
    ctx.fillStyle = '#000000';
    ctx.fillText('BROS. 5-STAGE QUEST', SCREEN_W / 2 + 1, by + 48 + 1);
    ctx.fillStyle = '#fcfcfc';
    ctx.fillText('BROS. 5-STAGE QUEST', SCREEN_W / 2, by + 48);

    // 闪烁开始提示
    ctx.font = 'bold 9px ui-monospace, Menlo, Consolas, monospace';
    ctx.fillStyle = '#000000';
    ctx.fillText('PRESS ENTER OR CLICK START', SCREEN_W / 2 + 1, 140 + 1);
    ctx.fillStyle = '#fcfcfc';
    ctx.fillText('PRESS ENTER OR CLICK START', SCREEN_W / 2, 140);

    ctx.font = 'bold 8px sans-serif';
    ctx.fillStyle = '#ffd700';
    ctx.fillText('按 Enter / 空格 或点击下方 START 开始', SCREEN_W / 2, 156);
  }

  private renderStageIntro(ctx: CanvasRenderingContext2D, snap: GameSnapshot): void {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);
    this.drawHud(ctx, snap);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 11px ui-monospace, Menlo, Consolas, monospace';
    ctx.fillStyle = '#fcfcfc';
    ctx.fillText(`WORLD ${snap.worldLabel}`, SCREEN_W / 2, 92);

    drawSprite(
      ctx,
      `intro:mario:${snap.player.power}`,
      SMALL_MARIO_FRAMES.stand,
      MARIO_PALETTES[snap.player.power],
      SCREEN_W / 2 - 28,
      112
    );

    ctx.textAlign = 'left';
    ctx.fillStyle = '#fcfcfc';
    ctx.fillText(`x  ${snap.lives}`, SCREEN_W / 2 - 2, 121);
  }

  private renderGameOver(ctx: CanvasRenderingContext2D, snap: GameSnapshot): void {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);
    this.drawHud(ctx, snap);
    this.drawCenterBanner(ctx, 'GAME OVER', '按 Enter / 点击 START 重新挑战');
  }

  private drawVictoryOverlay(ctx: CanvasRenderingContext2D, snap: GameSnapshot): void {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
    ctx.fillRect(28, 72, SCREEN_W - 56, 92);
    ctx.strokeStyle = '#ffd700';
    ctx.lineWidth = 2;
    ctx.strokeRect(28, 72, SCREEN_W - 56, 92);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 12px ui-monospace, Menlo, Consolas, monospace';
    ctx.fillStyle = '#ffd700';
    ctx.fillText('THANK YOU MARIO!', SCREEN_W / 2, 96);

    ctx.font = 'bold 9px sans-serif';
    ctx.fillStyle = '#fcfcfc';
    ctx.fillText(`恭喜打通 5 大经典关！总分 ${snap.score}`, SCREEN_W / 2, 120);
    ctx.fillStyle = '#a4e4fc';
    ctx.fillText('按 Enter / 点击 START 再玩一轮', SCREEN_W / 2, 144);
  }

  private drawCenterBanner(ctx: CanvasRenderingContext2D, title: string, sub: string): void {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.78)';
    ctx.fillRect(36, 92, SCREEN_W - 72, 54);
    ctx.strokeStyle = '#fcfcfc';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(36, 92, SCREEN_W - 72, 54);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 12px ui-monospace, Menlo, Consolas, monospace';
    ctx.fillStyle = '#fcfcfc';
    ctx.fillText(title, SCREEN_W / 2, 112);

    ctx.font = 'bold 8px sans-serif';
    ctx.fillStyle = '#ffd700';
    ctx.fillText(sub, SCREEN_W / 2, 132);
  }

  /**
   * 绘制 AI 跳跃预测轨迹、目标准星与左下角决策状态条
   */
  private drawAiOverlay(
    ctx: CanvasRenderingContext2D,
    camX: number,
    aiOverlay: MarioAiOverlayState
  ): void {
    ctx.save();
    const debug = aiOverlay.debug;

    if (debug?.arc && debug.arc.length > 0) {
      ctx.fillStyle = 'rgba(34, 211, 238, 0.9)';
      for (const pt of debug.arc) {
        const px = Math.round(pt.x - camX);
        const py = Math.round(pt.y);
        if (px < -2 || px >= SCREEN_W || py < -2 || py >= SCREEN_H) continue;
        ctx.fillRect(px, py, 2, 2);
      }
    }

    if (debug?.targetX !== undefined && debug?.targetY !== undefined) {
      const tx = Math.round(debug.targetX - camX);
      const ty = Math.round(debug.targetY);
      if (tx >= -16 && tx <= SCREEN_W + 16 && ty >= -16 && ty <= SCREEN_H + 16) {
        ctx.fillStyle = '#facc15';
        ctx.fillRect(tx - 4, ty, 9, 1);
        ctx.fillRect(tx, ty - 4, 1, 9);
      }
    }

    const statusText = `AI[${aiOverlay.botName}]: ${debug?.label ?? '托管中'}`;
    ctx.font = 'bold 8px ui-monospace, Menlo, Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const textW = Math.ceil(ctx.measureText(statusText).width);
    const boxW = Math.min(SCREEN_W - 6, textW + 8);
    const boxX = 3;
    const boxY = SCREEN_H - 14;

    ctx.fillStyle = 'rgba(0, 0, 0, 0.78)';
    ctx.fillRect(boxX, boxY, boxW, 12);
    ctx.strokeStyle = '#22c55e';
    ctx.lineWidth = 1;
    ctx.strokeRect(boxX + 0.5, boxY + 0.5, boxW - 1, 11);

    ctx.fillStyle = '#4ade80';
    ctx.fillText(statusText, boxX + 4, boxY + 2, boxW - 8);
    ctx.restore();
  }
}
