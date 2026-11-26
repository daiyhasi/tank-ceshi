/**
 * 内置基准通关 AI：支持全部 5 大经典关（1-1、1-2、1-4、8-1、8-3）全自动稳定通关
 * 接口规范：decide(state, memory) -> { left, right, down, jump, run, shoot, debug }
 */
function decide(state, memory) {
  const { mario, localGrid, localStartCol, tileSize, enemies, movingPlatforms, flagX, constants } =
    state;
  const firebars = state.firebars || [];
  const hazards = state.hazards || [];

  // 若切换了关卡或重置了进度，清空临时计时器
  if (memory.levelIndex !== state.levelIndex || memory.tick > state.tick) {
    memory.levelIndex = state.levelIndex;
    memory.holdFrames = 0;
    memory.prevJump = false;
    memory.lastProgressX = mario.x;
    memory.stuckTicks = 0;
    memory.escapeTicks = 0;
    memory.shootCooldown = 0;
  }
  memory.tick = state.tick;
  if (memory.shootCooldown > 0) memory.shootCooldown -= 1;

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
      t === 10 ||
      t === 14
    );
  }

  function tileAt(globalCol, row) {
    if (row < 0 || row >= state.levelRows) return 0;
    const lc = globalCol - localStartCol;
    if (lc < 0 || lc >= 17) return 0;
    return localGrid[row][lc];
  }

  function hasSolidBelow(globalCol, startRow) {
    const r0 = Math.max(3, startRow);
    for (let r = r0; r < state.levelRows; r++) {
      if (isSolid(tileAt(globalCol, r))) return true;
    }
    return false;
  }

  function obstacleHeightAhead(startCol, maxLookCols, footRow) {
    let maxObsH = 0;
    const minScanRow = 3; // 忽略 1-2 第 2 行天花板
    const bodyHeightRows = mario.h > 18 ? 2 : 1;
    for (let dc = 0; dc <= maxLookCols; dc++) {
      const c = startCol + dc;
      // 只有脚下高度（或大马里奥身体高度）确实存在实体时才算前方阻挡，不误判高空悬空砖
      let blockingRow = -1;
      for (let br = 1; br <= bodyHeightRows; br++) {
        const r = footRow - br;
        if (r >= minScanRow && isSolid(tileAt(c, r))) {
          blockingRow = r;
          break;
        }
      }
      if (blockingRow === -1) continue;

      let topSolidRow = blockingRow;
      while (topSolidRow - 1 >= minScanRow && isSolid(tileAt(c, topSolidRow - 1))) {
        topSolidRow -= 1;
      }
      const h = footRow - topSolidRow;
      if (h > maxObsH) maxObsH = h;
    }
    return maxObsH;
  }

  function buildPreviewArc(vx, vy) {
    const pts = [];
    let ax = mario.x + mario.w / 2;
    let ay = mario.y + mario.h / 2;
    let avy = vy;
    const dt = constants.dt * 2;
    for (let i = 0; i < 8; i++) {
      avy += constants.gravityHold * dt;
      ax += vx * dt;
      ay += avy * dt;
      pts.push({ x: ax, y: ay });
    }
    return pts;
  }

  const centerX = mario.x + mario.w / 2;
  const footY = mario.y + mario.h;
  const marioCol = Math.floor(centerX / tileSize);
  const footRow = Math.min(state.levelRows, Math.floor((footY + 1) / tileSize));

  let left = false;
  let right = true;
  let down = false;
  let jump = false;
  let run = true;
  let shoot = false;
  let label = '冲刺前进';
  let targetX = mario.x + 48;
  let targetY = footY;

  // 落地上升沿保障：只要刚落地且上一帧还按着跳，强制松手 1 帧以便下帧可靠重新起跳
  const mustReleaseForNextJump = mario.onGround && Boolean(memory.prevJump);
  if (mario.onGround) {
    memory.holdFrames = 0;
    memory.jumpingToShore = false;
    memory.targetPlatX = 0;
  }

  // 1. 火焰马里奥优先远程清障
  if (mario.power === 'fire' && memory.shootCooldown <= 0) {
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.kind === 'piranha' && (e.piranhaOffset ?? 24) >= 18) continue;
      if (e.x > mario.x + 10 && e.x - mario.x < 136 && Math.abs(e.y - mario.y) < 36) {
        shoot = true;
        memory.shootCooldown = 14;
        label = '火球清障';
        break;
      }
    }
  }

  // 2. 检查当前是否站在移动升降平台上，或前方紧邻超宽深渊 + 移动平台 (1-2 关键机制)
  let standingPlat = null;
  if (mario.onGround && movingPlatforms.length > 0) {
    for (let i = 0; i < movingPlatforms.length; i++) {
      const pl = movingPlatforms[i];
      if (
        mario.x + mario.w > pl.x + 1 &&
        mario.x < pl.x + pl.w - 1 &&
        Math.abs(footY - pl.y) <= 4
      ) {
        standingPlat = pl;
        break;
      }
    }
  }

  let wideAbyssStartCol = -1;
  if (movingPlatforms.length > 0) {
    let emptyRun = 0;
    for (let dc = 1; dc <= 7; dc++) {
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

  if (standingPlat) {
    let nextPlat = null;
    for (let i = 0; i < movingPlatforms.length; i++) {
      const cand = movingPlatforms[i];
      if (cand.x > standingPlat.x + 8 && (!nextPlat || cand.x < nextPlat.x)) {
        nextPlat = cand;
      }
    }

    const desiredStandX = standingPlat.x + standingPlat.w * 0.70;
    targetX = nextPlat ? nextPlat.x + nextPlat.w * 0.5 : standingPlat.x + standingPlat.w + 76;
    targetY = nextPlat ? nextPlat.y : 208;

    let readyToLeap = false;
    if (nextPlat) {
      if (standingPlat.y <= 158 && nextPlat.y >= standingPlat.y - 20 && nextPlat.y <= 186) {
        readyToLeap = true;
      }
    } else if (standingPlat.y <= 168) {
      readyToLeap = true;
    }

    if (readyToLeap && !mustReleaseForNextJump) {
      right = true;
      left = false;
      run = true;
      jump = true;
      memory.holdFrames = 22;
      if (nextPlat) {
        memory.targetPlatX = nextPlat.x;
      } else {
        memory.jumpingToShore = true;
      }
      label = '平台跃进';
    } else {
      waitingHazard = true;
      run = false;
      if (centerX < desiredStandX - 4) {
        right = true;
        left = false;
      } else if (centerX > desiredStandX + 4) {
        right = false;
        left = true;
      } else {
        right = false;
        left = false;
      }
      label = '等升降梯';
    }
  } else if (
    mario.onGround &&
    wideAbyssStartCol !== -1 &&
    wideAbyssStartCol - marioCol <= 3 &&
    movingPlatforms.length > 0
  ) {
    let firstPlat = null;
    for (let i = 0; i < movingPlatforms.length; i++) {
      const pl = movingPlatforms[i];
      if (pl.x > mario.x && (!firstPlat || pl.x < firstPlat.x)) {
        firstPlat = pl;
      }
    }
    if (firstPlat) {
      const edgeStopX = wideAbyssStartCol * tileSize - mario.w - 6;
      const platInWindow = firstPlat.y >= 112 && firstPlat.y <= 188;
      targetX = firstPlat.x + firstPlat.w * 0.5;
      targetY = firstPlat.y;

      if (platInWindow && centerX >= edgeStopX - 18 && !mustReleaseForNextJump) {
        right = true;
        left = false;
        run = true;
        jump = true;
        memory.holdFrames = 22;
        label = '登移动梯';
      } else if (mario.x < edgeStopX - 6) {
        right = true;
        left = false;
        run = false;
        label = '走近深渊';
      } else if (mario.x > edgeStopX + 2) {
        right = false;
        left = true;
        run = false;
        waitingHazard = true;
        label = '等升降梯';
      } else {
        right = false;
        left = false;
        run = false;
        waitingHazard = true;
        label = '等升降梯';
      }
    }
  } else if (
    !mario.onGround &&
    !memory.jumpingToShore &&
    movingPlatforms.length > 0 &&
    (wideAbyssStartCol !== -1 || !hasSolidBelow(marioCol, 13))
  ) {
    const minPlatX = memory.targetPlatX || 0;
    let targetPlat = null;
    for (let i = 0; i < movingPlatforms.length; i++) {
      const pl = movingPlatforms[i];
      if (pl.x >= minPlatX - 4 && pl.x + pl.w >= mario.x + 2) {
        if (!targetPlat || pl.x < targetPlat.x) targetPlat = pl;
      }
    }
    if (targetPlat && targetPlat.x - mario.x < 96) {
      const platMid = targetPlat.x + targetPlat.w * 0.5;
      const leadX = centerX + mario.vx * 0.16;
      targetX = platMid;
      targetY = targetPlat.y;
      if (leadX > platMid + 5) {
        right = false;
        left = mario.vx > -15;
        run = false;
      } else if (leadX < platMid - 5) {
        right = true;
        left = false;
      } else {
        right = false;
        left = false;
        run = false;
      }
      if (memory.holdFrames > 0 && mario.vy < 0) {
        jump = true;
        memory.holdFrames -= 1;
      }
      label = '瞄准平台';
    }
  }

  // 3. 常规地上/地下推进逻辑
  if (!waitingHazard && !standingPlat && label !== '瞄准平台') {
    // 3.1 检查前方食人花威胁（地面靠近管口停等；空中仅当尚在管前且高度低于花顶时落回地面等待，绝不在管口正上方倒车）
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.kind !== 'piranha') continue;
      const dx = e.x - mario.x;
      if (dx > 8 && dx < 46) {
        const outDanger =
          (e.piranhaOffset ?? 24) < 19 ||
          e.piranhaPhase === 'rising' ||
          e.piranhaPhase === 'open';
        const marioBelowTop = footY > e.y - 2;
        if (outDanger && marioBelowTop) {
          waitingHazard = true;
          right = false;
          left = mario.onGround && dx < 24;
          run = false;
          targetX = e.x + 8;
          targetY = e.y;
          label = '躲食人花';
          break;
        }
      }
    }

    // 3.1b 1-4 旋转火棒节奏等待（仅站在安全实地上且正前方存在旋转火棒时探测危险扇区）
    let highJumpOverFirebar = false;
    if (!waitingHazard && mario.onGround && firebars.length > 0 && hasSolidBelow(marioCol, footRow)) {
      for (let i = 0; i < firebars.length; i++) {
        const fb = firebars[i];
        const dxPivot = fb.pivotX - centerX;
        if (dxPivot < -8 || dxPivot > 48) continue;
        // 若是地面石墩火棒（pivotY >= 164），需等火棒旋转离开上半区与右半区后再大跳飞越，避免落地被回扫打中
        if (fb.pivotY >= 164) {
          const a0 = fb.angle;
          const a1 = fb.angle + fb.angularSpeed * 0.35;
          const dangerous0 = Math.sin(a0) < 0.45 || Math.cos(a0) > 0.6;
          const dangerous1 = Math.sin(a1) < 0.25;
          if (dxPivot >= 6 && (dangerous0 || dangerous1)) {
            waitingHazard = true;
            right = false;
            left = dxPivot < 28;
            run = false;
            targetX = fb.pivotX;
            targetY = fb.pivotY;
            label = '等火棒';
            break;
          }
          if (dxPivot >= -4 && dxPivot <= 38) {
            highJumpOverFirebar = true;
          }
        } else {
          // 悬挂在高台处的火棒：检测未来 0.25s 是否有球扫进当前头顶路径
          let barSweep = false;
          for (let dt = 0; dt <= 0.25; dt += 0.12) {
            const a = fb.angle + fb.angularSpeed * dt;
            const cosA = Math.cos(a);
            const sinA = Math.sin(a);
            for (let k = 1; k < fb.balls; k++) {
              const bx = fb.pivotX + cosA * k * fb.spacing;
              const by = fb.pivotY + sinA * k * fb.spacing;
              if (
                bx >= mario.x - 2 &&
                bx <= mario.x + 36 &&
                by >= mario.y - 6 &&
                by <= footY + 4
              ) {
                barSweep = true;
                break;
              }
            }
            if (barSweep) break;
          }
          if (barSweep) {
            waitingHazard = true;
            right = false;
            left = dxPivot < 22;
            run = false;
            targetX = fb.pivotX;
            targetY = fb.pivotY;
            label = '避火棒';
            break;
          }
        }
      }
    }

    // 3.1c 8-3 飞锤弹幕闪避 + 1-4 库巴及其喷火应对
    let jumpLowBowserFire = false;
    if (!waitingHazard && hazards.length > 0) {
      for (let i = 0; i < hazards.length; i++) {
        const h = hazards[i];
        if (h.kind === 'hammer' && mario.onGround && hasSolidBelow(marioCol - 1, footRow)) {
          let willHit = false;
          for (let t = 0.04; t <= 0.24; t += 0.06) {
            const hx = h.x + h.vx * t;
            const hy = h.y + h.vy * t + 0.5 * 520 * t * t;
            if (
              hx + h.w >= mario.x - 4 &&
              hx <= mario.x + mario.w + 18 &&
              hy + h.h >= mario.y - 4 &&
              hy <= footY + 4
            ) {
              willHit = true;
              break;
            }
          }
          if (willHit) {
            waitingHazard = true;
            right = false;
            left = h.x >= mario.x;
            run = false;
            targetX = h.x;
            targetY = h.y;
            label = '躲避飞锤';
            break;
          }
        } else if (h.kind === 'bowser_fire') {
          const dxFire = h.x - (mario.x + mario.w);
          if (dxFire >= -4 && dxFire <= 52 && h.y + h.h >= mario.y && h.y <= footY + 2) {
            if (h.y + h.h > mario.y + 4) {
              jumpLowBowserFire = true;
              targetX = h.x;
              targetY = h.y;
            }
          }
        }
      }
    }

    let jumpHighBridgeShelf = false;
    if (!waitingHazard && !jumpLowBowserFire) {
      for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        if (e.kind !== 'bowser') continue;
        const dxBowser = e.x - (mario.x + mario.w);
        if (dxBowser >= -12 && dxBowser <= 112) {
          // 优先检查 1-4 铁桥上方 row 6 绕行石台：能跳上去则直接从高空安全绕过库巴砍斧头
          const hasUpperBridge =
            isSolid(tileAt(marioCol + 1, 6)) ||
            isSolid(tileAt(marioCol + 2, 6)) ||
            isSolid(tileAt(marioCol + 3, 6));
          if (
            mario.onGround &&
            footRow === 10 &&
            hasUpperBridge &&
            dxBowser >= 28 &&
            !mustReleaseForNextJump
          ) {
            jumpHighBridgeShelf = true;
            break;
          }
          // 若无高台，库巴高跳时果断从下方钻过砍斧头，否则原地等他起跳
          const canDuckUnder = e.y + e.h <= mario.y - 1;
          if (!canDuckUnder && dxBowser <= 48 && mario.onGround) {
            waitingHazard = true;
            right = false;
            left = dxBowser < 20 && hasSolidBelow(marioCol - 1, footRow);
            run = false;
            targetX = e.x + 12;
            targetY = e.y;
            label = '等库巴跳';
          } else if (canDuckUnder) {
            right = true;
            left = false;
            run = true;
            jump = false;
            label = '钻过库巴';
          }
          break;
        }
      }
    }

    if (jumpHighBridgeShelf) {
      waitingHazard = false;
      right = true;
      left = false;
      run = true;
      jump = true;
      memory.holdFrames = 22;
      label = '上桥绕库巴';
    } else if (jumpLowBowserFire && mario.onGround && !mustReleaseForNextJump) {
      waitingHazard = false;
      right = true;
      left = false;
      run = true;
      jump = true;
      memory.holdFrames = 14;
      label = '跳躲龙焰';
    }

    if (waitingHazard) {
      if (mario.onGround && !mustReleaseForNextJump) {
        for (let i = 0; i < enemies.length; i++) {
          const e = enemies[i];
          if (e.kind === 'piranha' || e.kind === 'bowser') continue;
          const dx = e.x - (mario.x + mario.w);
          const dxBack = mario.x - (e.x + e.w);
          if (
            ((dx >= -4 && dx < 26) || (e.vx > 0 && dxBack >= -4 && dxBack < 20)) &&
            e.y + e.h >= mario.y - 4 &&
            e.y <= footY + 8
          ) {
            jump = true;
            left = false;
            memory.holdFrames = 14;
            label = '原地跳避';
            break;
          }
        }
      } else if (!mario.onGround) {
        if (memory.holdFrames > 0 && mario.vy < 0) {
          jump = true;
          memory.holdFrames -= 1;
        }
        // 等待落回地面时，若正向左滑向下方敌人，主动轻刹避开侧面相撞
        if (mario.vy > 0 && mario.vx < -20) {
          for (let i = 0; i < enemies.length; i++) {
            const e = enemies[i];
            if (e.kind === 'piranha' || e.kind === 'bowser') continue;
            if (
              e.y >= footY - 4 &&
              e.y <= footY + 72 &&
              mario.x > e.x - 4 &&
              mario.x < e.x + e.w + 36
            ) {
              left = false;
              right = true;
              run = false;
              label = '落回避怪';
              break;
            }
          }
        }
      }
    }

    if (!waitingHazard) {
      // 3.2 探测前方坑洞并测量连续坑宽与落脚宽度（2~3 格微岛防冲过头）
      let pitAhead = false;
      let pitCol = -1;
      const inColOffset = centerX - marioCol * tileSize;
      if (!hasSolidBelow(marioCol + 1, footRow) && inColOffset >= 4) {
        pitAhead = true;
        pitCol = marioCol + 1;
      } else if (!hasSolidBelow(marioCol, footRow)) {
        pitAhead = true;
        pitCol = marioCol;
      } else if (
        footRow <= 11 &&
        !isSolid(tileAt(marioCol + 1, footRow)) &&
        inColOffset >= 4 &&
        (!hasSolidBelow(marioCol + 2, 13) ||
          !hasSolidBelow(marioCol + 3, 13) ||
          !hasSolidBelow(marioCol + 4, 13))
      ) {
        pitAhead = true;
        pitCol = marioCol + 3;
      }

      let pitWidth = 0;
      let landWidthAfterPit = 6;
      if (pitAhead) {
        let cScan = pitCol;
        while (pitWidth < 7 && !hasSolidBelow(cScan, 13)) {
          pitWidth += 1;
          cScan += 1;
        }
        landWidthAfterPit = 0;
        while (landWidthAfterPit < 6 && hasSolidBelow(cScan, 11)) {
          landWidthAfterPit += 1;
          cScan += 1;
        }
      }

      // 3.3 探测前方墙体/水管/阶梯障碍
      const blockAhead1 = isSolid(tileAt(marioCol + 1, footRow - 1));
      const blockAhead2 = isSolid(tileAt(marioCol + 2, footRow - 1));
      const lowStep =
        isSolid(tileAt(marioCol + 1, footRow - 1)) && !isSolid(tileAt(marioCol + 1, footRow - 2));
      const obsH = obstacleHeightAhead(marioCol + 1, 2, footRow);

      // 3.4 探测前方或身后逼近的板栗仔/乌龟/滑行龟壳（1-2 低空砖顶下收窄提前起跳距离，避免撞顶提前坠落）
      const veryLowCeiling =
        isSolid(tileAt(marioCol, footRow - 3)) ||
        isSolid(tileAt(marioCol + 1, footRow - 3)) ||
        isSolid(tileAt(marioCol + 2, footRow - 3));
      const lowCeilingAhead =
        veryLowCeiling ||
        isSolid(tileAt(marioCol, footRow - 4)) ||
        isSolid(tileAt(marioCol + 1, footRow - 4)) ||
        isSolid(tileAt(marioCol + 2, footRow - 4));

      let enemyDanger = false;
      let enemyTooClose = false;
      let enemyTarget = null;
      for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        if (e.kind === 'piranha' || e.kind === 'bowser') continue;
        const dxFront = e.x - (mario.x + mario.w);
        const dxBack = mario.x - (e.x + e.w);
        const safeApproach =
          e.shellState === 'sliding'
            ? 80
            : e.vx > 0
              ? 24
              : lowCeilingAhead
                ? 36
                : 62;
        const frontThreat = dxFront >= -4 && dxFront <= safeApproach;
        const backThreat = e.vx > 0 && dxBack >= -4 && dxBack <= 20;
        const minOverlapY = e.kind === 'hammer_bro' ? mario.y - 2 : mario.y - 12;
        if ((frontThreat || backThreat) && e.y + e.h >= minOverlapY && e.y <= footY + 12) {
          enemyDanger = true;
          enemyTarget = e;
          if ((frontThreat && dxFront <= 26) || backThreat) enemyTooClose = true;
          break;
        }
      }

      // 3.5 接近终点旗杆前助跑高跳抓旗杆（城堡砍斧关不需要抓高跳）
      const nearFlag = state.theme !== 'castle' && flagX - mario.x <= 48 && flagX - mario.x >= 8;

      if (mario.onGround) {
        if (mustReleaseForNextJump) {
          // 落地松手的那 1 帧，若敌人贴脸则先向左避让不撞脸
          if (enemyTooClose) {
            right = false;
            left = true;
            run = false;
            label = '避让踩怪';
          }
        } else if (jumpLowBowserFire) {
          jump = true;
          memory.holdFrames = 14;
          label = '跳躲龙焰';
        } else if (highJumpOverFirebar) {
          jump = true;
          memory.holdFrames = 21;
          label = '飞跃火棒';
        } else if (pitAhead) {
          jump = true;
          const onMicroIsland =
            !hasSolidBelow(marioCol + 1, 13) && !hasSolidBelow(marioCol - 2, 13);
          const tallStepAfterPit = obstacleHeightAhead(pitCol, 5, 13) >= 3;
          if (landWidthAfterPit > 0 && landWidthAfterPit <= 3) {
            memory.holdFrames =
              pitWidth <= 2 ? 4 : pitWidth === 3 ? 6 : footRow <= 11 ? 7 : 13;
          } else {
            memory.holdFrames =
              onMicroIsland || pitWidth >= 4 || tallStepAfterPit
                ? 26
                : pitWidth === 3
                  ? mario.vx < 145
                    ? 22
                    : 17
                  : 12;
          }
          targetX = (pitCol + 2.5) * tileSize;
          targetY = footY;
          label = '飞跃深坑';
        } else if (nearFlag) {
          jump = true;
          memory.holdFrames = 22;
          targetX = flagX;
          targetY = 64;
          label = '冲刺抓旗';
        } else if (enemyDanger) {
          const lowCeiling =
            isSolid(tileAt(marioCol, footRow - 3)) ||
            isSolid(tileAt(marioCol + 1, footRow - 3)) ||
            isSolid(tileAt(marioCol, footRow - 4)) ||
            isSolid(tileAt(marioCol + 1, footRow - 4));
          const tallPipeAhead = obstacleHeightAhead(marioCol + 1, 7, footRow) >= 3;
          // 防止跳越地面敌人时误登锤子兄弟所在的上方砖台
          let upperHammerBroAhead = false;
          for (let i = 0; i < enemies.length; i++) {
            const e = enemies[i];
            if (
              e.kind === 'hammer_bro' &&
              e.x > mario.x + 16 &&
              e.x - mario.x < 140 &&
              e.y < mario.y - 24
            ) {
              upperHammerBroAhead = true;
              break;
            }
          }
          const emergencyClose =
            enemyTarget &&
            enemyTarget.x - (mario.x + mario.w) < 16 &&
            enemyTarget.x + enemyTarget.w > mario.x &&
            mario.vx > 45;
          jump = true;
          if (emergencyClose) {
            right = false;
            left = true;
            run = false;
          }
          memory.holdFrames = veryLowCeiling
            ? 2
            : lowCeiling || upperHammerBroAhead
              ? 4
              : tallPipeAhead || (enemyTarget && enemyTarget.shellState === 'sliding')
                ? 30
                : 14;
          targetX = enemyTarget ? enemyTarget.x + 8 : mario.x + 32;
          targetY = enemyTarget ? enemyTarget.y : footY - 24;
          label = '踩怪跃敌';
        } else if (blockAhead1 || blockAhead2 || obsH > 0) {
          jump = true;
          memory.holdFrames = lowStep ? 10 : obsH >= 3 ? (mario.vx < 60 ? 30 : 21) : 15;
          targetX = (marioCol + 2) * tileSize;
          targetY = (footRow - Math.max(1, obsH)) * tileSize;
          label = '越过障碍';
        }
      } else {
        // 空中处理：继续保持上升跳高，并防止冲过微岛或下落撞怪
        if (memory.holdFrames > 0 && mario.vy < 0) {
          jump = true;
          memory.holdFrames -= 1;
        }
        // 空中稳落：当前正下方有立足点，但按当前水平速度落下会飞过边缘掉进前方深坑时主动轻刹
        let airBraked = false;
        if (mario.vy > 30 && mario.vx > 30 && hasSolidBelow(marioCol, 11)) {
          const dropDist = Math.max(0, 208 - footY);
          const avgVy = Math.min(320, mario.vy + 0.5 * 1320 * 0.16);
          const tLand = Math.min(0.45, dropDist / Math.max(120, avgVy));
          const predCol = Math.floor((centerX + mario.vx * tLand) / tileSize);
          if (predCol > marioCol && !hasSolidBelow(predCol, 11)) {
            right = false;
            left = true;
            run = false;
            airBraked = true;
            label = '空中稳落';
          }
        }
        // 空中侧面避怪（安全地面上方）：用下落时间前瞻是否会刚好落在迎面怪正前方导致贴脸碰撞
        const groundSafeBelow = hasSolidBelow(marioCol, 13) && hasSolidBelow(marioCol + 1, 13);
        if (!airBraked && groundSafeBelow) {
          for (let i = 0; i < enemies.length; i++) {
            const e = enemies[i];
            if (e.kind === 'piranha' || e.kind === 'bowser') continue;
            const dx = e.x - (mario.x + mario.w);
            const sideThreat = dx > -4 && dx < 24 && footY > e.y + 3 && mario.y < e.y + e.h;

            let predFallInFront = false;
            if (mario.vy > 40 && e.y >= footY - 8 && mario.x + mario.w <= e.x + 6) {
              const dtLand = Math.max(0, (e.y - footY) / Math.max(140, mario.vy));
              if (dtLand <= 0.24) {
                const predGap = e.x + e.vx * dtLand - (mario.x + mario.w + mario.vx * dtLand);
                if (predGap >= -4 && predGap <= 22) {
                  predFallInFront = true;
                }
              }
            }

            if (sideThreat || predFallInFront) {
              right = false;
              left = true;
              run = false;
              label = '空中避怪';
              break;
            }
          }
        }
      }
    }
  }

  // 4. 卡墙自救 Watchdog（仅在非主动等待时检测右向推进是否停滞；死亡重生后同步重置进度基准）
  if (memory.lastWorld !== state.worldLabel || mario.x < memory.lastProgressX - 80) {
    memory.lastWorld = state.worldLabel;
    memory.lastProgressX = mario.x;
    memory.stuckTicks = 0;
    memory.escapeTicks = 0;
    memory.holdFrames = 0;
  }
  if (waitingHazard || standingPlat) {
    memory.stuckTicks = 0;
  } else if (mario.x > memory.lastProgressX + 0.5) {
    memory.lastProgressX = mario.x;
    memory.stuckTicks = 0;
  } else if (flagX - mario.x > 20) {
    memory.stuckTicks += 1;
  }

  if (memory.stuckTicks > 40 && memory.escapeTicks <= 0) {
    memory.escapeTicks = 24;
    memory.stuckTicks = 0;
  }
  if (memory.escapeTicks > 0) {
    memory.escapeTicks -= 1;
    if (memory.escapeTicks > 14) {
      left = true;
      right = false;
      jump = false;
      label = '退步脱困';
    } else {
      left = false;
      right = true;
      jump = !mustReleaseForNextJump;
      memory.holdFrames = 20;
      label = '强跳脱困';
    }
  }

  // 严格强制落地松手 1 帧，确保下帧跳起脉冲生效
  if (mustReleaseForNextJump) {
    jump = false;
  }

  memory.prevJump = jump;

  const arc =
    jump || !mario.onGround
      ? buildPreviewArc(
          right ? constants.runMaxSpeed * 0.85 : left ? -70 : mario.vx,
          mario.onGround ? constants.runJumpVel : mario.vy
        )
      : undefined;

  return {
    left,
    right,
    down,
    jump,
    run,
    shoot,
    debug: {
      label,
      targetX,
      targetY,
      arc,
    },
  };
}
