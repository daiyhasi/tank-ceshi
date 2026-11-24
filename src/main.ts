import './style.css';
import { SoundEngine } from './audio/soundEngine';
import { BotRegistry } from './bots/registry';
import { ArenaLoopController } from './engine/arena';
import { DEFAULT_SLOTS, FIXED_DT } from './engine/constants';
import { ArenaEngine } from './engine/match';
import { BotCommand } from './engine/types';
import {
  formatKillEventText,
  KillLogEntry,
  RecordPreset,
  VideoCompositor,
} from './recorder/compositor';
import {
  ArenaRecorder,
  formatRecordDuration,
  RecordedClip,
  RecordOptions,
} from './recorder/recorder';
import { ArenaCanvasRenderer } from './renderer/canvasRenderer';
import { ParticleSystem } from './renderer/particles';
import { BotSandboxRunner } from './sandbox/runner';
import { BotEditorModal } from './ui/botModal';
import { copyToClipboard } from './ui/clipboard';
import { ArenaHudController } from './ui/hud';
import { buildUniversalBotPrompt } from './ui/promptTemplates';
import { RecordModal } from './ui/recordModal';

/**
 * TANK ARENA 主应用入口
 */
function bootstrap(): void {
  const sandbox = new BotSandboxRunner();
  const registry = new BotRegistry(sandbox);
  const entries = registry.getAll();

  const engine = new ArenaEngine({
    slots: entries.map((e) => ({ id: e.id, name: e.name, color: e.color })),
    sandbox,
  });

  // 键盘手操状态（W/S 或 上/下 前后，A/D 或 左/右 转向，Space/J 开火）
  const pressedKeys = new Set<string>();
  let fireLatch = false;

  const getHumanCommand = (): BotCommand => {
    const forward = pressedKeys.has('KeyW') || pressedKeys.has('ArrowUp');
    const backward = pressedKeys.has('KeyS') || pressedKeys.has('ArrowDown');
    const left = pressedKeys.has('KeyA') || pressedKeys.has('ArrowLeft');
    const right = pressedKeys.has('KeyD') || pressedKeys.has('ArrowRight');
    const shootNow = fireLatch || pressedKeys.has('KeyJ');
    fireLatch = false;

    return {
      move: (forward ? 1 : 0) + (backward ? -1 : 0),
      turn: (right ? 1 : 0) + (left ? -1 : 0),
      shoot: shootNow,
      debug: { label: '人类接管中' },
    };
  };

  const canvas = document.getElementById('arena-canvas') as HTMLCanvasElement;
  const stageEl = document.getElementById('canvas-stage')!;
  const particles = new ParticleSystem();
  const renderer = new ArenaCanvasRenderer(canvas, particles);
  const loop = new ArenaLoopController(engine);
  const sound = new SoundEngine();
  const compositor = new VideoCompositor(renderer);
  const recorder = new ArenaRecorder(compositor, sound);

  const modalBackdrop = document.getElementById('modal-backdrop')!;
  const modalPanel = document.getElementById('modal-panel')!;
  const soundBtn = document.getElementById('btn-toggle-sound') as HTMLButtonElement;
  const recordBtn = document.getElementById('btn-record') as HTMLButtonElement;
  const copyPromptBtn = document.getElementById('btn-copy-prompt') as HTMLButtonElement;
  const toastBanner = document.getElementById('toast-banner')!;

  const killLogHistory: KillLogEntry[] = [];

  // 自适应画布尺寸（支持动态地图尺寸变化后立即重新适配宽高比）
  const updateCanvasSize = () => {
    const rect = stageEl.getBoundingClientRect();
    const snap = engine.getSnapshot();
    renderer.resize(rect.width, rect.height, snap.maze.width, snap.maze.height);
  };

  let hud: ArenaHudController;
  const recordModal = new RecordModal(modalBackdrop, modalPanel);
  let promptModalOpen = false;
  let promptBtnResetTimer: number | null = null;
  let toastHideTimer: number | null = null;

  const botModal = new BotEditorModal(
    modalBackdrop,
    modalPanel,
    registry,
    () => engine.getSnapshot(),
    {
      onApplyAndContinue: () => {
        loop.notify();
      },
      onApplyAndRestartRound: () => {
        particles.clearRoundEffects();
        hud.clearFeed();
        engine.restartCurrentRound();
        updateCanvasSize();
        loop.notify();
      },
      onUpdateSlotMeta: (id, name, color) => {
        const slotColor = color ?? DEFAULT_SLOTS.find((s) => s.id === id)?.color;
        engine.updateSlotMeta(id, name, slotColor);
        hud.syncHumanSelectOptions(engine.getSnapshot());
        loop.notify();
      },
      onRosterChanged: (options) => {
        particles.clearRoundEffects();
        hud.clearFeed();
        if (options?.restartSeries) {
          killLogHistory.length = 0;
        }
        engine.syncSlots(registry.getSlotConfigs(), options);
        hud.syncHumanSelectOptions(engine.getSnapshot());
        updateCanvasSize();
        loop.notify();
      },
      getSeriesConfig: () => engine.getConfig(),
    }
  );

  const closePromptModal = () => {
    if (!promptModalOpen) return;
    promptModalOpen = false;
    modalBackdrop.classList.add('hidden');
    modalPanel.innerHTML = '';
  };

  const closeAllModals = () => {
    if (botModal.opened()) botModal.close();
    if (hud.isModalOpen()) hud.closeModal();
    if (recordModal.isOpen()) recordModal.close();
    closePromptModal();
  };

  const showToast = (msg: string, actionLabel?: string, onAction?: () => void) => {
    if (toastHideTimer !== null) {
      window.clearTimeout(toastHideTimer);
    }
    toastBanner.innerHTML = '';
    const span = document.createElement('span');
    span.textContent = msg;
    toastBanner.appendChild(span);

    if (actionLabel && onAction) {
      const actionBtn = document.createElement('button');
      actionBtn.type = 'button';
      actionBtn.className = 'btn-toast-action';
      actionBtn.textContent = actionLabel;
      actionBtn.addEventListener('click', () => {
        toastBanner.classList.add('hidden');
        onAction();
      });
      toastBanner.appendChild(actionBtn);
    }

    toastBanner.classList.remove('hidden');
    toastHideTimer = window.setTimeout(() => {
      toastBanner.classList.add('hidden');
      toastHideTimer = null;
    }, 4500);
  };

  const openPromptPreviewModal = (promptText: string, autoSelect = false) => {
    closeAllModals();
    promptModalOpen = true;
    modalBackdrop.classList.remove('hidden');
    modalPanel.innerHTML = `
      <div class="modal-head">
        <div>
          <h2>大模型参赛提示词（工程目的与 Bot 开发规范）</h2>
          <p class="modal-sub">将下方完整提示词发送给 GPT / Claude / Gemini / DeepSeek / 豆包 等大模型，生成代码后在「Bot 代码」中粘贴即可同场对抗</p>
        </div>
        <button type="button" class="btn btn-icon" id="prompt-prev-close" title="关闭 (Esc)">✕</button>
      </div>
      <textarea id="prompt-preview-textarea" class="code-editor prompt-preview-editor" readonly spellcheck="false"></textarea>
      <div id="prompt-prev-feedback" class="modal-feedback ok hidden"></div>
      <div class="modal-actions record-actions">
        <button type="button" class="btn btn-accent" id="prompt-prev-goto-bots">前往粘贴 Bot 代码</button>
        <div class="record-actions-right">
          <button type="button" class="btn" id="prompt-prev-close-2">关闭</button>
          <button type="button" class="btn btn-primary" id="prompt-prev-copy">一键复制全文</button>
        </div>
      </div>
    `;

    const ta = modalPanel.querySelector<HTMLTextAreaElement>('#prompt-preview-textarea')!;
    ta.value = promptText;
    if (autoSelect) {
      ta.focus();
      ta.select();
    }

    const fb = modalPanel.querySelector<HTMLElement>('#prompt-prev-feedback')!;
    modalPanel.querySelector('#prompt-prev-close')?.addEventListener('click', closePromptModal);
    modalPanel.querySelector('#prompt-prev-close-2')?.addEventListener('click', closePromptModal);
    modalPanel.querySelector('#prompt-prev-goto-bots')?.addEventListener('click', () => {
      closeAllModals();
      botModal.open();
    });
    modalPanel.querySelector('#prompt-prev-copy')?.addEventListener('click', async () => {
      const ok = await copyToClipboard(ta.value);
      fb.classList.remove('hidden', 'ok', 'err');
      if (ok) {
        fb.classList.add('ok');
        fb.textContent = '已成功复制到剪贴板，现在可以直接发送给大模型！';
      } else {
        ta.focus();
        ta.select();
        fb.classList.add('err');
        fb.textContent = '剪贴板写入受限，已为您全选上方全文，请按 Cmd+C / Ctrl+C 复制。';
      }
    });
  };

  const handleQuickCopyPrompt = async () => {
    const snap = engine.getSnapshot();
    const promptText = buildUniversalBotPrompt({
      config: engine.getConfig(),
      competitorNames: snap.tanks.map((t) => t.name),
    });

    const ok = await copyToClipboard(promptText);
    if (ok) {
      if (promptBtnResetTimer !== null) {
        window.clearTimeout(promptBtnResetTimer);
      }
      copyPromptBtn.classList.add('copied');
      copyPromptBtn.textContent = '✓ 已复制提示词';
      promptBtnResetTimer = window.setTimeout(() => {
        copyPromptBtn.classList.remove('copied');
        copyPromptBtn.textContent = '📋 复制提示词';
        promptBtnResetTimer = null;
      }, 2200);

      showToast(
        '已复制完整工程介绍与参赛 Prompt，可直接贴给各大模型生成对抗代码！',
        '查看全文',
        () => openPromptPreviewModal(promptText)
      );
    } else {
      openPromptPreviewModal(promptText, true);
    }
  };

  copyPromptBtn.addEventListener('click', () => {
    void handleQuickCopyPrompt();
  });

  const syncSoundButton = () => {
    const on = sound.isEnabled();
    soundBtn.textContent = on ? '🔊 音效' : '🔇 静音';
    soundBtn.classList.toggle('active', on);
  };

  const syncRecordButton = () => {
    if (recorder.isRecording()) {
      recordBtn.classList.add('recording');
      recordBtn.textContent = `■ 停止 ${formatRecordDuration(recorder.getElapsedSeconds())}`;
    } else {
      recordBtn.classList.remove('recording');
      recordBtn.textContent = '● 录屏';
    }
  };

  const showClipPreview = (clip: RecordedClip) => {
    syncRecordButton();
    closeAllModals();
    recordModal.openPreview(clip, {
      onRecordAgain: () => openRecordOptionsModal(),
    });
  };

  recorder.setOnAutoStopped((clip) => {
    showClipPreview(clip);
  });

  const startRecordingWith = (opts: RecordOptions) => {
    sound.setEnabled(opts.withAudio);
    syncSoundButton();
    try {
      if (engine.isPaused()) {
        engine.setPaused(false);
      }
      recorder.start(opts, engine.getSnapshot(), hud.getDebugFlags(), killLogHistory);
      syncRecordButton();
      loop.notify();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      openRecordOptionsModal(msg);
    }
  };

  const exportPosterPng = (preset: RecordPreset) => {
    const snap = engine.getSnapshot();
    compositor.setPreset(preset);
    const dataUrl = compositor.exportPngDataUrl(snap, hud.getDebugFlags(), killLogHistory);
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `tank-arena-poster-${preset === 'landscape' ? '16x9' : '9x16'}-R${snap.round}.png`;
    a.click();
  };

  const openRecordOptionsModal = (errorMsg?: string) => {
    closeAllModals();
    recordModal.openOptions(
      { withAudio: sound.isEnabled() },
      {
        onStartRecord: (opts) => startRecordingWith(opts),
        onSnapshotPng: (preset) => exportPosterPng(preset),
      },
      errorMsg
    );
  };

  const toggleRecording = async () => {
    if (recorder.isRecording()) {
      const clip = await recorder.stop();
      if (clip) {
        showClipPreview(clip);
      } else {
        syncRecordButton();
      }
      return;
    }
    openRecordOptionsModal();
  };

  soundBtn.addEventListener('click', () => {
    sound.setEnabled(!sound.isEnabled());
    syncSoundButton();
  });

  recordBtn.addEventListener('click', () => {
    void toggleRecording();
  });

  // 首次用户交互后解锁 Web Audio，保证后续有战斗音效
  window.addEventListener(
    'pointerdown',
    () => {
      if (sound.isEnabled()) sound.unlock();
    },
    { once: true }
  );

  hud = new ArenaHudController({
    onTogglePause: () => {
      engine.setPaused(!engine.isPaused());
      loop.notify();
    },
    onNextRound: () => {
      particles.clearRoundEffects();
      hud.clearFeed();
      engine.skipToNextRound();
      loop.notify();
    },
    onRestartSeries: () => {
      particles.clearRoundEffects();
      hud.clearFeed();
      killLogHistory.length = 0;
      engine.restartSeries();
      loop.notify();
    },
    onChangeSpeed: (speed) => {
      engine.setSpeedMultiplier(speed);
      loop.notify();
    },
    onToggleDebug: () => {
      loop.notify();
    },
    onSelectHuman: (slotId) => {
      engine.setHumanControl(slotId, slotId ? getHumanCommand : null);
      loop.notify();
    },
    onOpenBotsModal: () => {
      closeAllModals();
      botModal.open();
    },
    onUpdateSeriesConfig: (cfg) => {
      const { mazeConfigChanged } = engine.setConfig(cfg);
      if (mazeConfigChanged) {
        particles.clearRoundEffects();
        hud.clearFeed();
        engine.restartCurrentRound();
        updateCanvasSize();
      }
      loop.notify();
    },
  });

  document.getElementById('btn-open-settings')?.addEventListener('click', () => {
    closeAllModals();
    hud.openSettingsModal(engine.getSnapshot(), engine.getConfig());
  });

  syncSoundButton();
  syncRecordButton();

  // 初始化手操槽位下拉列表
  hud.syncHumanSelectOptions(engine.getSnapshot());

  // 键盘事件处理：弹窗打开或聚焦输入控件时屏蔽游戏快捷键与手操
  const isTypingTarget = (target: EventTarget | null): boolean => {
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName;
    return tag === 'TEXTAREA' || tag === 'INPUT' || tag === 'SELECT' || target.isContentEditable;
  };

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape') {
      closeAllModals();
      return;
    }

    // 放行系统/浏览器组合快捷键（如 Cmd+R 刷新、Cmd+P、Cmd+N、Cmd+W、Ctrl+R 等）
    if (e.metaKey || e.ctrlKey || e.altKey) {
      return;
    }

    if (
      botModal.opened() ||
      hud.isModalOpen() ||
      recordModal.isOpen() ||
      promptModalOpen ||
      isTypingTarget(e.target)
    ) {
      return;
    }

    if (e.code === 'KeyP') {
      e.preventDefault();
      void handleQuickCopyPrompt();
      return;
    }

    if (e.code === 'KeyR') {
      e.preventDefault();
      void toggleRecording();
      return;
    }

    const snap = engine.getSnapshot();
    const humanActive = Boolean(snap.humanControlledId);

    if (humanActive) {
      if (
        [
          'KeyW',
          'KeyA',
          'KeyS',
          'KeyD',
          'ArrowUp',
          'ArrowDown',
          'ArrowLeft',
          'ArrowRight',
          'Space',
          'KeyJ',
        ].includes(e.code)
      ) {
        e.preventDefault();
        pressedKeys.add(e.code);
        if (e.code === 'Space') {
          fireLatch = true;
        }
        return;
      }
    } else if (e.code === 'Space') {
      e.preventDefault();
      engine.setPaused(!engine.isPaused());
      loop.notify();
      return;
    }

    if (e.code === 'KeyN') {
      particles.clearRoundEffects();
      hud.clearFeed();
      engine.skipToNextRound();
      loop.notify();
    }
  });

  window.addEventListener('keyup', (e) => {
    pressedKeys.delete(e.code);
  });

  // 初始化与监听容器尺寸变化，避免侧栏调整或地图扩容导致拉伸或裁切
  updateCanvasSize();
  window.addEventListener('resize', updateCanvasSize);
  if (typeof ResizeObserver !== 'undefined') {
    const observer = new ResizeObserver(() => updateCanvasSize());
    observer.observe(stageEl);
  }

  let lastKnownRound = engine.getSnapshot().round;
  let lastMazeWidth = engine.getSnapshot().maze.width;
  let lastMazeHeight = engine.getSnapshot().maze.height;

  // 订阅主仿真循环：更新粒子特效、重绘 Canvas 并刷新 HUD
  loop.subscribe((snapshot, eventsList) => {
    if (snapshot.round !== lastKnownRound) {
      lastKnownRound = snapshot.round;
      particles.clearRoundEffects();
    }
    if (
      snapshot.maze.width !== lastMazeWidth ||
      snapshot.maze.height !== lastMazeHeight
    ) {
      lastMazeWidth = snapshot.maze.width;
      lastMazeHeight = snapshot.maze.height;
      updateCanvasSize();
    }

    for (const ev of eventsList) {
      if (ev.fires.length > 0) {
        sound.playFire();
      }
      for (const fire of ev.fires) {
        particles.emitMuzzleFlash(fire.x, fire.y, fire.angle, fire.color);
      }
      if (ev.bounces.length > 0) {
        sound.playBounce(1);
      }
      for (const b of ev.bounces) {
        particles.emitWallBounce(b.x, b.y, b.nx, b.ny, b.color);
      }
      if (ev.kills.length > 0) {
        sound.playExplosion();
        for (const k of ev.kills) {
          particles.emitTankExplosion(k.x, k.y, k.victimColor);
          killLogHistory.unshift({
            text: formatKillEventText(k),
            color: k.isSuicide ? k.victimColor : k.killerColor,
            round: snapshot.round,
          });
        }
        if (killLogHistory.length > 20) {
          killLogHistory.length = 20;
        }
        hud.pushKillEvents(ev.kills);
      }
      if (ev.roundEnded) {
        sound.playRoundEnd(ev.roundEnded.outcome === 'WIN');
      }
    }

    if (!snapshot.paused) {
      particles.step(FIXED_DT * Math.min(4, snapshot.speedMultiplier));
    }

    const debugFlags = hud.getDebugFlags();
    renderer.render(snapshot, debugFlags);
    hud.render(snapshot, loop.getFps(), eventsList.length > 0);

    if (recorder.isRecording()) {
      recorder.pushFrame(snapshot, debugFlags, killLogHistory);
      syncRecordButton();
    }
  });

  // 启动首帧渲染与循环
  hud.render(engine.getSnapshot(), 60, true);
  loop.start();
}

bootstrap();
