import { ArenaSnapshot, BotStats, KillEvent } from '../engine/types';
import { ArenaCanvasRenderer, DebugRenderFlags } from '../renderer/canvasRenderer';

export type RecordPreset = 'landscape' | 'portrait';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface CompositorLayout {
  width: number;
  height: number;
  header: Rect;
  arenaCard: Rect;
  arenaWorld: Rect;
  arenaScale: number;
  sidePanel?: Rect;
  ticker?: Rect;
  scoreboard: Rect;
}

export interface KillLogEntry {
  text: string;
  color: string;
  round: number;
}

/**
 * 纯几何布局计算：根据横屏(1280×720)或竖屏(720×1280)预设分配各区块矩形
 * 保证所有区块完全位于画布内且彼此留有清晰间距、零重叠
 */
export function computeCompositorLayout(
  preset: RecordPreset,
  mazeWidth: number,
  mazeHeight: number
): CompositorLayout {
  const pad = 16;
  const gap = 12;

  if (preset === 'landscape') {
    const width = 1280;
    const height = 720;
    const header: Rect = { x: pad, y: 12, w: width - pad * 2, h: 52 };
    const scoreboard: Rect = { x: pad, y: height - 12 - 96, w: width - pad * 2, h: 96 };

    const midY = header.y + header.h + gap;
    const midH = scoreboard.y - gap - midY;
    const sideW = 260;
    const sidePanel: Rect = {
      x: width - pad - sideW,
      y: midY,
      w: sideW,
      h: midH,
    };
    const arenaCard: Rect = {
      x: pad,
      y: midY,
      w: sidePanel.x - gap - pad,
      h: midH,
    };

    const innerPad = 14;
    const availW = arenaCard.w - innerPad * 2;
    const availH = arenaCard.h - innerPad * 2;
    const arenaScale = Math.min(availW / mazeWidth, availH / mazeHeight);
    const worldW = mazeWidth * arenaScale;
    const worldH = mazeHeight * arenaScale;
    const arenaWorld: Rect = {
      x: arenaCard.x + (arenaCard.w - worldW) / 2,
      y: arenaCard.y + (arenaCard.h - worldH) / 2,
      w: worldW,
      h: worldH,
    };

    return {
      width,
      height,
      header,
      arenaCard,
      arenaWorld,
      arenaScale,
      sidePanel,
      scoreboard,
    };
  }

  // 竖屏 9:16 (720 × 1280)
  const width = 720;
  const height = 1280;
  const header: Rect = { x: pad, y: 16, w: width - pad * 2, h: 96 };
  const ticker: Rect = { x: pad, y: header.y + header.h + gap, w: width - pad * 2, h: 46 };
  const arenaCard: Rect = {
    x: pad,
    y: ticker.y + ticker.h + gap,
    w: width - pad * 2,
    h: 472,
  };

  const innerPad = 14;
  const availW = arenaCard.w - innerPad * 2;
  const availH = arenaCard.h - innerPad * 2;
  const arenaScale = Math.min(availW / mazeWidth, availH / mazeHeight);
  const worldW = mazeWidth * arenaScale;
  const worldH = mazeHeight * arenaScale;
  const arenaWorld: Rect = {
    x: arenaCard.x + (arenaCard.w - worldW) / 2,
    y: arenaCard.y + (arenaCard.h - worldH) / 2,
    w: worldW,
    h: worldH,
  };

  const scoreY = arenaCard.y + arenaCard.h + 14;
  const scoreboard: Rect = {
    x: pad,
    y: scoreY,
    w: width - pad * 2,
    h: height - pad - scoreY,
  };

  return {
    width,
    height,
    header,
    arenaCard,
    arenaWorld,
    arenaScale,
    ticker,
    scoreboard,
  };
}

export function formatKillEventText(k: KillEvent): string {
  return k.isSuicide
    ? `${k.victimName} 被自己的${k.bounces > 0 ? '反弹弹' : '炮弹'}误伤`
    : `${k.killerName} 击毁 ${k.victimName}${k.bounces > 0 ? ` (${k.bounces}跳反弹)` : ''}`;
}

