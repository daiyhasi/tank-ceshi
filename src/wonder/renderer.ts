import {
  drawEffectsAndParticles,
  drawPiranhaPlant,
  drawWonderEnemy,
  drawWonderFireBars,
  drawWonderMario,
} from './art/actors';
import { drawBackdrop } from './art/backdrop';
import {
  WonderAiOverlayState,
  drawWonderAiOverlay,
  drawWonderHud,
  renderWonderGameOver,
  renderWonderStageIntro,
  renderWonderTitleOverlay,
  renderWonderVictoryOverlay,
} from './art/hud';
import { MarioAnimator } from './art/marioAnimator';
import {
  drawCastleAndFlag,
  drawCheckpointFlag,
  drawCoinsAndWonderItems,
  drawMovingPipe,
  drawTalkingFlowers,
  drawWonderItem,
  drawWorldTiles,
} from './art/world';
import { VIEW_H, VIEW_W } from './constants';
import { WonderSnapshot } from './types';

export type { WonderAiOverlayState };

/**
 * Switch《超级马力欧兄弟 惊奇》HD 2D 高清绘本渲染总控
 * 逻辑坐标系：960 × 540（支持 Retina HiDPI 缩放）
 */
export class WonderRenderer {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly marioAnimator = new MarioAnimator();
  private dpr = 1;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const context = canvas.getContext('2d');
    if (!context) throw new Error('无法初始化 Switch 惊奇版 2D 渲染上下文');
    this.ctx = context;
    this.updateResolution();
  }

  updateResolution(): void {
    const dpr = typeof window !== 'undefined' ? Math.min(2, window.devicePixelRatio || 1) : 1;
    this.dpr = dpr;
    const targetW = Math.round(VIEW_W * dpr);
    const targetH = Math.round(VIEW_H * dpr);
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }
  }

  render(snap: WonderSnapshot, aiOverlay?: WonderAiOverlayState): void {
    this.updateResolution();
    const ctx = this.ctx;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    const marioPose = this.marioAnimator.update(snap);

    if (snap.phase === 'STAGE_INTRO') {
      renderWonderStageIntro(ctx, snap);
      ctx.restore();
      return;
    }

    if (snap.phase === 'GAME_OVER') {
      renderWonderGameOver(ctx, snap);
      ctx.restore();
      return;
    }

    const camX = snap.cameraX;

    // 1. 多层绘本视差背景与惊奇极光派对特效
    drawBackdrop(ctx, snap, camX);

    // 2. 城堡与旗杆、闲聊花、管道食人花、正在冒出的道具
    drawCastleAndFlag(ctx, snap, camX);
    drawTalkingFlowers(ctx, snap.talkingFlowers, camX, snap.wonderActive, snap.tick);

    for (const enemy of snap.enemies) {
      if (enemy.kind === 'piranha' && enemy.alive) {
        drawPiranhaPlant(ctx, enemy, camX);
      }
    }

    for (const item of snap.items) {
      if (item.spawning) drawWonderItem(ctx, item, camX, snap.tick);
    }

    // 3. Autotile 地形瓦片（压在食人花与冒出道具前方）
    drawWorldTiles(ctx, snap, camX);

    // 4. 惊奇活水管、世界金币/紫花币/惊奇花/种子、已冒出道具
    for (const mp of snap.movingPipes) {
      drawMovingPipe(ctx, mp, camX, snap.wonderActive, snap.tick);
    }
    drawCheckpointFlag(ctx, snap, camX);
    drawCoinsAndWonderItems(ctx, snap, camX);

    for (const item of snap.items) {
      if (!item.spawning) drawWonderItem(ctx, item, camX, snap.tick);
    }

    // 5. 地面及空中怪物、旋转火焰杆、马力欧本体、火球与粒子浮字
    for (const enemy of snap.enemies) {
      if (!enemy.alive || enemy.kind === 'piranha') continue;
      drawWonderEnemy(ctx, enemy, camX, snap.tick);
    }

    drawWonderFireBars(ctx, snap, camX);

    if (snap.marioVisible) {
      drawWonderMario(ctx, snap, camX, marioPose);
    }

    drawEffectsAndParticles(ctx, snap, camX);

    // 6. AI 视线调试与通透矢量 HUD、覆盖标题/通关画面
    if (aiOverlay?.enabled && aiOverlay.showDebug) {
      drawWonderAiOverlay(ctx, aiOverlay, camX);
    }

    drawWonderHud(ctx, snap);

    if (snap.phase === 'TITLE') {
      renderWonderTitleOverlay(ctx, snap);
    } else if (snap.phase === 'VICTORY') {
      renderWonderVictoryOverlay(ctx, snap);
    }

    ctx.restore();
  }
}
