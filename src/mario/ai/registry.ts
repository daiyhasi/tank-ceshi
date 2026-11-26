import builtinBotSource from './builtinBot.js?raw';
import { compileMarioBotSource, CompileMarioBotResult } from './compiler';
import { MarioBotRunner } from './runner';
import { MarioBotScoreRecord } from './types';

const STORAGE_KEY = 'mario_ai_bots_v1';

export const MAX_MARIO_BOT_SLOTS = 12;

export const MARIO_BOT_COLORS = [
  '#10a37f',
  '#d97757',
  '#4285f4',
  '#6366f1',
  '#ef4444',
  '#f59e0b',
  '#ec4899',
  '#06b6d4',
  '#84cc16',
  '#a855f7',
  '#14b8a6',
  '#f97316',
] as const;

export interface MarioBotSlotMeta {
  id: string;
  name: string;
  color: string;
  isBuiltIn: boolean;
}

export const MARIO_AI_SLOTS: readonly MarioBotSlotMeta[] = [
  { id: 'builtin', name: '内置通关AI', color: '#16a34a', isBuiltIn: true },
  { id: 'gpt', name: 'GPT', color: '#10a37f', isBuiltIn: false },
  { id: 'claude', name: 'Claude', color: '#d97757', isBuiltIn: false },
  { id: 'gemini', name: 'Gemini', color: '#4285f4', isBuiltIn: false },
  { id: 'deepseek', name: 'DeepSeek', color: '#6366f1', isBuiltIn: false },
  { id: 'doubao', name: '豆包', color: '#ef4444', isBuiltIn: false },
];

/** 外部模型槽位初始模板：极简自动向右跳跃起点，方便直接替换为大模型生成代码 */
export const MARIO_STARTER_BOT_SOURCE = `/**
 * 外部大模型打榜槽位起点模板（可点击「复制马里奥 AI 提示词」让大模型重写此代码）
 */
function decide(state, memory) {
  const { mario, localGrid, localStartCol, tileSize, enemies } = state;
  const solid = (t) => t === 1 || t === 2 || t === 3 || t === 4 || t === 5 || (t >= 7 && t <= 10);
  const col = Math.floor((mario.x + mario.w / 2) / tileSize);
  const footRow = Math.min(14, Math.floor((mario.y + mario.h + 1) / tileSize));
  const at = (c, r) => (r >= 0 && r < 15 && c - localStartCol >= 0 && c - localStartCol < 17)
    ? localGrid[r][c - localStartCol]
    : 0;

  const pitAhead = !solid(at(col + 1, 13)) && !solid(at(col + 1, 14));
  const wallAhead = solid(at(col + 1, Math.max(3, footRow - 1)));
  const enemyNear = enemies.some((e) => e.x > mario.x && e.x - mario.x < 44);
  const wantJump = mario.onGround && !memory.prevJump && (pitAhead || wallAhead || enemyNear);

  if (wantJump) memory.hold = 15;
  const jump = wantJump || (!mario.onGround && (memory.hold || 0) > 0 && mario.vy < 0);
  if (!mario.onGround && memory.hold > 0) memory.hold -= 1;
  memory.prevJump = jump;

  return {
    left: false,
    right: true,
    down: false,
    jump,
    run: true,
    shoot: mario.power === 'fire' && enemyNear,
    debug: { label: wantJump ? '起跳' : '奔跑' },
  };
}
`;

export interface MarioBotEntry {
  id: string;
  name: string;
  color: string;
  /** 是否为系统不可删除的内置通关基准（仅 builtin 为 true） */
  isBuiltIn: boolean;
  /** 是否属于初始预置的 6 个系统槽位 */
  isPresetBuiltIn: boolean;
  /** 是否为用户动态新增的自定义模型 */
  isCustomModel: boolean;
  defaultSource: string;
  source: string;
  isCustomized: boolean;
  compileResult: CompileMarioBotResult;
  record: MarioBotScoreRecord;
}

interface PersistedCustomSlot {
  id: string;
  name: string;
  color: string;
}

interface PersistedMarioBotData {
  activeId?: string;
  sources?: Record<string, string>;
  records?: Record<string, MarioBotScoreRecord>;
  customSlots?: PersistedCustomSlot[];
  metaOverrides?: Record<string, { name?: string; color?: string }>;
}