/**
 * 播出版高清视频离屏合成器
 * 负责将纯净迷宫战斗、局数倒计时、实时战报与累计总分榜合成到固定分辨率画布
 */
export class VideoCompositor {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private renderer: ArenaCanvasRenderer;
  private preset: RecordPreset = 'landscape';

  constructor(renderer: ArenaCanvasRenderer) {
    this.renderer = renderer;
    this.canvas = document.createElement('canvas');
    const context = this.canvas.getContext('2d');
    if (!context) {
      throw new Error('无法创建离屏合成 Canvas 2D 上下文');
    }
    this.ctx = context;
    this.setPreset('landscape');
  }

  getCanvas(): HTMLCanvasElement {
    return this.canvas;
  }

  getPreset(): RecordPreset {
    return this.preset;
  }

  setPreset(preset: RecordPreset): void {
    this.preset = preset;
    const targetW = preset === 'landscape' ? 1280 : 720;
    const targetH = preset === 'landscape' ? 720 : 1280;
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }
  }

  /** 绘制单帧完整播出版画面 */
  renderFrame(
    snapshot: ArenaSnapshot,
    flags: DebugRenderFlags,
    killHistory: readonly KillLogEntry[]
  ): void {
    const layout = computeCompositorLayout(
      this.preset,
      snapshot.maze.width,
      snapshot.maze.height
    );
    if (this.canvas.width !== layout.width || this.canvas.height !== layout.height) {
      this.canvas.width = layout.width;
      this.canvas.height = layout.height;
    }

    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    // 浅灰底衬托纯白高对比卡片
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(0, 0, layout.width, layout.height);

    // 1. 顶部播出版赛况标题条
    this.drawHeader(ctx, layout, snapshot);

    // 2. 迷宫核心战斗区（白底黑边框，内部等比矢量级调用 renderer.renderWorldContent）
    this.drawCard(ctx, layout.arenaCard, '#ffffff', '#18181b', 2.5, 10);
    ctx.save();
    ctx.beginPath();
    this.roundRectPath(
      ctx,
      layout.arenaCard.x + 2,
      layout.arenaCard.y + 2,
      layout.arenaCard.w - 4,
      layout.arenaCard.h - 4,
      8
    );
    ctx.clip();
    ctx.translate(layout.arenaWorld.x, layout.arenaWorld.y);
    ctx.scale(layout.arenaScale, layout.arenaScale);
    this.renderer.renderWorldContent(ctx, snapshot, flags);
    ctx.restore();

    // 若整轮赛程已全部打完，在主战场中央叠加冠军榜卡片
    if (snapshot.phase === 'SERIES_OVER') {
      this.drawSeriesFinaleOverlay(ctx, layout.arenaCard, snapshot);
    }

    // 3. 右侧栏（横屏）或 顶部战报条（竖屏）
    if (this.preset === 'landscape' && layout.sidePanel) {
      this.drawSidePanel(ctx, layout.sidePanel, snapshot, killHistory);
    } else if (this.preset === 'portrait' && layout.ticker) {
      this.drawPortraitTicker(ctx, layout.ticker, killHistory);
    }

    // 4. 累计总分榜
    if (this.preset === 'landscape') {
      this.drawLandscapeScoreboard(ctx, layout.scoreboard, snapshot);
    } else {
      this.drawPortraitScoreboard(ctx, layout.scoreboard, snapshot);
    }

    ctx.restore();
  }

  /** 一键渲染并导出当前高清 PNG 图片 DataURL */
  exportPngDataUrl(
    snapshot: ArenaSnapshot,
    flags: DebugRenderFlags,
    killHistory: readonly KillLogEntry[]
  ): string {
    this.renderFrame(snapshot, flags, killHistory);
    return this.canvas.toDataURL('image/png');
  }

  private drawHeader(
    ctx: CanvasRenderingContext2D,
    layout: CompositorLayout,
    snapshot: ArenaSnapshot
  ): void {
    const h = layout.header;
    this.drawCard(ctx, h, '#ffffff', '#18181b', 2.2, 8);

    const phaseTextMap: Record<string, string> = {
      COUNTDOWN: `开局倒计时 ${snapshot.phaseRemaining.toFixed(1)}s`,
      PLAYING: '激战中',
      POST_KILL_BUFFER: `终局缓冲 ${snapshot.phaseRemaining.toFixed(1)}s`,
      ROUND_OVER: '单局结算',
      SERIES_OVER: '全部完赛',
    };
    const phaseLabel = phaseTextMap[snapshot.phase] ?? snapshot.phase;
    const isBuffer = snapshot.phase === 'POST_KILL_BUFFER';

    if (this.preset === 'landscape') {
      const cy = h.y + h.h / 2;
      // 左侧品牌徽章
      ctx.fillStyle = '#18181b';
      this.roundRectPath(ctx, h.x + 12, cy - 15, 118, 30, 5);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 14px ui-sans-serif, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('TANK ARENA', h.x + 12 + 59, cy + 1);

      ctx.fillStyle = '#52525b';
      ctx.font = '700 13px ui-sans-serif, system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('多模型 360° 实时大乱斗', h.x + 142, cy + 1);

      // 右侧局数、倒计时、状态胶囊
      this.drawPill(
        ctx,
        h.x + h.w - 375,
        cy - 15,
        134,
        30,
        `ROUND ${snapshot.round} / ${snapshot.totalRounds}`,
        '#ffffff',
        '#18181b'
      );
      this.drawPill(
        ctx,
        h.x + h.w - 231,
        cy - 15,
        82,
        30,
        `${snapshot.roundTimeRemaining.toFixed(1)}s`,
        '#fef9c3',
        '#18181b'
      );
      this.drawPill(
        ctx,
        h.x + h.w - 139,
        cy - 15,
        125,
        30,
        phaseLabel,
        isBuffer ? '#fee2e2' : '#f1f5f9',
        isBuffer ? '#dc2626' : '#18181b'
      );
    } else {
      // 竖屏双行头部：上行品牌 + 局数，下行大倒计时 + 状态
      ctx.fillStyle = '#18181b';
      this.roundRectPath(ctx, h.x + 14, h.y + 12, 124, 30, 5);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 15px ui-sans-serif, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('TANK ARENA', h.x + 14 + 62, h.y + 27);

      ctx.fillStyle = '#52525b';
      ctx.font = '700 13px ui-sans-serif, system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('多模型 360° 坦克大乱斗', h.x + 148, h.y + 27);

      this.drawPill(
        ctx,
        h.x + h.w - 154,
        h.y + 12,
        140,
        30,
        `ROUND ${snapshot.round} / ${snapshot.totalRounds}`,
        '#ffffff',
        '#18181b'
      );

      this.drawPill(
        ctx,
        h.x + 14,
        h.y + 52,
        118,
        32,
        `倒计时 ${snapshot.roundTimeRemaining.toFixed(1)}s`,
        '#fef9c3',
        '#18181b'
      );
      this.drawPill(
        ctx,
        h.x + 142,
        h.y + 52,
        190,
        32,
        phaseLabel,
        isBuffer ? '#fee2e2' : '#f1f5f9',
        isBuffer ? '#dc2626' : '#18181b'
      );

      const aliveCount = snapshot.tanks.filter((t) => t.alive).length;
      ctx.fillStyle = '#18181b';
      ctx.font = '800 14px ui-sans-serif, system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(`存活坦克: ${aliveCount} / ${snapshot.tanks.length}`, h.x + h.w - 16, h.y + 68);
    }
  }

  private drawSidePanel(
    ctx: CanvasRenderingContext2D,
    panel: Rect,
    snapshot: ArenaSnapshot,
    killHistory: readonly KillLogEntry[]
  ): void {
    const gap = 12;
    const tankCount = snapshot.tanks.length;
    const rowStep = tankCount <= 5 ? 29 : Math.max(20, Math.floor(250 / tankCount));
    const statusH = Math.min(310, 44 + tankCount * rowStep);
    const statusRect: Rect = { x: panel.x, y: panel.y, w: panel.w, h: statusH };
    const feedRect: Rect = {
      x: panel.x,
      y: panel.y + statusH + gap,
      w: panel.w,
      h: panel.h - statusH - gap,
    };

    // 上块：本局战况
    this.drawCard(ctx, statusRect, '#ffffff', '#18181b', 2.2, 8);
    ctx.fillStyle = '#18181b';
    ctx.font = '800 13px ui-sans-serif, system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`本局战况 (${tankCount}车)`, statusRect.x + 12, statusRect.y + 18);

    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(statusRect.x + 10, statusRect.y + 32);
    ctx.lineTo(statusRect.x + statusRect.w - 10, statusRect.y + 32);
    ctx.stroke();

    const dense = tankCount > 6;
    snapshot.tanks.forEach((tank, idx) => {
      const ry = statusRect.y + 48 + idx * rowStep;
      if (ry + 10 > statusRect.y + statusRect.h) return;
      ctx.save();
      if (!tank.alive) ctx.globalAlpha = 0.45;

      // 色点
      ctx.fillStyle = tank.color;
      ctx.strokeStyle = '#18181b';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(statusRect.x + 18, ry, dense ? 4 : 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 名称
      ctx.fillStyle = '#18181b';
      ctx.font = `700 ${dense ? 11.5 : 12.5}px ui-sans-serif, system-ui, sans-serif`;
      ctx.textAlign = 'left';
      ctx.fillText(
        this.truncateText(ctx, tank.name, 95),
        statusRect.x + 28,
        ry + 0.5
      );

      // 击杀与弹药
      ctx.fillStyle = '#52525b';
      ctx.font = `700 ${dense ? 10.5 : 11.5}px ui-monospace, monospace`;
      ctx.textAlign = 'right';
      ctx.fillText(`${tank.killsThisRound}杀  ${tank.ammo}/5`, statusRect.x + statusRect.w - 58, ry + 0.5);

      // 状态小徽章
      this.drawStatusBadge(
        ctx,
        statusRect.x + statusRect.w - 50,
        ry - (dense ? 7.5 : 9),
        38,
        dense ? 15 : 18,
        tank.alive ? '存活' : '阵亡',
        tank.alive ? '#dcfce7' : '#e2e8f0',
        tank.alive ? '#166534' : '#475569'
      );

      ctx.restore();
    });

    // 下块：实时战报
    this.drawCard(ctx, feedRect, '#ffffff', '#18181b', 2.2, 8);
    ctx.fillStyle = '#18181b';
    ctx.font = '800 13px ui-sans-serif, system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('实时战报', feedRect.x + 12, feedRect.y + 18);

    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(feedRect.x + 10, feedRect.y + 32);
    ctx.lineTo(feedRect.x + feedRect.w - 10, feedRect.y + 32);
    ctx.stroke();

    const visibleKills = killHistory.slice(0, 6);
    if (visibleKills.length === 0) {
      ctx.fillStyle = '#64748b';
      ctx.font = '600 12px ui-sans-serif, system-ui, sans-serif';
      ctx.fillText('正在搜寻交火目标…', feedRect.x + 12, feedRect.y + 56);
    } else {
      visibleKills.forEach((item, idx) => {
        const iy = feedRect.y + 42 + idx * 42;
        if (iy + 36 > feedRect.y + feedRect.h - 8) return;
        const itemRect: Rect = {
          x: feedRect.x + 10,
          y: iy,
          w: feedRect.w - 20,
          h: 34,
        };
        this.drawCard(ctx, itemRect, '#f8fafc', '#e2e8f0', 1.2, 5);
        ctx.fillStyle = item.color;
        ctx.fillRect(itemRect.x, itemRect.y + 2, 4, itemRect.h - 4);

        ctx.fillStyle = '#18181b';
        ctx.font = '700 11.5px ui-sans-serif, system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(
          this.truncateText(ctx, `R${item.round} · ${item.text}`, itemRect.w - 16),
          itemRect.x + 10,
          itemRect.y + itemRect.h / 2
        );
      });
    }
  }

  private drawPortraitTicker(
    ctx: CanvasRenderingContext2D,
    ticker: Rect,
    killHistory: readonly KillLogEntry[]
  ): void {
    this.drawCard(ctx, ticker, '#ffffff', '#18181b', 2, 8);
    ctx.textBaseline = 'middle';
    const cy = ticker.y + ticker.h / 2;

    if (killHistory.length === 0) {
      ctx.fillStyle = '#52525b';
      ctx.font = '700 13px ui-sans-serif, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('实时战报：五模型迷宫交火中…', ticker.x + ticker.w / 2, cy);
      return;
    }

    const latest = killHistory[0];
    ctx.fillStyle = latest.color;
    ctx.beginPath();
    ctx.arc(ticker.x + 20, cy, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.fillStyle = '#18181b';
    ctx.font = '800 13.5px ui-sans-serif, system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(
      this.truncateText(ctx, `最新战报 [R${latest.round}] ${latest.text}`, ticker.w - 46),
      ticker.x + 34,
      cy
    );
  }

  private drawLandscapeScoreboard(
    ctx: CanvasRenderingContext2D,
    board: Rect,
    snapshot: ArenaSnapshot
  ): void {
    const stats = snapshot.stats;
    const count = stats.length;
    const maxScore = Math.max(1, ...stats.map((s) => s.score));
    const rankOrder = this.computeRankOrder(stats);

    const rows = count <= 6 ? 1 : 2;
    const colsPerRow = Math.ceil(count / rows);
    const colGap = rows === 1 ? 10 : 8;
    const rowGap = 6;
    const cardW = (board.w - colGap * (colsPerRow - 1)) / colsPerRow;
    const cardH = rows === 1 ? board.h : (board.h - rowGap) / 2;

    stats.forEach((st, idx) => {
      const r = Math.floor(idx / colsPerRow);
      const c = idx % colsPerRow;
      const cx = board.x + c * (cardW + colGap);
      const cy = board.y + r * (cardH + rowGap);
      const card: Rect = { x: cx, y: cy, w: cardW, h: cardH };
      const rank = rankOrder.indexOf(st.id) + 1;
      const isLeader = rank === 1 && st.score > 0;

      this.drawCard(
        ctx,
        card,
        '#ffffff',
        isLeader ? st.color : '#18181b',
        isLeader ? 2.5 : 1.8,
        rows === 1 ? 8 : 6
      );

      ctx.textBaseline = 'middle';

      if (rows === 1) {
        // 单排舒适卡片
        ctx.fillStyle = '#52525b';
        ctx.font = '800 12px ui-monospace, monospace';
        ctx.textAlign = 'left';
        ctx.fillText(`#${rank}`, card.x + 10, card.y + 22);

        ctx.fillStyle = st.color;
        ctx.strokeStyle = '#18181b';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(card.x + 35, card.y + 22, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#18181b';
        ctx.font = '800 14px ui-sans-serif, system-ui, sans-serif';
        ctx.fillText(this.truncateText(ctx, st.name, card.w - 110), card.x + 45, card.y + 22);

        ctx.font = '900 20px ui-monospace, monospace';
        ctx.textAlign = 'right';
        ctx.fillText(st.score.toFixed(1), card.x + card.w - 10, card.y + 22);

        const trackX = card.x + 10;
        const trackY = card.y + 46;
        const trackW = card.w - 20;
        ctx.fillStyle = '#e2e8f0';
        this.roundRectPath(ctx, trackX, trackY, trackW, 8, 4);
        ctx.fill();

        const fillW = Math.max(0, Math.min(trackW, (st.score / maxScore) * trackW));
        if (fillW > 0) {
          ctx.fillStyle = st.color;
          this.roundRectPath(ctx, trackX, trackY, fillW, 8, 4);
          ctx.fill();
        }

        const suicideRate =
          st.deaths > 0 ? `${((st.suicides / st.deaths) * 100).toFixed(0)}%` : '0%';
        ctx.fillStyle = '#52525b';
        ctx.font = '600 11.5px ui-sans-serif, system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(`${st.wins}胜 ${st.draws}平`, card.x + 10, card.y + 74);
        ctx.textAlign = 'right';
        ctx.fillText(`${st.kills}杀 · 自杀${suicideRate}`, card.x + card.w - 10, card.y + 74);
      } else {
        // 7~12 模型紧凑双排卡片
        ctx.fillStyle = '#52525b';
        ctx.font = '800 10.5px ui-monospace, monospace';
        ctx.textAlign = 'left';
        ctx.fillText(`#${rank}`, card.x + 8, card.y + 15);

        ctx.fillStyle = st.color;
        ctx.strokeStyle = '#18181b';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(card.x + 29, card.y + 15, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#18181b';
        ctx.font = '800 12px ui-sans-serif, system-ui, sans-serif';
        ctx.fillText(this.truncateText(ctx, st.name, card.w - 88), card.x + 37, card.y + 15);

        ctx.font = '900 14.5px ui-monospace, monospace';
        ctx.textAlign = 'right';
        ctx.fillText(st.score.toFixed(1), card.x + card.w - 8, card.y + 15);

        const trackX = card.x + 8;
        const trackY = card.y + 29;
        const trackW = card.w - 16;
        ctx.fillStyle = '#e2e8f0';
        this.roundRectPath(ctx, trackX, trackY, trackW, 4, 2);
        ctx.fill();
        const fillW = Math.max(0, Math.min(trackW, (st.score / maxScore) * trackW));
        if (fillW > 0) {
          ctx.fillStyle = st.color;
          this.roundRectPath(ctx, trackX, trackY, fillW, 4, 2);
          ctx.fill();
        }

        ctx.fillStyle = '#52525b';
        ctx.font = '600 10px ui-sans-serif, system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(`${st.wins}胜${st.draws}平 · ${st.kills}杀`, card.x + 8, card.y + 39);
      }
    });
  }

  private drawPortraitScoreboard(
    ctx: CanvasRenderingContext2D,
    board: Rect,
    snapshot: ArenaSnapshot
  ): void {
    const stats = snapshot.stats;
    const rankOrder = this.computeRankOrder(stats);
    const sorted = [...stats].sort(
      (a, b) => rankOrder.indexOf(a.id) - rankOrder.indexOf(b.id)
    );
    const tankMap = new Map(snapshot.tanks.map((t) => [t.id, t]));
    const maxScore = Math.max(1, ...stats.map((s) => s.score));

    const count = sorted.length;
    const gap = count > 7 ? 6 : 10;
    const cardH = Math.floor((board.h - gap * (count - 1)) / count);
    const compact = cardH < 78;

    sorted.forEach((st, idx) => {
      const cy = board.y + idx * (cardH + gap);
      const card: Rect = { x: board.x, y: cy, w: board.w, h: cardH };
      const rank = idx + 1;
      const isLeader = rank === 1 && st.score > 0;
      const tank = tankMap.get(st.id);

      this.drawCard(
        ctx,
        card,
        '#ffffff',
        isLeader ? st.color : '#18181b',
        isLeader ? 2.5 : 1.8,
        compact ? 7 : 10
      );

      ctx.textBaseline = 'middle';

      if (compact) {
        const midY = card.y + card.h * 0.44;
        ctx.fillStyle = rank === 1 ? '#18181b' : '#f1f5f9';
        this.roundRectPath(ctx, card.x + 10, midY - 11, 28, 22, 5);
        ctx.fill();
        ctx.fillStyle = rank === 1 ? '#ffffff' : '#18181b';
        ctx.font = '900 12px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`#${rank}`, card.x + 24, midY);

        ctx.fillStyle = st.color;
        ctx.strokeStyle = '#18181b';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(card.x + 52, midY, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#18181b';
        ctx.font = '800 15px ui-sans-serif, system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(this.truncateText(ctx, st.name, 140), card.x + 64, midY);

        if (tank) {
          this.drawStatusBadge(
            ctx,
            card.x + 210,
            midY - 9,
            42,
            18,
            tank.alive ? '存活' : '阵亡',
            tank.alive ? '#dcfce7' : '#e2e8f0',
            tank.alive ? '#166534' : '#475569'
          );
        }

        ctx.fillStyle = '#52525b';
        ctx.font = '700 12px ui-sans-serif, system-ui, sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(`${st.wins}胜 ${st.kills}杀`, card.x + card.w - 110, midY);

        ctx.fillStyle = '#18181b';
        ctx.font = '900 17px ui-monospace, monospace';
        ctx.fillText(`${st.score.toFixed(1)} 分`, card.x + card.w - 12, midY);

        const barY = card.y + card.h - 10;
        const trackX = card.x + 10;
        const trackW = card.w - 20;
        ctx.fillStyle = '#e2e8f0';
        this.roundRectPath(ctx, trackX, barY, trackW, 5, 2.5);
        ctx.fill();
        const fillW = Math.max(0, Math.min(trackW, (st.score / maxScore) * trackW));
        if (fillW > 0) {
          ctx.fillStyle = st.color;
          this.roundRectPath(ctx, trackX, barY, fillW, 5, 2.5);
          ctx.fill();
        }
        return;
      }

      const topRowY = card.y + Math.min(34, card.h * 0.34);

      // 排名徽章
      ctx.fillStyle = rank === 1 ? '#18181b' : '#f1f5f9';
      this.roundRectPath(ctx, card.x + 14, topRowY - 14, 34, 28, 6);
      ctx.fill();
      ctx.fillStyle = rank === 1 ? '#ffffff' : '#18181b';
      ctx.font = '900 14px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`#${rank}`, card.x + 31, topRowY);

      // 色点与名称
      ctx.fillStyle = st.color;
      ctx.strokeStyle = '#18181b';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(card.x + 66, topRowY, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#18181b';
      ctx.font = '800 18px ui-sans-serif, system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(st.name, card.x + 82, topRowY);

      // 存活状态徽章
      if (tank) {
        this.drawStatusBadge(
          ctx,
          card.x + 210,
          topRowY - 11,
          50,
          22,
          tank.alive ? '存活' : '阵亡',
          tank.alive ? '#dcfce7' : '#e2e8f0',
          tank.alive ? '#166534' : '#475569'
        );
      }

      // 分数大字
      ctx.fillStyle = '#18181b';
      ctx.font = '900 24px ui-monospace, monospace';
      ctx.textAlign = 'right';
      ctx.fillText(`${st.score.toFixed(1)} 分`, card.x + card.w - 16, topRowY);

      // 进度条与战绩
      const barY = card.y + card.h * 0.62;
      const trackX = card.x + 14;
      const trackW = card.w - 28;
      ctx.fillStyle = '#e2e8f0';
      this.roundRectPath(ctx, trackX, barY, trackW, 9, 4.5);
      ctx.fill();

      const fillW = Math.max(0, Math.min(trackW, (st.score / maxScore) * trackW));
      if (fillW > 0) {
        ctx.fillStyle = st.color;
        this.roundRectPath(ctx, trackX, barY, fillW, 9, 4.5);
        ctx.fill();
      }

      const suicideRate =
        st.deaths > 0 ? `${((st.suicides / st.deaths) * 100).toFixed(0)}%` : '0%';
      const bottomY = card.y + card.h * 0.84;
      ctx.fillStyle = '#52525b';
      ctx.font = '700 13px ui-sans-serif, system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(
        `${st.wins} 胜 · ${st.draws} 平 · 本局 ${tank?.killsThisRound ?? 0} 杀`,
        card.x + 14,
        bottomY
      );
      ctx.textAlign = 'right';
      ctx.fillText(
        `总击杀 ${st.kills} · 反弹杀 ${st.ricochetKills} · 自杀率 ${suicideRate}`,
        card.x + card.w - 14,
        bottomY
      );
    });
  }

  private drawSeriesFinaleOverlay(
    ctx: CanvasRenderingContext2D,
    arenaCard: Rect,
    snapshot: ArenaSnapshot
  ): void {
    const sorted = [...snapshot.stats].sort(
      (a, b) => b.score - a.score || b.wins - a.wins || b.kills - a.kills
    );
    const champ = sorted[0];
    const rowStep = sorted.length <= 6 ? 32 : 24;
    const boxW = Math.min(560, arenaCard.w - 32);
    const boxH = Math.min(arenaCard.h - 24, 114 + sorted.length * rowStep);
    const box: Rect = {
      x: arenaCard.x + (arenaCard.w - boxW) / 2,
      y: arenaCard.y + (arenaCard.h - boxH) / 2,
      w: boxW,
      h: boxH,
    };

    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
    this.roundRectPath(ctx, arenaCard.x, arenaCard.y, arenaCard.w, arenaCard.h, 10);
    ctx.fill();

    this.drawCard(ctx, box, '#ffffff', champ?.color ?? '#18181b', 3.5, 12);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#18181b';
    ctx.font = '900 20px ui-sans-serif, system-ui, sans-serif';
    ctx.fillText(`${snapshot.totalRounds} 局连战总榜冠军`, box.x + box.w / 2, box.y + 30);

    if (champ) {
      ctx.fillStyle = champ.color;
      ctx.font = '900 26px ui-sans-serif, system-ui, sans-serif';
      ctx.fillText(
        `${champ.name} · ${champ.score.toFixed(1)} 分`,
        box.x + box.w / 2,
        box.y + 64
      );
    }

    sorted.forEach((s, idx) => {
      const ry = box.y + 104 + idx * rowStep;
      if (ry + 14 > box.y + box.h - 8) return;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#18181b';
      ctx.font = `800 ${sorted.length > 7 ? 12.5 : 14}px ui-sans-serif, system-ui, sans-serif`;
      ctx.fillText(`#${idx + 1}  ${s.name}`, box.x + 26, ry);

      ctx.textAlign = 'right';
      ctx.font = `700 ${sorted.length > 7 ? 12 : 13}px ui-monospace, monospace`;
      ctx.fillStyle = '#3f3f46';
      ctx.fillText(
        `${s.score.toFixed(1)}分 | ${s.wins}胜 ${s.draws}平 | ${s.kills}杀`,
        box.x + box.w - 26,
        ry
      );
    });
    ctx.restore();
  }

  private computeRankOrder(stats: readonly BotStats[]): string[] {
    return [...stats]
      .sort((a, b) => b.score - a.score || b.wins - a.wins || b.kills - a.kills)
      .map((s) => s.id);
  }

  private drawCard(
    ctx: CanvasRenderingContext2D,
    r: Rect,
    fill: string,
    stroke: string,
    lineWidth: number,
    radius: number
  ): void {
    ctx.save();
    ctx.fillStyle = fill;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    this.roundRectPath(ctx, r.x, r.y, r.w, r.h, radius);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private drawPill(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    text: string,
    bg: string,
    fg: string
  ): void {
    this.drawCard(ctx, { x, y, w, h }, bg, '#18181b', 1.8, 6);
    ctx.fillStyle = fg;
    ctx.font = '800 12.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x + w / 2, y + h / 2 + 0.5);
  }

  private drawStatusBadge(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    text: string,
    bg: string,
    fg: string
  ): void {
    ctx.save();
    ctx.fillStyle = bg;
    this.roundRectPath(ctx, x, y, w, h, 4);
    ctx.fill();
    ctx.fillStyle = fg;
    ctx.font = '800 11px ui-sans-serif, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x + w / 2, y + h / 2 + 0.5);
    ctx.restore();
  }

  private truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
    if (ctx.measureText(text).width <= maxWidth) return text;
    let out = text;
    while (out.length > 2 && ctx.measureText(`${out}…`).width > maxWidth) {
      out = out.slice(0, -1);
    }
    return `${out}…`;
  }

  private roundRectPath(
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
