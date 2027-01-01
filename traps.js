import { rng, T, MW, MH, uid, clamp, monsterAt, removeMonster, hasAbility, rollAntiSteal, hasGravityPentacle, randomPlayerTeleportDest, getDodgePentacleMode, consumeBarrier, clampDmgFixed } from "./utils.js";
import { resolveItemName, ARROW_T, makeArrow, makePoisonArrow, placeItemAt, doExplosion, hasCursedExplosionPentacle, hasCursedTeleportPentacle, hasRingEffect, isPlayerFloating, applyFallImpactDamage, doTimeBombExplosion, applyRotTrapToInventory, genFood, applyRockfallEffect, mineExplosionPending, fireTrapArrowFromFacing, multiplyRoomMonsters, unidentPlayerItems, applyWaterGunToInventory, applySoakedStatus, hasWaterProof, getFixtureItemDeps, applyPlayerTrip, applyPlayerLevelDown, blockPlayerStatus, maybeKatanaToSoboro, pickRandomFloorInRooms, consumeItemDegradeProtection, maybeBreakTrapAfterStep, scatterNewTrapsOnFloor, convertRoomFloorItemsToMonsters, applyHasteTrap, applyUnequipTrapToPlayer, monsterDrop, killMonsterByTrap, markShopkeeperHostileToPlayer, canStealInventoryItem, revealHitokuibakoOnItemChange } from "./items.js";
import { MONS, spawnMonsters } from "./monsters.js";
import { materializeFakeStair, hitStatueWithAction } from "./fixtures.js";
import { statueAt } from "./fixtureQueries.js";
import { statusTurns, resolveParalysisHit, applyPlayerConfusion } from "./statusDuration.js";
import { interruptPlayerSleep } from "./turnUpkeep.js";
import { wakeIfDormant, triggerMushroomCounterSpore } from "./monsterRuntime.js";
import { pushPlayerKnockbackAnim, pushPlayerTeleportAnim } from "./animEvents.js";
import { trackMonster, trackTrap } from "./DiscoveryTracker.js";
import { claimTrapActivation, trapHitsOccupantDirectly } from "./trapActivationTurn.js";
import { formatEquipmentPlusChange } from "./inventoryLabel.js";
import { unequipPlayerItem } from "./equipmentEffects.js";

