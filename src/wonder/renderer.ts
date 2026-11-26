import { TILE, VIEW_H, VIEW_W } from './constants';
import {
  PurpleCoin,
  TalkingFlower,
  WonderBadge,
  WonderEnemy,
  WonderItem,
  WonderMovingPipe,
  WonderSnapshot,
  WonderTheme,
  WonderTileType,
} from './types';

export interface WonderAiOverlayState {
  enabled: boolean;
  showDebug: boolean;
  botName: string;
  label: string;
  targetX?: number;
  targetY?: number;
  arc?: Array<{ x: number; y: number }>;
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

/**
 * Switch《超级马力欧兄弟 惊奇》HD 2D 高清矢量卡通渲染器
 * 逻辑坐标系：960 × 540（支持 Retina HiDPI 缩放）
 */
export class WonderRenderer {
  private readonly ctx: CanvasRenderingContext2D;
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

    if (snap.phase === 'STAGE_INTRO') {
      this.renderStageIntro(ctx, snap);
      ctx.restore();
      return;
    }

    if (snap.phase === 'GAME_OVER') {
      this.renderGameOver(ctx, snap);
      ctx.restore();
      return;
    }

    const camX = snap.cameraX;
    this.drawSkyAndParallax(ctx, snap, camX);

    // 惊奇触发彩虹扩散冲击波
    if (snap.wonderShockwave > 0) {
      const r = snap.wonderShockwave * VIEW_W * 0.9;
      ctx.save();
      ctx.strokeStyle = `rgba(232, 121, 249, ${Math.max(0, 1 - snap.wonderShockwave)})`;
      ctx.lineWidth = 18;
      ctx.beginPath();
      ctx.arc(VIEW_W * 0.5, VIEW_H * 0.5, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = `rgba(56, 189, 248, ${Math.max(0, 0.85 - snap.wonderShockwave)})`;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(VIEW_W * 0.5, VIEW_H * 0.5, Math.max(4, r - 24), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    this.drawCastle(ctx, snap, camX);
    this.drawTalkingFlowers(ctx, snap.talkingFlowers, camX, snap.wonderActive, snap.tick);

    // 食人花先于水管绘制以形成缩进管口的遮挡效果
    for (const enemy of snap.enemies) {
      if (enemy.kind === 'piranha' && enemy.alive) {
        this.drawPiranha(ctx, enemy, camX);
      }
    }

    // 正在冒出的道具
    for (const item of snap.items) {
      if (item.spawning) this.drawItem(ctx, item, camX, snap.tick);
    }

    // 地形瓦片渲染
    this.drawTiles(ctx, snap, camX);

    // 旗杆三角彩旗
    this.drawFlag(ctx, snap.level.flagCol * TILE - camX - 18, snap.flagY);

    // 惊奇活水管平台
    for (const mp of snap.movingPipes) {
      this.drawMovingPipe(ctx, mp, camX, snap.wonderActive, snap.tick);
    }

    // 世界金币、10紫花币、惊奇花、惊奇种子
    this.drawCoinsAndWonderItems(ctx, snap, camX);

    // 已冒出的道具
    for (const item of snap.items) {
      if (!item.spawning) this.drawItem(ctx, item, camX, snap.tick);
    }

    // 敌人（非食人花）
    for (const enemy of snap.enemies) {
      if (!enemy.alive || enemy.kind === 'piranha') continue;
      this.drawEnemy(ctx, enemy, camX, snap.tick);
    }

    // 火球
    for (const fb of snap.fireballs) {
      const sx = fb.x - camX;
      ctx.save();
      const grad = ctx.createRadialGradient(sx + 7, fb.y + 7, 1, sx + 7, fb.y + 7, 10);
      grad.addColorStop(0, '#fef08a');
      grad.addColorStop(0.55, '#f97316');
      grad.addColorStop(1, 'rgba(239,68,68,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(sx + 7, fb.y + 7, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 马里奥本体
    if (snap.marioVisible) {
      this.drawMario(ctx, snap, camX);
    }

    // 粒子与漂浮加分
    this.drawParticlesAndFloats(ctx, snap, camX);

    // AI 视线轨迹
    if (aiOverlay?.enabled && aiOverlay.showDebug) {
      this.drawAiOverlay(ctx, aiOverlay, camX);
    }

    // 顶层 HUD
    this.drawHud(ctx, snap);

    if (snap.phase === 'TITLE') {
      this.renderTitleOverlay(ctx, snap);
    } else if (snap.phase === 'VICTORY') {
      this.renderVictoryOverlay(ctx, snap);
    }

    ctx.restore();
  }

  private drawSkyAndParallax(ctx: CanvasRenderingContext2D, snap: WonderSnapshot, camX: number): void {
    const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    if (snap.theme === 'meadow') {
      grad.addColorStop(0, '#0284c7');
      grad.addColorStop(0.55, '#38bdf8');
      grad.addColorStop(1, '#bae6fd');
    } else if (snap.theme === 'sunset') {
      grad.addColorStop(0, '#3b0764');
      grad.addColorStop(0.45, '#be185d');
      grad.addColorStop(0.85, '#fb923c');
      grad.addColorStop(1, '#fde047');
    } else {
      grad.addColorStop(0, '#0369a1');
      grad.addColorStop(0.6, '#38bdf8');
      grad.addColorStop(1, '#e0f2fe');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    // 惊奇激活时叠入极光星夜渐变与闪烁星辰
    if (snap.wonderTransition > 0.01) {
      ctx.save();
      ctx.globalAlpha = snap.wonderTransition * 0.88;
      const wGrad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
      wGrad.addColorStop(0, '#0f0728');
      wGrad.addColorStop(0.45, '#3b0764');
      wGrad.addColorStop(1, '#9d174d');
      ctx.fillStyle = wGrad;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);

      // 闪烁星辰与音符光斑
      for (let i = 0; i < 36; i++) {
        const sx = ((i * 173 - camX * 0.12) % (VIEW_W + 40) + VIEW_W + 40) % (VIEW_W + 40) - 20;
        const sy = 28 + ((i * 89) % 310);
        const tw = 0.5 + 0.5 * Math.sin(snap.tick * 0.08 + i);
        ctx.fillStyle = i % 3 === 0 ? '#fde047' : i % 3 === 1 ? '#67e8f9' : '#f472b6';
        ctx.globalAlpha = snap.wonderTransition * (0.35 + tw * 0.65);
        ctx.beginPath();
        ctx.arc(sx, sy, i % 4 === 0 ? 3.2 : 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 落日太阳或星夜弯月
    if (snap.theme === 'sunset' && snap.wonderTransition < 0.7) {
      ctx.save();
      ctx.globalAlpha = 1 - snap.wonderTransition;
      const sunGrad = ctx.createRadialGradient(740, 155, 10, 740, 155, 86);
      sunGrad.addColorStop(0, '#fef9c3');
      sunGrad.addColorStop(0.45, '#fde047');
      sunGrad.addColorStop(1, 'rgba(251, 146, 60, 0)');
      ctx.fillStyle = sunGrad;
      ctx.beginPath();
      ctx.arc(740, 155, 86, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 远景卡通云朵 (视差 0.25x)
    const cloudPeriod = 340;
    const firstCloud = Math.floor((camX * 0.25) / cloudPeriod) - 1;
    for (let i = firstCloud; i < firstCloud + 5; i++) {
      const cx = i * cloudPeriod - camX * 0.25 + 60;
      const cy = 72 + ((i * 47) % 3) * 34;
      this.drawCartoonCloud(ctx, cx, cy, 1.05 + (i % 2) * 0.25, snap.theme);
    }

    // 远景绵延卡通山丘 (视差 0.45x)
    if (snap.theme !== 'sky') {
      const hillPeriod = 420;
      const firstHill = Math.floor((camX * 0.45) / hillPeriod) - 1;
      for (let i = firstHill; i < firstHill + 5; i++) {
        const hx = i * hillPeriod - camX * 0.45;
        const hh = i % 2 === 0 ? 155 : 115;
        ctx.save();
        ctx.fillStyle =
          snap.wonderTransition > 0.5
            ? 'rgba(88, 28, 135, 0.55)'
            : snap.theme === 'sunset'
              ? 'rgba(136, 19, 55, 0.55)'
              : 'rgba(22, 163, 74, 0.42)';
        ctx.beginPath();
        ctx.moveTo(hx - 40, VIEW_H);
        ctx.quadraticCurveTo(hx + 180, VIEW_H - hh * 2, hx + 400, VIEW_H);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }
  }

  private drawCartoonCloud(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    scale: number,
    theme: WonderTheme
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = theme === 'sunset' ? 'rgba(254, 215, 170, 0.86)' : 'rgba(255, 255, 255, 0.92)';
    ctx.beginPath();
    ctx.arc(0, 12, 20, 0, Math.PI * 2);
    ctx.arc(24, 6, 26, 0, Math.PI * 2);
    ctx.arc(52, 12, 20, 0, Math.PI * 2);
    ctx.arc(26, 18, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.beginPath();
    ctx.arc(22, 1, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawTiles(ctx: CanvasRenderingContext2D, snap: WonderSnapshot, camX: number): void {
    const startCol = Math.max(0, Math.floor(camX / TILE));
    const endCol = Math.min(snap.level.cols - 1, Math.ceil((camX + VIEW_W) / TILE));
    const bumpMap = new Map<string, number>();
    for (const bt of snap.bumpingTiles) {
      bumpMap.set(`${bt.col},${bt.row}`, -Math.sin((bt.timer / bt.duration) * Math.PI) * 9);
    }

    for (let r = 0; r < snap.level.rows; r++) {
      for (let c = startCol; c <= endCol; c++) {
        const t = snap.level.tiles[r * snap.level.cols + c] as WonderTileType;
        if (t === WonderTileType.EMPTY || t === WonderTileType.HIDDEN) continue;
        const sx = c * TILE - camX;
        const sy = r * TILE + (bumpMap.get(`${c},${r}`) ?? 0);
        const topEmpty = r > 0 && snap.level.tiles[(r - 1) * snap.level.cols + c] !== WonderTileType.GROUND;
        this.drawTile(ctx, t, sx, sy, snap.theme, topEmpty, snap.wonderActive, snap.tick, c);
      }
    }
  }

  private drawTile(
    ctx: CanvasRenderingContext2D,
    t: WonderTileType,
    x: number,
    y: number,
    theme: WonderTheme,
    hasGrassTop: boolean,
    wonderActive: boolean,
    tick: number,
    col: number
  ): void {
    if (t === WonderTileType.GROUND) {
      ctx.fillStyle = theme === 'sunset' ? '#7c2d12' : theme === 'sky' ? '#475569' : '#92400e';
      ctx.fillRect(x, y, TILE + 0.5, TILE + 0.5);
      // 泥土卵石肌理
      ctx.fillStyle = 'rgba(0,0,0,0.16)';
      ctx.beginPath();
      ctx.arc(x + 10, y + 20, 4, 0, Math.PI * 2);
      ctx.arc(x + 26, y + 28, 3, 0, Math.PI * 2);
      ctx.fill();

      if (hasGrassTop) {
        ctx.fillStyle = wonderActive
          ? '#a855f7'
          : theme === 'sunset'
            ? '#f59e0b'
            : theme === 'sky'
              ? '#e0f2fe'
              : '#22c55e';
        roundRectPath(ctx, x, y, TILE + 0.5, 11, 4);
        ctx.fill();
        ctx.fillStyle = wonderActive
          ? '#e879f9'
          : theme === 'sunset'
            ? '#fde047'
            : theme === 'sky'
              ? '#ffffff'
              : '#4ade80';
        ctx.fillRect(x + 2, y + 1, TILE - 4, 3);
        if (col % 2 === 0 && theme !== 'sky') {
          ctx.fillStyle = col % 4 === 0 ? '#fde047' : '#f472b6';
          ctx.beginPath();
          ctx.arc(x + 18, y - 2, 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      return;
    }

    if (t === WonderTileType.BRICK) {
      roundRectPath(ctx, x + 1, y + 1, TILE - 2, TILE - 2, 5);
      ctx.fillStyle = '#c2410c';
      ctx.fill();
      ctx.strokeStyle = '#7c2d12';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = 'rgba(254, 215, 170, 0.35)';
      ctx.fillRect(x + 4, y + 4, TILE - 8, 5);
      ctx.strokeStyle = '#7c2d12';
      ctx.beginPath();
      ctx.moveTo(x + 2, y + TILE * 0.5);
      ctx.lineTo(x + TILE - 2, y + TILE * 0.5);
      ctx.moveTo(x + TILE * 0.5, y + 2);
      ctx.lineTo(x + TILE * 0.5, y + TILE * 0.5);
      ctx.moveTo(x + TILE * 0.25, y + TILE * 0.5);
      ctx.lineTo(x + TILE * 0.25, y + TILE - 2);
      ctx.stroke();
      return;
    }

    if (t === WonderTileType.QUESTION) {
      const glow = 0.85 + 0.15 * Math.sin(tick * 0.12);
      roundRectPath(ctx, x + 1, y + 1, TILE - 2, TILE - 2, 7);
      const grad = ctx.createLinearGradient(x, y, x, y + TILE);
      grad.addColorStop(0, '#fde047');
      grad.addColorStop(1, '#ea580c');
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = '#9a3412';
      ctx.lineWidth = 2;
      ctx.stroke();

      // 四角铆钉 + 金色浮雕问号
      ctx.fillStyle = `rgba(255,255,255,${glow})`;
      ctx.font = '900 22px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('?', x + TILE * 0.5, y + TILE * 0.54);
      return;
    }

    if (t === WonderTileType.USED) {
      roundRectPath(ctx, x + 1, y + 1, TILE - 2, TILE - 2, 6);
      ctx.fillStyle = '#78716c';
      ctx.fill();
      ctx.strokeStyle = '#44403c';
      ctx.lineWidth = 2;
      ctx.stroke();
      return;
    }

    if (t === WonderTileType.HARD) {
      roundRectPath(ctx, x + 1, y + 1, TILE - 2, TILE - 2, 5);
      ctx.fillStyle = theme === 'sky' ? '#64748b' : '#a16207';
      ctx.fill();
      ctx.strokeStyle = '#422006';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(x + 5, y + 5, TILE - 10, 6);
      return;
    }

    if (t === WonderTileType.CLOUD_PLATFORM) {
      ctx.save();
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x + 9, y + 12, 10, 0, Math.PI * 2);
      ctx.arc(x + 18, y + 9, 12, 0, Math.PI * 2);
      ctx.arc(x + 28, y + 12, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (
      t === WonderTileType.PIPE_TL ||
      t === WonderTileType.PIPE_TR ||
      t === WonderTileType.PIPE_BL ||
      t === WonderTileType.PIPE_BR
    ) {
      const isLeft = t === WonderTileType.PIPE_TL || t === WonderTileType.PIPE_BL;
      const isTop = t === WonderTileType.PIPE_TL || t === WonderTileType.PIPE_TR;
      const pad = isTop ? 0 : 3;
      const px = isLeft ? x + pad : x;
      const pw = isTop ? TILE : TILE - pad;
      const grad = ctx.createLinearGradient(x, 0, x + TILE, 0);
      grad.addColorStop(0, '#16a34a');
      grad.addColorStop(0.35, '#86efac');
      grad.addColorStop(1, '#15803d');
      ctx.fillStyle = grad;
      ctx.fillRect(px, y, pw + 0.5, TILE + 0.5);
      ctx.strokeStyle = '#14532d';
      ctx.lineWidth = 2;
      ctx.strokeRect(px, y, pw, isTop ? 14 : TILE);
      return;
    }

    if (t === WonderTileType.FLAG_POLE) {
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(x + TILE * 0.5 - 3, y, 6, TILE);
      return;
    }
    if (t === WonderTileType.FLAG_TOP) {
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(x + TILE * 0.5 - 3, y + 14, 6, TILE - 14);
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(x + TILE * 0.5, y + 12, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ca8a04';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  private drawMovingPipe(
    ctx: CanvasRenderingContext2D,
    mp: WonderMovingPipe,
    camX: number,
    wonderActive: boolean,
    tick: number
  ): void {
    const sx = mp.x - camX;
    if (sx + mp.w < -20 || sx > VIEW_W + 20) return;

    ctx.save();
    // 可爱毛毛虫绿活水管主体（随音乐微幅起伏）
    const grad = ctx.createLinearGradient(sx, 0, sx + mp.w, 0);
    grad.addColorStop(0, '#15803d');
    grad.addColorStop(0.3, '#4ade80');
    grad.addColorStop(0.7, '#22c55e');
    grad.addColorStop(1, '#14532d');

    roundRectPath(ctx, sx + 4, mp.y + 16, mp.w - 8, mp.h - 16, 10);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = '#052e16';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // 管口宽领
    roundRectPath(ctx, sx, mp.y, mp.w, 22, 8);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.stroke();

    // 惊奇活水管可爱大眼睛
    const lookDir = mp.vx >= 0 ? 3 : -3;
    for (const ex of [sx + mp.w * 0.5 - 12, sx + mp.w * 0.5 + 12]) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex, mp.y + 38, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#052e16';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = wonderActive && tick % 20 < 10 ? '#9333ea' : '#0f172a';
      ctx.beginPath();
      ctx.arc(ex + lookDir, mp.y + 38, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawFlag(ctx: CanvasRenderingContext2D, sx: number, sy: number): void {
    ctx.save();
    ctx.fillStyle = '#e11d48';
    ctx.beginPath();
    ctx.moveTo(sx + 18, sy);
    ctx.lineTo(sx - 24, sy + 14);
    ctx.lineTo(sx + 18, sy + 28);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(sx + 4, sy + 14, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawCastle(ctx: CanvasRenderingContext2D, snap: WonderSnapshot, camX: number): void {
    const cx = snap.level.castleCol * TILE - camX;
    if (cx > VIEW_W + 40 || cx + 180 < -40) return;
    const baseY = 13 * TILE;

    if (snap.castleFlagOffset > 0) {
      const fy = baseY - 140 - snap.castleFlagOffset;
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(cx + 80, fy, 4, 34);
      ctx.fillStyle = '#e11d48';
      ctx.fillRect(cx + 84, fy + 2, 24, 16);
    }

    roundRectPath(ctx, cx, baseY - 96, 160, 96, 6);
    ctx.fillStyle = '#e11d48';
    ctx.fill();
    roundRectPath(ctx, cx + 32, baseY - 152, 96, 56, 6);
    ctx.fillStyle = '#be123c';
    ctx.fill();

    // 城门
    roundRectPath(ctx, cx + 62, baseY - 56, 36, 56, 18);
    ctx.fillStyle = '#0f172a';
    ctx.fill();
  }

  private drawCoinsAndWonderItems(
    ctx: CanvasRenderingContext2D,
    snap: WonderSnapshot,
    camX: number
  ): void {
    // 1. 世界悬浮金币
    for (const c of snap.worldCoins) {
      if (c.collected) continue;
      const sx = c.x - camX;
      if (sx < -24 || sx > VIEW_W + 24) continue;
      const bob = Math.sin(snap.tick * 0.1 + c.id) * 3;
      ctx.save();
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = '#ca8a04';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(sx + 9, c.y + 10 + bob, 9, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fef9c3';
      ctx.fillRect(sx + 7, c.y + 5 + bob, 3, 10);
      ctx.restore();
    }

    // 2. 10 紫花币
    for (const pc of snap.purpleCoins) {
      this.drawPurpleCoin(ctx, pc, camX, snap.tick);
    }

    // 3. 惊奇花
    const wf = snap.level.wonderFlower;
    if (!wf.collected) {
      const fx = wf.x - camX + 18;
      const fy = wf.y + 18 + Math.sin(snap.tick * 0.1) * 5;
      if (fx > -40 && fx < VIEW_W + 40) {
        ctx.save();
        ctx.translate(fx, fy);
        // 外圈蓝紫光环
        const halo = ctx.createRadialGradient(0, 0, 4, 0, 0, 32);
        halo.addColorStop(0, 'rgba(56, 189, 248, 0.85)');
        halo.addColorStop(0.6, 'rgba(192, 132, 252, 0.45)');
        halo.addColorStop(1, 'rgba(192, 132, 252, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(0, 0, 32, 0, Math.PI * 2);
        ctx.fill();

        // 6 片旋转星花瓣
        ctx.rotate(snap.tick * 0.03);
        for (let i = 0; i < 6; i++) {
          ctx.save();
          ctx.rotate((Math.PI * 2 * i) / 6);
          ctx.fillStyle = i % 2 === 0 ? '#38bdf8' : '#818cf8';
          ctx.beginPath();
          ctx.ellipse(0, -13, 7, 10, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        ctx.rotate(-snap.tick * 0.03);
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(0, 0, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(-3, -1, 2, 0, Math.PI * 2);
        ctx.arc(3, -1, 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // 4. 惊奇种子
    const ws = snap.level.wonderSeed;
    if (!ws.collected) {
      const sx = ws.x - camX + 18;
      const sy = ws.y + 18 + Math.cos(snap.tick * 0.09) * 5;
      if (sx > -40 && sx < VIEW_W + 40) {
        ctx.save();
        ctx.translate(sx, sy);
        const halo = ctx.createRadialGradient(0, 0, 4, 0, 0, 30);
        halo.addColorStop(0, 'rgba(74, 222, 128, 0.75)');
        halo.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(0, 0, 30, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#38bdf8';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(0, -16);
        ctx.quadraticCurveTo(14, -2, 11, 10);
        ctx.quadraticCurveTo(0, 18, -11, 10);
        ctx.quadraticCurveTo(-14, -2, 0, -16);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(0, 3, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  private drawPurpleCoin(
    ctx: CanvasRenderingContext2D,
    pc: PurpleCoin,
    camX: number,
    tick: number
  ): void {
    if (pc.collected) return;
    const sx = pc.x - camX + 16;
    const sy = pc.y + 16 + Math.sin(tick * 0.09 + pc.slotIndex) * 4;
    if (sx < -30 || sx > VIEW_W + 30) return;

    ctx.save();
    ctx.translate(sx, sy);
    ctx.fillStyle = '#a21caf';
    ctx.strokeStyle = '#f5d0fe';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI * 2 * i) / 6;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 8, Math.sin(a) * 8, 9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fef08a';
    ctx.font = '900 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('10', 0, 1);
    ctx.restore();
  }

  private drawTalkingFlowers(
    ctx: CanvasRenderingContext2D,
    flowers: TalkingFlower[],
    camX: number,
    wonderActive: boolean,
    tick: number
  ): void {
    for (const tf of flowers) {
      const sx = tf.x - camX;
      if (sx < -60 || sx > VIEW_W + 60) continue;
      const sway = Math.sin(tick * 0.08 + tf.id) * 2.5;

      ctx.save();
      ctx.strokeStyle = '#15803d';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(sx + 10, tf.y + 32);
      ctx.quadraticCurveTo(sx + 10 + sway, tf.y + 18, sx + 10 + sway, tf.y + 8);
      ctx.stroke();

      // 橙色花瓣 + 笑脸
      for (let i = 0; i < 5; i++) {
        const a = (Math.PI * 2 * i) / 5 - Math.PI / 2;
        ctx.fillStyle = '#fb923c';
        ctx.beginPath();
        ctx.arc(sx + 10 + sway + Math.cos(a) * 8, tf.y + 7 + Math.sin(a) * 8, 5.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(sx + 10 + sway, tf.y + 7, 6.5, 0, Math.PI * 2);
      ctx.fill();

      // 对白气泡
      if (tf.spokenTimer > 0) {
        const line = wonderActive ? tf.wonderLine : tf.normalLine;
        ctx.font = 'bold 12px system-ui, "PingFang SC", sans-serif';
        const tw = ctx.measureText(line).width + 20;
        const bx = Math.max(8, Math.min(VIEW_W - tw - 8, sx - tw * 0.45));
        const by = tf.y - 42;
        roundRectPath(ctx, bx, by, tw, 28, 12);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
        ctx.fill();
        ctx.strokeStyle = wonderActive ? '#a855f7' : '#fb923c';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#0f172a';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(line, bx + tw * 0.5, by + 14.5);
      }
      ctx.restore();
    }
  }

  private drawItem(ctx: CanvasRenderingContext2D, item: WonderItem, camX: number, tick: number): void {
    const sx = item.x - camX;
    if (sx < -40 || sx > VIEW_W + 40) return;

    if (item.kind === 'popup_coin') {
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.ellipse(sx + 10, item.y + 11, 8, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    if (item.kind === 'elephant_fruit') {
      // 象鼻果实：蓝绿球果 + 弯曲粉红小象鼻
      ctx.save();
      ctx.translate(sx + 14, item.y + 15);
      ctx.fillStyle = '#38bdf8';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 2, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f472b6';
      ctx.beginPath();
      ctx.arc(10, -2, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.ellipse(-2, -12, 7, 4, -0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    if (item.kind === 'mushroom' || item.kind === 'oneup') {
      ctx.save();
      ctx.translate(sx + 14, item.y + 15);
      ctx.fillStyle = '#fef3c7';
      roundRectPath(ctx, -8, -1, 16, 13, 6);
      ctx.fill();
      ctx.fillStyle = item.kind === 'oneup' ? '#22c55e' : '#ef4444';
      ctx.beginPath();
      ctx.arc(0, -2, 13, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-6, -6, 3.5, 0, Math.PI * 2);
      ctx.arc(6, -6, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    if (item.kind === 'flower') {
      ctx.save();
      ctx.translate(sx + 14, item.y + 14);
      ctx.fillStyle = '#16a34a';
      ctx.fillRect(-2, 4, 4, 10);
      ctx.fillStyle = tick % 12 < 6 ? '#f97316' : '#ef4444';
      ctx.beginPath();
      ctx.ellipse(0, -4, 12, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.ellipse(0, -4, 7, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawPiranha(ctx: CanvasRenderingContext2D, e: WonderEnemy, camX: number): void {
    const sx = e.x - camX;
    const baseY = e.piranhaBaseY ?? e.y;
    if (sx < -40 || sx > VIEW_W + 40 || e.y >= baseY) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(sx - 6, baseY - 52, e.w + 12, 52);
    ctx.clip();
    ctx.fillStyle = '#16a34a';
    ctx.fillRect(sx + e.w * 0.5 - 5, e.y + 20, 10, 28);
    ctx.fillStyle = '#e11d48';
    ctx.beginPath();
    ctx.arc(sx + e.w * 0.5, e.y + 16, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(sx + e.w * 0.5 - 6, e.y + 10, 3, 0, Math.PI * 2);
    ctx.arc(sx + e.w * 0.5 + 6, e.y + 14, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawEnemy(ctx: CanvasRenderingContext2D, e: WonderEnemy, camX: number, tick: number): void {
    const sx = e.x - camX;
    if (sx + e.w < -40 || sx > VIEW_W + 40) return;

    ctx.save();
    if (e.kind === 'goomba') {
      const sy = e.squishTimer > 0 ? e.y + 16 : e.y;
      const sh = e.squishTimer > 0 ? 14 : e.h;
      ctx.fillStyle = '#92400e';
      roundRectPath(ctx, sx, sy, e.w, sh * 0.68, 12);
      ctx.fill();
      if (e.squishTimer <= 0) {
        ctx.fillStyle = '#fde68a';
        roundRectPath(ctx, sx + 6, sy + sh * 0.52, e.w - 12, sh * 0.38, 6);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        const step = Math.sin(tick * 0.25 + e.id) * 2.5;
        ctx.beginPath();
        ctx.arc(sx + 9, sy + sh - 3 + step, 4.5, 0, Math.PI * 2);
        ctx.arc(sx + e.w - 9, sy + sh - 3 - step, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(sx + 8, sy + 9, 5, 7);
        ctx.fillRect(sx + e.w - 13, sy + 9, 5, 7);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(sx + 10, sy + 11, 2.5, 4);
        ctx.fillRect(sx + e.w - 12, sy + 11, 2.5, 4);
      }
    } else if (e.kind === 'koopa') {
      if (e.shellState !== undefined) {
        ctx.fillStyle = '#16a34a';
        roundRectPath(ctx, sx, e.y + 4, e.w, e.h - 4, 12);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
      } else {
        ctx.fillStyle = '#16a34a';
        roundRectPath(ctx, sx + 3, e.y + 14, e.w - 6, e.h - 18, 10);
        ctx.fill();
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(e.facing === 1 ? sx + e.w - 6 : sx + 6, e.y + 12, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(e.facing === 1 ? sx + e.w - 3 : sx + 3, e.y + 10, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (e.kind === 'hoppycat') {
      const sy = e.squishTimer > 0 ? e.y + 18 : e.y;
      // 跳跳花：橙色花顶 + 青色身躯
      ctx.fillStyle = '#06b6d4';
      roundRectPath(ctx, sx + 4, sy + 12, e.w - 8, e.squishTimer > 0 ? 12 : e.h - 14, 10);
      ctx.fill();
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.ellipse(sx + e.w * 0.5, sy + 9, 17, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(sx + 11, sy + 18, 3.5, 0, Math.PI * 2);
      ctx.arc(sx + e.w - 11, sy + 18, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(sx + 11, sy + 18, 1.8, 0, Math.PI * 2);
      ctx.arc(sx + e.w - 11, sy + 18, 1.8, 0, Math.PI * 2);
      ctx.fill();
    } else if (e.kind === 'bulrush') {
      // 狂奔牦牛：红棕毛皮 + 金色牛角 + 鼻环
      const bob = Math.abs(e.vx) > 80 ? Math.sin(tick * 0.5) * 2.5 : 0;
      ctx.fillStyle = '#7c2d12';
      roundRectPath(ctx, sx, e.y + 4 + bob, e.w, e.h - 8, 13);
      ctx.fill();
      // 蓬松黑褐鬃毛
      ctx.fillStyle = '#451a03';
      const hornSide = e.facing >= 0 ? sx + e.w - 16 : sx;
      ctx.fillRect(hornSide, e.y + 6 + bob, 16, 20);
      // 弯牛角
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 4;
      const hx = e.facing >= 0 ? sx + e.w - 4 : sx + 4;
      ctx.beginPath();
      ctx.arc(hx, e.y + 10 + bob, 9, Math.PI, Math.PI * 2);
      ctx.stroke();
      // 奔跑速度线
      if (Math.abs(e.vx) > 150) {
        ctx.strokeStyle = 'rgba(255,255,255,0.6)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(sx - 18, e.y + 14);
        ctx.lineTo(sx - 4, e.y + 14);
        ctx.moveTo(sx - 24, e.y + 24);
        ctx.lineTo(sx - 6, e.y + 24);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private drawMario(ctx: CanvasRenderingContext2D, snap: WonderSnapshot, camX: number): void {
    const p = snap.player;
    if (p.invincibleTimer > 0 && Math.floor(snap.tick / 3) % 2 === 1) return;

    const sx = p.x - camX;
    const footX = sx + p.w * 0.5;
    const footY = p.y + p.h;

    ctx.save();
    // 1. 滑翔伞（开伞时画在马里奥头顶前方）
    if (p.gliding) {
      ctx.save();
      ctx.translate(footX, p.y - 6);
      // 伞绳
      ctx.strokeStyle = '#fef9c3';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-18, -10);
      ctx.lineTo(-4, 10);
      ctx.moveTo(18, -10);
      ctx.lineTo(4, 10);
      ctx.stroke();
      // 巨大红帽伞冠
      ctx.fillStyle = '#e11d48';
      ctx.beginPath();
      ctx.arc(0, -10, 28, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#9f1239';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, -23, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 2. 应用以脚底为锚点的 Q 弹缩放变换 + 朝向镜像
    ctx.translate(footX, footY);
    ctx.scale(p.squashX * p.facing, p.squashY);

    if (p.power === 'elephant') {
      this.drawElephantMario(ctx, p.w, p.h, p.animTimer, p.trunkSwingTimer);
    } else {
      const isFire = p.power === 'fire';
      const shirtColor = isFire ? '#ffffff' : '#ef4444';
      const overallColor = isFire ? '#e11d48' : '#2563eb';
      const h = p.h;
      const w = p.w;

      // 双脚迈步动画
      const stride = p.onGround ? Math.sin(p.animTimer * 10) * 4 : 4;
      ctx.fillStyle = '#78350f';
      roundRectPath(ctx, -w * 0.36 + stride, -9, 10, 9, 4);
      ctx.fill();
      roundRectPath(ctx, 2 - stride, -9, 10, 9, 4);
      ctx.fill();

      // 身体与背带裤
      roundRectPath(ctx, -w * 0.44, -h * 0.56, w * 0.88, h * 0.44, 7);
      ctx.fillStyle = shirtColor;
      ctx.fill();
      roundRectPath(ctx, -w * 0.4, -h * 0.42, w * 0.8, h * 0.3, 6);
      ctx.fillStyle = overallColor;
      ctx.fill();
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(-4, -h * 0.32, 2.2, 0, Math.PI * 2);
      ctx.arc(4, -h * 0.32, 2.2, 0, Math.PI * 2);
      ctx.fill();

      // 圆润头部
      const headR = h > 40 ? 13 : 11;
      const headY = -h + headR + 4;
      ctx.fillStyle = '#fed7aa';
      ctx.beginPath();
      ctx.arc(0, headY, headR, 0, Math.PI * 2);
      ctx.fill();

      // 亮红 M 字帽
      ctx.fillStyle = isFire ? '#ffffff' : '#e11d48';
      ctx.beginPath();
      ctx.arc(0, headY - 3, headR + 1, Math.PI, 0);
      ctx.fill();
      ctx.fillRect(-headR, headY - 5, headR * 2 + 5, 4);

      // 鼻子与小胡子 + 眨眼
      ctx.fillStyle = '#fdba74';
      ctx.beginPath();
      ctx.arc(headR - 1, headY + 1, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#451a03';
      ctx.fillRect(3, headY + 4, 8, 3);
      if (p.blinkTimer > 0) {
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.ellipse(5, headY - 1, 2, 3, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  private drawElephantMario(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    animTimer: number,
    trunkSwingTimer: number
  ): void {
    const stride = Math.sin(animTimer * 10) * 4;
    // 粗壮象脚
    ctx.fillStyle = '#64748b';
    roundRectPath(ctx, -14 + stride, -10, 12, 10, 4);
    ctx.fill();
    roundRectPath(ctx, 2 - stride, -10, 12, 10, 4);
    ctx.fill();

    // 圆胖象躯与红背带裤
    roundRectPath(ctx, -w * 0.46, -h * 0.72, w * 0.92, h * 0.58, 14);
    ctx.fillStyle = '#94a3b8';
    ctx.fill();
    roundRectPath(ctx, -w * 0.44, -h * 0.46, w * 0.88, h * 0.32, 10);
    ctx.fillStyle = '#dc2626';
    ctx.fill();

    // 大象圆头 & 扇风大耳
    ctx.fillStyle = '#94a3b8';
    ctx.beginPath();
    ctx.arc(2, -h + 18, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fda4af';
    ctx.beginPath();
    ctx.ellipse(-11, -h + 18, 7, 11, -0.25, 0, Math.PI * 2);
    ctx.fill();

    // 小红帽
    ctx.fillStyle = '#e11d48';
    ctx.beginPath();
    ctx.arc(2, -h + 10, 13, Math.PI, 0);
    ctx.fill();

    // 蓝亮眼睛
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(9, -h + 14, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // 标志性大象长鼻（平时翘起，挥舞时前甩并带劲风白弧！）
    const swing = trunkSwingTimer > 0;
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(14, -h + 21);
    if (swing) {
      ctx.quadraticCurveTo(32, -h + 18, 42, -h + 26);
    } else {
      ctx.quadraticCurveTo(25, -h + 22, 23, -h + 13);
    }
    ctx.stroke();

    if (swing) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(28, -h + 24, 24, -0.8, 0.9);
      ctx.stroke();
    }
  }

  private drawParticlesAndFloats(ctx: CanvasRenderingContext2D, snap: WonderSnapshot, camX: number): void {
    for (const pt of snap.particles) {
      const sx = pt.x - camX;
      ctx.save();
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      if (pt.kind === 'note') {
        ctx.font = 'bold 16px system-ui, sans-serif';
        ctx.fillText('♪', sx, pt.y);
      } else if (pt.kind === 'confetti') {
        ctx.translate(sx, pt.y);
        ctx.rotate(pt.life * 8);
        ctx.fillRect(-pt.size * 0.5, -pt.size * 0.3, pt.size, pt.size * 0.6);
      } else {
        ctx.beginPath();
        ctx.arc(sx, pt.y, pt.size * 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.save();
    ctx.font = '900 16px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (const ft of snap.floatingTexts) {
      ctx.globalAlpha = Math.min(1, ft.life * 2);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3.5;
      ctx.strokeText(ft.text, ft.x - camX, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x - camX, ft.y);
    }
    ctx.restore();
  }

  private drawAiOverlay(ctx: CanvasRenderingContext2D, ai: WonderAiOverlayState, camX: number): void {
    if (ai.arc && ai.arc.length > 0) {
      ctx.save();
      for (const pt of ai.arc) {
        ctx.fillStyle = 'rgba(103, 232, 249, 0.85)';
        ctx.beginPath();
        ctx.arc(pt.x - camX, pt.y, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    if (ai.targetX !== undefined && ai.targetY !== undefined) {
      const tx = ai.targetX - camX;
      const ty = ai.targetY;
      ctx.save();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(tx - 10, ty);
      ctx.lineTo(tx + 10, ty);
      ctx.moveTo(tx, ty - 10);
      ctx.lineTo(tx, ty + 10);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    roundRectPath(ctx, 14, VIEW_H - 38, 280, 26, 12);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
    ctx.fill();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#67e8f9';
    ctx.font = 'bold 12px system-ui, "PingFang SC", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`🤖 ${ai.botName} · ${ai.label || '探索中'}`, 26, VIEW_H - 25);
    ctx.restore();
  }

  private drawHud(ctx: CanvasRenderingContext2D, snap: WonderSnapshot): void {
    const badgeLabels: Record<WonderBadge, string> = {
      parachute: '🧢 滑翔伞',
      float_high: '⚡ 浮力跳',
      magnet: '🧲 吸金磁',
    };

    ctx.save();
    // 左上角 Switch 胶囊 HUD
    roundRectPath(ctx, 14, 12, 420, 40, 20);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.font = '800 13px system-ui, "PingFang SC", sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fca5a5';
    ctx.fillText(`❤️ ×${snap.lives}`, 28, 32);

    ctx.fillStyle = '#fde047';
    ctx.fillText(`🪙 ${String(snap.coins).padStart(2, '0')}`, 94, 32);

    // 3 枚大紫花币槽
    for (let i = 0; i < 3; i++) {
      const cx = 168 + i * 24;
      ctx.fillStyle = snap.purpleCoinsCollected[i] ? '#d946ef' : 'rgba(255,255,255,0.18)';
      ctx.beginPath();
      ctx.arc(cx, 32, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = snap.purpleCoinsCollected[i] ? '#fae8ff' : 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // 惊奇种子槽
    ctx.fillStyle = snap.wonderSeedCollected ? '#38bdf8' : 'rgba(255,255,255,0.35)';
    ctx.fillText(snap.wonderSeedCollected ? '💧已获种子' : '💧未获', 242, 32);

    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${String(snap.score).padStart(6, '0')}`, 332, 32);

    // 右上角关卡、惊奇状态 & 时间
    roundRectPath(ctx, VIEW_W - 334, 12, 320, 40, 20);
    ctx.fillStyle = snap.wonderActive ? 'rgba(88, 28, 135, 0.84)' : 'rgba(15, 23, 42, 0.72)';
    ctx.fill();
    ctx.strokeStyle = snap.wonderActive ? '#e879f9' : 'rgba(255, 255, 255, 0.22)';
    ctx.stroke();

    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(`${snap.worldLabel} · ${badgeLabels[snap.badge]}`, VIEW_W - 318, 32);
    ctx.textAlign = 'right';
    ctx.fillStyle = snap.time <= 100 ? '#fb7185' : '#fef08a';
    ctx.fillText(`⏱ ${snap.time}`, VIEW_W - 28, 32);

    if (snap.wonderActive) {
      roundRectPath(ctx, VIEW_W * 0.5 - 115, 58, 230, 26, 13);
      ctx.fillStyle = 'rgba(147, 51, 234, 0.86)';
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.textAlign = 'center';
      ctx.font = '800 12px system-ui, sans-serif';
      const label =
        snap.wonderEffect === 'crawling_pipes'
          ? '✨ 惊奇时刻：活水管大游行！'
          : snap.wonderEffect === 'bulrush_stampede'
            ? '✨ 惊奇时刻：狂奔牦牛大拆迁！'
            : '✨ 惊奇时刻：星夜失重漂浮！';
      ctx.fillText(label, VIEW_W * 0.5, 71);
    }

    ctx.restore();
  }

  private renderStageIntro(ctx: CanvasRenderingContext2D, snap: WonderSnapshot): void {
    const grad = ctx.createLinearGradient(0, 0, VIEW_W, VIEW_H);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(1, '#312e81');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#38bdf8';
    ctx.font = '800 18px system-ui, sans-serif';
    ctx.fillText(`SUPER MARIO BROS. WONDER · FLOWER KINGDOM`, VIEW_W * 0.5, 185);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 42px system-ui, "PingFang SC", sans-serif';
    ctx.fillText(`${snap.worldLabel}  ${snap.levelTitle}`, VIEW_W * 0.5, 250);

    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText(`❤️ 剩余生命 × ${snap.lives}   ·   准备出发！`, VIEW_W * 0.5, 315);
  }

  private renderGameOver(ctx: CanvasRenderingContext2D, snap: WonderSnapshot): void {
    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fb7185';
    ctx.font = '900 48px system-ui, sans-serif';
    ctx.fillText('GAME OVER', VIEW_W * 0.5, 240);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillText(`最终得分 ${snap.score} · 点击「重开本关」再次挑战`, VIEW_W * 0.5, 298);
  }

  private renderTitleOverlay(ctx: CanvasRenderingContext2D, _snap: WonderSnapshot): void {
    ctx.save();
    roundRectPath(ctx, VIEW_W * 0.5 - 270, 140, 540, 220, 26);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
    ctx.fill();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#fde047';
    ctx.font = '900 32px system-ui, "PingFang SC", sans-serif';
    ctx.fillText('超级马力欧兄弟 · 惊奇 (Switch HD)', VIEW_W * 0.5, 204);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '600 15px system-ui, "PingFang SC", sans-serif';
    ctx.fillText('🐘 大象变身挥鼻  |  🧢 红帽滑翔伞  |  🧱 蹬墙连跳  |  ✨ 惊奇异变', VIEW_W * 0.5, 252);

    ctx.fillStyle = '#4ade80';
    ctx.font = '800 17px system-ui, "PingFang SC", sans-serif';
    ctx.fillText('按 Space / 跳跃 开始冒险 · 按 T 开启 AI 自动托管', VIEW_W * 0.5, 312);
    ctx.restore();
  }

  private renderVictoryOverlay(ctx: CanvasRenderingContext2D, snap: WonderSnapshot): void {
    ctx.save();
    roundRectPath(ctx, VIEW_W * 0.5 - 270, 150, 540, 210, 26);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.fill();
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#fde047';
    ctx.font = '900 34px system-ui, "PingFang SC", sans-serif';
    ctx.fillText('🎉 花王国全 3 关通关！WONDER CLEAR!', VIEW_W * 0.5, 215);

    ctx.fillStyle = '#38bdf8';
    ctx.font = '800 22px system-ui, sans-serif';
    ctx.fillText(`总得分：${snap.score}   ·   金币：${snap.coins}`, VIEW_W * 0.5, 270);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.fillText('可切换任意徽章或修改 AI 脚本挑战更高分与更快通关时间！', VIEW_W * 0.5, 320);
    ctx.restore();
  }
}