function getWorldRankIndex(bestWorld: string): number {
  if (bestWorld.startsWith('8-3') || bestWorld.includes('全5关')) return 4;
  if (bestWorld.startsWith('8-1')) return 3;
  if (bestWorld.startsWith('1-4')) return 2;
  if (bestWorld.startsWith('1-2')) return 1;
  return 0;
}

function emptyRecord(): MarioBotScoreRecord {
  return {
    bestWorld: '1-1',
    bestProgressPct: 0,
    bestScore: 0,
    clearedAll: false,
    bestTimeUsed: null,
    runs: 0,
  };
}

function readPersisted(): PersistedMarioBotData {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writePersisted(activeId: string, entries: MarioBotEntry[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    const sources: Record<string, string> = {};
    const records: Record<string, MarioBotScoreRecord> = {};
    const customSlots: PersistedCustomSlot[] = [];
    const metaOverrides: Record<string, { name?: string; color?: string }> = {};

    for (const e of entries) {
      if (e.isCustomized || e.source !== e.defaultSource) {
        sources[e.id] = e.source;
      }
      records[e.id] = e.record;

      if (e.isCustomModel) {
        customSlots.push({ id: e.id, name: e.name, color: e.color });
      } else {
        const preset = MARIO_AI_SLOTS.find((s) => s.id === e.id);
        if (preset && (e.name !== preset.name || e.color !== preset.color)) {
          metaOverrides[e.id] = { name: e.name, color: e.color };
        }
      }
    }

    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ activeId, sources, records, customSlots, metaOverrides })
    );
  } catch {
    // 忽略存储异常
  }
}

/**
 * 马里奥 AI 脚本与战绩打榜管理器
 */
export class MarioBotRegistry {
  private entries: MarioBotEntry[];
  private activeId: string;
  private runner: MarioBotRunner;

  constructor(runner: MarioBotRunner) {
    this.runner = runner;
    const saved = readPersisted();

    const presetEntries: MarioBotEntry[] = MARIO_AI_SLOTS.map((slot) => {
      const defSource = slot.isBuiltIn ? builtinBotSource : MARIO_STARTER_BOT_SOURCE;
      const customSrc = saved.sources?.[slot.id];
      const source = typeof customSrc === 'string' && customSrc.trim() ? customSrc : defSource;
      const meta = saved.metaOverrides?.[slot.id];
      const name = meta?.name?.trim() ? meta.name.trim().slice(0, 18) : slot.name;
      const color = meta?.color?.trim() ? meta.color.trim() : slot.color;
      const record: MarioBotScoreRecord = saved.records?.[slot.id]
        ? { ...emptyRecord(), ...saved.records[slot.id] }
        : emptyRecord();

      return {
        id: slot.id,
        name,
        color,
        isBuiltIn: slot.isBuiltIn,
        isPresetBuiltIn: true,
        isCustomModel: false,
        defaultSource: defSource,
        source,
        isCustomized: source !== defSource,
        compileResult: compileMarioBotSource(source),
        record,
      };
    });

    const customEntries: MarioBotEntry[] = [];
    if (Array.isArray(saved.customSlots)) {
      for (const cs of saved.customSlots) {
        if (!cs || typeof cs.id !== 'string' || !cs.id.trim()) continue;
        if (presetEntries.some((p) => p.id === cs.id) || customEntries.some((c) => c.id === cs.id)) {
          continue;
        }
        const customSrc = saved.sources?.[cs.id];
        const source =
          typeof customSrc === 'string' && customSrc.trim()
            ? customSrc
            : MARIO_STARTER_BOT_SOURCE;
        const record: MarioBotScoreRecord = saved.records?.[cs.id]
          ? { ...emptyRecord(), ...saved.records[cs.id] }
          : emptyRecord();

        customEntries.push({
          id: cs.id,
          name: (cs.name || '自定义AI').trim().slice(0, 18),
          color: cs.color || '#06b6d4',
          isBuiltIn: false,
          isPresetBuiltIn: false,
          isCustomModel: true,
          defaultSource: MARIO_STARTER_BOT_SOURCE,
          source,
          isCustomized: source !== MARIO_STARTER_BOT_SOURCE,
          compileResult: compileMarioBotSource(source),
          record,
        });
      }
    }

    this.entries = [...presetEntries, ...customEntries].slice(0, MAX_MARIO_BOT_SLOTS);

    const wanted = saved.activeId;
    this.activeId = this.entries.some((e) => e.id === wanted) ? wanted! : 'builtin';
    this.syncActiveToRunner();
  }

