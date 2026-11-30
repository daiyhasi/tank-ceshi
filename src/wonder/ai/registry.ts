import builtinBotSource from './builtinBot.js?raw';
import { CompileWonderBotResult, compileWonderBotSource } from './compiler';
import { WonderBotRunner } from './runner';
import { WonderBotScoreRecord } from './types';

export interface WonderBotEntry {
  id: string;
  name: string;
  color: string;
  source: string;
  isBuiltIn: boolean;
  isCustomModel?: boolean;
  isCustomized: boolean;
  compileResult: CompileWonderBotResult;
  record: WonderBotScoreRecord;
}

export const WONDER_BOT_COLORS = [
  '#ef4444',
  '#38bdf8',
  '#f59e0b',
  '#4ade80',
  '#c084fc',
  '#ec4899',
  '#14b8a6',
  '#f97316',
] as const;

export const MAX_WONDER_BOT_SLOTS = 12;

export const WONDER_STARTER_BOT_SOURCE = `/**
 * Switch 惊奇大模型 AI 起点模板
 * 粘贴外部大模型生成的 decide(state, memory) 函数以参与全 4 关打榜
 */
function decide(state, memory) {
  const { mario, localGrid, localStartCol, tileSize, enemies, movingPipes } = state;
  const isSolid = (t) => t === 1 || t === 2 || t === 3 || t === 4 || t === 5 || (t >= 7 && t <= 10);
  const tileAt = (c, r) => {
    if (r < 0 || r >= state.levelRows) return 0;
    const lc = c - localStartCol;
    return lc >= 0 && lc < 21 ? localGrid[r][lc] : 0;
  };
  const col = Math.floor((mario.x + mario.w * 0.5) / tileSize);
  const footRow = Math.floor((mario.y + mario.h + 2) / tileSize);

  const wallAhead = isSolid(tileAt(col + 1, footRow - 1)) || isSolid(tileAt(col + 2, footRow - 1));
  let pitAhead = true;
  for (let r = footRow; r < state.levelRows; r++) {
    const t = tileAt(col + 1, r);
    if (isSolid(t) || t === 13) { pitAhead = false; break; }
  }
  const enemyAhead = enemies.some((e) => e.x > mario.x && e.x - mario.x < 96);
  const needJump = wallAhead || pitAhead || enemyAhead || movingPipes.length > 0 && pitAhead;
  const shouldGlide = state.badge === 'parachute' && !mario.onGround && mario.vy > 0 && pitAhead;
  const jump = mario.onGround ? (!memory.prevJump && needJump) : (mario.vy < 0 || shouldGlide);
  memory.prevJump = jump;

  return {
    left: false,
    right: true,
    down: false,
    jump,
    run: true,
    action: mario.power === 'elephant' && enemyAhead,
    debug: { label: shouldGlide ? '帽子滑翔' : '基础跑图', targetX: mario.x + 80, targetY: mario.y },
  };
}`;

const STORAGE_KEY = 'wonder_mario_bots_v1';

interface PersistedPayload {
  activeId: string;
  entries: Array<{
    id: string;
    name: string;
    color: string;
    source: string;
    isBuiltIn?: boolean;
    isCustomModel?: boolean;
    isCustomized?: boolean;
    record: WonderBotScoreRecord;
  }>;
}

const DEFAULT_PRESET_SLOTS = [
  { id: 'builtin', name: '内置惊奇AI', color: '#38bdf8', source: builtinBotSource, isBuiltIn: true },
  { id: 'gpt', name: 'GPT', color: '#10b981', source: WONDER_STARTER_BOT_SOURCE, isBuiltIn: false },
  { id: 'claude', name: 'Claude', color: '#f97316', source: WONDER_STARTER_BOT_SOURCE, isBuiltIn: false },
  { id: 'gemini', name: 'Gemini', color: '#818cf8', source: WONDER_STARTER_BOT_SOURCE, isBuiltIn: false },
  { id: 'deepseek', name: 'DeepSeek', color: '#06b6d4', source: WONDER_STARTER_BOT_SOURCE, isBuiltIn: false },
  { id: 'doubao', name: '豆包', color: '#ec4899', source: WONDER_STARTER_BOT_SOURCE, isBuiltIn: false },
];

function emptyRecord(): WonderBotScoreRecord {
  return {
    bestWorld: 'W1-1',
    bestProgressPct: 0,
    bestScore: 0,
    clearedAll: false,
    bestTimeUsed: null,
    runs: 0,
  };
}

