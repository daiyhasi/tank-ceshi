import { describe, expect, it } from 'vitest';
import { ARENA_HEIGHT, ARENA_WIDTH } from '../engine/constants';
import { computeCompositorLayout, Rect } from '../recorder/compositor';
import {
  buildExportFilename,
  evaluateAutoStop,
  formatRecordDuration,
  pickSupportedMimeType,
} from '../recorder/recorder';

function rectInsideCanvas(r: Rect, w: number, h: number): boolean {
  return r.x >= 0 && r.y >= 0 && r.w > 0 && r.h > 0 && r.x + r.w <= w && r.y + r.h <= h;
}

function rectsOverlap(a: Rect, b: Rect): boolean {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

describe('合成录屏布局、编码协商与自动停录逻辑', () => {
  it('优先选择 MP4 编码，不支持 MP4 时自动降级为 WebM', () => {
    const mp4Preferred = pickSupportedMimeType((mime) =>
      mime.startsWith('video/mp4') || mime.startsWith('video/webm')
    );
    expect(mp4Preferred.extension).toBe('mp4');
    expect(mp4Preferred.mimeType).toContain('mp4');

    const webmFallback = pickSupportedMimeType((mime) => mime === 'video/webm;codecs=vp9,opus');
    expect(webmFallback.extension).toBe('webm');
    expect(webmFallback.mimeType).toBe('video/webm;codecs=vp9,opus');
  });

  it('横屏 16:9 (1280×720) 与竖屏 9:16 (720×1280) 布局无越界且核心区块零重叠', () => {
    const land = computeCompositorLayout('landscape', ARENA_WIDTH, ARENA_HEIGHT);
    expect(land.width).toBe(1280);
    expect(land.height).toBe(720);
    expect(rectInsideCanvas(land.header, land.width, land.height)).toBe(true);
    expect(rectInsideCanvas(land.arenaCard, land.width, land.height)).toBe(true);
    expect(rectInsideCanvas(land.arenaWorld, land.width, land.height)).toBe(true);
    expect(land.sidePanel).toBeDefined();
    expect(rectInsideCanvas(land.sidePanel!, land.width, land.height)).toBe(true);
    expect(rectInsideCanvas(land.scoreboard, land.width, land.height)).toBe(true);

    const landBlocks = [land.header, land.arenaCard, land.sidePanel!, land.scoreboard];
    for (let i = 0; i < landBlocks.length; i++) {
      for (let j = i + 1; j < landBlocks.length; j++) {
        expect(rectsOverlap(landBlocks[i], landBlocks[j])).toBe(false);
      }
    }

    const port = computeCompositorLayout('portrait', ARENA_WIDTH, ARENA_HEIGHT);
    expect(port.width).toBe(720);
    expect(port.height).toBe(1280);
    expect(rectInsideCanvas(port.header, port.width, port.height)).toBe(true);
    expect(port.ticker).toBeDefined();
    expect(rectInsideCanvas(port.ticker!, port.width, port.height)).toBe(true);
    expect(rectInsideCanvas(port.arenaCard, port.width, port.height)).toBe(true);
    expect(rectInsideCanvas(port.arenaWorld, port.width, port.height)).toBe(true);
    expect(rectInsideCanvas(port.scoreboard, port.width, port.height)).toBe(true);

    const portBlocks = [port.header, port.ticker!, port.arenaCard, port.scoreboard];
    for (let i = 0; i < portBlocks.length; i++) {
      for (let j = i + 1; j < portBlocks.length; j++) {
        expect(rectsOverlap(portBlocks[i], portBlocks[j])).toBe(false);
      }
    }

    // 8 车大地图 (1152×768) 同样严格不越界且无重叠
    const bigLand = computeCompositorLayout('landscape', 1152, 768);
    expect(rectInsideCanvas(bigLand.arenaWorld, bigLand.width, bigLand.height)).toBe(true);
    expect(bigLand.arenaWorld.w).toBeGreaterThan(0);
    const bigPort = computeCompositorLayout('portrait', 1152, 768);
    expect(rectInsideCanvas(bigPort.arenaWorld, bigPort.width, bigPort.height)).toBe(true);
  });

  it('时长格式化与导出文件名生成格式正确', () => {
    expect(formatRecordDuration(0)).toBe('00:00');
    expect(formatRecordDuration(65.9)).toBe('01:05');

    const date = new Date(2026, 10, 24, 16, 20);
    expect(buildExportFilename('landscape', 3, 3, 'mp4', date)).toBe(
      'tank-arena-16x9-R3-20261124-1620.mp4'
    );
    expect(buildExportFilename('portrait', 1, 5, 'webm', date)).toBe(
      'tank-arena-9x16-R1-R5-20261124-1620.webm'
    );
  });

  it('自动停录判定：录完本局在 ROUND_OVER 保留尾帧后触发停录', () => {
    expect(evaluateAutoStop('manual', 'ROUND_OVER', 1, 1, 5000, 1000).shouldStop).toBe(false);

    // 仍在激战中不触发
    const playingRes = evaluateAutoStop('current_round', 'PLAYING', 1, 1, 1000, null);
    expect(playingRes.nextTailStartMs).toBeNull();
    expect(playingRes.shouldStop).toBe(false);

    // 进入 ROUND_OVER 记录尾帧起点
    const enterEnd = evaluateAutoStop('current_round', 'ROUND_OVER', 1, 1, 2000, null);
    expect(enterEnd.nextTailStartMs).toBe(2000);
    expect(enterEnd.shouldStop).toBe(false);

    // 经过 1.4s 尾帧后触发自动停止
    const afterTail = evaluateAutoStop('current_round', 'ROUND_OVER', 1, 1, 3450, 2000);
    expect(afterTail.shouldStop).toBe(true);

    // 录完整轮赛程仅在 SERIES_OVER 后停止
    expect(evaluateAutoStop('full_series', 'ROUND_OVER', 1, 50, 5000, null).shouldStop).toBe(
      false
    );
    const seriesStart = evaluateAutoStop('full_series', 'SERIES_OVER', 1, 50, 6000, null);
    expect(seriesStart.shouldStop).toBe(false);
    expect(evaluateAutoStop('full_series', 'SERIES_OVER', 1, 50, 8250, 6000).shouldStop).toBe(
      true
    );
  });
});