  getAll(): MarioBotEntry[] {
    return this.entries.map((e) => ({ ...e, record: { ...e.record } }));
  }

  getActiveId(): string {
    return this.activeId;
  }

  getActiveEntry(): MarioBotEntry {
    return this.entries.find((e) => e.id === this.activeId) ?? this.entries[0];
  }

  selectSlot(id: string): boolean {
    if (!this.entries.some((e) => e.id === id)) return false;
    this.activeId = id;
    this.syncActiveToRunner();
    writePersisted(this.activeId, this.entries);
    return true;
  }

  /** 为新增模型挑选下一个未被占用的高区分度配色 */
  pickNextAvailableColor(): string {
    const used = new Set(this.entries.map((e) => e.color.toLowerCase()));
    const unused = MARIO_BOT_COLORS.find((c) => !used.has(c.toLowerCase()));
    return unused ?? MARIO_BOT_COLORS[this.entries.length % MARIO_BOT_COLORS.length];
  }

  /** 动态新增自定义大模型槽位 */
  addBot(params: {
    name: string;
    color?: string;
    source?: string;
  }): { ok: boolean; entry?: MarioBotEntry; error?: string } {
    if (this.entries.length >= MAX_MARIO_BOT_SLOTS) {
      return {
        ok: false,
        error: `最多支持 ${MAX_MARIO_BOT_SLOTS} 个模型槽位，请先移除部分模型。`,
      };
    }

    const cleanName = params.name.trim().slice(0, 18);
    if (!cleanName) {
      return { ok: false, error: '请输入新模型名称（例如 Qwen、Kimi、Grok）。' };
    }

    const source =
      params.source && params.source.trim() ? params.source : MARIO_STARTER_BOT_SOURCE;
    const compileResult = compileMarioBotSource(source);
    if (!compileResult.ok || !compileResult.fn) {
      return { ok: false, error: compileResult.error ?? '脚本编译未通过。' };
    }

    const slug =
      cleanName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '') || 'bot';
    let id = `custom_${slug}_${Date.now().toString(36)}`;
    let seq = 1;
    while (this.entries.some((e) => e.id === id)) {
      seq += 1;
      id = `custom_${slug}_${seq}`;
    }

    const color = params.color?.trim() || this.pickNextAvailableColor();
    const newEntry: MarioBotEntry = {
      id,
      name: cleanName,
      color,
      isBuiltIn: false,
      isPresetBuiltIn: false,
      isCustomModel: true,
      defaultSource: MARIO_STARTER_BOT_SOURCE,
      source,
      isCustomized: source !== MARIO_STARTER_BOT_SOURCE,
      compileResult,
      record: emptyRecord(),
    };

    this.entries.push(newEntry);
    this.activeId = newEntry.id;
    this.syncActiveToRunner();
    writePersisted(this.activeId, this.entries);