function getWorldRankIndex(label: string): number {
  if (label.startsWith('SP-1')) return 3;
  if (label.startsWith('W4-1')) return 2;
  if (label.startsWith('W1-2')) return 1;
  return 0;
}

/**
 * Switch 惊奇版多大模型脚本注册表与 localStorage 榜单管理器
 */
export class WonderBotRegistry {
  private entries: WonderBotEntry[] = [];
  private activeId = 'builtin';

  constructor(private readonly runner: WonderBotRunner) {
    this.initRoster();
  }

  private initRoster(): void {
    const saved = this.loadFromStorage();
    if (saved && saved.entries.length > 0) {
      this.entries = saved.entries.map((item) => {
        const useBuiltin = item.id === 'builtin' && !item.isCustomized;
        const src = useBuiltin ? builtinBotSource : item.source;
        return {
          id: item.id,
          name: item.name,
          color: item.color,
          source: src,
          isBuiltIn: Boolean(item.isBuiltIn ?? item.id === 'builtin'),
          isCustomModel: Boolean(item.isCustomModel),
          isCustomized: Boolean(item.isCustomized),
          compileResult: compileWonderBotSource(src),
          record: item.record ?? emptyRecord(),
        };
      });
      this.activeId = this.entries.some((e) => e.id === saved.activeId)
        ? saved.activeId
        : this.entries[0].id;
    } else {
      this.entries = DEFAULT_PRESET_SLOTS.map((p) => ({
        id: p.id,
        name: p.name,
        color: p.color,
        source: p.source,
        isBuiltIn: p.isBuiltIn,
        isCustomModel: false,
        isCustomized: false,
        compileResult: compileWonderBotSource(p.source),
        record: emptyRecord(),
      }));
      this.activeId = 'builtin';
    }
    this.syncActiveToRunner();
  }

  private loadFromStorage(): PersistedPayload | null {
    try {
      if (typeof localStorage === 'undefined') return null;
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      return JSON.parse(raw) as PersistedPayload;
    } catch {
      return null;
    }
  }

