/**
 * Switch《超级马力欧兄弟 惊奇》内置基准全自动通关 AI
 * 纯通用实时感知控制：大象挥鼻、帽子滑翔伞、活水管游行、狂奔牦牛跃进与星夜低重力浮岛全 3 关稳定通关
 */
function decide(state, memory) {
  const {
    mario,
    badge,
    wonder,
    localGrid,
    localStartCol,
    tileSize,
    enemies,
    movingPipes,
    flagX,
    constants,
  } = state;

  // 切关或重开时重置局部计时
  if (memory.levelIndex !== state.levelIndex || memory.tick > state.tick) {
    memory.levelIndex = state.levelIndex;
    memory.holdFrames = 0;
    memory.prevJump = false;
    memory.prevAction = false;
    memory.lastProgressX = mario.x;
    memory.stuckTicks = 0;
    memory.escapeTicks = 0;
    memory.jumpingToShore = false;
    memory.targetPipeX = 0;
  }
  memory.tick = state.tick;

  const isLowGrav = wonder.active && wonder.effect === 'low_gravity';

  function isSolid(t) {
    return (
      t === 1 ||
      t === 2 ||
      t === 3 ||
      t === 4 ||
      t === 5 ||
      t === 7 ||
      t === 8 ||
      t === 9 ||
      t === 10
    );
  }

  function isStandable(t) {
    return isSolid(t) || t === 13; // 包含单向白云平台
  }

  function tileAt(globalCol, row) {
    if (row < 0 || row >= state.levelRows) return 0;
    const lc = globalCol - localStartCol;
    if (lc < 0 || lc >= 21) return 0;
    return localGrid[row][lc];
  }

  function hasSolidBelow(globalCol, startRow) {
    const r0 = Math.max(0, startRow);
    for (let r = r0; r < state.levelRows; r++) {
      if (isStandable(tileAt(globalCol, r))) return true;
    }
    return false;
  }

  function obstacleHeightAhead(startCol, maxLookCols, footRow) {
    let maxObsH = 0;
    const bodyRows = mario.h > 40 ? 2 : 1;
    for (let dc = 0; dc <= maxLookCols; dc++) {
      const c = startCol + dc;
      let blockRow = -1;
      for (let br = 1; br <= bodyRows; br++) {
        const r = footRow - br;
        if (r >= 0 && isSolid(tileAt(c, r))) {
          blockRow = r;
          break;
        }
      }
      if (blockRow === -1) continue;
      let topRow = blockRow;
      while (topRow - 1 >= 0 && isSolid(tileAt(c, topRow - 1))) {
        topRow -= 1;
      }
      const h = footRow - topRow;
      if (h > maxObsH) maxObsH = h;
    }
    return maxObsH;
  }

  function findNextGroundCol(fromCol) {
    for (let c = fromCol; c < localStartCol + 21; c++) {
      if (hasSolidBelow(c, 11)) return c;
    }
    return -1;
  }

  const centerX = mario.x + mario.w * 0.5;
  const footY = mario.y + mario.h;
  const marioCol = Math.floor(centerX / tileSize);
  const footRow = Math.min(state.levelRows, Math.floor((footY + 2) / tileSize));

  let left = false;
  let right = true;
  let down = false;
  let jump = false;
  let run = true;
  let action = false;
  let label = isLowGrav ? '星夜漫步' : '高速前进';
  let targetX = mario.x + 120;
  let targetY = footY;

  const mustReleaseJump = mario.onGround && Boolean(memory.prevJump);
  const mustReleaseAction = Boolean(memory.prevAction);
  if (mario.onGround) {
    memory.holdFrames = 0;
    memory.jumpingToShore = false;
    memory.targetPipeX = 0;
  }

  // 1. 大象挥鼻破砖/清怪 & 火焰马里奥远程攻击（遵守上升沿控制）
  if (!mustReleaseAction) {
    if (mario.power === 'elephant' && mario.trunkCooldown <= 0) {
      let trunkHit = false;
      for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        if (e.kind === 'piranha' && (e.piranhaOffset ?? 46) >= 28) continue;
        const dx = e.x - (mario.x + mario.w);
        if (dx >= -8 && dx <= 68 && Math.abs(e.y + e.h * 0.5 - (mario.y + mario.h * 0.5)) < 44) {
          trunkHit = true;
          break;
        }
      }
      if (!trunkHit) {
        const frontRow = Math.max(0, footRow - 1);
        const t1 = tileAt(marioCol + 1, frontRow);
        const t2 = tileAt(marioCol + 2, frontRow);
        if (t1 === 2 || t2 === 2) trunkHit = true;
      }
      if (trunkHit) {
        action = true;
        label = '大象挥鼻';
      }
    } else if (mario.power === 'fire') {
      for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        if (e.kind === 'piranha' && (e.piranhaOffset ?? 46) >= 28) continue;
        if (e.x > mario.x + 16 && e.x - mario.x < 260 && Math.abs(e.y - mario.y) < 72) {
          action = true;
          label = '火焰清障';
          break;
        }
      }
    }
  }

  // 2. 活水管平台判定（W1-1 深渊核心机关）
  let standingPipe = null;
  if (mario.onGround && movingPipes.length > 0) {
    for (let i = 0; i < movingPipes.length; i++) {
      const mp = movingPipes[i];
      if (
        mario.x + mario.w > mp.x + 1 &&
        mario.x < mp.x + mp.w - 1 &&
        Math.abs(footY - mp.y) <= 10
      ) {
        standingPipe = mp;
        break;
      }
    }
  }

  let wideAbyssStartCol = -1;
  if (movingPipes.length > 0) {
    let emptyRun = 0;
    for (let dc = 1; dc <= 10; dc++) {
      const c = marioCol + dc;
      if (!hasSolidBelow(c, 13)) {
        if (emptyRun === 0) wideAbyssStartCol = c;
        emptyRun += 1;
      } else {
        if (emptyRun >= 5) break;
        emptyRun = 0;
        wideAbyssStartCol = -1;
      }
    }
    if (emptyRun < 5) wideAbyssStartCol = -1;
  }

  let waitingHazard = false;

  if (standingPipe) {
    let nextPipe = null;
    for (let i = 0; i < movingPipes.length; i++) {
      const cand = movingPipes[i];
      if (cand.x > standingPipe.x + 30 && (!nextPipe || cand.x < nextPipe.x)) {
        nextPipe = cand;
      }
    }

    const desiredStandX = standingPipe.x + standingPipe.w * 0.68;
    const shoreCol = findNextGroundCol(Math.floor((standingPipe.x + standingPipe.w) / tileSize) + 1);
    const shoreX = shoreCol !== -1 ? shoreCol * tileSize + 24 : standingPipe.x + standingPipe.w + 180;
    targetX = nextPipe ? nextPipe.x + nextPipe.w * 0.5 : shoreX;
    targetY = nextPipe ? nextPipe.y : 13 * tileSize;

    const gapToTarget = nextPipe
      ? nextPipe.x - (standingPipe.x + standingPipe.w)
      : shoreX - (standingPipe.x + standingPipe.w);

    const pipeWindowReady =
      gapToTarget <= (nextPipe ? (nextPipe.vx <= 0 ? 250 : 195) : 255) &&
      (!nextPipe || standingPipe.y <= nextPipe.y + 40);

    if (pipeWindowReady && centerX >= standingPipe.x + standingPipe.w * 0.45 && !mustReleaseJump) {
      right = true;
      left = false;
      run = true;
      jump = true;
      memory.holdFrames = 34;
      if (nextPipe) memory.targetPipeX = standingPipe.x + standingPipe.w * 0.6;
      else memory.jumpingToShore = true;
      label = '活水管跃进';
    } else {
      waitingHazard = true;
      run = false;
      if (centerX < desiredStandX - 8) {
        right = true;
        left = false;
      } else if (centerX > desiredStandX + 8) {
        right = false;
        left = true;
      } else {
        right = false;
        left = false;
      }
      label = '随管前进';
    }
  } else if (
    mario.onGround &&
    wideAbyssStartCol !== -1 &&
    wideAbyssStartCol - marioCol <= 2 &&
    movingPipes.length > 0
  ) {
    let firstPipe = null;
    for (let i = 0; i < movingPipes.length; i++) {
      const mp = movingPipes[i];
      if (mp.x + mp.w > mario.x + 20 && (!firstPipe || mp.x < firstPipe.x)) {
        firstPipe = mp;
      }
    }
    if (firstPipe) {
      const edgeStopX = wideAbyssStartCol * tileSize - mario.w - 10;
      const pipeGap = firstPipe.x - (mario.x + mario.w);
      targetX = firstPipe.x + firstPipe.w * 0.5;
      targetY = firstPipe.y;
      if (pipeGap <= 175 && centerX >= edgeStopX - 24 && !mustReleaseJump) {
        right = true;
        left = false;
        run = true;
        jump = true;
        memory.holdFrames = 34;
        memory.targetPipeX = mario.x;
        label = '登活水管';
      } else if (mario.x < edgeStopX - 8) {
        right = true;
        left = false;
        run = false;
        label = '走近花谷';
      } else {
        right = mario.x < edgeStopX - 2;
        left = mario.x > edgeStopX + 4;
        run = false;
        waitingHazard = true;
        label = '等活水管';
      }
    }
  } else if (
    !mario.onGround &&
    !memory.jumpingToShore &&
    movingPipes.length > 0 &&
    (wideAbyssStartCol !== -1 || !hasSolidBelow(marioCol, 13))
  ) {
    const minPX = memory.targetPipeX || mario.x - 20;
    let targetPipe = null;
    for (let i = 0; i < movingPipes.length; i++) {
      const mp = movingPipes[i];
      if (mp.x >= minPX && mp.x + mp.w >= mario.x + 8) {
        if (!targetPipe || mp.x < targetPipe.x) targetPipe = mp;
      }
    }
    if (targetPipe && targetPipe.x - mario.x < 340) {
      const pipeMid = targetPipe.x + targetPipe.w * 0.5;
      const leadX = centerX + mario.vx * 0.14;
      targetX = pipeMid;
      targetY = targetPipe.y;

      const overPipeX = centerX >= targetPipe.x + 12 && centerX <= targetPipe.x + targetPipe.w - 12;
      if (leadX > targetPipe.x + targetPipe.w - 18) {
        right = false;
        left = mario.vx > -30;
        run = false;
      } else if (leadX < targetPipe.x + 18) {
        right = true;
        left = false;
      } else {
        right = false;
        left = false;
        run = false;
      }

      if (mario.vy < 0 && memory.holdFrames > 0) {
        jump = true;
        memory.holdFrames -= 1;
      } else if (badge === 'parachute' && mario.vy > 0 && !overPipeX) {
        // 还没对齐活水管上方时展开帽子滑翔伞稳稳飘过去，一旦对准上面立刻收伞落管
        jump = true;
      }
      label = jump ? '滑翔瞄管' : '精准落管';
    }
  }

  // 3. 常规地形、躲花、跃敌、滑翔与星夜失重推进
  if (!waitingHazard && !standingPipe && label !== '滑翔瞄管' && label !== '精准落管') {
    // 3.0 避让高台边缘即将掉落或正在坠落的敌人
    if (hasSolidBelow(marioCol, 13)) {
      for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        if (e.kind === 'piranha') continue;
        const dx = e.x - (mario.x + mario.w);
        const eLeftCol = Math.floor(e.x / tileSize);
        const eFootRow = Math.floor((e.y + e.h + 2) / tileSize);
        const aboutToDrop =
          e.vy > 0 ||
          (e.vx < 0 && e.y + e.h <= footY - 8 && !isStandable(tileAt(eLeftCol, eFootRow)));
        if (aboutToDrop && dx >= -16 && dx <= 150 && e.y + e.h <= footY + 12 && e.y >= mario.y - 190) {
          waitingHazard = true;
          right = false;
          left = dx < 130 && hasSolidBelow(marioCol - 1, 13);
          run = false;
          label = '避落怪';
          break;
        }
      }
    }

    // 3.1 食人花缩进等待
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.kind !== 'piranha') continue;
      const dx = e.x - mario.x;
      if (dx > 8 && dx < 92) {
        const dangerous =
          (e.piranhaOffset ?? 46) < 34 || e.piranhaPhase === 'rising' || e.piranhaPhase === 'open';
        if (dangerous && footY > e.y - 28 && mario.x < e.x + 18) {
          waitingHazard = true;
          right = false;
          left = mario.onGround && dx < 46 && hasSolidBelow(marioCol - 1, footRow);
          run = false;
          targetX = e.x + 16;
          targetY = e.y;
          label = '等食人花';
          break;
        }
      }
    }

    // 等待食人花时若地面小怪逼近，及时原地跳起防撞脸（避落怪时绝不往上撞）
    if (waitingHazard && label !== '避落怪') {
      if (mario.onGround && !mustReleaseJump) {
        for (let i = 0; i < enemies.length; i++) {
          const e = enemies[i];
          if (e.kind === 'piranha') continue;
          const dxF = e.x - (mario.x + mario.w);
          const dxB = mario.x - (e.x + e.w);
          if (
            ((dxF >= -6 && dxF < 52) || (e.vx > 0 && dxB >= -6 && dxB < 38)) &&
            e.y + e.h >= mario.y - 8 &&
            e.y <= footY + 12
          ) {
            jump = true;
            left = false;
            memory.holdFrames = 14;
            label = '等花跳怪';
            break;
          }
        }
      } else if (!mario.onGround && mario.vy < 0 && memory.holdFrames > 0) {
        jump = true;
        memory.holdFrames -= 1;
      }
    }

    if (!waitingHazard) {
      // 3.2 检测前方深坑与坑宽
      let pitAhead = false;
      let pitCol = -1;
      const inColOffset = centerX - marioCol * tileSize;
      if (!hasSolidBelow(marioCol + 1, footRow) && inColOffset >= 10) {
        pitAhead = true;
        pitCol = marioCol + 1;
      } else if (!hasSolidBelow(marioCol, footRow)) {
        pitAhead = true;
        pitCol = marioCol;
      }

      let pitWidth = 0;
      if (pitAhead) {
        let cScan = pitCol;
        while (pitWidth < 9 && !hasSolidBelow(cScan, 13)) {
          pitWidth += 1;
          cScan += 1;
        }
      }

      // 3.3 障碍检测与敌人威胁检测
      const obsH = obstacleHeightAhead(marioCol + 1, 2, footRow);
      const blockAhead1 = isSolid(tileAt(marioCol + 1, footRow - 1));

      let enemyDanger = false;
      let enemyTooClose = false;
      let enemyTarget = null;
      for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        if (e.kind === 'piranha') continue;
        // 正在向右狂奔为我们开路的友方感奔牛（只要距离拉开 > 40px 就不算正面威胁）
        if (e.kind === 'bulrush' && e.vx > 120 && e.x > mario.x + 36) continue;

        const dxF = e.x - (mario.x + mario.w);
        const dxB = mario.x - (e.x + e.w);
        const approachRange = e.shellState === 'sliding' ? 150 : e.kind === 'bulrush' ? 125 : 108;
        const frontThreat = dxF >= -8 && dxF <= approachRange;
        const backThreat = e.vx > 0 && dxB >= -6 && dxB <= 42;
        if ((frontThreat || backThreat) && e.y + e.h >= mario.y - 24 && e.y <= footY + 24) {
          enemyDanger = true;
          enemyTarget = e;
          if ((frontThreat && dxF <= 44) || backThreat) enemyTooClose = true;
          break;
        }
      }

      // 顺手头顶有大象果/问号砖且安全时顶一下
      let hitQuestionAbove = false;
      if (mario.onGround && !pitAhead && !enemyDanger && obsH === 0) {
        for (let dc = 0; dc <= 1; dc++) {
          const qTile = tileAt(marioCol + dc, footRow - 4);
          if (qTile === 3) {
            hitQuestionAbove = true;
            break;
          }
        }
      }

      const nearFlag = flagX - mario.x <= 130 && flagX - mario.x >= 20;
      const approachingWonderGoal =
        (!wonder.flower.collected &&
          wonder.flower.x - centerX > -12 &&
          wonder.flower.x - centerX < 100) ||
        (!wonder.seed.collected &&
          wonder.seed.x - centerX > -12 &&
          wonder.seed.x - centerX < 100);
      const holdScale = isLowGrav ? 0.44 : 1;

      // 头顶 3~4 格存在阻挡砖块时，限制跳跃高度防撞砖回弹（尤其针对跳跳花与问号砖组合区）
      const ceilingBlockAhead =
        isSolid(tileAt(marioCol + 1, footRow - 4)) ||
        isSolid(tileAt(marioCol + 2, footRow - 4)) ||
        isSolid(tileAt(marioCol + 1, footRow - 3));

      // 若前方是跳跳花且头顶有砖，靠近至 70px 再短跳以免撞头顶砖回落
      if (
        enemyDanger &&
        enemyTarget &&
        enemyTarget.kind === 'hoppycat' &&
        ceilingBlockAhead &&
        enemyTarget.x - (mario.x + mario.w) > 70
      ) {
        enemyDanger = false;
      }

      if (mario.onGround) {
        if (mustReleaseJump) {
          if (enemyTooClose) {
            right = false;
            left = true;
            run = false;
            label = '避让起跳';
          }
        } else if (pitAhead) {
          jump = true;
          const rawHold = pitWidth >= 4 ? 32 : 18;
          memory.holdFrames = Math.max(6, Math.round(rawHold * holdScale));
          targetX = (pitCol + 2.5) * tileSize;
          targetY = footY;
          label = '跨谷飞跃';
        } else if (nearFlag) {
          jump = true;
          memory.holdFrames = Math.max(8, Math.round(30 * holdScale));
          targetX = flagX;
          targetY = 180;
          label = '冲刺夺旗';
        } else if (enemyDanger) {
          const emergency =
            enemyTarget &&
            enemyTarget.x - (mario.x + mario.w) < 28 &&
            enemyTarget.x + enemyTarget.w > mario.x &&
            mario.vx > 80;
          jump = true;
          if (emergency) {
            right = false;
            left = true;
            run = false;
          }
          const tallAhead = obstacleHeightAhead(marioCol + 1, 5, footRow) >= 3;
          const rawHold = ceilingBlockAhead ? 5 : tallAhead ? 28 : 15;
          memory.holdFrames = Math.max(6, Math.round(rawHold * holdScale));
          targetX = enemyTarget ? enemyTarget.x + 14 : mario.x + 54;
          targetY = enemyTarget ? enemyTarget.y : footY - 40;
          label = enemyTarget && enemyTarget.kind === 'bulrush' ? '踩牛高跃' : '踩怪跃敌';
        } else if (blockAhead1 || obsH > 0) {
          jump = true;
          const rawHold = obsH >= 3 ? 30 : 16;
          memory.holdFrames = Math.max(6, Math.round(rawHold * holdScale));
          targetX = (marioCol + 2) * tileSize;
          targetY = (footRow - Math.max(1, obsH)) * tileSize;
          label = '跃过障碍';
        } else if (hitQuestionAbove && !approachingWonderGoal) {
          jump = true;
          memory.holdFrames = Math.max(5, Math.round(14 * holdScale));
          label = '顶问号砖';
        }
      } else {
        // 空中处理：保持上升跳高、蹬墙跳、滑翔伞跨越宽谷与落地刹车避险
        if (mario.onWall === 1 && !memory.prevJump) {
          jump = true;
          label = '蹬墙跳';
        } else if (memory.holdFrames > 0 && mario.vy < 0) {
          jump = true;
          memory.holdFrames -= 1;
        } else if (
          badge === 'parachute' &&
          mario.vy > 0 &&
          !approachingWonderGoal &&
          (!hasSolidBelow(marioCol, 13) || !hasSolidBelow(marioCol + 1, 13))
        ) {
          // 下方或前方紧邻深谷时展开帽子滑翔伞安全飘过！接近惊奇花/种子或头顶回到安全地面上方立刻收伞
          jump = true;
          label = '帽子滑翔';
        }

        // 星夜低重力或高跳落向深渊边界时轻点刹车防冲出浮岛
        let airBraked = false;
        if (mario.vy > 40 && mario.vx > 80 && hasSolidBelow(marioCol, 11)) {
          const predCol = Math.floor((centerX + mario.vx * 0.22) / tileSize);
          if (predCol > marioCol && !hasSolidBelow(predCol, 11)) {
            right = false;
            left = true;
            run = false;
            airBraked = true;
            label = '浮岛稳落';
          }
        }

        if (!airBraked && mario.vy > 60 && hasSolidBelow(marioCol, 13)) {
          for (let i = 0; i < enemies.length; i++) {
            const e = enemies[i];
            if (e.kind === 'piranha') continue;
            if (e.kind === 'bulrush' && e.vx > 120 && e.x > mario.x + 24) continue;
            const dx = e.x - (mario.x + mario.w);
            if (dx > -10 && dx < 120 && footY <= e.y + 16 && Math.abs(e.vy) < 40) {
              const dtLand = Math.max(0.02, (e.y - footY) / Math.max(120, mario.vy));
              const predGap = e.x + e.vx * dtLand - (mario.x + mario.w + mario.vx * dtLand);
              if (predGap >= -16 && predGap <= 42) {
                if (badge === 'parachute' && !isLowGrav) {
                  jump = true;
                  label = '滑翔越敌';
                } else {
                  right = false;
                  left = true;
                  run = false;
                  label = '空中避敌';
                }
                break;
              }
            }
          }
        }
      }
    }
  }

  // 4. 卡墙 Watchdog 自救
  if (memory.lastWorld !== state.worldLabel || mario.x < memory.lastProgressX - 180) {
    memory.lastWorld = state.worldLabel;
    memory.lastProgressX = mario.x;
    memory.stuckTicks = 0;
    memory.escapeTicks = 0;
    memory.holdFrames = 0;
  }
  if (waitingHazard || standingPipe) {
    memory.stuckTicks = 0;
  } else if (mario.x > memory.lastProgressX + 1) {
    memory.lastProgressX = mario.x;
    memory.stuckTicks = 0;
  } else if (flagX - mario.x > 40) {
    memory.stuckTicks += 1;
  }

  if (memory.stuckTicks > 48 && memory.escapeTicks <= 0) {
    memory.escapeTicks = 28;
    memory.stuckTicks = 0;
  }
  if (memory.escapeTicks > 0) {
    memory.escapeTicks -= 1;
    if (memory.escapeTicks > 16) {
      left = true;
      right = false;
      jump = false;
      label = '后退助跑';
    } else {
      left = false;
      right = true;
      jump = !mustReleaseJump;
      memory.holdFrames = 18;
      label = '脱困飞跃';
    }
  }

  if (mustReleaseJump) jump = false;
  if (mustReleaseAction) action = false;
  memory.prevJump = jump;
  memory.prevAction = action;

  return {
    left,
    right,
    down,
    jump,
    run,
    action,
    debug: { label, targetX, targetY },
  };
}
