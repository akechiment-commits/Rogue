import { monsterOccupiesCell, monsterBodyCells, monsterBodySize, monsterBounds, canPlaceMonsterBody } from "./monsterGeometry.js";
import { adjustPlayerBaseMaxHp, setPlayerItemProperties } from "./equipmentEffects.js";
import { setPlayerHpForFixedEffect, setPlayerHpForCapacityChange, rng, pick, uid, MW, MH, T, TI, DRO, removeFloorItem, monsterAt, itemAt, removeMonster, getShops, hasAbility, hasGravityPentacle, consumeBarrier, installPlayerHpReverseHook, installPlayerHpMessageHook, randomTeleportDest, randomPlayerTeleportDest, isPlayerTeleportCellUnoccupied, shuffle, stepProjectile, resolveRuntimeSpawnPoolFloor } from './utils.js';
import { monLevelUp, monLevelDown, pickTransformMonsterDef, applyMonsterTransformation, wakeIfDormant, scaleMonFireDmg, monFireDmgLabel } from './monsters.js';
import {
  resolveItemName, getIdentKey, markItemIdentifiedForDungeon, breakBigboxContents, breakGachaMachine, breakAltar, checkGachaShopTheft, declareShopTheft, applyFallImpactDamage,
  killMonster, bossInstantDeathDamage, drownMonsterIfNeeded, pushEntity, throwItemAlongLine, placeItemAt, scatterPotContents, monsterDrop, calmShopkeeperIfFullyHealed, markShopkeeperHostileToPlayer,
  soakItemIntoSpring, splashPotion, applyPotionEffect, inMagicSealRoom,
  getFarcastMode, ITEMS, WANDS, BB_TYPES, TRAPS, pickTrap, createTrapInstance, isStatusImmune, withParalysisHit,
  chargeShopItem, claimShopItemIfOutside, burnFoodItem, crumbleFloorYabaiFood, applyLightningToInventory, wallBreakDrop, fireTrapItem,
  hasCursedExplosionPentacle, isFireExplosionNullified, hasCursedTeleportPentacle, cookFoodMeta, genFood, removeTrap,
  hasFireResist, hasLightningResist, hasIceResist, rollIceStatusProtection, hasRingEffect, hasPlayerMagicReflect, playerMagicReflectLabel, applyMonsterSeal, applyPlayerSeal,
  multiplyMagicDamage, multiplyCursedMagicDamage,
  reduceFireDamage, reduceIceDamage, reduceLightningDamage,
  fireResistDamageLabel, iceResistDamageLabel, lightningResistDamageLabel,
  pickLootFromPool, makeChangeBoxItem, makeIceChunk, freezeWaterTile, applyWaterIceFreeze, isPlayerOnWater, getFixtureItemDeps,
  setWandBreakEffectHandler, addPitfallBagEntry, reducePotCapacity, releaseConfinedMonstersFromPot, isItemProtected,
  revealAllFloorTraps, maybeDisguiseGeneratedItem, uncoverWallEmbeddedItem,
  revealHitokuibakoOnItemChange, identifyHitokuibakoItem, markHitokuibakoSafe,
} from "./items.js";
import { fireTrapPlayer } from './traps.js';
import { bbAllowedInDungeon } from './dungeonContent.js';
import { interruptPlayerSleep } from './turnUpkeep.js';
import { tryBreakStatueAt, hitStatueWithAction, displaceObjectsFromStatue, placeAltarPriest } from './fixtures.js';
import { dimensionalVaultEntranceAt, statueAt, wandEffectBreaksStatue, wandEffectStatueLootOnly, wandEffectBreaksFloorFixture } from './fixtureQueries.js';
import { pushAnim, pushMonsterBoltAnim, pushLightningAnim, pushHealAnim, pushPlayerTeleportAnim, pushPlayerKnockbackAnim } from './animEvents.js';
import { statusTurns, monsterStatusTurns, isPermanentTurns, applyMonsterParalyze, applyPlayerParalyze, applyPlayerConfusion, resolveParalysisHit, applyMonsterDarkness, applyMonsterBewitch, applyAttackSeal, installMonsterHpHook } from './statusDuration.js';
import { worldTickDamageTurnForCurrentAction, grantPlayerHaste, hasteDurationLabel } from './actionClock.js';
import { monEffectiveMagicImmune, monReflectsMagic, monSubmergesProjectiles, monHasFlameMantle, monEffectiveWallWalker, monHasElementWeakness, monElementDamageMultiplier } from './monTraits.js';
import { pl } from './playerLabel.js';
import { trackBigbox, trackMonster, trackTrap } from './DiscoveryTracker.js';
import { blockLargeMonsterStatus, startLargeMonsterStatusCooldown } from './largeMonsterStatus.js';
import { blockLargeMonsterDamage, withLargeMonsterDamageEvent, newDamageEventToken } from './largeMonsterDamage.js';
import { beginNpcRetaliation } from './npcRetaliation.js';
import { triggerMushroomCounterSpore } from './monsterRuntime.js';
import {
  isFloorOccupancyBlocked,
  pickFreeFloorObjectCell,
  canStepFloorObjectTo,
  FLOOR_MOVE_KINDS,
  floorMoveLabel,
  stairRefAt,
  moveStairTo,
  destroyStair,
  pushStair,
  ensureStairsPresent,
} from './floorObjectPlacement.js';

function changeInventoryPotCapacity(pot, delta, p, dg, ml, nameFn = null) {
  if (pot?.type !== "pot") return false;
  if (pot._hitokuibako && (delta > 0 || (pot.capacity ?? 1) > 0 || pot.blessed || pot.cursed)) {
    revealHitokuibakoOnItemChange(dg, pot, p, ml, { nameFn });
    return true;
  }
  const potName = resolveItemName(pot, nameFn);
  delete pot.blessed;
  delete pot.cursed;
  if (delta < 0) {
    if (reducePotCapacity(pot, -delta, dg, p, ml, nameFn).broken) return true;
  } else {
    pot.capacity = Math.max(0, (pot.capacity ?? 1) + delta);
  }
  ml.push(`${potName}の容量が${delta > 0 ? 1 : -1}${delta > 0 ? "増えた" : "減った"}！(${pot.capacity})`);
  return true;
}

/** 石像のテレポート先（他石像・敵・プレイヤー・床オブジェクトを避ける） */
function statueTeleportDest(dg, ox, oy, p) {
  return randomTeleportDest(dg, ox, oy, (x, y) =>
    !dg.monsters.some(m => monsterOccupiesCell(m, x, y)) &&
    !(p && p.x === x && p.y === y) &&
    !dg.statues?.some(s => s.x === x && s.y === y) &&
    !dimensionalVaultEntranceAt(dg, x, y) &&
    !dg.bigboxes?.some(b => b.x === x && b.y === y) &&
    !dg.items?.some(i => i.x === x && i.y === y) &&
    !dg.traps?.some(t => t.x === x && t.y === y) &&
    !dg.springs?.some(s => s.x === x && s.y === y) &&
    !dg.gachaMachines?.some(g => g.x === x && g.y === y) &&
    !dg.pentacles?.some(pc => pc.x === x && pc.y === y) &&
    !dg.vents?.some(v => v.x === x && v.y === y) &&
    !dg.oilyTiles?.some(t => t.x === x && t.y === y)
  );
}

/*
 * 新しい杖エフェクトを追加する手順:
 *   1. items.js の WANDS配列に新しい杖を追加
 *   2. この関数の switch(eff) に case "effect名": { ... } を追加
 *      ※ 追加し忘れると console.warn が出て効果が発動しない
 */