  private saveToStorage(): void {
    try {
      if (typeof localStorage === 'undefined') return;
      const payload: PersistedPayload = {
        activeId: this.activeId,
        entries: this.entries.map((e) => ({
          id: e.id,
          name: e.name,
          color: e.color,
          source: e.source,
          isBuiltIn: e.isBuiltIn,
          isCustomModel: e.isCustomModel,
          isCustomized: e.isCustomized,
          record: e.record,
        })),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // 忽略存储配额限制
    }
  }

  getAll(): WonderBotEntry[] {
    return this.entries;
  }

  getActiveId(): string {
    return this.activeId;
  }

  getActiveEntry(): WonderBotEntry {
    return this.entries.find((e) => e.id === this.activeId) ?? this.entries[0];
  }

  selectSlot(id: string): boolean {
    if (!this.entries.some((e) => e.id === id)) return false;
    this.activeId = id;
    this.syncActiveToRunner();
    this.saveToStorage();
    return true;
  }

  private syncActiveToRunner(): void {
    const active = this.getActiveEntry();
    this.runner.setBot(active.id, active.name, active.compileResult.ok ? active.compileResult.fn! : null);
  }

  applySource(id: string, source: string): CompileWonderBotResult {
    const entry = this.entries.find((e) => e.id === id);
    if (!entry) return { ok: false, error: '未找到指定模型槽位' };
    const compileResult = compileWonderBotSource(source);
    if (!compileResult.ok) return compileResult;
    entry.source = source;
    entry.isCustomized = true;
    entry.compileResult = compileResult;
    if (entry.id === this.activeId) this.syncActiveToRunner();
    this.saveToStorage();
    return compileResult;
  }

  updateSlotMeta(id: string, meta: { name?: string; color?: string }): boolean {
    const entry = this.entries.find((e) => e.id === id);
    if (!entry) return false;
    if (meta.name?.trim()) entry.name = meta.name.trim().slice(0, 18);
    if (meta.color?.trim()) entry.color = meta.color.trim();
    if (entry.id === this.activeId) this.syncActiveToRunner();
    this.saveToStorage();
    return true;
  }

  pickNextAvailableColor(): string {
    const used = new Set(this.entries.map((e) => e.color.toLowerCase()));
    return WONDER_BOT_COLORS.find((c) => !used.has(c.toLowerCase())) ?? WONDER_BOT_COLORS[this.entries.length % WONDER_BOT_COLORS.length];
  }

  addBot(input: { name: string; color?: string; source?: string }): {
    ok: boolean;
    entry?: WonderBotEntry;
    error?: string;
  } {
    if (this.entries.length >= MAX_WONDER_BOT_SLOTS) {
      return { ok: false, error: `最多支持 ${MAX_WONDER_BOT_SLOTS} 个参赛模型槽位。` };
    }
    const cleanName = input.name.trim().slice(0, 18);
    if (!cleanName) return { ok: false, error: '请输入模型名称（例如 Kimi / Qwen）。' };
    if (this.entries.some((e) => e.name.toLowerCase() === cleanName.toLowerCase())) {
      return { ok: false, error: `已存在同名模型「${cleanName}」。` };
    }
    const source = input.source?.trim() ? input.source : WONDER_STARTER_BOT_SOURCE;
    const compileResult = compileWonderBotSource(source);
    if (!compileResult.ok) return { ok: false, error: compileResult.error };

    const slug = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'custom';
    const entry: WonderBotEntry = {
      id: `${slug}-${Date.now().toString(36)}`,
      name: cleanName,
      color: input.color?.trim() || this.pickNextAvailableColor(),
      source,
      isBuiltIn: false,
      isCustomModel: true,
      isCustomized: true,
      compileResult,
      record: emptyRecord(),
    };
    this.entries.push(entry);
    this.activeId = entry.id;
    this.syncActiveToRunner();
    this.saveToStorage();
    return { ok: true, entry };
  }

  removeBot(id: string): { ok: boolean; error?: string } {
    const idx = this.entries.findIndex((e) => e.id === id);
    if (idx === -1) return { ok: false, error: '未找到指定模型' };
    if (this.entries[idx].isBuiltIn) return { ok: false, error: '内置惊奇 AI 为全关基准，不支持移除。' };
    this.entries.splice(idx, 1);
    if (this.activeId === id) {
      this.activeId = this.entries[0]?.id ?? 'builtin';
      this.syncActiveToRunner();
    }
    this.saveToStorage();
    return { ok: true };
  }

  resetSlotToDefault(id: string): CompileWonderBotResult {
    const entry = this.entries.find((e) => e.id === id);
    if (!entry) return { ok: false, error: '未找到指定模型槽位' };
    const preset = DEFAULT_PRESET_SLOTS.find((p) => p.id === id);
    const defaultSrc = preset ? preset.source : WONDER_STARTER_BOT_SOURCE;
    entry.source = defaultSrc;
    entry.isCustomized = false;
    entry.compileResult = compileWonderBotSource(defaultSrc);
    if (entry.id === this.activeId) this.syncActiveToRunner();
    this.saveToStorage();
    return entry.compileResult;
  }

  resetRosterToDefault(): void {
    this.entries = DEFAULT_PRESET_SLOTS.map((p) => ({
      id: p.id,
      name: p.name,
      color: p.color,
      source: p.source,
      isBuiltIn: p.isBuiltIn,
      isCustomModel: false,
      isCustomized: false,
      compileResult: compileWonderBotSource(p.source),
      record: emptyRecord(),
    }));
    this.activeId = 'builtin';
    this.syncActiveToRunner();
    this.saveToStorage();
  }

  recordRunProgress(opts: {
    id: string;
    worldLabel: string;
    progressPct: number;
    score: number;
    clearedAll: boolean;
    timeUsedSec: number | null;
    finishedRun: boolean;
  }): void {
    const entry = this.entries.find((e) => e.id === opts.id);
    if (!entry) return;
    const rec = entry.record;
    if (opts.score > rec.bestScore) rec.bestScore = opts.score;

    if (opts.clearedAll) {
      rec.clearedAll = true;
      rec.bestWorld = '全3关通关';
      rec.bestProgressPct = 100;
      if (opts.timeUsedSec !== null && (rec.bestTimeUsed === null || opts.timeUsedSec < rec.bestTimeUsed)) {
        rec.bestTimeUsed = opts.timeUsedSec;
      }
    } else if (!rec.clearedAll) {
      const nextRank = getWorldRankIndex(opts.worldLabel);
      const curRank = getWorldRankIndex(rec.bestWorld);
      if (nextRank > curRank || (nextRank === curRank && opts.progressPct > rec.bestProgressPct)) {
        rec.bestWorld = opts.worldLabel;
        rec.bestProgressPct = opts.progressPct;
      }
    }

    if (opts.finishedRun) rec.runs += 1;
    this.saveToStorage();
  }
}
