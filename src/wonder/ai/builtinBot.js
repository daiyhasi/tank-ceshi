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
    fireBars = [],
    flagX,
    constants,
  } = state;

  // 切关、重生或接入时机变化时重置局部计时
  if (
    memory.levelIndex !== state.levelIndex ||
    memory.tick > state.tick ||
    (typeof memory.tick === 'number' && state.tick - memory.tick > 10) ||
    (typeof memory.lastX === 'number' && Math.abs(mario.x - memory.lastX) > 120)
  ) {
    memory.levelIndex = state.levelIndex;
    memory.holdFrames = 0;
    memory.prevJump = false;
    memory.prevAction = false;
    memory.lastProgressX = mario.x;
    memory.stuckTicks = 0;
    memory.escapeTicks = 0;
    memory.jumpingToShore = false;
    memory.targetPipeX = 0;
    memory.wallKickLeftTicks = 0;
    memory.bounceHoldTicks = 0;
    memory.fireWaitTicks = 0;
    memory.rightWallCoyoteTicks = 0;
  }
  memory.tick = state.tick;
  memory.lastX = mario.x;
  if (mario.onGround) {
    memory.rightWallCoyoteTicks = 0;
  } else if (mario.onWall === 1) {
    memory.rightWallCoyoteTicks = 8;
  } else if ((memory.rightWallCoyoteTicks || 0) > 0) {
    memory.rightWallCoyoteTicks -= 1;
  }

  const beatPhase = state.beat ? state.beat.phase : 'red';
  const beatTimeLeft = state.beat ? state.beat.timeLeft : 99;
  const isLowGrav =
    wonder.active &&
    (wonder.effect === 'low_gravity' || wonder.effect === 'rhythm_frenzy');

  function isBeatTile(t) {
    return t === 14 || t === 15;
  }

  function isBeatActive(t) {
    if (t === 14) return beatPhase === 'red';
    if (t === 15) return beatPhase === 'blue';
    return false;
  }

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
      t === 16 ||
      t === 17 ||
      isBeatActive(t)
    );
  }

  function isStandable(t) {
    return isSolid(t) || t === 13; // 包含单向白云平台、音符砖、冲刺带与当前激活节拍砖
  }

  function tileAt(globalCol, row) {
    if (row < 0 || row >= state.levelRows) return 0;
    const lc = globalCol - localStartCol;
    if (lc < 0 || lc >= 21) return 0;
    return localGrid[row][lc];
  }

  function findBeatAtCol(c, minRow, maxRow) {
    const r0 = Math.max(0, minRow);
    const r1 = Math.min(state.levelRows - 2, maxRow);
    for (let r = r0; r <= r1; r++) {
      const t = tileAt(c, r);
      if (isBeatTile(t)) {
        return { col: c, row: r, tile: t, active: isBeatActive(t) };
      }
    }
    return null;
  }

  function findTileRow(c, tileCode, minRow, maxRow) {
    const r0 = Math.max(0, minRow);
    const r1 = Math.min(state.levelRows - 1, maxRow);
    for (let r = r0; r <= r1; r++) {
      if (tileAt(c, r) === tileCode) return r;
    }
    return -1;
  }

  function isStandingOnBeatTile(curFootRow) {
    const c1 = Math.floor((mario.x + 2) / tileSize);
    const c2 = Math.floor((mario.x + mario.w - 2) / tileSize);
    for (let c = c1; c <= c2; c++) {
      if (isBeatTile(tileAt(c, curFootRow))) return true;
    }
    return false;
  }

  function isOnBounceNote(curFootRow, lookAheadCols) {
    const c1 = Math.floor((mario.x + 2) / tileSize);
    const c2 = Math.floor((mario.x + mario.w - 2) / tileSize) + (lookAheadCols || 0);
    for (let c = c1; c <= c2; c++) {
      for (let r = Math.max(0, curFootRow - 1); r <= Math.min(state.levelRows - 1, curFootRow); r++) {
        if (tileAt(c, r) === 16) return true;
      }
    }
    return false;
  }

  function predictFireBarAngle(fb, dt) {
    const mode = fb.mode || 'steady';
    if (mode === 'steady' || dt <= 0) {
      return fb.angle + fb.angularSpeed * dt;
    }

    const period = Math.max(0.4, fb.cyclePeriod || 2.4);
    const phase = fb.cyclePhase || 0;
    const slowMult = fb.slowMult ?? 0.28;
    const fastMult = fb.fastMult ?? 2.45;
    const wTimerScale =
      wonder.active && wonder.effect === 'rhythm_frenzy' ? 1.18 : 1;

    if (mode === 'beat_shift') {
      const fastOnRed = phase >= 0;
      const curPhase = state.beat ? state.beat.phase : 'red';
      const beatLeft = state.beat ? state.beat.timeLeft : 1.0;
      const curMult = (fastOnRed ? curPhase === 'red' : curPhase === 'blue')
        ? fastMult
        : slowMult;
      const nextMult = curMult === fastMult ? slowMult : fastMult;
      const t1 = Math.min(dt, Math.max(0, beatLeft));
      const t2 = Math.max(0, dt - t1);
      return fb.angle + fb.angularSpeed * (curMult * t1 + nextMult * t2);
    }

    if (mode === 'surge') {
      const surgeRatio = Math.max(0.15, Math.min(0.6, fb.surgeRatio ?? 0.34));
      const slowEnd = 1 - surgeRatio;
      const steps = 4;
      const h = dt / steps;
      let a = fb.angle;
      let ct = fb.cycleTimer || 0;
      for (let s = 0; s < steps; s++) {
        const midCt = ct + wTimerScale * h * 0.5;
        const u = ((((midCt + phase) % period) + period) % period) / period;
        const mult =
          u < slowEnd - 0.08
            ? slowMult
            : u < slowEnd
              ? slowMult * 0.4
              : fastMult;
        a += fb.angularSpeed * mult * h;
        ct += wTimerScale * h;
      }
      return a;
    }

    // pendulum（回马枪折返快慢刀，闭式精准预测）
    const base = fb.baseAngle ?? fb.angle;
    const arc = fb.swingArc ?? 1.2;
    const dir = fb.angularSpeed >= 0 ? 1 : -1;
    const ctFuture = (fb.cycleTimer || 0) + dt * wTimerScale;
    const u = ((((ctFuture + phase) % period) + period) % period) / period;
    if (u < 0.62) {
      const p = u / 0.62;
      return base + dir * arc * (-Math.cos(Math.PI * p));
    }
    if (u < 0.72) {
      return base + dir * arc;
    }
    const p = (u - 0.72) / 0.28;
    const s = 1 - 2 * p * p * (3 - 2 * p);
    return base + dir * arc * s;
  }

  function fireBarHitsBox(fb, dt, rx, ry, rw, rh, pad) {
    const p = pad || 0;
    const arms = fb.arms || 1;
    const baseA = predictFireBarAngle(fb, dt);
    for (let arm = 0; arm < arms; arm++) {
      const a = baseA + (arm * Math.PI * 2) / arms;
      const cosA = Math.cos(a);
      const sinA = Math.sin(a);
      for (let k = 1; k < fb.balls; k++) {
        const bx = fb.pivotX + cosA * k * fb.spacing;
        const by = fb.pivotY + sinA * k * fb.spacing;
        if (
          bx + 6 + p >= rx &&
          bx - 6 - p <= rx + rw &&
          by + 6 + p >= ry &&
          by - 6 - p <= ry + rh
        ) {
          return true;
        }
      }
    }
    return false;
  }

  function hasOverheadFireBar(cx, fy) {
    for (let i = 0; i < fireBars.length; i++) {
      const fb = fireBars[i];
      const rad = fb.radius || fb.balls * 21;
      if (fb.pivotY < fy - 36 && Math.abs(fb.pivotX - cx) <= rad + 60) {
        return true;
      }
    }
    return false;
  }

  function hasSolidBelow(globalCol, startRow) {
    const r0 = Math.max(0, startRow);
    for (let r = r0; r < state.levelRows; r++) {
      if (isStandable(tileAt(globalCol, r))) return true;
    }
    return false;
  }

  function anyFireBarHits(dt, px, py, pad = 3) {
    for (let i = 0; i < fireBars.length; i++) {
      const fb = fireBars[i];
      if (Math.abs(fb.pivotX - (px + mario.w * 0.5)) > (fb.radius || fb.balls * 21) + 40) continue;
      if (fireBarHitsBox(fb, dt, px, py, mario.w, mario.h, pad)) return true;
    }
    return false;
  }

  function obstacleHeightAhead(startCol, maxLookCols, footRow) {
    let maxObsH = 0;
    const bodyRows = mario.h > 40 ? 2 : 1;
    for (let dc = 0; dc <= maxLookCols; dc++) {
      const c = startCol + dc;
      // 遇到深渊断崖立刻停止向后透视，避免把对岸高台误判为眼前地面障碍而过早起跳
      if (!hasSolidBelow(c, footRow)) break;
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

  function wallTotalHeight(c, refFootRow) {
    let touchRow = -1;
    for (let r = Math.max(0, refFootRow - 2); r <= Math.min(12, refFootRow); r++) {
      if (isSolid(tileAt(c, r))) {
        touchRow = r;
        break;
      }
    }
    if (touchRow === -1) return 0;
    let topR = touchRow;
    while (topR - 1 >= 0 && isSolid(tileAt(c, topR - 1))) topR -= 1;
    let botR = touchRow;
    // 地面固定从 row 13 开始，计算障碍墙净高时不把 row 13..14 地面算作墙体的一部分
    while (botR + 1 <= 12 && isSolid(tileAt(c, botR + 1))) botR += 1;
    return botR - topR + 1;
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
    memory.bounceHoldTicks = 0;
    memory.jumpingToShore = false;
    memory.targetPipeX = 0;
    memory.airTicks = 0;
    memory.coyoteWalkTicks = 0;
    memory.holdInPlaceTicks = 0;
  } else {
    memory.airTicks = (memory.airTicks || 0) + 1;
    if (memory.airTicks === 1) {
      memory.coyoteWalkTicks = memory.prevJump ? 0 : 5;
    } else {
      memory.coyoteWalkTicks = Math.max(0, (memory.coyoteWalkTicks || 0) - 1);
    }
  }
  const canGlideNoCoyote =
    fireBars.length === 0 || Boolean(memory.prevJump) || (memory.airTicks || 0) >= 8;

  const runRiseFireGuard = () => {
    if (fireBars.length === 0 || mario.vy >= -80) return false;
    const isRhythmRise = wonder.active && wonder.effect === 'rhythm_frenzy';
    const riseDt = 1 / 60;
    const riseSteps = 15;
    const simRisePath = (optR, optL, optJ, pad) => {
      const gSim = optJ
        ? isRhythmRise
          ? 609
          : isLowGrav
            ? 520
            : 1050
        : isRhythmRise
          ? 1392
          : isLowGrav
            ? 912
            : 2400;
      let sx = mario.x;
      let sy = mario.y;
      let svx = mario.vx;
      let svy = mario.vy;
      for (let s = 1; s <= riseSteps; s++) {
        const t = s * riseDt;
        if (optR) svx = svx > 330 ? svx : Math.min(330, svx + 980 * riseDt);
        else if (optL) svx = Math.max(-220, svx - 980 * riseDt);
        svy += gSim * riseDt;
        sx += svx * riseDt;
        sy += svy * riseDt;
        if (anyFireBarHits(t, sx, sy, pad)) {
          return { safe: false, hitTime: t };
        }
      }
      return { safe: true, hitTime: 99 };
    };
    const pickRiseEscape = (pad) => {
      const holdJumpOk = !mustReleaseJump;
      const opts = [];
      if (holdJumpOk) {
        opts.push({ r: true, l: false, j: true, lbl: '拉高越火' });
        opts.push({ r: false, l: mario.vx > -20, j: true, lbl: '收速拉高避火' });
      }
      opts.push({ r: true, l: false, j: false, lbl: '松伞下切避火' });
      opts.push({ r: false, l: mario.vx > -20, j: false, lbl: '收伞急刹避火' });
      let bestOpt = null;
      for (let k = 0; k < opts.length; k++) {
        const res = simRisePath(opts[k].r, opts[k].l, opts[k].j, pad);
        if (res.safe) return { opt: opts[k], res };
        if (!bestOpt || res.hitTime > bestOpt.res.hitTime) {
          bestOpt = { opt: opts[k], res };
        }
      }
      return bestOpt;
    };

    const curRise = simRisePath(right, left, jump, 3);
    if (curRise.safe) return false;
    let chosen = pickRiseEscape(3);
    let curCmp = curRise;
    if (!chosen || !chosen.res.safe) {
      const exactCur = simRisePath(right, left, jump, -3);
      if (!exactCur.safe) {
        const exactChosen = pickRiseEscape(-3);
        if (
          exactChosen &&
          (exactChosen.res.safe || exactChosen.res.hitTime > exactCur.hitTime + 0.01)
        ) {
          chosen = exactChosen;
          curCmp = exactCur;
        }
      } else {
        chosen = null;
      }
    }
    if (chosen && (chosen.res.safe || chosen.res.hitTime > curCmp.hitTime + 0.01)) {
      jump = chosen.opt.j;
      right = chosen.opt.r;
      left = chosen.opt.l;
      run = chosen.opt.r;
      label = chosen.opt.lbl;
      return true;
    }
    return false;
  };

  const runFallFireRollout = () => {
    if (fireBars.length === 0 || mario.vy <= (isLowGrav ? -35 : 20)) return false;
    const nearRolloutBars = [];
    for (let i = 0; i < fireBars.length; i++) {
      const fb = fireBars[i];
      const rad = fb.radius || fb.balls * 21;
      if (Math.abs(fb.pivotX - centerX) <= rad + 150) {
        nearRolloutBars.push(fb);
      }
    }
    if (nearRolloutBars.length === 0) return false;

    const hitNearBars = (dt, rx, ry, pad) => {
      for (let i = 0; i < nearRolloutBars.length; i++) {
        if (fireBarHitsBox(nearRolloutBars[i], dt, rx, ry, mario.w, mario.h, pad)) {
          return true;
        }
      }
      return false;
    };
    const gScale =
      wonder.active && wonder.effect === 'rhythm_frenzy'
        ? 0.58
        : isLowGrav
          ? 0.38
          : 1;
    const gHoldSim = 1050 * gScale;
    const gFallSim = 2400 * gScale;
    const defaultSteps = isLowGrav ? 16 : 14;

    const simAirOption = (
      optRight,
      optLeft,
      optJump,
      hitPad = 4,
      stepDt = 0.03,
      coyoteJump = false
    ) => {
      const maxSteps = stepDt < 0.025 ? (isLowGrav ? 28 : 25) : defaultSteps;
      let sx = mario.x;
      let sy = mario.y;
      let svx = mario.vx;
      let svy = coyoteJump
        ? (Math.abs(mario.vx) > 235 ? -625 : -575) * (badge === 'float_high' ? 1.12 : 1)
        : mario.vy;
      let grounded = false;
      let hitWall = false;
      const abyssY = (state.levelRows - 1) * tileSize + 8;

      for (let s = 1; s <= maxSteps; s++) {
        const t = s * stepDt;
        if (grounded) {
          if (optRight) svx = Math.min(330, svx + 1100 * stepDt);
          else if (optLeft) svx = Math.max(-220, svx - 1100 * stepDt);
          else svx *= 0.7;
        } else {
          if (optRight) svx = Math.min(330, svx + 980 * stepDt);
          else if (optLeft) svx = Math.max(-220, svx - 980 * stepDt);

          const gUse = svy < 0 && optJump ? gHoldSim : gFallSim;
          svy += gUse * stepDt;
          if (optJump && badge === 'parachute' && svy > 0) {
            svy = Math.min(115, svy);
          } else if (svy > 660) {
            svy = 660;
          }
        }

        const nextX = sx + svx * stepDt;
        const rTop = Math.floor((sy + 2) / tileSize);
        const rBot = Math.floor((sy + mario.h - 2) / tileSize);
        if (svx > 0) {
          const cRight = Math.floor((nextX + mario.w) / tileSize);
          let blocked = false;
          for (let r = rTop; r <= rBot; r++) {
            if (isSolid(tileAt(cRight, r))) {
              blocked = true;
              break;
            }
          }
          if (blocked) {
            sx = cRight * tileSize - mario.w;
            svx = 0;
            hitWall = true;
          } else {
            sx = nextX;
          }
        } else if (svx < 0) {
          const cLeft = Math.floor(nextX / tileSize);
          let blocked = false;
          for (let r = rTop; r <= rBot; r++) {
            if (isSolid(tileAt(cLeft, r))) {
              blocked = true;
              break;
            }
          }
          if (blocked) {
            sx = (cLeft + 1) * tileSize;
            svx = 0;
            hitWall = true;
          } else {
            sx = nextX;
          }
        }

        const prevY = sy;
        const nextY = grounded ? sy : sy + svy * stepDt;
        const cL = Math.floor((sx + 2) / tileSize);
        const cR = Math.floor((sx + mario.w - 2) / tileSize);

        if (grounded) {
          const checkRow = Math.floor((sy + mario.h + 2) / tileSize);
          let stillFloor = false;
          for (let c = cL; c <= cR; c++) {
            const tc = tileAt(c, checkRow);
            if (tc === 16) {
              svy = optJump ? -790 : -610;
              grounded = false;
              stillFloor = true;
              break;
            }
            const beatOk = isBeatTile(tc)
              ? t < beatTimeLeft
                ? isBeatActive(tc)
                : !isBeatActive(tc)
              : isStandable(tc);
            if (beatOk) {
              stillFloor = true;
              break;
            }
          }
          if (!stillFloor && movingPipes) {
            for (let pIdx = 0; pIdx < movingPipes.length; pIdx++) {
              const mp = movingPipes[pIdx];
              if (
                sx + mario.w - 2 >= mp.x &&
                sx + 2 <= mp.x + mp.w &&
                Math.abs(sy + mario.h - mp.y) <= 8
              ) {
                stillFloor = true;
                break;
              }
            }
          }
          if (!stillFloor) grounded = false;
        } else if (svy >= 0) {
          const botR = Math.floor((nextY + mario.h) / tileSize);
          let landed = false;
          for (let c = cL; c <= cR; c++) {
            const tc = tileAt(c, botR);
            const beatOk = isBeatTile(tc)
              ? t < beatTimeLeft
                ? isBeatActive(tc)
                : !isBeatActive(tc)
              : isStandable(tc);
            if (beatOk && prevY + mario.h <= botR * tileSize + 10) {
              if (tc === 16) {
                sy = botR * tileSize - mario.h;
                svy = optJump ? -790 : -610;
              } else {
                sy = botR * tileSize - mario.h;
                svy = 0;
                grounded = true;
              }
              landed = true;
              break;
            }
          }
          if (!landed && movingPipes) {
            for (let pIdx = 0; pIdx < movingPipes.length; pIdx++) {
              const mp = movingPipes[pIdx];
              if (
                sx + mario.w - 2 >= mp.x &&
                sx + 2 <= mp.x + mp.w &&
                prevY + mario.h <= mp.y + 10 &&
                nextY + mario.h >= mp.y
              ) {
                sy = mp.y - mario.h;
                svy = 0;
                grounded = true;
                landed = true;
                break;
              }
            }
          }
          if (!landed) sy = nextY;
        } else {
          const topR = Math.floor(nextY / tileSize);
          let hitCeil = false;
          for (let c = cL; c <= cR; c++) {
            if (isSolid(tileAt(c, topR))) {
              hitCeil = true;
              break;
            }
          }
          if (hitCeil) {
            sy = (topR + 1) * tileSize;
            svy = 0;
          } else {
            sy = nextY;
          }
        }

        const fellPit = sy + mario.h > abyssY;
        if (fellPit || hitNearBars(t, sx, sy, hitPad)) {
          const endCol = Math.floor((sx + mario.w * 0.5) / tileSize);
          return {
            safe: false,
            hitTime: t,
            fellPit,
            endX: sx,
            endY: sy,
            endCol,
            grounded,
            hitWall,
            hasLanding: false,
          };
        }
      }

      const endCol = Math.floor((sx + mario.w * 0.5) / tileSize);
      const endFootRow = Math.min(13, Math.floor((sy + mario.h + 2) / tileSize));
      const hasPipeUnder =
        Boolean(movingPipes) &&
        movingPipes.some(
          (mp) => sx + mario.w >= mp.x - 16 && sx <= mp.x + mp.w + 16 && sy + mario.h <= mp.y + 16
        );
      const hasLanding =
        grounded ||
        hasSolidBelow(endCol, endFootRow) ||
        Boolean(findBeatAtCol(endCol, Math.max(8, endFootRow), 13)) ||
        hasPipeUnder;
      return {
        safe: true,
        hitTime: 99,
        fellPit: false,
        endX: sx,
        endY: sy,
        endCol,
        grounded,
        hitWall,
        hasLanding,
      };
    };

    const curRes = simAirOption(right, left, jump, 4);
    if (curRes.safe) return false;

    let minLandDist = 999;
    const lcL = Math.floor((mario.x + 2) / tileSize);
    const lcR = Math.floor((mario.x + mario.w - 2) / tileSize);
    for (let r = Math.max(0, footRow); r < state.levelRows; r++) {
      for (let c = lcL; c <= lcR; c++) {
        const tc = tileAt(c, r);
        const ok = isBeatTile(tc) ? isBeatActive(tc) : isStandable(tc) && tc !== 16;
        if (ok) minLandDist = Math.min(minLandDist, r * tileSize - footY);
      }
      if (minLandDist < 999) break;
    }
    const nearFloor = minLandDist <= Math.max(24, Math.min(72, mario.vy * 0.112));
    const allowGlideOpt =
      badge === 'parachute' && canGlideNoCoyote && (!nearFloor || memory.prevJump);
    const canCoyoteJump =
      (memory.coyoteWalkTicks || 0) > 0 && !memory.prevJump && !mustReleaseJump && mario.vy > 0;
    const candidates = [];
    if (allowGlideOpt) {
      candidates.push({ r: true, l: false, j: true, lbl: '滑翔避火' });
      candidates.push({ r: false, l: false, j: true, lbl: '滞空避快火' });
      candidates.push({ r: false, l: true, j: true, lbl: '滑翔左避火' });
    }
    if (canCoyoteJump) {
      candidates.push({ r: true, l: false, j: true, coyote: true, lbl: '土狼跃火' });
      candidates.push({ r: false, l: true, j: true, coyote: true, lbl: '土狼左跃火' });
    }
    candidates.push({ r: true, l: false, j: false, lbl: '速降避火' });
    candidates.push({ r: false, l: false, j: false, lbl: '直落避火' });
    candidates.push({ r: false, l: true, j: false, lbl: '收伞左落避火' });

    const evalCandidates = (baseRes, pad, dtStep) => {
      const imminentHit = baseRes.hitTime <= 0.15;
      const hitW = imminentHit ? 800 : 120;
      const progW = imminentHit ? 0.3 : 0.6;
      const scoreRollout = (res, isGlideJump) =>
        (res.safe ? 2000 : res.hitTime * hitW) +
        (res.fellPit ? -3000 : 0) +
        (!isGlideJump && !res.hasLanding && !hasSolidBelow(res.endCol + 1, 13) ? -450 : 0) +
        (res.endX - mario.x) * progW +
        (res.hitWall ? -40 : 0);
      const baseScore = scoreRollout(baseRes, jump);
      let bestPick = null;
      let bestScoreVal = -Infinity;
      for (let cIdx = 0; cIdx < candidates.length; cIdx++) {
        const cand = candidates[cIdx];
        const res = simAirOption(cand.r, cand.l, cand.j, pad, dtStep, Boolean(cand.coyote));
        const score = scoreRollout(res, cand.j);
        if (score > bestScoreVal) {
          bestScoreVal = score;
          bestPick = { cand, res };
        }
      }
      return { baseRes, curScore: baseScore, best: bestPick, bestScore: bestScoreVal, imminentHit };
    };

    let evalRes = evalCandidates(curRes, 4, 0.03);
    if (!evalRes.best || !evalRes.best.res.safe) {
      const fineDt = 1 / 60;
      const fineCur = simAirOption(right, left, jump, -2, fineDt, false);
      if (!fineCur.safe) {
        const fineEval = evalCandidates(fineCur, -2, fineDt);
        if (fineEval.best && fineEval.best.res.safe) {
          evalRes = fineEval;
        } else {
          const razCur = simAirOption(right, left, jump, -3, fineDt, false);
          if (!razCur.safe) {
            const razEval = evalCandidates(razCur, -3, fineDt);
            if (
              razEval.best &&
              (razEval.best.res.safe ||
                razEval.best.res.hitTime >= (fineEval.best ? fineEval.best.res.hitTime : 0))
            ) {
              evalRes = razEval;
            } else if (
              fineEval.best &&
              fineEval.best.res.hitTime >= (evalRes.best ? evalRes.best.res.hitTime : 0)
            ) {
              evalRes = fineEval;
            }
          } else if (
            evalRes.best &&
            !simAirOption(
              evalRes.best.cand.r,
              evalRes.best.cand.l,
              evalRes.best.cand.j,
              -3,
              fineDt,
              Boolean(evalRes.best.cand.coyote)
            ).safe
          ) {
            evalRes.best = null;
          }
        }
      } else if (
        evalRes.best &&
        !simAirOption(
          evalRes.best.cand.r,
          evalRes.best.cand.l,
          evalRes.best.cand.j,
          -2,
          fineDt,
          Boolean(evalRes.best.cand.coyote)
        ).safe
      ) {
        evalRes.best = null;
      }
    }

    const { baseRes, curScore, best, bestScore, imminentHit } = evalRes;
    if (
      best &&
      (best.res.safe ||
        (imminentHit
          ? best.res.hitTime > baseRes.hitTime || bestScore > curScore + 1
          : best.res.hitTime > baseRes.hitTime + 0.02))
    ) {
      right = best.cand.r;
      left = best.cand.l;
      jump = best.cand.j;
      run = best.cand.r;
      label = best.cand.lbl;
      if (best.cand.coyote) {
        memory.holdFrames = isLowGrav ? 10 : 18;
        memory.coyoteWalkTicks = 0;
      }
      return true;
    }
    return false;
  };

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
  const hasNearbyMovingPipe = movingPipes.some(
    (mp) => mp.x + mp.w > mario.x + 12 && mp.x - (mario.x + mario.w) <= 380
  );
  if (hasNearbyMovingPipe) {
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

    // 若活水管之间夹有音符砖（如 SP-1 cols 201..202），也视为有效中继落脚点
    let nearbyBounceNoteX = -1;
    for (let dc = 1; dc <= 5; dc++) {
      const col = Math.floor((standingPipe.x + standingPipe.w) / tileSize) + dc;
      for (let r = 8; r <= 12; r++) {
        if (tileAt(col, r) === 16) {
          nearbyBounceNoteX = col * tileSize + tileSize * 0.5;
          break;
        }
      }
      if (nearbyBounceNoteX !== -1) break;
    }

    const pipeMaxGap = isLowGrav
      ? nextPipe && nextPipe.vx > 0
        ? 275
        : 330
      : nextPipe && nextPipe.vx > 0
        ? 195
        : 250;
    const pipeWindowReady =
      (nearbyBounceNoteX !== -1 &&
        nearbyBounceNoteX - (standingPipe.x + standingPipe.w) <= (isLowGrav ? 220 : 155)) ||
      (gapToTarget <= (nextPipe ? pipeMaxGap : isLowGrav ? 310 : 255) &&
        (!nextPipe || standingPipe.y <= nextPipe.y + 40));

    const hasInterPipeFire =
      fireBars.length > 0 &&
      fireBars.some(
        (fb) => fb.pivotX >= standingPipe.x - 36 && fb.pivotX <= standingPipe.x + 360
      );
    const isRhythmPipe = wonder.active && wonder.effect === 'rhythm_frenzy';
    let pipeFireBlocked = false;
    if (pipeWindowReady && hasInterPipeFire && (memory.pipeFireWaitTicks || 0) < 90) {
      const pipeVyG = isRhythmPipe ? 609 : isLowGrav ? 400 : 1050;
      const pipeFallG = isRhythmPipe ? 1392 : isLowGrav ? 912 : 2400;
      const holdSec = isRhythmPipe ? 0.56 : 0.37;
      const maxDt = isLowGrav ? 0.96 : 0.56;
      for (let dt = 0.08; dt <= maxDt; dt += 0.04) {
        const px =
          mario.x +
          (dt < 0.34 ? 490 * dt * dt : 56 + 330 * (dt - 0.34));
        const jy =
          mario.y -
          580 * dt +
          (dt <= holdSec
            ? 0.5 * pipeVyG * dt * dt
            : 0.5 * pipeVyG * holdSec * holdSec +
              (-580 + pipeVyG * holdSec) * (dt - holdSec) +
              0.5 * pipeFallG * (dt - holdSec) * (dt - holdSec));
        if (anyFireBarHits(dt, px, jy, 4)) {
          pipeFireBlocked = true;
          break;
        }
      }
    }

    if (
      pipeWindowReady &&
      !pipeFireBlocked &&
      centerX >= standingPipe.x + standingPipe.w * 0.45 &&
      !mustReleaseJump
    ) {
      memory.pipeFireWaitTicks = 0;
      right = true;
      left = false;
      run = true;
      jump = true;
      memory.holdFrames = isLowGrav
        ? hasInterPipeFire
          ? isRhythmPipe
            ? 34
            : 23
          : 5
        : 34;
      if (nextPipe) memory.targetPipeX = standingPipe.x + standingPipe.w * 0.6;
      else memory.jumpingToShore = true;
      label = '活水管跃进';
    } else {
      memory.pipeFireWaitTicks = pipeFireBlocked
        ? (memory.pipeFireWaitTicks || 0) + 1
        : 0;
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
      label = pipeFireBlocked ? '待火过管' : '随管前进';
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
        memory.holdFrames = isLowGrav ? 4 : 34;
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
    hasNearbyMovingPipe &&
    (wideAbyssStartCol !== -1 || !hasSolidBelow(marioCol, 13))
  ) {
    const minPX = memory.targetPipeX || mario.x - 20;
    let targetPipe = null;
    for (let i = 0; i < movingPipes.length; i++) {
      const mp = movingPipes[i];
      if (mp.x >= minPX && mp.x + mp.w >= mario.x - 2 && footY <= mp.y + 24) {
        if (!targetPipe || mp.x < targetPipe.x) targetPipe = mp;
      }
    }
    if (targetPipe && targetPipe.x - mario.x < 500) {
      const dropH = Math.max(0, targetPipe.y - footY);
      const tFall = Math.min(0.42, Math.sqrt((2 * dropH) / (isLowGrav ? 1050 : 1800)));
      const predLeft = targetPipe.x + (targetPipe.vx || 0) * tFall;
      const predRight = predLeft + targetPipe.w;
      const pipeMid = predLeft + targetPipe.w * 0.5;
      const leadX = centerX + mario.vx * 0.12;
      targetX = pipeMid;
      targetY = targetPipe.y;

      const overPipeX =
        centerX >= predLeft + 8 && centerX <= predRight - 8;
      const dropLandX = centerX + mario.vx * Math.min(0.25, tFall * 0.65);
      const readyToDropOnPipe =
        overPipeX ||
        (mario.vx > 60 && dropLandX >= predLeft + 6 && dropLandX <= predRight - 4);
      const isRhythm = wonder.active && wonder.effect === 'rhythm_frenzy';
      const pipeGScale = isRhythm ? 0.58 : isLowGrav ? 0.38 : 1;
      const pipePathHits = (testVx, testJump) => {
        if (fireBars.length === 0) return false;
        for (let dt = 0.04; dt <= 0.28; dt += 0.05) {
          const vyPred = mario.vy + (testJump && mario.vy < 0 ? 1050 : 2400) * pipeGScale * dt;
          const dy =
            testJump && badge === 'parachute' && mario.vy > 0
              ? Math.min(115, mario.vy) * dt
              : mario.vy * dt + 0.5 * (testJump && mario.vy < 0 ? 1050 : 2400) * pipeGScale * dt * dt;
          if (vyPred < -900) continue;
          if (anyFireBarHits(dt, mario.x + testVx * dt, mario.y + dy, 4)) return true;
        }
        return false;
      };
      const curPipeVx = leadX > pipeMid + 14 ? Math.max(-60, mario.vx) : Math.max(180, mario.vx);
      const curPipeJump = Boolean(badge === 'parachute' && canGlideNoCoyote && mario.vy > 0 && !readyToDropOnPipe);
      const pipeAirFireBlocked =
        mario.vy > -220 && pipePathHits(curPipeVx, curPipeJump);

      if (pipeAirFireBlocked) {
        const highFwdSafe =
          !mustReleaseJump &&
          !pipePathHits(Math.max(260, mario.vx), true);
        if (highFwdSafe && (state.worldLabel === 'SP-1' || fireBars.length > 0)) {
          right = true;
          left = false;
          run = true;
          jump = true;
          label = '高越落管';
        } else {
          // 交由第 3 节 1/60s 物理滚动推演与壁踢接管，避免旧版悬空避火僵直刹车掉出管道节奏
          label = '避火接管';
        }
      } else {
        if (leadX > pipeMid + 14) {
          right = false;
          left = mario.vx > -60;
          run = false;
        } else if (leadX < pipeMid - 14) {
          right = true;
          left = false;
          run = pipeMid - centerX > 95;
        } else {
          right = false;
          left = false;
          run = false;
        }

        if (mario.vy < 0 && memory.holdFrames > 0) {
          jump = true;
          memory.holdFrames -= 1;
        } else if (badge === 'parachute' && canGlideNoCoyote && mario.vy > 0 && !readyToDropOnPipe) {
          // 还没对齐活水管预测落点时展开帽子滑翔伞稳稳飘过去，一旦对准落区立刻收伞落管
          jump = true;
        }
        label = jump ? '滑翔瞄管' : '精准落管';
      }
    }
  }

  if (
    !waitingHazard &&
    !mario.onGround &&
    (label === '滑翔瞄管' || label === '精准落管' || label === '高越落管')
  ) {
    if (!runRiseFireGuard()) runFallFireRollout();
  }

  // 3. 常规地形、躲花、跃敌、滑翔与星夜失重推进
  if (
    !waitingHazard &&
    !standingPipe &&
    label !== '滑翔瞄管' &&
    label !== '精准落管'
  ) {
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

    // 3.1 食人花缩进等待（保持 W1-1/W1-2/W4-1 原判据零回归，SP-1 额外防低空落花顶）
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.kind !== 'piranha') continue;
      const dx = e.x - mario.x;
      const dangerous =
        (e.piranhaOffset ?? 46) < 34 || e.piranhaPhase === 'rising' || e.piranhaPhase === 'open';
      if (dangerous && mario.x < e.x + 20) {
        if (mario.onGround && dx > 8 && dx < 92 && footY > e.y - 28) {
          waitingHazard = true;
          right = false;
          left =
            mario.onGround &&
            ((state.worldLabel === 'SP-1' && mario.vx > 35) ||
              (dx < 46 && hasSolidBelow(marioCol - 1, footRow)));
          run = false;
          targetX = e.x + 16;
          targetY = e.y;
          label = '等食人花';
          break;
        } else if (
          !mario.onGround &&
          hasSolidBelow(marioCol, 13) &&
          dx > -8 &&
          dx < 105 &&
          footY >= e.y - 68 &&
          footY <= e.y + 42
        ) {
          const crossDist = Math.max(0, e.x + (e.w || 28) + 4 - mario.x);
          const crossVx = Math.max(220, mario.vx);
          const dtCross = crossDist / crossVx;
          const gUpSim =
            wonder.active && wonder.effect === 'rhythm_frenzy'
              ? 609
              : isLowGrav
                ? 520
                : 1050;
          let predFootCross = footY;
          if (mario.vy < 0) {
            const tApex = Math.min(dtCross, -mario.vy / gUpSim);
            predFootCross += mario.vy * tApex + 0.5 * gUpSim * tApex * tApex;
            const remT = dtCross - tApex;
            if (remT > 0) {
              predFootCross +=
                badge === 'parachute' && !isLowGrav ? 115 * remT : 0.5 * gUpSim * remT * remT;
            }
          } else {
            predFootCross +=
              (badge === 'parachute' && !isLowGrav ? 115 : Math.min(460, mario.vy + 140)) * dtCross;
          }
          const canGlideOver =
            (badge === 'parachute' || mario.vy < 0) &&
            predFootCross <= e.y - 6 &&
            (fireBars.length === 0 ||
              !anyFireBarHits(dtCross, mario.x + crossDist, predFootCross - mario.h, 3));
          if (canGlideOver) {
            right = true;
            left = false;
            run = true;
            if (mario.vy >= 0 && badge === 'parachute') jump = true;
            else if (mario.vy < 0 && !mustReleaseJump) jump = true;
            targetX = e.x + (e.w || 28) + 12;
            targetY = e.y - 24;
            label = '滑翔越花';
            break;
          }
          if (dx > 8 && mario.x + mario.w <= e.x + 8) {
            waitingHazard = true;
            right = false;
            left = mario.vx > 45 && hasSolidBelow(marioCol - 1, 13);
            run = false;
            jump = false;
            targetX = e.x + 16;
            targetY = e.y;
            label = '空中避花';
            break;
          }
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
      // 3.15 红蓝节拍砖桥梁节奏等待与踩点起跳
      const inColOffset = centerX - marioCol * tileSize;
      const onBeatNow = mario.onGround && isStandingOnBeatTile(footRow);
      const standingOnDash = tileAt(marioCol, footRow) === 17;
      const nearAbyssEdge =
        !hasSolidBelow(marioCol + 1, 13) || !hasSolidBelow(marioCol + 2, 13);
      let upcomingBeat = null;
      let hasPermShoreAhead = false;
      if (mario.onGround) {
        const edgeGap =
          !isStandable(tileAt(marioCol + 1, Math.min(13, footRow - 1))) &&
          nearAbyssEdge;
        const scanBeatFrom = edgeGap || standingOnDash || onBeatNow ? 1 : 99;
        for (let dc = scanBeatFrom; dc <= 5; dc++) {
          const b = findBeatAtCol(marioCol + dc, 8, 13);
          if (b && tileAt(marioCol + dc, 13) === 0) {
            upcomingBeat = b;
            break;
          }
        }
        // 若脚下是当前激活节拍砖且前方 1~2 格（含上/同/下一行）有永久岸或音符砖，则无需等待
        for (let dc = 1; dc <= 2; dc++) {
          for (let dr = -1; dr <= 1; dr++) {
            const t = tileAt(marioCol + dc, footRow + dr);
            if (isSolid(t) && !isBeatTile(t)) {
              hasPermShoreAhead = true;
              break;
            }
          }
          if (hasPermShoreAhead) break;
        }
      }

      if (mario.onGround && onBeatNow && !hasPermShoreAhead) {
        const nextColEmpty = !hasSolidBelow(
          marioCol + 1,
          Math.min(13, Math.max(8, footRow - 1))
        );
        const nextColOppBeat =
          findBeatAtCol(marioCol + 1, 8, 13) || findBeatAtCol(marioCol + 2, 8, 13);
        const jumpLead = isLowGrav ? 0.36 : 0.30;
        if (nextColOppBeat && !nextColOppBeat.active) {
          if (beatTimeLeft <= jumpLead && !mustReleaseJump) {
            jump = true;
            right = true;
            run = true;
            const barAhead =
              hasOverheadFireBar(centerX + tileSize * 2.5, footY) ||
              hasOverheadFireBar(centerX + tileSize * 4.0, footY);
            memory.holdFrames = isLowGrav ? 10 : barAhead ? 6 : 16;
            label = '踩拍飞跃';
          } else {
            waitingHazard = true;
            const needBrake = mario.vx > 20 || (nextColEmpty && inColOffset > 14);
            left = needBrake;
            right = !needBrake && !nextColEmpty && inColOffset < 12;
            run = false;
            label = '蓄拍待跃';
          }
        }
      } else if (
        mario.onGround &&
        !onBeatNow &&
        upcomingBeat &&
        nearAbyssEdge &&
        tileAt(marioCol + 1, 13) === 0 &&
        (!upcomingBeat.active || beatTimeLeft < (isLowGrav ? 0.38 : 0.48))
      ) {
        waitingHazard = true;
        const atLastEdge = !hasSolidBelow(marioCol + 1, 13);
        const needBrake =
          mario.vx > (atLastEdge ? 20 : 60) || (atLastEdge && inColOffset > 20);
        left = needBrake;
        right = !needBrake && !standingOnDash && !atLastEdge && inColOffset < 14;
        run = false;
        label = '等节拍切换';
      }
    }

    let jumpOverFireBar = false;
    let jumpFireBarBalls = 0;
    if (
      !waitingHazard &&
      fireBars.length > 0 &&
      mario.onGround &&
      !isStandingOnBeatTile(footRow) &&
      hasSolidBelow(marioCol, footRow)
    ) {
      const runVx = Math.max(240, mario.vx);
      for (let i = 0; i < fireBars.length; i++) {
        const fb = fireBars[i];
        const rad = fb.radius || (fb.balls - 1) * fb.spacing;
        const dxPivot = fb.pivotX - centerX;
        if (dxPivot < -28 || dxPivot > rad + (mario.vx > 350 ? 130 : 78)) continue;

        const wallFront = obstacleHeightAhead(marioCol + 1, 1, footRow);
        const maxWallX = (marioCol + 1) * tileSize - mario.w;
        const wallTopY = (footRow - wallFront) * tileSize;
        let runHits = false;
        let jumpHits = false;
        let bounceDt = -1;
        const gravUpSim =
          wonder.active && wonder.effect === 'rhythm_frenzy'
            ? 609
            : isLowGrav
              ? 520
              : 1050;
        for (let dt = 0.02; dt <= 0.56; dt += dt < 0.119 ? 0.02 : 0.04) {
          let px = mario.x + runVx * dt;
          if (bounceDt < 0 && dt <= 0.36) {
            const cL = Math.floor((px + 2) / tileSize);
            const cR = Math.floor((px + mario.w - 2) / tileSize);
            if (tileAt(cL, footRow) === 16 || tileAt(cR, footRow) === 16) {
              bounceDt = dt;
            }
          }
          let runY = mario.y - 2;
          if (bounceDt >= 0) {
            const elapsed = dt - bounceDt;
            runY = mario.y - 610 * elapsed + 0.5 * gravUpSim * elapsed * elapsed;
          }
          if (
            (bounceDt >= 0 || dt <= 0.36) &&
            fireBarHitsBox(fb, dt, px, runY, mario.w, mario.h + 2, 4)
          ) {
            runHits = true;
          }
          let jpx =
            mario.x + (mario.vx > 330 ? mario.vx : Math.min(330, mario.vx + 490 * dt)) * dt;
          const jy = mario.y - 565 * dt + 0.5 * gravUpSim * dt * dt;
          if (wallFront > 0 && jy + mario.h > wallTopY + 4 && jpx > maxWallX) {
            jpx = maxWallX;
          }
          if (anyFireBarHits(dt, jpx, jy, 4)) {
            jumpHits = true;
          }
        }

        if (dxPivot < -rad * 0.5 && footY >= fb.pivotY - 12) continue;
        const onIsolatedHub =
          Math.abs(dxPivot) < 36 &&
          footY <= fb.pivotY &&
          !isStandable(tileAt(marioCol - 1, footRow));
        const standHit =
          anyFireBarHits(0.08, mario.x, mario.y, 3) ||
          anyFireBarHits(0.16, mario.x, mario.y, 3);
        if (!runHits && !standHit) continue;
        const isGroundBar = fb.pivotY >= footY - 64;
        if (
          !jumpHits &&
          !mustReleaseJump &&
          mario.vx >= -40 &&
          ((isGroundBar && dxPivot <= rad + 34) || standHit || onIsolatedHub)
        ) {
          jumpOverFireBar = true;
          jumpFireBarBalls = fb.balls || 5;
          targetX = fb.pivotX;
          targetY = fb.pivotY - rad * 0.6;
          label = '跃火杆';
          break;
        }
        if ((memory.fireWaitTicks || 0) < 115) {
          waitingHazard = true;
          right = false;
          const onDashPad = tileAt(marioCol, footRow) === 17;
          const backSafe =
            hasSolidBelow(marioCol - 1, footRow) &&
            !anyFireBarHits(0.08, mario.x - 18, mario.y, 4) &&
            !anyFireBarHits(0.18, mario.x - 32, mario.y, 4);
          left =
            mario.vx > 25 ||
            (onDashPad && backSafe) ||
            (dxPivot < rad + 18 && backSafe);
          run = false;
          targetX = fb.pivotX;
          targetY = fb.pivotY;
          label = isGroundBar ? '等火杆' : '避悬火杆';
          break;
        }
      }
    }
    if (label === '等火杆' || label === '避悬火杆') {
      memory.fireWaitTicks = (memory.fireWaitTicks || 0) + 1;
    } else {
      memory.fireWaitTicks = 0;
    }

    if (
      waitingHazard &&
      mario.onGround &&
      fireBars.length > 0 &&
      !isStandingOnBeatTile(footRow)
    ) {
      const waitHit =
        anyFireBarHits(0.06, mario.x, mario.y, 4) ||
        anyFireBarHits(0.14, mario.x, mario.y, 4) ||
        anyFireBarHits(0.2, mario.x, mario.y, 4);
      if (waitHit) {
        const stepBackSafe =
          hasSolidBelow(marioCol - 1, footRow) &&
          !anyFireBarHits(0.05, mario.x - 10, mario.y, 4) &&
          !anyFireBarHits(0.1, mario.x - 24, mario.y, 4) &&
          !anyFireBarHits(0.2, mario.x - 42, mario.y, 4) &&
          !anyFireBarHits(0.3, mario.x - 62, mario.y, 4);
        const stepFwdSafe =
          hasSolidBelow(marioCol + 1, footRow) &&
          !anyFireBarHits(0.05, mario.x + 10, mario.y, 4) &&
          !anyFireBarHits(0.1, mario.x + 24, mario.y, 4) &&
          !anyFireBarHits(0.2, mario.x + 40, mario.y, 4);
        const gUpEscape =
          wonder.active && wonder.effect === 'rhythm_frenzy' ? 609 : isLowGrav ? 520 : 1050;
        const diagAscentSafe = (dirSign) => {
          return ![0.02, 0.04, 0.06, 0.09, 0.12, 0.16].some((dt) => {
            const px =
              dirSign > 0
                ? mario.x + Math.min(280, Math.max(80, mario.vx) + 450 * dt) * dt
                : mario.x + Math.max(-200, mario.vx - 980 * 0.5 * dt) * dt;
            const py = mario.y - 565 * dt + 0.5 * gUpEscape * dt * dt;
            return anyFireBarHits(dt, px, py, 3);
          });
        };
        if (stepBackSafe) {
          right = false;
          left = true;
          run = false;
          label = '退让闪火';
        } else if (
          !mustReleaseJump &&
          ![0.02, 0.04, 0.06, 0.09, 0.12, 0.16].some((dt) => {
            const px = mario.x + Math.max(-90, mario.vx * 0.4) * dt;
            const py = mario.y - 565 * dt + 0.5 * gUpEscape * dt * dt;
            return anyFireBarHits(dt, px, py, 3);
          })
        ) {
          jump = true;
          memory.holdFrames = isLowGrav ? 10 : state.worldLabel === 'SP-1' ? 26 : 18;
          memory.holdInPlaceTicks = 30;
          right = false;
          left = mario.vx > 20 || centerX - marioCol * tileSize > 16;
          run = false;
          label = '原地闪火';
        } else if (stepFwdSafe) {
          right = true;
          left = false;
          run = false;
          label = '前移闪火';
        } else if (!mustReleaseJump && (diagAscentSafe(1) || diagAscentSafe(-1))) {
          const goRightEscape = diagAscentSafe(1);
          jump = true;
          memory.holdFrames = isLowGrav ? 10 : 16;
          if (!goRightEscape) memory.holdInPlaceTicks = 12;
          right = goRightEscape;
          left = !goRightEscape && hasSolidBelow(marioCol - 1, footRow);
          run = goRightEscape;
          label = '斜跃闪火';
        }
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
      const pitScanRow = Math.min(13, Math.max(8, footRow - 2));
      if (pitAhead) {
        let cScan = pitCol;
        while (pitWidth < 9 && !hasSolidBelow(cScan, pitScanRow)) {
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

      // 顺手头顶有大象果/问号砖且安全时顶一下（头顶有旋转火杆时不顶撞）
      let hitQuestionAbove = false;
      if (
        mario.onGround &&
        !pitAhead &&
        !enemyDanger &&
        obsH === 0 &&
        !hasOverheadFireBar(centerX, footY)
      ) {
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
          wonder.flower.x - centerX < 120) ||
        (!wonder.seed.collected &&
          wonder.seed.x - centerX > -12 &&
          wonder.seed.x - centerX < 165);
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

      // 音符弹跳砖：仅在前方 2~3 格确系宽深渊（无高架砖/节拍桥/仅含火杆底座）或遇 3 格以上高墙时才蓄住 -790 超级高弹
      const hasSafeUpperAt = (col) =>
        (hasSolidBelow(col, 8) &&
          !fireBars.some(
            (fb) =>
              Math.floor(fb.pivotX / tileSize) === col &&
              !isStandable(tileAt(col, 13))
          )) ||
        Boolean(findBeatAtCol(col, 8, 13));
      const onBounceNow = mario.onGround && isOnBounceNote(footRow, 0);
      const approachingBounceNote = mario.onGround && isOnBounceNote(footRow, 1);
      if (approachingBounceNote) {
        const hasCloseUpperPath =
          hasSafeUpperAt(marioCol + 2) || hasSafeUpperAt(marioCol + 3);
        const gapOrWallAfterBounce =
          !hasCloseUpperPath || obstacleHeightAhead(marioCol + 1, 4, footRow) >= 3;
        const preJumpHitsFire =
          !onBounceNow &&
          fireBars.length > 0 &&
          [0.04, 0.08, 0.12, 0.16, 0.22].some((dt) => {
            const jx = mario.x + Math.max(120, mario.vx) * dt;
            const jy = mario.y - 565 * dt + 0.5 * (isLowGrav ? 520 : 1050) * dt * dt;
            return anyFireBarHits(dt, jx, jy, 4);
          });
        if (gapOrWallAfterBounce && !preJumpHitsFire) {
          jump = true;
          memory.bounceHoldTicks = isLowGrav ? 14 : 26;
          label = '音符高弹';
        }
      }

      if (mario.onGround) {
        if (jumpOverFireBar && !mustReleaseJump) {
          jump = true;
          memory.holdFrames = isLowGrav
            ? jumpFireBarBalls >= 6
              ? 14
              : 10
            : jumpFireBarBalls >= 7
              ? 32
              : jumpFireBarBalls >= 6
                ? 28
                : 20;
          label = '跃火杆';
        } else if (isOnBounceNote(footRow, 0) && jump) {
          // 已站在音符砖上主动触发高弹
        } else if (mustReleaseJump) {
          if (enemyTooClose) {
            right = false;
            left = true;
            run = false;
            label = '避让起跳';
          }
        } else if (pitAhead) {
          const pitJumpHitsFire =
            fireBars.length > 0 &&
            (!isStandingOnBeatTile(footRow) || beatTimeLeft >= 0.35) &&
            [0.03, 0.06, 0.1, 0.14, 0.18].some((dt) => {
              const jx = mario.x + Math.max(120, mario.vx) * dt;
              const jy = mario.y - 565 * dt + 0.5 * (isLowGrav ? 520 : 1050) * dt * dt;
              return anyFireBarHits(dt, jx, jy, 4);
            });
          const canWaitAtEdge =
            pitJumpHitsFire &&
            ((hasSolidBelow(marioCol - 1, footRow) &&
              !anyFireBarHits(0.1, mario.x - 18, mario.y, 4)) ||
              !anyFireBarHits(0.1, mario.x, mario.y, 4));
          if (canWaitAtEdge) {
            waitingHazard = true;
            right = false;
            left =
              mario.vx > 20 &&
              hasSolidBelow(marioCol - 1, footRow) &&
              !anyFireBarHits(0.1, mario.x - 18, mario.y, 4);
            run = false;
            label = '等火跨谷';
          } else {
            jump = true;
            const barAhead =
              hasOverheadFireBar(centerX + tileSize * 2.5, footY) ||
              hasOverheadFireBar(centerX + tileSize * 4.0, footY);
            const rawHold = barAhead ? 7 : pitWidth >= 4 ? 32 : 18;
            memory.holdFrames = Math.max(6, Math.round(rawHold * holdScale));
            targetX = (pitCol + 2.5) * tileSize;
            targetY = footY;
            label = '跨谷飞跃';
          }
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
          const wallMaxX = (marioCol + 1) * tileSize - mario.w;
          const jumpIntoFireBar =
            fireBars.length > 0 &&
            [0.04, 0.08, 0.12, 0.16, 0.22, 0.28].some((dt) => {
              const jx = Math.min(wallMaxX, mario.x + Math.max(0, mario.vx) * dt);
              const jy = mario.y - 565 * dt + 0.5 * (isLowGrav ? 520 : 1050) * dt * dt;
              return anyFireBarHits(dt, jx, jy, 4);
            });
          if (jumpIntoFireBar) {
            waitingHazard = true;
            right = false;
            left =
              (mario.vx > 20 || obstacleHeightAhead(marioCol + 1, 1, footRow) > 0) &&
              hasSolidBelow(marioCol - 1, footRow) &&
              !anyFireBarHits(0.1, mario.x - 20, mario.y, 4);
            run = false;
            label = '等壁火杆';
          } else {
            jump = true;
            const rawHold = obsH >= 3 ? 30 : 16;
            memory.holdFrames = Math.max(6, Math.round(rawHold * holdScale));
            targetX = (marioCol + 2) * tileSize;
            targetY = (footRow - Math.max(1, obsH)) * tileSize;
            label = '跃过障碍';
          }
        } else if (hitQuestionAbove && !approachingWonderGoal) {
          jump = true;
          memory.holdFrames = Math.max(5, Math.round(14 * holdScale));
          label = '顶问号砖';
        }
      } else {
        // 空中处理：保持上升跳高、音符弹跳拉升、正反蹬墙跳、滑翔伞跨越宽谷与踩拍滞空
        const holdingInPlace = memory.holdInPlaceTicks > 0;
        if (holdingInPlace) {
          memory.holdInPlaceTicks -= 1;
          right = false;
          left = mario.vx > 20 || !hasSolidBelow(marioCol, 13);
          run = false;
          label = '原地闪火';
        }
        if (memory.wallKickLeftTicks > 0) {
          memory.wallKickLeftTicks -= 1;
          right = false;
          left = true;
          run = false;
          label = '折返攀墙';
        }

        const wallObsH = wallTotalHeight(marioCol + 1, footRow);
        const fireWallEscape =
          fireBars.length > 0 &&
          mario.onWall === 1 &&
          mario.vy > 20 &&
          anyFireBarHits(0.18, mario.x, mario.y + 18, 8) &&
          !anyFireBarHits(0.1, mario.x - 22, mario.y - 38, 2);
        const wallKickGUp =
          wonder.active && wonder.effect === 'rhythm_frenzy' ? 609 : isLowGrav ? 520 : 1050;
        const wallKickHitsFire =
          fireBars.length > 0 &&
          mario.onWall === 1 &&
          [0.02, 0.04, 0.06, 0.09, 0.12].some((dt) =>
            anyFireBarHits(
              dt,
              mario.x - 285 * dt,
              mario.y - 595 * dt + 0.5 * wallKickGUp * dt * dt,
              0
            )
          );
        const allowRightWallKick =
          !wallKickHitsFire &&
          (wallObsH >= 4 ||
            (wallObsH >= 3 && fireBars.length > 0 && mario.vy > 20) ||
            fireWallEscape ||
            footY > 13.2 * tileSize ||
            (!hasSolidBelow(marioCol, 13) && footY > 11.8 * tileSize));
        const wallKickRelease =
          ((mario.onWall === 1 && allowRightWallKick) || mario.onWall === -1) &&
          Boolean(memory.prevJump);
        let didWallKick = false;
        if (wallKickRelease) {
          // 贴崖下滑若正按住滑翔伞，先松开 1 帧以便下一帧触发蹬墙跳脱离深渊
          jump = false;
          label = '松伞蹬墙';
        } else if (
          ((mario.onWall === 1 && allowRightWallKick) || mario.onWall === -1) &&
          !memory.prevJump
        ) {
          jump = true;
          didWallKick = true;
          memory.holdFrames = isLowGrav ? 10 : state.worldLabel === 'SP-1' ? 26 : 18;
          if (mario.onWall === 1 && wallObsH >= 5) {
            memory.wallKickLeftTicks = state.worldLabel === 'SP-1' ? 3 : 7;
          } else if (mario.onWall === -1) {
            memory.wallKickLeftTicks = 0;
            right = true;
            left = false;
          }
          label = mario.onWall === 1 ? '蹬墙跳' : '反蹬上墙';
        } else if (memory.bounceHoldTicks > 0 && mario.vy < -180) {
          jump = true;
          memory.bounceHoldTicks -= 1;
          label = '音符升空';
        } else if (
          mario.vy > 80 &&
          !mustReleaseJump &&
          (tileAt(Math.floor((centerX + mario.vx * 0.04) / tileSize), Math.min(14, Math.floor((footY + mario.vy * 0.05) / tileSize))) === 16 ||
            tileAt(marioCol, Math.min(14, footRow + 1)) === 16) &&
          !(
            hasSafeUpperAt(marioCol + 2) || hasSafeUpperAt(marioCol + 3)
          )
        ) {
          // 从空中落下即将踩中音符弹跳砖且前方为深渊/火杆时，提前按住跳键触发 -790 超级高弹
          jump = true;
          memory.bounceHoldTicks = isLowGrav ? 14 : 26;
          label = '音符高弹';
        } else if (
          memory.holdFrames > 0 &&
          mario.vy < 0 &&
          fireBars.some(
            (fb) =>
              fb.pivotY < footY - 8 &&
              Math.abs(fb.pivotX - centerX) <= (fb.radius || fb.balls * 21) + 70 &&
              (fireBarHitsBox(fb, 0.08, mario.x + mario.vx * 0.08, mario.y + mario.vy * 0.08, mario.w, mario.h, 8) ||
                fireBarHitsBox(fb, 0.18, mario.x + mario.vx * 0.18, mario.y + mario.vy * 0.16, mario.w, mario.h, 8))
          )
        ) {
          // 上升阶段前方遇到悬空火杆：立即松开跳键压低弧线从下方安全穿过
          memory.holdFrames = 0;
          jump = false;
          label = '压低避悬火';
        } else if (memory.holdFrames > 0 && mario.vy < 0) {
          jump = true;
          memory.holdFrames -= 1;
        } else if (
          !isLowGrav &&
          fireBars.length > 0 &&
          mario.vy < -60 &&
          !anyFireBarHits(0.1, mario.x, mario.y - 24, 3) &&
          fireBars.some(
            (fb) =>
              fb.pivotY >= 10.5 * tileSize &&
              fb.pivotY >= footY - 56 &&
              fb.pivotX >= centerX - 18 &&
              fb.pivotX <= centerX + (fb.radius || 96) + 30
          )
        ) {
          // 跃过地面火杆上升期保持拉满高度，绝不因触地缓冲跳半途松键掉进火圈
          jump = true;
          label = '高越火杆';
        } else if (
          badge === 'parachute' &&
          canGlideNoCoyote &&
          mario.vy >
            (state.worldLabel === 'SP-1' &&
            !memory.prevJump &&
            (hasSolidBelow(marioCol, 13) || footY >= 9.5 * tileSize)
              ? 210
              : 0) &&
          !approachingWonderGoal &&
          (state.worldLabel === 'SP-1'
            ? !hasSolidBelow(marioCol, Math.min(13, footRow)) ||
              (footY < 9.5 * tileSize &&
                ((!hasSolidBelow(marioCol, 13) &&
                  !findBeatAtCol(marioCol, Math.max(8, footRow), 13)) ||
                  obstacleHeightAhead(marioCol + 1, 3, 13) >= 4))
            : !hasSolidBelow(marioCol, 13) || !hasSolidBelow(marioCol + 1, 13))
        ) {
          // 下方或前方紧邻深谷（含待切换节拍砖）时展开帽子滑翔伞安全飘过！
          jump = true;
          const beatUnderMe = findBeatAtCol(marioCol, 8, 13);
          const bounceAheadClose =
            findTileRow(marioCol + 1, 16, 8, 13) !== -1 ||
            findTileRow(marioCol + 2, 16, 8, 13) !== -1;
          const activeBeatAhead =
            state.worldLabel === 'SP-1' &&
            Boolean(beatUnderMe) &&
            [1, 2, 3].some((dc) => {
              const ahead = findBeatAtCol(marioCol + dc, 8, 13);
              return Boolean(ahead && ahead.active && ahead.row <= beatUnderMe.row);
            });
          if (
            beatUnderMe &&
            !beatUnderMe.active &&
            !bounceAheadClose &&
            !activeBeatAhead &&
            beatTimeLeft <= 0.72 &&
            mario.y < beatUnderMe.row * tileSize - mario.h - 4
          ) {
            // 高于待点亮节拍砖且很快点亮：适当减速滞空落脚（不反推掉入前坑，只在极快时点刹）
            right = mario.vx < 75;
            left = mario.vx > 130 && isBeatTile(tileAt(marioCol - 1, beatUnderMe.row));
            run = false;
            label = '悬空等拍';
          } else {
            label = '帽子滑翔';
          }
        }

        // 星夜低重力或高跳落向真正宽深渊（前方 2 格内均无落脚点/云台/节拍砖且不在音符砖旁）时才轻点刹车
        let airBraked = holdingInPlace || wallKickRelease || didWallKick;
        if (!airBraked && runRiseFireGuard()) {
          airBraked = true;
        }
        if (
          mario.vy > 40 &&
          mario.vx > 80 &&
          hasSolidBelow(marioCol, 11) &&
          !isOnBounceNote(footRow, 1)
        ) {
          const predCol = Math.floor((centerX + mario.vx * 0.22) / tileSize);
          const hasCloseLanding =
            hasSolidBelow(predCol, 8) ||
            hasSolidBelow(predCol + 1, 8) ||
            Boolean(findBeatAtCol(predCol, 8, 13)) ||
            Boolean(findBeatAtCol(predCol + 1, 8, 13));
          if (predCol > marioCol && !hasCloseLanding) {
            right = false;
            left = true;
            run = false;
            airBraked = true;
            label = '浮岛稳落';
          }
        }

        if (
          !wonder.seed.collected &&
          centerX >= wonder.seed.x - 140 &&
          centerX <= wonder.seed.x + 6 &&
          footY < wonder.seed.y + 8 &&
          hasSolidBelow(Math.floor(wonder.seed.x / tileSize), 13) &&
          (fireBars.length === 0 || !anyFireBarHits(0.18, mario.x, mario.y + 48, 4))
        ) {
          // 在有安全地面的惊奇种子上方滑过时适度收速直落，稳稳摘下惊奇种子
          const highAboveSeed = wonder.seed.y - footY > 120;
          jump = false;
          right = mario.vx < (highAboveSeed ? 40 : 100);
          left = mario.vx > (highAboveSeed ? 60 : 170);
          run = false;
          airBraked = true;
          label = '收伞摘种';
        }

        if (!airBraked && runFallFireRollout()) {
          airBraked = true;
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
  if (waitingHazard || standingPipe || mario.vy < -120) {
    memory.stuckTicks = 0;
  } else if (mario.x > memory.lastProgressX + 1) {
    memory.lastProgressX = mario.x;
    memory.stuckTicks = 0;
  } else if (flagX - mario.x > 40) {
    memory.stuckTicks += 1;
  }

  if (memory.stuckTicks > 48 && memory.escapeTicks <= 0 && mario.onGround) {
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
      const escapeJumpHitsFire =
        fireBars.length > 0 &&
        [0.04, 0.08, 0.14].some((dt) =>
          anyFireBarHits(
            dt,
            mario.x + 180 * dt,
            mario.y - 565 * dt + 0.5 * (isLowGrav ? 520 : 1050) * dt * dt,
            4
          )
        );
      if (escapeJumpHitsFire) {
        left = false;
        right = false;
        jump = false;
        label = '等火脱困';
      } else {
        left = false;
        right = true;
        jump = !mustReleaseJump;
        memory.holdFrames = 18;
        label = '脱困飞跃';
      }
    }
  }

  const stayBounceHold = mario.onGround && isOnBounceNote(footRow, 1);
  if (mustReleaseJump && !stayBounceHold) jump = false;
  // 贴近低于 4 格的普通砖墙右侧（或刚擦过右侧孤立壁面尚在蹬墙土狼时间内）时，若不是主动允许蹬墙跳，绝不在下落中用滑翔按键意外触发向后蹬墙
  if (
    !mario.onGround &&
    jump &&
    !memory.prevJump &&
    label !== '蹬墙跳' &&
    ((mario.onWall === 1 &&
      wallTotalHeight(marioCol + 1, footRow) < 4 &&
      hasSolidBelow(marioCol, footRow)) ||
      (fireBars.length > 0 && (memory.rightWallCoyoteTicks || 0) > 0))
  ) {
    jump = false;
  }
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