export function applyWandEffect(eff, kind, target, dx, dy, dg, p, ml, luFn, bbFn, blMult = 1, nameFn = null, collisionAtk = 0, killerMon = null, bigboxNameFn = null, sourceIsPlayer = true, breaker = null, fireTrapFn = null, spellPowerMultiplier = 1, { onSpringWish = null } = {}) {
  if (p) installPlayerHpReverseHook(p);
  if (Array.isArray(ml)) installPlayerHpMessageHook(ml, p);
  // 敵行動中は Game の罠処理へ渡し、階移動と予約された地雷の即時解決まで行う。
  const _activatePlayerTrap = trap => fireTrapFn
    ? fireTrapFn(trap, p, dg, ml)
    : fireTrapPlayer(trap, p, dg, ml, nameFn, luFn);
  const _outgoingDamage = amount => amount; // 杖のダメージは固定系なので毒矢の半減はかけない
  const _flockPowerMult = !sourceIsPlayer
    ? Math.max(
        1,
        Number.isFinite(spellPowerMultiplier) ? spellPowerMultiplier : 1,
        Number.isFinite(killerMon?.flockMagicPowerMultiplier) ? killerMon.flockMagicPowerMultiplier : 1,
      )
    : 1;
  const _magicDamage = (amount, victim = target) => _outgoingDamage(
    kind === "monster" && sourceIsPlayer
      ? multiplyMagicDamage(amount, p?.weapon, victim, dg)
      : multiplyCursedMagicDamage(Math.round(amount * _flockPowerMult), victim, dg),
  );
  const _teleportPlayer = (toX, toY) => {
    const _fromX = p.x, _fromY = p.y;
    p.x = toX; p.y = toY;
    pushPlayerTeleportAnim(_fromX, _fromY, p.x, p.y);
  };
  const _knockbackPlayer = (toX, toY, dx = null, dy = null) => {
    const _fromX = p.x, _fromY = p.y;
    p.x = toX; p.y = toY;
    pushPlayerKnockbackAnim(_fromX, _fromY, p.x, p.y, dx, dy);
  };
  const _swapPlayerTo = (toX, toY) => {
    const _fromX = p.x, _fromY = p.y;
    p.x = toX; p.y = toY;
    pushPlayerTeleportAnim(_fromX, _fromY, p.x, p.y);
  };
  const _defeat = (victim) => killMonster(victim, dg, p, ml, luFn, false, killerMon);
  const _angerShopkeeper = (mon) => {
    if (!mon || mon.hp <= 0) return;
    if (mon.type === "shopkeeper") {
      if (killerMon) {
        beginNpcRetaliation(mon, killerMon, ml);
      } else if (sourceIsPlayer && p) {
        markShopkeeperHostileToPlayer(mon, dg, p, ml);
      }
    }
  };
  const _onMonsterDamaged = (mon) => {
    if (!mon || mon.hp <= 0) return;
    triggerMushroomCounterSpore(mon, dg, p, ml);
    _angerShopkeeper(mon);
  };
  const _hitYou = (bolt) => sourceIsPlayer ? `${bolt}が自分に命中！` : `${bolt}が命中！`;
  const _killerIsFlockSpell = killerMon?.baseKind === "boss_flock" ||
    killerMon?.baseKind === "boss_flock_revenge" ||
    killerMon?.baseKind === "boss_flock_stalker";
  const _wandDeath = (label) => sourceIsPlayer
    ? `${label}の魔法により`
    : `${killerMon?.name || "モンスター"}の${_killerIsFlockSpell ? label.replace(/の杖$/, "の魔法") : label}により`;
  if (kind === "trap") trackTrap(target);
  if (kind === "bigbox") trackBigbox(target);
  /* 石像：位置系は壊さず効果発動。穴掘り・軟化は敵なし破壊。それ以外は有害なら破壊 */
  if (kind === "statue") {
    if (wandEffectStatueLootOnly(eff)) {
      hitStatueWithAction(dg, target.x, target.y, p, ml, luFn, p?.depth, {
        breaks: true,
        spawnMonster: false,
        itemDeps: getFixtureItemDeps(),
      });
      return;
    }
    if (wandEffectBreaksStatue(eff)) {
      hitStatueWithAction(dg, target.x, target.y, p, ml, luFn, p?.depth, {
        breaks: true,
        itemDeps: getFixtureItemDeps(),
      });
      return;
    }
    /* 場所替え・テレポ・飛びつき（呪い）など：石像を壊さず効果を出す */
    if (eff === "swap") {
      const _swBless = blMult > 1, _swCurse = blMult < 1;
      if (_swCurse) {
        const _leapX = target.x - dx, _leapY = target.y - dy;
        if (_leapX >= 0 && _leapX < MW && _leapY >= 0 && _leapY < MH &&
            dg.map[_leapY]?.[_leapX] !== T.WALL && dg.map[_leapY]?.[_leapX] !== T.BWALL &&
            !dg.monsters.some(m2 => monsterOccupiesCell(m2, _leapX, _leapY)) &&
            !(_leapX === p.x && _leapY === p.y) &&
            !dg.statues?.some(s => s !== target && s.x === _leapX && s.y === _leapY) &&
            !dg.bigboxes?.some(b => b.x === _leapX && b.y === _leapY)) {
          _knockbackPlayer(_leapX, _leapY, -dx, -dy);
          if ((p.immobileTurns || 0) > 0) { p.immobileTurns = 0; ml.push("移動封じが解けた！"); }
          ml.push(`${target.name}の前に飛びついた！【呪】`);
        } else {
          ml.push("飛びつけなかった。【呪】");
        }
        return;
      }
      const [ox, oy] = [p.x, p.y];
      _swapPlayerTo(target.x, target.y);
      target.x = ox; target.y = oy;
      displaceObjectsFromStatue(dg, target.x, target.y, ml, getFixtureItemDeps());
      if ((p.immobileTurns || 0) > 0) { p.immobileTurns = 0; ml.push("移動封じが解けた！"); }
      ml.push(`${target.name}と位置が入れ替わった！`);
      if (_swBless) {
        /* 石像に金縛りは意味がないので祝福は通常交換のみ */
      }
      return;
    }
    if (eff === "leap") {
      /* 通常飛びつきは fireWandBolt 側。ここは呪い：石像をランダムTP */
      if (blMult < 1) {
        const _lpd = statueTeleportDest(dg, target.x, target.y, p);
        if (!_lpd) { ml.push("テレポートに失敗した。"); return; }
        target.x = _lpd.x; target.y = _lpd.y;
        displaceObjectsFromStatue(dg, target.x, target.y, ml, getFixtureItemDeps());
        ml.push(`${target.name}はどこかへテレポートした！【呪】`);
      }
      return;
    }
    if (eff === "warp") {
      const _wCursed = blMult < 1, _wBlessed = blMult > 1;
      if (!_wCursed && hasCursedTeleportPentacle(dg)) {
        ml.push("呪われたテレポートの魔方陣に阻まれてテレポートできない！");
        return;
      }
      if (_wCursed) {
        const _w1x = target.x + dx, _w1y = target.y + dy;
        if (_w1x >= 0 && _w1x < MW && _w1y >= 0 && _w1y < MH &&
            dg.map[_w1y]?.[_w1x] !== T.WALL && dg.map[_w1y]?.[_w1x] !== T.BWALL &&
            !dg.monsters.some(m => monsterOccupiesCell(m, _w1x, _w1y)) &&
            !(p.x === _w1x && p.y === _w1y) &&
            !dg.statues?.some(s => s !== target && s.x === _w1x && s.y === _w1y) &&
            !dimensionalVaultEntranceAt(dg, _w1x, _w1y) &&
            !dg.bigboxes?.some(b => b.x === _w1x && b.y === _w1y) &&
            !dg.items?.some(i => i.x === _w1x && i.y === _w1y) &&
            !dg.traps?.some(t => t.x === _w1x && t.y === _w1y)) {
          target.x = _w1x; target.y = _w1y;
          displaceObjectsFromStatue(dg, target.x, target.y, ml, getFixtureItemDeps());
          ml.push(`${target.name}が少しだけテレポートした。`);
        } else {
          ml.push("テレポートに失敗した。");
        }
        return;
      }
      if (_wBlessed) {
        let stairsX = -1, stairsY = -1;
        for (let fy = 0; fy < MH; fy++)
          for (let fx = 0; fx < MW; fx++)
            if (dg.map[fy][fx] === T.SD) { stairsX = fx; stairsY = fy; }
        if (stairsX >= 0) {
          const _wbAdj = [];
          for (const [_ax, _ay] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]) {
            const _nx = stairsX + _ax, _ny = stairsY + _ay;
            if (_nx >= 0 && _nx < MW && _ny >= 0 && _ny < MH && dg.map[_ny][_nx] === T.FLOOR &&
                !dg.bigboxes?.some(b => b.x === _nx && b.y === _ny) &&
                !dg.monsters.some(m => monsterOccupiesCell(m, _nx, _ny)) &&
                !(p.x === _nx && p.y === _ny) &&
                !dg.statues?.some(s => s !== target && s.x === _nx && s.y === _ny) &&
                !dimensionalVaultEntranceAt(dg, _nx, _ny) &&
                !dg.items?.some(i => i.x === _nx && i.y === _ny) &&
                !dg.traps?.some(t => t.x === _nx && t.y === _ny))
              _wbAdj.push({ x: _nx, y: _ny });
          }
          if (_wbAdj.length > 0) {
            const _wd = pick(_wbAdj);
            target.x = _wd.x; target.y = _wd.y;
            displaceObjectsFromStatue(dg, target.x, target.y, ml, getFixtureItemDeps());
            ml.push(`${target.name}は階段の隣に飛んだ！`);
            return;
          }
        }
      }
      const _dest = statueTeleportDest(dg, target.x, target.y, p);
      if (!_dest) { ml.push("テレポートに失敗した。"); return; }
      target.x = _dest.x; target.y = _dest.y;
      displaceObjectsFromStatue(dg, target.x, target.y, ml, getFixtureItemDeps());
      ml.push(`${target.name}はどこかへテレポートした！`);
      return;
    }
    ml.push(`${target.name}には効果がなかった。`);
    return;
  }
  if (kind === "monster") {
    installMonsterHpHook(target);
    if (monSubmergesProjectiles(target)) {
      ml.push(`${target.name}が潜って杖の効果をかわした！`);
      return;
    }
    wakeIfDormant(target, ml);
    /* 魔法無効（キラープラスター等）：杖の魔法弾を完全無効化 */
    if (monEffectiveMagicImmune(target)) { ml.push(`魔法は${target.name}に効かない！`); return; }
    /* バリア術師：近接以外の全効果（杖・状態異常・爆発等）を1回分無効化 */
    if (consumeBarrier(target, ml)) return;
    if (target?.forcedMoveImmune && ["swap", "leap", "warp", "teleport_wand"].includes(eff)) {
      ml.push(`${target.name}は強制移動を受けない！`);
      return;
    }
  } else if (kind === "player" && p) {
    if (consumeBarrier(p, ml)) return;
  }
  const _statusVictim = kind === "player" ? p : kind === "monster" ? target : null;
  if (_statusVictim && blMult >= 1 && ["slow", "sleep", "paralyze", "seal", "confuse", "darkness", "bewitch", "soften"].includes(eff) &&
      isStatusImmune(_statusVictim, ml, kind === "monster" ? target.name : null)) return;
  const _largeStatusKey = kind === "monster" && monsterBodySize(target) > 1 && blMult >= 1
    ? ({ slow: "slow", sleep: "sleep", confuse: "confuse", sleep_bolt: "sleep", poison_bolt: "poison", ice_wand: "immobile" })[eff]
    : null;
  let _skipLargeStatus = false;
  if (_largeStatusKey && blockLargeMonsterStatus(target, _largeStatusKey, ml)) {
    if (eff !== "ice_wand") return;
    _skipLargeStatus = true;
  }
  if (_largeStatusKey && !_skipLargeStatus && isStatusImmune(target, ml, target.name)) {
    if (eff !== "ice_wand") return;
    _skipLargeStatus = true;
  }
  if (_largeStatusKey && !_skipLargeStatus) {
    startLargeMonsterStatusCooldown(target, _largeStatusKey);
  }
  /* 地面のアイテムは未識別名で表示するため、呼び出し元から nameFn を受け取る */
  const _dname_item = (t) => (kind === "item") ? resolveItemName(t, nameFn) : t.name;
  /* 杖の効果で床アイテムが変化・破壊・消滅する場合は、変化の代わりに
     ひとくいばこが出現する。変化しない効果・種別・加護で防がれる場合は化けたまま。 */
  if (kind === "item" && target?._hitokuibako) {
    const _prot = isItemProtected(target);
    let _wouldChange = false;
    if (eff === "lightning" || eff === "godsparkwand") {
      /* 呪われた雷の杖でも床アイテム破壊は起きる */
      _wouldChange = !_prot && ["potion", "scroll", "spellbook", "pot", "bottle", "food"].includes(target.type)
        && !hasCursedExplosionPentacle(dg);
    } else if (eff === "fire_wand") {
      _wouldChange = blMult >= 1 && !_prot && !isFireExplosionNullified(dg, p)
        && ["potion", "scroll", "spellbook", "food"].includes(target.type);
    } else if (eff === "ice_wand") {
      _wouldChange = !_prot && target.type === "potion";
    } else if (eff === "transform") {
      /* 変化の場合は出現せず、そのまま別アイテムに変わる */
      _wouldChange = false;
    } else if (eff === "soften" || eff === "dig") {
      _wouldChange = !_prot;
    } else if (eff === "bless_wand" || eff === "curse_wand") {
      if (target.type !== "gold_nugget" && target.type !== "arrow") {
        const _curseDir = (eff === "bless_wand") === (blMult < 1);
        if (!(_curseDir && _prot)) {
          if (target.type === "pot") {
            _wouldChange = !_curseDir || (target.capacity ?? 1) > 0 || !!target.blessed || !!target.cursed;
          } else {
            _wouldChange = _curseDir ? !(target.cursed && !target.blessed) : !(target.blessed && !target.cursed);
          }
        }
      }
    }
    if (_wouldChange) {
      revealHitokuibakoOnItemChange(dg, target, p, ml, { x: target.x, y: target.y, nameFn });
      return;
    }
  }
  /* ── big box pre-handler ── */
  const _bbLabel = (box = target) => bigboxNameFn ? bigboxNameFn(box) : (box?.revealed ? box.name : "謎の大箱");
  if (kind === "bigbox") {
    if (eff === "swap") {
      if (blMult < 1) {
        if (hasGravityPentacle(dg, p.x, p.y)) {
          ml.push("重力の魔方陣の力で引き寄せが無効になった！【呪】");
          return;
        }
        // 呪い：プレイヤーが大箱の1マス手前に引き寄せられる
        const _lpx = target.x - dx, _lpy = target.y - dy;
        if (_lpx >= 0 && _lpx < MW && _lpy >= 0 && _lpy < MH &&
            dg.map[_lpy][_lpx] !== T.WALL && dg.map[_lpy][_lpx] !== T.BWALL &&
            !dg.monsters.some(m => monsterOccupiesCell(m, _lpx, _lpy))) {
          _knockbackPlayer(_lpx, _lpy);
          if ((p.immobileTurns||0) > 0) { p.immobileTurns = 0; ml.push("移動封じが解けた！"); }
          ml.push(`${_bbLabel()}に引き寄せられた！【呪】`);
        } else {
          ml.push("引き寄せられなかった。【呪】");
        }
        return;
      }
      const [ox, oy] = [p.x, p.y];
      _swapPlayerTo(target.x, target.y);
      target.x = ox;  target.y = oy;
      if ((p.immobileTurns||0) > 0) { p.immobileTurns = 0; ml.push("移動封じが解けた！"); }
      ml.push(`${_bbLabel()}と位置が入れ替わった！`);
      return;
    }
    if (eff === "warp") {
      if (blMult >= 1 && hasCursedTeleportPentacle(dg)) {
        ml.push("呪われたテレポートの魔方陣に阻まれてテレポートできない！");
        return;
      }
      if (blMult < 1) {
        // 呪い：振った方向に1マス移動（障害物があれば失敗）
        const _w1x = target.x + dx, _w1y = target.y + dy;
        if (_w1x >= 0 && _w1x < MW && _w1y >= 0 && _w1y < MH &&
            dg.map[_w1y][_w1x] !== T.WALL && dg.map[_w1y][_w1x] !== T.BWALL &&
            dg.map[_w1y][_w1x] !== T.SD && dg.map[_w1y][_w1x] !== T.SU &&
            !dimensionalVaultEntranceAt(dg, _w1x, _w1y) &&
            !dg.bigboxes?.some(b => b !== target && b.x === _w1x && b.y === _w1y) &&
            !dg.monsters.some(m => monsterOccupiesCell(m, _w1x, _w1y)) &&
            !dg.items.some(i => i.x === _w1x && i.y === _w1y) &&
            !dg.traps.some(t => t.x === _w1x && t.y === _w1y) &&
            !dg.springs?.some(s => s.x === _w1x && s.y === _w1y) &&
            !dg.pentacles?.some(pc => pc.x === _w1x && pc.y === _w1y)) {
          target.x = _w1x; target.y = _w1y;
          ml.push(`${_bbLabel()}が少し動いた。【呪】`);
        } else {
          ml.push(`${_bbLabel()}は動けなかった。【呪】`);
        }
        return;
      }
      if (blMult > 1) {
        // 祝福：下り階段の隣の空きマスへ
        let _stx = -1, _sty = -1;
        for (let fy = 0; fy < MH; fy++)
          for (let fx = 0; fx < MW; fx++)
            if (dg.map[fy][fx] === T.SD) { _stx = fx; _sty = fy; }
        if (_stx >= 0) {
          const _bbAdj = [];
          for (const [_ax, _ay] of [[-1,-1],[0,-1],[1,-1],[-1,0],[1,0],[-1,1],[0,1],[1,1]]) {
            const _nx = _stx + _ax, _ny = _sty + _ay;
            if (_nx >= 0 && _nx < MW && _ny >= 0 && _ny < MH && dg.map[_ny][_nx] === T.FLOOR &&
                !dimensionalVaultEntranceAt(dg, _nx, _ny) &&
                !dg.bigboxes?.some(b => b.x === _nx && b.y === _ny) &&
                !dg.monsters.some(m => monsterOccupiesCell(m, _nx, _ny)) &&
                !dg.items.some(i => i.x === _nx && i.y === _ny) &&
                !dg.traps.some(t => t.x === _nx && t.y === _ny) &&
                !dg.springs?.some(s => s.x === _nx && s.y === _ny) &&
                !dg.pentacles?.some(pc => pc.x === _nx && pc.y === _ny))
              _bbAdj.push({ x: _nx, y: _ny });
          }
          if (_bbAdj.length > 0) {
            const _bd = pick(_bbAdj);
            target.x = _bd.x; target.y = _bd.y;
            ml.push(`${_bbLabel()}は階段の隣にテレポートした！【祝】`);
          } else {
            // 隣に空きがない場合はランダムテレポート（以下の通常処理へ fall-through しない）
            const _wbf2 = [];
            for (let fy = 0; fy < MH; fy++)
              for (let fx = 0; fx < MW; fx++)
                if (dg.map[fy][fx] === T.FLOOR &&
                    !dimensionalVaultEntranceAt(dg, fx, fy) &&
                    !dg.bigboxes?.find(b => b.x === fx && b.y === fy) &&
                    !monsterAt(dg, fx, fy) &&
                    !dg.items.some(i => i.x === fx && i.y === fy) &&
                    !dg.traps.some(t => t.x === fx && t.y === fy) &&
                    !dg.springs?.some(s => s.x === fx && s.y === fy) &&
                    !dg.pentacles?.some(pc => pc.x === fx && pc.y === fy))
                  _wbf2.push({ x:fx, y:fy });
            if (_wbf2.length > 0) {
              const _wbd2 = pick(_wbf2);
              target.x = _wbd2.x; target.y = _wbd2.y;
              ml.push(`${_bbLabel()}はどこかへテレポートした！`);
            } else {
              ml.push("テレポートに失敗した。");
            }
          }
        } else {
          ml.push("テレポートに失敗した。");
        }
        return;
      }
      const wbf = [];
      for (let fy = 0; fy < MH; fy++)
        for (let fx = 0; fx < MW; fx++)
          if (dg.map[fy][fx] === T.FLOOR &&
              !dimensionalVaultEntranceAt(dg, fx, fy) &&
              !dg.bigboxes?.find(b => b.x === fx && b.y === fy) &&
              !monsterAt(dg, fx, fy) &&
              !dg.items.some(i => i.x === fx && i.y === fy) &&
              !dg.traps.some(t => t.x === fx && t.y === fy) &&
              !dg.springs?.some(s => s.x === fx && s.y === fy) &&
              !dg.pentacles?.some(pc => pc.x === fx && pc.y === fy))
            wbf.push({ x:fx, y:fy });
      if (wbf.length > 0) {
        const wbd = pick(wbf);
        target.x = wbd.x; target.y = wbd.y;
        ml.push(`${_bbLabel()}はどこかへテレポートした！`);
      } else {
        ml.push("テレポートに失敗した。");
      }
      return;
    }
    if (eff === "knockback") {
      if (hasGravityPentacle(dg, target.x, target.y)) {
        ml.push("重力の魔方陣の力で吹き飛ばしが無効になった！");
        return;
      }
      const _bbBlessed = blMult > 1;
      const _bbMaxDist = _bbBlessed ? 100 : 10; /* 通常10マス、祝福は実質無限（壁/敵まで飛ぶ） */
      let bbx = target.x, bby = target.y, bbroke = false;
      let _bbHitMon = null;
      let _bbHitPlayer = false;
      for (let i = 0; i < _bbMaxDist; i++) {
        const nx = bbx + dx, ny = bby + dy;
        if (nx < 0 || nx >= MW || ny < 0 || ny >= MH || dg.map[ny][nx] === T.WALL || dg.map[ny][nx] === T.BWALL) {
          bbroke = true; break;
        }
        /* キャラクターに激突：大ダメージ＋箱破壊 */
        if (p && p.x === nx && p.y === ny) { _bbHitPlayer = true; bbroke = true; break; }
        const _hm = monsterAt(dg, nx, ny);
        if (_hm) { _bbHitMon = _hm; bbroke = true; break; }
        /* 罠は空中で通過し、着地時にだけ起動する。 */
        if (dg.map[ny][nx] === T.SD || dg.map[ny][nx] === T.SU ||
            dg.items.some(i => i.x === nx && i.y === ny) ||
            dg.springs?.some(s => s.x === nx && s.y === ny) ||
            dg.pentacles?.some(pc => pc.x === nx && pc.y === ny)) break;
        bbx = nx; bby = ny;
      }
      if (bbroke) {
        const _bbHadContents = (target.contents?.length || 0) > 0;
        const _bbName = _bbLabel();
        /* 激突を先に解決する。撃破時のドロップが誘爆しても、衝突済みの
           箱を再度壊さないよう、床から外してからダメージを適用する。 */
        dg.bigboxes = (dg.bigboxes || []).filter(box => box !== target);
        if (_bbHitPlayer) {
          if (!consumeBarrier(p, ml)) {
            const _bbDmg = _outgoingDamage(rng(20, 40));
            p.deathCause = `${_bbName}との衝突により`;
            p.hp -= _bbDmg;
            ml.push(`${_bbName}が${pl()}に激突！${_bbDmg}ダメージ！${_bbName}は壊れた！`);
            interruptPlayerSleep(p, ml);
            resolveParalysisHit(p, ml);
          } else {
            ml.push(`${_bbName}は壊れた！`);
          }
        } else if (_bbHitMon) {
          installMonsterHpHook(_bbHitMon);
          if (!consumeBarrier(_bbHitMon, ml)) {
            const _bbDmg = _outgoingDamage(rng(20, 40));
            _bbHitMon.hp -= _bbDmg;
            wakeIfDormant(_bbHitMon, ml);
            resolveParalysisHit(_bbHitMon, ml);
            ml.push(`${_bbName}が${_bbHitMon.name}に激突！${_bbDmg}ダメージ！${_bbName}は壊れた！`);
            if (_bbHitMon.hp <= 0) _defeat(_bbHitMon);
          } else {
            ml.push(`${_bbName}は壊れた！`);
          }
        }
        breakBigboxContents(target, dg, ml, nameFn, bbx, bby, { player: p, luFn, killerMon, fireTrapFn, sourceIsPlayer, breaker });
        if (_bbHitPlayer || _bbHitMon) {
          if (_bbHadContents) ml.push("中身が飛び出した！");
        } else if (_bbHadContents) {
          ml.push(`${_bbName}は壁に叩きつけられて壊れた！中身が飛び出した！`);
        } else {
          ml.push(`${_bbName}は壁に叩きつけられて壊れた！`);
        }
      } else {
        /* 罠による消滅・転送中に元の場所へ箱を残さない。
           通常の物落下処理が、罠の発動後に大箱として再配置する。 */
        dg.bigboxes = (dg.bigboxes || []).filter(box => box !== target);
        target.x = bbx; target.y = bby;
        placeItemAt(dg, bbx, bby, target, ml, new Set(), 0, p);
        ml.push(`${_bbLabel()}が吹き飛んだ！`);
      }
      return;
    }
    if (eff === "leap") {
      if (blMult < 1) {
        // 呪い：大箱をランダムワープ
        const _lbf = [];
        for (let fy = 0; fy < MH; fy++)
          for (let fx = 0; fx < MW; fx++)
            if (dg.map[fy][fx] === T.FLOOR &&
                !dg.bigboxes?.some(b => b.x === fx && b.y === fy) &&
                !dg.monsters.some(m => monsterOccupiesCell(m, fx, fy)) &&
                !dg.items.some(i => i.x === fx && i.y === fy) &&
                !dg.traps.some(t => t.x === fx && t.y === fy) &&
                !dg.springs?.some(s => s.x === fx && s.y === fy) &&
                !dg.pentacles?.some(pc => pc.x === fx && pc.y === fy))
              _lbf.push({ x:fx, y:fy });
        if (_lbf.length > 0) {
          const _lbd = pick(_lbf);
          target.x = _lbd.x; target.y = _lbd.y;
          ml.push(`${_bbLabel()}はどこかへランダムにテレポートした！【呪】`);
        } else {
          ml.push("テレポートに失敗した。");
        }
      } else {
        if (hasGravityPentacle(dg, p.x, p.y)) {
          ml.push("重力の魔方陣の力で飛びつきが無効になった！");
          return;
        }
        // 通常/祝福：大箱の1マス手前に飛びつく
        const _lpx = target.x - dx, _lpy = target.y - dy;
        if ((dx !== 0 || dy !== 0) && _lpx >= 0 && _lpx < MW && _lpy >= 0 && _lpy < MH &&
            dg.map[_lpy][_lpx] !== T.WALL && dg.map[_lpy][_lpx] !== T.BWALL &&
            !(_lpx === p.x && _lpy === p.y)) {
          _knockbackPlayer(_lpx, _lpy, -dx, -dy);
          ml.push(`${_bbLabel()}の前に飛びついた！`);
        } else {
          ml.push("飛びつけなかった。");
        }
      }
      return;
    }
    if (eff === "soften") {
      /* 大箱を破壊して中身を散乱 */
      const _sfHadContents = (target.contents?.length || 0) > 0;
      const _sfLabel = _bbLabel();
      breakBigboxContents(target, dg, ml, nameFn, null, null, { player: p, luFn, killerMon, fireTrapFn, sourceIsPlayer, breaker });
      ml.push(`軟化の魔法弾で${_sfLabel}が崩れ落ちた！${_sfHadContents ? "中身が飛び出した！" : ""}`);
      return;
    }
    if (eff === "slow" || eff === "paralyze" || eff === "sleep" ||
        eff === "confuse" || eff === "darkness" || eff === "bewitch" ||
        eff === "seal" || eff === "levelup") {
      ml.push("効果がなかった。");
      return;
    }
    if (eff === "transform") {
      const _dtype = dg?.dungeonType ?? p?.dungeonType ?? null;
      const _dfloor = Number.isFinite(p?.depth) ? p.depth : 99;
      const _allowedBb = BB_TYPES.filter(t => t.kind !== target.kind && bbAllowedInDungeon(t, _dtype, _dfloor));
      const nt = pick(_allowedBb.length ? _allowedBb : BB_TYPES.filter(t => t.kind !== target.kind));
      const oldName = bigboxNameFn ? bigboxNameFn(target) : target.name;
      const transformed = { ...target, kind: nt.kind, name: nt.name, capacity: nt.cap(), revealed: false };
      const newName = bigboxNameFn ? bigboxNameFn(transformed) : transformed.name;
      Object.assign(target, transformed);
      ml.push(`${oldName}は${newName}に変化した！`);
      return;
    }
    if (eff === "bless_wand") {
      const _bwBlessed = blMult > 1, _bwCursed = blMult < 1;
      if (_bwCursed) {
        const _newCap = Math.max(0, (target.capacity ?? 1) - 1);
        if ((target.contents?.length || 0) > _newCap) {
          const _bwLabel = _bbLabel();
          breakBigboxContents(target, dg, ml, nameFn, null, null, { player: p, luFn, killerMon, fireTrapFn, sourceIsPlayer, breaker });
          ml.push(`${_bwLabel}が呪いで壊れた！中身が飛び出した！【呪】`);
        } else {
          target.capacity = _newCap;
          ml.push(`${_bbLabel()}が呪われた！(容量-1 → ${target.capacity})【呪】`);
        }
      } else {
        const _gain = _bwBlessed ? 2 : 1;
        target.capacity = (target.capacity || 0) + _gain;
        ml.push(`${_bbLabel()}が祝福された！(容量+${_gain} → ${target.capacity})${_bwBlessed ? "【祝】" : ""}`);
      }
      return;
    }
    if (eff === "curse_wand") {
      const _cwBlessed = blMult > 1, _cwCursed = blMult < 1;
      if (_cwCursed) {
        target.capacity = (target.capacity || 0) + 1;
        ml.push(`${_bbLabel()}が祝福された！(容量+1 → ${target.capacity})【呪→祝】`);
      } else {
        const _loss = _cwBlessed ? 2 : 1;
        const _newCap = Math.max(0, (target.capacity ?? 1) - _loss);
        if ((target.contents?.length || 0) > _newCap) {
          const _cwLabel = _bbLabel();
          breakBigboxContents(target, dg, ml, nameFn, null, null, { player: p, luFn, killerMon, fireTrapFn, sourceIsPlayer, breaker });
          ml.push(`${_cwLabel}が呪いで壊れた！中身が飛び出した！${_cwBlessed ? "【祝】" : ""}`);
        } else {
          target.capacity = _newCap;
          ml.push(`${_bbLabel()}が呪われた！(容量-${_loss} → ${target.capacity})${_cwBlessed ? "【祝】" : ""}`);
        }
      }
      return;
    }
    /* default: break and scatter (dig, lightning, etc.) */
    const _dfHadContents = (target.contents?.length || 0) > 0;
    const _dfLabel = _bbLabel();
    breakBigboxContents(target, dg, ml, nameFn, null, null, { player: p, luFn, killerMon, fireTrapFn, sourceIsPlayer, breaker });
    if (_dfHadContents) {
      ml.push(`${_dfLabel}が壊れて中身が飛び出した！`);
    } else {
      ml.push(`${_dfLabel}が壊れた！`);
    }
    return;
  }

  /* ── ガチャマシーン／祭壇 pre-handler ──
   * 破壊系の杖は同じ条件で壊し、位置系の杖は床物体として動かす。 */
  if (kind === "gacha" || kind === "altar") {
    const _isAltar = kind === "altar";
    const _fixtureName = target.name || (_isAltar ? "祭壇" : "ガチャマシーン");
    if (wandEffectBreaksFloorFixture(eff)) {
      if (_isAltar) {
        breakAltar(target, dg, ml, p, breaker ?? (sourceIsPlayer ? p : killerMon ?? null), luFn);
      } else {
        breakGachaMachine(target, dg, ml, p, nameFn);
      }
      return;
    }
    if (eff === "swap") {
      const [ox, oy] = [p.x, p.y];
      _swapPlayerTo(target.x, target.y);
      target.x = ox; target.y = oy;
      /* 入れ替わり先に乗れない物がある場合は、近くの空きマスへ弾き出す（入れ替え自体は成立させる） */
      if (isFloorOccupancyBlocked(dg, target.x, target.y, { ignore: target, allowPlayer: true, allowMonster: true })) {
        let _eject = null;
        for (let _r = 1; _r <= 3 && !_eject; _r++) {
          const _cells = [];
          for (let _dy = -_r; _dy <= _r; _dy++) for (let _dx = -_r; _dx <= _r; _dx++) {
            if (Math.max(Math.abs(_dx), Math.abs(_dy)) !== _r) continue;
            const _nx = ox + _dx, _ny = oy + _dy;
            if (!isFloorOccupancyBlocked(dg, _nx, _ny, { ignore: target, p, allowMonster: true })) _cells.push({ x: _nx, y: _ny });
          }
          if (_cells.length) _eject = _cells[Math.floor(Math.random() * _cells.length)];
        }
        if (_eject) {
          target.x = _eject.x; target.y = _eject.y;
          ml.push(`${_fixtureName}は隣に弾き出された！`);
        }
      }
      if (_isAltar) placeAltarPriest(dg, target, Math.random, p);
      if (!_isAltar) checkGachaShopTheft(target, dg, p, ml);
      ml.push(`${_fixtureName}と位置が入れ替わった！`);
      return;
    }
    if (eff === "warp" || eff === "leap") {
      const _dest = pickFreeFloorObjectCell(dg, target, p, target.x, target.y);
      if (!_dest) { ml.push(`${_fixtureName}は動かなかった。`); return; }
      target.x = _dest.x; target.y = _dest.y;
      if (_isAltar) placeAltarPriest(dg, target, Math.random, p);
      if (!_isAltar) checkGachaShopTheft(target, dg, p, ml);
      ml.push(`${_fixtureName}はどこかへ飛んだ！`);
      return;
    }
    if (eff === "knockback") {
      if (hasGravityPentacle(dg, target.x, target.y)) {
        ml.push("重力の魔方陣の力で吹き飛ばしが無効になった！");
        return;
      }
      const _maxDist = blMult > 1 ? 100 : 10;
      let _gx = target.x, _gy = target.y;
      for (let i = 0; i < _maxDist; i++) {
        const _nx = _gx + dx, _ny = _gy + dy;
        if (_nx < 0 || _nx >= MW || _ny < 0 || _ny >= MH || dg.map[_ny][_nx] === T.WALL || dg.map[_ny][_nx] === T.BWALL) {
          if (_isAltar) breakAltar(target, dg, ml, p, breaker ?? (sourceIsPlayer ? p : killerMon ?? null), luFn);
          else breakGachaMachine(target, dg, ml, p, nameFn);
          return;
        }
        if (isFloorOccupancyBlocked(dg, _nx, _ny, { ignore: target, allowPlayer: true, allowMonster: true })) break;
        _gx = _nx; _gy = _ny;
      }
      target.x = _gx; target.y = _gy;
      if (_isAltar) placeAltarPriest(dg, target, Math.random, p);
      if (!_isAltar) checkGachaShopTheft(target, dg, p, ml);
      ml.push(`${_fixtureName}が吹き飛んだ！`);
      return;
    }
    ml.push(`${_fixtureName}には効果がなかった。`);
    return;
  }

  /* any wand bolt hitting a monster weakens/clears its paralysis */
  return withParalysisHit(kind === "monster" ? target : null, ml, () => {
  switch (eff) {
    case "plain": {
      if (kind === "monster") {
        ml.push(`${target.name}に光が当たったが、何も起こらなかった。`);
      } else if (kind === "player") {
        ml.push("光を浴びたが、何も起こらなかった。");
      } else {
        ml.push("何も起こらなかった。");
      }
      break;
    }
    case "knockback": {
      const _blessed = blMult > 1, _cursed = blMult < 1;
      if (_cursed) {
        /* 呪い：引き寄せ（方向を逆にして目の前まで引っ張る） */
        if (kind === "monster") {
          if (!(target.magicImmune && !target.sealed) && hasGravityPentacle(dg, target.x, target.y)) {
            ml.push(`重力の魔方陣の力で${target.name}への引き寄せが無効になった！【呪】`);
            break;
          }
          if (target.forcedMoveImmune) { ml.push(`${target.name}は強制移動を受けない！【呪】`); break; }
          /* 基準マスではなく体の端を隣接させる（2×2は左上、3×3は中心基準）。 */
          const _pullBounds = monsterBounds(target);
          const _pullLeft = target.x - _pullBounds.x, _pullTop = target.y - _pullBounds.y;
          const _pullRight = _pullBounds.width - 1 - _pullLeft, _pullBottom = _pullBounds.height - 1 - _pullTop;
          const _pullX = p.x + (dx > 0 ? 1 + _pullLeft : dx < 0 ? -1 - _pullRight : 0);
          const _pullY = p.y + (dy > 0 ? 1 + _pullTop : dy < 0 ? -1 - _pullBottom : 0);
          if (_pullX >= 0 && _pullX < MW && _pullY >= 0 && _pullY < MH &&
              dg.map[_pullY][_pullX] !== T.WALL && dg.map[_pullY][_pullX] !== T.BWALL &&
              canPlaceMonsterBody(dg, target, _pullX, _pullY, p)) {
            target.x = _pullX; target.y = _pullY;
            if ((target.immobileTurns || 0) > 0) target.immobileTurns = 0;
            ml.push(`${target.name}を引き寄せた！【呪】`);
            drownMonsterIfNeeded(target, dg, p, ml, luFn);
          } else {
            ml.push(`${target.name}を引き寄せようとしたが失敗した。【呪】`);
          }
          break;
        }
        if (kind === "player") {
          ml.push("引き寄せの力が自分に！【呪】");
          break;
        }
        if (kind === "item") {
          if (hasGravityPentacle(dg, target.x, target.y)) {
            ml.push("重力の魔方陣の力で引き寄せが無効になった！【呪】");
            break;
          }
          /* アイテムを目の前に引き寄せる */
          const _pullIx = p.x + dx, _pullIy = p.y + dy;
          if (_pullIx >= 0 && _pullIx < MW && _pullIy >= 0 && _pullIy < MH && dg.map[_pullIy][_pullIx] !== T.WALL && dg.map[_pullIy][_pullIx] !== T.BWALL) {
            removeFloorItem(dg, target, { preserveItemMimic: true });
            const ft = new Set();
            placeItemAt(dg, _pullIx, _pullIy, target, ml, ft);
            ml.push(`${target.name}を引き寄せた！【呪】`);
          }
          break;
        }
        break;
      }
      const d = _blessed ? 100 : 10; /* 通常10マス、祝福は実質無限（壁まで飛ぶ） */
      const _kbDmgBase = _blessed ? 10 : 5; /* 祝福：ダメ2倍 */
      if (kind === "monster") {
        if (hasGravityPentacle(dg, target.x, target.y)) { ml.push(`重力の魔方陣の力で${target.name}への吹き飛ばしが無効になった！`); break; }
        const _kbDmg = _magicDamage(_kbDmgBase);
        ml.push(`${target.name}は吹き飛ばされた！`);
        target.hp -= _kbDmg;
        pushEntity(dg, target.x, target.y, dx, dy, d, ml, "monster", target, p, luFn, _kbDmgBase, killerMon, { skipSanctuary: true });
        /* 聖域の上に強制移動した敵は通常即死、ボスは割合ダメージ（壁激突によるHP0チェックより先に判定） */
        if (dg.monsters.includes(target) && !inMagicSealRoom(target.x, target.y, dg) &&
            dg.pentacles?.some(pc => pc.kind === "sanctuary" && monsterBodyCells(target).some(c => c.x === pc.x && c.y === pc.y))) {
          if (target.isBoss) {
            target._sanctuaryEntryDamageTurn = worldTickDamageTurnForCurrentAction(p);
            if (blockLargeMonsterDamage(target, p, ml)) break;
            const _bd = _outgoingDamage(bossInstantDeathDamage(target));
            target.hp -= _bd;
            ml.push(`${target.name}は聖域の力に耐えたが${_bd}ダメージを受けた！`);
            if (target.hp <= 0) killMonster(target, dg, p, ml, luFn, false, killerMon);
          } else if (killerMon) {
            ml.push(`${target.name}は聖域に吹き飛ばされ消滅した！`);
            trackMonster(target);
            monsterDrop(target, dg, ml, p);
            removeMonster(dg, target);
            monLevelUp(killerMon, dg, ml);
          } else {
            { const _se = Math.floor(target.exp * ((p.soyExpTurns||0)>0?1.3:1));
            ml.push(`${target.name}は聖域に吹き飛ばされ消滅した！(+${_se}exp${(p.soyExpTurns||0)>0?" 醤油効果!":""})`);
            p.exp += _se; }
            trackMonster(target);
            monsterDrop(target, dg, ml, p);
            removeMonster(dg, target);
            luFn(p, ml);
          }
        } else if (target.hp <= 0 && dg.monsters.includes(target)) {
          killMonster(target, dg, p, ml, luFn, false, killerMon);
        } else if (target.hp > 0 && dg.monsters.includes(target)) {
          _onMonsterDamaged(target);
        }
        break;
      }
      if (kind === "player") {
        if (hasGravityPentacle(dg, p.x, p.y)) { ml.push("重力の魔方陣の力で吹き飛ばしが無効になった！"); break; }
        if (hasRingEffect(p, "core_ring")) { ml.push("体幹の指輪のおかげで踏ん張った！吹き飛ばされなかった！"); break; }
        ml.push("自分が吹き飛ばされた！");
        p.hp -= _magicDamage(_kbDmgBase, p);
        pushEntity(dg, p.x, p.y, dx, dy, d, ml, "player", p, p, luFn, _kbDmgBase, killerMon);
        const _kbLandTrap = dg.traps.find(t => t.x === p.x && t.y === p.y);
        if (_kbLandTrap) _activatePlayerTrap(_kbLandTrap);
        break;
      }
      if (kind === "item") {
        if (hasGravityPentacle(dg, target.x, target.y)) { ml.push("重力の魔方陣の力で吹き飛ばしが無効になった！"); break; }
        ml.push(`${target.name}が吹き飛んだ！`);
        removeFloorItem(dg, target, { preserveItemMimic: true });
        /* 仮想射手（押し出し起点：アイテムの元位置） */
        const _shooter = { x: target.x, y: target.y, name: target.name };
        const res = throwItemAlongLine(_shooter, dg, target, dx, dy, d, ml, p, luFn, {
          bbFn, nameFn, applyWandFn: applyWandEffect, killerMon, sourceIsPlayer, fireTrapFn, onSpringWish,
        });
        /* 店外へ出た／途中で消えた店商品は請求して値札を外す（placeItemAt でも処理されるが消費時の保険） */
        if (target.shopPrice) {
          if (res.consumed) chargeShopItem(target, dg, ml, p);
          else claimShopItemIfOutside(target, dg, res.x, res.y, ml, p);
        }
        break;
      }
      if (kind === "trap") {
        if (hasGravityPentacle(dg, target.x, target.y)) { ml.push("重力の魔方陣の力で吹き飛ばしが無効になった！"); break; }
        if (target.permanent) { ml.push(`${target.name}は吹き飛ばせない！`); break; }
        ml.push(`${target.name}が吹き飛んだ！`);
        const _trapRes = pushEntity(dg, target.x, target.y, dx, dy, d, ml, "trap", target, p, luFn);
        if (_trapRes.hitPlayer) {
          ml.push(`飛んできた${target.name}が${pl()}に命中！`);
          const _trapPlR = _activatePlayerTrap(target);
          if (_trapPlR !== "deferred_explosion") {
            removeTrap(dg, target, ml, { fromStep: true, p });
          }
        } else if (_trapRes.hitMonster) {
          ml.push(`飛んできた${target.name}が${_trapRes.hitMonster.name}に命中！`);
          fireTrapItem(target, target, dg, _trapRes.x, _trapRes.y, ml, new Set(), p, nameFn, luFn, null, bbFn);
          if (target.effect !== "explode") {
            removeTrap(dg, target, ml, { fromStep: true, p });
          }
        }
        break;
      }
      if (kind === "vent" || kind === "pentacle") {
        if (hasGravityPentacle(dg, target.x, target.y)) { ml.push("重力の魔方陣の力で吹き飛ばしが無効になった！"); break; }
        const _flName = floorMoveLabel(kind, target);
        ml.push(`${_flName}が吹き飛んだ！`);
        pushEntity(dg, target.x, target.y, dx, dy, d, ml, kind, target, p, luFn);
        break;
      }
      if (kind === "stair") {
        if (hasGravityPentacle(dg, target.x, target.y)) { ml.push("重力の魔方陣の力で吹き飛ばしが無効になった！"); break; }
        const _flName = floorMoveLabel(kind, target);
        ml.push(`${_flName}が吹き飛んだ！`);
        const _pushResult = pushStair(dg, target, dx, dy, d);
        if (_pushResult.destroyed) ml.push(`${_flName}は水に沈んで消えた！`);
        ensureStairsPresent(dg, { isLastFloor: !!dg.isLastFloor || !!dg.isTreasureRoom, p, ml });
        break;
      }
      break;
    }
    case "lightning": {
      /* 呪われた爆発の魔方陣：雷を不発にする */
      if (hasCursedExplosionPentacle(dg)) { ml.push("呪われた爆発の魔方陣が雷を打ち消した！"); break; }
      const _lCursed = blMult < 1;
      if (_lCursed) {
        /* 呪い：rng(20,30)回復（アンデッドは逆にダメージ） */
        if (kind === "monster") {
          if (target.kind === "undead") {
            const _lcdmg = _magicDamage(rng(20, 30));
            target.hp -= _lcdmg; ml.push(`${target.name}はアンデッドのため${_lcdmg}ダメージを受けた！【呪】`);
            if (target.hp <= 0) _defeat(target);
            else _onMonsterDamaged(target);
          } else {
            const _lheal = Math.min(rng(20, 30), target.maxHp - target.hp);
            if (_lheal > 0) { target.hp += _lheal; ml.push(`${target.name}のHPが${_lheal}回復した！`); pushHealAnim(target.x, target.y); calmShopkeeperIfFullyHealed(target, dg, p, ml); }
            else ml.push(`${target.name}には効果がなかった。`);
          }
          break;
        }
        if (kind === "player") {
          const _lheal = Math.min(rng(20, 30), p.maxHp - p.hp);
          if (_lheal > 0) { p.hp += _lheal; ml.push(`癒しの光に包まれた！HP+${_lheal}`); pushHealAnim(p.x, p.y); }
          else ml.push("HPは既に満タンだ。");
          break;
        }
      }
      /* 祝福：ダメ2倍 */
      const _lBlessMult = blMult > 1 ? 2 : 1;
      let dmg = Math.max(1, Math.round(rng(20, 30) * _lBlessMult));
      if (kind === "monster") {
        const _lWeakMult = monHasElementWeakness(target, "thunder") ? 2 : 1;
        const _lResist = monElementDamageMultiplier(target, "thunder");
        const _lFinalDmg = Math.max(1, Math.floor(_magicDamage(Math.round(dmg * _lWeakMult)) * _lResist));
        target.hp -= _lFinalDmg;
        ml.push(`雷撃が${target.name}に命中！${_lFinalDmg}ダメージ！${_lWeakMult > 1 ? "雷弱点！" : ""}${_lResist < 1 ? "雷半減！" : ""}`);
        pushLightningAnim(target.x, target.y);
        if (target.hp <= 0) killMonster(target, dg, p, ml, luFn, false, killerMon);
        else _onMonsterDamaged(target);
        break;
      }
      if (kind === "player") {
        dmg = reduceLightningDamage(_magicDamage(dmg, p), p);
        p.deathCause = _wandDeath("雷の杖");
        p.hp -= dmg;
        ml.push(`${_hitYou("雷撃")}${dmg}ダメージ！${lightningResistDamageLabel(p)}`);
        pushLightningAnim(p.x, p.y);
        applyLightningToInventory(p, dg, ml, luFn, nameFn, false, { killerMon, sourceIsPlayer, fireTrapFn });
        break;
      }
      if (kind === "item") {
        if (isItemProtected(target)) {
          ml.push(`${_dname_item(target)}は加護の力で雷撃から守られた！`);
          break;
        }
        if (target.type === "potion" || target.type === "scroll" || target.type === "spellbook" || target.type === "item_mimic") {
          removeFloorItem(dg, target);
          chargeShopItem(target, dg, ml, p);
          ml.push(`${target.name}は雷で焼けた！`);
        } else if (target.type === "pot") {
          removeFloorItem(dg, target);
          chargeShopItem(target, dg, ml, p);
          ml.push(`雷撃で${_dname_item(target)}が割れた！`);
          scatterPotContents(target, dg, target.x, target.y, p, ml, luFn, nameFn, { killerMon, sourceIsPlayer, fireTrapFn });
        } else if (target.type === "bottle") {
          removeFloorItem(dg, target);
          chargeShopItem(target, dg, ml, p);
          ml.push(`${target.name}が雷撃で砕けた！`);
        } else if (target.type === "food") {
          if (crumbleFloorYabaiFood(target, "雷の熱", dg, p, ml, nameFn)) break;
          if (target.iceCream) {
            removeFloorItem(dg, target);
            chargeShopItem(target, dg, ml, p);
            ml.push(`${_dname_item(target)}が雷の熱で溶けて消滅した！`);
          } else if (target.rotten) {
            burnFoodItem(target, ml);
          } else if (!target.cooked) {
            target.value *= 2;
            cookFoodMeta(target);
            target.name = "焼いた" + target.name;
            ml.push(`${target.name}になった！`);
          } else {
            burnFoodItem(target, ml);
          }
        } else {
          ml.push(`雷撃が${target.name}に落ちた！`);
        }
        break;
      }
      if (kind === "trap") {
        if (target.permanent) { ml.push(`${target.name}は破壊できない！`); break; }
        removeTrap(dg, target, ml, { message: `雷撃で${target.name}が破壊された！`, p });
        break;
      }
      break;
    }
    case "slow": {
      const _sBless = blMult > 1, _sCurse = blMult < 1;
      if (_sCurse) {
        /* 呪い：2倍速にする */
        if (kind === "monster") {
          target.speed = Math.min(4, target.speed * 2);
          ml.push(`${target.name}は2倍速になった！【呪】`);
          break;
        }
        if (kind === "player") {
          const _ht = statusTurns("haste", { kind: "player" });
          grantPlayerHaste(p, _ht);
          ml.push(`体が軽くなった！(${hasteDurationLabel(p, _ht)})【呪】`);
          break;
        }
      } else {
        if (kind === "monster") {
          if (isStatusImmune(target, ml, target.name)) break;
          if (target.isBoss && target._preSlowSpeed === undefined) target._preSlowSpeed = target.speed;
          target.speed = Math.max(0.25, target.speed * 0.5);
          const _slowT = target.isBoss ? statusTurns("bossSlow", { kind: "monster", blessed: _sBless, target }) : 0;
          if (target.isBoss) target.bossSlowTurns = (target.bossSlowTurns || 0) + _slowT;
          ml.push(`${target.name}は鈍足になった！${target.isBoss ? `(${_slowT}ターン)` : "(永続)"}`);
          if (_sBless) {
            /* 祝福：金縛りも追加（鈍足杖の祝福なので金縛り自体は通常100T） */
            applyMonsterParalyze(target, { ml });
          }
          _angerShopkeeper(target);
          break;
        }
        if (kind === "player") {
          if (isStatusImmune(p, ml)) break;
          if (hasAbility(p.armor, "slow_proof")) {
            ml.push("鈍足効果を受けたが防具が防いだ！(耐鈍足)");
          } else {
            const _st = statusTurns("slow", { kind: "player", blessed: _sBless });
            p.slowTurns = (p.slowTurns || 0) + _st;
            ml.push(`体が重くなった...(鈍足${_st}ターン)`);
          }
          if (_sBless) {
            if (hasAbility(p.armor, "paralyze_proof")) {
              ml.push("金縛り効果を受けたが防具が防いだ！(耐金縛り)");
            } else {
              const _pt = statusTurns("paralyze", { kind: "player" });
              applyPlayerParalyze(p, _pt, { mode: "max" });
              ml.push(`さらに金縛りになった！(${_pt}ターン)`);
            }
          }
          break;
        }
      }
      ml.push("魔法弾は効果なく消えた。");
      break;
    }
    case "transform": {
      if (kind === "monster") {
        if (target.isBoss) { ml.push(`${target.name}には変化の杖が効かなかった！`); break; }
        const levelOffset = blMult > 1 ? -1 : blMult < 1 ? 1 : 0;
        const _tfPool = resolveRuntimeSpawnPoolFloor(dg, p.depth);
        const nt = pickTransformMonsterDef(p.depth, dg.dungeonType ?? null, target.monLevel || 1, levelOffset, { poolFloor: _tfPool });
        const prevName = target.name;
        if (!applyMonsterTransformation(target, nt, dg, p)) {
          ml.push("体を広げる場所がなく、変化できなかった。");
          break;
        }
        ml.push(`${prevName}は${nt.name}に変化した！`);
        break;
      }
      if (kind === "player") {
        const h = rng(-10, 10);
        adjustPlayerBaseMaxHp(p, h);
        setPlayerHpForCapacityChange(p, Math.min(p.hp, p.maxHp));
        if (h < 0) p.deathCause = "変化の杖で";
        ml.push(h >= 0 ? `体に変化が...最大HP+${h}` : `体に異変が...最大HP${h}`);
        break;
      }
      if (kind === "item") {
        if (target.type === "goal") { ml.push(`${_dname_item(target)}は変化しなかった！`); break; }
        const _chgContext = blMult > 1 ? "change_blessed" : blMult < 1 ? "change_cursed" : "change";
        const nt = makeChangeBoxItem(_chgContext, {
          dungeonType: dg?.dungeonType ?? p?.dungeonType ?? null,
          floor: Number.isFinite(p?.depth) ? p.depth : 99,
        });
        const ox = target.x, oy = target.y;
        removeFloorItem(dg, target);
        chargeShopItem(target, dg, ml, p);
        const ni = { ...nt, id: uid(), x: ox, y: oy };
        /* 変化した先は本物。再抽選しない */
        markHitokuibakoSafe(ni);
        dg.items.push(ni);
        ml.push(`${_dname_item(target)}は${resolveItemName(ni, nameFn)}に変化した！`);
        break;
      }
      if (kind === "trap") {
        const nt = blMult > 1
          ? pickTrap(TRAPS, Math.random, 0.36, (trap) => trap.rarity === "D" || trap.rarity === "E")
          : pickTrap(TRAPS, Math.random, blMult < 1 ? 0.36 : 0);
        ml.push(`${target.name}は${nt.name}に変化した！`);
        const _newTrap = createTrapInstance(nt, { id: target.id, x: target.x, y: target.y, revealed: true });
        delete target.ammoStock;
        Object.assign(target, _newTrap);
        break;
      }
      break;
    }
    case "soften": {
      const _sfBlessed = blMult > 1;
      if (kind === "monster") {
        const _prevDef = target.def || 0;
        const _divisor = _sfBlessed ? 4 : 2;
        if (target.isBoss) {
          if (target._debuffOrigDef === undefined) target._debuffOrigDef = _prevDef;
          target.debuffDefHalfTurns = monsterStatusTurns(50, target);
        } else if ((target.debuffDefHalfTurns || 0) > 0 && target._debuffOrigDef !== undefined) {
          // 通常敵への杖効果は永続。別の一時防御半減が切れた後にも杖の低下を残す。
          target._debuffOrigDef = Math.floor(target._debuffOrigDef / _divisor);
        }
        target.def = Math.floor(_prevDef / _divisor);
        const _ratio = _sfBlessed ? "4分の1" : "半分";
        const _duration = target.isBoss ? `（${target.debuffDefHalfTurns}ターン）` : "";
        ml.push(`軟化の魔法弾が${target.name}に命中！防御力が${_ratio}になった！(${_prevDef}→${target.def})${_duration}`);
        _angerShopkeeper(target);
        break;
      }
      if (kind === "item") {
        if (isItemProtected(target)) {
          ml.push(`${_dname_item(target)}は加護の力で崩れずに守られた！`);
          break;
        }
        if (target.type === "wand") {
          destroyFloorWand(dg, target, p, ml, luFn, `軟化の魔法弾で${_dname_item(target)}が崩れ落ちた！`,
            { killerMon, sourceIsPlayer, breaker, fireTrapFn, nameFn, bigboxNameFn });
          break;
        }
        removeFloorItem(dg, target);
        chargeShopItem(target, dg, ml, p);
        if (target.type === "pot" && target.potEffect === "imprison") {
          ml.push(`軟化の魔法弾で${_dname_item(target)}が崩れ落ちた！`);
          releaseConfinedMonstersFromPot(target, dg, target.x, target.y, p, ml);
        } else if (target.type === "pot" && target.contents && target.contents.length > 0) {
          const _sfFts = new Set();
          for (const _ci of [...target.contents]) {
            if (!revealHitokuibakoOnItemChange(dg, _ci, p, ml, { x: target.x, y: target.y, container: target, nameFn })) {
              placeItemAt(dg, target.x, target.y, _ci, ml, _sfFts, 0, p);
            }
          }
          ml.push(`軟化の魔法弾で${_dname_item(target)}が崩れ落ちた！中身が飛び出した！`);
        } else {
          ml.push(`軟化の魔法弾で${_dname_item(target)}が崩れ落ちた！`);
        }
        break;
      }
      if (kind === "trap") {
        removeTrap(dg, target, ml, { message: `軟化の魔法弾で${target.name}が崩れ落ちた！`, p });
        break;
      }
      if (kind === "player") {
        const _ds = statusTurns("defSoftened", { kind: "player", blessed: _sfBlessed });
        p.defSoftenedTurns = (p.defSoftenedTurns || 0) + _ds;
        ml.push(`軟化の魔法弾が自分に命中！防御力が半減した！(${_ds}ターン)`);
        break;
      }
      break;
    }
    case "swap": {
      if (kind === "monster" && blMult >= 1 && monsterBodySize(target) > 1 &&
          !canPlaceMonsterBody(dg, target, p.x, p.y, { x: target.x, y: target.y })) {
        ml.push("体が重なるため位置を入れ替えられなかった。");
        break;
      }
      const _swBless = blMult > 1, _swCurse = blMult < 1;
      if (_swCurse) {
        if (hasGravityPentacle(dg, p.x, p.y)) {
          ml.push("重力の魔方陣の力で飛びつきが無効になった！【呪】");
          break;
        }
        /* 呪い：飛びつきの杖と同じ効果（fireWandBolt内のleap処理で対応不可なのでここで実装） */
        /* 対象の1マス手前に移動 */
        if (kind === "monster") {
          const _bounds = monsterBounds(target);
          const _leapX = dx > 0 ? _bounds.x - 1 : dx < 0 ? _bounds.x + _bounds.width : p.x;
          const _leapY = dy > 0 ? _bounds.y - 1 : dy < 0 ? _bounds.y + _bounds.height : p.y;
          if (_leapX >= 0 && _leapX < MW && _leapY >= 0 && _leapY < MH &&
              dg.map[_leapY][_leapX] !== T.WALL && dg.map[_leapY][_leapX] !== T.BWALL &&
              !dg.monsters.some(m2 => m2 !== target && monsterOccupiesCell(m2, _leapX, _leapY)) &&
              !(_leapX === p.x && _leapY === p.y)) {
            _knockbackPlayer(_leapX, _leapY, -dx, -dy);
            if ((p.immobileTurns||0) > 0) { p.immobileTurns = 0; ml.push("移動封じが解けた！"); }
            ml.push(`${target.name}の前に飛びついた！【呪】`);
          } else {
            ml.push("飛びつけなかった。【呪】");
          }
        } else if (kind === "item" || FLOOR_MOVE_KINDS.has(kind)) {
          const _leapX = target.x - dx, _leapY = target.y - dy;
          if (_leapX >= 0 && _leapX < MW && _leapY >= 0 && _leapY < MH && dg.map[_leapY][_leapX] !== T.WALL && dg.map[_leapY][_leapX] !== T.BWALL) {
            _knockbackPlayer(_leapX, _leapY, -dx, -dy);
            if ((p.immobileTurns||0) > 0) { p.immobileTurns = 0; ml.push("移動封じが解けた！"); }
            ml.push(`${floorMoveLabel(kind, target)}の前に飛びついた！【呪】`);
          }
        }
        break;
      }
      if (kind === "monster") {
        const [ox, oy] = [p.x, p.y];
        _swapPlayerTo(target.x, target.y);
        target.x = ox;  target.y = oy;
        if ((p.immobileTurns||0) > 0) { p.immobileTurns = 0; ml.push("移動封じが解けた！"); }
        ml.push(`${target.name}と位置が入れ替わった！`);
        _angerShopkeeper(target);
        if (drownMonsterIfNeeded(target, dg, p, ml, luFn, killerMon)) break;
        const landingTile = dg.map[target.y]?.[target.x];
        const canRemainInWall = landingTile === T.WALL && monEffectiveWallWalker(target);
        if ((landingTile === T.WALL || landingTile === T.BWALL) && !canRemainInWall) {
          if (target.isBoss) {
            target._wallEntryDamageTurn = worldTickDamageTurnForCurrentAction(p);
            if (blockLargeMonsterDamage(target, p, ml)) break;
            const damage = _outgoingDamage(bossInstantDeathDamage(target));
            target.hp -= damage;
            ml.push(`${target.name}は壁の中に埋められたが${damage}ダメージを受けた！`);
            if (target.hp <= 0) _defeat(target);
        else _onMonsterDamaged(target);
          } else {
            ml.push(`${target.name}は壁の中に埋まり消滅した！`);
            _defeat(target);
          }
          break;
        }
        /* 聖域の上に強制移動した敵は通常即死、ボスは割合ダメージ */
        if (!inMagicSealRoom(target.x, target.y, dg) &&
            dg.pentacles?.some(pc => pc.kind === "sanctuary" && pc.x === target.x && pc.y === target.y)) {
          if (target.isBoss) {
            target._sanctuaryEntryDamageTurn = worldTickDamageTurnForCurrentAction(p);
            if (blockLargeMonsterDamage(target, p, ml)) break;
            const _bd = _outgoingDamage(bossInstantDeathDamage(target));
            target.hp -= _bd;
            ml.push(`${target.name}は聖域の力に耐えたが${_bd}ダメージを受けた！`);
            if (target.hp <= 0) _defeat(target);
        else _onMonsterDamaged(target);
            break;
          }
          if (killerMon) {
            ml.push(`${target.name}は聖域に踏み込み消滅した！`);
            _defeat(target);
            break;
          }
          { const _se2 = Math.floor(target.exp * ((p.soyExpTurns||0)>0?1.3:1));
          ml.push(`${target.name}は聖域に踏み込み消滅した！(+${_se2}exp${(p.soyExpTurns||0)>0?" 醤油効果!":""})`);
          p.exp += _se2; }
          trackMonster(target);
          monsterDrop(target, dg, ml, p);
          removeMonster(dg, target);
          luFn(p, ml);
        } else if (_swBless) {
          /* 祝福：入れ替わった先で金縛り */
          applyMonsterParalyze(target, { ml });
        }
        break;
      }
      if (kind === "player") { ml.push("何も起こらなかった。"); break; }
      if (kind === "item") {
        const [ox, oy] = [p.x, p.y];
        ml.push(`${target.name}と位置が入れ替わった！`);
        _swapPlayerTo(target.x, target.y);
        target.x = ox;  target.y = oy;
        if ((p.immobileTurns||0) > 0) { p.immobileTurns = 0; ml.push("移動封じが解けた！"); }
        claimShopItemIfOutside(target, dg, target.x, target.y, ml, p);
        break;
      }
      if (FLOOR_MOVE_KINDS.has(kind)) {
        const _flName = floorMoveLabel(kind, target);
        if (kind === "trap" && target.permanent) { ml.push(`${_flName}は動かせない！`); break; }
        const [ox, oy] = [p.x, p.y];
        const _stairLandingTile = dg.map[oy]?.[ox];
        const _destroysStair = kind === "stair" &&
          (_stairLandingTile === T.WALL || _stairLandingTile === T.BWALL || _stairLandingTile === T.WATER);
        /* プレイヤーがいたマスに床物体を置けるか（プレイヤーは離れるので除外） */
        if (!_destroysStair && isFloorOccupancyBlocked(dg, ox, oy, { ignore: kind === "stair" ? null : target, allowPlayer: true, allowMonster: true })) {
          ml.push(`${_flName}を動かせなかった。`);
          break;
        }
        /* 階段はマップタイル移動 */
        if (kind === "stair") {
          const fromX = target.x, fromY = target.y;
          if (_destroysStair) {
            if (!destroyStair(dg, target)) {
              ml.push(`${_flName}を動かせなかった。`);
              break;
            }
            _swapPlayerTo(fromX, fromY);
            ml.push(`${_flName}と位置が入れ替わった！${_stairLandingTile === T.WATER ? `${_flName}は水に沈んで消えた！` : `${_flName}は壁に埋まって壊れた！`}`);
            if ((p.immobileTurns||0) > 0) { p.immobileTurns = 0; ml.push("移動封じが解けた！"); }
            ensureStairsPresent(dg, { isLastFloor: !!dg.isLastFloor || !!dg.isTreasureRoom, p, ml });
            break;
          }
          if (!moveStairTo(dg, target, ox, oy)) {
            ml.push(`${_flName}を動かせなかった。`);
            break;
          }
          _swapPlayerTo(fromX, fromY);
          ml.push(`${_flName}と位置が入れ替わった！`);
          if ((p.immobileTurns||0) > 0) { p.immobileTurns = 0; ml.push("移動封じが解けた！"); }
          ensureStairsPresent(dg, { isLastFloor: !!dg.isLastFloor || !!dg.isTreasureRoom, p, ml });
          break;
        }
        ml.push(`${_flName}と位置が入れ替わった！`);
        _swapPlayerTo(target.x, target.y);
        target.x = ox; target.y = oy;
        if ((p.immobileTurns||0) > 0) { p.immobileTurns = 0; ml.push("移動封じが解けた！"); }
        break;
      }
      break;
    }
    case "dig": {
      const _digBlessMult = blMult > 1 ? 2 : 1; /* 祝福：ダメージ2倍 */
      let dmg = Math.max(1, Math.round(rng(10, 18) * _digBlessMult));
      if (kind === "monster") {
        dmg = _magicDamage(dmg);
        target.hp -= dmg;
        ml.push(`穴掘りの魔法弾が${target.name}に命中！${dmg}ダメージ！`);
        if (target.hp <= 0) _defeat(target);
        else _onMonsterDamaged(target);
      }
      if (kind === "player") {
        dmg = _magicDamage(dmg, p);
        p.deathCause = "穴掘りの魔法弾により";
        p.hp -= dmg;
        ml.push(`穴掘りの魔法弾が自分に命中！${dmg}ダメージ！`);
      }
      if (kind === "item") {
        if (isItemProtected(target)) {
          ml.push(`${_dname_item(target)}は加護の力で崩れずに守られた！`);
          break;
        }
        if (target.type === "wand") {
          destroyFloorWand(dg, target, p, ml, luFn, `${target.name}は破壊された！`,
            { killerMon, sourceIsPlayer, breaker, fireTrapFn, nameFn, bigboxNameFn });
          break;
        }
        removeFloorItem(dg, target);
        chargeShopItem(target, dg, ml, p);
        if (target.type === "pot") {
          if (target.potEffect === "imprison") {
            ml.push(`${resolveItemName(target, nameFn)}が壊れた！`);
            releaseConfinedMonstersFromPot(target, dg, target.x, target.y, p, ml);
          } else if (target.contents && target.contents.length > 0) {
            const ft = new Set();
            for (const ci of [...target.contents]) {
              if (!revealHitokuibakoOnItemChange(dg, ci, p, ml, { x: target.x, y: target.y, container: target, nameFn })) {
                placeItemAt(dg, target.x, target.y, ci, ml, ft, 0, p);
              }
            }
            ml.push(`${resolveItemName(target, nameFn)}が壊れて中身が飛び出した！`);
          } else {
            ml.push(`${target.name}は壊れた！`);
          }
        } else {
          ml.push(`${target.name}は破壊された！`);
        }
      }
      if (kind === "trap") {
        removeTrap(dg, target, ml, { message: `穴掘りの魔法弾で${target.name}が壊れた！`, p });
      }
      break;
    }
    case "leap": {
      if (blMult < 1) {
        // 呪い：対象をランダムワープ
        const _lpOx = kind === "player" ? p.x : target.x;
        const _lpOy = kind === "player" ? p.y : target.y;
        if (FLOOR_MOVE_KINDS.has(kind)) {
          if (kind === "trap" && target.permanent) { ml.push(`${target.name}は動かせない！`); break; }
          const _lpd = pickFreeFloorObjectCell(dg, kind === "stair" ? null : target, p, _lpOx, _lpOy);
          if (!_lpd) { ml.push("テレポートに失敗した。"); break; }
          if (kind === "stair") {
            if (!moveStairTo(dg, target, _lpd.x, _lpd.y)) { ml.push("テレポートに失敗した。"); break; }
          } else {
            target.x = _lpd.x; target.y = _lpd.y;
          }
          ml.push(`${floorMoveLabel(kind, target)}はどこかへ飛んだ！【呪】`);
          break;
        }
        const _lpd = kind === "player"
          ? randomPlayerTeleportDest(dg, _lpOx, _lpOy)
          : randomTeleportDest(dg, _lpOx, _lpOy, (x, y) =>
            kind === "monster" ? canPlaceMonsterBody(dg, target, x, y, p) : !monsterAt(dg, x, y));
        if (!_lpd) { ml.push("テレポートに失敗した。"); break; }
        if (kind === "monster") { target.x = _lpd.x; target.y = _lpd.y; ml.push(`${target.name}はどこかへテレポートした！【呪】`); }
        else if (kind === "item") {
          target.x = _lpd.x; target.y = _lpd.y;
          ml.push(`${_dname_item(target)}はどこかへ飛んだ！【呪】`);
          claimShopItemIfOutside(target, dg, target.x, target.y, ml, p);
        }
        else if (kind === "player") { _teleportPlayer(_lpd.x, _lpd.y); ml.push("ランダムにテレポートした！【呪】"); }
      }
      break;
    }
    case "warp": {
      const _wCursed = blMult < 1, _wBlessed = blMult > 1;
      const _floorTarget = kind === "item" || FLOOR_MOVE_KINDS.has(kind);
      const _pickWarpFloor = () => pickFreeFloorObjectCell(dg, kind === "stair" ? null : target, p, target.x, target.y,
        (x, y) => x !== target.x || y !== target.y);
      if (!_wCursed && hasCursedTeleportPentacle(dg)) {
        ml.push("呪われたテレポートの魔方陣に阻まれてテレポートできない！");
        break;
      }
      if (_wCursed) {
        /* 呪い：1マスだけテレポート（振った方向に1歩移動） */
        if (_floorTarget) {
          if (kind === "trap" && target.permanent) { ml.push(`${target.name}は動かせない！`); break; }
          const _w1x = target.x + dx, _w1y = target.y + dy;
          if (canStepFloorObjectTo(dg, _w1x, _w1y, kind === "stair" ? null : target, p)) {
            if (kind === "stair") {
              if (!moveStairTo(dg, target, _w1x, _w1y)) { ml.push("テレポートに失敗した。"); break; }
            } else {
              target.x = _w1x; target.y = _w1y;
            }
            ml.push(`${floorMoveLabel(kind, target)}が少し移動した。`);
            if (kind === "item") claimShopItemIfOutside(target, dg, target.x, target.y, ml, p);
          } else {
            ml.push("テレポートに失敗した。");
          }
          break;
        }
        const _w1x = (kind === "monster" ? target.x : p.x) + dx;
        const _w1y = (kind === "monster" ? target.y : p.y) + dy;
        if (_w1x >= 0 && _w1x < MW && _w1y >= 0 && _w1y < MH &&
            dg.map[_w1y][_w1x] !== T.WALL && dg.map[_w1y][_w1x] !== T.BWALL &&
            (kind === "monster" ? canPlaceMonsterBody(dg, target, _w1x, _w1y, p) : !monsterAt(dg, _w1x, _w1y)) &&
            !(kind === "monster" && p.x === _w1x && p.y === _w1y)) {
          if (kind === "monster") {
            target.x = _w1x; target.y = _w1y;
            ml.push(`${target.name}が少しだけテレポートした。`);
            _angerShopkeeper(target);
            drownMonsterIfNeeded(target, dg, p, ml, luFn, killerMon);
          }
          else if (kind === "player") { _teleportPlayer(_w1x, _w1y); ml.push("少しだけテレポートした。"); }
        } else {
          ml.push("テレポートに失敗した。");
        }
        break;
      }
      if (_wBlessed) {
        /* 祝福：下り階段の位置にテレポート＋金縛り */
        let stairsX = -1, stairsY = -1;
        for (let fy = 0; fy < MH; fy++)
          for (let fx = 0; fx < MW; fx++)
            if (dg.map[fy][fx] === T.SD) { stairsX = fx; stairsY = fy; }
        if (stairsX >= 0) {
          if (kind === "monster") {
            if (!canPlaceMonsterBody(dg, target, stairsX, stairsY, p)) { ml.push("階段の周囲が塞がっていてテレポートできない！"); break; }
            target.x = stairsX; target.y = stairsY;
            const _pt = applyMonsterParalyze(target, { ml: null });
            ml.push(`${target.name}は階段の上にテレポートし、金縛りになった！${target.isBoss ? `(${_pt}ターン)` : "(永続・被弾で解除)"}`);
            _angerShopkeeper(target);
          } else if (kind === "player") {
            const _stOccupied = !isPlayerTeleportCellUnoccupied(dg, stairsX, stairsY);
            if (_stOccupied) {
              // 階段が塞がっている場合は隣の空きマスへ
              const _stAdj = [];
              for (const [_ax, _ay] of [[-1,-1],[0,-1],[1,-1],[-1,0],[1,0],[-1,1],[0,1],[1,1]]) {
                const _nx = stairsX + _ax, _ny = stairsY + _ay;
                if (_nx >= 0 && _nx < MW && _ny >= 0 && _ny < MH &&
                    dg.map[_ny][_nx] !== T.WALL && dg.map[_ny][_nx] !== T.BWALL &&
                    isPlayerTeleportCellUnoccupied(dg, _nx, _ny) &&
                    !dg.bigboxes?.some(b => b.x === _nx && b.y === _ny))
                  _stAdj.push({ x: _nx, y: _ny });
              }
              if (_stAdj.length > 0) {
                const _sd = pick(_stAdj);
                _teleportPlayer(_sd.x, _sd.y);
              } else {
                // 隣も全部塞がっていればマップ全体から空きフロアを探す
                const _stAll = [];
                for (let fy = 0; fy < MH; fy++)
                  for (let fx = 0; fx < MW; fx++)
                    if (dg.map[fy][fx] === T.FLOOR &&
                        (fx !== p.x || fy !== p.y) && isPlayerTeleportCellUnoccupied(dg, fx, fy) &&
                        !dg.bigboxes?.some(b => b.x === fx && b.y === fy))
                      _stAll.push({ x: fx, y: fy });
                if (_stAll.length > 0) {
                  const _sd2 = pick(_stAll);
                  _teleportPlayer(_sd2.x, _sd2.y);
                } else {
                  ml.push("テレポート先がなかった！");
                  break;
                }
              }
            } else {
              _teleportPlayer(stairsX, stairsY);
            }
            if (hasAbility(p.armor, "paralyze_proof")) {
              ml.push("階段の上にテレポートした！金縛り効果を受けたが防具が防いだ！(耐金縛り)");
            } else {
              applyPlayerParalyze(p, statusTurns("paralyze", { kind: "player" }));
              ml.push(`階段の上にテレポートした！しかし金縛りになった！(${p.paralyzeTurns}ターン)`);
            }
          } else if (_floorTarget) {
            if (kind === "trap" && target.permanent) { ml.push(`${target.name}は動かせない！`); break; }
            // 下り階段の隣の空きマスへ（床物体は重なり禁止）
            const _wbAdj = [];
            for (const [_ax, _ay] of [[-1,-1],[0,-1],[1,-1],[-1,0],[1,0],[-1,1],[0,1],[1,1]]) {
              const _nx = stairsX + _ax, _ny = stairsY + _ay;
              if ((_nx !== target.x || _ny !== target.y) && canStepFloorObjectTo(dg, _nx, _ny, target, p))
                _wbAdj.push({ x: _nx, y: _ny });
            }
            const _wd = _wbAdj.length > 0 ? pick(_wbAdj) : _pickWarpFloor();
            if (!_wd) { ml.push("テレポートに失敗した。"); break; }
            if (kind === "stair") {
              if (!moveStairTo(dg, target, _wd.x, _wd.y)) { ml.push("テレポートに失敗した。"); break; }
            } else {
              target.x = _wd.x; target.y = _wd.y;
            }
            ml.push(`${floorMoveLabel(kind, target)}は${_wbAdj.length > 0 ? "階段の隣に" : "どこかへ"}飛んだ！`);
            if (kind === "item") claimShopItemIfOutside(target, dg, target.x, target.y, ml, p);
          }
        } else {
          ml.push("テレポートに失敗した。");
        }
        break;
      }
      /* 通常テレポート */
      if (_floorTarget) {
        if (kind === "trap" && target.permanent) { ml.push(`${target.name}は動かせない！`); break; }
        const dest = _pickWarpFloor();
        if (!dest) { ml.push("テレポートに失敗した。"); break; }
        if (kind === "stair") {
          if (!moveStairTo(dg, target, dest.x, dest.y)) { ml.push("テレポートに失敗した。"); break; }
        } else {
          target.x = dest.x; target.y = dest.y;
        }
        ml.push(`${floorMoveLabel(kind, target)}はどこかへ飛んだ！`);
        if (kind === "item") claimShopItemIfOutside(target, dg, target.x, target.y, ml, p);
        break;
      }
      const dest = kind === "player"
        ? randomPlayerTeleportDest(dg, p.x, p.y)
        : randomTeleportDest(dg, target.x, target.y, (x, y) =>
          kind === "monster" ? canPlaceMonsterBody(dg, target, x, y, p) : !monsterAt(dg, x, y));
      if (!dest) { ml.push("テレポートに失敗した。"); break; }
      if (kind === "monster") { target.x = dest.x; target.y = dest.y; ml.push(`${target.name}はどこかへテレポートした！`); _angerShopkeeper(target); }
      if (kind === "player")  { _teleportPlayer(dest.x, dest.y); ml.push("テレポートした！"); }
      break;
    }
    case "paralyze": {
      const _pzBlessed = blMult > 1, _pzCursed = blMult < 1;
      if (_pzCursed) {
        // 呪い→対象が状態異常防止状態
        if (kind === "monster") {
          const _si = statusTurns("statusImmune", { kind: "monster", target });
          target.statusImmune = (target.statusImmune || 0) + _si;
          ml.push(`${target.name}は状態異常を防ぐ力を得た！(${_si}ターン)【呪】`);
          break;
        }
        if (kind === "player") {
          const _si = statusTurns("statusImmune", { kind: "player" });
          p.statusImmune = (p.statusImmune || 0) + _si;
          ml.push(`状態異常を防ぐ力が宿った！(${_si}ターン)【呪→状態防止】`);
          break;
        }
        ml.push("魔法弾は効果なく消えた。"); break;
      }
      if (kind === "monster") {
        if (isStatusImmune(target, ml, target.name)) break;
        applyMonsterParalyze(target, { blessed: _pzBlessed, ml });
        _angerShopkeeper(target);
        break;
      }
      if (kind === "player") {
        if (isStatusImmune(p, ml)) break;
        if (hasAbility(p.armor, "paralyze_proof")) {
          ml.push("金縛り効果を受けたが防具が防いだ！(耐金縛り)");
        } else {
          applyPlayerParalyze(p, statusTurns("paralyze", { kind: "player", blessed: _pzBlessed }), { blessed: _pzBlessed });
          ml.push(`金縛りになった！(${p.paralyzeTurns}ターン)${_pzBlessed ? "(強金縛り)" : ""}`);
        }
        break;
      }
      ml.push("魔法弾は効果なく消えた。");
      break;
    }
    case "panacea": {
      /* 万能薬と同効果（薬側の処理をそのまま使う。祝福・呪いは杖の状態を引き継ぐ） */
      if (kind === "monster" || kind === "player") {
        applyPotionEffect("panacea", 0, kind, target, dg, p, ml, luFn, blMult > 1, blMult < 1, null, false, false, 1, true);
      } else {
        ml.push("魔法弾は効果なく消えた。");
      }
      break;
    }
    case "sleep": {
      const _slBlessed = blMult > 1, _slCursed = blMult < 1;
      if (_slCursed) {
        if (kind === "monster") {
          target.sleepTurns = 0;
          ml.push(`${target.name}が目を覚ました！(覚醒)`);
          break;
        }
        if (kind === "player") {
          dg.monsterSenseActive = true;
          ml.push("眠り効果が反転！フロアの敵が全て見え続ける！【呪→透視】");
          break;
        }
        ml.push("魔法弾は効果なく消えた。");
        break;
      }
      if (kind === "monster") {
        if (isStatusImmune(target, ml, target.name)) break;
        const st = statusTurns("sleep", { kind: "monster", blessed: _slBlessed, target });
        target.sleepTurns = (target.sleepTurns || 0) + st;
        ml.push(`${target.name}は眠りに落ちた！(${st}ターン)${_slBlessed ? "【祝=強眠】" : ""}`);
        _angerShopkeeper(target);
        break;
      }
      if (kind === "player") {
        if ((p.statusImmune || 0) > 0) { ml.push("状態防止中のため眠れなかった！"); break; }
        if (hasAbility(p.armor, "sleep_proof")) {
          ml.push("しかし眠れなかった！(耐眠)");
        } else {
          const st = statusTurns("sleep", { kind: "player", blessed: _slBlessed });
          p.sleepTurns = (p.sleepTurns || 0) + st;
          ml.push(`眠りに落ちた...(${st}ターン)${_slBlessed ? "【祝=強眠】" : ""}`);
        }
        break;
      }
      ml.push("魔法弾は効果なく消えた。");
      break;
    }
    case "seal": {
      const _seBlessed = blMult > 1, _seCursed = blMult < 1;
      if (_seCursed) {
        // 呪い：敵→特技使用率100%、プレイヤー→魔法封印解除
        if (kind === "monster") {
          target.alwaysUseSpecial = true;
          ml.push(`${target.name}の特技使用率が100%になった！【呪】`);
          break;
        }
        if (kind === "player") {
          if ((p.sealedTurns || 0) > 0 || (p.attackSealTurns || 0) > 0) {
            p.sealedTurns = 0;
            p.attackSealTurns = 0;
            ml.push("封印が解けた！【呪→解封】");
          } else {
            ml.push("封印はかかっていなかった。【呪→解封】");
          }
          break;
        }
      } else {
        if (kind === "monster") {
          if (isStatusImmune(target, ml, target.name)) break;
          applyMonsterSeal(target, dg, p, ml, luFn, { blessed: _seBlessed });
          if (_seBlessed && target.hp > 0 && dg.monsters?.includes(target)) {
            const _at = applyAttackSeal(target, { kind: "monster", target });
            ml.push(`さらに${target.name}は攻撃封印になった！(${_at}ターン)(祝福)`);
          }
          _angerShopkeeper(target);
          break;
        }
        if (kind === "player") {
          const _st = applyPlayerSeal(p, ml, {
            blessed: _seBlessed,
            proofMsg: "しかし防具が封印を防いだ！(耐封印)",
          });
          if (_st) {
            ml.push(`魔法が封印された！(${_st}ターン)`);
            if (_seBlessed) {
              const _at = applyAttackSeal(p, { kind: "player" });
              ml.push(`さらに攻撃が封印された！(${_at}ターン)(祝福)`);
            }
          }
          break;
        }
      }
      ml.push("魔法弾は効果なく消えた。");
      break;
    }
    case "bless_wand": {
      const _bwBlessed = blMult > 1;
      const _bwCursed  = blMult < 1;
      if (kind === "item") {
        if (target.type === "gold_nugget") { ml.push(`${_dname_item(target)}には効果がなかった。`); break; }
        if (target.type === "arrow") {
          ml.push(_bwCursed ? "矢には呪いが効かない。" : `${_dname_item(target)}には祝福が効かない。`);
          break;
        }
        if (_bwCursed) {
          // 呪われた祝福の杖→落ちてるアイテムを呪う
          if (isItemProtected(target)) {
            ml.push(`${_dname_item(target)}は加護の力で呪いから守られた！`);
            break;
          }
          if (target.type === "pot") {
            if (!reducePotCapacity(target, 1, dg, p, ml, nameFn).broken) {
              ml.push(`${_dname_item(target)}が呪いで容量が減った！(容量-1 → ${target.capacity})【呪】`);
            }
          } else {
            setPlayerItemProperties(p, target, { cursed: true, blessed: false, bcKnown: true });
            ml.push(`${_dname_item(target)}が呪われた！【呪】`);
          }
          break;
        }
        if (target.type === "pot") {
          const _potGain = _bwBlessed ? 2 : 1;
          target.capacity = (target.capacity ?? 1) + _potGain;
          ml.push(`${_dname_item(target)}が祝福の光を受け容量が増えた！(容量+${_potGain} → ${target.capacity})${_bwBlessed ? "【祝】" : ""}`);
        } else {
          setPlayerItemProperties(p, target, { blessed: true, cursed: false, bcKnown: true });
          ml.push(`${_dname_item(target)}が祝福された！【祝】`);
        }
        break;
      }
      if (kind === "monster") {
        if (_bwCursed) {
          // 呪われた祝福の杖→敵を鈍足にする
          if (target.isBoss && target._preSlowSpeed === undefined) target._preSlowSpeed = target.speed;
          target.speed = Math.max(0.25, (target.speed || 1) * 0.5);
          const _slowT = target.isBoss ? statusTurns("bossSlow", { kind: "monster", target }) : 0;
          if (target.isBoss) target.bossSlowTurns = (target.bossSlowTurns || 0) + _slowT;
          ml.push(`${target.name}が呪いで鈍足になった！${target.isBoss ? `(${_slowT}ターン)` : "(永続)"}【呪】`);
        } else {
          const _bh = _magicDamage(Math.round(rng(10, 20) * blMult));
          if (target.kind === "undead") {
            target.hp -= _bh; ml.push(`${target.name}はアンデッドのため${_bh}ダメージを受けた！`);
            if (target.hp <= 0) _defeat(target);
        else _onMonsterDamaged(target);
          } else {
            target.hp = Math.min(target.maxHp, target.hp + _bh);
            ml.push(`${target.name}は祝福の光を浴び、HPが${_bh}回復した！${_bwBlessed ? "（祝福）" : ""}`);
            calmShopkeeperIfFullyHealed(target, dg, p, ml);
          }
        }
        break;
      }
      if (kind === "player") {
        const _inv = (p.inventory || []).filter(i => i.type !== "gold" && i.type !== "gold_nugget" && i.type !== "arrow");
        if (_bwCursed) {
          // 呪われた祝福の杖→所持品を1つ呪う
          if (_inv.length === 0) { ml.push("所持品がないので効果がなかった。"); break; }
          const _t = pick(_inv);
          if (isItemProtected(_t)) {
            ml.push(`${resolveItemName(_t, nameFn)}は加護の力で呪いから守られた！`);
          } else if (_t._hitokuibako && _t.type !== "pot" && !(_t.cursed && !_t.blessed)
            && revealHitokuibakoOnItemChange(dg, _t, p, ml, { nameFn })) {
            /* 呪いの代わりに出現 */
          } else if (!changeInventoryPotCapacity(_t, -1, p, dg, ml, nameFn)) {
            const _tName = resolveItemName(_t, nameFn);
            setPlayerItemProperties(p, _t, { cursed: true, blessed: false, bcKnown: true });
            ml.push(`${_tName}が呪われた！【呪】`);
          }
        } else {
          // 通常→1つ祝福、祝福→2つ祝福
          if (_inv.length === 0) { ml.push("所持品がないので効果がなかった。"); break; }
          const _count = _bwBlessed ? 2 : 1;
          const _pool = shuffle([..._inv]).slice(0, _count);
          for (const _t of _pool) {
            if (_t._hitokuibako && _t.type !== "pot" && !(_t.blessed && !_t.cursed)
              && revealHitokuibakoOnItemChange(dg, _t, p, ml, { nameFn })) continue;
            if (!changeInventoryPotCapacity(_t, 1, p, dg, ml, nameFn)) {
              const _tName = resolveItemName(_t, nameFn);
              setPlayerItemProperties(p, _t, { blessed: true, cursed: false, bcKnown: true });
              ml.push(`${_tName}が祝福された！【祝】`);
            }
          }
          if (_bwBlessed) ml.push("（祝福の杖の力で2つ祝福された！）");
        }
        break;
      }
      ml.push("魔法弾は効果なく消えた。");
      break;
    }
    case "curse_wand": {
      const _cwBlessed = blMult > 1;
      const _cwCursed  = blMult < 1;
      if (kind === "item") {
        if (target.type === "gold_nugget") { ml.push(`${_dname_item(target)}には効果がなかった。`); break; }
        if (target.type === "arrow") {
          ml.push(_cwCursed ? `${_dname_item(target)}には祝福が効かない。` : "矢には呪いが効かない。");
          break;
        }
        if (_cwCursed) {
          // 呪われた呪いの杖→落ちてるアイテムを祝福する（反転）
          if (target.type === "pot") {
            target.capacity = (target.capacity ?? 1) + 1;
            ml.push(`${_dname_item(target)}が呪いの反動で容量が増えた！(容量+1 → ${target.capacity})【呪→祝】`);
          } else {
            setPlayerItemProperties(p, target, { blessed: true, cursed: false, bcKnown: true });
            ml.push(`${_dname_item(target)}が祝福された！【呪→祝】`);
          }
          break;
        }
        if (!_cwCursed && isItemProtected(target)) {
          ml.push(`${_dname_item(target)}は加護の力で呪いから守られた！`);
          break;
        }
        if (target.type === "pot") {
          const _potLoss = _cwBlessed ? 2 : 1;
          if (!reducePotCapacity(target, _potLoss, dg, p, ml, nameFn).broken) {
            ml.push(`${_dname_item(target)}が呪いで容量が減った！(容量-${_potLoss} → ${target.capacity})${_cwBlessed ? "【祝】" : ""}`);
          }
        } else {
          setPlayerItemProperties(p, target, { cursed: true, blessed: false, bcKnown: true });
          ml.push(`${_dname_item(target)}が呪われた！【呪】`);
        }
        break;
      }
      if (kind === "monster") {
        if (_cwCursed) {
          // 呪われた呪いの杖→敵を回復する（反転）（アンデッドはさらに反転してダメージ）
          const _ch = _magicDamage(rng(10, 20));
          if (target.kind === "undead") {
            target.hp -= _ch; ml.push(`${target.name}はアンデッドのため${_ch}ダメージを受けた！`);
            if (target.hp <= 0) _defeat(target);
        else _onMonsterDamaged(target);
          } else {
            target.hp = Math.min(target.maxHp, target.hp + _ch);
            ml.push(`${target.name}は呪いの魔法で回復した！${_ch}HP【呪→回復】`);
            calmShopkeeperIfFullyHealed(target, dg, p, ml);
          }
        } else {
          if (target.isBoss && target._preSlowSpeed === undefined) target._preSlowSpeed = target.speed;
          target.speed = Math.max(0.25, (target.speed || 1) * 0.5);
          const _slowT = target.isBoss ? statusTurns("bossSlow", { kind: "monster", target }) : 0;
          if (target.isBoss) target.bossSlowTurns = (target.bossSlowTurns || 0) + _slowT;
          ml.push(`${target.name}が呪いで鈍足になった！${target.isBoss ? `(${_slowT}ターン)` : "(永続)"}`);
        }
        break;
      }
      if (kind === "player") {
        const _inv = (p.inventory || []).filter(i => i.type !== "gold" && i.type !== "gold_nugget" && i.type !== "arrow");
        if (_cwCursed) {
          // 呪われた呪いの杖→所持品を1つ祝福（反転）
          if (_inv.length === 0) { ml.push("所持品がないので効果がなかった。"); break; }
          const _t = pick(_inv);
          if (_t._hitokuibako && _t.type !== "pot" && !(_t.blessed && !_t.cursed)
            && revealHitokuibakoOnItemChange(dg, _t, p, ml, { nameFn })) {
            /* 祝福の代わりに出現 */
          } else if (!changeInventoryPotCapacity(_t, 1, p, dg, ml, nameFn)) {
            const _tName = resolveItemName(_t, nameFn);
            setPlayerItemProperties(p, _t, { blessed: true, cursed: false, bcKnown: true });
            ml.push(`${_tName}が祝福された！【呪→祝】`);
          }
        } else {
          // 通常→1つ呪う、祝福→2つ呪う
          if (_inv.length === 0) { ml.push("所持品がないので効果がなかった。"); break; }
          const _count = _cwBlessed ? 2 : 1;
          const _pool = shuffle([..._inv]).slice(0, _count);
          for (const _t of _pool) {
            if (isItemProtected(_t)) {
              ml.push(`${resolveItemName(_t, nameFn)}は加護の力で呪いから守られた！`);
              continue;
            }
            if (_t._hitokuibako && _t.type !== "pot" && !(_t.cursed && !_t.blessed)
              && revealHitokuibakoOnItemChange(dg, _t, p, ml, { nameFn })) continue;
            if (!changeInventoryPotCapacity(_t, -1, p, dg, ml, nameFn)) {
              const _tName = resolveItemName(_t, nameFn);
              setPlayerItemProperties(p, _t, { cursed: true, blessed: false, bcKnown: true });
              ml.push(`${_tName}が呪われた！【呪】`);
            }
          }
          if (_cwBlessed) ml.push("（祝福された呪いの杖の力で2つ呪われた！）");
        }
        break;
      }
      ml.push("魔法弾は効果なく消えた。");
      break;
    }
    case "confuse": {
      const _cfBlessed = blMult > 1, _cfCursed = blMult < 1;
      if (_cfCursed) {
        /* 呪い：必中状態付与（混乱の薬の呪い効果と同じ） */
        if (kind === "monster") { target.confusedTurns = 0; ml.push(`${target.name}の混乱が解けた！`); break; }
        if (kind === "player") {
          p.confusedTurns = 0;
          const _sh = statusTurns("sureHit", { kind: "player" });
          p.sureHitTurns = (p.sureHitTurns || 0) + _sh;
          ml.push(`頭が冴えた！混乱が消え、必中状態になった！(${_sh}ターン)【呪→必中】`);
          break;
        }
        ml.push("魔法弾は効果なく消えた。"); break;
      }
      if (kind === "monster") {
        if (isStatusImmune(target, ml, target.name)) break;
        const _cfTurns = statusTurns("confuse", { kind: "monster", blessed: _cfBlessed, target });
        target.confusedTurns = (target.confusedTurns || 0) + _cfTurns;
        ml.push(`${target.name}が混乱した！(${target.confusedTurns}ターン)${_cfBlessed ? "【祝=強混乱】" : ""}`);
        _angerShopkeeper(target);
        break;
      }
      if (kind === "player") {
        if (hasAbility(p.armor, "confuse_proof")) {
          ml.push("混乱効果を受けたが防具が防いだ！(耐混乱)");
        } else {
          const _cfTurns = statusTurns("confuse", { kind: "player", blessed: _cfBlessed });
          if (applyPlayerConfusion(p, _cfTurns, ml)) ml.push(`混乱した！(${p.confusedTurns}ターン)${_cfBlessed ? "【祝=強混乱】" : ""}`);
        }
        break;
      }
      ml.push("魔法弾は効果なく消えた。");
      break;
    }
    case "darkness": {
      const _dkBlessed = blMult > 1, _dkCursed = blMult < 1;
      if (_dkCursed) {
        if (kind === "monster") {
          target.darknessTurns = 0;
          target.darkDir = null;
          ml.push(`${target.name}の暗闇が晴れた！【呪→解除】`);
          break;
        }
        if (kind === "player") {
          for (let _ry = 0; _ry < MH; _ry++) for (let _rx = 0; _rx < MW; _rx++) dg.explored[_ry][_rx] = true;
          ml.push("呪われた暗闇の杖！フロア全体が見えた！【呪→透視】");
          break;
        }
        ml.push("魔法弾は効果なく消えた。");
        break;
      }
      if (kind === "monster") {
        if (target?.type === "guard") {
          ml.push(`${target.name}には暗闇が効かなかった！`);
          break;
        }
        const _dkBaseTurns = statusTurns("darkness", { kind: "monster", blessed: _dkBlessed, target });
        if (applyMonsterDarkness(target, _dkBaseTurns, ml) > 0) {
          ml.push(`${target.name}は暗闇に包まれた！${isPermanentTurns(_dkBaseTurns) ? "(永続)" : `(${_dkBaseTurns}ターン)`}`);
        }
        _angerShopkeeper(target);
        break;
      }
      if (kind === "player") {
        if (hasAbility(p.armor, "darkness_proof")) {
          ml.push("暗闇効果を受けたが防具が防いだ！(耐暗闇)");
        } else {
          const _dt = statusTurns("darkness", { kind: "player", blessed: _dkBlessed });
          p.darknessTurns = (p.darknessTurns || 0) + _dt;
          ml.push(`暗闇に包まれた！視界が1マスになる！(${_dt}ターン)${_dkBlessed ? "(祝福)" : ""}`);
        }
        break;
      }
      ml.push("魔法弾は効果なく消えた。");
      break;
    }
    case "bewitch": {
      const _bwBlessed = blMult > 1, _bwCursed = blMult < 1;
      if (_bwCursed) {
        if (kind === "monster") {
          target.fleeingTurns = 0;
          ml.push(`${target.name}の幻惑が解けた！【呪→解除】`);
          break;
        }
        if (kind === "player") {
          revealAllFloorTraps(dg);
          ml.push("呪われた惑わしの杖！フロアの罠が全て見えた！【呪→罠看破】");
          break;
        }
        ml.push("魔法弾は効果なく消えた。");
        break;
      }
      if (kind === "monster") {
        const _bwBaseTurns = statusTurns("bewitch", { kind: "monster", blessed: _bwBlessed, target });
        if (applyMonsterBewitch(target, _bwBaseTurns, ml) > 0) {
          ml.push(`${target.name}は幻惑状態になり逃げ出した！${isPermanentTurns(_bwBaseTurns) ? "(永続)" : `(${_bwBaseTurns}ターン)`}`);
        }
        _angerShopkeeper(target);
        break;
      }
      if (kind === "player") {
        if (hasAbility(p.armor, "bewitch_proof")) {
          ml.push("幻惑効果を受けたが防具が防いだ！(耐惑わし)");
        } else {
          const _bt = statusTurns("bewitch", { kind: "player", blessed: _bwBlessed });
          p.bewitchedTurns = (p.bewitchedTurns || 0) + _bt;
          ml.push(`幻惑された！周囲の見た目がおかしくなった！(${p.bewitchedTurns}ターン)${_bwBlessed ? "(祝福)" : ""}`);
        }
        break;
      }
      ml.push("魔法弾は効果なく消えた。");
      break;
    }
    case "levelup": {
      const _luCursed = blMult < 1, _luBlessed = blMult > 1;
      if (kind === "monster") {
        if (_luCursed) {
          monLevelDown(target, dg, ml);
        } else {
          const _times = _luBlessed ? 2 : 1;
          for (let _i = 0; _i < _times; _i++) monLevelUp(target, dg, ml);
        }
        break;
      }
      if (kind === "player") {
        if (_luCursed) {
          applyFallImpactDamage(p, ml, "呪われたレベルアップで天井を突き破った衝撃で", "天井を突き破る衝撃！");
          if (p.hp > 0) {
            p._pendingWarpUp = true;
            ml.push("呪われた杖！天井を突き破って上の階へ飛ばされた！【呪】");
          } else {
            ml.push("呪われた杖！天井を突き破った衝撃で倒れた！【呪】");
          }
        } else {
          const _times = _luBlessed ? 2 : 1;
          for (let _i = 0; _i < _times; _i++) { p.exp = p.nextExp; luFn(p, ml); }
        }
        break;
      }
      ml.push("魔法弾は効果なく消えた。");
      break;
    }
    case "fire_wand": {
      const _fwBlessed = blMult > 1, _fwCursed = blMult < 1;
      const _fwOilyCheck = (char) => (char.oilyTurns||0)>0 || dg.oilyTiles?.some(t=>t.x===char.x&&t.y===char.y);
      if (!_fwCursed && isFireExplosionNullified(dg, p)) {
        ml.push((p.fireExplosionNullTurns || 0) > 0
          ? `炎と爆発が不発にされた！（残り${p.fireExplosionNullTurns}ターン）`
          : "呪われた爆発の魔方陣が炎を打ち消した！");
        break;
      }
      if (_fwCursed) {
        /* 呪い：rng(20,30)回復（アンデッドは逆にダメージ） */
        if (kind === "monster") {
          if (target.kind === "undead") {
            const _fwcd = _magicDamage(rng(20, 30));
            target.hp -= _fwcd; ml.push(`${target.name}はアンデッドのため${_fwcd}ダメージを受けた！【呪】`);
            if (target.hp <= 0) _defeat(target);
            else _onMonsterDamaged(target);
          } else {
            const _fwh = Math.min(rng(20, 30), target.maxHp - target.hp);
            if (_fwh > 0) { target.hp += _fwh; ml.push(`${target.name}のHPが${_fwh}回復した！【呪】`); calmShopkeeperIfFullyHealed(target, dg, p, ml); }
            else ml.push(`${target.name}には効果がなかった。`);
          }
          break;
        }
        if (kind === "player") {
          const _fwh = Math.min(rng(20, 30), p.maxHp - p.hp);
          if (_fwh > 0) { p.hp += _fwh; ml.push(`癒しの炎に包まれた！HP+${_fwh}【呪】`); }
          else ml.push("HPは既に満タンだ。");
          break;
        }
        break;
      }
      const _fwBlessMult = _fwBlessed ? 2 : 1;
      if (kind === "monster") {
        /* 火ダルマ：回復（封印中は特性無効） */
        if (monHasFlameMantle(target)) {
          const _fwHeal = Math.min(Math.round(rng(20,30) * _fwBlessMult), target.maxHp - target.hp);
          if (_fwHeal > 0) { target.hp += _fwHeal; ml.push(`炎が${target.name}を癒した！HP+${_fwHeal}`); calmShopkeeperIfFullyHealed(target, dg, p, ml); }
          else ml.push(`${target.name}には効果がなかった。`);
          break;
        }
        const _fwOily = _fwOilyCheck(target);
        const _fwWeakMult = monHasElementWeakness(target, "fire") ? 2 : 1;
        let _fwDmg = Math.max(1, Math.round(rng(20,30) * _fwBlessMult * (_fwOily ? 2 : 1) * _fwWeakMult));
        _fwDmg = scaleMonFireDmg(target, _magicDamage(_fwDmg));
        target.hp -= _fwDmg;
        ml.push(`炎の弾が${target.name}に命中！${_fwDmg}ダメージ！${_fwWeakMult > 1 ? "炎弱点特効！" : ""}${_fwOily ? "油まみれ×2！" : ""}${monFireDmgLabel(target)}`);
        if (target.hp <= 0) _defeat(target);
        else _onMonsterDamaged(target);
        break;
      }
      if (kind === "player") {
        const _fwOily = _fwOilyCheck(p);
        let _fwDmg = Math.max(1, Math.round(rng(20,30) * _fwBlessMult * (_fwOily ? 2 : 1)));
        _fwDmg = _outgoingDamage(reduceFireDamage(multiplyCursedMagicDamage(_fwDmg, p, dg), p, { includeRingFire: true }));
        p.deathCause = _wandDeath("炎の杖");
        p.hp -= _fwDmg;
        ml.push(`${_hitYou("炎の弾")}${_fwDmg}ダメージ！${fireResistDamageLabel(p, { includeRingFire: true })}`);
        applyLightningToInventory(p, dg, ml, luFn, nameFn, true, { killerMon, sourceIsPlayer, fireTrapFn });
        break;
      }
      if (kind === "item") {
        if (isItemProtected(target)) {
          ml.push(`${_dname_item(target)}は加護の力で炎から守られた！`);
          break;
        }
        if (target.type === "potion") {
          const _potionName = _dname_item(target);
          const _px = target.x, _py = target.y;
          removeFloorItem(dg, target);
          chargeShopItem(target, dg, ml, p);
          ml.push(`炎で${_potionName}が割れた！`);
          splashPotion(dg, _px, _py, target.effect, target.value || 0, p, ml, luFn,
            !!target.blessed, !!target.cursed, nameFn, killerMon);
        } else if (target.type === "spellbook" || target.type === "scroll" || target.type === "item_mimic") {
          removeFloorItem(dg, target);
          chargeShopItem(target, dg, ml, p);
          ml.push(`炎で${_dname_item(target)}が燃えた！`);
        } else if (target.type === "food") {
          if (crumbleFloorYabaiFood(target, "炎", dg, p, ml, nameFn)) break;
          if (target.iceCream) {
            removeFloorItem(dg, target);
            chargeShopItem(target, dg, ml, p);
            ml.push(`${_dname_item(target)}が炎で溶けて消滅した！`);
          } else if (target.rotten) {
            burnFoodItem(target, ml);
          } else if (!target.cooked) {
            target.value *= 2;
            cookFoodMeta(target);
            target.name = "焼いた" + target.name;
            ml.push(`${target.name}になった！`);
          } else {
            burnFoodItem(target, ml);
          }
        } else {
          ml.push(`炎が${_dname_item(target)}に当たったが何も起こらなかった。`);
        }
        break;
      }
      if (kind === "trap") {
        if (target.effect === "bone") {
          removeTrap(dg, target, ml, { message: `炎で骨が燃え尽きた！復活は阻まれた！`, p });
        } else {
          ml.push(`炎が${target.name}に当たったが何も起こらなかった。`);
        }
        break;
      }
      break;
    }
    case "ice_wand": {
      const _iwBlessed = blMult > 1, _iwCursed = blMult < 1;
      if (kind === "item") {
        if (target?.type === "potion") {
          if (isItemProtected(target)) {
            ml.push(`${resolveItemName(target, nameFn)}は加護の力で凍結から守られた！`);
            break;
          }
          const _potionName = resolveItemName(target, nameFn);
          const _px = target.x, _py = target.y;
          removeFloorItem(dg, target);
          chargeShopItem(target, dg, ml, p);
          const _iceChunk = { ...makeIceChunk(1), x: _px, y: _py };
          maybeDisguiseGeneratedItem(_iceChunk, dg, p);
          markItemIdentifiedForDungeon(_iceChunk, dg);
          dg.items.push(_iceChunk);
          ml.push(`${_potionName}が凍りついて氷塊になった！`);
        } else {
          ml.push(`${resolveItemName(target, nameFn)}には効果がなかった。`);
        }
        break;
      }
      if (_iwCursed) {
        /* 呪い：通常ダメージと同じ幅で回復し、移動封じ状態なら解除（アンデッドは回復が逆にダメージ） */
        if (kind === "monster") {
          if (target.kind === "undead") {
            const _iwd = _magicDamage(rng(15, 25));
            target.hp -= _iwd; ml.push(`${target.name}はアンデッドのため${_iwd}ダメージを受けた！【呪】`);
            if (target.hp <= 0) _defeat(target);
            else _onMonsterDamaged(target);
          } else {
            const _iwh = Math.min(rng(15, 25), target.maxHp - target.hp);
            if (_iwh > 0) { target.hp += _iwh; ml.push(`${target.name}のHPが${_iwh}回復した！【呪】`); calmShopkeeperIfFullyHealed(target, dg, p, ml); }
            else ml.push(`${target.name}には効果がなかった。`);
          }
          if ((target.immobileTurns||0) > 0) { target.immobileTurns = 0; ml.push(`${target.name}の移動封じが解除された！【呪】`); }
          break;
        }
        if (kind === "player") {
          const _iwh = Math.min(rng(15, 25), p.maxHp - p.hp);
          if (_iwh > 0) { p.hp += _iwh; ml.push(`癒しの氷に包まれた！HP+${_iwh}【呪】`); }
          else ml.push("HPは既に満タンだ。");
          if ((p.immobileTurns||0) > 0) { p.immobileTurns = 0; ml.push("移動封じが解除された！【呪】"); }
          break;
        }
        break;
      }
      const _iwBlessMult = _iwBlessed ? 2 : 1;
      if (kind === "monster") {
        const _iwTurns = statusTurns("immobile", { kind: "monster", blessed: _iwBlessed, target });
        const _iwIceMult = monHasElementWeakness(target, "ice") ? 2 : 1;
        const _iwResist = monElementDamageMultiplier(target, "ice");
        let _iwDmg = Math.max(1, Math.round(rng(15,25) * _iwBlessMult * _iwIceMult));
        _iwDmg = Math.max(1, Math.floor(_magicDamage(_iwDmg) * _iwResist));
        target.hp -= _iwDmg;
        if (_skipLargeStatus || isStatusImmune(target, ml, target.name)) {
          ml.push(`氷の弾が${target.name}に命中！${_iwDmg}ダメージ！移動封じは効かなかった！${_iwIceMult>1 ? "氷弱点×2！" : ""}${_iwResist < 1 ? "氷半減！" : ""}`);
        } else {
          target.immobileTurns = (target.immobileTurns||0) + _iwTurns;
          ml.push(`氷の弾が${target.name}に命中！${_iwDmg}ダメージ！移動封じ${_iwTurns}ターン！${_iwIceMult>1 ? "氷弱点×2！" : ""}${_iwResist < 1 ? "氷半減！" : ""}`);
        }
        if (target.hp <= 0) _defeat(target);
        else _onMonsterDamaged(target);
        break;
      }
      if (kind === "player") {
        const _iwTurns = statusTurns("immobile", { kind: "player", blessed: _iwBlessed });
        let _iwDmg = _outgoingDamage(reduceIceDamage(multiplyCursedMagicDamage(Math.max(1, Math.round(rng(15,25) * _iwBlessMult)), p, dg), p));
        p.deathCause = _wandDeath("氷の杖");
        p.hp -= _iwDmg;
        if (rollIceStatusProtection(p)) {
          ml.push(`${_hitYou("氷の弾")}${_iwDmg}ダメージ！${iceResistDamageLabel(p)}・移動封じ無効`);
        } else if (isStatusImmune(p, ml)) {
          ml.push(`${_hitYou("氷の弾")}${_iwDmg}ダメージ！`);
        } else if (isPlayerOnWater(p, dg)) {
          ml.push(`${_hitYou("氷の弾")}${_iwDmg}ダメージ！`);
          applyWaterIceFreeze(p, dg, ml, _iwTurns);
        } else {
          p.immobileTurns = (p.immobileTurns||0) + _iwTurns;
          ml.push(`${_hitYou("氷の弾")}${_iwDmg}ダメージ！移動封じ${_iwTurns}ターン！`);
        }
        break;
      }
      break;
    }
    case "godsparkwand": {
      /* 呪われた爆発の魔方陣：雷を不発にする */
      if (hasCursedExplosionPentacle(dg)) { ml.push("呪われた爆発の魔方陣がゴッドスパークを打ち消した！"); break; }
      const _gsBlessed = blMult > 1, _gsCursed = blMult < 1;
      if (_gsCursed) {
        /* 呪い：対象を100回復 */
        if (kind === "monster") {
          const _gsh = Math.min(100, target.maxHp - target.hp);
          if (_gsh > 0) { target.hp += _gsh; ml.push(`${target.name}のHPが${_gsh}回復した！【呪】`); calmShopkeeperIfFullyHealed(target, dg, p, ml); }
          else ml.push(`${target.name}には効果がなかった。`);
          break;
        }
        if (kind === "player") {
          const _gsh = Math.min(100, p.maxHp - p.hp);
          if (_gsh > 0) { p.hp += _gsh; ml.push(`神の奇跡！HP+${_gsh}【呪】`); }
          else ml.push("HPは既に満タンだ。");
          break;
        }
        break;
      }
      const _gsDmg = _magicDamage(_gsBlessed ? 200 : 100);
      if (kind === "monster") {
        target.hp -= _gsDmg;
        ml.push(`ゴッドスパーク炸裂！${target.name}に${_gsDmg}ダメージ！${_gsBlessed ? "【祝】" : ""}`);
        if (target.hp <= 0) _defeat(target);
        else _onMonsterDamaged(target);
        break;
      }
      if (kind === "player") {
        const _gsSelfDmg = reduceLightningDamage(_gsDmg, p);
        p.deathCause = "ゴッドスパークの杖により";
        p.hp -= _gsSelfDmg;
        ml.push(`ゴッドスパーク炸裂！自分に${_gsSelfDmg}ダメージ！${lightningResistDamageLabel(p)}${_gsBlessed ? "【祝】" : ""}`);
        applyLightningToInventory(p, dg, ml, luFn, nameFn, false, { killerMon, sourceIsPlayer, fireTrapFn });
        break;
      }
      if (kind === "item") {
        if (isItemProtected(target)) {
          ml.push(`${_dname_item(target)}は加護の力で雷撃から守られた！`);
          break;
        }
        if (target.type === "potion" || target.type === "scroll" || target.type === "spellbook" || target.type === "item_mimic") {
          removeFloorItem(dg, target);
          chargeShopItem(target, dg, ml, p);
          ml.push(`${target.name}は雷で焼けた！`);
        } else if (target.type === "pot") {
          removeFloorItem(dg, target);
          chargeShopItem(target, dg, ml, p);
          ml.push(`雷撃で${resolveItemName(target, nameFn)}が割れた！`);
          scatterPotContents(target, dg, target.x, target.y, p, ml, luFn, nameFn, { killerMon, sourceIsPlayer, fireTrapFn });
        } else if (target.type === "bottle") {
          removeFloorItem(dg, target);
          chargeShopItem(target, dg, ml, p);
          ml.push(`${target.name}が雷撃で砕けた！`);
        } else if (target.type === "food") {
          if (crumbleFloorYabaiFood(target, "雷の熱", dg, p, ml, nameFn)) break;
          if (target.iceCream) {
            removeFloorItem(dg, target);
            chargeShopItem(target, dg, ml, p);
            ml.push(`${_dname_item(target)}が雷の熱で溶けて消滅した！`);
          } else if (target.rotten) {
            burnFoodItem(target, ml);
          } else if (!target.cooked) {
            target.value *= 2;
            cookFoodMeta(target);
            target.name = "焼いた" + target.name;
            ml.push(`${target.name}になった！`);
          } else {
            burnFoodItem(target, ml);
          }
        } else {
          ml.push(`雷撃が${target.name}に落ちた！`);
        }
        break;
      }
      if (kind === "trap") {
        if (target.permanent) { ml.push(`${target.name}は破壊できない！`); break; }
        removeTrap(dg, target, ml, { message: `雷撃で${target.name}が破壊された！`, p });
        break;
      }
      break;
    }
    case "vitality_swap": {
      const _vsBless = blMult > 1, _vsCurse = blMult < 1;
      if (kind === "player") {
        /* 自分に振っても交換は起きないが、祝福・呪いの効果は出る */
        if (_vsBless) {
          /* 祝福：「相手のHPを1にする」効果が自分に返ってくる */
          setPlayerHpForFixedEffect(p, 1);
          ml.push("祝力が逆流して自分に！HPが1になった！");
        } else if (_vsCurse) {
          /* 呪い：通常通り自分のHPが1に */
          setPlayerHpForFixedEffect(p, 1);
          ml.push("呪いが自分に返ってきた！HPが1になった！【呪】");
        } else {
          ml.push("何も起こらなかった。");
        }
        break;
      }
      if (kind === "monster") {
        if (target.isBoss) {
          /* ボス：HP交換は無効、現在HPの4分の1ダメージだけ与える */
          if (blockLargeMonsterDamage(target, p, ml)) break;
          const _bossDmg = _magicDamage(bossInstantDeathDamage(target));
          target.hp -= _bossDmg;
          const _oldPlayerHp = p.hp;
          setPlayerHpForFixedEffect(p, Math.min(p.maxHp, _bossDmg));
          ml.push(`${target.name}は体力交換を跳ね返した！${_bossDmg}ダメージ！プレイヤーのHPが${_oldPlayerHp}→${p.hp}になった！`);
          if (target.hp <= 0) _defeat(target);
        else _onMonsterDamaged(target);
          break;
        }
        const _pOldHp = p.hp;
        const _mOldHp = target.hp;
        setPlayerHpForFixedEffect(p, Math.min(p.maxHp, Math.max(1, _mOldHp)));
        target.hp = Math.min(target.maxHp, Math.max(1, _pOldHp));
        ml.push(`${target.name}と体力を入れ替えた！(自分 ${_pOldHp}→${p.hp}HP)`);
        if (_vsBless) {
          target.hp = 1;
          ml.push(`${target.name}のHPが1になった！`);
        }
        if (_vsCurse) {
          setPlayerHpForFixedEffect(p, 1);
          ml.push("呪いの代償で自分のHPが1になった！【呪】");
        }
        break;
      }
      ml.push("何も起こらなかった。");
      break;
    }
    case "wish":
      /* 願いは useItemActions の wand_wave で UI を開く。ここは壊した時など */
      ml.push("願いの力が空に散った…（願いにはならなかった）");
      break;
    default:
      /* 未登録の effect が渡された場合は警告 (items.js WANDS への追加を忘れずに) */
      console.warn(`[applyWandEffect] 未登録の effect: "${eff}" — applyWandEffect の switch に case を追加してください`);
  }
  });
}