export function fireTrapPlayer(trap, p, dg, ml, nameFn = null, luFn = null, ctx = null) {
  if ((dg?.timeStopTurns || 0) > 0) return null;
  /* 手動の足元操作や敵に投げ込まれた場合も、浮遊中は罠を回避する。 */
  if (p && isPlayerFloating(p, dg)) {
    if (trap.revealed) {
      trackTrap(trap);
      ml.push(`浮遊しているので${trap.name}を回避した！`);
    }
    return "avoided_float";
  }
  /* 偽階段：ランダムな通常罠に化けてから再発動 */
  if (trap?.effect === "fake_stair") {
    const _was = trap.name || "偽の階段";
    materializeFakeStair(trap, getFixtureItemDeps(), { dungeonType: dg?.dungeonType ?? null, floor: p?.depth ?? ((dg?.depth ?? 0) + 1) });
    ml.push(`${_was}が罠に化けた！（${trap.name}）`);
    return fireTrapPlayer(trap, p, dg, ml, nameFn, luFn, ctx);
  }
  if (!claimTrapActivation(dg, trap, { reserve: trap.effect === "explode" })) return null;
  trackTrap(trap);
  trap.revealed = true;
  let r = null;
  let noBreak = false; /* trueのとき作動後の破壊処理をスキップ */
  const identSet = ctx?.ident || null;

  if (trapHitsOccupantDirectly(trap.effect) && consumeBarrier(p, ml)) {
    ml.push(`${trap.name}が発動！`);
  } else switch (trap.effect) {
    case "explode": {
      /* 地雷は敵ターン後に爆発。破壊判定は爆発後（runMineExplosion） */
      noBreak = true;
      dg._pendingMineExplosion = mineExplosionPending(trap, nameFn);
      r = "deferred_explosion";
      break;
    }
    case "arrow_trap": {
      ml.push(`${trap.name}が発動！`);
      fireTrapArrowFromFacing(trap, p, dg, ml, { poison: false, bbFn: ctx?.bbFn });
      break;
    }
    case "pitfall":
      ml.push(`${trap.name}が発動！穴に落ちた！`);
      applyFallImpactDamage(p, ml, "落とし穴に落ちた衝撃で", "穴の底に叩きつけられた！");
      r = "pitfall";
      break;
    case "rust": {
      const _rustCands = [];
      if (p.weapon && !hasAbility(p.weapon, "no_degrade")) _rustCands.push(p.weapon);
      if (p.armor  && !hasAbility(p.armor,  "no_degrade")) _rustCands.push(p.armor);
      const _eq = _rustCands[0];
      if (_eq?._hitokuibako
        && revealHitokuibakoOnItemChange(dg, _eq, p, ml, { nameFn })) {
        ml.push(`${trap.name}が発動！`);
      } else if (_eq) {
        const _guard = consumeItemDegradeProtection(_eq);
        if (_guard) {
          const _guardMsg = _guard.kind === "permanent"
            ? "金でできているので錆びなかった！"
            : `油膜が錆を防いだ！(残り${_guard.remaining}回)${_guard.remaining === 0 ? " 油膜の能力が消えた！" : ""}`;
          ml.push(`${trap.name}が発動！${_eq.name}は${_guardMsg}`);
        } else {
          const _op = _eq.plus || 0;
          _eq.plus = _op - 1;
          ml.push(`${trap.name}が発動！${_eq.name}が錆びた！${formatEquipmentPlusChange(_eq, _op, _eq.plus)}`);
        }
      } else {
        const _ndName = p.weapon?.name || p.armor?.name;
        if (_ndName) {
          ml.push(`${trap.name}が発動！しかし${_ndName}は錆びなかった！`);
        } else {
          ml.push(`${trap.name}が発動！何も起こらなかった。`);
        }
      }
      break;
    }
    case "spin": {
      if (hasCursedTeleportPentacle(dg) && !trap.permanent) {
        ml.push(`${trap.name}が発動！呪われたテレポートの魔方陣に阻まれて動けなかった！`);
        break;
      }
      const _spinFromX = p.x, _spinFromY = p.y;
      const _spinDst = randomPlayerTeleportDest(dg, p.x, p.y);
      if (_spinDst) {
        p.x = _spinDst.x; p.y = _spinDst.y;
        pushPlayerTeleportAnim(_spinFromX, _spinFromY, p.x, p.y);
      }
      ml.push(`${trap.name}が発動！吹き飛ばされた！`);
      if ((p.immobileTurns || 0) > 0) { p.immobileTurns = 0; ml.push("吹き飛ばされて移動封じが解けた！"); }
      const _spinLandTrap = dg.traps.find(t => t !== trap && t.x === p.x && t.y === p.y);
      if (_spinLandTrap && fireTrapPlayer(_spinLandTrap, p, dg, ml, nameFn, luFn, ctx) === "pitfall") r = "pitfall";
      break;
    }
    case "sleep":
      ml.push(`${trap.name}が発動！`);
      if (blockPlayerStatus(p, ml, { proofAbility: "sleep_proof", proofMsg: "しかし眠れなかった！(耐眠)" })) break;
      {
        const _st = statusTurns("sleep", { kind: "player" });
        p.sleepTurns = (p.sleepTurns || 0) + _st;
        ml.push(`眠りに落ちた...(${_st}ターン)`);
      }
      break;
    case "poison_arrow": {
      ml.push(`${trap.name}が発動！`);
      fireTrapArrowFromFacing(trap, p, dg, ml, { poison: true, bbFn: ctx?.bbFn });
      break;
    }
    case "strong_arrow": {
      ml.push(`${trap.name}が発動！`);
      fireTrapArrowFromFacing(trap, p, dg, ml, { strong: true, bbFn: ctx?.bbFn });
      break;
    }
    case "summon_trap": {
      ml.push(`${trap.name}が発動！`);
      const _sumCount = rng(2, 4);
      const _sumDepth = p.depth || 1;
      const _sumSpawned = spawnMonsters(dg, _sumCount, _sumDepth - 1, p.x, p.y, p, { aware: true, immediateAct: true });
      ml.push(`${_sumSpawned}体の敵が現れた！`);
      break;
    }
    case "slow_trap": {
      ml.push(`${trap.name}が発動！`);
      if (blockPlayerStatus(p, ml, { proofAbility: "slow_proof", proofMsg: "しかし防具が鈍足を防いだ！(耐鈍足)" })) break;
      {
        const _st = statusTurns("slow", { kind: "player" });
        p.slowTurns = (p.slowTurns || 0) + _st;
        ml.push(`体が重くなった...(鈍足${_st}ターン)`);
      }
      break;
    }
    case "level_down_trap":
      ml.push(`${trap.name}が発動！`);
      applyPlayerLevelDown(p, ml);
      break;
    case "confuse_trap": {
      ml.push(`${trap.name}が発動！`);
      if (blockPlayerStatus(p, ml, { proofAbility: "confuse_proof", proofMsg: "しかし防具が混乱を防いだ！(耐混乱)" })) break;
      {
        const _ct = statusTurns("confuse", { kind: "player" });
        if (applyPlayerConfusion(p, _ct, ml)) ml.push(`頭がくらくらする！(混乱${_ct}ターン)`);
      }
      break;
    }
    case "bewitch_trap": {
      ml.push(`${trap.name}が発動！`);
      if (blockPlayerStatus(p, ml, { proofAbility: "bewitch_proof", proofMsg: "しかし防具が幻惑を防いだ！(耐惑わし)" })) break;
      {
        const _bt = statusTurns("bewitch", { kind: "player" });
        p.bewitchedTurns = (p.bewitchedTurns || 0) + _bt;
        ml.push(`幻惑された！周囲の見た目がおかしくなった！(${_bt}ターン)`);
      }
      break;
    }
    case "darkness_trap": {
      ml.push(`${trap.name}が発動！`);
      if (blockPlayerStatus(p, ml, { proofAbility: "darkness_proof", proofMsg: "しかし防具が暗闇を防いだ！(耐暗闇)" })) break;
      {
        const _dt = statusTurns("darkness", { kind: "player" });
        p.darknessTurns = (p.darknessTurns || 0) + _dt;
        ml.push(`暗闇に包まれた！視界が1マスになる！(${_dt}ターン)`);
      }
      break;
    }
    case "seal_trap": {
      ml.push(`${trap.name}が発動！`);
      if (blockPlayerStatus(p, ml, { proofAbility: "seal_proof", proofMsg: "しかし防具が封印を防いだ！(耐封印)" })) break;
      {
        const _st = statusTurns("seal", { kind: "player" });
        p.sealedTurns = (p.sealedTurns || 0) + _st;
        ml.push(`魔法が封印された！(${_st}ターン)`);
      }
      break;
    }
    case "steal_trap": {
      if (rollAntiSteal(p)) {
        ml.push(`${trap.name}が発動！しかし防具が盗みを防いだ！(護盗)`);
      } else if (p.inventory && p.inventory.length > 0) {
        const _stCandidates = p.inventory.filter(canStealInventoryItem);
        if (_stCandidates.length === 0) { ml.push(`${trap.name}が発動！しかし大事なものは盗めなかった。`); break; }
        const _stItem = _stCandidates[rng(0, _stCandidates.length - 1)];
        const _stIdx = p.inventory.indexOf(_stItem);
        p.inventory.splice(_stIdx, 1);
        unequipPlayerItem(p, _stItem);
        const _stFt = new Set([trap.id]);
        const _stPos = pickRandomFloorInRooms(dg) || { x: p.x, y: p.y };
        const _stFinal = maybeKatanaToSoboro(_stItem, { dg, p, ml, x: p.x, y: p.y, nameFn });
        if (_stFinal) {
          placeItemAt(dg, _stPos.x, _stPos.y, _stFinal, ml, _stFt, 0, p);
          const _soboro = _stFinal !== _stItem && _stFinal?.name === "ソボロ助広";
          ml.push(`${trap.name}が発動！${resolveItemName(_stItem, nameFn)}がどこかへ飛んでいった！${_soboro ? "なぜかソボロ助広に変化した…！" : ""}`);
        } else {
          ml.push(`${trap.name}が発動！`);
        }
      } else {
        ml.push(`${trap.name}が発動！しかし何も盗まれなかった。`);
      }
      break;
    }
    case "trip_trap": {
      /* 転倒：小ダメージ + 所持品を数個周囲へ落とす（罠・泉・水に落ち得る） */
      ml.push(`${trap.name}が発動！`);
      applyPlayerTrip(p, dg, ml, {
        nameFn,
        trapId: trap.id,
        cause: `${trap.name}による転倒により`,
        checkFloat: false,
        luFn,
      });
      break;
    }
    case "hunger_trap": {
      const _loss = Math.floor((p.maxHunger || 100) * 0.1);
      p.hunger = Math.max(0, (p.hunger || 0) - _loss);
      ml.push(`${trap.name}が発動！急に空腹を感じた！満腹度が10%下がった。`);
      break;
    }
    case "shadow_stitch": {
      if (blockPlayerStatus(p, ml)) break;
      const _it = statusTurns("immobile", { kind: "player" });
      p.immobileTurns = (p.immobileTurns || 0) + _it;
      ml.push(`${trap.name}が作動！影に縫い付けられた！(${_it}ターン移動不能)`);
      break;
    }
    case "rockfall": {
      ml.push(`${trap.name}が作動！岩が降ってきた！`);
      applyRockfallEffect(dg, trap.x, trap.y, trap, ml, new Set([trap.id]), p, ctx?.bbFn);
      break;
    }
    case "time_bomb": {
      /* 作動した罠をトラップリストから除去し、pendingBombs に登録 */
      dg.traps = dg.traps.filter(t => t !== trap);
      dg.pendingBombs = dg.pendingBombs || [];
      dg.pendingBombs.push({ x: trap.x, y: trap.y, turnsLeft: 4, nameFn });
      ml.push(`${trap.name}が作動！4ターン後に大爆発が起きる！`);
      noBreak = true; /* 既に除去済み。重複メッセージを避ける */
      break;
    }
    case "mp_absorb_trap": {
      const _mpBefore = p.mp || 0;
      p.mp = Math.max(0, _mpBefore - 5);
      const _mpLost = _mpBefore - (p.mp || 0);
      ml.push(`${trap.name}が発動！MPが${_mpLost}吸い取られた！`);
      break;
    }
    case "float_trap": {
      const _ft = statusTurns("float", { kind: "player" });
      p.floatTurns = Math.max(p.floatTurns || 0, _ft);
      ml.push(`${trap.name}が発動！体がふわっと浮いた！(浮遊${_ft}ターン)`);
      break;
    }
    case "oil_trap": {
      if (blockPlayerStatus(p, ml)) break;
      const _ot = statusTurns("oily", { kind: "player" });
      p.oilyTurns = (p.oilyTurns || 0) + _ot;
      ml.push(`${trap.name}が発動！油まみれになった！炎ダメージが2倍になる！(${_ot}ターン)`);
      break;
    }
    case "unident_trap": {
      const _ur = unidentPlayerItems(p, identSet);
      if (_ur.count > 0 && _ur.item) {
        const _nm = _ur.wasHitokuibakoName || resolveItemName(_ur.item, nameFn);
        ml.push(`${trap.name}が発動！${_nm}のことがわからなくなった…`);
      } else {
        ml.push(`${trap.name}が発動！特に思い浮かぶものがなかった。`);
      }
      break;
    }
    case "alarm_trap": {
      let _aw = 0;
      for (const m of dg.monsters || []) {
        if (m.type === "shopkeeper" && m.state === "friendly") continue;
        if (!m.aware) _aw++;
        m.aware = true;
        if (p) { m.lastPx = p.x; m.lastPy = p.y; }
      }
      ml.push(`${trap.name}が発動！フロアに警報が響いた！`);
      if (_aw > 0) ml.push(`敵が騒ぎに気づいた！`);
      else ml.push(`すでに敵は警戒していた…`);
      break;
    }
    case "multiply_trap": {
      ml.push(`${trap.name}が発動！`);
      multiplyRoomMonsters(dg, trap.x, trap.y, ml, p);
      break;
    }
    case "watergun_trap": {
      if (hasWaterProof(p)) {
        ml.push(`${trap.name}が発動！しかし防具が水を弾いた！(耐水)`);
      } else {
        ml.push(`${trap.name}が発動！水鉄砲を浴びた！`);
        applySoakedStatus(p, ml, 10, "ずぶ濡れになった！(10ターン)");
        applyWaterGunToInventory(p, ml, nameFn, dg);
      }
      break;
    }
    case "rot_trap": {
      applyRotTrapToInventory(p, ml, `${trap.name}が発動！`, dg);
      break;
    }
    case "blowback_trap": {
      if (hasGravityPentacle(dg, p.x, p.y)) {
        ml.push(`${trap.name}が発動！しかし重力の魔方陣の力で吹き飛ばされなかった！`);
        break;
      }
      if (hasRingEffect(p, "core_ring")) {
        ml.push(`${trap.name}が発動！しかし体幹の指輪の力で吹き飛ばされなかった！`);
        break;
      }
      const _pfd = p.facing || { dx: 0, dy: 1 };
      const _pbdx = -(_pfd.dx || 0), _pbdy = -(_pfd.dy || 0);
      const _blowFromX = p.x, _blowFromY = p.y;
      ml.push(`${trap.name}が発動！向いていた方向と逆に吹き飛ばされた！`);
      if (_pbdx !== 0 || _pbdy !== 0) {
        let _bbHitWall = false, _bbHitMon = null, _bbHitStatue = null;
        for (let i = 0; i < 10; i++) {
          const _pnx = p.x + _pbdx, _pny = p.y + _pbdy;
          if (_pnx < 0 || _pnx >= MW || _pny < 0 || _pny >= MH ||
              dg.map[_pny][_pnx] === T.WALL || dg.map[_pny][_pnx] === T.BWALL) {
            _bbHitWall = true; break;
          }
          const _bs = statueAt(dg, _pnx, _pny);
          if (_bs) { _bbHitStatue = _bs; break; }
          const _bm = monsterAt(dg, _pnx, _pny);
          if (_bm) { _bbHitMon = _bm; break; }
          p.x = _pnx; p.y = _pny;
        }
        if (_bbHitWall) {
          if (!consumeBarrier(p, ml)) {
            p.deathCause = `${trap.name}による壁への衝突により`;
            p.hp -= 10;
            ml.push("壁に激突！10ダメージ！");
            interruptPlayerSleep(p, ml);
            resolveParalysisHit(p, ml);
          }
        } else if (_bbHitStatue) {
          if (!consumeBarrier(p, ml)) {
            p.deathCause = `${trap.name}による${_bbHitStatue.name}への衝突により`;
            p.hp -= 10;
            ml.push(`${_bbHitStatue.name}に激突！10ダメージ！`);
            interruptPlayerSleep(p, ml);
            resolveParalysisHit(p, ml);
          }
          hitStatueWithAction(dg, _bbHitStatue.x, _bbHitStatue.y, p, ml, luFn, p?.depth, {
            breaks: true,
            itemDeps: getFixtureItemDeps(),
          });
        } else if (_bbHitMon) {
          wakeIfDormant(_bbHitMon, ml);
          const _playerBlocked = consumeBarrier(p, ml);
          const _monsterBlocked = consumeBarrier(_bbHitMon, ml);
          const _mDmg = clampDmgFixed(_bbHitMon, 10, true);
          if (!_playerBlocked) {
            p.deathCause = `${trap.name}による衝突により`;
            p.hp -= 10;
          }
          if (!_monsterBlocked) _bbHitMon.hp -= _mDmg;
          const _collisionDamage = [
            !_playerBlocked ? "自分に10ダメージ！" : "自分へのダメージはバリアが防いだ！",
            !_monsterBlocked ? `${_bbHitMon.name}に${_mDmg}ダメージ！` : `${_bbHitMon.name}へのダメージはバリアが防いだ！`,
          ].join("");
          ml.push(`${_bbHitMon.name}に激突！${_collisionDamage}`);
          if (!_playerBlocked) {
            interruptPlayerSleep(p, ml);
            resolveParalysisHit(p, ml);
          }
          if (!_monsterBlocked) {
            resolveParalysisHit(_bbHitMon, ml);
            triggerMushroomCounterSpore(_bbHitMon, dg, p, ml);
            if (_bbHitMon.type === "shopkeeper" && _bbHitMon.hp > 0) {
              markShopkeeperHostileToPlayer(_bbHitMon, dg, p, ml);
            }
          } else if (_monsterBlocked && _bbHitMon.type === "shopkeeper") {
            markShopkeeperHostileToPlayer(_bbHitMon, dg, p, ml);
          }
          if (_bbHitMon.hp <= 0) {
            killMonsterByTrap(_bbHitMon, dg, p, ml, luFn, `${trap.name}の衝突`);
          }
        } else if ((p.immobileTurns || 0) > 0) {
          /* 実際に移動できた場合、移動封じを解除 */
          p.immobileTurns = 0;
          ml.push("吹き飛ばされて移動封じが解けた！");
        }
        const _btLandTrap = dg.traps.find(t => t !== trap && t.x === p.x && t.y === p.y);
        if (_btLandTrap && fireTrapPlayer(_btLandTrap, p, dg, ml, nameFn, luFn, ctx) === "pitfall") r = "pitfall";
        pushPlayerKnockbackAnim(_blowFromX, _blowFromY, p.x, p.y, _pbdx, _pbdy);
      }
      break;
    }
    case "trap_trap": {
      ml.push(`${trap.name}が発動！`);
      scatterNewTrapsOnFloor(dg, p, ml, trap);
      break;
    }
    case "item_monster_trap": {
      ml.push(`${trap.name}が発動！`);
      convertRoomFloorItemsToMonsters(dg, trap.x, trap.y, p, ml);
      break;
    }
    case "haste_trap": {
      ml.push(`${trap.name}が発動！`);
      applyHasteTrap(dg, trap.x, trap.y, p, ml, "player");
      break;
    }
    case "unequip_trap": {
      ml.push(`${trap.name}が発動！`);
      applyUnequipTrapToPlayer(p, ml, nameFn);
      break;
    }
    case "bone": {
      /* 骨の上を歩いても罠としては発動しない（拾えないアイテム扱い） */
      noBreak = true;
      break;
    }
  }

  if (!noBreak) maybeBreakTrapAfterStep(trap, dg, ml);
  return r;
}

