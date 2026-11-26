import './style.css';
import { copyToClipboard } from '../ui/clipboard';
import { MarioBotModal } from './ai/botModal';
import { buildMarioAiPrompt } from './ai/promptTemplate';
import { MarioBotRegistry } from './ai/registry';
import { MarioBotRunner } from './ai/runner';
import { MarioAudio } from './audio';
import { FIXED_DT, TILE } from './constants';
import { MarioEngine } from './engine';
import { MarioRenderer } from './renderer';
import { GameSnapshot, InputState } from './types';

function computeStageProgressPct(snap: GameSnapshot): number {
  const startX = 3 * TILE;
  const targetCol =
    snap.level.goalType === 'axe' ? (snap.level.axeCol ?? snap.level.flagCol) : snap.level.flagCol;
  const flagX = Math.max(startX + TILE, targetCol * TILE);
  const ratio = (snap.player.x - startX) / (flagX - startX);
  return Math.min(100, Math.max(0, Math.round(ratio * 100)));
}

function bootstrapMario(): void {
  const canvas = document.getElementById('mario-canvas') as HTMLCanvasElement;
  const audio = new MarioAudio();
  const engine = new MarioEngine(audio);
  const renderer = new MarioRenderer(canvas);

  const runner = new MarioBotRunner();
  const registry = new MarioBotRegistry(runner);

  const stageButtons = Array.from(
    document.querySelectorAll<HTMLButtonElement>('.fc-stage-switch [data-level]')
  );
  const btnRestart = document.getElementById('btn-mario-restart') as HTMLButtonElement;
  const btnPause = document.getElementById('btn-mario-pause') as HTMLButtonElement;
  const btnSound = document.getElementById('btn-mario-sound') as HTMLButtonElement;
  const btnStart = document.getElementById('btn-pad-start') as HTMLButtonElement;

  const btnAiToggle = document.getElementById('btn-mario-ai') as HTMLButtonElement;
  const selectBot = document.getElementById('select-mario-bot') as HTMLSelectElement;
  const speedGroupEl = document.getElementById('mario-speed-group') as HTMLElement;
  const btnAiDebug = document.getElementById('btn-mario-ai-debug') as HTMLButtonElement;
  const btnCopyPrompt = document.getElementById('btn-mario-copy-prompt') as HTMLButtonElement;
  const btnBotModal = document.getElementById('btn-mario-bot-modal') as HTMLButtonElement;
  const modalBackdropEl = document.getElementById('mario-modal-backdrop') as HTMLElement;
  const modalPanelEl = document.getElementById('mario-modal-panel') as HTMLElement;
  const toastEl = document.getElementById('mario-toast-banner') as HTMLElement;

  let aiEnabled = false;
  let speedMultiplier: 1 | 2 | 4 = 1;
  let showAiDebug = true;
  let aiRunTicks = 0;
  let toastTimer: number | null = null;
  let copyRestoreTimer: number | null = null;

  const showToast = (message: string, durationMs = 2600) => {
    toastEl.textContent = message;
    toastEl.classList.remove('hidden');
    if (toastTimer !== null) {
      window.clearTimeout(toastTimer);
    }
    toastTimer = window.setTimeout(() => {
      toastEl.classList.add('hidden');
      toastTimer = null;
    }, durationMs);
  };

  const resetAiEpisode = (resetClock = false) => {
    runner.resetEpisode();
    if (resetClock) {
      aiRunTicks = 0;
    }
  };

  const syncModelSelect = () => {
    const entries = registry.getAll();
    const activeId = registry.getActiveId();
    const signature = entries
      .map((e) => `${e.id}:${e.name}:${e.record.clearedAll ? '1' : '0'}`)
      .join('|');
    if (selectBot.dataset.sig !== signature) {
      selectBot.dataset.sig = signature;
      selectBot.innerHTML = '';
      for (const entry of entries) {
        const opt = document.createElement('option');
        opt.value = entry.id;
        opt.textContent = entry.record.clearedAll ? `${entry.name} 🏆` : entry.name;
        selectBot.appendChild(opt);
      }
    }
    if (selectBot.value !== activeId) {
      selectBot.value = activeId;
    }
  };

  const syncTopbar = () => {
    const snap = engine.getSnapshot();
    const activeEntry = registry.getActiveEntry();

    for (const btn of stageButtons) {
      const idx = Number(btn.dataset.level);
      btn.classList.toggle('active', snap.levelIndex === idx);
    }
    btnPause.textContent = snap.phase === 'PAUSED' ? '继续' : '暂停';
    btnPause.classList.toggle('is-active', snap.phase === 'PAUSED');
    btnSound.textContent = audio.isEnabled() ? '🔊 音效开' : '🔇 已静音';
    btnSound.classList.toggle('is-active', audio.isEnabled());

    btnAiToggle.classList.toggle('ai-on', aiEnabled);
    btnAiToggle.textContent = aiEnabled
      ? `🤖 托管中 (${activeEntry.name})`
      : '🤖 AI 托管';

    btnAiDebug.classList.toggle('is-active', showAiDebug);
    btnAiDebug.textContent = showAiDebug ? '👁 AI 视线开' : '👁 AI 视线关';

    speedGroupEl.querySelectorAll<HTMLButtonElement>('[data-speed]').forEach((btn) => {
      const val = Number(btn.dataset.speed);
      btn.classList.toggle('active', val === speedMultiplier);
    });

    syncModelSelect();
  };

  const activateAiAndStartIfNeeded = (forceRestartFromZero = false) => {
    audio.unlock();
    aiEnabled = true;
    const snap = engine.getSnapshot();
    if (
      forceRestartFromZero ||
      snap.phase === 'TITLE' ||
      snap.phase === 'GAME_OVER' ||
      snap.phase === 'VICTORY'
    ) {
      engine.startNewGame(forceRestartFromZero ? 0 : snap.levelIndex);
      resetAiEpisode(true);
    } else if (snap.phase === 'PAUSED') {
      engine.togglePause();
      resetAiEpisode(false);
    } else {
      resetAiEpisode(false);
    }
    syncTopbar();
  };

  const botModal = new MarioBotModal({
    backdropEl: modalBackdropEl,
    panelEl: modalPanelEl,
    registry,
    runner,
    onApplyAndRun: (slotId) => {
      const entry = registry.getAll().find((e) => e.id === slotId) ?? registry.getActiveEntry();
      activateAiAndStartIfNeeded(true);
      showToast(`已切换并启动「${entry.name}」自动闯关（1-1 → 8-3）！`);
    },
    onApplyAndSave: (slotId) => {
      const entry = registry.getAll().find((e) => e.id === slotId) ?? registry.getActiveEntry();
      resetAiEpisode(false);
      syncTopbar();
      showToast(`已保存并热更新「${entry.name}」脚本${aiEnabled ? '（运行中即时生效）' : ''}`);
    },
    onRosterChanged: () => {
      syncTopbar();
    },
    onToast: showToast,
  });

  const heldKeys = new Set<string>();
  const padState = {
    left: false,
    right: false,
    down: false,
    jump: false,
    run: false,
  };
  let jumpEdge = false;
  let runEdge = false;

  const isJumpCode = (code: string) =>
    code === 'Space' || code === 'KeyW' || code === 'ArrowUp' || code === 'KeyK' || code === 'KeyX';

  const isRunCode = (code: string) =>
    code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyJ' || code === 'KeyZ';

  const isTextFieldFocused = (): boolean => {
    const active = document.activeElement;
    if (!active) return false;
    const tag = active.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  };

  const handleStartOrConfirm = () => {
    audio.unlock();
    const phase = engine.getPhase();
    if (phase === 'TITLE' || phase === 'GAME_OVER' || phase === 'VICTORY') {
      engine.startNewGame(engine.getSnapshot().levelIndex);
      resetAiEpisode(true);
    } else if (phase === 'PAUSED') {
      engine.togglePause();
    }
    syncTopbar();
  };

  window.addEventListener('keydown', (e) => {
    // 放行系统/浏览器组合键（Cmd+R 刷新、Cmd+W 等）
    if (e.metaKey || e.ctrlKey || e.altKey) {
      return;
    }

    if (botModal.isOpen()) {
      if (e.code === 'Escape') {
        e.preventDefault();
        botModal.close();
      }
      return;
    }

    if (isTextFieldFocused()) {
      return;
    }

    if (e.code === 'KeyT') {
      e.preventDefault();
      if (aiEnabled) {
        aiEnabled = false;
        showToast('已切换为手动操控模式');
      } else {
        activateAiAndStartIfNeeded(false);
        showToast(`已开启 AI 自动托管：${registry.getActiveEntry().name}`);
      }
      syncTopbar();
      return;
    }

    if (e.code === 'KeyE') {
      e.preventDefault();
      botModal.open(registry.getActiveId());
      return;
    }

    if (e.code === 'Enter') {
      e.preventDefault();
      handleStartOrConfirm();
      return;
    }

    if (e.code === 'KeyP' || e.code === 'Escape') {
      e.preventDefault();
      engine.togglePause();
      syncTopbar();
      return;
    }

    if (
      engine.getPhase() === 'TITLE' ||
      engine.getPhase() === 'GAME_OVER' ||
      engine.getPhase() === 'VICTORY'
    ) {
      if (e.code === 'Space') {
        e.preventDefault();
        handleStartOrConfirm();
        return;
      }
    }

    if (
      [
        'ArrowLeft',
        'ArrowRight',
        'ArrowUp',
        'ArrowDown',
        'Space',
        'KeyA',
        'KeyD',
        'KeyS',
        'KeyW',
        'KeyJ',
        'KeyK',
        'KeyX',
        'KeyZ',
      ].includes(e.code)
    ) {
      e.preventDefault();
    }

    if (!heldKeys.has(e.code)) {
      if (isJumpCode(e.code)) jumpEdge = true;
      if (isRunCode(e.code)) runEdge = true;
    }
    heldKeys.add(e.code);
  });

  window.addEventListener('keyup', (e) => {
    heldKeys.delete(e.code);
  });

  // 触控与鼠标可点击虚拟手柄按键
  document.querySelectorAll<HTMLButtonElement>('[data-key]').forEach((btn) => {
    const key = btn.dataset.key as keyof typeof padState;
    const press = (ev: Event) => {
      ev.preventDefault();
      audio.unlock();
      if (!padState[key]) {
        if (key === 'jump') jumpEdge = true;
        if (key === 'run') runEdge = true;
      }
      padState[key] = true;
      btn.classList.add('pressed');
    };
    const release = () => {
      padState[key] = false;
      btn.classList.remove('pressed');
    };
    btn.addEventListener('pointerdown', press);
    btn.addEventListener('pointerup', release);
    btn.addEventListener('pointerleave', release);
    btn.addEventListener('pointercancel', release);
  });

  // 点击画布在标题页或结算页时可直接开玩
  canvas.addEventListener('click', () => {
    const phase = engine.getPhase();
    if (phase === 'TITLE' || phase === 'GAME_OVER' || phase === 'VICTORY') {
      handleStartOrConfirm();
    }
  });

  for (const btn of stageButtons) {
    btn.addEventListener('click', () => {
      const lvl = Number(btn.dataset.level);
      if (Number.isFinite(lvl)) {
        engine.selectLevel(lvl);
        resetAiEpisode(true);
        syncTopbar();
      }
    });
  }
  btnRestart.addEventListener('click', () => {
    engine.restartCurrentLevel();
    resetAiEpisode(true);
    syncTopbar();
  });
  btnPause.addEventListener('click', () => {
    engine.togglePause();
    syncTopbar();
  });
  btnSound.addEventListener('click', () => {
    audio.setEnabled(!audio.isEnabled());
    syncTopbar();
  });
  btnStart.addEventListener('click', () => {
    handleStartOrConfirm();
  });

  btnAiToggle.addEventListener('click', () => {
    if (aiEnabled) {
      aiEnabled = false;
      showToast('已关闭 AI 托管，恢复手动操控');
    } else {
      activateAiAndStartIfNeeded(false);
      showToast(`已开启 AI 托管：${registry.getActiveEntry().name}`);
    }
    syncTopbar();
  });

  speedGroupEl.querySelectorAll<HTMLButtonElement>('[data-speed]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = Number(btn.dataset.speed);
      if (next === 1 || next === 2 || next === 4) {
        speedMultiplier = next;
        syncTopbar();
      }
    });
  });

  btnAiDebug.addEventListener('click', () => {
    showAiDebug = !showAiDebug;
    syncTopbar();
  });

  btnCopyPrompt.addEventListener('click', async () => {
    const promptText = buildMarioAiPrompt(registry.getActiveEntry().name);
    const ok = await copyToClipboard(promptText);
    if (ok) {
      btnCopyPrompt.classList.add('copied');
      btnCopyPrompt.textContent = '✅ 已复制提示词';
      if (copyRestoreTimer !== null) {
        window.clearTimeout(copyRestoreTimer);
      }
      copyRestoreTimer = window.setTimeout(() => {
        btnCopyPrompt.classList.remove('copied');
        btnCopyPrompt.textContent = '📋 复制 AI 提示词';
        copyRestoreTimer = null;
      }, 2200);
      showToast('已复制完整马里奥 AI 开发提示词，可直接发给各模型生成脚本！');
    } else {
      botModal.openPromptPreview(promptText);
    }
  });

  selectBot.addEventListener('change', () => {
    const nextId = selectBot.value;
    if (registry.selectSlot(nextId)) {
      resetAiEpisode(false);
      syncTopbar();
      const active = registry.getActiveEntry();
      showToast(`已切换当前 AI 模型为「${active.name}」${aiEnabled ? '（已即时接管）' : ''}`);
    }
  });

  btnBotModal.addEventListener('click', () => {
    if (aiEnabled) {
      const snap = engine.getSnapshot();
      registry.recordRunProgress({
        id: registry.getActiveId(),
        worldLabel: snap.worldLabel,
        levelIndex: snap.levelIndex,
        progressPct: computeStageProgressPct(snap),
        score: snap.score,
        clearedAll: snap.phase === 'VICTORY',
        timeUsed: null,
        isRunEnd: false,
      });
    }
    botModal.open(registry.getActiveId());
  });

  const buildManualInputState = (): InputState => {
    const left =
      padState.left || heldKeys.has('ArrowLeft') || heldKeys.has('KeyA');
    const right =
      padState.right || heldKeys.has('ArrowRight') || heldKeys.has('KeyD');
    const down =
      padState.down || heldKeys.has('ArrowDown') || heldKeys.has('KeyS');
    const jumpHeld =
      padState.jump ||
      heldKeys.has('Space') ||
      heldKeys.has('KeyW') ||
      heldKeys.has('ArrowUp') ||
      heldKeys.has('KeyK') ||
      heldKeys.has('KeyX');
    const runHeld =
      padState.run ||
      heldKeys.has('ShiftLeft') ||
      heldKeys.has('ShiftRight') ||
      heldKeys.has('KeyJ') ||
      heldKeys.has('KeyZ');

    const input: InputState = {
      left,
      right,
      down,
      jumpHeld,
      jumpPressed: jumpEdge,
      runHeld,
      runPressed: runEdge,
    };
    jumpEdge = false;
    runEdge = false;
    return input;
  };

  let lastTime = performance.now();
  let accumulator = 0;

  const frameLoop = (now: number) => {
    const rawDt = Math.min(0.1, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;

    const effectiveMul = aiEnabled ? speedMultiplier : 1;
    accumulator += rawDt * effectiveMul;

    const maxSteps = 4 * effectiveMul;
    let steps = 0;

    while (accumulator >= FIXED_DT && steps < maxSteps) {
      const before = engine.getSnapshot();
      const input =
        aiEnabled && before.phase === 'PLAYING'
          ? runner.stepDecision(before)
          : buildManualInputState();

      engine.step(FIXED_DT, input);
      accumulator -= FIXED_DT;
      steps += 1;

      const after = engine.getSnapshot();
      if (aiEnabled && before.phase === 'PLAYING') {
        aiRunTicks += 1;
      }

      if (
        after.worldLabel !== before.worldLabel ||
        (after.phase === 'STAGE_INTRO' && before.phase !== 'STAGE_INTRO')
      ) {
        runner.resetEpisode();
      }

      if (aiEnabled) {
        const activeId = registry.getActiveId();
        const activeName = registry.getActiveEntry().name;
        const pct = computeStageProgressPct(after);

        if (
          before.phase === 'PLAYING' &&
          (after.phase === 'FLAGPOLE' || after.phase === 'BRIDGE_COLLAPSE')
        ) {
          registry.recordRunProgress({
            id: activeId,
            worldLabel: after.worldLabel,
            levelIndex: after.levelIndex,
            progressPct: 100,
            score: after.score,
            clearedAll: false,
            timeUsed: null,
            isRunEnd: false,
          });
          botModal.refresh();
        } else if (before.phase !== 'DYING' && after.phase === 'DYING') {
          registry.recordRunProgress({
            id: activeId,
            worldLabel: after.worldLabel,
            levelIndex: after.levelIndex,
            progressPct: pct,
            score: after.score,
            clearedAll: false,
            timeUsed: null,
            isRunEnd: false,
          });
          botModal.refresh();
        } else if (before.phase !== 'GAME_OVER' && after.phase === 'GAME_OVER') {
          registry.recordRunProgress({
            id: activeId,
            worldLabel: after.worldLabel,
            levelIndex: after.levelIndex,
            progressPct: pct,
            score: after.score,
            clearedAll: false,
            timeUsed: null,
            isRunEnd: true,
          });
          botModal.refresh();
          showToast(`💀 ${activeName} 在 ${after.worldLabel} (${pct}%) 耗时耗尽/阵亡，总分 ${after.score}`);
        } else if (before.phase !== 'VICTORY' && after.phase === 'VICTORY') {
          const usedSec = aiRunTicks * FIXED_DT;
          registry.recordRunProgress({
            id: activeId,
            worldLabel: after.worldLabel,
            levelIndex: after.levelIndex,
            progressPct: 100,
            score: after.score,
            clearedAll: true,
            timeUsed: usedSec,
            isRunEnd: true,
          });
          botModal.refresh();
          showToast(`🏆 ${activeName} 全通 5 大经典关！用时 ${usedSec.toFixed(1)}s · 总分 ${after.score}`);
        }
      }
    }

    if (steps >= maxSteps) {
      accumulator = 0;
    }

    const snap = engine.getSnapshot();
    renderer.render(snap, {
      active: aiEnabled,
      showOverlay: showAiDebug,
      botName: registry.getActiveEntry().name,
      debug: runner.getLastDebug(),
    });
    syncTopbar();
    requestAnimationFrame(frameLoop);
  };

  syncTopbar();
  renderer.render(engine.getSnapshot(), {
    active: aiEnabled,
    showOverlay: showAiDebug,
    botName: registry.getActiveEntry().name,
    debug: runner.getLastDebug(),
  });
  requestAnimationFrame(frameLoop);
}

bootstrapMario();