export function fireWandBolt(p, dg, eff, dx, dy, ml, luFn, bbFn, blMult = 1, nameFn = null, bigboxNameFn = null, { onSpringWish = null } = {}) {
  const newIceTargets = eff === "ice_wand" ? new Set() : null;
  if (p) installPlayerHpReverseHook(p);
  if (Array.isArray(ml)) installPlayerHpMessageHook(ml, p);
  /* 呪われた軟化：1マス先に壊せる壁を生成（穴掘り呪いと同一挙動） */
  if (eff === "soften" && blMult < 1) {
    const wx = p.x + dx, wy = p.y + dy;
    if (wx >= 0 && wx < MW && wy >= 0 && wy < MH && !(p.x === wx && p.y === wy)) {
      const _mon = monsterAt(dg, wx, wy);
      if (_mon) {
        installMonsterHpHook(_mon);
        wakeIfDormant(_mon, ml);
        if (monEffectiveMagicImmune(_mon)) {
          ml.push(`魔法は${_mon.name}に効かない！`);
        } else if (!consumeBarrier(_mon, ml)) {
          const _dmg = multiplyMagicDamage(rng(5, 15), p?.weapon, _mon, dg);
          _mon.hp -= _dmg;
          resolveParalysisHit(_mon, ml);
          ml.push(`壁の魔法が${_mon.name}に${_dmg}ダメージ！`);
          if (_mon.hp <= 0) {
            killMonster(_mon, dg, p, ml, luFn);
          } else {
            triggerMushroomCounterSpore(_mon, dg, p, ml);
            if (_mon.type === "shopkeeper" && p) markShopkeeperHostileToPlayer(_mon, dg, p, ml);
          }
        }
      } else if (dg.map[wy][wx] === T.FLOOR) {
        dg.map[wy][wx] = T.BWALL;
        const _sfPc = dg.pentacles?.find(pc => pc.x === wx && pc.y === wy);
        if (_sfPc) { dg.pentacles = dg.pentacles.filter(pc => pc !== _sfPc); ml.push(`壁が${_sfPc.name}を押し潰した！`); }
        ml.push("壊せる壁が出現した！");
      } else {
        ml.push("魔法弾は消えた。");
      }
    } else {
      ml.push("魔法弾は消えた。");
    }
    return;
  }
  /* 呪われた穴掘り：振った方向へ最大10マス、壊せる壁を生成 */
  if (eff === "dig" && blMult < 1) {
    dg.items ||= [];
    let created = 0;
    let stopReason = null;
    let replacedStair = false;
    for (let distance = 1; distance <= 10; distance++) {
      const wx = p.x + dx * distance, wy = p.y + dy * distance;
      if (wx <= 0 || wx >= MW - 1 || wy <= 0 || wy >= MH - 1 || !dg.map[wy]?.[wx]) {
        stopReason = "edge";
        break;
      }
      const creature = dg.monsters?.find((mon) => monsterOccupiesCell(mon, wx, wy));
      if (creature) {
        stopReason = "creature";
        installMonsterHpHook(creature);
        wakeIfDormant(creature, ml);
        if (monEffectiveMagicImmune(creature)) {
          ml.push(`魔法は${creature.name}に効かない！`);
        } else if (!consumeBarrier(creature, ml)) {
          const damage = multiplyMagicDamage(rng(5, 15), p?.weapon, creature, dg);
          creature.hp -= damage;
          resolveParalysisHit(creature, ml);
          ml.push(`壁の魔法が${creature.name}に${damage}ダメージ！`);
          if (creature.hp <= 0) {
            killMonster(creature, dg, p, ml, luFn);
          } else {
            triggerMushroomCounterSpore(creature, dg, p, ml);
            if (creature.type === "shopkeeper" && p) markShopkeeperHostileToPlayer(creature, dg, p, ml);
          }
        }
        break;
      }
      if (p.x === wx && p.y === wy) {
        stopReason = "creature";
        break;
      }
      if (dg.map[wy][wx] === T.WALL || dg.map[wy][wx] === T.BWALL) {
        stopReason = "wall";
        break;
      }

      /* 床の道具と水底の道具は壁の中に残す。壁を掘れば通常どおり拾える。 */
      for (const item of dg.items || []) {
        if (item.x === wx && item.y === wy) item.wallEmbedded = true;
      }
      const submergedItems = (dg.waterItems || []).filter((entry) => entry.x === wx && entry.y === wy);
      if (submergedItems.length) {
        dg.waterItems = dg.waterItems.filter((entry) => entry.x !== wx || entry.y !== wy);
        for (const entry of submergedItems) {
          if (!entry.item) continue;
          entry.item.x = wx;
          entry.item.y = wy;
          entry.item.wallEmbedded = true;
          if (!dg.items.includes(entry.item)) dg.items.push(entry.item);
        }
      }

      if (dg.map[wy][wx] === T.WATER) ml.push("水が壁に潰されて消えた！");
      const springs = (dg.springs || []).filter((entry) => entry.x === wx && entry.y === wy);
      if (springs.length) {
        dg.springs = dg.springs.filter((entry) => entry.x !== wx || entry.y !== wy);
        ml.push("泉が壁に潰されて消えた！");
      }
      const bigboxes = (dg.bigboxes || []).filter((entry) => entry.x === wx && entry.y === wy);
      if (bigboxes.length) {
        dg.bigboxes = dg.bigboxes.filter((entry) => entry.x !== wx || entry.y !== wy);
        ml.push("大箱が壁に潰されて消えた！");
      }
      const gachaMachines = (dg.gachaMachines || []).filter((entry) => entry.x === wx && entry.y === wy);
      for (const machine of gachaMachines) {
        if (machine.shopId != null) {
          declareShopTheft(p, dg, ml, { forceAll: true, message: "店内のガチャマシーンを壁で潰した！泥棒扱いになった！" });
        }
      }
      if (gachaMachines.length) {
        dg.gachaMachines = dg.gachaMachines.filter((entry) => entry.x !== wx || entry.y !== wy);
        ml.push("ガチャマシーンが壁に潰されて消えた！");
      }
      for (const altar of [...(dg.altars || [])].filter((entry) => entry.x === wx && entry.y === wy)) {
        breakAltar(altar, dg, ml, p, p, luFn);
      }
      const statue = dg.statues?.find((entry) => entry.x === wx && entry.y === wy);
      if (statue) {
        hitStatueWithAction(dg, wx, wy, p, ml, luFn, p.depth || 1, {
          spawnItem: false,
          spawnMonster: false,
          breakMessage: "石像が壁に押し潰された！",
          itemDeps: getFixtureItemDeps(),
        });
      }
      const pentacles = (dg.pentacles || []).filter((entry) => entry.x === wx && entry.y === wy);
      if (pentacles.length) {
        const pairIds = new Set(pentacles.filter((entry) => entry.kind === "fixed_portal").map((entry) => entry.pairId).filter(Boolean));
        dg.pentacles = dg.pentacles.filter((entry) =>
          (entry.x !== wx || entry.y !== wy) && !(entry.kind === "fixed_portal" && pairIds.has(entry.pairId)),
        );
        ml.push("魔方陣が壁に潰されて消えた！");
      }
      const vents = (dg.vents || []).filter((entry) => entry.x === wx && entry.y === wy);
      if (vents.length) {
        dg.vents = dg.vents.filter((entry) => entry.x !== wx || entry.y !== wy);
        ml.push("風穴が壁に潰されて消えた！");
      }
      const vaults = (dg.dimensionalVaults || []).filter((entry) => entry.x === wx && entry.y === wy);
      if (vaults.length) {
        dg.dimensionalVaults = dg.dimensionalVaults.filter((entry) => entry.x !== wx || entry.y !== wy);
        ml.push("次元宝物庫が壁に潰されて消えた！");
      }
      if (dg.oilyTiles?.some((entry) => entry.x === wx && entry.y === wy)) {
        dg.oilyTiles = dg.oilyTiles.filter((entry) => entry.x !== wx || entry.y !== wy);
        ml.push("油床が壁に潰されて消えた！");
      }
      if (dg.map[wy][wx] === T.SU) {
        if (dg.stairUp?.x === wx && dg.stairUp?.y === wy) dg.stairUp = null;
        replacedStair = true;
      } else if (dg.map[wy][wx] === T.SD) {
        if (dg.stairDown?.x === wx && dg.stairDown?.y === wy) dg.stairDown = null;
        replacedStair = true;
      }
      dg.map[wy][wx] = T.BWALL;
      created++;
    }
    if (replacedStair) {
      ensureStairsPresent(dg, { isLastFloor: !!dg.isLastFloor || !!dg.isTreasureRoom, p, ml, message: false });
    }
    if (created === 1) ml.push("壊せる壁が出現した！");
    else if (created > 1) ml.push(`${created}マスに壊せる壁が出現した！`);
    else if (stopReason === "creature") ml.push("生き物がいて壁を作れなかった。");
    else if (stopReason === "wall") ml.push("壁に阻まれて壊せる壁を作れなかった。");
    else ml.push("壊せる壁は作れなかった。");
    if (created > 0 && stopReason === "creature") ml.push("生き物の手前で壁が止まった。");
    return;
  }
  /* 呪われた吹きとばし：魔法弾は飛ばず、プレイヤー自身が逆方向に吹き飛ぶ */
  if (eff === "knockback" && blMult < 1) {
    ml.push("自分が逆方向に吹き飛ばされた！【呪】");
    applyWandEffect("knockback", "player", p, -dx, -dy, dg, p, ml, luFn, bbFn, 1, nameFn);
    return;
  }
  const _wandColors = {
    lightning:"#88ccff", slow:"#20d0d0", paralyze:"#ffcc00", sleep:"#80ff40",
    confuse:"#ff40ff", darkness:"#606080", bewitch:"#ff80c0", levelup:"#ffff60",
    seal:"#8040e0", knockback:"#20e0c0", swap:"#ff8800", dig:"#aa8844",
    leap:"#40ff80", ice_wand:"#80ddff", curse_wand:"#9020b0", blowback_wand:"#20e0c0",
    soften:"#c8a060", vitality_swap:"#ff2255",
  };
  /* 重力の魔方陣：飛びつきを無効化（プレイヤーが重力ゾーンにいる場合） */
  if (eff === "leap" && blMult >= 1 && hasGravityPentacle(dg, p.x, p.y)) {
    ml.push("重力の魔方陣の力で飛びつきが無効になった！");
    return;
  }
  const _boltClr = _wandColors[eff] || "#a050f0";
  let lastX = p.x, lastY = p.y;
  const _landPlayer = (toX, toY, moveDx = null, moveDy = null) => {
    const _fromX = p.x, _fromY = p.y;
    p.x = toX; p.y = toY;
    pushPlayerKnockbackAnim(_fromX, _fromY, p.x, p.y, moveDx, moveDy);
  };
  let _fdx = dx, _fdy = dy, _cx = p.x, _cy = p.y;
  for (let d = 1; d < MW + MH; d++) {
    /* 杖の魔法弾は風で曲がらない */
    const _st = stepProjectile(dg, _cx, _cy, _fdx, _fdy, { wind: false });
    _fdx = _st.dx; _fdy = _st.dy;
    const tx = _st.x, ty = _st.y;
    _cx = tx; _cy = ty;
    if (inMagicSealRoom(tx, ty, dg)) { ml.push("魔法弾が魔封じの魔方陣で消えた！"); return; }
    if (tx < 0 || tx >= MW || ty < 0 || ty >= MH || dg.map[ty][tx] === T.WALL || dg.map[ty]?.[tx] === T.BWALL) {
      if (eff === "soften") {
        /* 最外周の壁：跳ね返って自分に当たる */
        if (tx <= 0 || tx >= MW - 1 || ty <= 0 || ty >= MH - 1) {
          ml.push("魔法弾が外周の壁に跳ね返った！");
          if (lastX !== p.x || lastY !== p.y) pushAnim({ type:"projectileReturn", fromX:lastX, fromY:lastY, toX:p.x, toY:p.y, color:"#c8a060" });
          applyWandEffect("soften", "player", p, -dx, -dy, dg, p, ml, luFn, null, blMult, nameFn);
          return;
        }
        /* 内部の壁：1マスをランダムな食料に変化 */
        if (dg.map[ty][tx] === T.WALL || dg.map[ty][tx] === T.BWALL) {
          const _sfFood = { ...genFood(), id: uid(), x: tx, y: ty };
          dg.map[ty][tx] = T.FLOOR;
          maybeDisguiseGeneratedItem(_sfFood, dg, p);
          dg.items.push(_sfFood);
          ml.push(`軟化の魔法弾が壁を溶かした！${_sfFood.name}が現れた！`);
        } else {
          ml.push("魔法弾は壁に消えた。");
        }
        return;
      }
      if (eff === "dig") {
        const _digMax = blMult > 1 ? 20 : 10; /* 祝福：2倍距離 */
        let dug = 0, cx = tx, cy = ty;
        while (dug < _digMax && cx > 0 && cx < MW - 1 && cy > 0 && cy < MH - 1 && (dg.map[cy][cx] === T.WALL || dg.map[cy][cx] === T.BWALL)) {
          /* 壁埋めアイテムを解放 */
          const _wi = dg.items.find(i => i.x === cx && i.y === cy && i.wallEmbedded);
          if (_wi) uncoverWallEmbeddedItem(_wi, dg);
          dg.map[cy][cx] = T.FLOOR;
          wallBreakDrop(dg, cx, cy);
          dug++; cx += _fdx; cy += _fdy;
        }
        ml.push(dug > 0 ? `穴掘りの魔法弾が壁を${dug}マス掘り進んだ！` : "魔法弾は壁に消えた。");
        return;
      }
      if (eff === "leap") {
        if (blMult >= 1) { _landPlayer(lastX, lastY, _fdx, _fdy); if ((p.immobileTurns||0) > 0) { p.immobileTurns = 0; ml.push("移動封じが解けた！"); } ml.push("壁の前に飛びついた！"); return; }
        // 呪い：跳ね返って自分に当たる → プレイヤーがランダムテレポート
        ml.push("魔法弾が跳ね返って自分に当たった！【呪】");
        if (lastX !== p.x || lastY !== p.y) pushAnim({ type: "projectileReturn", fromX: lastX, fromY: lastY, toX: p.x, toY: p.y, color: _boltClr });
        applyWandEffect(eff, "player", p, -_fdx, -_fdy, dg, p, ml, luFn, bbFn, blMult, nameFn);
        return;
      }
      ml.push("魔法弾は壁に跳ね返った！");
      if (lastX !== p.x || lastY !== p.y) pushAnim({ type: "projectileReturn", fromX: lastX, fromY: lastY, toX: p.x, toY: p.y, color: _boltClr });
      applyWandEffect(eff, "player", p, -dx, -dy, dg, p, ml, luFn, bbFn, blMult, nameFn);
      return;
    }
    /* 氷の杖：射線上の水を凍らせる（通過・命中判定はその後） */
    if (newIceTargets) freezeWaterTile(dg, tx, ty, ml, nameFn, { avoidDirection: { dx: _fdx, dy: _fdy }, player: p, newTargets: newIceTargets });
    const mon = monsterAt(dg, tx, ty, null, newIceTargets);
    if (mon) {
      if (monSubmergesProjectiles(mon)) {
        ml.push(`${mon.name}が潜って杖の光弾をかわした！`);
        lastX = tx; lastY = ty;
        continue;
      }
      if (eff === "leap" && blMult >= 1) {
        _landPlayer(lastX, lastY, _fdx, _fdy);
        if ((p.immobileTurns||0) > 0) { p.immobileTurns = 0; ml.push("移動封じが解けた！"); }
        ml.push(`${mon.name}の前に飛びついた！`);
        if (blMult > 1) applyMonsterParalyze(mon, { ml });
        return;
      }
      /* 魔法反射：魔法ボルトをプレイヤーに跳ね返す */
      if (monReflectsMagic(mon)) {
        ml.push(`${mon.name}が魔法を跳ね返した！`);
        pushAnim({ type: "projectileReturn", fromX: tx, fromY: ty, toX: p.x, toY: p.y, color: _boltClr });
        applyWandEffect(eff, "player", p, -_fdx, -_fdy, dg, p, ml, luFn, bbFn, blMult, nameFn);
        return;
      }
      applyWandEffect(eff, "monster", mon, _fdx, _fdy, dg, p, ml, luFn, bbFn, blMult);
      return;
    }
    const it = itemAt(dg, tx, ty, newIceTargets);
    if (it) {
      if (eff === "leap" && blMult >= 1) { _landPlayer(lastX, lastY, _fdx, _fdy); if ((p.immobileTurns||0) > 0) { p.immobileTurns = 0; ml.push("移動封じが解けた！"); } ml.push(`${resolveItemName(it, nameFn)}の前に飛びついた！`); return; }
      /* water bottle → matching potion */
      if (it.effect === "water") {
        const tmpl = ITEMS.find(item => item.type === "potion" && item.effect === eff);
        if (tmpl && it._hitokuibako) {
          revealHitokuibakoOnItemChange(dg, it, p, ml, { x: it.x, y: it.y, nameFn });
          return;
        }
        if (tmpl) {
          const { id, x, y, cursed, blessed, bcKnown, fullIdent, discovered } = it;
          Object.keys(it).forEach(k => delete it[k]);
          Object.assign(it, JSON.parse(JSON.stringify(tmpl)), { id, x, y });
          if (cursed != null) it.cursed = cursed;
          if (blessed != null) it.blessed = blessed;
          if (bcKnown != null) it.bcKnown = bcKnown;
          if (fullIdent != null) it.fullIdent = fullIdent;
          if (discovered != null) it.discovered = discovered;
          ml.push(`水が${it.name}に変化した！`);
          return;
        }
      }
      applyWandEffect(eff, "item", it, _fdx, _fdy, dg, p, ml, luFn, bbFn, blMult, nameFn,
        0, null, null, true, null, null, 1, { onSpringWish });
      return;
    }
    const trap = dg.traps.find(t => t.x === tx && t.y === ty);
    if (trap) {
      trap.revealed = true;
      trackTrap(trap);
      if (eff === "leap" && blMult >= 1) { _landPlayer(lastX, lastY, _fdx, _fdy); if ((p.immobileTurns||0) > 0) { p.immobileTurns = 0; ml.push("移動封じが解けた！"); } ml.push(`${trap.name}の前に飛びついた！`); return; }
      applyWandEffect(eff, "trap", trap, _fdx, _fdy, dg, p, ml, luFn, bbFn, blMult);
      return;
    }
    const vent = dg.vents?.find(v => v.x === tx && v.y === ty);
    if (vent) {
      if (eff === "leap" && blMult >= 1) {
        _landPlayer(lastX, lastY, _fdx, _fdy);
        if ((p.immobileTurns || 0) > 0) { p.immobileTurns = 0; ml.push("移動封じが解けた！"); }
        ml.push(`${vent.name || "風穴"}の前に飛びついた！`);
        return;
      }
      applyWandEffect(eff, "vent", vent, _fdx, _fdy, dg, p, ml, luFn, bbFn, blMult);
      return;
    }
    const pent = dg.pentacles?.find(pc => pc.x === tx && pc.y === ty);
    if (pent) {
      if (eff === "leap" && blMult >= 1) {
        _landPlayer(lastX, lastY, _fdx, _fdy);
        if ((p.immobileTurns || 0) > 0) { p.immobileTurns = 0; ml.push("移動封じが解けた！"); }
        ml.push(`${pent.name || "魔方陣"}の前に飛びついた！`);
        return;
      }
      applyWandEffect(eff, "pentacle", pent, _fdx, _fdy, dg, p, ml, luFn, bbFn, blMult);
      return;
    }
    const stairHit = stairRefAt(dg, tx, ty);
    if (stairHit) {
      if (eff === "leap" && blMult >= 1) {
        _landPlayer(lastX, lastY, _fdx, _fdy);
        if ((p.immobileTurns || 0) > 0) { p.immobileTurns = 0; ml.push("移動封じが解けた！"); }
        ml.push(`${stairHit.name}の前に飛びついた！`);
        return;
      }
      applyWandEffect(eff, "stair", stairHit, _fdx, _fdy, dg, p, ml, luFn, bbFn, blMult);
      return;
    }
    const bb = dg.bigboxes?.find(b => b.x === tx && b.y === ty);
    if (bb) {
      if (eff === "leap" && blMult >= 1) {
        _landPlayer(lastX, lastY, _fdx, _fdy);
        if ((p.immobileTurns||0) > 0) { p.immobileTurns = 0; ml.push("移動封じが解けた！"); }
        const _bbLeapLabel = bigboxNameFn ? bigboxNameFn(bb) : (bb.revealed ? bb.name : "謎の大箱");
        ml.push(`${_bbLeapLabel}の前に飛びついた！`);
        return;
      }
      applyWandEffect(eff, "bigbox", bb, _fdx, _fdy, dg, p, ml, luFn, bbFn, blMult, null, 0, null, bigboxNameFn);
      return;
    }
    const gacha = dg.gachaMachines?.find(g => g.x === tx && g.y === ty);
    if (gacha) {
      if (eff === "leap" && blMult >= 1) { _landPlayer(lastX, lastY, _fdx, _fdy); if ((p.immobileTurns||0) > 0) { p.immobileTurns = 0; ml.push("移動封じが解けた！"); } ml.push(`${gacha.name}の前に飛びついた！`); return; }
      applyWandEffect(eff, "gacha", gacha, _fdx, _fdy, dg, p, ml, luFn, bbFn, blMult, null, 0, null, null, true);
      return;
    }
    const altar = dg.altars?.find(a => a.x === tx && a.y === ty);
    if (altar) {
      if (eff === "leap" && blMult >= 1) { _landPlayer(lastX, lastY, _fdx, _fdy); if ((p.immobileTurns||0) > 0) { p.immobileTurns = 0; ml.push("移動封じが解けた！"); } ml.push(`${altar.name}の前に飛びついた！`); return; }
      applyWandEffect(eff, "altar", altar, _fdx, _fdy, dg, p, ml, luFn, bbFn, blMult, null, 0, null, null, true, p);
      return;
    }
    /* 石像：飛びつきは前へ。それ以外は applyWandEffect（位置系は壊さず、穴掘り・軟化は敵なし破壊） */
    if (statueAt(dg, tx, ty)) {
      const st = statueAt(dg, tx, ty);
      if (eff === "leap" && blMult >= 1) {
        _landPlayer(lastX, lastY, _fdx, _fdy);
        if ((p.immobileTurns || 0) > 0) { p.immobileTurns = 0; ml.push("移動封じが解けた！"); }
        ml.push(`${st.name}の前に飛びついた！`);
        return;
      }
      applyWandEffect(eff, "statue", st, _fdx, _fdy, dg, p, ml, luFn, bbFn, blMult, nameFn);
      return;
    }
    lastX = tx; lastY = ty;
  }
  if (eff === "leap" && blMult >= 1) { _landPlayer(lastX, lastY, _fdx, _fdy); if ((p.immobileTurns||0) > 0) { p.immobileTurns = 0; ml.push("移動封じが解けた！"); } ml.push("虚空の先に飛びついた！"); return; }
  ml.push("魔法弾は虚空に消えた。");
}

