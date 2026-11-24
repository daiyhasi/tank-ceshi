import { ArenaEngine, ArenaFrameEvents } from './match';
import { FIXED_DT } from './constants';
import { ArenaSnapshot } from './types';

export type ArenaListener = (
  snapshot: ArenaSnapshot,
  events: ArenaFrameEvents[]
) => void;

/**
 * 浏览器端 60 FPS 固定步长仿真循环调度器
 * 负责累计真实时间 delta 并转换为精确的 FIXED_DT 物理步进，支持 0.5x ~ 16x 倍速
 */
export class ArenaLoopController {
  private engine: ArenaEngine;
  private rafId: number | null = null;
  private lastTimeMs = 0;
  private accumulator = 0;
  private listeners = new Set<ArenaListener>();

  private fpsCounter = 0;
  private fpsTimer = 0;
  private currentFps = 60;

  constructor(engine: ArenaEngine) {
    this.engine = engine;
  }

  subscribe(listener: ArenaListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  getFps(): number {
    return this.currentFps;
  }

  start(): void {
    if (this.rafId !== null) return;
    this.lastTimeMs = performance.now();
    const tickFrame = (now: number) => {
      const rawDt = Math.min(0.1, Math.max(0, (now - this.lastTimeMs) / 1000));
      this.lastTimeMs = now;

      this.fpsCounter += 1;
      this.fpsTimer += rawDt;
      if (this.fpsTimer >= 0.5) {
        this.currentFps = Math.round(this.fpsCounter / this.fpsTimer);
        this.fpsCounter = 0;
        this.fpsTimer = 0;
      }

      const frameEvents: ArenaFrameEvents[] = [];
      if (!this.engine.isPaused()) {
        const mult = this.engine.getSpeedMultiplier();
        this.accumulator += rawDt * mult;

        // 单渲染帧内最多追赶的子步数，极速 16x 下每帧约 16 步
        const maxSteps = Math.max(4, Math.ceil(mult * 3));
        let steps = 0;
        while (this.accumulator >= FIXED_DT && steps < maxSteps) {
          frameEvents.push(this.engine.step(FIXED_DT));
          this.accumulator -= FIXED_DT;
          steps += 1;
        }
        if (steps >= maxSteps) {
          this.accumulator = 0;
        }
      }

      const snapshot = this.engine.getSnapshot();
      for (const listener of this.listeners) {
        listener(snapshot, frameEvents);
      }

      this.rafId = requestAnimationFrame(tickFrame);
    };

    this.rafId = requestAnimationFrame(tickFrame);
  }

  stop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  /** 手动推送一帧渲染通知（例如在暂停状态下切换局次、调试视图或修改代码后） */
  notify(): void {
    const snapshot = this.engine.getSnapshot();
    for (const listener of this.listeners) {
      listener(snapshot, []);
    }
  }
}
