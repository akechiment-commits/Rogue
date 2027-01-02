import { isStatusImmune, statusResultMessage, monsterStatusTurns, applyPlayerParalyze, resolveParalysisHit } from "./statusDuration.js";
import { monsterOccupiesCell, monsterBodyCells, monsterAreaTargets } from "./monsterGeometry.js";
import { adjustPlayerBaseMaxHp, setPlayerItemProperties, unequipPlayerItem } from "./equipmentEffects.js";
import { useCallback, useEffect, useRef } from "react";
import { hasForcedTurn, interruptPlayerSleep } from "./turnUpkeep.js";
import { MW, MH, FARCAST_RANGE, T, TI, rng, pick, uid, refreshFOV, DRO, monsterAt, getShops, getVisitedFloors, hasAbility, hasGravityPentacle, consumeBarrier, clampDmgFixed, randomPlayerTeleportDest, playerFloorTeleportDest, getDodgePentacleMode, isEvasionDisabledByStatus, checkMonsterEvasion, applyReverseStatus, installPlayerHpMessageHook, stepProjectile, traceProjectilePath, removeFloorItem, clearDimensionalVaultItemCounter } from "./utils.js";
import { statueAt, hitStatueWithAction, throwItemBreaksStatue, wandEffectStatueLootOnly } from "./fixtures.js";
import { findRoom, spawnMonsters, _resolveBolt, scaleMonFireDmg, monFireDmgLabel, revealItemMimicAt, wakeIfDormant, triggerMushroomCounterSpore } from "./monsters.js";
import { applyMonsterScroll, prepareLastFloor, purgeFlockBosses, purgeDuplicateGoalItems } from "./dungeon.js";
import {
  gatherFloorItems, EMPTY_BOTTLE, ITEMS, SPELLS, SPELLBOOKS, applyGedoBook, TRAPS, pickTrap, createTrapInstance, makeRandomPotion, addFoodHunger, applyFallImpactDamage, applyPoisonArrowDamageReduction,
  applyLightningToInventory, applyPotEffect, applyPotionEffect, applyPotionToItem, applyIceCreamEffect, applyFoodEffectsOnHit, applyInnateFoodEffectOnHit, foodEffectMultiplier, foodHungerAmount, hasFireResist, reduceFireDamage, fireResistDamageLabel,
  applyFoodAttackHalfToMonster, applyRottenFoodPoisonToMonster, foodEffectTier, applyYogurtFoodEffect,
  applyWaterSplash, applySoakedStatusToMonster, burnFoodItem, crumbleYabaiFood,
  castSpellBolt, doExplosion, doGunpowderExplosion, detonateBombArrow, chainExplosionHazards, triggerThrownItemLandingTrap, trapStepBreakChance,
  getBlessMultiplier, blessAmountMul, rollElementScrollDamage, recoveryScrollAmount, getFarcastMode, getIdentKey, isBcInstanceType, hasCursedExplosionPentacle, isFireExplosionNullified, announceFireExplosionNullified,
  inMagicSealRoom, killMonster, bossInstantDeathDamage, chargeShopItem, applySpellEffect, applyFireSpellBlast,
  makeArrow, makeMagicStone, makePiercingArrow, makePoisonArrow, makeStone, absorbProjectileIntoMonster,
  placeItemAt, markItemIdentifiedForDungeon, thrownItemAttack, breakBigboxContents, scatterPotContents, shootArrow, throwItemAlongLine, dropProjectileAtFeetByGravity, soakItemIntoSpring, splashPotion,
  imprisonPotRemainingCapacity, potOccupancyCount, isPreservationPot,
  canConfineMonsterInImprisonPot, confineMonsterInImprisonPot,
  confinePlayerInImprisonPot,
  hasRingEffect, cookFoodMeta, rotFood, calcProjectileDmg, reflectMagicStoneToPlayer, multiplyMagicDamage, multiplyCursedMagicDamage, itemPrice, removeTrap, removeTraps,
  LUCK_POTION_TURNS,
  resolveItemName, applyBubbleGoldScroll, pickBigboxType, getFixtureItemDeps, getShopUsedCost, destroyEnemyHomingProjectileAt, getSpellPowerMultiplier,
  makeArrowUnitFromStack, peelShopArrowUnit, declareShopTheft, declareFloorExitTheft, calmShopkeeperIfFullyHealed, markShopkeeperHostileToPlayer, breakAltar,
  applyPlayerSeal, curePlayerSealWithCursedPotion, cureBlessedHealAilments,
  applyShopUnpaidCharge, shopPriceNote, hasLightningResist, reduceLightningDamage, lightningResistDamageLabel,
  revealAllFloorTraps,
  identifyHitokuibakoItem, revealHitokuibakoItem, revealHitokuibakoOnItemChange, maybeDisguiseGeneratedItem, uncoverWallEmbeddedItem, verifyHitokuibakoSafe, isUnverifiedHitokuItem, isItemProtected,
  hitokuibakoThrownAttack, applyHitokuibakoPhysicalHitToMonster, applyHitokuibakoPhysicalHitToPlayer,
} from "./items.js";
import { applyWandEffect, breakWandAoE, fireWandBolt, triggerWandBreakEffect, takeRandomSageInventoryItems } from "./wands.js";
import { _itemPickupSuffix, itemDisplayName } from "./render.js";
import { formatWandUseSuffix, isEquipmentPlusKnown } from "./inventoryLabel.js";
import { bbDisplayName, isBigboxKindIdentified, markBigboxKindIdentified, clearBigboxKindIdentified } from "./GameHelpers.js";
import { trackBigbox, trackItem, trackTrap, getDiscoveries } from "./DiscoveryTracker.js";
import { pushBoltAnim, pushProjectileAnim, pushExplosionAnim, pushAnim, pushLightningAnim, pushHealAnim, pushSplashAnim, pushItemFlyAnim, pushItemReturnAnim, pushItemFlyAnimAlongWind, pushPlayerTeleportAnim, pushPlayerKnockbackAnim } from "./animEvents.js";
import { statusTurns, applyMonsterParalyze, applyPlayerPoison, applyPlayerConfusion, applyYabaiPoison, clearPlayerPoison, applyAttackSeal, installMonsterHpHook } from "./statusDuration.js";
import { applySakeEffect } from "./intoxication.js";
import { pl } from "./playerLabel.js";
import { makeSpringWishMode } from "./springRules.js";
import { isScrollTargetCandidate } from "./scrollTargetRules.js";
import { getMarkerInkCost } from "./markerRules.js";
import { monSubmergesProjectiles, monReflectsProjectiles, monReflectsMagic, monHasFlameMantle, monHasElementWeakness, monElementDamageMultiplier, monEffectiveMagicImmune, monEffectiveFloat, monEffectiveWaterWalker } from "./monTraits.js";
import { clearArmorBreathBuff, clearDiamondWeaponBuff } from "./monsterBuffs.js";
import { isMpRecoveryBlocked, mpRecoveryBlockTurns } from "./mpRules.js";
import { grantPlayerHaste, hasteDurationLabel, hasteStageLabel, worldTickDamageTurnForCurrentAction } from "./actionClock.js";
import { suspendFloor, resumeFloor } from "./floorAbsence.js";
import { synchronizeFloorArrival } from "./floorArrival.js";
import { adjustRingHp, ringHpBonus } from "./equipmentEffects.js";
import { reducePotCapacity } from "./items.js";
import { isFloorOccupancyBlocked } from "./floorObjectPlacement.js";
import { blockLargeMonsterStatus, startLargeMonsterStatusCooldown } from "./largeMonsterStatus.js";
import { blockLargeMonsterDamage } from "./largeMonsterDamage.js";

/* 催眠で選ばれる「使う」操作のある所持品。金貨・大事なもの・空き瓶は投擲専用なので除外する。 */
const HYPNOSIS_ITEM_TYPES = new Set([
  "food", "potion", "scroll", "spellbook", "weapon", "armor", "arrow", "ring",
  "wand", "marker", "pen", "pot",
]);

function markWanderingNpcHostile(monster, dungeon, player, messages) {
  markShopkeeperHostileToPlayer(monster, dungeon, player, messages);
}

function applyLuckFoodGold(player, foodTier, messages) {
  const goldRange = [[30,70],[80,150],[180,320],[350,550],[600,900],[850,1200]][foodTier];
  const gold = rng(goldRange[0], goldRange[1]);
  player.gold += gold;
  messages.push(`幸運だ！${gold}ゴールドを見つけた。`);
}

function findBigboxSummonPosition(dg, p) {
  const blocked = (x, y) =>
    dg.map[y]?.[x] !== T.FLOOR ||
    dg.monsters?.some((m) => monsterOccupiesCell(m, x, y)) ||
    dg.items?.some((it) => it.x === x && it.y === y) ||
    dg.traps?.some((trap) => trap.x === x && trap.y === y) ||
    dg.springs?.some((spring) => spring.x === x && spring.y === y) ||
    dg.bigboxes?.some((bb) => bb.x === x && bb.y === y) ||
    dg.gachaMachines?.some((machine) => machine.x === x && machine.y === y) ||
    dg.altars?.some((altar) => altar.x === x && altar.y === y) ||
    dg.dimensionalVaults?.some((vault) => vault.x === x && vault.y === y) ||
    dg.vents?.some((vent) => vent.x === x && vent.y === y) ||
    dg.statues?.some((statue) => statue.x === x && statue.y === y) ||
    dg.pentacles?.some((pentacle) => pentacle.x === x && pentacle.y === y);
  for (const [dx, dy] of DRO) {
    const x = p.x + dx, y = p.y + dy;
    if (!blocked(x, y)) return { x, y };
  }
  return null;
}

export function getHypnosisItemCandidates(inventory = []) {
  return inventory.flatMap((it, idx) =>
    it && HYPNOSIS_ITEM_TYPES.has(it.type) ? [{ it, idx }] : []
  );
}

export function getHypnosisPotContents(inventory = [], pot, player = null) {
  if (!pot || pot.type !== "pot" || pot.potEffect === "imprison") return [];
  if (imprisonPotRemainingCapacity(pot) <= 0) return [];
  return inventory.flatMap((it, idx) => {
    if (!it || it === pot || it.type === "pot" || it.type === "goal") return [];
    if (it.shopPrice) return [];
    const isEquipped = player && (player.weapon === it || player.armor === it ||
      player.arrow === it || (player.rings || []).includes(it));
    if (isEquipped && it.cursed) return [];
    return [{ it, idx }];
  });
}

function skipDodgemoleScroll(mon, ml, label = "巻物の効果") {
  if (!monSubmergesProjectiles(mon)) return false;
  ml.push(`${mon.name}が潜って${label}をかわした！`);
  return true;
}

/* 投擲着弾点を事前計算（壁・モンスター停止、maxRange制限、風穴で曲がる） */
function _traceThrowEnd(px, py, dx, dy, dg, maxRange, stopAtContainers = false) {
  let lx = px, ly = py;
  let fdx = dx, fdy = dy, cx = px, cy = py;
  for (let d = 1; d <= maxRange; d++) {
    const st = stepProjectile(dg, cx, cy, fdx, fdy);
    fdx = st.dx; fdy = st.dy;
    const tx = st.x, ty = st.y;
    cx = tx; cy = ty;
    if (tx < 0 || tx >= MW || ty < 0 || ty >= MH) break;
    if (dg.map[ty]?.[tx] === T.WALL || dg.map[ty]?.[tx] === T.BWALL) break;
    if (monsterAt(dg, tx, ty)) return [tx, ty];
    if (stopAtContainers) {
      if (dg.springs?.some(s => s.x === tx && s.y === ty)) return [tx, ty];
      if (dg.bigboxes?.some(b => b.x === tx && b.y === ty)) return [tx, ty];
    }
    lx = tx; ly = ty;
  }
  return [lx, ly];
}

/* インベントリから消える際に装備スロットを強制解除するヘルパー */
function _forceUnequip(p, it) {
  unequipPlayerItem(p, it);
}

/* 指輪のHP増加は、装備操作を始めた時点で満タンだった場合だけ現HPにも反映する。 */
function _applyRingHpBonus(p, it, wasFullHp) {
  adjustRingHp(p, ringHpBonus(it), wasFullHp);
}

function cannotActWithItems(player) {
  return !player || player.hp <= 0 || hasForcedTurn(player);
}

/* 正体判明時に reveal モーダル用 setter がない呼び出し（単体テスト等）では即座に本文ログへ流す。 */
function flushUseRevealMessages(setMsgs, setRevealMode, wasUnknown, revFake, revReal, ml) {
  if (wasUnknown && revFake && revFake !== revReal) {
    if (typeof setRevealMode === "function") {
      setMsgs((prev) => [...prev.slice(-80), `${revFake}は${revReal}だった！`]);
      if (ml.length) setRevealMode({ pendingMsgs: [...ml] });
      return;
    }
    setMsgs((prev) => [...prev.slice(-80), `${revFake}は${revReal}だった！`, ...ml]);
    return;
  }
  if (ml.length) setMsgs((prev) => [...prev.slice(-80), ...ml]);
}

function hasWakkaTargetInRange(dg, p) {
  return (dg.monsters || []).some(mon => !mon.disguisedAsItem && !mon.isPlayerClone &&
    (mon.hp ?? 1) > 0 && Math.max(Math.abs(mon.x - p.x), Math.abs(mon.y - p.y)) <= 10);
}

/* 石・氷塊の着弾マスを解決する。smartTarget時は3マス先を優先し、敵がいなければ2→1マス先の敵対敵へ当てる。 */
export function resolveStoneLandingCell(dg, startX, startY, dx, dy, maxRange, { smartTarget = true } = {}) {
  const cells = [];
  for (let d = 1; d <= maxRange; d++) {
    const tx = startX + dx * d, ty = startY + dy * d;
    if (tx < 0 || tx >= MW || ty < 0 || ty >= MH) break;
    if (dg.map[ty][tx] === T.WALL || dg.map[ty][tx] === T.BWALL) break;
    cells.push({ x: tx, y: ty });
  }
  if (cells.length === 0) return { x: startX, y: startY };
  const far = cells[cells.length - 1];
  if (!smartTarget || cells.length === 1) return far;
  if (monsterAt(dg, far.x, far.y)) return far;
  for (let i = cells.length - 2; i >= 0; i--) {
    const c = cells[i];
    const m = monsterAt(dg, c.x, c.y);
    if (m && !m.isPlayerClone && m.state !== "friendly" &&
        !(m.type === "shopkeeper" && (m.state !== "hostile" || m._npcRetaliationTargetId))) {
      return c;
    }
  }
  return far;
}

/* 通常射撃と射撃の指輪で装備弾の処理を共有する。ターン進行は呼び出し元が行う。 */
export function shootEquippedProjectile(p, dg, dx, dy, ml, {
  lu, bigboxAddItem, withPitfallBag, nameFn = null, stoneAim = null, onMonsterDamage = null,
}) {
  const _arItem = p.arrow;
  if (!_arItem || _arItem.count <= 0) return;
  /* 装備して射てた時点でひとくいばこでないことが確定する（白文字化） */
  verifyHitokuibakoSafe(_arItem);
  if (_arItem.rightStone) { dx = 1; dy = 0; }
  const stoneTarget = (_arItem.stone || _arItem.iceChunk) && !_arItem.rightStone ? stoneAim : null;
  const floorFarcast = getFarcastMode(p.x, p.y, dg);
  const farcastMode = hasRingEffect(p, "farcast_ring") && floorFarcast !== "cursed" ? "farcast" : floorFarcast;
  const _isFarcast = farcastMode === "farcast";
  const _isCursedFc = farcastMode === "cursed";
  const _forceMiss = hasRingEffect(p, "miss_throw_ring");
  const spendAmmo = () => {
    _arItem.count--;
    if (_arItem.count > 0) return false;
    if (p.arrow === _arItem) p.arrow = null;
    p.inventory = p.inventory.filter(item => item !== _arItem);
    return true;
  };
  if (hasGravityPentacle(dg, p.x, p.y)) {
    spendAmmo();
    const _gUnit = makeArrowUnitFromStack(_arItem);
    const _gVerb = (_arItem.stone || _arItem.magicStone || _arItem.iceChunk || _arItem.specialProjectile) ? "投げた" : "射った";
    withPitfallBag(() => dropProjectileAtFeetByGravity(p, dg, _gUnit, ml, p, lu, {
      bbFn: bigboxAddItem,
      nameFn,
      verb: _gVerb,
    }));
    return;
  }
  /* ワッカの指輪：装備中の通常飛び道具も魔法の石と同じ必中ホーミング。
     這いずり爆弾・魚雷・誘導弾などの特殊飛び道具は従来どおり。 */
  const wakka = !_arItem.specialProjectile && !_arItem.rightStone &&
    hasRingEffect(p, "wakka_ring") && hasWakkaTargetInRange(dg, p);
  if (wakka || _arItem.specialProjectile) {
    withPitfallBag(() => shootArrow(p, dg, p.inventory.indexOf(_arItem), dx, dy, ml, lu, bigboxAddItem, pushAnim, null, {
      forceMiss: _forceMiss, wakka,
    }));
    if (p.arrow && !p.inventory.includes(p.arrow)) p.arrow = null;
    return;
  }

  /* ── 石 / 魔法の石 専用処理 ── */
  if (_arItem.stone || _arItem.magicStone || _arItem.iceChunk) {
    const _stName = _arItem.name;
    const usedLastAmmo = spendAmmo();
    let _stUnit = null;
    const _stDrop = () => {
      if (!_stUnit) _stUnit = makeArrowUnitFromStack(_arItem);
      return _stUnit;
    };
    const _stPeelIfNeeded = () => { if (!_stUnit) peelShopArrowUnit(_arItem); };
    if (_isFarcast && !_arItem.rightStone && !stoneTarget) {
      /* 遠投：消滅 */
      ml.push(`${_stName}を投げた。${_stName}は消滅した。`);
      _stPeelIfNeeded();
    } else if (_arItem.magicStone) {
      /* 魔法の石：10マス以内の最近敵にホーミング */
      const _msDist = (mn) => Math.hypot(mn.x - p.x, mn.y - p.y);
      const _msTarget = [...dg.monsters]
        .filter(mn => !mn.disguisedAsItem && !mn.isPlayerClone && (mn.hp ?? 1) > 0 && Math.max(Math.abs(mn.x - p.x), Math.abs(mn.y - p.y)) <= 10)
        .sort((a, b) => _msDist(a) - _msDist(b))[0];
      if (_msTarget) {
        pushItemFlyAnim(p.x, p.y, _msTarget.x, _msTarget.y, _arItem.tile, null, { flightArc: true });
      }
      ml.push(`${_stName}を投げた！`);
      if (!_msTarget) {
        ml.push(`近くに敵がいない！${_stName}は石と同じ距離を飛んだ。`);
        const _msRange = _isCursedFc ? 1 : 3;
        let _msLx = p.x, _msLy = p.y;
        for (let d = 1; d <= _msRange; d++) {
          const tx = p.x + dx * d, ty = p.y + dy * d;
          if (tx < 0 || tx >= MW || ty < 0 || ty >= MH) break;
          if (dg.map[ty][tx] === T.WALL || dg.map[ty][tx] === T.BWALL) break;
          _msLx = tx; _msLy = ty;
        }
        pushItemFlyAnim(p.x, p.y, _msLx, _msLy, _arItem.tile, null, { flightArc: true });
        const _msHitEnemyProjectile = (_msLx !== p.x || _msLy !== p.y)
          && destroyEnemyHomingProjectileAt(dg, _msLx, _msLy, ml, _stName);
        const _msHitStatue = !_msHitEnemyProjectile && statueAt(dg, _msLx, _msLy);
        if (_msHitEnemyProjectile) {
          _stPeelIfNeeded();
        } else if (_msHitStatue) {
          ml.push(`${_stName}が石像に命中！`);
          hitStatueWithAction(dg, _msLx, _msLy, p, ml, lu, p?.depth, {
            breaks: true,
            itemDeps: getFixtureItemDeps(),
          });
          _stPeelIfNeeded();
        } else {
          const _msSpr = dg.springs?.find(s => s.x === _msLx && s.y === _msLy);
          const _msBB = dg.bigboxes?.find(b => b.x === _msLx && b.y === _msLy);
          if (_msSpr) soakItemIntoSpring(_msSpr, _stDrop(), ml, dg, null, p);
          else if (_msBB) bigboxAddItem(_msBB, _stDrop(), dg, ml);
          else {
            const _msft = new Set();
            withPitfallBag(() => placeItemAt(dg, _msLx, _msLy, _stDrop(), ml, _msft, 0, p));
          }
        }
      } else if (monReflectsProjectiles(_msTarget)) {
        markWanderingNpcHostile(_msTarget, dg, p, ml);
        pushAnim({ type: "projectileReturn", fromX: _msTarget.x, fromY: _msTarget.y, toX: p.x, toY: p.y, color: "#cc88ff" });
        reflectMagicStoneToPlayer(p, _msTarget, _stName, _arItem.atk || 5, ml);
        _stPeelIfNeeded();
      } else {
        const _msSureHit = (p.sureHitTurns || 0) > 0;
        const _msDodgePcMode = getDodgePentacleMode(dg, _msTarget.x, _msTarget.y);
        const _msMiss = _msDodgePcMode === "dodge" || (_forceMiss || (_msDodgePcMode !== "sure" && checkMonsterEvasion(_msTarget, { sureHit: _msSureHit, baseMissRate: 0.10 })));
        const _msDmg = _msMiss ? 0 : calcProjectileDmg(p, _arItem.atk || 5, _msTarget.def);
        if (_msMiss) {
          if (_msDodgePcMode === "dodge") ml.push(`みかわしの魔方陣の加護で${_msTarget.name}に${_stName}が当たらなかった！`);
          ml.push(`${_stName}は${_msTarget.name}に外れ、足元に落ちた！`);
          const _msft = new Set();
          withPitfallBag(() => placeItemAt(dg, _msTarget.x, _msTarget.y, _stDrop(), ml, _msft, 0, p));
        } else if (absorbProjectileIntoMonster(_msTarget, _stDrop(), dg, p, ml, lu, {
          bbFn: bigboxAddItem,
          sourceIsPlayer: true,
          nameFn: (it) => it.name || _stName,
          messagePrefix: "",
        })) {
          _stPeelIfNeeded();
        } else {
          if (consumeBarrier(_msTarget, ml)) {
            markWanderingNpcHostile(_msTarget, dg, p, ml);
            _stPeelIfNeeded();
          } else {
            installMonsterHpHook(_msTarget);
            const _actualDmg = clampDmgFixed(_msTarget, _msDmg, true);
            _msTarget.hp -= _actualDmg;
            wakeIfDormant(_msTarget, ml);
            resolveParalysisHit(_msTarget, ml);
            markWanderingNpcHostile(_msTarget, dg, p, ml);
            ml.push(`${_stName}が${_msTarget.name}にホーミング命中！${_actualDmg}ダメージ！`);
            triggerMushroomCounterSpore(_msTarget, dg, p, ml);
          onMonsterDamage?.(_msTarget, _actualDmg, "#cc88ff");
            if (_msTarget.hp <= 0) { killMonster(_msTarget, dg, p, ml, lu); }
            _stPeelIfNeeded();
          }
        }
      }
    } else {
      /* 普通の石の追加射撃は近接で狙ったマスまで飛ばす。 */
      const _stRange = _arItem.rightStone ? 3 : _isCursedFc ? 1 : (stoneTarget?.range ?? 3);
      const throwDx = stoneTarget?.dx ?? dx, throwDy = stoneTarget?.dy ?? dy;
      const _stLand = resolveStoneLandingCell(dg, p.x, p.y, throwDx, throwDy, _stRange, {
        smartTarget: !_arItem.rightStone && !stoneTarget,
      });
      let _stLx = _stLand.x, _stLy = _stLand.y;
      let _stHitStatue = false;
      let _stHitEnemyProjectile = false;
      if (_stLx !== p.x || _stLy !== p.y) {
        _stHitEnemyProjectile = destroyEnemyHomingProjectileAt(dg, _stLx, _stLy, ml, _stName);
        if (!_stHitEnemyProjectile && statueAt(dg, _stLx, _stLy)) _stHitStatue = true;
      }
      pushItemFlyAnim(p.x, p.y, _stLx, _stLy, _arItem.tile, null, { flightArc: true });
      const _stM = monsterAt(dg, _stLx, _stLy);
      const _stBB = dg.bigboxes?.find(b => b.x === _stLx && b.y === _stLy);
      const _stSpr = dg.springs?.find(s => s.x === _stLx && s.y === _stLy);
      const _stSureHit = (p.sureHitTurns || 0) > 0;
      const _stAtk = _arItem.atk || 3;
      ml.push(`${_stName}を投げた！`);
      if (_stHitEnemyProjectile) {
        _stPeelIfNeeded();
      } else if (_stHitStatue) {
        ml.push(`${_stName}が石像に命中！`);
        hitStatueWithAction(dg, _stLx, _stLy, p, ml, lu, p?.depth, {
          breaks: true,
          itemDeps: getFixtureItemDeps(),
        });
        _stPeelIfNeeded();
      } else if (_stM) {
        /* ── reflector：石をプレイヤーへ跳ね返す ── */
        if (monReflectsProjectiles(_stM)) {
          ml.push(`${_stName}が${_stM.name}に弾き返された！`);
          const _stRdx = Math.sign(p.x - _stLx), _stRdy = Math.sign(p.y - _stLy);
          let _stRx = _stLx, _stRy = _stLy;
          let _stRHit = false;
          for (let _stri = 1; _stri <= 20; _stri++) {
            const _stNx = _stRx + _stRdx, _stNy = _stRy + _stRdy;
            if (_stNx < 0 || _stNx >= MW || _stNy < 0 || _stNy >= MH) break;
            if (dg.map[_stNy][_stNx] === T.WALL || dg.map[_stNy][_stNx] === T.BWALL) break;
            if (_stNx === p.x && _stNy === p.y) { _stRHit = true; break; }
            _stRx = _stNx; _stRy = _stNy;
          }
          const _stRToX = _stRHit ? p.x : _stRx;
          const _stRToY = _stRHit ? p.y : _stRy;
          if (_stRToX !== _stLx || _stRToY !== _stLy) {
            pushAnim({ type: "projectileReturn", fromX: _stLx, fromY: _stLy, toX: _stRToX, toY: _stRToY, color: "#aaaaaa" });
          }
          if (_stRHit) {
            if (consumeBarrier(p, ml)) {
              _stPeelIfNeeded();
            } else {
              const _stRefDmg = calcProjectileDmg(p, _stAtk, 0);
              p.hp -= _stRefDmg;
              p.deathCause = `${_stM.name}に跳ね返された${_stName}で`;
              ml.push(`跳ね返された${_stName}が${pl()}に命中！${_stRefDmg}ダメージ！消滅した。`);
              interruptPlayerSleep(p, ml);
              resolveParalysisHit(p, ml);
              _stPeelIfNeeded();
            }
          } else if (_stRx !== _stLx || _stRy !== _stLy) {
            const _stRft = new Set();
            withPitfallBag(() => placeItemAt(dg, _stRx, _stRy, _stDrop(), ml, _stRft, 0, p));
          } else {
            _stPeelIfNeeded();
          }
        } else if (absorbProjectileIntoMonster(_stM, _stDrop(), dg, p, ml, lu, {
          bbFn: bigboxAddItem,
          sourceIsPlayer: true,
          nameFn: (it) => it.name || _stName,
          messagePrefix: "",
        })) {
          _stPeelIfNeeded();
        } else {
        const _stDodgePcMode = getDodgePentacleMode(dg, _stM.x, _stM.y);
        const _stMiss = _stDodgePcMode === "dodge" || (_forceMiss || (_stDodgePcMode !== "sure" && checkMonsterEvasion(_stM, { sureHit: _stSureHit, baseMissRate: 0.10 })));
        if (_stMiss) {
          if (_stDodgePcMode === "dodge") ml.push(`みかわしの魔方陣の加護で${_stM.name}に${_stName}が当たらなかった！`);
          ml.push(`${_stName}は${_stM.name}に外れた！`);
          const _stft = new Set();
          withPitfallBag(() => placeItemAt(dg, _stLx, _stLy, _stDrop(), ml, _stft, 0, p));
        } else {
          if (consumeBarrier(_stM, ml)) {
            _stPeelIfNeeded();
          } else {
            const _stDmg = clampDmgFixed(_stM, calcProjectileDmg(p, _stAtk, _stM.def), true);
            _stM.hp -= _stDmg;
            wakeIfDormant(_stM, ml);
            resolveParalysisHit(_stM, ml);
            markWanderingNpcHostile(_stM, dg, p, ml);
            ml.push(`${_stName}が${_stM.name}に命中！${_stDmg}ダメージ！`);
            triggerMushroomCounterSpore(_stM, dg, p, ml);
            onMonsterDamage?.(_stM, _stDmg, "#aaaaaa");
            if (_stM.hp <= 0) { killMonster(_stM, dg, p, ml, lu); }
            _stPeelIfNeeded();
          }
        }
        }
      } else if (_stSpr) {
        soakItemIntoSpring(_stSpr, _stDrop(), ml, dg, null, p);
      } else if (_stBB) {
        bigboxAddItem(_stBB, _stDrop(), dg, ml);
      } else {
        /* 敵なし：着弾点に落ちる（罠も起動） */
        const _stft = new Set();
        withPitfallBag(() => placeItemAt(dg, _stLx, _stLy, _stDrop(), ml, _stft, 0, p));
      }
    }
    if (usedLastAmmo) {
      ml.push(`${_stName}を投げ尽くした。`);
    }
    return;
  }

  /* ── 爆弾矢 専用処理 ── */
  if (_arItem.bombArrow) {
    const _baName = _arItem.name;
    const _baOutBolt = pushBoltAnim(p.x, p.y, dx, dy, dg, "#ff6622", true);
    const usedLastAmmo = spendAmmo();
    peelShopArrowUnit(_arItem); /* 爆発で消えるので請求だけ1本分分離 */
    ml.push(`${_baName}を射った！`);
    if (_isFarcast) {
      ml.push(`${_baName}は消滅した。`);
    } else {
      let _baLx = p.x, _baLy = p.y;
      let _baSwallowed = false;
      let _baReflector = null;
      const _baMaxR = _isCursedFc ? 1 : 10;
      for (let d = 1; d <= _baMaxR; d++) {
        const tx = p.x + dx * d, ty = p.y + dy * d;
        if (tx < 0 || tx >= MW || ty < 0 || ty >= MH) break;
        if (dg.map[ty][tx] === T.WALL || dg.map[ty][tx] === T.BWALL) break;
        const _baM = monsterAt(dg, tx, ty);
        if (_baM) {
          if (monSubmergesProjectiles(_baM)) {
            ml.push(_baM.name + "が潜って爆弾矢をかわした！");
            _baLx = tx; _baLy = ty;
            continue;
          }
          /* reflector：爆弾矢を跳ね返す（爆発はそのまま発生） */
          if (monReflectsProjectiles(_baM)) {
            _baReflector = _baM;
            ml.push(`${_baName}が${_baM.name}に弾き返された！`);
            const _baRdx = Math.sign(p.x - tx), _baRdy = Math.sign(p.y - ty);
            let _baRx = tx, _baRy = ty;
            for (let _bari = 1; _bari <= 20; _bari++) {
              const _barnx = _baRx + _baRdx, _barny = _baRy + _baRdy;
              if (_barnx < 0 || _barnx >= MW || _barny < 0 || _barny >= MH) break;
              if (dg.map[_barny][_barnx] === T.WALL || dg.map[_barny][_barnx] === T.BWALL) break;
              _baRx = _barnx; _baRy = _barny;
              if (_barnx === p.x && _barny === p.y) break;
            }
            const _baRetFrom = _baOutBolt ? { x: _baOutBolt.toX, y: _baOutBolt.toY } : { x: tx, y: ty };
            const _baRetTo   = _baOutBolt ? { x: _baOutBolt.fromX, y: _baOutBolt.fromY } : { x: _baRx, y: _baRy };
            pushAnim({ type: "projectileReturn", fromX: _baRetFrom.x, fromY: _baRetFrom.y, toX: _baRetTo.x, toY: _baRetTo.y, color: _baOutBolt?.color ?? "#ff6622" });
            _baLx = _baRx; _baLy = _baRy;
            break;
          }
          if (absorbProjectileIntoMonster(_baM, makeArrowUnitFromStack(_arItem), dg, p, ml, lu, {
            bbFn: bigboxAddItem,
            sourceIsPlayer: true,
            nameFn: (x) => x.name || _baName,
            messagePrefix: "",
          })) {
            _baSwallowed = true;
            _baLx = tx; _baLy = ty;
            break;
          }
          if (consumeBarrier(_baM, ml)) {
            // 直撃ダメージをバリアで防ぐ（爆発は続く）
          } else {
            const _baDmg = clampDmgFixed(_baM, calcProjectileDmg(p, _arItem.atk || 6, _baM.def), true);
            _baM.hp -= _baDmg;
            wakeIfDormant(_baM, ml);
            resolveParalysisHit(_baM, ml);
            markWanderingNpcHostile(_baM, dg, p, ml);
            ml.push(`${_baName}が${_baM.name}に命中！${_baDmg}ダメージ！`);
            triggerMushroomCounterSpore(_baM, dg, p, ml);
            onMonsterDamage?.(_baM, _baDmg, "#ff6622");
            if (_baM.hp <= 0) { killMonster(_baM, dg, p, ml, lu); }
          }
          _baLx = tx; _baLy = ty;
          break;
        }
        const _baBB = dg.bigboxes?.find(b => b.x === tx && b.y === ty);
        if (_baBB) {
          ml.push(`${_baName}が${_baBB.name}に命中！`);
          _baLx = tx; _baLy = ty;
          break;
        }
        _baLx = tx; _baLy = ty;
      }
      if (!_baSwallowed) {
        detonateBombArrow(_baLx, _baLy, _arItem, dg, p, ml, lu, _arItem.atk || 6, nameFn, _baReflector);
      }
    }
    if (usedLastAmmo) {
      ml.push(`${_baName}を使い切った。`);
    }
    return;
  }

  const _arIsPoison = !!_arItem.poison;
  const _arIsPierce = !!_arItem.pierce;
  const _arName = _arItem.name || "矢";
  const _arBaseAtk = _arItem.atk || 3;
  const _arColor = _arIsPoison ? "#60d060" : _arIsPierce ? "#ff8844" : "#d0a050";
  const usedLastAmmo = spendAmmo();
  let _arUnit = null;
  const _arDropItem = () => {
    if (!_arUnit) _arUnit = makeArrowUnitFromStack(_arItem);
    return _arUnit;
  };
  const _arPeelIfNeeded = () => { if (!_arUnit) peelShopArrowUnit(_arItem); };
  const _arDropAt = (px, py, mlx) => {
    const _ft = new Set();
    withPitfallBag(() => placeItemAt(dg, px, py, _arDropItem(), mlx, _ft, 0, p));
  };
  const _arEndDrop = (px, py, mlx) => {
    if (_arIsPierce || _isCursedFc || _isFarcast) {
      mlx.push(`${_arName}を射った。${_arName}は消滅した。`);
      _arPeelIfNeeded();
      return;
    }
    mlx.push(`${_arName}を射った。`);
    _arDropAt(px, py, mlx);
  };
  _resolveBolt(p, dg, p, ml, lu, {
    isPlayerShooter: true,
    farcastMode,
    dx, dy,
    baseRange: 10,
    pierce: _arIsPierce,
    animColor: _arColor,
    boltName: _arName,
    calcMonDmg: (mon) => calcProjectileDmg(p, _arBaseAtk, mon.def),
    calcPlDmg: () => calcProjectileDmg(p, _arBaseAtk, 0),
    onPlHit: (mlx) => {
      /* reflector経由でプレイヤー命中時の毒処理 */
      if (_arIsPoison && !hasRingEffect(p, "antidote_ring")) {
        const _poison = applyPlayerPoison(p);
          mlx.push(statusResultMessage(_poison, _poison.atkLoss > 0 ? `毒を受けた！(${_poison.turns}ターン)攻撃力が下がった！` : `毒を受けた！(${_poison.turns}ターン)`));
      } else if (_arIsPoison) {
        mlx.push("しかし指輪が毒を消した！");
      }
      _arPeelIfNeeded();
    },
    monsterMissMessage: mon => {
      const dodgeMode = getDodgePentacleMode(dg, mon.x, mon.y);
      if (dodgeMode === "dodge") return `みかわしの魔方陣の加護で${mon.name}に矢が当たらなかった！`;
      if (_forceMiss || (dodgeMode !== "sure" && checkMonsterEvasion(mon, {
        sureHit: (p.sureHitTurns || 0) > 0, baseMissRate: 0.10,
      }))) return `${_arName}は${mon.name}に外れた！`;
      return null;
    },
    onMonsterMiss: (mon, x, y, mlx) => {
      if (_arIsPierce || _isFarcast) return false;
      mlx.push(`${_arName}が${mon.name}の足元に落ちた！`);
      _arDropAt(x, y, mlx);
      return true;
    },
    onMonHit: (mon, mlx) => {
      if (absorbProjectileIntoMonster(mon, _arDropItem(), dg, p, mlx, lu, {
        bbFn: bigboxAddItem,
        sourceIsPlayer: true,
        nameFn: (it) => it.name || _arName,
        messagePrefix: "",
      })) {
        return "consumed";
      }
      /* 命中 */
      const _dmg = clampDmgFixed(mon, calcProjectileDmg(p, _arBaseAtk, mon.def), true);
      mon.hp -= _dmg;
      wakeIfDormant(mon, mlx);
      resolveParalysisHit(mon, mlx);
      markWanderingNpcHostile(mon, dg, p, mlx);
      const _poisonStacks = _arIsPoison ? applyPoisonArrowDamageReduction(mon, mlx) : 0;
      mlx.push(`${_arName}が${mon.name}に命中！${_dmg}ダメージ！${_arIsPoison ? (_poisonStacks > 0 ? "攻撃力が下がった！" : "毒矢の追加効果は効かなかった！") : ""}`);
      triggerMushroomCounterSpore(mon, dg, p, mlx);
      onMonsterDamage?.(mon, _dmg, _arColor);
      if (mon.hp <= 0) { killMonster(mon, dg, p, mlx, lu); }
      if (!_arIsPierce) _arPeelIfNeeded();
    },
    onBigbox: _arIsPierce ? null : (bb, lx, ly, mlx) => {
      mlx.push(`${_arName}を射った。`);
      bigboxAddItem(bb, _arDropItem(), dg, mlx);
    },
    onSpring: _arIsPierce ? null : (spr, lx, ly, mlx) => {
      mlx.push(`${_arName}を射った。`);
      soakItemIntoSpring(spr, _arDropItem(), mlx, dg, null, p);
    },
    onWallStop: _arEndDrop,
    onFlyOff: _arEndDrop,
  });
  /* 貫通などで一度も着弾処理されなかった場合の店請求分離 */
  _arPeelIfNeeded();
  if (usedLastAmmo) {
    ml.push(`${_arName}を撃ち尽くした。`);
  }
}

export function useItemActions({
  sr, setGs, setMsgs, setShowInv, setSelIdx, setShowDesc,
  setThrowMode, throwMode, setMarkerMode, markerMode, setMarkerMenuSel,
  setPutMode, putMode, setPutMenuSel, setPutPage,
  setIdentifyMode, setRevealMode, setWishMode,
  lu, endTurn, chgFloor, spawnFlockStalker = () => false, withPitfallBag,
  dnameRef, bigboxAddItem,
  onReturnToHub, dropModeRef, setFloorSelectMode, setTpSelectMode,
  floorPenDropRef, floorWandRef, floorPotRef, floorArrowRef,
  pastIdent = [], discoveredItems = {},
}) {
  const hypnosisAutoRef = useRef(null);
  const doUseMarkerRef = useRef(null);
  const markerWriteRef = useRef(null);
  const doUseItem = useCallback((idx) => {
    if (!sr.current) return;
    const { player: p, dungeon: dg } = sr.current;
    const it = p.inventory[idx];
    if (!it) return;
    if (cannotActWithItems(p)) return;
    if (it._hitokuibako) {
      const ml = installPlayerHpMessageHook([], p);
      const _beforeName = itemDisplayName(it, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames);
      revealHitokuibakoItem(dg, it, p, ml, { beforeName: _beforeName });
      endTurn(sr.current, p, ml);
      setMsgs((prev) => [...prev.slice(-80), ...ml]);
      setShowInv(false);
      setSelIdx(null);
      setShowDesc(null);
      sr.current = { ...sr.current };
      setGs({ ...sr.current });
      return;
    }
    if ((it.type === "food" || it.type === "potion") && (Number(p.hunger) || 0) > Number(p.maxHunger ?? 100)) {
      const verb = it.type === "food" ? "食べられない！" : "飲めない！";
      setMsgs((prev) => [...prev.slice(-80), `満腹度が限界を超えていて、${verb}`]);
      return;
    }

    const ml = installPlayerHpMessageHook([], p);
    // 未識別消耗品の判定（使用前に取得）
    const _ik_reveal = (it.type === 'potion' || it.type === 'scroll') ? getIdentKey(it) : null;
    const _wasUnknown = !!(_ik_reveal && !sr.current.ident.has(_ik_reveal));
    const _scrollBcKnown = !!(it.fullIdent || it.bcKnown);
    const _hypnosisAutoSelect = hypnosisAutoRef.current?.kind === "scroll" && hypnosisAutoRef.current.idx === idx;
    const _revFake = _wasUnknown ? itemDisplayName(it, sr.current.fakeNames, sr.current.ident, sr.current.nicknames) : null;
    const _revReal = _wasUnknown ? it.name : null;
    /* 消費前の表示名を固定する。使用処理の途中で識別状態が変わっても真名を漏らさない。 */
    const _useItemName = _wasUnknown ? _revFake : dnameRef(it);
    if (it.type === "gold") {
      p.inventory.splice(idx, 1);
      const _val = it.value || 0;
      p.gold = (p.gold || 0) + _val;
      ml.push(`${_val}枚の金貨を財布に入れた！（所持金: ${p.gold}G）`);
      endTurn(sr.current, p, ml);
      setMsgs((prev) => [...prev.slice(-80), ...ml]);
      setShowInv(false);
      setSelIdx(null);
      sr.current = { ...sr.current };
      setGs({ ...sr.current });
      return;
    }
    if (it.type === "potion") {
      p.inventory.splice(idx, 1);
      { const _ik = getIdentKey(it); if (_ik) { sr.current.ident.add(_ik); if (_wasUnknown) trackItem(it); } }
      /* 薬は従来どおり満腹度+3。牛乳だけは指定量をそのまま適用する。 */
      const _potionHunger = it.effect === "milk"
        ? (it.cursed ? -15 : it.blessed ? 30 : 15)
        : 3;
      if (_potionHunger > 0) {
        addFoodHunger(p, _potionHunger);
      } else if (_potionHunger < 0) {
        p.hunger = Math.max(0, (Number(p.hunger) || 0) + _potionHunger);
      }
      if (p.hunger > 0) delete p._hungerDmgStarted;
      if (it.effect === "heal" || it.effect === "heal_big") {
        const _isReverseHp = (p.reverseTurns || 0) > 0;
        if (it.cursed) {
          // 呪い：回復量と同じ値のダメージ
          const d = Math.max(1, Math.round(it.value));
          p.deathCause = "呪われた回復薬を飲んで";
          p.hp -= d;
          ml.push(`${_useItemName}を飲んだ。まずい！${d}ダメージ！【呪】`);
        } else {
          // 通常/祝福：HP回復（祝福=2倍 + 全状態異常回復）
          const _healMult = it.blessed ? 2 : 1;
          const h = Math.min(Math.round(it.value * _healMult), p.maxHp - p.hp);
          let _hMsg;
          if (h <= 0) {
            // HPが最大：最大HP上昇（回復薬+1/+2、大回復薬+2/+4）
            const _maxHpGain = (it.effect === "heal_big" ? 2 : 1) * (it.blessed ? 2 : 1);
            if (_isReverseHp) {
              /* 逆転中は最大HPを増やさず、満タン時の回復効果をダメージとして適用 */
              p.hp += _maxHpGain;
              _hMsg = `${_useItemName}を飲んだ。HPが最大なので${_maxHpGain}ダメージを受けた！${it.blessed ? "（祝福）" : ""}`;
            } else {
              p.hp += adjustPlayerBaseMaxHp(p, _maxHpGain);
              _hMsg = `${_useItemName}を飲んだ。HPが最大なので最大HP+${_maxHpGain}！${it.blessed ? "（祝福）" : ""}`;
            }
          } else {
            p.hp += h;
            _hMsg = `${_useItemName}を飲んだ。HP+${h}${it.blessed ? "（祝福）" : ""}`;
          }
          if (it.blessed) {
            const _cured = cureBlessedHealAilments(p, "player");
            if (_cured.length > 0) _hMsg += ` ${_cured.join("・")}も解消！`;
          }
          ml.push(_hMsg);
        }
      } else if (it.effect === "superheal") {
        if (it.cursed) {
          const _shd = Math.max(1, Math.round(it.value));
          p.deathCause = "呪われた超回復薬を飲んで";
          p.hp -= _shd;
          ml.push(`${_useItemName}を飲んだ。まずい！${_shd}ダメージ！【呪】`);
        } else {
          const _shMult = it.blessed ? 2 : 1;
          const _shHeal = Math.round(it.value * _shMult);
          const _shh = Math.min(_shHeal, p.maxHp - p.hp);
          let _shMsg;
          if (_shh > 0) {
            p.hp += _shh;
            _shMsg = `${_useItemName}を飲んだ。HP+${_shh}！${it.blessed ? "（祝福）" : ""}`;
          } else {
            const _shUp = it.blessed ? 6 : 3;
            if ((p.reverseTurns || 0) > 0) {
              p.hp += _shUp;
              _shMsg = `${_useItemName}を飲んだ。HPが最大なので${_shUp}ダメージを受けた！${it.blessed ? "（祝福）" : ""}`;
            } else {
              p.hp += adjustPlayerBaseMaxHp(p, _shUp);
              _shMsg = `${_useItemName}を飲んだ。HPが最大なのでHP最大値+${_shUp}！${it.blessed ? "（祝福）" : ""}`;
            }
          }
          if (it.blessed) {
            const _cured = cureBlessedHealAilments(p, "player");
            if (_cured.length > 0) _shMsg += ` ${_cured.join("・")}も解消！`;
          }
          ml.push(_shMsg);
        }
      } else if (it.effect === "poison") {
        if (it.cursed) {
          // 呪い：反転→解毒薬
          if (clearPlayerPoison(p)) {
            ml.push(`${_useItemName}を飲んだ。毒が体から消えた！攻撃力も回復！【呪→解毒】`);
          } else {
            ml.push(`${_useItemName}を飲んだ。変な味がするが…毒はかかっていなかった。【呪→解毒】`);
          }
        } else if (hasRingEffect(p, "antidote_ring")) {
          ml.push(`${_useItemName}を飲んだ。毒を受けたが指輪が毒を消した！`);
        } else {
          // 通常：毒状態を付与。付与時に攻撃力低下、効果中は毎ターンダメージ
          const _poison = applyPlayerPoison(p, { blessed: it.blessed });
          if (it.blessed) {
            ml.push(statusResultMessage(_poison, `${_useItemName}を飲んだ。強烈な毒を浴びた！毒状態(${_poison.turns}ターン)になり攻撃力が${_poison.atkLoss}下がった！【祝=強毒】`));
          } else {
            ml.push(statusResultMessage(_poison, `${_useItemName}を飲んだ。${_poison.atkLoss > 0 ? `毒状態になった！(${_poison.turns}ターン)攻撃力が下がった！` : `毒状態が続いている！(あと${_poison.remaining}ターン)`}`));
          }
        }
      } else if (it.effect === "luck") {
        applyPotionEffect("luck", it.value || LUCK_POTION_TURNS.normal, "player", p, dg, p, ml, lu, !!it.blessed, !!it.cursed);
      } else if (it.effect === "panacea") {
        applyPotionEffect("panacea", it.value || 0, "player", p, dg, p, ml, lu, !!it.blessed, !!it.cursed);
      } else if (it.effect === "milk") {
        if (it.cursed) {
          if (hasRingEffect(p, "antidote_ring")) {
            ml.push(`${_useItemName}を飲んだ。お腹を壊したが、毒消しの指輪が毒を防いだ！満腹度-15【呪】`);
          } else {
            const _milkPoison = applyPlayerPoison(p);
            ml.push(statusResultMessage(_milkPoison, `${_useItemName}を飲んだ。お腹を壊して毒になった！満腹度-15（毒${_milkPoison.turns}ターン）【呪】`));
          }
        } else {
          ml.push(`${_useItemName}を飲んだ。満腹度+${it.blessed ? 30 : 15}${it.blessed ? "【祝福】" : ""}`);
        }
      } else if (it.effect === "doping") {
        applyPotionEffect("doping", it.value || 50, "player", p, dg, p, ml, lu, !!it.blessed, !!it.cursed);
      } else if (it.effect === "water") {
        /* 水を飲んだ時だけ祝呪を所持品へ移す。投擲時の水の効果は従来処理を維持する。 */
        const _waterItems = p.inventory.filter(i => i.type !== "gold" && i.type !== "gold_nugget" && i.type !== "arrow");
        if (it.blessed) {
          const _blessable = _waterItems.filter(i => i.type === "pot" || !i.blessed);
          if (_blessable.length > 0) {
            const _bi = _blessable[Math.floor(Math.random() * _blessable.length)];
            if (_bi._hitokuibako && _bi.type === "pot" && revealHitokuibakoOnItemChange(dg, _bi, p, ml, { nameFn: dnameRef })) {
              /* 壺の容量変更の代わりに出現 */
            } else if (_bi.type === "pot") {
              _bi.capacity = (_bi.capacity || 0) + 1;
              ml.push(`${dnameRef(_bi)}が光り輝いた！容量が1増えた！(${_bi.capacity})【祝】`);
            } else {
              setPlayerItemProperties(p, _bi, { blessed: true, cursed: false, bcKnown: true });
              ml.push(`${dnameRef(_bi)}が光り輝いた！祝福された！`);
            }
          } else {
            ml.push(`${_useItemName}を飲んだ。所持品に祝福できるものがなかった。`);
          }
        } else if (it.cursed) {
          const _cursable = _waterItems.filter(i => i.type === "pot" || !i.cursed);
          if (_cursable.length > 0) {
            const _ci = _cursable[Math.floor(Math.random() * _cursable.length)];
            if (_ci.type === "pot") {
              const result = reducePotCapacity(_ci, 1, dg, p, ml, dnameRef);
              if (!result.broken && !result.hitokuibako) ml.push(`${dnameRef(_ci)}が黒く染まった！容量が1減った！(${_ci.capacity})【呪】`);
            } else {
              setPlayerItemProperties(p, _ci, { cursed: true, blessed: false, bcKnown: true });
              ml.push(`${dnameRef(_ci)}が黒く染まった！呪われてしまった！`);
            }
          } else {
            ml.push(`${_useItemName}を飲んだ。呪える所持品がなかった。`);
          }
        } else {
          ml.push(`${_useItemName}を飲んだ。喉が潤った。`);
        }
      } else if (it.effect === "fire") {
        if (!it.cursed && isFireExplosionNullified(dg, p)) {
          ml.push(`${_useItemName}を飲んだ。`);
          announceFireExplosionNullified(dg, p, ml, "炎");
        } else if (it.cursed) {
          // 呪い：45〜55回復
          const h = Math.min(rng(45, 55), p.maxHp - p.hp);
          p.hp += h;
          ml.push(`${_useItemName}を飲んだ。体が温まりHP+${h}回復した！【呪→回復】`);
        } else {
          // 通常/祝福：45〜55の炎ダメージ（祝福=2倍）
          const rd = Math.max(1, Math.round(rng(45, 55) * (it.blessed ? 2 : 1)));
          const d = reduceFireDamage(rd, p);
          p.deathCause = "炎の薬を飲んで";
          p.hp -= d;
          ml.push(
            `${_useItemName}を飲んだ。体が燃えるように熱い！${d}ダメージ！${fireResistDamageLabel(p)}${it.blessed ? "【祝=強炎】" : ""}`,
          );
        }
      } else if (it.effect === "sleep") {
        if (it.cursed) {
          // 呪い：反転→フロア中全ての敵の位置が常に見通せる
          dg.monsterSenseActive = true;
          ml.push(`${_useItemName}を飲んだ。幻覚が見える...フロアの敵が全て見え続ける！【呪→透視】`);
        } else {
          // 通常/祝福：プレイヤーを眠らせる（祝福=2倍ターン）
          const t = statusTurns("sleep", { kind: "player", blessed: !!it.blessed });
          if (
            hasAbility(p.armor, "sleep_proof")
          ) {
            ml.push(`${_useItemName}を飲んだ。なんとも無い。(耐眠)`);
          } else if ((p.statusImmune || 0) > 0) {
            ml.push(`${_useItemName}を飲んだ。状態防止中のため効かなかった！`);
          } else {
            p.sleepTurns = (p.sleepTurns || 0) + t;
            ml.push(
              `${_useItemName}を飲んだ。眠くなってきた...(${t}ターン)${it.blessed ? "【祝=強眠】" : ""}`,
            );
          }
        }
      } else if (it.effect === "sake") {
        applyPotionEffect("sake", 0, "player", p, dg, p, ml, lu, !!it.blessed, !!it.cursed);
      } else if (it.effect === "power") {
        if (it.cursed) {
          // 呪い：反転→攻撃力減少（通常の増加量と同じ）
          const _pv = Math.max(1, Math.round(it.value));
          p.atk = Math.max(1, p.atk - _pv);
          ml.push(`${_useItemName}を飲んだ。力が抜けた...攻撃力-${_pv}【呪】`);
        } else {
          // 通常/祝福：攻撃力増加（祝福=2x）
          const _pv = Math.max(1, Math.round(it.value * blessAmountMul(it.blessed)));
          p.atk += _pv;
          ml.push(`${_useItemName}を飲んだ。力が湧いてきた！攻撃力+${_pv}${it.blessed ? "（祝福）" : ""}`);
        }
      } else if (it.effect === "slow") {
        if (it.cursed) {
          // 呪い：反転→2倍速
          const _ht = statusTurns("haste", { kind: "player" });
          grantPlayerHaste(p, _ht);
          ml.push(`${_useItemName}を飲んだ。体が軽くなった！(${hasteDurationLabel(p, _ht)})【呪→加速】`);
        } else {
          // 通常/祝福：鈍足（祝福=2倍ターン）
          const _st = statusTurns("slow", { kind: "player", blessed: !!it.blessed });
          if ((p.statusImmune || 0) > 0) {
            ml.push(`${_useItemName}を飲んだ。状態防止中のため効かなかった！`);
          } else if (hasAbility(p.armor, "slow_proof")) {
            ml.push(`${_useItemName}を飲んだ。しかし防具が鈍足を防いだ！(耐鈍足)`);
          } else {
            p.slowTurns = (p.slowTurns || 0) + _st;
            ml.push(`${_useItemName}を飲んだ。体が重くなった...(鈍足${_st}ターン)${it.blessed ? "【祝=強鈍】" : ""}`);
          }
        }
      } else if (it.effect === "confuse") {
        if (it.cursed) {
          // 呪い：混乱解消 + 必中
          p.confusedTurns = 0;
          const _sh = statusTurns("sureHit", { kind: "player" });
          p.sureHitTurns = (p.sureHitTurns || 0) + _sh;
          ml.push(`${_useItemName}を飲んだ。頭が冴えた！混乱が消え、必中状態になった！(${_sh}ターン)【呪→必中】`);
        } else if ((p.statusImmune || 0) > 0) {
          ml.push(`${_useItemName}を飲んだ。状態防止中のため効かなかった！`);
        } else if (hasAbility(p.armor, "confuse_proof")) {
          ml.push(`${_useItemName}を飲んだ。しかし防具が混乱を防いだ！(耐混乱)`);
        } else {
          // 通常/祝福：混乱（祝福=2倍ターン）
          const _cturns = statusTurns("confuse", { kind: "player", blessed: !!it.blessed });
          if (applyPlayerConfusion(p, _cturns, ml)) ml.push(`${_useItemName}を飲んだ。頭がくらくらする！(混乱${p.confusedTurns}ターン)${it.blessed ? "【祝=強混乱】" : ""}`);
        }
      } else if (it.effect === "paralyze") {
        if (it.cursed) {
          // 呪い→状態異常防止
          const _si = statusTurns("statusImmune", { kind: "player" });
          p.statusImmune = (p.statusImmune || 0) + _si;
          ml.push(`${_useItemName}を飲んだ。状態異常を防ぐ力が宿った！(${_si}ターン)【呪→状態防止】`);
        } else {
          // 通常/祝福：金縛り（祝福=2倍ターン）
          if ((p.statusImmune || 0) > 0) {
            ml.push(`${_useItemName}を飲んだ。状態防止中のため効かなかった！`);
          } else if (hasAbility(p.armor, "paralyze_proof")) {
            ml.push(`${_useItemName}を飲んだ。しかし防具が金縛りを防いだ！(耐金縛り)`);
          } else {
            const _pt = statusTurns("paralyze", { kind: "player", blessed: !!it.blessed });
            applyPlayerParalyze(p, _pt, { blessed: !!it.blessed });
            ml.push(`${_useItemName}を飲んだ。体が動かない！(${_pt}ターン金縛り)${it.blessed ? "【祝=強金縛り】" : ""}`);
          }
        }
      } else if (it.effect === "mana") {
        if (it.cursed) {
          const _st = applyPlayerSeal(p, ml, { proofMsg: `${_useItemName}を飲んだ。しかし防具が封印を防いだ！(耐封印)` });
          if (_st) ml.push(`${_useItemName}を飲んだ。魔力が封じられた！魔法封印${_st}ターン【呪】`);
        } else if (isMpRecoveryBlocked(p)) {
          ml.push(`${_useItemName}を飲んだ。MP回復禁止中のため回復できない！(残り${mpRecoveryBlockTurns(p)}ターン)`);
        } else {
          // 通常/祝福：MP回復（祝福=2x）。MP最大時は最大MP増加
          const _madd = Math.min(Math.round(it.value * blessAmountMul(it.blessed)), (p.maxMp || 20) - (p.mp || 0));
          if (_madd <= 0) {
            const _maxMpGain = it.blessed ? 2 : 1;
            p.maxMp = (p.maxMp || 20) + _maxMpGain;
            p.mp = (p.mp || 0) + _maxMpGain;
            ml.push(`${_useItemName}を飲んだ。MPが最大なので最大MP+${_maxMpGain}！${it.blessed ? "（祝福）" : ""}`);
          } else {
            p.mp = (p.mp || 0) + _madd;
            ml.push(`${_useItemName}を飲んだ。MP+${_madd}${it.blessed ? "（祝福）" : ""}`);
          }
        }
      } else if (it.effect === "seal") {
        if (it.cursed) {
          ml.push(`${_useItemName}を飲んだ。${curePlayerSealWithCursedPotion(p)}【呪→解封】`);
        } else {
          const _st = applyPlayerSeal(p, ml, {
            blessed: !!it.blessed,
            proofMsg: `${_useItemName}を飲んだ。しかし防具が封印を防いだ！(耐封印)`,
          });
          if (_st) {
            let _seMsg = `${_useItemName}を飲んだ。魔法が封印された！(${_st}ターン)${it.blessed ? "（祝福）" : ""}`;
            if (it.blessed) {
              const _at = applyAttackSeal(p, { kind: "player" });
              _seMsg += ` さらに攻撃封印${_at}ターン！`;
            }
            ml.push(_seMsg);
          }
        }
      } else if (it.effect === "darkness") {
        if (it.cursed) {
          const _ms = statusTurns("monsterSense", { kind: "player" });
          p.monsterSenseTurns = (p.monsterSenseTurns || 0) + _ms;
          ml.push(`${_useItemName}を飲んだ。フロアのモンスターが感知できる！(${_ms}ターン)【呪→感知】`);
        } else if (hasAbility(p.armor, "darkness_proof")) {
          ml.push(`${_useItemName}を飲んだ。しかし防具が暗闇を防いだ！(耐暗闇)`);
        } else if ((p.statusImmune || 0) > 0) {
          ml.push(`${_useItemName}を飲んだ。状態防止中のため効かなかった！`);
        } else {
          const _dt = statusTurns("darkness", { kind: "player", blessed: !!it.blessed });
          p.darknessTurns = (p.darknessTurns || 0) + _dt;
          ml.push(`${_useItemName}を飲んだ。暗闇に包まれた！視界が1マスになる！(${p.darknessTurns}ターン)${it.blessed ? "【祝=強暗闇】" : ""}`);
        }
      } else if (it.effect === "bewitch") {
        if (it.cursed) {
          revealAllFloorTraps(dg);
          ml.push(`${_useItemName}を飲んだ。フロアの罠が全て見えた！【呪→罠看破】`);
        } else if (hasAbility(p.armor, "bewitch_proof")) {
          ml.push(`${_useItemName}を飲んだ。しかし防具が幻惑を防いだ！(耐惑わし)`);
        } else if ((p.statusImmune || 0) > 0) {
          ml.push(`${_useItemName}を飲んだ。状態防止中のため効かなかった！`);
        } else {
          const _bt = statusTurns("bewitch", { kind: "player", blessed: !!it.blessed });
          p.bewitchedTurns = (p.bewitchedTurns || 0) + _bt;
          ml.push(`${_useItemName}を飲んだ。幻惑された！周囲の見た目がおかしくなった！(${p.bewitchedTurns}ターン)${it.blessed ? "【祝=強幻惑】" : ""}`);
        }
      } else if (it.effect === "levelup") {
        if (it.cursed) {
          // 呪い：1階上へワープ（1階なら効果なし）
          if (p.depth <= 1) {
            if (onReturnToHub) {
              applyFallImpactDamage(p, ml, "呪われたレベルアップで天井を突き破った衝撃で", "天井を突き破る衝撃！");
              if (p.hp > 0) {
                ml.push(`${_useItemName}を飲んだ。天井を突き破って地上へ飛ばされた！【呪】`);
                setMsgs((prev) => [...prev.slice(-80), ...ml]);
                sr.current = { ...sr.current };
                const _hasGoalP = p.inventory.some(i => i.type === "goal");
                onReturnToHub({ earnedGold: p.gold, depth: p.depth, discoveries: getDiscoveries(), survived: true, returnItems: [...p.inventory], cleared: _hasGoalP });
                return;
              }
              ml.push(`${_useItemName}を飲んだ。天井を突き破った衝撃で倒れた！【呪】`);
            } else {
              ml.push(`${_useItemName}を飲んだ。ここは1階だ。何も起こらなかった。【呪】`);
            }
          } else {
            applyFallImpactDamage(p, ml, "呪われたレベルアップで天井を突き破った衝撃で", "天井を突き破る衝撃！");
            if (p.hp > 0) {
              ml.push(`${_useItemName}を飲んだ。天井を突き破って上の階へ飛ばされた！【呪】`);
              const _luNd = chgFloor(p, -1, true);
              if (_luNd) { sr.current.dungeon = _luNd; spawnFlockStalker(sr.current, p, _luNd, ml, -1); }
            } else {
              ml.push(`${_useItemName}を飲んだ。天井を突き破った衝撃で倒れた！【呪】`);
            }
          }
        } else {
          const _luTimes = it.blessed ? 2 : 1;
          for (let _lui = 0; _lui < _luTimes; _lui++) {
            p.exp = p.nextExp;
            lu(p, ml);
          }
          ml.push(`${_useItemName}を飲んだ。${it.blessed ? "【祝=2レベルアップ】" : ""}`);
        }
      }
      if (floorPotRef?.current === true) {
        /* 足元の薬を使用：空き瓶はGame.jsx側で床に置く */
        const bottle = { ...EMPTY_BOTTLE, id: uid() };
        maybeDisguiseGeneratedItem(bottle, dg, p);
        floorPotRef.current = bottle;
        ml.push("足元に空き瓶が残った。");
      } else if (p.inventory.length < (p.maxInventory || 30)) {
        const bottle = { ...EMPTY_BOTTLE, id: uid() };
        maybeDisguiseGeneratedItem(bottle, dg, p);
        trackItem(bottle);
        p.inventory.push(bottle);
        ml.push("空き瓶が残った。");
      }
    } else if (it.type === "food") {
      const _foodBm = getBlessMultiplier(it);
      /* ヤバイ食料：通常の満腹度1/4、大ダメージ、毒、混乱 */
      if (it.iceCream && !it.yabai && !it.rotten && !it.burnt) {
        p.inventory.splice(idx, 1);
        applyIceCreamEffect(p, "player", ml, { name: _useItemName });
      } else if (it.yabai) {
        const _yabaiHunger = Math.max(1, Math.round(it.value * _foodBm * 0.25));
        p.inventory.splice(idx, 1);
        const _yabaiAdded = addFoodHunger(p, _yabaiHunger);
        const _yabaiDmg = rng(15, 25);
        p.deathCause = "ヤバイ食料を食べて";
        p.hp -= _yabaiDmg;
        ml.push(`${_useItemName}を食べた。(満腹度+${_yabaiAdded})`);
        ml.push(`ヤバすぎる！${_yabaiDmg}ダメージ！`);
        if (hasRingEffect(p, "antidote_ring")) {
          ml.push("毒消しの指輪が毒を防いだ！");
        } else {
          const _poison = applyYabaiPoison(p, "player");
          ml.push(statusResultMessage(_poison, `食中毒になった！毒状態(${_poison.turns}ターン)になった！${_poison.atkLoss > 0 ? `攻撃力が${_poison.atkLoss}下がった！` : ""}`));
        }
        if (!isStatusImmune(p, ml)) {
          if ((p.yogurtImmuneTurns || 0) > 0) {
            ml.push("乳酸菌が混乱を防いだ！");
          } else if (hasAbility(p.armor, "confuse_proof")) {
            ml.push("防具が混乱を防いだ！");
          } else {
            const _yConfuseT = statusTurns("confuse", { kind: "player" });
            if (applyPlayerConfusion(p, _yConfuseT, ml)) ml.push(`混乱した！(${_yConfuseT}ターン)`);
          }
          if (hasAbility(p.armor, "bewitch_proof")) {
            ml.push("防具が幻惑を防いだ！");
          } else {
            const _yBewitchT = statusTurns("bewitch", { kind: "player" });
            p.bewitchedTurns = (p.bewitchedTurns || 0) + _yBewitchT;
            ml.push(`幻惑された！(${_yBewitchT}ターン)`);
          }
          if (hasAbility(p.armor, "slow_proof")) {
            ml.push("防具が鈍足を防いだ！");
          } else {
            const _ySlowT = statusTurns("slow", { kind: "player" });
            p.slowTurns = (p.slowTurns || 0) + _ySlowT;
            ml.push(`体が重くなった…(鈍足${_ySlowT}ターン)`);
          }
        }
      /* 腐った食料：通常の満腹度1/2、毒＋ダメージ。接頭語効果は1割だけ残る。 */
      } else if (it.rotten) {
        const _rotVal = foodHungerAmount(it, _foodBm);
        p.inventory.splice(idx, 1);
        const _rotAdded = addFoodHunger(p, _rotVal);
        const _rotDmg = rng(5, 10);
        p.deathCause = "腐った食料を食べて";
        p.hp -= _rotDmg;
        ml.push(`${_useItemName}を食べた。(満腹度+${_rotAdded})`);
        ml.push(`腐っていた！${_rotDmg}ダメージを受けた！`);
        if (hasRingEffect(p, "antidote_ring")) {
          ml.push("毒消しの指輪が毒を防いだ！");
        } else {
          const _poison = applyPlayerPoison(p);
          ml.push(statusResultMessage(_poison, `食中毒になった！毒状態(${_poison.turns}ターン)になった！${_poison.atkLoss > 0 ? "攻撃力が下がった！" : ""}`));
        }
        applyInnateFoodEffectOnHit(it, "player", p, dg, p, ml, lu, foodEffectTier(it), foodEffectMultiplier(it));
      } else {
      const _foodVal = foodHungerAmount(it, _foodBm);
      p.inventory.splice(idx, 1);
      const _foodAdded = addFoodHunger(p, _foodVal);
      ml.push(
        `${_useItemName}を食べた。(満腹度+${_foodAdded})${it.blessed ? "（祝福：よく味わえた）" : it.cursed ? "（呪い：まずかった）" : ""}`,
      );
      const fe = it.effect;
      /* 大きさによる効果 tier: 極小/一口=0, 小/小盛=1, 普通=2, 大/大盛=3, 特大/特盛=4, 超特大/爆盛=5 */
      const _fTier = foodEffectTier(it);
      /* heal_food: 極小≈15, 爆盛≈80 */
      const _healRange = [[12,18],[24,32],[37,45],[50,60],[63,73],[76,86]][_fTier];
      if (foodEffectMultiplier(it) < 1) {
        applyInnateFoodEffectOnHit(it, "player", p, dg, p, ml, lu, _fTier, foodEffectMultiplier(it));
      } else {
      if (fe === "heal_food") {
        const h = rng(_healRange[0], _healRange[1]);
        const ah = Math.min(h, p.maxHp - p.hp);
        p.hp += ah;
        ml.push(ah > 0 ? `体が温まりHPが${ah}回復した。` : "体が温まったが、HPは既に満タンだ。");
      } else if (fe === "power_food") {
        const _atkUp = _fTier >= 5 ? 2 : 1;
        p.atk += _atkUp; ml.push(`力が湧いてきた！攻撃力+${_atkUp}`);
      } else if (fe === "speed_food") {
        if (p.sleepTurns > 0) { p.sleepTurns = 0; ml.push("目が覚めた！"); }
        const _spTurns = 5 + _fTier * 4;
        grantPlayerHaste(p, _spTurns);
        ml.push(`体が軽くなった！${hasteStageLabel(p)}で${_spTurns}ターン行動できる！`);
      } else if (fe === "def_food") {
        const _defUp = _fTier >= 5 ? 2 : 1;
        p.def += _defUp; ml.push(`体が頑丈になった！防御力+${_defUp}`);
      } else if (fe === "vitality_food") {
        const _hpUp = _fTier + 1;
        p.hp += adjustPlayerBaseMaxHp(p, _hpUp); ml.push(`生命力が増した！最大HP+${_hpUp}`);
      } else if (fe === "exp_food") {
        /* 次のレベルまでに必要な経験値の何割か: 極小10%〜爆盛60% */
        const _expPct = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6][_fTier];
        const ex = Math.max(1, Math.floor(p.nextExp * _expPct));
        p.exp += ex;
        ml.push(`知恵が付いた。経験値+${ex}`);
        lu(p, ml);
      } else if (fe === "luck_food") {
        applyLuckFoodGold(p, _fTier, ml);
      } else if (fe === "reveal_food") {
        for (let y2 = 0; y2 < MH; y2++)
          for (let x2 = 0; x2 < MW; x2++) dg.explored[y2][x2] = true;
        revealAllFloorTraps(dg);
        ml.push("目が冴えてフロア全体が見えた！");
      } else if (fe === "antidote_food") {
        const _acured = [];
        if (p.sleepTurns > 0) { p.sleepTurns = 0; _acured.push("睡眠"); }
        if (p.paralyzeTurns > 0) { p.paralyzeTurns = 0; p.paralyzed = false; p.paralyzeHits = 0; p._paralyzeHp = null; _acured.push("金縛り"); }
        if (p.poisoned) {
          clearPlayerPoison(p);
          _acured.push("毒");
        } else if ((p.poisonAtkLoss || 0) > 0) {
          clearPlayerPoison(p);
          _acured.push("毒による攻撃力低下");
        }
        if (_acured.length > 0) ml.push(`状態異常が消えた！(${_acured.join("・")})`);
        const _antRange = [[3,6],[5,9],[7,12],[10,16],[13,20],[16,25]][_fTier];
        const h2 = rng(_antRange[0], _antRange[1]);
        p.hp = Math.min(p.maxHp, p.hp + h2);
        ml.push(`体の調子が良くなった。HP+${h2}`);
      } else if (fe === "satiate_food") {
        ml.push("とても腹持ちが良い！");
      } else if (fe === "mp_food") {
        if (isMpRecoveryBlocked(p)) {
          ml.push(`魔力が湧いてきたが、MP回復禁止中のため効果がない！(残り${mpRecoveryBlockTurns(p)}ターン)`);
        } else {
          const _mpRange = [[2,6],[5,9],[8,13],[11,16],[15,20],[21,28]][_fTier];
          const _mpGain = rng(_mpRange[0], _mpRange[1]);
          const _mpAdded = Math.min(_mpGain, (p.maxMp || 0) - (p.mp || 0));
          p.mp = Math.min(p.maxMp || 0, (p.mp || 0) + _mpGain);
          ml.push(_mpAdded > 0 ? `魔力が湧いてきた！MP+${_mpAdded}` : "魔力が湧いてきたが、MPは既に満タンだ。");
        }
      }
      }
      if (!it.rotten && !it.burnt && it.potionEffects && it.potionEffects.length > 0) {
        for (const pe of it.potionEffects) {
          if (pe === "heal") {
            const ph = rng(10, 25);
            const pah = Math.min(ph, p.maxHp - p.hp);
            p.hp += pah;
            if (pah > 0) ml.push(`回復効果でHP+${pah}`);
          } else if (pe === "poison") {
            if (hasRingEffect(p, "antidote_ring")) {
              ml.push("毒が混じっていたが指輪が毒を消した！");
            } else {
              const _poison = applyPlayerPoison(p);
              ml.push(statusResultMessage(_poison, `毒が混じっていた！毒状態(${_poison.turns}ターン)になった！${_poison.atkLoss > 0 ? "攻撃力が下がった！" : ""}`));
            }
          } else if (pe === "sleep") {
            const st = rng(3, 6);
            if ((p.statusImmune || 0) > 0) ml.push("睡眠効果！状態防止中のため効かなかった！");
            else if (hasAbility(p.armor, "sleep_proof")) ml.push("睡眠効果！しかし防具が防いだ！(耐眠)");
            else { const st2 = statusTurns("sleep", { kind: "player" }); p.sleepTurns = (p.sleepTurns || 0) + st2; ml.push(`睡眠効果で${st2}ターン眠ってしまった...`); }
          } else if (pe === "power") {
            p.atk += 2;
            ml.push("強化効果で攻撃力+2！");
          } else if (pe === "mana") {
            if (isMpRecoveryBlocked(p)) {
              ml.push(`MP回復禁止中のため魔力効果は発揮されなかった！(残り${mpRecoveryBlockTurns(p)}ターン)`);
            } else {
              const _mpRec = Math.min(10, (p.maxMp || 0) - (p.mp || 0));
              p.mp = (p.mp || 0) + _mpRec;
              if (_mpRec > 0) ml.push(`魔力効果でMP+${_mpRec}`);
            }
          } else if (pe === "confuse") {
            if ((p.statusImmune || 0) > 0) { ml.push("混乱成分！状態防止中のため効かなかった！"); }
            else if (hasAbility(p.armor, "confuse_proof")) { ml.push("混乱成分！しかし防具が防いだ！(耐混乱)"); }
            else { const _ct = statusTurns("confuse", { kind: "player" }); if (applyPlayerConfusion(p, _ct, ml)) ml.push(`混乱成分が！頭がくらくらする...(${_ct}ターン)`); }
          } else if (pe === "sake" || pe === "sake_blessed") {
            if ((p.statusImmune || 0) > 0) {
              ml.push("酒の効果を受けたが、状態防止中のため酔わなかった！");
            } else {
              const _sake = applySakeEffect(p, { blessed: pe === "sake_blessed" });
              if (_sake.status === "coma") {
                ml.push(`酩酊中にさらに酒を飲んで昏睡した！(${_sake.turns}ターン)酩酊は続いている。`);
              } else ml.push(_sake.status === "drunken"
                ? `酒乱の効果で酩酊状態になった！(${_sake.turns}ターン)`
                : `酒乱の効果で酔い状態になった！(${_sake.turns}ターン)`);
            }
          } else if (pe === "slow") {
            if ((p.statusImmune || 0) > 0) ml.push("鈍足成分！状態防止中のため効かなかった！");
            else if (hasAbility(p.armor, "slow_proof")) ml.push("鈍足成分！しかし防具が防いだ！(耐鈍足)");
            else { const _st = statusTurns("slow", { kind: "player" }); p.slowTurns = (p.slowTurns || 0) + _st; ml.push(`鈍足成分が！体が重くなった...(鈍足${_st}ターン)`); }
          } else if (pe === "darkness") {
            if (isStatusImmune(p, ml)) { /* 食料からの薬効も状態防止で遮断する。 */ }
            else if (hasAbility(p.armor, "darkness_proof")) { ml.push("暗闇成分！しかし防具が防いだ！(耐暗闇)"); }
            else { const _dt = statusTurns("darkness", { kind: "player" }); p.darknessTurns = (p.darknessTurns || 0) + _dt; ml.push(`暗闇成分が！視界が1マスになった...(${_dt}ターン)`); }
          } else if (pe === "bewitch") {
            if (isStatusImmune(p, ml)) { /* 既存の幻惑は解除・延長しない。 */ }
            else if (hasAbility(p.armor, "bewitch_proof")) { ml.push("幻惑成分！しかし防具が防いだ！(耐惑わし)"); }
            else { const _bt = statusTurns("bewitch", { kind: "player" }); p.bewitchedTurns = (p.bewitchedTurns || 0) + _bt; ml.push(`幻惑成分が！周囲の見た目がおかしくなった！(${_bt}ターン)`); }
          } else if (pe === "paralyze") {
            if ((p.statusImmune || 0) > 0) ml.push("金縛り成分！状態防止中のため効かなかった！");
            else if (hasAbility(p.armor, "paralyze_proof")) ml.push("金縛り成分！しかし防具が防いだ！(耐金縛り)");
            else { const _pt = statusTurns("paralyze", { kind: "player" }); applyPlayerParalyze(p, _pt, { mode: "add" }); ml.push(`金縛り成分が！体が動かない！(${_pt}ターン)`); }
          // 呪い系効果
          } else if (pe === "c_heal") {
            if (hasRingEffect(p, "antidote_ring")) {
              ml.push("呪いの回復成分があったが指輪が毒を消した！");
            } else {
              const _poison = applyPlayerPoison(p);
              ml.push(statusResultMessage(_poison, `呪いの回復成分が！毒状態(${_poison.turns}ターン)になった！${_poison.atkLoss > 0 ? "攻撃力が下がった！" : ""}`));
            }
          } else if (pe === "c_poison") {
            if (clearPlayerPoison(p)) {
              ml.push("解毒成分が！毒が消えた！攻撃力も回復！");
            } else ml.push("解毒成分が入っていたが毒ではなかった。");
          } else if (pe === "c_sleep") {
            const _csTurns = statusTurns("monsterSense", { kind: "player" });
            p.monsterSenseTurns = (p.monsterSenseTurns || 0) + _csTurns;
            ml.push(`覚醒成分が！フロアの敵が見えるようになった！(${_csTurns}ターン)`);
          } else if (pe === "c_power") {
            p.atk = Math.max(1, p.atk - 2);
            ml.push("弱化成分が！攻撃力-2...");
          } else if (pe === "c_mana") {
            const _st = applyPlayerSeal(p, ml, { proofMsg: "封印成分！しかし防具が防いだ！(耐封印)" });
            if (_st) ml.push(`封印成分が！魔法が封印された！(${_st}ターン)`);
          } else if (pe === "c_confuse") {
            p.sureHitTurns = (p.sureHitTurns || 0) + statusTurns("sureHit", { kind: "player" });
            ml.push("必中成分が！必中状態になった！(100ターン)");
          } else if (pe === "c_slow") {
            grantPlayerHaste(p, statusTurns("haste", { kind: "player" }));
            ml.push(`加速成分が！体が軽くなった！(${hasteDurationLabel(p, statusTurns("haste", { kind: "player" }))})`);
          } else if (pe === "c_darkness") {
            p.monsterSenseTurns = (p.monsterSenseTurns || 0) + statusTurns("monsterSense", { kind: "player" });
            ml.push("感知成分が！フロアのモンスターが見えるようになった！(100ターン)");
          } else if (pe === "c_bewitch") {
            revealAllFloorTraps(dg);
            ml.push("看破成分が！フロアの罠が全て見えた！");
          } else if (pe === "c_paralyze") {
            p.statusImmune = (p.statusImmune || 0) + statusTurns("statusImmune", { kind: "player" });
            ml.push("予防成分が！状態異常防止100ターン！");
          } else if (pe === "levelup") {
            const _luEx = rng(5, 10 + p.level * 3);
            p.exp += _luEx;
            ml.push(`知恵が付いた。経験値+${_luEx}`);
            lu(p, ml);
          } else if (pe === "c_levelup") {
            p.atk = Math.max(1, p.atk - 2);
            ml.push("退化成分が！攻撃力-2...");
          } else if (pe === "seal") {
            const _st = applyPlayerSeal(p, ml, { proofMsg: "封魔成分！しかし防具が防いだ！(耐封印)" });
            if (_st) ml.push(`封魔成分が！魔法が封印された！(${_st}ターン)`);
          } else if (pe === "c_seal") {
            if ((p.sealedTurns || 0) > 0) {
              p.sealedTurns = 0;
              ml.push("解封成分が！魔法封印が解けた！");
            } else {
              ml.push("解封成分が入っていたが、封印はかかっていなかった。");
            }
          } else if (pe === "luck") {
            /* 幸運の薬をかけた食料は、既存の幸運の食べ物と同じゴールド効果。 */
            applyLuckFoodGold(p, _fTier, ml);
          } else if (pe === "c_luck") {
            applyPotionEffect("luck", LUCK_POTION_TURNS.cursed, "player", p, dg, p, ml, lu, false, true);
          } else if (pe === "panacea") {
            applyPotionEffect("panacea", 0, "player", p, dg, p, ml, lu, false, false);
          } else if (pe === "c_panacea") {
            applyPotionEffect("panacea", 0, "player", p, dg, p, ml, lu, false, true);
          } else if (pe === "milk") {
            ml.push("ミルク風味で食べやすくなった！");
          } else if (pe === "c_milk") {
            if (hasRingEffect(p, "antidote_ring")) {
              ml.push("猛毒の効果があったが、毒消しの指輪が毒を防いだ！");
            } else {
              const _milkFoodPoison = applyPlayerPoison(p);
              ml.push(statusResultMessage(_milkFoodPoison, `猛毒の効果で毒になった！(${_milkFoodPoison.turns}ターン)`));
            }
          } else if (pe === "doping") {
            applyPotionEffect("doping", 50, "player", p, dg, p, ml, lu, false, false);
          } else if (pe === "c_doping") {
            applyPotionEffect("doping", 50, "player", p, dg, p, ml, lu, false, true);
          }
        }
      }
      } // end else (non-rotten food)
      if (!it.yabai && foodEffectMultiplier(it) < 1) {
        applyFoodEffectsOnHit(it, "player", p, dg, p, ml, lu, null, { skipHunger: true, skipInnate: true });
        if (it.iceCream) {
          applyIceCreamEffect(p, "player", ml, {
            name: _useItemName,
            hungerAlreadyApplied: true,
            effectMultiplier: foodEffectMultiplier(it),
          });
        }
      }
      /* 壺の味付け特殊効果 */
      const _damagedFoodMultiplier = foodEffectMultiplier(it);
      const _potFlavorTurns = Math.max(1, Math.floor(100 * _damagedFoodMultiplier));
      if (!it.yabai && it.smoked) {
        const _smInc = _damagedFoodMultiplier < 1 ? 1 : rng(3, 5);
        p.maxHunger = (p.maxHunger || 100) + _smInc;
        ml.push(`燻製の風味で最大満腹度が${_smInc}上がった！(最大${p.maxHunger})`);
      }
      if (!it.yabai && it.potFlavors) {
        for (const _pf of it.potFlavors) {
          if (_pf === "choco") {
            const _chAh = Math.min(_damagedFoodMultiplier < 1 ? Math.max(1, Math.floor(35 * _damagedFoodMultiplier)) : 35, p.maxHp - p.hp);
            p.hp += _chAh;
            const _chCured = [];
            const _chCureLimit = _damagedFoodMultiplier < 1 ? 1 : Infinity;
            if (_chCured.length < _chCureLimit && p.poisoned) { clearPlayerPoison(p); _chCured.push("毒"); }
            if (_chCured.length < _chCureLimit && (p.sleepTurns || 0) > 0) { p.sleepTurns = 0; _chCured.push("眠り"); }
            if (_chCured.length < _chCureLimit && (p.paralyzeTurns || 0) > 0) { p.paralyzeTurns = 0; p.paralyzed = false; p.paralyzeHits = 0; p._paralyzeHp = null; _chCured.push("金縛り"); }
            if (_chCured.length < _chCureLimit && (p.confusedTurns || 0) > 0) { p.confusedTurns = 0; _chCured.push("混乱"); }
            if (_chCured.length < _chCureLimit && (p.slowTurns || 0) > 0) { p.slowTurns = 0; _chCured.push("鈍足"); }
            if (_chCured.length < _chCureLimit && (p.oilyTurns || 0) > 0) { p.oilyTurns = 0; _chCured.push("油まみれ"); }
            if (_chCured.length < _chCureLimit && (p.bewitchedTurns || 0) > 0) { p.bewitchedTurns = 0; _chCured.push("魅了"); }
            if (_chCured.length < _chCureLimit && (p.darknessTurns || 0) > 0) { p.darknessTurns = 0; _chCured.push("暗闇"); }
            if (_chCured.length < _chCureLimit && (p.atkDebuffTurns || 0) > 0) { p.atkDebuffTurns = 0; _chCured.push("攻撃力低下"); }
            if (_chCured.length < _chCureLimit && (p.defDebuffTurns || 0) > 0) { p.defDebuffTurns = 0; _chCured.push("防御力低下"); }
            if (_chCured.length < _chCureLimit && (p.defSoftenedTurns || 0) > 0) { p.defSoftenedTurns = 0; _chCured.push("防御軟化"); }
            if (_chCured.length < _chCureLimit && (p.sealedTurns || 0) > 0) { p.sealedTurns = 0; _chCured.push("封印"); }
            if (_chCured.length < _chCureLimit && (p.attackSealTurns || 0) > 0) { p.attackSealTurns = 0; _chCured.push("攻撃封印"); }
            let _chMsg = _chAh > 0 ? `チョコの甘さでHP+${_chAh}回復！` : "チョコの甘さ…HPは満タンだ。";
            if (_chCured.length > 0) _chMsg += `${_chCured.join("・")}が回復した！`;
            ml.push(_chMsg);
          } else if (_pf === "spicy") {
            p.spicyAtkTurns = (p.spicyAtkTurns || 0) + _potFlavorTurns;
            ml.push(`辛さでパワーアップ！直接攻撃・矢ダメージ1.5倍(${_potFlavorTurns}ターン)`);
          } else if (_pf === "honey") {
            p.honeyRegenTurns = (p.honeyRegenTurns || 0) + _potFlavorTurns;
            ml.push(`蜂蜜パワーでHPが自然回復する！(${_potFlavorTurns}ターン)`);
          } else if (_pf === "curry") {
            p.curryFireResTurns = (p.curryFireResTurns || 0) + _potFlavorTurns;
            ml.push(`カレーの熱で炎耐性がついた！(${_potFlavorTurns}ターン)`);
          } else if (_pf === "miso") {
            p.misoDefTurns = (p.misoDefTurns || 0) + _potFlavorTurns;
            ml.push(`味噌の滋養で守りが固くなった！防御+8(${_potFlavorTurns}ターン)`);
          } else if (_pf === "olive") {
            p.oliveEvasionTurns = (p.oliveEvasionTurns || 0) + _potFlavorTurns;
            ml.push(`オリーブオイルで身のこなしが滑らかに！回避率UP(${_potFlavorTurns}ターン)`);
          } else if (_pf === "sesame") {
            p.sesameCritTurns = (p.sesameCritTurns || 0) + _potFlavorTurns;
            ml.push(`ごまパワーで会心が出やすい！(${_potFlavorTurns}ターン)`);
          } else if (_pf === "butter") {
            p.butterHungerTurns = (p.butterHungerTurns || 0) + _potFlavorTurns;
            ml.push(`バターのカロリーで腹持ち抜群！満腹度減少半減(${_potFlavorTurns}ターン)`);
          } else if (_pf === "mayonnaise") {
            p.mayonnaiseWaterProofTurns = (p.mayonnaiseWaterProofTurns || 0) + _potFlavorTurns;
            ml.push(`マヨネーズの油分が水を弾く！耐水状態になった。(${_potFlavorTurns}ターン)`);
          } else if (_pf === "yogurt") {
            applyYogurtFoodEffect(p, ml, _damagedFoodMultiplier);
          } else if (_pf === "coconut") {
            if (isMpRecoveryBlocked(p)) {
              ml.push(`ココナッツの力が湧いたが、MP回復禁止中のため効果がない！(残り${mpRecoveryBlockTurns(p)}ターン)`);
            } else {
              const _ccMp = Math.min(_damagedFoodMultiplier < 1 ? 1 : 10, (p.maxMp || 50) - (p.mp || 0));
              p.mp = (p.mp || 0) + _ccMp;
              ml.push(_ccMp > 0 ? `ココナッツの力でMP+${_ccMp}回復！` : "ココナッツの力…MPは満タンだ。");
            }
          } else if (_pf === "soy") {
            p.soyExpTurns = (p.soyExpTurns || 0) + _potFlavorTurns;
            ml.push(`醤油の旨味で集中力UP！経験値1.3倍(${_potFlavorTurns}ターン)`);
          } else if (_pf === "garlic") {
            p.garlicDmgTurns = (p.garlicDmgTurns || 0) + _potFlavorTurns;
            ml.push(`にんにくパワーで攻撃に+5追加ダメージ！(${_potFlavorTurns}ターン)`);
          } else if (_pf === "lemon") {
            p.lemonThrowTurns = (p.lemonThrowTurns || 0) + _potFlavorTurns;
            ml.push(`レモンの爽快感で投擲が冴える！投擲ダメ1.5倍(${_potFlavorTurns}ターン)`);
          } else if (_pf === "pepper") {
            p.sureHitTurns = (p.sureHitTurns || 0) + _potFlavorTurns;
            ml.push(`胡椒の刺激で狙いが研ぎ澄まされた！必中状態になった。(${_potFlavorTurns}ターン)`);
          }
        }
      }
    } else if (it.type === "scroll") {
      /* 暗闇中は巻物を読めない（消費なし・ターン消費） */
      if ((p.darknessTurns || 0) > 0) {
        ml.push("暗くて巻物の文字が読めない！");
        endTurn(sr.current, p, ml);
        setMsgs((prev) => [...prev.slice(-80), ...ml]);
        setSelIdx(null);
        setShowDesc(null);
        setShowInv(false);
        sr.current = { ...sr.current };
        setGs({ ...sr.current });
        return;
      }
      /* 封印中／魔封じ部屋は巻物を使えない（消費なし・ターン消費） */
      if (inMagicSealRoom(p.x, p.y, dg) || (p.sealedTurns || 0) > 0) {
        ml.push(`${itemDisplayName(it, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames) || "巻物"}を読もうとしたが、魔法が封印されていて発動しなかった！`);
        endTurn(sr.current, p, ml);
        setMsgs((prev) => [...prev.slice(-80), ...ml]);
        setSelIdx(null);
        setShowDesc(null);
        setShowInv(false);
        sr.current = { ...sr.current };
        setGs({ ...sr.current });
        return;
      }
      if (it.effect === "blank") {
        ml.push("白紙の巻物だ。魔法の筆で書き込めるかもしれない。");
        endTurn(sr.current, p, ml);
        setMsgs((prev) => [...prev.slice(-80), ...ml]);
        setSelIdx(null);
        setShowDesc(null);
        setShowInv(false);
        sr.current = { ...sr.current };
        setGs({ ...sr.current });
        return;
      }
      // 識別の巻物でダイアログが必要な場合は消費せず early-return（魔封じの魔方陣内は除く）
      const _scrollFootBb = dg.bigboxes?.find(b => b.x === p.x && b.y === p.y);
      if (_scrollFootBb && _scrollFootBb.id == null) _scrollFootBb.id = uid();
      if (it.effect === "identify" && !it.blessed && !inMagicSealRoom(p.x, p.y, dg)) {
        const _ik_scr = getIdentKey(it); // "s:identify"
        if (it.cursed && it.bcKnown) {
          /* 呪いが判明している場合のみ、識別解除モード（識別済みアイテム対象）を開く */
          const _tgts = p.inventory.filter((_ii, _i) => isScrollTargetCandidate(
            { mode: "unidentify", scrollIdx: idx, wasUnknown: false }, _ii, _i, sr.current.ident));
          const _bbNeedUnident = _scrollFootBb && (isBigboxKindIdentified(_scrollFootBb, sr.current) || !!_scrollFootBb.revealed);
          if (_tgts.length > 0 || _bbNeedUnident) {
            setMsgs((prev) => [...prev.slice(-80), "どのアイテムの識別を解除する？【呪】"]);
            setIdentifyMode({ mode: 'unidentify', sel: 0, scrollIdx: idx, wasUnknown: false, identKey: _ik_scr || null, revMsg: null, bbFootId: _scrollFootBb?.id, autoSelect: _hypnosisAutoSelect });
            setShowInv(false); setSelIdx(null); setShowDesc(null);
            sr.current = { ...sr.current }; setGs({ ...sr.current });
            return;
          }
        } else {
          /* 未識別の巻物（名前自体が未識別）だった場合は全アイテム選択可（識別効果がわからないため）、名前判明済みなら未識別アイテムのみ */
          const _showAll = _wasUnknown;
          const _tgts = p.inventory.filter((_ii, _i) => isScrollTargetCandidate(
            { mode: "identify", scrollIdx: idx, wasUnknown: _wasUnknown, showAll: _showAll }, _ii, _i, sr.current.ident));
          const _bbNeedIdent = _scrollFootBb && (_showAll || !isBigboxKindIdentified(_scrollFootBb, sr.current));
          if (_tgts.length > 0 || _bbNeedIdent) {
            const _revMsg = (_wasUnknown && _revFake && _revFake !== _revReal) ? `${_revFake}は${_revReal}だった！` : null;
            setMsgs((prev) => [...prev.slice(-80), _wasUnknown ? "どのアイテムを選びますか？" : "識別するアイテムを選んでください。"]);
            setIdentifyMode({
              mode: 'identify',
              sel: 0,
              scrollIdx: idx,
              wasUnknown: _wasUnknown,
              showAll: _showAll,
              identKey: _ik_scr || null,
              revMsg: _revMsg,
              bbFootId: _scrollFootBb?.id,
              autoSelect: _hypnosisAutoSelect,
              cursed: it.cursed || false
            });
            setShowInv(false); setSelIdx(null); setShowDesc(null);
            sr.current = { ...sr.current }; setGs({ ...sr.current });
            return;
          }
        }
      }
      /* 複製の巻物：アイテム選択ダイアログが必要な場合はsplice前にreturn（identify同様） */
      if (it.effect === "duplicate" && !inMagicSealRoom(p.x, p.y, dg) && !((p.sealedTurns || 0) > 0)) {
        const _dupTargets = p.inventory.filter((_ii, _i) => isScrollTargetCandidate(
          { mode: "duplicate", scrollIdx: idx, wasUnknown: _wasUnknown }, _ii, _i, sr.current.ident));
        if (_dupTargets.length > 0 || _scrollFootBb) {
          const _ik_dup = getIdentKey(it);
          const _revMsg = (_wasUnknown && _revFake && _revFake !== _revReal) ? `${_revFake}は${_revReal}だった！` : null;
          setIdentifyMode({ mode: 'duplicate', blessed: it.blessed || false, cursed: it.cursed || false, scrollIdx: idx, wasUnknown: _wasUnknown, identKey: _ik_dup || null, revMsg: _revMsg, bbFootId: _scrollFootBb?.id, autoSelect: _hypnosisAutoSelect });
          setShowInv(false); setSelIdx(null); setShowDesc(null);
          sr.current = { ...sr.current }; setGs({ ...sr.current });
          return;
        } else {
          p.inventory.splice(idx, 1);
          { const _ik = getIdentKey(it); if (_ik) { sr.current.ident.add(_ik); if (_wasUnknown) trackItem(it); } }
          ml.push("複製できるアイテムがない。巻物は消えた。");
          endTurn(sr.current, p, ml); sr.current = { ...sr.current }; setGs({ ...sr.current }); setMsgs((prev) => [...prev.slice(-80), ...ml]); setShowInv(false); setSelIdx(null); setShowDesc(null); return;
        }
      }
      /* 売却の巻物 */
      if (it.effect === "sell_item" && !inMagicSealRoom(p.x, p.y, dg) && !((p.sealedTurns || 0) > 0)) {
        const _sellTargets = p.inventory.filter((_ii, _i) => isScrollTargetCandidate(
          { mode: "sell_item", scrollIdx: idx, wasUnknown: _wasUnknown }, _ii, _i, sr.current.ident));
        if (_sellTargets.length > 0 || _scrollFootBb) {
          const _ik_sell = getIdentKey(it);
          const _revMsg = (_wasUnknown && _revFake && _revFake !== _revReal) ? `${_revFake}は${_revReal}だった！` : null;
          setIdentifyMode({ mode: 'sell_item', blessed: it.blessed || false, cursed: it.cursed || false, scrollIdx: idx, wasUnknown: _wasUnknown, identKey: _ik_sell || null, revMsg: _revMsg, bbFootId: _scrollFootBb?.id, autoSelect: _hypnosisAutoSelect });
          setShowInv(false); setSelIdx(null); setShowDesc(null);
          sr.current = { ...sr.current }; setGs({ ...sr.current });
          return;
        } else {
          p.inventory.splice(idx, 1);
          { const _ik = getIdentKey(it); if (_ik) { sr.current.ident.add(_ik); if (_wasUnknown) trackItem(it); } }
          ml.push("換金できるアイテムがない。巻物は消えた。");
          endTurn(sr.current, p, ml); sr.current = { ...sr.current }; setGs({ ...sr.current }); setMsgs((prev) => [...prev.slice(-80), ...ml]); setShowInv(false); setSelIdx(null); setShowDesc(null); return;
        }
      }
      /* 変換の巻物 */
      if (it.effect === "transform_item" && !inMagicSealRoom(p.x, p.y, dg) && !((p.sealedTurns || 0) > 0)) {
        const _tsfTargets = p.inventory.filter((_ii, _i) => isScrollTargetCandidate(
          { mode: "transform_item", scrollIdx: idx, wasUnknown: _wasUnknown }, _ii, _i, sr.current.ident));
        if (_tsfTargets.length > 0 || _scrollFootBb) {
          const _ik_tsf = getIdentKey(it);
          const _revMsg = (_wasUnknown && _revFake && _revFake !== _revReal) ? `${_revFake}は${_revReal}だった！` : null;
          setIdentifyMode({ mode: 'transform_item', blessed: it.blessed || false, cursed: it.cursed || false, scrollIdx: idx, wasUnknown: _wasUnknown, identKey: _ik_tsf || null, revMsg: _revMsg, bbFootId: _scrollFootBb?.id, autoSelect: _hypnosisAutoSelect });
          setShowInv(false); setSelIdx(null); setShowDesc(null);
          sr.current = { ...sr.current }; setGs({ ...sr.current });
          return;
        } else {
          p.inventory.splice(idx, 1);
          { const _ik = getIdentKey(it); if (_ik) { sr.current.ident.add(_ik); if (_wasUnknown) trackItem(it); } }
          ml.push("変換できるアイテムがない。巻物は消えた。");
          endTurn(sr.current, p, ml); sr.current = { ...sr.current }; setGs({ ...sr.current }); setMsgs((prev) => [...prev.slice(-80), ...ml]); setShowInv(false); setSelIdx(null); setShowDesc(null); return;
        }
      }
      /* 錬成の巻物 */
      if (it.effect === "forge_item" && !inMagicSealRoom(p.x, p.y, dg) && !((p.sealedTurns || 0) > 0)) {
        const _forgeTargets = p.inventory.filter((_ii, _i) => isScrollTargetCandidate(
          { mode: "forge_item", scrollIdx: idx, wasUnknown: _wasUnknown }, _ii, _i, sr.current.ident));
        if (_forgeTargets.length > 0) {
          const _ik_fg = getIdentKey(it);
          const _revMsg = (_wasUnknown && _revFake && _revFake !== _revReal) ? `${_revFake}は${_revReal}だった！` : null;
          setIdentifyMode({ mode: 'forge_item', blessed: it.blessed || false, cursed: it.cursed || false, scrollIdx: idx, wasUnknown: _wasUnknown, identKey: _ik_fg || null, revMsg: _revMsg, bbFootId: _scrollFootBb?.id, autoSelect: _hypnosisAutoSelect });
          setShowInv(false); setSelIdx(null); setShowDesc(null);
          sr.current = { ...sr.current }; setGs({ ...sr.current });
          return;
        } else {
          p.inventory.splice(idx, 1);
          { const _ik = getIdentKey(it); if (_ik) { sr.current.ident.add(_ik); if (_wasUnknown) trackItem(it); } }
          ml.push("錬成できる武器・防具がない。巻物は消えた。");
          endTurn(sr.current, p, ml); sr.current = { ...sr.current }; setGs({ ...sr.current }); setMsgs((prev) => [...prev.slice(-80), ...ml]); setShowInv(false); setSelIdx(null); setShowDesc(null); return;
        }
      }
      /* 吸い出しの巻物 */
      if (it.effect === "pot_extract" && !inMagicSealRoom(p.x, p.y, dg) && !((p.sealedTurns || 0) > 0)) {
        const _potTargets = p.inventory.filter((_ii, _i) => isScrollTargetCandidate(
          { mode: "pot_extract", scrollIdx: idx, wasUnknown: _wasUnknown }, _ii, _i, sr.current.ident));
        if (_potTargets.length > 0 || _scrollFootBb) {
          const _ik_pe = getIdentKey(it);
          const _revMsg = (_wasUnknown && _revFake && _revFake !== _revReal) ? `${_revFake}は${_revReal}だった！` : null;
          setIdentifyMode({ mode: 'pot_extract', blessed: it.blessed || false, cursed: it.cursed || false, scrollIdx: idx, wasUnknown: _wasUnknown, identKey: _ik_pe || null, revMsg: _revMsg, bbFootId: _scrollFootBb?.id, autoSelect: _hypnosisAutoSelect });
          setShowInv(false); setSelIdx(null); setShowDesc(null);
          sr.current = { ...sr.current }; setGs({ ...sr.current });
          return;
        } else {
          p.inventory.splice(idx, 1);
          { const _ik = getIdentKey(it); if (_ik) { sr.current.ident.add(_ik); if (_wasUnknown) trackItem(it); } }
          ml.push("壺を持っていない。巻物は消えた。");
          endTurn(sr.current, p, ml); sr.current = { ...sr.current }; setGs({ ...sr.current }); setMsgs((prev) => [...prev.slice(-80), ...ml]); setShowInv(false); setSelIdx(null); setShowDesc(null); return;
        }
      }
      /* 武器強化の巻物 */
      if (it.effect === "weapon_up" && !inMagicSealRoom(p.x, p.y, dg) && !((p.sealedTurns || 0) > 0)) {
        const _wupTargets = p.inventory.filter((_ii, _i) => isScrollTargetCandidate(
          { mode: "weapon_up", scrollIdx: idx, wasUnknown: _wasUnknown }, _ii, _i, sr.current.ident));
        if (_wupTargets.length > 0 || _scrollFootBb) {
          const _ik_wu = getIdentKey(it);
          const _revMsg = (_wasUnknown && _revFake && _revFake !== _revReal) ? `${_revFake}は${_revReal}だった！` : null;
          setIdentifyMode({ mode: 'weapon_up', blessed: it.blessed || false, cursed: it.cursed || false, scrollIdx: idx, wasUnknown: _wasUnknown, identKey: _ik_wu || null, revMsg: _revMsg, bbFootId: _scrollFootBb?.id, autoSelect: _hypnosisAutoSelect });
          setShowInv(false); setSelIdx(null); setShowDesc(null);
          sr.current = { ...sr.current }; setGs({ ...sr.current });
          return;
        } else {
          p.inventory.splice(idx, 1);
          { const _ik = getIdentKey(it); if (_ik) { sr.current.ident.add(_ik); if (_wasUnknown) trackItem(it); } }
          ml.push("強化できる武器・指輪がない。巻物は消えた。");
          endTurn(sr.current, p, ml); sr.current = { ...sr.current }; setGs({ ...sr.current }); setMsgs((prev) => [...prev.slice(-80), ...ml]); setShowInv(false); setSelIdx(null); setShowDesc(null); return;
        }
      }
      /* 防具強化の巻物 */
      if (it.effect === "armor_up" && !inMagicSealRoom(p.x, p.y, dg) && !((p.sealedTurns || 0) > 0)) {
        const _aupTargets = p.inventory.filter((_ii, _i) => isScrollTargetCandidate(
          { mode: "armor_up", scrollIdx: idx, wasUnknown: _wasUnknown }, _ii, _i, sr.current.ident));
        if (_aupTargets.length > 0 || _scrollFootBb) {
          const _ik_au = getIdentKey(it);
          const _revMsg = (_wasUnknown && _revFake && _revFake !== _revReal) ? `${_revFake}は${_revReal}だった！` : null;
          setIdentifyMode({ mode: 'armor_up', blessed: it.blessed || false, cursed: it.cursed || false, scrollIdx: idx, wasUnknown: _wasUnknown, identKey: _ik_au || null, revMsg: _revMsg, bbFootId: _scrollFootBb?.id, autoSelect: _hypnosisAutoSelect });
          setShowInv(false); setSelIdx(null); setShowDesc(null);
          sr.current = { ...sr.current }; setGs({ ...sr.current });
          return;
        } else {
          p.inventory.splice(idx, 1);
          { const _ik = getIdentKey(it); if (_ik) { sr.current.ident.add(_ik); if (_wasUnknown) trackItem(it); } }
          ml.push("強化できる防具・指輪がない。巻物は消えた。");
          endTurn(sr.current, p, ml); sr.current = { ...sr.current }; setGs({ ...sr.current }); setMsgs((prev) => [...prev.slice(-80), ...ml]); setShowInv(false); setSelIdx(null); setShowDesc(null); return;
        }
      }
      const _scrBm = blessAmountMul(it.blessed);
      p.inventory.splice(idx, 1);
      { const _ik = getIdentKey(it); if (_ik) { sr.current.ident.add(_ik); if (_wasUnknown) trackItem(it); } }
      if (it.effect === "teleport") {
        const _tpBlocked = dg.pentacles?.some(pc => pc.kind === "teleport_trap" && pc.cursed);
        if (_tpBlocked) {
          ml.push("呪われたテレポートの魔方陣に阻まれてテレポートできない！");
        } else if (it.cursed) {
          /* キーアイテム所持中は呪いテレポート無効 */
          if (p.inventory.some(i => i.type === "goal")) {
            ml.push("キーアイテムの力が呪いのフロア飛びを阻んだ！【呪】");
          } else if (_hypnosisAutoSelect) {
            const _visited = getVisitedFloors(sr.current, p.depth);
            const _targetFloor = _visited[Math.floor(Math.random() * _visited.length)];
            if (_targetFloor != null) {
              if (!sr.current.floors) sr.current.floors = {};
              const _floorChanged = _targetFloor !== p.depth;
              const _saved = _floorChanged ? sr.current.floors[_targetFloor] : dg;
              if (_saved) {
                const _maxDTp = sr.current.maxDepth;
                if (_maxDTp !== null && _targetFloor >= _maxDTp && !_saved.isLastFloor && !_saved.isTreasureRoom) {
                  prepareLastFloor(_saved, sr.current.dungeonType || "beginner");
                }
                const destination = playerFloorTeleportDest(_saved);
                if (destination) {
                  if (_floorChanged) {
                    declareFloorExitTheft(p, dg, ml);
                    suspendFloor(dg, p);
                    sr.current.floors[p.depth] = dg;
                  }
                  delete sr.current.floors[_targetFloor];
                  p.depth = _targetFloor;
                  p.x = destination.x;
                  p.y = destination.y;
                  if (_floorChanged) resumeFloor(_saved, p);
                  refreshFOV(_saved, p);
                  synchronizeFloorArrival(sr.current, _saved, { floorChanged: _floorChanged, spawnDelay: rng(10, 50) });
                  sr.current.dungeon = _saved;
                  ml.push(`${_targetFloor}階へテレポートした！【呪】`);
                } else {
                  ml.push("テレポート先がなかった！【呪】");
                }
              } else {
                ml.push("その階層のデータがなく、テレポートできなかった！【呪】");
              }
            } else {
              ml.push("飛べる階層がない！【呪】");
            }
          } else {
          setFloorSelectMode({ sel: p.depth });
          { const _rp = (_wasUnknown && _revFake && _revFake !== _revReal) ? [`${_revFake}は${_revReal}だった！`] : [];
            setMsgs((prev) => [...prev.slice(-80), ..._rp, "訪れた階層から選んでください... (↑↓:選択 Z/Enter:決定)"]); }
          setSelIdx(null); setShowDesc(null); setShowInv(false);
          sr.current = { ...sr.current };
          setGs({ ...sr.current });
          return;
          }
        } else if (it.blessed) {
          if (_hypnosisAutoSelect) {
            const _tpDst = randomPlayerTeleportDest(dg, p.x, p.y);
            if (_tpDst) {
              const _tpFromX = p.x, _tpFromY = p.y;
              p.x = _tpDst.x; p.y = _tpDst.y;
              pushPlayerTeleportAnim(_tpFromX, _tpFromY, p.x, p.y);
              ml.push("テレポートした！【祝】");
            } else {
              ml.push("テレポート先がなかった！【祝】");
            }
          } else {
          setTpSelectMode({ cx: p.x, cy: p.y });
          { const _rp = (_wasUnknown && _revFake && _revFake !== _revReal) ? [`${_revFake}は${_revReal}だった！`] : [];
            setMsgs((prev) => [...prev.slice(-80), ..._rp, "テレポート先を選んでください... (Z/Enter:決定 X:キャンセル→ランダム)"]); }
          setSelIdx(null); setShowDesc(null); setShowInv(false);
          sr.current = { ...sr.current };
          setGs({ ...sr.current });
          return;
          }
        } else {
          const _tpDst = randomPlayerTeleportDest(dg, p.x, p.y);
          if (_tpDst) {
            const _tpFromX = p.x, _tpFromY = p.y;
            p.x = _tpDst.x; p.y = _tpDst.y;
            pushPlayerTeleportAnim(_tpFromX, _tpFromY, p.x, p.y);
            if ((p.immobileTurns||0) > 0) { p.immobileTurns = 0; ml.push("テレポートして移動封じが解けた！"); }
            ml.push("テレポートした！");
          } else {
            ml.push("テレポート先がなかった！");
          }
        }
      } else if (it.effect === "reveal") {
        if (it.cursed) {
          // 呪い：マップも罠の位置も全て忘れる
          for (let y = 0; y < MH; y++)
            for (let x = 0; x < MW; x++) dg.explored[y][x] = false;
          dg.traps.forEach((t) => {
            t.revealed = false;
            delete t._foodTemporaryReveal;
          });
          delete dg.trapsRevealed;
          ml.push("記憶が消えた…マップと罠の位置を全て忘れてしまった！【呪】");
        } else {
          for (let y = 0; y < MH; y++)
            for (let x = 0; x < MW; x++) dg.explored[y][x] = true;
          revealAllFloorTraps(dg);
          if (it.blessed) {
            // 祝福：全開示＋アイテム・敵の位置も地図に常時表示
            dg.itemsRevealed = true;
            dg.monsterSenseActive = true;
            ml.push("フロア全体・罠・アイテム・敵の位置が明らかになった！【祝】");
          } else {
            ml.push("フロア全体と罠が明らかになった！");
          }
        }
      } else if (it.effect === "thunder") {
        if (hasCursedExplosionPentacle(dg)) {
          ml.push("呪われた爆発の魔方陣が雷を打ち消した！");
        } else {
        // 祝福：フロア全モンスターに雷、通常：視界内のみ、呪い：視界内＋自分にも雷
        const _tTargets = it.blessed
          ? monsterAreaTargets(dg.monsters, () => true)
          : monsterAreaTargets(dg.monsters, (x, y) => dg.visible?.[y]?.[x]);
        if (_tTargets.length === 0 && !it.cursed) {
          ml.push("雷が走るが、視界に敵はいない。");
        } else {
          if (it.blessed && _tTargets.length === 0) {
            ml.push("雷が走るが、フロアに敵はいない。【祝】");
          }
          for (const _m of _tTargets) {
            if (_m.hp <= 0) continue;
            if (_m.hp <= 0 || !dg.monsters.includes(_m)) continue;
            if (skipDodgemoleScroll(_m, ml)) continue;
            if (monEffectiveMagicImmune(_m)) { ml.push(`魔法は${_m.name}に効かない！`); continue; }
            if (monReflectsMagic(_m)) {
              if (consumeBarrier(p, ml)) continue;
              let _rdmg = rollElementScrollDamage(it);
              _rdmg = multiplyCursedMagicDamage(_rdmg, p, dg);
              _rdmg = reduceLightningDamage(_rdmg, p);
              p.hp -= _rdmg;
              p.deathCause = `${_m.name}に雷を跳ね返されて`;
              ml.push(`${_m.name}が雷を跳ね返した！${_rdmg}ダメージ！${lightningResistDamageLabel(p)}`);
              interruptPlayerSleep(p, ml);
              resolveParalysisHit(p, ml);
              pushLightningAnim(p.x, p.y);
              applyLightningToInventory(p, dg, ml, lu, dnameRef, false, { killerMon: _m });
              continue;
            }
            if (consumeBarrier(_m, ml)) continue;
            let _dmg = rollElementScrollDamage(it);
            if (monHasElementWeakness(_m, "thunder")) _dmg = Math.round(_dmg * 2);
            _dmg = multiplyMagicDamage(_dmg, p.weapon, _m, dg);
            const _thunderResist = monElementDamageMultiplier(_m, "thunder");
            _dmg = Math.max(1, Math.floor(_dmg * _thunderResist));
            _m.hp -= _dmg;
            wakeIfDormant(_m, ml);
            resolveParalysisHit(_m, ml);
            ml.push(`雷が${_m.name}を直撃！${_dmg}ダメージ！${monHasElementWeakness(_m, "thunder") ? "雷弱点！" : ""}${_thunderResist < 1 ? "雷半減！" : ""}${it.blessed ? "（祝福）" : it.cursed ? "（呪い）" : ""}`);
            pushLightningAnim(_m.x, _m.y);
            if (_m.hp <= 0) {
              killMonster(_m, dg, p, ml, lu);
            } else {
              if (_m.type === "shopkeeper") markWanderingNpcHostile(_m, dg, p, ml);
            }
          }
          // 呪い：自分にも同ダメージの雷が落ちる
          if (it.cursed) {
            if (!consumeBarrier(p, ml)) {
              let _selfDmg = multiplyCursedMagicDamage(Math.max(1, rng(30, 40)), p, dg);
              _selfDmg = reduceLightningDamage(_selfDmg, p);
              p.hp -= _selfDmg;
              p.deathCause = "呪われた雷の巻物で";
              ml.push(`呪われた雷が自分にも落ちた！${_selfDmg}ダメージ！${lightningResistDamageLabel(p)}【呪】`);
              interruptPlayerSleep(p, ml);
              resolveParalysisHit(p, ml);
              pushLightningAnim(p.x, p.y);
              applyLightningToInventory(p, dg, ml, lu, dnameRef, false);
            }
          }
        }
        } // end hasCursedExplosionPentacle else
      } else if (it.effect === "recovery") {
        if (it.cursed) {
          // 呪い：自分含め視界内全員に、通常回復量と同じ50ダメージ（魔法倍率は掛けない）
          const _rdmg = recoveryScrollAmount({ cursed: true });
          if (!consumeBarrier(p, ml)) {
            p.hp -= _rdmg;
            p.deathCause = "呪われた回復の巻物で";
            ml.push(`呪いのエネルギーが爆発した！${_rdmg}ダメージ！【呪】`);
            interruptPlayerSleep(p, ml);
            resolveParalysisHit(p, ml);
          }
          pushExplosionAnim(p.x, p.y);
          for (const _m of monsterAreaTargets(dg.monsters, (x, y) => dg.visible?.[y]?.[x])) {
            if (_m.hp <= 0 || !dg.monsters.includes(_m)) continue;
            if (skipDodgemoleScroll(_m, ml, "呪いのエネルギー")) continue;
            if (monEffectiveMagicImmune(_m)) { ml.push(`魔法は${_m.name}に効かない！`); continue; }
            if (monReflectsMagic(_m)) {
              const _refC = Math.min(_rdmg, p.maxHp - p.hp);
              if (_refC > 0) { p.hp += _refC; ml.push(`${_m.name}がエネルギーを跳ね返した！HP+${_refC}！`); pushHealAnim(p.x, p.y); }
              else ml.push(`${_m.name}がエネルギーを跳ね返したが効果がなかった。`);
              continue;
            }
            if (_m.kind === "undead") {
              const _uheal = Math.min(_rdmg, _m.maxHp - _m.hp);
              if (_uheal > 0) { _m.hp += _uheal; ml.push(`${_m.name}はアンデッドのため${_uheal}HP回復した！`); pushHealAnim(_m.x, _m.y); }
              continue;
            }
            if (consumeBarrier(_m, ml)) continue;
            _m.hp -= _rdmg;
            wakeIfDormant(_m, ml);
            resolveParalysisHit(_m, ml);
            ml.push(`呪いのエネルギーが${_m.name}を直撃！${_rdmg}ダメージ！`);
            pushExplosionAnim(_m.x, _m.y);
            if (_m.hp <= 0) {
              killMonster(_m, dg, p, ml, lu);
            } else {
              if (_m.type === "shopkeeper") markWanderingNpcHostile(_m, dg, p, ml);
            }
          }
        } else {
          const _rh = recoveryScrollAmount({ blessed: !!it.blessed });
          const _ra = Math.min(_rh, p.maxHp - p.hp);
          p.hp += _ra;
          pushHealAnim(p.x, p.y);
          ml.push(`体が癒された！HP+${_ra}${it.blessed ? "【祝】" : ""}`);
          for (const _m of monsterAreaTargets(dg.monsters, (x, y) => dg.visible?.[y]?.[x])) {
            if (_m.hp <= 0 || !dg.monsters.includes(_m)) continue;
            if (skipDodgemoleScroll(_m, ml, "回復の効果")) continue;
            if (monEffectiveMagicImmune(_m)) { ml.push(`魔法は${_m.name}に効かない！`); continue; }
            if (monReflectsMagic(_m)) {
              const _refN = Math.min(_rh, p.maxHp - p.hp);
              if (_refN > 0) { p.hp += _refN; ml.push(`${_m.name}が回復魔法を跳ね返した！HP+${_refN}！`); pushHealAnim(p.x, p.y); }
              else ml.push(`${_m.name}が回復魔法を跳ね返したが効果がなかった。`);
              continue;
            }
            if (_m.kind === "undead") {
              if (consumeBarrier(_m, ml)) continue;
              const _ud = Math.min(multiplyMagicDamage(_rh, p.weapon, _m, dg), _m.hp);
              _m.hp -= _ud;
              wakeIfDormant(_m, ml);
              resolveParalysisHit(_m, ml);
              ml.push(`${_m.name}はアンデッドのため${_ud}ダメージを受けた！`);
              if (_m.hp <= 0) {
                killMonster(_m, dg, p, ml, lu);
              } else {
                if (_m.type === "shopkeeper") markWanderingNpcHostile(_m, dg, p, ml);
              }
              continue;
            }
            const _mra = Math.min(_rh, _m.maxHp - _m.hp);
            if (_mra > 0) { _m.hp += _mra; ml.push(`${_m.name}も回復した！HP+${_mra}${it.blessed ? "【祝】" : ""}`); pushHealAnim(_m.x, _m.y); }
          }
        }
      } else if (it.effect === "item_gather") {
        const _toG = dg.items.filter((gi) => !gi.shopPrice && gi.type !== "sign");
        const _cnt = _toG.length;
        if (_cnt === 0) {
          ml.push("引き寄せるアイテムがなかった。");
        } else if (it.cursed) {
          const result = gatherFloorItems(dg, p, _toG, ml, { scatter: true, nameFn: dnameRef });
          if (result.scattered > 0) ml.push(`${result.scattered}個のアイテムがフロアに散らばった！【呪】`);
        } else if (it.blessed) {
          let _picked = 0, _goldTotal = 0;
          const _overflow = [];
          for (const gi of _toG) {
            if (gi.type === "gold") {
              dg.items = dg.items.filter(item => item !== gi);
              p.gold += gi.value;
              _goldTotal += gi.value;
            } else if (!gi.itemMimicId && p.inventory.length < (p.maxInventory || 30)) {
              dg.items = dg.items.filter(item => item !== gi);
              clearDimensionalVaultItemCounter(gi);
              uncoverWallEmbeddedItem(gi, dg, p);
              trackItem(gi);
              p.inventory.push(gi);
              if (gi.type === "goal") {
                purgeFlockBosses(sr.current);
                purgeDuplicateGoalItems(sr.current, gi);
              }
              _picked++;
            } else _overflow.push(gi);
          }
          const result = gatherFloorItems(dg, p, _overflow, ml, { nameFn: dnameRef });
          const summary = [];
          if (_picked > 0) summary.push(`${_picked}個のアイテムを拾った！`);
          if (_goldTotal > 0) summary.push(`${_goldTotal}枚の金貨を拾った！`);
          if (result.gathered > 0) summary.push(`${result.gathered}個は満杯で周囲に配置した！`);
          if (summary.length > 0) ml.push(summary.join("") + "【祝】");
        } else {
          const result = gatherFloorItems(dg, p, _toG, ml, { nameFn: dnameRef });
          if (result.gathered > 0) ml.push(`${result.gathered}個のアイテムを引き寄せた！`);
        }
      } else if (it.effect === "sleep_scroll") {
        if (it.cursed) {
          // 呪い：自分含め視界内全員が眠る（基準ターン）
          const _pst = statusTurns("sleep", { kind: "player" });
          if ((p.statusImmune || 0) > 0) ml.push("眠気が辺りを包んだ！状態防止中のため自分には効かなかった！【呪】");
          else if (hasAbility(p.armor, "sleep_proof")) ml.push("眠気が辺りを包んだ！しかし防具が防いだ！(耐眠)【呪】");
          else { p.sleepTurns = (p.sleepTurns || 0) + _pst; ml.push(`眠気が辺りを包んだ！${_pst}ターン眠ってしまう…【呪】`); }
          const _sCursedSleep = dg.monsters.filter((m) => !m.isPlayerClone && monsterBodyCells(m).some((c) => dg.visible[c.y]?.[c.x]));
          for (const _m of _sCursedSleep) {
            if (skipDodgemoleScroll(_m, ml, "眠りの効果")) continue;
            if (monEffectiveMagicImmune(_m)) { ml.push(`魔法は${_m.name}に効かない！`); continue; }
            if (monReflectsMagic(_m)) {
              if (consumeBarrier(p, ml)) continue;
              if ((p.statusImmune || 0) > 0) { ml.push(`${_m.name}が眠りを跳ね返したが、状態防止中のため効かなかった！`); continue; }
              if (hasAbility(p.armor, "sleep_proof")) { ml.push(`${_m.name}が眠りを跳ね返したが、防具が防いだ！(耐眠)`); continue; }
              p.sleepTurns = (p.sleepTurns || 0) + _pst;
              ml.push(`${_m.name}が眠りを跳ね返した！さらに${_pst}ターン眠ってしまう…`); continue;
            }
            if (consumeBarrier(_m, ml)) continue;
            if ((_m.statusImmune || 0) > 0) { ml.push(`${_m.name}には効かなかった！(状態防止中)`); continue; }
            if (blockLargeMonsterStatus(_m, "sleep", ml)) continue;
            startLargeMonsterStatusCooldown(_m, "sleep");
            const _mt = statusTurns("sleep", { kind: "monster", target: _m });
            _m.sleepTurns = (_m.sleepTurns || 0) + _mt;
            ml.push(`${_m.name}も眠りに落ちた！(${_mt}ターン)【呪】`);
          }
        } else {
          // 通常：視界内、祝福：フロア全体（ターンは基準／祝福2倍）
          const _stPl = statusTurns("sleep", { kind: "player", blessed: !!it.blessed });
          const _sSleep = it.blessed
            ? dg.monsters.filter((m) => !m.isPlayerClone)
            : dg.monsters.filter((m) => !m.isPlayerClone && monsterBodyCells(m).some((c) => dg.visible[c.y]?.[c.x]));
          if (_sSleep.length === 0) {
            ml.push(it.blessed ? "眠気が漂うが、フロアに敵はいない。【祝】" : "眠気が漂うが、視界に敵はいない。");
          } else {
            for (const _m of _sSleep) {
              if (skipDodgemoleScroll(_m, ml, "眠りの効果")) continue;
              if (monEffectiveMagicImmune(_m)) { ml.push(`魔法は${_m.name}に効かない！`); continue; }
              if (monReflectsMagic(_m)) {
                if (consumeBarrier(p, ml)) continue;
                if ((p.statusImmune || 0) > 0) { ml.push(`${_m.name}が眠りを跳ね返したが、状態防止中のため効かなかった！`); continue; }
                if (hasAbility(p.armor, "sleep_proof")) { ml.push(`${_m.name}が眠りを跳ね返したが、防具が防いだ！(耐眠)`); continue; }
                p.sleepTurns = (p.sleepTurns || 0) + _stPl;
                ml.push(`${_m.name}が眠りを跳ね返した！${_stPl}ターン眠ってしまう…`); continue;
              }
              if (consumeBarrier(_m, ml)) continue;
              if ((_m.statusImmune || 0) > 0) { ml.push(`${_m.name}には効かなかった！(状態防止中)`); continue; }
              if (blockLargeMonsterStatus(_m, "sleep", ml)) continue;
              startLargeMonsterStatusCooldown(_m, "sleep");
              const _st = statusTurns("sleep", { kind: "monster", blessed: !!it.blessed, target: _m });
              _m.sleepTurns = (_m.sleepTurns || 0) + _st;
              ml.push(`${_m.name}が眠りに落ちた！(${_st}ターン)${it.blessed ? "【祝】" : ""}`);
            }
          }
        }
      } else if (it.effect === "confusion") {
        if (it.cursed) {
          // 呪い：自分＋視界内敵に基準ターンの混乱
          const _pct = statusTurns("confuse", { kind: "player" });
          if ((p.statusImmune || 0) > 0) ml.push("混乱ガスが辺りを包んだ！状態防止中のため自分には効かなかった！【呪】");
          else if (hasAbility(p.armor, "confuse_proof")) ml.push("混乱ガスが辺りを包んだ！しかし防具が防いだ！(耐混乱)【呪】");
          else if (applyPlayerConfusion(p, _pct, ml)) { ml.push(`混乱ガスが辺りを包んだ！${_pct}ターン混乱する…【呪】`); }
          const _sCursedConf = dg.monsters.filter((m) => !m.isPlayerClone && monsterBodyCells(m).some((c) => dg.visible[c.y]?.[c.x]));
          for (const _m of _sCursedConf) {
            if (skipDodgemoleScroll(_m, ml, "混乱ガス")) continue;
            if (monEffectiveMagicImmune(_m)) { ml.push(`魔法は${_m.name}に効かない！`); continue; }
            if (monReflectsMagic(_m)) {
              if (consumeBarrier(p, ml)) continue;
              if ((p.statusImmune || 0) > 0) { ml.push(`${_m.name}が混乱を跳ね返したが、状態防止中のため効かなかった！`); continue; }
              if (hasAbility(p.armor, "confuse_proof")) { ml.push(`${_m.name}が混乱を跳ね返したが、防具が防いだ！(耐混乱)`); continue; }
              if (applyPlayerConfusion(p, _pct, ml)) ml.push(`${_m.name}が混乱を跳ね返した！さらに${_pct}ターン混乱する…`); continue;
            }
            if (consumeBarrier(_m, ml)) continue;
            if ((_m.statusImmune || 0) > 0) { ml.push(`${_m.name}には効かなかった！(状態防止中)`); continue; }
            if (blockLargeMonsterStatus(_m, "confuse", ml)) continue;
            startLargeMonsterStatusCooldown(_m, "confuse");
            const _mct = statusTurns("confuse", { kind: "monster", target: _m });
            _m.confusedTurns = (_m.confusedTurns || 0) + _mct;
            ml.push(`${_m.name}も混乱した！(${_mct}ターン)【呪】`);
          }
        } else {
          const _ctPl = statusTurns("confuse", { kind: "player", blessed: !!it.blessed });
          const _cfTgts = it.blessed
            ? dg.monsters.filter((m) => !m.isPlayerClone)
            : dg.monsters.filter((m) => !m.isPlayerClone && monsterBodyCells(m).some((c) => dg.visible[c.y]?.[c.x]));
          if (_cfTgts.length === 0) { ml.push(it.blessed ? "混乱ガスが漂うが、フロアに敵はいない。【祝】" : "混乱ガスが漂うが、視界に敵はいない。"); }
          else {
            for (const _m of _cfTgts) {
              if (skipDodgemoleScroll(_m, ml, "混乱ガス")) continue;
              if (monEffectiveMagicImmune(_m)) { ml.push(`魔法は${_m.name}に効かない！`); continue; }
              if (monReflectsMagic(_m)) {
                if (consumeBarrier(p, ml)) continue;
                if ((p.statusImmune || 0) > 0) { ml.push(`${_m.name}が混乱を跳ね返したが、状態防止中のため効かなかった！`); continue; }
                if (hasAbility(p.armor, "confuse_proof")) { ml.push(`${_m.name}が混乱を跳ね返したが、防具が防いだ！(耐混乱)`); continue; }
                if (applyPlayerConfusion(p, _ctPl, ml)) ml.push(`${_m.name}が混乱を跳ね返した！${_ctPl}ターン混乱する…`); continue;
              }
              if (consumeBarrier(_m, ml)) continue;
              if ((_m.statusImmune || 0) > 0) { ml.push(`${_m.name}には効かなかった！(状態防止中)`); continue; }
              if (blockLargeMonsterStatus(_m, "confuse", ml)) continue;
              startLargeMonsterStatusCooldown(_m, "confuse");
              const _ct = statusTurns("confuse", { kind: "monster", blessed: !!it.blessed, target: _m });
              _m.confusedTurns = (_m.confusedTurns || 0) + _ct;
              ml.push(`${_m.name}が混乱した！(${_ct}ターン)${it.blessed ? "【祝】" : ""}`);
            }
          }
        }
      } else if (it.effect === "flame") {
        if (isFireExplosionNullified(dg, p)) {
          announceFireExplosionNullified(dg, p, ml, "炎");
        } else {
        const _flOilyCheck = (char) => (char.oilyTurns || 0) > 0 || dg.oilyTiles?.some(t => t.x === char.x && t.y === char.y);
        const _flTgts = monsterAreaTargets(dg.monsters, (x, y) => it.blessed || dg.visible?.[y]?.[x]);
        if (_flTgts.length === 0 && !it.cursed) { ml.push(it.blessed ? "炎が走るが、フロアに敵はいない。【祝】" : "炎が走るが、視界に敵はいない。"); }
        else {
          for (const _m of _flTgts) {
            if (_m.hp <= 0) continue;
            if (skipDodgemoleScroll(_m, ml, "炎の効果")) continue;
            if (monEffectiveMagicImmune(_m)) { ml.push(`魔法は${_m.name}に効かない！`); continue; }
            if (monReflectsMagic(_m)) {
              if (consumeBarrier(p, ml)) continue;
              let _refFlDmg = multiplyCursedMagicDamage(Math.max(1, Math.round(rng(15, 25) * _scrBm)), p, dg);
              _refFlDmg = reduceFireDamage(_refFlDmg, p, { includeRingFire: true });
              p.hp -= _refFlDmg; p.deathCause = `${_m.name}に炎を跳ね返されて`;
              ml.push(`${_m.name}が炎を跳ね返した！${_refFlDmg}ダメージ！${fireResistDamageLabel(p, { includeRingFire: true })}`);
              interruptPlayerSleep(p, ml);
              resolveParalysisHit(p, ml);
              pushExplosionAnim(p.x, p.y);
              continue;
            }
            if (consumeBarrier(_m, ml)) continue;
            if (monHasFlameMantle(_m)) {
              const _flHeal = Math.min(Math.round(rng(10, 20) * _scrBm), _m.maxHp - _m.hp);
              if (_flHeal > 0) { _m.hp += _flHeal; ml.push(`炎が${_m.name}を癒した！HP+${_flHeal}`); } else ml.push(`${_m.name}には効果がなかった。`);
              continue;
            }
            let _flDmg = rollElementScrollDamage(it);
            if (monHasElementWeakness(_m, "fire")) _flDmg = Math.round(_flDmg * 2);
            const _flOily = _flOilyCheck(_m);
            if (_flOily) { _flDmg *= 2; _m.oilyTurns = 0; }
            _flDmg = scaleMonFireDmg(_m, multiplyMagicDamage(_flDmg, p.weapon, _m, dg));
            _m.hp -= _flDmg;
            wakeIfDormant(_m, ml);
            resolveParalysisHit(_m, ml);
            ml.push(`炎が${_m.name}を焼いた！${_flDmg}ダメージ！${monHasElementWeakness(_m, "fire") ? "炎弱点！" : ""}${_flOily ? "油まみれ×2！" : ""}${monFireDmgLabel(_m)}${it.blessed ? "（祝福）" : ""}`);
            pushExplosionAnim(_m.x, _m.y);
            if (_m.hp <= 0) {
              killMonster(_m, dg, p, ml, lu);
            } else {
              if (_m.type === "shopkeeper") markWanderingNpcHostile(_m, dg, p, ml);
            }
          }
        }
        if (it.cursed) {
          if (!consumeBarrier(p, ml)) {
            let _flSelfDmg = multiplyCursedMagicDamage(Math.max(1, rng(30, 40)), p, dg);
            _flSelfDmg = reduceFireDamage(_flSelfDmg, p, { includeRingFire: true });
            p.hp -= _flSelfDmg; p.deathCause = "呪われた炎の巻物で";
            ml.push(`呪われた炎が爆発した！${_flSelfDmg}ダメージ！${fireResistDamageLabel(p, { includeRingFire: true })}【呪】`);
            interruptPlayerSleep(p, ml);
            resolveParalysisHit(p, ml);
            pushExplosionAnim(p.x, p.y);
          }
        }
        }
      } else if (it.effect === "berserker_scroll") {
        if (it.cursed) {
          // 呪い：部屋内の敵が20ターン平和主義状態（攻撃不可）
          const _bsCurRoom = findRoom(dg.rooms, p.x, p.y);
          const _bsCurTgts = _bsCurRoom
            ? dg.monsters.filter(m => !m.isPlayerClone && monsterBodyCells(m).some(c => findRoom(dg.rooms, c.x, c.y) === _bsCurRoom))
            : [];
          if (_bsCurTgts.length === 0) {
            ml.push("平和の気が辺りを包んだが、部屋に敵はいない。【呪】");
          } else {
            for (const _m of _bsCurTgts) {
              if (skipDodgemoleScroll(_m, ml, "平和の効果")) continue;
              if (monEffectiveMagicImmune(_m)) { ml.push(`魔法は${_m.name}に効かない！`); continue; }
              if (monReflectsMagic(_m)) {
                if (consumeBarrier(p, ml)) continue;
                if ((p.statusImmune || 0) > 0) { ml.push(`${_m.name}が平和を跳ね返したが、状態防止中のため効かなかった！`); continue; }
                p.pacifistTurns = (p.pacifistTurns || 0) + 20;
                ml.push(`${_m.name}が平和を跳ね返した！自分も20ターン平和主義状態になった…【呪】`); continue;
              }
              if (consumeBarrier(_m, ml)) continue;
              if ((_m.statusImmune || 0) > 0) { ml.push(`${_m.name}には効かなかった！(状態防止中)`); continue; }
              _m.pacifistTurns = (_m.pacifistTurns || 0) + 20;
              ml.push(`${_m.name}が平和主義状態になった！(20ターン)【呪】`);
            }
          }
        } else {
          // 通常/祝福：部屋内(通常) or フロア全体(祝福) の敵が50ターンバーサーク状態
          const _bsRoom = findRoom(dg.rooms, p.x, p.y);
          const _bsTgts = it.blessed
            ? dg.monsters.filter(m => !m.isPlayerClone)
            : (_bsRoom ? dg.monsters.filter(m => !m.isPlayerClone && monsterBodyCells(m).some(c => findRoom(dg.rooms, c.x, c.y) === _bsRoom)) : []);
          if (_bsTgts.length === 0) {
            ml.push(it.blessed ? "バーサークの気が漂うが、フロアに敵はいない。【祝】" : "バーサークの気が漂うが、部屋に敵はいない。");
          } else {
            for (const _m of _bsTgts) {
              if (skipDodgemoleScroll(_m, ml, "バーサークの効果")) continue;
              if (monEffectiveMagicImmune(_m)) { ml.push(`魔法は${_m.name}に効かない！`); continue; }
              if (monReflectsMagic(_m)) {
                if ((p.statusImmune || 0) > 0) { ml.push(`${_m.name}がバーサークを跳ね返したが、状態防止中のため効かなかった！`); continue; }
                p.spicyAtkTurns = (p.spicyAtkTurns || 0) + 50;
                ml.push(`${_m.name}がバーサークを跳ね返した！自分が50ターン攻撃力1.5倍になった！`); continue;
              }
              if (consumeBarrier(_m, ml)) continue;
              if ((_m.statusImmune || 0) > 0) { ml.push(`${_m.name}には効かなかった！(状態防止中)`); continue; }
              const _bt = statusTurns("berserker", { kind: "monster", target: _m });
              _m.berserkerTurns = (_m.berserkerTurns || 0) + _bt;
              _m.aware = true;
              ml.push(`${_m.name}がバーサーク状態になった！(${_bt}ターン)${it.blessed ? "【祝】" : ""}`);
            }
          }
        }
      } else if (it.effect === "self_destruct") {
        if (it.cursed) {
          p.fireExplosionNullTurns = Math.max(p.fireExplosionNullTurns || 0, 200);
          ml.push("爆発は起きなかった…呪いの力が体を包んだ！200ターンの間、炎と爆発が全て不発になる！【呪】");
        } else {
          const _sdR = it.blessed ? 3 : 2;
          ml.push(it.blessed ? `自爆！中心から3マス（7×7）に大爆発！【祝】` : `自爆！中心から2マス（5×5）に大爆発！`);
          doExplosion(p.x, p.y, dg, p, ml, dnameRef, "自爆の巻物", null, lu, false, false, false, false, {
            radius: _sdR,
            playerHpOne: true,
            instantMonsterKill: true,
          });
        }
      } else if (it.effect === "debuff") {
        if (it.cursed) {
          // 呪い：自分に攻撃力半減・防御力半減デバフ50ターン
          if (!isStatusImmune(p, ml)) {
            p.atkDebuffTurns = Math.max(p.atkDebuffTurns || 0, 50);
            p.defDebuffTurns = Math.max(p.defDebuffTurns || 0, 50);
            ml.push("呪いの力が自分に降り注いだ！50ターン攻撃力・防御力が半減する！【呪】");
          }
        } else {
          const _dbTgts = dg.monsters.filter((m) => !m.isPlayerClone && monsterBodyCells(m).some((c) => dg.visible[c.y]?.[c.x]));
          if (_dbTgts.length === 0) { ml.push("視界に敵はいない。"); }
          else {
            for (const _m of _dbTgts) {
              if (skipDodgemoleScroll(_m, ml, "解除の効果")) continue;
              if (monEffectiveMagicImmune(_m)) { ml.push(`魔法は${_m.name}に効かない！`); continue; }
            if (monReflectsMagic(_m)) {
                if (consumeBarrier(p, ml)) continue;
                // 反射：自分に攻撃力半減・防御力半減デバフ
                if (!isStatusImmune(p, ml)) {
                  p.atkDebuffTurns = Math.max(p.atkDebuffTurns || 0, 50);
                  p.defDebuffTurns = Math.max(p.defDebuffTurns || 0, 50);
                  ml.push(`${_m.name}が解除魔法を跳ね返した！自分に攻撃力・防御力半減デバフ！`);
                }
                continue;
              }
              if (consumeBarrier(_m, ml)) continue;
              let _removed = [];
              if (_m.atkBuffed) { const _amt = typeof _m.atkBuffed === "number" ? _m.atkBuffed : 3; _m.atk = Math.max(1, _m.atk - _amt); _m.atkBuffed = false; _removed.push("攻撃バフ"); }
              if (clearArmorBreathBuff(_m) > 0) _removed.push("ロックアーマー");
              if (clearDiamondWeaponBuff(_m) > 0) _removed.push("ダイヤモンドウエポン");
              if (_m._enraged) {
                _m._enraged = false;
                _m._enragedDispelled = true;
                _m.maxAttacks = _m._preEnrageMaxAttacks ?? (_m.baseKind === "boss_infernoking" ? 2 : 1);
                delete _m._preEnrageMaxAttacks;
                _removed.push("激昂");
              }
              if ((_m.hasteTurns || 0) > 0) { _m.hasteTurns = 0; _removed.push("加速"); }
              // overBoost強化を解除
              if (_m.overBoost) {
                _m.atk = _m._baseAtk ?? _m.atk;
                _m.exp = _m._baseExp ?? _m.exp;
                delete _m.overBoost; delete _m._baseAtk; delete _m._baseExp;
                _removed.push("強化");
              }
              // 元から倍速なら等速に戻す
              if ((_m.speed || 1) > 1) { _m.speed = 1; _removed.push("倍速→等速"); }
              if (it.blessed && !isStatusImmune(_m, ml, _m.name) && !blockLargeMonsterStatus(_m, "debuff", ml)) {
                // 祝福：攻撃力・防御力を通常敵50行動、ボス10行動半減
                const _halfTurns = monsterStatusTurns(50, _m);
                if (_m._debuffOrigAtk === undefined) { _m._debuffOrigAtk = _m.atk; _m.atk = Math.max(1, Math.floor(_m.atk / 2)); }
                if (_m._debuffOrigDef === undefined) { _m._debuffOrigDef = _m.def; _m.def = Math.max(0, Math.floor(_m.def / 2)); }
                _m.debuffAtkHalfTurns = _halfTurns;
                _m.debuffDefHalfTurns = _halfTurns;
                startLargeMonsterStatusCooldown(_m, "debuff");
                _removed.push(`攻撃力・防御力半減${_halfTurns}T`);
              }
              if (_removed.length > 0) ml.push(`${_m.name}のバフが解除された！(${_removed.join("、")})${it.blessed ? "【祝】" : ""}`);
              else ml.push(`${_m.name}に解除するバフはなかった。${it.blessed ? "【祝】" : ""}`);
            }
          }
        }
      } else if (it.effect === "break_wall") {
        if (it.cursed) {
          // 呪い：周囲8マスを壊せる壁に（端は変更しない）。生き物・道具・設備の扱いは呪われた穴掘りの杖に合わせる
          let _bwCount = 0;
          for (const [_dx, _dy] of [[-1,-1],[0,-1],[1,-1],[-1,0],[1,0],[-1,1],[0,1],[1,1]]) {
            const _wx = p.x + _dx, _wy = p.y + _dy;
            if (_wx <= 0 || _wx >= MW - 1 || _wy <= 0 || _wy >= MH - 1) continue;
            const _tile = dg.map[_wy][_wx];
            if (_tile !== T.FLOOR && _tile !== T.WATER) continue;
            const _creature = dg.monsters?.find((mon) => monsterOccupiesCell(mon, _wx, _wy));
            if (_creature) {
              /* 生き物がいるマスは壁にせず、壁の魔法でダメージを与える */
              installMonsterHpHook(_creature);
              wakeIfDormant(_creature, ml);
              if (monEffectiveMagicImmune(_creature)) {
                ml.push(`魔法は${_creature.name}に効かない！`);
              } else if (!consumeBarrier(_creature, ml)) {
                const _dmg = multiplyMagicDamage(rng(5, 15), p?.weapon, _creature, dg);
                _creature.hp -= _dmg;
                resolveParalysisHit(_creature, ml);
                ml.push(`壁の魔法が${_creature.name}に${_dmg}ダメージ！`);
                if (_creature.hp <= 0) {
                  killMonster(_creature, dg, p, ml, lu);
                } else {
                  if (_creature.type === "shopkeeper") markWanderingNpcHostile(_creature, dg, p, ml);
                }
              }
              continue;
            }
            /* 床の道具は壁の中に残す。壁を掘れば通常どおり拾える */
            for (const _fi of dg.items || []) {
              if (_fi.x === _wx && _fi.y === _wy) _fi.wallEmbedded = true;
            }
            if (_tile === T.WATER) ml.push("水が壁に潰されて消えた！");
            if (dg.springs?.some((s) => s.x === _wx && s.y === _wy)) {
              dg.springs = dg.springs.filter((s) => s.x !== _wx || s.y !== _wy);
              ml.push("泉が壁に潰されて消えた！");
            }
            if (dg.bigboxes?.some((b) => b.x === _wx && b.y === _wy)) {
              dg.bigboxes = dg.bigboxes.filter((b) => b.x !== _wx || b.y !== _wy);
              ml.push("大箱が壁に潰されて消えた！");
            }
            const _gacha = (dg.gachaMachines || []).filter((g) => g.x === _wx && g.y === _wy);
            if (_gacha.length) {
              for (const _gm of _gacha) {
                if (_gm.shopId != null) declareShopTheft(p, dg, ml, { forceAll: true, message: "店内のガチャマシーンを壁で潰した！泥棒扱いになった！" });
              }
              dg.gachaMachines = dg.gachaMachines.filter((g) => g.x !== _wx || g.y !== _wy);
              ml.push("ガチャマシーンが壁に潰されて消えた！");
            }
            for (const _altar of [...(dg.altars || [])].filter((a) => a.x === _wx && a.y === _wy)) {
              breakAltar(_altar, dg, ml, p, p, lu);
            }
            const _statue = dg.statues?.find((s) => s.x === _wx && s.y === _wy);
            if (_statue) {
              hitStatueWithAction(dg, _wx, _wy, p, ml, lu, p.depth || 1, {
                spawnItem: false, spawnMonster: false,
                breakMessage: "石像が壁に押し潰された！",
                itemDeps: getFixtureItemDeps(),
              });
            }
            const _pcs = (dg.pentacles || []).filter((pc) => pc.x === _wx && pc.y === _wy);
            if (_pcs.length) {
              const _pairIds = new Set(_pcs.filter((pc) => pc.kind === "fixed_portal").map((pc) => pc.pairId).filter(Boolean));
              dg.pentacles = dg.pentacles.filter((pc) => (pc.x !== _wx || pc.y !== _wy) && !(pc.kind === "fixed_portal" && _pairIds.has(pc.pairId)));
              ml.push("魔方陣が壁に潰されて消えた！");
            }
            if (dg.vents?.some((v) => v.x === _wx && v.y === _wy)) {
              dg.vents = dg.vents.filter((v) => v.x !== _wx || v.y !== _wy);
              ml.push("風穴が壁に潰されて消えた！");
            }
            if (dg.dimensionalVaults?.some((v) => v.x === _wx && v.y === _wy)) {
              dg.dimensionalVaults = dg.dimensionalVaults.filter((v) => v.x !== _wx || v.y !== _wy);
              ml.push("次元宝物庫が壁に潰されて消えた！");
            }
            if (dg.oilyTiles?.some((t) => t.x === _wx && t.y === _wy)) {
              dg.oilyTiles = dg.oilyTiles.filter((t) => t.x !== _wx || t.y !== _wy);
              ml.push("油床が壁に潰されて消えた！");
            }
            dg.map[_wy][_wx] = T.BWALL;
            _bwCount++;
          }
          ml.push(_bwCount > 0 ? `周囲が壁に変わった！(${_bwCount}マス)【呪】` : "周囲に床がなかった。【呪】");
        } else {
          let _bwCount = 0;
          if (it.blessed) {
            /* 祝福：外周壁を残してフロア内の壁をすべて壊す */
            for (let _by2 = 1; _by2 < MH - 1; _by2++) {
              for (let _bx2 = 1; _bx2 < MW - 1; _bx2++) {
                if (dg.map[_by2][_bx2] === T.WALL || dg.map[_by2][_bx2] === T.BWALL) {
                  dg.map[_by2][_bx2] = T.FLOOR; _bwCount++;
                  for (const _wi of dg.items || []) {
                    if (_wi.x === _bx2 && _wi.y === _by2 && _wi.wallEmbedded) uncoverWallEmbeddedItem(_wi, dg, p);
                  }
                }
              }
            }
          } else {
            /* 通常：プレイヤーを中心に半径10マス */
            const _bwRadius = 10;
            for (let _by2 = p.y - _bwRadius; _by2 <= p.y + _bwRadius; _by2++) {
              for (let _bx2 = p.x - _bwRadius; _bx2 <= p.x + _bwRadius; _bx2++) {
                if (_bx2 <= 0 || _bx2 >= MW - 1 || _by2 <= 0 || _by2 >= MH - 1) continue;
                if (_bx2 === p.x && _by2 === p.y) continue;
                if (dg.map[_by2][_bx2] === T.WALL || dg.map[_by2][_bx2] === T.BWALL) {
                  dg.map[_by2][_bx2] = T.FLOOR; _bwCount++;
                  for (const _wi of dg.items || []) {
                    if (_wi.x === _bx2 && _wi.y === _by2 && _wi.wallEmbedded) uncoverWallEmbeddedItem(_wi, dg, p);
                  }
                }
              }
            }
          }
          ml.push(_bwCount > 0 ? `壁が崩れた！(${_bwCount}マス)${it.blessed ? "【祝】" : ""}` : "周囲に壊せる壁はなかった。");
        }
      } else if (it.effect === "bind") {
        if (it.cursed) {
          // 呪い：自分が20ターン金縛り
          if ((p.statusImmune || 0) > 0) ml.push("金縛りの呪いが自分を襲った！状態防止中のため効かなかった！【呪】");
          else if (hasAbility(p.armor, "paralyze_proof")) ml.push("金縛りの呪いが自分を襲った！しかし防具が防いだ！(耐金縛り)【呪】");
          else { const _pt = statusTurns("paralyze", { kind: "player" }); applyPlayerParalyze(p, _pt, { mode: "add" }); ml.push(`金縛りの呪いが自分を襲った！${_pt}ターン体が動かない！【呪】`); }
        } else {
          const _btTgts = it.blessed
            ? dg.monsters.filter((m) => !m.isPlayerClone && monsterBodyCells(m).some((c) => dg.visible[c.y]?.[c.x]))
            : dg.monsters.filter((m) => !m.isPlayerClone && monsterBodyCells(m).some((c) => Math.abs(c.x - p.x) <= 1 && Math.abs(c.y - p.y) <= 1));
          if (_btTgts.length === 0) { ml.push(it.blessed ? "視界に敵はいない。" : "周囲に敵はいない。"); }
          else {
            for (const _m of _btTgts) {
              if (skipDodgemoleScroll(_m, ml, "金縛りの効果")) continue;
              if (monEffectiveMagicImmune(_m)) { ml.push(`魔法は${_m.name}に効かない！`); continue; }
            if (monReflectsMagic(_m)) {
                if (consumeBarrier(p, ml)) continue;
                if ((p.statusImmune || 0) > 0) { ml.push(`${_m.name}が金縛りを跳ね返したが、状態防止中のため効かなかった！`); continue; }
                if (hasAbility(p.armor, "paralyze_proof")) { ml.push(`${_m.name}が金縛りを跳ね返したが、防具が防いだ！`); continue; }
                const _rt = statusTurns("paralyze", { kind: "player" }); applyPlayerParalyze(p, _rt, { mode: "add" });
                ml.push(`${_m.name}が金縛りを跳ね返した！${_rt}ターン体が動かない！`); continue;
              }
              if (consumeBarrier(_m, ml)) continue;
              if ((_m.statusImmune || 0) > 0) { ml.push(`${_m.name}には効かなかった！(状態防止中)`); continue; }
              if (blockLargeMonsterStatus(_m, "paralyze", ml)) continue;
              startLargeMonsterStatusCooldown(_m, "paralyze");
              const _pt = applyMonsterParalyze(_m, { blessed: !!it.blessed, ml: null });
              ml.push(`${_m.name}が金縛りになった！${_m.isBoss ? `(${_pt}ターン)` : "(永続・被弾で解除)"}${it.blessed ? "【祝】" : ""}`);
            }
          }
        }
      } else if (it.effect === "identify") {
        if (it.blessed) {
          // 全アイテム完全識別（武器・防具・食料の祝呪も含む）
          for (const _ii of p.inventory) {
            if (_ii._hitokuibako) {
              identifyHitokuibakoItem(_ii);
              continue;
            }
            const _k = getIdentKey(_ii);
            if (_k) { const _wasU = !sr.current.ident.has(_k); sr.current.ident.add(_k); _ii.fullIdent = true; _ii.bcKnown = true; if (_wasU) trackItem(_ii); }
            else if (isBcInstanceType(_ii) || isUnverifiedHitokuItem(_ii)) { _ii.fullIdent = true; _ii.bcKnown = true; }
          }
          if (_scrollFootBb && !_scrollFootBb.revealed) { markBigboxKindIdentified(sr.current, _scrollFootBb); _scrollFootBb.revealed = true; trackBigbox(_scrollFootBb); ml.push(`大箱「${_scrollFootBb.name}」の正体が明らかになった！`); }
          ml.push("全てのアイテムが識別された！");
        } else if (it.cursed && it.bcKnown) {
          // 呪いが判明している場合のみ未識別化
          const _targets = p.inventory.filter(_ii => {
            if (isBcInstanceType(_ii)) return _ii.fullIdent || _ii.bcKnown;
            const _k = getIdentKey(_ii); return _k && sr.current.ident.has(_k);
          });
          const _bbNeedUnident = _scrollFootBb && (isBigboxKindIdentified(_scrollFootBb, sr.current) || !!_scrollFootBb.revealed);
          if (_targets.length === 0 && !_bbNeedUnident) {
            ml.push("未識別に戻せるアイテムがない。【呪】");
          } else {
            setMsgs((prev) => [...prev.slice(-80), ...ml, "どのアイテムの識別を解除する？【呪】"]);
            setIdentifyMode({ mode: 'unidentify', wasUnknown: false, bbFootId: _scrollFootBb?.id, autoSelect: _hypnosisAutoSelect });
            setShowInv(false); setSelIdx(null); setShowDesc(null);
            sr.current = { ...sr.current }; setGs({ ...sr.current });
            return;
          }
        } else {
          // 通常、または祝呪未識別（呪われていてもプレイヤーにはわからない）
          const _targets = p.inventory.filter(_ii => {
            if (_ii._hitokuibako) return !_ii._hitokuibako.identified;
            if (isBcInstanceType(_ii)) return !_ii.fullIdent && !_ii.bcKnown;
            if (isUnverifiedHitokuItem(_ii)) return true;
            const _k = getIdentKey(_ii); return !!_k && (!sr.current.ident.has(_k) || (!_ii.fullIdent && !_ii.bcKnown));
          });
          const _bbNeedIdent = _scrollFootBb && (_wasUnknown || !isBigboxKindIdentified(_scrollFootBb, sr.current));
          if (_targets.length === 0 && !_bbNeedIdent) {
            ml.push("未識別のアイテムがない。");
          } else {
            { const _rp = (_wasUnknown && _revFake && _revFake !== _revReal) ? [`${_revFake}は${_revReal}だった！`] : [];
              setMsgs((prev) => [...prev.slice(-80), ..._rp, ...ml, _wasUnknown ? "どのアイテムを選びますか？" : "識別するアイテムを選んでください。"]); }
            setIdentifyMode({ mode: 'identify', wasUnknown: _wasUnknown, bbFootId: _scrollFootBb?.id, autoSelect: _hypnosisAutoSelect, cursed: it.cursed || false });
            setShowInv(false); setSelIdx(null); setShowDesc(null);
            sr.current = { ...sr.current }; setGs({ ...sr.current });
            return;
          }
        }
      } else if (it.effect === "duplicate") {
        // ここに到達するのは「アイテムなし」または「魔封じ」の場合のみ
        const _dupTargets = p.inventory.filter((_ii) => _ii.type !== "gold");
        if (_dupTargets.length === 0) {
          ml.push("複製できるアイテムがない。");
        }
        /* 魔封じ時は魔法封印メッセージが ml に入っているので何もしない */
      } else if (it.effect === "monster_house") {
        applyMonsterScroll(dg, p, ml, { blessed: !!it.blessed, cursed: !!it.cursed });
        refreshFOV(dg, p);
      } else if (it.effect === "bubble_gold") {
        applyBubbleGoldScroll(p, ml, { blessed: !!it.blessed, cursed: !!it.cursed });
      } else if (it.effect === "bigbox_summon") {
        const _bbt = pickBigboxType({ blessed: !!it.blessed, cursed: !!it.cursed });
        const _pos = findBigboxSummonPosition(dg, p);
        if (!_pos) {
          ml.push("大箱を置ける場所がない。巻物は消えた。");
        } else {
          const _bb = {
            id: uid(),
            x: _pos.x,
            y: _pos.y,
            tile: TI.BIGBOX,
            kind: _bbt.kind,
            name: _bbt.name,
            capacity: _bbt.cap(),
            contents: [],
          };
          (dg.bigboxes || (dg.bigboxes = [])).push(_bb);
          const _where = _pos.x === p.x && _pos.y === p.y ? "足元" : "近く";
          ml.push(`${bbDisplayName(_bb, sr.current)}が${_where}に現れた！${it.blessed ? "【祝】" : it.cursed ? "【呪】" : ""}`);
        }
      } else if (it.effect === "summon") {
        // 召喚の巻物
        if (it.cursed) {
          // 呪い：同じ部屋の敵を別の部屋に飛ばす
          const _tpBlocked = dg.pentacles?.some(pc => pc.kind === "teleport_trap" && pc.cursed);
          const _sumRoom = findRoom(dg.rooms, p.x, p.y);
          const _inRoom = _sumRoom
            ? dg.monsters.filter((m) => findRoom(dg.rooms, m.x, m.y) === _sumRoom)
            : [];
          if (_tpBlocked) {
            ml.push("呪われたテレポートの魔方陣に阻まれて呪いの召喚は無効化された！【呪】");
          } else if (_inRoom.length === 0) {
            ml.push("部屋に敵がいないのに呪いが発動した…【呪】");
          } else {
            const _otherRooms = dg.rooms.filter((r) => r !== _sumRoom);
            let _teleportedCount = 0;
            let _reflectedToPlayer = false;
            for (const _sm of _inRoom) {
              if (skipDodgemoleScroll(_sm, ml, "召喚の呪い")) continue;
              if (monEffectiveMagicImmune(_sm)) { ml.push(`魔法は${_sm.name}に効かない！`); continue; }
              if (monReflectsMagic(_sm)) { ml.push(`${_sm.name}が呪いの召喚を跳ね返した！`); _reflectedToPlayer = true; continue; }
              if (consumeBarrier(_sm, ml)) continue;
              const _tr = pick(_otherRooms);
              if (!_tr) continue;
              for (let _att = 0; _att < 20; _att++) {
                const _tx = rng(_tr.x + 1, _tr.x + _tr.w - 2);
                const _ty = rng(_tr.y + 1, _tr.y + _tr.h - 2);
                if (dg.map[_ty]?.[_tx] === T.FLOOR && !dg.monsters.some((m) => monsterOccupiesCell(m, _tx, _ty)) && (_tx !== p.x || _ty !== p.y)) {
                  _sm.x = _tx; _sm.y = _ty; _sm.aware = false; _teleportedCount++; break;
                }
              }
            }
            if (_teleportedCount > 0) ml.push(`${_teleportedCount}体の敵が別の部屋へ飛んだ！【呪】`);
            if (_reflectedToPlayer && _otherRooms.length > 0) {
              const _ptr = pick(_otherRooms);
              for (let _att = 0; _att < 20; _att++) {
                const _ptx = rng(_ptr.x + 1, _ptr.x + _ptr.w - 2);
                const _pty = rng(_ptr.y + 1, _ptr.y + _ptr.h - 2);
                if (dg.map[_pty]?.[_ptx] === T.FLOOR && !dg.monsters.some((m) => monsterOccupiesCell(m, _ptx, _pty))) {
                  const _tpFromX = p.x, _tpFromY = p.y;
                  p.x = _ptx; p.y = _pty;
                  pushPlayerTeleportAnim(_tpFromX, _tpFromY, p.x, p.y);
                  if ((p.immobileTurns || 0) > 0) { p.immobileTurns = 0; ml.push("テレポートして移動封じが解けた！"); }
                  ml.push("反射によって自分が別の部屋へ飛ばされた！");
                  break;
                }
              }
            }
          }
        } else {
          // 通常4体、祝福8体召喚
          const _sumCount = it.blessed ? 8 : 4;
          let _spawned = 0;
          _spawned = spawnMonsters(dg, _sumCount, p.depth - 1, p.x, p.y, p, { aware: !!it.blessed });
          ml.push(it.blessed ? `${_spawned}体の敵に囲まれた！【祝】` : `${_spawned}体の敵が召喚された！`);
        }
      } else if (it.effect === "trap_scatter") {
        // 罠の巻物
        if (it.cursed) {
          removeTraps(dg, dg.traps.filter(t => !t.permanent), ml, { message: "罠の巻物を読んだ！フロア内の全ての罠が消えた！【呪】", p });
        } else {
          const _tCount = it.blessed ? rng(16, 30) : rng(8, 15);
          let _placed = 0;
          for (let _ti = 0; _ti < _tCount * 3 && _placed < _tCount; _ti++) {
            const _tr = dg.rooms[rng(0, dg.rooms.length - 1)];
            const _tx = rng(_tr.x, _tr.x + _tr.w - 1);
            const _ty = rng(_tr.y, _tr.y + _tr.h - 1);
            if (isFloorOccupancyBlocked(dg, _tx, _ty, { p })) continue;
            const _td = pickTrap();
            dg.traps.push(createTrapInstance(_td, { id: uid(), x: _tx, y: _ty, revealed: false }));
            _placed++;
          }
          ml.push(it.blessed
            ? `罠の巻物を読んだ！大量の罠がフロアに出現した！(${_placed}個)【祝】`
            : `罠の巻物を読んだ！罠がフロアに出現した！(${_placed}個)`);
        }
      } else if (it.effect === "expand_inv") {
        // 収納上手の巻物
        const _curMax = p.maxInventory || 30;
        if (it.cursed) {
          const _loss = rng(1, 3);
          const _newMax = Math.max(10, _curMax - _loss);
          const _actual = _curMax - _newMax;
          p.maxInventory = _newMax;
          // 超過分のアイテムを足元に落とす
          if (p.inventory.length > _newMax) {
            const _excess = p.inventory.splice(_newMax);
            const _fts = new Set();
            for (const _ei of _excess) {
              _forceUnequip(p, _ei);
              placeItemAt(dg, p.x, p.y, _ei, ml, _fts, 0, p);
            }
            ml.push(`最大所持数が${_actual}減った…(${_curMax}→${_newMax}) 超過分が落ちた！【呪】`);
          } else {
            ml.push(`最大所持数が${_actual}減った…(${_curMax}→${_newMax})【呪】`);
          }
        } else {
          const _gain = it.blessed ? rng(2, 6) : rng(1, 3);
          p.maxInventory = _curMax + _gain;
          ml.push(it.blessed
            ? `収納が上手くなった！最大所持数が${_gain}増えた！(${_curMax}→${p.maxInventory})【祝】`
            : `収納が上手くなった！最大所持数が${_gain}増えた！(${_curMax}→${p.maxInventory})`);
        }
      }
    } else if (it.type === "pen") {
      if ((it.charges || 0) <= 0) {
        ml.push(`${dnameRef(it)}のインクが尽きている。充填の大箱で補充できる。`);
        endTurn(sr.current, p, ml);
        setMsgs((prev) => [...prev.slice(-80), ...ml]);
        setSelIdx(null); setShowDesc(null); setShowInv(false);
        sr.current = { ...sr.current }; setGs({ ...sr.current });
        return;
      }
      const _exPen = dg.pentacles?.find((pc) => pc.x === p.x && pc.y === p.y);
      const _penBlocked =
        dg.map[p.y][p.x] === T.WALL ||
        dg.map[p.y][p.x] === T.BWALL ||
        dg.items.some((gi) => gi.x === p.x && gi.y === p.y) ||
        dg.traps.some((tr) => tr.x === p.x && tr.y === p.y) ||
        dg.springs?.some((s) => s.x === p.x && s.y === p.y) ||
        dg.bigboxes?.some((b) => b.x === p.x && b.y === p.y) ||
        dg.oilyTiles?.some((t) => t.x === p.x && t.y === p.y) ||
        dg.statues?.some((s) => s.x === p.x && s.y === p.y) ||
        dg.map[p.y][p.x] === T.SD ||
        dg.map[p.y][p.x] === T.SU ||
        dg.map[p.y][p.x] === T.WATER;
      if (_exPen) {
        ml.push(`すでに${_exPen.name}がある。`);
      } else if (_penBlocked) {
        ml.push("足元に別のものがあって魔方陣を描けない。");
      } else {
        dg.pentacles = dg.pentacles || [];
        const _isBlessed = it.blessed || false;
        const _isCursed = it.cursed || false;
        const _penIK = getIdentKey(it); // "n:sanctuary" etc
        const _penIsIdent = !_penIK || sr.current.ident.has(_penIK);
        const _bcPrefix = _isBlessed ? "祝福された" : _isCursed ? "呪われた" : "";
        let _pName;
        if (_penIsIdent) {
          const _baseName =
            it.effect === "sanctuary"      ? "聖域の魔方陣" :
            it.effect === "vulnerability"  ? "脆弱の魔方陣" :
            it.effect === "magic_seal"     ? "魔封じの魔方陣" :
            it.effect === "thunder_trap"   ? "雷の魔方陣" :
            it.effect === "farcast"        ? "遠投の魔方陣" :
            it.effect === "light"          ? "明かりの魔方陣" :
            it.effect === "teleport_trap"  ? "テレポートの魔方陣" :
            it.effect === "trap_gen"       ? "罠の魔方陣" :
            it.effect === "stone_throw"    ? "石飛ばしの魔方陣" :
            it.effect === "knockback_aura" ? "吹き飛ばしの魔方陣" :
            it.effect === "explosion"      ? "爆発の魔方陣" :
            it.effect === "plain"          ? "無の魔方陣" :
            it.effect === "gravity"        ? "重力の魔方陣" :
            it.effect === "dodge"          ? "みかわしの魔方陣" :
            it.effect === "equal_speed"    ? "等速の魔方陣" :
            it.effect === "heal_aura"      ? "回復の魔方陣" :
            it.effect === "revival"        ? "復活の魔方陣" :
            it.effect === "decoy"          ? "囮の魔方陣" :
            it.effect === "portal"         ? "ポータルの魔方陣" :
            it.effect === "gold"           ? "黄金の魔方陣" : "魔方陣";
          _pName = _bcPrefix + _baseName;
        } else {
          const _nick = sr.current.nicknames?.[_penIK];
          let _circleBase;
          if (_nick) {
            _circleBase = `${_nick}の魔方陣`;
          } else {
            const _fake = sr.current.fakeNames?.[_penIK] ?? it.name;
            _circleBase = _fake.replace(/ペン$/, '魔方陣'); // "朱色のペン"→"朱色の魔方陣"
          }
          _pName = _bcPrefix ? `${_bcPrefix}${_circleBase}` : _circleBase;
        }
        dg.pentacles.push({ x: p.x, y: p.y, kind: it.effect, name: _pName, blessed: _isBlessed, cursed: _isCursed, ...(it.effect === "stone_throw" ? { stoneAmmo: rng(6, 12) } : {}), ...(!_penIsIdent && _penIK ? { penIK: _penIK } : {}) });
        it.charges = (it.charges || 1) - 1;
        if (it.charges <= 0) {
          ml.push(`足元に${_pName}を描いた！ペンのインクが尽きた。(充填の大箱で補充できる)`);
        } else {
          ml.push(`足元に${_pName}を描いた！(残り${it.charges}回)`);
        }
        /* ポータルの魔方陣：描画順サイクルに参加（呪いはサイクル外でランダムTP） */
        if (it.effect === "portal" && !_isCursed) {
          const _newPortal = dg.pentacles[dg.pentacles.length - 1];
          sr.current._portalDrawCount = (sr.current._portalDrawCount || 0) + 1;
          _newPortal.drawOrder = sr.current._portalDrawCount;
          _newPortal.floor = p.depth;
          /* 同フロア + 別フロアの祝福経由で繋がるポータルを集計 */
          let _connected = dg.pentacles.filter(pc =>
            pc !== _newPortal && pc.kind === "portal" && !pc.cursed
          ).length;
          if (sr.current.floors) {
            for (const _fdg of Object.values(sr.current.floors)) {
              if (!_fdg.pentacles) continue;
              for (const _pc of _fdg.pentacles) {
                if (_pc.kind !== "portal" || _pc.cursed) continue;
                if (_isBlessed && _pc.blessed) _connected++;
              }
            }
          }
          if (_connected > 0) {
            ml.push(`ポータルのサイクルに繋がった！(${_connected + 1}個目)`);
          }
        }
        /* 呪われた聖域の魔方陣：描いた直後に隣のマスに弾き出される */
        if (it.effect === "sanctuary" && _isCursed) {
          const _dirs = [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]];
          let _pushed = false;
          for (const [_pdx, _pdy] of _dirs) {
            const _px = p.x + _pdx, _py = p.y + _pdy;
            if (_px >= 0 && _px < MW && _py >= 0 && _py < MH && dg.map[_py][_px] !== T.WALL && dg.map[_py][_px] !== T.BWALL &&
                !dg.monsters.some(m => monsterOccupiesCell(m, _px, _py)) &&
                !dg.pentacles.some(pc => pc.kind === "sanctuary" && pc.cursed && pc.x === _px && pc.y === _py)) {
              const _pushFromX = p.x, _pushFromY = p.y;
              p.x = _px; p.y = _py;
              pushPlayerKnockbackAnim(_pushFromX, _pushFromY, p.x, p.y, _pdx, _pdy);
              ml.push("呪われた魔方陣に弾き出された！");
              _pushed = true;
              break;
            }
          }
          if (!_pushed) ml.push("逃げ場がない！");
        }
        /* テレポートの魔方陣：描いた瞬間に即テレポート（呪い以外） */
        if (it.effect === "teleport_trap" && !_isCursed) {
          const _ptpDst = randomPlayerTeleportDest(dg, p.x, p.y);
          if (_ptpDst) {
            const _tpFromX = p.x, _tpFromY = p.y;
            p.x = _ptpDst.x; p.y = _ptpDst.y;
            pushPlayerTeleportAnim(_tpFromX, _tpFromY, p.x, p.y);
            if ((p.immobileTurns||0) > 0) { p.immobileTurns = 0; ml.push("テレポートして移動封じが解けた！"); }
            ml.push("魔方陣を描いた瞬間、テレポートした！");
          } else {
            ml.push("テレポート先がなかった！");
          }
        }
        /* 重力の魔方陣：描いた瞬間の即時効果 */
        if (it.effect === "gravity") {
          if (_isCursed) {
            /* 呪い：部屋内の者全員が浮遊状態になる（魔方陣が存在する間は常時適用） */
            ml.push(`${_pName}の呪いが炸裂！部屋内の者が浮遊状態になった！【呪】`);
          } else {
            /* 通常/祝福：水上にいる浮遊系の敵を弾き出す or 即死（水生・水中歩行敵は対象外） */
            const _gravRoom = !_isBlessed ? dg.rooms?.find(r => p.x >= r.x && p.x < r.x + r.w && p.y >= r.y && p.y < r.y + r.h) : null;
            const _isMonsterOnWater = (m) => monsterBodyCells(m).some(c => dg.map[c.y]?.[c.x] === T.WATER || dg.springs?.some(s => s.x === c.x && s.y === c.y));
            const _gravMons = dg.monsters.filter(m => {
              if (m.hp <= 0) return false;
              if (!monEffectiveFloat(m)) return false;
              if (m.waterOnly || monEffectiveWaterWalker(m)) return false;
              if (!_isMonsterOnWater(m)) return false;
              if (_isBlessed) return true;
              return _gravRoom && monsterBodyCells(m).some(c => c.x >= _gravRoom.x && c.x < _gravRoom.x + _gravRoom.w && c.y >= _gravRoom.y && c.y < _gravRoom.y + _gravRoom.h);
            });
            const _canLandSafely = (monster, targetX, targetY) => {
              const cells = monsterBodyCells(monster, targetX, targetY);
              for (const c of cells) {
                if (c.x < 0 || c.x >= MW || c.y < 0 || c.y >= MH) return false;
                const tile = dg.map[c.y]?.[c.x];
                if (tile === T.WALL || tile === T.BWALL || tile === T.WATER) return false;
                if (dg.springs?.some(s => s.x === c.x && s.y === c.y)) return false;
                if (p && c.x === p.x && c.y === p.y) return false;
                if (dg.monsters.some(o => o !== monster && monsterOccupiesCell(o, c.x, c.y))) return false;
              }
              return true;
            };
            for (const _gm of [..._gravMons]) {
              if (_gm.floatTurns) _gm.floatTurns = 0;
              if (_gm.isBoss) {
                _gm._waterEntryDamageTurn = worldTickDamageTurnForCurrentAction(p);
                if (blockLargeMonsterDamage(_gm, p, ml)) continue;
                const _bd = bossInstantDeathDamage(_gm);
                _gm.hp -= _bd;
                wakeIfDormant(_gm, ml);
                resolveParalysisHit(_gm, ml);
                ml.push(`重力の力で${_gm.name}は水没に耐えたが${_bd}ダメージを受けた！`);
                if (_gm.hp <= 0) {
                  killMonster(_gm, dg, p, ml, lu);
                } else {
                  if (_gm.type === "shopkeeper") markWanderingNpcHostile(_gm, dg, p, ml);
                }
              } else {
                ml.push(`重力の力で${_gm.name}は水没した！`);
                _gm.hp = 0;
                killMonster(_gm, dg, p, ml, lu);
              }
            }
          }
        }
      }
    } else if (it.type === "weapon") {
      if (p.weapon === it) {
        if (it.cursed) { ml.push(`${it.name}は呪われていて外せない！泉か強化の巻物で呪いを解こう。`); }
        else { p.weapon = null; ml.push(`${it.name}を外した。`); }
      } else {
        if (p.weapon && p.weapon.cursed) {
          ml.push(`${p.weapon.name}は呪われていて外せない！泉か強化の巻物で呪いを解こう。`);
        } else {
          p.weapon = it;
          it.bcKnown = true;
          ml.push(`${it.name}を装備した。${it.cursed ? "【呪】呪われている！外せなくなった！" : ""}`);
        }
      }
    } else if (it.type === "armor") {
      if (p.armor === it) {
        if (it.cursed) { ml.push(`${it.name}は呪われていて外せない！泉か強化の巻物で呪いを解こう。`); }
        else { p.armor = null; ml.push(`${it.name}を外した。`); }
      } else {
        if (p.armor && p.armor.cursed) {
          ml.push(`${p.armor.name}は呪われていて外せない！泉か強化の巻物で呪いを解こう。`);
        } else {
          p.armor = it;
          it.bcKnown = true;
          ml.push(`${it.name}を装備した。${it.cursed ? "【呪】呪われている！外せなくなった！" : ""}`);
        }
      }
    } else if (it.type === "arrow") {
      if (p.arrow === it) { p.arrow = null; ml.push(`${it.name}を外した。`); }
      else { p.arrow = it; verifyHitokuibakoSafe(it); ml.push(`${it.name}(${it.count}${(it.stone || it.magicStone || it.iceChunk || it.specialProjectile) ? "個" : "本"})を装備した。`); }
    } else if (it.type === "ring") {
      const _wasFullHp = p.hp === p.maxHp;
      const _rdn = (r) => itemDisplayName(r, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames);
      const equipped = (p.rings || []).some(r => r === it);
      if (equipped) {
        if (it.cursed) {
          ml.push(`${_rdn(it)}は呪われていて外せない！泉か強化の巻物で呪いを解こう。`);
        } else {
          _forceUnequip(p, it);
          ml.push(`${_rdn(it)}を外した。`);
        }
      } else {
        if ((p.rings || []).length >= 2) {
          /* 最後に装備した指輪を外して新しいものを装備する */
          const _removed = p.rings[p.rings.length - 1];
          if (_removed.cursed) {
            ml.push(`${_rdn(_removed)}は呪われていて外せない！指輪を装備できなかった。`);
          } else {
            _forceUnequip(p, _removed);
            ml.push(`${_rdn(_removed)}を外した。`);
            if (!p.rings) p.rings = [];
            p.rings.push(it);
            it.bcKnown = true;
            _applyRingHpBonus(p, it, _wasFullHp);
            if (it.effect === "torch_ring") p.visionBonus = (p.visionBonus || 0) + 1;
            ml.push(`${_rdn(it)}を装備した。${it.cursed ? "【呪】呪われている！外せなくなった！" : ""}`);
            if (it.effect === "explode_ring") {
              ml.push("指輪が爆発した！");
              doExplosion(p.x, p.y, dg, p, ml, dnameRef, "爆発の指輪", null, null, false, true);
            }
            if (it.effect === "antidote_ring" && (p.poisoned || (p.poisonedTurns || 0) > 0 || (p.poisonAtkLoss || 0) > 0)) {
              clearPlayerPoison(p);
              ml.push("指輪の力で毒が消えた！攻撃力も回復！");
            }
          }
        } else {
          if (!p.rings) p.rings = [];
          p.rings.push(it);
          it.bcKnown = true;
          _applyRingHpBonus(p, it, _wasFullHp);
          if (it.effect === "torch_ring") p.visionBonus = (p.visionBonus || 0) + 1;
          ml.push(`${_rdn(it)}を装備した。${it.cursed ? "【呪】呪われている！外せなくなった！" : ""}`);
          /* 爆発の指輪：装備時即爆発 */
          if (it.effect === "explode_ring") {
            ml.push("指輪が爆発した！");
            doExplosion(p.x, p.y, dg, p, ml, dnameRef, "爆発の指輪", null, null, false, true);
          }
          /* 毒消しの指輪：装備時に毒を解除 */
          if (it.effect === "antidote_ring" && (p.poisoned || (p.poisonedTurns || 0) > 0 || (p.poisonAtkLoss || 0) > 0)) {
            clearPlayerPoison(p);
            ml.push("指輪の力で毒が消えた！攻撃力も回復！");
          }
        }
      }
    } else if (it.type === "pot") {
      if (it.potEffect === "imprison") {
        if ((p.potConfinedTurns || 0) > 0) {
          ml.push("既に壺の中にいる。");
        } else {
          const _confRes = confinePlayerInImprisonPot(it, p, dg, ml, dnameRef);
          if (_confRes === true) {
            endTurn(sr.current, p, ml);
            setMsgs((prev) => [...prev.slice(-80), ...ml]);
            setSelIdx(null);
            setShowDesc(null);
            setShowInv(false);
            sr.current = { ...sr.current };
            setGs({ ...sr.current });
            return;
          }
        }
      } else {
        if (!it.contents) it.contents = [];
        if (potOccupancyCount(it) >= it.capacity) {
          ml.push(`${itemDisplayName(it, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames)}はいっぱいだ。`);
        } else {
          setPutMode({ potIdx: idx });
          setPutMenuSel(0);
          setPutPage(0);
          setShowInv(false);
          setSelIdx(null);
          setShowDesc(null);
          setMsgs((prev) => [
            ...prev.slice(-80),
            `${itemDisplayName(it, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames)}に入れるアイテムを選んでください...(${potOccupancyCount(it)}/${it.capacity})`,
          ]);
          sr.current = { ...sr.current };
          setGs({ ...sr.current });
          return;
        }
      }
    }
    endTurn(sr.current, p, ml);
    flushUseRevealMessages(setMsgs, setRevealMode, _wasUnknown, _revFake, _revReal, ml);
    setSelIdx(null);
    setShowDesc(null);
    setShowInv(false);
    sr.current = { ...sr.current };
    setGs({ ...sr.current });
  }, [lu, endTurn, chgFloor]);

  /* 催眠術による強制行動。使用操作のある所持品全種別から1つを選ぶ。 */
  const doHypnotizedAction = useCallback(() => {
    const st = sr.current;
    if (!st) return false;
    const { player: p } = st;
    if ((p.hypnosisPending || 0) <= 0) return false;
    if (p.sleepTurns > 0 || (p.sleepInterruptedTurns || 0) > 0 || p.paralyzeTurns > 0 || (p.frozenTurns || 0) > 0 || (p.petrifiedTurns || 0) > 0 || p.slowSkip || (p.potConfinedTurns || 0) > 0) return false;

    const candidates = getHypnosisItemCandidates(p.inventory).filter(({ it }) =>
      (it.type !== "pot" || getHypnosisPotContents(p.inventory, it, p).length > 0) &&
      (it.type !== "food" || (Number(p.hunger) || 0) <= Number(p.maxHunger ?? 100)) &&
      (it.type !== "potion" || (Number(p.hunger) || 0) <= Number(p.maxHunger ?? 100))
    );

    p.hypnosisPending = Math.max(0, (p.hypnosisPending || 0) - 1);
    if (p.hypnosisPending <= 0) delete p.hypnosisPending;
    setShowInv(false);
    setSelIdx(null);
    setShowDesc(null);

    if (candidates.length > 0) {
      const { it, idx } = candidates[Math.floor(Math.random() * candidates.length)];
      const _hypnosisName = itemDisplayName(it, sr.current.fakeNames, sr.current.ident, sr.current.nicknames);
      const _hypnosisVerb = it.type === "food" ? "食べた"
        : it.type === "potion" ? "飲んだ"
          : it.type === "scroll" || it.type === "spellbook" ? "読んだ"
            : it.type === "wand" ? "振った"
              : it.type === "pot" ? "中身を入れた"
                : it.type === "marker" || it.type === "pen" ? "使った"
                  : it.type === "weapon" || it.type === "armor" || it.type === "ring" ? "装備操作をした"
                    : "使った";
      setMsgs((prev) => [
        ...prev.slice(-80),
        "催眠術に操られ、体が勝手に動いた！",
        `催眠術で${_hypnosisName}を${_hypnosisVerb}！`,
      ]);
      if (it.type === "spellbook") doReadSpellbook(idx);
      else if (it.type === "scroll") {
        hypnosisAutoRef.current = { kind: "scroll", idx };
        doUseItem(idx);
        hypnosisAutoRef.current = null;
      }
      else if (it.type === "wand") {
        if ((it.charges ?? 0) > 0) {
          const _dirs = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
          const [dx, dy] = _dirs[Math.floor(Math.random() * _dirs.length)];
          hypnosisAutoRef.current = { kind: "wand", idx, dx, dy };
        }
        doWaveWand(idx);
      }
      else if (it.type === "marker") doUseMarkerRef.current?.(idx, { autoSelect: true });
      else if (it.type === "pot") {
        const _contents = getHypnosisPotContents(p.inventory, it, p);
        const _content = _contents[Math.floor(Math.random() * _contents.length)];
        if (_content) {
          /* 催眠時は投入画面を開かず、壺と中身を直接既存の投入処理へ渡す。 */
          doPutItem(_content.idx, { potIdx: idx, hypnosis: true });
        }
      } else doUseItem(idx);
      return true;
    }

    /* 所持品がない場合も、催眠で1ターンを無駄にする。 */
    const ml = installPlayerHpMessageHook([], p);
    ml.push("催眠術に操られたが、実行できる行動がなかった！");
    endTurn(st, p, ml);
    setMsgs((prev) => [...prev.slice(-80), ...ml]);
    sr.current = { ...st };
    setGs({ ...st });
    return true;
  }, [doUseItem, endTurn]);

  const doDropItem = useCallback((idx) => {
    if (!sr.current) return;
    const { player: p, dungeon: dg } = sr.current;
    if (cannotActWithItems(p)) return;
    const it = p.inventory[idx];
    if (!it) return;
    if (it.noDrop) {
      setMsgs((prev) => [...prev.slice(-80), `${it.name}は置けない！`]);
      return;
    }
    const _isEquipped = p.weapon === it || p.armor === it || p.arrow === it || (p.rings || []).includes(it);
    if (_isEquipped && it.cursed) {
      setMsgs((prev) => [...prev.slice(-80), "呪われているので外せない！"]);
      return;
    }
    _forceUnequip(p, it);
    p.inventory.splice(idx, 1);
    const ml = installPlayerHpMessageHook([], p),
      ft = new Set();
    const _allShopsDrop = getShops(dg);
    const _itemShopDrop = _allShopsDrop.find(s => s.id === it._shopId) || _allShopsDrop.find(s => s.unpaidTotal > 0);
    const prevDebt = _itemShopDrop?.unpaidTotal ?? 0;
    /* 返却前に使用分コストを算出（チャージ・矢本数。placeItemAt が書き換える前） */
    const _chargeCost = getShopUsedCost(it);
    /* 足元に泉があればアイテムを泉に落とす */
    const _dropSpr = dg.springs?.find((s) => s.x === p.x && s.y === p.y);
    let springWish = false;
    if (_dropSpr) {
      springWish = soakItemIntoSpring(_dropSpr, it, ml, dg, dnameRef, p, { allowWish: true }).wish;
    } else {
      let _dr;
      withPitfallBag(() => { _dr = placeItemAt(dg, p.x, p.y, it, ml, ft, 0, p); });
      if (_dr === "pitfall_player") {
        const _nd = chgFloor(p, 1, true);
        if (_nd) {
          sr.current.dungeon = _nd;
          ml.push(`地下${p.depth}階に落ちた！`);
          spawnFlockStalker(sr.current, p, _nd, ml, 1);
        }
      }
    }
    if (it.shopPrice != null && _itemShopDrop && _itemShopDrop.unpaidTotal < prevDebt && _itemShopDrop.unpaidTotal > 0) {
      const _nm = itemDisplayName(it, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames);
      if (_chargeCost > 0) {
        ml.push(`${_nm}を戻した。使用分${_chargeCost}Gが請求された！（未払い残高：${_itemShopDrop.unpaidTotal}G）`);
      } else {
        ml.push(`${_nm}を戻した。（残り${_itemShopDrop.unpaidTotal}G）`);
      }
    }
    if (ml.length === 0) {
      let _dropLbl = itemDisplayName(it, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames);
      if (it.type === "weapon") {
        if (isEquipmentPlusKnown(it)) {
          if (it.plus) _dropLbl += (it.plus > 0 ? "+" : "") + it.plus;
          _dropLbl += ` (攻+${it.atk + (it.plus || 0)})`;
        }
      } else if (it.type === "armor") {
        if (isEquipmentPlusKnown(it)) {
          if (it.plus) _dropLbl += (it.plus > 0 ? "+" : "") + it.plus;
          _dropLbl += ` (防+${it.def + (it.plus || 0)})`;
        }
      } else if (it.type === "arrow") {
        _dropLbl += `(${it.count}${it.stone || it.magicStone || it.iceChunk || it.specialProjectile ? "個" : "本"})`;
      } else if (it.type === "gold") {
        _dropLbl = `${it.value}枚の金貨`;
      }
      ml.push(`${_dropLbl}${_itemPickupSuffix(it, sr.current?.ident)}を置いた。`);
    }
    if (!springWish) endTurn(sr.current, p, ml);
    setMsgs((prev) => [...prev.slice(-80), ...ml]);
    setSelIdx(null);
    setShowDesc(null);
    if (!dropModeRef.current) {
      setShowInv(false);
    }
    sr.current = { ...sr.current };
    setGs({ ...sr.current });
    if (springWish) setWishMode(makeSpringWishMode(_dropSpr, dg));
  }, [endTurn]);
  const doSwapItem = useCallback((idx) => {
    if (!sr.current) return;
    const { player: p, dungeon: dg } = sr.current;
    if (cannotActWithItems(p)) return;
    const it = p.inventory[idx];
    if (!it) return;
    if (it.noDrop) {
      setMsgs((prev) => [...prev.slice(-80), `${it.name}は置けない！`]);
      return;
    }
    const _isEquipped = p.weapon === it || p.armor === it || p.arrow === it || (p.rings || []).includes(it);
    if (_isEquipped && it.cursed) {
      setMsgs((prev) => [...prev.slice(-80), "呪われているので外せない！"]);
      return;
    }
    const floorItems = (dg.items || []).filter(item => item.x === p.x && item.y === p.y && item.type !== "sign");
    if (floorItems.length === 0) {
      setMsgs((prev) => [...prev.slice(-80), "足元に交換できるアイテムがない。"]);
      return;
    }
    const floorIt = floorItems[0];

    const ml = installPlayerHpMessageHook([], p);

    /* 擬態モンスター判定：足元のアイテムが偽物なら正体を現して反撃しターン終了 */
    if (revealItemMimicAt(dg, p.x, p.y, p, ml, lu)) {
      endTurn(sr.current, p, ml);
      setMsgs((prev) => [...prev.slice(-80), ...ml]);
      setSelIdx(null);
      setShowDesc(null);
      setShowInv(false);
      sr.current = { ...sr.current };
      setGs({ ...sr.current });
      return;
    }

    _forceUnequip(p, it);

    /* 床アイテム floorIt を拾ってインベントリへ */
    dg.items = dg.items.filter(item => item !== floorIt);
    clearDimensionalVaultItemCounter(floorIt);
    trackItem(floorIt);
    uncoverWallEmbeddedItem(floorIt, dg, p);
    if (floorIt.type === "gold" && !floorIt.name?.includes("枚")) {
      floorIt.name = `${floorIt.value}枚の金貨`;
    }
    p.inventory[idx] = floorIt;
    if (floorIt.type === "goal") {
      purgeFlockBosses(sr.current);
      purgeDuplicateGoalItems(sr.current, floorIt);
    }

    /* 手持ちアイテム it を床へ置く（返却精算、泉・罠・大箱・水没判定） */
    const _allShopsDrop = getShops(dg);
    const _itemShopDrop = _allShopsDrop.find(s => s.id === it._shopId) || _allShopsDrop.find(s => s.unpaidTotal > 0);
    const prevDebt = _itemShopDrop?.unpaidTotal ?? 0;
    const _chargeCost = getShopUsedCost(it);

    const _dropSpr = dg.springs?.find((s) => s.x === p.x && s.y === p.y);
    let springWish = false;
    if (_dropSpr) {
      springWish = soakItemIntoSpring(_dropSpr, it, ml, dg, dnameRef, p, { allowWish: true }).wish;
    } else {
      let _dr;
      const ft = new Set();
      withPitfallBag(() => { _dr = placeItemAt(dg, p.x, p.y, it, ml, ft, 0, p); });
      if (_dr === "pitfall_player") {
        const _nd = chgFloor(p, 1, true);
        if (_nd) {
          sr.current.dungeon = _nd;
          ml.push(`地下${p.depth}階に落ちた！`);
          spawnFlockStalker(sr.current, p, _nd, ml, 1);
        }
      }
    }
    if (it.shopPrice != null && _itemShopDrop && _itemShopDrop.unpaidTotal < prevDebt && _itemShopDrop.unpaidTotal > 0) {
      const _nm = itemDisplayName(it, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames);
      if (_chargeCost > 0) {
        ml.push(`${_nm}を戻した。使用分${_chargeCost}Gが請求された！（未払い残高：${_itemShopDrop.unpaidTotal}G）`);
      } else {
        ml.push(`${_nm}を戻した。（残り${_itemShopDrop.unpaidTotal}G）`);
      }
    }

    /* 拾った floorIt が店の商品なら代金計上 */
    const itNm = itemDisplayName(it, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames);
    const flNm = itemDisplayName(floorIt, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames);
    if (floorIt.shopPrice) {
      const _allS = getShops(dg);
      const _ps = _allS.find(sh => sh.id === floorIt._shopId) || _allS[0];
      if (_ps) {
        const _ap = applyShopUnpaidCharge(floorIt, _ps, p);
        const _sk = dg.monsters.find(m => m.id === _ps.shopkeeperId && m.state === "friendly");
        if (_sk) _sk.state = "blocking";
        if (_ap > 0) {
          ml.push(`${itNm}を置き、足元の${flNm}を取った！(${_ap}G${shopPriceNote(p)}) 店主が入り口をふさいだ。`);
        } else {
          ml.push(`${itNm}を置き、足元の${flNm}を取った！`);
        }
      } else {
        ml.push(`${itNm}を置き、足元の${flNm}を取った！(${floorIt.shopPrice}G) 店主が入り口をふさいだ。`);
      }
    } else {
      ml.push(`${itNm}を置き、足元の${flNm}を拾った。`);
    }

    if (!springWish) endTurn(sr.current, p, ml);
    setMsgs((prev) => [...prev.slice(-80), ...ml]);
    setSelIdx(null);
    setShowDesc(null);
    setShowInv(false);
    sr.current = { ...sr.current };
    setGs({ ...sr.current });
    if (springWish) setWishMode(makeSpringWishMode(_dropSpr, dg));
  }, [endTurn, chgFloor, dnameRef, lu, setGs, setMsgs, setSelIdx, setShowDesc, setShowInv, setWishMode, withPitfallBag]);
  const doThrow = useCallback((idx) => {
    if (cannotActWithItems(sr.current?.player)) return;
    const _it = sr.current?.player?.inventory[idx];
    if (_it?.noThrow) {
      setMsgs((prev) => [...prev.slice(-80), `${_it.name}は投げられない！`]);
      return;
    }
    if (_it?.cursed) {
      const p = sr.current.player;
      const _isEquipped = p.weapon === _it || p.armor === _it || (p.rings || []).includes(_it);
      if (_isEquipped) {
        const _nm = _it ? itemDisplayName(_it, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames) : "アイテム";
        setMsgs((prev) => [...prev.slice(-80), `${_nm}は呪われていて外せない！`]);
        return;
      }
    }
    if (_it?.type === "arrow" && _it?._hitokuibako) {
      const { player: p, dungeon: dg } = sr.current;
      const ml = installPlayerHpMessageHook([], p);
      const _beforeName = itemDisplayName(_it, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames);
      revealHitokuibakoItem(dg, _it, p, ml, { beforeName: _beforeName });
      setShowInv(false);
      setSelIdx(null);
      setShowDesc(null);
      endTurn(sr.current, p, ml);
      setMsgs((prev) => [...prev.slice(-80), ...ml]);
      sr.current = { ...sr.current };
      setGs({ ...sr.current });
      return;
    }
    setShowInv(false);
    setSelIdx(null);
    setShowDesc(null);
    setThrowMode({ idx, mode: "throw", bundle: true });
    const _nm = _it ? itemDisplayName(_it, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames) : "アイテム";
    setMsgs((prev) => [...prev.slice(-80), `${_nm}を投げる方向を選んでください...`]);
  }, []);
  const doShoot = useCallback((idx) => {
    if (cannotActWithItems(sr.current?.player)) return;
    setShowInv(false);
    setSelIdx(null);
    setShowDesc(null);
    const _it = sr.current?.player?.inventory[idx];
    if (_it?._hitokuibako) {
      const { player: p, dungeon: dg } = sr.current;
      const ml = installPlayerHpMessageHook([], p);
      const _beforeName = itemDisplayName(_it, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames);
      revealHitokuibakoItem(dg, _it, p, ml, { beforeName: _beforeName });
      endTurn(sr.current, p, ml);
      setMsgs((prev) => [...prev.slice(-80), ...ml]);
      sr.current = { ...sr.current };
      setGs({ ...sr.current });
      return;
    }
    /* 石・魔法の石・爆弾矢は方向選択を共有するが、射つ場合は1個だけ消費する。 */
    if (_it?.stone || _it?.magicStone || _it?.iceChunk || _it?.bombArrow) {
      setThrowMode({ idx, mode: "throw", bundle: false });
      const _nm = itemDisplayName(_it, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames);
      const _verb = _it.bombArrow ? "射つ" : "投げる";
      setMsgs((prev) => [...prev.slice(-80), `${_nm}を${_verb}方向を選んでください...`]);
      return;
    }
    setThrowMode({ idx, mode: "shoot" });
    setMsgs((prev) => [...prev.slice(-80), "矢を射る方向を選んでください..."]);
  }, []);
  const doWaveWand = useCallback((idx, floorWand = null) => {
    if (!sr.current) return;
    if (cannotActWithItems(sr.current.player)) return;
    const it = floorWand ?? sr.current.player.inventory[idx];
    if (!it || it.type !== "wand") return;
    if (it._hitokuibako) {
      const { player: p, dungeon: dg } = sr.current;
      const ml = installPlayerHpMessageHook([], p);
      const _beforeName = itemDisplayName(it, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames);
      revealHitokuibakoItem(dg, it, p, ml, { beforeName: _beforeName });
      setShowInv(false);
      setSelIdx(null);
      setShowDesc(null);
      endTurn(sr.current, p, ml);
      setMsgs((prev) => [...prev.slice(-80), ...ml]);
      sr.current = { ...sr.current };
      setGs({ ...sr.current });
      return;
    }
    if (it.charges <= 0) {
      const ml = installPlayerHpMessageHook([], sr.current.player);
      ml.push("杖の力が残っていない...");
      setShowInv(false);
      setSelIdx(null);
      setShowDesc(null);
      endTurn(sr.current, sr.current.player, ml);
      setMsgs((prev) => [...prev.slice(-80), ...ml]);
      sr.current = { ...sr.current };
      setGs({ ...sr.current });
      return;
    }
    if (floorWand && it.effect !== "wish") return;
    setShowInv(false);
    setSelIdx(null);
    setShowDesc(null);
    setThrowMode({
      idx,
      mode: "wand_wave",
      floorWand,
      hypnosis: hypnosisAutoRef.current?.kind === "wand" && hypnosisAutoRef.current.idx === idx,
    });
    setMsgs((prev) => [
      ...prev.slice(-80),
      `${itemDisplayName(it, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames)}を振る方向を選んでください...`,
    ]);
  }, [endTurn, setGs]);
  const doBreakWand = useCallback(
    (idx) => {
      if (!sr.current) return;
      const { player: p, dungeon: dg } = sr.current;
      if (cannotActWithItems(p)) return;
      const it = p.inventory[idx];
      if (!it || it.type !== "wand") return;
      if (it._hitokuibako) {
        const ml = installPlayerHpMessageHook([], p);
        const _beforeName = itemDisplayName(it, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames);
        revealHitokuibakoItem(dg, it, p, ml, { beforeName: _beforeName });
        endTurn(sr.current, p, ml);
        setMsgs((prev) => [...prev.slice(-80), ...ml]);
        setSelIdx(null);
        setShowDesc(null);
        setShowInv(false);
        sr.current = { ...sr.current };
        setGs({ ...sr.current });
        return;
      }
      p.inventory.splice(idx, 1);
      const ml = installPlayerHpMessageHook([], p);
      ml.push(`${dnameRef(it)}を壊した！`);
      if ((it.charges ?? 0) <= 0) {
        ml.push("しかし力が残っていないので何も起きなかった。");
        try { endTurn(sr.current, p, ml); } catch (e) { console.error("doBreakWand endTurn error:", e); }
        if (ml.length) setMsgs((prev) => [...prev.slice(-80), ...ml]);
        setSelIdx(null);
        setShowDesc(null);
        setShowInv(false);
        sr.current = { ...sr.current };
        setGs({ ...sr.current });
        return;
      }
      try {
        withPitfallBag(() => triggerWandBreakEffect(it, p.x, p.y, dg, p, ml, lu, {
          identSet: sr.current.ident,
          identState: sr.current,
          trackItemFn: trackItem,
          trackBigboxFn: trackBigbox,
          nameFn: dnameRef,
          bigboxNameFn: (bb) => bbDisplayName(bb, sr.current),
        }));
        /* 呪われたレベルアップの杖の壊し：上の階へワープ */
        if (p._pendingWarpUp) {
          delete p._pendingWarpUp;
          if (p.depth > 1) {
            const _bwNd = chgFloor(p, -1);
            if (_bwNd) { sr.current.dungeon = _bwNd; spawnFlockStalker(sr.current, p, _bwNd, ml, -1); }
          } else if (onReturnToHub) {
            const _hasGoalBw = p.inventory.some(i => i.type === "goal");
            setMsgs((prev) => [...prev.slice(-80), ...ml]);
            sr.current = { ...sr.current };
            onReturnToHub({ earnedGold: p.gold, depth: p.depth, discoveries: getDiscoveries(), survived: true, returnItems: [...p.inventory], cleared: _hasGoalBw });
            return;
          }
        }
      } catch (e) {
        console.error("doBreakWand error:", e);
        ml.push("杖の破砕中にエラーが発生した。");
      }
      try { endTurn(sr.current, p, ml); } catch (e2) { console.error("doBreakWand endTurn error:", e2); }
      if (ml.length) setMsgs((prev) => [...prev.slice(-80), ...ml]);
      setSelIdx(null);
      setShowDesc(null);
      setShowInv(false);
      sr.current = { ...sr.current };
      setGs({ ...sr.current });
    },
    [lu, endTurn, chgFloor],
  );
  const doUseMarker = useCallback((idx, options = {}) => {
    if (!sr.current) return;
    const { player: p } = sr.current;
    if (cannotActWithItems(p)) return;
    const it = p.inventory[idx];
    if (!it || it.type !== "marker") return;
    if (it._hitokuibako) {
      const ml = installPlayerHpMessageHook([], p);
      const _beforeName = itemDisplayName(it, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames);
      revealHitokuibakoItem(sr.current.dungeon, it, p, ml, { beforeName: _beforeName });
      endTurn(sr.current, p, ml);
      setMsgs((prev) => [...prev.slice(-80), ...ml]);
      setShowInv(false);
      setSelIdx(null);
      setShowDesc(null);
      sr.current = { ...sr.current };
      setGs({ ...sr.current });
      return;
    }
    /* 使おうとした時点でひとくいばこでないことが確定する（白文字化） */
    verifyHitokuibakoSafe(it);
    const autoSelect = !!options.autoSelect;
    const finishAutomaticAttempt = (message) => {
      const ml = installPlayerHpMessageHook([], p);
      ml.push(message);
      endTurn(sr.current, p, ml);
      setMsgs((prev) => [...prev.slice(-80), ...ml]);
      sr.current = { ...sr.current };
      setGs({ ...sr.current });
    };
    if (it.charges <= 0) {
      if (autoSelect) {
        finishAutomaticAttempt("催眠術でマーカーを使おうとしたが、インクが切れていた。");
        return;
      }
      setMsgs((prev) => [...prev.slice(-80), "マーカーのインクが切れている..."]);
      return;
    }
    const blanks = p.inventory.map((b, i) => ({ it: b, i })).filter(({ it: b }) =>
      (b.type === "scroll" && b.effect === "blank") ||
      (b.type === "spellbook" && !b.spell)
    );
    if (blanks.length === 0) {
      if (autoSelect) {
        finishAutomaticAttempt("催眠術でマーカーを使おうとしたが、白紙のアイテムがなかった。");
        return;
      }
      setMsgs((prev) => [...prev.slice(-80), "白紙の巻物も白紙の魔法書もない。"]);
      return;
    }
    if (autoSelect) {
      const blank = pick(blanks);
      const blankKind = blank.it.type === "spellbook" ? "spellbook" : "scroll";
      const knownIdent = new Set([...(sr.current.ident || []), ...pastIdent]);
      const currentDiscoveries = getDiscoveries().items || {};
      const inventoryScrollEffects = new Set(p.inventory.filter((item) => item.type === "scroll" && item.effect !== "blank").map((item) => item.effect));
      const templates = blankKind === "spellbook"
        ? SPELLBOOKS.filter((template) => template.spell && knownIdent.has("b:" + template.spell))
        : ITEMS.filter((template) => template.type === "scroll" && template.effect !== "blank" && (
          knownIdent.has("s:" + template.effect) || discoveredItems[template.effect] || currentDiscoveries[template.effect] || inventoryScrollEffects.has(template.effect)
        ));
      const affordableTemplates = templates.filter((template) => getMarkerInkCost(template) <= it.charges);
      if (affordableTemplates.length === 0) {
        finishAutomaticAttempt("催眠術でマーカーを使おうとしたが、書き込める種類がなかった。");
        return;
      }
      markerWriteRef.current?.(blank.i, pick(affordableTemplates), { markerIdx: idx, blankKind });
      return;
    }
    setShowInv(false);
    setSelIdx(null);
    setShowDesc(null);
    setMarkerMode({ markerIdx: idx, step: "select_blank", blankIdx: null, blankKind: null });
    setMarkerMenuSel(0);
    setMsgs((prev) => [...prev.slice(-80), "書き込む白紙アイテムを選んでください..."]);
    sr.current = { ...sr.current };
    setGs({ ...sr.current });
  }, [endTurn, pastIdent, discoveredItems]);
  doUseMarkerRef.current = doUseMarker;
  const doReadSpellbook = useCallback((idx) => {
    if (!sr.current) return;
    const { player: p, dungeon: dg } = sr.current;
    if (cannotActWithItems(p)) return;
    const it = p.inventory[idx];
    if (!it || it.type !== "spellbook") return;
    if (it._hitokuibako) {
      const ml = installPlayerHpMessageHook([], p);
      const _beforeName = itemDisplayName(it, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames);
      revealHitokuibakoItem(dg, it, p, ml, { beforeName: _beforeName });
      endTurn(sr.current, p, ml);
      setMsgs((prev) => [...prev.slice(-80), ...ml]);
      setSelIdx(null);
      setShowDesc(null);
      setShowInv(false);
      sr.current = { ...sr.current };
      setGs({ ...sr.current });
      return;
    }
    const ml = installPlayerHpMessageHook([], p);
    if (!p.spells) p.spells = [];
    /* 暗闇中は魔法書を読めない（消費なし・ターン消費） */
    if ((p.darknessTurns || 0) > 0) {
      ml.push("暗くて魔法書の文字が読めない！");
      endTurn(sr.current, p, ml);
      setMsgs((prev) => [...prev.slice(-80), ...ml]);
      setSelIdx(null);
      setShowDesc(null);
      setShowInv(false);
      sr.current = { ...sr.current };
      setGs({ ...sr.current });
      return;
    }
    /* 封印中／魔封じ部屋は魔法書を使えない（消費なし・ターン消費） */
    if (inMagicSealRoom(p.x, p.y, dg) || (p.sealedTurns || 0) > 0) {
      ml.push(`${itemDisplayName(it, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames)}を読もうとしたが、魔法が封印されていて発動しなかった！`);
      endTurn(sr.current, p, ml);
      setMsgs((prev) => [...prev.slice(-80), ...ml]);
      setSelIdx(null);
      setShowDesc(null);
      setShowInv(false);
      sr.current = { ...sr.current };
      setGs({ ...sr.current });
      return;
    }
    /* 白紙の魔法書は白紙の巻物と同様、読むだけでは消費も習得も行わない。 */
    if (!it.spell) {
      ml.push("白紙の魔法書だ。魔法の筆で書き込めるかもしれない。");
      endTurn(sr.current, p, ml);
      setMsgs((prev) => [...prev.slice(-80), ...ml]);
      setSelIdx(null);
      setShowDesc(null);
      setShowInv(false);
      sr.current = { ...sr.current };
      setGs({ ...sr.current });
      return;
    }
    /* 未識別チェック（dnameRef は render後に定義されているが closure で参照可能） */
    const _sbIK = getIdentKey(it); // "b:fire_bolt" etc
    const _wasUnknown = !!(_sbIK && !sr.current.ident.has(_sbIK));
    const _revFake = _wasUnknown ? itemDisplayName(it, sr.current.fakeNames, sr.current.ident, sr.current.nicknames) : null;
    const _revReal = _wasUnknown ? it.name : null;
    const _bookName = _wasUnknown ? _revFake : dnameRef(it);
    let _autoSpellId = null;
    let _autoSpellLevel = 1;
    let _autoCastEnabled = true;

    /* 新規習得した魔法だけを読む場で発動する。既習得魔法のレベルアップ経路からは呼ばない。 */
    const _autoCastReadSpell = (spellId, spellLevel) => {
      const _spell = SPELLS.find((spell) => spell.id === spellId);
      if (!_spell || _spell.debug || _spell.specialBook) return;
      const _lv = Math.max(1, Number(spellLevel) || 1);
      const _cost = _spell.fixedMpCost
        ? (_spell.mpCost ?? 0)
        : Math.max(1, Math.round((_spell.mpCost ?? 0) * (1 - (_lv - 1) * 0.15)));
      const _currentMp = Math.max(0, Number(p.mp) || 0);
      if (_currentMp < _cost) {
        const _shortage = _cost - _currentMp;
        /* 不足量が増えるほど反動が急激に重くなる（二次曲線）。 */
        const _recoil = Math.max(1, Math.round(
          _shortage * _shortage * 0.75 + _shortage * 2 + rng(0, Math.max(2, _shortage)),
        ));
        p.mp = 0;
        p.hp -= _recoil;
        p.deathCause = "魔法書の魔力反動で";
        ml.push(`MPが${_shortage}足りず、魔力の反動で${_recoil}ダメージ！`);
        if (!isStatusImmune(p, ml)) {
          if (_shortage >= 5) {
            const _confuseTurns = Math.min(12, statusTurns("confuse", { kind: "player" }) + Math.floor(_shortage / 3));
            if (applyPlayerConfusion(p, _confuseTurns, ml)) ml.push(`魔力が乱れて混乱した！(${_confuseTurns}ターン)`);
          }
          if (_shortage >= 10) {
            const _slowTurns = statusTurns("slow", { kind: "player" }) + Math.floor(_shortage / 4);
            p.slowTurns = (p.slowTurns || 0) + _slowTurns;
            ml.push(`魔力の反動で鈍足になった！(${_slowTurns}ターン)`);
          }
          if (_shortage >= 15) {
            const _sleepTurns = statusTurns("sleep", { kind: "player" }) + Math.floor(_shortage / 5);
            p.sleepTurns = (p.sleepTurns || 0) + _sleepTurns;
            ml.push(`魔力の反動で眠ってしまった！(${_sleepTurns}ターン)`);
          }
          if (_shortage >= 20) {
            const _sealTurns = applyPlayerSeal(p, ml, { proofMsg: "魔力の反動による封印を防具が防いだ！(耐封印)" });
            if (_sealTurns > 0) ml.push(`魔力の反動で魔法封印になった！(${_sealTurns}ターン)`);
            const _paralyzeTurns = statusTurns("paralyze", { kind: "player" });
            applyPlayerParalyze(p, _paralyzeTurns, { mode: "add" });
            p.paralyzed = true;
            ml.push(`魔力の反動で金縛りになった！(${_paralyzeTurns}ターン)`);
          }
        }
        if (p.hp <= 0) return;
        ml.push(`魔力の反動を受けながらも、${_spell.name}が発動した！`);
      } else {
        p.mp = _currentMp - _cost;
        ml.push(`${_spell.name}が本を読んだ瞬間に発動した！[MP -${_cost}]`);
      }
      const _facing = p.facing || { dx: 0, dy: 1 };
      let _fdx = Number(_facing.dx);
      let _fdy = Number(_facing.dy);
      if (Number.isNaN(_fdx)) _fdx = 0;
      if (Number.isNaN(_fdy)) _fdy = 0;
      if (_fdx === 0 && _fdy === 0) {
        _fdy = 1;
      }

      const _randomItemTarget = (mode) => {
        const _targets = p.inventory.filter((_item) => {
          if (!_item || _item.type === "goal" || _item.type === "gold_nugget") return false;
          if (mode === "identify") {
            if (_item._hitokuibako) return !_item._hitokuibako.identified;
            if (isBcInstanceType(_item)) return !_item.fullIdent && !_item.bcKnown;
            if (isUnverifiedHitokuItem(_item)) return true;
            const _key = getIdentKey(_item);
            return !!_key && (!sr.current.ident.has(_key) || (!_item.fullIdent && !_item.bcKnown));
          }
          if (mode === "curse") return _item.type !== "gold" && _item.type !== "arrow";
          return true;
        });
        return _targets.length > 0 ? pick(_targets) : null;
      };

      if (_spell.effect === "identify_magic") {
        const _target = _randomItemTarget("identify");
        if (!_target) {
          ml.push("識別の魔法が発動したが、未識別の道具はなかった。");
        } else if (_target._hitokuibako) {
          const _targetName = itemDisplayName(_target, sr.current.fakeNames, sr.current.ident, sr.current.nicknames);
          const _res = identifyHitokuibakoItem(_target, _targetName);
          ml.push(`識別の魔法が${_targetName}にかかり、正体は${_res.monName}だと分かった！`);
        } else {
          const _targetName = itemDisplayName(_target, sr.current.fakeNames, sr.current.ident, sr.current.nicknames);
          const _targetKey = getIdentKey(_target);
          if (_targetKey) {
            const _wasTargetUnknown = !sr.current.ident.has(_targetKey);
            sr.current.ident.add(_targetKey);
            if (_wasTargetUnknown) trackItem(_target);
          }
          _target.fullIdent = true;
          _target.bcKnown = true;
          ml.push(`識別の魔法が${_targetName}にかかり、正体が分かった！`);
        }
        return;
      }

      if (_spell.effect === "bless_magic" || _spell.effect === "curse_magic") {
        const _mode = _spell.effect === "bless_magic" ? "bless" : "curse";
        const _target = _randomItemTarget(_mode);
        if (!_target) {
          ml.push(`${_spell.name}が発動したが、対象になる道具がなかった。`);
        } else {
          const _targetName = itemDisplayName(_target, sr.current.fakeNames, sr.current.ident, sr.current.nicknames);
          if (_mode === "bless") {
            if (_target._hitokuibako && _target.type === "pot"
              && revealHitokuibakoOnItemChange(dg, _target, p, ml, { nameFn: dnameRef })) {
              /* 壺の容量変更の代わりに出現 */
            } else if (_target.type === "pot") {
              _target.capacity = (_target.capacity ?? 1) + 1;
              ml.push(`${_targetName}が祝福された！`);
            } else {
              setPlayerItemProperties(p, _target, { blessed: true, cursed: false, bcKnown: true });
              ml.push(`${_targetName}が祝福された！`);
            }
          } else if (_target.type === "pot") {
            const result = reducePotCapacity(_target, 1, dg, p, ml, dnameRef);
            if (!result.broken && !result.hitokuibako) {
              ml.push(`${_targetName}が呪われ、容量が1減った！`);
            }
          } else {
            setPlayerItemProperties(p, _target, { cursed: true, blessed: false, bcKnown: true });
            ml.push(`${_targetName}が呪われた！`);
          }
        }
        return;
      }

      if (_spell.needsDir) {
        pushBoltAnim(p.x, p.y, _fdx, _fdy, dg, _spell.effect);
        const _land = castSpellBolt(p, dg, _spell, _fdx, _fdy, ml, lu, _lv);
        if (_spell.effect === "fire_bolt") applyFireSpellBlast(dg, p, _land, ml, lu, _lv);
        return;
      }

      applySpellEffect(_spell.effect, "self", null, 0, 0, dg, p, ml, lu, _lv, _cost);
    };
    /* 識別 */
    if (_sbIK && _wasUnknown) { sr.current.ident.add(_sbIK); trackItem(it); }
    if (it.specialBook === "gedo") {
      const _result = applyGedoBook(p, { blessed: !!it.blessed, cursed: !!it.cursed });
      p.inventory.splice(idx, 1);
      /* 外道の書は複数の魔法を同時習得する特殊本なので、個別の自動発動は行わない。 */
      _autoCastEnabled = false;
      if (_result.count === 0) {
        ml.push(`${_bookName}を読んだが、外道の力で習得できる魔法がなかった。${it.cursed ? "【呪】" : ""}`);
      } else if (_result.cursed) {
        const _targetName = _result.target?.name || "魔法";
        const _levels = _result.entries.map((entry) => `Lv.${entry.level}`).join("→");
        ml.push(`${_bookName}を読んだ。呪いで「${_targetName}」を${_result.count}回習得した！(${_levels})【呪】`);
      } else {
        const _learned = _result.entries.map((entry) => `「${entry.name}」Lv.${entry.level}`).join("、");
        const _blessedLabel = it.blessed ? "祝福の力で" : "";
        ml.push(`${_bookName}を読んだ。${_blessedLabel}魔法を${_result.count}種類習得した！(${_learned})${it.blessed ? "【祝】" : ""}`);
      }
    } else if (it.cursed) {
      // 呪い：この魔法以外のランダムな魔法を1つ選んで習得 or レベルアップ
      if (!p.spellLevels) p.spellLevels = {};
      const _otherSpells = SPELLS.filter((s) => s.id !== it.spell && !s.debug && !s.specialBook);
      const _candidates = _otherSpells.filter((s) => {
        if (!p.spells.includes(s.id)) return true;          // 未習得 → 習得できる
        return (p.spellLevels[s.id] || 1) < 6;              // 習得済みでも最大未満ならLvUP
      });
      p.inventory.splice(idx, 1);
      if (_candidates.length === 0) {
        ml.push(`${_bookName}を読んだが、呪いで魔力が乱れ何も起きなかった。【呪】`);
      } else {
        const _tgt = pick(_candidates);
        if (p.spells.includes(_tgt.id)) {
          const _curLv = p.spellLevels[_tgt.id] || 1;
          const _newLv = _curLv + 1;
          p.spellLevels[_tgt.id] = _newLv;
          _autoCastEnabled = false;
          ml.push(`${_bookName}を読んだ。呪いで魔力が乱れ「${_tgt.name}」がレベルアップした！(Lv.${_newLv})【呪】`);
        } else {
          p.spells = [...p.spells, _tgt.id];
          p.spellLevels[_tgt.id] = 1;
          _autoSpellId = _tgt.id;
          _autoSpellLevel = 1;
          ml.push(`${_bookName}を読んだ。呪いで魔力が乱れ「${_tgt.name}」を習得した！(Lv.1)【呪】`);
        }
      }
    } else if (p.spells.includes(it.spell)) {
      // 既習得 → レベルアップ（祝福なら+2）
      if (!p.spellLevels) p.spellLevels = {};
      const _curLv = p.spellLevels[it.spell] || 1;
      const spellDef = SPELLS.find((s) => s.id === it.spell);
      const _spName = spellDef ? spellDef.name : it.spell;
      const _spellCost = (sd, lv) => sd && !sd.fixedMpCost
        ? Math.max(1, Math.round(sd.mpCost * (1 - (lv - 1) * 0.15)))
        : (sd?.mpCost ?? 1);
      if (_curLv >= 6) {
        ml.push(`「${_spName}」はすでに最大レベルだ。(Lv.${_curLv} MP:${_spellCost(spellDef, _curLv)})`);
        // 最大レベルの場合は魔法書を消費しない
        _autoCastEnabled = false;
      } else {
        const _gain = it.blessed ? 2 : 1;
        const _newLv = Math.min(6, _curLv + _gain);
        p.spellLevels[it.spell] = _newLv;
        p.inventory.splice(idx, 1);
        _autoCastEnabled = false;
        const _newCost = _spellCost(spellDef, _newLv);
        ml.push(`${_bookName}を読んだ。「${_spName}」がレベルアップ！(Lv.${_newLv} 消費MP:${_newCost})${it.blessed ? "【祝】" : ""}`);
      }
    } else {
      // 未習得 → 習得（祝福ならLv.2から）
      if (!p.spellLevels) p.spellLevels = {};
      const _startLv = it.blessed ? 2 : 1;
      p.spellLevels[it.spell] = _startLv;
      p.spells = [...p.spells, it.spell];
      p.inventory.splice(idx, 1);
      _autoSpellId = it.spell;
      _autoSpellLevel = _startLv;
      const spellDef = SPELLS.find((s) => s.id === it.spell);
      const _spellCostInit = (sd, lv) => sd && !sd.fixedMpCost
        ? Math.max(1, Math.round(sd.mpCost * (1 - (lv - 1) * 0.15)))
        : (sd?.mpCost ?? 1);
      const _initCost = _spellCostInit(spellDef, _startLv);
      ml.push(`${_bookName}を読んだ。「${spellDef ? spellDef.name : it.spell}」を習得した！(Lv.${_startLv} 消費MP:${_initCost})${it.blessed ? "【祝】" : ""}`);
    }
    if (_autoCastEnabled && _autoSpellId) _autoCastReadSpell(_autoSpellId, _autoSpellLevel);
    setShowInv(false); setSelIdx(null); setShowDesc(null);
    endTurn(sr.current, p, ml);
    /* リビールメッセージ */
    flushUseRevealMessages(setMsgs, setRevealMode, _wasUnknown, _revFake, _revReal, ml);
    sr.current = { ...sr.current }; setGs({ ...sr.current });
  }, [endTurn]);
  const doMarkerWrite = useCallback(
    (blankIdx, template, modeOverride = markerMode) => {
      if (!sr.current || !modeOverride) return;
      const { player: p } = sr.current;
      if (cannotActWithItems(p)) return;
      const marker = p.inventory[modeOverride.markerIdx];
      const blank = p.inventory[blankIdx];
      if (!marker || marker.type !== "marker") { setMarkerMode(null); return; }
      const ml = installPlayerHpMessageHook([], p);
      if (blank?._hitokuibako) {
        revealHitokuibakoOnItemChange(sr.current.dungeon, blank, p, ml, { nameFn: dnameRef });
        setMarkerMode(null);
        endTurn(sr.current, p, ml);
        setMsgs((prev) => [...prev.slice(-80), ...ml]);
        sr.current = { ...sr.current };
        setGs({ ...sr.current });
        return;
      }
      if (modeOverride.blankKind === "spellbook") {
        if (!blank || blank.type !== "spellbook" || blank.spell) { setMarkerMode(null); return; }
        const _cost = getMarkerInkCost(template);
        if (marker.charges < _cost) {
          ml.push(`インクが足りない！(必要:${_cost}回 現在:${marker.charges}回)`);
          setMarkerMode(null);
          setMsgs((prev) => [...prev.slice(-80), ...ml]);
          return;
        }
        blank.name = template.name;
        blank.spell = template.spell;
        blank.desc = template.desc;
        if (template.specialBook) blank.specialBook = template.specialBook;
        else delete blank.specialBook;
        /* 巻物と同じく、筆の祝福・呪いを書き上がった魔法書にも伝える */
        if (marker.blessed) { blank.blessed = true; blank.cursed = false; }
        else if (marker.cursed) { blank.cursed = true; blank.blessed = false; }
        marker.charges -= _cost;
        const _bBcLabel = marker.blessed ? "【祝】" : marker.cursed ? "【呪】" : "";
        ml.push(`${template.name}${_bBcLabel}に変化した！[${marker.name} 残り${marker.charges}回]`);
      } else {
        if (!blank || blank.effect !== "blank") { setMarkerMode(null); return; }
        const _cost = getMarkerInkCost(template);
        if (marker.charges < _cost) {
          ml.push(`インクが足りない！(必要:${_cost}回 現在:${marker.charges}回)`);
          setMarkerMode(null);
          setMsgs((prev) => [...prev.slice(-80), ...ml]);
          return;
        }
        blank.name = template.name;
        blank.effect = template.effect;
        blank.desc = template.desc;
        if (marker.blessed) { blank.blessed = true; blank.cursed = false; }
        else if (marker.cursed) { blank.cursed = true; blank.blessed = false; }
        marker.charges -= _cost;
        const _mBcLabel = marker.blessed ? "【祝】" : marker.cursed ? "【呪】" : "";
        ml.push(`${template.name}${_mBcLabel}に変化した！[${marker.name} 残り${marker.charges}回]`);
      }
      if (marker.charges <= 0) {
        p.inventory.splice(modeOverride.markerIdx, 1);
        ml.push(`${marker.name}のインクが切れた。`);
        /* 使い切った場合は足元返却不要（使用分は未払いに残る） */
        if (floorPenDropRef?.current === marker) floorPenDropRef.current = null;
      }
      /* 床の魔法の筆：使用後は placeItemAt で足元に戻し、チャージ使用分を正しく精算 */
      if (floorPenDropRef?.current === marker) {
        floorPenDropRef.current = null;
        const _pi = p.inventory.indexOf(marker);
        if (_pi !== -1) {
          const { dungeon: dg, player: _pp } = sr.current;
          p.inventory.splice(_pi, 1);
          const _prevDebt = (() => {
            const _sh = getShops(dg).find(s => s.id === marker._shopId) || getShops(dg).find(s => s.unpaidTotal > 0);
            return _sh?.unpaidTotal ?? 0;
          })();
          const _usedCost = getShopUsedCost(marker);
          placeItemAt(dg, _pp.x, _pp.y, marker, ml, new Set(), 0, _pp);
          const _shAfter = getShops(dg).find(s => s.id === marker._shopId) || getShops(dg).find(s => s.unpaidTotal > 0);
          if (marker.shopPrice != null && _shAfter && _shAfter.unpaidTotal < _prevDebt) {
            if (_usedCost > 0) {
              ml.push(`${marker.name}を足元に戻した。使用分${_usedCost}Gが請求された！（未払い残高：${_shAfter.unpaidTotal}G）`);
            } else {
              ml.push(`${marker.name}を足元に戻した。`);
            }
          } else {
            ml.push(`${marker.name}を足元に戻した。`);
          }
        }
      }
      setMarkerMode(null);
      endTurn(sr.current, p, ml);
      setMsgs((prev) => [...prev.slice(-80), ...ml]);
      sr.current = { ...sr.current };
      setGs({ ...sr.current });
    },
    [markerMode, endTurn],
  );
  markerWriteRef.current = doMarkerWrite;
  const doPutItem = useCallback(
    (itemIdx, putModeOverride = null) => {
      const activePutMode = putModeOverride || putMode;
      if (!sr.current || !activePutMode) return;
      const { player: p, dungeon: dg } = sr.current;
      if (cannotActWithItems(p)) return;
      const pot = activePutMode.floorPot || p.inventory[activePutMode.potIdx];
      if (!pot || pot.type !== "pot") {
        setPutMode(null);
        return;
      }
      const potStillAvailable = () => activePutMode.floorPot
        ? !!sr.current?.dungeon?.items?.includes(pot) &&
          pot.x === sr.current.player.x && pot.y === sr.current.player.y
        : !!sr.current?.player?.inventory?.includes(pot);
      if (!potStillAvailable()) {
        setPutMode(null);
        setMsgs(prev => [...prev.slice(-80), "その壺はもう使える場所にない。"]);
        return;
      }
      if (pot.potEffect === "imprison") {
        setMsgs((prev) => [...prev.slice(-80), "この壺に道具は入れられない。"]);
        setPutMode(null);
        return;
      }
      if (!pot.contents) pot.contents = [];
      const it = p.inventory[itemIdx];
      if (!it) return;
      if (pot._hitokuibako) {
        const ml = installPlayerHpMessageHook([], p);
        const _potName = itemDisplayName(pot, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames);
        revealHitokuibakoItem(dg, pot, p, ml, { beforeName: _potName });
        setPutMode(null);
        endTurn(sr.current, p, ml);
        setMsgs((prev) => [...prev.slice(-80), ...ml]);
        sr.current = { ...sr.current };
        setGs({ ...sr.current });
        return;
      }
      if (it.type === "pot") {
        setMsgs((prev) => [...prev.slice(-80), "壺の中に壺は入れられない。"]);
        return;
      }
      if (pot.potEffect === "synth" && it._hitokuibako) {
        const ml = installPlayerHpMessageHook([], p);
        const _itName = itemDisplayName(it, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames);
        revealHitokuibakoItem(dg, it, p, ml, { beforeName: _itName });
        setPutMode(null);
        endTurn(sr.current, p, ml);
        setMsgs((prev) => [...prev.slice(-80), ...ml]);
        sr.current = { ...sr.current };
        setGs({ ...sr.current });
        return;
      }
      if (pot.shopPrice) {
        setMsgs((prev) => [...prev.slice(-80), "店の壺には入れられない！先に代金を払ってください。"]);
        return;
      }
      if (it.shopPrice) {
        setMsgs((prev) => [...prev.slice(-80), "未払いの商品は壺に入れられない！先に代金を払ってください。"]);
        return;
      }
      if (it.type === "goal") {
        setMsgs((prev) => [...prev.slice(-80), "大事なものは壺に入れられない！"]);
        return;
      }
      const _isEquipped = p.weapon === it || p.armor === it || p.arrow === it || (p.rings || []).includes(it);
      if (_isEquipped && it.cursed) {
        setMsgs((prev) => [...prev.slice(-80), "呪われているので外せない！"]);
        return;
      }
      if (potOccupancyCount(pot) >= pot.capacity) {
        setMsgs((prev) => [...prev.slice(-80), `${itemDisplayName(pot, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames)}はいっぱいだ。`]);
        setPutMode(null);
        return;
      }
      _forceUnequip(p, it);
      p.inventory.splice(itemIdx, 1);
      if (!activePutMode.floorPot && itemIdx < activePutMode.potIdx) activePutMode.potIdx--;
      const ml = installPlayerHpMessageHook([], p);
      /* 回復・クライン・願いの壺など入れると物が消える壺では、ひとくいばこでも
         正体を現さずそのまま効果を発揮して消滅する。
         加熱の壺で薬・巻物・魔法書・食料が変化／焼失する場合のみ出現する。 */
      const _wouldChangeInPot = pot.potEffect === "boil" && (
        ["potion", "scroll", "spellbook"].includes(it.type)
        || (it.type === "food" && !(it.yabai && it.protected))
      );
      let _hitokuHandled = false;
      if (it._hitokuibako && _wouldChangeInPot) {
        const _res = revealHitokuibakoOnItemChange(dg, it, p, ml, { nameFn: dnameRef });
        if (_res === "identified") pot.contents.push(it);
        _hitokuHandled = true;
      }
      if (_hitokuHandled) {
        /* 出現済み（または判明して収納済み） */
      } else if (pot.potEffect === "boil") {
        if (it.type === "potion") {
          ml.push(`${dnameRef(it)}を加熱の壺に投じた！薬効が部屋中に広がった！`);
          const _boilRoom = findRoom(dg.rooms, p.x, p.y);
          const _potClr = { heal:"#88ffaa", fire:"#ff8844", poison:"#88ff88", sleep:"#ddffaa", paralyze:"#ffffaa", water:"#88ccff", levelup:"#ffff88" }[it.effect] || "#cc88ff";
          if (_boilRoom) {
            if (!consumeBarrier(p, ml)) applyPotionEffect(it.effect, it.value || 0, "player", p, dg, p, ml, lu, it.blessed || false, it.cursed || false);
            pushSplashAnim(p.x, p.y, _potClr);
            const _boilMons = dg.monsters.filter(
              (m) => !m.disguisedAsItem && monsterBodyCells(m).some(
                (c) => c.x >= _boilRoom.x && c.x < _boilRoom.x + _boilRoom.w &&
                       c.y >= _boilRoom.y && c.y < _boilRoom.y + _boilRoom.h,
              ),
            );
            for (const _bm of _boilMons) {
              if (!consumeBarrier(_bm, ml)) applyPotionEffect(it.effect, it.value || 0, "monster", _bm, dg, p, ml, lu, it.blessed || false, it.cursed || false);
              pushSplashAnim(_bm.x, _bm.y, _potClr);
            }
            for (const _bi of dg.items.filter(
              (fi) => fi.x >= _boilRoom.x && fi.x < _boilRoom.x + _boilRoom.w &&
                      fi.y >= _boilRoom.y && fi.y < _boilRoom.y + _boilRoom.h,
            )) {
              if (sr.current.dungeon !== dg) break;
              if (!dg.items.includes(_bi)) continue;
              const _br = applyPotionToItem(it.effect, it.value || 0, _bi, dg, ml, it.cursed || false, dnameRef, it.blessed || false, p);
              if (_br === "burn") {
                removeFloorItem(dg, _bi);
                chargeShopItem(_bi, dg, ml, p);
              } else if (_br === "changed") {
                chargeShopItem(_bi, dg, ml, p);
              } else if (_br === "gunpowder_explode") {
                removeFloorItem(dg, _bi);
                chargeShopItem(_bi, dg, ml, p);
                doGunpowderExplosion(_bi.x, _bi.y, dg, p, ml, lu, dnameRef(_bi));
              }
            }
          } else {
            ml.push("（回廊では薬効が拡散しにくい…薬液は足元に落ちた）");
            if (!consumeBarrier(p, ml)) applyPotionEffect(it.effect, it.value || 0, "player", p, dg, p, ml, lu, it.blessed || false, it.cursed || false);
            pushSplashAnim(p.x, p.y, _potClr);
          }
          pot.capacity = Math.max(0, pot.capacity - 1);
          // 呪われたレベルアップの薬でワープフラグが立った場合
          if (p._pendingWarpUp) {
            delete p._pendingWarpUp;
            if (p.depth > 1) {
              const _boilWarpNd = chgFloor(p, -1, true);
              if (_boilWarpNd) { sr.current.dungeon = _boilWarpNd; spawnFlockStalker(sr.current, p, _boilWarpNd, ml, -1); }
            } else if (onReturnToHub) {
              const _hasGoalBoil = p.inventory.some(i => i.type === "goal");
              endTurn(sr.current, p, ml);
              setMsgs((prev) => [...prev.slice(-80), ...ml]);
              sr.current = { ...sr.current };
              onReturnToHub({ earnedGold: p.gold, depth: p.depth, discoveries: getDiscoveries(), survived: true, returnItems: [...p.inventory], cleared: _hasGoalBoil });
              return;
            }
          }
          // 薬効発動後はアイテム欄を閉じる
          if (potOccupancyCount(pot) >= pot.capacity) ml.push(`${itemDisplayName(pot, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames)}はいっぱいになった。`);
          endTurn(sr.current, p, ml);
          setMsgs((prev) => [...prev.slice(-80), ...ml]);
          setPutMode(null);
          setShowInv(false);
          setSelIdx(null);
          setShowDesc(null);
          sr.current = { ...sr.current };
          setGs({ ...sr.current });
          return;
        } else if (it.type === "scroll" || it.type === "spellbook") {
          if (isItemProtected(it)) {
            ml.push(`${dnameRef(it)}は加護の力で熱から守られた！`);
            pot.contents.push(it);
          } else {
            ml.push(`${dnameRef(it)}は加熱の壺の熱で燃えてなくなった！`);
            pot.capacity = Math.max(0, pot.capacity - 1);
            /* 壺には残さない */
          }
        } else if (it.iceCream) {
          if (isItemProtected(it)) {
            ml.push(`${dnameRef(it)}は加護の力で熱から守られた！`);
            pot.contents.push(it);
          } else {
            ml.push(`${dnameRef(it)}は加熱の壺の熱で溶けて消滅した！`);
            pot.capacity = Math.max(0, pot.capacity - 1);
          }
        } else if (crumbleYabaiFood(it, "加熱の壺の熱", ml, dnameRef)) {
          pot.capacity = Math.max(0, pot.capacity - 1);
        } else if (it.type === "food" && it.yabai) {
          ml.push(`${dnameRef(it)}は加護の力で熱から守られた！`);
          pot.contents.push(it);
        } else if (it.type === "food" && it.rotten) {
          if (isItemProtected(it)) ml.push(`${dnameRef(it)}は加護の力で熱から守られた！`);
          else burnFoodItem(it, ml);
          pot.contents.push(it);
        } else if (it.type === "food" && !it.cooked) {
          it.value = it.value * 2;
          cookFoodMeta(it);
          it.name = "焼いた" + it.name;
          ml.push(`加熱の壺で${it.name}になった！`);
          pot.contents.push(it);
        } else if (it.type === "food" && it.cooked) {
          if (isItemProtected(it)) ml.push(`${dnameRef(it)}は加護の力で熱から守られた！`);
          else burnFoodItem(it, ml);
          pot.contents.push(it);
        } else {
          ml.push(`${dnameRef(it)}を加熱の壺に入れた。`);
          pot.contents.push(it);
        }
      } else if (pot.potEffect === "heal_pot") {
        /* 回復の壺：アイテムは消滅、プレイヤーHP+100 */
        const _isReverseHp = (p.reverseTurns || 0) > 0;
        const _hpRoom = Math.max(0, p.maxHp - p.hp);
        const _healAmt = _hpRoom > 0 ? Math.min(100, _hpRoom) : (_isReverseHp ? 100 : 0);
        if (_healAmt > 0) p.hp += _healAmt;
        pot.capacity = Math.max(0, pot.capacity - 1);
        if (p.hunger > 0) delete p._hungerDmgStarted;
        ml.push(`${dnameRef(it)}を${dnameRef(pot)}に捧げた。${_healAmt > 0
          ? (_isReverseHp ? `HPが${_healAmt}ダメージを受けた！` : `HPが${_healAmt}回復した！`)
          : "既に満タンだ。"}`);
        /* 壺には入れない（消滅） */
      } else if (pot.potEffect === "klein") {
        /* クラインの壺：アイテム消滅、逆転状態20ターン */
        applyReverseStatus(p, 20);
        pot.capacity = Math.max(0, pot.capacity - 1);
        ml.push(`${dnameRef(it)}を${dnameRef(pot)}に捧げた。${dnameRef(it)}は消えた！`);
        ml.push(`体の感覚が反転した！ダメージと回復が逆転する！(逆転${p.reverseTurns}ターン)`);
        /* 壺には入れない（消滅） */
      } else if (pot.potEffect === "wish_pot") {
        /* 願いの壺：入れた物は消え、壺も消えて願いUI */
        ml.push(`${dnameRef(it)}を${dnameRef(pot)}に捧げた…`);
        ml.push("壺が光り輝き、願いを叶えてくれそうだ！");
        /* 壺をインベントリ／床から除去 */
        if (activePutMode.floorPot) {
          dg.items = (dg.items || []).filter((fi) => fi !== pot);
        } else {
          const _pi = p.inventory.indexOf(pot);
          if (_pi !== -1) p.inventory.splice(_pi, 1);
        }
        setPutMode(null);
        setShowInv(false);
        setSelIdx(null);
        setShowDesc(null);
        setMsgs((prev) => [...prev.slice(-80), ...ml]);
        setWishMode({ source: "pot", endTurnOnCancel: true, autoSelect: !!activePutMode.hypnosis });
        sr.current = { ...sr.current };
        setGs({ ...sr.current });
        return;
      } else {
        const _potRes = applyPotEffect(pot, it, ml, dnameRef, dg, p);
        if (_potRes !== "hitokuibako") pot.contents.push(it);
      }
      const _potFull = (pot.potEffect === "heal_pot" || pot.potEffect === "klein") ? pot.capacity <= 0 : potOccupancyCount(pot) >= pot.capacity;
      if (_potFull)
        ml.push(`${itemDisplayName(pot, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames)}はいっぱいになった。`);
      endTurn(sr.current, p, ml);
      setMsgs((prev) => [...prev.slice(-80), ...ml]);
      if (!_potFull) {
        if (activePutMode.hypnosis || activePutMode.closeAfterPut || !potStillAvailable() || potOccupancyCount(pot) >= pot.capacity) {
          setPutMode(null);
        } else {
          setPutMode(activePutMode.floorPot ? { floorPot: activePutMode.floorPot } : { potIdx: p.inventory.indexOf(pot) });
          setPutMenuSel(0);
          setPutPage(0);
        }
        sr.current = { ...sr.current };
        setGs({ ...sr.current });
      } else {
        setPutMode(null);
        sr.current = { ...sr.current };
        setGs({ ...sr.current });
      }
    },
    [putMode, endTurn, setWishMode, lu, chgFloor, onReturnToHub],
  );
  const doOpenTakePot = useCallback(
    (target = {}) => {
      if (!sr.current) return;
      const { player: p, dungeon: dg } = sr.current;
      if (cannotActWithItems(p)) return;
      const isFloorPot = !!target?.floorPot;
      const pot = isFloorPot ? target.floorPot : p.inventory[target?.potIdx];
      const potStillAvailable = isFloorPot
        ? !!dg?.items?.includes(pot) && pot.x === p.x && pot.y === p.y
        : !!pot && p.inventory.includes(pot);
      if (!potStillAvailable || pot.type !== "pot") {
        setMsgs((prev) => [...prev.slice(-80), "その壺はもう使える場所にない。"]);
        return;
      }
      if (pot._hitokuibako) {
        const ml = installPlayerHpMessageHook([], p);
        const _potName = itemDisplayName(pot, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames);
        revealHitokuibakoItem(dg, pot, p, ml, { beforeName: _potName });
        setShowInv(false);
        setSelIdx(null);
        setShowDesc(null);
        endTurn(sr.current, p, ml);
        setMsgs((prev) => [...prev.slice(-80), ...ml]);
        sr.current = { ...sr.current };
        setGs({ ...sr.current });
        return;
      }
      if (pot.shopPrice != null || pot._shopId != null) {
        setMsgs((prev) => [...prev.slice(-80), "店の壺からは取り出せない！先に代金を払ってください。"]);
        return;
      }
      if (!isPreservationPot(pot)) {
        setMsgs((prev) => [...prev.slice(-80), `${dnameRef(pot)}からは中身を取り出せない！`]);
        return;
      }
      if (!Array.isArray(pot.contents) || pot.contents.length === 0) {
        setMsgs((prev) => [...prev.slice(-80), `${dnameRef(pot)}は空だ。`]);
        return;
      }
      const potKey = getIdentKey(pot);
      const wasUnknown = !!(potKey && sr.current.ident && !sr.current.ident.has(potKey));
      const fakeName = wasUnknown ? dnameRef(pot) : null;
      if (wasUnknown) {
        sr.current.ident.add(potKey);
        trackItem(pot);
      }
      const resolvedPotName = dnameRef(pot);
      const openMsgs = [];
      if (wasUnknown && fakeName && fakeName !== resolvedPotName) {
        openMsgs.push(`${fakeName}は${resolvedPotName}だった！`);
      }
      openMsgs.push(`${resolvedPotName}から取り出すアイテムを選んでください...(${potOccupancyCount(pot)}/${pot.capacity})`);
      setMsgs((prev) => [...prev.slice(-80), ...openMsgs]);
      setPutMode(isFloorPot ? { action: "take", floorPot: pot } : { action: "take", potIdx: p.inventory.indexOf(pot) });
      setPutMenuSel(0);
      setPutPage(0);
      setShowInv(false);
      setSelIdx(null);
      setShowDesc(null);
      sr.current = { ...sr.current };
      setGs({ ...sr.current });
    },
    [],
  );
  const doTakeFromPot = useCallback(
    (contentIdx, putModeOverride = null) => {
      const activeMode = putModeOverride || putMode;
      if (!sr.current || !activeMode || activeMode.action !== "take") return;
      const { player: p } = sr.current;
      if (cannotActWithItems(p)) return;
      const pot = activeMode.floorPot || p.inventory[activeMode.potIdx];
      if (!pot || pot.type !== "pot") {
        setPutMode(null);
        return;
      }
      const potStillAvailable = () => activeMode.floorPot
        ? !!sr.current?.dungeon?.items?.includes(pot) &&
          pot.x === sr.current.player.x && pot.y === sr.current.player.y
        : !!sr.current?.player?.inventory?.includes(pot);
      if (!potStillAvailable()) {
        setPutMode(null);
        setMsgs((prev) => [...prev.slice(-80), "その壺はもう使える場所にない。"]);
        return;
      }
      if (!isPreservationPot(pot)) {
        setPutMode(null);
        setMsgs((prev) => [...prev.slice(-80), `${dnameRef(pot)}からは中身を取り出せない！`]);
        return;
      }
      if (pot.shopPrice != null || pot._shopId != null) {
        setPutMode(null);
        setMsgs((prev) => [...prev.slice(-80), "店の壺からは取り出せない！先に代金を払ってください。"]);
        return;
      }
      if (!Array.isArray(pot.contents) || contentIdx < 0 || contentIdx >= pot.contents.length) return;
      if (p.inventory.length >= (p.maxInventory || 30)) {
        setMsgs((prev) => [...prev.slice(-80), "持ち物がいっぱいで取り出せない！"]);
        return;
      }
      const potKey = getIdentKey(pot);
      const wasUnknown = !!(potKey && sr.current.ident && !sr.current.ident.has(potKey));
      const fakeName = wasUnknown ? dnameRef(pot) : null;
      if (wasUnknown) {
        sr.current.ident.add(potKey);
        trackItem(pot);
      }
      const [takenItem] = pot.contents.splice(contentIdx, 1);
      p.inventory.push(takenItem);
      const ml = installPlayerHpMessageHook([], p);
      if (wasUnknown && fakeName && fakeName !== dnameRef(pot)) {
        ml.push(`${fakeName}は${dnameRef(pot)}だった！`);
      }
      ml.push(`${dnameRef(pot)}から${dnameRef(takenItem)}を取り出した。`);
      endTurn(sr.current, p, ml);
      setMsgs((prev) => [...prev.slice(-80), ...ml]);
      const nextPotIdx = activeMode.floorPot ? null : p.inventory.indexOf(pot);
      const canContinue = potStillAvailable() &&
        isPreservationPot(pot) &&
        (activeMode.floorPot || nextPotIdx >= 0) &&
        (pot.contents?.length || 0) > 0 &&
        !activeMode.closeAfterTake;
      if (canContinue) {
        const totalPages = Math.max(1, Math.ceil(pot.contents.length / 10));
        const nextPage = Math.min(Math.floor(contentIdx / 10), totalPages - 1);
        const nextPageLen = Math.min(10, pot.contents.length - nextPage * 10);
        const nextSel = Math.min(contentIdx % 10, Math.max(0, nextPageLen - 1));
        setPutMode(activeMode.floorPot ? { action: "take", floorPot: activeMode.floorPot } : { action: "take", potIdx: nextPotIdx });
        setPutPage(nextPage);
        setPutMenuSel(nextSel);
      } else {
        setPutMode(null);
        setPutPage(0);
        setPutMenuSel(0);
      }
      sr.current = { ...sr.current };
      setGs({ ...sr.current });
    },
    [putMode, endTurn],
  );
  const doBreakPot = useCallback(
    (idx) => {
      if (!sr.current) return;
      const { player: p, dungeon: dg } = sr.current;
      if (cannotActWithItems(p)) return;
      const it = p.inventory[idx];
      if (!it || it.type !== "pot") return;
      p.inventory.splice(idx, 1);
      const ml = installPlayerHpMessageHook([], p);
      if (it._hitokuibako) {
        const _res = revealHitokuibakoOnItemChange(dg, it, p, ml, { nameFn: dnameRef });
        if (_res === "identified") p.inventory.splice(idx, 0, it);
        endTurn(sr.current, p, ml);
        if (ml.length) setMsgs((prev) => [...prev.slice(-80), ...ml]);
        setSelIdx(null);
        setShowDesc(null);
        setShowInv(false);
        sr.current = { ...sr.current };
        setGs({ ...sr.current });
        return;
      }
      ml.push(`${dnameRef(it)}を割った！`);
      try {
        scatterPotContents(it, dg, p.x, p.y, p, ml, lu, dnameRef);
      } catch (e) {
        console.error("doBreakPot error:", e);
        ml.push("壺の処理中にエラーが発生した。");
      }
      endTurn(sr.current, p, ml);
      if (ml.length) setMsgs((prev) => [...prev.slice(-80), ...ml]);
      setSelIdx(null);
      setShowDesc(null);
      setShowInv(false);
      sr.current = { ...sr.current };
      setGs({ ...sr.current });
    },
    [lu, endTurn],
  );
  const execDirection = useCallback(
    (dx, dy) => {
      if (!throwMode || !sr.current) return;
      const { idx, mode } = throwMode;
      const { player: p, dungeon: dg } = sr.current;
      if (cannotActWithItems(p)) return;
      const _selectedProjectile = mode === "shoot_equipped" ? p.arrow : p.inventory[idx];
      if (_selectedProjectile?.rightStone) { dx = 1; dy = 0; }
      const ml = installPlayerHpMessageHook([], p);
      const _skSnap = dg.monsters.filter(m => m.type === "shopkeeper").map(m => ({ m, hp: m.hp }));
      let springWish = null;
      /* 遠投判定（投げ・射撃にのみ影響） */
      const _throwRelated = (mode === "shoot_equipped" || mode === "shoot" || mode === "throw" || !mode);
      const _rawFcMode = _throwRelated ? getFarcastMode(p.x, p.y, dg) : false;
      /* 遠投の指輪：常に遠投状態 */
      const _fcMode = (_throwRelated && hasRingEffect(p, "farcast_ring") && _rawFcMode !== "cursed")
        ? "farcast" : _rawFcMode;
      const _isFarcast = _fcMode === "farcast";
      const _isCursedFc = _fcMode === "cursed";
      const _maxRange = _isCursedFc ? 1 : _isFarcast ? FARCAST_RANGE : 10;
      /* 下手投げの指輪：命中率0%（方向はそのまま、敵に当たっても必ず外れる） */
      const _forceMiss = _throwRelated && hasRingEffect(p, "miss_throw_ring");
      const shootWithPitfallBag = (itemIdx, outgoingBolt, options) =>
        withPitfallBag(() => shootArrow(p, dg, itemIdx, dx, dy, ml, lu, bigboxAddItem, pushAnim, outgoingBolt, options));
      const restoreFloorArrowRemaining = () => {
        if (floorArrowRef?.current) {
          const _fa = floorArrowRef.current;
          floorArrowRef.current = null;
          const _faI = p.inventory.indexOf(_fa);
          if (_faI !== -1) {
            p.inventory.splice(_faI, 1);
            withPitfallBag(() => placeItemAt(dg, p.x, p.y, _fa, ml, new Set(), 0, p));
          }
        }
      };
      if (mode === "shoot_equipped") {
        if (!p.arrow || p.arrow.count <= 0) {
          ml.push("矢がない！");
          setThrowMode(null);
          setMsgs((prev) => [...prev.slice(-80), ...ml]);
          return;
        }
        shootEquippedProjectile(p, dg, dx, dy, ml, {
          lu, bigboxAddItem, withPitfallBag,
          nameFn: item => itemDisplayName(item, sr.current.fakeNames, sr.current.ident, sr.current.nicknames),
        });
      } else if (mode === "shoot") {
        const it = p.inventory[idx];
        if (!it) {
          setThrowMode(null);
          return;
        }
        if (hasRingEffect(p, "wakka_ring") && !it.specialProjectile && hasWakkaTargetInRange(dg, p)) {
          shootWithPitfallBag(idx, null, {
            forceMiss: _forceMiss,
            wakka: true,
          });
          if (p.arrow && !p.inventory.includes(p.arrow)) p.arrow = null;
          /* 床から拾って射った矢は、残弾があれば足元へ戻す。 */
          restoreFloorArrowRemaining();
          endTurn(sr.current, p, ml);
          if (ml.length) setMsgs((prev) => [...prev.slice(-80), ...ml]);
          setThrowMode(null);
          sr.current = { ...sr.current };
          setGs({ ...sr.current });
          return;
        }
        const _shColor = it.specialProjectile ? "#d08cff" : it.poison ? "#60d060" : it.pierce ? "#ff8844" : "#d0a050";
        const _shOutBolt = it.specialProjectile ? null : pushBoltAnim(p.x, p.y, dx, dy, dg, _shColor, true);
        shootWithPitfallBag(idx, _shOutBolt, { forceMiss: _forceMiss });
        if (p.arrow && !p.inventory.includes(p.arrow)) p.arrow = null;
        /* 床から射った矢/石は残量を床に戻す */
        restoreFloorArrowRemaining();
      } else if (mode === "wand_wave") {
        const floorWand = throwMode.floorWand;
        const it = floorWand ?? p.inventory[idx];
        if (!it || it.type !== "wand" || (floorWand && (!dg.items.includes(it) || it.x !== p.x || it.y !== p.y))) {
          setThrowMode(null);
          return;
        }
        if ((it.charges ?? 0) <= 0) {
          ml.push(`${dnameRef(it)}を振ったが、力が残っていない...`);
        } else if (it.effect === "wish") {
          /* 願いの杖：回数消費は願い成功時。キャンセルなら消費なし */
          if (inMagicSealRoom(p.x, p.y, dg) || (p.sealedTurns || 0) > 0) {
            ml.push(`${dnameRef(it)}を振ったが、魔法が封印されている！`);
            endTurn(sr.current, p, ml);
            setMsgs((prev) => [...prev.slice(-80), ...ml]);
            setThrowMode(null);
            sr.current = { ...sr.current };
            setGs({ ...sr.current });
            return;
          }
          ml.push(`${dnameRef(it)}を振った！願いを叶えてくれそうだ…`);
          ml.push("「何を願う？」");
          setThrowMode(null);
          setShowInv(false);
          setMsgs((prev) => [...prev.slice(-80), ...ml]);
          setWishMode({ source: "wand", wandId: it.id, wand: it, wandOnFloor: !!floorWand, endTurnOnCancel: false, autoSelect: !!throwMode?.hypnosis });
          sr.current = { ...sr.current };
          setGs({ ...sr.current });
          return;
        } else {
        const _wandBm = getBlessMultiplier(it);
        const _wandChargesIdentified = !!it.fullIdent;
        it.charges--;
        if (!_wandChargesIdentified) it._usedCount = (it._usedCount || 0) + 1;
        const _chargesStr = formatWandUseSuffix(it);
        if (inMagicSealRoom(p.x, p.y, dg) || (p.sealedTurns || 0) > 0) {
          ml.push(`${dnameRef(it)}を振ったが、魔法が封印されている！${_chargesStr}`);
        } else {
          ml.push(`${dnameRef(it)}を振った！${_chargesStr}${it.blessed ? "（祝福）" : it.cursed ? "（呪い）" : ""}`);
          const _wandItemDName = (gi) => itemDisplayName(gi, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames);
          const _wandBigboxDName = (bb) => bbDisplayName(bb, sr.current);
          /* 杖発射前のプレイヤー位置を記録（ワープ系の盗賊判定用） */
          const _preWandPx = p.x, _preWandPy = p.y;
          pushBoltAnim(p.x, p.y, dx, dy, dg, it.effect);
          /* ===== 物知りの杖 特別処理 ===== */
          if (it.effect === "sage") {
            const _identSet = sr.current.ident;
            const _isCursed = !!it.cursed;
            // 識別処理ヘルパー
            const _sageIdentItem = (gi) => {
              if (gi?._hitokuibako) {
                if (_isCursed) {
                  if (!gi._hitokuibako.identified) {
                    ml.push(`${_wandItemDName(gi)}には効果がなかった。【呪】`);
                    return;
                  }
                  const _wasName = gi._hitokuibako.name || "ひとくいばこ";
                  gi._hitokuibako.identified = false;
                  gi.fullIdent = false;
                  gi.bcKnown = false;
                  ml.push(`${_wasName}の識別が失われた…【呪】`);
                } else {
                  const _wasKnown = !!gi._hitokuibako.identified;
                  const _before = _wandItemDName(gi);
                  const _res = identifyHitokuibakoItem(gi, _before);
                  const _monName = _res?.monName || gi._hitokuibako.name || "ひとくいばこ";
                  ml.push(_wasKnown
                    ? `${_monName}はすでに正体が判明している。`
                    : `${_before}は${_monName}だと判明した！`);
                }
                return;
              }
              if (_isCursed) {
                const _k2 = getIdentKey(gi);
                if (_k2) _identSet.delete(_k2);
                gi.fullIdent = false;
                gi.bcKnown = false;
                ml.push(`${_wandItemDName(gi)}が未識別に戻った！【呪】`);
              } else {
                const _k2 = getIdentKey(gi);
                if (_k2) { const _wasU2 = !_identSet.has(_k2); _identSet.add(_k2); if (_wasU2) trackItem(gi); }
                gi.fullIdent = true;
                gi.bcKnown = true;
                ml.push(`${resolveItemName(gi, dnameRef)}が識別された！`);
              }
            };
            // レイ走査
            let _hitWall = false;
            let _wallX = 0, _wallY = 0;
            for (let _step = 1; _step <= 20; _step++) {
              const _tx = p.x + dx * _step, _ty = p.y + dy * _step;
              if (_tx < 0 || _tx >= MW || _ty < 0 || _ty >= MH || dg.map[_ty][_tx] === T.WALL || dg.map[_ty][_tx] === T.BWALL) {
                _hitWall = true; _wallX = _tx; _wallY = _ty; break;
              }
              // 敵・罠 → 効果なし、停止
              const _sageMon = dg.monsters.find(m => monsterOccupiesCell(m, _tx, _ty));
              if (_sageMon) {
                ml.push(`${_sageMon.name}　HP:${_sageMon.hp}/${_sageMon.maxHp}　攻撃:${_sageMon.atk}　防御:${_sageMon.def}`);
                break;
              }
              if (dg.traps?.some(tr => tr.x === _tx && tr.y === _ty)) {
                ml.push("杖の光が罠を通り過ぎた。"); break;
              }
              // 大箱
              const _sbb = dg.bigboxes?.find(b => b.x === _tx && b.y === _ty);
              if (_sbb) {
                if (_isCursed) { clearBigboxKindIdentified(sr.current, _sbb); _sbb.revealed = false; ml.push(`大箱が謎の存在に戻った！【呪】`); }
                else { markBigboxKindIdentified(sr.current, _sbb); _sbb.revealed = true; trackBigbox(_sbb); ml.push(`大箱「${_sbb.name}」の正体が明らかになった！`); }
                break;
              }
              // 地面のアイテム
              const _sgi = dg.items?.find(gi => gi.x === _tx && gi.y === _ty);
              if (_sgi) {
                _sageIdentItem(_sgi); break;
              }
            }
            // 壁に当たってはね返り → プレイヤーに直線で届くか確認
            if (_hitWall) {
              // 壁の手前マスから逆方向に走査
              let _hitsPlayer = true;
              for (let _bs = 1; ; _bs++) {
                const _bx = (_wallX - dx * _bs), _by = (_wallY - dy * _bs);
                if (_bx === p.x && _by === p.y) break; // プレイヤーに到達
                if (_bx < 0 || _bx >= MW || _by < 0 || _by >= MH || dg.map[_by][_bx] === T.WALL || dg.map[_by][_bx] === T.BWALL) { _hitsPlayer = false; break; }
              }
              if (_hitsPlayer) {
                const _identCount = (!_isCursed && it.blessed) ? 2 : 1;
                const _picked = takeRandomSageInventoryItems(p.inventory, _identSet, {
                  cursed: _isCursed,
                  count: _identCount,
                });
                if (_picked.length > 0) {
                  ml.push("杖の光が壁に跳ね返り自分に当たった！");
                  for (const _ri of _picked) _sageIdentItem(_ri);
                } else {
                  ml.push("杖の光が壁に跳ね返ったが、識別できるものがなかった。");
                }
              }
            }
          } else {
            fireWandBolt(p, dg, it.effect, dx, dy, ml, lu, bigboxAddItem, _wandBm, _wandItemDName, _wandBigboxDName, {
              onSpringWish: spring => { springWish = spring; },
            });
          }
          /* プレイヤー位置が変わった場合、ショップ離脱盗賊チェック */
          if (p.x !== _preWandPx || p.y !== _preWandPy) {
            const _wAllShops = getShops(dg);
            for (const _ws of _wAllShops) {
              if (!_ws.room) continue;
              const _wWasIn = _preWandPx >= _ws.room.x && _preWandPx < _ws.room.x + _ws.room.w &&
                              _preWandPy >= _ws.room.y && _preWandPy < _ws.room.y + _ws.room.h;
              const _wNowIn = p.x >= _ws.room.x && p.x < _ws.room.x + _ws.room.w &&
                              p.y >= _ws.room.y && p.y < _ws.room.y + _ws.room.h;
              if (_wWasIn && !_wNowIn && _ws.unpaidTotal > 0) {
                declareShopTheft(p, dg, ml, { message: "店から盗んで逃げた！" });
                break;
              }
            }
          }
          if (p._pendingWarpUp) {
            delete p._pendingWarpUp;
            if (p.depth > 1) {
              const _warpNd = chgFloor(p, -1, true);
              if (_warpNd) { sr.current.dungeon = _warpNd; spawnFlockStalker(sr.current, p, _warpNd, ml, -1); }
            } else if (onReturnToHub) {
              const _hasGoalWv = p.inventory.some(i => i.type === "goal");
              endTurn(sr.current, p, ml);
              setMsgs((prev) => [...prev.slice(-80), ...ml]);
              sr.current = { ...sr.current };
              onReturnToHub({ earnedGold: p.gold, depth: p.depth, discoveries: getDiscoveries(), survived: true, returnItems: [...p.inventory], cleared: _hasGoalWv });
              return;
            }
          }
        }
        /* 回数0の杖はインベントリに残す（投げ当ては引き続き有効） */
        } /* end else (charges > 0) */
      } else if (mode === "cast_spell") {
        const spellDef = SPELLS.find((s) => s.id === idx);
        if (!spellDef) { setThrowMode(null); return; }
        const _csLv = (p.spellLevels?.[spellDef.id] || 1);
        const _csCost = spellDef.fixedMpCost
          ? spellDef.mpCost
          : Math.max(1, Math.round(spellDef.mpCost * (1 - (_csLv - 1) * 0.15)));
        if (inMagicSealRoom(p.x, p.y, dg) || (p.sealedTurns || 0) > 0) {
          ml.push(`魔法が封印されている！MPは消費しない。`);
        } else if ((p.mp || 0) < _csCost) {
          ml.push(`MPが足りない！(必要:${_csCost} 現在:${p.mp || 0})`);
        } else {
          p.mp = (p.mp || 0) - _csCost;
          ml.push(`${spellDef.name}を唱えた！[MP -${_csCost}]`);
          if (spellDef.id === "fire_bolt") {
            /* 炎の魔法：着弾点で爆発（周囲8マスにも爆風） */
            pushBoltAnim(p.x, p.y, dx, dy, dg, "#ff4400");
            const _fbLand = castSpellBolt(p, dg, spellDef, dx, dy, ml, lu, _csLv);
            applyFireSpellBlast(dg, p, _fbLand, ml, lu, _csLv);
          } else {
            pushBoltAnim(p.x, p.y, dx, dy, dg, "#60a0ff");
            castSpellBolt(p, dg, spellDef, dx, dy, ml, lu, _csLv);
          }
        }
      } else {
        const it = p.inventory[idx];
        if (!it) {
          setThrowMode(null);
          return;
        }
        if (it.type === "goal") {
          ml.push("大事なものは投げられない！");
          setThrowMode(null);
          if (ml.length) setMsgs((prev) => [...prev.slice(-80), ...ml]);
          sr.current = { ...sr.current }; setGs({ ...sr.current });
          return;
        }
        _forceUnequip(p, it);
        if (hasGravityPentacle(dg, p.x, p.y)) {
          const _isPartialStack = it.type === "arrow" && !it.specialProjectile && throwMode.bundle !== true;
          let _dropped = it;
          let _label = null;
          if (_isPartialStack) {
            it.count--;
            if (it.count <= 0) {
              p.inventory.splice(idx, 1);
              if (p.arrow === it) p.arrow = null;
            }
            _dropped = makeArrowUnitFromStack(it);
          } else {
            const _cnt = Number(it.count) || 1;
            if (it.type === "arrow" && _cnt > 1) {
              _label = (it.stone || it.magicStone || it.iceChunk || it.specialProjectile)
                ? `${dnameRef(it)}(${_cnt}個)`
                : `${dnameRef(it)}(${_cnt}本)`;
            }
            p.inventory.splice(idx, 1);
            if (p.arrow === it) p.arrow = null;
          }
          withPitfallBag(() => dropProjectileAtFeetByGravity(p, dg, _dropped, ml, p, lu, {
            bbFn: bigboxAddItem,
            nameFn: dnameRef,
            verb: "投げた",
            label: _label,
          }));
          restoreFloorArrowRemaining();
          endTurn(sr.current, p, ml);
          if (ml.length) setMsgs((prev) => [...prev.slice(-80), ...ml]);
          setThrowMode(null);
          sr.current = { ...sr.current };
          setGs({ ...sr.current });
          return;
        }
        const triggerLandingTrap = (x, y) =>
          triggerThrownItemLandingTrap(dg, x, y, it, p, ml, { nameFn: dnameRef, luFn: lu, bbFn: bigboxAddItem });
        const breakThrownPotionAt = (x, y) => {
          if (it._hitokuibako) {
            if (!revealHitokuibakoItem(dg, it, p, ml, { x, y, beforeName: dnameRef(it), luFn: lu })) {
              placeItemAt(dg, x, y, it, ml, new Set(), 0, p);
            }
            return;
          }
          if (it.effect === "water") applyWaterSplash(dg, x, y, !!it.blessed, !!it.cursed, ml, p, lu, dnameRef);
          else splashPotion(dg, x, y, it.effect, it.value || 0, p, ml, lu, !!it.blessed, !!it.cursed, dnameRef);
        };
        const reflectThrownPotion = (reflector, x, y) => {
          ml.push(`${dnameRef(it)}が${reflector.name}に弾き返された！`);
          pushItemReturnAnim(x, y, p.x, p.y, it.tile);
          breakThrownPotionAt(p.x, p.y);
        };

        /* ── ワッカの指輪：特殊飛び道具以外を魔法の石のようにホーミング ── */
        const _wakkaRingThrow = mode === "throw" && hasRingEffect(p, "wakka_ring") && !it.specialProjectile && !it.rightStone;
        const _wakkaTarget = _wakkaRingThrow
          ? [...dg.monsters]
            .filter(mn => !mn.disguisedAsItem && !mn.isPlayerClone && (mn.hp ?? 1) > 0 &&
              Math.max(Math.abs(mn.x - p.x), Math.abs(mn.y - p.y)) <= 10)
            .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0]
          : null;
        if (_wakkaRingThrow && (_isFarcast || _wakkaTarget)) {
          const _isSingleUnitThrow = throwMode.bundle === false && (it.stone || it.magicStone || it.iceChunk || it.bombArrow);
          let _wakkaItem = it;
          if (_isSingleUnitThrow) {
            it.count = Math.max(0, (Number(it.count) || 1) - 1);
            if (it.count <= 0) {
              p.inventory.splice(idx, 1);
              if (p.arrow === it) p.arrow = null;
            }
            peelShopArrowUnit(it);
            _wakkaItem = makeArrowUnitFromStack(it);
          } else {
            p.inventory.splice(idx, 1);
            if (p.arrow === it) p.arrow = null;
          }
          const _wakkaName = dnameRef(_wakkaItem);
          if (!_isFarcast && _wakkaTarget) {
            pushItemFlyAnim(p.x, p.y, _wakkaTarget.x, _wakkaTarget.y, _wakkaItem.tile, null, { flightArc: true });
          }
          ml.push(_wakkaName + "を投げた！");
          if (_isFarcast) {
            ml.push(_wakkaName + "は遠投の力で消滅した。");
          } else {
            const _wakkaDodgeMode = getDodgePentacleMode(dg, _wakkaTarget.x, _wakkaTarget.y);
            if (_wakkaDodgeMode === "dodge") {
              ml.push("みかわしの魔方陣の加護で" + _wakkaTarget.name + "に" + _wakkaName + "が当たらなかった！");
              const { x, y } = _wakkaTarget;
              withPitfallBag(() => {
                if (it.type === "potion" || it.type === "pot") {
                  if (triggerLandingTrap(x, y)) return;
                  if (it.type === "potion") breakThrownPotionAt(x, y);
                  else scatterPotContents(it, dg, x, y, p, ml, lu, dnameRef);
                } else {
                  placeItemAt(dg, x, y, _wakkaItem, ml, new Set(), 0, p);
                }
              });
            } else if (monReflectsProjectiles(_wakkaTarget)) {
              if (it._hitokuibako) {
                ml.push(`${_wakkaName}が${_wakkaTarget.name}に弾き返された！`);
                pushItemReturnAnim(_wakkaTarget.x, _wakkaTarget.y, p.x, p.y, it.tile);
                applyHitokuibakoPhysicalHitToPlayer(it, dg, p, ml, {
                  nameFn: dnameRef,
                  deathCause: `${_wakkaTarget.name}に跳ね返された${_wakkaName}に当たって`,
                  hitMessage: (dmg) => `跳ね返された${_wakkaName}が${pl()}に命中！${dmg}ダメージ！`,
                });
                if (!revealHitokuibakoItem(dg, it, p, ml, { x: p.x, y: p.y, beforeName: _wakkaName, luFn: lu })) {
                  withPitfallBag(() => placeItemAt(dg, p.x, p.y, it, ml, new Set(), 0, p));
                }
              } else if (it.type === "potion") reflectThrownPotion(_wakkaTarget, _wakkaTarget.x, _wakkaTarget.y);
              else if (it.type === "pot") {
                ml.push(`${_wakkaName}が${_wakkaTarget.name}に弾き返された！`);
                pushItemReturnAnim(_wakkaTarget.x, _wakkaTarget.y, p.x, p.y, it.tile);
                if (!consumeBarrier(p, ml)) {
                  const _wpDmg = calcProjectileDmg(p, 5, 0);
                  p.deathCause = `${_wakkaTarget.name}に跳ね返された${_wakkaName}に当たって`;
                  p.hp -= _wpDmg;
                  ml.push(`跳ね返された${_wakkaName}が${pl()}に命中！${_wpDmg}ダメージ！`);
                  interruptPlayerSleep(p, ml);
                  resolveParalysisHit(p, ml);
                  if (it.potEffect === "imprison") {
                    const _impRes = confinePlayerInImprisonPot(it, p, dg, ml, dnameRef);
                    if (_impRes === true) p.inventory.push(it);
                    else scatterPotContents(it, dg, p.x, p.y, p, ml, lu, dnameRef, { killerMon: _wakkaTarget, sourceIsPlayer: false });
                  } else {
                    scatterPotContents(it, dg, p.x, p.y, p, ml, lu, dnameRef, { killerMon: _wakkaTarget, sourceIsPlayer: false });
                  }
                }
              } else {
                ml.push(`${_wakkaName}が${_wakkaTarget.name}に弾き返された！`);
                pushItemReturnAnim(_wakkaTarget.x, _wakkaTarget.y, p.x, p.y, it.tile);
                if (!consumeBarrier(p, ml)) {
                  const _wkAtk = it.type === "gold" ? 0 : (it.atk || thrownItemAttack(it));
                  const _wkDmg = it.type === "gold" ? Math.max(1, Math.floor((it.value || 0) / 10)) : calcProjectileDmg(p, _wkAtk, 0);
                  p.deathCause = `${_wakkaTarget.name}に跳ね返された${_wakkaName}に当たって`;
                  p.hp -= _wkDmg;
                  ml.push(`跳ね返された${_wakkaName}が${pl()}に命中！${_wkDmg}ダメージ！消滅した。`);
                  interruptPlayerSleep(p, ml);
                  resolveParalysisHit(p, ml);
                  if (it.type === "arrow" && it.poison) {
                    if (hasRingEffect(p, "antidote_ring")) ml.push("毒消しの指輪が毒を防いだ！");
                    else {
                      const _poison = applyPlayerPoison(p);
                      ml.push(statusResultMessage(_poison, `毒矢で毒状態(${_poison.turns}ターン)になった！${_poison.atkLoss > 0 ? "攻撃力が下がった！" : ""}`));
                    }
                  } else if (it.type === "food" && it.yabai) {
                    if (hasAbility(p.armor, "yabai_proof")) {
                      ml.push("防具がヤバイ食料の効果を防いだ！(耐ヤバイ食料)");
                    } else {
                      const _rfyDmg = rng(15, 25);
                      p.hp -= _rfyDmg;
                      p.deathCause = "跳ね返されたヤバイ食料に当たって";
                      ml.push(`ヤバイ食料がぶつかって食べさせられた！さらに${_rfyDmg}ダメージ！`);
                      if (hasRingEffect(p, "antidote_ring")) ml.push("毒消しの指輪が毒を防いだ！");
                      else {
                        const _poison = applyYabaiPoison(p, "player");
                        ml.push(statusResultMessage(_poison, `食中毒になった！毒状態(${_poison.turns}ターン)になった！${_poison.atkLoss > 0 ? `攻撃力が${_poison.atkLoss}下がった！` : ""}`));
                      }
                      if (!isStatusImmune(p, ml)) {
                        const _rfAilments = [];
                        if (hasAbility(p.armor, "confuse_proof")) ml.push("防具が混乱を防いだ！(耐混乱)");
                        else {
                          const _rfConfuseT = statusTurns("confuse", { kind: "player" });
                          if (applyPlayerConfusion(p, _rfConfuseT, ml)) _rfAilments.push(`混乱(${_rfConfuseT}ターン)`);
                        }
                        if (hasAbility(p.armor, "bewitch_proof")) ml.push("防具が幻惑を防いだ！(耐惑わし)");
                        else {
                          const _rfBewitchT = statusTurns("bewitch", { kind: "player" });
                          p.bewitchedTurns = (p.bewitchedTurns || 0) + _rfBewitchT;
                          _rfAilments.push(`幻惑(${_rfBewitchT}ターン)`);
                        }
                        if (hasAbility(p.armor, "slow_proof")) ml.push("防具が鈍足を防いだ！(耐鈍足)");
                        else {
                          const _rfSlowT = statusTurns("slow", { kind: "player" });
                          p.slowTurns = (p.slowTurns || 0) + _rfSlowT;
                          _rfAilments.push(`鈍足(${_rfSlowT}ターン)`);
                        }
                        if (_rfAilments.length > 0) ml.push(`${_rfAilments.join("・")}状態になった！`);
                      }
                    }
                  } else if (it.type === "food" && it.rotten && !it.yabai) {
                    if (hasRingEffect(p, "antidote_ring")) ml.push("毒消しの指輪が毒を防いだ！");
                    else {
                      const _poison = applyPlayerPoison(p);
                      ml.push(statusResultMessage(_poison, `腐った食料がぶつかった！毒状態(${_poison.turns}ターン)になった！${_poison.atkLoss > 0 ? "攻撃力が下がった！" : ""}`));
                    }
                  }
                  if (it.type === "food") applyFoodEffectsOnHit(it, "player", p, dg, p, ml, lu);
                  if (it.type === "wand") {
                    const _rfSnap = { type: "wand", effect: it.effect, charges: it.charges ?? 0, blessed: !!it.blessed, cursed: !!it.cursed, name: it.name };
                    const _wrDx = Math.sign(p.x - _wakkaTarget.x) || 1, _wrDy = Math.sign(p.y - _wakkaTarget.y) || 0;
                    withPitfallBag(() => triggerWandBreakEffect(_rfSnap, p.x, p.y, dg, p, ml, lu, {
                      singleTargetKind: "player", singleTarget: p, effectDx: -_wrDx, effectDy: -_wrDy,
                    }));
                  }
                }
              }
            } else {
              const _wakkaWasMole = monSubmergesProjectiles(_wakkaTarget);
              if (_wakkaWasMole) _wakkaTarget._wakkaRingHit = true;
              try {
                throwItemAlongLine(p, dg, _wakkaItem, 0, 0, 10, ml, p, lu, {
                  homingTarget: _wakkaTarget,
                  bypassDodgemole: true,
                  skipProjectileAnim: true,
                  nameFn: dnameRef,
                  bbFn: bigboxAddItem,
                  animColor: "#cc88ff",
                });
              } finally {
                if (_wakkaWasMole) delete _wakkaTarget._wakkaRingHit;
              }
            }
          }
          restoreFloorArrowRemaining();
          endTurn(sr.current, p, ml);
          if (ml.length) setMsgs((prev) => [...prev.slice(-80), ...ml]);
          setThrowMode(null);
          sr.current = { ...sr.current };
          setGs({ ...sr.current });
          return;
        }
        if (_wakkaRingThrow && !_isFarcast && !_wakkaTarget && !it.magicStone) {
          ml.push("近くに敵がいない！通常の軌道で投げた。");
        }

        /* ── ひとくいばこ：物理投擲ダメージのみ与えて出現する（偽装先の特殊効果は一切出さない） ── */
        if (it._hitokuibako) {
          p.inventory.splice(idx, 1);
          if (p.arrow === it) p.arrow = null;
          const _hCnt = it.type === "arrow" ? Math.max(1, Number(it.count) || 1) : 1;
          const _hBase = dnameRef(it);
          const _hName = _hCnt > 1
            ? ((it.stone || it.magicStone || it.iceChunk || it.specialProjectile) ? `${_hBase}(${_hCnt}個)` : `${_hBase}(${_hCnt}本)`)
            : _hBase;
          if (_isFarcast) {
            pushItemFlyAnimAlongWind(dg, p.x, p.y, dx, dy, _maxRange, it.tile, {
              stopAtContainers: false,
              stopAtPlayer: { x: p.x, y: p.y },
              passWall: true,
            });
            ml.push(`${_hName}を投げた！`);
            let _hcx = p.x, _hcy = p.y, _hdx = dx, _hdy = dy;
            for (let d = 1; d <= _maxRange; d++) {
              const _hs = stepProjectile(dg, _hcx, _hcy, _hdx, _hdy);
              _hdx = _hs.dx; _hdy = _hs.dy;
              const tx = _hs.x, ty = _hs.y;
              _hcx = tx; _hcy = ty;
              if (tx < 0 || tx >= MW || ty < 0 || ty >= MH) break;
              const _hm = monsterAt(dg, tx, ty);
              if (!_hm) continue;
              if (monSubmergesProjectiles(_hm)) {
                ml.push(`${_hm.name}が潜って${_hName}をかわした！`);
                continue;
              }
              if (_forceMiss || checkMonsterEvasion(_hm, { sureHit: (p.sureHitTurns || 0) > 0, baseMissRate: 0.10 })) {
                ml.push(`${_hName}は${_hm.name}に当たらなかった！`);
                continue;
              }
              applyHitokuibakoPhysicalHitToMonster(it, _hm, dg, p, ml, lu, {
                nameFn: () => _hName,
                hitMessage: (target, dmg) => `${_hName}が${target.name}に命中！${dmg}ダメージ！`,
              });
            }
            ml.push(`${_hName}は遠投の力で消滅した。`);
          } else {
            const _hRange = (it.stone || it.iceChunk || it.rightStone || it.type === "gold_nugget")
              ? (_isCursedFc ? 1 : 3)
              : _maxRange;
            ml.push(`${_hName}を投げた！`);
            withPitfallBag(() => throwItemAlongLine(p, dg, it, dx, dy, _hRange, ml, p, lu, {
              forceMiss: _forceMiss,
              nameFn: () => _hName,
              bbFn: bigboxAddItem,
              wind: true,
              hitChance: _forceMiss ? 0 : 0.9,
            }));
          }
          endTurn(sr.current, p, ml);
          if (ml.length) setMsgs((prev) => [...prev.slice(-80), ...ml]);
          setThrowMode(null);
          sr.current = { ...sr.current };
          setGs({ ...sr.current });
          return;
        }

        /* ── インベントリから投げる特殊飛び道具 ── */
        if (it.type === "arrow" && it.specialProjectile) {
          /* 通常の矢と同じく「投げる」は束全体を1発にまとめる。 */
          shootWithPitfallBag(idx, null, {
            forceMiss: _forceMiss,
            bundle: true,
          });
          endTurn(sr.current, p, ml);
          if (ml.length) setMsgs((prev) => [...prev.slice(-80), ...ml]);
          setThrowMode(null);
          sr.current = { ...sr.current };
          setGs({ ...sr.current });
          return;
        }

        /* ── インベントリから投げる石／魔法の石 専用処理 ── */
        if ((it.type === "arrow" && (it.stone || it.magicStone || it.iceChunk)) || it.type === "gold_nugget") {
          const _isGoldNugget = it.type === "gold_nugget";
          const _bundleThrow = !_isGoldNugget && throwMode.bundle === true;
          const _bundleCount = _bundleThrow ? Math.max(1, Number(it.count) | 0) : 1;
          if (_isGoldNugget) p.inventory.splice(idx, 1);
          else if (_bundleThrow) {
            p.inventory.splice(idx, 1);
            if (p.arrow === it) p.arrow = null;
          }
          else {
            it.count--;
            if (it.count <= 0) {
              p.inventory.splice(idx, 1);
              if (p.arrow === it) p.arrow = null;
            }
          }
          const _invStBaseName = dnameRef(it);
          const _invStName = _bundleThrow ? `${_invStBaseName}(${_bundleCount}個)` : _invStBaseName;
          const _invStAtk = (it.atk || (it.magicStone ? 5 : 3)) + (_bundleThrow ? _bundleCount : 0);
          let _invStUnit = null;
          const _invStDrop = () => {
            if (_isGoldNugget) return it;
            if (_bundleThrow) return it;
            if (!_invStUnit) _invStUnit = makeArrowUnitFromStack(it);
            return _invStUnit;
          };
          const _invStPeel = () => { if (!_isGoldNugget && !_bundleThrow && !_invStUnit) peelShopArrowUnit(it); };
          if (_isFarcast && !it.rightStone) {
            ml.push(`${_invStName}を投げた。${_invStName}は消滅した。`);
            _invStPeel();
          } else if (it.magicStone) {
            const _msDist2 = (mn) => Math.hypot(mn.x - p.x, mn.y - p.y);
            const _msTarget2 = [...dg.monsters]
              .filter(mn => !mn.disguisedAsItem && !mn.isPlayerClone && (mn.hp ?? 1) > 0 && Math.max(Math.abs(mn.x - p.x), Math.abs(mn.y - p.y)) <= 10)
              .sort((a, b) => _msDist2(a) - _msDist2(b))[0];
            if (_msTarget2) {
              pushItemFlyAnim(p.x, p.y, _msTarget2.x, _msTarget2.y, it.tile, null, { flightArc: true });
            }
            ml.push(`${_invStName}を投げた！`);
            if (!_msTarget2) {
              ml.push(`近くに敵がいない！${_invStName}は石と同じ距離を飛んだ。`);
              const _msRange2 = it.rightStone ? 3 : _isCursedFc ? 1 : 3;
              let _msLx2 = p.x, _msLy2 = p.y;
              for (let d = 1; d <= _msRange2; d++) {
                const tx = p.x + dx * d, ty = p.y + dy * d;
                if (tx < 0 || tx >= MW || ty < 0 || ty >= MH) break;
                if (dg.map[ty][tx] === T.WALL || dg.map[ty][tx] === T.BWALL) break;
                _msLx2 = tx; _msLy2 = ty;
              }
              if (!_isGoldNugget) {
                pushItemFlyAnim(p.x, p.y, _msLx2, _msLy2, it.tile, null, { flightArc: true });
              }
              const _msHitEnemyProjectile2 = (_msLx2 !== p.x || _msLy2 !== p.y)
                && destroyEnemyHomingProjectileAt(dg, _msLx2, _msLy2, ml, _invStName);
              const _msHitStatue2 = !_msHitEnemyProjectile2 && statueAt(dg, _msLx2, _msLy2);
              if (_msHitEnemyProjectile2) {
                _invStPeel();
              } else if (_msHitStatue2) {
                ml.push(`${_invStName}が石像に命中！`);
                hitStatueWithAction(dg, _msLx2, _msLy2, p, ml, lu, p?.depth, {
                  breaks: true,
                  itemDeps: getFixtureItemDeps(),
                });
                _invStPeel();
              } else {
                const _msSpr2 = dg.springs?.find(s => s.x === _msLx2 && s.y === _msLy2);
                const _msBB2 = dg.bigboxes?.find(b => b.x === _msLx2 && b.y === _msLy2);
                if (_msSpr2) {
                  soakItemIntoSpring(_msSpr2, _invStDrop(), ml, dg, null, p);
                } else if (_msBB2) {
                  bigboxAddItem(_msBB2, _invStDrop(), dg, ml);
                } else {
                  const _msFt2 = new Set();
                  withPitfallBag(() => placeItemAt(dg, _msLx2, _msLy2, _invStDrop(), ml, _msFt2, 0, p));
                }
              }
            } else if (monReflectsProjectiles(_msTarget2)) {
              markWanderingNpcHostile(_msTarget2, dg, p, ml);
              pushAnim({ type: "projectileReturn", fromX: _msTarget2.x, fromY: _msTarget2.y, toX: p.x, toY: p.y, color: "#cc88ff" });
              reflectMagicStoneToPlayer(p, _msTarget2, _invStName, _invStAtk, ml);
              _invStPeel();
            } else {
              const _msDodgePcMode2 = getDodgePentacleMode(dg, _msTarget2.x, _msTarget2.y);
              const _msMiss2 = _msDodgePcMode2 === "dodge" || (_forceMiss || (_msDodgePcMode2 !== "sure" && checkMonsterEvasion(_msTarget2, { sureHit: (p.sureHitTurns || 0) > 0, baseMissRate: 0.10 })));
              if (_msMiss2) {
                if (_msDodgePcMode2 === "dodge") ml.push(`みかわしの魔方陣の加護で${_msTarget2.name}に${_invStName}が当たらなかった！`);
                ml.push(`${_invStName}は${_msTarget2.name}に外れ、足元に落ちた！`);
                const _msft2 = new Set();
                withPitfallBag(() => placeItemAt(dg, _msTarget2.x, _msTarget2.y, _invStDrop(), ml, _msft2, 0, p));
              } else if (absorbProjectileIntoMonster(_msTarget2, _invStDrop(), dg, p, ml, lu, {
                bbFn: bigboxAddItem,
                sourceIsPlayer: true,
                nameFn: (x) => x.name || _invStName,
                messagePrefix: "",
              })) {
                _invStPeel();
              } else {
                if (consumeBarrier(_msTarget2, ml)) {
                  markWanderingNpcHostile(_msTarget2, dg, p, ml);
                  _invStPeel();
                } else {
                  installMonsterHpHook(_msTarget2);
                  const _msDmg2 = clampDmgFixed(_msTarget2, calcProjectileDmg(p, _invStAtk, _msTarget2.def), true);
                  _msTarget2.hp -= _msDmg2;
                  wakeIfDormant(_msTarget2, ml);
                  resolveParalysisHit(_msTarget2, ml);
                  markWanderingNpcHostile(_msTarget2, dg, p, ml);
                  ml.push(`${_invStName}が${_msTarget2.name}にホーミング命中！${_msDmg2}ダメージ！`);
                  triggerMushroomCounterSpore(_msTarget2, dg, p, ml);
                  if (_msTarget2.hp <= 0) { killMonster(_msTarget2, dg, p, ml, lu); }
                  _invStPeel();
                }
              }
            }
          } else {
            const _stRange2 = it.rightStone ? 3 : _isCursedFc ? 1 : 3;
            const _stLand2 = resolveStoneLandingCell(dg, p.x, p.y, dx, dy, _stRange2, {
              smartTarget: !it.rightStone && !_isGoldNugget,
            });
            let _stLx2 = _stLand2.x, _stLy2 = _stLand2.y;
            let _stHitStatue2 = false;
            let _stHitEnemyProjectile2 = false;
            if (_stLx2 !== p.x || _stLy2 !== p.y) {
              _stHitEnemyProjectile2 = destroyEnemyHomingProjectileAt(dg, _stLx2, _stLy2, ml, _invStName);
              if (!_stHitEnemyProjectile2 && statueAt(dg, _stLx2, _stLy2)) _stHitStatue2 = true;
            }
            if (!_isGoldNugget) {
              pushItemFlyAnim(p.x, p.y, _stLx2, _stLy2, it.tile, null, { flightArc: true });
            }
            const _stM2 = monsterAt(dg, _stLx2, _stLy2);
            const _stBB2 = dg.bigboxes?.find(b => b.x === _stLx2 && b.y === _stLy2);
            const _stSpr2 = dg.springs?.find(s => s.x === _stLx2 && s.y === _stLy2);
            ml.push(`${_invStName}を投げた！`);
            if (_stHitEnemyProjectile2) {
              _invStPeel();
            } else if (_stHitStatue2) {
              ml.push(`${_invStName}が石像に命中！`);
              hitStatueWithAction(dg, _stLx2, _stLy2, p, ml, lu, p?.depth, {
                breaks: true,
                itemDeps: getFixtureItemDeps(),
              });
              _invStPeel();
            } else if (_stM2 && monReflectsProjectiles(_stM2)) {
              ml.push(`${_invStName}が${_stM2.name}に弾き返された！`);
              const _stRdx2 = Math.sign(p.x - _stLx2), _stRdy2 = Math.sign(p.y - _stLy2);
              let _stRx2 = _stLx2, _stRy2 = _stLy2, _stRHit2 = false;
              for (let _stri2 = 1; _stri2 <= 20; _stri2++) {
                const _stNx2 = _stRx2 + _stRdx2, _stNy2 = _stRy2 + _stRdy2;
                if (_stNx2 < 0 || _stNx2 >= MW || _stNy2 < 0 || _stNy2 >= MH) break;
                if (dg.map[_stNy2][_stNx2] === T.WALL || dg.map[_stNy2][_stNx2] === T.BWALL) break;
                if (_stNx2 === p.x && _stNy2 === p.y) { _stRHit2 = true; break; }
                _stRx2 = _stNx2; _stRy2 = _stNy2;
              }
              const _stRToX2 = _stRHit2 ? p.x : _stRx2;
              const _stRToY2 = _stRHit2 ? p.y : _stRy2;
              if (_stRToX2 !== _stLx2 || _stRToY2 !== _stLy2) {
                pushAnim({ type: "projectileReturn", fromX: _stLx2, fromY: _stLy2, toX: _stRToX2, toY: _stRToY2, color: "#aaaaaa" });
              }
              if (_stRHit2) {
                if (consumeBarrier(p, ml)) {
                  // バリアで防いだ
                } else {
                  const _stRefDmg2 = calcProjectileDmg(p, _invStAtk, 0);
                  p.hp -= _stRefDmg2;
                  p.deathCause = `${_stM2.name}に跳ね返された${_invStName}で`;
                  ml.push(`跳ね返された${_invStName}が${pl()}に命中！${_stRefDmg2}ダメージ！消滅した。`);
                  interruptPlayerSleep(p, ml);
                  resolveParalysisHit(p, ml);
                }
              } else if (_stRx2 !== _stLx2 || _stRy2 !== _stLy2) {
                const _stRft2 = new Set();
                withPitfallBag(() => placeItemAt(dg, _stRx2, _stRy2, _invStDrop(), ml, _stRft2, 0, p));
              }
              _invStPeel();
            } else if (_stM2) {
              const _stDodgePcMode2 = getDodgePentacleMode(dg, _stM2.x, _stM2.y);
              const _stMiss2 = _stDodgePcMode2 === "dodge" || (_forceMiss || (_stDodgePcMode2 !== "sure" && checkMonsterEvasion(_stM2, { sureHit: (p.sureHitTurns || 0) > 0, baseMissRate: 0.10 })));
              if (_stMiss2) {
                if (_stDodgePcMode2 === "dodge") ml.push(`みかわしの魔方陣の加護で${_stM2.name}に${_invStName}が当たらなかった！`);
                ml.push(`${_invStName}は${_stM2.name}に外れた！`);
                const _stft2 = new Set();
                withPitfallBag(() => placeItemAt(dg, _stLx2, _stLy2, _invStDrop(), ml, _stft2, 0, p));
              } else if (absorbProjectileIntoMonster(_stM2, _invStDrop(), dg, p, ml, lu, {
                bbFn: bigboxAddItem,
                sourceIsPlayer: true,
                nameFn: (x) => x.name || _invStName,
                messagePrefix: "",
              })) {
                _invStPeel();
              } else {
                if (consumeBarrier(_stM2, ml)) {
                  _invStPeel();
                } else {
                  const _stDmg2 = clampDmgFixed(_stM2, calcProjectileDmg(p, _invStAtk, _stM2.def), true);
                  _stM2.hp -= _stDmg2;
                  wakeIfDormant(_stM2, ml);
                  resolveParalysisHit(_stM2, ml);
                  markWanderingNpcHostile(_stM2, dg, p, ml);
                  ml.push(`${_invStName}が${_stM2.name}に命中！${_stDmg2}ダメージ！`);
                  triggerMushroomCounterSpore(_stM2, dg, p, ml);
                  if (_stM2.hp <= 0) { killMonster(_stM2, dg, p, ml, lu); }
                  _invStPeel();
                }
              }
            } else if (_stSpr2) {
              soakItemIntoSpring(_stSpr2, _invStDrop(), ml, dg, null, p);
            } else if (_stBB2) {
              bigboxAddItem(_stBB2, _invStDrop(), dg, ml);
            } else {
              const _stft2 = new Set();
              withPitfallBag(() => placeItemAt(dg, _stLx2, _stLy2, _invStDrop(), ml, _stft2, 0, p));
            }
          }
          restoreFloorArrowRemaining();
          endTurn(sr.current, p, ml);
          if (ml.length) setMsgs((prev) => [...prev.slice(-80), ...ml]);
          setThrowMode(null);
          sr.current = { ...sr.current };
          setGs({ ...sr.current });
          return;
        }

        /* ── 爆弾矢 (道具欄から) 専用処理 ── */
        if (it.type === "arrow" && it.bombArrow) {
          const _bundleThrow2 = throwMode.bundle === true;
          const _baCount2 = _bundleThrow2 ? Math.max(1, it.count | 0) : 1;
          if (_bundleThrow2) {
            /* 通常の矢束と同じく、「投げる」は束全体を1発にまとめる。 */
            it.count = 0;
            p.inventory.splice(idx, 1);
            peelShopArrowUnit(it);
          } else {
            it.count--;
            if (it.count <= 0) p.inventory.splice(idx, 1);
            peelShopArrowUnit(it);
          }
          const _baBaseName2 = it.name;
          const _baName2 = _bundleThrow2 && _baCount2 > 1 ? `${_baBaseName2}(${_baCount2}本)` : _baBaseName2;
          const _baAtk2 = (it.atk || 6) + (_bundleThrow2 && _baCount2 > 1 ? _baCount2 : 0);
          const _baNF2 = (gi) => itemDisplayName(gi, sr.current.fakeNames, sr.current.ident, sr.current.nicknames);
          ml.push(`${_baName2}を${_bundleThrow2 ? "投げた" : "射った"}！`);
          if (_isFarcast) {
            ml.push(`${_baName2}は消滅した。`);
          } else {
            let _baLx2 = p.x, _baLy2 = p.y;
            let _baHitEnemyProjectile2 = false;
            let _baSwallowed2 = false;
            let _baReflector2 = null;
            const _baMaxR2 = _isCursedFc ? 1 : 10;
            for (let d = 1; d <= _baMaxR2; d++) {
              const tx = p.x + dx * d, ty = p.y + dy * d;
              if (tx < 0 || tx >= MW || ty < 0 || ty >= MH) break;
              if (dg.map[ty][tx] === T.WALL || dg.map[ty][tx] === T.BWALL) break;
              if (destroyEnemyHomingProjectileAt(dg, tx, ty, ml, _baName2)) {
                _baHitEnemyProjectile2 = true;
                _baLx2 = tx; _baLy2 = ty;
                break;
              }
              const _baM2 = monsterAt(dg, tx, ty);
              if (_baM2) {
                if (monSubmergesProjectiles(_baM2)) {
                  ml.push(_baM2.name + "が潜って爆弾矢をかわした！");
                  _baLx2 = tx; _baLy2 = ty;
                  continue;
                }
                if (monReflectsProjectiles(_baM2)) {
                  _baReflector2 = _baM2;
                  ml.push(`${_baName2}が${_baM2.name}に弾き返された！`);
                  const _baRdx2 = Math.sign(p.x - tx), _baRdy2 = Math.sign(p.y - ty);
                  let _baRx2 = tx, _baRy2 = ty;
                  for (let _bari2 = 1; _bari2 <= 20; _bari2++) {
                    const _barnx2 = _baRx2 + _baRdx2, _barny2 = _baRy2 + _baRdy2;
                    if (_barnx2 < 0 || _barnx2 >= MW || _barny2 < 0 || _barny2 >= MH) break;
                    if (dg.map[_barny2][_barnx2] === T.WALL || dg.map[_barny2][_barnx2] === T.BWALL) break;
                    _baRx2 = _barnx2; _baRy2 = _barny2;
                    if (_barnx2 === p.x && _barny2 === p.y) break;
                  }
                  pushAnim({ type: "projectileReturn", fromX: tx, fromY: ty, toX: _baRx2, toY: _baRy2, color: "#ff6622" });
                  _baLx2 = _baRx2; _baLy2 = _baRy2;
                  break;
                }
                if (absorbProjectileIntoMonster(_baM2, _bundleThrow2 ? it : makeArrowUnitFromStack(it), dg, p, ml, lu, {
                  bbFn: bigboxAddItem,
                  sourceIsPlayer: true,
                  nameFn: (x) => x.name || _baName2,
                  messagePrefix: "",
                })) {
                  _baSwallowed2 = true;
                  _baLx2 = tx; _baLy2 = ty;
                  break;
                }
                if (consumeBarrier(_baM2, ml)) {
                  // 直撃ダメージをバリアで防ぐ
                } else {
                  const _baDmg2 = clampDmgFixed(_baM2, calcProjectileDmg(p, _baAtk2, _baM2.def), true);
                  _baM2.hp -= _baDmg2;
                  wakeIfDormant(_baM2, ml);
                  resolveParalysisHit(_baM2, ml);
                  markWanderingNpcHostile(_baM2, dg, p, ml);
                  ml.push(`${_baName2}が${_baM2.name}に命中！${_baDmg2}ダメージ！`);
                  triggerMushroomCounterSpore(_baM2, dg, p, ml);
                  if (_baM2.hp <= 0) { killMonster(_baM2, dg, p, ml, lu); }
                }
                _baLx2 = tx; _baLy2 = ty;
                break;
              }
              const _baBB2 = dg.bigboxes?.find(b => b.x === tx && b.y === ty);
              if (_baBB2) {
                ml.push(`${_baName2}が${_baBB2.name}に命中！`);
                _baLx2 = tx; _baLy2 = ty;
                break;
              }
              _baLx2 = tx; _baLy2 = ty;
            }
            if (!_baHitEnemyProjectile2 && !_baSwallowed2) {
              detonateBombArrow(_baLx2, _baLy2, it, dg, p, ml, lu, _baAtk2, _baNF2, _baReflector2);
            }
          }
          restoreFloorArrowRemaining();
          endTurn(sr.current, p, ml);
          if (ml.length) setMsgs((prev) => [...prev.slice(-80), ...ml]);
          setThrowMode(null);
          sr.current = { ...sr.current }; setGs({ ...sr.current });
          return;
        }

        p.inventory.splice(idx, 1);
        /* 投擲アニメ：風で曲がる折れ線 path */
        {
          const _trFly = pushItemFlyAnimAlongWind(dg, p.x, p.y, dx, dy, _maxRange, it.tile, {
            stopAtContainers: !_isFarcast,
            stopAtPlayer: { x: p.x, y: p.y },
            passWall: !!_isFarcast,
          });
          if (_trFly.bent) ml.push("風穴の風が飛び道具を曲げた！");
        }
        if (it.type === "potion") {
          ml.push(`${dnameRef(it)}を投げた！`);
          let lx = p.x, ly = p.y, sprHit = null, _fdBurned = false, _hitSelf = false, _hitEnemyProjectile = false;
          let brokeOnImpact = false;
          const deferredStatueSpawns = [];
          const _potHits = []; /* 遠投時：軌道上のモンスターを全て記録 */
          let _tFdx = dx, _tFdy = dy, _tCx = p.x, _tCy = p.y, _tWind = false;
          for (let d = 1; d <= _maxRange; d++) {
            const _ts = stepProjectile(dg, _tCx, _tCy, _tFdx, _tFdy);
            if (_ts.bent && !_tWind) { _tWind = true; }
            _tFdx = _ts.dx; _tFdy = _ts.dy;
            const tx = _ts.x, ty = _ts.y;
            _tCx = tx; _tCy = ty;
            if (tx < 0 || tx >= MW || ty < 0 || ty >= MH) break;
            if (!_isFarcast && (dg.map[ty][tx] === T.WALL || dg.map[ty][tx] === T.BWALL)) {
              brokeOnImpact = true;
              break;
            }
            if (destroyEnemyHomingProjectileAt(dg, tx, ty, ml, dnameRef(it))) {
              lx = tx; ly = ty; _hitEnemyProjectile = true; break;
            }
            /* 風で曲がって自分に当たった */
            if (tx === p.x && ty === p.y) {
              lx = tx; ly = ty; _hitSelf = true; break;
            }
            /* 石像を壊し、同じマスで薬瓶も割れる。 */
            if (!_isFarcast && statueAt(dg, tx, ty)) {
              lx = tx; ly = ty;
              hitStatueWithAction(dg, tx, ty, p, ml, lu, p?.depth, {
                breaks: true,
                itemDeps: getFixtureItemDeps(),
                deferredStatueSpawns,
              });
              brokeOnImpact = true;
              break;
            }
            const m = monsterAt(dg, tx, ty);
            if (m) {
              if (monSubmergesProjectiles(m)) {
                ml.push(`${m.name}が潜って${dnameRef(it)}をかわした！`);
                lx = tx; ly = ty;
                continue;
              }
              if (_isFarcast) {
                /* 遠投：splash せず個別に薬効果を適用、貫通 */
                _potHits.push(m);
              } else if (absorbProjectileIntoMonster(m, it, dg, p, ml, lu, {
                bbFn: bigboxAddItem,
                sourceIsPlayer: true,
                nameFn: dnameRef,
                messagePrefix: "",
              })) {
                lx = tx; ly = ty; _fdBurned = true; break;
              } else if (monHasFlameMantle(m) && it.effect !== "water" && it.effect !== "fire") {
                /* 火ダルマ：非遠投の薬を燃やして消滅（水は消火できるので着弾する） */
                ml.push(`${dnameRef(it)}が${m.name}に触れて燃えてなくなった！`);
                lx = tx; ly = ty; _fdBurned = true; break;
              } else if (monReflectsProjectiles(m)) {
                /* ミラーゴーレム：薬をプレイヤーに向かって跳ね返す */
                reflectThrownPotion(m, tx, ty);
                lx = tx; ly = ty; _fdBurned = true; break;
              } else {
                brokeOnImpact = true;
                lx = tx; ly = ty; break;
              }
            }
            if (!_isFarcast) {
              const spr = dg.springs?.find((s) => s.x === tx && s.y === ty);
              if (spr) { lx = tx; ly = ty; sprHit = spr; break; }
              const bb3 = dg.bigboxes?.find((b) => b.x === tx && b.y === ty);
              if (bb3) { lx = tx; ly = ty; sprHit = bb3; break; }
            }
            lx = tx; ly = ty;
          }
          if (_hitEnemyProjectile) {
            /* 敵の誘導弾に当たって、薬も誘導弾も消滅する。 */
          } else if (_hitSelf) {
            ml.push(`風に煽られた${dnameRef(it)}が自分に当たった！`);
            breakThrownPotionAt(p.x, p.y);
          } else if (_fdBurned) {
            /* 火ダルマに燃やされた：何もしない */
          } else if (_isFarcast) {
            /* 遠投：軌道上の全モンスターに個別に効果 */
            if (_potHits.length > 0) {
              for (const _pm of _potHits) {
                if (consumeBarrier(_pm, ml)) continue;
                applyPotionEffect(it.effect, it.value || 0, "monster", _pm, dg, p, ml, lu, it.blessed || false, it.cursed || false);
                if (it.effect === "water" && _pm.hp > 0) applySoakedStatusToMonster(_pm, ml);
                if (_pm.hp <= 0) { killMonster(_pm, dg, p, ml, lu); }
              }
            }
            ml.push(`${dnameRef(it)}は消滅した。`);
          } else if (!_isCursedFc && sprHit?.kind) {
            bigboxAddItem(sprHit, it, dg, ml);
          } else if (!_isCursedFc && sprHit) {
            soakItemIntoSpring(sprHit, it, ml, dg, dnameRef, p);
          } else {
            withPitfallBag(() => {
              if (!brokeOnImpact && !sprHit && triggerLandingTrap(lx, ly)) return;
              try {
                breakThrownPotionAt(lx, ly);
              } finally {
                deferredStatueSpawns.forEach(spawn => spawn());
              }
            });
          }
        } else if (it.type === "pot") {
          ml.push(`${dnameRef(it)}${_itemPickupSuffix(it, sr.current?.ident)}を投げた！`);
          let lx = p.x, ly = p.y, sprHit = null, _potFdBurned = false, _potImprisoned = false, _potHitSelf = false, _potHitEnemyProjectile = false;
          let brokeOnImpact = false;
          let landedAfterMiss = false;
          let _pFdx = dx, _pFdy = dy, _pCx = p.x, _pCy = p.y, _pWind = false;
          for (let d = 1; d <= _maxRange; d++) {
            const _ps = stepProjectile(dg, _pCx, _pCy, _pFdx, _pFdy);
            if (_ps.bent && !_pWind) { _pWind = true; }
            _pFdx = _ps.dx; _pFdy = _ps.dy;
            const tx = _ps.x, ty = _ps.y;
            _pCx = tx; _pCy = ty;
            if (tx < 0 || tx >= MW || ty < 0 || ty >= MH) break;
            if (!_isFarcast && (dg.map[ty][tx] === T.WALL || dg.map[ty][tx] === T.BWALL)) {
              brokeOnImpact = true;
              break;
            }
            if (destroyEnemyHomingProjectileAt(dg, tx, ty, ml, dnameRef(it))) {
              lx = tx; ly = ty; _potHitEnemyProjectile = true; break;
            }
            if (tx === p.x && ty === p.y) { lx = tx; ly = ty; _potHitSelf = true; break; }
            if (!_isFarcast && statueAt(dg, tx, ty)) {
              lx = tx; ly = ty;
              hitStatueWithAction(dg, tx, ty, p, ml, lu, p?.depth, {
                breaks: true,
                itemDeps: getFixtureItemDeps(),
              });
              _potFdBurned = true; /* 壺は割れて消費 */
              break;
            }
            const m = monsterAt(dg, tx, ty);
            if (m) {
              if (monSubmergesProjectiles(m)) {
                ml.push(`${m.name}が潜って${dnameRef(it)}をかわした！`);
                lx = tx; ly = ty;
                continue;
              }
              const _potSureHit = (p.sureHitTurns || 0) > 0;
              const _potDodgePcMode = !_isFarcast ? getDodgePentacleMode(dg, m.x, m.y) : null;
              const _potMiss = _potDodgePcMode === "dodge" || (_forceMiss || (!_isFarcast && _potDodgePcMode !== "sure" && checkMonsterEvasion(m, { sureHit: _potSureHit, baseMissRate: 0.10 })));
              if (absorbProjectileIntoMonster(m, it, dg, p, ml, lu, {
                bbFn: bigboxAddItem,
                sourceIsPlayer: true,
                nameFn: dnameRef,
                messagePrefix: "",
              })) {
                lx = tx; ly = ty; _potFdBurned = true; break;
              }
              if (!_isFarcast && monHasFlameMantle(m)) {
                /* 火ダルマ：非遠投の壺を燃やして消滅 */
                ml.push(`${dnameRef(it)}が${m.name}に触れて燃えてなくなった！（中身も消えた）`);
                lx = tx; ly = ty; _potFdBurned = true; break;
              }
              if (!_isFarcast && monReflectsProjectiles(m)) {
                /* ミラーゴーレム：壺をプレイヤーの足元に跳ね返す */
                ml.push(`${dnameRef(it)}が${m.name}に弾き返された！`);
                pushItemReturnAnim(tx, ty, p.x, p.y, it.tile);
                if (it.potEffect === "imprison") {
                  const _impRes = confinePlayerInImprisonPot(it, p, dg, ml, dnameRef);
                  if (_impRes === true) p.inventory.push(it);
                  else scatterPotContents(it, dg, p.x, p.y, p, ml, lu, dnameRef);
                } else {
                  scatterPotContents(it, dg, p.x, p.y, p, ml, lu, dnameRef);
                }
                lx = tx; ly = ty; _potFdBurned = true; break;
              }
              if (_potMiss) {
                /* 外れ：敵の足元に落ちて壺の内容物が散らばる */
                if (_potDodgePcMode === "dodge") ml.push(`みかわしの魔方陣の加護で${m.name}に${dnameRef(it)}が当たらなかった！`);
                lx = tx; ly = ty;
                landedAfterMiss = true;
                ml.push(`${dnameRef(it)}は${m.name}に外れ、足元に落ちた！`);
                break;
              }
              brokeOnImpact = true;
              if (consumeBarrier(m, ml)) { if (!_isFarcast) { lx = tx; ly = ty; break; } }
              else if (it.potEffect === "imprison") {
                const _impRem = imprisonPotRemainingCapacity(it);
                if (_impRem > 0 && canConfineMonsterInImprisonPot(m)) {
                  confineMonsterInImprisonPot(it, m, dg, ml, dnameRef);
                  _potImprisoned = true;
                  lx = tx; ly = ty;
                  break;
                }
                if (_impRem <= 0) {
                  lx = tx; ly = ty;
                  break;
                }
                const _ptd = clampDmgFixed(m, calcProjectileDmg(p, 5, m.def), true);
                m.hp -= _ptd;
                wakeIfDormant(m, ml);
                resolveParalysisHit(m, ml);
                markWanderingNpcHostile(m, dg, p, ml);
                ml.push(`${dnameRef(it)}が${m.name}に命中！${_ptd}ダメージ！`);
                triggerMushroomCounterSpore(m, dg, p, ml);
                if (m.hp <= 0) { killMonster(m, dg, p, ml, lu); }
              } else {
                const _ptd = clampDmgFixed(m, calcProjectileDmg(p, 5, m.def), true);
                m.hp -= _ptd;
                wakeIfDormant(m, ml);
                resolveParalysisHit(m, ml);
                markWanderingNpcHostile(m, dg, p, ml);
                ml.push(`${dnameRef(it)}が${m.name}に命中！${_ptd}ダメージ！`);
                triggerMushroomCounterSpore(m, dg, p, ml);
                if (m.hp <= 0) { killMonster(m, dg, p, ml, lu); }
              }
              if (!_isFarcast) { lx = tx; ly = ty; break; }
            }
            if (!_isFarcast) {
              const spr = dg.springs?.find((s) => s.x === tx && s.y === ty);
              if (spr) { lx = tx; ly = ty; sprHit = spr; break; }
              const bb4 = dg.bigboxes?.find((b) => b.x === tx && b.y === ty);
              if (bb4) { lx = tx; ly = ty; sprHit = bb4; break; }
            }
            lx = tx; ly = ty;
          }
          if (_potHitEnemyProjectile) {
            /* 敵の誘導弾に当たって、壺も誘導弾も消滅する。 */
          } else if (_potFdBurned) {
            /* 火ダルマに燃やされた：何もしない */
          } else if (_isFarcast) {
            /* 遠投では、外れて床に落ちた時だけ罠を判定する。 */
            withPitfallBag(() => {
              if (landedAfterMiss && triggerLandingTrap(lx, ly)) return;
              ml.push(`${dnameRef(it)}は消滅した。`);
            });
          } else if (_potHitSelf) {
            ml.push(`風に煽られた${dnameRef(it)}が自分に当たった！`);
            if (it.potEffect === "imprison") {
              const _impRes = confinePlayerInImprisonPot(it, p, dg, ml, dnameRef);
              if (_impRes === true) p.inventory.push(it);
              else scatterPotContents(it, dg, p.x, p.y, p, ml, lu, dnameRef);
            } else {
              scatterPotContents(it, dg, p.x, p.y, p, ml, lu, dnameRef);
            }
          } else if (sprHit?.kind) {
            bigboxAddItem(sprHit, it, dg, ml);
          } else if (sprHit && !sprHit.kind) {
            soakItemIntoSpring(sprHit, it, ml, dg, dnameRef, p);
          } else if (_potImprisoned) {
            const _impFt = new Set();
            placeItemAt(dg, lx, ly, it, ml, _impFt, 0, p);
          } else {
            withPitfallBag(() => {
              if (!brokeOnImpact && triggerLandingTrap(lx, ly)) return;
              scatterPotContents(it, dg, lx, ly, p, ml, lu, dnameRef);
            });
          }
        } else {
          const _tdBaseAtk = it.type === "arrow"
            ? (it.atk || 3) + (it.count || 1)
            : thrownItemAttack(it);
          /* 投げメッセージ用ラベル生成：武器/防具は+値付き、杖/ペンはチャージ付き、矢は本数付き */
          const _mkThrowLb = () => {
            if (it.type === "arrow") return (it.stone || it.magicStone || it.iceChunk || it.specialProjectile) ? `${it.name}(${it.count}個)` : `矢の束(${it.count}本)`;
            if (it.type === "gold") return `${it.value}枚の金貨`;
            const _tnm = dnameRef(it);
            if (it.type === "weapon") {
              const _tp = isEquipmentPlusKnown(it) && it.plus ? (it.plus > 0 ? "+" : "") + it.plus : "";
              return `${_tnm}${_tp}${isEquipmentPlusKnown(it) ? ` (攻+${it.atk + (it.plus || 0)})` : ""}`;
            }
            if (it.type === "armor") {
              const _tp = isEquipmentPlusKnown(it) && it.plus ? (it.plus > 0 ? "+" : "") + it.plus : "";
              return `${_tnm}${_tp}${isEquipmentPlusKnown(it) ? ` (防+${it.def + (it.plus || 0)})` : ""}`;
            }
            return `${_tnm}${_itemPickupSuffix(it, sr.current?.ident)}`;
          };
          let lx = p.x, ly = p.y, hit = false, sprHit = null, _genHitSelf = false, _genHitEnemyProjectile = false;
          let _wandFiredEffect = false; /* 杖が実際に効果を発動したか */
          let _wandPlacedOnMiss = false; /* ミス時の杖を既に着地させたか */
          let _gFdx = dx, _gFdy = dy, _gCx = p.x, _gCy = p.y, _gWind = false;

          for (let d = 1; d <= _maxRange; d++) {
            const _gs = stepProjectile(dg, _gCx, _gCy, _gFdx, _gFdy);
            if (_gs.bent && !_gWind) { _gWind = true; }
            _gFdx = _gs.dx; _gFdy = _gs.dy;
            const tx = _gs.x, ty = _gs.y;
            _gCx = tx; _gCy = ty;
            if (tx < 0 || tx >= MW || ty < 0 || ty >= MH) break;
            if (!_isFarcast && (dg.map[ty][tx] === T.WALL || dg.map[ty][tx] === T.BWALL)) break;
            if (destroyEnemyHomingProjectileAt(dg, tx, ty, ml, _mkThrowLb())) {
              lx = tx; ly = ty; _genHitEnemyProjectile = true; hit = true;
              if (it.type === "wand") _wandFiredEffect = true;
              break;
            }
            if (tx === p.x && ty === p.y) { lx = tx; ly = ty; _genHitSelf = true; hit = true; break; }
            /* 石像：杖は位置系を壊さず発動／穴掘り・軟化は敵なし破壊／その他は通常破壊 */
            if (!_isFarcast && statueAt(dg, tx, ty)) {
              const st = statueAt(dg, tx, ty);
              const lb = _mkThrowLb();
              ml.push(`${lb}が石像に命中！`);
              if (it.type === "wand") {
                const _stBl = getBlessMultiplier(it);
                if (it.effect === "leap" && _stBl >= 1) {
                  if (hasGravityPentacle(dg, p.x, p.y)) {
                    ml.push("重力の魔方陣の力で飛びつきが無効になった！");
                  } else {
                    const _lx2 = st.x - _gFdx, _ly2 = st.y - _gFdy;
                    if (_lx2 >= 0 && _lx2 < MW && _ly2 >= 0 && _ly2 < MH &&
                        dg.map[_ly2]?.[_lx2] !== T.WALL && dg.map[_ly2]?.[_lx2] !== T.BWALL &&
                        !dg.monsters.some(m => monsterOccupiesCell(m, _lx2, _ly2)) &&
                        !dg.statues?.some(s => s.x === _lx2 && s.y === _ly2) &&
                        !dg.bigboxes?.some(b => b.x === _lx2 && b.y === _ly2)) {
                      const _leapFromX = p.x, _leapFromY = p.y;
                      p.x = _lx2; p.y = _ly2;
                      pushPlayerKnockbackAnim(_leapFromX, _leapFromY, p.x, p.y, _gFdx, _gFdy);
                      if ((p.immobileTurns || 0) > 0) { p.immobileTurns = 0; ml.push("移動封じが解けた！"); }
                      ml.push(`${st.name}の前に飛びついた！`);
                    } else {
                      ml.push("飛びつけなかった。");
                    }
                  }
                } else {
                  applyWandEffect(it.effect, "statue", st, _gFdx, _gFdy, dg, p, ml, lu, null, _stBl, dnameRef);
                }
                _wandFiredEffect = true;
              } else if (throwItemBreaksStatue(it)) {
                hitStatueWithAction(dg, tx, ty, p, ml, lu, p?.depth, {
                  breaks: true,
                  spawnMonster: !wandEffectStatueLootOnly(it.effect),
                  itemDeps: getFixtureItemDeps(),
                });
              } else {
                hitStatueWithAction(dg, tx, ty, p, ml, lu, p?.depth, { breaks: false });
                const _sft = new Set();
                withPitfallBag(() => placeItemAt(dg, tx, ty, it, ml, _sft, 0, p));
              }
              lx = tx; ly = ty; hit = true;
              break;
            }
            const m = monsterAt(dg, tx, ty);
            if (m) {
              const lb = _mkThrowLb();
              if (monSubmergesProjectiles(m)) {
                ml.push(`${m.name}が潜って${lb}をかわした！`);
                lx = tx; ly = ty;
                continue;
              }
              const _thSureHit = (p.sureHitTurns || 0) > 0;
              const _thDodgePcMode = !_isFarcast ? getDodgePentacleMode(dg, m.x, m.y) : null;
              const _thMiss = _thDodgePcMode === "dodge" || (_forceMiss || (!_isFarcast && _thDodgePcMode !== "sure" && checkMonsterEvasion(m, { sureHit: _thSureHit, baseMissRate: 0.10 })));
              if (absorbProjectileIntoMonster(m, it, dg, p, ml, lu, {
                bbFn: bigboxAddItem,
                sourceIsPlayer: true,
                nameFn: () => lb,
                messagePrefix: "",
              })) {
                lx = tx; ly = ty; hit = true;
                if (it.type === "wand") _wandFiredEffect = true;
                break;
              }
              if (!_isFarcast && monHasFlameMantle(m)) {
                /* 火ダルマ：非遠投のアイテムを燃やして消滅（矢も含む） */
                ml.push(`${lb}が${m.name}に触れて燃えてなくなった！`);
                lx = tx; ly = ty; hit = true; break;
              }
              /* ── reflector（ミラーゴーレム等）：投げたアイテムをプレイヤーに向かって跳ね返す ── */
              if (!_isFarcast && monReflectsProjectiles(m)) {
                const lb = _mkThrowLb();
                ml.push(`${lb}が${m.name}に弾き返された！`);
                const _rfdx = Math.sign(p.x - tx), _rfdy = Math.sign(p.y - ty);
                let _rfx = tx, _rfy = ty;
                let _rfHitPlayer = false;
                for (let _rfi = 1; _rfi <= 20; _rfi++) {
                  const _rnx = _rfx + _rfdx, _rny = _rfy + _rfdy;
                  if (_rnx < 0 || _rnx >= MW || _rny < 0 || _rny >= MH) break;
                  if (dg.map[_rny][_rnx] === T.WALL || dg.map[_rny][_rnx] === T.BWALL) break;
                  if (_rnx === p.x && _rny === p.y) { _rfHitPlayer = true; break; }
                  _rfx = _rnx; _rfy = _rny;
                }
                /* 跳ね返りアニメーション：itemArcキューにseq=1で追加し往路の直後に再生 */
                const _rfToX = _rfHitPlayer ? p.x : _rfx;
                const _rfToY = _rfHitPlayer ? p.y : _rfy;
                pushItemReturnAnim(tx, ty, _rfToX, _rfToY, it.tile);
                if (_rfHitPlayer) {
                  if (consumeBarrier(p, ml)) {
                    // バリアで跳ね返り投擲物を防ぐ
                  } else {
                    p.deathCause = `跳ね返された${resolveItemName(it, dnameRef)}に`;
                    const _rfTdDmg = it.type === "gold" ? Math.max(1, Math.floor((it.value || 0) / 10)) : calcProjectileDmg(p, _tdBaseAtk, 0);
                    p.hp -= _rfTdDmg;
                    ml.push(`跳ね返された${lb}が${pl()}に命中！${_rfTdDmg}ダメージ！消滅した。`);
                    interruptPlayerSleep(p, ml);
                    resolveParalysisHit(p, ml);
                    if (it.type === "food" && it.yabai) {
                      if (hasAbility(p.armor, "yabai_proof")) {
                        ml.push("防具がヤバイ食料の効果を防いだ！(耐ヤバイ食料)");
                      } else {
                        const _rfyDmg = rng(15, 25);
                        p.hp -= _rfyDmg;
                        p.deathCause = "跳ね返されたヤバイ食料に当たって";
                        ml.push(`ヤバイ食料がぶつかって食べさせられた！さらに${_rfyDmg}ダメージ！`);
                        if (hasRingEffect(p, "antidote_ring")) {
                          ml.push("毒消しの指輪が毒を防いだ！");
                        } else {
                          const _poison = applyYabaiPoison(p, "player");
                          ml.push(statusResultMessage(_poison, `食中毒になった！毒状態(${_poison.turns}ターン)になった！${_poison.atkLoss > 0 ? `攻撃力が${_poison.atkLoss}下がった！` : ""}`));
                        }
                        if (!isStatusImmune(p, ml)) {
                          const _rfConfuseT = statusTurns("confuse", { kind: "player" });
                          const _rfBewitchT = statusTurns("bewitch", { kind: "player" });
                          const _rfSlowT = statusTurns("slow", { kind: "player" });
                          const _rfAilments = [];
                          if (hasAbility(p.armor, "confuse_proof")) {
                            ml.push("防具が混乱を防いだ！(耐混乱)");
                          } else if (applyPlayerConfusion(p, _rfConfuseT, ml)) {
                            _rfAilments.push(`混乱(${_rfConfuseT}ターン)`);
                          }
                          if (hasAbility(p.armor, "bewitch_proof")) {
                            ml.push("防具が幻惑を防いだ！(耐惑わし)");
                          } else {
                            p.bewitchedTurns = (p.bewitchedTurns || 0) + _rfBewitchT;
                            _rfAilments.push(`幻惑(${_rfBewitchT}ターン)`);
                          }
                          if (hasAbility(p.armor, "slow_proof")) {
                            ml.push("防具が鈍足を防いだ！(耐鈍足)");
                          } else {
                            p.slowTurns = (p.slowTurns || 0) + _rfSlowT;
                            _rfAilments.push(`鈍足(${_rfSlowT}ターン)`);
                          }
                          if (_rfAilments.length > 0) ml.push(`${_rfAilments.join("・")}状態になった！`);
                        }
                      }
                    } else if (it.type === "food" && it.rotten && !it.yabai) {
                      if (hasRingEffect(p, "antidote_ring")) {
                        ml.push("毒消しの指輪が毒を防いだ！");
                      } else {
                        const _poison = applyPlayerPoison(p);
                        ml.push(statusResultMessage(_poison, `腐った食料がぶつかった！毒状態(${_poison.turns}ターン)になった！${_poison.atkLoss > 0 ? "攻撃力が下がった！" : ""}`));
                      }
                    }
                    if (it.type === "food") {
                      applyFoodEffectsOnHit(it, "player", p, dg, p, ml, lu);
                    }
                    if (it.type === "wand") {
                      const _rfSnap = { type: "wand", effect: it.effect, charges: it.charges ?? 0, blessed: !!it.blessed, cursed: !!it.cursed, name: it.name };
                      withPitfallBag(() => triggerWandBreakEffect(_rfSnap, p.x, p.y, dg, p, ml, lu, {
                        singleTargetKind: "player", singleTarget: p, effectDx: -_rfdx || 1, effectDy: -_rfdy || 0,
                      }));
                    }
                  }
                  /* プレイヤーに当たったアイテムは消滅（床には残らない） */
                } else if (_rfx !== tx || _rfy !== ty) {
                  /* 壁で止まった場合のみ最終地点に落とす */
                  const _rffG = new Set();
                  withPitfallBag(() => placeItemAt(dg, _rfx, _rfy, it, ml, _rffG, 0, p));
                }
                /* 経路が即座に塞がれている場合はアイテム消滅 */
                if (it.type === "wand") _wandFiredEffect = true; /* 杖が跳ね返された後に足元配置されないよう */
                lx = tx; ly = ty; hit = true; break;
              }
              if (_thMiss) {
                /* 外れ：敵の足元に落ちる */
                if (_thDodgePcMode === "dodge") ml.push(`みかわしの魔方陣の加護で${m.name}に${lb}が当たらなかった！`);
                if (_isFarcast) {
                  ml.push(`${lb}は${m.name}をすり抜けて消滅した！`);
                  lx = tx; ly = ty; hit = true; break;
                }
                lx = tx; ly = ty; hit = true;
                if (it.type === "bottle") {
                  ml.push(`${lb}は${m.name}に外れ、足元で割れた！`);
                  break;
                }
                ml.push(`${lb}は${m.name}に外れ、足元に落ちた！`);
                const _fm_ft = new Set();
                withPitfallBag(() => placeItemAt(dg, lx, ly, it, ml, _fm_ft, 0, p));
                if (it.type === "wand") _wandPlacedOnMiss = true;
                break;
              }
              if (it.type === "wand") {
                if (!_wandFiredEffect) {
                  markWanderingNpcHostile(m, dg, p, ml);
                  ml.push(`${lb}が${m.name}に命中！`);
                  const _twSnap = { type: "wand", effect: it.effect, charges: it.charges ?? 0, blessed: !!it.blessed, cursed: !!it.cursed, name: it.name };
                  withPitfallBag(() => triggerWandBreakEffect(_twSnap, tx, ty, dg, p, ml, lu, {
                    singleTargetKind: "monster", singleTarget: m, effectDx: dx, effectDy: dy,
                  }));
                  _wandFiredEffect = true;
                  if (p._pendingWarpUp) {
                    delete p._pendingWarpUp;
                    if (p.depth > 1) { const _wn = chgFloor(p, -1, true); if (_wn) { sr.current.dungeon = _wn; spawnFlockStalker(sr.current, p, _wn, ml, -1); } }
                    else if (onReturnToHub) {
                      const _hasGoalTw = p.inventory.some(i => i.type === "goal");
                      setMsgs((prev) => [...prev.slice(-80), ...ml]);
                      sr.current = { ...sr.current };
                      onReturnToHub({ earnedGold: p.gold, depth: p.depth, discoveries: getDiscoveries(), survived: true, returnItems: [...p.inventory], cleared: _hasGoalTw });
                      return;
                    }
                  }
                }
              } else {
                if (consumeBarrier(m, ml)) { if (!_isFarcast) { lx = tx; ly = ty; hit = true; break; } }
                else {
                  const _goldThrowDmg = it.type === "gold" ? Math.max(1, Math.floor((it.value || 0) / 10)) : null;
                  const _itd = _goldThrowDmg !== null ? clampDmgFixed(m, _goldThrowDmg, true) : clampDmgFixed(m, calcProjectileDmg(p, _tdBaseAtk, m.def), true);
                  m.hp -= _itd;
                  wakeIfDormant(m, ml);
                  resolveParalysisHit(m, ml);
                  markWanderingNpcHostile(m, dg, p, ml);
                  ml.push(`${lb}が${m.name}に命中！${_itd}ダメージ！`);
                  triggerMushroomCounterSpore(m, dg, p, ml);
                  if (it.type === "food" && it.yabai && m.hp > 0) {
                    const _yThrowDmg = rng(15, 25);
                    m.hp -= _yThrowDmg;
                    ml.push(`ヤバイ食料が${m.name}に食べさせられた！さらに${_yThrowDmg}ダメージ！`);
                    if (m.hp > 0 && !isStatusImmune(m, ml, m.name)) {
                      applyFoodAttackHalfToMonster(m, ml, "ヤバイ食料");
                      const _yApplied = [];
                      let _yAtkLoss = 0;
                      if (!blockLargeMonsterStatus(m, "poison", ml)) {
                        const _yPoison = applyYabaiPoison(m, "monster");
                        startLargeMonsterStatusCooldown(m, "poison");
                        _yAtkLoss = _yPoison.atkLoss;
                        _yApplied.push(`毒(${_yPoison.turns}ターン)`);
                      }
                      if (!blockLargeMonsterStatus(m, "confuse", ml)) {
                        const _yConfuseT = statusTurns("confuse", { kind: "monster", target: m });
                        m.confusedTurns = (m.confusedTurns || 0) + _yConfuseT;
                        startLargeMonsterStatusCooldown(m, "confuse");
                        _yApplied.push(`混乱(${_yConfuseT}ターン)`);
                      }
                      if (!blockLargeMonsterStatus(m, "bewitch", ml)) {
                        const _yBewitchT = statusTurns("bewitch", { kind: "monster", target: m });
                        m.fleeingTurns = (m.fleeingTurns || 0) + _yBewitchT;
                        startLargeMonsterStatusCooldown(m, "bewitch");
                        _yApplied.push(`幻惑(${_yBewitchT}ターン)`);
                      }
                      if (!blockLargeMonsterStatus(m, "slow", ml)) {
                        if (m.isBoss) {
                          if (m._preSlowSpeed === undefined) {
                            m._preSlowSpeed = m.speed;
                            m.speed = Math.max(0.25, (m.speed || 1) * 0.5);
                          }
                          const _ySlowT = statusTurns("bossSlow", { kind: "monster", target: m });
                          m.bossSlowTurns = (m.bossSlowTurns || 0) + _ySlowT;
                          _yApplied.push(`鈍足(${_ySlowT}ターン)`);
                        } else {
                          m.speed = Math.max(0.25, (m.speed || 1) * 0.5);
                          _yApplied.push("鈍足(永続)");
                        }
                        startLargeMonsterStatusCooldown(m, "slow");
                      }
                      if (_yApplied.length > 0) {
                        ml.push(`${m.name}は${_yApplied.join("・")}状態になった！${_yAtkLoss > 0 ? `攻撃力-${_yAtkLoss}！` : ""}`);
                      }
                    }
                  }
                  if (it.type === "food" && it.iceCream && !it.yabai && !it.rotten && !it.burnt && m.hp > 0) {
                    applyIceCreamEffect(m, "monster", ml, { name: dnameRef(it) });
                  }
                  if (it.type === "food" && (it.rotten || it.burnt) && !it.yabai && m.hp > 0 && !isStatusImmune(m, ml, m.name)) {
                    if (it.rotten) {
                      applyRottenFoodPoisonToMonster(m, ml);
                      applyFoodAttackHalfToMonster(m, ml, "腐った食料");
                    } else {
                      m.atk = Math.max(1, Math.floor((m.atk || 1) / 2));
                      ml.push(`焦げた食料を食べさせられた${m.name}の攻撃力が半減した！`);
                    }
                  }
                  if (m.hp > 0) applyFoodEffectsOnHit(it, "monster", m, dg, p, ml, lu);
                  if (m.hp <= 0) {
                    killMonster(m, dg, p, ml, lu);
                    if (it.type === "bottle") {
                      const _bottleDrop = makeRandomPotion(Math.random, sr.current?.dungeonType ?? dg.dungeonType, p.depth);
                      const _bottleFt = new Set();
                      withPitfallBag(() => placeItemAt(dg, tx, ty, _bottleDrop, ml, _bottleFt, 0, p));
                      /* 未識別なら偽名／ニックネームで表示（真名は出さない） */
                      const _dropNm = resolveItemName(_bottleDrop, dnameRef);
                      ml.push(`${m.name}の足元に${_dropNm}が残った！`);
                    }
                  }
                }
              }
              if (!_isFarcast) { lx = tx; ly = ty; hit = true; break; }
            }
            if (!_isFarcast) {
              const spr = dg.springs?.find((s) => s.x === tx && s.y === ty);
              if (spr) { lx = tx; ly = ty; sprHit = spr; break; }
              const bb5 = dg.bigboxes?.find((b) => b.x === tx && b.y === ty);
              if (bb5) { lx = tx; ly = ty; sprHit = bb5; break; }
            }
            lx = tx; ly = ty;
          }
          if (_genHitEnemyProjectile) {
            /* 敵の誘導弾に当たって、投擲物も誘導弾も消滅する。 */
          } else if (_genHitSelf) {
            const lb = _mkThrowLb();
            ml.push(`風に煽られた${lb}が自分に当たった！`);
            if (consumeBarrier(p, ml)) {
              // バリアで防ぐ
            } else if (it.type === "wand") {
              const _sfSnap = { type: "wand", effect: it.effect, charges: it.charges ?? 0, blessed: !!it.blessed, cursed: !!it.cursed, name: it.name };
              withPitfallBag(() => triggerWandBreakEffect(_sfSnap, p.x, p.y, dg, p, ml, lu, {
                singleTargetKind: "player", singleTarget: p, effectDx: 0, effectDy: 0,
              }));
              _wandFiredEffect = true;
            } else if (it.type === "arrow" && it.bombArrow) {
              doExplosion(p.x, p.y, dg, p, ml, dnameRef, `${it.name}の爆発`, null, lu, false, false, false, false, { projectileAtk: it.atk || 6 });
            } else {
              const _selfD = it.type === "gold" ? Math.max(1, Math.floor((it.value || 0) / 10)) : Math.max(1, calcProjectileDmg(p, _tdBaseAtk, 0));
              p.hp -= _selfD;
              p.deathCause = "風に煽られた投げ物に当たって";
              ml.push(`${_selfD}ダメージ！`);
              interruptPlayerSleep(p, ml);
              resolveParalysisHit(p, ml);
              if (it.type === "food" && it.yabai) {
                if (hasAbility(p.armor, "yabai_proof")) {
                  ml.push("防具がヤバイ食料の効果を防いだ！(耐ヤバイ食料)");
                } else {
                  const _rfyDmg = rng(15, 25);
                  p.hp -= _rfyDmg;
                  p.deathCause = "風に煽られたヤバイ食料に当たって";
                  ml.push(`ヤバイ食料がぶつかって食べさせられた！さらに${_rfyDmg}ダメージ！`);
                  if (hasRingEffect(p, "antidote_ring")) {
                    ml.push("毒消しの指輪が毒を防いだ！");
                  } else {
                    const _poison = applyYabaiPoison(p, "player");
                    ml.push(statusResultMessage(_poison, `食中毒になった！毒状態(${_poison.turns}ターン)になった！${_poison.atkLoss > 0 ? `攻撃力が${_poison.atkLoss}下がった！` : ""}`));
                  }
                  if (!isStatusImmune(p, ml)) {
                    const _rfConfuseT = statusTurns("confuse", { kind: "player" });
                    const _rfBewitchT = statusTurns("bewitch", { kind: "player" });
                    const _rfSlowT = statusTurns("slow", { kind: "player" });
                    const _rfAilments = [];
                    if (hasAbility(p.armor, "confuse_proof")) {
                      ml.push("防具が混乱を防いだ！(耐混乱)");
                    } else if (applyPlayerConfusion(p, _rfConfuseT, ml)) {
                      _rfAilments.push(`混乱(${_rfConfuseT}ターン)`);
                    }
                    if (hasAbility(p.armor, "bewitch_proof")) {
                      ml.push("防具が幻惑を防いだ！(耐惑わし)");
                    } else {
                      p.bewitchedTurns = (p.bewitchedTurns || 0) + _rfBewitchT;
                      _rfAilments.push(`幻惑(${_rfBewitchT}ターン)`);
                    }
                    if (hasAbility(p.armor, "slow_proof")) {
                      ml.push("防具が鈍足を防いだ！(耐鈍足)");
                    } else {
                      p.slowTurns = (p.slowTurns || 0) + _rfSlowT;
                      _rfAilments.push(`鈍足(${_rfSlowT}ターン)`);
                    }
                    if (_rfAilments.length > 0) ml.push(`${_rfAilments.join("・")}状態になった！`);
                  }
                }
              } else if (it.type === "food" && it.rotten && !it.yabai) {
                if (hasRingEffect(p, "antidote_ring")) {
                  ml.push("毒消しの指輪が毒を防いだ！");
                } else {
                  const _poison = applyPlayerPoison(p);
                  ml.push(statusResultMessage(_poison, `腐った食料がぶつかった！毒状態(${_poison.turns}ターン)になった！${_poison.atkLoss > 0 ? "攻撃力が下がった！" : ""}`));
                }
              }
              if (it.type === "food") {
                applyFoodEffectsOnHit(it, "player", p, dg, p, ml, lu);
              }
            }
          } else if (_isFarcast) {
            const lb = _mkThrowLb();
            if (it.type === "wand" && !_wandFiredEffect) {
              const _fcSnap = { type: "wand", effect: it.effect, charges: it.charges ?? 0, blessed: !!it.blessed, cursed: !!it.cursed, name: it.name };
              const _fcMon = monsterAt(dg, lx, ly);
              const _fcOpts = _fcMon
                ? { singleTargetKind: "monster", singleTarget: _fcMon, effectDx: dx, effectDy: dy }
                : (lx === p.x && ly === p.y)
                  ? { singleTargetKind: "player", singleTarget: p, effectDx: -dx || 1, effectDy: -dy || 0 }
                  : {};
              if (_fcMon) markWanderingNpcHostile(_fcMon, dg, p, ml);
              withPitfallBag(() => triggerWandBreakEffect(_fcSnap, lx, ly, dg, p, ml, lu, _fcOpts));
              _wandFiredEffect = true;
            }
            ml.push(`${lb}を投げた。${lb}は消滅した。`);
          } else if (hit && it.type === "wand" && !_wandFiredEffect && !_wandPlacedOnMiss) {
            /* 外れた杖は足元に落ちる */
            const ft = new Set();
            withPitfallBag(() => placeItemAt(dg, lx, ly, it, ml, ft, 0, p));
          } else if (!hit) {
            const lb = _mkThrowLb();
            ml.push(`${lb}を投げた。`);
            if (sprHit?.kind === "scatter" && it.type === "arrow" && it.bombArrow) {
              /* 爆弾矢を拡散の大箱に投げた：箱の場所で爆発 */
              ml.push(`${_mkThrowLb()}が${sprHit.name}に命中して爆発した！`);
                doExplosion(sprHit.x, sprHit.y, dg, p, ml, dnameRef, `${it.name}の爆発`, null, lu, false, false, false, false, { projectileAtk: it.atk || 6 });
              p.inventory.splice(p.inventory.indexOf(it), 1);
            } else if (sprHit?.kind) {
              bigboxAddItem(sprHit, it, dg, ml);
            } else if (sprHit && !sprHit.kind) {
              const result = soakItemIntoSpring(sprHit, it, ml, dg, dnameRef, p, { allowWish: true });
              if (result.wish) springWish = sprHit;
            } else if (it.type === "bottle") {
              ml.push(`${resolveItemName(it, dnameRef)}は割れてしまった！`);
            } else {
              const ft = new Set();
              withPitfallBag(() => placeItemAt(dg, lx, ly, it, ml, ft, 0, p));
            }
          }
        }
      }
      for (const { m, hp } of _skSnap) {
        if (m.hp < hp) {
          markWanderingNpcHostile(m, dg, p, ml);
        } else {
          calmShopkeeperIfFullyHealed(m, dg, p, ml);
        }
      }
      if (!springWish) endTurn(sr.current, p, ml);
      /* 床から使った杖はフロアに戻す */
      if (floorWandRef?.current) {
        const _fw = floorWandRef.current;
        floorWandRef.current = null;
        const _fwP = sr.current.player, _fwDg = sr.current.dungeon;
        const _fwI = _fwP.inventory.indexOf(_fw);
        if (_fwI !== -1) {
          _fwP.inventory.splice(_fwI, 1);
          const _fwMl = [], _fwFt = new Set();
          placeItemAt(_fwDg, _fwP.x, _fwP.y, _fw, _fwMl, _fwFt, 0, _fwP);
          if (_fwMl.length) ml.push(..._fwMl);
        }
      }
      if (ml.length) setMsgs((prev) => [...prev.slice(-80), ...ml]);
      setThrowMode(null);
      sr.current = { ...sr.current };
      setGs({ ...sr.current });
      if (springWish) setWishMode({ ...makeSpringWishMode(springWish, dg), autoSelect: !!throwMode.hypnosis });
    },
    [throwMode, lu, endTurn, chgFloor],
  );
  /* 催眠中に選ばれた壺・杖の次の入力も自動で確定する。 */
  useEffect(() => {
    const pending = hypnosisAutoRef.current;
    if (!pending) return undefined;
    if (pending.kind === "wand") {
      if (throwMode?.mode !== "wand_wave" || throwMode.idx !== pending.idx) return undefined;
      hypnosisAutoRef.current = null;
      const timer = setTimeout(() => execDirection(pending.dx, pending.dy), 0);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [throwMode, execDirection]);
  return {
    doUseItem, doHypnotizedAction, doDropItem, doSwapItem, doThrow, doShoot, doWaveWand, doBreakWand,
    doUseMarker, doReadSpellbook, doMarkerWrite, doPutItem, doOpenTakePot, doTakeFromPot, doBreakPot,
    execDirection,
  };
}
