import './style.css';
import { copyToClipboard } from '../ui/clipboard';
import { WonderBotModal } from './ai/botModal';
import { buildWonderAiPrompt } from './ai/promptTemplate';
import { WonderBotRegistry } from './ai/registry';
import { WonderBotRunner } from './ai/runner';
import { FIXED_DT, TILE } from './constants';
import { WonderEngine } from './engine';
import { WonderRenderer } from './renderer';
import { WonderBadge, WonderInputState, WonderSnapshot } from './types';

function computeWonderProgressPct(snap: WonderSnapshot): number {
  const startX = 3 * TILE;
  const flagX = Math.max(startX + TILE, snap.level.flagCol * TILE);
  const ratio = (snap.player.x - startX) / (flagX - startX);
  return Math.min(100, Math.max(0, Math.round(ratio * 100)));
}

function bootstrapWonder(): void {
  const canvas = document.getElementById('wonder-canvas') as HTMLCanvasElement;
  const engine = new WonderEngine();
  const renderer = new WonderRenderer(canvas);
  const runner = new WonderBotRunner();
  const registry = new WonderBotRegistry(runner);

  const stageButtons = Array.from(
    document.querySelectorAll<HTMLButtonElement>('.sw-stage-group [data-level]')
  );
  const selectBadge = document.getElementById('select-wonder-badge') as HTMLSelectElement;
  const btnRestart = document.getElementById('btn-wonder-restart') as HTMLButtonElement;
  const btnPause = document.getElementById('btn-wonder-pause') as HTMLButtonElement;
  const btnSound = document.getElementById('btn-wonder-sound') as HTMLButtonElement;
  const btnStart = document.getElementById('btn-wonder-start') as HTMLButtonElement;

  const btnAiToggle = document.getElementById('btn-wonder-ai') as HTMLButtonElement;
  const selectBot = document.getElementById('select-wonder-bot') as HTMLSelectElement;
  const speedGroupEl = document.getElementById('wonder-speed-group') as HTMLElement;
  const btnAiDebug = document.getElementById('btn-wonder-ai-debug') as HTMLButtonElement;
  const btnCopyPrompt = document.getElementById('btn-wonder-copy-prompt') as HTMLButtonElement;
  const btnBotModal = document.getElementById('btn-wonder-bot-modal') as HTMLButtonElement;
  const modalBackdropEl = document.getElementById('wonder-modal-backdrop') as HTMLElement;
  const modalPanelEl = document.getElementById('wonder-modal-panel') as HTMLElement;
  const toastEl = document.getElementById('wonder-toast-banner') as HTMLElement;

  let aiEnabled = false;
  let speedMultiplier: 1 | 2 | 4 = 1;
  let showAiDebug = true;
  let aiRunTicks = 0;
  let toastTimer: number | null = null;

  const showToast = (message: string, durationMs = 2600) => {
    toastEl.textContent = message;
    toastEl.classList.remove('hidden');
    if (toastTimer !== null) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toastEl.classList.add('hidden');
      toastTimer = null;
    }, durationMs);
  };

  const resetAiEpisode = (resetClock = false) => {
    runner.resetEpisode();
    if (resetClock) aiRunTicks = 0;
  };

  const syncModelSelect = () => {
    const entries = registry.getAll();
    const activeId = registry.getActiveId();
    const sig = entries.map((e) => `${e.id}:${e.name}:${e.record.clearedAll ? 1 : 0}`).join('|');
    if (selectBot.dataset.sig !== sig) {
      selectBot.dataset.sig = sig;
      selectBot.innerHTML = '';
      for (const entry of entries) {
        const opt = document.createElement('option');
        opt.value = entry.id;
        opt.textContent = entry.record.clearedAll ? `${entry.name} 🏆` : entry.name;
        selectBot.appendChild(opt);
      }
    }
    if (selectBot.value !== activeId) selectBot.value = activeId;
  };

  const syncTopbar = () => {
    const snap = engine.getSnapshot();
    const activeEntry = registry.getActiveEntry();

    for (const btn of stageButtons) {
      btn.classList.toggle('active', snap.levelIndex === Number(btn.dataset.level));
    }
    if (selectBadge.value !== snap.badge) selectBadge.value = snap.badge;

    btnPause.textContent = engine.isPaused() ? '继续' : '暂停';
    btnPause.classList.toggle('is-active', engine.isPaused());
    btnSound.textContent = engine.audio.isEnabled() ? '🔊 音效开' : '🔇 静音';
    btnSound.classList.toggle('is-active', engine.audio.isEnabled());

    btnAiToggle.classList.toggle('ai-on', aiEnabled);
    btnAiToggle.textContent = aiEnabled ? `🤖 托管中 (${activeEntry.name})` : '🤖 AI 托管';

    btnAiDebug.classList.toggle('is-active', showAiDebug);
    btnAiDebug.textContent = showAiDebug ? '👁 AI 视线开' : '👁 AI 视线关';

    speedGroupEl.querySelectorAll<HTMLButtonElement>('[data-speed]').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.speed) === speedMultiplier);
    });
    syncModelSelect();
  };

  const activateAiAndStartIfNeeded = (restartZero = false) => {
    engine.audio.unlock();
    aiEnabled = true;
    const snap = engine.getSnapshot();
    if (restartZero || snap.phase === 'TITLE' || snap.phase === 'GAME_OVER' || snap.phase === 'VICTORY') {
      engine.startNewGame(restartZero ? 0 : snap.levelIndex);
      resetAiEpisode(true);
    } else if (engine.isPaused()) {
      engine.togglePause();
      resetAiEpisode(false);
    } else {
      resetAiEpisode(false);
    }
    syncTopbar();
  };

  const botModal = new WonderBotModal({
    backdropEl: modalBackdropEl,
    panelEl: modalPanelEl,
    registry,
    runner,
    onApplyAndRun: (id) => {
      const entry = registry.getAll().find((e) => e.id === id) ?? registry.getActiveEntry();
      activateAiAndStartIfNeeded(true);
      showToast(`已启动「${entry.name}」自动挑战 Switch 惊奇全 3 关！`);
    },
    onApplyAndSave: (id) => {
      const entry = registry.getAll().find((e) => e.id === id) ?? registry.getActiveEntry();
      resetAiEpisode(false);
      syncTopbar();
      showToast(`已保存并热更新「${entry.name}」`);
    },
    onRosterChanged: () => syncTopbar(),
    onToast: showToast,
  });

  const heldKeys = new Set<string>();
  const padState = { left: false, right: false, down: false, jump: false, action: false };
  let jumpEdge = false;
  let actionEdge = false;

  const isJumpCode = (c: string) => c === 'Space' || c === 'KeyW' || c === 'ArrowUp' || c === 'KeyK';
  const isActionCode = (c: string) => c === 'KeyF' || c === 'KeyZ' || c === 'KeyX';

  const isTextFieldFocused = (): boolean => {
    const tag = document.activeElement?.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  };

  const handleStartOrConfirm = () => {
    engine.audio.unlock();
    const phase = engine.getPhase();
    if (phase === 'TITLE' || phase === 'GAME_OVER' || phase === 'VICTORY') {
      engine.startNewGame(engine.getSnapshot().levelIndex);
      resetAiEpisode(true);
    } else if (engine.isPaused()) {
      engine.togglePause();
    }
    syncTopbar();
  };

  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (botModal.isOpen()) {
      if (e.code === 'Escape') {
        e.preventDefault();
        botModal.close();
      }
      return;
    }
    if (isTextFieldFocused()) return;

    if (e.code === 'KeyT') {
      e.preventDefault();
      if (aiEnabled) {
        aiEnabled = false;
        showToast('已切回手动游玩模式');
      } else {
        activateAiAndStartIfNeeded(false);
        showToast(`已开启 AI 托管：${registry.getActiveEntry().name}`);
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

    const phase = engine.getPhase();
    if ((phase === 'TITLE' || phase === 'GAME_OVER' || phase === 'VICTORY') && e.code === 'Space') {
      e.preventDefault();
      handleStartOrConfirm();
      return;
    }

    if (
      [
        'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space',
        'KeyA', 'KeyD', 'KeyS', 'KeyW', 'KeyF', 'KeyZ', 'KeyX', 'KeyK',
      ].includes(e.code)
    ) {
      e.preventDefault();
    }

    if (!heldKeys.has(e.code)) {
      if (isJumpCode(e.code)) jumpEdge = true;
      if (isActionCode(e.code)) actionEdge = true;
    }
    heldKeys.add(e.code);
  });

  window.addEventListener('keyup', (e) => heldKeys.delete(e.code));

  document.querySelectorAll<HTMLButtonElement>('[data-key]').forEach((btn) => {
    const key = btn.dataset.key as keyof typeof padState;
    const press = (ev: Event) => {
      ev.preventDefault();
      engine.audio.unlock();
      if (!padState[key]) {
        if (key === 'jump') jumpEdge = true;
        if (key === 'action') actionEdge = true;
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

  canvas.addEventListener('click', () => {
    const ph = engine.getPhase();
    if (ph === 'TITLE' || ph === 'GAME_OVER' || ph === 'VICTORY') handleStartOrConfirm();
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

  selectBadge.addEventListener('change', () => {
    engine.setBadge(selectBadge.value as WonderBadge);
    syncTopbar();
    showToast(`已切换徽章：${selectBadge.selectedOptions[0]?.textContent ?? selectBadge.value}`);
  });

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
    engine.audio.setEnabled(!engine.audio.isEnabled());
    syncTopbar();
  });

  btnStart.addEventListener('click', () => handleStartOrConfirm());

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

  selectBot.addEventListener('change', () => {
    registry.selectSlot(selectBot.value);
    resetAiEpisode(true);
    syncTopbar();
    showToast(`已切换 AI 模型：${registry.getActiveEntry().name}`);
  });

  speedGroupEl.querySelectorAll<HTMLButtonElement>('[data-speed]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const v = Number(btn.dataset.speed);
      if (v === 1 || v === 2 || v === 4) {
        speedMultiplier = v;
        syncTopbar();
      }
    });
  });

  btnAiDebug.addEventListener('click', () => {
    showAiDebug = !showAiDebug;
    syncTopbar();
  });

  btnCopyPrompt.addEventListener('click', async () => {
    const p = buildWonderAiPrompt(registry.getActiveEntry().name);
    if (await copyToClipboard(p)) {
      btnCopyPrompt.textContent = '✅ 已复制';
      showToast('已复制 Switch 惊奇版完整 AI 开发提示词！');
      window.setTimeout(() => {
        btnCopyPrompt.textContent = '📋 AI 提示词';
      }, 1500);
    } else {
      botModal.openPromptPreview(p);
    }
  });

  btnBotModal.addEventListener('click', () => botModal.open(registry.getActiveId()));

  const buildHumanInput = (): WonderInputState => {
    const left = heldKeys.has('ArrowLeft') || heldKeys.has('KeyA') || padState.left;
    const right = heldKeys.has('ArrowRight') || heldKeys.has('KeyD') || padState.right;
    const down = heldKeys.has('ArrowDown') || heldKeys.has('KeyS') || padState.down;
    const jumpHeld =
      heldKeys.has('Space') || heldKeys.has('KeyW') || heldKeys.has('ArrowUp') || heldKeys.has('KeyK') || padState.jump;
    const runHeld = heldKeys.has('ShiftLeft') || heldKeys.has('ShiftRight') || heldKeys.has('KeyJ') || aiEnabled;
    const actionHeld =
      heldKeys.has('KeyF') || heldKeys.has('KeyZ') || heldKeys.has('KeyX') || heldKeys.has('KeyJ') || padState.action;

    const jumpPressed = jumpEdge;
    const actionPressed = actionEdge;
    jumpEdge = false;
    actionEdge = false;

    return { left, right, down, jumpHeld, jumpPressed, runHeld, actionHeld, actionPressed };
  };

  let prevWorldLabel = engine.getSnapshot().worldLabel;
  let lastRecordedPhase = engine.getPhase();
  let lastProgressCommitTick = 0;

  let accum = 0;
  let lastTime = performance.now();

  const loop = (now: number) => {
    const delta = Math.min(0.1, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;
    const subSteps = aiEnabled ? speedMultiplier : 1;
    accum += delta * subSteps;

    let steps = 0;
    while (accum >= FIXED_DT && steps < 12) {
      const snapBefore = engine.getSnapshot();
      if (snapBefore.worldLabel !== prevWorldLabel) {
        prevWorldLabel = snapBefore.worldLabel;
        runner.resetEpisode();
      }

      const input = aiEnabled && snapBefore.phase === 'PLAYING' ? runner.stepDecision(snapBefore) : buildHumanInput();
      if (aiEnabled && snapBefore.phase === 'PLAYING') aiRunTicks += 1;

      engine.step(FIXED_DT, input);
      const snapAfter = engine.getSnapshot();

      if (aiEnabled) {
        const activeId = registry.getActiveId();
        const finished =
          (snapAfter.phase === 'VICTORY' || snapAfter.phase === 'GAME_OVER') &&
          lastRecordedPhase !== snapAfter.phase;

        if (finished || snapAfter.tick - lastProgressCommitTick >= 30) {
          lastProgressCommitTick = snapAfter.tick;
          registry.recordRunProgress({
            id: activeId,
            worldLabel: snapAfter.worldLabel,
            progressPct: computeWonderProgressPct(snapAfter),
            score: snapAfter.score,
            clearedAll: snapAfter.phase === 'VICTORY',
            timeUsedSec: snapAfter.phase === 'VICTORY' ? Number((aiRunTicks * FIXED_DT).toFixed(1)) : null,
            finishedRun: finished,
          });
          if (finished) {
            syncModelSelect();
            botModal.refresh();
          }
        }
      }
      lastRecordedPhase = snapAfter.phase;
      accum -= FIXED_DT;
      steps += 1;
    }

    const snap = engine.getSnapshot();
    const dbg = runner.getLastDebug();
    renderer.render(
      snap,
      aiEnabled
        ? {
            enabled: true,
            showDebug: showAiDebug,
            botName: registry.getActiveEntry().name,
            label: dbg?.label ?? '运行中',
            targetX: dbg?.targetX,
            targetY: dbg?.targetY,
            arc: dbg?.arc,
          }
        : undefined
    );

    requestAnimationFrame(loop);
  };

  syncTopbar();
  requestAnimationFrame(loop);
}

bootstrapWonder();
