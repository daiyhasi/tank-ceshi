import {
  BARREL_LENGTH,
  MAX_ACTIVE_BULLETS,
  STAGE_PADDING,
  TANK_RADIUS,
  WALL_THICKNESS,
} from '../engine/constants';
import { traceBulletPath } from '../engine/math';
import { ArenaSnapshot, TankEntity } from '../engine/types';
import { ParticleSystem } from './particles';

export interface DebugRenderFlags {
  showTrajectory: boolean;
  showBotDebug: boolean;
  showHitboxes: boolean;
}

/**
 * 极简高对比度 Canvas 2D 渲染器（白底黑线迷宫 + 彩色坦克与正向标签 + 调试叠加层）
 */
export class ArenaCanvasRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private particles: ParticleSystem;
  private dpr = 1;
  private logicalWidth = 920;
  private logicalHeight = 632;

  constructor(canvas: HTMLCanvasElement, particles: ParticleSystem) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('无法获取 Canvas 2D 渲染上下文');
    }
    this.ctx = context;
    this.particles = particles;
  }

  /** 根据容器尺寸自动适配高清 DPR 尺寸 */
  resize(containerWidth: number, containerHeight: number, arenaWidth: number, arenaHeight: number): void {
    const baseW = arenaWidth + STAGE_PADDING * 2;
    const baseH = arenaHeight + STAGE_PADDING * 2;
    const scale = Math.min(
      Math.max(0.4, containerWidth / baseW),
      Math.max(0.4, containerHeight / baseH)
    );
    const displayW = Math.floor(baseW * scale);
    const displayH = Math.floor(baseH * scale);

    this.dpr = Math.min(2.5, window.devicePixelRatio || 1);
    this.logicalWidth = baseW;
    this.logicalHeight = baseH;

    this.canvas.style.width = `${displayW}px`;
    this.canvas.style.height = `${displayH}px`;

    const targetW = Math.floor(displayW * this.dpr);
    const targetH = Math.floor(displayH * this.dpr);
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }
  }

  render(snapshot: ArenaSnapshot, flags: DebugRenderFlags): void {
    const ctx = this.ctx;
    const scaleX = this.canvas.width / this.logicalWidth;
    const scaleY = this.canvas.height / this.logicalHeight;

    ctx.save();
    ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);

    // 1. 纯白高对比底色
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, this.logicalWidth, this.logicalHeight);

    ctx.save();
    ctx.translate(STAGE_PADDING, STAGE_PADDING);
    this.renderWorldContent(ctx, snapshot, flags);
    ctx.restore();

    ctx.restore();
  }

  /**
   * 按物理逻辑坐标系 [0, maze.width] × [0, maze.height] 绘制完整对战内容
   * 可被主屏渲染器及高清播出版离屏合成画布复用，保证矢量级锐利画质
   */
  renderWorldContent(
    ctx: CanvasRenderingContext2D,
    snapshot: ArenaSnapshot,
    flags: DebugRenderFlags
  ): void {
    const { maze } = snapshot;

    // 极淡网格辅助底纹，增加空间尺度感
    ctx.strokeStyle = '#f1f5f9';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let c = 1; c < maze.cols; c++) {
      const x = c * maze.cellSize;
      ctx.moveTo(x, 0);
      ctx.lineTo(x, maze.height);
    }
    for (let r = 1; r < maze.rows; r++) {
      const y = r * maze.cellSize;
      ctx.moveTo(0, y);
      ctx.lineTo(maze.width, y);
    }
    ctx.stroke();

    // 粒子底层（爆炸焦痕等）
    this.particles.render(ctx);

    // 调试视图：Bot 寻路路径与目标点
    if (flags.showBotDebug) {
      this.renderBotDebugOverlays(ctx, snapshot);
    }

    // 调试视图：弹道 2 次反弹预测虚线
    if (flags.showTrajectory) {
      this.renderTrajectoryPreviews(ctx, snapshot);
    }

    // 绘制所有在飞子弹
    this.renderBullets(ctx, snapshot);

    // 绘制存活坦克实体（含炮塔与正向标签）
    for (const tank of snapshot.tanks) {
      if (tank.alive) {
        this.renderTank(ctx, tank, snapshot.humanControlledId === tank.id);
      }
    }

    // 迷宫黑线墙体（最顶层清晰压边）
    this.renderWalls(ctx, snapshot);

    // 调试视图：物理碰撞轮廓
    if (flags.showHitboxes) {
      this.renderHitboxes(ctx, snapshot);
    }

    // 局内阶段视觉反馈（缓冲红框提示 / 开局倒计时 / 局末胜负横幅）
    this.renderPhaseOverlay(ctx, snapshot);
  }

  private renderWalls(ctx: CanvasRenderingContext2D, snapshot: ArenaSnapshot): void {
    const walls = snapshot.maze.walls;

    // 极轻度阴影增强立体区分
    ctx.save();
    ctx.strokeStyle = 'rgba(24, 24, 27, 0.08)';
    ctx.lineWidth = WALL_THICKNESS + 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (const w of walls) {
      ctx.moveTo(w.x1 + 1.5, w.y1 + 2);
      ctx.lineTo(w.x2 + 1.5, w.y2 + 2);
    }
    ctx.stroke();
    ctx.restore();

    // 主黑线墙体
    ctx.save();
    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = WALL_THICKNESS;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (const w of walls) {
      ctx.moveTo(w.x1, w.y1);
      ctx.lineTo(w.x2, w.y2);
    }
    ctx.stroke();
    ctx.restore();
  }

  private renderTank(
    ctx: CanvasRenderingContext2D,
    tank: TankEntity,
    isHuman: boolean
  ): void {
    ctx.save();
    ctx.translate(tank.x, tank.y);

    // 人类手操外环标识
    if (isHuman) {
      ctx.save();
      ctx.strokeStyle = '#18181b';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(0, 0, TANK_RADIUS + 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 旋转机身与炮管
    ctx.save();
    ctx.rotate(tank.angle);

    // 两侧履带
    ctx.fillStyle = '#27272a';
    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = 1.5;
    this.roundRect(ctx, -14, -14, 28, 5.5, 2);
    ctx.fill();
    ctx.stroke();
    this.roundRect(ctx, -14, 8.5, 28, 5.5, 2);
    ctx.fill();
    ctx.stroke();

    // 坦克主车体（高对比黑边）
    ctx.fillStyle = tank.color;
    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = 2.2;
    this.roundRect(ctx, -12.5, -10.5, 25, 21, 4);
    ctx.fill();
    ctx.stroke();

    // 车体前端方向箭头小刻度
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(2, -4);
    ctx.lineTo(2, 4);
    ctx.closePath();
    ctx.fill();

    // 炮管（带后坐力回弹）
    const recoilOffset = tank.recoil * 4.5;
    const barrelStart = 3 - recoilOffset;
    const barrelLen = BARREL_LENGTH - barrelStart;
    ctx.fillStyle = '#27272a';
    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = 1.8;
    this.roundRect(ctx, barrelStart, -3.2, Math.max(8, barrelLen), 6.4, 2);
    ctx.fill();
    ctx.stroke();

    // 中央圆形炮塔盖
    ctx.fillStyle = tank.color;
    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, 7.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();

    // 正向水平名称标签（不随车体倒立）
    ctx.font = '700 11px ui-sans-serif, system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const labelY = -TANK_RADIUS - 12;
    const text = isHuman ? `${tank.name} [手操]` : tank.name;
    const textW = ctx.measureText(text).width;

    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.strokeStyle = tank.color;
    ctx.lineWidth = 1.4;
    this.roundRect(ctx, -textW / 2 - 5, labelY - 7.5, textW + 10, 15, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#18181b';
    ctx.fillText(text, 0, labelY + 0.5);

    // 车底弹夹点阵指示（直观展示剩余子弹数）
    const dotGap = 5.5;
    const totalW = (MAX_ACTIVE_BULLETS - 1) * dotGap;
    for (let i = 0; i < MAX_ACTIVE_BULLETS; i++) {
      const dx = -totalW / 2 + i * dotGap;
      const dy = TANK_RADIUS + 7;
      ctx.beginPath();
      ctx.arc(dx, dy, 1.9, 0, Math.PI * 2);
      if (i < tank.ammo) {
        ctx.fillStyle = tank.color;
        ctx.fill();
        ctx.strokeStyle = '#18181b';
        ctx.lineWidth = 0.8;
        ctx.stroke();
      } else {
        ctx.fillStyle = '#e2e8f0';
        ctx.fill();
      }
    }

    ctx.restore();
  }

  private renderBullets(ctx: CanvasRenderingContext2D, snapshot: ArenaSnapshot): void {
    for (const b of snapshot.bullets) {
      const spd = Math.hypot(b.vx, b.vy) || 1;
      const ux = b.vx / spd;
      const uy = b.vy / spd;

      // 短尾迹
      ctx.save();
      ctx.strokeStyle = b.color;
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = b.radius * 1.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(b.x - ux * 13, b.y - uy * 13);
      ctx.stroke();
      ctx.restore();

      // 子弹主体（黑边高对比）
      ctx.save();
      ctx.fillStyle = b.bounces > 0 ? b.color : '#18181b';
      ctx.strokeStyle = '#18181b';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  private renderTrajectoryPreviews(
    ctx: CanvasRenderingContext2D,
    snapshot: ArenaSnapshot
  ): void {
    for (const tank of snapshot.tanks) {
      if (!tank.alive) continue;
      const originX = tank.x + Math.cos(tank.angle) * BARREL_LENGTH;
      const originY = tank.y + Math.sin(tank.angle) * BARREL_LENGTH;
      const pts = traceBulletPath(
        originX,
        originY,
        tank.angle,
        snapshot.maze.walls,
        2,
        620,
        4,
        snapshot.maze.wallHalfThickness
      );

      if (pts.length < 2) continue;
      ctx.save();
      ctx.strokeStyle = tank.color;
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i].x, pts[i].y);
      }
      ctx.stroke();
      ctx.restore();
    }
  }

  private renderBotDebugOverlays(
    ctx: CanvasRenderingContext2D,
    snapshot: ArenaSnapshot
  ): void {
    for (const tank of snapshot.tanks) {
      if (!tank.alive) continue;
      const dbg = snapshot.botDebugs[tank.id];
      if (!dbg) continue;

      ctx.save();
      ctx.strokeStyle = tank.color;
      ctx.fillStyle = tank.color;

      if (dbg.path && dbg.path.length >= 2) {
        ctx.globalAlpha = 0.38;
        ctx.lineWidth = 2;
        ctx.setLineDash([3, 4]);
        ctx.beginPath();
        ctx.moveTo(dbg.path[0].x, dbg.path[0].y);
        for (let i = 1; i < dbg.path.length; i++) {
          ctx.lineTo(dbg.path[i].x, dbg.path[i].y);
        }
        ctx.stroke();
      }

      if (dbg.target) {
        ctx.globalAlpha = 0.7;
        ctx.setLineDash([]);
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(dbg.target.x, dbg.target.y, 6, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (dbg.label) {
        ctx.globalAlpha = 0.92;
        ctx.font = '600 10px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(dbg.label, tank.x, tank.y + TANK_RADIUS + 20);
      }
      ctx.restore();
    }
  }

  private renderHitboxes(ctx: CanvasRenderingContext2D, snapshot: ArenaSnapshot): void {
    ctx.save();
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.65)';
    ctx.lineWidth = 1;
    for (const tank of snapshot.tanks) {
      if (!tank.alive) continue;
      ctx.beginPath();
      ctx.arc(tank.x, tank.y, TANK_RADIUS, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private renderPhaseOverlay(
    ctx: CanvasRenderingContext2D,
    snapshot: ArenaSnapshot
  ): void {
    const { width, height } = snapshot.maze;

    if (snapshot.phase === 'COUNTDOWN') {
      const secs = Math.max(0.1, snapshot.phaseRemaining);
      ctx.save();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
      ctx.strokeStyle = '#18181b';
      ctx.lineWidth = 2.5;
      this.roundRect(ctx, width / 2 - 110, height / 2 - 36, 220, 72, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#18181b';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '800 16px ui-sans-serif, system-ui, sans-serif';
      ctx.fillText(`ROUND ${snapshot.round} 准备开战`, width / 2, height / 2 - 12);
      ctx.font = '700 22px ui-monospace, monospace';
      ctx.fillText(`${secs.toFixed(1)}s`, width / 2, height / 2 + 15);
      ctx.restore();
      return;
    }

    if (snapshot.phase === 'POST_KILL_BUFFER') {
      // 终局缓冲红橙框与倒计时角标，提醒观众“同归于尽仍可改判平局”
      ctx.save();
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.65)';
      ctx.lineWidth = 4;
      ctx.strokeRect(3, 3, width - 6, height - 6);

      ctx.fillStyle = '#18181b';
      this.roundRect(ctx, width / 2 - 140, 12, 280, 30, 6);
      ctx.fill();

      ctx.fillStyle = '#fef08a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '700 12px ui-monospace, monospace';
      ctx.fillText(
        `终局判定缓冲 ${snapshot.phaseRemaining.toFixed(1)}s · 小心反弹流弹`,
        width / 2,
        27
      );
      ctx.restore();
      return;
    }

    if (snapshot.phase === 'ROUND_OVER' && snapshot.lastRoundResult) {
      const res = snapshot.lastRoundResult;
      const tankMap = new Map(snapshot.tanks.map((t) => [t.id, t]));
      let headline = '本局平局 (+0.5 分)';
      let subline = '双方同归于尽';
      let accent = '#18181b';

      if (res.outcome === 'WIN' && res.winnerIds.length === 1) {
        const winTank = tankMap.get(res.winnerIds[0]);
        headline = `${winTank?.name ?? res.winnerIds[0]} 获胜！`;
        subline = '+1.0 分 · 最终存活';
        accent = winTank?.color ?? '#18181b';
      } else if (res.reason === 'TIMEOUT') {
        const names = res.winnerIds
          .map((id) => tankMap.get(id)?.name ?? id)
          .join(' / ');
        headline = '时间耗尽 · 平局 (+0.5 分)';
        subline = names ? `存活平分：${names}` : '无人存活';
      } else {
        const names = res.winnerIds
          .map((id) => tankMap.get(id)?.name ?? id)
          .join(' & ');
        headline = '同归于尽 · 平局 (+0.5 分)';
        subline = names || '全员阵亡';
      }

      ctx.save();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.strokeStyle = accent;
      ctx.lineWidth = 3;
      this.roundRect(ctx, width / 2 - 190, height / 2 - 44, 380, 88, 12);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#18181b';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '800 22px ui-sans-serif, system-ui, sans-serif';
      ctx.fillText(headline, width / 2, height / 2 - 12);

      ctx.fillStyle = '#52525b';
      ctx.font = '600 13px ui-sans-serif, system-ui, sans-serif';
      ctx.fillText(subline, width / 2, height / 2 + 18);
      ctx.restore();
    }
  }

  private roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
  ): void {
    const rad = Math.min(r, w / 2, h / 2);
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
}