    return { ok: true, entry: { ...newEntry, record: { ...newEntry.record } } };
  }

  /** 修改模型显示名或标识色 */
  updateSlotMeta(id: string, meta: { name?: string; color?: string }): boolean {
    const entry = this.entries.find((e) => e.id === id);
    if (!entry) return false;

    if (typeof meta.name === 'string' && meta.name.trim()) {
      entry.name = meta.name.trim().slice(0, 18);
    }
    if (typeof meta.color === 'string' && meta.color.trim()) {
      entry.color = meta.color.trim();
    }

    if (this.activeId === id) {
      this.syncActiveToRunner();
    }
    writePersisted(this.activeId, this.entries);
    return true;
  }

  /** 移除自定义模型槽位（不可删除 builtin 内置基准） */
  removeBot(id: string): { ok: boolean; error?: string } {
    const entry = this.entries.find((e) => e.id === id);
    if (!entry) {
      return { ok: false, error: `未知槽位: ${id}` };
    }
    if (entry.id === 'builtin' || entry.isBuiltIn) {
      return { ok: false, error: '内置通关 AI 为参考基准，不可删除。' };
    }
    if (this.entries.length <= 1) {
      return { ok: false, error: '至少需保留一个模型槽位。' };
    }

    this.entries = this.entries.filter((e) => e.id !== id);
    if (this.activeId === id) {
      this.activeId = this.entries.some((e) => e.id === 'builtin')
        ? 'builtin'
        : this.entries[0].id;
      this.syncActiveToRunner();
    }
    writePersisted(this.activeId, this.entries);
    return { ok: true };
  }

  /** 恢复为默认 6 个预置槽位（移除自定义新增模型并还原预置元数据） */
  resetRosterToDefault(): void {
    const oldById = new Map(this.entries.map((e) => [e.id, e]));
    this.entries = MARIO_AI_SLOTS.map((slot) => {
      const defSource = slot.isBuiltIn ? builtinBotSource : MARIO_STARTER_BOT_SOURCE;
      const prev = oldById.get(slot.id);
      const source = prev ? prev.source : defSource;
      return {
        id: slot.id,
        name: slot.name,
        color: slot.color,
        isBuiltIn: slot.isBuiltIn,
        isPresetBuiltIn: true,
        isCustomModel: false,
        defaultSource: defSource,
        source,
        isCustomized: source !== defSource,
        compileResult: prev ? prev.compileResult : compileMarioBotSource(source),
        record: prev ? { ...prev.record } : emptyRecord(),
      };
    });

    if (!this.entries.some((e) => e.id === this.activeId)) {
      this.activeId = 'builtin';
    }
    this.syncActiveToRunner();
    writePersisted(this.activeId, this.entries);
  }

  applySource(id: string, newSource: string): CompileMarioBotResult {
    const entry = this.entries.find((e) => e.id === id);
    if (!entry) {
      return { ok: false, error: `未知槽位: ${id}` };
    }
    const res = compileMarioBotSource(newSource);
    if (!res.ok || !res.fn) {
      return res;
    }
    entry.source = newSource;
    entry.isCustomized = entry.source !== entry.defaultSource;
    entry.compileResult = res;
    if (this.activeId === id) {
      this.syncActiveToRunner();
    }
    writePersisted(this.activeId, this.entries);
    return res;
  }

  resetSlotToDefault(id: string): CompileMarioBotResult {
    const entry = this.entries.find((e) => e.id === id);
    if (!entry) {
      return { ok: false, error: `未知槽位: ${id}` };
    }
    entry.source = entry.defaultSource;
    entry.isCustomized = false;
    entry.compileResult = compileMarioBotSource(entry.source);
    if (this.activeId === id) {
      this.syncActiveToRunner();
    }
    writePersisted(this.activeId, this.entries);
    return entry.compileResult;
  }

  /** 更新当前槽位的历史最佳闯关战绩 */
  recordRunProgress(params: {
    id: string;
    worldLabel: string;
    levelIndex: number;
    progressPct: number;
    score: number;
    clearedAll: boolean;
    timeUsed: number | null;
    isRunEnd?: boolean;
  }): void {
    const entry = this.entries.find((e) => e.id === params.id);
    if (!entry) return;

    const r = entry.record;
    if (params.isRunEnd) {
      r.runs += 1;
    }

    const currRank = params.levelIndex * 100 + params.progressPct;
    const prevRank = (r.clearedAll ? 5 : getWorldRankIndex(r.bestWorld)) * 100 + r.bestProgressPct;
    if (currRank > prevRank || params.clearedAll) {
      r.bestWorld = params.clearedAll ? '全5关通关' : params.worldLabel;
      r.bestProgressPct = params.clearedAll ? 100 : Math.min(100, Math.round(params.progressPct));
    }
    if (params.score > r.bestScore) {
      r.bestScore = params.score;
    }
    if (params.clearedAll) {
      r.clearedAll = true;
      if (
        params.timeUsed !== null &&
        (r.bestTimeUsed === null || params.timeUsed < r.bestTimeUsed)
      ) {
        r.bestTimeUsed = Number(params.timeUsed.toFixed(1));
      }
    }

    writePersisted(this.activeId, this.entries);
  }

  private syncActiveToRunner(): void {
    const active = this.getActiveEntry();
    this.runner.setBot(
      active.id,
      active.name,
      active.compileResult.ok && active.compileResult.fn ? active.compileResult.fn : null,
      active.compileResult.error
    );
  }
}