/* ===== MONSTER LIGHTNING WAND (fires from cx,cy, checks player position) ===== */
export function monsterFireLightning(cx, cy, dg, pl, dx, dy, ml, luFn, bbFn, monName = "モンスター", nameFn = null, killerMon = null, blessed = false, fireTrapFn = null) {
  if (pl) installPlayerHpReverseHook(pl);
  if (Array.isArray(ml)) installPlayerHpMessageHook(ml, pl);
  const _blessedMult = blessed ? 2 : 1;
  const _lightningReflectDmg = (scaleMon, victim) => {
    const _rWeakMult = monHasElementWeakness(victim, "thunder") ? 2 : 1;
    const _rResist = monElementDamageMultiplier(victim, "thunder");
    return Math.max(1, Math.floor(multiplyCursedMagicDamage(Math.round(rng(20, 30) * _blessedMult * _rWeakMult), victim, dg) * _rResist));
  };
  const applyEnemyEffect = (kind, target) =>
    applyWandEffect("lightning", kind, target, dx, dy, dg, pl, ml, luFn, bbFn,
      kind === "monster" && blessed ? 2 : 1, nameFn, 0, killerMon, null, false, killerMon, fireTrapFn);
  /* 杖の雷撃：判定・アニメとも風で曲がらない */
  pushMonsterBoltAnim(cx, cy, dx, dy, dg, pl, "lightning", false);
  let _fdx = dx, _fdy = dy, _cx = cx, _cy = cy;
  for (let d = 1; d < MW + MH; d++) {
    const _st = stepProjectile(dg, _cx, _cy, _fdx, _fdy, { wind: false });
    _fdx = _st.dx; _fdy = _st.dy;
    const tx = _st.x, ty = _st.y;
    _cx = tx; _cy = ty;
    if (inMagicSealRoom(tx, ty, dg)) { ml.push("魔法弾が魔封じの魔方陣で消えた！"); return; }
    if (tx < 0 || tx >= MW || ty < 0 || ty >= MH || dg.map[ty][tx] === T.WALL || dg.map[ty][tx] === T.BWALL) {
      if (killerMon) {
        installMonsterHpHook(killerMon);
        wakeIfDormant(killerMon, ml);
        if (!consumeBarrier(killerMon, ml)) {
          const _wdmg = _lightningReflectDmg(killerMon, killerMon);
          killerMon.hp -= _wdmg;
          resolveParalysisHit(killerMon, ml);
          ml.push(`雷撃が壁に跳ね返り${killerMon.name}を直撃！${_wdmg}ダメージ！`);
          pushLightningAnim(killerMon.x, killerMon.y);
          if (killerMon.hp <= 0) killMonster(killerMon, dg, pl, ml, luFn, false, killerMon);
          else triggerMushroomCounterSpore(killerMon, dg, pl, ml);
        }
      } else {
        ml.push("魔法弾は壁に消えた。");
      }
      return;
    }
    if (tx === pl.x && ty === pl.y) {
      /* 祝福された聖域の魔方陣は飛び道具（雷撃）を防ぐ */
      const _lBlessedSanc = dg.pentacles?.some(pc => pc.kind === "sanctuary" && pc.blessed && pc.x === pl.x && pc.y === pl.y);
      if (_lBlessedSanc) { ml.push("祝福された聖域の加護が雷撃を防いだ！"); return; }
      /* 反射の鎧: 雷撃を発射源のモンスターに反射 */
      const _hasReflect = hasPlayerMagicReflect(pl);
      if (_hasReflect) {
        ml.push(`${playerMagicReflectLabel(pl)}が雷撃を跳ね返した！`);
        const _srcMon = killerMon || monsterAt(dg, cx, cy);
        if (_srcMon) {
          installMonsterHpHook(_srcMon);
          wakeIfDormant(_srcMon, ml);
          if (!consumeBarrier(_srcMon, ml)) {
            const _rdmg = _lightningReflectDmg(killerMon || _srcMon, _srcMon);
            _srcMon.hp -= _rdmg;
            resolveParalysisHit(_srcMon, ml);
            ml.push(`跳ね返った雷撃が${monName}を直撃！${_rdmg}ダメージ！`);
            pushLightningAnim(_srcMon.x, _srcMon.y);
            if (_srcMon.hp <= 0) killMonster(_srcMon, dg, pl, ml, luFn);
            else triggerMushroomCounterSpore(_srcMon, dg, pl, ml);
          }
        }
        return;
      }
      if (consumeBarrier(pl, ml)) return;
      /* ゴムゴムの胴 / 万能耐性: 雷ダメージ半減・所持品破壊を防ぐ */
      const _hasLightRes = hasLightningResist(pl);
      let dmg = Math.round(rng(20, 30) * _blessedMult);
      dmg = multiplyCursedMagicDamage(dmg, pl, dg);
      dmg = reduceLightningDamage(dmg, pl);
      pl.deathCause = `${monName}の雷撃により`;
      pl.hp -= dmg;
      ml.push(`雷撃が命中！${dmg}ダメージ！${lightningResistDamageLabel(pl)}`);
      pushLightningAnim(pl.x, pl.y);
      applyLightningToInventory(pl, dg, ml, luFn, nameFn, false, {
        killerMon,
        sourceIsPlayer: false,
        fireTrapFn,
        protectedMessage: "ゴムゴムの胴がアイテムへの雷を弾いた！",
      });
      interruptPlayerSleep(pl, ml);
      resolveParalysisHit(pl, ml);
      return;
    }
    const mon = monsterAt(dg, tx, ty);
    if (mon) {
      if (monReflectsMagic(mon) && killerMon) {
        ml.push(`${mon.name}が雷撃を跳ね返した！`);
        installMonsterHpHook(killerMon);
        wakeIfDormant(killerMon, ml);
        if (!consumeBarrier(killerMon, ml)) {
          const _rdmg = _lightningReflectDmg(mon, killerMon);
          killerMon.hp -= _rdmg;
          resolveParalysisHit(killerMon, ml);
          ml.push(`跳ね返った雷撃が${killerMon.name}を直撃！${_rdmg}ダメージ！`);
          pushLightningAnim(killerMon.x, killerMon.y);
          if (killerMon.hp <= 0) killMonster(killerMon, dg, pl, ml, luFn, false, mon);
          else triggerMushroomCounterSpore(killerMon, dg, pl, ml);
        }
      } else {
        applyEnemyEffect("monster", mon);
      }
      return;
    }
    const it = itemAt(dg, tx, ty);
    if (it) {
      applyEnemyEffect("item", it);
      return;
    }
    const trap = dg.traps.find(t => t.x === tx && t.y === ty);
    if (trap) {
      trap.revealed = true;
      trackTrap(trap);
      applyEnemyEffect("trap", trap);
      return;
    }
    if (statueAt(dg, tx, ty)) {
      hitStatueWithAction(dg, tx, ty, pl, ml, luFn, pl?.depth, {
        breaks: true,
        itemDeps: getFixtureItemDeps(),
      });
      return;
    }
    const bb = dg.bigboxes?.find(b => b.x === tx && b.y === ty);
    if (bb) {
      applyEnemyEffect("bigbox", bb);
      return;
    }
    const gacha = dg.gachaMachines?.find(g => g.x === tx && g.y === ty);
    if (gacha) {
      applyEnemyEffect("gacha", gacha);
      return;
    }
    const altar = dg.altars?.find(a => a.x === tx && a.y === ty);
    if (altar) {
      applyEnemyEffect("altar", altar);
      return;
    }
  }
  ml.push("魔法弾は虚空に消えた。");
}

const _BW_DIRS = [[-1,-1],[0,-1],[1,-1],[-1,0],[1,0],[-1,1],[0,1],[1,1]];

function _wandBreakSnapshot(wand) {
  return {
    type: "wand",
    effect: wand.effect,
    charges: wand.charges ?? 0,
    blessed: !!wand.blessed,
    cursed: !!wand.cursed,
    name: wand.name,
  };
}

function _centerWandTarget(dg, cx, cy, p, excludedTargets = null) {
  if (p.x === cx && p.y === cy) return { kind: "player", t: p };
  const mon = monsterAt(dg, cx, cy, null, excludedTargets);
  if (mon) return { kind: "monster", t: mon };
  const it = itemAt(dg, cx, cy, excludedTargets);
  if (it) return { kind: "item", t: it };
  const trap = dg.traps?.find(t => t.x === cx && t.y === cy);
  if (trap) { trap.revealed = true; trackTrap(trap); return { kind: "trap", t: trap }; }
  const bb = dg.bigboxes?.find(b => b.x === cx && b.y === cy);
  if (bb) return { kind: "bigbox", t: bb };
  const gacha = dg.gachaMachines?.find(g => g.x === cx && g.y === cy);
  if (gacha) return { kind: "gacha", t: gacha };
  const altar = dg.altars?.find(a => a.x === cx && a.y === cy);
  if (altar) return { kind: "altar", t: altar };
  const st = dg.statues?.find(s => s.x === cx && s.y === cy);
  if (st) return { kind: "statue", t: st };
  return null;
}

function _floorItemsAt(dg, x, y, excludedTargets = null) {
  itemAt(dg, x, y); /* materialize and synchronize item-mimic floor items */
  return (dg.items || []).filter(item => item.x === x && item.y === y && !excludedTargets?.has(item));
}

/** 壊し効果の中心から見た周囲8マスの対象（プレイヤー含む） */
function _collectBreakAdjacentTargets(dg, cx, cy, p, excludedTargets = null) {
  const targets = [];
  for (const [adx, ady] of _BW_DIRS) {
    const ax = cx + adx, ay = cy + ady;
    if (ax < 0 || ax >= MW || ay < 0 || ay >= MH) continue;
    if (p.x === ax && p.y === ay) {
      targets.push({ kind: "player", t: p, dx: adx, dy: ady });
      for (const item of _floorItemsAt(dg, ax, ay, excludedTargets)) {
        targets.push({ kind: "item", t: item, dx: adx, dy: ady });
      }
      continue;
    }
    const mon = monsterAt(dg, ax, ay, null, excludedTargets);
    if (mon) { targets.push({ kind: "monster", t: mon, dx: adx, dy: ady }); continue; }
    const it = itemAt(dg, ax, ay, excludedTargets);
    if (it) { targets.push({ kind: "item", t: it, dx: adx, dy: ady }); continue; }
    const trap = dg.traps.find(t2 => t2.x === ax && t2.y === ay);
    if (trap) { trap.revealed = true; trackTrap(trap); targets.push({ kind: "trap", t: trap, dx: adx, dy: ady }); continue; }
    const bb = dg.bigboxes?.find(b => b.x === ax && b.y === ay);
    if (bb) { targets.push({ kind: "bigbox", t: bb, dx: adx, dy: ady }); continue; }
    const gacha = dg.gachaMachines?.find(g => g.x === ax && g.y === ay);
    if (gacha) { targets.push({ kind: "gacha", t: gacha, dx: adx, dy: ady }); continue; }
    const altar = dg.altars?.find(a => a.x === ax && a.y === ay);
    if (altar) { targets.push({ kind: "altar", t: altar, dx: adx, dy: ady }); continue; }
    const st = statueAt(dg, ax, ay);
    if (st) targets.push({ kind: "statue", t: st, dx: adx, dy: ady });
  }
  return targets;
}

/** 物知りの杖が自分に当たったときの所持品候補。祝福なら count=2。 */
export function takeRandomSageInventoryItems(inventory, identSet, opts = {}) {
  const { cursed = false, count = 1 } = opts;
  const cand = (inventory || []).filter((item) => {
    if (item.type === "gold" || item.type === "goal") return false;
    if (item._hitokuibako) {
      return cursed ? !!item._hitokuibako.identified : !item._hitokuibako.identified;
    }
    if (cursed) {
      const key = getIdentKey(item);
      return (key && identSet?.has?.(key)) || item.fullIdent || item.bcKnown;
    }
    if (item.type === "weapon" || item.type === "armor" || item.type === "food") {
      return !item.fullIdent || !item.bcKnown;
    }
    const key = getIdentKey(item);
    return key && (!identSet?.has?.(key) || !item.fullIdent || !item.bcKnown);
  });
  const picked = [];
  const pool = [...cand];
  const n = Math.max(0, count);
  for (let i = 0; i < n && pool.length > 0; i++) {
    const idx = Math.floor(Math.random() * pool.length);
    picked.push(pool.splice(idx, 1)[0]);
  }
  return picked;
}

/* 物知りの杖を壊したときの周囲識別。通常の杖振りと同じく、呪いなら未識別化する。 */
function _applySageBreakEffect(kind, target, dg, p, ml, sageContext = {}) {
  const { identSet = null, identState = null, trackItemFn = null, trackBigboxFn = null, nameFn = null, bigboxNameFn = null } = sageContext;
  const _isCursed = !!sageContext.cursed;
  if (kind === "item") {
    const _before = resolveItemName(target, nameFn);
    const _key = getIdentKey(target);
    if (_isCursed) {
      if (target._hitokuibako) {
        if (!target._hitokuibako.identified) {
          ml.push(`${_before}には効果がなかった。`);
          return;
        }
        const _wasHitokuName = target._hitokuibako.name || "ひとくいばこ";
        target._hitokuibako.identified = false;
        target.fullIdent = false;
        target.bcKnown = false;
        ml.push(`${_wasHitokuName}が未識別に戻った！【呪】`);
        return;
      }
      if (_key) identSet?.delete?.(_key);
      target.fullIdent = false;
      target.bcKnown = false;
      ml.push(`${_before}が未識別に戻った！【呪】`);
    } else if (target._hitokuibako) {
      const _wasIdentified = !!target._hitokuibako.identified;
      const _res = identifyHitokuibakoItem(target, _before);
      ml.push(_wasIdentified
        ? `${_before}は既に正体が判明している。`
        : `${_before}は${_res?.monName || target._hitokuibako.name || "ひとくいばこ"}だと判明した！`);
    } else {
      const _wasUnknown = !!(_key && !identSet?.has?.(_key));
      if (_key) {
        identSet?.add?.(_key);
        if (_wasUnknown) trackItemFn?.(target);
      }
      target.fullIdent = true;
      target.bcKnown = true;
      ml.push(`${resolveItemName(target, nameFn)}が識別された！`);
    }
    return;
  }
  if (kind === "bigbox") {
    const _before = bigboxNameFn ? bigboxNameFn(target) : (target.revealed ? target.name : "謎の大箱");
    if (_isCursed) {
      identState?.identifiedBigboxes?.delete?.(target.kind);
      target.revealed = false;
      ml.push(`${_before}が謎の存在に戻った！【呪】`);
    } else {
      identState?.identifiedBigboxes?.add?.(target.kind);
      target.revealed = true;
      trackBigboxFn?.(target);
      ml.push(`大箱「${target.name}」の正体が明らかになった！`);
    }
    return;
  }
  if (kind === "player") {
    const _count = (!_isCursed && sageContext.blessed) ? 2 : 1;
    const _picked = takeRandomSageInventoryItems(p.inventory, identSet, { cursed: _isCursed, count: _count });
    if (_picked.length === 0) {
      ml.push(`杖の光が${_isCursed ? "識別を解除できるもの" : "識別できるもの"}を見つけられなかった。`);
      return;
    }
    for (const _target of _picked) _applySageBreakEffect("item", _target, dg, p, ml, sageContext);
    return;
  }
}

function _pitfallBlockedAt(dg, cx, cy) {
  return dg.traps.find(t => t.x === cx && t.y === cy) ||
    dg.springs?.some(s => s.x === cx && s.y === cy) ||
    dg.bigboxes?.some(b => b.x === cx && b.y === cy) ||
    dg.gachaMachines?.some(g => g.x === cx && g.y === cy) ||
    dg.pentacles?.some(pc => pc.x === cx && pc.y === cy) ||
    dg.oilyTiles?.some(t => t.x === cx && t.y === cy) ||
    statueAt(dg, cx, cy) ||
    dg.map[cy][cx] === T.SD || dg.map[cy][cx] === T.SU;
}

function _dropWandPitfallItemsToNextFloor(dg, cx, cy, ml, nameFn = null) {
  for (const item of _floorItemsAt(dg, cx, cy)) {
    if (!dg.items.includes(item)) continue;
    const itemName = resolveItemName(item, nameFn);
    if (!addPitfallBagEntry({ kind: "item", entity: item })) continue;
    removeFloorItem(dg, item);
    ml.push(`${itemName}は落とし穴に落ちて次の階へ落下した！`);
  }
}

function _createWandPitfall(dg, cx, cy, p, ml, nameFn = null) {
  if (_pitfallBlockedAt(dg, cx, cy)) return false;
  _dropWandPitfallItemsToNextFloor(dg, cx, cy, ml, nameFn);
  dg.traps.push({ name: "落とし穴", effect: "pitfall", tile: 27, id: uid(), x: cx, y: cy, revealed: true });
  ml.push(p.x === cx && p.y === cy ? "足元に落とし穴ができた！" : "その場に落とし穴ができた！");
  return true;
}

function _damageWandBreakCenter(dg, p, cx, cy, baseDmg, deathCause, ml, luFn, label, context = {}) {
  if (p) installPlayerHpReverseHook(p);
  if (Array.isArray(ml)) installPlayerHpMessageHook(ml, p);
  let dmg = baseDmg;
  if (p.x === cx && p.y === cy) {
    if (consumeBarrier(p, ml)) return;
    dmg = multiplyCursedMagicDamage(dmg, p, dg);
    p.deathCause = deathCause;
    p.hp -= dmg;
    ml.push(`${label}爆発で${dmg}ダメージ！`);
    interruptPlayerSleep(p, ml);
    resolveParalysisHit(p, ml);
    return;
  }
  const mon = monsterAt(dg, cx, cy);
  if (mon) {
    installMonsterHpHook(mon);
    if (monSubmergesProjectiles(mon)) {
      ml.push(`${mon.name}が潜って杖の爆発をかわした！`);
      return;
    }
    wakeIfDormant(mon, ml);
    if (consumeBarrier(mon, ml)) return;
    dmg = (context.sourceIsPlayer ?? !context.killerMon)
      ? multiplyMagicDamage(dmg, p?.weapon, mon, dg)
      : multiplyCursedMagicDamage(dmg, mon, dg);
    mon.hp -= dmg;
    resolveParalysisHit(mon, ml);
    ml.push(`${label}爆発で${mon.name}に${dmg}ダメージ！`);
    if (mon.hp <= 0) {
      killMonster(mon, dg, p, ml, luFn, false, context.killerMon || null);
    } else {
      triggerMushroomCounterSpore(mon, dg, p, ml);
      if (mon.type === "shopkeeper") {
        if (context.killerMon) {
          beginNpcRetaliation(mon, context.killerMon, ml);
        } else if ((context.sourceIsPlayer ?? !context.killerMon) && p) {
          markShopkeeperHostileToPlayer(mon, dg, p, ml);
        }
      }
    }
  }
}

/** 残回数ありの杖が破壊されたとき、指定座標を中心に壊し効果を発動 */
export function triggerWandBreakEffect(wand, cx, cy, dg, p, ml, luFn, opts = {}) {
  return withLargeMonsterDamageEvent(newDamageEventToken("wand_break"), () => _triggerWandBreakEffectInner(wand, cx, cy, dg, p, ml, luFn, opts));
}

function _triggerWandBreakEffectInner(wand, cx, cy, dg, p, ml, luFn, opts = {}) {
  if (p) installPlayerHpReverseHook(p);
  if (Array.isArray(ml)) installPlayerHpMessageHook(ml, p);
  const { skipSealCheck = false, singleTargetKind = null, singleTarget = null, effectDx = 0, effectDy = 0 } = opts;
  if (!wand || wand.type !== "wand") return { triggered: false };
  const blMult = wand.blessed ? 2 : wand.cursed ? 0.5 : 1;
  if ((wand.charges ?? 0) <= 0) {
    if (!singleTargetKind || !singleTarget) return { triggered: false };
    if (!skipSealCheck && inMagicSealRoom(cx, cy, dg)) {
      ml.push("魔法が封印されている！効果は発動しなかった。");
      return { triggered: false };
    }
    const _edx = effectDx || 1;
    const _edy = effectDy || 0;
    applyWandEffect(wand.effect, singleTargetKind, singleTarget, _edx, _edy, dg, p, ml, luFn, null, blMult,
      opts.nameFn || null, 0, opts.killerMon || null, opts.bigboxNameFn || null,
      opts.sourceIsPlayer ?? !opts.killerMon, opts.breaker || null, opts.fireTrapFn || null);
    return { triggered: true, zeroChargeSingle: true };
  }
  if (!skipSealCheck && inMagicSealRoom(cx, cy, dg)) {
    ml.push("魔法が封印されている！効果は発動しなかった。");
    return { triggered: false };
  }
  const times = Math.max(1, Math.ceil((wand.charges ?? 0) / 2));
  const center = { x: cx, y: cy };
  const initialDepth = p.depth;
  const newIceTargets = wand.effect === "ice_wand" ? new Set() : null;
  for (let t = 0; t < times && p.depth === initialDepth; t++) breakWandAoE(p, dg, wand.effect, ml, luFn, blMult, center, {
    identSet: opts.identSet,
    identState: opts.identState,
    trackItemFn: opts.trackItemFn,
    trackBigboxFn: opts.trackBigboxFn,
    nameFn: opts.nameFn,
    bigboxNameFn: opts.bigboxNameFn,
    cursed: !!wand.cursed,
    blessed: !!wand.blessed,
    killerMon: opts.killerMon,
    sourceIsPlayer: opts.sourceIsPlayer,
    breaker: opts.breaker,
    fireTrapFn: opts.fireTrapFn,
    newIceTargets,
  });
  return { triggered: true };
}

/** 床の杖を除去してから壊し効果を発動（applyWandEffect 等から呼ぶ） */
export function destroyFloorWand(dg, wand, p, ml, luFn, destroyMsg = null, context = {}) {
  if (!wand || wand.type !== "wand") return false;
  const snap = _wandBreakSnapshot(wand);
  const cx = wand.x, cy = wand.y;
  removeFloorItem(dg, wand);
  chargeShopItem(wand, dg, ml);
  if (destroyMsg) ml.push(destroyMsg);
  triggerWandBreakEffect(snap, cx, cy, dg, p, ml, luFn, context);
  return true;
}

export function breakWandAoE(p, dg, eff, ml, luFn, blMult = 1, center = null, sageContext = {}) {
  if (p) installPlayerHpReverseHook(p);
  if (Array.isArray(ml)) installPlayerHpMessageHook(ml, p);
  const cx = center?.x ?? p.x;
  const cy = center?.y ?? p.y;
  const initialDepth = p.depth;
  const floorChanged = () => p.depth !== initialDepth;
  const killerMon = sageContext.killerMon || null;
  const sourceIsPlayer = sageContext.sourceIsPlayer ?? !killerMon;
  const _applyBreakEffect = (effect, kind, target, dx, dy) => {
    if (floorChanged()) return;
    if (kind === "monster" && (target.hp <= 0 || !dg.monsters.includes(target))) return;
    applyWandEffect(effect, kind, target, dx, dy, dg, p, ml, luFn, null, blMult,
      sageContext.nameFn || null, 0, killerMon, sageContext.bigboxNameFn || null,
      sourceIsPlayer, sageContext.breaker || (sourceIsPlayer ? p : killerMon), sageContext.fireTrapFn || null);
  };
  const _applyCenterFloorItems = (effect, items, excluded = null, dx = 0, dy = 0) => {
    for (const item of items) {
      if (floorChanged()) return;
      if (item === excluded || !dg.items?.includes(item)) continue;
      _applyBreakEffect(effect, "item", item, dx, dy);
    }
  };
  const _breakMagicDamage = (amount, monster) => sourceIsPlayer
    ? multiplyMagicDamage(amount, p?.weapon, monster, dg)
    : multiplyCursedMagicDamage(amount, monster, dg);
  const _defeat = monster => killMonster(monster, dg, p, ml, luFn, false, killerMon);
  if (eff === "plain" || eff === "leap") { ml.push("杖が壊れたが何も起こらなかった。"); return; }
  if (eff === "dig") {
    if (blMult < 1) {
      /* 呪われた穴掘りの杖を壊した：周囲8方向を壊せる壁で囲む（敵がいたらダメージのみ） */
      _applyCenterFloorItems("dig", _floorItemsAt(dg, cx, cy));
      if (floorChanged()) return;
      let walled = 0;
      for (const [adx, ady] of _BW_DIRS) {
        const wx = cx + adx, wy = cy + ady;
        if (wx >= 0 && wx < MW && wy >= 0 && wy < MH) {
          const _mon = monsterAt(dg, wx, wy);
          if (_mon) {
            installMonsterHpHook(_mon);
            wakeIfDormant(_mon, ml);
            if (monEffectiveMagicImmune(_mon)) {
              ml.push(`魔法は${_mon.name}に効かない！`);
            } else if (!consumeBarrier(_mon, ml)) {
              const _dmg = _breakMagicDamage(rng(5, 15), _mon);
              _mon.hp -= _dmg;
              resolveParalysisHit(_mon, ml);
              ml.push(`壁の魔法が${_mon.name}に${_dmg}ダメージ！`);
              if (_mon.hp <= 0) {
                _defeat(_mon);
              } else {
                triggerMushroomCounterSpore(_mon, dg, p, ml);
                if (_mon.type === "shopkeeper") {
                  if (killerMon) beginNpcRetaliation(_mon, killerMon, ml);
                  else if (sourceIsPlayer && p) markShopkeeperHostileToPlayer(_mon, dg, p, ml);
                }
              }
            }
          } else if (dg.map[wy][wx] === T.FLOOR) {
            dg.map[wy][wx] = T.BWALL;
            const _digBPc = dg.pentacles?.find(pc => pc.x === wx && pc.y === wy);
            if (_digBPc) { dg.pentacles = dg.pentacles.filter(pc => pc !== _digBPc); ml.push(`壁が${_digBPc.name}を押し潰した！`); }
            walled++;
          }
        }
      }
      ml.push(walled > 0 ? "壊せる壁に囲まれた！【呪】" : "杖が壊れたが何も起こらなかった。【呪】");
      return;
    }
    ml.push("穴掘りの杖が壊れた！");
    _damageWandBreakCenter(dg, p, cx, cy, rng(8, 15), "穴掘りの杖の自壊爆発により", ml, luFn, "穴掘りの杖の", sageContext);
    if (floorChanged()) return;
    for (const [adx, ady] of _BW_DIRS) {
      const wx = cx + adx, wy = cy + ady;
      if (wx > 0 && wx < MW - 1 && wy > 0 && wy < MH - 1 && (dg.map[wy][wx] === T.WALL || dg.map[wy][wx] === T.BWALL)) {
        const _wi2 = dg.items.find(i => i.x === wx && i.y === wy && i.wallEmbedded);
        if (_wi2) uncoverWallEmbeddedItem(_wi2, dg);
        dg.map[wy][wx] = T.FLOOR;
      }
    }
    if (!_createWandPitfall(dg, cx, cy, p, ml, sageContext.nameFn)) {
      _applyCenterFloorItems("dig", _floorItemsAt(dg, cx, cy));
    }
    return;
  }
  if (eff === "soften") {
    if (blMult < 1) {
      /* 呪われた軟化の杖を壊した：周囲8方向を壊せる壁で囲む（呪われた穴掘りと同一挙動） */
      _applyCenterFloorItems("soften", _floorItemsAt(dg, cx, cy));
      if (floorChanged()) return;
      let _sfcWalled = 0;
      for (const [adx, ady] of _BW_DIRS) {
        const wx = cx + adx, wy = cy + ady;
        if (wx >= 0 && wx < MW && wy >= 0 && wy < MH) {
          const _mon = monsterAt(dg, wx, wy);
          if (_mon) {
            installMonsterHpHook(_mon);
            wakeIfDormant(_mon, ml);
            if (monEffectiveMagicImmune(_mon)) {
              ml.push(`魔法は${_mon.name}に効かない！`);
            } else if (!consumeBarrier(_mon, ml)) {
              const _dmg = _breakMagicDamage(rng(5, 15), _mon);
              _mon.hp -= _dmg;
              resolveParalysisHit(_mon, ml);
              ml.push(`壁の魔法が${_mon.name}に${_dmg}ダメージ！`);
              if (_mon.hp <= 0) {
                _defeat(_mon);
              } else {
                triggerMushroomCounterSpore(_mon, dg, p, ml);
                if (_mon.type === "shopkeeper") {
                  if (killerMon) beginNpcRetaliation(_mon, killerMon, ml);
                  else if (sourceIsPlayer && p) markShopkeeperHostileToPlayer(_mon, dg, p, ml);
                }
              }
            }
          } else if (dg.map[wy][wx] === T.FLOOR) {
            dg.map[wy][wx] = T.BWALL;
            const _sfcPc = dg.pentacles?.find(pc => pc.x === wx && pc.y === wy);
            if (_sfcPc) { dg.pentacles = dg.pentacles.filter(pc => pc !== _sfcPc); ml.push(`壁が${_sfcPc.name}を押し潰した！`); }
            _sfcWalled++;
          }
        }
      }
      ml.push(_sfcWalled > 0 ? "壊せる壁に囲まれた！【呪】" : "杖が壊れたが何も起こらなかった。【呪】");
      return;
    }
    /* 通常/祝福：中心の防御半減＋落とし穴＋周囲に軟化効果（壁は食料に変化） */
    if (!_pitfallBlockedAt(dg, cx, cy)) {
      _dropWandPitfallItemsToNextFloor(dg, cx, cy, ml, sageContext.nameFn);
    }
    const _sfcCenterItems = _floorItemsAt(dg, cx, cy);
    const _sfcEnt = _centerWandTarget(dg, cx, cy, p);
    if (_sfcEnt?.kind === "player") {
      if (!consumeBarrier(p, ml) && !isStatusImmune(p, ml)) {
        const _ds = statusTurns("defSoftened", { kind: "player", blessed: blMult > 1 });
        p.defSoftenedTurns = (p.defSoftenedTurns || 0) + _ds;
        ml.push(`軟化の杖が壊れた！防御力が半減した！(${_ds}ターン)`);
      }
    } else if (_sfcEnt?.kind === "monster") {
      _applyBreakEffect("soften", "monster", _sfcEnt.t, 0, 0);
      ml.push("軟化の杖が壊れた！");
    } else if (_sfcEnt?.kind === "statue") {
      _applyBreakEffect("soften", "statue", _sfcEnt.t, 0, 0);
      ml.push("軟化の杖が壊れた！");
    } else if (_sfcEnt?.kind === "gacha" || _sfcEnt?.kind === "altar") {
      _applyBreakEffect("soften", _sfcEnt.kind, _sfcEnt.t, 0, 0);
      ml.push("軟化の杖が壊れた！");
    } else {
      ml.push("軟化の杖が壊れた！");
    }
    if (floorChanged()) return;
    if (!_createWandPitfall(dg, cx, cy, p, ml, sageContext.nameFn)) {
      _applyCenterFloorItems("soften", _sfcCenterItems, _sfcEnt?.kind === "item" ? _sfcEnt.t : null);
    }
    if (floorChanged()) return;
    for (const [adx, ady] of _BW_DIRS) {
      if (floorChanged()) return;
      const ax = cx + adx, ay = cy + ady;
      if (ax < 0 || ax >= MW || ay < 0 || ay >= MH) continue;
      /* 壁（最外周を除く）→ 食料に変化 */
      if ((dg.map[ay][ax] === T.WALL || dg.map[ay][ax] === T.BWALL) &&
          ax > 0 && ax < MW - 1 && ay > 0 && ay < MH - 1) {
        const _sfbFood = { ...genFood(), id: uid(), x: ax, y: ay };
        dg.map[ay][ax] = T.FLOOR;
        maybeDisguiseGeneratedItem(_sfbFood, dg, p);
        dg.items.push(_sfbFood);
        ml.push(`壁が溶けて${_sfbFood.name}が現れた！`);
        continue;
      }
      if (p.x === ax && p.y === ay) {
        _applyBreakEffect("soften", "player", p, adx, ady);
        for (const _sfbFootItem of _floorItemsAt(dg, ax, ay)) {
          _applyBreakEffect("soften", "item", _sfbFootItem, adx, ady);
        }
        continue;
      }
      const _sfbMon = monsterAt(dg, ax, ay);
      if (_sfbMon) { _applyBreakEffect("soften", "monster", _sfbMon, adx, ady); continue; }
      const _sfbIt = itemAt(dg, ax, ay);
      if (_sfbIt) { _applyBreakEffect("soften", "item", _sfbIt, adx, ady); continue; }
      const _sfbTrap = dg.traps.find(t2 => t2.x === ax && t2.y === ay);
      if (_sfbTrap) { _sfbTrap.revealed = true; trackTrap(_sfbTrap); _applyBreakEffect("soften", "trap", _sfbTrap, adx, ady); continue; }
      const _sfbBb = dg.bigboxes?.find(b => b.x === ax && b.y === ay);
      if (_sfbBb) { _applyBreakEffect("soften", "bigbox", _sfbBb, adx, ady); continue; }
      const _sfbGacha = dg.gachaMachines?.find(g => g.x === ax && g.y === ay);
      if (_sfbGacha) { _applyBreakEffect("soften", "gacha", _sfbGacha, adx, ady); continue; }
      const _sfbAltar = dg.altars?.find(a => a.x === ax && a.y === ay);
      if (_sfbAltar) { _applyBreakEffect("soften", "altar", _sfbAltar, adx, ady); continue; }
      const _sfbSt = statueAt(dg, ax, ay);
      if (_sfbSt) _applyBreakEffect("soften", "statue", _sfbSt, adx, ady);
    }
    return;
  }
  const newIceTargets = eff === "ice_wand" ? (sageContext.newIceTargets ?? new Set()) : null;
  if (newIceTargets) {
    let frozenCount = 0;
    for (const [adx, ady] of [[0, 0], ..._BW_DIRS]) {
      const wx = cx + adx, wy = cy + ady;
      if (wx < 0 || wx >= MW || wy < 0 || wy >= MH) continue;
      if (freezeWaterTile(dg, wx, wy, ml, sageContext.nameFn, { player: p, newTargets: newIceTargets, summarize: true })) frozenCount++;
    }
    if (frozenCount > 0) ml.push(`周囲${frozenCount}マスの水や泉が凍りついた！`);
  }
  if (eff === "warp") {
    const _warpCenterItems = _floorItemsAt(dg, cx, cy);
    const _wCenter = _centerWandTarget(dg, cx, cy, p);
    if (_wCenter) _applyBreakEffect(eff, _wCenter.kind, _wCenter.t, 0, 0);
    if (floorChanged()) return;
    _applyCenterFloorItems(eff, _warpCenterItems, _wCenter?.kind === "item" ? _wCenter.t : null);
    if (floorChanged()) return;
    for (const { kind, t } of _collectBreakAdjacentTargets(dg, cx, cy, p)) {
      _applyBreakEffect(eff, kind, t, 0, 0);
    }
    return;
  }
  /* 体力交換の杖：壊すと隣接する中で最もHPが高いモンスターとHP交換 */
  if (eff === "vitality_swap") {
    let _vsbMax = null;
    for (const [adx, ady] of _BW_DIRS) {
      const ax = cx + adx, ay = cy + ady;
      if (ax < 0 || ax >= MW || ay < 0 || ay >= MH) continue;
      const _bm = monsterAt(dg, ax, ay);
      if (_bm && (!_vsbMax || _bm.hp > _vsbMax.hp)) _vsbMax = _bm;
    }
    if (_vsbMax) {
      _applyBreakEffect(eff, "monster", _vsbMax, 0, 0);
    } else {
      ml.push("杖が壊れたが周囲にモンスターがいなかった。");
    }
    return;
  }
  if (eff === "sage") {
    const _sageCenterItems = _floorItemsAt(dg, cx, cy);
    const _sageCenter = _centerWandTarget(dg, cx, cy, p);
    if (_sageCenter) _applySageBreakEffect(_sageCenter.kind, _sageCenter.t, dg, p, ml, sageContext);
    for (const item of _sageCenterItems) {
      if (item !== _sageCenter?.t && dg.items?.includes(item)) {
        _applySageBreakEffect("item", item, dg, p, ml, sageContext);
      }
    }
    for (const { kind, t } of _collectBreakAdjacentTargets(dg, cx, cy, p)) {
      _applySageBreakEffect(kind, t, dg, p, ml, sageContext);
    }
    return;
  }
  const rd = pick(_BW_DIRS);
  const _centerItems = _floorItemsAt(dg, cx, cy, newIceTargets);
  const _defCenter = _centerWandTarget(dg, cx, cy, p, newIceTargets);
  if (_defCenter) _applyBreakEffect(eff, _defCenter.kind, _defCenter.t, rd[0], rd[1]);
  if (floorChanged()) return;
  _applyCenterFloorItems(eff, _centerItems, _defCenter?.kind === "item" ? _defCenter.t : null, rd[0], rd[1]);
  if (floorChanged()) return;
  const targets = _collectBreakAdjacentTargets(dg, cx, cy, p, newIceTargets);
  const _footBb = dg.bigboxes?.find(b => b.x === cx && b.y === cy);
  if (_footBb && !_defCenter) targets.push({ kind:"bigbox", t:_footBb, dx:rd[0], dy:rd[1] });
  for (const { kind, t, dx, dy } of targets) {
    if (floorChanged()) return;
    _applyBreakEffect(eff, kind, t, dx, dy);
  }
}

setWandBreakEffectHandler(triggerWandBreakEffect);
