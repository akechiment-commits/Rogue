import { monsterOccupiesCell, monsterBodySize, monsterBodyCells, monsterBodiesOverlap, monsterAreaTargets, canPlaceMonsterBody } from "./monsterGeometry.js";
import { setPlayerHpForFixedEffect, setPlayerHpForCapacityChange, rng, pick, uid, clamp, MW, MH, FARCAST_RANGE, T, TI, DRO, removeFloorItem, destroyItemMimicFloorItem, ensureItemMimicFloorItems, revealDisguisedItemMimic, monsterAt, itemAt, removeMonster, getShops, hasAbility, rollArmorDodge, rollAntiSteal, hasGravityPentacle, hasCursedGravityPentacle, consumeBarrier, clampDmgFixed, shuffle, randomTeleportDest, randomPlayerTeleportDest, isPlayerTeleportCellUnoccupied, getDodgePentacleMode, isEvasionDisabledByStatus, calcAtkDefDmg, stepProjectile, traceProjectilePath, playerHpEffectLabel, playerDopingMultiplier, applyMonsterDopingStats, resolveRuntimeSpawnPoolFloor, calcPlayerDefense, countEquippedRings, rewindNextExp } from './utils.js';
import { ensureSynthMonsterBox, boostSynthMonster, absorbGelCubeProjectile } from './synthMonster.js';
import { adjustMonsterPermanentStat, checkMonsterEvasion } from './utils.js';
import { materializeFakeStair, tryBreakStatueAt, hitStatueWithAction } from './fixtures.js';
import { findFixedPortalPair, statueAt } from './fixtureQueries.js';
import { releaseInvalidCapture } from './captureRules.js';
import { stageBigbox, trackItem, trackMonster, trackTrap } from './DiscoveryTracker.js';
import {
  getMonsterCatalog,
  findMonsterRoom as findRoom,
  pickTransformMonsterDef,
  applyMonsterTransformation,
  pickMonsterDef,
  makeMonsterFromBase,
  monLevelDown,
  monLevelUp,
  monsterFireDamageLabel as monFireDmgLabel,
  resolveMonsterBolt as _resolveBolt,
  scaleMonsterFireDamage as scaleMonFireDmg,
  spawnMonsters,
  wakeIfDormant,
  triggerMushroomCounterSpore,
} from './monsterRuntime.js';
import { pushAnim, pushLightningAnim, pushExplosionAnim, pushSplashAnim, pushHealAnim, pushItemArcAnim, pushItemFlyAnim, pushPlayerTeleportAnim, pushPlayerKnockbackAnim } from './animEvents.js';
import {
  LOOT_LUCK, LOOT_UNIFORM_CHANCE, MONSTER_RANDOM_DROP_RATE, RARITY_ORDER, RARITY_RANK, RARITY_WEIGHT,
  isRarityAtLeast, monsterRandomDropChance, pickByWeight, pickLootFromPool, pickWeighted, rarityAtLeast,
} from './lootRules.js';
import { lootAllowedInDungeon, lootPoolForDungeon, trapAllowedInDungeon } from "./dungeonContent.js";
import { ordinaryFloorGoldRange } from "./springRules.js";
import { BOSS_RANDOM_DROP_COUNT, BOSS_UNIQUE_DROP_RULES } from "./bossDropRules.js";
import { BB_TYPES, TRAPS } from "./dungeonCatalog.js";
import { canActivateTrap, claimTrapActivation, trapHitsOccupantDirectly } from "./trapActivationTurn.js";
export { BB_TYPES, TRAPS } from "./dungeonCatalog.js";
import { isStatusImmune, statusResultMessage, statusTurns, monsterStatusTurns, PERMANENT_TURNS, isPermanentTurns, applyMonsterParalyze, applyPlayerParalyze, applyPlayerConfusion, resolveParalysisHit, applyMonsterDarkness, applyMonsterBewitch, applyPlayerPoison, applyYabaiPoison, clearPlayerPoison, clearStatusEffectsOnHpZero, applyAttackSeal, installMonsterHpHook } from './statusDuration.js';
import { isYogurtImmune } from './statusImmunity.js';
import { DEFAULT_SPRING_CAPACITY, rollWishChance, goldCoinEjectChance, SPRING_EJECT_CANDIDATES } from "./springRules.js";
import {
  monEffectiveMagicImmune, monReflectsProjectiles, monReflectsMagic, monEffectiveFloat, monEffectiveWaterWalker, monScaleOutgoingDamage, monHasFlameMantle,
  monEffectiveFixedDamageOnly, monSubmergesProjectiles, monHasElementWeakness, monElementDamageMultiplier,
} from './monTraits.js';
import { pl } from './playerLabel.js';
import { isRevivalSuppressedAt, REVIVAL_SUPPRESS_MSG } from './revivalRules.js';
import { isWanderingNpc } from './wanderingAdventurer.js';
import { TIME_BOMB_BLAST_RADIUS } from './timeBombWarnings.js';
import { beginNpcRetaliation, clearNpcRetaliation } from "./npcRetaliation.js";
import { isFloorOccupancyBlocked } from './floorObjectPlacement.js';
import { clearArmorBreathBuff, clearDiamondWeaponBuff } from './monsterBuffs.js';
import { interruptPlayerSleep, applyPlayerVomit } from './turnUpkeep.js';
import { ACTION_TIME_BASE, grantPlayerHaste, hasteDurationLabel, playerHasteStage, worldTickDamageTurnForCurrentAction } from './actionClock.js';
import { isMpRecoveryBlocked, mpRecoveryBlockTurns } from './mpRules.js';
import { isGachaMachine, isInsideGachaShop, pickGachaTemplate, drawFromGachaBox } from './gachaRules.js';
import { convertToIceCream } from './iceCreamData.js';
import { adjustPlayerBaseMaxHp, replacePlayerRings, unequipPlayerItem } from './equipmentEffects.js';
import { blockLargeMonsterStatus, startLargeMonsterStatusCooldown } from './largeMonsterStatus.js';
import { blockLargeMonsterDamage, withLargeMonsterDamageEvent, newDamageEventToken } from './largeMonsterDamage.js';
import { applySakeEffect } from './intoxication.js';
import { formatEquipmentPlusChange } from './inventoryLabel.js';

export { ICE_CREAM_EFFECT_DESCRIPTION, ICE_CREAM_FLAVORS } from './iceCreamData.js';
export { clearNpcRetaliation };

export {
  LOOT_LUCK, LOOT_UNIFORM_CHANCE, MONSTER_RANDOM_DROP_RATE, RARITY_ORDER, RARITY_RANK, RARITY_WEIGHT,
  isRarityAtLeast, monsterRandomDropChance, pickLootFromPool, pickWeighted, rarityAtLeast,
} from './lootRules.js';

export function getFixtureItemDeps() {
  return {
    traps: TRAPS,
    items: ITEMS,
    wands: WANDS,
    pickTrap,
    pickLootFromPool,
    resolveItemName,
    trapAllowedInDungeon,
    penInitialCharges,
    rollGeneratedWandCharges,
    applyGeneratedRingPlus,
    randPotCapacity,
    genFood,
    maybeDisguiseGeneratedItem,
    revealHitokuibakoOnItemChange,
  };
}

/* ポータルの魔方陣の別フロア参照（Game.jsx から getter を登録） */
let _portalFloorsGetter = () => null;
export function setPortalFloorsGetter(fn) { _portalFloorsGetter = fn; }

/* 未識別の罠などが種別識別セットに触るための getter（Game.jsx から登録） */
let _trapIdentGetter = () => null;
export function setTrapIdentGetter(fn) { _trapIdentGetter = fn; }
export function getTrapIdentSet() { return _trapIdentGetter?.() || null; }

/* 全識別ダンジョンでは、冒険中に新しく生成・落下したアイテムも
   床に置かれた時点で祝呪と使用回数まで判明させる。 */
export function markItemIdentifiedForDungeon(item, dg) {
  if (item && dg?.allBcKnown) {
    item.fullIdent = true;
    item.bcKnown = true;
  }
  return item;
}

export function setDungeonAllBcKnown(dg, allBcKnown) {
  if (!dg) return dg;
  dg.allBcKnown = !!allBcKnown;
  if (dg.allBcKnown) {
    (dg.items || []).forEach(item => markItemIdentifiedForDungeon(item, dg));
    (dg.waterItems || []).forEach(wi => markItemIdentifiedForDungeon(wi.item, dg));
    (dg.merchantShops || []).forEach(shop => {
      (shop.stock || []).forEach(item => markItemIdentifiedForDungeon(item, dg));
    });
  }
  return dg;
}

/* ポータル着地時の転送ヘルパー：成功時は placeItemAt の結果、対象なし/失敗時は null */
function _tryItemPortalWarp(dg, portal, item, ml, ft, dep, p) {
  /* 固定転送：ペアのみ（ペンポータルと非接続） */
  if (portal.kind === "fixed_portal") {
    const _pair = findFixedPortalPair(dg, portal);
    if (!_pair) return null;
    if (dg.monsters?.some(m => monsterOccupiesCell(m, _pair.x, _pair.y))) return null;
    ml.push(`${resolveItemName(item)}が${portal.name}に吸い込まれて対の転送陣から出てきた！`);
    return placeItemAt(dg, _pair.x, _pair.y, item, ml, ft, dep + 1, p, _pair.x, _pair.y, true);
  }
  if (portal.cursed) {
    const _rd = randomTeleportDest(dg, portal.x, portal.y);
    if (_rd) {
      ml.push(`${resolveItemName(item)}が${portal.name}に飲み込まれて飛んだ！【呪】`);
      return placeItemAt(dg, _rd.x, _rd.y, item, ml, ft, dep + 1, p, _rd.x, _rd.y, true);
    }
    return null;
  }
  const _hasGoal = p?.inventory?.some(i => i.type === "goal");
  const _cycle = [{ portal, dg, depth: portal.floor }];
  for (const _pc of dg.pentacles) {
    if (_pc !== portal && _pc.kind === "portal" && !_pc.cursed && !_pc.fixed) {
      _cycle.push({ portal: _pc, dg, depth: portal.floor });
    }
  }
  const _allFloors = _portalFloorsGetter();
  if (!_hasGoal && _allFloors) {
    for (const [_dStr, _fdg] of Object.entries(_allFloors)) {
      if (!_fdg.pentacles) continue;
      for (const _pc of _fdg.pentacles) {
        if (_pc.kind !== "portal" || _pc.cursed || _pc.fixed || _pc.kind === "fixed_portal") continue;
        if (!(portal.blessed && _pc.blessed)) continue;
        _cycle.push({ portal: _pc, dg: _fdg, depth: parseInt(_dStr) });
      }
    }
  }
  if (_cycle.length < 2) return null;
  _cycle.sort((a, b) => (a.portal.drawOrder || 0) - (b.portal.drawOrder || 0));
  const _idx = _cycle.findIndex(e => e.portal === portal);
  for (let _off = 1; _off < _cycle.length; _off++) {
    const _next = _cycle[(_idx + _off) % _cycle.length];
    if (_next.dg.monsters?.some(m => monsterOccupiesCell(m, _next.portal.x, _next.portal.y))) continue;
    const _crossFloor = _next.dg !== dg;
    ml.push(_crossFloor
      ? `${resolveItemName(item)}が${portal.name}に吸い込まれて地下${_next.depth}階の${_next.portal.name}から出てきた！`
      : `${resolveItemName(item)}が${portal.name}に吸い込まれて${_next.portal.name}から出てきた！`);
    return placeItemAt(_next.dg, _next.portal.x, _next.portal.y, item, ml, ft, dep + 1, p, _next.portal.x, _next.portal.y, true);
  }
  return null;
}
import {
  RAW_FOODS, COOKED_FOODS_SAVORY, COOKED_FOODS_SWEET, COOKED_FOODS,
  FOOD_CAT_MAP, POT_CAT_BONUS, foodMatchesPotCategory,
  RAW_SIZES, COOKED_SIZES, FOOD_EFFECTS, FOOD_DESCS,
} from './foodData.js';
import { FOOD_DESCRIPTIONS } from './foodDescriptions.js';
export { RAW_FOODS, COOKED_FOODS_SAVORY, COOKED_FOODS_SWEET, COOKED_FOODS, RAW_SIZES, COOKED_SIZES, FOOD_EFFECTS, FOOD_DESCS, FOOD_DESCRIPTIONS };

function _foodDescription(item) {
  const baseDescription = item?._foodBase ? FOOD_DESCRIPTIONS[item._foodBase] : null;
  const effectDescription = item?.effect ? FOOD_DESCS[item.effect] : null;
  return [baseDescription, effectDescription].filter(Boolean).join("\n") || item?.desc || "";
}

/* wands.js に分離した関数を re-export（既存の import 元を維持） */
let _wandBreakEffectHandler = null;
export function setWandBreakEffectHandler(handler) {
  _wandBreakEffectHandler = handler;
}

function _triggerWandBreakEffect(...args) {
  if (!_wandBreakEffectHandler) {
    throw new Error("杖破壊効果のhandlerが未登録です");
  }
  return _wandBreakEffectHandler(...args);
}

/* ===== 状態異常防止チェックヘルパー ===== */
export { isStatusImmune } from "./statusDuration.js";

/** ボスに即死系の環境効果を当てたときの代替ダメージ（爆発と同じ現在HPの1/4）。 */
export function bossInstantDeathDamage(mon) {
  if (!mon?.isBoss || !(mon.hp > 0)) return 0;
  return Math.max(1, Math.floor(mon.hp / 4));
}

/**
 * プレイヤーへの状態異常を防ぐ（statusImmune → 防具耐性）。
 * @returns {boolean} true = 防いだ
 */
export function blockPlayerStatus(p, ml, { proofAbility = null, proofMsg = null } = {}) {
  if (!p) return false;
  if (isStatusImmune(p, ml)) return true;
  if (proofAbility && hasAbility(p.armor, proofAbility)) {
    if (ml) ml.push(proofMsg || "しかし防具が防いだ！");
    return true;
  }
  return false;
}

/* ===== 金縛り弱体/解除ヘルパー ===== */
export function weakenOrClearParalysis(mon, ml) {
  return resolveParalysisHit(mon, ml);
}

/** 命中前の弱体化と、その命中によるHP変化を1回の被弾として確定する。 */
export function withParalysisHit(mon, ml, hit) {
  if (!mon) return hit();
  if (mon._inParalysisHit) return hit();
  const wasParalyzed = !!mon.paralyzed;
  weakenOrClearParalysis(mon, ml);
  mon._inParalysisHit = (mon._inParalysisHit || 0) + 1;
  try {
    return hit();
  } finally {
    if (mon._inParalysisHit > 1) mon._inParalysisHit--;
    else delete mon._inParalysisHit;
    if (wasParalyzed && mon.paralyzed) mon._paralyzeHp = mon.hp;
  }
}

/* ===== PITFALL BAG ===== */
/* Game.jsx が setPitfallBag でセットしておくと、落とし穴発動時に
   落下したアイテム/モンスターをここに蓄積し、後で次の階に配置する */
let _pitfallBag = null;
export function setPitfallBag(bag) { _pitfallBag = bag; }
export function clearPitfallBag() { _pitfallBag = null; }
export function addPitfallBagEntry(entry) {
  if (!_pitfallBag || !entry?.entity) return false;
  _pitfallBag.push(entry);
  return true;
}

export function applyFallImpactDamage(p, ml, deathCause, messagePrefix) {
  if (!p) return 0;
  const damage = rng(1, 5);
  p.deathCause = deathCause;
  p.hp -= damage;
  ml.push(`${messagePrefix}${damage}ダメージ！`);
  interruptPlayerSleep(p, ml);
  resolveParalysisHit(p, ml);
  return damage;
}

/* ===== ITEM TILES ===== */
export const ITEM_TILES = {
  potion_heal: 16, potion_big: 17, scroll: 18, food: 19, food_icecream: 209,
  weapon: 20, armor: 21, gold: 22, arrow: 23, wand: 24,
};

/* ===== UNIDENTIFIED SYSTEM ===== */
const _FAKE = {
  potion: ["赤い薬","青い薬","緑の薬","黄色い薬","紫の薬","白い薬","黒い薬",
           "透明な薬","橙の薬","桃色の薬","茶色い薬","銀色の薬","金色の薬",
           "水色の薬","薄紫の薬","灰色の薬","焦げ茶の薬","深紅の薬","緑青色の薬",
           "青緑の薬","黄緑の薬","藍色の薬","乳白色の薬","淡桃色の薬","濃紺の薬",
           "琥珀色の薬","真珠色の薬","虹色の薬","斑模様の薬","縞模様の薬","泡立つ薬",
           "香る薬","濁った薬"],
  scroll: ["渦巻き文字の巻物","点描の巻物","格子模様の巻物","縦縞の巻物",
           "古代文字の巻物","記号の巻物","逆文字の巻物","波模様の巻物",
           "星模様の巻物","魚拓の巻物","幾何学模様の巻物","解読不能の巻物",
           "赤い印の巻物","青い印の巻物","黒い印の巻物","白い印の巻物","金文字の巻物",
           "銀文字の巻物","破れた巻物","焦げた巻物","折れた巻物",
           "古びた巻物","真新しい巻物","半透明の巻物","光る巻物","くすんだ巻物",
           "細字の巻物","太字の巻物","二重線の巻物","三重線の巻物","円環模様の巻物",
           "三角模様の巻物","四角模様の巻物","月模様の巻物","太陽模様の巻物","星座模様の巻物",
           "花模様の巻物","葉模様の巻物","波線の巻物","螺旋模様の巻物","点線の巻物",
           "斜線の巻物","網目模様の巻物","刺繍模様の巻物","暗号文の巻物","象形文字の巻物",
           "鏡文字の巻物","欠けた文字の巻物","意味不明な文字の巻物"],
  wand:   ["カシの杖","バオバブの杖","ヒノキの杖","カエデの杖","マホガニーの杖",
           "ケヤキの杖","ブナの杖","クスノキの杖","ポプラの杖","イチョウの杖",
           "シラカバの杖","クリの杖","ナラの杖","スギの杖","ヤナギの杖",
           "トネリコの杖","サクラの杖","モミの杖","ヒバの杖","クヌギの杖",
           "カシワの杖","ヤマザクラの杖","モクセイの杖","ツバキの杖","アカマツの杖",
           "クロマツの杖","イヌマキの杖","ヒイラギの杖","サワラの杖","ハンノキの杖",
           "クルミの杖","ホオノキの杖","ヤマブキの杖","ツツジの杖","レンゲの杖",
           "スイレンの杖","フジの杖","アジサイの杖","ススキの杖","ヨモギの杖",
           "ハスの杖","カリンの杖","ビワの杖","ナツメの杖","ヤシの杖","カカオの杖"],
  pen:    ["朱色のペン","群青のペン","黄金のペン","翠色のペン","銀色のペン",
           "深紅のペン","琥珀のペン","碧色のペン","紫紺のペン","白銀のペン",
           "漆黒のペン","橙色のペン","茶色いペン","空色のペン","紺色のペン",
           "薔薇色のペン","苔色のペン","青磁色のペン","朱砂色のペン","瑠璃色のペン",
           "翡翠色のペン","珊瑚色のペン","菫色のペン","藤色のペン","山吹色のペン",
           "若草色のペン","群緑色のペン","灰桜色のペン","鳩羽色のペン","鉄紺色のペン",
           "葡萄色のペン","蘇芳色のペン","薄墨色のペン","生成り色のペン","鼠色のペン",
           "焦茶色のペン","乳白色のペン","虹色のペン"],
  pot:    ["丸い壺","四角い壺","細長い壺","平たい壺","瓢箪型の壺","古い壺",
           "新しい壺","大きな壺","小さな壺","模様入りの壺","光沢のある壺",
           "素焼きの壺","裂けた壺","青磁の壺","白磁の壺","赤銅の壺","黒陶の壺",
           "青銅の壺","鉄製の壺","木製の壺","石造りの壺","ガラスの壺","水玉模様の壺",
           "花柄の壺","葉柄の壺","星柄の壺","月柄の壺","太陽柄の壺","縞模様の壺",
           "斑点模様の壺","ひび割れた壺","蓋付きの壺","取っ手付きの壺","二重蓋の壺",
           "細口の壺","広口の壺","浅い壺","深い壺","重たい壺","軽い壺",
           "冷たい壺","温かい壺","湿った壺","乾いた壺","煙る壺","香る壺",
           "光る模様の壺",
           "透明な壺","黒い壺","白い壺","赤い壺","青い壺","緑の壺","紫の壺",
           "金色の壺","銀色の壺","虹色の壺"],
  spellbook: ["赤い表紙の魔法書","青い表紙の魔法書","黄色い表紙の魔法書","緑の表紙の魔法書",
              "黒い表紙の魔法書","白い表紙の魔法書","紫の表紙の魔法書","橙色の表紙の魔法書",
              "金色の表紙の魔法書","銀色の表紙の魔法書","茶色い表紙の魔法書",
              "灰色の表紙の魔法書","桃色の表紙の魔法書","水色の表紙の魔法書",
              "深緑の表紙の魔法書","紺色の表紙の魔法書","真紅の表紙の魔法書",
              "赤い革装丁の魔法書","青い革装丁の魔法書","黒い革装丁の魔法書","白い革装丁の魔法書",
              "木の表紙の魔法書","金属の表紙の魔法書","透明な表紙の魔法書","ひび割れた表紙の魔法書",
              "刺繍入りの表紙の魔法書","紋章入りの表紙の魔法書","星柄の表紙の魔法書","月柄の表紙の魔法書",
              "古びた表紙の魔法書","真新しい表紙の魔法書","厚い表紙の魔法書","薄い表紙の魔法書",
              "鍵付きの表紙の魔法書"],
  ring:   ["銀色の指輪","金色の指輪","銅の指輪","鉄の指輪","宝石のついた指輪",
           "古びた指輪","光る指輪","曲がった指輪","彫刻のある指輪","紋章のある指輪",
           "太い指輪","細い指輪","黒い指輪","白い指輪","緑色の指輪",
           "赤い指輪","青い指輪","紫の指輪","木の指輪","石の指輪","骨の指輪",
           "翡翠の指輪","瑠璃の指輪","水晶の指輪","黒曜石の指輪","真珠の指輪","琥珀の指輪",
           "珊瑚の指輪","銀細工の指輪","金細工の指輪","銅細工の指輪","鉄細工の指輪",
           "花形の指輪","星形の指輪","月形の指輪","太陽形の指輪","蛇の指輪","竜の指輪",
           "狼の指輪","鳥の指輪","猫の指輪","蝶の指輪","蔦模様の指輪","花模様の指輪",
           "波模様の指輪","炎模様の指輪","氷模様の指輪","風模様の指輪","古代文字の指輪",
           "呪文刻印の指輪","欠けた指輪","ねじれた指輪","二重の指輪","細身の指輪"],
};

/* ガイド生成・テストからも参照する未識別名プール */
export const UNIDENTIFIED_NAME_POOLS = _FAKE;

export function getIdentKey(it) {
  if (!it) return null;
  if (it.type === 'potion') return `p:${it.effect}`;
  if (it.type === 'scroll' && it.effect !== 'blank') return `s:${it.effect}`;
  if (it.type === 'wand') return `w:${it.effect}`;
  if (it.type === 'pen') return `n:${it.effect}`;
  if (it.type === 'pot') return `o:${it.potEffect}`;
  if (it.type === 'spellbook' && it.spell) return `b:${it.spell}`;
  if (it.type === 'ring') return `r:${it.effect}`;
  return null;
}

/**
 * プレイヤー向けアイテム表示名。未識別は偽名。
 * nameFn があれば優先、なければ Game が登録する __rogueItemNameFn を使う。
 * （fixtures 等の循環 import 回避用）
 */
export function resolveItemName(it, nameFn = null) {
  if (!it) return "?";
  if (typeof nameFn === "function") {
    try { return nameFn(it); } catch (_) { /* fall through */ }
  }
  if (typeof globalThis !== "undefined" && typeof globalThis.__rogueItemNameFn === "function") {
    try { return globalThis.__rogueItemNameFn(it); } catch (_) { /* fall through */ }
  }
  if (it?._hitokuibako?.identified) {
    return it._hitokuibako.name || "ひとくいばこ";
  }
  if (it.type === "gold_nugget") {
    return it.fullIdent || it.bcKnown ? (it.isFake ? "偽物の金塊" : "金塊") : "金塊";
  }
  return it.name || "?";
}

/**
 * 売却の巻物の結果メッセージ。未識別アイテムは、確定処理で識別状態を
 * 変える前に渡された表示名解決関数で表示する。
 */
export function formatSoldItemMessage(item, earned, blessed = false, cursed = false, nameFn = null) {
  const name = resolveItemName(item, nameFn);
  if (blessed) return `${name}を${earned}Gで換金した！（2倍）【祝】`;
  if (cursed) return `${name}を${earned}Gで換金した…（半額）【呪】`;
  return `${name}を${earned}Gで換金した！`;
}

/**
 * 種別の未識別（偽名）はないが、インスタンス単位で祝呪の既知/不明があるタイプ。
 * 武器・防具・食料・金塊は getIdentKey が null でも fullIdent/bcKnown で表示を制御する。
 */
export function isBcInstanceType(it) {
  return !!it && (it.type === "weapon" || it.type === "armor" || it.type === "food" || it.type === "gold_nugget");
}

/** 祝呪（と装備の完全識別）が判明しているか */
export function itemBcKnown(it) {
  return !!(it && (it.fullIdent || it.bcKnown));
}

export function generateBbFakeNames() {
  const shuffled = shuffle([...BB_FAKE_NAMES]);
  const bbFakeNames = {};
  BB_TYPES.forEach((bt, i) => { bbFakeNames[bt.kind] = shuffled[i % shuffled.length]; });
  return bbFakeNames;
}

export function ensureFakeNames(fakeNames = {}, items = null, pots = null, spellbooks = null, rings = null) {
  const result = { ...(fakeNames || {}) };
  const allItems = items || [...ITEMS, ...WANDS];
  const allPots = pots || POTS;
  const allSpellbooks = spellbooks || SPELLBOOKS;
  const allRings = rings || RINGS;

  const assignMissing = (keys, pool) => {
    const used = new Set(Object.values(result));
    const available = pool.filter(n => !used.has(n));
    let poolIdx = 0;
    const shuffledAvailable = shuffle([...(available.length ? available : pool)]);
    for (const k of keys) {
      if (!result[k]) {
        result[k] = shuffledAvailable[poolIdx % shuffledAvailable.length];
        poolIdx++;
      }
    }
  };
  const uniq = (arr) => [...new Set(arr)];
  if (!result['p:water']) result['p:water'] = "透明な薬";
  assignMissing(uniq(allItems.filter(i => i.type === 'potion' && i.effect !== 'water').map(i => `p:${i.effect}`)), _FAKE.potion.filter(n => n !== "透明な薬"));
  assignMissing(uniq(allItems.filter(i => i.type === 'scroll' && i.effect !== 'blank').map(i => `s:${i.effect}`)), _FAKE.scroll);
  assignMissing(uniq(allItems.filter(i => i.type === 'wand').map(i => `w:${i.effect}`)), _FAKE.wand);
  assignMissing(uniq(allItems.filter(i => i.type === 'pen').map(i => `n:${i.effect}`)), _FAKE.pen);
  assignMissing(allPots.map(p => `o:${p.potEffect}`), _FAKE.pot);
  assignMissing(uniq(allSpellbooks.filter(sb => sb.spell).map(sb => `b:${sb.spell}`)), _FAKE.spellbook);
  assignMissing(uniq(allRings.filter(r => r.type === 'ring').map(r => `r:${r.effect}`)), _FAKE.ring);
  return result;
}

export function generateFakeNames(items, pots, spellbooks = [], rings = []) {
  return ensureFakeNames({}, items, pots, spellbooks, rings);
}

/* ===== ITEMS ===== */
/*
 * ────────────────────────────────────────────────────────────────
 * 新しいアイテムを追加する手順:
 *   【薬・巻物】
 *     1. ITEMS配列に { name, type, effect, value?, rarity, weight, sellPrice, desc, tile } を追加
 *     2. applyPotionEffect() の switch(eff) に case "effect名": { ... } を追加
 *        ※ 追加し忘れると console.warn が出て効果が発動しない
 *   【ペン】
 *     1. ITEMS配列に { name:"...のペン", type:"pen", effect, charges:2, ... } を追加
 *     2. Game.jsx のペン効果処理ブロックに effect 名を追加
 *   【杖】
 *     1. WANDS配列に { name, type:"wand", effect, charges, ... } を追加
 *     2. wands.js の applyWandEffect() の switch(eff) に case "effect名": { ... } を追加
 *        ※ 追加し忘れると console.warn が出て効果が発動しない
 *   【壺】
 *     1. POTS配列に { name, type:"pot", potEffect, capacity, ... } を追加
 *     2. applyPotEffect() に potEffect の処理を追加（if チェーン）
 * ────────────────────────────────────────────────────────────────
 */
/** ペンの通常生成時初期回数。ポータルは必要数を確保しやすく通常枠にする。 */
export function penInitialCharges(pen, randomFn = Math.random) {
  if (pen?.effect === "plain" || pen?.rarity === "E") return rng(4, 5, randomFn);
  if (pen?.effect !== "portal" && (pen?.rarity === "A" || pen?.rarity === "B")) return rng(1, 2, randomFn);
  return rng(2, 3, randomFn);
}

/* 金塊は通常のアイテム抽選には混ぜず、壁掘りの追加抽選からだけ出現させる。 */
export const GOLD_NUGGET_T = {
  name: "金塊", type: "gold_nugget", rarity: "S", weight: 0.05, wallDropOnly: true,
  sellPrice: 6000, desc: "鑑定するまで本物かどうか分からない金塊。", tile: 22,
};
export const FAKE_GOLD_NUGGET_T = {
  ...GOLD_NUGGET_T, isFake: true, sellPrice: 10,
};

export const ITEMS = [
  { name:"回復薬",           type:"potion", effect:"heal",      value:30,  rarity:"E", weight:12, sellPrice:100,  desc:"HPを30回復する。祝福：60回復し、睡眠・混乱・鈍足・毒も治る。HP最大時は最大HP+1（祝福+2）。\n呪い：30ダメージ。呪われた薬をアンデッドに投げると回復する。",                                               tile:16 },
  { name:"大回復薬",         type:"potion", effect:"heal_big",  value:60,  rarity:"C", weight:4,  sellPrice:350,  desc:"HPを60回復する。祝福：120回復し、睡眠・混乱・鈍足・毒も治る。HP最大時は最大HP+2（祝福+4）。\n呪い：60ダメージ。呪われた薬をアンデッドに投げると回復する。",                                               tile:17 },
  { name:"超回復薬",         type:"potion", effect:"superheal", value:100, rarity:"B", weight:2,  sellPrice:1200, desc:"HPを100回復する。祝福：200回復し、睡眠・混乱・鈍足・毒も治る。HP最大時は最大HP+3（祝福+6）。\n呪い：100ダメージ。呪われた薬をアンデッドに投げると回復する。", tile:17 },
  { name:"毒薬",             type:"potion", effect:"poison",   value:15, rarity:"D", weight:8,  sellPrice:150,  desc:"飲むと攻撃力が下がり、毒の間は自然回復せず毎ターンHPが減る。\n投げると毒液が飛散する。\n呪い：解毒＋攻撃力回復。", tile:16 },
  { name:"炎の薬",           type:"potion", effect:"fire",     value:50, rarity:"D", weight:8,  sellPrice:180,  desc:"飲むと45〜55の炎ダメージを受ける。祝福：ダメージ2倍。耐火装備で軽減（個別or万能2/3・両方半減）。\n呪い：45〜55回復。\n投げると炎上し周囲にダメージ。", tile:17 },
  { name:"睡眠薬",           type:"potion", effect:"sleep",    value:4,  rarity:"D", weight:8,  sellPrice:150,  desc:"飲むと6ターン眠る。\n投げると命中した敵を眠らせる。",           tile:16 },
  { name:"鈍足の薬",         type:"potion", effect:"slow",     value:0,  rarity:"D", weight:8,  sellPrice:150,  desc:"飲むと10ターン鈍足になる（速度×0.5）。\n投げると命中した敵を鈍足にする。", tile:16 },
  { name:"金縛りの薬",       type:"potion", effect:"paralyze", value:0,  rarity:"D", weight:8,  sellPrice:180,  desc:"飲むと10ターン金縛りになる。\n投げると命中した敵を金縛りにする。", tile:16 },
  { name:"力の薬",           type:"potion", effect:"power",    value:3,  rarity:"B", weight:2,  sellPrice:1500, desc:"飲むと攻撃力+3。\n呪い：攻撃力-3。",           tile:17 },
  { name:"幸運の薬",         type:"potion", effect:"luck",     value:20, rarity:"C", weight:4,  sellPrice:500,  desc:"飲むと20ターン、敵を倒した時に追加ドロップ判定が発生する。\n呪い：不運（20T）。敵はアイテムを落とさない。食べ物には不運。", tile:17 },
  { name:"万能薬",           type:"potion", effect:"panacea", value:0, rarity:"B", weight:2,  sellPrice:2500, desc:"飲むと捕獲・MP回復禁止以外の状態異常を全て治す。", tile:17 },
  { name:"牛乳",             type:"potion", effect:"milk",    value:15, rarity:"D", weight:8,  sellPrice:100,  desc:"飲むと満腹度+15。", tile:16 },
  { name:"ドーピングコンソメスープ", type:"potion", effect:"doping", value:50, rarity:"A", weight:1, sellPrice:3000, desc:"飲むと50ターン攻撃力と防御力が2倍になり、その後50ターン半減する。", tile:17 },
  { name:"酒",               type:"potion", effect:"sake",    value:0,  rarity:"D", weight:8, sellPrice:100,  desc:"飲むか浴びると30ターン酔う（行動方向が1/8で乱れる）。酔い中に再び受けると30ターン酩酊（方向が毎回乱れ、低確率で嘔吐）。\n祝福：各効果時間が2倍になる。\n呪い：酔い・酩酊・混乱を治す。\n食料にかけると酒乱の食料になる。", tile:16 },
  { name:"テレポートの巻物", type:"scroll", effect:"teleport",           rarity:"D", weight:8, sellPrice:150,  desc:"ランダムな場所にテレポートする。\n呪い：この冒険で訪れた階層を選んで移動できる。",                         tile:18 },
  { name:"マップの巻物",     type:"scroll", effect:"reveal",             rarity:"C", weight:4,  sellPrice:500,  desc:"フロア全体と罠が明らかになる。\n呪い：マップと罠の位置を全て忘れる。", tile:18 },
  { name:"武器強化の巻物",   type:"scroll", effect:"weapon_up",          rarity:"B", weight:2,  sellPrice:800,  desc:"選んだ武器・または＋値のつく指輪の＋値を1上げる。",  tile:18 },
  { name:"防具強化の巻物",   type:"scroll", effect:"armor_up",           rarity:"B", weight:2,  sellPrice:800,  desc:"選んだ防具・または＋値のつく指輪の＋値を1上げる。",  tile:18 },
  { name:"雷の巻物",         type:"scroll", effect:"thunder",            rarity:"C", weight:4,  sellPrice:500,  desc:"視界内の敵全てに雷ダメージ(30-40)。\n祝福：フロア全体・ダメージ2倍。\n呪い：自分にも同ダメージ。", tile:18 },
  { name:"回復の巻物",       type:"scroll", effect:"recovery",           rarity:"D", weight:8,  sellPrice:100,  desc:"自分と視界内全員がHP+50回復。祝福：100回復。\n呪い：自分含め視界内全員に50ダメージ。", tile:18 },
  { name:"道具寄せの巻物",   type:"scroll", effect:"item_gather",        rarity:"C", weight:4,  sellPrice:400,  desc:"店商品とキーアイテム以外を自分の周りに引き寄せる。\n呪い：アイテムをフロアにランダム散布。",     tile:18 },
  { name:"眠りの巻物",       type:"scroll", effect:"sleep_scroll",       rarity:"C", weight:4,  sellPrice:600,  desc:"視界内の敵を6ターン眠らせる。", tile:18 },
  { name:"混乱の巻物",       type:"scroll", effect:"confusion",           rarity:"C", weight:4,  sellPrice:500,  desc:"視界内の敵を20ターン混乱させる。", tile:18 },
  { name:"炎の巻物",         type:"scroll", effect:"flame",               rarity:"C", weight:4,  sellPrice:550,  desc:"視界内の敵に炎ダメージ(30-40)。油まみれの対象は2倍。\n祝福：フロア全体・ダメージ2倍。\n呪い：自分にも同ダメージ。", tile:18 },
  { name:"強化解除の巻物",   type:"scroll", effect:"debuff",              rarity:"C", weight:4,  sellPrice:600,  desc:"視界内の敵のバフを全て解除する。\n祝福：敵の攻防を半減（通常敵50T／ボス10T）。", tile:18 },
  { name:"壁崩しの巻物",     type:"scroll", effect:"break_wall",          rarity:"C", weight:4,  sellPrice:300,  desc:"半径10の壁を全て壊す。\n祝福：外周以外のフロア内の壁を全て壊す。\n呪い：周囲を壁に変える。", tile:18 },
  { name:"金縛りの巻物",     type:"scroll", effect:"bind",                rarity:"C", weight:4,  sellPrice:600,  desc:"周囲8マスの敵を金縛りにする。", tile:18 },
  { name:"聖域のペン",       type:"pen",    effect:"sanctuary",     charges:2, rarity:"A", weight:1,  sellPrice:4000, desc:"足元に聖域の魔方陣を描く。\nモンスターは通過・攻撃できない。強制移動で乗った通常敵は即死、ボスは現在HPの1/4ダメージ（残っている間も毎ターン）。\n呪い：自分が弾き出されて踏むと即死。", tile:42 },
  { name:"脆弱のペン",       type:"pen",    effect:"vulnerability", charges:2, rarity:"C", weight:4,  sellPrice:1200,  desc:"足元に脆弱の魔方陣を描く。\n同じ部屋にいる者全員の受けるダメージが2倍になる。", tile:42 },
  { name:"魔封じのペン",     type:"pen",    effect:"magic_seal",    charges:2, rarity:"C", weight:4,  sellPrice:1500,  desc:"足元に魔封じの魔方陣を描く。\n部屋内では一切の魔法が無効になる。外からの魔法弾も消える。", tile:42 },
  { name:"雷のペン",         type:"pen",    effect:"thunder_trap",  charges:2, rarity:"D", weight:8,  sellPrice:600,  desc:"足元に雷の魔方陣を描く。真上にいると毎ターン25ダメージ。\n呪い：逆に毎ターン25回復。", tile:42 },
  { name:"遠投のペン",       type:"pen",    effect:"farcast",       charges:2, rarity:"C", weight:4,  sellPrice:1500,  desc:"足元に遠投の魔方陣を描く。部屋内で投げたものが壁まで貫通して飛ぶ。\n呪い：射程が1マスになる。", tile:42 },
  { name:"明かりのペン",     type:"pen",    effect:"light",         charges:2, rarity:"C", weight:4,  sellPrice:700,  desc:"足元に明かりの魔方陣を描く。\n同じ部屋の地形・敵・アイテムが全て見える。\n呪い：視界1マスに。", tile:42 },
  { name:"テレポートのペン", type:"pen",    effect:"teleport_trap", charges:2, rarity:"C", weight:4,  sellPrice:1200,  desc:"足元にテレポートの魔方陣を描く。\n描いた瞬間ランダムテレポート。部屋内で毎ターン確率でTP。\n呪い：テレポート無効化。", tile:42 },
  { name:"罠のペン",         type:"pen",    effect:"trap_gen",      charges:2, rarity:"C", weight:4, sellPrice:300,  desc:"足元に罠の魔方陣を描く。\n毎ターン確率で部屋に罠が増える（別部屋でも発動）。\n呪い：毎ターン高確率で罠が消える。", tile:42 },
  { name:"石飛ばしのペン",   type:"pen",    effect:"stone_throw",   charges:2, rarity:"C", weight:4,  sellPrice:800,  desc:"足元に石飛ばしの魔方陣を描く。\n部屋内のキャラに毎ターン25%で魔法の石が飛ぶ（5～10ダメージ、命中100%）。在庫はランダムで6～12個。石が床に落ちると1個消費し、在庫0で魔方陣が消える（命中して消えた石は消費しない）。\n回避はみかわし魔方陣・みかわしの服・オリーブ油のみ。\n呪い：回復効果。", tile:42 },
  { name:"吹き飛ばしのペン", type:"pen",    effect:"knockback_aura",charges:2, rarity:"B", weight:2,  sellPrice:3500,  desc:"足元に吹き飛ばしの魔方陣を描く。\n部屋内で近接攻撃を受けた者が5マス吹き飛ぶ。\n呪い：1マスだけ。", tile:42 },
  { name:"爆発のペン",       type:"pen",    effect:"explosion",     charges:2, rarity:"C", weight:4,  sellPrice:1500, desc:"足元に爆発の魔方陣を描く。\n部屋内で倒された敵が爆発し周囲8マスにHP3/4ダメージ。壁・罠・大箱・魔方陣も破壊。\n呪い：炎・雷を不発に。", tile:42 },
  { name:"囮のペン",         type:"pen",    effect:"decoy",         charges:2, rarity:"A", weight:1,  sellPrice:4000,  desc:"足元に囮の魔方陣を描く。\n部屋内の敵がプレイヤーを無視して魔方陣に集まり、陣取ると動かなくなる。\n近づいた敵同士は互いに攻撃し合う。", tile:42 },
  { name:"ただのペン",       type:"pen",    effect:"plain",         charges:2, rarity:"E", weight:12, sellPrice:50,   desc:"何も起こらない魔方陣を描く。\n他のペンに合成してインクを補充できる。", tile:42 },
  { name:"重力のペン",       type:"pen",    effect:"gravity",       charges:2, rarity:"C", weight:4,  sellPrice:1500,  desc:"足元に重力の魔方陣を描く。\n部屋内：浮遊不可・敵が罠にかかる・吹飛ばし/飛びつき無効。\n水上の浮遊系敵は即死（ボスは現在HPの1/4ダメージ）。\n呪い：全員浮遊状態。", tile:42 },
  { name:"みかわしのペン",   type:"pen",    effect:"dodge",         charges:2, rarity:"B", weight:2,  sellPrice:3500, desc:"足元にみかわしの魔方陣を描く。\n部屋内で投げ物・矢・石が必ず外れる(魔法・炎は除く)。\n呪い：逆に必ず命中。", tile:42 },
  { name:"等速のペン",       type:"pen",    effect:"equal_speed",   charges:2, rarity:"C", weight:4,  sellPrice:1800, desc:"足元に等速の魔方陣を描く。\n部屋内の全員が速度に関わらず1回行動になる。\n呪い：全員鈍足。", tile:42 },
  { name:"回復のペン",       type:"pen",    effect:"heal_aura",     charges:2, rarity:"C", weight:4,  sellPrice:1500,  desc:"足元に回復の魔方陣を描く。\n部屋内の全員が毎ターン5HP回復。アンデッドには逆効果。\n呪い：逆に5ダメージ。", tile:42 },
  { name:"復活のペン",       type:"pen",    effect:"revival",       charges:2, rarity:"A", weight:1,  sellPrice:8000,  desc:"足元に復活の魔方陣を描く。\n魔方陣の上でHPがゼロになった者はHP全回復で復活する（敵味方問わず・繰り返し有効）。\n呪い：同じ部屋での蘇りをすべて封じる（MP復活・復活魔方陣・骨からの復活など）。", tile:42 },
  { name:"ポータルのペン",   type:"pen",    effect:"portal",        charges:2, rarity:"B", weight:2,  sellPrice:3500,  desc:"足元にポータルの魔方陣を描く。\n同じフロアに2個書くと魔方陣同士が繋がりワープできる。\n上に投げたものも反対側から出てくる。\n呪い：ランダムワープになる。", tile:42 },
  { name:"黄金のペン",       type:"pen",    effect:"gold",          charges:2, rarity:"B", weight:2,  sellPrice:3000,  desc:"足元に黄金の魔方陣を描く。\nこの魔方陣のある部屋で倒した敵は必ず金貨を落とし、戦利品はすべて金貨に変わる。飲み込まれたり盗まれたりした物はそのまま戻り、金貨も追加で落ちる。骨は残らない。ごく稀に金塊も落ちる。\n祝福：金貨の金額が2倍。\n呪い：戦利品が石1個に変わる。低確率で右の石や魔法の石、さらに低確率で偽物の金塊になる。", tile:42 },
  { name:"短剣",             type:"weapon", atk:1,                       rarity:"E", weight:12, sellPrice:50,   desc:"軽いダガー。",                     tile:20 },
  { name:"ロングソード",     type:"weapon", atk:6,                       rarity:"D", weight:8,  sellPrice:300,  desc:"冒険者の定番武器。",               tile:20 },
  { name:"カタナ",           type:"weapon", atk:6,                       rarity:"D", weight:8,  sellPrice:300,  desc:"鋭い切れ味を誇る東洋の刀。",       tile:20 },
  { name:"バトルアクス",     type:"weapon", atk:10,                      rarity:"C", weight:4,  sellPrice:1200, desc:"重厚な戦斧。",                     tile:20 },
  { name:"ドラゴンキラー",   type:"weapon", atk:8,  ability:"bane_dragon",   rarity:"B", weight:2,  sellPrice:2500, desc:"ドラゴン系に1.5倍ダメージを与える特効剣。",         tile:20 },
  { name:"ゾンビキラー",     type:"weapon", atk:6,  ability:"bane_undead",   rarity:"B", weight:2,  sellPrice:2000, desc:"アンデッド系に1.5倍ダメージを与える聖剣。", tile:20 },
  { name:"バードキラー",     type:"weapon", atk:5,  ability:"bane_float",    rarity:"B", weight:2,  sellPrice:1500, desc:"浮遊している敵に1.5倍ダメージを与える槍。",   tile:20 },
  { name:"穿ちの槍",         type:"weapon", atk:4,  ability:"reach",         rarity:"S", weight:0.05, sellPrice:800,  desc:"正面の2マス先まで攻撃できる。", tile:20 },
  { name:"海神の三叉槍",     type:"weapon", atk:5,  ability:"frontal_sweep", rarity:"S", weight:0.05, sellPrice:6000, desc:"正面・左前・右前の隣接3マスを攻撃する。長柄能力は持たない。大型敵の体に攻撃範囲が複数重なる場合、重なったマスの数だけ命中する。", tile:20 },
  { name:"アサメ",           type:"weapon", atk:2,  ability:"magic_power",  rarity:"A", weight:1,  sellPrice:1800, desc:"魔法・杖・巻物で与えるダメージが1.5倍になる武器。", tile:20 },
  { name:"戦神の斧",         type:"weapon", atk:8,  ability:"critical_war_god_axe", rarity:"A", weight:1,  sellPrice:2500, desc:"会心の一撃が出やすい武器。",  tile:20 },
  { name:"つるはし",         type:"weapon", atk:4,  ability:"pickaxe", durability:30, rarity:"C", weight:4, sellPrice:250, desc:"壁を掘れる。使い過ぎると壊れる。", tile:20 },
  { name:"影縫いの刃",       type:"weapon", atk:6,  ability:"inflict_immobile", rarity:"C", weight:4, sellPrice:1200, desc:"攻撃時25%の確率で敵の移動を5ターン封じる。", tile:20 },
  { name:"炎の剣",           type:"weapon", atk:7,  ability:"fire_elem",     rarity:"C", weight:4,  sellPrice:1500, desc:"炎属性の剣。油まみれ・炎弱点の敵に1.5倍ダメージ。", tile:20 },
  { name:"氷の剣",           type:"weapon", atk:7,  ability:"ice_elem",      rarity:"C", weight:4,  sellPrice:1500, desc:"氷属性の剣。氷弱点の敵に1.5倍ダメージ。",     tile:20 },
  { name:"雷の剣",           type:"weapon", atk:7,  ability:"thunder_elem",  rarity:"C", weight:4,  sellPrice:1500, desc:"雷属性の剣。雷弱点の敵に1.5倍ダメージ。",             tile:20 },
  { name:"グラットンソード", type:"weapon", atk:7,  ability:"def_bonus",     rarity:"C", weight:4,  sellPrice:1800, desc:"装備中は防御力が5上がる重厚な剣。",                                   tile:20 },
  { name:"カラドボルグ", type:"weapon", atk:35, ability:"critical_damage_3x", rarity:"S", weight:0.05, minFloor:31, sellPrice:50000, desc:"伝説の剣。会心の一撃のダメージが3倍になる。", tile:20 },
  { name:"革の鎧",           type:"armor",  def:1,                       rarity:"E", weight:12, sellPrice:50,   desc:"軽い鎧。",                         tile:21 },
  { name:"鎖帷子",           type:"armor",  def:5,                       rarity:"D", weight:8,  sellPrice:300,  desc:"斬撃に強い鎧。", tile:21 },
  { name:"プレートメイル",   type:"armor",  def:10,                      rarity:"B", weight:2,  sellPrice:1200, desc:"最強の重装鎧。",                   tile:21 },
  { name:"ゴムゴムの胴",     type:"armor",  def:4,  ability:"lightning_resist", rarity:"C", weight:4, sellPrice:1000, desc:"雷ダメージを2/3に軽減（万能耐性併用で半減）。50%（万能耐性併用で100%）で雷によるアイテム破壊を防ぐ。", tile:21 },
  { name:"ドラゴンメイル",   type:"armor",  def:8,  ability:"fire_resist",   rarity:"B", weight:2,  sellPrice:3000, desc:"竜の鱗製。炎ダメージを2/3に軽減（万能耐性併用で半減）。50%（万能耐性併用で100%）でアイテムを炎から守る。", tile:21 },
  { name:"刃の鎧",           type:"armor",  def:4,  ability:"thorn",         rarity:"C", weight:4,  sellPrice:900,  desc:"近接攻撃で受けたダメージの1/3（神盾併用で1/2）を反射する。",       tile:21 },
  { name:"みかわしの服",     type:"armor",  def:2,  ability:"dodge",         rarity:"B", weight:2,  sellPrice:1200, desc:"軽くて動きやすく、12.5%（神盾併用で25%）の確率で攻撃を回避する。",   tile:21 },
  { name:"反射の鎧",         type:"armor",  def:5,  ability:"wand_reflect",  rarity:"A", weight:1,  sellPrice:3000, desc:"モンスターの杖魔法を50%（神盾併用で100%）の確率で反射する神秘の鎧。",          tile:21 },
  { name:"護盗の鎧",         type:"armor",  def:3,  ability:"anti_steal",    rarity:"C", weight:4,  sellPrice:500,  desc:"装備すると50%（神盾併用で100%）の確率で盗みや盗み・装備外しの罠を防ぐ。",    tile:21 },
  { name:"ゴールドメイル",   type:"armor",  def:6,  ability:"no_degrade",    rarity:"B", weight:2,  sellPrice:2500, desc:"錆びず＋値が下がらない黄金の鎧。",               tile:21 },
  { name:"氷竜のウロコ",     type:"armor",  def:5,  ability:"ice_resist",    rarity:"C", weight:4,  sellPrice:1500, desc:"氷竜の鱗製。氷ダメージを2/3に軽減（万能耐性併用で半減）。\n50%（万能耐性併用で100%）で氷による移動封じ・鈍足・凍結を防ぐ。",  tile:21 },
  { name:"アーマーガッパ",   type:"armor",  def:4,  ability:"water_proof",   rarity:"C", weight:4,  sellPrice:1400, desc:"河童の甲羅を模した鎧。水属性ダメージを軽減し、水鉄砲・ずぶ濡れを無効化する。\n所持品が水で白紙化・縮小・インク減りしない。", tile:21 },
  { name:"スリヴァーザ", type:"armor", def:35, ability:"damage_nullify_10", rarity:"S", weight:0.05, minFloor:31, sellPrice:50000, desc:"伝説の鎧。受けるダメージを10%の確率で完全に無効化する。", tile:21 },
  { name:"マナ回復薬",       type:"potion", effect:"mana",     value:20, rarity:"D", weight:8,  sellPrice:120,  desc:"MPを20回復する。MP最大時は最大MP+1。\n投げると敵が特技を常用する。\n呪い：魔法封印。投げると敵も封印。",                 tile:16 },
  { name:"封印の薬",         type:"potion", effect:"seal",     value:0,  rarity:"D", weight:8,  sellPrice:200,  desc:"飲むと50ターン魔法が封印される。\n祝福：さらに10ターン通常攻撃も封じる。\n呪い：封印を解除。\n投げると命中した敵を封印状態にする。", tile:16 },
  { name:"混乱の薬",         type:"potion", effect:"confuse",  value:5,  rarity:"D", weight:8,  sellPrice:180,  desc:"飲むと5ターン混乱する。\n投げると敵を20ターン混乱。\n呪い：混乱解除＋必中。投げると敵の混乱解除。", tile:16 },
  { name:"暗闇の薬",         type:"potion", effect:"darkness",           rarity:"C", weight:4,  sellPrice:300,  desc:"飲むと視界が1マスになる(20ターン)。\n呪い：飲むと敵感知100T。投げると敵の暗闇解除。", tile:16 },
  { name:"惑わしの薬",       type:"potion", effect:"bewitch",            rarity:"C", weight:4,  sellPrice:300,  desc:"飲むと50ターン周囲の見た目が狂う。\n呪い：飲むと罠看破。投げると敵の幻惑解除。", tile:16 },
  { name:"レベルアップの薬", type:"potion", effect:"levelup",            rarity:"A", weight:1,  sellPrice:5000, desc:"飲むとレベルが1上がる。\n呪い：天井を突き破って1階上へ（1～5ダメージ）。投げると敵がレベルダウン。", tile:17 },
  { name:"金貨",             type:"gold",   value:1,                     desc:"買い物に使える通貨。", tile:22 },
  { ...GOLD_NUGGET_T },
  { name:"識別の巻物", type:"scroll", effect:"identify",          rarity:"D", weight:8,  sellPrice:250,
    desc:"持ち物から1つ選んで識別する。\n呪い：識別を解除。", tile:18 },
  { name:"複製の巻物", type:"scroll", effect:"duplicate",         rarity:"A", weight:1,  sellPrice:6000,
    desc:"持ち物から1つ選んで複製する。\n呪い：選んだものが消える。", tile:18 },
  { name:"売却の巻物", type:"scroll", effect:"sell_item",         rarity:"C", weight:4,  sellPrice:600,
    desc:"持ち物から1つ選んで換金する。\n呪い：半額。", tile:18 },
  { name:"変換の巻物", type:"scroll", effect:"transform_item",    rarity:"B", weight:2,  sellPrice:700,
    desc:"持ち物から1つ選んで別のアイテムに変える。\n呪い：レアリティが低いものに変化。", tile:18 },
  { name:"錬成の巻物", type:"scroll", effect:"forge_item",        rarity:"B", weight:2,  sellPrice:2000,
    desc:"持ち物の武器か防具を1つ選び、ランダムな能力を付与する。\n呪い：装備の能力を1つ選んで消す。", tile:18 },
  { name:"召喚の巻物", type:"scroll", effect:"summon",            rarity:"E", weight:12, sellPrice:50,
    desc:"敵を4体召喚する。\n呪い：部屋内の敵を別の部屋に飛ばす。", tile:18 },
  { name:"大箱の巻物", type:"scroll", effect:"bigbox_summon",      rarity:"B", weight:2,  sellPrice:1200,
    desc:"大箱を1個、その場に召喚する。\n祝福：高レアの大箱が出やすい。\n呪い：低レアの大箱が出やすい。", tile:18 },
  { name:"収納上手の巻物", type:"scroll", effect:"expand_inv",   rarity:"B", weight:2,  sellPrice:800,
    desc:"最大所持数が1～3増える。", tile:18 },
  { name:"罠の巻物", type:"scroll", effect:"trap_scatter",        rarity:"E", weight:12, sellPrice:30,
    desc:"読むと同じフロアの部屋内に大量の罠が出現する。\n呪い：フロア内の全ての罠が消える。", tile:18 },
  { name:"吸い出しの巻物", type:"scroll", effect:"pot_extract",   rarity:"C", weight:4,  sellPrice:600,
    desc:"選んだ壺の中身を足元にばらまく。", tile:18 },
  { name:"自爆の巻物", type:"scroll", effect:"self_destruct",      rarity:"B", weight:2,  sellPrice:700,
    desc:"中心から2マス（5×5）に爆発が起き、自分のHPが1になる。範囲内の敵は炎無効でない限り即死。爆発範囲内の地雷・時限爆弾も誘爆する。炎耐性ありなら自ダメ軽減（個別or万能2/3・両方半減）。\n呪い：爆発は起きず200ターンの間、炎と爆発が全て不発になる。", tile:18 },
  { name:"バーサーカーの巻物", type:"scroll", effect:"berserker_scroll", rarity:"C", weight:4, sellPrice:600,
    desc:"部屋内の敵全員が50ターンのバーサーク状態になり、敵味方区別なく攻撃する。\n呪い：部屋内の敵が20ターンの平和主義状態になる（攻撃不可）。", tile:18 },
  { name:"モンスターの巻物", type:"scroll", effect:"monster_house", rarity:"B", weight:2, sellPrice:900,
    desc:"読んだ部屋がモンスターハウスになり、敵・アイテム・罠が新たに配置される。\n廊下や店など部屋外で読むと、どこかの部屋へテレポートしてから発動する（テレポート不能時は自分は動かず別部屋がハウス化）。\n祝福：強モンスターハウス（敵が1レベル上がった状態）。\n呪い：同部屋の敵を全て別の部屋へテレポートさせる。", tile:18 },
  { name:"あぶく銭の巻物", type:"scroll", effect:"bubble_gold", rarity:"C", weight:4, sellPrice:500,
    desc:"読むと大金が手に入るが、しばらくすると消える。\n呪い：先に大きく減って、しばらくすると一部戻る。", tile:18 },
  { name:"爆弾矢", type:"arrow", atk:6, bombArrow:true, count:3,  rarity:"B", weight:2,  sellPrice:120,
    desc:"着弾点で爆発する矢。周囲8マスに地雷と同じ爆発効果。爆発範囲内の地雷・時限爆弾も誘爆する。\n99本まで束にできる。", tile:23 },
  { name:"魚雷", type:"arrow", atk:70, specialProjectile:"torpedo", count:3, rarity:"C", weight:4, sellPrice:150,
    desc:"水上を1マスずつ進み、水中では近くの敵を追尾する。敵に当たると、通常命中と同等の無属性ダメージを着弾点と周囲1マスに1回だけ与え、爆発範囲内の地雷・時限爆弾も誘爆する。地上の爆発は自分にも自分の防御力で計算したダメージを与え、水中の爆発はプレイヤーに当たらない。敵に当たらず水の外に出ると、その場にアイテムとして残る。99個まで束にできる。", tile:23 },
  { name:"這いずり爆弾", type:"arrow", atk:6, specialProjectile:"crawling_bomb", count:3, rarity:"B", weight:2, sellPrice:250,
    desc:"床を1マスずつ這い、敵・壁・罠に触れると強力な爆発を起こす爆弾。爆発範囲内の地雷・時限爆弾も誘爆する。地雷を起動すると地雷の爆発後に自身も誘爆する。水に入るとその場に沈んで残り、泉では泉に入る。投げる（束）では束数に応じて爆発範囲が広がり、2個以上なら自分のHPが1になる。99個まで束にできる。", tile:23 },
  { name:"誘導弾", type:"arrow", atk:7, specialProjectile:"homing", count:3, rarity:"B", weight:2, sellPrice:220,
    desc:"近くの敵を追尾し、1ターンに1マスずつ進んで重なる弾。99個まで束にできる。", tile:23 },
  { name:"毒矢",     type:"arrow", atk:2, poison:true, count:3,   rarity:"C", weight:4,  sellPrice:30,   desc:"毒を持つ矢。命中すると毒効果。99本まで束にできる。",           tile:23 },
  { name:"貫きの矢", type:"arrow", atk:5, pierce:true, count:3,   rarity:"C", weight:4,  sellPrice:60,   desc:"全てを貫通して飛ぶ矢。99本まで束にできる。", tile:23 },
  { name:"強矢",     type:"arrow", atk:8, strong:true,   count:3,   rarity:"D", weight:8,  sellPrice:80,   desc:"攻撃力の高い強力な矢。99本まで束にできる。",                   tile:23 },
];

/** 空き瓶で敵を倒した際に出現する、レア度重み付きの通常薬を1つ生成する。 */
export function makeRandomPotion(randomFn = Math.random, dungeonType = null, floor = 1) {
  const potionPool = lootPoolForDungeon(ITEMS.filter((item) => item.type === "potion"), dungeonType, floor);
  const potion = pickLootFromPool(potionPool, "drop", randomFn) || WATER_BOTTLE;
  return { ...potion, id: uid() };
}

/** さすらいの冒険者が会話で渡す品。撃破時の確定ドロップと同じ抽選・階制限を使う。 */
export function makeWanderingAdventurerGift(dungeonType = null, floor = 1) {
  const pool = lootPoolForDungeon([
    ...ITEMS.filter(item => item.type !== "gold" && item.type !== "goal"),
    ...WANDS,
    ...RINGS,
  ], dungeonType, floor);
  const template = pickLootFromPool(pool, "drop");
  if (!template) return null;
  const item = { ...template, id: uid() };
  applyGeneratedRingPlus(item);
  maybeApplyInitialNegativeEquipmentPlus(item);
  if (item.type === "pen") item.charges = penInitialCharges(item);
  else if (item.type === "wand") item.charges = rollGeneratedWandCharges(item);
  return item;
}

export function getBlessMultiplier(it) {
  if (!it) return 1;
  if (it.blessed) return 2;
  if (it.cursed)  return 0.5;
  return 1;
}

/** 食事で上限を超えた分は半分だけ満腹度へ加える。戻り値は実際の増加量。 */
export function addFoodHunger(player, amount) {
  if (!player) return 0;
  const maxValue = Number(player.maxHunger ?? 100);
  const maxHunger = Number.isFinite(maxValue) ? Math.max(1, maxValue) : 100;
  const before = Math.floor(Math.max(0, Number(player.hunger) || 0));
  const total = before + Math.max(0, Math.floor(Number(amount) || 0));
  player.hunger = total > maxHunger
    ? maxHunger + Math.floor((total - maxHunger) / 2)
    : total;
  if (player.hunger > 0) delete player._hungerDmgStarted;
  return player.hunger - before;
}

/** 祝福の数値効果は2倍。呪いの反転は通常値のまま（×0.5しない）。 */
export function blessAmountMul(blessed) {
  return blessed ? 2 : 1;
}

export const LUCK_POTION_TURNS = Object.freeze({ normal: 20, blessed: 40, cursed: 20 });
export const DOPING_POTION_TURNS = Object.freeze({ active: 50, aftereffect: 50 });

/** 毒薬の飛散HP増減。通常/祝福はダメージ、呪いは同じ出目で回復。 */
export function poisonContactAmount(val, { blessed = false, cursed = false } = {}) {
  const rolled = (Number(val) || 0) + rng(-3, 3);
  return Math.max(1, Math.round(rolled * (cursed ? 1 : blessAmountMul(blessed))));
}

/** 炎・雷の巻物の基礎ダメージ。祝福は2倍、呪いは通常と同じ出目。 */
export function rollElementScrollDamage(it) {
  return Math.max(1, Math.round(rng(30, 40) * blessAmountMul(it?.blessed)));
}

/** 回復の巻物の基礎回復量。呪いは同じ数値のダメージに反転する。 */
export const RECOVERY_SCROLL_HEAL = 50;

export function recoveryScrollAmount({ blessed = false, cursed = false } = {}) {
  return cursed ? RECOVERY_SCROLL_HEAL : RECOVERY_SCROLL_HEAL * blessAmountMul(blessed);
}

export const KATANA_T       = { name:"カタナ",         type:"weapon", atk:6,                       rarity:"D", weight:8,  sellPrice:300,  desc:"鋭い切れ味を誇る東洋の刀。",       tile:20 };
export const MURAMASA_T     = { name:"妖刀村正",       type:"weapon", atk:12, ability:"muramasa", sellPrice:5000, desc:"敵への与ダメと受ける全ダメージが1.5倍になる妖刀。", tile:20 };
export const CAT_CLAW_T     = { name:"猫の爪",         type:"weapon", atk:8, ability:"critical_cat_claw", sellPrice:3000, desc:"会心の一撃が出やすい武器。", tile:20 };
export const SOBURO_T       = { name:"ソボロ助広",     type:"weapon", atk:8,  ability:"double_strike", sellPrice:3000, desc:"連撃の刀。", tile:20 };
/** カラペン系が押し付ける、置くことも投げることもできない敵専用アイテム */
export const CHARGED_FUZZBALL_T = {
  name:"帯電毛玉", type:"charged_fuzzball", tile:109, noDrop:true, noThrow:true,
  sellPrice:0, desc:"置くことも投げることもできない。箱や壺には入れられるが、床に落ちると消える。",
};

/** 盗み系：カタナは10%でソボロ助広に変化（ロングソードは変化しない） */
export function maybeKatanaToSoboro(item, ctx = null) {
  if (item?.name !== "カタナ" || Math.random() >= 0.10) return item;
  if (item._hitokuibako && ctx?.dg
    && revealHitokuibakoOnItemChange(ctx.dg, item, ctx.p || null, ctx.ml || null,
      { x: ctx.x, y: ctx.y, nameFn: ctx.nameFn || null })) {
    return null;
  }
  return { ...SOBURO_T, id: uid(), plus: item.plus || 0 };
}
export const maybeLongswordToSoboro = maybeKatanaToSoboro;

/** 部屋内のランダムな床マス（盗みの罠などで使用） */
export function pickRandomFloorInRooms(dg) {
  if (!dg?.rooms?.length) return null;
  for (let a = 0; a < 200; a++) {
    const room = dg.rooms[rng(0, dg.rooms.length - 1)];
    const x = rng(room.x, room.x + room.w - 1);
    const y = rng(room.y, room.y + room.h - 1);
    if (dg.map[y]?.[x] === T.FLOOR) return { x, y };
  }
  return null;
}
export const EXCALIBUR_T   = { name:"エクスカリバー", type:"weapon", atk:15, ability:"bane_undead_2", sellPrice:5000, desc:"聖なる伝説の剣。アンデッド系に2倍ダメージ（上位特効）。", tile:20 };
export const GOLDEN_AXE_T  = { name:"ゴールデンアクス", type:"weapon", atk:10, ability:"no_degrade", sellPrice:2500, desc:"錆びず＋値が下がらない黄金の斧。", tile:20 };
export const SILVER_AXE_T  = { name:"シルバーアクス",   type:"weapon", atk:10, ability:"bane_undead", sellPrice:2000, desc:"銀でできた戦斧。アンデッド系に1.5倍ダメージを与える。", tile:20 };
export const NIEBELUNG_RING_T = { name:"ニーベルングの指輪", type:"ring", effect:"niebelung_ring", plus:0, rarity:"S", weight:0.05, sellPrice:15000, tile:60, desc:"力・守り・命を兼ね備えた黄金の魔環。強化可能。\n装備中はフロア中の全敵に常に感知され、全員が目覚める。" };
export const TRIELEM_SWORD_T = { name:"三元の刃", type:"weapon", atk:12, ability:"fire_elem", abilities:["fire_elem","ice_elem","thunder_elem"], sellPrice:9000, desc:"炎・氷・雷の三元素を宿した剣。\n属性弱点の敵に1.5倍ダメージ。", tile:20 };
export const FLAMBERGE_T    = { name:"フランベルジュ", type:"weapon", atk:13, ability:"fire_elem_2",    sellPrice:9000, desc:"上位炎属性の剣。炎弱点・油まみれの敵に2倍ダメージ。", tile:20 };
export const ICESWORD_T     = { name:"アイスソード",   type:"weapon", atk:13, ability:"ice_elem_2",     sellPrice:9000, desc:"上位氷属性の剣。氷弱点の敵に2倍ダメージ。", tile:20 };
export const CHIDORI_T      = { name:"千鳥",           type:"weapon", atk:13, ability:"thunder_elem_2", sellPrice:9000, desc:"上位雷属性の剣。雷弱点の敵に2倍ダメージ。", tile:20 };
export const ULTIMA_SWORD_T = { name:"アルテマソード", type:"weapon", atk:20, ability:"fire_elem_2", abilities:["fire_elem_2","ice_elem_2","thunder_elem_2"], sellPrice:25000, desc:"三属性を極めた剣。属性弱点の敵に2倍ダメージ。", tile:20 };
export const TRIELEM_ARMOR_T  = { name:"元素王の鎧",     type:"armor", def:10, ability:"all_resist", abilities:["all_resist"], sellPrice:15000, desc:"炎・氷・雷すべてに耐性を持つ至高の鎧。\n万能耐性で各属性ダメージ2/3、50%で炎・雷の所持品破壊と氷の状態異常を防ぐ。個別耐性併用でダメージ半減・防御100%。", tile:21 };
export const ELEM_RESIST_ABILITIES = ["fire_resist", "ice_resist", "lightning_resist"];
export const MITHRIL_ARMOR_T  = { name:"ミスリルの胴着", type:"armor", def:18, ability:"dmg_reduce", sellPrice:10000, desc:"硬くて軽い幻のミスリル製鎧。\n最終的な被ダメージが1割減少する。", tile:21 };
/** 革の鎧4枚の特殊合成。通常ドロップしない */
export const STOMACH_ARMOR_T  = { name:"腹持ちの胴", type:"armor", def:3, ability:"slow_hunger", sellPrice:1500, desc:"装備すると空腹の進行が3/4になる。腹持ち指輪と重ねがけ可（2つで1/2、3つで1/4）。", tile:21 };
export const ALLBANE_SWORD_T  = { name:"万能キラー", type:"weapon", atk:11, ability:"bane_dragon", abilities:["bane_dragon","bane_undead","bane_float"], sellPrice:10000, desc:"竜・不死・浮遊の全種族に1.5倍ダメージを与える剣。", tile:20 };
export const IRONMASS_T       = { name:"鉄塊",       type:"weapon", atk:16, ability:"bane_dragon_2",  sellPrice:10000, desc:"ドラゴン系に2倍ダメージを与える上位特効剣。", tile:20 };
export const SNIPER_T         = { name:"スナイパー", type:"weapon", atk:12, ability:"bane_float_2",   sellPrice:10000, desc:"浮遊している敵に2倍ダメージを与える上位特効剣。", tile:20 };
export const GODBANE_SWORD_T  = { name:"全能キラー", type:"weapon", atk:18, ability:"bane_dragon_2", abilities:["bane_dragon_2","bane_undead_2","bane_float_2"], sellPrice:30000, desc:"竜・不死・浮遊の全種族に2倍ダメージを与える上位特効剣。", tile:20 };
export const MAGIC_BANE_T     = { name:"マジックベーン", type:"weapon", atk:6, ability:"magic_power_2", sellPrice:9000, desc:"魔法・杖・巻物で与えるダメージが2倍になる上位武器。", tile:20 };
export const DIVINE_SHIELD_T  = { name:"神盾の鎧",   type:"armor",  def:12, ability:"divine_shield", abilities:["divine_shield"], sellPrice:15000, desc:"刃反射(1/3)・みかわし(12.5%)・魔法反射(50%)・護盗(50%)を備えた鎧。各守護能力との併用で強化される。", tile:21 };
export const GODSPARKWAND_T   = { name:"ゴッドスパークの杖", type:"wand", effect:"godsparkwand", charges:3, rarity:"S", sellPrice:15000, desc:"振ると100ダメージを与える究極の杖。\n呪い：100回復。", tile:24 };
export const GOBLIN_BAT_T     = { name:"ゴブリンバット", type:"weapon", atk:4, rarity:"D", sellPrice:80, desc:"ゴブリンが持っている粗削りな鈍器。", tile:20 };
export const ONI_CLUB_T       = { name:"鬼棍棒",       type:"weapon", atk:8, ability:"critical_oni_club", sellPrice:1200, desc:"会心の一撃が出やすい武器。", tile:20 };

const SPECIAL_EQUIPMENT_TEMPLATES = [
  MURAMASA_T, CAT_CLAW_T, SOBURO_T, EXCALIBUR_T, GOLDEN_AXE_T, SILVER_AXE_T,
  TRIELEM_SWORD_T, FLAMBERGE_T, ICESWORD_T, CHIDORI_T, ULTIMA_SWORD_T,
  TRIELEM_ARMOR_T, MITHRIL_ARMOR_T, STOMACH_ARMOR_T, ALLBANE_SWORD_T,
  IRONMASS_T, SNIPER_T, GODBANE_SWORD_T, MAGIC_BANE_T, DIVINE_SHIELD_T,
  GOBLIN_BAT_T, ONI_CLUB_T,
];

/** 武器・防具が元々持つ固有能力IDの集合を返す。 */
export function getInnateEquipmentAbilityIds(item) {
  if (!item || (item.type !== "weapon" && item.type !== "armor")) return new Set();
  const ids = new Set(Array.isArray(item.innateAbilities) ? item.innateAbilities.filter(Boolean) : []);
  const tmpl = [...ITEMS, ...SPECIAL_EQUIPMENT_TEMPLATES].find(
    (entry) => entry && entry.type === item.type && entry.name === item.name
  );
  if (tmpl) {
    if (tmpl.ability) ids.add(tmpl.ability);
    if (Array.isArray(tmpl.abilities)) {
      for (const id of tmpl.abilities) {
        if (id) ids.add(id);
      }
    }
  }
  return ids;
}

export const ARROW_T         = { name:"矢",       type:"arrow", atk:3,                 rarity:"E", weight:12, sellPrice:10,  desc:"99本まで束にできる矢。",                 count:1, tile:23 };
export const POISON_ARROW_T  = { name:"毒矢",     type:"arrow", atk:2, poison:true,     rarity:"C", weight:4,  sellPrice:30,  desc:"毒を持つ矢。99本まで束にできる。",        count:1, tile:23 };
export const PIERCING_ARROW_T= { name:"貫きの矢", type:"arrow", atk:5, pierce:true,     rarity:"C", weight:4,  sellPrice:60,  desc:"全てを貫通して飛ぶ矢。99本まで束にできる。", count:1, tile:23 };
export const STRONG_ARROW_T  = { name:"強矢",     type:"arrow", atk:8, strong:true,       rarity:"D", weight:8,  sellPrice:80,  desc:"攻撃力の高い強力な矢。99本まで束にできる。", count:1, tile:23 };
export const RIGHT_STONE_CHANCE = 0.05;
export const STONE_T        = { name:"石",       type:"arrow", atk:3, stone:true,      rarity:"E", weight:12, sellPrice:5,   desc:"3マス先を優先して途中の物体を飛び越え着弾。奥から順に（3→2→1マス）敵がいれば当たる。束投げは全個数を消費し、攻撃力が束数分上がる。99個まで束にできる。",  count:1, tile:TI.STONE_PROJECTILE };
export const RIGHT_STONE_T    = { ...STONE_T, name:"右", rightStone:true, desc:"必ず3マス右に着弾し、途中の敵や物体を飛び越える。", };
export const MAGIC_STONE_T  = { name:"魔法の石", type:"arrow", atk:5, magicStone:true, rarity:"C", weight:4,  sellPrice:30,  desc:"10マス以内の最も近い敵にホーミングする。敵がいなければ石と同じ距離を飛ぶ。束投げは全個数を消費し、攻撃力が束数分上がる。99個まで束にできる。",                                    count:1, tile:TI.STONE_PROJECTILE };
export const ICE_CHUNK_T    = { name:"氷塊",     type:"arrow", atk:3, iceChunk:true, rarity:"E", weight:0, sellPrice:5,   desc:"石と同じように飛び、3→2→1マスの優先順で敵に当たる。束投げは全個数を消費し、攻撃力が束数分上がる。炎で優先的に溶ける。", count:1, tile:TI.ICE_CHUNK };
export const BOMB_ARROW_T   = { name:"爆弾矢",   type:"arrow", atk:6, bombArrow:true,  rarity:"B", weight:2,  sellPrice:120, desc:"着弾点で爆発する矢。周囲8マスに地雷と同じ爆発効果。爆発範囲内の地雷・時限爆弾も誘爆する。\n99本まで束にできる。",                            count:1, tile:23 };
export const TORPEDO_T      = { name:"魚雷",     type:"arrow", atk:70, specialProjectile:"torpedo",      rarity:"C", weight:4, sellPrice:150, desc:"水上を1マスずつ進み、水中では近くの敵を追尾する。敵に当たると、通常命中と同等の無属性ダメージを着弾点と周囲1マスに1回だけ与え、爆発範囲内の地雷・時限爆弾も誘爆する。地上の爆発は自分にも自分の防御力で計算したダメージを与え、水中の爆発はプレイヤーに当たらない。敵に当たらず水の外に出ると、その場にアイテムとして残る。99個まで束にできる。", count:1, tile:23 };
export const CRAWLING_BOMB_T= { name:"這いずり爆弾", type:"arrow", atk:6, specialProjectile:"crawling_bomb", rarity:"B", weight:2, sellPrice:250, desc:"床を1マスずつ這い、敵・壁・罠に触れると強力な爆発を起こす爆弾。爆発範囲内の地雷・時限爆弾も誘爆する。地雷を起動すると地雷の爆発後に自身も誘爆する。水に入るとその場に沈んで残り、泉では泉に入る。投げる（束）では束数に応じて爆発範囲が広がり、2個以上なら自分のHPが1になる。99個まで束にできる。", count:1, tile:23 };
export const HOMING_SHOT_T  = { name:"誘導弾",   type:"arrow", atk:7, specialProjectile:"homing",        rarity:"B", weight:2, sellPrice:220, desc:"近くの敵を追尾し、1ターンに1マスずつ進んで重なる弾。99個まで束にできる。", count:1, tile:23 };
/* 束ねられる矢・弾の生成個数範囲（種別×経路）。shop=店・行商人、loot=変化・ガチャ・祭壇返礼、floor=床ITEMS抽選。
   通常の矢は従来範囲。石・右・魔法の石・氷塊は対象外（現行維持）。 */
export const ARROW_BUNDLE_RANGES = {
  "這いずり爆弾": { shop: [1, 3],  loot: [1, 2], floor: [1, 2] },
  "誘導弾":       { shop: [3, 6],  loot: [3, 6], floor: [3, 6] },
  "魚雷":         { shop: [2, 5],  loot: [1, 3], floor: [1, 3] },
  "爆弾矢":       { shop: [3, 6],  loot: [3, 6], floor: [3, 6] },
  "強矢":         { shop: [3, 8],  loot: [2, 6], floor: [3, 8] },
  "貫きの矢":     { shop: [3, 10], loot: [3, 8], floor: [2, 5] },
  "毒矢":         { shop: [3, 10], loot: [2, 6], floor: [2, 4] },
  "矢":           { shop: [5, 20], loot: [3, 15], floor: [5, 12] },
};
export function rollArrowBundleCount(name, context) {
  const range = ARROW_BUNDLE_RANGES[name]?.[context];
  return range ? rng(range[0], range[1]) : null;
}
export const EMPTY_BOTTLE = { name:"空き瓶",      type:"bottle",                         rarity:"E", weight:12, sellPrice:5,    desc:"泉に浸すと水になる。敵にぶつけて倒すと薬になる。", tile:16 };
export const WATER_BOTTLE = { name:"水", type:"potion", effect:"water", value:10,        rarity:"E", weight:12, sellPrice:5,    desc:"泉の水。飲むと何も起こらない。\n祝福：所持品1つを祝福。\n投げても食料の腐敗・焦げ・ヤバイ状態は変わらない。敵には効かないが、火ダルマにはダメージ。\n呪い：所持品1つを呪う。投げると敵にダメージ。", tile:16 };
export const BLANK_SCROLL  = { name:"白紙の巻物",    type:"scroll", effect:"blank",      rarity:"C", weight:4,  sellPrice:400,  desc:"何も書かれていない。魔法の筆で書き込める。", tile:18 };
export const MAGIC_MARKER  = { name:"魔法の筆", type:"marker", charges:1,          rarity:"B", weight:2,  sellPrice:1500, desc:"白紙の巻物に好きな魔法を書き込める。\n充填の大箱で回数を増やせる。筆同士の合成で容量合算。", tile:41 };


/* ===== 宝石 ===== */
export const GEM_TYPES = [
  /* 価格帯に合わせて E→A の順に希少化。宝石専門店ではこの重みをそのまま使用する。 */
  { name: "ルビー",       type: "gem", rarity:"B", weight:2,  basePrice: 8000, tile: 88,  desc: "深紅の宝石。買った店から遠い階の店で売ると高値がつく。" },
  { name: "サファイア",   type: "gem", rarity:"B", weight:2,  basePrice: 7000, tile: 89,  desc: "深青の宝石。買った店から遠い階の店で売ると高値がつく。" },
  { name: "エメラルド",   type: "gem", rarity:"C", weight:4,  basePrice: 6000, tile: 90,  desc: "緑の宝石。買った店から遠い階の店で売ると高値がつく。" },
  { name: "トパーズ",     type: "gem", rarity:"E", weight:12, basePrice: 500,  tile: 91,  desc: "黄色の宝石。買った店から遠い階の店で売ると高値がつく。" },
  { name: "アメジスト",   type: "gem", rarity:"E", weight:12, basePrice: 300,  tile: 92,  desc: "紫の宝石。買った店から遠い階の店で売ると高値がつく。" },
  { name: "アクアマリン", type: "gem", rarity:"D", weight:8,  basePrice: 4000, tile: 87,  desc: "青緑の宝石。買った店から遠い階の店で売ると高値がつく。" },
  { name: "ダイヤモンド", type: "gem", rarity:"B", weight:2,  basePrice: 9000, tile: 101, desc: "無色透明の宝石。買った店から遠い階の店で売ると高値がつく。" },
  { name: "オパール",     type: "gem", rarity:"C", weight:4,  basePrice: 5000, tile: 102, desc: "虹色の宝石。買った店から遠い階の店で売ると高値がつく。" },
  { name: "ガーネット",   type: "gem", rarity:"D", weight:8,  basePrice: 1700, tile: 184, desc: "暗赤色で丸みのある宝石。買った店から遠い階の店で売ると高値がつく。" },
  { name: "ラピスラズリ", type: "gem", rarity:"D", weight:8,  basePrice: 3000, tile: 185, desc: "金色の斑点が入った濃紺の宝石。買った店から遠い階の店で売ると高値がつく。" },
  { name: "ターコイズ",   type: "gem", rarity:"E", weight:12, basePrice: 1200,  tile: 186, desc: "黒い筋の入った青緑色の宝石。買った店から遠い階の店で売ると高値がつく。" },
  { name: "ムーンストーン", type: "gem", rarity:"D", weight:8, basePrice: 2300, tile: 187, desc: "乳白色の中で淡い青い光が揺れる宝石。買った店から遠い階の店で売ると高値がつく。" },
  { name: "ブラックオニキス", type: "gem", rarity:"E", weight:12, basePrice: 800, tile: 188, desc: "白い縞模様を持つ黒い宝石。買った店から遠い階の店で売ると高値がつく。" },
  { name: "アレキサンドライト", type: "gem", rarity:"A", weight:1, basePrice: 10000, tile: 189, desc: "緑と赤紫の二色に輝く希少な宝石。買った店から遠い階の店で売ると高値がつく。" },
];

/* 宝石の売値を計算する（originDepth から currentDepth の距離に応じて上昇） */
export function gemSellPrice(gem, currentDepth) {
  const dist = Math.abs(currentDepth - (gem.originDepth ?? currentDepth));
  return Math.round((gem.basePrice || 100) * (1 + dist * 0.35));
}

export function itemPrice(it) {
  if (it.type === "gold_nugget") {
    /* 内部価格は通常の店ルール（売却額は半額）に合わせる。未鑑定の本物も偽物と同額。 */
    return it.fullIdent || it.bcKnown ? (it.isFake ? 10 : 6000) : 10;
  }
  if (it.type === "gold") return Math.max(0, Math.round(Number(it.value) || 0));
  const _bcMult = it.type === "gem"
    ? (it.blessed ? 1.5 : it.cursed ? 0.5 : 1)
    : (it.blessed ? 1.1 : it.cursed ? 0.9 : 1);
  // sellPrice が設定されている場合はそれを基準にする
  if (it.sellPrice != null) {
    const base = it.sellPrice;
    // 武器・防具は強化値に応じて加算
    if (it.type === "weapon" || it.type === "armor") {
      const plus = it.plus || 0;
      return Math.max(1, Math.round((base + plus * 100) * _bcMult));
    }
    // 杖・ペン・マーカーはチャージ数に応じて加算（1チャージあたりbase×10%、最低100G）
    if (it.type === "wand" || it.type === "pen" || it.type === "marker") {
      const charges = it.charges || 0;
      const perCharge = Math.max(100, Math.floor(base * 0.1));
      return Math.round((base + charges * perCharge) * _bcMult);
    }
    // 矢は本数分をそのまま加算（sellPriceは1個あたりの価値、まとめ割引なし）
    if (it.type === "arrow") {
      return Math.max(1, Math.floor(base * (it.count || 1)));
    }
    // 壺は容量・中身の合計価格を加算（1容量あたりbase×10%）
    if (it.type === "pot") {
      const contentsValue = (it.contents || []).reduce((s, c) => s + itemPrice(c), 0);
      const capBonus = (it.capacity || 0) * Math.floor(base * 0.1);
      return Math.round((base + contentsValue + capBonus) * _bcMult);
    }
    return Math.round(base * _bcMult);
  }
  // sellPrice未設定のアイテム用フォールバック
  if (it.type === "potion") {
    if (it.effect === "superheal") return Math.round(400 * _bcMult);
    if (it.effect === "heal_big") return Math.round(200 * _bcMult);
    if (it.effect === "heal") return Math.round(100 * _bcMult);
    if (it.effect === "power") return Math.round(120 * _bcMult);
    return Math.round(40 * _bcMult);
  }
  if (it.type === "scroll")   return Math.round((it.effect === "blank" ? 5 : it.effect === "reveal" ? 60 : 80) * _bcMult);
  if (it.type === "weapon")   return Math.round((50 + (it.atk || 0) * 20 + (it.ability ? 150 : 0)) * _bcMult);
  if (it.type === "armor")    return Math.round((60 + (it.def || 0) * 25 + (it.ability ? 150 : 0)) * _bcMult);
  if (it.type === "food") {
    const satietyBase = Math.floor((it.value || 20) * 2.5);
    const effectEntry = it.effect ? FOOD_EFFECTS.find(f => f.e === it.effect) : null;
    const effectBonus = effectEntry ? effectEntry.bonus : 0;
    return Math.round(Math.max(10, satietyBase + effectBonus) * _bcMult);
  }
  if (it.type === "arrow")    return Math.max(10, (it.count || 1) * 5);
  if (it.type === "wand")     return Math.round((150 + (it.charges || 0) * 30) * _bcMult);
  if (it.type === "marker")   return Math.round((100 + (it.charges || 0) * 40) * _bcMult);
  if (it.type === "pen")      return Math.round((150 + (it.charges || 0) * 50) * _bcMult);
  if (it.type === "pot") {
    const contentsValue = (it.contents || []).reduce((s, c) => s + itemPrice(c), 0);
    return Math.round((120 + contentsValue) * _bcMult);
  }
  if (it.type === "gem")      return Math.round((it.basePrice || 100) * _bcMult);
  if (it.type === "bottle")   return 5;
  if (it.type === "spellbook") return Math.round(200 * _bcMult);
  if (it.type === "ring") {
    const ringBase = it.sellPrice ?? 100;
    if (it.effect === "power_ring" || it.effect === "defense_ring" || it.effect === "life_ring" || it.effect === "niebelung_ring") return Math.max(1, Math.round((ringBase + (it.plus || 0) * 100) * _bcMult));
    return Math.round(ringBase * _bcMult);
  }
  return Math.round(30 * _bcMult);
}

export function wPick(arr) {
  return pickByWeight(arr);
}

/* 好きな食べ物：genFood のベース名プールに混ぜる（ダンジョン開始時に set） */
let _favoriteFoodBase = "";

/** ダンジョン探索中の好きな食べ物ベース名を設定（空なら無効） */
export function setFavoriteFoodBase(name) {
  const s = name != null ? String(name).trim() : "";
  _favoriteFoodBase = s;
}

export function getFavoriteFoodBase() {
  return _favoriteFoodBase;
}

/**
 * 食料生成用のベース名一覧。
 * 好きな食べ物が設定されていてリストに無ければ生・調理どちらにも追加する。
 */
export function getFoodBasePool(cooked) {
  const base = cooked ? COOKED_FOODS : RAW_FOODS;
  const fav = _favoriteFoodBase;
  if (!fav || base.includes(fav)) return base;
  return [...base, fav];
}

export function genFood() {
  const cooked = Math.random() < 0.5;
  const names = getFoodBasePool(cooked);
  const sizes = cooked ? COOKED_SIZES : RAW_SIZES;
  /* 好物は食料生成時にちょうど1%で選出。通常抽選との二重当選は避ける。 */
  const _forceFavorite = _favoriteFoodBase && Math.random() < 0.01;
  const _normalNames = _favoriteFoodBase ? names.filter(name => name !== _favoriteFoodBase) : names;
  const fn = _forceFavorite ? _favoriteFoodBase : pick(_normalNames.length ? _normalNames : names);
  const sz = wPick(sizes);
  const ef = wPick(FOOD_EFFECTS);
  /* 「普通の」は名前に表示しない */
  const nm = sz.l === "普通の" ? ef.l + fn : ef.l + sz.l + fn;
  let hv = ef.e === "satiate_food" ? Math.floor(sz.v * 1.5) : sz.v;
  if (!cooked) hv = Math.max(1, Math.floor(hv / 2));
  const foodCat = FOOD_CAT_MAP.get(fn) || null;
  const _desc = [_foodDescription({ _foodBase: fn, effect: ef.e }),
    _favoriteFoodBase && fn === _favoriteFoodBase ? "あなたの好物だ！" : ""]
    .filter(Boolean).join("\n");
  return { name:nm, type:"food", effect:ef.e, value:hv, desc:_desc, tile: cooked ? 66 : 19, cooked, foodCat, sizeLabel: sz.l, _foodBase: fn, _foodEfLabel: ef.l };
}

/* ===== WANDS ===== */
export const WANDS = [
  { name:"ただの杖",       type:"wand", effect:"plain",     charges:5, rarity:"E", weight:12, sellPrice:50,   desc:"振っても何も起こらない杖。\n他の杖に合成して回数を補充できる。", tile:24 },
  { name:"ふきとばしの杖", type:"wand", effect:"knockback", charges:6, rarity:"D", weight:8,  sellPrice:300,  desc:"振ると対象を吹き飛ばす。壊すと周囲全てを吹き飛ばす。",                           tile:24 },
  { name:"雷の杖",         type:"wand", effect:"lightning", charges:6, rarity:"D", weight:8,  sellPrice:700,  desc:"振ると雷撃が飛ぶ。壊すと周囲に落雷。",                                           tile:24 },
  { name:"鈍足の杖",       type:"wand", effect:"slow",      charges:4, rarity:"C", weight:4,  sellPrice:300,  desc:"振ると対象の速度を半減。壊すと周囲全てを鈍足に。",  tile:24 },
  { name:"変化の杖",       type:"wand", effect:"transform", charges:4, rarity:"C", weight:4,  sellPrice:600,  desc:"対象を同じ階層の敵に変える。壊すと周囲全てを変化。",                           tile:24 },
  { name:"場所替えの杖",   type:"wand", effect:"swap",      charges:6, rarity:"C", weight:4,  sellPrice:500,  desc:"振ると対象と位置を交換する。壁抜けできない通常敵は壁内で即死、水に適応できない通常敵は水没で即死。水中を生存できないボスは水没時、壁抜けできないボスは壁内への移動時に現在HPの1/4ダメージを受け、出られない間は毎ターン同量。壊すと周囲をシャッフル。",                           tile:24 },
  { name:"穴掘りの杖",     type:"wand", effect:"dig",       charges:5, rarity:"C", weight:4,  sellPrice:600,  desc:"壁に当てると一直線上の壁を掘り進む。\n壊すと周囲の壁を消し足元に穴が開く。",       tile:24 },
  { name:"飛びつきの杖",   type:"wand", effect:"leap",      charges:5, rarity:"D", weight:8,  sellPrice:250,  desc:"振ると対象の目の前に瞬間移動する。\n祝福：敵に飛びついたあと金縛りにする。\n壊しても何も起こらない。",                     tile:24 },
  { name:"テレポートの杖", type:"wand", effect:"warp",      charges:6, rarity:"C", weight:4,  sellPrice:500,  desc:"振ると対象をランダムな場所にテレポートさせる。壊すと周囲全員をテレポート。",     tile:24 },
  { name:"金縛りの杖",     type:"wand", effect:"paralyze",  charges:5, rarity:"B", weight:2,  sellPrice:500, desc:"振ると対象を金縛りにする。何かアクションを受けるまで動けなくなる。", tile:24 },
  { name:"眠りの杖",       type:"wand", effect:"sleep",     charges:5, rarity:"C", weight:4,  sellPrice:400,  desc:"振ると対象を眠りに落とす。\n呪い：自分はフロアの敵が見える。敵に当たると眠り解除。",                                   tile:24 },
  { name:"祝福の杖",       type:"wand", effect:"bless_wand",charges:1, rarity:"A", weight:1,  sellPrice:8000, desc:"振ると対象のアイテムを祝福する。壊すと周囲のアイテム全てを祝福する。",                 tile:24 },
  { name:"呪いの杖",       type:"wand", effect:"curse_wand",charges:1, rarity:"A", weight:1,  sellPrice:1500, desc:"振ると対象のアイテムを呪う。壊すと周囲のアイテム全てを呪う。",                         tile:24 },
  { name:"レベルアップの杖", type:"wand", effect:"levelup", charges:3, rarity:"B", weight:2,  sellPrice:12000, desc:"振ると対象をレベルアップさせる。\n自分：1レベルUP。敵：次の形態に変化。\n呪い：天井を突き破って自分は1階上へ（1～5ダメージ）、敵はレベルダウン。", tile:24 },
  { name:"混乱の杖",       type:"wand", effect:"confuse",   charges:5, rarity:"D", weight:8,  sellPrice:300,  desc:"振ると対象を混乱させる。\n自分：5ターン、敵：20ターン混乱。", tile:24 },
  { name:"暗闇の杖",       type:"wand", effect:"darkness",  charges:4, rarity:"C", weight:4,  sellPrice:500,  desc:"振ると対象を暗闇状態にする。\n自分：視界1マス(20T)。敵：50T認識不可で壁まで直進。\n呪い：自分はフロア全体が見える。敵に当たると暗闇解除。", tile:24 },
  { name:"惑わしの杖",     type:"wand", effect:"bewitch",   charges:4, rarity:"C", weight:4,  sellPrice:600,  desc:"振ると対象を幻惑状態にする。\n自分：50T見た目が狂う。敵：50T逃げ回る。\n呪い：自分は罠が見える。敵に当たると幻惑解除。", tile:24 },
  { name:"封印の杖",       type:"wand", effect:"seal",      charges:5, rarity:"D", weight:8,  sellPrice:350,  desc:"振ると対象を封印状態にする。自分：魔法封印50T。\n祝福：さらに10ターン通常攻撃も封じる。\n呪い：敵の特技100%化、自分は封印解除。", tile:24 },
  { name:"軟化の杖",       type:"wand", effect:"soften",    charges:5, rarity:"C", weight:4,  sellPrice:700,  desc:"振ると対象の防御力を半減する。通常敵は永続、ボスは10ターン。\nアイテム・罠・大箱に当てると破壊。壁→食料に変化。\n呪い：1マス先に壊せる壁を生成。", tile:24 },
  { name:"炎の杖",         type:"wand", effect:"fire_wand", charges:6, rarity:"D", weight:8,  sellPrice:600,  desc:"振ると炎の弾が飛ぶ。油まみれの対象はダメージ2倍。\n自分に当たると炎でアイテムが傷つくことがある。床の食料は焼ける。\n呪い：対象を回復。", tile:24 },
  { name:"氷の杖",         type:"wand", effect:"ice_wand",      charges:5, rarity:"D", weight:8,  sellPrice:600,  desc:"振ると氷の弾が飛び、水路や泉を凍らせる。氷塊が現れることもある。地面の薬は氷塊に変わる。\n氷弱点の敵にはダメージ2倍。\n呪い：対象を回復。", tile:24 },
  { name:"体力交換の杖",   type:"wand", effect:"vitality_swap", charges:4, rarity:"C", weight:4,  sellPrice:800,  desc:"振ると相手と現在HPを入れ替える。ボスには現在HPの1/4ダメージを与え、プレイヤーHPをそのダメージと同値にする。巨大敵への爆発・割合ダメージは合計で1ターン1回まで。\n呪い：自分のHPを1に。\n自分に振ると交換なしだが祝福・呪い効果は発動。\n壊すと隣接する最大HPの敵とHP交換。", tile:24 },
  { name:"物知りの杖",     type:"wand", effect:"sage",          charges:4, rarity:"D", weight:8,  sellPrice:700,  desc:"アイテム・大箱に当てると識別。敵：HP・攻撃力・防御力を表示。\n壁に跳ね返り自分に当たると手持ち1個ランダム識別（祝福は2個）。\n壊すと周囲のアイテム・大箱にも効果。\n呪い：対象が未識別に戻る。", tile:24 },
  { name:"願いの杖",       type:"wand", effect:"wish",          charges:1, rarity:"S", weight:0.05,  sellPrice:15000, noChargeBoost: true, desc:"振ると願いを一つ叶えてくれる。\n回数は常に1で、増やすことはできない。", tile:24 },
  { name:"万能の杖",       type:"wand", effect:"panacea",       charges:3, rarity:"A", weight:1,  sellPrice:8000, desc:"振ると万能薬と同じ効果を発揮する。敵：状態異常を全て治す。祝福：さらに状態異常免疫100ターン。\n呪い：毒・眠り・混乱・鈍足・暗闇・幻惑・封印を付与。\n水の瓶に当てると万能薬に変化する。", tile:24 },
];

/** 所持品ではなく床の大箱として配置・落下させるエンティティ。 */
export function isBigboxEntity(entity) {
  return !!entity && Array.isArray(entity.contents) && BB_TYPES.some(template => template.kind === entity.kind);
}

/** 大箱を売却の巻物などで換金したときの金額。種類別ベース額＋残り容量×ベース額の10%（壺の容量加算と同じ考え方）。 */
const BIGBOX_SELL_BASE_BY_KIND = {
  split: 2500, synthesis: 1500, bless: 1200, protect: 1200, enhance: 1000,
  refill: 800, curse: 800, change: 800, identify: 600, reverse: 600,
  greed: 600, satiety: 500, nitro: 500, scatter: 300, monster: 300, trash: 200,
};
export function bigboxSellValue(bb, template = null, { blessed = false, cursed = false } = {}) {
  const kind = bb?.kind ?? template?.kind;
  const base = BIGBOX_SELL_BASE_BY_KIND[kind] ?? 500;
  const remaining = Math.max(0, (bb?.capacity ?? 1) - (bb?.contents?.length || 0));
  const contentsValue = (bb?.contents || []).reduce((s, c) => s + (c?.type ? itemPrice(c) : 0), 0);
  const value = base + remaining * Math.floor(base * 0.1) + contentsValue;
  return blessed ? value * 2 : cursed ? Math.floor(value / 2) : value;
}

/** 大箱の巻物用。祝福・呪いでは半分の確率でレア度帯を絞る。 */
export function pickBigboxType({ blessed = false, cursed = false, randomFn = Math.random } = {}) {
  const normalPool = BB_TYPES;
  let pool = normalPool;
  if ((blessed || cursed) && randomFn() < 0.5) {
    const _bound = blessed ? RARITY_RANK.C : RARITY_RANK.D;
    const _biased = normalPool.filter((bb) => {
      const _rank = RARITY_RANK[bb.rarity] ?? RARITY_RANK.E;
      return blessed ? _rank >= _bound : _rank <= _bound;
    });
    if (_biased.length > 0) pool = _biased;
  }
  return pickLootFromPool(pool, "floor", randomFn);
}

export const BB_FAKE_NAMES = [
  "古びた大箱", "黒い大箱", "赤茶けた大箱", "青い大箱", "緑の大箱",
  "金色の大箱", "銀色の大箱", "木製の大箱", "鉄製の大箱", "石造りの大箱",
  "重そうな大箱", "軽そうな大箱", "模様入りの大箱", "紋章付きの大箱", "彫刻入りの大箱",
  "光る大箱", "くすんだ大箱", "冷たい大箱", "温かい大箱", "ざらざらした大箱",
  "滑らかな大箱", "丸みのある大箱", "角ばった大箱", "蔦の絡まった大箱", "焦げた大箱",
  "白い大箱", "紫の大箱", "橙色の大箱", "茶色い大箱", "青銅の大箱",
  "真鍮の大箱", "銅製の大箱", "漆塗りの大箱", "宝石付きの大箱", "鎖付きの大箱",
  "鍵付きの大箱", "蓋の重い大箱", "蓋の軽い大箱", "ひび割れた大箱", "傷だらけの大箱",
  "新品の大箱",
  "呪文刻印の大箱", "星模様の大箱", "月模様の大箱", "花模様の大箱", "蔦模様の大箱",
  "紺色の大箱", "灰色の大箱", "厚手の大箱", "細工された大箱", "模様のない大箱",
];

/* ===== POTS ===== */
export const POTS = [
  { name:"チョコの壺",         type:"pot", potEffect:"choco",     capacity:3, rarity:"D", weight:8,  sellPrice:600,  desc:"食料を入れるとチョコがけになる。食べるとHP35回復＋状態異常回復。",  tile:32 },
  { name:"唐辛子の壺",         type:"pot", potEffect:"spicy",     capacity:3, rarity:"C", weight:4,  sellPrice:900,  desc:"食料を入れると激辛になる。食べると直接攻撃・矢ダメージ1.5倍(100ターン)。容量が残って割れると周囲を暗闇にする。",     tile:32 },
  { name:"蜂蜜の壺",           type:"pot", potEffect:"honey",     capacity:3, rarity:"D", weight:8,  sellPrice:550,  desc:"食料を入れるとはちみつ漬けになる。食べると毎ターンHP+2自然回復(100ターン)。",   tile:32 },
  { name:"保存の壺",           type:"pot", potEffect:"none",      capacity:5, rarity:"C", weight:4,  sellPrice:1500, desc:"アイテムを自由に出し入れして安全に保管できる。", tile:32 },
  { name:"強化の壺",           type:"pot", potEffect:"enhance",   capacity:2, rarity:"B", weight:2,  sellPrice:4000, desc:"装備品の性能が上がる。",               tile:32 },
  { name:"弱化の壺",           type:"pot", potEffect:"weaken",    capacity:3, rarity:"D", weight:8,  sellPrice:150,  desc:"入れた装備品が劣化する呪いの壺。",     tile:32 },
  { name:"カレーの壺",         type:"pot", potEffect:"curry",     capacity:3, rarity:"D", weight:8,  sellPrice:500,  desc:"食料を入れるとカレー味になる。食べると炎ダメージ半減(100ターン)。",       tile:32 },
  { name:"味噌の壺",           type:"pot", potEffect:"miso",      capacity:3, rarity:"D", weight:8,  sellPrice:500,  desc:"食料を入れると味噌漬けになる。食べると防御力+8(100ターン)。",       tile:32 },
  { name:"燻製の壺",           type:"pot", potEffect:"smoke",     capacity:3, rarity:"C", weight:4,  sellPrice:1000, desc:"食料を燻製にする。食べると最大満腹度が上がる。", tile:32 },
  { name:"祝福の壺",           type:"pot", potEffect:"bless_pot", capacity:3, rarity:"A", weight:1,  sellPrice:9000, desc:"入れたアイテムを祝福する。",           tile:32 },
  { name:"呪いの壺",           type:"pot", potEffect:"curse_pot", capacity:3, rarity:"A", weight:1,  sellPrice:2000, desc:"入れたアイテムを呪う。",               tile:32 },
  { name:"加熱の壺",           type:"pot", potEffect:"boil",      capacity:3, rarity:"C", weight:4,  sellPrice:800,  desc:"薬を入れると部屋中に薬効が広がる。\n生の食料を入れると焼いた状態になる。\nその他のものは保管できる。", tile:32 },
  { name:"火薬壺",             type:"pot", potEffect:"gunpowder", capacity:3, rarity:"C", weight:4,  sellPrice:700,  desc:"割れると5×5マスを巻き込む大爆発を起こす。\n炎・雷・爆発でも誘爆する。泉に浸すと保存の壺に変化。\n中身は爆発で消える。", tile:32 },
  { name:"オリーブオイルの壺", type:"pot", potEffect:"olive",     capacity:3, rarity:"D", weight:8,  sellPrice:550,  desc:"食料を入れるとオリーブオイル漬けになる。\n食べると被攻撃15%回避(100ターン)。\n武器・防具を入れると油膜が付き、錆・劣化を3回防ぐ。\n割れると周囲に油が飛散する。", tile:32 },
  { name:"ごま油の壺",         type:"pot", potEffect:"sesame",    capacity:3, rarity:"D", weight:8,  sellPrice:550,  desc:"食料を入れるとごま油風味になる。\n食べると会心率UP(100ターン)。\n武器・防具を入れると油膜が付き、錆・劣化を3回防ぐ。\n割れると周囲に油が飛散する。",         tile:32 },
  { name:"バターの壺",         type:"pot", potEffect:"butter",    capacity:3, rarity:"D", weight:8,  sellPrice:550,  desc:"食料を入れるとバター風味になる。\n食べると満腹度減少速度半減(100ターン)。\n武器・防具を入れると油膜が付き、錆・劣化を3回防ぐ。\n割れると周囲に油が飛散する。",         tile:32 },
  { name:"マヨネーズの壺",     type:"pot", potEffect:"mayonnaise", capacity:3, rarity:"C", weight:4,  sellPrice:800,  desc:"食料を入れるとマヨネーズ風味になる。\n食べると100ターン、水属性ダメージを半減する耐水状態になる。\n容量が残って割れると周囲に油が飛散する。", tile:32 },
  { name:"ヨーグルトの壺",     type:"pot", potEffect:"yogurt",    capacity:3, rarity:"D", weight:8,  sellPrice:500,  desc:"食料を入れるとヨーグルト漬けになる。食べると毒・混乱免疫(100ターン)。",   tile:32 },
  { name:"ココナッツの壺",     type:"pot", potEffect:"coconut",   capacity:3, rarity:"D", weight:8,  sellPrice:500,  desc:"食料を入れるとココナッツ風味になる。食べるとMP+10回復。",   tile:32 },
  { name:"強欲な壺",           type:"pot", potEffect:"greed",    capacity:4, rarity:"C", weight:4,  sellPrice:1200, desc:"アイテムを入れても何も起きない。割ると中身に加え残り容量の数だけランダムなアイテムが飛び出す。", tile:32 },
  { name:"回復の壺",           type:"pot", potEffect:"heal_pot", capacity:3, rarity:"C", weight:4,  sellPrice:2000, desc:"アイテムを入れると消滅するが、プレイヤーのHPが100回復する。容量分だけ使える。", tile:32 },
  { name:"醤油の壺",           type:"pot", potEffect:"soy",      capacity:3, rarity:"D", weight:8,  sellPrice:500,  desc:"食料を入れると醤油味になる。食べると経験値1.3倍(100ターン)。", tile:32 },
  { name:"にんにくの壺",       type:"pot", potEffect:"garlic",   capacity:3, rarity:"C", weight:4,  sellPrice:800,  desc:"食料を入れるとにんにく風味になる。食べると攻撃時に固定追加ダメージ+5(100ターン)。", tile:32 },
  { name:"レモンの壺",         type:"pot", potEffect:"lemon",    capacity:3, rarity:"C", weight:4,  sellPrice:800,  desc:"食料を入れるとレモン風味になる。食べると投擲ダメージ1.5倍(100ターン)。", tile:32 },
  { name:"胡椒の壺",           type:"pot", potEffect:"pepper",   capacity:3, rarity:"C", weight:4,  sellPrice:900,  desc:"食料を入れると胡椒風味になる。食べると必中状態になる(100ターン)。容量が残って割れると周囲を暗闇にする。", tile:32 },
  { name:"とじこめの壺",     type:"pot", potEffect:"imprison", capacity:3, rarity:"B", weight:2,  sellPrice:3500, desc:"入れると閉じ込められる。敵に投げても使える。", tile:32 },
  { name:"願いの壺",         type:"pot", potEffect:"wish_pot", capacity:3, rarity:"S", weight:0.05,  sellPrice:12000, desc:"アイテムを入れると願いが叶う。\n入れた物は消え、壺も一回で壊れる。", tile:32 },
  { name:"クラインの壺",     type:"pot", potEffect:"klein",   capacity:3, rarity:"B", weight:2,  sellPrice:5000, desc:"アイテムを入れると消え、20ターン逆転状態になる。\nダメージが回復に、回復がダメージに反転する。", tile:32 },
  { name:"ハーゲンダッ壺",   type:"pot", potEffect:"hagen_dazs", capacity:3, rarity:"C", weight:4, sellPrice:1800, desc:"中に入れたアイテムが、豊富なフレーバーのアイスクリームになる。\n食べるとHP・満腹度+15、100ターン耐火と所持品耐炎。", tile:32 },
];

export const POT_FOOD_PREFIX = {
  choco:   "チョコがけ",
  spicy:   "激辛",
  honey:   "はちみつ",
  curry:   "カレー味の",
  miso:    "味噌漬けの",
  smoke:   "燻製",
  olive:   "オリーブオイル漬けの",
  sesame:  "ごま油風味の",
  butter:  "バター風味の",
  yogurt:  "ヨーグルト漬けの",
  coconut: "ココナッツ風味の",
  soy:     "醤油味の",
  garlic:  "にんにく風味の",
  lemon:   "レモン風味の",
  mayonnaise: "マヨネーズ風味の",
  pepper:  "胡椒風味の",
};

export const POT_FOOD_DESCS = {
  choco:   "甘い香りがする。",
  spicy:   "辛さで活力が戻る。",
  honey:   "甘くて元気が出る。",
  curry:   "スパイスが効いている。",
  miso:    "深い味わいがある。",
  smoke:   "香ばしい匂いがする。",
  olive:   "オリーブの香りが広がる。",
  sesame:  "ごまの風味が香ばしい。",
  butter:  "バターのコクが加わった。",
  yogurt:  "さわやかな酸味がある。",
  coconut: "南国の甘い香りがする。",
  soy:     "醤油の深い風味がする。",
  garlic:  "にんにくの香りが漂う。",
  lemon:   "爽やかなレモンの香り。",
  mayonnaise: "まろやかなコクと酸味がある。",
  pepper:  "胡椒の香りが鼻に抜ける。",
};

export const OIL_PROOF_ABILITY = "oil_proof";
export const OIL_POT_EFFECTS = new Set(["olive", "sesame", "butter"]);

/** 油膜能力を装備へ付与する。既に持っている場合は重ねて増やさない。 */
export function addOilProofAbility(item) {
  if (!item || (item.type !== "weapon" && item.type !== "armor")) return false;
  if (hasAbility(item, OIL_PROOF_ABILITY)) return false;
  const abilities = [...new Set([...(item.abilities || []), ...(item.ability ? [item.ability] : []), OIL_PROOF_ABILITY])];
  item.abilities = abilities;
  item.ability = abilities[0];
  item.oilProofUses = 3;
  return true;
}

/** 劣化を防ぐ能力を1回消費する。恒久の不錆は消費しない。 */
export function consumeItemDegradeProtection(item) {
  if (hasAbility(item, "no_degrade")) return { kind: "permanent", remaining: null };
  if (!hasAbility(item, OIL_PROOF_ABILITY)) return null;
  const uses = Math.max(0, Math.floor(item.oilProofUses ?? 3));
  if (uses <= 0) return null;
  const remaining = uses - 1;
  if (remaining > 0) {
    item.oilProofUses = remaining;
  } else {
    const abilities = [...new Set([...(item.abilities || []), ...(item.ability ? [item.ability] : [])])]
      .filter(id => id !== OIL_PROOF_ABILITY);
    if (abilities.length) {
      item.abilities = abilities;
      item.ability = abilities[0];
    } else {
      delete item.abilities;
      delete item.ability;
    }
    delete item.oilProofUses;
  }
  return { kind: "oil", remaining };
}

/** アイテムが加護状態かどうかを返す（加護の大箱で付与）。 */
export function isItemProtected(item) {
  return !!(item && item.protected);
}

/**
 * アイテムに加護状態を付与する。目標・金貨・金塊・束にできる飛び道具は対象外。
 * ひとくいばこが化けていた場合は出現せず、化けていた本物のアイテムに代わる
 * （加護付きの本物として残り、再び擬態判定もされない）。
 */
export function applyItemProtect(item, ml = null, nameFn = null) {
  if (!item || item.type === "goal" || item.type === "gold" || item.type === "gold_nugget" || item.type === "arrow") return false;
  if (item.protected) return false;
  item.protected = true;
  if (item._hitokuibako) {
    const monName = item._hitokuibako.name || "ひとくいばこ";
    delete item._hitokuibako;
    item._hitokuRolled = true;
    item._hitokuVerified = true;
    ml?.push(`加護の力で、${monName}は${resolveItemName(item, nameFn)}になった！`);
  }
  return true;
}

export function applyPotEffect(pot, item, ml, nameFn = null, dg = null, p = null) {
  const _in = resolveItemName(item, nameFn);
  const _pn = resolveItemName(pot, nameFn);
  const pe = pot.potEffect;
  /* 壺の効果でアイテムが変化する場合は、変化の代わりにひとくいばこが出現する。
     変化しない壺（保存・強欲・対象外・既に同じ状態）では化けたまま収納される。 */
  if (item?._hitokuibako) {
    const _plusType = item.type === "weapon" || item.type === "armor"
      || (item.type === "ring" && ["power_ring", "defense_ring", "life_ring", "niebelung_ring"].includes(item.effect));
    const _wouldChange =
      pe === "hagen_dazs"
      || ((pe === "enhance" || pe === "weaken") && _plusType)
      || (pe === "bless_pot" && item.type === "pot")
      || (pe === "curse_pot" && item.type === "pot" && (item.capacity ?? 1) > 0)
      || (pe === "smoke" && item.type === "food" && !item.smoked)
      || (OIL_POT_EFFECTS.has(pe) && (item.type === "weapon" || item.type === "armor") && !hasAbility(item, OIL_PROOF_ABILITY))
      || (!!POT_FOOD_PREFIX[pe] && item.type === "food" && !(item.potFlavors || []).includes(pe));
    if (_wouldChange) {
      const _res = revealHitokuibakoOnItemChange(dg, item, p, ml, { nameFn });
      if (_res === "spawned") return "hitokuibako";
      if (_res === "identified") return "hitokuibako_identified";
    }
  }
  if (pe === "imprison") { ml.push(`${_pn}にはアイテムは入れられない。`); return; }
  if (pe === "none" || pe === "greed") { ml.push(`${_in}を${_pn}に入れた。`); return; }
  if (pe === "hagen_dazs") {
    convertToIceCream(item);
    ml.push(`${_in}が${item.name}になった！`);
    return;
  }
  if (pe === "boil") { /* 実効果はGame.jsx側で処理 */ return; }
  if (pe === "enhance") {
    if (item.type === "weapon" || item.type === "armor" || (item.type === "ring" && ["power_ring", "defense_ring", "life_ring", "niebelung_ring"].includes(item.effect))) {
      const _g = rng(1, 2);
      const _before = item.plus || 0;
      item.plus = (item.plus || 0) + _g;
      ml.push(`${resolveItemName(item, nameFn)}が強化された！${formatEquipmentPlusChange(item, _before, item.plus)}`);
      return;
    }
    ml.push(`${_in}を${_pn}に入れた。効果はなかった。`);
    return;
  }
  if (pe === "weaken") {
    if (item.type === "weapon" || item.type === "armor" || (item.type === "ring" && ["power_ring", "defense_ring", "life_ring", "niebelung_ring"].includes(item.effect))) {
      const _d = rng(1, 2);
      const _before = item.plus || 0;
      item.plus = (item.plus || 0) - _d;
      ml.push(`${resolveItemName(item, nameFn)}が劣化した！${formatEquipmentPlusChange(item, _before, item.plus)}`);
      return;
    }
    ml.push(`${_in}を${_pn}に入れた。`);
    return;
  }
  if (pe === "bless_pot") {
    if (item.type === "gold_nugget") { ml.push(`${_in}には効果がなかった。`); return; }
    if (item.type === "pot") {
      delete item.blessed;
      delete item.cursed;
      item.capacity = (item.capacity ?? 1) + 1;
      ml.push(`${_in}の容量が1増えた！(${item.capacity})【祝】`);
    } else {
      item.blessed = true;
      item.cursed  = false;
      item.bcKnown = true;
      ml.push(`${_in}が祝福された！【祝】`);
    }
    return;
  }
  if (pe === "curse_pot") {
    if (item.type === "gold_nugget") { ml.push(`${_in}には効果がなかった。`); return; }
    if (item.type === "arrow") { ml.push(`${_in}は呪いを受け付けない。`); return; }
    if (item.type === "pot") {
      delete item.blessed;
      delete item.cursed;
      item.capacity = Math.max(0, (item.capacity ?? 1) - 1);
      ml.push(`${_in}の容量が1減った！(${item.capacity})【呪】`);
    } else {
      item.cursed  = true;
      item.blessed = false;
      item.bcKnown = true;
      ml.push(`${_in}が呪われた！【呪】`);
    }
    return;
  }
  if (pe === "smoke") {
    if (item.type === "food") {
      if (item.smoked) { ml.push(`${item.name}は既に燻製だ。`); return; }
      if (!item.cooked) {
        item.value = item.value * 2;
        cookFoodMeta(item);
      }
      item.smoked = true;
      item.name = "燻製" + item.name;
      item.desc = [_foodDescription(item), POT_FOOD_DESCS.smoke].filter(Boolean).join("\n");
      ml.push(`${item.name}になった！(食べると最大満腹度UP)`);
      return;
    }
  }
  if (OIL_POT_EFFECTS.has(pe) && (item.type === "weapon" || item.type === "armor")) {
    if (addOilProofAbility(item)) {
      ml.push(`${_in}に油膜の能力が付いた！(劣化を3回防ぐ)`);
    } else {
      ml.push(`${_in}には既に油膜の能力がある。`);
    }
    return;
  }
  const pfx = POT_FOOD_PREFIX[pe];
  if (pfx && item.type === "food") {
    if (!item.potFlavors) item.potFlavors = [];
    if (item.potFlavors.includes(pe)) { ml.push(`${_in}は既に${pfx.replace(/の$/, "")}味だ。`); return; }
    item.potFlavors.push(pe);
    item.name = pfx + item.name;
    item.value = Math.max(1, Math.floor(item.value * 0.8));
    /* 好物はどの調味料の壺でも相性抜群。任意入力の名前にも対応する。 */
    const _isFavoriteFood = item._foodBase && item._foodBase === _favoriteFoodBase;
    const _catMatch = _isFavoriteFood || foodMatchesPotCategory(item, pe);
    const _potMul = _catMatch ? 2.0 : 1.3;
    item.value = Math.floor(item.value * _potMul);
    item.desc = [_foodDescription(item), POT_FOOD_DESCS[pe]].filter(Boolean).join("\n");
    ml.push(_catMatch
      ? `${item.name}になった！(相性抜群！満腹度大幅UP)`
      : `${item.name}になった！(満腹度UP)`);
    return;
  }
  ml.push(`${_in}を${_pn}に入れた。`);
}

export function randPotCapacity(potEffect) {
  if (potEffect === "none") return rng(4, 6);
  if (potEffect === "greed" || potEffect === "weaken" || potEffect === "gunpowder") return rng(4, 6);
  if (potEffect === "enhance" || potEffect === "bless_pot" || potEffect === "curse_pot") return rng(1, 2);
  if (potEffect === "wish_pot") return rng(3, 5);
  if (potEffect === "klein") return rng(2, 4);
  return rng(3, 5);
}

/* 複製の巻物は同種の新品を作る。合成能力・強化・消耗・店の請求情報は引き継がない。 */
export function makeFreshDuplicate(source) {
  const catalog = [...ITEMS, ...WANDS, ...POTS, ...RINGS, ...SPELLBOOKS,
    MAGIC_MARKER, EMPTY_BOTTLE, WATER_BOTTLE, BLANK_SCROLL,
    ARROW_T, POISON_ARROW_T, PIERCING_ARROW_T, STRONG_ARROW_T, STONE_T, RIGHT_STONE_T, MAGIC_STONE_T, ICE_CHUNK_T, BOMB_ARROW_T,
    CAT_CLAW_T, SOBURO_T, EXCALIBUR_T, GOLDEN_AXE_T, TRIELEM_SWORD_T, TRIELEM_ARMOR_T,
    FLAMBERGE_T, ICESWORD_T, CHIDORI_T, ULTIMA_SWORD_T, ALLBANE_SWORD_T, IRONMASS_T, SNIPER_T,
    GODBANE_SWORD_T, MAGIC_BANE_T, MITHRIL_ARMOR_T, STOMACH_ARMOR_T, DIVINE_SHIELD_T,
    GODSPARKWAND_T, GOBLIN_BAT_T, ONI_CLUB_T, MURAMASA_T, SILVER_AXE_T];
  const template = catalog.find(item => item.type === source.type && item.name === source.name);
  const copy = { ...structuredClone(template || source), id: uid() };
  for (const key of ["blessed", "cursed", "bcKnown", "fullIdent", "plus", "protected", "_encyclopediaTracked",
    "shopPrice", "_shopId", "_shopCharge", "_origCharges", "_origCount", "x", "y", "wallEmbedded", "_hitokuibako", "_hitokuRolled", "_hitokuVerified"]) delete copy[key];
  if (template?.abilities) copy.abilities = [...template.abilities];
  else delete copy.abilities;
  if (!template) delete copy.ability;
  delete copy.oilProofUses;
  if (copy.type === "pen") {
    copy.charges = penInitialCharges(copy);
  } else if (copy.type === "wand") {
    /* 通常生成と同じ回数ロールを通す（テンプレ固定にしない） */
    copy.charges = rollGeneratedWandCharges(copy);
  } else if (copy.type === "marker") {
    copy.charges = template?.charges ?? source.maxCharges ?? 1;
  }
  if (copy.type === "pot") {
    copy.contents = [];
    copy.confinedMonsters = [];
    copy.capacity = randPotCapacity(copy.potEffect);
  }
  if (copy.type === "arrow") copy.count = template?.count ?? 1;
  /* 複製コピーは元の擬態状態を引き継ぐ。元がひとくいばこならコピーもひとくいばこ、
     元が本物ならコピーは必ず本物で、新規抽選で化けることはない。 */
  if (source._hitokuibako) {
    copy._hitokuibako = { ...source._hitokuibako };
    copy._hitokuRolled = true;
    return copy;
  }
  return markHitokuibakoSafe(copy);
}

/* 変換の巻物の候補・重み・新品初期化は全入力で共通にする。 */
export function makeScrollTransformedItem(source, mode, random = Math.random, options = {}) {
  const rarityUp = { E: "D", D: "C", C: "B", B: "A", A: "S", S: "S" };
  const rarityDown = { E: "E", D: "E", C: "D", B: "C", A: "B", S: "A" };
  const floor = Number.isFinite(options.floor) ? options.floor : 1;
  const fallback = lootPoolForDungeon(
    ITEMS.filter((item) => item.type !== "gold" && !(item.effect === source.effect && item.type === source.type)),
    null,
    floor,
  );
  const targetRarity = mode.blessed ? rarityUp[source.rarity || "C"]
    : mode.cursed ? rarityDown[source.rarity || "C"] : null;
  const pool = targetRarity ? fallback.filter(item => item.rarity === targetRarity) : fallback;
  const template = pickLootFromPool(pool, "change", random) || pickLootFromPool(fallback, "change", random);
  if (!template) return null;
  const item = { ...template, id: uid() };
  /* 変化した先は本物。ひとくいばこの再抽選もしない。 */
  delete item._hitokuibako;
  item._hitokuRolled = true; item._hitokuVerified = true;
  if (template.type === "wand") item.charges = rollGeneratedWandCharges(template);
  if (template.type === "pen") item.charges = penInitialCharges(template, random);
  if (template.type === "arrow") item.count = template.count ?? 1;
  return maybeApplyInitialNegativeEquipmentPlus(item, random);
}

/** 願いの杖など、回数を増やせない杖か */
export function isNoChargeBoostWand(it) {
  return !!(it && it.type === "wand" && (it.effect === "wish" || it.noChargeBoost));
}

/** 生成時の杖の回数ロール。願い・祝福・呪いの杖と回数増加不可の杖は生成時の回数のまま（dungeon.js の生成規則と同じ）。 */
export function rollGeneratedWandCharges(item, rngFn = rng) {
  if (!item || item.type !== "wand") return item?.charges;
  if (isNoChargeBoostWand(item) || item.effect === "curse_wand" || item.effect === "bless_wand") {
    return item.charges || 1;
  }
  if (item.effect === "plain") {
    return rngFn(4, 7);
  }
  return Math.max(1, (item.charges || 1) + rngFn(-1, 1));
}

/* 直接操作で所持品へ仮移動した道具も、操作中は元の壺の枠を使う。 */
const potDirectUseSlots = new WeakMap();
const potDirectUseItems = new WeakSet();

export function reservePotSlotForDirectUse(pot, player, item) {
  const previous = potDirectUseSlots.get(pot);
  if (previous) potDirectUseItems.delete(previous.item);
  potDirectUseSlots.set(pot, { player, item });
  potDirectUseItems.add(item);
}

export function releasePotSlotForDirectUse(pot, item) {
  if (potDirectUseSlots.get(pot)?.item !== item) return;
  potDirectUseSlots.delete(pot);
  potDirectUseItems.delete(item);
}

export function canStealInventoryItem(item) {
  return item.type !== "goal" && !potDirectUseItems.has(item);
}

export function potOccupancyCount(pot) {
  if (!pot || typeof pot !== "object") return 0;
  if (pot.type && pot.type !== "pot") return 0;
  const staged = potDirectUseSlots.get(pot);
  const reserved = staged?.player.inventory.includes(staged.item) ? 1 : 0;
  return (pot.contents?.length || 0) + (pot.confinedMonsters?.length || 0) + reserved;
}

/** 壺がアイテムを受け入れられる状態か。 */
export function canAcceptPotItem(pot) {
  return !!pot && pot.type === "pot" && pot.potEffect !== "imprison" &&
    pot.shopPrice == null && pot._shopId == null &&
    potOccupancyCount(pot) < (pot.capacity ?? 3);
}

/** 保存の壺かどうか。壺の中で唯一、通常操作で出し入れできる。 */
export function isPreservationPot(pot) {
  return !!pot && pot.type === "pot" && pot.potEffect === "none";
}

/** 保存の壺から通常操作でアイテムを取り出せる状態か。 */
export function canTakeFromPot(pot) {
  return isPreservationPot(pot) && Array.isArray(pot.contents) && pot.contents.length > 0 &&
    pot.shopPrice == null && pot._shopId == null;
}

/**
 * UIに「出す」選択肢を表示するか。
 * 識別・未識別にかかわらず、中身が入っている保存の壺（未払い店品を除く）のみ表示する。
 */
export function canShowPotTakeAction(pot) {
  return canTakeFromPot(pot);
}

/** 通常の壺へ入れられるアイテム（入れ子・キー品・店の商品を除く）。 */
export function isPotStorableItem(item) {
  return !!item && typeof item.type === "string" && item.type !== "pot" && item.type !== "goal" &&
    item.shopPrice == null && item._shopId == null;
}

/** 足元アイテムの投入先にできる、所持中または足元の壺。 */
export function getPotInputTargets(player, dungeon) {
  const targets = [];
  for (let i = 0; i < (player?.inventory || []).length; i++) {
    const pot = player.inventory[i];
    if (canAcceptPotItem(pot)) targets.push({ pot, potIdx: i, floorPot: null });
  }
  for (const pot of dungeon?.items || []) {
    if (pot?.type === "pot" && pot.x === player?.x && pot.y === player?.y && canAcceptPotItem(pot)) {
      targets.push({ pot, potIdx: null, floorPot: pot });
    }
  }
  return targets;
}

/* 容量不足の判定を道具・閉じ込め敵で共通化する。通常の道具は従来どおり床へ出す。 */
export function reducePotCapacity(pot, amount, dg, p, ml, nameFn = null) {
  const next = Math.max(0, (pot.capacity ?? 1) - amount);
  /* 容量減少・破壊が起きる壺がひとくいばこなら、変化の代わりに出現する。 */
  if (pot?._hitokuibako && (next !== (pot.capacity ?? 1) || potOccupancyCount(pot) > next)
    && revealHitokuibakoOnItemChange(dg, pot, p, ml, { nameFn })) {
    return { broken: false, removedAt: -1, hitokuibako: true };
  }
  pot.capacity = next;
  if (potOccupancyCount(pot) <= next) return { broken: false, removedAt: -1 };
  const name = resolveItemName(pot, nameFn);
  const removedAt = p?.inventory?.indexOf(pot) ?? -1;
  const x = removedAt >= 0 ? p.x : (pot.x ?? p?.x);
  const y = removedAt >= 0 ? p.y : (pot.y ?? p?.y);
  if (removedAt >= 0) p.inventory.splice(removedAt, 1);
  else removeFloorItem(dg, pot);
  ml.push(`${name}が容量不足で割れた！`);
  if (pot.confinedMonsters?.length) {
    releaseConfinedMonstersFromPot(pot, dg, x, y, p, ml);
  }
  if (pot.potEffect !== "imprison") {
    const contents = [...(pot.contents || [])];
    pot.contents = [];
    const ft = new Set();
    for (const item of contents) placeItemAt(dg, x, y, item, ml, ft, 0, p);
  }
  return { broken: true, removedAt };
}

export function imprisonPotRemainingCapacity(pot) {
  return Math.max(0, (pot?.capacity ?? 3) - potOccupancyCount(pot));
}

export function canConfineMonsterInPot(mon) {
  if (!mon) return false;
  if (mon.isBoss) return false;
  if (mon.type === "shopkeeper") return false;
  if (!mon.sealed && mon.baseKind === "firedemon") return false;
  if (!mon.sealed && mon.baseKind === "synthmonster") return false;
  return true;
}

export const canConfineMonsterInImprisonPot = canConfineMonsterInPot;

export function confineMonsterInPot(pot, mon, dg, ml, nameFn = null, p = null) {
  if (pot?._hitokuibako) {
    revealHitokuibakoItem(dg, pot, p, ml, {
      x: mon?.x ?? pot.x,
      y: mon?.y ?? pot.y,
      beforeName: resolveItemName(pot, nameFn),
    });
    return false;
  }
  if (!pot.confinedMonsters) pot.confinedMonsters = [];
  const snap = JSON.parse(JSON.stringify(mon));
  pot.confinedMonsters.push(snap);
  const _mn = resolveItemName(mon, nameFn);
  const _pn = nameFn ? resolveItemName(pot, nameFn) : "壺";
  ml.push(`${_mn}を${_pn}に閉じ込めた！`);
  removeMonster(dg, mon);
  return true;
}

export const confineMonsterInImprisonPot = confineMonsterInPot;

/** 投入した道具を消費して蓄えない壺。 */
export function potConsumesInsertedContent(pot) {
  return !!pot && ["heal_pot", "klein", "wish_pot"].includes(pot.potEffect);
}

/** モンスターが現在浮遊しているか（固有浮遊・浮遊状態、封印・通常重力で解除、呪い重力で付与） */
export function isMonsterCurrentlyFloating(mon, dg, x = mon?.x, y = mon?.y) {
  if (!mon) return false;
  const magicImmune = !!(mon.magicImmune && !mon.sealed);
  return (monEffectiveFloat(mon) && (magicImmune || !hasGravityPentacle(dg, x, y))) ||
    (!magicImmune && !mon.sealed && !hasGravityPentacle(dg, x, y) && hasCursedGravityPentacle(dg, x, y));
}

export function canMonsterSurviveOnWater(mon, dg, x, y) {
  const tile = dg.map[y]?.[x];
  const onSpring = dg.springs?.some((s) => s.x === x && s.y === y);
  const onWater = tile === T.WATER || onSpring;
  if (!onWater) return true;
  /* 実効浮遊（封印・重力で無効、呪い重力で付与）・水生・水中歩行のみ生存 */
  return !!(mon.waterOnly || monEffectiveWaterWalker(mon) || isMonsterCurrentlyFloating(mon, dg, x, y));
}

function canEjectMonsterFromWaterTo(mon, dg, nx, ny, p, { allowSanctuary = false } = {}) {
  if (!canPlaceMonsterBody(dg, mon, nx, ny, p)) return false;
  for (const c of monsterBodyCells(mon, nx, ny)) {
    if (c.x < 0 || c.x >= MW || c.y < 0 || c.y >= MH) return false;
    const tile = dg.map[c.y]?.[c.x];
    if (tile === T.WALL || tile === T.BWALL || tile === T.WATER) return false;
    if (dg.springs?.some((s) => s.x === c.x && s.y === c.y)) return false;
    if (statueAt(dg, c.x, c.y)) return false;
    if (!allowSanctuary && !inMagicSealRoom(c.x, c.y, dg) &&
        dg.pentacles?.some((pc) => pc.kind === "sanctuary" && pc.x === c.x && pc.y === c.y)) {
      return false;
    }
  }
  return true;
}

function applySanctuaryForcedLanding(mon, dg, p, ml, luFn, killerMon = null, killFn = killMonster) {
  if (mon.isBoss) {
    mon._sanctuaryEntryDamageTurn = worldTickDamageTurnForCurrentAction(p);
    if (!blockLargeMonsterDamage(mon, p, ml)) {
      const _bd = bossInstantDeathDamage(mon);
      mon.hp -= _bd;
      ml.push(`${mon.name}は聖域の力に耐えたが${_bd}ダメージを受けた！`);
      if (mon.hp <= 0) killFn(mon, dg, p, ml, luFn, false, killerMon);
    }
    return !dg.monsters.includes(mon) ? "killed" : "damaged";
  }
  if (killerMon) {
    ml.push(`${mon.name}は聖域に吹き飛ばされ消滅した！`);
    trackMonster(mon);
    monsterDrop(mon, dg, ml, p);
    removeMonster(dg, mon);
    monLevelUp(killerMon, dg, ml);
  } else {
    const _se = Math.floor((mon.exp || 0) * ((p?.soyExpTurns || 0) > 0 ? 1.3 : 1));
    ml.push(`${mon.name}は聖域に吹き飛ばされ消滅した！(+${_se}exp${(p?.soyExpTurns || 0) > 0 ? " 醤油効果!" : ""})`);
    if (p) p.exp = (p.exp || 0) + _se;
    trackMonster(mon);
    monsterDrop(mon, dg, ml, p);
    removeMonster(dg, mon);
    luFn?.(p, ml);
  }
  return "killed";
}

function ejectMonsterFromWater(mon, dg, p, ml, luFn, killerMon = null, killFn = killMonster, { sealed = false } = {}) {
  const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]];
  for (const allowSanctuary of [false, true]) {
    for (const [dx, dy] of dirs) {
      const nx = mon.x + dx, ny = mon.y + dy;
      if (!canEjectMonsterFromWaterTo(mon, dg, nx, ny, p, { allowSanctuary })) continue;
      mon.x = nx;
      mon.y = ny;
      if (p?.capturedBy) releaseInvalidCapture(p, dg, ml);
      ml.push(sealed
        ? `封印で浮遊が解け、${mon.name}が水上から弾き出された！`
        : `${mon.name}は水から弾き出された！`);
      if (allowSanctuary && !inMagicSealRoom(mon.x, mon.y, dg) &&
          dg.pentacles?.some((pc) => pc.kind === "sanctuary" && monsterBodyCells(mon).some((c) => c.x === pc.x && c.y === pc.y))) {
        return applySanctuaryForcedLanding(mon, dg, p, ml, luFn, killerMon, killFn);
      }
      return "ejected";
    }
  }
  return null;
}

/** 強制移動等の着地点が水上なら、周囲1マスに陸地があれば弾き出し（重力下・泉上を除く）、逃げ場がなければ撃破／割合ダメージを与える。 */
export function drownMonsterIfNeeded(mon, dg, p, ml, luFn, killerMon = null) {
  if (!mon || !dg?.map || !dg.monsters?.includes(mon)) return false;
  const cells = monsterBodyCells(mon);
  if (cells.every((c) => canMonsterSurviveOnWater(mon, dg, c.x, c.y))) return false;
  const magicImmune = !!(mon.magicImmune && !mon.sealed);
  const underGravity = !magicImmune && cells.some((c) => hasGravityPentacle(dg, c.x, c.y));
  const onWaterTile = cells.some((c) => dg.map[c.y]?.[c.x] === T.WATER);
  if (!underGravity && onWaterTile) {
    const ejected = ejectMonsterFromWater(mon, dg, p, ml, luFn, killerMon);
    if (ejected === "ejected") return false;
    if (ejected) return ejected === "killed" || mon.hp <= 0;
  }
  if (mon.isBoss) {
    mon._waterEntryDamageTurn = worldTickDamageTurnForCurrentAction(p);
    if (blockLargeMonsterDamage(mon, p, ml)) return true;
    const _bd = bossInstantDeathDamage(mon);
    mon.hp -= _bd;
    ml.push(`${mon.name}は水没に耐えたが${_bd}ダメージを受けた！`);
    if (mon.hp <= 0) killMonster(mon, dg, p, ml, luFn, false, killerMon);
    return true;
  }
  mon.hp = 0;
  ml.push(`${mon.name}は水没した！`);
  killMonster(mon, dg, p, ml, luFn, false, killerMon);
  return true;
}

/**
 * 封印などで浮遊が落ち、深い水上に残った敵を周囲1マスの陸へ弾き出す（重力下・泉上では弾き出さず沈む）。
 * 逃げ場がなければ通常敵は即死、ボスは現在HPの1/4ダメージ。
 * @returns {"ejected"|"damaged"|"killed"|"ok"|null}
 */
export function resolveSealedFloatOnWater(m, dg, p, ml, luFn) {
  if (!m || !dg?.map || !ml) return null;
  if (!m.sealed) return null;
  /* まだ浮遊できている（一時floatTurns等）なら何もしない */
  if (monEffectiveFloat(m)) return "ok";
  if (m.waterOnly || monEffectiveWaterWalker(m)) return "ok";
  const cells = monsterBodyCells(m);
  const onWaterTile = cells.some((c) => dg.map[c.y]?.[c.x] === T.WATER);
  const onSpring = cells.some((c) => dg.springs?.some((s) => s.x === c.x && s.y === c.y));
  if (!onWaterTile && !onSpring) return "ok";

  const underGravity = !(m.magicImmune && !m.sealed) && cells.some((c) => hasGravityPentacle(dg, c.x, c.y));
  if (!underGravity && onWaterTile) {
    const ejected = ejectMonsterFromWater(m, dg, p, ml, luFn, null, killMonster, { sealed: true });
    if (ejected) return ejected;
  }
  if (m.isBoss) {
    m._waterEntryDamageTurn = worldTickDamageTurnForCurrentAction(p);
    if (blockLargeMonsterDamage(m, p, ml)) return "damaged";
    const _bd = bossInstantDeathDamage(m);
    m.hp -= _bd;
    ml.push(`封印で浮遊が解け、${m.name}は水没に耐えたが${_bd}ダメージを受けた！`);
    if (m.hp <= 0) {
      killMonster(m, dg, p, ml, luFn);
      return "killed";
    }
    return "damaged";
  }
  m.hp = 0;
  ml.push(`封印で浮遊が解け、${m.name}は逃げ場がなく即死した！`);
  killMonster(m, dg, p, ml, luFn);
  return "killed";
}

/**
 * モンスターに封印を付与し、水上浮遊の弾き出し／即死を解決する。
 */
export function applyMonsterSeal(target, dg, p, ml, luFn, opts = {}) {
  if (!target || isStatusImmune(target, ml, target?.name)) return null;
  if (blockLargeMonsterStatus(target, "seal", ml)) return null;
  startLargeMonsterStatusCooldown(target, "seal");
  const { blessed = false, sealedTurns = null, message = null } = opts;
  target.sealed = true;
  if (clearArmorBreathBuff(target) > 0) {
    ml.push(`${target.name}のロックアーマーの強化が封印で解除された！`);
  }
  if (clearDiamondWeaponBuff(target) > 0) {
    ml.push(`${target.name}のダイヤモンドウエポンの強化が封印で解除された！`);
  }
  const turns = sealedTurns != null
    ? sealedTurns
    : statusTurns("seal", { kind: "monster", blessed, target });
  target.sealedTurns = Math.max(target.sealedTurns || 0, turns);
  if (message) ml.push(message);
  else ml.push(`${target.name}は封印された！${isPermanentTurns(turns) ? "(永続)" : `(${turns}ターン)`}`);
  return resolveSealedFloatOnWater(target, dg, p, ml, luFn);
}

/**
 * 武器の攻撃時状態異常付与（鈍足・金縛り・睡眠・暗闇・混乱・幻惑・封印・影縫い）を共通処理する。
 * 状態異常防止・大型敵耐性・ボス半減を一貫して適用する。
 */
export function applyWeaponStatusInflictions(target, {
  hasAbility: abilityCheck,
  dungeon = null,
  player = null,
  messages = null,
  luFn = null,
  randomFn = Math.random,
} = {}) {
  if (!target || target.hp <= 0 || typeof abilityCheck !== "function") return;
  const ml = messages;
  const applyTimed = (statusKey, cooldownKey, prop, msg) => {
    if (isStatusImmune(target, ml, target.name)) return;
    if (blockLargeMonsterStatus(target, cooldownKey, ml)) return;
    startLargeMonsterStatusCooldown(target, cooldownKey);
    const resolvedTurns = statusTurns(statusKey, { kind: "monster", target });
    target[prop] = (target[prop] || 0) + resolvedTurns;
    ml?.push(`${target.name}${msg}(${resolvedTurns}ターン)`);
  };

  const entries = [
    ["inflict_slow", 0.1, () => {
      if (isStatusImmune(target, ml, target.name)) return;
      if (blockLargeMonsterStatus(target, "slow", ml)) return;
      startLargeMonsterStatusCooldown(target, "slow");
      if (target.isBoss && target._preSlowSpeed === undefined) target._preSlowSpeed = target.speed;
      target.speed = Math.max(0.25, (target.speed || 1) * 0.5);
      const st = target.isBoss ? statusTurns("bossSlow", { kind: "monster", target }) : 0;
      if (target.isBoss) target.bossSlowTurns = Math.max(target.bossSlowTurns || 0, st);
      ml?.push(`${target.name}は鈍足になった！${target.isBoss ? `(${st}ターン)` : "(永続)"}`);
    }],
    ["inflict_paralyze", 0.1, () => applyMonsterParalyze(target, { ml })],
    ["inflict_sleep", 0.1, () => applyTimed("sleep", "sleep", "sleepTurns", "は眠りに落ちた！")],
    ["inflict_darkness", 0.1, () => {
      if (target.type === "guard") {
        ml?.push(`${target.name}には暗闇が効かなかった！`);
        return;
      }
      const dt = statusTurns("darkness", { kind: "monster", target });
      if (applyMonsterDarkness(target, dt, ml) > 0) {
        ml?.push(`${target.name}は暗闇になった！(${dt}ターン)`);
      }
    }],
    ["inflict_confuse", 0.1, () => applyTimed("confuse", "confuse", "confusedTurns", "は混乱した！")],
    ["inflict_bewitch", 0.1, () => {
      const bt = statusTurns("bewitch", { kind: "monster", target });
      if (applyMonsterBewitch(target, bt, ml) > 0) {
        ml?.push(`${target.name}は幻惑状態になり逃げ出した！(${bt}ターン)`);
      }
    }],
    ["inflict_seal", 0.1, () => applyMonsterSeal(target, dungeon, player, ml, luFn)],
    ["inflict_immobile", 0.25, () => applyTimed("immobile", "immobile", "immobileTurns", "は影に縫い止められた！")],
  ];

  for (const [abId, chance, applyFn] of entries) {
    if (target.hp > 0 && abilityCheck(abId) && randomFn() < chance) {
      applyFn();
    }
  }
}

/**
 * プレイヤーに魔法封印を付与する（封印の罠と同じ sealedTurns）。
 * @returns {number} 付与したターン。防いだ場合は 0
 */
export function applyPlayerSeal(p, ml, opts = {}) {
  const {
    blessed = false,
    proofMsg = "封印効果を受けたが防具が防いだ！(耐封印)",
    durationMultiplier = 1,
  } = opts;
  if (!p) return 0;
  if (blockPlayerStatus(p, ml, { proofAbility: "seal_proof", proofMsg })) return 0;
  const turns = Math.max(1, Math.floor(statusTurns("seal", { kind: "player", blessed }) * Math.max(0, Number(durationMultiplier) || 0)));
  p.sealedTurns = (p.sealedTurns || 0) + turns;
  return turns;
}

/** 呪われた封印の薬：魔法封印・攻撃封印と、復活後のMP回復禁止を解除する。 */
export function curePlayerSealWithCursedPotion(p) {
  const hadMagic = (p?.sealedTurns || 0) > 0;
  const hadAttack = (p?.attackSealTurns || 0) > 0;
  const hadMp = (p?.mpSealTurns || 0) > 0;
  if (p) {
    p.sealedTurns = 0;
    p.attackSealTurns = 0;
    p.mpSealTurns = 0;
  }
  const parts = [];
  if (hadMagic) parts.push("魔法封印");
  if (hadAttack) parts.push("攻撃封印");
  if (hadMp) parts.push("MP回復禁止");
  if (parts.length) return `${parts.join("と")}が解けた！`;
  return "封印はかかっていなかった。";
}

function _isConfinedReleaseBlocked(dg, tx, ty, p, used) {
  if (tx < 0 || tx >= MW || ty < 0 || ty >= MH) return true;
  const tile = dg.map[ty]?.[tx];
  if (tile === T.WALL || tile === T.BWALL) return true;
  if (p && p.x === tx && p.y === ty) return true;
  if (monsterAt(dg, tx, ty)) return true;
  if (used.has(`${tx},${ty}`)) return true;
  return false;
}

function _findConfinedMonsterReleaseTile(dg, cx, cy, p, used) {
  for (const [dx, dy] of DRO) {
    const tx = cx + dx, ty = cy + dy;
    if (!_isConfinedReleaseBlocked(dg, tx, ty, p, used)) return { x: tx, y: ty };
  }
  return randomTeleportDest(dg, cx, cy, (x, y) => !_isConfinedReleaseBlocked(dg, x, y, p, used));
}

export function releaseConfinedMonstersFromPot(pot, dg, px, py, p, ml, releasedTargets) {
  const confined = pot.confinedMonsters || [];
  if (confined.length === 0) return;
  const used = new Set();
  for (const snap of confined) {
    const _pos = _findConfinedMonsterReleaseTile(dg, px, py, p, used);
    if (!_pos) {
      ml.push(`${snap.name}を出す場所がなく消えた…`);
      continue;
    }
    used.add(`${_pos.x},${_pos.y}`);
    if (!canMonsterSurviveOnWater(snap, dg, _pos.x, _pos.y)) {
      ml.push(`${snap.name}は水没した！`);
      continue;
    }
    const mon = {
      ...snap,
      id: uid(),
      x: _pos.x,
      y: _pos.y,
      turnAccum: 0,
      actionTime: p?.actionTime || 0,
      turnAttacks: 0,
      _phaseActionCount: 0,
      _movesMadeThisPhase: 0,
      aware: true,
      lastPx: p?.x ?? px,
      lastPy: p?.y ?? py,
    };
    for (const key of ["absentSince", "waitDuringAbsence", "_movedThisTurn", "_defHalfMagicReady", "_pentacleDrawReady", "_mimicReady", "_mimicSourceId", "_dreamEaterStrikeReady", "_krakInkReady"]) delete mon[key];
    dg.monsters.push(mon);
    releasedTargets?.add(mon);
    wakeIfDormant(mon);
    ml.push(`${mon.name}が現れた！`);
  }
  pot.confinedMonsters = [];
}

function _playerOnWaterTile(p, dg) {
  if (!dg?.map) return false;
  return dg.map[p.y]?.[p.x] === T.WATER || dg.springs?.some((s) => s.x === p.x && s.y === p.y);
}

export function confinePlayerInImprisonPot(pot, p, dg, ml, nameFn = null) {
  if (pot?._hitokuibako) {
    revealHitokuibakoItem(dg, pot, p, ml, {
      x: p?.x ?? pot.x,
      y: p?.y ?? pot.y,
      beforeName: resolveItemName(pot, nameFn),
    });
    return false;
  }
  const rem = imprisonPotRemainingCapacity(pot);
  if (rem <= 0) {
    ml.push("壺に空きがない。");
    return false;
  }
  const _pn = resolveItemName(pot, nameFn);
  const turns = rem * 10;
  p.potConfinedTurns = turns;
  p.potConfinedPotId = pot.id;
  if (_playerOnWaterTile(p, dg) && !hasRingEffect(p, "water_breath_ring")) {
    ml.push(`${_pn}が水中に沈んだ！`);
    ml.push(`${_pn}に入った！あと${turns}ターン動けない。水中では毎ターン息が詰まる…`);
  } else {
    ml.push(`${_pn}に入った！あと${turns}ターン動けない。敵に見つからない。`);
  }
  return true;
}

/** とじこめの壺から出たとき、壺を割って消す（閉じ込め敵がいれば放出） */
export function resolveImprisonPotExit(p, dg, ml, luFn, nameFn = null) {
  if (!p.potConfinedPotId) return;
  const potIdx = p.inventory?.findIndex((i) => i.id === p.potConfinedPotId && i.potEffect === "imprison") ?? -1;
  if (potIdx !== -1) {
    const pot = p.inventory[potIdx];
    scatterPotContents(pot, dg, p.x, p.y, p, ml, luFn, nameFn);
    p.inventory.splice(potIdx, 1);
  }
  delete p.potConfinedPotId;
}

/** @param {'floor'|'change'|'shop'|'drop'} [context='floor'] */
function dungeonLootOptions(options = {}) {
  return {
    dungeonType: options?.dungeonType ?? null,
    floor: Number.isFinite(options?.floor) ? options.floor : 1,
  };
}

function dungeonLootPool(pool, options = {}) {
  const { dungeonType, floor } = dungeonLootOptions(options);
  /* 変化・ゴミ箱・強欲な壺では、後の階の候補へフォールバックしない。 */
  if (dungeonType === "beginner" || dungeonType === "intermediate") {
    return pool.filter((item) => lootAllowedInDungeon(item, dungeonType, floor));
  }
  return lootPoolForDungeon(pool, dungeonType, floor);
}

export function makePot(context = "floor", options = {}) {
  const pool = dungeonLootPool(POTS, options);
  const t = pickLootFromPool(pool, context) || pick(pool);
  if (!t) return null;
  return { ...t, id: uid(), contents: [], confinedMonsters: [], capacity: randPotCapacity(t.potEffect) };
}

/**
 * 変化の大箱・変化の杖で使う通常アイテム抽選。
 * 宝石とキーアイテム、合成・特殊ドロップ専用アイテムは候補に含めない。
 * options を指定した場合は、現在のダンジョンと階の出現制限も適用する。
 */
export function makeChangeBoxItem(context = "change", options = {}) {
  const kinds = [
    "potion", "scroll", "pen", "weapon", "armor", "food", "wand",
    "arrow", "pot", "ring", "spellbook", "marker", "bottle", "gold",
  ];
  const kindPool = (kind) => {
    if (kind === "potion") return [...ITEMS.filter((i) => i.type === "potion"), WATER_BOTTLE];
    if (kind === "wand") return WANDS;
    if (kind === "pot") return POTS;
    if (kind === "ring") return RINGS;
    if (kind === "spellbook") return SPELLBOOKS;
    if (kind === "marker") return [MAGIC_MARKER];
    if (kind === "bottle") return [EMPTY_BOTTLE];
    if (kind === "arrow") return [...ITEMS.filter((i) => i.type === "arrow"), ARROW_T];
    if (kind === "gold") return ITEMS.filter((i) => i.type === "gold");
    return ITEMS.filter((i) => i.type === kind);
  };
  const availableKinds = kinds.filter((kind) => kind === "food" || dungeonLootPool(kindPool(kind), options).length > 0);
  const rt = pick(availableKinds.length > 0 ? availableKinds : kinds);
  if (rt === "food") return { ...genFood(), id: uid() };
  if (rt === "wand") {
    const pool = dungeonLootPool(WANDS, options);
    const wt = pickLootFromPool(pool, context) || pick(pool);
    return { ...wt, id: uid(), charges: rollGeneratedWandCharges(wt) };
  }
  if (rt === "pot") return makePot(context, options);
  if (rt === "ring") {
    const pool = dungeonLootPool(RINGS, options);
    const ring = { ...(pickLootFromPool(pool, context) || pick(pool)), id: uid() };
    return applyGeneratedRingPlus(ring);
  }
  if (rt === "spellbook") {
    const pool = dungeonLootPool(SPELLBOOKS, options);
    const sb = pickLootFromPool(pool, context) || pick(pool);
    return { ...sb, id: uid() };
  }
  if (rt === "marker") return { ...MAGIC_MARKER, id: uid() };
  if (rt === "bottle") return { ...EMPTY_BOTTLE, id: uid() };
  if (rt === "arrow") {
    const arrowPool = dungeonLootPool(kindPool("arrow"), options);
    const at = pickLootFromPool(arrowPool, context) || pick(arrowPool);
    return { ...at, id: uid(), count: rollArrowBundleCount(at.name, "loot") ?? rng(3, 15) };
  }
  const pool = dungeonLootPool(kindPool(rt), options);
  const tmpl = pickLootFromPool(pool, context) || pick(pool);
  if (rt === "gold") {
    const range = ordinaryFloorGoldRange(options.floor);
    return { ...tmpl, id: uid(), value: rng(range.min, range.max) };
  }
  const changedItem = { ...tmpl, id: uid() };
  if (changedItem.type === "pen") changedItem.charges = penInitialCharges(changedItem);
  return maybeApplyInitialNegativeEquipmentPlus(changedItem);
}

/** ガチャマシーンの景品を生成する。指定レア度はそのレア度、未指定はD/Eから抽選する。 */
export function makeGachaPrize(rarity = null, floor = 1) {
  const all = lootPoolForDungeon([...ITEMS, ...WANDS, ...POTS, ...SPELLBOOKS, ...RINGS,
    EMPTY_BOTTLE, WATER_BOTTLE, BLANK_SCROLL, MAGIC_MARKER, ARROW_T]
    .filter((item) => item && item.type !== "gem" && item.type !== "goal" && item.effect !== "wish" && item.potEffect !== "wish_pot"), null, floor);
  const targetRarities = ["A", "B", "C", "D", "E"].includes(rarity) ? [rarity] : ["D", "E"];
  const pool = all.filter((item) => targetRarities.includes(item.rarity));
  const tmpl = pickGachaTemplate(pool.length ? pool : all) || makeChangeBoxItem("floor", { floor });
  if (tmpl.type === "food") return { ...genFood(), id: uid() };
  if (tmpl.type === "pot") return { ...tmpl, id: uid(), contents: [], confinedMonsters: [], capacity: randPotCapacity(tmpl.potEffect) };
  if (tmpl.type === "ring") return applyGeneratedRingPlus({ ...tmpl, id: uid() });
  if (tmpl.type === "arrow") return { ...tmpl, id: uid(), count: rollArrowBundleCount(tmpl.name, "loot") ?? rng(3, 15) };
  if (tmpl.type === "wand") return { ...tmpl, id: uid(), charges: rollGeneratedWandCharges(tmpl) };
  if (tmpl.type === "pen" || tmpl.type === "marker") return { ...tmpl, id: uid(), charges: penInitialCharges(tmpl) };
  return maybeApplyInitialNegativeEquipmentPlus({ ...tmpl, id: uid() });
}

/** ガチャマシーンを破壊し、景品を1個だけ通常の床配置ルールで落とす。 */
export function breakGachaMachine(machine, dg, ml, p = null, nameFn = null) {
  if (!isGachaMachine(machine) || !dg?.gachaMachines?.includes(machine)) return false;
  const x = machine.x, y = machine.y;
  dg.gachaMachines = dg.gachaMachines.filter((entry) => entry !== machine);
  if (machine.shopId != null && p) {
    declareShopTheft(p, dg, ml, { forceAll: true, message: "店内のガチャマシーンを壊した！泥棒扱いになった！" });
  }
  const isSoldOut = (machine.box?.length ?? 0) === 0;
  const prizeRarity = isSoldOut ? "A" : drawFromGachaBox(machine);
  const prize = makeGachaPrize(prizeRarity, Number.isFinite(p?.depth) ? p.depth : 1);
  const ft = new Set();
  placeItemAt(dg, x, y, prize, ml, ft, 0, p);
  if (isSoldOut) {
    ml.push(`${machine.name || "ガチャマシーン"}が壊れた！奥底から最後の景品、${resolveItemName(prize, nameFn)}が落ちた！`);
  } else {
    ml.push(`${machine.name || "ガチャマシーン"}が壊れた！${resolveItemName(prize, nameFn)}が1個落ちた！`);
  }
  return true;
}

function applyAltarPunishment(victim, dg, ml, p = null, luFn = null) {
  if (!victim) return false;
  if (consumeBarrier(victim, ml)) return true;
  const victimName = victim.name || (victim === p ? "あなた" : "破壊者");
  const damage = rng(20, 30);
  if (victim === p) {
    p.deathCause = "祭壇の罰により";
    p.hp -= damage;
  } else {
    victim.hp -= damage;
  }
  ml.push(`${victimName}に祭壇の罰が下った！${damage}ダメージ！`);

  /* HP0になった対象には罰の状態異常を重ねない。プレイヤーの自動ターンや
     モンスターの撃破後処理に、睡眠・鈍足などを持ち越させない。 */
  if (victim.hp <= 0) {
    clearStatusEffectsOnHpZero(victim);
    if (victim !== p) killMonster(victim, dg, p, ml, luFn, true, null, false, false, false, "祭壇の罰");
    return true;
  }

  if (isStatusImmune(victim, ml, victimName)) return true;
  const statusKind = victim === p ? "player" : "monster";
  const sleepTurns = statusTurns("sleep", { kind: statusKind, target: victim });
  const confuseTurns = statusTurns("confuse", { kind: statusKind, target: victim });
  const slowTurns = statusTurns("slow", { kind: statusKind, target: victim });
  const _monsterVictim = victim !== p;
  const _allowSleep = !_monsterVictim || !blockLargeMonsterStatus(victim, "sleep", ml);
  const _allowConfuse = !_monsterVictim || !blockLargeMonsterStatus(victim, "confuse", ml);
  const _allowSlow = !_monsterVictim || !blockLargeMonsterStatus(victim, "slow", ml);
  if (_allowSleep) {
    if (_monsterVictim) startLargeMonsterStatusCooldown(victim, "sleep");
    victim.sleepTurns = Math.max(victim.sleepTurns || 0, sleepTurns);
  }
  if (_allowConfuse) {
    if (_monsterVictim) startLargeMonsterStatusCooldown(victim, "confuse");
    if (_monsterVictim) victim.confusedTurns = Math.max(victim.confusedTurns || 0, confuseTurns);
    else applyPlayerConfusion(victim, confuseTurns, ml, { mode: "max" });
  }
  if (_allowSlow) {
    if (_monsterVictim) startLargeMonsterStatusCooldown(victim, "slow");
    victim.slowTurns = Math.max(victim.slowTurns || 0, slowTurns);
    if (_monsterVictim) {
      if (victim.isBoss && victim._preSlowSpeed === undefined) victim._preSlowSpeed = victim.speed;
      victim.speed = Math.max(0.25, (victim.speed || 1) * 0.5);
      if (victim.isBoss) victim.bossSlowTurns = Math.max(victim.bossSlowTurns || 0, statusTurns("bossSlow", { kind: "monster", target: victim }));
    }
  }
  if (victim === p) {
    const paralyzeTurns = statusTurns("paralyze", { kind: "player" });
    applyPlayerParalyze(victim, paralyzeTurns, { mode: "max" });
    ml.push(isYogurtImmune(victim)
      ? `${victimName}は眠り・金縛り・鈍足になった！(${sleepTurns}/${paralyzeTurns}/${slowTurns}ターン)`
      : `${victimName}は眠り・混乱・金縛り・鈍足になった！(${sleepTurns}/${confuseTurns}/${paralyzeTurns}/${slowTurns}ターン)`);
  } else {
    const _allowParalyze = !blockLargeMonsterStatus(victim, "paralyze", ml);
    const paralyzeTurns = _allowParalyze ? applyMonsterParalyze(victim, { ml: null }) : 0;
    const _applied = [
      _allowSleep && `眠り(${sleepTurns})`,
      _allowConfuse && `混乱(${confuseTurns})`,
      _allowParalyze && `金縛り(${paralyzeTurns >= PERMANENT_TURNS ? "永続" : `${paralyzeTurns}ターン`})`,
      _allowSlow && `鈍足(${slowTurns})`,
    ].filter(Boolean);
    ml.push(_applied.length ? `${victimName}は${_applied.join("・")}になった！` : `${victimName}は状態異常耐性中で影響を受けなかった！`);
  }
  if (victim.hp <= 0 && victim !== p) {
    killMonster(victim, dg, p, ml, luFn, true);
  }
  return true;
}

/** 祭壇を壊し、判明している破壊者へ天罰を与えて司祭を敵対させる。 */
export function breakAltar(altar, dg, ml, p = null, breaker = undefined, luFn = null) {
  if (!altar || !dg?.altars?.includes(altar)) return false;
  const victim = breaker === undefined ? p : breaker;
  const priest = dg.monsters?.find((monster) => monster.isAltarPriest && monster.hp > 0 &&
    (monster.id === altar.priestId || monster.altarId === altar.id));
  dg.altars = dg.altars.filter((entry) => entry !== altar && entry.id !== altar.id);
  ml.push(`${altar.name || "祭壇"}が壊れた！`);
  if (priest && victim) {
    if (victim === p) markShopkeeperHostileToPlayer(priest, dg, p, ml);
    else beginNpcRetaliation(priest, victim, ml);
  }
  applyAltarPunishment(victim, dg, ml, p, luFn);
  return true;
}

function breakGachaMachinesInRadius(dg, cx, cy, radius, ml, p = null, nameFn = null) {
  for (const machine of [...(dg?.gachaMachines || [])]) {
    if (Math.max(Math.abs(machine.x - cx), Math.abs(machine.y - cy)) <= radius) {
      breakGachaMachine(machine, dg, ml, p, nameFn);
    }
  }
}

/** 店内のガチャマシーンを店外へ動かした時点で泥棒扱いにする。 */
export function checkGachaShopTheft(machine, dg, p, ml) {
  if (!isGachaMachine(machine) || machine.shopId == null || !p) return false;
  if (isInsideGachaShop(machine, dg)) return false;
  declareShopTheft(p, dg, ml, { forceAll: true, message: "店内のガチャマシーンを店外へ出した！泥棒扱いになった！" });
  return true;
}

/** ニトロ箱の中身を消滅させ、半径2マスの爆発へ変換する。箱自身は先に除去して再帰爆発を防ぐ。 */
export function detonateNitroBox(bb, dg, p, ml, luFn, nameFn = null, center = null, killerMon = null, context = {}) {
  if (!bb || bb.kind !== "nitro" || !dg) return false;
  const x = center?.x ?? bb.x, y = center?.y ?? bb.y;
  const contents = [...(bb.contents || [])];
  bb.contents = [];
  stageBigbox(bb);
  dg.bigboxes = (dg.bigboxes || []).filter((b) => b !== bb);
  for (const item of contents) {
    /* ひとくいばこも含めアイテムのまま爆発で消滅し出現しない */
    ml.push(`${resolveItemName(item, nameFn)}がニトロ箱の爆発で消滅した！`);
  }
  doGunpowderExplosion(x, y, dg, p, ml, luFn, "ニトロ箱", killerMon, context);
  return true;
}

/** 換金の大箱：中身を売値相当の金貨に変える。所持金は増やさない。キーアイテムは対象外。 */
export function convertGreedBoxItem(bb, item, uidFn = uid, dg = null, p = null, ml = null, nameFn = null) {
  if (!bb || !item || item.type === "goal") return null;
  if (item.type === "gold") return { converted: false, gold: item };
  /* お金に変わる場合はひとくいばこでも出現せず、そのまま金貨になる。 */
  const goldValue = Math.max(1, itemPrice(item));
  const gold = { name: "金貨", type: "gold", value: goldValue, tile: 22, id: uidFn() };
  const idx = bb.contents?.indexOf(item) ?? -1;
  if (idx >= 0) bb.contents[idx] = gold;
  else (bb.contents ||= []).push(gold);
  return { converted: true, gold };
}

/** 大箱が壊れたときの共通処理。ニトロ箱は破壊時に爆発し、ゴミ箱だけは追加で変化抽選品を落とす。 */
export function breakBigboxContents(bb, dg, ml, nameFn = null, dropX = null, dropY = null, options = {}) {
  if (!bb || !dg) return;
  if (bb.kind === "nitro") {
    detonateNitroBox(bb, dg, options.player || null, ml, options.luFn || null, nameFn, { x: dropX, y: dropY }, options.killerMon || null, options);
    return;
  }
  const x = dropX ?? bb.x;
  const y = dropY ?? bb.y;
  if (bb.kind === "monster") {
    const contents = [...(bb.contents || [])];
    bb.contents = [];
    stageBigbox(bb);
    dg.bigboxes = (dg.bigboxes || []).filter((b) => b !== bb);
    const depth = Math.max(0, (options.player?.depth ?? 1) - 1);
    const _bbPool = resolveRuntimeSpawnPoolFloor(dg, (options.player?.depth ?? depth + 1));
    /* ひとくいばこが化けていた中身は、ランダムな敵ではなく正体を現す。 */
    let _hitokuSpawned = 0;
    const _normalContents = [];
    for (const item of contents) {
      if (item?._hitokuibako) {
        const _before = dg.monsters?.length || 0;
        revealHitokuibakoOnItemChange(dg, item, options.player || null, ml, { x, y, nameFn });
        if ((dg.monsters?.length || 0) > _before) _hitokuSpawned++;
      } else {
        _normalContents.push(item);
      }
    }
    const spawned = _normalContents.length > 0
      ? spawnMonsters(dg, _normalContents.length, depth, x, y, options.player || null, { aware: true, immediateAct: true, poolFloor: _bbPool })
      : 0;
    if (contents.length > 0) {
      ml.push(`${resolveItemName(bb, nameFn)}が壊れ、中身が${spawned + _hitokuSpawned}体の敵に変わった！`);
      if (spawned + _hitokuSpawned < contents.length) ml.push(`${contents.length - spawned - _hitokuSpawned}体は出現場所がなく消滅した。`);
    } else {
      ml.push(`${resolveItemName(bb, nameFn)}が壊れた！（中は空だった）`);
    }
    if (bb.confinedMonsters?.length) releaseConfinedMonstersFromPot(bb, dg, x, y, options.player || null, ml);
    return;
  }
  /* 中身の着地で罠・爆発が起きても、同じ箱を再度破壊しないよう先に除去する。 */
  const contents = [...(bb.contents || [])];
  bb.contents = [];
  stageBigbox(bb);
  dg.bigboxes = (dg.bigboxes || []).filter((b) => b !== bb);
  const ft = new Set();
  for (const item of contents) placeItemAt(dg, x, y, item, ml, ft, 0, options.player || null);
  if (bb.kind === "trash") {
    const loot = makeChangeBoxItem("change", {
      dungeonType: dg?.dungeonType ?? options?.player?.dungeonType ?? null,
      floor: Number.isFinite(options?.player?.depth) ? options.player.depth : 1,
    });
    placeItemAt(dg, x, y, loot, ml, ft, 0, options.player || null);
    ml.push(`ゴミ箱から${resolveItemName(loot, nameFn)}が飛び出した！`);
  }
  /* 投げ込まれて保持されていたモンスターは、箱が壊れると解き放たれる。 */
  if (bb.confinedMonsters?.length) releaseConfinedMonstersFromPot(bb, dg, x, y, options.player || null, ml);
}

/** 唐辛子・胡椒の壺：容量が残ったまま割れたとき、周囲のキャラを暗闇にする。 */
function applySpiceDarknessSplash(pot, dg, px, py, p, ml, nameFn = null) {
  if (!pot || !["spicy", "pepper"].includes(pot.potEffect)) return false;
  if (potOccupancyCount(pot) >= (pot.capacity ?? 3)) return false;

  const _label = pot.potEffect === "pepper" ? "胡椒" : "唐辛子";
  ml.push(`${resolveItemName(pot, nameFn)}が割れて${_label}の粉が舞い、周囲が暗闇に包まれた！`);
  pushSplashAnim(px, py, "#6666aa");
  const seenMonsters = new Set();
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const tx = px + dx, ty = py + dy;
      if (tx < 0 || tx >= MW || ty < 0 || ty >= MH) continue;

      if (p && p.x === tx && p.y === ty) {
        if (hasAbility(p.armor, "darkness_proof")) {
          ml.push("防具が粉を防いだ！暗闇にならなかった。(耐暗闇)");
        } else if (!isStatusImmune(p, ml) && !consumeBarrier(p, ml)) {
          const _dt = statusTurns("darkness", { kind: "player" });
          p.darknessTurns = (p.darknessTurns || 0) + _dt;
          ml.push(`粉を浴びて暗闇になった！視界が1マスになる！(${_dt}ターン)`);
        }
      }

      const mon = monsterAt(dg, tx, ty);
      if (mon && !seenMonsters.has(mon)) {
        seenMonsters.add(mon);
        wakeIfDormant(mon, ml);
        if (!consumeBarrier(mon, ml)) {
          const _dt = statusTurns("darkness", { kind: "monster", target: mon });
          if (applyMonsterDarkness(mon, _dt, ml) > 0) ml.push(`${mon.name}は暗闇になった！(${_dt}ターン)`);
        }
      }
    }
  }
  return true;
}

export function scatterPotContents(pot, dg, px, py, p, ml, luFn, nameFn = null, context = {}) {
  const _pn = resolveItemName(pot, nameFn);
  if (pot?._hitokuibako) {
    if (!revealHitokuibakoItem(dg, pot, p, ml, { x: px, y: py, beforeName: _pn, luFn })) {
      if (!dg.items?.includes(pot) && !p?.inventory?.includes(pot)) {
        placeItemAt(dg, px, py, pot, ml, new Set(), 0, p);
      }
    }
    return;
  }
  const occupied = potOccupancyCount(pot);
  /* 強欲な壺：中身＋残り容量分のランダムアイテムを出す */
  if (pot.potEffect === "greed") {
    const _remaining = Math.max(0, (pot.capacity ?? 4) - occupied);
    ml.push(`${_pn}が割れた！`);
    if (pot.confinedMonsters?.length) releaseConfinedMonstersFromPot(pot, dg, px, py, p, ml);
    const ft = new Set();
    for (const item of (pot.contents || [])) {
      placeItemAt(dg, px, py, item, ml, ft, 0, p);
    }
    if (_remaining > 0) {
      ml.push(`${_remaining}個のランダムなアイテムが飛び出した！`);
      const _lootOptions = {
        dungeonType: dg?.dungeonType ?? p?.dungeonType ?? null,
        floor: Number.isFinite(p?.depth) ? p.depth : 1,
      };
      const _greedPool = dungeonLootPool(ITEMS, _lootOptions);
      for (let i = 0; i < _remaining; i++) {
        /* 変化の大箱と同系統（weight＋一定確率で均等） */
        const _riTemplate = pickLootFromPool(_greedPool, "change") || pick(_greedPool);
        if (!_riTemplate) continue;
        const _ri = maybeApplyInitialNegativeEquipmentPlus({ ..._riTemplate, id: uid() });
        if (_ri.type === 'gold') _ri.value = rng(20, 80);
        placeItemAt(dg, px, py, _ri, ml, ft, 0, p);
      }
    }
    return;
  }
  /* とじこめの壺：閉じ込めた敵を放出 */
  if (pot.potEffect === "imprison") {
    ml.push(`${_pn}が割れた！`);
    releaseConfinedMonstersFromPot(pot, dg, px, py, p, ml);
    return;
  }
  applySpiceDarknessSplash(pot, dg, px, py, p, ml, nameFn);
  if (pot.confinedMonsters?.length) releaseConfinedMonstersFromPot(pot, dg, px, py, p, ml);
  /* 回復の壺：命中した対象を回復（アンデッドはダメージ） */
  if (pot.potEffect === "heal_pot") {
    const _hpAmt = Math.max(0, (pot.capacity ?? 3) - occupied) * 100;
    ml.push(`${_pn}が割れた！`);
    if (_hpAmt > 0) {
      const _hm = monsterAt(dg, px, py);
      if (_hm) {
        if (_hm.kind === "undead") {
          _hm.hp -= _hpAmt;
          ml.push(`回復の光が${_hm.name}に${_hpAmt}ダメージを与えた！`);
          if (_hm.hp <= 0) killMonster(_hm, dg, p, ml, luFn, false, context.killerMon || null);
        } else {
          const _prev = _hm.hp;
          _hm.hp = Math.min(_hm.maxHp, _hm.hp + _hpAmt);
          ml.push(`${_hm.name}のHPが${_hm.hp - _prev}回復した！`);
        }
      }
      if (p && p.x === px && p.y === py) {
        const _isReverseHp = (p.reverseTurns || 0) > 0;
        const _hpRoom = Math.max(0, p.maxHp - p.hp);
        const _healIntent = _hpRoom > 0 ? Math.min(_hpAmt, _hpRoom) : (_isReverseHp ? _hpAmt : 0);
        if (_healIntent > 0) {
          if (_isReverseHp) {
            p.hp += _healIntent;
            ml.push(`HPが${_healIntent}ダメージを受けた！`);
          } else {
            const _prevHp = p.hp;
            p.hp = Math.min(p.maxHp, p.hp + _healIntent);
            if (p.hp > _prevHp) ml.push(`HPが${p.hp - _prevHp}回復した！`);
          }
        }
      }
    }
    return;
  }
  /* 火薬壺は割れると爆発（中身も消える） */
  if (pot.potEffect === "gunpowder") {
    doGunpowderExplosion(px, py, dg, p, ml, luFn, _pn, context.killerMon || null, context);
    return;
  }
  /* 油系壺：満タンでない場合は周囲8マスに油が飛散 */
  const _oilEffects = { olive: "オリーブオイル", sesame: "ごま油", butter: "バター", mayonnaise: "マヨネーズ" };
  if (_oilEffects[pot.potEffect] && occupied < (pot.capacity ?? 3)) {
    ml.push(`${_pn}が割れて${_oilEffects[pot.potEffect]}が飛び散った！`);
    pushSplashAnim(px, py, "#ccaa44");
    dg.oilyTiles = dg.oilyTiles || [];
    const _largeOilTargets = new Set();
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const tx = px + dx, ty = py + dy;
        if (tx < 0 || tx >= MW || ty < 0 || ty >= MH) continue;
        if (dg.map[ty][tx] === T.WALL || dg.map[ty][tx] === T.BWALL) continue;
        if (statueAt(dg, tx, ty)) continue;
        if (!dg.oilyTiles.some(t => t.x === tx && t.y === ty))
          dg.oilyTiles.push({ x: tx, y: ty });
        const mon = monsterAt(dg, tx, ty);
        if (mon) {
          const _largeOilTarget = monsterBodySize(mon) > 1;
          const _duplicateLargeOilTile = _largeOilTarget && _largeOilTargets.has(mon);
          if (_largeOilTarget) _largeOilTargets.add(mon);
          if (!_duplicateLargeOilTile && !blockLargeMonsterStatus(mon, "oily", ml)) {
            startLargeMonsterStatusCooldown(mon, "oily");
            const _ot = statusTurns("oily", { kind: "monster", target: mon });
            mon.oilyTurns = (mon.oilyTurns || 0) + _ot;
            ml.push(`${mon.name}は油まみれになった！(${_ot}ターン)`);
          }
        }
        if (tx === p.x && ty === p.y) {
          if (!isStatusImmune(p, ml)) {
            const _ot = statusTurns("oily", { kind: "player" });
            p.oilyTurns = (p.oilyTurns || 0) + _ot;
            ml.push(`油を浴びた！炎ダメージが2倍になる！(${_ot}ターン)`);
          }
        }
        /* 油がかかったマスの非永続罠を消滅 */
        const _oilTrap = dg.traps?.find(t => t.x === tx && t.y === ty && !t.permanent);
        if (_oilTrap) removeTrap(dg, _oilTrap, ml, { message: `油で${_oilTrap.name}が消えた！`, p });
      }
    }
    /* 油がかかったマスの魔方陣を消滅 */
    if (dg.pentacles?.length > 0) {
      const _oiledPcs = dg.pentacles.filter(pc => dg.oilyTiles.some(t => t.x === pc.x && t.y === pc.y));
      if (_oiledPcs.length > 0) {
        dg.pentacles = dg.pentacles.filter(pc => !_oiledPcs.includes(pc));
        for (const _opc of _oiledPcs) ml.push(`油が${_opc.name}を消した！`);
      }
    }
    if (pot.contents?.length > 0) {
      const ft = new Set();
      for (const item of pot.contents) {
        placeItemAt(dg, px, py, item, ml, ft, 0, p);
      }
    }
    return;
  }
  if (occupied === 0) {
    ml.push(`${_pn}は割れた！（中は空だった）`);
    return;
  }
  ml.push(`${_pn}が割れて中身が飛び出した！`);
  const ft = new Set();
  for (const item of pot.contents) {
    placeItemAt(dg, px, py, item, ml, ft, 0, p);
  }
}

/* 吸い出しの巻物：壺を割らずに中身を吸い出して足元にばらまく
 * cursed=true の場合は壺を割って中身を散らかし、壺をインベントリから削除する。
 * 戻り値: { potRemovedAt: number|null }（cursedで壺を削除した場合のインベントリindex、それ以外はnull）。
 *   呼び出し側は scrollIdx 等の補正に使う。 */
export function extractPotContents(pot, dg, px, py, p, ml, luFn, blessed, cursed = false) {
  if (cursed) {
    const _idx = p?.inventory ? p.inventory.indexOf(pot) : -1;
    if (_idx !== -1) p.inventory.splice(_idx, 1);
    else removeFloorItem(dg, pot);
    /* 破壊予定の壺を先に外し、散乱中の爆風が同じ壺を再び割らないようにする。 */
    scatterPotContents(pot, dg, px, py, p, ml, luFn);
    pot.contents = [];
    ml.push("【呪】");
    return { potRemovedAt: _idx !== -1 ? _idx : null };
  }
  if (pot.potEffect === "gunpowder") {
    if (pot._hitokuibako && revealHitokuibakoOnItemChange(dg, pot, p, ml, { x: px, y: py })) {
      return { potRemovedAt: null };
    }
    if (pot.confinedMonsters?.length) releaseConfinedMonstersFromPot(pot, dg, px, py, p, ml);
    ml.push(`${resolveItemName(pot)}から火薬が吸い出され爆発した！`);
    doGunpowderExplosion(px, py, dg, p, ml, luFn, resolveItemName(pot));
    return { potRemovedAt: null };
  }
  /* 中身を先に切り離す。途中で壺が壊れても、放出済みの道具をもう一度出さない。 */
  const occupied = potOccupancyCount(pot);
  const _oilEffects = { olive: "オリーブオイル", sesame: "ごま油", butter: "バター", mayonnaise: "マヨネーズ" };
  if (pot._hitokuibako && _oilEffects[pot.potEffect] && occupied < (pot.capacity ?? 3)
    && revealHitokuibakoOnItemChange(dg, pot, p, ml, { x: px, y: py })) {
    return { potRemovedAt: null };
  }
  const contents = [...(pot.contents || [])];
  pot.contents = [];
  if (pot.confinedMonsters?.length) releaseConfinedMonstersFromPot(pot, dg, px, py, p, ml);
  if (_oilEffects[pot.potEffect] && occupied < (pot.capacity ?? 3)) {
    ml.push(`${resolveItemName(pot)}から${_oilEffects[pot.potEffect]}が溢れ出た！`);
    pushSplashAnim(px, py, "#ccaa44");
    dg.oilyTiles = dg.oilyTiles || [];
    const _largeOilTargets = new Set();
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const tx = px + dx, ty = py + dy;
        if (tx < 0 || tx >= MW || ty < 0 || ty >= MH) continue;
        if (dg.map[ty][tx] === T.WALL || dg.map[ty][tx] === T.BWALL) continue;
        if (statueAt(dg, tx, ty)) continue;
        if (!dg.oilyTiles.some(t => t.x === tx && t.y === ty)) dg.oilyTiles.push({ x: tx, y: ty });
        const _om = monsterAt(dg, tx, ty);
        if (_om) {
          const _largeOilTarget = monsterBodySize(_om) > 1;
          const _duplicateLargeOilTile = _largeOilTarget && _largeOilTargets.has(_om);
          if (_largeOilTarget) _largeOilTargets.add(_om);
          if (!_duplicateLargeOilTile && !blockLargeMonsterStatus(_om, "oily", ml)) {
            startLargeMonsterStatusCooldown(_om, "oily");
            const _ot = statusTurns("oily", { kind: "monster", target: _om });
            _om.oilyTurns = (_om.oilyTurns || 0) + _ot;
            ml.push(`${_om.name}は油まみれになった！(${_ot}ターン)`);
          }
        }
        if (tx === p.x && ty === p.y) {
          if (!isStatusImmune(p, ml)) {
            const _ot = statusTurns("oily", { kind: "player" });
            p.oilyTurns = (p.oilyTurns || 0) + _ot;
            ml.push(`油を浴びた！炎ダメージが2倍になる！(${_ot}ターン)`);
          }
        }
        const _ot = dg.traps?.find(t => t.x === tx && t.y === ty && !t.permanent);
        if (_ot) removeTrap(dg, _ot, ml, { message: `油で${_ot.name}が消えた！`, p });
      }
    }
    if (dg.pentacles?.length > 0) {
      const _opc = dg.pentacles.filter(pc => dg.oilyTiles.some(t => t.x === pc.x && t.y === pc.y));
      if (_opc.length > 0) { dg.pentacles = dg.pentacles.filter(pc => !_opc.includes(pc)); for (const _op of _opc) ml.push(`油が${_op.name}を消した！`); }
    }
  }
  const ft = new Set();
  if (contents.length > 0) {
    ml.push(`${resolveItemName(pot)}から中身が飛び出した！`);
    for (const item of contents) { placeItemAt(dg, px, py, item, ml, ft, 0, p); }
  } else if (occupied === 0) {
    ml.push(`${resolveItemName(pot)}は空だった。`);
  }
  if (blessed) {
    if (!revealHitokuibakoOnItemChange(dg, pot, p, ml, { x: px, y: py })) {
      pot.capacity = (pot.capacity ?? 1) + 1;
      ml.push(`${resolveItemName(pot)}の容量が1増えた！(${pot.capacity})【祝】`);
    }
  }
  return { potRemovedAt: null };
}

/* ===== WEAPON / ARMOR ABILITIES ===== */
export const CRITICAL_ABILITY_IDS = [
  "critical", "critical_oni_club", "critical_war_god_axe", "critical_cat_claw",
];

/** 武器に宿る会心能力の合計率。各系統は合成で1回ずつ加算する。 */
export function weaponCriticalRate(weapon, sesameActive = false) {
  const abilities = new Set([
    ...(weapon?.abilities || []),
    ...(weapon?.ability ? [weapon.ability] : []),
  ]);
  const criticalKinds = CRITICAL_ABILITY_IDS.reduce((n, id) => n + (abilities.has(id) ? 1 : 0), 0);
  const sesameBonus = sesameActive ? 0.25 : 0;
  return Math.min(1, criticalKinds * 0.25 + sesameBonus);
}

export function weaponCriticalDamageMultiplier(weapon) {
  return hasAbility(weapon, "critical_damage_3x") ? 3 : 2;
}

export const WEAPON_ABILITIES = [
  { id:"reach",         name:"長柄",      desc:"2マス先の敵まで攻撃できる" },
  { id:"frontal_sweep", name:"三方向攻撃", desc:"正面・左前・右前の隣接3マスを攻撃する。大型敵の体に攻撃範囲が複数重なる場合、重なったマスの数だけ攻撃する", specialOnly:true },
  { id:"bane_beast",    name:"獣特効",    desc:"獣系の敵(ネズミ・にじりヘビ)に1.5倍ダメージ" },
  { id:"bane_undead",   name:"聖属性",    desc:"不死系の敵(スケルトン・ゾンビ・ヴァンパイア)に1.5倍ダメージ" },
  { id:"bane_undead_2", name:"上位聖属性",  desc:"不死系の敵(スケルトン・ゾンビ・ヴァンパイア)に2倍ダメージ（上位特効）" },
  { id:"bane_dragon_2", name:"上位竜特効",  desc:"竜系の敵(ドラゴン)に2倍ダメージ（上位特効）" },
  { id:"bane_float_2",  name:"上位浮遊特効",desc:"浮遊している敵(インプ・ガーゴイル・ヴァンパイア・デーモン)に2倍ダメージ（上位特効）" },
  { id:"bane_humanoid", name:"人特効",    desc:"人型の敵(ゴブリン・アーチャー・魔導士など)に1.5倍ダメージ" },
  { id:"bane_dragon",   name:"竜特効",    desc:"竜系の敵(ドラゴン)に1.5倍ダメージ" },
  { id:"bane_float",    name:"浮遊特効",  desc:"浮遊している敵(インプ・ガーゴイル・ヴァンパイア・デーモン)に1.5倍ダメージ" },
  { id:"knockback",     name:"吹き飛ばし",desc:"全攻撃後、命中した敵を1マス吹き飛ばす" },
  { id:"critical",      name:"会心",      desc:"25%の確率でダメージ2倍のクリティカルヒット" },
  { id:"critical_oni_club",    name:"会心",    desc:"会心の一撃が出やすくなる" },
  { id:"critical_war_god_axe", name:"会心",    desc:"会心の一撃が出やすくなる" },
  { id:"critical_cat_claw",    name:"会心",    desc:"会心の一撃が出やすくなる" },
  { id:"critical_damage_3x",  name:"会心強化", desc:"会心の一撃のダメージが3倍になる", specialOnly:true },
  { id:"muramasa",            name:"妖刀",     desc:"与ダメージ1.5倍、受けるあらゆるダメージも1.5倍になる", specialOnly:true },
  { id:"oil_proof",       name:"油膜",      desc:"錆・劣化を3回防ぐ。防ぐたび残り回数が減り、0回で能力が消える" },
  { id:"no_degrade",    name:"不錆",      desc:"錆の罠や泉に落ちても＋値が下がらない" },
  { id:"pickaxe",       name:"穴掘り",    desc:"装備して壁に体当たりすると壁を掘れる（耐久制）" },
  { id:"inflict_slow",    name:"鈍足付与",  desc:"攻撃時10%の確率で敵を鈍足にする" },
  { id:"inflict_paralyze",name:"金縛り付与",desc:"攻撃時10%の確率で敵を金縛りにする" },
  { id:"inflict_sleep",   name:"睡眠付与",  desc:"攻撃時10%の確率で敵を眠らせる" },
  { id:"inflict_darkness",name:"暗闇付与",  desc:"攻撃時10%の確率で敵を暗闇にする" },
  { id:"inflict_confuse", name:"混乱付与",  desc:"攻撃時10%の確率で敵を混乱させる" },
  { id:"inflict_bewitch", name:"惑わし付与",desc:"攻撃時10%の確率で敵を幻惑にする" },
  { id:"inflict_seal",    name:"封印付与",  desc:"攻撃時10%の確率で敵を封印する" },
  { id:"inflict_immobile",name:"影縫い",    desc:"攻撃時25%の確率で敵の移動を5ターン封じる" },
  { id:"fire_elem",       name:"炎属性",      desc:"油まみれ・炎弱点の敵に1.5倍ダメージ" },
  { id:"ice_elem",        name:"氷属性",      desc:"氷弱点の敵に1.5倍ダメージ" },
  { id:"thunder_elem",    name:"雷属性",      desc:"雷弱点の敵に1.5倍ダメージ" },
  { id:"fire_elem_2",     name:"上位炎属性",  desc:"油まみれ・炎弱点の敵に2倍ダメージ（上位特効）" },
  { id:"ice_elem_2",      name:"上位氷属性",  desc:"氷弱点の敵に2倍ダメージ（上位特効）" },
  { id:"thunder_elem_2",  name:"上位雷属性",  desc:"雷弱点の敵に2倍ダメージ（上位特効）" },
  { id:"def_bonus",       name:"防御強化",  desc:"装備中、防御力が5上がる" },
  { id:"magic_power",     name:"魔法強化",  desc:"魔法・杖・巻物で敵に与えるダメージが1.5倍になる" },
  { id:"magic_power_2",   name:"上位魔法強化", desc:"魔法・杖・巻物で敵に与えるダメージが2倍になる（上位能力）" },
  /* 呪い専用デメリット能力 */
  { id:"recoil",          name:"反動",      desc:"攻撃するたびに自分も2〜4ダメージを受ける",        curseOnly:true },
  { id:"gluttony",        name:"大食い",    desc:"装備中、空腹の進みが2倍になる",                  curseOnly:true },
  /* 祝福専用強力能力 */
  { id:"lifesteal",       name:"吸血",      desc:"近接攻撃で与ダメージの8分の1だけHPを吸収する（指輪と加算）。アンデッドには同量の反動を受ける",        blessedOnly:true },
  { id:"double_strike",   name:"連撃",      desc:"通常攻撃が2回になる（2回目は威力60%）",          blessedOnly:true },
];

export const ARMOR_ABILITIES = [
  { id:"fire_resist",      name:"耐火",     desc:"炎ダメージ2/3（万能耐性併用で半減）。50%（万能併用で100%）でアイテムを炎から守る" },
  { id:"slow_hunger",      name:"節食",     desc:"空腹の進行が3/4になる（腹持ちと重ねがけ可）" },
  { id:"regen",            name:"回復",     desc:"毎ターン追加でHP+1回復する" },
  { id:"sleep_proof",      name:"眠れず",   desc:"睡眠効果を無効化する" },
  { id:"thorn",            name:"刃反射",   desc:"近接攻撃を受けた時にダメージの1/3（神盾併用で1/2）を反射する" },
  { id:"lightning_resist", name:"雷耐性",   desc:"雷ダメージ2/3（万能耐性併用で半減）。50%（万能併用で100%）でアイテムの雷破壊を防ぐ" },
  { id:"dodge",            name:"みかわし", desc:"12.5%（神盾併用で25%）の確率で攻撃を完全回避する" },
  { id:"wand_reflect",     name:"魔法反射", desc:"モンスターの杖魔法を50%（神盾併用で100%）の確率で反射する" },
  { id:"anti_steal",       name:"護盗",     desc:"50%（神盾併用で100%）の確率で盗みや盗み・装備外しの罠を防ぐ" },
  { id:"divine_shield",    name:"神盾",     desc:"刃反射(1/3)・みかわし(12.5%)・魔法反射(50%)・護盗(50%)を備える。各能力併用で強化される", specialOnly:true },
  { id:"no_degrade",       name:"不錆",     desc:"錆の罠や泉に落ちても＋値が下がらない" },
  { id:"oil_proof",        name:"油膜",     desc:"錆・劣化を3回防ぐ。防ぐたび残り回数が減り、0回で能力が消える" },
  { id:"slow_proof",       name:"耐鈍足",   desc:"鈍足効果を無効化する" },
  { id:"paralyze_proof",   name:"耐金縛り", desc:"金縛り効果を無効化する" },
  { id:"darkness_proof",   name:"耐暗闇",   desc:"暗闇効果を無効化する" },
  { id:"confuse_proof",    name:"耐混乱",   desc:"混乱効果を無効化する" },
  { id:"bewitch_proof",    name:"耐惑わし", desc:"幻惑効果を無効化する" },
  { id:"seal_proof",       name:"耐封印",   desc:"封印効果を無効化する" },
  { id:"ice_resist",       name:"耐氷",     desc:"氷ダメージ2/3（万能耐性併用で半減）。50%（万能併用で100%）で移動封じ・鈍足・凍結を防ぐ" },
  { id:"water_proof",      name:"耐水",     desc:"水属性ダメージ2/3（万能耐性併用で半減）。水鉄砲の所持品被害とずぶ濡れを無効化する" },
  /* 特殊合成専用（錬成では出ない） */
  { id:"dmg_reduce",       name:"被ダメ軽減", desc:"最終的な被ダメージが1割減少する", specialOnly:true },
  { id:"damage_nullify_10", name:"完全無効化", desc:"あらゆる被ダメージを10%の確率で無効化する", specialOnly:true },
  /* 呪い専用デメリット能力 */
  { id:"frail",            name:"脆弱",     desc:"近接攻撃を受けた時、ダメージが+3増加する",         curseOnly:true },
  { id:"noisy",            name:"騒音",     desc:"部屋に入るたびに同部屋の敵が全員目を覚ます",       curseOnly:true },
  /* 祝福専用強力能力 */
  { id:"all_resist",       name:"万能耐性", desc:"炎・氷・雷・水ダメージ2/3、50%で炎・雷の所持品被害と氷の状態異常を防ぐ（個別併用で半減・100%）",       blessedOnly:true },
  { id:"aura",             name:"闘気",     desc:"毎ターン、隣接する敵の体1マスにつき2ダメージを与える",       blessedOnly:true },
];

const RANDOM_DUPLICATE_CRITICAL_ABILITIES = new Set([
  "critical_oni_club",
  "critical_war_god_axe",
  "critical_cat_claw",
]);
const RANDOM_RARE_ABILITIES = new Set(["reach", "knockback", "magic_power"]);
const RANDOM_ULTRA_RARE_ABILITIES = new Set([
  "bane_undead_2",
  "bane_dragon_2",
  "bane_float_2",
  "fire_elem_2",
  "ice_elem_2",
  "thunder_elem_2",
  "magic_power_2",
]);

/** 装備種別に応じたランダム能力の抽選重みを返す。 */
export function getRandomEquipmentAbilityWeight(ability) {
  if (!ability || ability.specialOnly || RANDOM_DUPLICATE_CRITICAL_ABILITIES.has(ability.id)) return 0;
  if (ability.blessedOnly || RANDOM_ULTRA_RARE_ABILITIES.has(ability.id)) return 0.2;
  if (RANDOM_RARE_ABILITIES.has(ability.id)) return 2;
  return 10;
}

/** 無能力装備に付与するランダム能力を重み付きで1つ抽選する。 */
export function pickRandomEquipmentAbility(type, random = Math.random) {
  const source = type === "weapon" ? WEAPON_ABILITIES : type === "armor" ? ARMOR_ABILITIES : [];
  const pool = source
    .map((ability) => ({ ability, weight: getRandomEquipmentAbilityWeight(ability) }))
    .filter((entry) => entry.weight > 0);
  if (pool.length === 0) return null;
  const totalWeight = pool.reduce((sum, entry) => sum + entry.weight, 0);
  let r = random() * totalWeight;
  for (const entry of pool) {
    r -= entry.weight;
    if (r <= 0) return entry.ability.id;
  }
  return pool[pool.length - 1].ability.id;
}

/** 元の能力を持たない武器・防具に一定確率でランダム能力を付与する。 */
export function maybeAttachRandomEquipmentAbility(item, chance, random = Math.random) {
  if (!item || (item.type !== "weapon" && item.type !== "armor")) return item;
  if (!item.ability && random() < chance) {
    const picked = pickRandomEquipmentAbility(item.type, random);
    if (picked) item.ability = picked;
  }
  if (item.ability === "pickaxe" && item.durability == null) item.durability = rng(15, 45);
  if (item.ability === "oil_proof" && item.oilProofUses == null) item.oilProofUses = 3;
  return item;
}


/**
 * 罠テンプレの weight 抽選（rarity 未設定時は weight 1）。
 * @param {object[]} [pool=TRAPS]
 * @param {() => number} [rngFn]
 * @param {number} [biasChance=0] 条件付き抽選を行う運枠の確率
 * @param {(trap: object) => boolean} [biasFilter] 運枠の候補を絞る条件（既定はC以上）
 */
export function pickTrap(pool = TRAPS, rngFn = Math.random, biasChance = 0, biasFilter = null) {
  if (!pool || pool.length === 0) return null;
  if (pool.length === 1) return pool[0];
  if (biasChance > 0 && rngFn() < biasChance) {
    const biased = pool.filter(biasFilter || ((trap) => isRarityAtLeast(trap, "C")));
    if (biased.length > 0) return pickWeighted(biased, rngFn);
  }
  return pickWeighted(pool, rngFn);
}

function _explosionBreakWand(it, ax, ay, dg, p, ml, luFn, nameFn, blasted, context = {}) {
  // 連鎖先が別の爆発を起こしても、破壊中の杖を再び壊さない。
  if (!dg.items.includes(it)) return;
  blasted.add(it);
  const _snap = { type: "wand", effect: it.effect, charges: it.charges ?? 0, blessed: !!it.blessed, cursed: !!it.cursed, name: it.name };
  removeFloorItem(dg, it);
  ml.push(`杖「${resolveItemName(it, nameFn)}」が爆発で壊れ、魔法が炸裂した！`);
  _triggerWandBreakEffect(_snap, ax, ay, dg, p, ml, luFn, { nameFn, ...context });
}

function _explosionBreakPot(pot, x, y, dg, p, ml, luFn, nameFn, blasted) {
  if (!dg.items.includes(pot)) return;
  blasted.add(pot);
  // 中身が別の爆発を起こす前に、割れた壺と中身を切り離す。
  const contents = [...(pot.contents || [])];
  pot.contents = [];
  removeFloorItem(dg, pot);
  const name = resolveItemName(pot, nameFn);
  if (pot.confinedMonsters?.length) releaseConfinedMonstersFromPot(pot, dg, x, y, p, ml);
  if (pot.potEffect === "imprison") {
    ml.push(`壺「${name}」が爆発で割れた！`);
  } else if (contents.length > 0) {
    ml.push(`壺「${name}」が爆発で割れ、中身が飛び出した！`);
    const ft = new Set();
    for (const item of contents) {
      placeItemAt(dg, x, y, item, ml, ft, 0, p);
    }
  } else {
    ml.push(`壺「${name}」が爆発で割れた！`);
  }
}


/**
 * 爆発共通処理 (地雷・爆弾矢などから呼ぶ)
 * cx, cy: 爆発の中心。options.radius（既定1）の正方形範囲を処理する。
 * excludeItem: アイテム破壊から除外するアイテム（罠を踏んだアイテム自身など）
 * mineExplosion: true のとき地雷モード（炎無効でない敵は消滅）。地雷系の連鎖は全爆発で発生する。
 * options.instantMonsterKill: true のとき通常敵を即死させ、ボスには現在HPの1/4ダメージ
 */
let _explosionChainDepth = 0;

const explosionLoot = new WeakMap();

function withDeferredExplosionLoot(dungeon, explode) {
  // Indirect explosions on the same floor share the parent explosion's drops.
  if (explosionLoot.has(dungeon)) return explode();
  const drops = [];
  explosionLoot.set(dungeon, drops);
  try {
    return explode();
  } finally {
    explosionLoot.delete(dungeon);
    for (const drop of drops) drop();
  }
}

function placeMonsterLoot(dungeon, player, drop) {
  const drops = explosionLoot.get(dungeon);
  if (!drops) return drop(player, player);
  const lootPlayer = player && {
    depth: player.depth,
    dungeonType: player.dungeonType,
    luckTurns: player.luckTurns,
    unluckTurns: player.unluckTurns,
  };
  drops.push(() => drop(player?.depth === lootPlayer?.depth ? player : null, lootPlayer));
}

function fireBreakFloorPotion(item, x, y, dg, p, ml, luFn, nameFn = null, killerMon = null) {
  if (!item || !dg?.items?.includes(item)) return false;
  if (isItemProtected(item)) {
    ml.push(`薬「${resolveItemName(item, nameFn)}」は加護の力で炎から守られた！`);
    return false;
  }
  if (item._hitokuibako && revealHitokuibakoOnItemChange(dg, item, p, ml, { x, y, nameFn, luFn })) return true;
  if (item.shopPrice) chargeShopItem(item, dg, ml, p);
  removeFloorItem(dg, item);
  ml.push(`薬「${resolveItemName(item, nameFn)}」が炎で割れた！`);
  splashPotion(dg, x, y, item.effect, item.value || 0, p, ml, luFn,
    !!item.blessed, !!item.cursed, nameFn, killerMon);
  return true;
}

/** 爆発範囲内の地雷・時限爆弾を、爆発の種類によらず連鎖させる。 */
export function chainExplosionHazards(cx, cy, radius, dg, p, ml, luFn, nameFn = null, options = {}) {
  if (!dg || (dg.timeStopTurns || 0) > 0 || _explosionChainDepth > 8) return;
  const _isRoot = _explosionChainDepth === 0;
  if (_isRoot) dg._mineDetonatedIds = new Set();
  _explosionChainDepth++;
  try {
    const _radius = Math.max(1, Math.floor(Number.isFinite(radius) ? radius : 1));
    const _chainMines = (dg.traps || []).filter(t =>
      t.effect === "explode" &&
      t !== options.chainExcludeTrap &&
      !(dg._mineDetonatedIds?.has(t.id)) &&
      Math.max(Math.abs(t.x - cx), Math.abs(t.y - cy)) <= _radius
    );
    for (const _cm of _chainMines) {
      runMineExplosion(dg, mineExplosionPending(_cm, nameFn), p, ml, luFn, { chainMsg: `${_cm.name}が誘爆した！` });
    }

    const _chainTimeBombs = (dg.traps || []).filter(t =>
      t.effect === "time_bomb" &&
      Math.max(Math.abs(t.x - cx), Math.abs(t.y - cy)) <= _radius
    );
    if (_chainTimeBombs.length > 0) {
      dg.traps = dg.traps.filter(t => !_chainTimeBombs.includes(t));
      for (const _ctb of _chainTimeBombs) {
        ml.push(`${_ctb.name}が誘爆した！`);
        doTimeBombExplosion(_ctb.x, _ctb.y, dg, p, ml, luFn, nameFn, { sourceTrap: _ctb });
      }
    }

    const _chainPending = (dg.pendingBombs || []).filter(pb =>
      pb !== options.sourcePending &&
      Math.max(Math.abs(pb.x - cx), Math.abs(pb.y - cy)) <= _radius
    );
    if (_chainPending.length > 0) {
      dg.pendingBombs = dg.pendingBombs.filter(pb => !_chainPending.includes(pb));
      for (const _cpb of _chainPending) {
        const _cpbKiller = _cpb.killerMonId
          ? (dg.monsters?.find(monster => monster.id === _cpb.killerMonId) || {
              id: _cpb.killerMonId, name: _cpb.sourceName || "モンスター", hp: 0,
            })
          : null;
        const _cpbLabel = (_cpbKiller || _cpb.sourceName)
          ? `${_cpbKiller?.name || _cpb.sourceName}のマスタードボム`
          : "時限爆弾の罠";
        ml.push(`${_cpbLabel}が誘爆した！`);
        doTimeBombExplosion(_cpb.x, _cpb.y, dg, p, ml, luFn, nameFn, { sourcePending: _cpb, killerMon: _cpbKiller });
      }
    }
  } finally {
    _explosionChainDepth--;
    if (_isRoot) delete dg._mineDetonatedIds;
  }
}

export function detonateBombArrow(x, y, item, dg, p, ml, luFn, projectileAtk = item.atk || 6, nameFn = null, killerMon = null) {
  const trap = dg.traps?.find(t => t.x === x && t.y === y && t.effect === "watergun_trap");
  if (trap && !(dg.timeStopTurns > 0) && canActivateTrap(dg, trap)) {
    trap.revealed = true;
    const ft = new Set([trap.id]);
    if (fireTrapItem(trap, item, dg, x, y, ml, ft, p, nameFn, luFn) === "destroyed") {
      maybeBreakTrapAfterStep(trap, dg, ml, { ft, p });
      return;
    }
  }
  if (!isFireExplosionNullified(dg, p)) ml.push("爆発！");
  doExplosion(x, y, dg, p, ml, nameFn, "爆弾矢の爆発", null, luFn, false, false, false, false, { projectileAtk, killerMon });
}

export function doExplosion(cx, cy, dg, p, ml, nameFn = null, srcLabel = "爆発", excludeItem = null, luFn = null, proportional = false, ringExplosion = false, mineExplosion = false, noExpKills = false, options = {}) {
  return withDeferredExplosionLoot(dg, () => withLargeMonsterDamageEvent(newDamageEventToken("explosion"),
    () => _doExplosionInner(cx, cy, dg, p, ml, nameFn, srcLabel, excludeItem, luFn, proportional, ringExplosion, mineExplosion, noExpKills, options)));
}

function barrierStopsExplosion(monster, ml, instantKill) {
  const splits = monster.baseKind === "firedemon" && !monster.isBoss && !monster.sealed;
  if (instantKill && !monster.isBoss && !splits && !monHasFlameMantle(monster)) return false;
  return consumeBarrier(monster, ml);
}

function _doExplosionInner(cx, cy, dg, p, ml, nameFn = null, srcLabel = "爆発", excludeItem = null, luFn = null, proportional = false, ringExplosion = false, mineExplosion = false, noExpKills = false, options = {}) {
  const killerMon = options.killerMon || null;
  const initialDepth = p?.depth;
  const floorChanged = () => p?.depth !== initialDepth;
  ensureItemMimicFloorItems(dg);
  if (!options.nonElemental && isFireExplosionNullified(dg, p)) {
    announceFireExplosionNullified(dg, p, ml, srcLabel);
    return;
  }
  const _blastRadius = Math.max(1, Math.floor(Number.isFinite(options.radius) ? options.radius : 1));
  const _instantMonsterKill = options.instantMonsterKill === true;
  const _damageMultiplier = Math.max(0, Number(options.damageMultiplier) || 1);
  const _excludeMonsterId = options.excludeMonsterId ?? null;
  pushExplosionAnim(cx, cy);
  /* プレイヤーへのダメージ（中心含む爆発範囲内） */
  const _playerSafeInWater = options.playerSafeInWater && dg.map?.[cy]?.[cx] === T.WATER;
  if (p && !_playerSafeInWater && Math.max(Math.abs(p.x - cx), Math.abs(p.y - cy)) <= _blastRadius && !consumeBarrier(p, ml)) {
    const _playerHpBefore = p.hp;
    const _playerHpOne = options.playerHpOne === true;
    const _projectileDmg = options.projectileAtk != null
      ? calcProjectileDmg(p, options.projectileAtk, calcPlayerDefense(p))
      : null;
    const _fireCtx = ringExplosion || mineExplosion;
    const _hasFireProt = _fireCtx && hasFireResist(p);
    const _oilyMult = oilyDamageMult(dg, p);
    /* 油まみれの地雷だけは、半減×2の理不尽な即死を避けてHP1を残す。 */
    const _oilyMineSurvival = mineExplosion && _oilyMult > 1 && !_hasFireProt && !_playerHpOne;
    const rawDmg = _oilyMineSurvival ? Math.max(0, _playerHpBefore - 1)
      : _playerHpOne ? Math.max(0, _playerHpBefore - 1)
        : _projectileDmg ?? ((ringExplosion ? Math.max(1, Math.floor(p.hp * 3 / 4))
        : proportional ? Math.max(1, Math.floor(p.hp / 2))
        : rng(10, 20)) * _oilyMult * _damageMultiplier);
    let dmg = _oilyMineSurvival || _playerHpOne ? rawDmg : _projectileDmg != null
      ? _projectileDmg
      : _fireCtx ? reduceFireDamage(rawDmg, p)
      : _applySoakedFireReduction(rawDmg, p);
    if (!_oilyMineSurvival && !_playerHpOne && _projectileDmg != null) dmg = monScaleOutgoingDamage(killerMon, dmg);
    p.deathCause = killerMon?.name ? `${killerMon.name}の${srcLabel}により` : `${srcLabel}により`;
    if (_oilyMineSurvival) {
      setPlayerHpForFixedEffect(p, 1);
      ml.push(`${srcLabel}！油まみれのためHPが1残った！`);
    } else if (_playerHpOne) {
      if (hasFireResist(p)) {
        const dmg = reduceFireDamage(Math.max(1, _playerHpBefore - 1) * _oilyMult, p);
        p.hp -= dmg;
        ml.push(`${srcLabel}！${dmg}ダメージ！${fireResistDamageLabel(p)}${oilyDamageLabel(dg, p)}`);
      } else {
        setPlayerHpForFixedEffect(p, Math.min(_playerHpBefore, 1));
        ml.push(`${srcLabel}！HPが1になった！`);
      }
    } else {
      const _fireLbl = _projectileDmg != null ? "" : _fireCtx ? fireResistDamageLabel(p) : _soakedFireLabel(p);
      p.hp -= dmg;
      ml.push(`${srcLabel}！${dmg}ダメージ！${_fireLbl}${_projectileDmg != null ? "" : oilyDamageLabel(dg, p)}`);
    }
    resolveParalysisHit(p, ml);
    interruptPlayerSleep(p, ml);
    /* 炎の爆発：耐火なしなら所持品を1つ焼く。爆弾矢・魚雷などの飛び道具爆発は対象外。 */
    const _inventoryFire = (ringExplosion || mineExplosion || _playerHpOne) && options.projectileAtk == null && options.nonElemental !== true;
    if (_inventoryFire) applyLightningToInventory(p, dg, ml, luFn, null, true, { ...options, killerMon });
  }
  if (floorChanged()) return;
  const blasted = new Set();
  const removeBlastedItems = () => {
    for (const item of blasted) destroyItemMimicFloorItem(dg, item);
    if (blasted.size > 0) dg.items = dg.items.filter(item => !blasted.has(item));
  };
  const _killed = new Set();
  const _largeMonstersHit = new Set();
  const retaliateAgainstExplosionSource = (monster) => {
    if (monster.type === "shopkeeper" && monster.hp > 0) {
      if (killerMon) beginNpcRetaliation(monster, killerMon, ml);
      else if (p && options.sourceIsPlayer !== false) markShopkeeperHostileToPlayer(monster, dg, p, ml);
    }
  };
  const killBlastedMonster = (monster, noExp = noExpKills || ringExplosion) => {
    /* 罠撃破（経験値なし・帰属なし）になるのは noExpKills のときだけ。
       mineExplosion は爆発の性質（地雷式の即死・耐火判定）の指定であり、
       這いずり爆弾のような所有者ありの爆発まで罠撃破にしてはいけない。 */
    if (noExpKills) {
      killMonsterByTrap(monster, dg, p, ml, luFn, `${srcLabel}の爆発`);
    } else {
      killMonster(monster, dg, p, ml, luFn, noExp, killerMon);
    }
  };
  for (let ddx = -_blastRadius; ddx <= _blastRadius && !floorChanged(); ddx++) {
    for (let ddy = -_blastRadius; ddy <= _blastRadius && !floorChanged(); ddy++) {
      const ax = cx + ddx, ay = cy + ddy;
      if (ax < 0 || ax >= MW || ay < 0 || ay >= MH) continue;
      /* 壁の破壊 */
      if ((dg.map[ay][ax] === T.BWALL || dg.map[ay][ax] === T.WALL) &&
          ax > 0 && ax < MW - 1 && ay > 0 && ay < MH - 1) {
        const _wi = dg.items.find(i => i.x === ax && i.y === ay && i.wallEmbedded);
        if (_wi) uncoverWallEmbeddedItem(_wi, dg);
        dg.map[ay][ax] = T.FLOOR;
        if (dg.explored?.[ay]?.[ax] !== undefined) dg.explored[ay][ax] = true;
        if (dg.visible?.[ay]?.[ax] !== undefined) dg.visible[ay][ax] = true;
        ml.push("爆風で壁が崩れた！");
        wallBreakDrop(dg, ax, ay);
        if (monsterBodySize(monsterAt(dg, ax, ay)) === 1) continue;
      }
      /* モンスターダメージ */
      const _hasExPentacle = dg.pentacles?.some(pc => pc.kind === "explosion" && !pc.cursed) ?? false;
      const instantKill = _hasExPentacle || ringExplosion || mineExplosion || _instantMonsterKill;
      const _blastMonsters = dg.monsters.filter(m => m.id !== _excludeMonsterId && !m.disguisedAsItem && monsterOccupiesCell(m, ax, ay));
      if (ddx === 0 && ddy === 0) {
        for (const forcedMonster of options.forcedMonsters || []) {
          if (forcedMonster && forcedMonster.id !== _excludeMonsterId && !(_blastMonsters.includes(forcedMonster)) && (forcedMonster.hp ?? 1) > 0) {
            _blastMonsters.push(forcedMonster);
          }
        }
      }
      for (const m of [..._blastMonsters]) {
        if (_killed.has(m)) continue;
        if (monsterBodySize(m) > 1) {
          if (_largeMonstersHit.has(m)) continue;
          _largeMonstersHit.add(m);
        }
        installMonsterHpHook(m);
        wakeIfDormant(m, ml);
        if (m.explosionImmune) {
          ml.push(`${m.name}は爆発を受け付けない！`);
          continue;
        }
        if (barrierStopsExplosion(m, ml, instantKill)) {
          retaliateAgainstExplosionSource(m);
          continue;
        }
        resolveParalysisHit(m, ml);
        /* 火ダルマ：爆発で分裂（封印中は特性無効で通常ダメージ） */
        if (m.baseKind === "firedemon" && !m.isBoss && !m.sealed) {
          ml.push(`${m.name}が爆発を受けて分裂した！`);
          const _sd8 = [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]];
          for (const [_sx, _sy] of _sd8) {
            const _nx = ax + _sx, _ny = ay + _sy;
            if (_nx < 0 || _nx >= MW || _ny < 0 || _ny >= MH) continue;
            if (dg.map[_ny][_nx] === T.WALL || dg.map[_ny][_nx] === T.BWALL) continue;
            if (!canMonsterSurviveOnWater(m, dg, _nx, _ny)) continue;
            if (dg.monsters.some(o => monsterOccupiesCell(o, _nx, _ny))) continue;
            if (p && _nx === p.x && _ny === p.y) continue;
            const _split = { ...m, id: uid(), x: _nx, y: _ny, hp: m.hp, turnAccum: 0, aware: true };
            installMonsterHpHook(_split);
            dg.monsters.push(_split);
            break;
          }
          continue;
        }
        if (monHasFlameMantle(m)) {
          ml.push(`${m.name}は爆風の炎を吸収した！`);
          continue;
        }
        if (instantKill) {
          /* 即死系爆発：炎無効でない通常敵は消滅（ボスは現在HPの4分の1ダメージ） */
          if (m.isBoss) {
            if (blockLargeMonsterDamage(m, p, ml)) continue;
            let _bd = bossInstantDeathDamage(m) * oilyDamageMult(dg, m);
            _bd = scaleMonFireDmg(m, _bd);
            m.hp -= _bd;
            retaliateAgainstExplosionSource(m);
            ml.push(`爆発で${m.name}は${_bd}ダメージ！${oilyDamageLabel(dg, m)}${monFireDmgLabel(m)}`);
            if (m.hp <= 0) { _killed.add(m); killBlastedMonster(m, noExpKills || ringExplosion); }
            continue;
          }
          m.hp = 0;
          _killed.add(m); killBlastedMonster(m, noExpKills || ringExplosion);
        } else if (options.projectileAtk != null) {
          /* 特殊弾の爆発：通常命中と同じ攻撃力計算を、爆心地を含む各敵へ一度だけ適用する。 */
          if (blockLargeMonsterDamage(m, p, ml)) continue;
          const md = monScaleOutgoingDamage(killerMon, clampDmgFixed(m, calcProjectileDmg(p, options.projectileAtk, m.def), true));
          m.hp -= md;
          retaliateAgainstExplosionSource(m);
          ml.push(`${srcLabel}で${m.name}に${md}ダメージ！`);
          if (m.hp <= 0) { _killed.add(m); killBlastedMonster(m, noExpKills); }
        } else {
          if (blockLargeMonsterDamage(m, p, ml)) continue;
          let md = (proportional ? Math.max(1, Math.floor(m.hp / 2)) : rng(8, 15)) * oilyDamageMult(dg, m) * _damageMultiplier;
          md = scaleMonFireDmg(m, md);
          m.hp -= md;
          retaliateAgainstExplosionSource(m);
          ml.push(`爆風で${m.name}に${md}ダメージ！${oilyDamageLabel(dg, m)}${monFireDmgLabel(m)}`);
          if (m.hp <= 0) { _killed.add(m); killBlastedMonster(m, noExpKills); }
        }
      }
      /* アイテム破壊 */
      for (const it of [...dg.items.filter(i => i !== excludeItem && i.x === ax && i.y === ay)]) {
        if (floorChanged()) break;
        if (!dg.items.includes(it)) continue;
        if (isItemProtected(it)) { ml.push(`${resolveItemName(it, nameFn)}は加護の力で爆発から守られた！`); continue; }
        if (["scroll", "spellbook", "potion", "food", "pot", "wand"].includes(it.type)
          && revealHitokuibakoOnItemChange(dg, it, p, ml, { x: ax, y: ay, nameFn })) continue;
        if (it.shopPrice && ["scroll", "spellbook", "potion", "food", "pot", "wand", "item_mimic"].includes(it.type)) chargeShopItem(it, dg, ml, p);
        if (it.type === "scroll") {
          blasted.add(it); ml.push(`巻物「${resolveItemName(it, nameFn)}」が燃えてなくなった！`);
        } else if (it.type === "spellbook") {
          blasted.add(it); ml.push(`魔法書「${resolveItemName(it, nameFn)}」が燃えてなくなった！`);
        } else if (it.type === "potion") {
          fireBreakFloorPotion(it, ax, ay, dg, p, ml, luFn, nameFn, killerMon);
        } else if (it.type === "food") {
          if (it.iceCream) { blasted.add(it); ml.push(`${resolveItemName(it, nameFn)}が炎で溶けて消滅した！`); }
          else if (crumbleYabaiFood(it, "炎", ml, nameFn)) { removeFloorItem(dg, it); }
          else if (it.rotten) { burnFoodItem(it, ml); }
          else if (!it.cooked) { it.value *= 2; cookFoodMeta(it); it.name = "焼いた" + it.name; ml.push(`${it.name}になった！`); }
          else { burnFoodItem(it, ml); }
        } else if (it.type === "pot") {
          if (it.potEffect === "gunpowder") {
            /* 火薬壺：後で連鎖爆発 */
            blasted.add(it);
          } else {
            _explosionBreakPot(it, ax, ay, dg, p, ml, luFn, nameFn, blasted);
          }
        } else if (it.type === "wand") {
          _explosionBreakWand(it, ax, ay, dg, p, ml, luFn, nameFn, blasted, options);
        } else if (it.type === "item_mimic") {
          blasted.add(it);
          ml.push(`「${resolveItemName(it, nameFn)}」が爆発で消えた！`);
        }
      }
    }
  }
  if (floorChanged()) { removeBlastedItems(); return; }
  /* 爆発範囲内の大箱を破壊 */
  const _blastedBB = [];
  for (let ddx = -_blastRadius; ddx <= _blastRadius && !floorChanged(); ddx++) {
    for (let ddy = -_blastRadius; ddy <= _blastRadius && !floorChanged(); ddy++) {
      const ax = cx + ddx, ay = cy + ddy;
      if (ax < 0 || ax >= MW || ay < 0 || ay >= MH) continue;
      const _hitBBs = (dg.bigboxes || []).filter(b => b.x === ax && b.y === ay);
      for (const _hbb of _hitBBs) {
        if (floorChanged()) break;
        if (_blastedBB.includes(_hbb)) continue;
        _blastedBB.push(_hbb);
        ml.push(`${_hbb.name}が爆発で壊れた！`);
        breakBigboxContents(_hbb, dg, ml, nameFn, null, null, { ...options, player: p, luFn, killerMon });
      }
    }
  }
  if (_blastedBB.length > 0) dg.bigboxes = dg.bigboxes.filter(b => !_blastedBB.includes(b));
  if (floorChanged()) { removeBlastedItems(); return; }
  breakGachaMachinesInRadius(dg, cx, cy, _blastRadius, ml, p, nameFn);
  removeBlastedItems();
  dg.monsters = dg.monsters.filter(m => m.hp > 0);
  /* 爆発範囲内の石像 */
  for (let ddx = -_blastRadius; ddx <= _blastRadius; ddx++) {
    for (let ddy = -_blastRadius; ddy <= _blastRadius; ddy++) {
      const ax = cx + ddx, ay = cy + ddy;
      hitStatueWithAction(dg, ax, ay, p, ml, luFn, p?.depth, {
        breaks: true,
        spawnItem: false,
        spawnMonster: false,
        breakMessage: "石像が爆発で粉々になって消えた！",
        itemDeps: getFixtureItemDeps(),
      });
    }
  }
  /* 爆発範囲内の祭壇 */
  if (dg.altars?.length > 0) {
    const _blastedAltars = dg.altars.filter(a => Math.max(Math.abs(a.x - cx), Math.abs(a.y - cy)) <= _blastRadius);
    for (const altar of _blastedAltars) {
      breakAltar(altar, dg, ml, p, killerMon || null, luFn);
    }
  }
  /* 爆発範囲内の魔方陣を消滅（固定転送・固定魔方陣は除く） */
  if (dg.pentacles?.length > 0) {
    const _blastPcs = dg.pentacles.filter(pc =>
      Math.max(Math.abs(pc.x - cx), Math.abs(pc.y - cy)) <= _blastRadius &&
      !pc.fixed && pc.kind !== "fixed_portal"
    );
    if (_blastPcs.length > 0) {
      dg.pentacles = dg.pentacles.filter(pc => !_blastPcs.includes(pc));
      for (const _bpc of _blastPcs) ml.push(`爆発で${_bpc.name}が消えた！`);
    }
  }
  /* 破壊された火薬壺の連鎖爆発 */
  for (const _gp of [...blasted].filter(it => it.type === "pot" && it.potEffect === "gunpowder")) {
    if (floorChanged()) return;
    doGunpowderExplosion(_gp.x, _gp.y, dg, p, ml, luFn, resolveItemName(_gp), killerMon, options);
  }
  if (floorChanged()) return;
  /* 爆発の種類によらず、範囲内の地雷・時限爆弾を連鎖爆発 */
  chainExplosionHazards(cx, cy, _blastRadius, dg, p, ml, luFn, nameFn, options);
}

/** 火薬壺の爆発処理。中心から半径2マス（5×5=25マス）を対象にする。連鎖爆発あり。 */
let _gunpowderDepth = 0;
export function doGunpowderExplosion(cx, cy, dg, p, ml, luFn, srcLabel = "火薬壺", killerMon = null, context = {}) {
  return withDeferredExplosionLoot(dg, () => withLargeMonsterDamageEvent(newDamageEventToken("gunpowder"),
    () => _doGunpowderExplosionInner(cx, cy, dg, p, ml, luFn, srcLabel, killerMon, context)));
}

function _doGunpowderExplosionInner(cx, cy, dg, p, ml, luFn, srcLabel = "火薬壺", killerMon = null, context = {}) {
  if (_gunpowderDepth > 5) return;
  if (isFireExplosionNullified(dg, p)) { announceFireExplosionNullified(dg, p, ml, `${srcLabel}の爆発`); return; }
  ensureItemMimicFloorItems(dg);
  const initialDepth = p?.depth;
  const floorChanged = () => p?.depth !== initialDepth;
  const retaliateAgainstExplosionSource = (monster) => {
    if (monster.type === "shopkeeper" && monster.hp > 0) {
      if (killerMon) beginNpcRetaliation(monster, killerMon, ml);
      else if (p && context.sourceIsPlayer !== false) markShopkeeperHostileToPlayer(monster, dg, p, ml);
    }
  };
  _gunpowderDepth++;
  try {
    pushExplosionAnim(cx, cy);
    ml.push(`${srcLabel}が爆発した！5×5マスに爆風！`);
    const _largeMonstersHit = new Set();
    for (let ddx = -2; ddx <= 2; ddx++) {
      for (let ddy = -2; ddy <= 2; ddy++) {
        const ax = cx + ddx, ay = cy + ddy;
        if (ax < 0 || ax >= MW || ay < 0 || ay >= MH) continue;
        /* 壁の破壊 */
        if ((dg.map[ay][ax] === T.BWALL || dg.map[ay][ax] === T.WALL) &&
            ax > 0 && ax < MW - 1 && ay > 0 && ay < MH - 1) {
          const _wi = dg.items.find(i => i.x === ax && i.y === ay && i.wallEmbedded);
          if (_wi) uncoverWallEmbeddedItem(_wi, dg);
          dg.map[ay][ax] = T.FLOOR;
          if (dg.explored?.[ay]?.[ax] !== undefined) dg.explored[ay][ax] = true;
          if (dg.visible?.[ay]?.[ax] !== undefined) dg.visible[ay][ax] = true;
          ml.push("爆風で壁が崩れた！");
          wallBreakDrop(dg, ax, ay);
          if (monsterBodySize(monsterAt(dg, ax, ay)) === 1) continue;
        }
        /* プレイヤー：現HPの3/4ダメージ＋炎アイテム損傷 */
        if (p && p.x === ax && p.y === ay && !consumeBarrier(p, ml)) {
          const _hasFireProt = hasFireResist(p);
          const rawDmg = Math.max(1, Math.floor(p.hp * 3 / 4)) * oilyDamageMult(dg, p);
          const dmg = reduceFireDamage(rawDmg, p);
          p.deathCause = killerMon?.name
            ? `${killerMon.name}の${srcLabel}の爆発により`
            : `${srcLabel}の爆発により`;
          p.hp -= dmg;
          ml.push(`${srcLabel}の爆発を受けた！${dmg}ダメージ！${fireResistDamageLabel(p)}${oilyDamageLabel(dg, p)}`);
          resolveParalysisHit(p, ml);
          interruptPlayerSleep(p, ml);
          applyLightningToInventory(p, dg, ml, luFn, null, true,
            { ...context, killerMon, sourceIsPlayer: context.sourceIsPlayer ?? !killerMon });
        }
        /* モンスター：即死（火ダルマは分裂、ボスは現在HPの4分の1ダメージ） */
        for (const m of [...dg.monsters.filter(m => !m.disguisedAsItem)]) {
          if (monsterOccupiesCell(m, ax, ay)) {
            if (monsterBodySize(m) > 1) {
              if (_largeMonstersHit.has(m)) continue;
              _largeMonstersHit.add(m);
            }
            installMonsterHpHook(m);
            wakeIfDormant(m, ml);
            if (m.explosionImmune) {
              ml.push(`${m.name}は爆発を受け付けない！`);
              continue;
            }
            if (barrierStopsExplosion(m, ml, true)) {
              retaliateAgainstExplosionSource(m);
              continue;
            }
            resolveParalysisHit(m, ml);
            if (m.baseKind === "firedemon" && !m.isBoss && !m.sealed) {
              ml.push(`${srcLabel}の爆発で${m.name}が分裂した！`);
              const _fd8 = [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]];
              for (const [_sx, _sy] of _fd8) {
                const _nx = m.x + _sx, _ny = m.y + _sy;
                if (_nx < 0 || _nx >= MW || _ny < 0 || _ny >= MH) continue;
                if (dg.map[_ny][_nx] === T.WALL || dg.map[_ny][_nx] === T.BWALL) continue;
                if (!canMonsterSurviveOnWater(m, dg, _nx, _ny)) continue;
                if (dg.monsters.some(o => monsterOccupiesCell(o, _nx, _ny))) continue;
                if (p && _nx === p.x && _ny === p.y) continue;
                const _split = { ...m, id: uid(), x: _nx, y: _ny, hp: m.hp, turnAccum: 0, aware: true };
                installMonsterHpHook(_split);
                dg.monsters.push(_split);
                break;
              }
              continue;
            }
            if (monHasFlameMantle(m)) {
              ml.push(`${m.name}は爆風の炎を吸収した！`);
              continue;
            }
            if (m.isBoss) {
              if (blockLargeMonsterDamage(m, p, ml)) continue;
              let _bd = bossInstantDeathDamage(m) * oilyDamageMult(dg, m);
              _bd = scaleMonFireDmg(m, _bd);
              m.hp -= _bd;
              retaliateAgainstExplosionSource(m);
              ml.push(`${srcLabel}の爆発で${m.name}は${_bd}ダメージ！${oilyDamageLabel(dg, m)}${monFireDmgLabel(m)}`);
              if (m.hp <= 0) killMonster(m, dg, p, ml, luFn, false, killerMon);
              continue;
            }
            ml.push(`${srcLabel}の爆発で${m.name}は消し飛んだ！`);
            m.hp = 0;
            killMonster(m, dg, p, ml, luFn, false, killerMon);
          }
        }
      }
    }
    /* 範囲内の床上アイテムへの爆発ダメージ（火薬壺以外） */
    const _blasted = new Set();
    for (const it of [...dg.items]) {
      if (floorChanged()) break;
      if (!dg.items.includes(it)) continue;
      if (Math.max(Math.abs(it.x - cx), Math.abs(it.y - cy)) > 2) continue;
      if (isItemProtected(it)) { ml.push(`${resolveItemName(it)}は加護の力で爆発から守られた！`); continue; }
      if (it.type === "pot" && it.potEffect === "gunpowder") continue; /* 火薬壺は後で連鎖処理 */
      if (["scroll", "spellbook", "potion", "food", "pot", "wand"].includes(it.type)
        && revealHitokuibakoOnItemChange(dg, it, p, ml, { x: it.x, y: it.y })) continue;
      if (it.shopPrice && ["scroll", "spellbook", "potion", "food", "pot", "wand", "item_mimic"].includes(it.type)) chargeShopItem(it, dg, ml, p);
      if (it.type === "scroll" || it.type === "spellbook") {
        _blasted.add(it); ml.push(`巻物「${resolveItemName(it)}」が爆風で燃えてなくなった！`);
      } else if (it.type === "potion") {
        fireBreakFloorPotion(it, it.x, it.y, dg, p, ml, luFn, null, killerMon);
      } else if (it.type === "food") {
        if (it.iceCream) { _blasted.add(it); ml.push(`${resolveItemName(it)}が炎で溶けて消滅した！`); }
        else if (crumbleYabaiFood(it, "炎", ml)) { removeFloorItem(dg, it); }
        else if (it.rotten) { burnFoodItem(it, ml); }
        else if (!it.cooked) { it.value *= 2; cookFoodMeta(it); it.name = "焼いた" + it.name; ml.push(`${it.name}になった！`); }
        else { burnFoodItem(it, ml); }
      } else if (it.type === "pot") {
        _explosionBreakPot(it, it.x, it.y, dg, p, ml, luFn, null, _blasted);
      } else if (it.type === "wand") {
        _explosionBreakWand(it, it.x, it.y, dg, p, ml, luFn, null, _blasted,
          { ...context, killerMon, sourceIsPlayer: context.sourceIsPlayer ?? !killerMon });
      } else if (it.type === "item_mimic") {
        _blasted.add(it);
        ml.push(`「${resolveItemName(it)}」が爆発で消えた！`);
      }
    }
    for (const it of _blasted) destroyItemMimicFloorItem(dg, it);
    if (_blasted.size > 0) dg.items = dg.items.filter(i => !_blasted.has(i));
    dg.monsters = dg.monsters.filter(m => m.hp > 0);
    if (floorChanged()) return;
    /* 範囲内の大箱を破壊 */
    const _gpBlastedBB = [];
    for (let _gbbdx = -2; _gbbdx <= 2 && !floorChanged(); _gbbdx++) {
      for (let _gbbdy = -2; _gbbdy <= 2 && !floorChanged(); _gbbdy++) {
        const _gbax = cx + _gbbdx, _gbay = cy + _gbbdy;
        if (_gbax < 0 || _gbax >= MW || _gbay < 0 || _gbay >= MH) continue;
        const _hitBBs = (dg.bigboxes || []).filter(b => b.x === _gbax && b.y === _gbay);
        for (const _hbb of _hitBBs) {
          if (floorChanged()) break;
          if (_gpBlastedBB.includes(_hbb)) continue;
          _gpBlastedBB.push(_hbb);
          ml.push(`${_hbb.name}が爆発で壊れた！`);
          breakBigboxContents(_hbb, dg, ml, null, null, null, { ...context, player: p, luFn, killerMon });
        }
      }
    }
    if (_gpBlastedBB.length > 0) dg.bigboxes = dg.bigboxes.filter(b => !_gpBlastedBB.includes(b));
    if (floorChanged()) return;
    breakGachaMachinesInRadius(dg, cx, cy, 2, ml, p);
    /* 範囲内の床上 火薬壺 を先に除去してから連鎖爆発 */
    const _chainPots = dg.items.filter(it =>
      it.type === "pot" && it.potEffect === "gunpowder" && !isItemProtected(it) &&
      Math.max(Math.abs(it.x - cx), Math.abs(it.y - cy)) <= 2
    );
    if (_chainPots.length > 0) {
      for (const _gp of _chainPots) {
        if (floorChanged()) return;
        if (!dg.items.includes(_gp)) continue;
        if (revealHitokuibakoOnItemChange(dg, _gp, p, ml, { x: _gp.x, y: _gp.y })) continue;
        removeFloorItem(dg, _gp);
        doGunpowderExplosion(_gp.x, _gp.y, dg, p, ml, luFn, resolveItemName(_gp), killerMon, context);
      }
    }
    if (floorChanged()) return;
    /* 火薬壺も他の爆発と同じく、範囲内の地雷・時限爆弾を誘爆する */
    chainExplosionHazards(cx, cy, 2, dg, p, ml, luFn);
    /* 爆発範囲内の祭壇 */
    if (dg.altars?.length > 0) {
      const _blastedAltars = dg.altars.filter(a => Math.max(Math.abs(a.x - cx), Math.abs(a.y - cy)) <= 2);
      for (const altar of _blastedAltars) {
        breakAltar(altar, dg, ml, p, killerMon || null, luFn);
      }
    }
    /* 爆発範囲内の魔方陣を消滅（固定転送・固定魔方陣は除く） */
    if (dg.pentacles?.length > 0) {
      const _blastPcs = dg.pentacles.filter(pc =>
        Math.max(Math.abs(pc.x - cx), Math.abs(pc.y - cy)) <= 2 &&
        !pc.fixed && pc.kind !== "fixed_portal"
      );
      if (_blastPcs.length > 0) {
        dg.pentacles = dg.pentacles.filter(pc => !_blastPcs.includes(pc));
        for (const _bpc of _blastPcs) ml.push(`爆発で${_bpc.name}が消えた！`);
      }
    }
    /* 爆発範囲内の石像 */
    for (let ddx = -2; ddx <= 2; ddx++) {
      for (let ddy = -2; ddy <= 2; ddy++) {
        const ax = cx + ddx, ay = cy + ddy;
        hitStatueWithAction(dg, ax, ay, p, ml, luFn, p?.depth, {
          breaks: true,
          spawnItem: false,
          spawnMonster: false,
          breakMessage: "石像が爆発で粉々になって消えた！",
          itemDeps: getFixtureItemDeps(),
        });
      }
    }
  } finally {
    _gunpowderDepth--;
  }
}

/**
 * 時限爆弾の罠の大爆発処理。
 * 中心から半径2マス（5×5=25マス）を対象にする。
 * 炎無効(火ダルマ)以外の敵は消滅。プレイヤーはHPが1になり炎アイテム損傷。
 * 地雷・火薬壺を連鎖爆発させる。
 */
export function doTimeBombExplosion(cx, cy, dg, p, ml, luFn, nameFn = null, options = {}) {
  return withDeferredExplosionLoot(dg, () => withLargeMonsterDamageEvent(newDamageEventToken("timebomb"),
    () => _doTimeBombExplosionInner(cx, cy, dg, p, ml, luFn, nameFn, options)));
}

function _doTimeBombExplosionInner(cx, cy, dg, p, ml, luFn, nameFn = null, options = {}) {
  const bombLabel = (options.killerMon?.name || options.sourcePending?.sourceName)
    ? `${options.killerMon?.name || options.sourcePending.sourceName}のマスタードボム`
    : "時限爆弾の罠";
  const bombCause = `${bombLabel}の爆発`;
  if (isFireExplosionNullified(dg, p)) {
    announceFireExplosionNullified(dg, p, ml, (options.killerMon?.name || options.sourcePending?.sourceName) ? bombCause : "時限爆弾の爆発");
    return;
  }
  ensureItemMimicFloorItems(dg);
  const R = TIME_BOMB_BLAST_RADIUS;
  pushExplosionAnim(cx, cy);
  ml.push(`${bombLabel}が大爆発した！5×5マスに爆風が吹き荒れる！`);
  const blasted = new Set();
  const _killed = new Set();
  const _largeMonstersHit = new Set();
  for (let ddx = -R; ddx <= R; ddx++) {
    for (let ddy = -R; ddy <= R; ddy++) {
      const ax = cx + ddx, ay = cy + ddy;
      if (ax < 0 || ax >= MW || ay < 0 || ay >= MH) continue;
      /* 壁の破壊 */
      if ((dg.map[ay][ax] === T.BWALL || dg.map[ay][ax] === T.WALL) &&
          ax > 0 && ax < MW - 1 && ay > 0 && ay < MH - 1) {
        const _wi = dg.items.find(i => i.x === ax && i.y === ay && i.wallEmbedded);
        if (_wi) uncoverWallEmbeddedItem(_wi, dg);
        dg.map[ay][ax] = T.FLOOR;
        if (dg.explored?.[ay]?.[ax] !== undefined) dg.explored[ay][ax] = true;
        if (dg.visible?.[ay]?.[ax] !== undefined) dg.visible[ay][ax] = true;
        ml.push("爆風で壁が崩れた！");
        wallBreakDrop(dg, ax, ay);
        if (monsterBodySize(monsterAt(dg, ax, ay)) === 1) continue;
      }
      /* プレイヤー：HPが1になる＋炎アイテム損傷（耐火時は半減ダメージのみ） */
      if (p && p.x === ax && p.y === ay && !consumeBarrier(p, ml)) {
        const _hasFireProt = hasFireResist(p);
        const _oilyMult = oilyDamageMult(dg, p);
        p.deathCause = `${bombCause}により`;
        if (_hasFireProt) {
          const dmg = reduceFireDamage(Math.max(1, p.hp - 1) * _oilyMult, p);
          p.hp -= dmg;
          ml.push(`大爆発！${dmg}ダメージ！${fireResistDamageLabel(p)}${oilyDamageLabel(dg, p)}`);
        } else if (_oilyMult > 1) {
          const rawDmg = Math.max(1, (p.hp - 1) * _oilyMult);
          p.hp -= rawDmg;
          ml.push(`大爆発！${rawDmg}ダメージ！${oilyDamageLabel(dg, p)}`);
        } else {
          setPlayerHpForFixedEffect(p, 1);
          ml.push(`大爆発！HPが1になった！`);
        }
        if (p.hp > 0) applyLightningToInventory(p, dg, ml, luFn, nameFn, true);
        resolveParalysisHit(p, ml);
        interruptPlayerSleep(p, ml);
      }
      /* モンスター：炎無効(火ダルマ)以外は消滅（ボスは現在HPの4分の1ダメージ） */
      for (const m of [...dg.monsters.filter(mm => !mm.disguisedAsItem && monsterOccupiesCell(mm, ax, ay))]) {
        if (_killed.has(m)) continue;
        if (monsterBodySize(m) > 1) {
          if (_largeMonstersHit.has(m)) continue;
          _largeMonstersHit.add(m);
        }
        wakeIfDormant(m, ml);
        if (m.explosionImmune) {
          ml.push(`${m.name}は爆発を受け付けない！`);
          continue;
        }
        if (barrierStopsExplosion(m, ml, true)) continue;
        resolveParalysisHit(m, ml);
        if (m.baseKind === "firedemon" && !m.isBoss && !m.sealed) {
          ml.push(`${m.name}が爆発を受けて分裂した！`);
          const _sd8 = [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]];
          for (const [_sx, _sy] of _sd8) {
            const _nx = ax + _sx, _ny = ay + _sy;
            if (_nx < 0 || _nx >= MW || _ny < 0 || _ny >= MH) continue;
            if (dg.map[_ny][_nx] === T.WALL || dg.map[_ny][_nx] === T.BWALL) continue;
            if (!canMonsterSurviveOnWater(m, dg, _nx, _ny)) continue;
            if (dg.monsters.some(o => monsterOccupiesCell(o, _nx, _ny))) continue;
            if (p && _nx === p.x && _ny === p.y) continue;
            const _split = { ...m, id: uid(), x: _nx, y: _ny, hp: m.hp, turnAccum: 0, aware: true };
            installMonsterHpHook(_split);
            dg.monsters.push(_split);
            break;
          }
          continue;
        }
        if (monHasFlameMantle(m)) {
          ml.push(`${m.name}は爆風の炎を吸収した！`);
          continue;
        }
        if (m.isBoss) {
          if (blockLargeMonsterDamage(m, p, ml)) continue;
          let _bd = bossInstantDeathDamage(m) * oilyDamageMult(dg, m);
          _bd = scaleMonFireDmg(m, _bd);
          m.hp -= _bd;
          ml.push(`爆発で${m.name}は${_bd}ダメージ！${oilyDamageLabel(dg, m)}${monFireDmgLabel(m)}`);
          if (m.hp <= 0) { _killed.add(m); killMonsterByTrap(m, dg, p, ml, luFn, bombCause, options.killerMon || null); }
          continue;
        }
        m.hp = 0;
        _killed.add(m);
        killMonsterByTrap(m, dg, p, ml, luFn, bombCause, options.killerMon || null);
      }
      /* アイテム破壊 */
      for (const it of dg.items.filter(i => i.x === ax && i.y === ay)) {
        if (!dg.items.includes(it)) continue;
        if (isItemProtected(it)) { ml.push(`${resolveItemName(it, nameFn)}は加護の力で爆発から守られた！`); continue; }
        if (it.type === "pot" && it.potEffect === "gunpowder") continue; /* 後で連鎖 */
        if (["scroll", "spellbook", "potion", "food", "pot", "wand"].includes(it.type)
          && revealHitokuibakoOnItemChange(dg, it, p, ml, { x: ax, y: ay, nameFn })) continue;
        if (it.shopPrice && ["scroll", "spellbook", "potion", "food", "pot", "wand", "item_mimic"].includes(it.type)) chargeShopItem(it, dg, ml, p);
        if (it.type === "scroll") {
          blasted.add(it); ml.push(`巻物「${resolveItemName(it, nameFn)}」が燃えてなくなった！`);
        } else if (it.type === "spellbook") {
          blasted.add(it); ml.push(`魔法書「${resolveItemName(it, nameFn)}」が燃えてなくなった！`);
        } else if (it.type === "potion") {
          fireBreakFloorPotion(it, ax, ay, dg, p, ml, luFn, nameFn, options.killerMon || null);
        } else if (it.type === "food") {
          if (it.iceCream) { blasted.add(it); ml.push(`${resolveItemName(it, nameFn)}が炎で溶けて消滅した！`); }
          else if (crumbleYabaiFood(it, "炎", ml, nameFn)) { removeFloorItem(dg, it); }
          else if (it.rotten) { burnFoodItem(it, ml); }
          else if (!it.cooked) { it.value *= 2; cookFoodMeta(it); it.name = "焼いた" + it.name; ml.push(`${it.name}になった！`); }
          else { burnFoodItem(it, ml); }
        } else if (it.type === "pot") {
          _explosionBreakPot(it, ax, ay, dg, p, ml, luFn, nameFn, blasted);
        } else if (it.type === "wand") {
          _explosionBreakWand(it, ax, ay, dg, p, ml, luFn, nameFn, blasted);
        } else if (it.type === "item_mimic") {
          blasted.add(it);
          ml.push(`「${resolveItemName(it, nameFn)}」が爆発で消えた！`);
        }
      }
    }
  }
  for (const it of blasted) destroyItemMimicFloorItem(dg, it);
  if (blasted.size > 0) dg.items = dg.items.filter(i => !blasted.has(i));
  /* 範囲内の大箱を破壊 */
  const _tbBlastedBB = [];
  for (let _bbdx = -R; _bbdx <= R; _bbdx++) {
    for (let _bbdy = -R; _bbdy <= R; _bbdy++) {
      const _bax = cx + _bbdx, _bay = cy + _bbdy;
      if (_bax < 0 || _bax >= MW || _bay < 0 || _bay >= MH) continue;
      const _hitBBs = (dg.bigboxes || []).filter(b => b.x === _bax && b.y === _bay);
      for (const _hbb of _hitBBs) {
        if (_tbBlastedBB.includes(_hbb)) continue;
        _tbBlastedBB.push(_hbb);
        ml.push(`${_hbb.name}が爆発で壊れた！`);
        breakBigboxContents(_hbb, dg, ml, nameFn, null, null, { ...options, player: p, luFn, killerMon: options.killerMon || null });
      }
    }
  }
  if (_tbBlastedBB.length > 0) dg.bigboxes = dg.bigboxes.filter(b => !_tbBlastedBB.includes(b));
  breakGachaMachinesInRadius(dg, cx, cy, R, ml, p, nameFn);
  dg.monsters = dg.monsters.filter(m => m.hp > 0);
  /* 爆発範囲内の石像 */
  for (let ddx = -R; ddx <= R; ddx++) {
    for (let ddy = -R; ddy <= R; ddy++) {
      const ax = cx + ddx, ay = cy + ddy;
      hitStatueWithAction(dg, ax, ay, p, ml, luFn, p?.depth, {
        breaks: true,
        spawnItem: false,
        spawnMonster: false,
        breakMessage: "石像が爆発で粉々になって消えた！",
        itemDeps: getFixtureItemDeps(),
      });
    }
  }
  /* 範囲内の火薬壺を連鎖爆発 */
  const _chainPots = dg.items.filter(it =>
    it.type === "pot" && it.potEffect === "gunpowder" && !isItemProtected(it) &&
    Math.max(Math.abs(it.x - cx), Math.abs(it.y - cy)) <= R
  );
  if (_chainPots.length > 0) {
    dg.items = dg.items.filter(i => !_chainPots.includes(i) || i._hitokuibako);
    for (const _gp of _chainPots) {
      if (revealHitokuibakoOnItemChange(dg, _gp, p, ml, { x: _gp.x, y: _gp.y })) continue;
      doGunpowderExplosion(_gp.x, _gp.y, dg, p, ml, luFn, resolveItemName(_gp));
    }
  }
  /* 他の爆発と同じく、時限爆弾同士を含む地雷系を連鎖爆発 */
  chainExplosionHazards(cx, cy, R, dg, p, ml, luFn, nameFn, options);
  /* 爆発範囲内の祭壇 */
  if (dg.altars?.length > 0) {
    const _blastedAltars = dg.altars.filter(a => Math.max(Math.abs(a.x - cx), Math.abs(a.y - cy)) <= R);
    for (const altar of _blastedAltars) {
      breakAltar(altar, dg, ml, p, options.killerMon || null, luFn);
    }
  }
  /* 爆発範囲内の魔方陣を消滅（固定転送・固定魔方陣は除く） */
  if (dg.pentacles?.length > 0) {
    const _blastPcs = dg.pentacles.filter(pc =>
      Math.max(Math.abs(pc.x - cx), Math.abs(pc.y - cy)) <= R &&
      !pc.fixed && pc.kind !== "fixed_portal"
    );
    if (_blastPcs.length > 0) {
      dg.pentacles = dg.pentacles.filter(pc => !_blastPcs.includes(pc));
      for (const _bpc of _blastPcs) ml.push(`爆発で${_bpc.name}が消えた！`);
    }
  }
}

/** 壁破壊時のドロップ共通処理。石10%、魔法の石1%に加えて金塊系を合計1%で抽選する。 */
export function wallBreakDrop(dg, x, y) {
  const r = Math.random();
  let drop = null;
  if (r < 0.005) drop = makeGoldNugget(false);
  else if (r < 0.01) drop = makeGoldNugget(true);
  else if (r < 0.02) drop = makeMagicStone(1);
  else if (r < 0.12) drop = makeStone(1);
  if (!drop) return;
  drop.x = x; drop.y = y;
  maybeDisguiseGeneratedItem(drop, dg);
  markItemIdentifiedForDungeon(drop, dg);
  dg.items.push(drop);
}

const TRAP_AMMO_FACTORIES = Object.freeze({
  arrow_trap: makeArrow,
  poison_arrow: makePoisonArrow,
  strong_arrow: makeStrongArrow,
  rockfall: makeStone,
});

function isAmmoTrap(trap) {
  return !!trap && Object.prototype.hasOwnProperty.call(TRAP_AMMO_FACTORIES, trap.effect);
}

export function ensureTrapAmmoStock(trap) {
  if (!isAmmoTrap(trap) || trap.permanent) return null;
  const current = trap.ammoStock;
  if (!Number.isInteger(current) || current < 0 || current > 6) trap.ammoStock = rng(1, 6);
  return trap.ammoStock;
}

export function createTrapInstance(template, overrides = {}) {
  if (!template) return null;
  const trap = { ...template, ...overrides };
  ensureTrapAmmoStock(trap);
  return trap;
}

function consumeTrapAmmoStock(trap) {
  const remaining = ensureTrapAmmoStock(trap);
  if (remaining == null) return false;
  trap.ammoStock = Math.max(0, remaining - 1);
  return trap.ammoStock === 0;
}

/** 破壊時、弾薬罠は残っている在庫をその場にまとめて落とす */
export function dropTrapBreakLoot(dg, trap, ml, ft = new Set(), p = null) {
  if (!trap || !dg) return;
  const remaining = ensureTrapAmmoStock(trap);
  if (remaining == null || remaining <= 0) return;
  const item = TRAP_AMMO_FACTORIES[trap.effect](remaining);
  placeItemAt(dg, trap.x, trap.y, item, ml, new Set(ft), 0, p, trap.x, trap.y);
}

/** 罠を除去。弾薬罠は在庫が残っていれば、破壊原因を問わず残弾を落とす。 */
export function removeTrap(dg, trap, ml, opts = {}) {
  const { fromStep = false, activated = false, skipLoot = false, message, ft, p } = opts;
  const remainingAmmo = isAmmoTrap(trap) ? ensureTrapAmmoStock(trap) : null;
  dg.traps = (dg.traps || []).filter(t => t !== trap);
  if (message) ml.push(message);
  const shouldDropAmmo = remainingAmmo != null && remainingAmmo > 0;
  if (!skipLoot && (shouldDropAmmo || (remainingAmmo == null && !fromStep && !activated))) {
    dropTrapBreakLoot(dg, trap, ml, ft, p);
  }
  if (trap?.pyrobolosGroupId) checkPyrobolosBossReward(dg, ml, p, trap);
}

/** 発動後の通常破壊率。弾薬罠は在庫制なので確率破壊しない。 */
export function trapStepBreakChance(trap) {
  if (isAmmoTrap(trap)) return 0;
  if (trap?.effect === "trap_trap" || trap?.effect === "item_monster_trap") return 1;
  return (trap?.effect === "steal_trap" || trap?.effect === "summon_trap" || trap?.effect === "multiply_trap") ? 0.5 : 0.25;
}

/** プレイヤーのレベルを1下げ、レベルアップ時に増えた能力値も戻す。 */
export function applyPlayerLevelDown(p, ml) {
  if (!p || !ml) return false;
  const currentLevel = Math.max(1, p.level || 1);
  if (currentLevel <= 1) {
    ml.push("しかしレベル1なので何も起こらなかった。");
    return false;
  }

  p.level = currentLevel - 1;
  adjustPlayerBaseMaxHp(p, -5);
  setPlayerHpForCapacityChange(p, Math.min(p.hp ?? p.maxHp, p.maxHp));
  const atkLoss = (currentLevel % 2 === 0) ? 2 : 1;
  p.atk = Math.max(1, (p.atk || 1) - atkLoss);
  /* Game.jsx のレベルアップ処理はLv3,6,...到達時だけ防御力と最大MPを増やす。 */
  if (currentLevel % 3 === 0) {
    p.def = Math.max(0, (p.def || 0) - 1);
    p.maxMp = Math.max(0, (p.maxMp || 0) - 1);
    p.mp = Math.min(p.mp ?? p.maxMp, p.maxMp);
  }
  if (Number.isFinite(p.nextExp)) {
    p.nextExp = rewindNextExp(p.nextExp, currentLevel);
    p.exp = Math.min(Math.max(0, p.exp || 0), p.nextExp - 1);
  }
  ml.push(`レベルが1下がった！Lv.${p.level}！`);
  return true;
}

/** 罠の発動後破壊を解決。弾薬罠は発動ごとに在庫を1減らし、0で破壊。 */
export function maybeBreakTrapAfterStep(trap, dg, ml, opts = {}) {
  if (!trap || trap.permanent) return false;
  if (!(dg.traps || []).some(t => t === trap || (trap.id != null && t.id === trap.id))) return false;
  const shouldBreak = isAmmoTrap(trap)
    ? consumeTrapAmmoStock(trap)
    : Math.random() < trapStepBreakChance(trap);
  if (shouldBreak) {
    removeTrap(dg, trap, ml, { fromStep: true, message: `${trap.name}は壊れた。`, ...opts });
    return true;
  }
  return false;
}

export function mineExplosionPending(trap, nameFn = null) {
  return { x: trap.x, y: trap.y, trapId: trap.id, name: trap.name || "地雷", nameFn };
}

export function findMineTrapForPending(dg, pme) {
  if (!pme) return null;
  return (dg.traps || []).find(t =>
    (pme.trapId != null && t.id === pme.trapId) ||
    (t.effect === "explode" && t.x === pme.x && t.y === pme.y)
  ) || null;
}

/** 地雷の爆発：爆発後に破壊判定（踏む・投げ・誘爆すべて共通） */
export function runMineExplosion(dg, pme, p, ml, luFn, opts = {}) {
  if ((dg?.timeStopTurns || 0) > 0) return false;
  const { chainMsg = null } = opts;
  const trap = findMineTrapForPending(dg, pme);
  const activationTrap = pme?.trapId != null ? { id: pme.trapId } : trap || pme;
  if (!claimTrapActivation(dg, activationTrap, { allowReserved: true })) return false;
  if (trap?.id != null && dg._mineDetonatedIds?.has(trap.id)) return;
  if (trap) {
    trap.revealed = true;
    trackTrap(trap);
    if (trap.id != null) {
      if (!dg._mineDetonatedIds) dg._mineDetonatedIds = new Set();
      dg._mineDetonatedIds.add(trap.id);
    }
  }
  if (chainMsg) ml.push(chainMsg);
  withDeferredExplosionLoot(dg, () => {
    doExplosion(pme.x, pme.y, dg, p, ml, pme.nameFn, pme.name, null, luFn, true, false, true, true);
    if (trap) maybeBreakTrapAfterStep(trap, dg, ml, { p });
  });
  return true;
}

/** 複数罠を一括除去（呪いの罠の巻物など） */
export function removeTraps(dg, traps, ml, opts = {}) {
  const gone = traps.filter(t => (dg.traps || []).includes(t));
  if (gone.length === 0) return;
  const ids = new Set(gone.map(t => t.id).filter(Boolean));
  dg.traps = (dg.traps || []).filter(t => !gone.includes(t));
  if (opts.message) ml.push(opts.message);
  if (!opts.skipLoot) {
    for (const t of gone) {
      const remainingAmmo = isAmmoTrap(t) ? ensureTrapAmmoStock(t) : null;
      if (remainingAmmo > 0 || (remainingAmmo == null && !opts.fromStep)) {
        dropTrapBreakLoot(dg, t, ml, ids, opts.p);
      }
    }
  }
  const pyroBones = gone.filter(trap => trap.pyrobolosGroupId);
  for (const bone of pyroBones) checkPyrobolosBossReward(dg, ml, opts.p, bone);
}

/** 落石罠：対象がいなければ石を通常落下と同様に近くへ置く（罠マスには重ならない） */
export function applyRockfallEffect(dg, tx, ty, trap, ml, ft, p = null, bbFn = null) {
  let hit = false;
  const _rfm = monsterAt(dg, tx, ty);
  if (_rfm) {
    if ((_rfm.baseKind === "synthmonster" || _rfm.baseKind === "gelcube") &&
        getFarcastMode(p?.x, p?.y, dg) !== "farcast" &&
        absorbProjectileIntoMonster(_rfm, makeStone(1), dg, p, ml, null, {
      bbFn,
      sourceIsPlayer: false,
      messagePrefix: `${trap?.name || "落石の罠"}の岩`,
    })) return true;
    wakeIfDormant(_rfm, ml);
    hit = true;
    if (!consumeBarrier(_rfm, ml)) {
      const _rfd2 = clampDmgFixed(_rfm, rng(15, 25));
      _rfm.hp -= _rfd2;
      ml.push(`${_rfm.name}に岩が命中！${_rfd2}ダメージ！`);
      resolveParalysisHit(_rfm, ml);
      triggerMushroomCounterSpore(_rfm, dg, p, ml);
      if (_rfm.hp <= 0) killMonsterByTrap(_rfm, dg, p, ml, null, trap?.name || "落石の罠");
    }
  }
  if (p && p.x === tx && p.y === ty) {
    hit = true;
    if (!consumeBarrier(p, ml)) {
      const _rfd3 = rng(15, 25);
      p.deathCause = `${trap.name}により`;
      p.hp -= _rfd3;
      /* 「Nダメージ！」単体だと立ち絵の被ダメ判定に乗らないので岩命中を明示 */
      ml.push(`岩が命中！${_rfd3}ダメージ！`);
      interruptPlayerSleep(p, ml);
      resolveParalysisHit(p, ml);
    }
  }
  if (!hit) {
    const _rfFt = ft ? new Set(ft) : new Set();
    if (trap?.id) _rfFt.add(trap.id);
    placeItemAt(dg, tx, ty, makeStone(1), ml, _rfFt, 0, p, tx, ty);
    ml.push(`岩が転がった。`);
  }
}

/** 部屋内の分裂可能敵を1体ずつ複製（ボス・店主除外） */
export function multiplyRoomMonsters(dg, cx, cy, ml, p = null) {
  const room = findRoom(dg.rooms || [], cx, cy);
  if (!room) {
    ml.push("しかし分裂する敵がいなかった。");
    return 0;
  }
  const originals = (dg.monsters || []).filter((m) => {
    if (!m || m.isBoss || m.type === "shopkeeper" || monsterBodySize(m) > 1) return false;
    return m.x >= room.x && m.x < room.x + room.w && m.y >= room.y && m.y < room.y + room.h;
  });
  if (originals.length === 0) {
    ml.push("しかし分裂する敵がいなかった。");
    return 0;
  }
  const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]];
  let n = 0;
  for (const m of originals) {
    for (const [dx, dy] of dirs) {
      const nx = m.x + dx, ny = m.y + dy;
      if (nx < 0 || ny < 0 || nx >= MW || ny >= MH) continue;
      const tile = dg.map[ny]?.[nx];
      if (!tile || tile === T.WALL || tile === T.BWALL) continue;
      if (tile === T.WATER && !monEffectiveFloat(m) && !m.waterOnly && !monEffectiveWaterWalker(m)) continue;
      if (p && nx === p.x && ny === p.y) continue;
      if (dg.monsters.some((o) => monsterOccupiesCell(o, nx, ny))) continue;
      const child = {
        ...m,
        id: uid(),
        x: nx,
        y: ny,
        hp: m.maxHp ?? m.hp,
        maxHp: m.maxHp ?? m.hp,
        turnAccum: 0,
        posHistory: [],
        patrolTarget: null,
        aware: true,
      };
      delete child.hasSplit;
      delete child.capturedBy;
      dg.monsters.push(child);
      n++;
      break;
    }
  }
  if (n > 0) ml.push(`部屋の敵が分裂した！(+${n}体)`);
  else ml.push("しかし分裂する場所がなかった。");
  return n;
}

const SPEED_STAGES = [0.25, 0.5, 1, 2, 3];

export function raiseSpeedOneStage(entity) {
  if (!entity) return false;
  const cur = entity.speed ?? 1;
  let idx = 0;
  for (let i = 0; i < SPEED_STAGES.length; i++) {
    if (cur + 0.001 >= SPEED_STAGES[i]) idx = i;
  }
  if (idx >= SPEED_STAGES.length - 1) return false;
  entity.speed = SPEED_STAGES[idx + 1];
  return true;
}

export function raisePlayerSpeedOneStage(p, ml) {
  if (!p) return false;
  if ((p.slowTurns || 0) > 0) {
    p.slowTurns = 0;
    if (ml) ml.push("鈍足が解けて体が軽くなった！");
    return true;
  }
  const ht = statusTurns("haste", { kind: "player" });
  const from = playerHasteStage(p);
  grantPlayerHaste(p, ht);
  if (ml) {
    const to = playerHasteStage(p);
    if (to >= 3 && from < 3) ml.push("体がさらに加速した！(3倍速)");
    else ml.push(`体が加速した！(${hasteDurationLabel(p, ht)})`);
  }
  return true;
}

function unitsInRoom(dg, cx, cy, p = null) {
  const room = findRoom(dg.rooms || [], cx, cy);
  if (!room) return { room: null, monsters: [], playerInRoom: false };
  const monsters = (dg.monsters || []).filter((m) =>
    m && m.x >= room.x && m.x < room.x + room.w && m.y >= room.y && m.y < room.y + room.h);
  const playerInRoom = !!(p && p.x >= room.x && p.x < room.x + room.w && p.y >= room.y && p.y < room.y + room.h);
  return { room, monsters, playerInRoom };
}

/** 罠の罠：同じフロアに大量の新しい罠を置く（罠の罠自身は出さない） */
export function scatterNewTrapsOnFloor(dg, p, ml, originTrap = null) {
  const want = rng(12, 20);
  /* まき散らす罠も、そのダンジョン・階層で許可されたものだけにする */
  const _allPool = TRAPS.filter((t) => t.effect !== "trap_trap");
  const _floor = p?.depth ?? ((dg?.depth ?? 0) + 1);
  const _filtered = _allPool.filter((t) => trapAllowedInDungeon(t, dg?.dungeonType ?? null, _floor));
  const pool = _filtered.length ? _filtered : _allPool;
  let placed = 0;
  for (let i = 0; i < want * 8 && placed < want; i++) {
    let x, y;
    if (dg.rooms?.length) {
      const room = dg.rooms[rng(0, dg.rooms.length - 1)];
      x = rng(room.x, room.x + room.w - 1);
      y = rng(room.y, room.y + room.h - 1);
    } else {
      x = rng(1, MW - 2);
      y = rng(1, MH - 2);
    }
    if (originTrap && x === originTrap.x && y === originTrap.y) continue;
    if (isFloorOccupancyBlocked(dg, x, y, { p, allowMonster: true })) continue;
    const tmpl = pickTrap(pool);
    if (!tmpl || tmpl.effect === "trap_trap") continue;
    dg.traps = dg.traps || [];
    dg.traps.push(createTrapInstance(tmpl, { id: uid(), x, y, revealed: false }));
    placed++;
  }
  if (placed > 0) ml.push(`フロアに罠が大量に出現した！(${placed}個)`);
  else ml.push("しかし置く場所がなかった。");
  return placed;
}

/** 道具魔物化：同じ部屋の床アイテムをモンスターへ変える */
export function convertRoomFloorItemsToMonsters(dg, cx, cy, p, ml) {
  const room = findRoom(dg.rooms || [], cx, cy);
  if (!room) {
    ml.push("しかし変化する道具がなかった。");
    return 0;
  }
  const items = (dg.items || []).filter((it) =>
    it && it.x != null && it.y != null &&
    it.type !== "goal" && it.type !== "gold" && !it.shopPrice && !it.shopId && !it._shopId && !it.itemMimicId && !it.wallEmbedded && !isItemProtected(it) &&
    it.x >= room.x && it.x < room.x + room.w && it.y >= room.y && it.y < room.y + room.h);
  if (items.length === 0) {
    ml.push("しかし変化する道具がなかった。");
    return 0;
  }
  const depth = Math.max(0, (typeof p?.depth === "number" ? p.depth - 1 : 0));
  const poolFloor = resolveRuntimeSpawnPoolFloor(dg, (typeof p?.depth === "number" ? p.depth : depth + 1));
  let n = 0;
  for (const it of items) {
    if (it._hitokuibako) {
      const _before = dg.monsters?.length || 0;
      revealHitokuibakoOnItemChange(dg, it, p, ml, { x: it.x, y: it.y });
      if ((dg.monsters?.length || 0) > _before) n++;
      continue;
    }
    const picked = pickMonsterDef(depth, dg.dungeonType, false, { excludeItemMimic: true, excludeLarge: true, poolFloor });
    if (!picked?.base) continue;
    const mon = makeMonsterFromBase(picked.base, picked.spawnLevel, it.x, it.y, {
      aware: true,
      lastPx: p?.x || it.x,
      lastPy: p?.y || it.y,
    });
    const canOccupy = (x, y) => {
      if (x < 0 || y < 0 || x >= MW || y >= MH) return false;
      const tile = dg.map[y]?.[x];
      if (tile === T.WALL || tile === T.BWALL) return false;
      if (p && p.x === x && p.y === y) return false;
      if ((dg.monsters || []).some((m) => monsterOccupiesCell(m, x, y))) return false;
      if (!canMonsterSurviveOnWater(mon, dg, x, y)) return false;
      return true;
    };
    let mx = it.x, my = it.y;
    if (!canOccupy(mx, my)) {
      let found = false;
      for (const [ox, oy] of [[0, 1], [1, 0], [0, -1], [-1, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const nx = it.x + ox, ny = it.y + oy;
        if (canOccupy(nx, ny)) {
          mx = nx; my = ny; found = true; break;
        }
      }
      if (!found) continue;
      mon.x = mx;
      mon.y = my;
    }
    removeFloorItem(dg, it);
    dg.monsters.push(mon);
    n++;
  }
  if (n > 0) ml.push(`床の道具がモンスターに変わった！(${n}体)`);
  else ml.push("しかし変化する道具がなかった。");
  return n;
}

/**
 * stepper: "player" | "monster" | "other"
 * プレイヤーが踏む→部屋の敵加速 / 敵が踏む→同室ならプレイヤー加速 / それ以外→部屋の全員
 */
export function applyHasteTrap(dg, cx, cy, p, ml, stepper = "other") {
  const { monsters, playerInRoom, room } = unitsInRoom(dg, cx, cy, p);
  if (!room) {
    ml.push("しかし同じ部屋に対象がいなかった。");
    return;
  }
  let did = false;
  if (stepper === "player") {
    for (const m of monsters) {
      if (!consumeBarrier(m, ml) && raiseSpeedOneStage(m)) {
        ml.push(`${m.name}の速度が上がった！`);
        did = true;
      }
    }
  } else if (stepper === "monster") {
    if (playerInRoom && !consumeBarrier(p, ml) && raisePlayerSpeedOneStage(p, ml)) did = true;
  } else {
    for (const m of monsters) {
      if (!consumeBarrier(m, ml) && raiseSpeedOneStage(m)) {
        ml.push(`${m.name}の速度が上がった！`);
        did = true;
      }
    }
    if (playerInRoom && !consumeBarrier(p, ml) && raisePlayerSpeedOneStage(p, ml)) did = true;
  }
  if (!did) ml.push("しかし速度が上がる相手がいなかった。");
}

export function applyUnequipTrapToPlayer(p, ml, nameFn = null) {
  if (rollAntiSteal(p)) {
    ml.push("しかし防具が装備外しを防いだ！(護盗)");
    return false;
  }
  const slots = [];
  if (p.weapon && !p.weapon.cursed) slots.push({ slot: "weapon", it: p.weapon });
  if (p.armor && !p.armor.cursed) slots.push({ slot: "armor", it: p.armor });
  for (const ring of (p.rings || [])) {
    if (ring && !ring.cursed) slots.push({ slot: "ring", it: ring });
  }
  if (slots.length === 0) {
    if (p.weapon || p.armor || (p.rings || []).length) ml.push("呪われた装備は外せなかった！");
    else ml.push("しかし外す装備がなかった。");
    return false;
  }
  const pickSlot = slots[rng(0, slots.length - 1)];
  unequipPlayerItem(p, pickSlot.it);
  ml.push(`${resolveItemName(pickSlot.it, nameFn)}の装備が外れた！`);
  return true;
}

export function applyUnequipTrapToMonster(m, ml) {
  if (!m) return false;
  m.atk = Math.max(1, (m.atk || 1) - 2);
  m.def = Math.max(0, (m.def || 0) - 2);
  ml.push(`${m.name}の攻撃力と防御力が下がった！`);
  return true;
}

/** 単一アイテムを未識別にする（種別キーを外し、祝呪既知も落とす） */
export function unidentSingleItem(it, identSet = null) {
  if (!it || it.type === "goal" || it.type === "misc" || it.type === "gold") return false;
  if (it._hitokuibako) {
    if (!it._hitokuibako.identified) return false;
    it._hitokuibako.identified = false;
    it.fullIdent = false;
    it.bcKnown = false;
    return true;
  }
  if (it.type === "arrow") return false;
  let changed = false;
  const k = getIdentKey(it);
  if (k && identSet?.has?.(k)) {
    identSet.delete(k);
    changed = true;
  }
  /* 種別未識別がなくても、武器・防具・食料等は祝呪既知を落とす */
  if (it.fullIdent || it.bcKnown) {
    it.fullIdent = false;
    it.bcKnown = false;
    changed = true;
  } else if (isBcInstanceType(it) || k) {
    /* 既に不明でもフラグを揃えておく（表示・再識別の一貫性） */
    it.fullIdent = false;
    it.bcKnown = false;
  }
  return changed;
}

/**
 * 識別済みの所持・装備から1つランダムで未識別に戻す
 * （種別識別済み、または祝呪既知の武器・防具・食料など）
 * @returns {{ count: number, item?: object }}
 */
export function unidentPlayerItems(p, identSet) {
  if (!p) return { count: 0 };
  const list = [...(p.inventory || [])];
  if (p.weapon) list.push(p.weapon);
  if (p.armor) list.push(p.armor);
  if (p.arrow) list.push(p.arrow);
  for (const r of p.rings || []) if (r) list.push(r);
  const seen = new Set();
  const candidates = [];
  for (const it of list) {
    if (!it || seen.has(it)) continue;
    seen.add(it);
    if (it.type === "gold" || it.type === "goal" || it.type === "misc") continue;
    if (it._hitokuibako) {
      if (it._hitokuibako.identified) candidates.push(it);
      continue;
    }
    if (it.type === "arrow") continue;
    const k = getIdentKey(it);
    const knownKey = !!(k && identSet?.has?.(k));
    const knownFlags = itemBcKnown(it);
    if (knownKey || knownFlags) candidates.push(it);
  }
  if (candidates.length === 0) return { count: 0 };
  const it = candidates[rng(0, candidates.length - 1)];
  const wasHitokuibakoName = it._hitokuibako ? (it._hitokuibako.name || "ひとくいばこ") : null;
  unidentSingleItem(it, identSet);
  return { count: 1, item: it, wasHitokuibakoName };
}

/**
 * 矢/毒矢/強矢の罠：作動時プレイヤーの正面方向の壁側から、プレイヤーへ向かって矢が飛ぶ。
 * @param {{ poison?: boolean, strong?: boolean, ft?: Set }} opts
 * @returns {boolean} 命中（または回避で矢が落ちた）したか
 */
export function fireTrapArrowFromFacing(trap, p, dg, ml, { poison = false, strong = false, ft = null, bbFn = null } = {}) {
  const _ft = ft || new Set([trap?.id].filter(Boolean));
  const face = (p && p.facing) || { dx: 0, dy: 1 };
  let fdx = Math.sign(face.dx || 0);
  let fdy = Math.sign(face.dy || 0);
  if (fdx === 0 && fdy === 0) { fdx = 0; fdy = 1; }

  /* 正面方向へ進み、壁（またはマップ外）を矢の起点にする */
  const originX = trap?.x ?? p?.x ?? 0;
  const originY = trap?.y ?? p?.y ?? 0;
  let ox = originX, oy = originY;
  for (let i = 0; i < Math.max(MW, MH) + 2; i++) {
    const nx = ox + fdx, ny = oy + fdy;
    if (nx < 0 || ny < 0 || nx >= MW || ny >= MH) {
      ox = nx; oy = ny;
      break;
    }
    if (dg.map[ny]?.[nx] === T.WALL || dg.map[ny]?.[nx] === T.BWALL) {
      ox = nx; oy = ny;
      break;
    }
    ox = nx; oy = ny;
  }

  /* 飛行方向：正面からプレイヤー側へ（向きの逆） */
  const flyDx = -fdx, flyDy = -fdy;
  const arrow = poison ? makePoisonArrow(1) : strong ? makeStrongArrow(1) : makeArrow(1);
  const label = poison ? "毒矢" : strong ? "強矢" : "矢";
  const baseAtk = poison
    ? (ARROW_T.atk || 3)
    : strong
      ? (STRONG_ARROW_T.atk || 8)
      : (ARROW_T.atk || 3);
  /* 強矢は通常より高めの乱数補正 */
  const dmgPlayer = () => baseAtk + (strong ? rng(2, 6) : rng(1, 4));
  const dmgMon = () => baseAtk + (strong ? rng(1, 5) : rng(0, 3));
  let hit = false;
  let lastX = originX, lastY = originY;

  let cx = ox + flyDx, cy = oy + flyDy;
  const flightPath = [{ x: cx, y: cy }];
  const appendFlightPoint = (x, y) => {
    const last = flightPath[flightPath.length - 1];
    if (last.x !== x || last.y !== y) flightPath.push({ x, y });
  };
  for (let step = 0; step < Math.max(MW, MH) + 2; step++) {
    if (cx < 0 || cy < 0 || cx >= MW || cy >= MH) break;
    const tile = dg.map[cy]?.[cx];
    if (tile === T.WALL || tile === T.BWALL) break;
    lastX = cx; lastY = cy;
    appendFlightPoint(cx, cy);

    if (p && p.x === cx && p.y === cy) {
      if (getDodgePentacleMode(dg, p.x, p.y) === "dodge") {
        ml.push(`みかわしの魔方陣の加護で${label}をかわした！矢が落ちた。`);
        placeItemAt(dg, cx, cy, arrow, ml, _ft);
        hit = true;
        break;
      }
      if (consumeBarrier(p, ml)) {
        hit = true;
        break;
      }
      const d = dmgPlayer();
      p.deathCause = `${trap?.name || label}により`;
      p.hp -= d;
      if (poison) {
        if (hasRingEffect(p, "antidote_ring")) {
          ml.push(`毒矢が命中！${d}ダメージ！しかし指輪が毒を消した！`);
        } else {
          const _poison = applyPlayerPoison(p);
          ml.push(statusResultMessage(_poison, `毒矢が命中！${d}ダメージ！毒を受けた！(${_poison.turns}ターン)${_poison.atkLoss > 0 ? "攻撃力が下がった！" : ""}`));
        }
      } else {
        ml.push(`${label}が命中！${d}ダメージ！`);
      }
      interruptPlayerSleep(p, ml);
      resolveParalysisHit(p, ml);
      hit = true;
      break;
    }

    const m = monsterAt(dg, cx, cy);
    if (m) {
      if (monSubmergesProjectiles(m)) {
        ml.push(`${m.name}が潜って${label}をかわした！`);
        continue;
      }
      if (monReflectsProjectiles(m)) {
        ml.push(`${label}が${m.name}に弾き返された！`);
        let rHit = false, rLastX = cx, rLastY = cy;
        let rx = cx + fdx, ry = cy + fdy;
        for (let ri = 0; ri < Math.max(MW, MH) + 2; ri++) {
          if (rx < 0 || ry < 0 || rx >= MW || ry >= MH) break;
          if (dg.map[ry]?.[rx] === T.WALL || dg.map[ry]?.[rx] === T.BWALL) break;
          rLastX = rx; rLastY = ry;
          appendFlightPoint(rx, ry);
          if (p && p.x === rx && p.y === ry) {
            rHit = true;
            if (consumeBarrier(p, ml)) break;
            const d = dmgPlayer();
            p.deathCause = `${m.name}に跳ね返された${label}で`;
            p.hp -= d;
            if (poison) {
              if (hasRingEffect(p, "antidote_ring")) {
                ml.push(`跳ね返された毒矢が${pl()}に命中！${d}ダメージ！しかし指輪が毒を消した！`);
              } else {
                const _poison = applyPlayerPoison(p, { sourceName: m.name });
                ml.push(statusResultMessage(_poison, `跳ね返された毒矢が${pl()}に命中！${d}ダメージ！毒を受けた！(${_poison.turns}ターン)${_poison.atkLoss > 0 ? "攻撃力が下がった！" : ""}`));
              }
            } else {
              ml.push(`跳ね返された${label}が${pl()}に命中！${d}ダメージ！`);
            }
            interruptPlayerSleep(p, ml);
            resolveParalysisHit(p, ml);
            break;
          }
          rx += fdx; ry += fdy;
        }
        if (!rHit) placeItemAt(dg, rLastX, rLastY, arrow, ml, _ft);
        hit = true;
        break;
      }
      if (getDodgePentacleMode(dg, m.x, m.y) === "dodge") {
        ml.push(`みかわしの魔方陣の加護で${label}が${m.name}に当たらなかった！矢が落ちた。`);
        placeItemAt(dg, cx, cy, arrow, ml, _ft);
      } else if (absorbProjectileIntoMonster(m, arrow, dg, p, ml, null, {
        bbFn,
        sourceIsPlayer: false,
        messagePrefix: "",
      })) {
        hit = true;
        break;
      } else {
        wakeIfDormant(m, ml);
        if (!consumeBarrier(m, ml)) {
          const d = clampDmgFixed(m, dmgMon());
          m.hp -= d;
          if (poison) {
            const stacks = applyPoisonArrowDamageReduction(m, ml);
            ml.push(`毒矢が${m.name}に命中！${d}ダメージ！${stacks ? "攻撃力が下がった！" : "毒矢の追加効果は効かなかった！"}`);
          } else {
            ml.push(`${label}が${m.name}に命中！${d}ダメージ！`);
          }
          resolveParalysisHit(m, ml);
          triggerMushroomCounterSpore(m, dg, p, ml);
          if (m.hp <= 0) {
            killMonsterByTrap(m, dg, p, ml, null, trap?.name || `${label}の罠`);
          }
        }
      }
      hit = true;
      break;
    }

    cx += flyDx;
    cy += flyDy;
  }

  if (flightPath.length > 1) {
    const from = flightPath[0], to = flightPath[flightPath.length - 1];
    pushItemFlyAnim(from.x, from.y, to.x, to.y, arrow.tile, flightPath);
  }
  if (!hit) placeItemAt(dg, lastX, lastY, arrow, ml, _ft);
  return hit;
}

/** 毒矢を受けた敵はATK値を変えず、攻撃で与えるダメージが命中ごとに半減する。 */
export function applyPoisonArrowDamageReduction(monster, messages = null) {
  if (!monster || monster.hp <= 0 || isStatusImmune(monster, messages, monster.name)) return 0;
  if (blockLargeMonsterStatus(monster, "poison", messages)) return 0;
  startLargeMonsterStatusCooldown(monster, "poison");
  monster.poisonArrowDamageHalves = Math.min(10, (monster.poisonArrowDamageHalves || 0) + 1);
  if (monster.isBoss && !(monster.poisonArrowDamageTurns > 0)) monster.poisonArrowDamageTurns = monsterStatusTurns(10, monster);
  return monster.poisonArrowDamageHalves;
}

export function triggerThrownItemLandingTrap(dg, x, y, item, p, ml, { nameFn = null, luFn = null, bbFn = null, ft = new Set() } = {}) {
  const trap = dg.traps?.find(t => t.x === x && t.y === y);
  if (!trap || (dg.timeStopTurns || 0) > 0 || !canActivateTrap(dg, trap)) return false;

  trap.revealed = true;
  ft.add(trap.id);
  const result = fireTrapItem(trap, item, dg, x, y, ml, ft, p, nameFn, luFn, null, bbFn);
  if (result !== "already_activated" && result !== "time_stopped" && trap.effect !== "explode") {
    maybeBreakTrapAfterStep(trap, dg, ml, { activated: true, ft, p });
  }
  return result === "destroyed" || result === "pitfall_player";
}

let _fireTrapDepth = 0;
export function fireTrapItem(trap, item, dg, tx, ty, ml, ft, p = null, nameFn = null, luFn = null, identSet = null, bbFn = null) {
  if ((dg?.timeStopTurns || 0) > 0) return "time_stopped";
  if (_fireTrapDepth > 5) return "stop";
  _fireTrapDepth++;
  try {
  if (trap?.effect === "fake_stair") {
    const _was = trap.name || "偽の階段";
    materializeFakeStair(trap, getFixtureItemDeps(), { dungeonType: dg?.dungeonType ?? null, floor: p?.depth ?? ((dg?.depth ?? 0) + 1) });
    ml.push(`${_was}が罠に化けた！（${trap.name}）`);
    return fireTrapItem(trap, item, dg, tx, ty, ml, ft, p, nameFn, luFn, identSet, bbFn);
  }
  if (!claimTrapActivation(dg, trap)) return "already_activated";
  trackTrap(trap);
  const directHit = trapHitsOccupantDirectly(trap.effect);
  let playerBlocked;
  const canAffectPlayerOnTrap = () => {
    if (!p || p.x !== tx || p.y !== ty) return false;
    if (!directHit) return true;
    playerBlocked ??= consumeBarrier(p, ml);
    return !playerBlocked;
  };
  const monsterOnTrap = () => {
    const mon = monsterAt(dg, tx, ty);
    return mon && directHit && consumeBarrier(mon, ml) ? null : mon;
  };
  switch (trap.effect) {
    case "explode": {
      ml.push(item?._hitokuibako
        ? `${trap.name}が発動！`
        : `${trap.name}が発動！${resolveItemName(item, nameFn)}は爆発で消し飛んだ！`);
      withDeferredExplosionLoot(dg, () => {
        doExplosion(tx, ty, dg, p, ml, nameFn, trap.name, item, luFn, true, false, true, true, { chainExcludeTrap: trap });
        /* 地雷を直接起動したアイテムは爆発で消費する。
           重力などの内部トリガーと、罠を別の罠へ移す処理では対象外にする。
           ひとくいばこは消滅の代わりに出現する。 */
        if (item?._hitokuibako && item !== trap && !item._ephemeralTrapTrigger) {
          revealHitokuibakoOnItemChange(dg, item, p, ml, { x: tx, y: ty, nameFn });
        } else if (item && item !== trap && !item._ephemeralTrapTrigger && Array.isArray(dg.items)) {
          dg.items = dg.items.filter(it => it !== item);
        }
        maybeBreakTrapAfterStep(trap, dg, ml, { p });
      });
      return "destroyed";
    }
    case "pitfall": {
      const _pfm = monsterOnTrap();
      if (_pfm) {
        if (_pfm.isBoss) {
          /* ボス：落とし穴は無効、現在HPの4分の1ダメージ */
          if (!blockLargeMonsterDamage(_pfm, p, ml)) {
            const _bd = bossInstantDeathDamage(_pfm);
            _pfm.hp -= _bd;
            ml.push(`${_pfm.name}は落とし穴の衝撃で${_bd}ダメージを受けた！`);
            if (_pfm.hp <= 0) killMonsterByTrap(_pfm, dg, p, ml, luFn, trap?.name || "落とし穴");
          }
        } else {
          removeMonster(dg, _pfm);
          if (_pitfallBag) {
            _pitfallBag.push({ kind: 'monster', entity: _pfm });
            ml.push(`${_pfm.name}も穴に落ちて次の階へ落下した！`);
          } else {
            ml.push(`${_pfm.name}も穴に落ちて消えた！`);
          }
        }
      }
      /* 重力の力など内部トリガーは落下アイテムにしない（拾えるとバグ） */
      if (item && !item._ephemeralTrapTrigger) {
        if (_pitfallBag) {
          _pitfallBag.push({ kind: isBigboxEntity(item) ? 'bigbox' : 'item', entity: item });
          ml.push(`${trap.name}が発動！${resolveItemName(item, nameFn)}は穴に落ちて次の階へ落下した！`);
        } else if (item._hitokuibako) {
          ml.push(`${trap.name}が発動！`);
          revealHitokuibakoOnItemChange(dg, item, p, ml, { x: tx, y: ty, nameFn });
        } else {
          ml.push(`${trap.name}が発動！${resolveItemName(item, nameFn)}は穴に落ちて消えた！`);
        }
      } else if (item?._ephemeralTrapTrigger) {
        ml.push(`${trap.name}が発動！`);
      }
      if (canAffectPlayerOnTrap()) {
        if (isPlayerFloating(p, dg)) {
          ml.push(`浮遊しているので${trap.name}に落ちなかった！`);
          return "destroyed";
        }
        return "pitfall_player";
      }
      return "destroyed";
    }
    case "rust": {
      if ((item.type === "weapon" || item.type === "armor") && item._hitokuibako && !hasAbility(item, "no_degrade")) {
        ml.push(`${trap.name}が発動！`);
        revealHitokuibakoOnItemChange(dg, item, p, ml, { x: tx, y: ty, nameFn });
      } else if (item.type === "weapon" || item.type === "armor") {
        const _guard = consumeItemDegradeProtection(item);
        if (_guard) {
          const _guardMsg = _guard.kind === "permanent"
            ? "金でできているので錆びなかった！"
            : `油膜が錆を防いだ！(残り${_guard.remaining}回)${_guard.remaining === 0 ? " 油膜の能力が消えた！" : ""}`;
          ml.push(`${trap.name}が発動！${resolveItemName(item)}は${_guardMsg}`);
        } else {
          const _op2 = item.plus || 0;
          item.plus = _op2 - 1;
          ml.push(`${trap.name}が発動！${resolveItemName(item)}が錆びた！${formatEquipmentPlusChange(item, _op2, item.plus)}`);
        }
      } else {
        ml.push(`${trap.name}が発動！`);
      }
      const _rm = monsterOnTrap();
      if (_rm) {
        _rm.atk = Math.max(1, (_rm.atk || 1) - 1);
        if (_rm.def !== undefined) _rm.def = Math.max(0, _rm.def - 1);
        ml.push(`${_rm.name}が錆びて弱くなった！`);
      }
      if (canAffectPlayerOnTrap()) {
        const _peq = p.weapon || p.armor;
        if (_peq?._hitokuibako && !hasAbility(_peq, "no_degrade")) {
          revealHitokuibakoOnItemChange(dg, _peq, p, ml, { x: tx, y: ty, nameFn });
        } else if (_peq) {
          const _guard = consumeItemDegradeProtection(_peq);
          if (_guard) {
            const _guardMsg = _guard.kind === "permanent"
              ? "金でできているので錆びなかった！"
              : `油膜が錆を防いだ！(残り${_guard.remaining}回)${_guard.remaining === 0 ? " 油膜の能力が消えた！" : ""}`;
            ml.push(`${_peq.name}は${_guardMsg}`);
          } else {
            const _pop = _peq.plus || 0;
            _peq.plus = _pop - 1;
            ml.push(`${_peq.name}も錆びた！${formatEquipmentPlusChange(_peq, _pop, _peq.plus)}`);
          }
        }
      }
      return "restart";
    }
    case "arrow_trap": {
      ml.push(`${trap.name}が発動！`);
      fireTrapArrowFromFacing({ ...trap, x: tx, y: ty }, p, dg, ml, { poison: false, ft, bbFn });
      return "restart";
    }
    case "watergun_trap": {
      ml.push(`${trap.name}が発動！`);
      if (!item || item._ephemeralTrapTrigger) return "restart";
      if (item.bombArrow || item.specialProjectile === "crawling_bomb") {
        if (revealHitokuibakoOnItemChange(dg, item, p, ml, { x: tx, y: ty, nameFn })) return "destroyed";
        ml.push(`${resolveItemName(item, nameFn)}は水鉄砲で消火された！`);
        return "destroyed";
      }
      if (!isItemProtected(item)) {
        if (item._hitokuibako && wouldWaterGunChangeItem(item)) {
          revealHitokuibakoOnItemChange(dg, item, p, ml, { x: tx, y: ty, nameFn });
          return "destroyed";
        }
        if (crumbleFloorYabaiFood(item, "水", dg, p, ml, nameFn)) return "destroyed";
        if (item.iceCream) {
          ml.push(`${resolveItemName(item, nameFn)}は水を浴びて溶けた！`);
          return "destroyed";
        }
        applyWaterGunToItem(item, ml, nameFn);
      }
      return "restart";
    }
    case "spin": {
      const _spinTpBlock = hasCursedTeleportPentacle(dg) && !trap.permanent;
      if (_spinTpBlock) {
        ml.push(`${trap.name}が発動したが、呪われたテレポートの魔方陣に阻まれて動けなかった！`);
        return item?._ephemeralTrapTrigger ? "spin_blocked" : "restart";
      }
      if (item?._ephemeralTrapTrigger) {
        ml.push(`${trap.name}が発動！${resolveItemName(item)}はどこかへ吹き飛んだ！`);
        return "restart";
      }
      ml.push(`${trap.name}が発動！${resolveItemName(item)}はどこかへ吹き飛んだ！`);
      if (dg.rooms?.length) {
        const rm = dg.rooms[rng(0, dg.rooms.length - 1)];
        const nx = rng(rm.x, rm.x + rm.w - 1);
        const ny = rng(rm.y, rm.y + rm.h - 1);
        placeItemAt(dg, nx, ny, item, ml, ft);
        const _spm = monsterOnTrap();
        if (_spm && !_spm.forcedMoveImmune) {
          /* 行き先は床マスだけから選ぶ（部屋の矩形そのままだと壁・水の中や他個体と重なる） */
          const _spDst = randomTeleportDest(dg, _spm.x, _spm.y,
            (x, y) => !(p && x === p.x && y === p.y) && !dg.monsters.some(o => o !== _spm && monsterOccupiesCell(o, x, y)));
          if (_spDst) {
            _spm.x = _spDst.x;
            _spm.y = _spDst.y;
            ml.push(`${_spm.name}も吹き飛ばされた！`);
          }
        } else if (_spm) ml.push(`${_spm.name}は強制移動を受けない！`);
        if (canAffectPlayerOnTrap()) {
          const _spinFromX = p.x, _spinFromY = p.y;
          const _spinDstP = randomPlayerTeleportDest(dg, p.x, p.y);
          if (_spinDstP) {
            p.x = _spinDstP.x;
            p.y = _spinDstP.y;
            pushPlayerTeleportAnim(_spinFromX, _spinFromY, p.x, p.y);
          }
          ml.push(`吹き飛ばされた！`);
          if ((p.immobileTurns || 0) > 0) { p.immobileTurns = 0; ml.push("吹き飛ばされて移動封じが解けた！"); }
        }
      }
      return "destroyed";
    }
    case "sleep": {
      ml.push(`${trap.name}が発動！`);
      const _slm = monsterOnTrap();
      if (_slm) {
        if (!blockLargeMonsterStatus(_slm, "sleep", ml)) {
          startLargeMonsterStatusCooldown(_slm, "sleep");
          const _mst = statusTurns("sleep", { kind: "monster", target: _slm });
          _slm.sleepTurns = (_slm.sleepTurns || 0) + _mst;
          ml.push(`${_slm.name}が眠りに落ちた！(${_mst}ターン)`);
        }
      }
      if (canAffectPlayerOnTrap()) {
        if (blockPlayerStatus(p, ml, { proofAbility: "sleep_proof", proofMsg: "しかし眠れなかった！(耐眠)" })) {
          /* blocked */
        } else {
          const _pst = statusTurns("sleep", { kind: "player" });
          p.sleepTurns = (p.sleepTurns || 0) + _pst;
          ml.push(`眠りに落ちた...(${_pst}ターン)`);
        }
      }
      return "restart";
    }
    case "poison_arrow": {
      ml.push(`${trap.name}が発動！`);
      fireTrapArrowFromFacing({ ...trap, x: tx, y: ty }, p, dg, ml, { poison: true, ft, bbFn });
      return "restart";
    }
    case "strong_arrow": {
      ml.push(`${trap.name}が発動！`);
      fireTrapArrowFromFacing({ ...trap, x: tx, y: ty }, p, dg, ml, { strong: true, ft, bbFn });
      return "restart";
    }
    case "summon_trap": {
      ml.push(`${trap.name}が発動！`);
      const _sumDepth = (p ? p.depth : 1) || 1;
      const _sumCount = rng(2, 4);
      const _sumPool = resolveRuntimeSpawnPoolFloor(dg, _sumDepth);
      const _sumSpawned = spawnMonsters(dg, _sumCount, _sumDepth - 1, tx, ty, p, { aware: true, immediateAct: true, poolFloor: _sumPool });
      ml.push(`${_sumSpawned}体の敵が現れた！`);
      return "restart";
    }
    case "slow_trap": {
      ml.push(`${trap.name}が発動！`);
      const _slwm = monsterOnTrap();
      if (_slwm) {
        if (!blockLargeMonsterStatus(_slwm, "slow", ml)) {
          startLargeMonsterStatusCooldown(_slwm, "slow");
          if (_slwm.isBoss && _slwm._preSlowSpeed === undefined) _slwm._preSlowSpeed = _slwm.speed;
          _slwm.speed = Math.max(0.25, _slwm.speed * 0.5);
          const _slowT = _slwm.isBoss ? statusTurns("bossSlow", { kind: "monster", target: _slwm }) : 0;
          if (_slwm.isBoss) _slwm.bossSlowTurns = (_slwm.bossSlowTurns || 0) + _slowT;
          ml.push(`${_slwm.name}が鈍足になった！${_slwm.isBoss ? `(${_slowT}ターン)` : "(永続)"}`);
        }
      }
      if (canAffectPlayerOnTrap()) {
        if (!blockPlayerStatus(p, ml, { proofAbility: "slow_proof", proofMsg: "しかし防具が鈍足を防いだ！(耐鈍足)" })) {
          const _st = statusTurns("slow", { kind: "player" });
          p.slowTurns = (p.slowTurns || 0) + _st;
          ml.push(`体が重くなった...(鈍足${_st}ターン)`);
        }
      }
      return "restart";
    }
    case "level_down_trap": {
      ml.push(`${trap.name}が発動！`);
      const _ldm = monsterOnTrap();
      if (_ldm) monLevelDown(_ldm, dg, ml);
      if (canAffectPlayerOnTrap()) applyPlayerLevelDown(p, ml);
      if (!_ldm && !(p && p.x === tx && p.y === ty)) ml.push("しかし誰もいなかった。");
      return "restart";
    }
    case "seal_trap": {
      ml.push(`${trap.name}が発動！`);
      const _seam = monsterOnTrap();
      if (_seam) {
        const _sealT = statusTurns("seal", { kind: "monster", target: _seam });
        applyMonsterSeal(_seam, dg, p, ml, luFn, {
          sealedTurns: _sealT,
          message: `${_seam.name}の特技が封印された！${isPermanentTurns(_sealT) ? "(永続)" : `(${_sealT}ターン)`}`,
        });
      }
      if (canAffectPlayerOnTrap()) {
        if (!blockPlayerStatus(p, ml, { proofAbility: "seal_proof", proofMsg: "しかし防具が封印を防いだ！(耐封印)" })) {
          const _st = statusTurns("seal", { kind: "player" });
          p.sealedTurns = (p.sealedTurns || 0) + _st;
          ml.push(`魔法が封印された！(${_st}ターン)`);
        }
      }
      return "restart";
    }
    case "steal_trap": {
      ml.push(`${trap.name}が発動！`);
      const _stm = monsterOnTrap();
      if (_stm) {
        /* 敵の一般ドロップと同系統の抽選 */
        const _stPool = lootPoolForDungeon(
          ITEMS.filter((i) => i.type !== "gold"),
          dg?.dungeonType ?? null,
          Number.isFinite(p?.depth) ? p.depth : 1,
        );
        const _stTmpl = pickLootFromPool(_stPool, "drop") || pick(_stPool);
        const _stNewItem = maybeApplyInitialNegativeEquipmentPlus({ ..._stTmpl, id: uid() });
        const _stFtm = new Set([...(ft || [])]);
        if (trap.id != null) _stFtm.add(trap.id);
        const _stPosM = pickRandomFloorInRooms(dg) || { x: tx, y: ty };
        placeItemAt(dg, _stPosM.x, _stPosM.y, _stNewItem, ml, _stFtm, 0, p);
        ml.push(`フロアのどこかにアイテムが出現した！`);
      }
      if (canAffectPlayerOnTrap() && p.inventory && p.inventory.length > 0) {
        if (rollAntiSteal(p)) {
          ml.push(`${trap.name}が発動！しかし防具が盗みを防いだ！(護盗)`);
        } else {
          const _stCandidates = p.inventory.filter(canStealInventoryItem);
          if (_stCandidates.length > 0) {
            const _stItem = _stCandidates[rng(0, _stCandidates.length - 1)];
            const _stIdx = p.inventory.indexOf(_stItem);
            if (_stIdx !== -1) p.inventory.splice(_stIdx, 1);
            unequipPlayerItem(p, _stItem);
            const _stFt = new Set([...(ft || [])]);
            if (trap.id != null) _stFt.add(trap.id);
            const _stPos = pickRandomFloorInRooms(dg) || { x: tx, y: ty };
            const _stFinal = maybeKatanaToSoboro(_stItem, { dg, p, ml, x: tx, y: ty, nameFn });
            if (_stFinal) {
              placeItemAt(dg, _stPos.x, _stPos.y, _stFinal, ml, _stFt, 0, p);
              const _soboro = _stFinal !== _stItem && _stFinal?.name === "ソボロ助広";
              ml.push(`${resolveItemName(_stItem, nameFn)}がどこかへ飛んでいった！${_soboro ? "なぜかソボロ助広に変化した…！" : ""}`);
            }
          }
        }
      }
      /* 起動したアイテム自体もフロアのどこかへ飛ばす（内部トリガーは除く） */
      if (item && !item._ephemeralTrapTrigger) {
        const _stFt2 = new Set([...(ft || [])]);
        if (trap.id != null) _stFt2.add(trap.id);
        const _stPos2 = pickRandomFloorInRooms(dg) || { x: tx, y: ty };
        const _stFinal2 = maybeKatanaToSoboro(item, { dg, p, ml, x: tx, y: ty, nameFn });
        if (_stFinal2) {
          placeItemAt(dg, _stPos2.x, _stPos2.y, _stFinal2, ml, _stFt2, 0, p);
          const _soboro2 = _stFinal2 !== item && _stFinal2?.name === "ソボロ助広";
          ml.push(`${resolveItemName(item, nameFn)}がどこかへ飛んでいった！${_soboro2 ? "なぜかソボロ助広に変化した…！" : ""}`);
        }
        return "destroyed";
      }
      return "restart";
    }
    case "trip_trap": {
      ml.push(`${trap.name}が発動！`);
      const _trm = monsterOnTrap();
      if (_trm) {
        const _td = rng(3, 8);
        _trm.hp -= _td;
        if (_trm.hp <= 0) {
          ml.push(`${_trm.name}が転んだ！${_td}ダメージ！`);
          killMonsterByTrap(_trm, dg, p, ml, luFn, trap?.name || "転倒の罠");
        } else if (blockLargeMonsterStatus(_trm, "knockdown", ml)) {
          ml.push(`${_trm.name}は転倒耐性で踏みとどまった！${_td}ダメージ！`);
        } else {
          startLargeMonsterStatusCooldown(_trm, "knockdown");
          _trm.knockdownTurns = Math.max(_trm.knockdownTurns || 0, 2);
          ml.push(`${_trm.name}が転んだ！${_td}ダメージ！(2ターン行動不能)`);
        }
      }
      if (canAffectPlayerOnTrap()) {
        applyPlayerTrip(p, dg, ml, {
          nameFn,
          trapId: trap.id,
          cause: `${trap.name}による転倒により`,
          checkFloat: false,
          luFn,
        });
      }
      return "restart";
    }
    case "hunger_trap": {
      ml.push(`${trap.name}が発動！`);
      const _hngm = monsterOnTrap();
      if (_hngm) { _hngm.atk = Math.max(1, Math.floor((_hngm.atk || 1) / 2)); ml.push(`${_hngm.name}の攻撃力が半減した！`); }
      if (canAffectPlayerOnTrap()) { p.hunger = Math.max(0, p.hunger - Math.floor((p.maxHunger || 100) * 0.1)); ml.push(`急に空腹を感じた！満腹度が10%下がった。`); }
      return "restart";
    }
    case "shadow_stitch": {
      ml.push(`${trap.name}が発動！`);
      const _ssm = monsterOnTrap();
      if (_ssm) {
        if (!blockLargeMonsterStatus(_ssm, "immobile", ml)) {
          startLargeMonsterStatusCooldown(_ssm, "immobile");
          const _it = statusTurns("immobile", { kind: "monster", target: _ssm });
          _ssm.immobileTurns = (_ssm.immobileTurns || 0) + _it;
          ml.push(`${_ssm.name}が影に縫い付けられ動けなくなった！(${_it}ターン移動封じ)`);
        }
      }
      if (canAffectPlayerOnTrap()) {
        if (!blockPlayerStatus(p, ml)) {
          const _it = statusTurns("immobile", { kind: "player" });
          p.immobileTurns = (p.immobileTurns || 0) + _it;
          ml.push(`影に縫い付けられた！(${_it}ターン移動不能)`);
        }
      }
      return "restart";
    }
    case "rockfall": {
      ml.push(`${trap.name}が発動！岩が降ってきた！`);
      applyRockfallEffect(dg, tx, ty, trap, ml, ft, p, bbFn);
      return "restart";
    }
    case "time_bomb": {
      /* アイテムが時限爆弾を作動させる：トラップ除去してpendingBombsへ */
      dg.traps = dg.traps.filter(t => t !== trap);
      dg.pendingBombs = dg.pendingBombs || [];
      dg.pendingBombs.push({ x: trap.x, y: trap.y, turnsLeft: 4, nameFn });
      ml.push(`${trap.name}が発動！4ターン後に大爆発が起きる！`);
      return "restart";
    }
    case "blowback_trap": {
      ml.push(`${trap.name}が発動！`);
      const _bbm = monsterOnTrap();
      if (_bbm) {
        if (!(_bbm.magicImmune && !_bbm.sealed) && hasGravityPentacle(dg, _bbm.x, _bbm.y)) {
          ml.push(`重力の魔方陣の力で${_bbm.name}は吹き飛ばされなかった！`);
        } else {
        const _bbd = _bbm.dir || { x: 1, y: 0 };
        const _bbdx = -(_bbd.x || 0), _bbdy = -(_bbd.y || 0);
        if (_bbdx !== 0 || _bbdy !== 0) {
          let _bbHitWall = false, _bbHitOther = null, _bbHitStatue = null;
          for (let i = 0; i < 10; i++) {
            const _bnx = _bbm.x + _bbdx, _bny = _bbm.y + _bbdy;
            if (_bnx < 0 || _bnx >= MW || _bny < 0 || _bny >= MH || dg.map[_bny][_bnx] === T.WALL || dg.map[_bny][_bnx] === T.BWALL) { _bbHitWall = true; break; }
            const _bst = monsterBodyCells(_bbm, _bnx, _bny).map(c => statueAt(dg, c.x, c.y)).find(Boolean);
            if (_bst) { _bbHitStatue = _bst; break; }
            const _bom = dg.monsters.find(o => o !== _bbm && !o.disguisedAsItem && monsterBodiesOverlap(_bbm, o, _bnx, _bny));
            if (_bom) { _bbHitOther = _bom; break; }
            _bbm.x = _bnx; _bbm.y = _bny;
          }
          ml.push(`${_bbm.name}が吹き飛ばされた！`);
          if (_bbHitWall && !consumeBarrier(_bbm, ml)) {
            wakeIfDormant(_bbm, ml);
            const _wDmg = clampDmgFixed(_bbm, 10, true);
            _bbm.hp -= _wDmg;
            ml.push(`${_bbm.name}が壁に激突！${_wDmg}ダメージ！`);
            resolveParalysisHit(_bbm, ml);
            triggerMushroomCounterSpore(_bbm, dg, p, ml);
          }
          if (_bbHitStatue) {
            if (!consumeBarrier(_bbm, ml)) {
              wakeIfDormant(_bbm, ml);
              const _sDmg = clampDmgFixed(_bbm, 10, true);
              _bbm.hp -= _sDmg;
              ml.push(`${_bbm.name}が${_bbHitStatue.name}に激突！${_sDmg}ダメージ！`);
              resolveParalysisHit(_bbm, ml);
              triggerMushroomCounterSpore(_bbm, dg, p, ml);
            }
            hitStatueWithAction(dg, _bbHitStatue.x, _bbHitStatue.y, p, ml, null, p?.depth, {
              breaks: true,
              itemDeps: getFixtureItemDeps(),
            });
          }
          if (_bbHitOther) {
            wakeIfDormant(_bbm, ml);
            wakeIfDormant(_bbHitOther, ml);
            const _bbmBlocked = consumeBarrier(_bbm, ml);
            const _otherBlocked = consumeBarrier(_bbHitOther, ml);
            const _d1 = clampDmgFixed(_bbm, 10, true);
            const _d2 = clampDmgFixed(_bbHitOther, 10, true);
            if (!_bbmBlocked) _bbm.hp -= _d1;
            if (!_otherBlocked) _bbHitOther.hp -= _d2;
            const _collisionDamage = [
              !_bbmBlocked ? `${_bbm.name}に${_d1}ダメージ！` : `${_bbm.name}へのダメージはバリアが防いだ！`,
              !_otherBlocked ? `${_bbHitOther.name}に${_d2}ダメージ！` : `${_bbHitOther.name}へのダメージはバリアが防いだ！`,
            ].join("");
            ml.push(`${_bbm.name}が${_bbHitOther.name}に激突！${_collisionDamage}`);
            if (!_bbmBlocked) {
              resolveParalysisHit(_bbm, ml);
              triggerMushroomCounterSpore(_bbm, dg, p, ml);
            }
            if (!_otherBlocked) {
              resolveParalysisHit(_bbHitOther, ml);
              triggerMushroomCounterSpore(_bbHitOther, dg, p, ml);
            }
          }
          if (_bbm.hp <= 0) killMonsterByTrap(_bbm, dg, p, ml, null, `${trap?.name || "吹き飛ばしの罠"}の衝突`);
          if (_bbHitOther?.hp <= 0) killMonsterByTrap(_bbHitOther, dg, p, ml, null, `${trap?.name || "吹き飛ばしの罠"}の衝突`);
        }
        }
      }
      if (canAffectPlayerOnTrap()) {
        if (hasGravityPentacle(dg, p.x, p.y)) {
          ml.push("重力の魔方陣の力で吹き飛ばされなかった！");
          return "restart";
        }
        if (hasRingEffect(p, "core_ring")) {
          ml.push("体幹の指輪の力で吹き飛ばされなかった！");
          return "restart";
        }
        const _pfd = p.facing || { dx: 0, dy: 1 };
        const _pbdx = -(_pfd.dx || 0), _pbdy = -(_pfd.dy || 0);
        const _blowFromX = p.x, _blowFromY = p.y;
        let _pHitWall = false, _pHitMon = null, _pHitStatue = null;
        for (let i = 0; i < 10; i++) {
          const _pnx = p.x + _pbdx, _pny = p.y + _pbdy;
          if (_pnx < 0 || _pnx >= MW || _pny < 0 || _pny >= MH || dg.map[_pny][_pnx] === T.WALL || dg.map[_pny][_pnx] === T.BWALL) { _pHitWall = true; break; }
          const _pst = statueAt(dg, _pnx, _pny);
          if (_pst) { _pHitStatue = _pst; break; }
          const _pm = monsterAt(dg, _pnx, _pny);
          if (_pm) { _pHitMon = _pm; break; }
          p.x = _pnx; p.y = _pny;
        }
        ml.push(`向いていた方向と逆に吹き飛ばされた！`);
        if (_pHitWall) {
          if (!consumeBarrier(p, ml)) {
            p.deathCause = `${trap.name}による壁への衝突により`;
            p.hp -= 10;
            ml.push("壁に激突！10ダメージ！");
            interruptPlayerSleep(p, ml);
            resolveParalysisHit(p, ml);
          }
        } else if (_pHitStatue) {
          if (!consumeBarrier(p, ml)) {
            p.deathCause = `${trap.name}による${_pHitStatue.name}への衝突により`;
            p.hp -= 10;
            ml.push(`${_pHitStatue.name}に激突！10ダメージ！`);
            interruptPlayerSleep(p, ml);
            resolveParalysisHit(p, ml);
          }
          hitStatueWithAction(dg, _pHitStatue.x, _pHitStatue.y, p, ml, null, p?.depth, {
            breaks: true,
            itemDeps: getFixtureItemDeps(),
          });
        } else if (_pHitMon) {
          wakeIfDormant(_pHitMon, ml);
          const _playerBlocked = consumeBarrier(p, ml);
          const _monsterBlocked = consumeBarrier(_pHitMon, ml);
          const _mDmg = clampDmgFixed(_pHitMon, 10, true);
          if (!_playerBlocked) {
            p.deathCause = `${trap.name}による衝突により`;
            p.hp -= 10;
          }
          if (!_monsterBlocked) _pHitMon.hp -= _mDmg;
          const _collisionDamage = [
            !_playerBlocked ? "自分に10ダメージ！" : "自分へのダメージはバリアが防いだ！",
            !_monsterBlocked ? `${_pHitMon.name}に${_mDmg}ダメージ！` : `${_pHitMon.name}へのダメージはバリアが防いだ！`,
          ].join("");
          ml.push(`${_pHitMon.name}に激突！${_collisionDamage}`);
          if (!_playerBlocked) {
            interruptPlayerSleep(p, ml);
            resolveParalysisHit(p, ml);
          }
          if (!_monsterBlocked) {
            resolveParalysisHit(_pHitMon, ml);
            triggerMushroomCounterSpore(_pHitMon, dg, p, ml);
            if (_pHitMon.type === "shopkeeper" && _pHitMon.hp > 0) {
              markShopkeeperHostileToPlayer(_pHitMon, dg, p, ml);
            }
          }
          if (_pHitMon.hp <= 0) {
            killMonsterByTrap(_pHitMon, dg, p, ml, null, `${trap?.name || "吹き飛ばしの罠"}の衝突`);
          }
        }
        else if ((p.immobileTurns || 0) > 0) { p.immobileTurns = 0; ml.push("吹き飛ばされて移動封じが解けた！"); }
        pushPlayerKnockbackAnim(_blowFromX, _blowFromY, p.x, p.y, _pbdx, _pbdy);
      }
      return "restart";
    }
    case "confuse_trap": {
      ml.push(`${trap.name}が発動！`);
      const _cfm = monsterOnTrap();
      if (_cfm) {
        if (!blockLargeMonsterStatus(_cfm, "confuse", ml)) {
          startLargeMonsterStatusCooldown(_cfm, "confuse");
          const _ct = statusTurns("confuse", { kind: "monster", target: _cfm });
          _cfm.confusedTurns = (_cfm.confusedTurns || 0) + _ct;
          ml.push(`${_cfm.name}は混乱した！(${_ct}ターン)`);
        }
      }
      if (canAffectPlayerOnTrap()) {
        if (!blockPlayerStatus(p, ml, { proofAbility: "confuse_proof", proofMsg: "しかし防具が混乱を防いだ！(耐混乱)" })) {
          const _ct = statusTurns("confuse", { kind: "player" });
          if (applyPlayerConfusion(p, _ct, ml)) ml.push(`頭がくらくらする！(混乱${_ct}ターン)`);
        }
      }
      return "restart";
    }
    case "bewitch_trap": {
      ml.push(`${trap.name}が発動！`);
      const _bwtm = monsterOnTrap();
      if (_bwtm) {
        const _bt = statusTurns("bewitch", { kind: "monster", target: _bwtm });
        if (applyMonsterBewitch(_bwtm, _bt, ml) > 0) ml.push(`${_bwtm.name}が幻惑された！(${_bt}ターン)`);
      }
      if (canAffectPlayerOnTrap()) {
        if (!blockPlayerStatus(p, ml, { proofAbility: "bewitch_proof", proofMsg: "しかし防具が幻惑を防いだ！(耐惑わし)" })) {
          const _bt = statusTurns("bewitch", { kind: "player" });
          p.bewitchedTurns = (p.bewitchedTurns || 0) + _bt;
          ml.push(`幻惑された！周囲の見た目がおかしくなった！(${_bt}ターン)`);
        }
      }
      return "restart";
    }
    case "darkness_trap": {
      ml.push(`${trap.name}が発動！`);
      const _dktm = monsterOnTrap();
      if (_dktm) {
        if (_dktm.type === "guard") {
          ml.push(`${_dktm.name}には暗闇が効かなかった！`);
        } else {
          const _dt = statusTurns("darkness", { kind: "monster", target: _dktm });
          if (applyMonsterDarkness(_dktm, _dt, ml) > 0) ml.push(`${_dktm.name}が暗闇に包まれた！(${_dt}ターン)`);
        }
      }
      if (canAffectPlayerOnTrap()) {
        if (!blockPlayerStatus(p, ml, { proofAbility: "darkness_proof", proofMsg: "しかし防具が暗闇を防いだ！(耐暗闇)" })) {
          const _dt = statusTurns("darkness", { kind: "player" });
          p.darknessTurns = (p.darknessTurns || 0) + _dt;
          ml.push(`暗闇に包まれた！視界が1マスになる！(${_dt}ターン)`);
        }
      }
      return "restart";
    }
    case "mp_absorb_trap": {
      ml.push(`${trap.name}が発動！`);
      const _mam = monsterOnTrap();
      if (_mam) {
        const _sealT = statusTurns("seal", { kind: "monster", target: _mam });
        applyMonsterSeal(_mam, dg, p, ml, luFn, {
          sealedTurns: _sealT,
          message: `${_mam.name}の特技が封印された！${isPermanentTurns(_sealT) ? "(永続)" : `(${_sealT}ターン)`}`,
        });
      }
      if (canAffectPlayerOnTrap()) {
        const _mpBefore = p.mp || 0;
        p.mp = Math.max(0, _mpBefore - 5);
        const _mpLost = _mpBefore - (p.mp || 0);
        ml.push(`MPが${_mpLost}吸い取られた！`);
      }
      return "restart";
    }
    case "float_trap": {
      ml.push(`${trap.name}が発動！`);
      const _flm = monsterOnTrap();
      if (_flm) {
        if (!blockLargeMonsterStatus(_flm, "float", ml)) {
          startLargeMonsterStatusCooldown(_flm, "float");
          const _ft = statusTurns("float", { kind: "monster", target: _flm });
          _flm.floatTurns = Math.max(_flm.floatTurns || 0, _ft);
          ml.push(`${_flm.name}がふわっと浮いた！(浮遊${_ft}ターン)`);
        }
      }
      if (canAffectPlayerOnTrap()) {
        const _ft = statusTurns("float", { kind: "player" });
        p.floatTurns = Math.max(p.floatTurns || 0, _ft);
        ml.push(`体がふわっと浮いた！(浮遊${_ft}ターン)`);
      }
      return "restart";
    }
    case "oil_trap": {
      ml.push(`${trap.name}が発動！`);
      const _olm = monsterOnTrap();
      if (_olm) {
        if (!blockLargeMonsterStatus(_olm, "oily", ml)) {
          startLargeMonsterStatusCooldown(_olm, "oily");
          const _ot = statusTurns("oily", { kind: "monster", target: _olm });
          _olm.oilyTurns = (_olm.oilyTurns || 0) + _ot;
          ml.push(`${_olm.name}は油まみれになった！(${_ot}ターン)`);
        }
      }
      if (canAffectPlayerOnTrap()) {
        if (!isStatusImmune(p, ml)) {
          const _ot = statusTurns("oily", { kind: "player" });
          p.oilyTurns = (p.oilyTurns || 0) + _ot;
          ml.push(`油まみれになった！炎ダメージが2倍になる！(${_ot}ターン)`);
        }
      }
      return "restart";
    }
    case "unident_trap": {
      ml.push(`${trap.name}が発動！`);
      const _uim = monsterOnTrap();
      if (_uim) {
        if (!blockLargeMonsterStatus(_uim, "confuse", ml)) {
          startLargeMonsterStatusCooldown(_uim, "confuse");
          const _ct = statusTurns("confuse", { kind: "monster", target: _uim });
          _uim.confusedTurns = (_uim.confusedTurns || 0) + _ct;
          ml.push(`${_uim.name}は混乱した！(${_ct}ターン)`);
        }
      }
      /* 落ちてきた／作動させたアイテム自体を未識別に */
      const _idSet = identSet || getTrapIdentSet();
      const _beforeHitokuName = item?._hitokuibako?.identified
        ? (item._hitokuibako.name || "ひとくいばこ")
        : null;
      if (item && item.type !== "misc" && unidentSingleItem(item, _idSet)) {
        const _unNm = _beforeHitokuName || resolveItemName(item, nameFn);
        ml.push(`${_unNm}が未識別になった！`);
      } else if (!item || item.type === "misc") {
        /* 重力などでアイテム以外が作動 → 何もしない（敵混乱は上） */
      }
      return "restart";
    }
    case "alarm_trap": {
      ml.push(`${trap.name}が発動！フロアに警報が響いた！`);
      let _aw2 = 0;
      for (const m of dg.monsters || []) {
        if (m.type === "shopkeeper" && m.state === "friendly") continue;
        if (!m.aware) _aw2++;
        m.aware = true;
        if (p) { m.lastPx = p.x; m.lastPy = p.y; }
      }
      if (_aw2 > 0) ml.push("敵が騒ぎに気づいた！");
      return "restart";
    }
    case "multiply_trap": {
      ml.push(`${trap.name}が発動！`);
      multiplyRoomMonsters(dg, tx, ty, ml, p);
      return "restart";
    }
    case "rot_trap": {
      ml.push(`${trap.name}が発動！`);
      /* 踏んだアイテム自体が食料なら腐らせる（既に腐っていればヤバイに）。
         ひとくいばこは変化の代わりに出現する（加護・アイスクリームは変化なし）。 */
      const _rotHitoku = !!(item?._hitokuibako && item.type === "food" && !item.iceCream && !isItemProtected(item)
        && revealHitokuibakoOnItemChange(dg, item, p, ml, { x: tx, y: ty, nameFn }));
      const crumbled = _rotHitoku ? true : crumbleFloorYabaiFood(item, "腐敗", dg, p, ml, nameFn);
      if (!_rotHitoku && item?.type === "food" && isItemProtected(item)) {
        ml.push(`${item.name}は加護の力で腐敗から守られた！`);
      } else if (!_rotHitoku && !crumbled && item?.type === "food" && !item.iceCream) {
        const _itOrigName = item.name;
        const _itResult = rotFood(item);
        if (_itResult === "yabai") ml.push(`${_itOrigName}がヤバイことになった！`);
        else if (_itResult === "restored") ml.push(`${_itOrigName}の焦げが取れて元に戻った！`);
        else ml.push(`${_itOrigName}が腐ってしまった！`);
      }
      const _rtm = monsterOnTrap();
      if (_rtm) {
        if (_rtm.isBoss) {
          if (!blockLargeMonsterDamage(_rtm, p, ml)) {
            const _bd = bossInstantDeathDamage(_rtm);
            _rtm.hp -= _bd;
            ml.push(`${_rtm.name}は腐敗に蝕まれた！${_bd}ダメージ！`);
            if (_rtm.hp <= 0) killMonsterByTrap(_rtm, dg, p, ml, luFn, trap?.name || "腐敗の罠");
          }
        } else {
          trackMonster(_rtm);
          dg.monsters = dg.monsters.filter(m => m !== _rtm);
          const _rotFoodItem = { ...genFood(), id: uid() };
          rotFood(_rotFoodItem);
          /* 罠と重ならないよう空きマスに配置（DROで中心を除いた広域探索） */
          let _rfx = tx, _rfy = ty;
          for (const [_rdx, _rdy] of DRO) {
            if (_rdx === 0 && _rdy === 0) continue;
            const _cx = tx + _rdx, _cy = ty + _rdy;
            if (_cx < 0 || _cx >= MW || _cy < 0 || _cy >= MH) continue;
            if (dg.map[_cy][_cx] === T.WALL || dg.map[_cy][_cx] === T.BWALL) continue;
            if (dg.items.some(i => i.x === _cx && i.y === _cy)) continue;
            if (dg.traps.some(t => t.x === _cx && t.y === _cy)) continue;
            _rfx = _cx; _rfy = _cy; break;
          }
          _rotFoodItem.x = _rfx; _rotFoodItem.y = _rfy;
          maybeDisguiseGeneratedItem(_rotFoodItem, dg, p);
          markItemIdentifiedForDungeon(_rotFoodItem, dg);
          dg.items.push(_rotFoodItem);
          ml.push(`${_rtm.name}が腐敗に飲み込まれ${_rotFoodItem.name}に変わった！`);
        }
      }
      if (canAffectPlayerOnTrap() && p.inventory) applyRotTrapToInventory(p, ml, "", dg);
      return crumbled ? "destroyed" : "restart";
    }
    case "trap_trap": {
      ml.push(`${trap.name}が発動！`);
      scatterNewTrapsOnFloor(dg, p, ml, trap);
      maybeBreakTrapAfterStep(trap, dg, ml, { p });
      return "restart";
    }
    case "item_monster_trap": {
      ml.push(`${trap.name}が発動！`);
      convertRoomFloorItemsToMonsters(dg, tx, ty, p, ml);
      maybeBreakTrapAfterStep(trap, dg, ml, { p });
      return "restart";
    }
    case "haste_trap": {
      ml.push(`${trap.name}が発動！`);
      const _hm = monsterOnTrap();
      const stepper = _hm ? "monster" : (p && p.x === tx && p.y === ty ? "player" : "other");
      applyHasteTrap(dg, tx, ty, p, ml, stepper);
      return "restart";
    }
    case "unequip_trap": {
      ml.push(`${trap.name}が発動！`);
      const _um = monsterOnTrap();
      if (_um) applyUnequipTrapToMonster(_um, ml);
      if (canAffectPlayerOnTrap()) applyUnequipTrapToPlayer(p, ml, nameFn);
      if (!_um && !monsterAt(dg, tx, ty) && !(p && p.x === tx && p.y === ty)) ml.push("しかし誰もいなかった。");
      return "restart";
    }
    case "bone": {
      /* 吹き飛ばした骨が何かにぶつかった時のダメージ */
      if (item?._hitokuibako) {
        revealHitokuibakoOnItemChange(dg, item, p, ml, { x: tx, y: ty, nameFn });
      } else if (item) ml.push(`${resolveItemName(item, nameFn)}は骨にぶつかって消えた。`);
      const _boneM = monsterOnTrap();
      if (_boneM && !consumeBarrier(_boneM, ml)) {
        const _boneDmg = rng(5, 12);
        _boneM.hp -= _boneDmg;
        ml.push(`骨が${_boneM.name}に激突！${_boneDmg}ダメージ！`);
        if (_boneM.hp <= 0) killMonsterByTrap(_boneM, dg, p, ml, luFn, "飛んできた骨");
      } else if (!_boneM && canAffectPlayerOnTrap() && !consumeBarrier(p, ml)) {
        const _boneDmg = rng(5, 12);
        p.deathCause = "飛んできた骨に激突して";
        p.hp -= _boneDmg;
        ml.push(`骨が自分に激突！${_boneDmg}ダメージ！`);
      }
      ml.push("骨が壊れた。");
      dg.traps = dg.traps.filter(t => t !== trap);
      if (trap.pyrobolosGroupId) checkPyrobolosBossReward(dg, ml, p, trap);
      return "destroyed";
    }
    default:
      ml.push(`${trap.name}が発動！`);
      return "restart";
  }
  } finally { _fireTrapDepth--; }
}

export function makeArrow(c = 1) {
  return { ...ARROW_T, id:uid(), count:Math.min(99, c) };
}

export function makePoisonArrow(c = 1) {
  return { ...POISON_ARROW_T, id:uid(), count:Math.min(99, c) };
}

export function makePiercingArrow(c = 1) {
  return { ...PIERCING_ARROW_T, id:uid(), count:Math.min(99, c) };
}

export function makeStrongArrow(c = 1) {
  return { ...STRONG_ARROW_T, id:uid(), count:Math.min(99, c) };
}

export function makeNormalStone(c = 1) {
  return { ...STONE_T, id:uid(), count:Math.min(99, c) };
}

export function makeRightStone(c = 1) {
  return { ...RIGHT_STONE_T, id:uid(), count:Math.min(99, c) };
}

export function makeStone(c = 1) {
  return Math.random() < RIGHT_STONE_CHANCE ? makeRightStone(c) : makeNormalStone(c);
}

export function makeIceChunk(c = 1) {
  return { ...ICE_CHUNK_T, id:uid(), count:Math.min(99, c) };
}

export function makeGoldNugget(isFake = false) {
  return { ...(isFake ? FAKE_GOLD_NUGGET_T : GOLD_NUGGET_T), id: uid() };
}

export function makeBombArrow(c = 1) {
  return { ...BOMB_ARROW_T, id:uid(), count:Math.min(99, c) };
}

export function makeTorpedo(c = 1) {
  return { ...TORPEDO_T, id:uid(), count:Math.min(99, c) };
}

export function makeCrawlingBomb(c = 1) {
  return { ...CRAWLING_BOMB_T, id:uid(), count:Math.min(99, c) };
}

export function makeHomingShot(c = 1) {
  return { ...HOMING_SHOT_T, id:uid(), count:Math.min(99, c) };
}

/** 敵が発射する誘導弾を床上の特殊弾として登録する。 */
export function launchMonsterHomingProjectile(monster, dg, player, ml, options = {}) {
  if (!monster || !dg || !player) return false;
  const projectileName = options.name || "誘導弾";
  const bodyCells = monsterBodyCells(monster);
  const originCell = bodyCells.length > 0
    ? bodyCells.reduce((best, cell) => {
      const cCheb = Math.max(Math.abs(player.x - cell.x), Math.abs(player.y - cell.y));
      const bCheb = Math.max(Math.abs(player.x - best.x), Math.abs(player.y - best.y));
      if (cCheb !== bCheb) return cCheb < bCheb ? cell : best;
      const cMan = Math.abs(player.x - cell.x) + Math.abs(player.y - cell.y);
      const bMan = Math.abs(player.x - best.x) + Math.abs(player.y - best.y);
      return cMan < bMan ? cell : best;
    })
    : { x: monster.x, y: monster.y };
  const dx = Math.sign(player.x - originCell.x);
  const dy = Math.sign(player.y - originCell.y);
  dg.specialProjectiles ||= [];
  if (dg.specialProjectiles.some((sp) => sp?.kind === "homing" && sp.x === originCell.x && sp.y === originCell.y)) {
    return false;
  }
  dg.specialProjectiles.push({
    id: uid(),
    kind: "homing",
    owner: "monster",
    name: projectileName,
    sourceId: monster.id ?? null,
    sourceName: monster.name || "敵",
    atk: Math.max(1, monster.atk || 1),
    x: originCell.x,
    y: originCell.y,
    dx: dx || 1,
    dy,
    turnsLeft: 20,
    hasMoved: false,
  });
  ml?.push(options.message || `${monster.name}が${projectileName}を射った！`);
  return true;
}

export function makeMagicStone(c = 1) {
  return { ...MAGIC_STONE_T, id:uid(), count:Math.min(99, c) };
}

/**
 * 矢スタックの type/属性に合った1本（店フラグなし）を生成。
 */
export function makeBasicArrowUnit(stack) {
  if (!stack || stack.type !== "arrow") return makeArrow(1);
  const copyDiscoveryMark = (unit) => {
    if (stack._encyclopediaTracked) unit._encyclopediaTracked = true;
    if (stack._hitokuRolled) unit._hitokuRolled = true;
    if (stack._hitokuVerified) unit._hitokuVerified = true;
    if (stack.fullIdent) unit.fullIdent = true;
    if (stack.bcKnown) unit.bcKnown = true;
    return unit;
  };
  if (stack.specialProjectile === "torpedo") return copyDiscoveryMark(makeTorpedo(1));
  if (stack.specialProjectile === "crawling_bomb") return copyDiscoveryMark(makeCrawlingBomb(1));
  if (stack.specialProjectile === "homing") return copyDiscoveryMark(makeHomingShot(1));
  if (stack.magicStone) return copyDiscoveryMark(makeMagicStone(1));
  if (stack.iceChunk) return copyDiscoveryMark(makeIceChunk(1));
  if (stack.rightStone) return copyDiscoveryMark(makeRightStone(1));
  if (stack.stone) return copyDiscoveryMark(makeNormalStone(1));
  if (stack.bombArrow) return copyDiscoveryMark(makeBombArrow(1));
  if (stack.pierce) return copyDiscoveryMark(makePiercingArrow(1));
  if (stack.poison) return copyDiscoveryMark(makePoisonArrow(1));
  if (stack.strong) return copyDiscoveryMark(makeStrongArrow(1));
  const u = makeArrow(1);
  if (stack.name) u.name = stack.name;
  if (stack.atk != null) u.atk = stack.atk;
  if (stack.tile != null) u.tile = stack.tile;
  if (stack.desc) u.desc = stack.desc;
  if (stack.sellPrice != null) u.sellPrice = stack.sellPrice;
  if (stack.blessed) u.blessed = true;
  if (stack.cursed) u.cursed = true;
  return copyDiscoveryMark(u);
}

/**
 * count を既に1減らした矢スタックから、1本分の店商品フラグ・請求を分離する。
 * 着弾アイテムに付けるプロパティを返す（非店なら null）。
 * 消滅して落ちない場合も呼び、スタック側の請求を1本分減らす（未払いは本体に残る）。
 */
export function peelShopArrowUnit(stack) {
  if (!stack || (stack.shopPrice == null && stack._shopId == null)) return null;
  const shopId = stack._shopId;
  const left = Math.max(0, stack.count | 0);
  const n = left + 1;
  const listTotal = stack.shopPrice || 0;
  const hasCharge = stack._shopCharge != null;
  const chargeTotal = hasCharge ? stack._shopCharge : null;
  let unitList;
  let unitCharge = null;
  if (left <= 0) {
    unitList = listTotal;
    unitCharge = chargeTotal;
    delete stack.shopPrice;
    delete stack._shopId;
    delete stack._shopCharge;
    delete stack._origCount;
  } else {
    unitList = n > 0 ? Math.round(listTotal / n) : listTotal;
    if (listTotal > 0 && unitList < 1) unitList = 1;
    if (unitList > listTotal) unitList = listTotal;
    stack.shopPrice = listTotal - unitList;
    if (hasCharge) {
      unitCharge = Math.round(chargeTotal / n);
      stack._shopCharge = Math.max(0, chargeTotal - unitCharge);
    }
    /* 残束は分離後の請求額をそのまま返せるよう orig を現在本数に合わせる */
    stack._origCount = left;
  }
  const props = {};
  if (unitList > 0 || listTotal > 0) props.shopPrice = unitList > 0 ? unitList : 1;
  if (shopId != null) props._shopId = shopId;
  if (unitCharge != null) {
    props._shopCharge = unitCharge;
    props._origCount = 1;
  }
  return props;
}

/**
 * 射撃・投擲でスタックから1本分を切り出す。
 * ※ 呼び出し前に stack.count-- 済みであること。
 * 店商品なら shopPrice / _shopId / _shopCharge を1本に引き継ぐ。
 */
export function makeArrowUnitFromStack(stack) {
  const unit = makeBasicArrowUnit(stack);
  const shop = peelShopArrowUnit(stack);
  if (shop) Object.assign(unit, shop);
  return unit;
}

/* 通常投擲の補正攻撃力。武器・防具は＋値込みの実効値を使い、その他は種別ごとに固定値。 */
export function thrownItemAttack(item) {
  if (item?.type === "weapon") return (item.atk || 3) + (item.plus || 0);
  if (item?.type === "armor") return (item.def || 3) + (item.plus || 0);
  if (item?.type === "gold") return Math.max(1, Math.floor((item.value || 0) / 10));
  if (item?.type === "ring" || item?.type === "scroll") return 1;
  if (item?.type === "pot") return 5;
  if (item?.type === "bottle") return 3;
  return 3;
}

/** ひとくいばこが化けた投擲物の物理攻撃力（偽装先の特殊効果は一切出さない） */
export function hitokuibakoThrownAttack(item, { bundleCount = null } = {}) {
  if (item?.type === "arrow") {
    const base = item.atk || (item.magicStone ? 5 : item.bombArrow ? 6 : 3);
    const cnt = bundleCount ?? (Number(item.count) || 1);
    return base + (cnt > 1 ? cnt : 0);
  }
  return thrownItemAttack(item);
}

/** ひとくいばこが敵にぶつかった時の純物理投擲ダメージ（偽装先の特殊効果は出さない） */
export function applyHitokuibakoPhysicalHitToMonster(item, mon, dg, p, ml, luFn, opts = {}) {
  if (!item || !mon || !dg) return { blocked: false, killed: false, dmg: 0 };
  const {
    nameFn = null,
    killerMon = null,
    bundleCount = null,
    hitMessage = (target, dmg) => `${resolveItemName(item, nameFn)}が${target.name}に命中！${dmg}ダメージ！`,
  } = opts;
  const scaleSourceMon = opts.scaleSourceMon !== undefined ? opts.scaleSourceMon : killerMon;
  const atk = hitokuibakoThrownAttack(item, { bundleCount });
  return withParalysisHit(mon, ml, () => {
    installMonsterHpHook(mon);
    wakeIfDormant(mon, ml);
    if (consumeBarrier(mon, ml)) {
      if (mon.type === "shopkeeper") {
        if (killerMon) beginNpcRetaliation(mon, killerMon, ml);
        else if (p) markShopkeeperHostileToPlayer(mon, dg, p, ml);
      }
      return { blocked: true, killed: false, dmg: 0 };
    }
    const rawDmg = clampDmgFixed(mon, calcProjectileDmg(p, atk, mon.def), true);
    const dmg = monScaleOutgoingDamage(scaleSourceMon, rawDmg);
    mon.hp -= dmg;
    ml?.push(hitMessage(mon, dmg));
    triggerMushroomCounterSpore(mon, dg, p, ml);
    if (mon.hp > 0) {
      if (mon.type === "shopkeeper") {
        if (killerMon) beginNpcRetaliation(mon, killerMon, ml);
        else if (p) markShopkeeperHostileToPlayer(mon, dg, p, ml);
      }
      return { blocked: false, killed: false, dmg };
    }
    killMonster(mon, dg, p, ml, luFn, false, killerMon);
    return { blocked: false, killed: true, dmg };
  });
}

/** ひとくいばこがプレイヤーにぶつかった時の純物理投擲ダメージ（偽装先の特殊効果は出さない） */
export function applyHitokuibakoPhysicalHitToPlayer(item, dg, p, ml, opts = {}) {
  if (!item || !p) return { blocked: false, dmg: 0 };
  const {
    nameFn = null,
    bundleCount = null,
    ignoreDefense = false,
    applyFrozenMult = true,
    scaleSourceMon = null,
    resolveParalysis = true,
    deathCause = null,
    hitMessage = (dmg) => `飛んできた${resolveItemName(item, nameFn)}が${pl()}に命中！${dmg}ダメージ！`,
  } = opts;
  if (consumeBarrier(p, ml)) return { blocked: true, dmg: 0 };
  const atk = hitokuibakoThrownAttack(item, { bundleCount });
  let dmg = calcProjectileDmg(p, atk, ignoreDefense ? 0 : calcPlayerDefense(p));
  if (applyFrozenMult) dmg = applyFrozenPhysicalMult(dmg, p);
  if (scaleSourceMon) dmg = monScaleOutgoingDamage(scaleSourceMon, dmg);
  p.deathCause = deathCause || `飛んできた${resolveItemName(item, nameFn)}に`;
  p.hp -= dmg;
  ml?.push(hitMessage(dmg));
  interruptPlayerSleep(p, ml);
  if (resolveParalysis) resolveParalysisHit(p, ml);
  return { blocked: false, dmg };
}

/**
 * 拡散の大箱にひとくいばこを入れた時の共通処理。
 * 部屋内全員（敵・プレイヤー）に純粋な物理投擲ダメージのみを与えて消滅する（出現しない・偽装先の特殊効果なし）。
 */
export function scatterHitokuibakoInRoom(bb, item, dg, p, ml, luFn, opts = {}) {
  if (!bb || !item || !dg) return { roomFound: false, monstersHit: 0, playerHit: false };
  const _scDnFn = opts.nameFn || null;
  const _idn = resolveItemName(item, _scDnFn);
  const _monName = item._hitokuibako?.name || "ひとくいばこ";
  if (!item._hitokuibako?.identified && _idn !== _monName) {
    ml?.push(`${_idn}は${_monName}だった！`);
  }
  const _scRoom = findRoom(dg.rooms, bb.x, bb.y);
  const _scMons = _scRoom
    ? (dg.monsters || []).filter((m) => !m.disguisedAsItem && monsterBodyCells(m).some(
      (c) => c.x >= _scRoom.x && c.x < _scRoom.x + _scRoom.w && c.y >= _scRoom.y && c.y < _scRoom.y + _scRoom.h,
    ))
    : [];
  const _scPInRoom = !!(_scRoom && p && p.x >= _scRoom.x && p.x < _scRoom.x + _scRoom.w && p.y >= _scRoom.y && p.y < _scRoom.y + _scRoom.h);
  if (_scMons.length === 0 && !_scPInRoom) {
    ml?.push("しかし部屋には誰もいなかった。");
    return { roomFound: !!_scRoom, monstersHit: 0, playerHit: false };
  }
  ml?.push(`${_monName}が部屋中に拡散した！`);
  let monstersHit = 0;
  for (const m of [..._scMons]) {
    if (opts.floorChanged?.()) break;
    if (!dg.monsters?.includes(m) || m.hp <= 0) continue;
    applyHitokuibakoPhysicalHitToMonster(item, m, dg, p, ml, luFn, {
      killerMon: opts.killerMon || null,
      nameFn: _scDnFn,
      hitMessage: (target, dmg) => `${_monName}が${target.name}に命中！${dmg}ダメージ！`,
    });
    monstersHit++;
  }
  let playerHit = false;
  if (_scPInRoom && !opts.floorChanged?.()) {
    applyHitokuibakoPhysicalHitToPlayer(item, dg, p, ml, {
      nameFn: _scDnFn,
      ignoreDefense: true,
      applyFrozenMult: false,
      deathCause: `拡散した${_monName}に当たって`,
      hitMessage: (dmg) => `${_monName}が${pl()}に命中！${dmg}ダメージ！`,
    });
    playerHit = true;
  }
  return { roomFound: !!_scRoom, monstersHit, playerHit };
}

/** 腐った・ヤバイ食料の敵への攻撃力半減。ボスだけ毒矢と同じ時限効果にする。 */
export function applyFoodAttackHalfToMonster(mon, ml, sourceName) {
  if (!mon || mon.hp <= 0) return false;
  if (mon.isBoss) {
    if (!mon.bossPoisonHalfAtk) {
      mon.bossPoisonOrigAtk = mon.poisonHalfAtk
        ? (mon.poisonOrigAtk ?? mon.atk)
        : mon.atk;
      mon.bossPoisonHalfAtk = true;
      mon.bossPoisonHalfAtkTurns = monsterStatusTurns(10, mon);
    }
  } else if (mon.poisonHalfAtk) {
    /* ヤバイ毒が切れても、腐敗食料の永続半減を残す。 */
    const _poisonOrigAtk = Number(mon.poisonOrigAtk);
    mon.poisonOrigAtk = Math.max(1, Math.floor((Number.isFinite(_poisonOrigAtk) ? _poisonOrigAtk : (mon.atk || 1)) / 2));
  }
  mon.atk = Math.max(1, Math.floor((mon.atk || 1) / 2));
  ml.push(`${sourceName}を食べさせられた${mon.name}の攻撃力が半減した！`);
  return true;
}

/** 敵へ投げた腐った食料は通常毒を付与する。食料由来の攻撃力半減とは別に毒時計を進める。 */
export function applyRottenFoodPoisonToMonster(mon, ml) {
  if (!mon || mon.hp <= 0) return { blocked: true, turns: 0, remaining: mon?.poisonedTurns || 0 };
  if (isStatusImmune(mon, ml, mon.name) || blockLargeMonsterStatus(mon, "poison", ml)) {
    return { blocked: true, turns: 0, remaining: mon.poisonedTurns || 0 };
  }
  startLargeMonsterStatusCooldown(mon, "poison");
  const turns = statusTurns("poison", { kind: "monster", target: mon });
  mon.poisoned = true;
  mon.poisonedTurns = (mon.poisonedTurns || 0) + turns;
  ml.push(`${mon.name}は腐った食料で毒状態になった！(${turns}ターン)`);
  return { blocked: false, turns, remaining: mon.poisonedTurns };
}

/** アイスクリームを食べさせたときの共通効果。敵への投擲にも使う。 */
export function applyIceCreamEffect(target, kind, ml, { name = "アイスクリーム", hungerAlreadyApplied = false, effectMultiplier = 1 } = {}) {
  if (!target) return { hp: 0, hunger: 0, confused: false };
  const isPlayer = kind === "player";
  const maxHp = Math.max(0, Number(target.maxHp ?? target.hp ?? 0));
  const hpAmount = Math.max(1, Math.floor(15 * Math.max(0, Number(effectMultiplier) || 0)));
  const hpGain = Math.max(0, Math.min(hpAmount, maxHp - (Number(target.hp) || 0)));
  target.hp = (Number(target.hp) || 0) + hpGain;
  let hungerGain = 0;
  if (isPlayer && !hungerAlreadyApplied) {
    hungerGain = addFoodHunger(target, hpAmount);
  }
  const alreadyProtected = (target.iceCreamFireResTurns || 0) > 0;
  if (alreadyProtected) {
    const canConfuse = isPlayer
      ? (target.statusImmune || 0) <= 0 && !isYogurtImmune(target) && !hasAbility(target.armor, "confuse_proof")
      : (target.statusImmune || 0) <= 0 && !blockLargeMonsterStatus(target, "confuse", ml);
    if (canConfuse) {
      if (!isPlayer) startLargeMonsterStatusCooldown(target, "confuse");
      const turns = Math.max(1, Math.floor(statusTurns("confuse", { kind, target }) * Math.max(0, Number(effectMultiplier) || 0)));
      target.confusedTurns = (target.confusedTurns || 0) + turns;
      ml?.push(`${name}の冷たさで頭がキーンと痛くなり、${isPlayer ? "混乱した" : `${target.name || "敵"}は混乱した`}！(${turns}ターン)`);
    } else {
      ml?.push(`${name}の冷たさで頭が痛くなったが、混乱は防がれた！`);
    }
  } else {
    const turns = Math.max(1, Math.floor(100 * Math.max(0, Number(effectMultiplier) || 0)));
    target.iceCreamFireResTurns = Math.max(target.iceCreamFireResTurns || 0, turns);
    ml?.push(`${name}の冷たさが体に染みた！炎ダメージ半減・所持品への炎を防ぐ状態になった。(${turns}ターン)`);
  }
  if (hpGain > 0 && Number.isFinite(target.x) && Number.isFinite(target.y)) pushHealAnim(target.x, target.y);
  return { hp: hpGain, hunger: hungerGain, confused: alreadyProtected };
}

/**
 * 投擲物がモンスターに命中したときの共通処理。
 * 拡散の大箱・通常投擲・敵のアイテム投げで、ダメージと追加効果が
 * 別々に実装されて再び食い違わないようにする。
 */
export function applyThrownItemToMonster(item, mon, dg, p, ml, luFn, opts = {}) {
  if (!item || !mon || !dg) return { blocked: false, killed: false };
  const {
    nameFn = null,
    killerMon = null,
    allowAbsorption = true,
    hitMessage = (target, dmg) => `${resolveItemName(item, nameFn)}が${target.name}に命中！${dmg}ダメージ！`,
    onKilled = null,
  } = opts;
  if (allowAbsorption && absorbProjectileIntoMonster(mon, item, dg, p, ml, luFn, {
    bbFn: opts.bbFn,
    killerMon,
    sourceIsPlayer: opts.sourceIsPlayer ?? !killerMon,
    fireTrapFn: opts.fireTrapFn,
    nameFn,
    messagePrefix: opts.messagePrefix ?? "飛んできた",
  })) return { blocked: true, killed: false, swallowed: true };
  return withParalysisHit(mon, ml, () => {
  installMonsterHpHook(mon);
  wakeIfDormant(mon, ml);
  if (consumeBarrier(mon, ml)) {
    if (mon.type === "shopkeeper") {
      if (killerMon) beginNpcRetaliation(mon, killerMon, ml);
      else if (p) markShopkeeperHostileToPlayer(mon, dg, p, ml);
    }
    return { blocked: true, killed: false };
  }

  const dmg = monScaleOutgoingDamage(opts.scaleSourceMon !== undefined ? opts.scaleSourceMon : killerMon, clampDmgFixed(mon, calcProjectileDmg(p, thrownItemAttack(item), mon.def), true));
  mon.hp -= dmg;
  ml.push(hitMessage(mon, dmg));
  triggerMushroomCounterSpore(mon, dg, p, ml);
  if (mon.type === "shopkeeper" && mon.hp > 0) {
    if (killerMon) beginNpcRetaliation(mon, killerMon, ml);
    else if (p) markShopkeeperHostileToPlayer(mon, dg, p, ml);
  }

  /* 毒矢：命中ごとに敵の与ダメージを半減する。ATK値自体は変更しない。 */
  if (item.type === "arrow" && item.poison) {
    const stacks = applyPoisonArrowDamageReduction(mon, ml);
    if (stacks > 0) ml[ml.length - 1] += "攻撃力が下がった！";
  }

  /* ヤバイ食料：追加ダメージ＋毒・混乱・幻惑・鈍足。 */
  if (item.type === "food" && item.yabai && mon.hp > 0) {
    const _yDmg = rng(15, 25);
    mon.hp -= _yDmg;
    ml.push(`ヤバイ食料が${mon.name}に食べさせられた！さらに${_yDmg}ダメージ！`);
    if (mon.hp > 0 && !isStatusImmune(mon, ml, mon.name)) {
      const _ailments = [];
      let _yPoison = { turns: 0, atkLoss: 0 };
      applyFoodAttackHalfToMonster(mon, ml, "ヤバイ食料");
      if (!blockLargeMonsterStatus(mon, "poison", ml)) {
        startLargeMonsterStatusCooldown(mon, "poison");
        _yPoison = applyYabaiPoison(mon, "monster");
        _ailments.push(`毒(${_yPoison.turns}ターン)`);
      }
      if (!blockLargeMonsterStatus(mon, "confuse", ml)) {
        startLargeMonsterStatusCooldown(mon, "confuse");
        const _yConfuseT = statusTurns("confuse", { kind: "monster", target: mon });
        mon.confusedTurns = (mon.confusedTurns || 0) + _yConfuseT;
        _ailments.push(`混乱(${_yConfuseT}ターン)`);
      }
      if (!blockLargeMonsterStatus(mon, "bewitch", ml)) {
        const _yBewitchT = statusTurns("bewitch", { kind: "monster", target: mon });
        if (applyMonsterBewitch(mon, _yBewitchT, ml) > 0) _ailments.push(`幻惑(${_yBewitchT}ターン)`);
      }
      if (!blockLargeMonsterStatus(mon, "slow", ml)) {
        startLargeMonsterStatusCooldown(mon, "slow");
        if (mon.isBoss && mon._preSlowSpeed === undefined) mon._preSlowSpeed = mon.speed;
        mon.speed = Math.max(0.25, (mon.speed || 1) * 0.5);
        const _ySlowT = mon.isBoss ? statusTurns("bossSlow", { kind: "monster", target: mon }) : 0;
        if (mon.isBoss) mon.bossSlowTurns = (mon.bossSlowTurns || 0) + _ySlowT;
        _ailments.push(`鈍足${mon.isBoss ? `(${_ySlowT}ターン)` : "(永続)"}`);
      }
      ml.push(_ailments.length
        ? `${mon.name}は${_ailments.join("・")}状態になった！${_yPoison.atkLoss > 0 ? `攻撃力-${_yPoison.atkLoss}！` : ""}`
        : `${mon.name}は状態異常耐性中で影響を受けなかった！`);
    }
  }

  /* アイスクリーム：通常投擲ダメージ後に、食べたときと同じ効果を与える。 */
  if (item.type === "food" && item.iceCream && !item.yabai && !item.rotten && !item.burnt && mon.hp > 0) {
    applyIceCreamEffect(mon, "monster", ml, { name: resolveItemName(item, nameFn) });
  }

  /* 腐った／焦げた食料：攻撃力半減（ヤバイ食料を除く）。 */
  if (item.type === "food" && (item.rotten || item.burnt) && !item.yabai && mon.hp > 0 && !isStatusImmune(mon, ml, mon.name)) {
    if (item.rotten) {
      applyRottenFoodPoisonToMonster(mon, ml);
      applyFoodAttackHalfToMonster(mon, ml, "腐った食料");
    } else {
      mon.atk = Math.max(1, Math.floor((mon.atk || 1) / 2));
      ml.push(`焦げた食料を食べさせられた${mon.name}の攻撃力が半減した！`);
    }
  }

  if (mon.hp > 0) applyFoodEffectsOnHit(item, "monster", mon, dg, p, ml, luFn, killerMon);

  const killed = mon.hp <= 0;
  if (killed) {
    const wasInDungeon = dg.monsters?.includes(mon);
    killMonster(mon, dg, p, ml, luFn, false, killerMon);
    if (wasInDungeon && !dg.monsters?.includes(mon)) onKilled?.(mon);
    /* 空き瓶は、敵を倒したときだけランダムな薬に変わる。 */
    if (item.type === "bottle") {
      const _bottleDrop = makeRandomPotion(
        Math.random,
        dg?.dungeonType ?? p?.dungeonType ?? null,
        Number.isFinite(p?.depth) ? p.depth : 1,
      );
      const _bottleFt = new Set();
      placeItemAt(dg, mon.x, mon.y, _bottleDrop, ml, _bottleFt, 0, p);
      ml.push(`${mon.name}の足元に${resolveItemName(_bottleDrop, nameFn)}が残った！`);
    }
  }
  return { blocked: false, killed };
  });
}

/** 物理飛翔物を合成獣／ゼラチンキューブが吸収する。遠投中だけは通常の着弾処理へ渡す。 */
export function absorbProjectileIntoMonster(monster, item, dg, p, ml, luFn, opts = {}) {
  if (!monster || !item || !dg) return false;
  const {
    bbFn = null,
    killerMon = null,
    sourceIsPlayer = false,
    fireTrapFn = null,
    nameFn = null,
    messagePrefix = "飛んできた",
  } = opts;
  const farcastMode = getFarcastMode(p?.x, p?.y, dg);
  if (farcastMode === "farcast" || (sourceIsPlayer && farcastMode !== "cursed" && hasRingEffect(p, "farcast_ring"))) return false;
  if (monster.sealed) return false;
  if (monster.baseKind === "synthmonster") {
    if (item._hitokuibako) {
      const beforeName = nameFn ? nameFn(item) : resolveItemName(item);
      if (!revealHitokuibakoItem(dg, item, p, ml, { x: monster.x, y: monster.y, beforeName, luFn })) {
        placeItemAt(dg, monster.x, monster.y, item, ml, new Set(), 0, p);
      }
      return true;
    }
    const box = ensureSynthMonsterBox(monster);
    if (bbFn) {
      bbFn(box, item, dg, ml, { killerMon, sourceIsPlayer, fireTrapFn });
    } else {
      box.contents.push(item);
      ml.push(`${monster.name}が${resolveItemName(item, nameFn)}を飲み込んだ！`);
    }
    boostSynthMonster(monster, ml);
    return true;
  }
  if (monster.baseKind === "gelcube") {
    const { boost, attack } = absorbGelCubeProjectile(monster, item);
    const itemName = nameFn ? nameFn(item) : resolveItemName(item);
    ml.push(`${messagePrefix}${itemName}が${monster.name}に飲み込まれた！（攻撃力×${boost.toFixed(2)}→${attack}）`);
    return true;
  }
  return false;
}

function finalizePickedStack(sourceItem, changedStacks, mergedIntoExisting = false) {
  if (!sourceItem) return;
  /* 拾得に成功した時点でだけ発見回数を確定する。 */
  trackItem(sourceItem);
  /* 床の個体を既存スタックへ統合した場合も、再び床へ出た時に二重計上しない。 */
  if (sourceItem._encyclopediaTracked) {
    for (const target of changedStacks) {
      if (target) target._encyclopediaTracked = true;
    }
  }
  /* ひとくいばこは束に統合しない。統合できた時点で、拾った個体も
     統合先の束もひとくいばこでないことが確定する（白文字化）。 */
  if (mergedIntoExisting && !sourceItem._hitokuibako) {
    for (const target of changedStacks) verifyHitokuibakoSafe(target);
  }
}

/* 拾得で新しく作る束へ、床の個体の確認状態を引き継ぐ（再抽選・色戻り防止） */
function inheritStackHitokuState(added, sourceItem) {
  if (!added || !sourceItem) return added;
  if (sourceItem._hitokuRolled) added._hitokuRolled = true;
  if (sourceItem._hitokuVerified) added._hitokuVerified = true;
  if (sourceItem.fullIdent) added.fullIdent = true;
  if (sourceItem.bcKnown) added.bcKnown = true;
  return added;
}

function canAddStackCount(inv, c, matches, maxInv) {
  const requested = Math.max(0, Number(c) || 0);
  const compatibleCapacity = inv.reduce((total, item) => (
    matches(item) ? total + Math.max(0, 99 - (Number(item.count) || 0)) : total
  ), 0);
  const newStacks = Math.ceil(Math.max(0, requested - compatibleCapacity) / 99);
  return inv.length + newStacks <= maxInv;
}

export function addStonesInv(inv, c, isMagic = false, maxInv = 30, sourceItem = null) {
  const rightStone = !isMagic && (sourceItem ? !!sourceItem.rightStone : Math.random() < RIGHT_STONE_CHANCE);
  const matches = (i) => !i._hitokuibako && !sourceItem?._hitokuibako && i.type === "arrow" && !!i.stone === !isMagic && !!i.magicStone === isMagic && !!i.rightStone === rightStone;
  if (!canAddStackCount(inv, c, matches, maxInv)) return false;
  let r = Math.max(0, Number(c) || 0);
  const changedStacks = [];
  let mergedIntoExisting = false;
  for (const i of inv) {
    if (matches(i) && i.count < 99) {
      const a = Math.min(r, 99 - i.count);
      i.count += a;
      r -= a;
      mergedIntoExisting = true;
      changedStacks.push(i);
      if (r <= 0) {
        finalizePickedStack(sourceItem, changedStacks, mergedIntoExisting);
        return true;
      }
    }
  }
  while (r > 0) {
    const n = Math.min(r, 99);
    const added = inheritStackHitokuState(isMagic ? makeMagicStone(n) : rightStone ? makeRightStone(n) : makeNormalStone(n), sourceItem);
    if (sourceItem?._hitokuibako) added._hitokuibako = { ...sourceItem._hitokuibako };
    inv.push(added);
    changedStacks.push(added);
    r -= n;
  }
  finalizePickedStack(sourceItem, changedStacks, mergedIntoExisting);
  return true;
}

export function addIceChunksInv(inv, c, maxInv = 30, sourceItem = null) {
  const matches = (i) => !i._hitokuibako && !sourceItem?._hitokuibako && i.type === "arrow" && !!i.iceChunk;
  if (!canAddStackCount(inv, c, matches, maxInv)) return false;
  let r = Math.max(0, Number(c) || 0);
  const changedStacks = [];
  let mergedIntoExisting = false;
  for (const i of inv) {
    if (matches(i) && i.count < 99) {
      const a = Math.min(r, 99 - i.count);
      i.count += a;
      r -= a;
      mergedIntoExisting = true;
      changedStacks.push(i);
      if (r <= 0) {
        finalizePickedStack(sourceItem, changedStacks, mergedIntoExisting);
        return true;
      }
    }
  }
  while (r > 0) {
    const n = Math.min(r, 99);
    const added = inheritStackHitokuState(makeIceChunk(n), sourceItem);
    if (sourceItem?._hitokuibako) added._hitokuibako = { ...sourceItem._hitokuibako };
    inv.push(added);
    changedStacks.push(added);
    r -= n;
  }
  finalizePickedStack(sourceItem, changedStacks, mergedIntoExisting);
  return true;
}

export function addArrowsInv(inv, c, poison = false, pierce = false, maxInv = 30, bomb = false, strong = false, specialProjectile = null, sourceItem = null) {
  const _special = specialProjectile || null;
  const matches = (i) => !i._hitokuibako && !sourceItem?._hitokuibako && i.type === "arrow" && !i.stone && !i.magicStone && !i.iceChunk && (i.specialProjectile || null) === _special && !!i.poison === poison && !!i.pierce === pierce && !!i.bombArrow === bomb && !!i.strong === strong;
  if (!canAddStackCount(inv, c, matches, maxInv)) return false;
  let r = Math.max(0, Number(c) || 0);
  const changedStacks = [];
  let mergedIntoExisting = false;
  for (const i of inv) {
    if (matches(i) && i.count < 99) {
      const a = Math.min(r, 99 - i.count);
      i.count += a;
      r -= a;
      mergedIntoExisting = true;
      changedStacks.push(i);
      if (r <= 0) {
        finalizePickedStack(sourceItem, changedStacks, mergedIntoExisting);
        return true;
      }
    }
  }
  while (r > 0) {
    const n = Math.min(r, 99);
    const _new = _special === "torpedo" ? makeTorpedo(n)
      : _special === "crawling_bomb" ? makeCrawlingBomb(n)
      : _special === "homing" ? makeHomingShot(n)
      : bomb ? makeBombArrow(n)
      : pierce ? makePiercingArrow(n)
      : poison ? makePoisonArrow(n)
      : strong ? makeStrongArrow(n)
      : makeArrow(n);
    inheritStackHitokuState(_new, sourceItem);
    if (sourceItem?._hitokuibako) _new._hitokuibako = { ...sourceItem._hitokuibako };
    inv.push(_new);
    changedStacks.push(_new);
    r -= n;
  }
  finalizePickedStack(sourceItem, changedStacks, mergedIntoExisting);
  return true;
}

/** 祝福された回復薬の状態異常回復。飲む・飛沫で共通。 */
export function cureBlessedHealAilments(entity, kind = "player") {
  if (!entity) return [];
  const cured = [];
  if ((entity.sleepTurns || 0) > 0) { entity.sleepTurns = 0; cured.push("睡眠"); }
  if ((entity.confusedTurns || 0) > 0) { entity.confusedTurns = 0; cured.push("混乱"); }
  if ((entity.slowTurns || 0) > 0) { entity.slowTurns = 0; cured.push("鈍足"); }
  if (kind === "player") {
    if (entity.poisoned) {
      clearPlayerPoison(entity);
      cured.push("毒");
    } else if ((entity.poisonAtkLoss || 0) > 0) {
      clearPlayerPoison(entity);
      cured.push("毒による攻撃力低下");
    }
  } else if (entity.poisoned || (entity.poisonedTurns || 0) > 0 || (entity.poisonArrowDamageHalves || 0) > 0) {
    entity.poisoned = false;
    entity.poisonedTurns = 0;
    delete entity.sporePoisonKillerId;
    delete entity.sporePoisonKillerName;
    if (entity.poisonHalfAtk) {
      entity.atk = entity.poisonOrigAtk ?? entity.atk;
      delete entity.poisonHalfAtk;
      delete entity.poisonOrigAtk;
    }
    delete entity.poisonArrowDamageHalves;
    delete entity.poisonArrowDamageTurns;
    cured.push("毒");
  }
  return cured;
}

function appendCuredAilments(ml, cured) {
  if (cured?.length && ml?.length) ml[ml.length - 1] += ` ${cured.join("・")}も解消！`;
}

const POTION_MONSTER_STATUS_KEYS = {
  poison: "poison", sleep: "sleep", slow: "slow", confuse: "confuse",
  darkness: "darkness", bewitch: "bewitch", seal: "seal", paralyze: "paralyze", sake: "confuse",
};
const POTION_DIRECT_MONSTER_STATUS_KEYS = {
  poison: "poison", sleep: "sleep", slow: "slow", confuse: "confuse",
};

export function applyPotionEffect(eff, val, kind, target, dg, p, ml, luFn, blessed = false, cursed = false, killerMon = null, skipKillerLevelUp = false, skipLargeMonsterStatus = false, effectMultiplier = 1, wandUse = false) {
  const effectScale = Math.min(1, Math.max(0, Number(effectMultiplier) || 0));
  const weakEffect = effectScale < 1;
  const scaledPotionTurns = (turns) => Math.max(1, Math.floor(turns * effectScale));
  const scaledPotionAmount = (amount, minimum = 1) => Math.max(minimum, Math.floor(amount * effectScale));
  const weakDiscreteEffect = () => !weakEffect || Math.random() < effectScale;
  if (kind === "monster") {
    installMonsterHpHook(target);
    wakeIfDormant(target, ml);
  }
  if (kind === "monster" && monHasFlameMantle(target) && eff !== "water" && eff !== "fire") {
    ml.push(`${target.name}は炎をまとっていて、薬の効果が蒸発した！`);
    return;
  }
  const statusVictim = kind === "player" ? p : kind === "monster" ? target : null;
  const pureAilment = (!cursed && ["sleep", "slow", "confuse", "darkness", "bewitch"].includes(eff)) || (cursed && eff === "panacea");
  if (statusVictim && pureAilment && isStatusImmune(statusVictim, ml, kind === "monster" ? target.name : null)) return;
  let _skipLargeMonsterStatus = skipLargeMonsterStatus;
  const _largeStatusKey = kind === "monster" && monsterBodySize(target) > 1 && !cursed && !_skipLargeMonsterStatus
    ? POTION_DIRECT_MONSTER_STATUS_KEYS[eff]
    : null;
  if (_largeStatusKey && blockLargeMonsterStatus(target, _largeStatusKey, ml)) {
    if (eff !== "poison") return;
    _skipLargeMonsterStatus = true;
  }
  if (_largeStatusKey && !_skipLargeMonsterStatus) {
    if (isStatusImmune(target, ml, target.name)) return;
    startLargeMonsterStatusCooldown(target, _largeStatusKey);
  }
  const _beforeMonsterHp = kind === "monster" ? target?.hp : null;
  const _monKill = (mon) => {
    if (mon.hp <= 0) killMonster(mon, dg, p, ml, luFn, false, killerMon, false, false, skipKillerLevelUp);
  };
  switch (eff) {
    case "water": {
      const baseAmount = Math.max(1, Math.round(val * (cursed ? 1 : blessAmountMul(blessed))));
      const amt = weakEffect ? scaledPotionAmount(baseAmount) : baseAmount;
      if (kind === "monster") {
        const isFireDemon = target.baseKind === "firedemon";
        if (isFireDemon) {
          if (cursed) {
            const h = Math.min(amt, target.maxHp - target.hp);
            if (h > 0) { target.hp += h; ml.push(`${target.name}は変な水で回復した！${h}HP`); pushHealAnim(target.x, target.y); }
          } else if (!consumeBarrier(target, ml)) {
            target.hp -= amt;
            ml.push(`${target.name}は水を浴びて${amt}ダメージを受けた！${blessed ? "(祝福)" : ""}`);
            _monKill(target);
          }
          break;
        }
        if (!blessed && !cursed) break;
        if (cursed) {
          if (target.kind === "undead") {
            const h = Math.min(amt, target.maxHp - target.hp);
            if (h > 0) { target.hp += h; ml.push(`${target.name}はアンデッドのため${h}HP回復した！`); pushHealAnim(target.x, target.y); }
          } else if (!consumeBarrier(target, ml)) {
            target.hp -= amt;
            ml.push(`${target.name}は変な薬を浴びた！${amt}ダメージ！`);
            _monKill(target);
          }
        } else if (target.kind === "undead") {
          target.hp -= amt;
          ml.push(`${target.name}はアンデッドのため${amt}ダメージを受けた！`);
          _monKill(target);
        } else {
          const h = Math.min(amt, target.maxHp - target.hp);
          if (h > 0) { target.hp += h; ml.push(`${target.name}のHPが${h}回復した！`); pushHealAnim(target.x, target.y); }
        }
      }
      if (kind === "player") {
        if (!blessed && !cursed) break;
        if (cursed) {
          p.deathCause = killerMon?.name
            ? `${killerMon.name}の呪われた水の飛散により`
            : "呪われた水の飛散により";
          withParalysisHit(p, ml, () => { p.hp -= amt; });
          ml.push(`変な薬を浴びた！${amt}ダメージ！【呪】`);
          interruptPlayerSleep(p, ml);
        } else {
          const h = Math.min(amt, p.maxHp - p.hp);
          if (h > 0) { p.hp += h; ml.push(`HPが${h}回復した！${blessed ? "(祝福)" : ""}`); pushHealAnim(p.x, p.y); }
        }
      }
      break;
    }
    case "heal_big":
    case "heal":
      {
      if (cursed) {
        // 反転→ダメージ（通常の回復量と同じ）
        const d = weakEffect ? scaledPotionAmount(val) : Math.max(1, Math.round(val));
        if (kind === "monster") {
          if (target.kind === "undead") {
            const h = Math.min(d, Math.max(0, target.maxHp - target.hp));
            if (h > 0) { target.hp += h; ml.push(`${target.name}は呪われた回復薬で${h}HP回復した！`); pushHealAnim(target.x, target.y); }
            else ml.push(`${target.name}はHPが満タンで回復しなかった！`);
          } else if (!consumeBarrier(target, ml)) {
            target.hp -= d;
            ml.push(`${target.name}は変な薬を浴びた！${d}ダメージ！`);
            _monKill(target);
          }
        }
        if (kind === "player") {
          p.deathCause = killerMon?.name
            ? `${killerMon.name}の呪われた回復薬の飛散により`
            : "呪われた回復薬の飛散により";
          withParalysisHit(p, ml, () => { p.hp -= d; });
          ml.push(`変な薬を浴びた！${d}ダメージ！【呪】`);
          interruptPlayerSleep(p, ml);
        }
      } else {
        const _mult = blessed ? 2 : 1;
        if (kind === "monster") {
          if (target.kind === "undead") {
            const _ud = Math.max(1, Math.round(val * _mult));
            target.hp -= _ud; ml.push(`${target.name}はアンデッドのため${_ud}ダメージを受けた！`); _monKill(target);
          } else {
            const h = Math.min(weakEffect ? scaledPotionAmount(val * _mult) : Math.round(val * _mult), target.maxHp - target.hp);
            if (h > 0) { target.hp += h; ml.push(`${target.name}のHPが${h}回復した！`); pushHealAnim(target.x, target.y); }
            else { const _up = (eff === "heal_big" ? 2 : 1) * (blessed ? 2 : 1); target.maxHp += _up; target.hp += _up; ml.push(`${target.name}のHP最大値が${_up}上昇した！`); pushHealAnim(target.x, target.y); }
            if (blessed) appendCuredAilments(ml, cureBlessedHealAilments(target, "monster"));
          }
        }
        if (kind === "player") {
          const h = Math.min(weakEffect ? scaledPotionAmount(val * _mult) : Math.round(val * _mult), p.maxHp - p.hp);
          if (h > 0) { p.hp += h; ml.push(`HPが${h}回復した！${blessed ? "(祝福)" : ""}`); pushHealAnim(p.x, p.y); }
          else {
            const _up = (eff === "heal_big" ? 2 : 1) * (blessed ? 2 : 1);
            if ((p.reverseTurns || 0) > 0) {
              p.hp += _up;
              ml.push(`HPが満タンだったので${_up}ダメージを受けた！${blessed ? "(祝福)" : ""}`);
            } else {
              p.hp += adjustPlayerBaseMaxHp(p, _up);
              ml.push(`HPが満タンだったのでHP最大値が${_up}上昇した！${blessed ? "(祝福)" : ""}`);
            }
            pushHealAnim(p.x, p.y);
          }
          if (blessed) appendCuredAilments(ml, cureBlessedHealAilments(p, "player"));
        }
      }
      break;
      }
    case "superheal": {
      const _shMult = blessed ? 2 : 1;
      if (cursed) {
        // 呪い：回復量と同じ値のダメージ
        const _shd = weakEffect ? scaledPotionAmount(val) : Math.max(1, Math.round(val));
        if (kind === "monster") {
          if (target.kind === "undead") {
            const _shh = Math.min(_shd, Math.max(0, target.maxHp - target.hp));
            if (_shh > 0) { target.hp += _shh; ml.push(`${target.name}は呪われた超回復薬で${_shh}HP回復した！`); pushHealAnim(target.x, target.y); }
            else ml.push(`${target.name}はHPが満タンで回復しなかった！`);
          } else {
            target.hp -= _shd;
            ml.push(`${target.name}は変な薬を浴びた！${_shd}ダメージ！`);
            _monKill(target);
          }
        }
        if (kind === "player") {
          p.deathCause = killerMon?.name
            ? `${killerMon.name}の呪われた超回復薬の飛散により`
            : "呪われた超回復薬の飛散により";
          withParalysisHit(p, ml, () => { p.hp -= _shd; });
          ml.push(`変な薬を浴びた！${_shd}ダメージ！【呪】`);
          interruptPlayerSleep(p, ml);
        }
      } else if (kind === "monster") {
        if (target.kind === "undead") {
          const _shUd = Math.max(1, Math.round(val * _shMult));
          target.hp -= _shUd; ml.push(`${target.name}はアンデッドのため${_shUd}ダメージを受けた！`); _monKill(target);
        } else {
          const _shHeal = weakEffect ? scaledPotionAmount(val * _shMult) : Math.round(val * _shMult);
          const _shh = Math.min(_shHeal, target.maxHp - target.hp);
          if (_shh > 0) { target.hp += _shh; ml.push(`${target.name}のHPが${_shh}回復した！${blessed ? "(祝福)" : ""}`); pushHealAnim(target.x, target.y); }
          else { const _shUp = blessed ? 6 : 3; target.maxHp += _shUp; target.hp += _shUp; ml.push(`${target.name}のHP最大値が${_shUp}上昇した！`); pushHealAnim(target.x, target.y); }
          if (blessed) appendCuredAilments(ml, cureBlessedHealAilments(target, "monster"));
        }
      } else if (kind === "player") {
        const _shHeal = weakEffect ? scaledPotionAmount(val * _shMult) : Math.round(val * _shMult);
        const _shh = Math.min(_shHeal, p.maxHp - p.hp);
        if (_shh > 0) { p.hp += _shh; ml.push(`HPが${_shh}回復した！${blessed ? "(祝福)" : ""}`); pushHealAnim(p.x, p.y); }
        else {
          const _shUp = blessed ? 6 : 3;
          if ((p.reverseTurns || 0) > 0) {
            p.hp += _shUp;
            ml.push(`HPが満タンだったので${_shUp}ダメージを受けた！${blessed ? "(祝福)" : ""}`);
          } else {
            p.hp += adjustPlayerBaseMaxHp(p, _shUp);
            ml.push(`HPが満タンだったのでHP最大値が${_shUp}上昇した！${blessed ? "(祝福)" : ""}`);
          }
          pushHealAnim(p.x, p.y);
        }
        if (blessed) appendCuredAilments(ml, cureBlessedHealAilments(p, "player"));
      }
      break;
    }
    case "poison": {
      if (kind === "monster") {
        if (cursed) {
          // 反転→モンスター回復（通常ダメージと同じ出目。アンデッドはさらに反転してダメージ）
            const _phRaw = poisonContactAmount(val, { cursed: true });
            const _ph = weakEffect ? scaledPotionAmount(_phRaw) : _phRaw;
          if (target.kind === "undead") {
            target.hp -= _ph; ml.push(`${target.name}はアンデッドのため${_ph}ダメージを受けた！`); _monKill(target);
          } else {
            const h = Math.min(_ph, target.maxHp - target.hp);
            if (h > 0) { target.hp += h; ml.push(`${target.name}は変な薬で回復した！${h}HP`); }
          }
        } else {
          const rawDmg = poisonContactAmount(val, { blessed });
          const dmg = weakEffect ? scaledPotionAmount(rawDmg) : rawDmg;
          target.hp -= dmg;
          if (_skipLargeMonsterStatus || isStatusImmune(target, ml, target.name)) {
            ml.push(`${target.name}は毒の薬液で${dmg}ダメージ！`);
          } else {
            const _poisonTurns = scaledPotionTurns(statusTurns("poison", { kind: "monster", blessed, target }));
            target.poisonedTurns = (target.poisonedTurns || 0) + _poisonTurns;
            let _poisonAtkReduced = !!target.poisonHalfAtk;
            if (!target.poisonHalfAtk) {
              target.poisonOrigAtk = target.atk;
              if (!weakEffect || weakDiscreteEffect()) {
                target.atk = Math.max(1, Math.floor(target.atk / 2));
                target.poisonHalfAtk = true;
                _poisonAtkReduced = true;
              }
            }
            ml.push(`${target.name}は毒を浴びた！${dmg}ダメージ！毒状態(${_poisonTurns}ターン)になった！${_poisonAtkReduced ? "攻撃力が半減した！" : ""}${blessed ? "(強毒)" : ""}`);
          }
          _monKill(target);
        }
      }
      if (kind === "player") {
        if (cursed) {
          // 反転→解毒
          if (clearPlayerPoison(p)) {
            ml.push("毒が体から消えた！攻撃力も回復！【呪→解毒】");
          } else {
            ml.push("変な味がするが…毒はかかっていなかった。【呪→解毒】");
          }
        } else if (hasRingEffect(p, "antidote_ring")) {
          ml.push("毒を浴びたが指輪が毒を消した！");
        } else {
          const _poison = applyPlayerPoison(p, { blessed, atkLoss: weakEffect ? 0.1 : undefined, durationMultiplier: effectScale });
          if (blessed) {
            ml.push(statusResultMessage(_poison, `強烈な毒を浴びた！毒状態(${_poison.turns}ターン)になり攻撃力が${_poison.atkLoss}下がった！(強毒)`));
          } else {
            ml.push(statusResultMessage(_poison, _poison.atkLoss > 0 ? `毒状態になった！(${_poison.turns}ターン)攻撃力が下がった！` : `毒状態が続いている！(あと${_poison.remaining}ターン)`));
          }
        }
      }
      break;
    }
    case "fire": {
      /* 呪われた爆発の魔方陣：炎を不発にする */
      if (!cursed && isFireExplosionNullified(dg, p)) {
        announceFireExplosionNullified(dg, p, ml, "炎");
        break;
      }
      if (cursed) {
        // 呪い：45〜55回復
        const heal = rng(45, 55);
        if (kind === "monster") { const h = Math.min(heal, target.maxHp - target.hp); if (h > 0) { target.hp += h; ml.push(`${target.name}は炎の薬で温まった！${h}HP回復`); } }
        if (kind === "player") { const h = Math.min(heal, p.maxHp - p.hp); p.hp += h; ml.push(`体が温まりHP+${h}回復した！【呪→回復】`); }
      } else {
        const rawDmg = rng(45, 55);
        const dmg = weakEffect ? scaledPotionAmount(rawDmg) : rawDmg;
        const _oilyCheck = (char) => (char.oilyTurns || 0) > 0 || dg.oilyTiles?.some(t => t.x === char.x && t.y === char.y);
        if (kind === "monster") {
          /* 火ダルマは炎で回復（封印中は特性無効で通常ダメ） */
          if (monHasFlameMantle(target)) {
            const _fheal = Math.min(Math.round(dmg * (blessed ? 2 : 1)), target.maxHp - target.hp);
            if (_fheal > 0) { target.hp += _fheal; ml.push(`炎を受けた${target.name}が回復した！(+${_fheal}HP)`); }
            else ml.push(`${target.name}は炎を吸収した！`);
            break;
          }
          const _oilyMult = _oilyCheck(target) ? 2 : 1;
          const d = scaleMonFireDmg(target, Math.max(1, Math.round(dmg * (blessed ? 2 : 1) * _oilyMult)));
          target.hp -= d;
          ml.push(`${target.name}は炎に包まれた！${d}ダメージ！${blessed ? "(強炎)" : ""}${_oilyMult > 1 ? "(油まみれ×2)" : ""}${monFireDmgLabel(target)}`);
          _monKill(target);
        }
        if (kind === "player") {
          const _oilyMult = _oilyCheck(p) ? 2 : 1;
          const rd = Math.max(1, Math.round(dmg * (blessed ? 2 : 1) * _oilyMult));
          const fd = reduceFireDamage(rd, p);
          p.deathCause = killerMon?.name
            ? `${killerMon.name}の炎の薬の飛散により`
            : "炎の薬の飛散により";
          withParalysisHit(p, ml, () => { p.hp -= fd; });
          ml.push(`炎に包まれた！${fd}ダメージ！${fireResistDamageLabel(p)}${blessed ? "(強炎)" : ""}${_oilyMult > 1 ? "(油まみれ×2)" : ""}`);
          interruptPlayerSleep(p, ml);
          applyLightningToInventory(p, dg, ml, luFn, null, true, { killerMon, sourceIsPlayer: !killerMon });
        }
      }
      break;
    }
    case "sleep": {
      if (cursed) {
        // 反転→覚醒（モンスター）/ フロア中全敵透視（プレイヤー）
        if (kind === "monster") { target.sleepTurns = 0; ml.push(`${target.name}が目を覚ました！(覚醒)`); }
        if (kind === "player") {
          if (weakEffect) {
            p.monsterSenseTurns = Math.max(p.monsterSenseTurns || 0, scaledPotionTurns(statusTurns("monsterSense", { kind: "player" })));
            ml.push(`わずかな幻覚が見えた...フロアの敵を短時間感知する！(${p.monsterSenseTurns}ターン)【呪→透視】`);
          } else { dg.monsterSenseActive = true; ml.push("幻覚が見える...フロアの敵が全て見え続ける！【呪→透視】"); }
        }
      } else {
        if (kind === "monster") {
          const t = scaledPotionTurns(statusTurns("sleep", { kind: "monster", blessed, target }));
          if (!isStatusImmune(target, ml, target.name)) { target.sleepTurns = (target.sleepTurns || 0) + t; ml.push(`${target.name}は眠りに落ちた！(${t}ターン)${blessed ? "(強眠)" : ""}`); }
        }
        if (kind === "player") {
          const t = scaledPotionTurns(statusTurns("sleep", { kind: "player", blessed }));
          if (hasAbility(p.armor, "sleep_proof")) { ml.push("しかし防具が眠りを防いだ！(耐眠)"); }
          else if (!isStatusImmune(p, ml)) { p.sleepTurns = (p.sleepTurns || 0) + t; ml.push(`眠りに落ちた...(${t}ターン)${blessed ? "(強眠)" : ""}`); }
        }
      }
      break;
    }
    case "power":
      if (cursed) {
        // 反転→攻撃力減少（通常の増加量と同じ）
        if (kind === "monster") { const _pv = weakEffect ? Math.max(0.1, val * effectScale) : Math.max(1, Math.round(val)); adjustMonsterPermanentStat(target, "atk", -_pv); ml.push(`${target.name}の攻撃力が下がった！`); }
        if (kind === "player") { const _pv = weakEffect ? Math.max(0.1, val * effectScale) : Math.max(1, Math.round(val)); p.atk = Math.max(1, p.atk - _pv); ml.push(`力が抜けた...攻撃力-${_pv}【呪】`); }
      } else {
        const _pv = weakEffect ? Math.max(0.1, val * blessAmountMul(blessed) * effectScale) : Math.max(1, Math.round(val * blessAmountMul(blessed)));
        if (kind === "monster") { adjustMonsterPermanentStat(target, "atk", _pv); ml.push(`${target.name}の攻撃力が上がった！`); }
        if (kind === "player") { p.atk += _pv; ml.push(`攻撃力が${_pv}上がった！${blessed ? "(祝福)" : ""}`); }
      }
      break;
    case "slow":
      if (kind === "monster" && target.baseSpeed == null) target.baseSpeed = target.speed ?? 1;
      if (cursed) {
        // 反転→加速
        if (kind === "monster") { target.speed = Math.min(2, (target.speed ?? target.baseSpeed ?? 1) * 1.5); ml.push(`${target.name}は素早くなった！(覚醒)`); }
        if (kind === "player") {
          const _ht = scaledPotionTurns(statusTurns("haste", { kind: "player" }));
          grantPlayerHaste(p, _ht);
          ml.push(`体が軽くなった！(${hasteDurationLabel(p, _ht)})【呪→加速】`);
        }
      } else {
        if (kind === "monster") {
          if (target.isBoss && target._preSlowSpeed === undefined) target._preSlowSpeed = target.speed ?? target.baseSpeed ?? 1;
          target.speed = Math.max(0.25, (target.speed ?? target.baseSpeed ?? 1) * (blessed ? 0.25 : 0.5));
          const _slowT = target.isBoss ? scaledPotionTurns(statusTurns("bossSlow", { kind: "monster", blessed, target })) : 0;
          if (target.isBoss) target.bossSlowTurns = (target.bossSlowTurns || 0) + _slowT;
          ml.push(`${target.name}は鈍足になった！${target.isBoss ? `(${_slowT}ターン)` : "(永続)"}${blessed ? "(強鈍足)" : ""}`);
        }
        if (kind === "player") {
          if (!blockPlayerStatus(p, ml, { proofAbility: "slow_proof", proofMsg: "鈍足効果を受けたが防具が防いだ！(耐鈍足)" })) {
            const _st = scaledPotionTurns(statusTurns("slow", { kind: "player", blessed }));
            p.slowTurns = (p.slowTurns || 0) + _st;
            ml.push(`体が重くなった...(鈍足${_st}ターン)${blessed ? "(強鈍足)" : ""}`);
          }
        }
      }
      break;
    case "paralyze":
      if (cursed) {
        // 呪い→状態異常防止
        if (kind === "monster") {
          const _si = scaledPotionTurns(statusTurns("statusImmune", { kind: "monster", target }));
          target.statusImmune = (target.statusImmune || 0) + _si;
          ml.push(`${target.name}は状態異常を防ぐ力を得た！(${_si}ターン)`);
        }
        if (kind === "player") {
          const _si = scaledPotionTurns(statusTurns("statusImmune", { kind: "player" }));
          p.statusImmune = (p.statusImmune || 0) + _si;
          ml.push(`状態異常を防ぐ力が宿った！(${_si}ターン)【呪→状態防止】`);
        }
      } else {
        if (kind === "monster") {
          if (isStatusImmune(target, ml, target.name)) break;
          applyMonsterParalyze(target, { blessed, ml });
        }
        if (kind === "player") {
          if (isStatusImmune(p, ml)) break;
          if (hasAbility(p.armor, "paralyze_proof")) { ml.push("金縛り効果を受けたが防具が防いだ！(耐金縛り)"); }
          else {
            const _pt = scaledPotionTurns(statusTurns("paralyze", { kind: "player", blessed }));
            applyPlayerParalyze(p, _pt, { blessed });
            ml.push(`金縛りになった！(${_pt}ターン)${blessed ? "(強金縛り)" : ""}`);
          }
        }
      }
      break;
    case "confuse":
      if (cursed) {
        // 呪い→混乱解消 + 必中（攻撃・投擲が外れなくなる）
        if (kind === "monster") { target.confusedTurns = 0; ml.push(`${target.name}の混乱が解けた！`); }
        if (kind === "player") {
          p.confusedTurns = 0;
          const _sh = scaledPotionTurns(statusTurns("sureHit", { kind: "player" }));
          p.sureHitTurns = (p.sureHitTurns || 0) + _sh;
          ml.push(`頭が冴えた！混乱が消え、必中状態になった！(${_sh}ターン)【呪→必中】`);
        }
      } else {
        if (kind === "monster") {
          const _ct = scaledPotionTurns(statusTurns("confuse", { kind: "monster", blessed, target }));
          target.confusedTurns = (target.confusedTurns || 0) + _ct;
          ml.push(`${target.name}が混乱した！(${target.confusedTurns}ターン)${blessed ? "(強混乱)" : ""}`);
        }
        if (kind === "player") {
          if (!blockPlayerStatus(p, ml, { proofAbility: "confuse_proof", proofMsg: "混乱効果を受けたが防具が防いだ！(耐混乱)" })) {
            const _ct = scaledPotionTurns(statusTurns("confuse", { kind: "player", blessed }));
            if (applyPlayerConfusion(p, _ct, ml)) ml.push(`混乱した！(${p.confusedTurns}ターン)${blessed ? "(強混乱)" : ""}`);
          }
        }
      }
      break;
    case "sake": {
      const entity = kind === "player" ? p : target;
      if (!entity) break;
      const entityName = kind === "monster" ? target.name : "頭";
      if (!cursed && (kind === "monster" ? isStatusImmune(target, ml, target.name) : isStatusImmune(p, ml))) break;
      const result = applySakeEffect(entity, { kind, target, blessed, cursed, durationMultiplier: effectScale });
      if (cursed) {
        if (result.cleared.length > 0) {
          ml.push(kind === "player"
            ? `頭がスッキリした！${result.cleared.join("・")}が治った！【呪】`
            : `${entityName}がスッキリした！${result.cleared.join("・")}が治った！【呪】`);
        } else {
          ml.push(kind === "player" ? "頭がスッキリした！【呪】" : `${entityName}がスッキリした！【呪】`);
        }
        break;
      }
      if (result.status === "coma") {
        ml.push(kind === "player"
          ? `酩酊中にさらに酒を浴びて昏睡した！(${result.turns}ターン)酩酊は続いている。`
          : `${target.name}は酩酊中にさらに酒を浴びて昏睡した！(${result.turns}ターン)酩酊は続いている。`);
      } else if (result.status === "drunken") {
        ml.push(kind === "player"
          ? `酔いが回って酩酊状態になった！(${result.turns}ターン)${blessed ? "(祝福)" : ""}`
          : `${target.name}は酔いが回って酩酊状態になった！(${result.turns}ターン)${blessed ? "(祝福)" : ""}`);
      } else {
        ml.push(kind === "player"
          ? `酔い状態になった！(${result.turns}ターン)${blessed ? "(祝福)" : ""}`
          : `${target.name}は酔い状態になった！(${result.turns}ターン)${blessed ? "(祝福)" : ""}`);
      }
      break;
    }
    case "mana":
      if (kind === "player") {
        if (cursed) {
          const _st = applyPlayerSeal(p, ml, { proofMsg: "呪われた薬の封印を防具が防いだ！(耐封印)", durationMultiplier: effectScale });
          if (_st) ml.push(`魔力が封じられた！魔法封印${_st}ターン【呪】`);
        } else if (isMpRecoveryBlocked(p)) {
          ml.push(`MP回復禁止中のため回復できない！(残り${mpRecoveryBlockTurns(p)}ターン)`);
        } else {
          const add = Math.min(weakEffect ? scaledPotionAmount(val * blessAmountMul(blessed)) : Math.round(val * blessAmountMul(blessed)), (p.maxMp || 20) - (p.mp || 0));
          if (add <= 0) {
            const _maxMpGain = weakEffect ? 0.1 : blessed ? 2 : 1;
            p.maxMp = (p.maxMp || 20) + _maxMpGain;
            p.mp = (p.mp || 0) + _maxMpGain;
            ml.push(`MPが最大なので最大MP+${_maxMpGain}！${blessed ? "(祝福)" : ""}`);
          } else {
            p.mp = (p.mp || 0) + add;
            ml.push(`MPが${add}回復した！${blessed ? "(祝福)" : ""}`);
          }
        }
      }
      if (kind === "monster") {
        if (cursed) {
          // 呪い：封印（ボスは有限ターン）
          const _sealT = scaledPotionTurns(statusTurns("seal", { kind: "monster", target }));
          applyMonsterSeal(target, dg, p, ml, luFn, {
            sealedTurns: _sealT,
            message: `${target.name}は封印された！${isPermanentTurns(_sealT) ? "(永続)" : `(${_sealT}ターン)`}【呪→封印】`,
          });
        } else {
          // 通常/祝福：特技使用率100%
          if (weakDiscreteEffect()) {
            target.alwaysUseSpecial = true;
            ml.push(`${target.name}は魔力が高まり特技を必ず使うようになった！`);
          } else ml.push(`${target.name}はかすかな魔力を感じた。`);
        }
      }
      break;
    case "darkness":
      if (kind === "player") {
        if (cursed) {
          const _ms = scaledPotionTurns(statusTurns("monsterSense", { kind: "player" }));
          p.monsterSenseTurns = (p.monsterSenseTurns || 0) + _ms;
          ml.push(`呪われた薬！フロアのモンスターが感知できる！(${_ms}ターン)【呪→感知】`);
        } else {
          if (!blockPlayerStatus(p, ml, { proofAbility: "darkness_proof", proofMsg: "暗闇効果を受けたが防具が防いだ！(耐暗闇)" })) {
            const _dt = scaledPotionTurns(statusTurns("darkness", { kind: "player", blessed }));
            p.darknessTurns = (p.darknessTurns || 0) + _dt;
            ml.push(`暗闇に包まれた！視界が1マスになる！(${p.darknessTurns}ターン)${blessed ? "(祝福)" : ""}`);
          }
        }
      }
      if (kind === "monster") {
        if (cursed) {
          target.darknessTurns = 0;
          target.darkDir = null;
          ml.push(`${target.name}の暗闇が晴れた！【呪→解除】`);
        } else if (target.type === "guard") {
          ml.push(`${target.name}には暗闇が効かなかった！`);
        } else {
          if (!isStatusImmune(target, ml, target.name)) {
            const _dt = scaledPotionTurns(statusTurns("darkness", { kind: "monster", blessed, target }));
            if (applyMonsterDarkness(target, _dt, ml) > 0) {
              ml.push(`${target.name}は暗闇に包まれた！${isPermanentTurns(_dt) ? "(永続)" : `(${_dt}ターン)`}`);
            }
          }
        }
      }
      break;
    case "bewitch":
      if (kind === "player") {
        if (cursed) {
          if (weakEffect) {
            applyDamagedFoodTrapReveal(dg, DAMAGED_FOOD_REVEAL_TURNS + 1);
            ml.push("かすかな看破の力で、フロア全体の罠が短時間見えた！【呪→罠看破】");
          } else {
            revealAllFloorTraps(dg);
            ml.push("呪われた薬！フロアの罠が全て見えた！【呪→罠看破】");
          }
        } else {
          if (!blockPlayerStatus(p, ml, { proofAbility: "bewitch_proof", proofMsg: "幻惑効果を受けたが防具が防いだ！(耐惑わし)" })) {
            const _bt = scaledPotionTurns(statusTurns("bewitch", { kind: "player", blessed }));
            p.bewitchedTurns = (p.bewitchedTurns || 0) + _bt;
            ml.push(`幻惑された！周囲の見た目がおかしくなった！(${p.bewitchedTurns}ターン)${blessed ? "(祝福)" : ""}`);
          }
        }
      }
      if (kind === "monster") {
        if (cursed) {
          target.fleeingTurns = 0;
          ml.push(`${target.name}の幻惑が解けた！【呪→解除】`);
        } else {
          const _bt = scaledPotionTurns(statusTurns("bewitch", { kind: "monster", blessed, target }));
          if (applyMonsterBewitch(target, _bt, ml) > 0) {
            ml.push(`${target.name}は幻惑状態になり逃げ出した！${isPermanentTurns(_bt) ? "(永続)" : `(${_bt}ターン)`}`);
          }
        }
      }
      break;
    case "levelup":
      if (kind === "player") {
        if (cursed) {
          if (weakEffect && !weakDiscreteEffect()) {
            ml.push("わずかな呪いが頭上をかすめたが、転移するほどの力はなかった。");
            break;
          }
          applyFallImpactDamage(p, ml, "呪われたレベルアップで天井を突き破った衝撃で", "天井を突き破る衝撃！");
          if (p.hp > 0) {
            // 呪い：1階上へワープ（フラグ経由でGame.jsx側が処理）
            p._pendingWarpUp = true;
            ml.push("呪われたレベルアップの薬！天井を突き破って上の階へ飛ばされた！【呪】");
          } else {
            ml.push("呪われたレベルアップの薬！天井を突き破った衝撃で倒れた！【呪】");
          }
        } else if (weakEffect) {
          const exp = Math.max(1, Math.floor((p.nextExp || 1) * effectScale));
          p.exp += exp;
          ml.push(`わずかな知恵が付いた。経験値+${exp}`);
          luFn?.(p, ml);
        } else {
          const _times = blessed ? 2 : 1;
          for (let _i = 0; _i < _times; _i++) {
            p.exp = p.nextExp;
            if (luFn) luFn(p, ml);
          }
          if (!blessed) ml.push("レベルアップの薬を飲んだ！");
        }
      }
      if (kind === "monster") {
        if (cursed) {
          if (weakEffect && !weakDiscreteEffect()) {
            ml.push(`${target.name}はかすかな退化の気配を感じた。`);
            break;
          }
          monLevelDown(target, dg, ml);
        } else if (weakEffect) {
          if (weakDiscreteEffect()) monLevelUp(target, dg, ml);
          else ml.push(`${target.name}はかすかな成長の気配を感じた。`);
        } else {
          const _times2 = blessed ? 2 : 1;
          for (let _i = 0; _i < _times2; _i++) {
            monLevelUp(target, dg, ml);
          }
        }
      }
      break;
    case "seal":
      if (kind === "monster") {
        if (cursed) {
          // 呪い：特技使用率100%
          if (weakDiscreteEffect()) {
            target.alwaysUseSpecial = true;
            ml.push(`${target.name}の特技使用率が100%になった！【呪】`);
          } else ml.push(`${target.name}は一瞬だけ特技を使いたくなったが、すぐに元へ戻った。`);
        } else {
          applyMonsterSeal(target, dg, p, ml, luFn, {
            blessed,
            sealedTurns: scaledPotionTurns(statusTurns("seal", { kind: "monster", blessed, target })),
          });
          if (blessed && target.hp > 0 && dg.monsters?.includes(target)) {
            const _at = applyAttackSeal(target, { kind: "monster", target });
            ml.push(`さらに${target.name}は攻撃封印になった！(${_at}ターン)(祝福)`);
          }
        }
      }
      if (kind === "player") {
        if (cursed) {
          ml.push(`${curePlayerSealWithCursedPotion(p)}【呪→解封】`);
        } else {
          const _st = applyPlayerSeal(p, ml, { blessed, proofMsg: "封印効果を受けたが防具が防いだ！(耐封印)", durationMultiplier: effectScale });
          if (_st) {
            ml.push(`魔法が封印された！(${_st}ターン)${blessed ? "(祝福)" : ""}`);
            if (blessed) {
              const _at = applyAttackSeal(p, { kind: "player" });
              ml.push(`さらに攻撃が封印された！(${_at}ターン)`);
            }
          }
        }
      }
      break;
    case "luck": {
      const baseTurns = cursed
        ? LUCK_POTION_TURNS.cursed
        : blessed ? LUCK_POTION_TURNS.blessed : LUCK_POTION_TURNS.normal;
      const _turns = scaledPotionTurns(baseTurns);
      if (kind === "player") {
        if (cursed) {
          p.luckTurns = 0;
          p.unluckTurns = (p.unluckTurns || 0) + _turns;
          ml.push(`不運になった！敵がアイテムを落とさなくなる！(${_turns}ターン)【呪】`);
        } else {
          if (!weakEffect || weakDiscreteEffect()) {
            p.unluckTurns = 0;
            p.luckTurns = (p.luckTurns || 0) + _turns;
            ml.push(`幸運になった！敵を倒すたび追加ドロップ判定！(${_turns}ターン)${blessed ? "【祝福】" : ""}`);
          } else ml.push("かすかな幸運を感じたが、追加ドロップには結びつかなかった。");
        }
      }
      if (kind === "monster") {
        if (cursed) {
          if (weakEffect && !weakDiscreteEffect()) {
            ml.push(`${target.name}はかすかな不運を感じた。`);
            break;
          }
          target.dropExtraItem = false;
          target.dropItemsSuppressed = true;
          delete target.dropLuckTurns;
          delete target.dropNoItemTurns;
          ml.push(`${target.name}は不運になり、倒された時にアイテムを落とさなくなった！【呪】`);
        } else if (!weakEffect || weakDiscreteEffect()) {
          target.dropItemsSuppressed = false;
          target.dropExtraItem = true;
          delete target.dropLuckTurns;
          delete target.dropNoItemTurns;
          ml.push(`${target.name}は幸運になった！倒された時に追加ドロップ判定！${blessed ? "【祝福】" : ""}`);
        } else ml.push(`${target.name}はかすかな幸運を感じた。`);
      }
      break;
    }
    case "panacea": {
      if (kind === "player") {
        if (cursed) {
          const _poison = hasRingEffect(p, "antidote_ring")
            ? null
            : applyPlayerPoison(p, { atkLoss: weakEffect ? 0.1 : undefined, durationMultiplier: effectScale });
          const _sleep = scaledPotionTurns(statusTurns("sleep", { kind: "player" }));
          const _confuse = scaledPotionTurns(statusTurns("confuse", { kind: "player" }));
          const _slow = scaledPotionTurns(statusTurns("slow", { kind: "player" }));
          const _dark = scaledPotionTurns(statusTurns("darkness", { kind: "player" }));
          const _bewitch = scaledPotionTurns(statusTurns("bewitch", { kind: "player" }));
          const _seal = scaledPotionTurns(statusTurns("seal", { kind: "player" }));
          p.sleepTurns = (p.sleepTurns || 0) + _sleep;
          applyPlayerConfusion(p, _confuse, ml);
          p.slowTurns = (p.slowTurns || 0) + _slow;
          p.darknessTurns = (p.darknessTurns || 0) + _dark;
          p.bewitchedTurns = (p.bewitchedTurns || 0) + _bewitch;
          p.sealedTurns = (p.sealedTurns || 0) + _seal;
          ml.push(isYogurtImmune(p)
            ? "万能薬の呪い！眠り・鈍足・暗闇・幻惑・封印になった！毒・混乱は乳酸菌が防いだ！【呪】"
            : statusResultMessage(_poison, `万能薬の呪い！毒・眠り・混乱・鈍足・暗闇・幻惑・封印になった！${_poison ? `毒(${_poison.turns}ターン)` : ""}【呪】`));
        } else {
          const _hadDopingAftereffect = !weakEffect && (p.dopingAftereffectTurns || 0) > 0;
          if (_hadDopingAftereffect) {
            p.dopingAftereffectTurns = 0;
            if ((p.dopingTurns || 0) <= 0) p.dopingAftereffectPending = false;
          }
          let _wasStatus = false;
          if (weakEffect) {
            const weakCures = [
              [() => !!(p.poisoned || (p.poisonAtkLoss || 0) > 0), () => clearPlayerPoison(p)],
              [() => (p.sleepTurns || 0) > 0, () => { p.sleepTurns = 0; }],
              [() => (p.confusedTurns || 0) > 0, () => { p.confusedTurns = 0; }],
              [() => (p.slowTurns || 0) > 0, () => { p.slowTurns = 0; p.slowSkip = false; delete p.slowRingSkipsRemaining; }],
              [() => (p.darknessTurns || 0) > 0, () => { p.darknessTurns = 0; }],
              [() => (p.bewitchedTurns || 0) > 0, () => { p.bewitchedTurns = 0; }],
              [() => (p.sealedTurns || 0) > 0, () => { p.sealedTurns = 0; }],
              [() => !!(p.paralyzed || (p.paralyzeTurns || 0) > 0), () => { p.paralyzeTurns = 0; p.paralyzed = false; p.paralyzeHits = 0; p._paralyzeHp = null; }],
              [() => (p.frozenTurns || 0) > 0, () => { p.frozenTurns = 0; }],
              [() => (p.petrifiedTurns || 0) > 0, () => { p.petrifiedTurns = 0; }],
              [() => (p.immobileTurns || 0) > 0, () => { p.immobileTurns = 0; }],
              [() => (p.drunkTurns || 0) > 0, () => { p.drunkTurns = 0; }],
              [() => (p.drunkenTurns || 0) > 0, () => { p.drunkenTurns = 0; }],
              [() => (p.attackSealTurns || 0) > 0, () => { p.attackSealTurns = 0; }],
              [() => (p.defSoftenedTurns || 0) > 0, () => { p.defSoftenedTurns = 0; }],
              [() => (p.atkDebuffTurns || 0) > 0, () => { p.atkDebuffTurns = 0; }],
              [() => (p.defDebuffTurns || 0) > 0, () => { p.defDebuffTurns = 0; }],
              [() => (p.caswackTurns || 0) > 0, () => { p.caswackTurns = 0; }],
              [() => (p.hypnosisPending || 0) > 0, () => { p.hypnosisPending = 0; }],
              [() => (p.pacifistTurns || 0) > 0, () => { p.pacifistTurns = 0; }],
              [() => (p.oilyTurns || 0) > 0, () => { p.oilyTurns = 0; }],
              [() => (p.soakedTurns || 0) > 0, () => { p.soakedTurns = 0; }],
              [() => (p.vomitStunTurns || 0) > 0, () => { p.vomitStunTurns = 0; }],
              [() => (p.sleepInterruptedTurns || 0) > 0, () => { p.sleepInterruptedTurns = 0; }],
            ];
            const found = weakCures.find(([active]) => active());
            if (found) { found[1](); _wasStatus = true; }
          } else _wasStatus = clearStatusEffectsOnHpZero(p);
          const _dopingCuredMsg = _hadDopingAftereffect ? " ドーピングの副作用も消えた！" : "";
          if (blessed) {
          const _immune = scaledPotionTurns(statusTurns("statusImmune", { kind: "player" }));
            p.statusImmune = Math.max(p.statusImmune || 0, _immune);
            ml.push(`${wandUse ? "万能の杖の効果！" : "万能薬を飲んだ。"}${_wasStatus ? (weakEffect ? "状態異常が1つ治った！" : "全ての状態異常が治った！") : "状態異常はなかった。"}${_dopingCuredMsg}さらに状態異常免疫になった！(${_immune}ターン)【祝福】`);
          } else {
            ml.push(`${wandUse ? "万能の杖の効果！" : "万能薬を飲んだ。"}${_wasStatus ? (weakEffect ? "状態異常が1つ治った！" : "全ての状態異常が治った！") : "状態異常はなかった。"}${_dopingCuredMsg}`);
          }
        }
      } else if (kind === "monster") {
        if (cursed) {
          const _panaceaAilments = [];
          if (!blockLargeMonsterStatus(target, "poison", ml)) {
            startLargeMonsterStatusCooldown(target, "poison");
            target.poisoned = true;
            target.poisonedTurns = (target.poisonedTurns || 0) + scaledPotionTurns(statusTurns("poison", { kind: "monster", target }));
            if (!target.poisonHalfAtk && weakDiscreteEffect()) {
              target.poisonOrigAtk = target.atk;
              target.atk = Math.max(1, Math.floor(target.atk / 2));
              target.poisonHalfAtk = true;
            }
            _panaceaAilments.push("毒");
          }
          if (!blockLargeMonsterStatus(target, "sleep", ml)) {
            startLargeMonsterStatusCooldown(target, "sleep");
            target.sleepTurns = (target.sleepTurns || 0) + scaledPotionTurns(statusTurns("sleep", { kind: "monster", target }));
            _panaceaAilments.push("眠り");
          }
          if (!blockLargeMonsterStatus(target, "confuse", ml)) {
            startLargeMonsterStatusCooldown(target, "confuse");
            target.confusedTurns = (target.confusedTurns || 0) + scaledPotionTurns(statusTurns("confuse", { kind: "monster", target }));
            _panaceaAilments.push("混乱");
          }
          if (!blockLargeMonsterStatus(target, "slow", ml)) {
            startLargeMonsterStatusCooldown(target, "slow");
            target.slowTurns = (target.slowTurns || 0) + scaledPotionTurns(statusTurns("slow", { kind: "monster", target }));
            if (target.isBoss && target._preSlowSpeed === undefined) target._preSlowSpeed = target.speed;
            target.speed = Math.max(0.25, (target.speed || 1) * 0.5);
            if (target.isBoss) target.bossSlowTurns = (target.bossSlowTurns || 0) + scaledPotionTurns(statusTurns("bossSlow", { kind: "monster", target }));
            _panaceaAilments.push("鈍足");
          }
          const _panaceaDark = scaledPotionTurns(statusTurns("darkness", { kind: "monster", target }));
          if (applyMonsterDarkness(target, _panaceaDark, ml) > 0) _panaceaAilments.push("暗闇");
          const _panaceaBewitch = scaledPotionTurns(statusTurns("bewitch", { kind: "monster", target }));
          if (applyMonsterBewitch(target, _panaceaBewitch, ml) > 0) _panaceaAilments.push("幻惑");
          if (!blockLargeMonsterStatus(target, "seal", ml)) {
            applyMonsterSeal(target, dg, p, ml, luFn, {
              sealedTurns: scaledPotionTurns(statusTurns("seal", { kind: "monster", target })),
            });
            _panaceaAilments.push("封印");
          }
          ml.push(_panaceaAilments.length
            ? `${target.name}は万能薬の呪いで${_panaceaAilments.join("・")}になった！【呪】`
            : `${target.name}は状態異常耐性中で万能薬の呪いが効かなかった！`);
        } else {
          let _wasStatus = false;
          if (weakEffect) {
            const weakCures = [
              ["poisoned", () => !!(target.poisoned || (target.poisonedTurns || 0) > 0 || target.poisonHalfAtk), () => { target.poisoned = false; target.poisonedTurns = 0; delete target.sporePoisonKillerId; delete target.sporePoisonKillerName; if (target.poisonHalfAtk) { target.atk = target.poisonOrigAtk ?? target.atk; delete target.poisonHalfAtk; delete target.poisonOrigAtk; } }],
              ["poisonArrowDamageHalves", () => (target.poisonArrowDamageHalves || 0) > 0, () => { delete target.poisonArrowDamageHalves; delete target.poisonArrowDamageTurns; }],
              ["sleepTurns", () => (target.sleepTurns || 0) > 0, () => { target.sleepTurns = 0; }],
              ["confusedTurns", () => (target.confusedTurns || 0) > 0, () => { target.confusedTurns = 0; }],
              ["slowTurns", () => (target.slowTurns || 0) > 0 || (target.bossSlowTurns || 0) > 0 || target._preSlowSpeed !== undefined, () => { target.slowTurns = 0; target.bossSlowTurns = 0; }],
              ["darknessTurns", () => (target.darknessTurns || 0) > 0, () => { target.darknessTurns = 0; target.darkDir = null; }],
              ["fleeingTurns", () => (target.fleeingTurns || 0) > 0, () => { target.fleeingTurns = 0; }],
              ["sealedTurns", () => !!(target.sealed || (target.sealedTurns || 0) > 0), () => { target.sealed = false; target.sealedTurns = 0; }],
              ["paralyzeTurns", () => !!(target.paralyzed || (target.paralyzeTurns || 0) > 0), () => { target.paralyzed = false; target.paralyzeTurns = 0; target.paralyzeHits = 0; target._paralyzeHp = null; }],
              ["frozenTurns", () => (target.frozenTurns || 0) > 0, () => { target.frozenTurns = 0; }],
              ["petrifiedTurns", () => (target.petrifiedTurns || 0) > 0, () => { target.petrifiedTurns = 0; }],
              ["immobileTurns", () => (target.immobileTurns || 0) > 0, () => { target.immobileTurns = 0; }],
              ["drunkTurns", () => (target.drunkTurns || 0) > 0, () => { target.drunkTurns = 0; }],
              ["drunkenTurns", () => (target.drunkenTurns || 0) > 0, () => { target.drunkenTurns = 0; }],
              ["knockdownTurns", () => (target.knockdownTurns || 0) > 0, () => { target.knockdownTurns = 0; }],
              ["caswackTurns", () => (target.caswackTurns || 0) > 0, () => { target.caswackTurns = 0; }],
              ["oilyTurns", () => (target.oilyTurns || 0) > 0, () => { target.oilyTurns = 0; }],
              ["soakedTurns", () => (target.soakedTurns || 0) > 0, () => { target.soakedTurns = 0; }],
            ];
            const [key, , clear] = weakCures.find(([, active]) => active()) || [];
            if (key) {
              clear();
              if (key === "slowTurns") { target.speed = target._preSlowSpeed || target.baseSpeed || 1; delete target._preSlowSpeed; }
              _wasStatus = true;
            }
          } else _wasStatus = clearStatusEffectsOnHpZero(target);
          if (blessed) {
          const _immune = scaledPotionTurns(statusTurns("statusImmune", { kind: "monster", target }));
            target.statusImmune = Math.max(target.statusImmune || 0, _immune);
          }
          const cureMessage = _wasStatus
            ? `${target.name}の状態異常が${weakEffect ? "1つ" : "全て"}治った！`
            : `${target.name}に治す状態異常はなかった。`;
          ml.push(`${cureMessage}${blessed ? `状態異常免疫(${target.statusImmune}ターン)！` : ""}`);
        }
      }
      break;
    }
    case "milk": {
      if (kind === "player") {
        const maxValue = Number(p.maxHunger ?? 100);
        const maxHunger = Number.isFinite(maxValue) ? Math.max(1, maxValue) : 100;
        const hunger = Math.floor(Math.max(0, Number(p.hunger) || 0));
        const baseDelta = cursed ? -15 : blessed ? 30 : 15;
        const _delta = weakEffect ? Math.max(1, Math.floor(Math.abs(baseDelta) * effectScale)) * Math.sign(baseDelta) : baseDelta;
        if (hunger > maxHunger) {
          const loss = Math.max(10, Math.floor(maxHunger * 0.25));
          applyPlayerVomit(p, ml, { hungerLoss: loss, causePrefix: "お腹いっぱいのところに牛乳を浴びて、" });
          if (cursed) {
            if (hasRingEffect(p, "antidote_ring")) {
              ml.push("牛乳でお腹を壊したが、防具が毒を防いだ！");
            } else {
              const _poison = applyPlayerPoison(p, { atkLoss: weakEffect ? 0.1 : undefined, durationMultiplier: effectScale, sourceName: kind === "player" ? killerMon?.name || null : null });
              ml.push(statusResultMessage(_poison, `牛乳でお腹を壊した！毒状態(${_poison.turns}ターン)になった！【呪】`));
            }
          }
        } else {
          if (cursed) {
            p.hunger = Math.max(0, hunger + _delta);
            if (p.hunger > 0) delete p._hungerDmgStarted;
            if (hasRingEffect(p, "antidote_ring")) {
              ml.push(`牛乳でお腹を壊したが、防具が毒を防いだ！満腹度${_delta}`);
            } else {
              const _poison = applyPlayerPoison(p, { atkLoss: weakEffect ? 0.1 : undefined, durationMultiplier: effectScale, sourceName: kind === "player" ? killerMon?.name || null : null });
              ml.push(statusResultMessage(_poison, `牛乳でお腹を壊した！毒状態(${_poison.turns}ターン)になった！満腹度${_delta}【呪】`));
            }
          } else {
            const added = addFoodHunger(p, _delta);
            ml.push(`牛乳を飲んだ。満腹度+${added}${blessed ? "【祝福】" : ""}`);
          }
        }
      } else if (kind === "monster" && cursed) {
        if (isStatusImmune(target, ml, target.name) || blockLargeMonsterStatus(target, "poison", ml)) {
          ml.push(`${target.name}は牛乳でお腹を壊したが、毒への耐性で毒にならなかった！`);
        } else {
          startLargeMonsterStatusCooldown(target, "poison");
          target.poisoned = true;
          target.poisonedTurns = (target.poisonedTurns || 0) + scaledPotionTurns(statusTurns("poison", { kind: "monster", target }));
          if (!target.poisonHalfAtk && weakDiscreteEffect()) {
            target.poisonOrigAtk = target.atk;
            target.atk = Math.max(1, Math.floor(target.atk / 2));
            target.poisonHalfAtk = true;
          }
          ml.push(`${target.name}は牛乳でお腹を壊し、毒になった！`);
        }
      }
      break;
    }
    case "doping": {
      if (cursed && isStatusImmune(kind === "player" ? p : target, ml, kind === "monster" ? target.name : null)) break;
      const _active = scaledPotionTurns(DOPING_POTION_TURNS.active);
      const _after = scaledPotionTurns(DOPING_POTION_TURNS.aftereffect);
      if (kind === "player") {
        if (cursed) {
          p.dopingTurns = 0;
          p.dopingAftereffectTurns = (p.dopingAftereffectTurns || 0) + _after;
          p.dopingAftereffectPending = false;
          ml.push(`ドーピングコンソメスープの呪い！攻撃力と防御力が半減した！(${_after}ターン)【呪】`);
        } else {
          p.dopingTurns = (p.dopingTurns || 0) + _active;
          p.dopingAftereffectTurns = 0;
          p.dopingAftereffectPending = !blessed;
          ml.push(`攻撃力と防御力が2倍になった！(${_active}ターン)${blessed ? "副作用なし【祝福】" : "効果後に副作用が出る"}`);
        }
      } else if (kind === "monster") {
        target.dopingTurns = cursed ? 0 : (target.dopingTurns || 0) + _active;
        target.dopingAftereffectTurns = cursed ? (target.dopingAftereffectTurns || 0) + _after : 0;
        target.dopingAftereffectPending = !blessed && !cursed;
        applyMonsterDopingStats(target, cursed ? 0.5 : 2);
        ml.push(`${target.name}の攻防が${cursed ? "半減" : "2倍"}になった！`);
      }
      break;
    }
    default:
      /* 未登録の effect が渡された場合は警告 (items.js ITEMS への追加を忘れずに) */
      console.warn(`[applyPotionEffect] 未登録の effect: "${eff}" — applyPotionEffect の switch に case を追加してください`);
  }
  if (kind === "monster") {
    if (Number.isFinite(_beforeMonsterHp) && target.hp > _beforeMonsterHp) {
      calmShopkeeperIfFullyHealed(target, dg, p, ml);
    } else if (Number.isFinite(_beforeMonsterHp) && target.hp < _beforeMonsterHp && target.hp > 0) {
      if (target.type === "shopkeeper") {
        if (killerMon) beginNpcRetaliation(target, killerMon, ml);
        else if (p) markShopkeeperHostileToPlayer(target, dg, p, ml);
      }
    } else if (target.type === "shopkeeper" && target.hp > 0) {
      const isHarmfulStatus = (!cursed && ["sleep", "slow", "confuse", "darkness", "bewitch", "seal", "paralyze", "sake", "poison", "fire"].includes(eff)) ||
        (cursed && ["power", "levelup", "doping", "panacea", "heal", "heal_big", "superheal"].includes(eff));
      if (isHarmfulStatus) {
        if (killerMon) beginNpcRetaliation(target, killerMon, ml);
        else if (p) markShopkeeperHostileToPlayer(target, dg, p, ml);
      }
    }
  }
}

/** 投擲で食料が命中した時、プレイヤーは食事として処理し、食べた時と同じ効果を命中対象へ適用する。 */
function applyFoodLuckToMonster(target, ml) {
  target.dropItemsSuppressed = false;
  target.dropExtraGold = true;
  delete target.dropLuckTurns;
  delete target.dropNoItemTurns;
  ml.push(`${target.name}は幸運になった！倒された時に金貨を落とす判定！`);
}

export function applyFoodEffectsOnHit(item, kind, target, dg, p, ml, luFn, killerMon = null, { skipHunger = false, skipInnate = false } = {}) {
  if (item?.type !== "food") return false;
  const entity = kind === "player" ? p : target;
  if (!entity || entity.hp <= 0) return false;

  const effectMultiplier = foodEffectMultiplier(item);
  const isIceCream = item.iceCream && !item.yabai && !item.rotten && !item.burnt;
  const isDamagedIceCream = item.iceCream && !item.yabai && effectMultiplier < 1;
  if (kind === "player" && !skipHunger) {
    const maxValue = Number(p.maxHunger ?? 100);
    const maxHunger = Number.isFinite(maxValue) ? Math.max(1, maxValue) : 100;
    const hunger = Math.floor(Math.max(0, Number(p.hunger) || 0));
    if (hunger >= maxHunger) {
      const loss = Math.max(10, Math.floor(maxHunger * 0.25));
      applyPlayerVomit(p, ml, { hungerLoss: loss, causePrefix: "お腹いっぱいのところに食べ物が当たり、" });
    } else {
      const amount = isIceCream ? 15 : foodHungerAmount(item, getBlessMultiplier(item));
      const gained = addFoodHunger(p, amount);
      ml.push(`食べ物が当たって食べてしまった。(満腹度+${gained})`);
    }
    if (isIceCream) {
      applyIceCreamEffect(p, "player", ml, { name: "アイスクリーム", hungerAlreadyApplied: true });
      return true;
    }
  }

  if (isDamagedIceCream && !skipInnate) {
    applyIceCreamEffect(entity, kind, ml, { name: "アイスクリーム", hungerAlreadyApplied: true, effectMultiplier });
  }

  const hasPotionEffects = Array.isArray(item?.potionEffects) && item.potionEffects.length > 0;
  if ((!item.effect && !hasPotionEffects && !isDamagedIceCream) || item.yabai || isIceCream) return false;

  const applyPotion = (effect, value = 0, cursed = false, blessed = false) =>
    applyPotionEffect(effect, value, kind, target, dg, p, ml, luFn, blessed, cursed, killerMon, false, false, effectMultiplier);
  const foodTier = foodEffectTier(item);
  if (!skipInnate) applyInnateFoodEffectOnHit(item, kind, target, dg, p, ml, luFn, foodTier, effectMultiplier);

  const weak = effectMultiplier < 1;
  const scaled = (amount, minimum = 1) => Math.max(minimum, Math.floor(amount * effectMultiplier));
  const weakDiscrete = () => !weak || Math.random() < effectMultiplier;
  for (const effect of item.potionEffects || []) {
    switch (effect) {
      case "heal":
      case "superheal": {
        const baseHeal = rng(10, 25);
        const heal = weak ? scaled(baseHeal) : baseHeal;
        const maxHp = kind === "player" ? (p.maxHp || 0) : (target.maxHp || 0);
        const gained = Math.min(heal, Math.max(0, maxHp - entity.hp));
        if (gained > 0) {
          entity.hp += gained;
          ml.push(kind === "player" ? `回復効果でHP+${gained}` : `${target.name}は回復効果でHP+${gained}回復した！`);
          pushHealAnim(entity.x, entity.y);
        }
        break;
      }
      case "poison":
      case "c_heal":
      case "c_superheal":
      case "c_milk": {
        if (kind === "player") {
          if (hasRingEffect(p, "antidote_ring")) {
            ml.push("毒が混じっていたが指輪が毒を消した！");
          } else {
            const poison = applyPlayerPoison(p, { atkLoss: weak ? 0.1 : undefined, durationMultiplier: effectMultiplier, sourceName: kind === "player" ? killerMon?.name || null : null });
            ml.push(statusResultMessage(poison, `毒が混じっていた！毒状態(${poison.turns}ターン)になった！${poison.atkLoss > 0 ? "攻撃力が下がった！" : ""}`));
          }
        } else if (!blockLargeMonsterStatus(target, "poison", ml) && !isStatusImmune(target, ml, target.name)) {
          startLargeMonsterStatusCooldown(target, "poison");
          const turns = Math.max(1, Math.floor(statusTurns("poison", { kind: "monster", target }) * effectMultiplier));
          target.poisoned = true;
          target.poisonedTurns = (target.poisonedTurns || 0) + turns;
          let atkReduced = !!target.poisonHalfAtk;
          if (!target.poisonHalfAtk && weakDiscrete()) {
            target.poisonOrigAtk = target.atk;
            target.atk = Math.max(1, Math.floor((target.atk || 1) / 2));
            target.poisonHalfAtk = true;
            atkReduced = true;
          }
          ml.push(`${target.name}は毒状態になった！(${turns}ターン)${atkReduced ? "攻撃力が半減した！" : ""}`);
        }
        break;
      }
      case "c_poison":
        if (kind === "player" && (!weak || weakDiscrete())) {
          if (p.poisoned || (p.poisonAtkLoss || 0) > 0) {
            clearPlayerPoison(p);
            ml.push("解毒成分が！毒が消えた！攻撃力も回復！");
          } else ml.push("解毒成分が入っていたが毒ではなかった。");
        } else if (kind === "monster" && (!weak || weakDiscrete()) &&
            (target.poisoned || (target.poisonedTurns || 0) > 0 || target.poisonHalfAtk || (target.poisonArrowDamageHalves || 0) > 0)) {
          target.poisoned = false;
          target.poisonedTurns = 0;
          delete target.sporePoisonKillerId;
          delete target.sporePoisonKillerName;
          if (target.poisonHalfAtk) {
            target.atk = target.poisonOrigAtk ?? target.atk;
            delete target.poisonHalfAtk;
            delete target.poisonOrigAtk;
          }
          delete target.poisonArrowDamageHalves;
          delete target.poisonArrowDamageTurns;
          ml.push(`${target.name}の毒が消え、攻撃力が戻った！`);
        } else ml.push(weak
          ? `${kind === "player" ? "弱い解毒成分" : `${target.name}に弱い解毒成分`}は届かなかった。`
          : kind === "player" ? "解毒成分が入っていたが毒ではなかった。" : `${target.name}は毒にかかっていない。`);
        break;
      case "sleep":
        applyPotion("sleep");
        break;
      case "power":
        applyPotion("power", 2);
        break;
      case "mana":
        if (kind === "player") {
          if (isMpRecoveryBlocked(p)) {
            ml.push(`MP回復禁止中のため魔力効果は発揮されなかった！(残り${mpRecoveryBlockTurns(p)}ターン)`);
          } else {
            const baseGain = Math.min(10, Math.max(0, (p.maxMp || 0) - (p.mp || 0)));
            const gain = weak ? Math.min(scaled(baseGain), Math.max(0, (p.maxMp || 0) - (p.mp || 0))) : baseGain;
            p.mp = (p.mp || 0) + gain;
            if (gain > 0) ml.push(`魔力効果でMP+${gain}`);
          }
        } else {
          if (weakDiscrete()) {
            target.alwaysUseSpecial = true;
            ml.push(`${target.name}は魔力が高まり特技を必ず使うようになった！`);
          } else ml.push(`${target.name}はかすかな魔力を感じた。`);
        }
        break;
      case "confuse":
        applyPotion("confuse");
        break;
      case "sake":
        applyPotion("sake");
        break;
      case "sake_blessed":
        applyPotion("sake", 0, false, true);
        break;
      case "slow":
        applyPotion("slow");
        break;
      case "darkness":
        applyPotion("darkness");
        break;
      case "bewitch":
        applyPotion("bewitch");
        break;
      case "paralyze":
        applyPotion("paralyze");
        break;
      case "c_sleep":
        applyPotion("sleep", 0, true);
        break;
      case "c_power":
        applyPotion("power", 2, true);
        break;
      case "c_mana":
        applyPotion("mana", 0, true);
        break;
      case "c_confuse":
        applyPotion("confuse", 0, true);
        break;
      case "c_slow":
        applyPotion("slow", 0, true);
        break;
      case "c_darkness":
        applyPotion("darkness", 0, true);
        break;
      case "c_bewitch":
        applyPotion("bewitch", 0, true);
        break;
      case "c_paralyze":
        applyPotion("paralyze", 0, true);
        break;
      case "levelup":
        if (kind === "player") {
          const baseExp = rng(5, 10 + p.level * 3);
          const exp = weak ? scaled(baseExp) : baseExp;
          p.exp += exp;
          ml.push(`知恵が付いた。経験値+${exp}`);
          luFn?.(p, ml);
        } else if (weakDiscrete()) monLevelUp(target, dg, ml);
        else ml.push(`${target.name}はかすかな知恵を感じたが、変化はなかった。`);
        break;
      case "c_levelup":
        {
          const loss = weak ? Math.max(0.1, 2 * effectMultiplier) : 2;
          if (kind === "monster") adjustMonsterPermanentStat(entity, "atk", -loss);
          else entity.atk = Math.max(1, (entity.atk || 1) - loss);
          ml.push(kind === "player" ? `退化成分が！攻撃力-${loss}...` : `${target.name}の攻撃力が下がった！`);
        }
        break;
      case "seal":
        applyPotion("seal");
        break;
      case "c_seal":
        if (kind === "player" && (!weak || weakDiscrete())) {
          if ((p.sealedTurns || 0) > 0) {
            p.sealedTurns = 0;
            ml.push("解封成分が！魔法封印が解けた！");
          } else ml.push("解封成分が入っていたが、封印はかかっていなかった。");
        } else if (kind === "monster" && (!weak || weakDiscrete())) {
          target.sealed = false;
          target.sealedTurns = 0;
          ml.push(`${target.name}の封印が解けた！`);
        } else ml.push("弱い解封成分だったが、封印は解けなかった。");
        break;
      case "luck":
        if (kind === "player") {
          const ranges = [[30, 70], [80, 150], [180, 320], [350, 550], [600, 900], [850, 1200]];
          const range = ranges[foodTier];
          const baseGold = rng(range[0], range[1]);
          const gold = weak ? scaled(baseGold) : baseGold;
          p.gold = (p.gold || 0) + gold;
          ml.push(`幸運だ！${gold}ゴールドを見つけた。`);
        } else if (weakDiscrete()) applyFoodLuckToMonster(target, ml);
        else ml.push(`${target.name}はかすかな幸運を感じた。`);
        break;
      case "c_luck":
        applyPotion("luck", LUCK_POTION_TURNS.cursed, true);
        break;
      case "panacea":
        applyPotion("panacea");
        break;
      case "c_panacea":
        applyPotion("panacea", 0, true);
        break;
      case "milk":
        break;
      case "doping":
        applyPotion("doping", 50);
        break;
      case "c_doping":
        applyPotion("doping", 50, true);
        break;
      default:
        break;
    }
  }
  return true;
}

/** 通常は毒・混乱を両方治療し、傷んだヨーグルト食料は1状態だけ治療する。 */
export function applyYogurtFoodEffect(player, messages, effectMultiplier = 1) {
  if (!player || player.hp <= 0) return;
  const turns = Math.max(1, Math.floor(100 * effectMultiplier));
  player.yogurtImmuneTurns = (player.yogurtImmuneTurns || 0) + turns;
  let curedPoison = false;
  if (player.poisoned || (player.poisonAtkLoss || 0) > 0) {
    clearPlayerPoison(player);
    curedPoison = true;
    messages.push("乳酸菌が毒を中和した！");
  }
  if ((!curedPoison || effectMultiplier >= 1) && (player.confusedTurns || 0) > 0) {
    player.confusedTurns = 0;
    messages.push("乳酸菌が混乱を鎮めた！");
  }
  messages.push(`乳酸菌パワーで毒・混乱を寄せ付けない！(${turns}ターン)`);
}

export function applyInnateFoodEffectOnHit(item, kind, target, dg, p, ml, luFn, foodTier, effectMultiplier = 1) {
  const entity = kind === "player" ? p : target;
  const healRange = [[12, 18], [24, 32], [37, 45], [50, 60], [63, 73], [76, 86]][foodTier];
  const weak = effectMultiplier < 1;
  const scaledAmount = (amount) => Math.max(1, Math.floor(amount * effectMultiplier));
  const weakDiscreteEffect = () => !weak || Math.random() < effectMultiplier;
  const heal = (amount, label) => {
    const gained = Math.min(amount, Math.max(0, (entity.maxHp || 0) - entity.hp));
    entity.hp += gained;
    ml.push(gained > 0 ? `${label}HP+${gained}` : `${label}HPは満タンだ。`);
    if (gained > 0) pushHealAnim(entity.x, entity.y);
  };

  switch (item.effect) {
    case "heal_food": {
      const amount = rng(healRange[0], healRange[1]);
      heal(weak ? scaledAmount(amount) : amount, kind === "player" ? "体が温まり" : `${target.name}は体が温まり`);
      break;
    }
    case "power_food": {
      const amount = weak ? (foodTier >= 5 ? 0.2 : 0.1) : (foodTier >= 5 ? 2 : 1);
      if (kind === "monster") adjustMonsterPermanentStat(entity, "atk", amount);
      else entity.atk = (entity.atk || 0) + amount;
      const amountLabel = weak ? amount.toFixed(1) : String(amount);
      ml.push(kind === "player" ? `力が湧いてきた！攻撃力+${amountLabel}` : `${target.name}の攻撃力が${amountLabel}上がった！`);
      break;
    }
    case "speed_food": {
      const turns = weak ? scaledAmount(5 + foodTier * 4) : 5 + foodTier * 4;
      if (kind === "player") {
        if ((p.sleepTurns || 0) > 0) { p.sleepTurns = 0; ml.push("目が覚めた！"); }
        grantPlayerHaste(p, turns);
        ml.push(`体が軽くなった！${hasteDurationLabel(p, turns)}行動できる！`);
      } else {
        const currentMultiplier = (target.foodHasteTurns || 0) > 0 ? (target.foodHasteMultiplier || 2) : 1;
        target.foodHasteMultiplier = currentMultiplier < 2 ? 2 : 3;
        target.foodHasteTurns = (target.foodHasteTurns || 0) + turns;
        if ((target.sleepTurns || 0) > 0) target.sleepTurns = 0;
        ml.push(`${target.name}の体が軽くなった！(${turns}ターン)`);
      }
      break;
    }
    case "def_food": {
      const amount = weak ? (foodTier >= 5 ? 0.2 : 0.1) : (foodTier >= 5 ? 2 : 1);
      if (kind === "monster") adjustMonsterPermanentStat(entity, "def", amount);
      else entity.def = (entity.def || 0) + amount;
      const amountLabel = weak ? amount.toFixed(1) : String(amount);
      ml.push(kind === "player" ? `体が頑丈になった！防御力+${amountLabel}` : `${target.name}の防御力が${amountLabel}上がった！`);
      break;
    }
    case "vitality_food": {
      if (weak && !weakDiscreteEffect()) {
        ml.push(kind === "player" ? "わずかに生命力を感じたが、最大HPは変わらなかった。" : `${target.name}はわずかに生命力を感じたが、最大HPは変わらなかった。`);
        break;
      }
      const amount = weak ? 1 : foodTier + 1;
      if (kind === "player") {
        p.hp += adjustPlayerBaseMaxHp(p, amount);
      } else {
        target.maxHp = (target.maxHp || target.hp || 1) + amount;
        target.hp += amount;
      }
      ml.push(kind === "player" ? `生命力が増した！最大HP+${amount}` : `${target.name}の最大HPが${amount}上がった！`);
      break;
    }
    case "exp_food":
      if (kind === "player") {
        const percent = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6][foodTier];
        const exp = Math.max(1, Math.floor((p.nextExp || 1) * percent * effectMultiplier));
        p.exp += exp;
        ml.push(`知恵が付いた。経験値+${exp}`);
        luFn?.(p, ml);
      } else if (weak) {
        if (weakDiscreteEffect()) monLevelUp(target, dg, ml);
        else ml.push(`${target.name}はかすかな知恵を感じたが、変化はなかった。`);
      } else monLevelUp(target, dg, ml);
      break;
    case "luck_food":
      if (kind === "player") {
        const ranges = [[30, 70], [80, 150], [180, 320], [350, 550], [600, 900], [850, 1200]];
        const [min, max] = ranges[foodTier];
        const gold = scaledAmount(rng(min, max));
        p.gold = (p.gold || 0) + gold;
        ml.push(`幸運だ！${gold}ゴールドを見つけた。`);
      } else if (weak) {
        if (weakDiscreteEffect()) applyFoodLuckToMonster(target, ml);
        else ml.push(`${target.name}はかすかな幸運を感じた。`);
      } else applyFoodLuckToMonster(target, ml);
      break;
    case "reveal_food":
      if (kind === "player") {
        if (weak) {
          applyDamagedFoodMapReveal(dg, DAMAGED_FOOD_REVEAL_TURNS + 1);
          applyDamagedFoodTrapReveal(dg, DAMAGED_FOOD_REVEAL_TURNS + 1);
          ml.push("目が少し冴え、フロア全体が短時間見えた！");
        } else {
          for (let y = 0; y < (dg.explored || []).length; y++) {
            for (let x = 0; x < (dg.explored[y] || []).length; x++) dg.explored[y][x] = true;
          }
          revealAllFloorTraps(dg);
          ml.push("目が冴えてフロア全体が見えた！");
        }
      } else ml.push(`${target.name}にはフロアを見通す力が働かなかった。`);
      break;
    case "antidote_food": {
      const cured = [];
      const hasSleep = (entity.sleepTurns || 0) > 0;
      const hasParalysis = kind === "player"
        ? (p.paralyzeTurns || 0) > 0
        : (target.paralyzed || (target.paralyzeTurns || 0) > 0);
      const hasPoison = kind === "player"
        ? (p.poisoned || (p.poisonAtkLoss || 0) > 0)
        : (target.poisoned || (target.poisonedTurns || 0) > 0 || target.poisonHalfAtk || (target.poisonArrowDamageHalves || 0) > 0);
      const cureOne = weak ? [hasSleep, hasParalysis, hasPoison].filter(Boolean).slice(0, 1) : null;
      if (hasSleep && (!weak || cureOne[0] === hasSleep)) { entity.sleepTurns = 0; cured.push("睡眠"); }
      if (hasParalysis && (!weak || (!hasSleep && cureOne[0] === hasParalysis))) {
        if (kind === "player") {
          p.paralyzeTurns = 0; p.paralyzed = false; p.paralyzeHits = 0; p._paralyzeHp = null;
        } else {
          target.paralyzed = false;
          target.paralyzeTurns = 0;
          target._paralyzeHp = null;
          target.paralyzeHits = 0;
        }
        cured.push("金縛り");
      }
      if (hasPoison && (!weak || (!hasSleep && !hasParalysis && cureOne[0] === hasPoison))) {
        if (kind === "player") clearPlayerPoison(p);
        else {
          target.poisoned = false;
          target.poisonedTurns = 0;
          delete target.sporePoisonKillerId;
          delete target.sporePoisonKillerName;
          if (target.poisonHalfAtk) {
            target.atk = target.poisonOrigAtk ?? target.atk;
            delete target.poisonHalfAtk;
            delete target.poisonOrigAtk;
          }
          delete target.poisonArrowDamageHalves;
          delete target.poisonArrowDamageTurns;
        }
        cured.push("毒");
      }
      const range = [[3, 6], [5, 9], [7, 12], [10, 16], [13, 20], [16, 25]][foodTier];
      const amount = weak ? scaledAmount(rng(range[0], range[1])) : rng(range[0], range[1]);
      const gained = Math.min(amount, Math.max(0, (entity.maxHp || 0) - entity.hp));
      entity.hp += gained;
      ml.push(`${cured.length ? `状態異常が消えた！(${cured.join("・")}) ` : ""}${kind === "player" ? `体の調子が良くなった。HP+${gained}` : `${target.name}の体の調子が良くなった。HP+${gained}`}`);
      if (gained > 0) pushHealAnim(entity.x, entity.y);
      break;
    }
    case "satiate_food":
      ml.push(weak ? "少し腹持ちが良い。" : "とても腹持ちが良い！");
      break;
    case "mp_food":
      if (kind === "player") {
        if (isMpRecoveryBlocked(p)) {
          ml.push(`魔力が湧いてきたが、MP回復禁止中のため効果がない！(残り${mpRecoveryBlockTurns(p)}ターン)`);
        } else {
          const ranges = [[2, 6], [5, 9], [8, 13], [11, 16], [15, 20], [21, 28]][foodTier];
          const amount = weak ? scaledAmount(rng(ranges[0], ranges[1])) : rng(ranges[0], ranges[1]);
          const gained = Math.min(amount, Math.max(0, (p.maxMp || 0) - (p.mp || 0)));
          p.mp = Math.min(p.maxMp || 0, (p.mp || 0) + amount);
          ml.push(gained > 0 ? `魔力が湧いてきた！MP+${gained}` : "魔力が湧いてきたが、MPは既に満タンだ。");
        }
      } else if (weak) {
        if (weakDiscreteEffect()) {
          target.alwaysUseSpecial = true;
          ml.push(`${target.name}は魔力が高まり特技を必ず使うようになった！`);
        } else ml.push(`${target.name}はかすかな魔力を感じた。`);
      } else {
        target.alwaysUseSpecial = true;
        ml.push(`${target.name}は魔力が高まり特技を必ず使うようになった！`);
      }
      break;
    default:
      break;
  }
}

export const POTION_FOOD_PREFIX = {
  // 通常/祝福
  heal:      "回復の",
  superheal: "回復の",
  poison:   "猛毒の",
  fire:     "焼いた",  // special-cased
  sleep:    "睡眠の",
  power:    "強化の",
  confuse:  "混乱の",
  mana:     "魔力の",
  slow:     "鈍足の",
  darkness: "暗闇の",
  bewitch:  "幻惑の",
  paralyze: "金縛りの",
  levelup:  "経験の",
  seal:     "封魔の",
  luck:     "幸運の",
  panacea:  "万能の",
  milk:     "ミルク風味の",
  sake:     "酒乱の",
  sake_blessed: "酒乱の",
  doping:   "ドーピングコンソメの",
  // 呪い（食べた時の効果が反転）
  c_heal:      "猛毒の",
  c_superheal: "猛毒の",
  c_poison:   "解毒の",
  // c_fire = 通常と同じ（焼いた、special-cased）
  c_sleep:    "覚醒の",
  c_power:    "弱化の",
  c_mana:     "封印の",
  c_confuse:  "必中の",
  c_slow:     "加速の",
  c_darkness: "感知の",
  c_bewitch:   "看破の",
  c_paralyze:  "予防の",
  c_levelup:   "退化の",
  c_seal:      "解封の",
  c_luck:      "不運の",
  c_panacea:   "疫病の",
  c_milk:      "猛毒の",
  c_doping:    "衰弱の",
};

/** 生の食料を調理済みにする共通ヘルパー（cooked/tile/sizeLabel を更新） */
const _RAW_TO_COOK_SZ = new Map([
  ["極小の","一口"],["小さい","小盛り"],["普通の","普通の"],
  ["大きい","大盛り"],["特大","特盛り"],["超特大","爆盛り"],
]);
export function cookFoodMeta(item) {
  item.cooked = true;
  item.tile = 66;
  if (item.sizeLabel !== undefined) {
    const cl = _RAW_TO_COOK_SZ.get(item.sizeLabel);
    if (cl !== undefined) item.sizeLabel = cl;
  }
}

/** 食料を加熱する。腐敗は元に戻し、焦げた食料はヤバイ化する。 */
export function burnFoodItem(item, ml) {
  if (item.yabai) { return false; }
  if (item.rotten) {
    const before = item.name;
    restoreFoodDamage(item);
    ml.push(`${before}を焦がして腐敗を取り除いた！`);
    return "restored";
  }
  if (item.burnt) {
    _upgradeToYabai(item);
    ml.push(`${item.name}になった！`);
    return "yabai";
  }
  _prepareFoodDamage(item);
  item.value = _foodValueForDamagedState(item, "burnt");
  item.name = _foodStateName(item, "焦げた");
  item.value = Math.max(1, Math.floor(item.value * 0.6));
  item.burnt = true;
  ml.push(`${item.name}になった！`);
  return true;
}

export function crumbleYabaiFood(item, cause, ml, nameFn = null) {
  if (item?.type !== "food" || !item.yabai || isItemProtected(item)) return false;
  ml?.push(`${resolveItemName(item, nameFn)}が${cause}で崩れて消滅した！`);
  return true;
}

export function crumbleFloorYabaiFood(item, cause, dg, p, ml, nameFn = null) {
  if (!crumbleYabaiFood(item, cause, ml, nameFn)) return false;
  removeFloorItem(dg, item);
  chargeShopItem(item, dg, ml, p);
  return true;
}

export function applyPotionToItem(eff, val, item, dg, ml, cursed = false, dnFn = null, blessed = false, p = null) {
  const _dn = dnFn ? dnFn(item) : resolveItemName(item);
  if (isItemProtected(item)) {
    ml.push(`${_dn}は加護の力で守られた！`);
    return;
  }
  /* 薬液で変化・消滅する品がひとくいばこなら、変化の代わりに出現する。 */
  const _wouldChange = (() => {
    if ((eff === "water" || eff === "fire") && item.type === "food" && item.yabai) return true;
    if (item.iceCream && (eff === "water" || eff === "fire")) return true;
    if (item.type === "pot" && item.potEffect === "gunpowder" && eff === "fire") return true;
    if (item.type === "spellbook") return eff === "fire" || !!item.spell;
    if (item.type === "scroll") return eff === "fire" || item.effect !== "blank";
    if (item.type !== "food") return false;
    if (eff === "fire") return true;
    const _foodEff = (eff === "heal_big" || eff === "superheal") ? "heal" : eff;
    if (_foodEff === "sake") return !(item.potionEffects || []).includes(blessed ? "sake_blessed" : "sake");
    if (_foodEff === "milk" && !cursed) return !(item.potionEffects || []).includes("milk");
    const key = cursed ? `c_${_foodEff}` : _foodEff;
    return !!POTION_FOOD_PREFIX[key] && !(item.potionEffects || []).includes(key);
  })();
  if (_wouldChange && revealHitokuibakoOnItemChange(dg, item, p, ml, { nameFn: dnFn })) return "hitokuibako";
  if ((eff === "water" || eff === "fire") && crumbleYabaiFood(item, eff === "water" ? "水" : "炎", ml, dnFn)) return "burn";
  if (item.iceCream && (eff === "water" || eff === "fire")) {
    ml.push(`${_dn}が${eff === "water" ? "水" : "炎"}の影響で溶けて消滅した！`);
    return "burn";
  }
  /* 火薬壺は炎で誘爆 */
  if (item.type === "pot" && item.potEffect === "gunpowder" && eff === "fire") return "gunpowder_explode";
  if (item.type === "spellbook") {
    if (eff === "fire") {
      ml.push(`魔法書「${_dn}」が燃えてなくなった！`);
      return "burn";
    }
    if (item.spell) {
      const oldName = _dn; /* 名前変更前に取得 */
      item.name = "白紙の魔法書";
      item.spell = null;
      item.desc = "魔法が消えてしまった。魔法の筆(5回分)で好きな魔法書に変えられる。\n呪い：効果なし。";
      ml.push(`魔法書「${oldName}」の文字が消えた！→白紙の魔法書`);
      return "changed";
    } else {
      ml.push("白紙の魔法書だ。これ以上変化しない。");
    }
    return;
  }
  if (item.type === "scroll") {
    if (eff === "fire") {
      ml.push(`巻物「${_dn}」が炎で燃えてなくなった！`);
      return "burn";
    }
    if (item.effect !== "blank") {
      const oldName = _dn; /* 名前変更前に取得 */
      item.name = "白紙の巻物";
      item.effect = "blank";
      item.desc = "何も書かれていない。魔法の筆で書き込める。\n呪い：効果なし。";
      ml.push(`巻物「${oldName}」の文字が消えた！→白紙の巻物`);
      return "changed";
    } else {
      ml.push("白紙の巻物だ。これ以上変化しない。");
    }
    return;
  }
  if (item.type !== "food") return;
  if (!item.potionEffects) item.potionEffects = [];
  // 大回復薬・超回復薬は食べ物への効果を回復薬と同じにする
  const _foodEff = (eff === "heal_big" || eff === "superheal") ? "heal" : eff;
  if (_foodEff !== eff) eff = _foodEff;
  if (eff === "fire") {
    // 呪いでも通常でも同じ（焼き調理）
    if (item.rotten) {
      burnFoodItem(item, ml);
      return "changed";
    }
    if (!item.cooked) {
      item.value = item.value * 2;
      if (Number.isFinite(item._foodOriginalValue)) item._foodOriginalValue *= 2;
      cookFoodMeta(item);
      item.name = "焼いた" + item.name;
      ml.push(`${item.name}になった！`);
    } else {
      burnFoodItem(item, ml);
    }
    return;
  }
  /* 酒を食料にかけると、祝福時の持続時間も食べた時まで保持する。呪いでも食べると酔う。 */
  if (eff === "sake") {
    const key = blessed ? "sake_blessed" : "sake";
    const pf = POTION_FOOD_PREFIX[key];
    if (item.potionEffects.includes(key)) {
      ml.push(`${item.name}は既に${pf}効果を持っている。`);
      return;
    }
    item.potionEffects.push(key);
    item.name = pf + item.name;
    item.value = Math.max(1, Math.floor(item.value * 0.8));
    ml.push(`${item.name}になった！`);
    return;
  }
  /* 牛乳は調味料と同じく通常・祝福で食料の大きさを1.3倍にする。 */
  if (eff === "milk" && !cursed) {
    const key = "milk";
    if (item.potionEffects.includes(key)) {
      ml.push(`${item.name}は既にミルク風味だ。`);
      return;
    }
    item.potionEffects.push(key);
    item.name = POTION_FOOD_PREFIX[key] + item.name;
    item.value = Math.max(1, Math.floor(item.value * 1.3));
    ml.push(`${item.name}になった！(大きさ1.3倍)`);
    return;
  }
  /* 幸運の薬は通常・祝福とも既存の「幸運の食べ物」効果にする。 */
  const key = cursed ? `c_${eff}` : eff;
  const pf = POTION_FOOD_PREFIX[key];
  if (!pf) return;
  if (item.potionEffects.includes(key)) {
    ml.push(`${item.name}は既に${pf}効果を持っている。`);
    return;
  }
  item.potionEffects.push(key);
  item.name = pf + item.name;
  item.value = Math.max(1, Math.floor(item.value * 0.8));
  ml.push(`${item.name}になった！`);
}

export function splashPotion(dg, cx, cy, eff, val, p, ml, luFn, blessed = false, cursed = false, dnFn = null, killerMon = null) {
  ml.push("瓶が割れて中身が飛び散った！");
  pushSplashAnim(cx, cy, "#88ccff");
  const _largeStatusTargets = new Set();
  const _largeSoakedTargets = new Set();
  const shielded = new Set();
  const _largeStatusKey = (!cursed || eff === "sake") ? POTION_MONSTER_STATUS_KEYS[eff] : null;
  const tiles = [];
  for (let dy2 = -1; dy2 <= 1; dy2++)
    for (let dx2 = -1; dx2 <= 1; dx2++) {
      const tx = cx + dx2, ty = cy + dy2;
      if (tx >= 0 && tx < MW && ty >= 0 && ty < MH &&
          ((dg.map[ty][tx] !== T.WALL && dg.map[ty][tx] !== T.BWALL) || monsterBodySize(monsterAt(dg, tx, ty)) > 1))
        tiles.push({ x:tx, y:ty });
    }
  const _otherMons = killerMon ? (dg.monsters || []).filter((mon) => mon !== killerMon) : [];
  for (const { x, y } of tiles) {
    /* 炎・毒、または呪われた回復薬のダメージはガチャマシーンを壊す。 */
    const _gachaPotionDamage = (!cursed && (eff === "fire" || eff === "poison")) ||
      (cursed && ["heal", "heal_big", "superheal"].includes(eff));
    if (_gachaPotionDamage) {
      const _gacha = dg.gachaMachines?.find((machine) => machine.x === x && machine.y === y);
      if (_gacha) breakGachaMachine(_gacha, dg, ml, p, dnFn);
    }
    const mon = monsterAt(dg, x, y);
    if (mon && !shielded.has(mon) && consumeBarrier(mon, ml)) shielded.add(mon);
    if (mon && !shielded.has(mon)) {
      withParalysisHit(mon, ml, () => {
      const _duplicateLargeStatusTile = _largeStatusKey && monsterBodySize(mon) > 1 && _largeStatusTargets.has(mon);
      if (!_duplicateLargeStatusTile || eff === "poison") {
        if (_largeStatusKey && monsterBodySize(mon) > 1) _largeStatusTargets.add(mon);
        applyPotionEffect(eff, val, "monster", mon, dg, p, ml, luFn, blessed, cursed, killerMon, true, !!_duplicateLargeStatusTile);
      }
      if (eff === "water") {
        const _largeSoakedTarget = monsterBodySize(mon) > 1;
        if (!_largeSoakedTarget || !_largeSoakedTargets.has(mon)) {
          if (_largeSoakedTarget) _largeSoakedTargets.add(mon);
          applySoakedStatusToMonster(mon, ml);
        }
      }
      });
    }
    if (p && x === p.x && y === p.y) {
      if (!shielded.has(p) && consumeBarrier(p, ml)) shielded.add(p);
      if (!shielded.has(p)) {
        applyPotionEffect(eff, val, "player", p, dg, p, ml, luFn, blessed, cursed, killerMon);
        if (eff === "water") applySoakedStatus(p, ml);
      }
    }
    if (eff === "water") {
      const entity = mon || (p && x === p.x && y === p.y ? p : null);
      washOilyFromWater(dg, x, y, shielded.has(entity) ? null : entity, ml);
    }
    const trap = dg.traps.find(t => t.x === x && t.y === y);
    if (trap) {
      if (!trap.permanent) {
        removeTrap(dg, trap, ml, { message: `${trap.name}は薬液で壊れた！`, p });
      }
      trap.revealed = true;
      trackTrap(trap);
    }
    const _splPc = dg.pentacles?.find(pc => pc.x === x && pc.y === y);
    if (_splPc) {
      dg.pentacles = dg.pentacles.filter(pc => pc !== _splPc);
      ml.push(`${_splPc.name}が薬液で消えた！`);
    }
    /* 作動済み時限爆弾を薬液で消火 */
    if (dg.pendingBombs?.length > 0) {
      const _pbI = dg.pendingBombs.findIndex(pb => pb.x === x && pb.y === y);
      if (_pbI >= 0) {
        dg.pendingBombs.splice(_pbI, 1);
        ml.push("時限爆弾の罠が薬液で消火された！");
      }
    }
    const it = itemAt(dg, x, y);
    if (it) {
      const br = applyPotionToItem(eff, val, it, dg, ml, cursed, dnFn, blessed, p);
      if (br === "burn") {
        removeFloorItem(dg, it);
        chargeShopItem(it, dg, ml, p);
      } else if (br === "changed") {
        chargeShopItem(it, dg, ml, p);
      } else if (br === "gunpowder_explode") {
        removeFloorItem(dg, it);
        doGunpowderExplosion(x, y, dg, p, ml, luFn, resolveItemName(it, dnFn));
      }
    }
  }
  if (killerMon && (killerMon.hp ?? 0) > 0 && dg.monsters?.includes(killerMon)) {
    const killed = _otherMons.filter((mon) => (mon.hp ?? 0) <= 0 || !dg.monsters.includes(mon)).length;
    for (let i = 0; i < killed; i++) monLevelUp(killerMon, dg, ml);
  }
}

function applyWaterToCreatures(dg, cx, cy, p, ml, luFn, blessed, cursed, dnFn = null) {
  const shielded = new Set();
  for (let dy2 = -1; dy2 <= 1; dy2++) {
    for (let dx2 = -1; dx2 <= 1; dx2++) {
      const tx = cx + dx2, ty = cy + dy2;
      if (tx < 0 || tx >= MW || ty < 0 || ty >= MH) continue;
      if (dg.map[ty]?.[tx] === T.WALL || dg.map[ty]?.[tx] === T.BWALL) continue;
      const mon = monsterAt(dg, tx, ty);
      if (mon && !shielded.has(mon) && consumeBarrier(mon, ml)) shielded.add(mon);
      if (mon && !shielded.has(mon)) {
        withParalysisHit(mon, ml, () => {
          applyPotionEffect("water", WATER_BOTTLE.value, "monster", mon, dg, p, ml, luFn, blessed, cursed);
          applySoakedStatusToMonster(mon, ml);
        });
      }
      if (p && tx === p.x && ty === p.y) {
        if (!shielded.has(p) && consumeBarrier(p, ml)) shielded.add(p);
        if (!shielded.has(p)) {
          applyPotionEffect("water", WATER_BOTTLE.value, "player", p, dg, p, ml, luFn, blessed, cursed);
          applySoakedStatus(p, ml);
        }
      }
      const entity = mon || (p && tx === p.x && ty === p.y ? p : null);
      washOilyFromWater(dg, tx, ty, shielded.has(entity) ? null : entity, ml);
    }
  }
}

function washOilyFromWater(dg, x, y, entity, ml) {
  let washed = false;
  if ((entity?.oilyTurns || 0) > 0) {
    entity.oilyTurns = 0;
    washed = true;
  }
  if (dg.oilyTiles?.some((tile) => tile.x === x && tile.y === y)) {
    dg.oilyTiles = dg.oilyTiles.filter((tile) => tile.x !== x || tile.y !== y);
    washed = true;
  }
  if (washed) ml.push("水で油が流れた！");
}

/* 通常の水は薬と同じ3×3の共通飛散処理を行う。ヤバイ食料は崩れ、腐敗・焦げ状態は維持する。
   祝福・呪いの水は着弾点のアイテム1つだけを祝呪し、生き物への水効果は3×3に飛散する。 */
export function applyWaterSplash(dg, cx, cy, blessed, cursed, ml, p = null, luFn = null, dnFn = null) {
  if (!blessed && !cursed) {
    splashPotion(dg, cx, cy, "water", WATER_BOTTLE.value, p, ml, luFn, false, false, dnFn);
    return;
  }
  ml.push("瓶が割れた！");
  pushSplashAnim(cx, cy, blessed ? "#aaddff" : "#aa88ff");
  const it = itemAt(dg, cx, cy);
  if (!it) {
    if (!monsterAt(dg, cx, cy) && !(p && p.x === cx && p.y === cy)) ml.push("着弾点にアイテムがなかった…");
  } else if (isItemProtected(it)) {
    ml.push(`${resolveItemName(it, dnFn)}は加護の力で水から守られた！`);
  } else if (it._hitokuibako && (
    (it.type === "food" && it.yabai) || it.iceCream
    || (it.type === "pot" && (blessed || (it.capacity ?? 1) > 0 || potOccupancyCount(it) > 0))
  ) && revealHitokuibakoOnItemChange(dg, it, p, ml, { x: cx, y: cy, nameFn: dnFn })) {
    /* 祝福/呪いの水で変化する代わりに出現した。 */
  } else if (crumbleFloorYabaiFood(it, "水", dg, p, ml, dnFn)) {
    /* 水の影響を受けた道具は消滅済み。 */
  } else if (it.iceCream) {
    removeFloorItem(dg, it);
    chargeShopItem(it, dg, ml, p);
    ml.push(`${resolveItemName(it, dnFn)}が水の影響で溶けて消滅した！`);
  } else if (it.type === "pot") {
    if (blessed) {
      it.capacity = (it.capacity ?? 1) + 1;
      ml.push(`${resolveItemName(it)}が祝福の水を浴びた！(容量+1 → ${it.capacity})【祝】`);
    } else if (cursed) {
      const result = reducePotCapacity(it, 1, dg, p, ml, dnFn);
      if (!result.broken && !result.hitokuibako) {
        ml.push(`${resolveItemName(it)}が呪いの水を浴びた！(容量-1 → ${it.capacity})【呪】`);
      }
    }
  } else if (it.type !== "gold" && it.type !== "gold_nugget" && it.type !== "arrow") {
    if (blessed) {
      it.blessed = true; it.cursed = false; it.bcKnown = true;
      ml.push(`${resolveItemName(it)}が祝福の水を浴びた！【祝】`);
    } else if (cursed) {
      it.cursed = true; it.blessed = false; it.bcKnown = true;
      ml.push(`${resolveItemName(it)}が呪いの水を浴びた！【呪】`);
    }
  }
  applyWaterToCreatures(dg, cx, cy, p, ml, luFn, blessed, cursed, dnFn);
}

export const SPRING_EJECT_CHANCE = 0.25;

export function makeSpringEjectedItem(rngFn = Math.random) {
  const totalWeight = SPRING_EJECT_CANDIDATES.reduce((s, c) => s + c.weight, 0);
  let roll = rngFn() * totalWeight;
  let chosenName = SPRING_EJECT_CANDIDATES[SPRING_EJECT_CANDIDATES.length - 1].name;
  for (const c of SPRING_EJECT_CANDIDATES) {
    if (roll < c.weight) {
      chosenName = c.name;
      break;
    }
    roll -= c.weight;
  }
  const template =
    ITEMS.find(i => i.name === chosenName) ||
    WANDS.find(w => w.name === chosenName) ||
    SPELLBOOKS.find(sb => sb.name === chosenName);
  const item = { ...template, id: uid() };
  if (item.type === "pen") item.charges = penInitialCharges(item);
  else if (item.type === "wand") item.charges = rollGeneratedWandCharges(item);
  return item;
}

function _drySpring(spr, dg, ml, pl = null, { frozen = false, releasedTargets } = {}) {
  if (!spr || !dg) return false;
  dg.springs = (dg.springs || []).filter(s => s !== spr);
  const items = spr.contents || [];
  if (items.length > 0) {
    ml?.push(frozen ? "泉から中のアイテムが飛び出した！" : "泉が干上がった！中のアイテムが飛び出した！");
    const _ft = new Set();
    for (const _ci of items) {
      placeItemAt(dg, spr.x, spr.y, _ci, ml, _ft);
      releasedTargets?.add(_ci);
    }
  }
  /* 保持されていたモンスターも、他の干上がり経路と同じく放出する */
  releaseConfinedMonstersFromPot(spr, dg, spr.x, spr.y, pl, ml, releasedTargets);
  if (!frozen && items.length === 0) {
    ml?.push("泉は干上がってしまった...");
  }
  return true;
}

/**
 * 泉を1回分使用する（飲む・浸す・消滅アイテム投入など）。
 * 残り容量を1減らし、満杯状態や容量超過なら泉を干上がらせる。
 * @returns {boolean} 干上がった場合 true
 */
export function consumeSpringCapacity(spr, dg, ml, pl = null) {
  if (!spr) return false;
  spr.contents = spr.contents || [];
  if (spr.capacity == null) spr.capacity = DEFAULT_SPRING_CAPACITY;
  const capBefore = spr.capacity;
  const wasFull = spr.contents.length >= capBefore;
  spr.capacity = Math.max(0, capBefore - 1);
  const overflowed = wasFull || spr.contents.length > spr.capacity;
  if (dg && overflowed) {
    _drySpring(spr, dg, ml, pl);
    return true;
  }
  return false;
}

export function soakItemIntoSpring(spr, item, ml, dg = null, dnFn = null, pl = null, opts = {}) {
  const _dn = (it) => dnFn ? dnFn(it) : resolveItemName(it);
  const rngFn = opts.rngFn || Math.random;
  const allowWish = opts.allowWish === true;
  spr.contents = spr.contents || [];
  if (spr.capacity == null) spr.capacity = DEFAULT_SPRING_CAPACITY;
  let consumedCapacity = false;
  let wishTriggered = false;
  let itemEjected = null;

  /* 泉で変化・消滅するはずだったひとくいばこは、変化の代わりに出現する。
     変化せず泉に収まる物（白紙・通常の指輪・永久不錆の装備等）は化けたまま収納される。
     確率変化（武器の特殊変化・呪い指輪）は、実際に変化が起きる場合だけ出現する。 */
  if (item?._hitokuibako) {
    const _permanent = hasAbility(item, "no_degrade");
    const _specialWeapon = item.type === "weapon"
      && ["ロングソード", "カタナ", "短剣", "バトルアクス", "戦神の斧"].includes(item.name);
    let _wouldChange = false;
    if (item.type === "food" && item.yabai) _wouldChange = !isItemProtected(item);
    else if (item.iceCream) _wouldChange = !isItemProtected(item);
    else if (item.type === "gold" || item.type === "gold_nugget" || item.type === "bottle") _wouldChange = true;
    else if (item.type === "weapon" || item.type === "armor") {
      if (!_permanent) _wouldChange = true;
      else if (_specialWeapon) {
        const _chance = (item.name === "バトルアクス" || item.name === "戦神の斧") ? 0.50 : 0.05;
        _wouldChange = Math.random() < _chance;
      }
    }
    else if (item.type === "scroll") _wouldChange = item.effect !== "blank" && !isItemProtected(item);
    else if (item.type === "spellbook") _wouldChange = !!item.spell && !isItemProtected(item);
    else if (item.type === "pot" && item.potEffect === "gunpowder") _wouldChange = !isItemProtected(item);
    if (_wouldChange) {
      const _res = revealHitokuibakoOnItemChange(dg, item, pl, ml, { x: spr.x, y: spr.y, nameFn: dnFn });
      if (_res === "identified") {
        spr.contents.push(item);
        const overflowed = spr.contents.length > spr.capacity;
        if (dg && overflowed) _drySpring(spr, dg, ml, pl);
        return { wish: false, dried: dg ? overflowed : false, itemEjected: null, hitokuibako: true };
      }
      return { wish: false, dried: false, itemEjected: null, hitokuibako: true };
    }
  }

  if (crumbleYabaiFood(item, "泉の水", ml, dnFn)) {
    if (dg) chargeShopItem(item, dg, ml, pl);
    consumedCapacity = true;
  } else if (item.iceCream) {
    if (isItemProtected(item)) {
      ml.push(`${_dn(item)}は加護の力で守られた！`);
      spr.contents.push(item);
    } else {
      ml.push(`${_dn(item)}が泉に落ちて溶けて消滅した！`);
      consumedCapacity = true;
    }
  } else if (item.type === "gold") {
    const coinValue = Math.max(0, Number(item.value) || 0);
    consumedCapacity = true;
    if (allowWish && rollWishChance("gold_coin", rngFn, coinValue)) {
      ml.push(`${_dn(item)}が泉の底へ吸い込まれると、泉が神秘的な光を放ち始めた！`);
      ml.push("「何を願う？」");
      wishTriggered = true;
    } else {
      ml.push(`${_dn(item)}は泉の底へ吸い込まれて消えた…`);
      const ejectChance = goldCoinEjectChance(coinValue);
      if (rngFn() < ejectChance) {
        const ejected = makeSpringEjectedItem(rngFn);
        if (dg) {
          const _eft = new Set();
          placeItemAt(dg, spr.x, spr.y, ejected, ml, _eft, 0, pl, spr.x, spr.y, false, true);
        }
        ml.push(`泉から${_dn(ejected)}が飛び出してきた！`);
        itemEjected = ejected;
      }
    }
  } else if (item.type === "gold_nugget") {
    consumedCapacity = true;
    if (allowWish && !item.isFake && rollWishChance("gold_nugget", rngFn)) {
      ml.push(`${_dn(item)}が泉の底へ吸い込まれると、眩い光が泉全体から溢れ出した！`);
      ml.push("「何を願う？」");
      wishTriggered = true;
    } else {
      ml.push(item.isFake ? `${_dn(item)}は泉の底へ吸い込まれて消えた…何も起こらなかった。` : `${_dn(item)}は泉の底へ吸い込まれて静かに消えた…`);
    }
  } else if (item.type === "bottle") {
    const wb = { ...WATER_BOTTLE, id:uid() };
    if (item.blessed) { wb.blessed = true; wb.bcKnown = true; }
    else if (item.cursed) { wb.cursed = true; wb.bcKnown = true; }
    const _wbSuffix = item.blessed ? "【祝】" : item.cursed ? "【呪】" : "";
    ml.push(_dn(item) + "が泉に落ちて水になった！" + _wbSuffix);
    maybeDisguiseGeneratedItem(wb, dg, pl);
    spr.contents.push(wb);
  } else if (item.type === "weapon") {
    const _wNote = item.cursed ? " 呪いは解けなかった！" : "";
    /* 特殊変化：ロングソード→エクスカリバー(5%)、短剣→猫の爪(5%)、バトルアクス/戦神の斧→ゴールデンアクス(20%) */
    if (item.name === "ロングソード" && Math.random() < 0.05) {
      const _oldPlus = item.plus || 0;
      const _oldAbs = [...new Set([...(item.abilities || []), ...(item.ability ? [item.ability] : [])])].filter(Boolean);
      Object.assign(item, { ...EXCALIBUR_T, id: item.id, plus: Math.max(0, _oldPlus) });
      const _newAbs = [...new Set([..._oldAbs, EXCALIBUR_T.ability])];
      item.abilities = _newAbs; item.ability = _newAbs[0];
      ml.push("ロングソードが泉の中で聖なる光を放ち...エクスカリバーに変化した！" + _wNote);
    } else if (item.name === "カタナ" && Math.random() < 0.05) {
      const _oldPlus = item.plus || 0;
      const _oldAbs = [...new Set([...(item.abilities || []), ...(item.ability ? [item.ability] : [])])].filter(Boolean);
      Object.assign(item, { ...MURAMASA_T, id: item.id, plus: Math.max(0, _oldPlus) });
      const _newAbs = [...new Set([..._oldAbs, MURAMASA_T.ability])];
      item.abilities = _newAbs; item.ability = _newAbs[0];
      ml.push("カタナが泉の中で不気味な妖気を放ち...妖刀村正に変化した！" + _wNote);
    } else if (item.name === "短剣" && Math.random() < 0.05) {
      const _oldPlus = item.plus || 0;
      const _oldAbs = [...new Set([...(item.abilities || []), ...(item.ability ? [item.ability] : [])])].filter(Boolean);
      Object.assign(item, { ...CAT_CLAW_T, id: item.id, plus: Math.max(0, _oldPlus) });
      const _newAbs = [...new Set([..._oldAbs, CAT_CLAW_T.ability])];
      item.abilities = _newAbs; item.ability = _newAbs[0];
      ml.push("短剣が泉の中で鋭い輝きを放ち...猫の爪に変化した！" + _wNote);
    } else if (item.name === "バトルアクス" || item.name === "戦神の斧") {
      const _rAxe = Math.random();
      if (_rAxe < 0.20) {
        const _oldName = item.name;
        const _oldPlus = item.plus || 0;
        const _oldAbs = [...new Set([...(item.abilities || []), ...(item.ability ? [item.ability] : [])])].filter(Boolean);
        Object.assign(item, { ...GOLDEN_AXE_T, id: item.id, plus: Math.max(0, _oldPlus) });
        const _newAbs = [...new Set([..._oldAbs, GOLDEN_AXE_T.ability])];
        item.abilities = _newAbs; item.ability = _newAbs[0];
        ml.push(_oldName + "が泉の中で黄金の輝きを放ち...ゴールデンアクスに変化した！" + _wNote);
      } else if (_rAxe < 0.50) {
        const _oldName = item.name;
        const _oldPlus = item.plus || 0;
        const _oldAbs = [...new Set([...(item.abilities || []), ...(item.ability ? [item.ability] : [])])].filter(Boolean);
        Object.assign(item, { ...SILVER_AXE_T, id: item.id, plus: Math.max(0, _oldPlus) });
        const _newAbs = [...new Set([..._oldAbs, SILVER_AXE_T.ability])];
        item.abilities = _newAbs; item.ability = _newAbs[0];
        ml.push(_oldName + "が泉の中で白銀の輝きを放ち...シルバーアクスに変化した！" + _wNote);
      } else {
        const _guard = consumeItemDegradeProtection(item);
        if (_guard) {
          const _guardMsg = _guard.kind === "permanent"
            ? "金でできているので錆びなかった！"
            : `油膜が錆を防いだ！(残り${_guard.remaining}回)${_guard.remaining === 0 ? " 油膜の能力が消えた！" : ""}`;
          ml.push(`${item.name}が水に浸かったが${_guardMsg}${_wNote}`);
        } else {
          const _op = item.plus || 0;
          item.plus = _op - 1;
          ml.push(`${item.name}が水に浸かり...錆びてしまった！${formatEquipmentPlusChange(item, _op, item.plus)}${_wNote}`);
        }
      }
    } else {
      const _guard = consumeItemDegradeProtection(item);
      if (_guard) {
        const _guardMsg = _guard.kind === "permanent"
          ? "金でできているので錆びなかった！"
          : `油膜が錆を防いだ！(残り${_guard.remaining}回)${_guard.remaining === 0 ? " 油膜の能力が消えた！" : ""}`;
        ml.push(_dn(item) + "が泉に落ちたが" + _guardMsg + _wNote);
      } else {
        const _op = item.plus || 0;
        item.plus = _op - 1;
        ml.push(_dn(item) + "が泉に落ちた...錆びた！" + formatEquipmentPlusChange(item, _op, item.plus) + _wNote);
      }
    }
    spr.contents.push(item);
  } else if (item.type === "armor") {
    const _aNote = item.cursed ? " 呪いは解けなかった！" : "";
    const _guard = consumeItemDegradeProtection(item);
    if (_guard) {
      const _guardMsg = _guard.kind === "permanent"
        ? "金でできているので錆びなかった！"
        : `油膜が錆を防いだ！(残り${_guard.remaining}回)${_guard.remaining === 0 ? " 油膜の能力が消えた！" : ""}`;
      ml.push(_dn(item) + "が泉に落ちたが" + _guardMsg + _aNote);
    } else {
      const _op = item.plus || 0;
      item.plus = _op - 1;
      ml.push(_dn(item) + "が泉に落ちた...錆びた！" + formatEquipmentPlusChange(item, _op, item.plus) + _aNote);
    }
    spr.contents.push(item);
  } else if (item.type === "scroll") {
    const _curseNote = item.cursed ? "呪いは解けなかった！" : "";
    if (item.effect !== "blank" && isItemProtected(item)) {
      ml.push(`${_dn(item)}は加護の力で守られた！${_curseNote}`);
    } else if (item.effect !== "blank") {
      const oldName = _dn(item); /* 名前変更前に取得 */
      item.name = "白紙の巻物";
      item.effect = "blank";
      item.desc = "何も書かれていない。魔法の筆で書き込める。\n呪い：効果なし。";
      ml.push(`巻物「${oldName}」が泉に落ちた...文字が消えた！${_curseNote}`);
    } else {
      ml.push(`白紙の巻物が泉に落ちた。${_curseNote}`);
    }
    spr.contents.push(item);
  } else if (item.type === "spellbook") {
    const _curseNote = item.cursed ? "呪いは解けなかった！" : "";
    if (item.spell && isItemProtected(item)) {
      ml.push(`${_dn(item)}は加護の力で守られた！${_curseNote}`);
    } else if (item.spell) {
      const oldName = _dn(item); /* 名前変更前に取得 */
      item.name = "白紙の魔法書";
      item.spell = null;
      item.desc = "魔法が消えてしまった。魔法の筆(5回分)で好きな魔法書に変えられる。\n呪い：効果なし。";
      ml.push(`魔法書「${oldName}」が泉に落ちた...文字が消えた！${_curseNote}`);
    } else {
      ml.push(`白紙の魔法書が泉に落ちた。${_curseNote}`);
    }
    spr.contents.push(item);
  } else if (item.type === "ring") {
    if (item.cursed && Math.random() < 0.05) {
      const _oldPlus = item.plus || 0;
      const _oldName = item.name;
      Object.assign(item, { ...NIEBELUNG_RING_T, id: item.id, plus: _oldPlus, cursed: false, bcKnown: true });
      ml.push(`${_oldName}が水底の黄金と共鳴し...ニーベルングの指輪に変化した！呪いが浄化された！`);
    } else {
      ml.push(_dn(item) + "が泉に落ちた。" + (item.cursed ? "呪いは解けなかった！" : ""));
    }
    spr.contents.push(item);
  } else if (item.type === "pot" && item.potEffect === "gunpowder") {
    if (isItemProtected(item)) {
      ml.push(`${_dn(item)}は加護の力で守られた！${item.cursed ? "呪いは解けなかった！" : ""}`);
      spr.contents.push(item);
    } else {
    /* 火薬壺を泉に浸す/投げ入れると保存の壺に変化（中身保持） */
    const _savedContents = item.contents || [];
    const _preserveTpl = POTS.find(pp => pp.potEffect === "none");
    const _origCap = item.capacity;
    Object.assign(item, { name: _preserveTpl.name, potEffect: _preserveTpl.potEffect,
      capacity: Math.max(_origCap, _savedContents.length),
      desc: _preserveTpl.desc, tile: _preserveTpl.tile, sellPrice: _preserveTpl.sellPrice });
    item.contents = _savedContents;
    ml.push(`火薬壺が泉に浸され、保存の壺に変化した！中身は保たれている。${item.cursed ? "呪いは解けなかった！" : ""}`);
    spr.contents.push(item);
    }
  } else {
    const _elseNote = item.cursed ? "呪いは解けなかった！" : "";
    ml.push(_dn(item) + "が泉に落ちた。" + _elseNote);
    spr.contents.push(item);
  }
  /* 消滅した投入物（金貨・金塊・アイス等）の分も容量を減らし、容量超過時に干上がらせる */
  if (wishTriggered) {
    /* 願い成功時は泉が干上がり、キャンセル時に通常の容量消費を適用する。 */
    return { wish: true, dried: false, itemEjected: null };
  }
  if (consumedCapacity) {
    const dried = consumeSpringCapacity(spr, dg, ml, pl);
    return { wish: false, dried, itemEjected };
  }
  const overflowed = spr.contents.length > spr.capacity;
  if (dg && overflowed) {
    _drySpring(spr, dg, ml, pl);
  }

  return { wish: false, dried: dg ? overflowed : false, itemEjected };
}

function soakItem(item) {
  /* 水没時のアイテム劣化：巻物→白紙の巻物、魔法書→白紙の魔法書 */
  if (item.type === "scroll") return { ...item, effect: "blank", name: "白紙の巻物" };
  if (item.type === "spellbook") { const { spell, ...rest } = item; return { ...rest, name: "白紙の魔法書" }; }
  return item;
}

export function placeItemAt(dg, tx, ty, item, ml, ft, dep = 0, p = null, _ox = null, _oy = null, _fromPortal = false, _avoidOriginSpring = false) {
  const _isBigbox = isBigboxEntity(item);
  if (dep === 0 && !_isBigbox) maybeDisguiseGeneratedItem(item, dg, p);
  if (item?._ephemeralTrapTrigger) return false;
  /* 帯電毛玉は所持品または箱・壺の中にだけ存在できる。破壊・散乱などで
     床へ出る経路は、罠や泉などの床効果を発生させず、その場で消滅させる。 */
  if (item?.type === "charged_fuzzball") {
    ml?.push(`${resolveItemName(item)}は床に落ちると消えてしまった！`);
    return false;
  }
  if (dg.map[ty]?.[tx] === T.WATER && item?._hitokuibako
    && ((item.type === "food" && item.yabai && !isItemProtected(item)) || item.iceCream)) {
    if (revealHitokuibakoOnItemChange(dg, item, p, ml, { x: tx, y: ty }) === "spawned") return false;
    /* 出現場所がなければ判明したまま沈む（変化は起きない） */
    dg.waterItems = dg.waterItems || [];
    if (!dg.waterItems.some(wi => wi.x === tx && wi.y === ty)) {
      dg.waterItems.push({ x: tx, y: ty, item: { ...item, x: tx, y: ty } });
      ml.push(`${resolveItemName(item)}が水に沈んだ！`);
      return false;
    }
  }
  if (dg.map[ty]?.[tx] === T.WATER) {
    if (crumbleFloorYabaiFood(item, "水", dg, p, ml)) return false;
    if (item?.iceCream) {
      ml?.push(`${resolveItemName(item)}が水に落ちて溶けて消滅した！`);
      return false;
    }
  }
  if (dep > 30) {
    if (revealHitokuibakoOnItemChange(dg, item, p, ml, { x: tx, y: ty })) return false;
    ml.push(`${resolveItemName(item)}は消えてしまった！`); return false;
  }
  /* ポータルの魔方陣：着地点がポータルなら次のポータルへ転送（再帰防止に _fromPortal フラグ）
     キーアイテム自体はポータルを通過させない */
  if (!_fromPortal && item.type !== "goal") {
    const _portal = dg.pentacles?.find(pc => (pc.kind === "portal" || pc.kind === "fixed_portal") && pc.x === tx && pc.y === ty);
    if (_portal) {
      const _r = _tryItemPortalWarp(dg, _portal, item, ml, ft, dep, p);
      if (_r !== null) return _r;
    }
  }
  /* アニメーション用の出発地点（null の場合は tx,ty を使う） */
  const _animOx = _ox ?? tx, _animOy = _oy ?? ty;
  /* 着地点が水タイルなら沈没（同マスに既存アイテムがない場合のみ、ある場合はDROで代替地を探す） */
  if (!_isBigbox && dg.map[ty]?.[tx] === T.WATER) {
    dg.waterItems = dg.waterItems || [];
    if (!dg.waterItems.some(wi => wi.x === tx && wi.y === ty)) {
      const _wouldBlank = (item.type === "scroll" && item.effect !== "blank")
        || (item.type === "spellbook" && !!item.spell);
      if (item._hitokuibako && _wouldBlank
        && revealHitokuibakoOnItemChange(dg, item, p, ml, { x: tx, y: ty }) === "spawned") {
        return false;
      }
      const sunk = (item._hitokuibako && _wouldBlank)
        ? { ...item, x: tx, y: ty }
        : soakItem({ ...item, x: tx, y: ty });
      markItemIdentifiedForDungeon(sunk, dg);
      dg.waterItems.push({ x: tx, y: ty, item: sunk });
      ml.push(sunk.name !== item.name ? `${resolveItemName(item)}が水に濡れて白紙になった！` : `${resolveItemName(item)}が水に沈んだ！`);
      pushItemArcAnim(_animOx, _animOy, tx, ty, item.tile, dep + 1);
      return false;
    }
    /* 既に埋まっている水タイル→DROで隣接地を探す（後続処理へ） */
  }
  for (const [dx, dy] of DRO) {
    const cx = tx + dx, cy = ty + dy;
    if (cx < 0 || cx >= MW || cy < 0 || cy >= MH ||
        dg.map[cy][cx] === T.WALL || dg.map[cy][cx] === T.BWALL || dg.map[cy][cx] === T.SD || dg.map[cy][cx] === T.SU) continue;
    if (_avoidOriginSpring && dx === 0 && dy === 0 && dg.springs?.some(s => s.x === cx && s.y === cy)) continue;
    /* 水タイルに落ちる場合：同マスに既に沈没アイテムがなければ沈没 */
    if (dg.map[cy][cx] === T.WATER) {
      if (_isBigbox) continue;
      if (item._hitokuibako
        && ((item.type === "food" && item.yabai && !isItemProtected(item)) || item.iceCream)) {
        if (revealHitokuibakoOnItemChange(dg, item, p, ml, { x: cx, y: cy }) === "spawned") return false;
        dg.waterItems = dg.waterItems || [];
        if (dg.waterItems.some(wi => wi.x === cx && wi.y === cy)) continue;
        dg.waterItems.push({ x: cx, y: cy, item: { ...item, x: cx, y: cy } });
        ml.push(`${resolveItemName(item)}が水に沈んだ！`);
        return false;
      }
      if (crumbleFloorYabaiFood(item, "水", dg, p, ml)) return false;
      if (item.iceCream) {
        ml?.push(`${resolveItemName(item)}が水に落ちて溶けて消滅した！`);
        return false;
      }
      dg.waterItems = dg.waterItems || [];
      if (dg.waterItems.some(wi => wi.x === cx && wi.y === cy)) continue;
      const _wouldBlank2 = (item.type === "scroll" && item.effect !== "blank")
        || (item.type === "spellbook" && !!item.spell);
      if (item._hitokuibako && _wouldBlank2
        && revealHitokuibakoOnItemChange(dg, item, p, ml, { x: cx, y: cy }) === "spawned") {
        return false;
      }
      const sunk = (item._hitokuibako && _wouldBlank2)
        ? { ...item, x: cx, y: cy }
        : soakItem({ ...item, x: cx, y: cy });
      markItemIdentifiedForDungeon(sunk, dg);
      dg.waterItems.push({ x: cx, y: cy, item: sunk });
      ml.push(sunk.name !== item.name ? `${resolveItemName(item)}が水に濡れて白紙になった！` : `${resolveItemName(item)}が水に沈んだ！`);
      pushItemArcAnim(_animOx, _animOy, cx, cy, item.tile, dep + 1);
      return false;
    }
    const trap = dg.traps.find(t => t.x === cx && t.y === cy && !ft.has(t.id) && canActivateTrap(dg, t));
    if (trap) {
      if ((dg.timeStopTurns || 0) > 0) continue;
      /* 罠座標まで飛んでくるアーク（seq = dep+1）を先に登録 */
      pushItemArcAnim(_animOx, _animOy, cx, cy, item.tile, dep + 1);
      ft.add(trap.id);
      trap.revealed = true;
      const r = fireTrapItem(trap, item, dg, cx, cy, ml, ft, p, null, null, null, null);
      if (r !== "already_activated" && r !== "time_stopped" && trap.effect !== "explode") {
        maybeBreakTrapAfterStep(trap, dg, ml, { activated: true, ft, p });
      }
      if (r === "destroyed") return false;
      if (r === "pitfall_player") return "pitfall_player";
      /* restart: 罠座標を新しい出発地点として再帰（seq が一段上がる）。
         destroyed の場合は起動アイテムも消費済みなので再配置しない。 */
      if (r === "restart") return placeItemAt(dg, cx, cy, item, ml, ft, dep + 1, p, cx, cy);
      continue;
    }
    if (dg.traps.some(t => t.x === cx && t.y === cy)) continue;
    if (dg.springs?.some(s => s.x === cx && s.y === cy)) {
      if (_isBigbox) continue;
      const _spr = dg.springs.find(s => s.x === cx && s.y === cy);
      soakItemIntoSpring(_spr, item, ml, dg, null, p);
      pushItemArcAnim(_animOx, _animOy, cx, cy, item.tile, dep + 1);
      return true;
    }
    if (dg.bigboxes?.some(b => b.x === cx && b.y === cy)) continue;
    if (dg.gachaMachines?.some(g => g.x === cx && g.y === cy)) continue;
    if (dg.altars?.some(a => a.x === cx && a.y === cy)) continue;
    if (dg.dimensionalVaults?.some(v => v.x === cx && v.y === cy)) continue;
    /* 石像：上にアイテムを重ねない */
    if (statueAt(dg, cx, cy)) continue;
    /* ペンタクル：ポータルなら warp 起動、それ以外は通常通りスキップ */
    const _pcAtCxCy = dg.pentacles?.find(pc => pc.x === cx && pc.y === cy);
    if (_pcAtCxCy) {
      if (!_fromPortal && (_pcAtCxCy.kind === "portal" || _pcAtCxCy.kind === "fixed_portal") && item.type !== "goal") {
        const _r = _tryItemPortalWarp(dg, _pcAtCxCy, item, ml, ft, dep, p);
        if (_r !== null) return _r;
      }
      continue;
    }
    if (dg.items.some(i => i.x === cx && i.y === cy)) continue;
    if (_isBigbox && isFloorOccupancyBlocked(dg, cx, cy, { ignore: item, p })) continue;
    item.x = cx;
    item.y = cy;
    markItemIdentifiedForDungeon(item, dg);
    if (_isBigbox) (dg.bigboxes ||= []).push(item);
    else dg.items.push(item);
    /* itemRef を渡すことで flyingItemsRef はこのアイテム固有オブジェクトのみ隠す */
    pushItemArcAnim(_animOx, _animOy, cx, cy, item.tile, dep + 1, item);
    if (item.shopPrice) {
      const _allS = getShops(dg);
      const _iShop = _allS.find(s => s.id === item._shopId) ||
                     _allS.find(s => s.unpaidTotal > 0) ||
                     _allS[0];
      if (_iShop?.room) {
        const r = _iShop.room;
        const _inShop = cx >= r.x && cx < r.x + r.w && cy >= r.y && cy < r.y + r.h;
        if (_inShop) {
          /* 返金は拾い時の請求額(_shopCharge)基準。チャージ・矢本数の使用分は残す */
          if (_iShop.unpaidTotal > 0 && item._shopCharge != null) {
            const _ratio = getShopRemainingRatio(item);
            let _refundVal = getShopRefundAmount(item);
            if (_ratio < 1) {
              item.shopPrice = Math.max(0, Math.round((item.shopPrice || 0) * _ratio)); /* 次に拾う list 価格 */
            }
            _iShop.unpaidTotal = Math.max(0, _iShop.unpaidTotal - _refundVal);
            delete item._shopCharge; /* 棚に戻ったので次回拾い時に再計算 */
            delete item._origCharges;
            delete item._origCount;
            if (_iShop.unpaidTotal === 0) {
              const sk = dg.monsters.find(m => m.id === _iShop.shopkeeperId && m.state === "blocking");
              if (sk) moveShopkeeperHome(sk, _iShop, dg);
              if (ml) ml.push("残高がゼロになった。店主が入り口を開けた。");
            }
          }
        } else {
          /* 店外着地：投げ・吹き飛ばし等と同じく請求して値札を外す */
          chargeShopItem(item, dg, ml, p);
        }
      }
    }
    return true;
  }
  if (revealHitokuibakoOnItemChange(dg, item, p, ml, { x: tx, y: ty }) === "spawned") return false;
  if (item?._hitokuibako) {
    /* 出現場所も置き場所もない場合は判明したまま足元に残す */
    item.x = p?.x ?? tx; item.y = p?.y ?? ty;
    dg.items.push(item);
    return true;
  }
  ml.push(`${resolveItemName(item)}は消えてしまった！`);
  return false;
}

export function monsterItemDropsSuppressed(m, p = null) {
  return (p?.unluckTurns || 0) > 0 || !!m?.dropItemsSuppressed || (m?.dropNoItemTurns || 0) > 0;
}

const BOSS_RANDOM_REWARD_TYPES = new Set(["potion", "scroll", "pen", "arrow", "wand", "pot", "ring", "spellbook"]);
const BOSS_RANDOM_REWARD_EXCLUDED_EFFECTS = Object.freeze({
  potion: new Set(["poison", "sleep", "slow", "paralyze", "seal", "confuse", "darkness", "bewitch", "milk", "sake", "fire", "water"]),
  scroll: new Set(["sleep_scroll", "confusion", "bind", "trap_scatter", "self_destruct", "monster_house", "debuff"]),
  pen: new Set(["trap_gen", "vulnerability", "explosion"]),
  wand: new Set(["curse_wand"]),
  pot: new Set(["curse_pot", "weaken", "gunpowder"]),
  ring: new Set(["explode_ring", "slow_ring", "hunger_ring", "miss_throw_ring", "footstep_ring", "markup_ring", "vanity_ring", "darkness_ring", "peace_ring"]),
  spellbook: new Set(["curse_magic", "self_destruct_magic", "earthquake_magic", "gedo_book"]),
});
const BOSS_RANDOM_FOOD_TEMPLATE = Object.freeze({
  name: "ランダム食料",
  type: "boss_random_food",
  rarity: "C",
  weight: 4,
});
function isBossRewardTemplate(item, includeEquipment = false, floor = 1) {
  if (Number.isFinite(item?.minFloor) && (!Number.isFinite(floor) ? 1 : floor) < item.minFloor) return false;
  const allowedType = BOSS_RANDOM_REWARD_TYPES.has(item?.type) ||
    (includeEquipment && ["weapon", "armor"].includes(item?.type));
  if (!allowedType || !isRarityAtLeast(item, "C")) return false;
  if (item.wallDropOnly || item.type === "gold_nugget" || item.type === "goal") return false;
  if (item.specialBook === "gedo") return false;
  const effect = item.effect || item.potEffect || item.spell;
  return !BOSS_RANDOM_REWARD_EXCLUDED_EFFECTS[item.type]?.has(effect);
}

function bossRewardCatalogs() {
  return {
    potion: ITEMS.filter((item) => item.type === "potion"),
    scroll: ITEMS.filter((item) => item.type === "scroll"),
    weapon: ITEMS.filter((item) => item.type === "weapon"),
    armor: ITEMS.filter((item) => item.type === "armor"),
    arrow: ITEMS.filter((item) => item.type === "arrow"),
    pen: ITEMS.filter((item) => item.type === "pen"),
    wand: WANDS,
    pot: POTS,
    ring: RINGS,
    spellbook: SPELLBOOKS,
  };
}

function bossRandomRewardPool(floor = 1) {
  return [
    ...ITEMS,
    ...WANDS,
    ...POTS,
    ...RINGS,
    ...SPELLBOOKS,
  ].filter((item) => isBossRewardTemplate(item, false, floor)).concat(BOSS_RANDOM_FOOD_TEMPLATE);
}

function bossUniqueDropTemplate(monster, floor = 1) {
  const rule = BOSS_UNIQUE_DROP_RULES[monster?.baseKind];
  if (!rule || rule.type === "food") return null;
  const candidates = (bossRewardCatalogs()[rule.type] || []).filter((item) => isBossRewardTemplate(item, true, floor));
  return pickLootFromPool(candidates, "drop") || null;
}

function makeBossRewardItem(template) {
  if (template?.type === "food" || template?.type === "boss_random_food") {
    return { ...genFood(), id: uid() };
  }
  if (!template) return null;
  const item = { ...template, id: uid() };
  if (item.type === "wand") item.charges = rollGeneratedWandCharges(item);
  if (item.type === "pen") item.charges = penInitialCharges(item);
  if (item.type === "pot") {
    item.capacity = randPotCapacity(item.potEffect);
    item.contents = [];
    item.confinedMonsters = [];
  }
  if (item.type === "ring") return applyGeneratedRingPlus(item);
  return maybeApplyInitialNegativeEquipmentPlus(item);
}

/** 群体ボスは最後の個体と専用骨がすべてなくなった時だけ、通常のボス報酬を一度出す。 */
export function checkPyrobolosBossReward(dg, ml, p = null, removedBone = null) {
  const group = dg?.pyrobolosBossGroup;
  if (!group || group.rewardGranted) return false;
  if ((dg.monsters || []).some(monster => monster.pyrobolosGroupId === group.id && monster.hp > 0)) return false;
  if ((dg.traps || []).some(trap => trap.effect === "bone" && trap.pyrobolosGroupId === group.id)) return false;
  if (removedBone) {
    group.rewardX = removedBone.x;
    group.rewardY = removedBone.y;
  }
  group.rewardGranted = true;
  monsterDrop({
    name: group.name || "ピュロボロス", baseKind: group.baseKind || "boss_pyrobolos",
    bossTier: group.bossTier || 6, isBoss: true,
    rewardFloor: group.rewardFloor,
    x: group.rewardX, y: group.rewardY,
  }, dg, ml, p);
  ml.push(`${group.name || "ピュロボロス"}の群れと骨をすべて倒した！ボス報酬を得た！`);
  return true;
}

export function monsterDrop(m, dg, ml, p = null) {
  placeMonsterLoot(dg, p, (landingPlayer, lootPlayer) => dropMonsterItems(m, dg, ml, landingPlayer, lootPlayer));
}

function dropMonsterItems(m, dg, ml, p, lootPlayer) {
  /* ピュロボロス個体は、群れ全体の討伐条件を満たすまで個別ドロップしない。 */
  if (m?.pyrobolosGroupId) return;
  if (!m?.isWanderingAdventurer && monsterItemDropsSuppressed(m, lootPlayer)) {
    ml.push(`${m.name}は不運でアイテムを落とさなかった！`);
    return;
  }
  const _dropDungeonType = dg?.dungeonType ?? lootPlayer?.dungeonType ?? null;
  /* p.depth と rewardFloor は1始まり。階が不明な呼び出しでは1階として扱い、後半解禁品を先行させない。 */
  const _dropFloor = Number.isFinite(m?.rewardFloor) ? m.rewardFloor : (Number.isFinite(lootPlayer?.depth) ? lootPlayer.depth : 1);
  const _dropPool = (pool) => lootPoolForDungeon(pool, _dropDungeonType, _dropFloor);
  const _pickDrop = (pool) => pickLootFromPool(_dropPool(pool), "drop");
  /* 遺物の番人：ボス特性は維持し、戦利品だけ専用の通常枠に置き換える。 */
  if (m.relicGuardian) {
    const _ft = new Set();
    const _stage = Math.max(1, m.guardianStage || 1);
    const _gv = 200 + _stage * 100 + rng(0, 100);
    placeItemAt(dg, m.x, m.y,
      { name: "金貨", type: "gold", value: _gv, tile: 22, id: uid() },
      ml, _ft, 0, p);
    const _pool = [...ITEMS.filter(i => i.type !== "gold"), ...WANDS, ...RINGS];
    const _t = _pickDrop(_pool);
    if (_t) {
      const _di = { ..._t, id: uid() };
      applyGeneratedRingPlus(_di);
      maybeApplyInitialNegativeEquipmentPlus(_di);
      if (_di.type === "pen") _di.charges = penInitialCharges(_di);
      else if (_di.type === "wand") _di.charges = rollGeneratedWandCharges(_di);
      placeItemAt(dg, m.x, m.y, _di, ml, _ft, 0, p);
    }
    ml.push(`${m.name}を倒した！金貨とアイテムが落ちた！`);
    return;
  }
  /* ===== ボスドロップ（通常ドロップをスキップして専用報酬を散布） ===== */
  if (m.isBoss) {
    const _tier = Math.max(1, Math.floor(Number(m.bossTier) || 1));
    const _ft = new Set();
    /* 金 */
    const _goldByTier = [600, 1500, 3000, 6000, 12000];
    const _goldBase = _goldByTier[_tier - 1] ??
      (_tier > _goldByTier.length ? _goldByTier.at(-1) * 2 ** (_tier - _goldByTier.length) : _goldByTier[0]);
    const _gv = _goldBase + rng(0, 100 * _tier);
    placeItemAt(dg, m.x, m.y, { name: "ボスの財宝", type: "gold", value: _gv, tile: 22, id: uid() }, ml, _ft, 0, p);
    /* どの階級でも、強化値付き装備を1つだけ保証する。 */
    const _gearAvailableAtFloor = (item) => !Number.isFinite(item.minFloor) || _dropFloor >= item.minFloor;
    const _weaponPool = ITEMS.filter(i => i.type === "weapon" && ["C", "B", "A", "S"].includes(i.rarity) && _gearAvailableAtFloor(i));
    const _armorPool = ITEMS.filter(i => i.type === "armor" && ["C", "B", "A", "S"].includes(i.rarity) && _gearAvailableAtFloor(i));
    const _equipmentPool = [..._weaponPool, ..._armorPool];
    const _availableEquipment = _equipmentPool.length
      ? _equipmentPool
      : ITEMS.filter(i => (i.type === "weapon" || i.type === "armor") && _gearAvailableAtFloor(i));
    const _equipment = pickLootFromPool(_availableEquipment, "drop");
    if (_equipment) {
      const _equipmentPlus = _tier + (_equipment.type === "weapon" ? 1 : 0);
      placeItemAt(dg, m.x, m.y, { ..._equipment, plus: _equipmentPlus, id: uid() }, ml, _ft, 0, p);
    }

    /* ボスごとの固有品。グウェンの固有品は毎回生成する食料。 */
    const _uniqueRule = BOSS_UNIQUE_DROP_RULES[m.baseKind];
    const _uniqueTemplate = bossUniqueDropTemplate(m, _dropFloor);
    const _uniqueDrop = _uniqueRule?.type === "food"
      ? makeBossRewardItem(BOSS_RANDOM_FOOD_TEMPLATE)
      : makeBossRewardItem(_uniqueTemplate);
    if (_uniqueDrop) {
      placeItemAt(dg, m.x, m.y, _uniqueDrop, ml, _ft, 0, p);
    }

    /* 最初のボスだけ、収納上手の巻物を固定報酬にする。 */
    const _expandScroll = _tier === 1 ? ITEMS.find(i => i.effect === "expand_inv") : null;
    if (_expandScroll) placeItemAt(dg, m.x, m.y, { ..._expandScroll, id: uid() }, ml, _ft, 0, p);

    /* 強化壺・杖・指輪の階級固定をやめ、有益な候補から複数抽選する。 */
    const _excludedTemplates = new Set([_uniqueTemplate, _expandScroll].filter(Boolean));
    if (_uniqueRule?.type === "food") _excludedTemplates.add(BOSS_RANDOM_FOOD_TEMPLATE);
    let _bonusPool = bossRandomRewardPool(_dropFloor).filter(item => !_excludedTemplates.has(item));
    const _bonusMax = Math.min(BOSS_RANDOM_DROP_COUNT.max, 2 + Math.ceil(_tier / 2));
    const _bonusCount = rng(BOSS_RANDOM_DROP_COUNT.min, Math.max(BOSS_RANDOM_DROP_COUNT.min, _bonusMax));
    for (let _bi = 0; _bi < _bonusCount && _bonusPool.length > 0; _bi++) {
      const _bonusTemplate = pickLootFromPool(_bonusPool, "drop");
      _bonusPool = _bonusPool.filter(item => item !== _bonusTemplate);
      const _bonus = makeBossRewardItem(_bonusTemplate);
      if (_bonus) placeItemAt(dg, m.x, m.y, _bonus, ml, _ft, 0, p);
    }
    ml.push(`★ ${m.name}を倒した！豪華な戦利品が現れた！`);
    return;
  }

  const drops = [];
  /* 行商人：売っていた商品（在庫）の中からランダムに1つだけ落とす */
  if (m.isWanderingMerchant) {
    const _shop = dg.merchantShops?.find(s => s.id === m.merchantShopId || s.merchantId === m.id);
    if (_shop?.stock?.length > 0) {
      const _idx = rng(0, _shop.stock.length - 1);
      const _chosen = _shop.stock[_idx];
      _shop.stock.splice(_idx, 1);
      const _dropItem = { ..._chosen, id: uid() };
      if (_dropItem.contents) _dropItem.contents = _dropItem.contents.map(c => ({ ...c }));
      const _ft = new Set();
      const _spr = dg.springs?.find(s => s.x === m.x && s.y === m.y);
      if (_spr) {
        soakItemIntoSpring(_spr, _dropItem, ml, dg, null, p);
      } else {
        placeItemAt(dg, m.x, m.y, _dropItem, ml, _ft, 0, p);
      }
      ml.push(`${m.name}が売っていた${resolveItemName(_dropItem)}を落とした！`);
    }
    return;
  }
  /* さすらいの冒険者：撃破時に通常抽選から必ず1個だけ落とす。 */
  if (m.isWanderingAdventurer) {
    const _pool = [...ITEMS.filter(i => i.type !== "gold" && i.type !== "goal"), ...WANDS, ...RINGS];
    const _t = _pickDrop(_pool) || pick(_pool);
    if (_t) {
      const _di = { ..._t, id: uid() };
      applyGeneratedRingPlus(_di);
      maybeApplyInitialNegativeEquipmentPlus(_di);
      if (_di.type === "pen") _di.charges = penInitialCharges(_di);
      else if (_di.type === "wand") _di.charges = rollGeneratedWandCharges(_di);
      placeItemAt(dg, m.x, m.y, _di, ml, new Set(), 0, p);
      ml.push(`${m.name}は${resolveItemName(_di)}を落とした！`);
    }
    return;
  }
  /* ゼラチンキューブ：取り込んでいたアイテムを全てその場にばらまく */
  if (m.baseKind === "gelcube" && m.heldItems?.length > 0) {
    const _ft = new Set();
    for (const it of m.heldItems) {
      const _spr = dg.springs?.find(s => s.x === m.x && s.y === m.y);
      if (_spr) { soakItemIntoSpring(_spr, it, ml, dg, null, p); }
      else { placeItemAt(dg, m.x, m.y, it, ml, _ft, 0, p); }
    }
    m.heldItems = [];
  }
  /* レプラコーン：盗んでいたゴールドをその場に落とす */
  if (m.baseKind === "leprechaun" && (m.heldGold || 0) > 0) {
    const _ft = new Set();
    placeItemAt(dg, m.x, m.y, { name: "金貨", type: "gold", value: m.heldGold, tile: 22, id: uid() }, ml, _ft, 0, p);
    ml.push(`${m.name}が持っていた金貨${m.heldGold}枚が転がり出た！`);
    m.heldGold = 0;
  }
  /* 盗投士：盗んで持っていたアイテムをその場にばらまく */
  if (m.baseKind === "stealthrower" && (m._stealthrowerHeldItem || m.heldItems?.length > 0)) {
    const _ft = new Set();
    const _held = m._stealthrowerHeldItem ? [m._stealthrowerHeldItem] : (m.heldItems || []);
    for (const it of _held) { placeItemAt(dg, m.x, m.y, it, ml, _ft, 0, p); }
    m.heldItems = [];
    delete m._stealthrowerHeldItem;
  }
  /* 合成獣：synthBoxの中身を全てその場にばらまく */
  if (m.baseKind === "synthmonster" && m.synthBox?.contents?.length > 0) {
    const _ft = new Set();
    for (const it of m.synthBox.contents) {
      const _spr = dg.springs?.find(s => s.x === m.x && s.y === m.y);
      if (_spr) { soakItemIntoSpring(_spr, it, ml, dg, null, p); }
      else { placeItemAt(dg, m.x, m.y, it, ml, _ft, 0, p); }
    }
    m.synthBox.contents = [];
  }
  /* 矢・石は、残弾がある個体だけ5%で残り全量をドロップ */
  const _projectileAmmoCount = Number(m.projectileAmmo?.count) || 0;
  if (_projectileAmmoCount > 0 && m.subtype === "archer" && Math.random() < 0.05 && _dropPool([m.projectileAmmo]).length > 0) {
    drops.push({ ...m.projectileAmmo, id: uid(), count: _projectileAmmoCount });
  }
  if (_projectileAmmoCount > 0 && m.subtype === "stonethrow" && Math.random() < 0.05 && _dropPool([m.projectileAmmo]).length > 0) {
    drops.push({ ...m.projectileAmmo, id: uid(), count: _projectileAmmoCount });
  }
  /* 薬投げ系：在庫が残っていれば5%で通常薬を1個落とす */
  if (_projectileAmmoCount > 0 && ["potionthrow", "potionhealer"].includes(m.subtype) && Math.random() < 0.05) {
    const _potion = _pickDrop(ITEMS.filter(item => item.type === "potion"));
    if (_potion) drops.push({ ..._potion, id: uid() });
  }
  if (m.subtype === "wanduser" && Math.random() < 0.05) {
    const _wt = _pickDrop(WANDS);
    if (_wt) drops.push({ ..._wt, id: uid(), charges: Math.max(1, rng(1, _wt.charges)) });
  }
  /* ゴブリン系：15%でゴブリンバットをドロップ */
  if (m.baseKind === "goblin" && Math.random() < 0.15) {
    if (_dropPool([GOBLIN_BAT_T]).length > 0) drops.push({ ...GOBLIN_BAT_T, id: uid() });
  }
  /* ランナー（コロポックル等）：必ずアイテムを1つドロップ */
  if (m.subtype === "runner") {
    const _pool = [...ITEMS.filter(i => i.type !== "gold"), ...WANDS, ...RINGS];
    const _t = _pickDrop(_pool);
    if (_t) {
      const _di = { ..._t, id: uid() };
      applyGeneratedRingPlus(_di);
      if (_di.type === "pen")  _di.charges = penInitialCharges(_di);
      else if (_di.type === "wand") _di.charges = rollGeneratedWandCharges(_di);
      drops.push(_di);
    }
  }
  /* 一般ランダムドロップ（固有ドロップは上で別処理）
   * 特技なし・分裂敵: 2%、特技持ち: 5% */
  if (Math.random() < monsterRandomDropChance(m)) {
    const _pool = [...ITEMS.filter(i => i.type !== "gold"), ...WANDS, ...RINGS];
    const _t = _pickDrop(_pool);
    if (_t) {
      const _di = { ..._t, id: uid() };
      applyGeneratedRingPlus(_di);
      if (_di.type === "pen")  _di.charges = penInitialCharges(_di);
      else if (_di.type === "wand") _di.charges = rollGeneratedWandCharges(_di);
      drops.push(_di);
    }
  }
  /* 幸運：既存の通常ドロップ判定とは別に、もう1回だけ抽選する。 */
  if (((lootPlayer?.luckTurns || 0) > 0 || m.dropExtraItem || (m.dropLuckTurns || 0) > 0) &&
      Math.random() < monsterRandomDropChance(m)) {
    const _pool = [...ITEMS.filter(i => i.type !== "gold"), ...WANDS, ...RINGS];
    const _t = _pickDrop(_pool);
    if (_t) {
      const _di = { ..._t, id: uid() };
      applyGeneratedRingPlus(_di);
      if (_di.type === "pen")  _di.charges = penInitialCharges(_di);
      else if (_di.type === "wand") _di.charges = rollGeneratedWandCharges(_di);
      drops.push(_di);
    }
  }
  /* 食料由来の幸運を受けた敵は、追加アイテム枠を金貨に置き換えて抽選する。 */
  if (m.dropExtraGold && Math.random() < monsterRandomDropChance(m)) {
    const gold = { name: "金貨", type: "gold", value: rng(20, 80), tile: 22, id: uid() };
    drops.push(gold);
    ml.push(`${m.name}は幸運で金貨${gold.value}枚を落とした！`);
  }
  if (drops.length === 0) return;
  const _ft = new Set();
  for (const _drop of drops) {
    maybeApplyInitialNegativeEquipmentPlus(_drop);
    const _spr = dg.springs?.find(s => s.x === m.x && s.y === m.y);
    if (_spr) {
      soakItemIntoSpring(_spr, _drop, ml, dg, null, p);
    } else {
      placeItemAt(dg, m.x, m.y, _drop, ml, _ft, 0, p);
    }
  }
}

/* フロアに呪われた爆発の魔方陣があるか */
export function hasCursedExplosionPentacle(dg) {
  return dg.pentacles?.some(pc => pc.kind === "explosion" && pc.cursed) ?? false;
}

/** 炎・爆発が不発になるか（呪われた爆発の魔方陣 or 自爆の巻物【呪】バフ） */
export function isFireExplosionNullified(dg, p = null) {
  if (hasCursedExplosionPentacle(dg)) return true;
  if (p && (p.fireExplosionNullTurns || 0) > 0) return true;
  return false;
}

export function announceFireExplosionNullified(dg, p, ml, targetLabel = "爆発") {
  if (p && (p.fireExplosionNullTurns || 0) > 0) {
    ml.push(`炎と爆発が不発にされた！（残り${p.fireExplosionNullTurns}ターン）`);
  } else {
    ml.push(`呪われた爆発の魔方陣が${targetLabel}を打ち消した！`);
  }
}

export function hasCursedTeleportPentacle(dg) {
  return dg.pentacles?.some(pc => pc.kind === "teleport_trap" && pc.cursed) ?? false;
}

/* 爆発の魔方陣：死亡したモンスターの位置で爆発を起こす */
let _explosionDepth = 0;
function explosionPentacleAt(mx, my, dg, p) {
  if (_explosionDepth > 4 || !dg?.pentacles?.length || isFireExplosionNullified(dg, p)) return null;
  const room = dg.rooms?.find(r => mx >= r.x && mx < r.x + r.w && my >= r.y && my < r.y + r.h);
  return dg.pentacles.find(pc =>
    pc.kind === "explosion" && !pc.cursed &&
    (pc.blessed || dg.rooms?.find(r => pc.x >= r.x && pc.x < r.x + r.w && pc.y >= r.y && pc.y < r.y + r.h) === room)
  );
}

function _triggerExplosionPentacle(mx, my, dg, p, ml, luFn) {
  const exPc = explosionPentacleAt(mx, my, dg, p);
  if (!exPc) return;
  ensureItemMimicFloorItems(dg);
  _explosionDepth++;
  try {
    return withLargeMonsterDamageEvent(newDamageEventToken("explosion_pentacle"), () => {
    ml.push(`${exPc.name}の力で爆発した！`);
    const blasted = new Set();
    const largeMonstersHit = new Set();
    for (let ddx = -1; ddx <= 1; ddx++) {
      for (let ddy = -1; ddy <= 1; ddy++) {
        const ax = mx + ddx, ay = my + ddy;
        if (ax < 0 || ax >= MW || ay < 0 || ay >= MH) continue;
        /* 壁の破壊 */
        if ((dg.map[ay][ax] === T.BWALL || dg.map[ay][ax] === T.WALL) && ax > 0 && ax < MW-1 && ay > 0 && ay < MH-1) {
          const _wi = dg.items.find(i => i.x === ax && i.y === ay && i.wallEmbedded);
          if (_wi) uncoverWallEmbeddedItem(_wi, dg);
          dg.map[ay][ax] = T.FLOOR;
          if (dg.explored?.[ay]?.[ax] !== undefined) dg.explored[ay][ax] = true;
          if (dg.visible?.[ay]?.[ax] !== undefined) dg.visible[ay][ax] = true;
          ml.push("爆発で壁が崩れた！");
          wallBreakDrop(dg, ax, ay);
          if (monsterBodySize(monsterAt(dg, ax, ay)) === 1) continue;
        }
        /* モンスターへのダメージ（即死→連鎖爆発） */
        for (const m of [...dg.monsters.filter(m => !m.disguisedAsItem)]) {
          if (monsterOccupiesCell(m, ax, ay)) {
            if (monsterBodySize(m) > 1) {
              if (largeMonstersHit.has(m)) continue;
              largeMonstersHit.add(m);
            }
            wakeIfDormant(m, ml);
            if (m.explosionImmune) {
              ml.push(`${m.name}は爆発を受け付けない！`);
              continue;
            }
            if (barrierStopsExplosion(m, ml, true)) continue;
            resolveParalysisHit(m, ml);
            if (m.baseKind === "firedemon" && !m.isBoss && !m.sealed) {
              ml.push(`${m.name}が爆発を受けて分裂した！`);
              const _ep8 = [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]];
              for (const [_sx, _sy] of _ep8) {
                const _nx = ax + _sx, _ny = ay + _sy;
                if (_nx < 0 || _nx >= MW || _ny < 0 || _ny >= MH) continue;
                if (dg.map[_ny][_nx] === T.WALL || dg.map[_ny][_nx] === T.BWALL) continue;
                if (!canMonsterSurviveOnWater(m, dg, _nx, _ny)) continue;
                if (dg.monsters.some(o => monsterOccupiesCell(o, _nx, _ny))) continue;
                if (p && _nx === p.x && _ny === p.y) continue;
                const _split = { ...m, id: uid(), x: _nx, y: _ny, hp: m.hp, turnAccum: 0, aware: true };
                installMonsterHpHook(_split);
                dg.monsters.push(_split);
                break;
              }
            } else if (monHasFlameMantle(m)) {
              ml.push(`${m.name}は爆風の炎を吸収した！`);
              continue;
            } else if (m.isBoss) {
              if (blockLargeMonsterDamage(m, p, ml)) continue;
              const _bd = scaleMonFireDmg(m, bossInstantDeathDamage(m) * oilyDamageMult(dg, m));
              m.hp -= _bd;
              ml.push(`爆発で${m.name}は${_bd}ダメージ！${oilyDamageLabel(dg, m)}`);
              if (m.hp <= 0) killMonster(m, dg, p, ml, luFn);
            } else {
              ml.push(`爆発で${m.name}は即死した！`);
              m.hp = 0;
              killMonster(m, dg, p, ml, luFn);
            }
          }
        }
        /* プレイヤーへのダメージ（現HP3/4）＋インベントリ損傷 */
        if (p && p.x === ax && p.y === ay && !consumeBarrier(p, ml)) {
          const _hasFireProt = hasFireResist(p);
          const rawDmg = Math.max(1, Math.floor(p.hp * 3 / 4)) * oilyDamageMult(dg, p);
          const dmg = reduceFireDamage(rawDmg, p);
          p.deathCause = `${exPc.name}の爆発により`;
          p.hp -= dmg;
          ml.push(`${exPc.name}の爆発を受けた！${dmg}ダメージ！${fireResistDamageLabel(p)}${oilyDamageLabel(dg, p)}`);
          interruptPlayerSleep(p, ml);
          resolveParalysisHit(p, ml);
          applyLightningToInventory(p, dg, ml, luFn, null, true);
        }
        /* アイテム破壊（巻物・薬・食料・壺） */
        for (const it of [...dg.items.filter(i => i.x === ax && i.y === ay)]) {
          if (!dg.items.includes(it)) continue;
          if (isItemProtected(it)) { ml.push(`${resolveItemName(it)}は加護の力で爆発から守られた！`); continue; }
          if (["scroll", "spellbook", "potion", "food", "pot", "wand"].includes(it.type)
            && revealHitokuibakoOnItemChange(dg, it, p, ml, { x: ax, y: ay })) continue;
          if (it.shopPrice && ["scroll", "spellbook", "potion", "food", "pot", "wand", "item_mimic"].includes(it.type)) chargeShopItem(it, dg, ml, p);
          if (it.type === "scroll") { blasted.add(it); ml.push(`巻物「${resolveItemName(it)}」が燃えてなくなった！`); }
          else if (it.type === "potion") fireBreakFloorPotion(it, ax, ay, dg, p, ml, luFn, null, null);
          else if (it.type === "spellbook") { blasted.add(it); ml.push(`魔法書「${resolveItemName(it)}」が燃えてなくなった！`); }
          else if (it.type === "food") {
            if (it.iceCream) { blasted.add(it); ml.push(`${resolveItemName(it)}が炎で溶けて消滅した！`); }
            else if (crumbleYabaiFood(it, "炎", ml)) { removeFloorItem(dg, it); }
            else if (it.rotten) { burnFoodItem(it, ml); }
            else if (!it.cooked) { it.value *= 2; cookFoodMeta(it); it.name = "焼いた" + it.name; ml.push(`${it.name}になった！`); }
            else { burnFoodItem(it, ml); }
          } else if (it.type === "pot") {
            if (it.potEffect === "gunpowder") {
              blasted.add(it);
            } else {
              _explosionBreakPot(it, ax, ay, dg, p, ml, luFn, null, blasted);
            }
          } else if (it.type === "wand") {
            _explosionBreakWand(it, ax, ay, dg, p, ml, luFn, null, blasted);
          } else if (it.type === "item_mimic") {
            blasted.add(it);
            ml.push(`「${resolveItemName(it)}」が爆発で消えた！`);
          }
        }
        /* 罠の破壊（永続回転板は爆発でも壊れない。地雷・時限爆弾は後で誘爆させる） */
        const ti = dg.traps.findIndex(t => t.x === ax && t.y === ay && !t.permanent && t.effect !== "explode" && t.effect !== "time_bomb");
        if (ti >= 0) removeTrap(dg, dg.traps[ti], ml, { message: "罠が爆発で壊れた！", p });
        /* 大箱の破壊 */
        if (dg.bigboxes) {
          const bi = dg.bigboxes.findIndex(b => b.x === ax && b.y === ay);
          if (bi >= 0) {
            const bb = dg.bigboxes[bi];
            breakBigboxContents(bb, dg, ml, null, null, null, { player: p, luFn });
            ml.push("大箱が爆発で壊れた！");
          }
        }
        /* 祭壇の破壊 */
        if (dg.altars) {
          const ai = dg.altars.findIndex(a => a.x === ax && a.y === ay);
          if (ai >= 0) {
            const altar = dg.altars[ai];
            breakAltar(altar, dg, ml, p, null, luFn);
          }
        }
      }
    }
    for (let ddx = -1; ddx <= 1; ddx++) {
      for (let ddy = -1; ddy <= 1; ddy++) {
        hitStatueWithAction(dg, mx + ddx, my + ddy, p, ml, luFn, p?.depth, {
          breaks: true,
          spawnItem: false,
          spawnMonster: false,
          breakMessage: "石像が爆発で粉々になって消えた！",
          itemDeps: getFixtureItemDeps(),
        });
      }
    }
    /* 爆発範囲内の魔方陣を消滅（固定転送・固定魔方陣は除く） */
    const _blastPcs = dg.pentacles.filter(pc =>
      Math.max(Math.abs(pc.x - mx), Math.abs(pc.y - my)) <= 1 &&
      !pc.fixed && pc.kind !== "fixed_portal"
    );
    if (_blastPcs.length > 0) {
      dg.pentacles = dg.pentacles.filter(pc => !_blastPcs.includes(pc));
      for (const _bpc of _blastPcs) ml.push(`爆発で${_bpc.name}が消えた！`);
    }
    for (const it of blasted) destroyItemMimicFloorItem(dg, it);
    dg.items = dg.items.filter(i => !blasted.has(i));
    breakGachaMachinesInRadius(dg, mx, my, 1, ml, p);
    dg.monsters = dg.monsters.filter(m => m.hp > 0);
    /* 破壊された火薬壺の連鎖爆発 */
    for (const _gp of [...blasted].filter(it => it.type === "pot" && it.potEffect === "gunpowder")) {
      doGunpowderExplosion(_gp.x, _gp.y, dg, p, ml, luFn, resolveItemName(_gp));
    }
    /* 他の爆発と同じく、範囲内の地雷・時限爆弾を誘爆する */
    chainExplosionHazards(mx, my, 1, dg, p, ml, luFn);
    });
  } finally {
    _explosionDepth--;
  }
}

/* 炎によるインベントリ損傷は雷と同じ共通抽選を使う */
export function applyFireInventoryDamage(p, ml, dg = null) {
  applyLightningToInventory(p, dg || { items: [], monsters: [], pentacles: [] }, ml, null, null, true);
}

/** 危険な花びら：倒されたとき、確率で隣接する生物へ睡眠を広げる。 */
function triggerPetalDeathSleep(mon, dg, p, ml) {
  if (!mon.sleepOnDeath || mon.sealed || mon._sealedAtDeath || Math.random() >= 0.25) return;
  ml.push(`${mon.name}が散り際に眠りの花粉をまき散らした！`);
  const targets = [p, ...(dg.monsters || [])].filter((target, index, all) =>
    target && target !== mon && (target.hp || 0) > 0 && all.indexOf(target) === index &&
    Math.max(Math.abs(target.x - mon.x), Math.abs(target.y - mon.y)) <= 1,
  );
  for (const target of targets) {
    if (inMagicSealRoom(target.x, target.y, dg)) {
      ml.push(`${target === p ? "眠りの花粉" : target.name}は魔封じの魔方陣に守られた！`);
      continue;
    }
    if (consumeBarrier(target, ml)) continue;
    if (isStatusImmune(target, ml, target === p ? null : target.name)) continue;
    if (target !== p && blockLargeMonsterStatus(target, "sleep", ml)) continue;
    if (target === p && hasAbility(p.armor, "sleep_proof")) {
      ml.push("防具が眠りの花粉を防いだ！");
      continue;
    }
    const turns = statusTurns("sleep", {
      kind: target === p ? "player" : "monster",
      target: target === p ? null : target,
    });
    if (target !== p) startLargeMonsterStatusCooldown(target, "sleep");
    target.sleepTurns = (target.sleepTurns || 0) + turns;
    ml.push(`${target === p ? "プレイヤー" : target.name}が眠りに落ちた！(${turns}ターン)`);
  }
}

export function killMonsterByTrap(mon, dg, p, ml, luFn, cause, killerMon = null) {
  killMonster(mon, dg, p, ml, luFn, true, killerMon, false, false, false, cause);
}

/** プレイヤーがモンスターを倒した時の共通処理。
 *  killerMon を渡すとモンスター同士の撃破扱い（経験値はプレイヤーに入らずkillerMonがレベルアップ） */
/** 黄金の魔方陣：(x, y) の部屋に黄金の魔方陣があればそれを返す（魔封じの部屋にある陣は無効）。 */
function goldenPentacleAt(dg, x, y) {
  if (!dg?.pentacles?.length || !dg.rooms?.length) return null;
  const room = dg.rooms.find(r => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
  if (!room) return null;
  return dg.pentacles.find(pc => pc.kind === "gold" &&
    !inMagicSealRoom(pc.x, pc.y, dg) &&
    pc.x >= room.x && pc.x < room.x + room.w && pc.y >= room.y && pc.y < room.y + room.h) || null;
}

function dropDefeatedMonsterItems(mon, dg, ml, p, lootPlayer, _goldPc) {
  const mx = mon.x, my = mon.y;
  /* 執念のフロック：奪った深淵の禁書を返す */
  if (mon.baseKind === "boss_flock_stalker") {
    if (mon.stolenGoalItem) {
      const _ft = new Set();
      placeItemAt(dg, mon.x, mon.y, mon.stolenGoalItem, ml, _ft);
      ml.push(`${mon.name}は奪った【${mon.stolenGoalItem.name}】を取り落とした！`);
      delete mon.stolenGoalItem;
    }
  }
  /* 拾い投げ系：投げる前に倒された場合は、持っていた床アイテムを落とす */
  if (mon.carriedItem) {
    const _held = mon.carriedItem;
    delete mon.carriedItem;
    if (!monsterItemDropsSuppressed(mon, lootPlayer)) {
      const _ft = new Set();
      placeItemAt(dg, mx, my, _held, ml, _ft, 0, p);
      ml.push(`${mon.name}が持っていた${resolveItemName(_held)}を落とした！`);
    }
  }
  if (_goldPc) {
    const _beforeItems = new Set(dg.items || []);
    /* 飲み込み・盗みで保持していた物は変換対象外（そのまま返し、金貨は追加で落ちる） */
    const _exemptItems = new Set();
    if (mon.baseKind === "gelcube" || mon.baseKind === "stealthrower") (mon.heldItems || []).forEach(i => _exemptItems.add(i));
    if (mon._stealthrowerHeldItem) _exemptItems.add(mon._stealthrowerHeldItem);
    if (mon.baseKind === "synthmonster") (mon.synthBox?.contents || []).forEach(i => _exemptItems.add(i));
    dropMonsterItems(mon, dg, ml, p, lootPlayer);
    const _convertItems = (dg.items || []).filter(i => !_beforeItems.has(i) && !_exemptItems.has(i));
    if (_convertItems.length > 0) dg.items = dg.items.filter(i => !_convertItems.includes(i));
    const _goldFt = new Set();
    if (_goldPc.cursed) {
      const _roll = Math.random();
      const _stone = _roll < 0.01 ? { ...FAKE_GOLD_NUGGET_T, id: uid() }
        : _roll < 0.045 ? { ...RIGHT_STONE_T, id: uid() }
        : _roll < 0.08 ? { ...MAGIC_STONE_T, id: uid() }
        : { ...STONE_T, id: uid() };
      placeItemAt(dg, mx, my, _stone, ml, _goldFt, 0, p);
      ml.push(`戦利品は黄金の魔方陣の呪いで${resolveItemName(_stone)}に変わった！`);
    } else {
      /* 金額はその階の床に落ちる金貨の金額範囲（通常フロア金貨）で決まる。
         敵が落とした金貨そのものは額面どおり合算する。 */
      const _goldFloor = Number.isFinite(mon.rewardFloor) ? mon.rewardFloor : (Number.isFinite(lootPlayer?.depth) ? lootPlayer.depth : 1);
      const _goldRange = ordinaryFloorGoldRange(_goldFloor);
      let _goldValue = rng(_goldRange.min, _goldRange.max)
        + _convertItems.reduce((s, i) => s + (i.type === "gold" ? (i.value || 0) : 0), 0);
      if (_goldPc.blessed) _goldValue *= 2;
      placeItemAt(dg, mx, my, { name: "金貨", type: "gold", value: _goldValue, tile: 22, id: uid() }, ml, _goldFt, 0, p);
      ml.push(_convertItems.length > 0
        ? `戦利品は黄金の魔方陣で金貨${_goldValue}枚に変わった！`
        : `${mon.name}は黄金の魔方陣で金貨${_goldValue}枚を落とした！`);
      /* ごく稀に金塊も落ちる */
      if (Math.random() < 0.02) {
        placeItemAt(dg, mx, my, { ...GOLD_NUGGET_T, id: uid() }, ml, _goldFt, 0, p);
        ml.push(`金塊も落ちた！`);
      }
    }
  } else {
    dropMonsterItems(mon, dg, ml, p, lootPlayer);
  }
}

export function killMonster(mon, dg, p, ml, luFn, noExp = false, killerMon = null, noRevive = false, noBone = false, skipKillerLevelUp = false, noExpCause = null) {
  const defeat = () => resolveMonsterDefeat(mon, dg, p, ml, luFn, noExp, killerMon, noRevive, noBone, skipKillerLevelUp, noExpCause);
  // Preserve the triggering monster's loot as well as loot from follow-up kills.
  if (!explosionLoot.has(dg) && explosionPentacleAt(mon.x, mon.y, dg, p)) {
    return withDeferredExplosionLoot(dg, defeat);
  }
  return defeat();
}

function resolveMonsterDefeat(mon, dg, p, ml, luFn, noExp, killerMon, noRevive, noBone, skipKillerLevelUp, noExpCause) {
  const mx = mon.x, my = mon.y;
  if (mon.isPlayerClone) {
    if (dg?.monsters?.includes(mon)) {
      removeMonster(dg, mon);
      ml.push("分身は倒されて消えた！");
    }
    return;
  }
  /* HP0になったモンスターの状態異常を、復活判定や撃破演出より先に消す。 */
  if (mon.hp > 0) {
    mon._bypassMightyGuard = true;
    mon.hp = 0;
    delete mon._bypassMightyGuard;
  }
  if (mon.sealed) mon._sealedAtDeath = true;
  clearStatusEffectsOnHpZero(mon);
  if (mon.isWanderingMerchant && p && !killerMon && !noExp) {
    const _alreadyThief = !!(dg.shopTheft || p.isThief);
    dg.shopTheft = true;
    p.isThief = true;
    if (!_alreadyThief) ml.push("行商人を倒した！この階では泥棒扱いになった！");
  }
  /* 呪われた復活の魔方陣：同部屋の蘇りを封じる（復活魔方陣・骨残しなど） */
  const _reviveBlocked = isRevivalSuppressedAt(dg, mx, my);
  /* 黄金の魔方陣：この部屋で倒れた敵の戦利品は金貨に変わり、骨は残らない */
  const _goldPc = goldenPentacleAt(dg, mx, my);
  /* 復活の魔方陣チェック：魔方陣上/同部屋内でHPゼロになったら全回復。発動では消費しない。 */
  /* noRevive: 願いの敵全滅など、特別に復活させない撃破 */
  if (!noRevive && !_reviveBlocked && dg.pentacles?.length > 0) {
    const _revPc = dg.pentacles.find(pc => {
      if (pc.kind !== "revival" || pc.cursed) return false;
      if (pc.x === mx && pc.y === my) return true;
      if (pc.blessed) {
        const _pr = dg.rooms?.find(r => pc.x >= r.x && pc.x < r.x + r.w && pc.y >= r.y && pc.y < r.y + r.h);
        return _pr && mx >= _pr.x && mx < _pr.x + _pr.w && my >= _pr.y && my < _pr.y + _pr.h;
      }
      return false;
    });
    if (_revPc) {
      mon.hp = mon.maxHp;
      ml.push(`${mon.name}は復活の魔方陣の力でHP全回復！`);
      return;
    }
  }
  /* 実際に撃破が確定した個体だけを、共通の撃破処理で一度だけ記録する。 */
  trackMonster(mon);
  const fallbackDeathLines = mon.baseKind === "boss_gwen" ? ["どうして、そんなことするの？"]
    : mon.baseKind === "boss_gwen_veteran" ? ["守るって決めたのに……ごめんなさい……"]
      : mon.baseKind === "boss_flock" ? ["深淵へ還る時が来たか……って、本当に消えちゃうの！？ 痛い、ひどいよぉ……っ！"]
        : mon.baseKind === "boss_darkbullet" ? ["光と闇の境界が……我を呼んでいるのだ……あ、シフトの連絡しなきゃ……"]
          : mon.baseKind === "boss_flock_stalker" ? ["あ……もう無理……魔力も気力も……全部……燃え尽きちゃった……"]
            : [];
  const deathLines = Array.isArray(mon.deathLines) && mon.deathLines.length > 0 ? mon.deathLines : fallbackDeathLines;
  if (deathLines.length > 0 && !mon._deathQuoteShown) {
    mon._deathQuoteShown = true;
    ml.push(`${mon.name}「${pick(deathLines)}」`);
  }
  const _suicide = !!(killerMon && killerMon === mon);
  /* 分身の撃破はプレイヤーの撃破として扱う（経験値はプレイヤーへ入り、分身は成長しない） */
  const _cloneKill = !!killerMon?.isPlayerClone;
  if (_suicide) {
    ml.push(`${mon.name}は自滅した！`);
  } else if (killerMon && !_cloneKill) {
    ml.push(`${mon.name}は${killerMon.name}に倒された！`);
  } else if (noExp || !p) {
    ml.push(noExpCause
      ? `${mon.name}は${noExpCause}で倒れた！（経験値なし）`
      : `${mon.name}は消し飛んだ！(経験値なし)`);
  } else {
    const _soyMul = (p.soyExpTurns || 0) > 0 ? 1.3 : 1;
    const _expGain = Math.floor(mon.exp * _soyMul);
    ml.push(`${mon.name}を倒した！(+${_expGain}exp${_soyMul > 1 ? " 醤油効果!" : ""})`);
    p.exp += _expGain;
  }
  /* 先に撃破対象を消す。ドロップが骨の上に落ちて骨を壊しても、
     既に倒れた同じモンスターを骨の衝突対象として再処理しない。 */
  removeMonster(dg, mon);
  if (mon.isAltarPriest) {
    const priestKiller = killerMon && killerMon !== mon ? killerMon : noExpCause ? null : p;
    if (priestKiller && priestKiller.hp > 0) applyAltarPunishment(priestKiller, dg, ml, p, luFn);
  }
  triggerPetalDeathSleep(mon, dg, p, ml);
  if (mon.baseKind === "boss_flock_revenge" && !mon._flockRevengeClone) {
    const linkedClones = (dg.monsters || []).filter(clone =>
      clone._flockRevengeClone &&
      (clone._flockRevengeParentId === mon.id || (!clone._flockRevengeParentId && clone.baseKind === mon.baseKind)) &&
      clone.hp > 0,
    );
    for (const clone of linkedClones) {
      ml.push(`${clone.name}は本体の消滅とともに倒れた！`);
      killMonster(clone, dg, p, ml, luFn, noExp, killerMon, false, false, false, noExpCause);
    }
  }
  if (mon.baseKind === "boss_flock_stalker") {
    if (p) p.flockStalkerKilled = true;
    dg.flockStalkerKilled = true;
  }
  if (mon.isBoss && !mon.relicGuardian && Array.isArray(dg?.goalBarrierCells) && dg.goalBarrierCells.length > 0) {
    const hasLiveFloorBoss = (dg.monsters || []).some((other) => other && other !== mon && other.isBoss && !other.relicGuardian && (other.hp ?? 0) > 0);
    if (!hasLiveFloorBoss) {
      shatterGoalBarrier(dg, ml, p);
    }
  }
  placeMonsterLoot(dg, p, (landingPlayer, lootPlayer) =>
    dropDefeatedMonsterItems(mon, dg, ml, landingPlayer, lootPlayer, _goldPc));
  /* ピュロボロスは撃破方法やnoBone指定に関係なく、群れIDと個体番号を持つ骨を必ず残す。 */
  if (mon.pyrobolosGroupId) {
    dg.traps ||= [];
    const candidates = [];
    const seen = new Set();
    const addCandidate = (x, y) => {
      const key = `${x},${y}`;
      if (seen.has(key) || dg.map?.[y]?.[x] !== T.FLOOR ||
          (dg.stairUp?.x === x && dg.stairUp?.y === y) || (dg.stairDown?.x === x && dg.stairDown?.y === y) ||
          dg.traps.some(trap => trap.effect === "bone" && trap.pyrobolosGroupId === mon.pyrobolosGroupId && trap.x === x && trap.y === y)) return;
      seen.add(key);
      candidates.push({ x, y });
    };
    for (const [dx, dy] of DRO) addCandidate(mx + dx, my + dy);
    const rest = [];
    for (let y = 1; y < (dg.map?.length || 0) - 1; y++) for (let x = 1; x < (dg.map?.[y]?.length || 0) - 1; x++) {
      const key = `${x},${y}`;
      if (!seen.has(key) && dg.map[y]?.[x] === T.FLOOR) rest.push({ x, y });
    }
    rest.sort((a, b) => Math.max(Math.abs(a.x - mx), Math.abs(a.y - my)) - Math.max(Math.abs(b.x - mx), Math.abs(b.y - my)));
    for (const cell of rest) addCandidate(cell.x, cell.y);
    const pos = candidates.find(cell => !dg.traps.some(trap => trap.x === cell.x && trap.y === cell.y)) || candidates[0];
    if (pos && _goldPc) {
      ml.push(_goldPc.cursed ? `${mon.name}の骨は残らなかった。` : `${mon.name}の骨は金貨に変わった。`);
    } else if (pos) {
      dg.traps.push({
        id: uid(), name: "ピュロボロスの骨", effect: "bone", tile: 107,
        x: pos.x, y: pos.y, revealed: true, permanent: false,
        pyrobolosGroupId: mon.pyrobolosGroupId,
        pyrobolosMemberIndex: mon.pyrobolosMemberIndex,
        desc: "ピュロボロスの骨。同じ群れの個体が隣接すると復活することがある。飛び道具などで壊せる。",
        monData: {
          baseKind: mon.baseKind, name: mon.name, hp: mon.maxHp, maxHp: mon.maxHp,
          atk: mon.atk, def: mon.def, exp: mon.exp, speed: mon.speed ?? 1, tile: mon.tile,
          kind: mon.kind, monLevel: mon.monLevel || 1, levels: mon.levels,
          isBoss: true, bossTier: mon.bossTier, maxAttacks: mon.maxAttacks,
          explosionImmune: true,
          pyrobolosGroupId: mon.pyrobolosGroupId,
          pyrobolosMemberIndex: mon.pyrobolosMemberIndex,
        },
      });
      ml.push(`${mon.name}は骨を残した。`);
    } else {
      ml.push(`${mon.name}の骨を置く床が見つからなかった。`);
    }
  }
  /* スケルトン：50%で骨を残し5ターン後に復活（復活抑制下では骨を残さない） */
  else if (!noBone && mon.baseKind === "skeleton" && Math.random() < 0.5) {
    if (_goldPc) {
      /* 黄金の魔方陣：骨も金貨に変わり残らない */
      ml.push(_goldPc.cursed ? `${mon.name}の骨は残らなかった。` : `${mon.name}の骨は金貨に変わった。`);
    } else if (_reviveBlocked) {
      ml.push(REVIVAL_SUPPRESS_MSG);
      ml.push(`${mon.name}の骨は散らばって消えた。`);
    } else {
      /* 骨の配置先：アイテム・罠・階段・大箱・泉と重ならないマスをDRO(24マス)で探す */
      const _boneBlocked = (bx, by) => {
        const _tile = dg.map[by]?.[bx];
        if (!_tile || _tile === T.WALL || _tile === T.BWALL) return true;
        if (_tile === T.SD || _tile === T.SU) return true;
        if (statueAt(dg, bx, by)) return true;
        if (dg.items.some(i => i.x === bx && i.y === by)) return true;
        if (dg.traps.some(t => t.x === bx && t.y === by)) return true;
        if (dg.bigboxes?.some(b => b.x === bx && b.y === by)) return true;
        if (dg.springs?.some(s => s.x === bx && s.y === by)) return true;
        if (dg.oilyTiles?.some(t => t.x === bx && t.y === by)) return true;
        return false;
      };
      /* 足元が空いていればその場、塞がっていれば DRO 順で最初の空きマス */
      let _bx = null, _by = null;
      for (const [dx, dy] of DRO) {
        if (!_boneBlocked(mx + dx, my + dy)) { _bx = mx + dx; _by = my + dy; break; }
      }
      if (_bx === null) {
        ml.push(`${mon.name}の骨は行き場がなく消えた。`);
      } else {
      dg.traps.push({
        id: uid(), name: "骨", effect: "bone", tile: 107,
        x: _bx, y: _by, revealed: true, permanent: false,
        reviveIn: 5,
        desc: `倒れた${mon.name}の骨。あと5ターンで復活するかもしれない。踏んでも何も起きない。`,
        monData: { baseKind: mon.baseKind, name: mon.name, hp: mon.maxHp, maxHp: mon.maxHp,
          atk: mon.atk, def: mon.def, exp: mon.exp, speed: mon.speed ?? 1, tile: mon.tile,
          kind: mon.kind, monLevel: mon.monLevel || 1, levels: mon.levels }
      });
      ml.push(`${mon.name}の骨が残った...5ターン後に復活するかもしれない。`);
      }
    }
  }
  /* 拘束していた敵が死んだ場合：拘束状態を解除 */
  if ((mon.subtype === "grabber" || mon.subtype === "giantEel") && p && p.capturedBy === mon.id) {
    p.capturedBy = null;
    ml.push(mon.subtype === "giantEel" ? "拘束から解放された！" : "捕獲から解放された！");
  }
  if (!skipKillerLevelUp && !_suicide && killerMon && !killerMon.isPlayerClone && (killerMon.hp ?? 0) > 0 && dg.monsters?.includes(killerMon)) {
    monLevelUp(killerMon, dg, ml);
  } else if ((!killerMon || killerMon.isPlayerClone) && luFn && p) {
    luFn(p, ml);
  }
  _triggerExplosionPentacle(mx, my, dg, p, ml, luFn);
}

/* ===== 直線投擲の共通処理（公開API） =====
 * shooter: 投擲元 ({x, y, name, hp?, atk?})。hp未定義の場合は仮想射手扱いで反射時のダメージを適用しない（押し出し用）
 * item: 投げられるアイテム（type別に命中時挙動が分岐：potion→splash、pot→中身散乱、wand→効果発動、他→投擲ダメージ）
 * range: 飛距離（壁・敵・スプリング等で停止）
 * 戻り値: {x, y, consumed, splash?, spring?, bigbox?, gacha?, hitMonster?, hitPlayer?}
 *   shop chargeなどの post-processing は呼び出し側で行う
 *
 * 用途例:
 *   - 吹き飛ばしの杖でアイテム飛翔
 *   - 弾き師(itemblast)が所持品を弾く
 *   - 盗投士(stealthrower)が盗んだアイテムを投げる
 *   - 将来: 落ちているアイテムを投げてくる敵
 *   - 将来: アイテム飛翔系の新規杖
 */
export function dropProjectileAtFeetByGravity(shooter, dg, item, ml, p, luFn = null, opts = {}) {
  const {
    bbFn = null,
    nameFn = null,
    verb = "投げた",
    label = null,
    killerMon = null,
    sourceIsPlayer = !killerMon,
    alreadyAnnounced = false,
    gravityAnnounce = null,
  } = opts;
  const gx = shooter.x, gy = shooter.y;
  const itemLabel = label || (nameFn ? nameFn(item) : resolveItemName(item));
  if (gravityAnnounce) {
    ml.push(`${gravityAnnounce}しかし重力の魔方陣の力でそのまま足元に落ちた！`);
  } else if (alreadyAnnounced) {
    ml.push(`しかし重力の魔方陣の力で${itemLabel}はそのまま足元に落ちた！`);
  } else {
    ml.push(`${itemLabel}を${verb}！しかし重力の魔方陣の力でそのまま足元に落ちた！`);
  }
  const spr = dg.springs?.find((s) => s.x === gx && s.y === gy);
  if (spr) {
    soakItemIntoSpring(spr, item, ml, dg, nameFn, p);
    return { x: gx, y: gy, consumed: true, spring: spr };
  }
  const bb = dg.bigboxes?.find((b) => b.x === gx && b.y === gy);
  if (bb && bbFn) {
    bbFn(bb, item, dg, ml);
    return { x: gx, y: gy, consumed: true, bigbox: bb };
  }
  if (item.type === "potion") {
    if (triggerThrownItemLandingTrap(dg, gx, gy, item, p, ml, { nameFn, luFn, bbFn, killerMon, sourceIsPlayer })) {
      return { x: gx, y: gy, consumed: true };
    }
    if (item._hitokuibako) {
      if (!revealHitokuibakoItem(dg, item, p, ml, { x: gx, y: gy, beforeName: itemLabel, luFn })) {
        placeItemAt(dg, gx, gy, item, ml, new Set(), 0, p);
      }
      return { x: gx, y: gy, consumed: true };
    }
    if (item.effect === "water") applyWaterSplash(dg, gx, gy, !!item.blessed, !!item.cursed, ml, p, luFn, nameFn);
    else splashPotion(dg, gx, gy, item.effect, item.value || 0, p, ml, luFn, !!item.blessed, !!item.cursed, nameFn, killerMon);
    return { x: gx, y: gy, consumed: true, splash: true };
  }
  if (item.type === "pot") {
    if (triggerThrownItemLandingTrap(dg, gx, gy, item, p, ml, { nameFn, luFn, bbFn, killerMon, sourceIsPlayer })) {
      return { x: gx, y: gy, consumed: true };
    }
    if (item._hitokuibako) {
      if (!revealHitokuibakoItem(dg, item, p, ml, { x: gx, y: gy, beforeName: itemLabel, luFn })) {
        placeItemAt(dg, gx, gy, item, ml, new Set(), 0, p);
      }
      return { x: gx, y: gy, consumed: true };
    }
    scatterPotContents(item, dg, gx, gy, p, ml, luFn, nameFn, { killerMon, sourceIsPlayer });
    return { x: gx, y: gy, consumed: true };
  }
  if (item.type === "bottle") {
    if (triggerThrownItemLandingTrap(dg, gx, gy, item, p, ml, { nameFn, luFn, bbFn, killerMon, sourceIsPlayer })) {
      return { x: gx, y: gy, consumed: true };
    }
    if (item._hitokuibako) {
      if (!revealHitokuibakoItem(dg, item, p, ml, { x: gx, y: gy, beforeName: itemLabel, luFn })) {
        placeItemAt(dg, gx, gy, item, ml, new Set(), 0, p);
      }
      return { x: gx, y: gy, consumed: true };
    }
    ml.push(`${itemLabel}は足元で割れた！`);
    return { x: gx, y: gy, consumed: true };
  }
  if (item.type === "arrow" && item.bombArrow) {
    const atk = (item.atk || 6) + ((item.count || 1) > 1 ? item.count : 0);
    detonateBombArrow(gx, gy, item, dg, p, ml, luFn, atk, nameFn);
    return { x: gx, y: gy, consumed: true };
  }
  const placed = placeItemAt(dg, gx, gy, item, ml, new Set(), 0, p);
  return { x: item.x ?? gx, y: item.y ?? gy, consumed: !placed };
}

export function throwItemAlongLine(shooter, dg, item, dx, dy, range, ml, p, luFn, opts = {}) {
  const deferredStatueSpawns = item.type === "potion" ? [] : null;
  try {
    return _throwItemAlongLine(shooter, dg, item, dx, dy, range, ml, p, luFn, opts, deferredStatueSpawns);
  } finally {
    deferredStatueSpawns?.forEach(spawn => spawn());
  }
}

function _throwItemAlongLine(shooter, dg, item, dx, dy, range, ml, p, luFn, opts, deferredStatueSpawns) {
  if (shooter && !(shooter.magicImmune && !shooter.sealed) && hasGravityPentacle(dg, shooter.x, shooter.y)) {
    return dropProjectileAtFeetByGravity(shooter, dg, item, ml, p, luFn, {
      bbFn: opts.bbFn || null,
      nameFn: opts.nameFn || null,
      killerMon: opts.killerMon || null,
      sourceIsPlayer: opts.sourceIsPlayer ?? !opts.killerMon,
      alreadyAnnounced: true,
      gravityAnnounce: opts.gravityAnnounce || null,
    });
  }
  if (item?.rightStone) {
    dx = 1;
    dy = 0;
    range = 0;
    for (let distance = 1; distance <= 3; distance++) {
      const tx = shooter.x + distance, ty = shooter.y;
      if (tx < 0 || tx >= MW || ty < 0 || ty >= MH || dg.map[ty]?.[tx] === T.WALL || dg.map[ty]?.[tx] === T.BWALL) break;
      range = distance;
    }
    opts = { ...opts, wind: false, terminalOnly: true, homingTarget: null, animColor: "#aaaaaa" };
  }
  const {
    hitChance = 1,
    forceMiss = false,
    calcPlDmg = null,
    missLandFn = null,
    bbFn = null,
    nameFn = null,
    applyWandFn = null,
    killerMon: initialKillerMon = null,
    reflectorRange = range,
    homingTarget = null,
    bypassDodgemole = false,
    skipProjectileAnim = false,
    wind = true,
    animColor = item.type === "potion" ? "#88ccff" : "#ffdd44",
    monHitMsg = (target, dmg) => `飛んできた${resolveItemName(item, nameFn)}が${target.name}に命中！${dmg}ダメージ！`,
    plHitMsg = (dmg) => `飛んできた${resolveItemName(item, nameFn)}が${pl()}に命中！${dmg}ダメージ！`,
    potHitMsg = (target, dmg) => `飛んできた${resolveItemName(item, nameFn)}が${target.name}に当たって割れた！${dmg}ダメージ！`,
    potPlHitMsg = (dmg) => `飛んできた${resolveItemName(item, nameFn)}が${pl()}に当たって割れた！${dmg}ダメージ！`,
    /* 薬瓶/杖の命中前置きメッセージ（splash/applyWandの前に push される） */
    potionHitMsg = null,         /* (target) => string|null */
    potionPlHitMsg = null,       /* () => string|null */
    wandHitMsg = null,           /* (target) => string|null */
    wandPlHitMsg = null,         /* () => string|null */
    /* 着弾位置別メッセージ（指定があれば push） */
    springLandMsg = null,        /* (spr, lx, ly) => string|null */
    bigboxLandMsg = null,        /* (bb, lx, ly) => string|null */
    gachaLandMsg = null,         /* (machine, lx, ly) => string|null */
    noHitLandMsg = null,         /* (lx, ly, item) => string|null（壁/末端で何にも当たらず着地時） */
    deathCausePhrase = `飛んできた${resolveItemName(item)}に`,
  } = opts;

  let killerMon = initialKillerMon;
  let reflectedBy = null;
  let reflectedDirection = null;
  const sourceIsPlayer = () => reflectedBy ? false : (opts.sourceIsPlayer ?? !killerMon);

  const _isPotion = item.type === "potion";
  const _isPot = item.type === "pot";
  const _isWand = item.type === "wand";
  const _isBombArrow = item.type === "arrow" && item.bombArrow;
  const _isPierceArrow = item.type === "arrow" && item.pierce;
  const _itemName = nameFn ? nameFn(item) : resolveItemName(item);
  const res = { x: shooter.x, y: shooter.y, consumed: false };
  /* _resolveBolt は壁・射程端でコールバック後に戻るため、最後の有効マスを
     resへ引き継ぐ。これがないと投擲物が発射地点扱いになり、遮蔽物の裏で
     消えたように見える。 */
  let _terminalStop = null;
  const _trapFt = new Set();

  /* 通常投擲ダメージ計算（防具・指輪・巻物・壺・空き瓶も種別補正を反映） */
  const _projDmg = (def = 0) => calcProjectileDmg(p, thrownItemAttack(item), def);
  /* 壺は補正攻撃力5で通常の投擲ダメージ計算を使う */
  const _potDmg = (def = 0) => calcProjectileDmg(p, 5, def);

  const hitMonster = (mon, mlx, _prevX, _prevY, hitX = mon.x, hitY = mon.y) => {
    if (forceMiss) {
      mlx.push(`${_itemName}は${mon.name}に当たらなかった！`);
      res.missedPlayer = true; res.x = hitX; res.y = hitY;
      return;
    }
    if (absorbProjectileIntoMonster(mon, item, dg, p, mlx, luFn, {
      bbFn,
      killerMon,
      sourceIsPlayer: sourceIsPlayer(),
      fireTrapFn: opts.fireTrapFn,
      nameFn,
    })) {
      res.consumed = true; res.swallowed = true; res.x = hitX; res.y = hitY; res.hitMonster = mon;
      return;
    }
    if (item?._hitokuibako) {
      applyHitokuibakoPhysicalHitToMonster(item, mon, dg, p, mlx, luFn, {
        nameFn,
        killerMon,
        scaleSourceMon: initialKillerMon,
        hitMessage: monHitMsg,
      });
      res.consumed = true; res.x = hitX; res.y = hitY; res.hitMonster = mon; res._hitokuibakoHit = true;
      return;
    }
    if (shooter === p && !reflectedBy && mon.type === "shopkeeper") markShopkeeperHostileToPlayer(mon, dg, p, mlx);
    else if (killerMon && mon.type === "shopkeeper") beginNpcRetaliation(mon, killerMon, mlx);
    if (_isPotion) {
      if (potionHitMsg) { const _m = potionHitMsg(mon); if (_m) mlx.push(_m); }
      res.consumed = true; res.splash = true; res.x = hitX; res.y = hitY; res.hitMonster = mon;
      return;
    }
    if (_isWand) {
      if (wandHitMsg) { const _m = wandHitMsg(mon); if (_m) mlx.push(_m); }
      res.consumed = true; res.x = hitX; res.y = hitY; res.hitMonster = mon;
      return;
    }
    applyThrownItemToMonster(item, mon, dg, p, mlx, luFn, {
      nameFn, killerMon, scaleSourceMon: initialKillerMon, hitMessage: _isPot ? potHitMsg : monHitMsg,
    });
    res.consumed = true; res.x = hitX; res.y = hitY; res.hitMonster = mon;
  };

  _resolveBolt(shooter, dg, p, ml, luFn, {
    isPlayerShooter: shooter === p,
    dx, dy,
    baseRange: range,
    calcPlDmg: calcPlDmg || undefined,
    terminalOnly: !!opts.terminalOnly,
    reflectorRange,
    boltName: _itemName,
    hitChance,
    animColor,
    wind,
    pierce: _isPierceArrow,
    // 命中率100%でも魔方陣・防具・聖域で回避されるため、常に着地点を記録する。
    onMiss: (lx, ly) => {
      res.x = lx; res.y = ly; res.missedPlayer = true;
    },
    monsterMissMessage: item.rightStone ? mon => {
      const dodgeMode = getDodgePentacleMode(dg, mon.x, mon.y);
      if (dodgeMode === "dodge") return `みかわしの魔方陣の加護で${mon.name}に${_itemName}が当たらなかった！`;
      if (forceMiss || (dodgeMode !== "sure" && checkMonsterEvasion(mon, { baseMissRate: 0.05, sureHit: shooter.subtype === "potionhealer" }))) {
        return `${_itemName}は${mon.name}に当たらなかった！`;
      }
      return null;
    } : null,
    onMonsterBarrier: item.rightStone ? (mon, x, y) => {
      Object.assign(res, { x, y, hitMonster: mon, consumed: true });
    } : null,
    onMonHit: hitMonster,
    onReflectedMonHit: (mon, mlx, hitX, hitY, reflector, hitDx, hitDy) => {
      killerMon = reflectedBy = reflector;
      reflectedDirection = { dx: hitDx, dy: hitDy };
      hitMonster(mon, mlx, hitX, hitY, hitX, hitY);
    },
    customPlHit: (mlx) => {
      if (item?._hitokuibako) {
        applyHitokuibakoPhysicalHitToPlayer(item, dg, p, mlx, {
          nameFn,
          scaleSourceMon: sourceIsPlayer() ? null : initialKillerMon,
          resolveParalysis: false,
          deathCause: reflectedBy?.name
            ? `${reflectedBy.name}に跳ね返された${resolveItemName(item, nameFn)}に当たって`
            : killerMon?.name
              ? `${killerMon.name}が投げた${resolveItemName(item, nameFn)}に当たって`
              : deathCausePhrase,
          hitMessage: (dmg) => plHitMsg(dmg) + frozenPhysicalLabel(p),
        });
        res.consumed = true; res.x = p.x; res.y = p.y; res.hitPlayer = true; res._hitokuibakoHit = true;
        return;
      }
      if (_isPotion) {
        if (potionPlHitMsg) { const _m = potionPlHitMsg(); if (_m) mlx.push(_m); }
        res.consumed = true; res.splash = true; res.x = p.x; res.y = p.y; res.hitPlayer = true;
        return;
      }
      if (_isWand) {
        if (wandPlHitMsg) { const _m = wandPlHitMsg(); if (_m) mlx.push(_m); }
        res.consumed = true; res.x = p.x; res.y = p.y; res.hitPlayer = true;
        return;
      }
      let dmg = _isPot ? _potDmg(calcPlayerDefense(p)) : _projDmg(calcPlayerDefense(p));
      dmg = applyFrozenPhysicalMult(dmg, p);
      if (!sourceIsPlayer()) dmg = monScaleOutgoingDamage(initialKillerMon, dmg);
      p.deathCause = reflectedBy?.name
        ? `${reflectedBy.name}に跳ね返された${resolveItemName(item, nameFn)}に当たって`
        : killerMon?.name
          ? `${killerMon.name}が投げた${resolveItemName(item, nameFn)}に当たって`
          : deathCausePhrase;
      p.hp -= dmg;
      const _plHit = (_isPot ? potPlHitMsg(dmg) : plHitMsg(dmg)) + frozenPhysicalLabel(p);
      mlx.push(_plHit);
      interruptPlayerSleep(p, mlx);
      /* ヤバイ食料：追加ダメ+状態異常複合 */
      if (item.type === "food" && item.yabai) {
        const _yDmg = rng(15, 25);
        p.hp -= _yDmg;
        if (reflectedBy?.name) p.deathCause = "跳ね返されたヤバイ食料に当たって";
        else if (killerMon?.name) p.deathCause = `${killerMon.name}が投げたヤバイ食料に当たって`;
        mlx.push(`ヤバイ食料がぶつかって食べさせられた！さらに${_yDmg}ダメージ！`);
        if (hasRingEffect(p, "antidote_ring")) {
          mlx.push("毒消しの指輪が毒を防いだ！");
        } else {
          const _poison = applyYabaiPoison(p, "player", { sourceName: reflectedBy?.name || killerMon?.name || null });
          mlx.push(statusResultMessage(_poison, `食中毒になった！毒状態(${_poison.turns}ターン)になった！${_poison.atkLoss > 0 ? `攻撃力が${_poison.atkLoss}下がった！` : ""}`));
        }
        if (!isStatusImmune(p, mlx)) {
          const _yConfuseT = statusTurns("confuse", { kind: "player" });
          const _yBewitchT = statusTurns("bewitch", { kind: "player" });
          const _ySlowT = statusTurns("slow", { kind: "player" });
          const _yAilments = [];
          if (hasAbility(p.armor, "confuse_proof")) {
            mlx.push("防具が混乱を防いだ！(耐混乱)");
          } else if (applyPlayerConfusion(p, _yConfuseT, mlx)) {
            _yAilments.push(`混乱(${_yConfuseT}ターン)`);
          }
          if (hasAbility(p.armor, "bewitch_proof")) {
            mlx.push("防具が幻惑を防いだ！(耐惑わし)");
          } else {
            p.bewitchedTurns = (p.bewitchedTurns || 0) + _yBewitchT;
            _yAilments.push(`幻惑(${_yBewitchT}ターン)`);
          }
          if (hasAbility(p.armor, "slow_proof")) {
            mlx.push("防具が鈍足を防いだ！(耐鈍足)");
          } else {
            p.slowTurns = (p.slowTurns || 0) + _ySlowT;
            _yAilments.push(`鈍足(${_ySlowT}ターン)`);
          }
          if (_yAilments.length > 0) mlx.push(`${_yAilments.join("・")}状態になった！`);
        }
      } else if (item.type === "food" && item.rotten && !item.yabai) {
        if (hasRingEffect(p, "antidote_ring")) {
          mlx.push("毒消しの指輪が毒を防いだ！");
        } else {
          const _poison = applyPlayerPoison(p, { sourceName: reflectedBy?.name || killerMon?.name || null });
          mlx.push(statusResultMessage(_poison, `腐った食料がぶつかった！毒状態(${_poison.turns}ターン)になった！${_poison.atkLoss > 0 ? "攻撃力が下がった！" : ""}`));
        }
      }
      applyFoodEffectsOnHit(item, "player", p, dg, p, mlx, luFn, killerMon);
      res.consumed = true; res.x = p.x; res.y = p.y; res.hitPlayer = true;
    },
    homingTarget,
    bypassDodgemole,
    skipProjectileAnim,
    deferredStatueSpawns,
    onSpring: (spr, lx, ly, mlx) => {
      if (springLandMsg) { const _m = springLandMsg(spr, lx, ly); if (_m) mlx.push(_m); }
      res.consumed = true; res.spring = spr; res.x = lx; res.y = ly;
    },
    onBigbox: (bb, lx, ly, mlx, prevX, prevY) => {
      if (item.type === "goal") {
        const canLand = (x, y) => !isFloorOccupancyBlocked(dg, x, y, { ignore: item, allowMonster: true, allowPlayer: true, allowTrap: true });
        if (canLand(prevX, prevY)) {
          _terminalStop = { x: prevX, y: prevY };
        } else {
          const canLandByBox = ([ox, oy]) => canLand(lx + ox, ly + oy);
          const nearOffset = DRO.find(offset => {
            const [ox, oy] = offset;
            return ox * (lx - prevX) + oy * (ly - prevY) <= 0 && canLandByBox(offset);
          }) ?? DRO.find(canLandByBox);
          if (nearOffset) {
            _terminalStop = { x: lx + nearOffset[0], y: ly + nearOffset[1] };
          } else {
            const { path } = traceProjectilePath(dg, shooter.x, shooter.y, dx, dy, range, {
              wind, stopAtMon: false, stopAtContainers: true,
            });
            _terminalStop = path.reverse().find(({ x, y }) => canLand(x, y)) ?? { x: shooter.x, y: shooter.y };
          }
        }
        mlx.push(`${_itemName}は大箱に弾かれて床に落ちた。`);
        return;
      }
      if (bigboxLandMsg) { const _m = bigboxLandMsg(bb, lx, ly); if (_m) mlx.push(_m); }
      res.consumed = true; res.bigbox = bb; res.x = lx; res.y = ly;
    },
    onGacha: _isPotion ? (machine, lx, ly, mlx) => {
      if (gachaLandMsg) { const _m = gachaLandMsg(machine, lx, ly); if (_m) mlx.push(_m); }
      res.consumed = true; res.gacha = machine; res.x = lx; res.y = ly;
    } : null,
    onStatue: (statue, lx, ly) => {
      /* 石像に当たった投擲物は、石像を壊した時点で消費する。 */
      res.consumed = true; res.hitStatue = statue; res.x = lx; res.y = ly;
    },
    onSelfHit: (mon, lx, ly) => {
      /* 風で射手自身に戻った場合も、敵に実際に命中したので消費する。 */
      if (item?._hitokuibako) {
        applyHitokuibakoPhysicalHitToMonster(item, mon, dg, p, ml, luFn, {
          nameFn,
          killerMon,
          scaleSourceMon: initialKillerMon,
          hitMessage: monHitMsg,
        });
        res._hitokuibakoHit = true;
      }
      res.consumed = true; res.hitMonster = mon; res.x = lx; res.y = ly;
    },
    onEnemyProjectileHit: (projectile, lx, ly) => {
      res.consumed = true; res.hitEnemyProjectile = projectile; res.x = lx; res.y = ly;
    },
    onWallStop: (lx, ly) => {
      _terminalStop = { x: lx, y: ly, hitWall: true };
    },
    onFlyOff: (lx, ly, _mlx, { hitWall = false } = {}) => {
      _terminalStop = { x: lx, y: ly, hitWall };
    },
  });

  if (_terminalStop) {
    res.x = _terminalStop.x;
    res.y = _terminalStop.y;
  }

  /* 薬瓶・壺は壁に当たると先に割れる。射程端や回避で床に落ちる時は罠が先。 */
  const _noHit = !res.spring && !res.bigbox && !res.gacha && !res.hitMonster && !res.hitPlayer && !res.hitStatue && !res.hitEnemyProjectile;
  const breaksOnWall = _terminalStop?.hitWall && (_isPotion || _isPot);
  const caughtByTrap = _noHit && !breaksOnWall && (!res.missedPlayer || _isPotion || _isPot) &&
    triggerThrownItemLandingTrap(dg, res.x, res.y, item, p, ml, { nameFn, luFn, bbFn, ft: _trapFt });
  if (caughtByTrap) res.consumed = true;

  /* 偽アイテムが命中・泉・大箱などで消費された場合は、紐付いた本体も消す。
     何にも当たらず着地する場合だけ、偽アイテムとして床に残す。 */
  if (item.itemMimicId && (res.consumed || res.spring || res.bigbox || res.gacha || res.hitStatue || res.hitEnemyProjectile)) {
    destroyItemMimicFloorItem(dg, item);
    dg.items = dg.items.filter(i => i !== item);
  }
  /* 薬瓶も含め、着地罠で消費された道具に破損・薬液などを重ねない。 */
  if (caughtByTrap) return res;

  /* 薬瓶・壺は外れても着地点で割れる。他の外れた投擲物は破損・爆発せず落とす。
     貫通中に別の対象へ命中した場合は、その着弾処理を優先する。 */
  if (res.swallowed) return res;
  const _breaksHitokuibako = !!item?._hitokuibako && (
    res._hitokuibakoHit ||
    res.hitStatue ||
    res.gacha ||
    res.hitEnemyProjectile ||
    ((_isPotion || item.type === "bottle" || _isBombArrow) && !res.spring && !res.bigbox)
  );
  if (_breaksHitokuibako) {
    res.consumed = true;
    if (!revealHitokuibakoItem(dg, item, p, ml, { x: res.x, y: res.y, beforeName: _itemName, luFn })) {
      placeItemAt(dg, res.x, res.y, item, ml, new Set(), 0, p);
    }
    return res;
  }
  if (res.missedPlayer && !res.consumed && !_isPotion && !_isPot) {
    if (missLandFn) missLandFn(res.x, res.y, item, ml);
    else placeItemAt(dg, res.x, res.y, item, ml, new Set(), 0, p);
    return res;
  }

  /* 着弾後のアイテム種別ごとの処理 */
  /* noHitLandMsg：何も命中せず着地（壁/末端）した時のメッセージ。spring/bigbox は専用msg利用、対象命中時は不要 */
  if (res.spring) {
    const allowWish = sourceIsPlayer() && typeof opts.onSpringWish === "function";
    const result = soakItemIntoSpring(res.spring, item, ml, dg, nameFn, p, { allowWish });
    if (result.wish) opts.onSpringWish(res.spring);
  } else if (res.bigbox) {
    if (bbFn) bbFn(res.bigbox, item, dg, ml, {
      killerMon, sourceIsPlayer: sourceIsPlayer(), fireTrapFn: opts.fireTrapFn,
    });
    else { const ft = new Set(); placeItemAt(dg, res.x, res.y, item, ml, ft); }
  } else if (res.gacha) {
    /* ガチャマシーンには薬瓶だけが着弾対象になる。通常の薬液処理で破壊判定も行う。 */
    splashPotion(dg, res.x, res.y, item.effect, item.value || 0, p, ml, luFn, item.blessed || false, item.cursed || false, nameFn, killerMon);
  } else if (_isPotion) {
    if (_noHit && noHitLandMsg) { const _m = noHitLandMsg(res.x, res.y, item); if (_m) ml.push(_m); }
    const hpBeforeSplash = p?.hp;
    res.consumed = true;
    res.splash = true;
    splashPotion(dg, res.x, res.y, item.effect, item.value || 0, p, ml, luFn, item.blessed || false, item.cursed || false, nameFn, killerMon);
    // 瓶は外れていても、飛沫の実ダメージは敵攻撃の表示へ通知する。
    if (res.missedPlayer && p && p.hp < hpBeforeSplash) res.hitPlayer = true;
  } else if (_isPot) {
    if (_noHit && noHitLandMsg) { const _m = noHitLandMsg(res.x, res.y, item); if (_m) ml.push(_m); }
    const hpBeforeBreak = p?.hp;
    res.consumed = true;
    scatterPotContents(item, dg, res.x, res.y, p, ml, luFn, nameFn, {
      killerMon, sourceIsPlayer: sourceIsPlayer(), fireTrapFn: opts.fireTrapFn,
    });
    if (res.missedPlayer && p && p.hp < hpBeforeBreak) res.hitPlayer = true;
  } else if (_isWand) {
    if (res.hitMonster || res.hitPlayer) {
      const _twSnap = { type: "wand", effect: item.effect, charges: item.charges ?? 0, blessed: !!item.blessed, cursed: !!item.cursed, name: item.name };
      const _twDx = reflectedDirection?.dx ?? (Math.sign(res.x - shooter.x) || 1);
      const _twDy = reflectedDirection?.dy ?? (Math.sign(res.y - shooter.y) || 0);
      const _twOpts = res.hitMonster
        ? { singleTargetKind: "monster", singleTarget: res.hitMonster, effectDx: _twDx, effectDy: _twDy }
        : { singleTargetKind: "player", singleTarget: p, effectDx: -_twDx, effectDy: -_twDy };
      _triggerWandBreakEffect(_twSnap, res.x, res.y, dg, p, ml, luFn, {
        ..._twOpts, killerMon, sourceIsPlayer: sourceIsPlayer(),
        fireTrapFn: opts.fireTrapFn, nameFn,
      });
    } else if (!res.hitStatue) {
      if (_noHit && noHitLandMsg) { const _m = noHitLandMsg(res.x, res.y, item); if (_m) ml.push(_m); }
      placeItemAt(dg, res.x, res.y, item, ml, _trapFt, 0, p);
    }
  } else if (_isBombArrow) {
    detonateBombArrow(res.x, res.y, item, dg, p, ml, luFn, item.atk || 6, nameFn);
  } else if (_isPierceArrow) {
    /* 貫きの矢：終端で消滅（床に置かない） */
    if (_noHit && noHitLandMsg) { const _m = noHitLandMsg(res.x, res.y, item); if (_m) ml.push(_m); }
  } else if (!res.consumed) {
    if (_noHit && noHitLandMsg) { const _m = noHitLandMsg(res.x, res.y, item); if (_m) ml.push(_m); }
    placeItemAt(dg, res.x, res.y, item, ml, _trapFt, 0, p);
  }

  return res;
}

export function resolveMonsterForcedMoveLanding(mon, dg, p, ml, luFn, killerMon = null, killFn = killMonster) {
  if (!mon || !dg?.monsters?.includes(mon)) return false;
  if (p?.capturedBy) releaseInvalidCapture(p, dg, ml);
  if (!inMagicSealRoom(mon.x, mon.y, dg) &&
      dg.pentacles?.some(pc => pc.kind === "sanctuary" && monsterBodyCells(mon).some(c => c.x === pc.x && c.y === pc.y))) {
    applySanctuaryForcedLanding(mon, dg, p, ml, luFn, killerMon, killFn);
    return !dg.monsters.includes(mon);
  }
  return drownMonsterIfNeeded(mon, dg, p, ml, luFn, killerMon);
}

export function applyMeleeKnockbackAura(attackMon, dg, p, dx, dy, ml, luFn, killFn = killMonster) {
  if (!attackMon || attackMon.hp <= 0 || !dg.monsters.includes(attackMon)) return;
  if ((attackMon.magicImmune && !attackMon.sealed) || !dg.pentacles?.length || inMagicSealRoom(p.x, p.y, dg)) return;
  const _kbRoom = findRoom(dg.rooms, p.x, p.y);
  const _kbPcP = _kbRoom && dg.pentacles.find(pc =>
    pc.kind === "knockback_aura" && findRoom(dg.rooms, pc.x, pc.y) === _kbRoom);
  if (!_kbPcP || hasGravityPentacle(dg, attackMon.x, attackMon.y)) return;
  const _kbDist = _kbPcP.cursed ? 1 : _kbPcP.blessed ? 99 : 5;
  pushEntity(dg, attackMon.x, attackMon.y, dx, dy, _kbDist, ml, "monster", attackMon, p, luFn, 5, null, {
    killFn,
    onMoved: moved => ml.push(`${_kbPcP.name}の力で${attackMon.name}が${moved}マス吹き飛んだ！`),
  });
}

export function applyWeaponKnockback(attackMon, dg, p, dx, dy, ml, luFn, killFn = killMonster) {
  if (!attackMon || attackMon.hp <= 0 || !dg.monsters.includes(attackMon)) return;
  if (!(attackMon.magicImmune && !attackMon.sealed) && hasGravityPentacle(dg, attackMon.x, attackMon.y)) {
    ml.push(`重力の魔方陣の力で${attackMon.name}への吹き飛ばしが無効になった！`);
    return;
  }
  if (attackMon.forcedMoveImmune) {
    ml.push(`${attackMon.name}は強制移動を受けない！`);
    return;
  }
  const kx = attackMon.x + dx, ky = attackMon.y + dy;
  if (
    kx >= 0 && kx < MW && ky >= 0 && ky < MH &&
    dg.map[ky][kx] !== T.WALL && dg.map[ky][kx] !== T.BWALL &&
    canPlaceMonsterBody(dg, attackMon, kx, ky, p) &&
    !monsterBodyCells(attackMon, kx, ky).some(c => statueAt(dg, c.x, c.y))
  ) {
    attackMon.x = kx;
    attackMon.y = ky;
    ml.push(`${attackMon.name}は吹き飛んだ！`);
    if ((attackMon.immobileTurns || 0) > 0) {
      attackMon.immobileTurns = 0;
      ml.push(`${attackMon.name}の移動封じが解けた！`);
    }
    resolveMonsterForcedMoveLanding(attackMon, dg, p, ml, luFn, null, killFn);
  }
}

export function pushEntity(dg, x, y, dx, dy, dist, ml, kind, entity, p, luFn, collisionAtk = 5, killerMon = null, opts = {}) {
  const _impact = collisionAtk > 0 ? collisionAtk : 5;
  const _killFn = opts?.killFn || killMonster;
  const _damageMonsterOnCollision = (monster, damage) => {
    if (!monster || !(damage > 0) || consumeBarrier(monster, ml)) return 0;
    const finalDmg = clampDmgFixed(monster, damage, true);
    monster.hp -= finalDmg;
    wakeIfDormant(monster, ml);
    resolveParalysisHit(monster, ml);
    triggerMushroomCounterSpore(monster, dg, p, ml);
    if (monster.type === "shopkeeper" && monster.hp > 0) {
      if (killerMon) {
        beginNpcRetaliation(monster, killerMon, ml);
      } else if (p) {
        markShopkeeperHostileToPlayer(monster, dg, p, ml);
      }
    }
    return finalDmg;
  };
  const _damagePlayerOnCollision = (damage, deathCause) => {
    if (!p || !(damage > 0) || consumeBarrier(p, ml)) return 0;
    p.deathCause = deathCause;
    p.hp -= damage;
    interruptPlayerSleep(p, ml);
    resolveParalysisHit(p, ml);
    return damage;
  };
  const _isFloorObj = kind === "trap" || kind === "vent" || kind === "pentacle";
  if (kind === "monster" && !(entity?.magicImmune && !entity?.sealed) && hasGravityPentacle(dg, x, y)) {
    if (ml) ml.push(`重力の魔方陣の力で${entity.name}への強制移動が無効になった！`);
    return { x, y, consumed: false, blocked: true };
  }
  if (kind === "player" && hasGravityPentacle(dg, x, y)) {
    if (ml) ml.push("重力の魔方陣の力で強制移動が無効になった！");
    return { x, y, consumed: false, blocked: true };
  }
  if (_isFloorObj && hasGravityPentacle(dg, x, y)) {
    if (ml) ml.push("重力の魔方陣の力で吹き飛ばしが無効になった！");
    return { x, y, consumed: false, blocked: true };
  }
  if (kind === "monster" && entity?.forcedMoveImmune) {
    if (ml) ml.push(`${entity.name}は強制移動を受けない！`);
    return { x, y, consumed: false, blocked: true };
  }
  if (kind === "player" && resistsForcedMove(p)) {
    if (ml) ml.push("体幹の指輪のおかげで踏ん張った！強制移動を防いだ！");
    return { x, y, consumed: false, blocked: true };
  }
  let cx = x, cy = y;
  let moved = 0;
  let collisionVictim = null;
  let hitStatue = null;
  for (let i = 0; i < dist; i++) {
    const nx = cx + dx, ny = cy + dy;
    if (nx < 0 || nx >= MW || ny < 0 || ny >= MH || dg.map[ny][nx] === T.WALL || dg.map[ny][nx] === T.BWALL) {
      if (kind === "monster") {
        const _dealt = _damageMonsterOnCollision(entity, _impact);
        ml.push(`${entity.name}は壁に叩きつけられた！${_dealt > 0 ? `${_dealt}ダメージ！` : ""}`);
      }
      if (kind === "player")  {
        const _cause = killerMon?.name
          ? `${killerMon.name}に吹き飛ばされての壁への激突により`
          : "吹き飛ばされての壁への激突により";
        const _dealt = _damagePlayerOnCollision(_impact, _cause);
        ml.push(`壁に叩きつけられた！${_dealt > 0 ? `${_dealt}ダメージ！` : ""}`);
      }
      break;
    }
    /* 飛んでいる罠がキャラクターに命中 → 呼び出し元でfireTrapを処理できるよう即返却 */
    if (kind === "trap") {
      if (p && p.x === nx && p.y === ny) {
        entity.x = nx; entity.y = ny;
        return { x: nx, y: ny, hitPlayer: true };
      }
      const _trapM = monsterAt(dg, nx, ny);
      if (_trapM) {
        entity.x = nx; entity.y = ny;
        return { x: nx, y: ny, hitMonster: _trapM };
      }
    }
    /* 風穴・魔方陣：キャラに乗せず手前で止まる */
    if ((kind === "vent" || kind === "pentacle") &&
        ((p && p.x === nx && p.y === ny) || monsterAt(dg, nx, ny))) {
      break;
    }
    /* 床物体：他オブジェクトと重ならない手前で止まる */
    if (_isFloorObj && isFloorOccupancyBlocked(dg, nx, ny, {
      ignore: entity,
      p,
      allowPlayer: kind === "trap", /* 罠のみ着弾で命中処理（上で既に処理） */
      allowMonster: kind === "trap",
    })) {
      break;
    }
    /* kind === "item" は throwItemAlongLine() に移行済み（呼び出し側で直接呼ぶ） */
    if (kind === "monster") {
      const _st = monsterBodyCells(entity, nx, ny).map(c => statueAt(dg, c.x, c.y)).find(Boolean);
      if (_st) {
        hitStatue = _st;
        const _dealt = _damageMonsterOnCollision(entity, _impact);
        ml.push(`${entity.name}は${_st.name}に激突した！${_dealt > 0 ? `${_dealt}ダメージ！` : ""}`);
        break;
      }
      /* プレイヤーとの衝突 */
      if (p && monsterOccupiesCell({ ...entity, x: nx, y: ny }, p.x, p.y)) {
        const _entityDamage = _damageMonsterOnCollision(entity, _impact);
        const _playerDamage = _damagePlayerOnCollision(_impact, `${entity.name}との衝突により`);
        const _damageParts = [];
        if (_entityDamage > 0) _damageParts.push(`${entity.name}に${_entityDamage}ダメージ`);
        if (_playerDamage > 0) _damageParts.push(`${_playerDamage}ダメージ`);
        ml.push(`${entity.name}が${pl()}に激突！${_damageParts.length ? `${_damageParts.join("・")}！` : ""}`);
        break;
      }
      /* 別モンスターとの衝突 */
      const _colM = dg.monsters.find(m => m !== entity && !m.disguisedAsItem && monsterBodiesOverlap(entity, m, nx, ny));
      if (_colM) {
        const _entityDamage = _damageMonsterOnCollision(entity, _impact);
        const _victimDamage = _damageMonsterOnCollision(_colM, _impact);
        collisionVictim = _colM;
        const _damageParts = [];
        if (_entityDamage > 0) _damageParts.push(`${entity.name}に${_entityDamage}ダメージ`);
        if (_victimDamage > 0) _damageParts.push(`${_colM.name}に${_victimDamage}ダメージ`);
        ml.push(`${entity.name}が${_colM.name}に激突！${_damageParts.length ? `${_damageParts.join("・")}！` : ""}`);
        break;
      }
    }
    if (kind === "player") {
      const _pst = statueAt(dg, nx, ny);
      if (_pst) {
        hitStatue = _pst;
        const _cause = killerMon?.name
          ? `${killerMon.name}に吹き飛ばされて${_pst.name}への激突により`
          : `吹き飛ばされて${_pst.name}への激突により`;
        const _dealt = _damagePlayerOnCollision(_impact, _cause);
        ml.push(`${_pst.name}に激突した！${_dealt > 0 ? `${_dealt}ダメージ！` : ""}`);
        break;
      }
      /* モンスターとの衝突 */
      const _pColM = monsterAt(dg, nx, ny);
      if (_pColM) {
        const _playerDamage = _damagePlayerOnCollision(_impact, `${_pColM.name}との衝突により`);
        const _monsterDamage = _damageMonsterOnCollision(_pColM, _impact);
        collisionVictim = _pColM;
        const _damageParts = [];
        if (_playerDamage > 0) _damageParts.push(`${_playerDamage}ダメージ`);
        if (_monsterDamage > 0) _damageParts.push(`${_pColM.name}に${_monsterDamage}ダメージ`);
        ml.push(`${_pColM.name}に激突！${_damageParts.length ? `${_damageParts.join("・")}！` : ""}`);
        break;
      }
    }
    cx = nx; cy = ny; moved++;
  }
  /* 着地座標を確定してから石像破壊・衝突相手の撃破・ドロップを処理する。
     ドロップ先の罠などにも、着地後のプレイヤー位置を使わせる。 */
  if (kind === "monster" || kind === "player") {
    entity.x = cx; entity.y = cy;
    if (p?.capturedBy) releaseInvalidCapture(p, dg, ml);
  }
  if (moved > 0) {
    if (kind === "player" && (p?.immobileTurns || 0) > 0) {
      p.immobileTurns = 0;
      ml?.push("吹き飛ばされて移動封じが解けた！");
    } else if (kind === "monster" && (entity?.immobileTurns || 0) > 0) {
      entity.immobileTurns = 0;
      ml?.push(`${entity.name}の移動封じが解けた！`);
    }
    opts?.onMoved?.(moved);
  }
  if (hitStatue) {
    hitStatueWithAction(dg, hitStatue.x, hitStatue.y, p, ml, luFn, p?.depth, {
      breaks: true,
      itemDeps: getFixtureItemDeps(),
    });
  }
  const _collisionDeaths = [...new Set([kind === "monster" ? entity : null, collisionVictim])];
  for (const _deadMonster of _collisionDeaths) {
    if (_deadMonster?.hp <= 0 && dg.monsters.includes(_deadMonster)) {
      _killFn(_deadMonster, dg, p, ml, luFn, false, killerMon);
    }
  }
  if (kind === "monster") {
    if (!dg.monsters.includes(entity)) return { x: cx, y: cy, consumed: false, killed: true };
    if (!opts?.skipSanctuary && moved > 0) {
      if (resolveMonsterForcedMoveLanding(entity, dg, p, ml, luFn, killerMon, _killFn)) {
        return { x: cx, y: cy, consumed: false, killed: true };
      }
    } else if (drownMonsterIfNeeded(entity, dg, p, ml, luFn, killerMon)) {
      return { x: cx, y: cy, consumed: false, killed: true };
    }
  }
  else if (kind === "player") {
    if (cx !== x || cy !== y) {
      pushAnim({ type: "playerKnockback", fromX: x, fromY: y, toX: cx, toY: cy, dx, dy });
    }
  }
  else if (_isFloorObj) { entity.x = cx; entity.y = cy; }
  return { x:cx, y:cy, consumed:false };
}

/** 店商品の値札・請求メタを外す（店外排出後など） */
export function clearShopItemTags(item) {
  if (!item) return;
  delete item.shopPrice;
  delete item._shopId;
  delete item._shopCharge;
  delete item._origCharges;
  delete item._origCount;
}

export function refundShopItemCharge(item, dg) {
  if (!item || !dg) {
    clearShopItemTags(item);
    return 0;
  }
  const charge = Number(item._shopCharge) || 0;
  if (charge > 0) {
    const shops = getShops(dg);
    const shop = shops.find(s => s.id === item._shopId) || shops[0];
    if (shop && shop.unpaidTotal > 0) {
      shop.unpaidTotal = Math.max(0, shop.unpaidTotal - charge);
      if (shop.unpaidTotal === 0) {
        const sk = (dg.monsters || []).find(m => m.id === shop.shopkeeperId && m.state === "blocking");
        if (sk) sk.state = "friendly";
      }
    }
  }
  clearShopItemTags(item);
  return charge;
}

export function isHitokuibakoItem(item) {
  return !!item?._hitokuibako;
}

export function isIdentifiedHitokuibako(item) {
  return !!item?._hitokuibako?.identified;
}

/**
 * 種別未識別も祝呪不明もないため従来は常時白文字だった品。
 * 未確認の間は黄文字で表示し、ひとくいばこに化けうる。
 * 装備・射撃・束への統合・使用・識別などで確認できたら白文字になる。
 */
export function needsHitokuVerification(item) {
  return !!item && (item.type === "arrow" || item.type === "bottle"
    || item.type === "marker" || item.type === "gem");
}

/** 未確認（黄文字）の常時白文字品か。識別対象の判定にも使う。 */
export function isUnverifiedHitokuItem(item) {
  return needsHitokuVerification(item) && !item._hitokuibako
    && !item._hitokuVerified && !item.fullIdent && !item.bcKnown;
}

/** ひとくいばこでないことが確定した品に印を付ける（白文字化） */
export function verifyHitokuibakoSafe(item) {
  if (!item || item._hitokuibako) return item;
  item._hitokuVerified = true;
  item._hitokuRolled = true;
  return item;
}

export function canDisguiseAsHitokuibako(item) {
  if (!item) return false;
  if (item.type === "goal" || item.type === "sign" || item.type === "gold" || item.type === "charged_fuzzball") return false;
  if (item.effect === "blank") return false;
  if (item.wallEmbedded || item.iceCream || item.itemMimicId || item._hitokuibako) return false;
  // 白文字保証: 完全判明品（fullIdent/bcKnown）と確認済み品には化けない。
  // 矢・石・氷塊・空き瓶・魔法の筆・宝石は未確認の間だけ黄文字で化けうる。
  if (item.fullIdent || item.bcKnown || item._hitokuVerified) return false;
  if (!getIdentKey(item) && !isBcInstanceType(item) && !needsHitokuVerification(item)) return false;
  return true;
}

/**
 * 所持品リストのアイテム名の文字色（白文字保証の判定基準）。
 * 未識別=黄、種別判明で祝呪不明=緑、祝福判明=金、呪い判明=紫、完全判明=白。
 * 未判明のひとくいばこは、白文字になる状態でも黄で表示し、白文字にはしない。
 */
export function itemTextColor(item, ident = null) {
  if (!item) return "#ccc";
  if (item.shopPrice) return "#ff8844";
  if (item._hitokuibako?.identified) return "#ccc";
  const key = getIdentKey(item);
  const unidentified = item.type === "gold_nugget"
    ? !item.fullIdent && !item.bcKnown
    : !!(key && ident && !ident.has(key) && !item.fullIdent);
  if (unidentified) return "#ff8";
  const bcUnknown = isBcInstanceType(item)
    ? !item.fullIdent && !item.bcKnown
    : !!(key && (ident?.has(key) || item.fullIdent) && !item.fullIdent && !item.bcKnown);
  if (bcUnknown) return "#6d6";
  if (item.blessed && item.bcKnown) return "#ffd060";
  if (item.cursed && item.bcKnown) return "#cc88ff";
  if (item._hitokuibako && !item._hitokuibako.identified) return "#ff8";
  if (isUnverifiedHitokuItem(item)) return "#ff8";
  return "#ccc";
}

/** 白文字表示か（白文字なら未判明のひとくいばこではないことが保証される） */
export function isWhiteTextItem(item, ident = null) {
  return itemTextColor(item, ident) === "#ccc";
}

/** 合成結果など、ひとくいばこの擬態抽選をしない生成品に印を付ける（白文字確定） */
export function markHitokuibakoSafe(item) {
  if (!item) return item;
  item._hitokuRolled = true;
  if (!item._hitokuibako) item._hitokuVerified = true;
  (item.contents || []).forEach(markHitokuibakoSafe);
  return item;
}

/** 拠点持ち込み品・初期装備を完全判明＆擬態確認済み（白文字）にする */
export function markCarryInItemKnown(item) {
  if (!item) return item;
  item._hitokuRolled = true;
  if (item._hitokuibako) {
    item._hitokuibako = { ...item._hitokuibako, identified: true };
    item.fullIdent = true;
    item.bcKnown = true;
  } else {
    item._hitokuVerified = true;
    item.fullIdent = true;
    item.bcKnown = true;
  }
  (item.contents || []).forEach(markCarryInItemKnown);
  return item;
}

function hitokuibakoLevelForFloor(def, floor, dungeonType = null) {
  if (!def) return null;
  const checkRange = (r) => r && floor >= (r.min ?? 1) && floor <= (r.max ?? 999);
  if (dungeonType && def.dungeonFloors) {
    const baseRange = def.dungeonFloors[dungeonType];
    if (baseRange === null) return null;
    if (baseRange !== undefined && !checkRange(baseRange)) {
      const hasLvMatch = (def.levels || []).some(lv => checkRange(lv.dungeonFloors?.[dungeonType]));
      if (!hasLvMatch) return null;
    }
  } else {
    if (floor < (def.minFloor ?? 1) || floor > (def.maxFloor ?? 999)) return null;
  }
  let level = 1;
  if (Array.isArray(def.levels)) {
    for (let i = def.levels.length - 1; i >= 0; i--) {
      const lv = def.levels[i];
      const df = dungeonType ? lv.dungeonFloors?.[dungeonType] : null;
      if (df ? checkRange(df) : (lv.minFloor != null && floor >= lv.minFloor)) {
        level = i + 2;
        break;
      }
    }
  }
  return level;
}

export function maybeDisguiseAsHitokuibako(item, depth, dungeonType = null, chance = 0.04) {
  /* 壁に埋まっている間は抽選を消費せず、掘り出した時点で判定する */
  if (!item || item._hitokuRolled || item.wallEmbedded) return false;
  item._hitokuRolled = true;
  if (!canDisguiseAsHitokuibako(item)) return false;
  let catalog;
  try { catalog = getMonsterCatalog(); } catch { return false; }
  const def = catalog?.find(m => m.baseKind === "hitokuibako");
  if (!def) return false;
  const floor = Math.max(1, (Number(depth) || 0) + 1);
  const monLevel = hitokuibakoLevelForFloor(def, floor, dungeonType);
  if (!monLevel) return false;
  if (Math.random() >= chance) return false;
  const lvDef = monLevel >= 2 ? def.levels?.[monLevel - 2] : null;
  item._hitokuibako = {
    baseKind: "hitokuibako",
    monLevel,
    name: lvDef?.name || def.name,
    identified: false,
  };
  return true;
}

export function maybeDisguiseGeneratedItem(item, dg, p = null) {
  if (!item || item._hitokuRolled || !dg?.dungeonType) return false;
  const depth = Number.isFinite(dg.depth) ? dg.depth : (Number.isFinite(p?.depth) ? p.depth - 1 : 0);
  return maybeDisguiseAsHitokuibako(item, depth, dg.dungeonType, 0.04);
}

/**
 * 壁埋蔵品を掘り出す。壁の中では擬態抽選をせず、掘り出した時点で
 * 通常の黄色アイテムとして抽選する（金貨等の対象外はそのまま）。
 */
export function uncoverWallEmbeddedItem(item, dg, p = null) {
  if (!item) return item;
  const wasEmbedded = !!item.wallEmbedded;
  delete item.wallEmbedded;
  if (wasEmbedded) {
    item.discovered = true;
    markItemIdentifiedForDungeon(item, dg);
    maybeDisguiseGeneratedItem(item, dg, p);
  }
  return item;
}

/** キーアイテム取得時またはフロアのボス撃破時に、残っている結界の壊せる壁を全て崩す。 */
export function shatterGoalBarrier(stateOrDungeon, messages = null, player = null) {
  if (!stateOrDungeon) return 0;
  const currentDg = stateOrDungeon.dungeon || stateOrDungeon;
  const floors = new Set([currentDg, ...Object.values(stateOrDungeon.floors || {})].filter(Boolean));
  const pl = player || stateOrDungeon.player || null;
  let brokenTotal = 0;
  let brokenCurrent = 0;
  for (const f of floors) {
    if (!Array.isArray(f.goalBarrierCells) || f.goalBarrierCells.length === 0) continue;
    for (const { x, y } of f.goalBarrierCells) {
      if (f.map?.[y]?.[x] === T.BWALL) {
        f.map[y][x] = T.FLOOR;
        brokenTotal++;
        if (f === currentDg) brokenCurrent++;
        for (const it of (f.items || [])) {
          if (it && it.x === x && it.y === y && it.wallEmbedded) {
            uncoverWallEmbeddedItem(it, f, pl);
          }
        }
      }
    }
    f.goalBarrierCells = [];
  }
  if (brokenCurrent > 0 && Array.isArray(messages)) {
    messages.push("キーアイテムの周りの壊せる壁が全て崩れ去った！");
  }
  return brokenTotal;
}

export function identifyHitokuibakoItem(item, beforeName = null) {
  if (!item?._hitokuibako) return null;
  item._hitokuibako.identified = true;
  item.fullIdent = true;
  item.bcKnown = true;
  const monName = item._hitokuibako.name || "ひとくいばこ";
  return { beforeName: beforeName || item.name || "謎の道具", monName };
}

function findHitokuibakoSpawnCell(dg, startX, startY, p) {
  const isWaterCell = (x, y) => dg.map?.[y]?.[x] === T.WATER;
  const canPlace = (x, y, allowWater = false) => {
    if (x < 0 || x >= MW || y < 0 || y >= MH) return false;
    const t = dg.map?.[y]?.[x];
    if (t === T.WALL || t === T.BWALL) return false;
    if (!allowWater && isWaterCell(x, y)) return false;
    if (p && p.x === x && p.y === y) return false;
    if (monsterAt(dg, x, y)) return false;
    if (statueAt(dg, x, y)) return false;
    if (dg.springs?.some((s) => s.x === x && s.y === y)) return false;
    if (!inMagicSealRoom(x, y, dg) &&
        dg.pentacles?.some((pc) => pc.kind === "sanctuary" && pc.x === x && pc.y === y)) {
      return false;
    }
    return true;
  };
  if (canPlace(startX, startY, true)) return { x: startX, y: startY };
  for (let r = 1; r <= 4; r++) {
    for (const allowWater of [false, true]) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          if (canPlace(startX + dx, startY + dy, allowWater)) return { x: startX + dx, y: startY + dy };
        }
      }
    }
  }
  return null;
}

export function revealHitokuibakoItem(dg, item, p, ml = null, opts = {}) {
  if (!item?._hitokuibako || !dg) return null;
  const tx = opts.x ?? p?.x ?? item.x ?? 1;
  const ty = opts.y ?? p?.y ?? item.y ?? 1;
  const monName = item._hitokuibako.name || "ひとくいばこ";
  const _alreadyKnown = !!item._hitokuibako.identified || !opts.beforeName || opts.beforeName === monName;
  const cell = findHitokuibakoSpawnCell(dg, tx, ty, p);
  if (!cell) {
    identifyHitokuibakoItem(item, opts.beforeName);
    ml?.push(_alreadyKnown
      ? `${monName}は出現場所がなかった！`
      : `${opts.beforeName}は${monName}だったが出現場所がなかった！`);
    return null;
  }
  if (p?.inventory) {
    const idx = p.inventory.indexOf(item);
    if (idx !== -1) p.inventory.splice(idx, 1);
    unequipPlayerItem(p, item);
  }
  if (dg.items) {
    dg.items = dg.items.filter(i => i !== item);
  }
  if (opts.pot?.contents) {
    opts.pot.contents = opts.pot.contents.filter(i => i !== item);
  }
  if (opts.container?.contents) {
    opts.container.contents = opts.container.contents.filter(i => i !== item);
  }
  for (const bb of dg.bigboxes || []) {
    if (bb.contents?.includes(item)) bb.contents = bb.contents.filter(i => i !== item);
  }
  for (const spr of dg.springs || []) {
    if (spr.contents?.includes(item)) spr.contents = spr.contents.filter(i => i !== item);
  }
  if (dg.waterItems) {
    dg.waterItems = dg.waterItems.filter(wi => wi.item !== item);
  }
  refundShopItemCharge(item, dg);
  opts.cancelShopCharge?.();

  let def = null;
  try { def = getMonsterCatalog()?.find(m => m.baseKind === "hitokuibako") || null; } catch { def = null; }
  const monLevel = item._hitokuibako.monLevel || 1;
  const fallbackDef = def || {
    name: item._hitokuibako.name || "ひとくいばこ",
    hp: 20, atk: 40, def: 10, exp: 150, speed: 1, tile: 267,
    kind: "material", baseKind: "hitokuibako", subtype: "hitokuibako",
  };
  const mon = makeMonsterFromBase(fallbackDef, monLevel, cell.x, cell.y, {
    aware: true,
    lastPx: p?.x ?? cell.x,
    lastPy: p?.y ?? cell.y,
  });
  mon.actionTime = (Number(p?.actionTime) || 0) + ACTION_TIME_BASE;
  mon.turnAccum = -(mon.speed ?? 1);
  dg.monsters = dg.monsters || [];
  dg.monsters.push(mon);
  const _before = (_alreadyKnown || opts.beforeName === mon.name) ? null : opts.beforeName;
  const label = _before ? `${_before}は${mon.name}だった！` : `${mon.name}が正体を現した！`;
  ml?.push(label);
  drownMonsterIfNeeded(mon, dg, p, ml, opts.luFn || null);
  /* 壺に化けていた場合は中身が散らばる（中身のひとくいばこは化けたまま床へ落ちる） */
  if (item.type === "pot" && item.contents?.length) {
    const _contents = [...item.contents];
    item.contents = [];
    const _ft = new Set();
    for (const _ci of _contents) {
      placeItemAt(dg, cell.x, cell.y, _ci, ml, _ft, 0, p);
    }
  }
  return mon;
}

/**
 * アイテム自体が変化・破壊・消滅するはずだった場合に、その変化の代わりに
 * ひとくいばことして出現させる。呼び出し側は「変化するか」を既存条件で判定し、
 * 変化する場合にだけこれを呼ぶこと。true を返したら変化処理は行わない
 * （出現場所が無く判明して残る場合も true）。
 * 変化しない場合（加護で防がれる・既に同じ状態・対象外の種別など）は呼ばない。
 */
export function revealHitokuibakoOnItemChange(dg, item, p, ml = null, opts = {}) {
  if (!item?._hitokuibako) return false;
  const beforeName = opts.beforeName
    ?? (item._hitokuibako.identified ? undefined : resolveItemName(item, opts.nameFn));
  if (!dg) {
    const monName = item._hitokuibako.name || "ひとくいばこ";
    const _alreadyKnown = !!item._hitokuibako.identified || !beforeName || beforeName === monName;
    identifyHitokuibakoItem(item, beforeName);
    ml?.push(_alreadyKnown ? `${monName}が正体を現した！` : `${beforeName}は${monName}だった！`);
    return "identified";
  }
  return revealHitokuibakoItem(dg, item, p, ml, { ...opts, beforeName }) ? "spawned" : "identified";
}

/**
 * 合成の材料・土台として使われそうになった時点で、容器の中の
 * ひとくいばこを全て正体を表して出現させる（原作準拠）。
 * 出現場所が無ければ正体判明して容器に残る。1体でもいたら
 * 合成は成立させないため、呼び出し側は true で合成を中止すること。
 * 他の材料は消費されず容器に残る。
 */
export function revealHitokuibakoSynthesisMaterials(dg, container, p, ml = null, opts = {}) {
  const mimics = [...(container?.contents || [])].filter((i) => i?._hitokuibako);
  if (mimics.length === 0) return false;
  for (const item of mimics) {
    revealHitokuibakoOnItemChange(dg, item, p, ml, {
      x: container.x, y: container.y, container, ...opts,
    });
  }
  return true;
}

/**
 * 店商品を請求して値札を外す（破壊・店外排出用）。
 * 既に _shopCharge がある場合は二重加算せずタグだけ外す。
 * @returns {number} 今回新たに加算した金額
 */
export function chargeShopItem(item, dg, ml, p = null) {
  if (!item?.shopPrice) return 0;
  const _allS = getShops(dg);
  const _shop = _allS.find(s => s.id === item._shopId) || _allS[0];
  if (!_shop) {
    clearShopItemTags(item);
    return 0;
  }
  let charged = 0;
  if (item._shopCharge == null) {
    if (p) {
      charged = applyShopUnpaidCharge(item, _shop, p);
    } else {
      charged = item.shopPrice || 0;
      item._shopCharge = charged;
      _shop.unpaidTotal += charged;
    }
    if (charged > 0) {
      const sk = dg.monsters.find(m => m.id === _shop.shopkeeperId && m.state === "friendly");
      if (sk) sk.state = "blocking";
      if (ml) ml.push(`${resolveItemName(item)}(${charged}G)の代金が請求された！`);
    }
  }
  /* 店外・破壊後は値札付き商品を残さない */
  clearShopItemTags(item);
  return charged;
}

/**
 * 座標 (x,y) が所属店の外なら請求して値札を外す。
 * テレポート／吹き飛ばし／場所替えなどで店商品が移動したあとに呼ぶ。
 * @returns {boolean} 店外として処理したか
 */
export function claimShopItemIfOutside(item, dg, x, y, ml, p = null) {
  if (!item?.shopPrice) return false;
  const _allS = getShops(dg);
  const _shop = _allS.find(s => s.id === item._shopId) || _allS[0];
  if (!_shop?.room) return false;
  const r = _shop.room;
  if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return false;
  chargeShopItem(item, dg, ml, p);
  return true;
}

export function inMagicSealRoom(x, y, dg) {
  if (!dg.pentacles?.length || !dg.rooms) return false;
  /* 祝福された魔封じの魔方陣があればフロア全体に効果 */
  if (dg.pentacles.some(pc => pc.kind === "magic_seal" && pc.blessed)) return true;
  /* 呪われた魔封じは封じない（代わりに魔法ダメージ2倍） */
  /* 通常の魔封じ：部屋全体 */
  const room = dg.rooms.find(r => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
  if (!room) return false;
  return dg.pentacles.some(pc => pc.kind === "magic_seal" && !pc.cursed &&
    pc.x >= room.x && pc.x < room.x + room.w && pc.y >= room.y && pc.y < room.y + room.h);
}

/* 呪われた魔封じの魔方陣：部屋内で魔法ダメージ2倍 */
export function inCursedMagicSealRoom(x, y, dg) {
  if (!dg.pentacles?.length || !dg.rooms) return false;
  const room = dg.rooms.find(r => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
  if (!room) return false;
  return dg.pentacles.some(pc => pc.kind === "magic_seal" && pc.cursed &&
    pc.x >= room.x && pc.x < room.x + room.w && pc.y >= room.y && pc.y < room.y + room.h);
}

/* 遠投の魔方陣判定: "farcast"|"cursed"|false */
export function getFarcastMode(x, y, dg) {
  if (!dg.pentacles?.length || !dg.rooms) return false;
  if (inMagicSealRoom(x, y, dg)) return false;
  /* 祝福された遠投の魔方陣があればフロア全体 */
  const blessedFc = dg.pentacles.find(pc => pc.kind === "farcast" && pc.blessed);
  if (blessedFc) return "farcast";
  /* 呪われた遠投の魔方陣が部屋内にあれば1マス */
  const room = dg.rooms.find(r => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
  if (!room) return false;
  const fcPent = dg.pentacles.find(pc => pc.kind === "farcast" &&
    pc.x >= room.x && pc.x < room.x + room.w && pc.y >= room.y && pc.y < room.y + room.h);
  if (!fcPent) return false;
  return fcPent.cursed ? "cursed" : "farcast";
}

/* 飛び道具ダメージ計算（近接と同じ式、武器ATKの代わりに矢/石ATKを参照） */
export function calcProjectileDmg(p, arAtk, def = 0) {
  const _ringBonus = (p.rings || []).reduce((s, r) => (r.effect === "power_ring" || r.effect === "niebelung_ring") ? s + (r.plus || 0) : s, 0);
  const ap = Math.max(1, Math.floor(
    (p.atk + arAtk + _ringBonus)
    * ((p.spicyAtkTurns || 0) > 0 ? 1.5 : 1)
    * ((p.atkDebuffTurns || 0) > 0 ? 0.5 : 1)
    * ((p.lemonThrowTurns || 0) > 0 ? 1.5 : 1)
    * playerDopingMultiplier(p)
  ));
  return calcAtkDefDmg(ap, def, { defWeight: 1 });
}

/** reflector に当たった魔法の石をプレイヤーへホーミング反射する。 */
export function reflectMagicStoneToPlayer(p, reflector, stoneName, stoneAtk, ml) {
  if (!p || !monReflectsProjectiles(reflector)) return null;
  if (reflector.type === "shopkeeper") markShopkeeperHostileToPlayer(reflector, null, p, ml);
  ml.push(`${stoneName}が${reflector.name}に弾き返された！`);
  if (consumeBarrier(p, ml)) return 0;
  const dmg = calcProjectileDmg(p, stoneAtk || 5, calcPlayerDefense(p));
  p.hp -= dmg;
  p.deathCause = `${reflector.name}に跳ね返された${stoneName}で`;
  ml.push(`跳ね返された${stoneName}が${pl()}にホーミング命中！${dmg}ダメージ！消滅した。`);
  interruptPlayerSleep(p, ml);
  resolveParalysisHit(p, ml);
  return dmg;
}

const SPECIAL_PROJECTILE_COLORS = {
  torpedo: "#48c8ff",
  crawling_bomb: "#ff6848",
  homing: "#4d9dff",
};

function specialProjectileColor(kind, owner = null) {
  if (kind === "homing" && owner === "monster") return "#ff5868";
  return SPECIAL_PROJECTILE_COLORS[kind] || "#d0a050";
}

function specialProjectileMonsterAt(dg, x, y, { ignoreMonsterId = null } = {}) {
  return (dg.monsters || []).find(m =>
    (ignoreMonsterId == null || m.id !== ignoreMonsterId) &&
    monsterOccupiesCell(m, x, y) && (m.hp ?? 1) > 0,
  ) || null;
}

function isEnemyHomingProjectile(sp) {
  return sp?.kind === "homing" && sp.owner === "monster";
}

function isHomingProjectile(sp) {
  return sp?.kind === "homing";
}

function homingProjectileSide(sp) {
  return isEnemyHomingProjectile(sp) ? "enemy" : "player";
}

function homingProjectileCellKey(x, y) {
  return `${x},${y}`;
}

/** プレイヤーの飛び道具・投擲物が敵の誘導弾に当たった時の破壊処理。 */
export function destroyEnemyHomingProjectileAt(dg, x, y, ml, hitName = "飛び道具") {
  const index = (dg?.specialProjectiles || []).findIndex((sp) =>
    isEnemyHomingProjectile(sp) && sp.x === x && sp.y === y,
  );
  if (index < 0) return null;
  const [projectile] = dg.specialProjectiles.splice(index, 1);
  ml?.push(`${hitName}が${projectile.name || "敵の誘導弾"}に命中して消し去った！`);
  return projectile;
}

function nearestSpecialProjectileTarget(dg, x, y, range = 10) {
  return (dg.monsters || [])
    .filter(m => !m.disguisedAsItem && !m.isPlayerClone && (m.hp ?? 1) > 0 && Math.max(Math.abs(m.x - x), Math.abs(m.y - y)) <= range)
    .sort((a, b) => {
      const da = Math.max(Math.abs(a.x - x), Math.abs(a.y - y));
      const db = Math.max(Math.abs(b.x - x), Math.abs(b.y - y));
      return da - db;
    })[0] || null;
}

function specialProjectileCellOpen(dg, x, y) {
  return x >= 0 && x < MW && y >= 0 && y < MH &&
    dg.map?.[y]?.[x] !== T.WALL && dg.map?.[y]?.[x] !== T.BWALL;
}

function specialProjectileGridPath(fromX, fromY, toX, toY) {
  const _steps = Math.max(Math.abs(toX - fromX), Math.abs(toY - fromY));
  const _path = [{ x: fromX, y: fromY }];
  let _x = fromX, _y = fromY;
  for (let i = 0; i < _steps; i++) {
    _x += Math.sign(toX - _x);
    _y += Math.sign(toY - _y);
    _path.push({ x: _x, y: _y });
  }
  return _path;
}

/* 特殊弾と敵が同じターンに移動しても、経路が交差した時点で命中させる。 */
function specialProjectilePathHitMonster(sp, next, dg, monsterSnapshots = null, { skipStart = false, ignoreMonsterId = null } = {}) {
  const _projectilePath = specialProjectileGridPath(sp.x, sp.y, next.x, next.y);
  const _projectileCells = new Set(_projectilePath.map(({ x, y }) => `${x},${y}`));
  for (const monster of dg.monsters || []) {
    if ((monster.hp ?? 1) <= 0 || monster.disguisedAsItem) continue;
    if (ignoreMonsterId != null && monster.id === ignoreMonsterId) continue;
    const _before = monsterSnapshots?.get(monster.id);
    const _monsterPath = _before
      ? specialProjectileGridPath(_before.x, _before.y, monster.x, monster.y)
      : [{ x: monster.x, y: monster.y }];
    const _bodyPath = _monsterPath.flatMap(({ x, y }) => monsterBodyCells(monster, x, y));
    const _impact = _bodyPath.find(({ x, y }) =>
      _projectileCells.has(`${x},${y}`) && (!skipStart || x !== sp.x || y !== sp.y),
    );
    if (_impact) return { monster, x: _impact.x, y: _impact.y };
  }
  return null;
}

export function detonateCrawlingBomb(sp, dg, p, ml, luFn, message, context = {}) {
  ml.push(message || `${sp.name}が爆発した！`);
  const _bundleCount = Math.max(1, sp.bundleCount | 0);
  /* 初期の1個は半径1、以降は3個増えるごとに半径を1拡大し、10個以上で半径4。 */
  const _blastRadius = Math.min(4, 1 + Math.floor(Math.max(0, _bundleCount - 1) / 3));
  doExplosion(
    sp.x, sp.y, dg, p, ml, null, `${sp.name}の爆発`, null, luFn, true, false, true, false,
    { ...context, radius: _blastRadius, playerHpOne: _bundleCount >= 2 },
  );
}

export function detonateTorpedo(sp, dg, p, ml, luFn, monster = null, context = {}) {
  const _inWater = dg.map?.[sp.y]?.[sp.x] === T.WATER;
  const _forceMonster = monster && Math.max(Math.abs(monster.x - sp.x), Math.abs(monster.y - sp.y)) > 1
    ? [monster]
    : [];
  ml.push(`${sp.name}が着弾点で爆発した！`);
  doExplosion(sp.x, sp.y, dg, p, ml, null, `${sp.name}の爆発`, null, luFn, false, false, false, false, { ...context, playerSafeInWater: _inWater, nonElemental: true, projectileAtk: sp.atk, forcedMonsters: _forceMonster });
}

function landCrawlingBombAsItem(sp, dg, p, ml) {
  const _bomb = makeCrawlingBomb(Math.max(1, sp.bundleCount | 0));
  const _ft = new Set();
  const _spring = dg.springs?.find(s => s.x === sp.x && s.y === sp.y);
  if (_spring) {
    soakItemIntoSpring(_spring, _bomb, ml, dg, null, p);
    ml.push(`${sp.name}は泉に入って残った。`);
    return;
  }
  if (dg.map?.[sp.y]?.[sp.x] === T.WATER) {
    dg.waterItems ||= [];
    if (!dg.waterItems.some(wi => wi.x === sp.x && wi.y === sp.y)) {
      const _sunk = soakItem({ ..._bomb, x: sp.x, y: sp.y });
      dg.waterItems.push({ x: sp.x, y: sp.y, item: _sunk });
      ml.push(`${sp.name}は水に沈んでその場に残った。`);
      return;
    }
  }
  placeItemAt(dg, sp.x, sp.y, _bomb, ml, _ft, 0, p);
  ml.push(`${sp.name}はその場にアイテムとして残った。`);
}

function landTorpedoAsItem(sp, dg, p, ml) {
  const _torpedo = makeTorpedo(Math.max(1, sp.count | 0));
  const _ft = new Set();
  placeItemAt(dg, sp.x, sp.y, _torpedo, ml, _ft, 0, p);
  ml.push(`${sp.name}は水の外に出て、その場に残った。`);
}

function chooseSpecialProjectileFloor(dg, p, sp) {
  const _rooms = dg.rooms || [];
  for (let i = 0; i < Math.max(20, _rooms.length * 4); i++) {
    const _room = _rooms.length ? _rooms[rng(0, _rooms.length - 1)] : null;
    if (!_room) break;
    const x = rng(_room.x, _room.x + _room.w - 1);
    const y = rng(_room.y, _room.y + _room.h - 1);
    if (!specialProjectileCellOpen(dg, x, y)) continue;
    if (p && p.x === x && p.y === y) continue;
    if (dg.monsters?.some(m => monsterOccupiesCell(m, x, y) && (m.hp ?? 1) > 0)) continue;
    if (dg.bigboxes?.some(b => b.x === x && b.y === y)) continue;
    if (dg.traps?.some(t => t.x === x && t.y === y)) continue;
    if (statueAt(dg, x, y)) continue;
    return { x, y };
  }
  return { x: sp.x, y: sp.y };
}

function triggerSpecialProjectileTrap(sp, dg, p, x, y, ml, luFn, bbFn = null) {
  const _trap = dg.traps?.find(t => t.x === x && t.y === y);
  if (!_trap) return { action: "none" };
  const _effect = _trap.effect;
  const _trigger = {
    ...sp,
    type: "arrow",
    x,
    y,
    _ephemeralTrapTrigger: true,
  };
  _trap.revealed = true;
  const _ft = new Set(_trap.id != null ? [_trap.id] : []);
  const _result = fireTrapItem(_trap, _trigger, dg, x, y, ml, _ft, p, null, luFn, null, bbFn);
  if (_result === "already_activated" || _result === "time_stopped") return { action: "continue" };
  if (_trap.effect !== "explode") maybeBreakTrapAfterStep(_trap, dg, ml, { activated: true, ft: _ft, p });
  /* spin 等が内部トリガーを床へ置こうとしても、特殊弾は残さない。 */
  if (Array.isArray(dg.items)) dg.items = dg.items.filter(it => it !== _trigger);
  if (Array.isArray(dg.waterItems)) dg.waterItems = dg.waterItems.filter(wi => wi.item !== _trigger);
  if (_result === "stop" || _effect === "pitfall") {
    return { action: "destroyed" };
  }
  if (_effect === "explode") {
    detonateCrawlingBomb(sp, dg, p, ml, luFn, `${sp.name}が地雷の爆発に誘爆して爆発した！`);
    return { action: "destroyed" };
  }
  if (_effect === "watergun_trap") {
    ml.push(`${sp.name}は水鉄砲で消火されて消えた！`);
    return { action: "destroyed" };
  }
  if (_effect === "spin") {
    if (_result === "spin_blocked") return { action: "continue" };
    const _dest = chooseSpecialProjectileFloor(dg, p, sp);
    sp.x = _dest.x;
    sp.y = _dest.y;
    return { action: "continue" };
  }
  if (_effect === "blowback_trap") {
    const _backDx = -Math.sign(sp.dx || 0);
    const _backDy = -Math.sign(sp.dy || 0);
    let _blowbackTarget = null;
    if (_backDx || _backDy) {
      for (let i = 0; i < 10; i++) {
        const _nx = sp.x + _backDx;
        const _ny = sp.y + _backDy;
        if (!specialProjectileCellOpen(dg, _nx, _ny)) break;
        /* 吹き飛ばされた爆弾も、進行方向の敵やプレイヤーをすり抜けない。 */
        const _bm = specialProjectileMonsterAt(dg, _nx, _ny);
        const _bp = p && p.x === _nx && p.y === _ny;
        if (_bm || _bp) {
          sp.x = _nx;
          sp.y = _ny;
          _blowbackTarget = _bm || _bp;
          break;
        }
        sp.x = _nx;
        sp.y = _ny;
      }
    }
    const _targetLabel = _blowbackTarget?.name || (_blowbackTarget ? "自分" : null);
    detonateCrawlingBomb(
      sp,
      dg,
      p,
      ml,
      luFn,
      _targetLabel
        ? `${sp.name}が吹き飛ばされて${_targetLabel}に当たり、爆発した！`
        : `${sp.name}が吹き飛ばされて着弾し、爆発した！`,
    );
    return { action: "destroyed" };
  }
  return { action: "continue" };
}

function specialProjectileHitMonster(sp, monster, dg, p, ml, luFn) {
  const _dodgeMode = getDodgePentacleMode(dg, monster.x, monster.y);
  /* 特殊弾は軌道が敵と重なった時点で必中（みかわしの魔方陣だけは回避）。 */
  const _miss = _dodgeMode === "dodge";
  if (_miss) {
    if (_dodgeMode === "dodge") ml.push(`みかわしの魔方陣の加護で${monster.name}に${sp.name}が当たらなかった！`);
    ml.push(`${sp.name}は${monster.name}に外れて消えた！`);
    return;
  }
  if (consumeBarrier(monster, ml)) return;
  const _enemyOwned = isEnemyHomingProjectile(sp);
  const _source = _enemyOwned
    ? dg.monsters?.find((candidate) => candidate.id === sp.sourceId && (candidate.hp ?? 1) > 0) || null
    : null;
  const _dmg = _enemyOwned
    ? monScaleOutgoingDamage(_source, Math.max(1, calcAtkDefDmg(sp.atk || 1, monster.def || 0, { defWeight: 1.5 })))
    : clampDmgFixed(monster, calcProjectileDmg(p, sp.atk || 1, monster.def), true);
  monster.hp -= _dmg;
  wakeIfDormant(monster, ml);
  resolveParalysisHit(monster, ml);
  if (_enemyOwned) {
    if (_source && monster.type === "shopkeeper") beginNpcRetaliation(monster, _source, ml);
  } else if (monster.type === "shopkeeper") {
    markShopkeeperHostileToPlayer(monster, dg, p, ml);
  }
  ml.push(`${_enemyOwned ? `${sp.sourceName || "敵"}の` : ""}${sp.name}が${monster.name}に命中！${_dmg}ダメージ！`);
  if (monster.hp <= 0) {
    killMonster(monster, dg, _enemyOwned ? null : p, ml, luFn, false, _source);
  }
}

function specialProjectilePlayerHit(sp, p, ml) {
  if (!p) return;
  if (consumeBarrier(p, ml)) return;
  const _dmg = calcProjectileDmg(p, sp.atk || 1, 0);
  p.hp -= _dmg;
  p.deathCause = `${sp.name}に当たって`;
  ml.push(`${sp.name}が自分に当たった！${_dmg}ダメージ！`);
  interruptPlayerSleep(p, ml);
  resolveParalysisHit(p, ml);
}

function enemyHomingProjectileHitPlayer(sp, dg, p, ml) {
  if (!p) return;
  const dodgeMode = getDodgePentacleMode(dg, p.x, p.y);
  if (dodgeMode === "dodge") {
    ml.push(`みかわしの魔方陣の加護で${sp.name || "誘導弾"}をかわした！`);
    return;
  }
  if (!isEvasionDisabledByStatus(p)) {
    if (rollArmorDodge(p)) {
      ml.push(`${sp.sourceName || "敵"}の${sp.name || "誘導弾"}をひらりとかわした！`);
      return;
    }
    if ((p.oliveEvasionTurns || 0) > 0 && Math.random() < 0.15) {
      ml.push(`オリーブオイルの力で${sp.sourceName || "敵"}の${sp.name || "誘導弾"}をするりとかわした！`);
      return;
    }
  }
  if (consumeBarrier(p, ml)) return;
  const _source = dg?.monsters?.find((candidate) => candidate.id === sp.sourceId && (candidate.hp ?? 1) > 0) || null;
  const damage = monScaleOutgoingDamage(_source, calcAtkDefDmg(sp.atk || 1, calcPlayerDefense(p), { defWeight: 1.5 }));
  p.hp -= damage;
  p.deathCause = `${sp.sourceName || "敵"}の${sp.name || "誘導弾"}に当たって`;
  ml.push(`${sp.sourceName || "敵"}の${sp.name || "誘導弾"}が命中！${playerHpEffectLabel(p, damage)}！`);
  interruptPlayerSleep(p, ml);
  resolveParalysisHit(p, ml);
}

function chooseHomingStep(sp, target, dg, blockedCells = null) {
  const _tx = target?.x ?? (sp.x + sp.dx), _ty = target?.y ?? (sp.y + sp.dy);
  const _targetDx = Math.sign(_tx - sp.x), _targetDy = Math.sign(_ty - sp.y);
  const _dirs = [
    [_targetDx, _targetDy], [sp.dx, sp.dy],
    [1, 0], [-1, 0], [0, 1], [0, -1],
    [1, 1], [1, -1], [-1, 1], [-1, -1],
  ].filter(([dx, dy], i, all) =>
    (dx || dy) && all.findIndex(([x, y]) => x === dx && y === dy) === i,
  );
  const _startKey = homingProjectileCellKey(sp.x, sp.y);
  const _visited = new Set([_startKey]);
  const _queue = [{ x: sp.x, y: sp.y, first: null, order: -1 }];
  let _head = 0;
  let _best = null;
  while (_head < _queue.length) {
    const current = _queue[_head++];
    if (current.first) {
      const distance = Math.max(Math.abs(_tx - current.x), Math.abs(_ty - current.y));
      if (!_best || distance < _best.distance || (distance === _best.distance && current.order < _best.order)) {
        _best = { ...current.first, distance, order: current.order };
      }
      if (current.x === _tx && current.y === _ty) return _best;
    }
    for (let order = 0; order < _dirs.length; order++) {
      const [dx, dy] = _dirs[order];
      const x = current.x + Math.sign(dx || 0), y = current.y + Math.sign(dy || 0);
      const key = homingProjectileCellKey(x, y);
      if (!specialProjectileCellOpen(dg, x, y) || blockedCells?.has(key) || _visited.has(key)) continue;
      _visited.add(key);
      const first = current.first || { x, y, dx: Math.sign(dx || 0), dy: Math.sign(dy || 0) };
      _queue.push({ x, y, first, order: current.first ? current.order : order });
    }
  }
  return _best;
}

function consumeSpecialProjectileArrow(p, idx, st) {
  st.count--;
  if (st.count <= 0) {
    if (p.arrow === st) p.arrow = null;
    const _idx = p.inventory.indexOf(st);
    if (_idx >= 0) p.inventory.splice(_idx, 1);
  }
  peelShopArrowUnit(st);
}

function consumeSpecialProjectileBundle(p, st) {
  const _count = Math.max(1, st.count | 0);
  /* 店の商品なら、束の全本数分を消費して請求情報も整理する。 */
  for (let i = 0; i < _count; i++) {
    st.count--;
    peelShopArrowUnit(st);
  }
  if (p.arrow === st) p.arrow = null;
  const _idx = p.inventory.indexOf(st);
  if (_idx >= 0) p.inventory.splice(_idx, 1);
  return _count;
}

function launchSpecialProjectile(p, dg, idx, dx, dy, ml, { forceMiss = false, luFn = null, bundle = false } = {}) {
  const st = p.inventory[idx];
  if (!st?.specialProjectile) return false;
  const _kind = st.specialProjectile;
  const _name = st.name || "飛び道具";
  const _bundleCount = bundle ? consumeSpecialProjectileBundle(p, st) : 1;
  const _displayName = bundle && _bundleCount > 1 ? `${_name}(${_bundleCount}個)` : _name;
  const _verb = bundle ? "投げた" : "射った";
  const _launchAtk = (st.atk || 1) + (bundle ? _bundleCount : 0);
  const _itemProjectile = { ...st, id: uid(), count: _bundleCount };
  peelShopArrowUnit(_itemProjectile);
  if (!bundle) consumeSpecialProjectileArrow(p, idx, st);
  const _fc = getFarcastMode(p.x, p.y, dg);
  if (forceMiss || _fc === "farcast") {
    ml.push(`${_displayName}を${_verb}。${_displayName}は消滅した。`);
    return true;
  }
  const _first = stepProjectile(dg, p.x, p.y, dx, dy);
  if (!specialProjectileCellOpen(dg, _first.x, _first.y)) {
    if (_kind === "crawling_bomb") {
      detonateCrawlingBomb(
        { name: _displayName, x: p.x, y: p.y, bundleCount: _bundleCount },
        dg,
        p,
        ml,
        luFn,
        `${_displayName}が壁に触れてその場で爆発した！`,
      );
    } else if (_kind === "torpedo") {
      detonateTorpedo(
        { name: _displayName, x: p.x, y: p.y, atk: _launchAtk },
        dg,
        p,
        ml,
        luFn,
      );
    } else {
      ml.push(`${_displayName}を${_verb}が、すぐに壁に当たって消えた。`);
    }
    return true;
  }
  const _target = _kind === "homing" ? nearestSpecialProjectileTarget(dg, p.x, p.y, 10) : null;
  dg.specialProjectiles ||= [];
  dg.specialProjectiles.push({
    id: uid(), kind: _kind, name: _displayName,
    owner: _kind === "homing" ? "player" : null,
    /* 束投げは通常の矢束と同じく、束全体を1発にまとめて攻撃力へ加算する。 */
    atk: _launchAtk,
    x: p.x, y: p.y, dx: _first.dx, dy: _first.dy,
    targetId: _target?.id ?? null, turnsLeft: _kind === "torpedo" ? 30 : 20,
    count: _kind === "torpedo" ? _bundleCount : 1,
    bundleCount: _kind === "crawling_bomb" ? _bundleCount : 1,
    item: _itemProjectile,
    hasMoved: false,
  });
  ml.push(`${_displayName}を${_verb}！`);
  return true;
}

/** 床を進む特殊飛び道具をプレイヤーの1ターン分だけ進める。 */
export function advanceSpecialProjectiles(dg, p, ml, luFn, monsterSnapshots = null, bbFn = null) {
  if (!dg?.specialProjectiles?.length) return;
  const _remaining = [];
  const _homingOccupied = new Map();
  const _destroyedHoming = new Set();
  const _addHoming = (sp) => {
    const key = homingProjectileCellKey(sp.x, sp.y);
    const occupants = _homingOccupied.get(key) || [];
    if (!occupants.includes(sp)) occupants.push(sp);
    _homingOccupied.set(key, occupants);
  };
  const _removeHoming = (sp) => {
    const key = homingProjectileCellKey(sp.x, sp.y);
    const occupants = _homingOccupied.get(key);
    if (!occupants) return;
    const index = occupants.indexOf(sp);
    if (index >= 0) occupants.splice(index, 1);
    if (occupants.length === 0) _homingOccupied.delete(key);
  };
  const _findHomingAt = (x, y, side = null) => {
    const occupants = _homingOccupied.get(homingProjectileCellKey(x, y)) || [];
    return occupants.find((candidate) => !side || homingProjectileSide(candidate) === side) || null;
  };
  const _collideHoming = (a, b) => {
    _destroyedHoming.add(a);
    _destroyedHoming.add(b);
    _removeHoming(a);
    _removeHoming(b);
    const remainingIndex = _remaining.indexOf(b);
    if (remainingIndex >= 0) _remaining.splice(remainingIndex, 1);
    ml.push(`${a.name || "誘導弾"}と${b.name || "誘導弾"}がぶつかって消滅した！`);
  };
  for (const sp of dg.specialProjectiles) {
    if (isHomingProjectile(sp) && (sp.turnsLeft ?? 0) > 0) _addHoming(sp);
  }
  for (const sp of dg.specialProjectiles) {
    if (_destroyedHoming.has(sp)) continue;
    if ((sp.turnsLeft ?? 0) <= 0) continue;
    const _isEnemyHoming = isEnemyHomingProjectile(sp);
    const _isHomingProjectile = isHomingProjectile(sp);
    const _homingSide = _isHomingProjectile ? homingProjectileSide(sp) : null;
    if (_isHomingProjectile) {
      _removeHoming(sp);
      const _currentOpponent = _findHomingAt(sp.x, sp.y, _homingSide === "enemy" ? "player" : "enemy");
      if (_currentOpponent) {
        _collideHoming(sp, _currentOpponent);
        continue;
      }
    }
    /* 敵の移動で弾の現在位置に重なった場合も、すり抜けずここで処理する。 */
    if (sp.hasMoved) {
      const _currentMonster = specialProjectileMonsterAt(dg, sp.x, sp.y);
      const _currentPlayer = p && p.x === sp.x && p.y === sp.y;
      if (_currentMonster && sp.item && absorbProjectileIntoMonster(_currentMonster, sp.item, dg, p, ml, luFn, {
        bbFn,
        sourceIsPlayer: true,
        messagePrefix: "飛んできた",
      })) continue;
      if (sp.kind === "crawling_bomb" && (_currentMonster || _currentPlayer)) {
        detonateCrawlingBomb(sp, dg, p, ml, luFn, `${sp.name}が${_currentMonster?.name || "自分"}に触れて爆発した！`);
        continue;
      }
      if (_currentMonster) {
        if (sp.item && absorbProjectileIntoMonster(_currentMonster, sp.item, dg, p, ml, luFn, {
          bbFn,
          sourceIsPlayer: true,
          messagePrefix: "飛んできた",
        })) continue;
        if (sp.kind === "torpedo") {
          detonateTorpedo(sp, dg, p, ml, luFn, _currentMonster);
          continue;
        }
        specialProjectileHitMonster(sp, _currentMonster, dg, p, ml, luFn);
        continue;
      }
      if (_currentPlayer && _isEnemyHoming) {
        enemyHomingProjectileHitPlayer(sp, dg, p, ml);
        continue;
      }
      if (_currentPlayer && sp.kind !== "homing") {
        specialProjectilePlayerHit(sp, p, ml);
        continue;
      }
    }
    let _target = null;
    const _isWaterTorpedo = sp.kind === "torpedo" && dg.map?.[sp.y]?.[sp.x] === T.WATER;
    const _isHoming = _isEnemyHoming || sp.kind === "homing" || _isWaterTorpedo;
    if (_isEnemyHoming) {
      _target = p;
    } else if (_isHoming) {
      if (sp.targetId) _target = (dg.monsters || []).find(m => m.id === sp.targetId && !m.disguisedAsItem && !m.isPlayerClone && (m.hp ?? 1) > 0) || null;
      if (!_target) _target = nearestSpecialProjectileTarget(dg, sp.x, sp.y, 10);
      if (_target?.id != null) sp.targetId = _target.id;
    }
    const _blockedHoming = _isHomingProjectile ? new Set(
      [..._homingOccupied.entries()]
        .filter(([, occupants]) => occupants.some((candidate) => homingProjectileSide(candidate) === _homingSide))
        .map(([key]) => key),
    ) : null;
    const _ignoreSourceId = (_isEnemyHoming && !sp.hasMoved && sp.sourceId != null) ? sp.sourceId : null;
    let _launchBlocked = _blockedHoming;
    if (_ignoreSourceId != null) {
      const _shooter = (dg.monsters || []).find(m => m.id === _ignoreSourceId && (m.hp ?? 1) > 0);
      if (_shooter && monsterBodySize(_shooter) > 1) {
        _launchBlocked = new Set(_blockedHoming || []);
        for (const cell of monsterBodyCells(_shooter)) {
          _launchBlocked.add(homingProjectileCellKey(cell.x, cell.y));
        }
      }
    }
    const _next = _isHoming
      ? (chooseHomingStep(sp, _target, dg, _launchBlocked) || chooseHomingStep(sp, _target, dg, _blockedHoming))
      : stepProjectile(dg, sp.x, sp.y, sp.dx, sp.dy);
    if (!_next || !specialProjectileCellOpen(dg, _next.x, _next.y)) {
      if (_isHomingProjectile) {
        sp.turnsLeft--;
        if (sp.turnsLeft > 0) {
          _addHoming(sp);
          _remaining.push(sp);
        }
        continue;
      }
      if (sp.kind === "crawling_bomb") {
        detonateCrawlingBomb(sp, dg, p, ml, luFn, `${sp.name}が壁に触れて爆発した！`);
      } else if (sp.kind === "torpedo") {
        detonateTorpedo(sp, dg, p, ml, luFn);
      } else {
        ml.push(`${sp.name}は進めず消えた。`);
      }
      continue;
    }
    if (_isHomingProjectile) {
      const _nextOpponent = _findHomingAt(_next.x, _next.y, _homingSide === "enemy" ? "player" : "enemy");
      if (_nextOpponent) {
        pushAnim({
          type: "projectile",
          fromX: sp.x,
          fromY: sp.y,
          toX: _next.x,
          toY: _next.y,
          color: specialProjectileColor(sp.kind, sp.owner),
          path: [{ x: sp.x, y: sp.y }, { x: _next.x, y: _next.y }],
        });
        _collideHoming(sp, _nextOpponent);
        continue;
      }
    }
    sp.dx = _next.dx ?? sp.dx;
    sp.dy = _next.dy ?? sp.dy;
    const _pathHit = specialProjectilePathHitMonster(sp, _next, dg, monsterSnapshots, { skipStart: _isEnemyHoming, ignoreMonsterId: _ignoreSourceId });
    const _impactX = _pathHit?.x ?? _next.x;
    const _impactY = _pathHit?.y ?? _next.y;
    const _monster = _pathHit?.monster || specialProjectileMonsterAt(dg, _impactX, _impactY, { ignoreMonsterId: _ignoreSourceId });
    const _bigbox = dg.bigboxes?.some(b => b.x === _impactX && b.y === _impactY);
    const _statue = statueAt(dg, _impactX, _impactY);
    const _player = p && p.x === _impactX && p.y === _impactY;
    const _trap = sp.kind === "crawling_bomb" && dg.traps?.some(t => t.x === _impactX && t.y === _impactY);
    pushAnim({ type: "projectile", fromX: sp.x, fromY: sp.y, toX: _impactX, toY: _impactY, color: specialProjectileColor(sp.kind, sp.owner), path: [{ x: sp.x, y: sp.y }, { x: _impactX, y: _impactY }] });
    sp.x = _impactX; sp.y = _impactY;
    sp.hasMoved = true;
    sp.turnsLeft--;
    if (_trap) {
      const _trapResult = triggerSpecialProjectileTrap(sp, dg, p, sp.x, sp.y, ml, luFn, bbFn);
      if (_trapResult.action === "continue" && sp.turnsLeft > 0) _remaining.push(sp);
      continue;
    }
    if (_monster && sp.item && absorbProjectileIntoMonster(_monster, sp.item, dg, p, ml, luFn, {
      bbFn,
      sourceIsPlayer: true,
      messagePrefix: "飛んできた",
    })) continue;
    if (sp.kind === "crawling_bomb" && (_monster || _bigbox || _statue || _player)) {
      detonateCrawlingBomb(sp, dg, p, ml, luFn, `${sp.name}が${_monster?.name || "障害物"}に触れて爆発した！`);
      continue;
    }
    if (sp.kind === "crawling_bomb" && (dg.map?.[_impactY]?.[_impactX] === T.WATER || dg.springs?.some(s => s.x === _impactX && s.y === _impactY))) {
      landCrawlingBombAsItem(sp, dg, p, ml);
      continue;
    }
    if (_monster) {
      if (sp.kind === "torpedo") {
        detonateTorpedo(sp, dg, p, ml, luFn, _monster);
        continue;
      }
      specialProjectileHitMonster(sp, _monster, dg, p, ml, luFn);
      continue;
    }
    if (_isEnemyHoming && _player) {
      enemyHomingProjectileHitPlayer(sp, dg, p, ml);
      continue;
    }
    if (_player && sp.kind !== "homing") {
      specialProjectilePlayerHit(sp, p, ml);
      continue;
    }
    if (sp.kind === "torpedo" && dg.map?.[_impactY]?.[_impactX] !== T.WATER) {
      landTorpedoAsItem(sp, dg, p, ml);
      continue;
    }
    if (sp.turnsLeft > 0) {
      if (_isHomingProjectile) _addHoming(sp);
      _remaining.push(sp);
    }
  }
  dg.specialProjectiles = _remaining;
}

export function shootArrow(p, dg, idx, dx, dy, ml, luFn, bbFn, animFn = null, outgoingBolt = null, { forceMiss = false, bundle = false, wakka = false } = {}) {
  const st = p.inventory[idx];
  if (!st || st.type !== "arrow") return;
  /* 射てた時点で束がひとくいばこでないことが確定する（白文字化） */
  verifyHitokuibakoSafe(st);
  if (hasGravityPentacle(dg, p.x, p.y)) {
    let dropped;
    let label = null;
    if (bundle) {
      const cnt = Number(st.count) || 1;
      if (cnt > 1) {
        label = (st.stone || st.magicStone || st.iceChunk || st.specialProjectile)
          ? `${st.name}(${cnt}個)`
          : `${st.name}(${cnt}本)`;
      }
      p.inventory.splice(idx, 1);
      if (p.arrow === st) p.arrow = null;
      dropped = st;
    } else {
      st.count--;
      if (st.count <= 0) {
        p.inventory.splice(idx, 1);
        if (p.arrow === st) p.arrow = null;
      }
      dropped = makeArrowUnitFromStack(st);
    }
    const verb = bundle || st.stone || st.magicStone || st.iceChunk || st.specialProjectile ? "投げた" : "射った";
    dropProjectileAtFeetByGravity(p, dg, dropped, ml, p, luFn, { bbFn, verb, label });
    return;
  }
  if (st.specialProjectile) {
    launchSpecialProjectile(p, dg, idx, dx, dy, ml, { forceMiss, luFn, bundle });
    return;
  }
  st.count--;
  if (st.count <= 0) p.inventory.splice(idx, 1);
  if (st.rightStone) {
    const unit = makeArrowUnitFromStack(st);
    ml.push("右を射った！");
    throwItemAlongLine(p, dg, unit, 1, 0, 3, ml, p, luFn, {
      forceMiss,
      nameFn: (it) => it.name || "右",
      monHitMsg: (target, dmg) => `右が${target.name}に命中！${dmg}ダメージ！`,
      plHitMsg: (dmg) => `右が自分に当たった！${playerHpEffectLabel(p, dmg)}！`,
      deathCausePhrase: "右に当たって",
      bbFn,
      animColor: "#aaaaaa",
    });
    return;
  }
  const _isPoison = !!st.poison;
  const _isPierce = !!st.pierce;
  const _arAtk = st.atk || 3;
  const _fc = getFarcastMode(p.x, p.y, dg);
  const _isFc = _fc === "farcast";
  const _pierceMode = _isPierce || _isFc;
  const _maxR = _fc === "cursed" ? 1 : _isFc ? FARCAST_RANGE : _isPierce ? 50 : 10;
  const _arName = st.name || "矢";
  /* 店商品フラグ付き1本。複数回呼ばないよう1回だけ生成して使い回す */
  let _shotUnit = null;
  const _dropItem = () => {
    if (!_shotUnit) _shotUnit = makeArrowUnitFromStack(st);
    return _shotUnit;
  };
  const _ensureShopPeeled = () => {
    if (!_shotUnit) peelShopArrowUnit(st);
  };

  const _wakkaHasTarget = wakka && [...(dg.monsters || [])].some(m => !m.disguisedAsItem && !m.isPlayerClone && (m.hp ?? 1) > 0 &&
    Math.max(Math.abs(m.x - p.x), Math.abs(m.y - p.y)) <= 10);
  if (wakka && !_wakkaHasTarget) {
    ml.push(`${_arName}を投げたが、近くに敵がいないため通常の軌道で飛んだ。`);
  }

  /* ワッカの指輪：特殊飛び道具以外は魔法の石と同じく最近の敵へ必中ホーミング。
     みかわしの魔方陣と反射だけは通常の優先順位を維持する。 */
  if (wakka && _wakkaHasTarget) {
    const _wakkaTarget = [...(dg.monsters || [])]
      .filter(m => !m.disguisedAsItem && !m.isPlayerClone && (m.hp ?? 1) > 0 &&
        Math.max(Math.abs(m.x - p.x), Math.abs(m.y - p.y)) <= 10)
      .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
    if (_wakkaTarget && animFn) {
      animFn({ type: "projectile", fromX: p.x, fromY: p.y, toX: _wakkaTarget.x, toY: _wakkaTarget.y, color: "#cc88ff" });
    }
    const _wakkaDodgeMode = getDodgePentacleMode(dg, _wakkaTarget.x, _wakkaTarget.y);
    if (_wakkaDodgeMode === "dodge") {
      ml.push(`みかわしの魔方陣の加護で${_wakkaTarget.name}に${_arName}が当たらなかった！`);
      const _wakkaFt = new Set();
      placeItemAt(dg, _wakkaTarget.x, _wakkaTarget.y, _dropItem(), ml, _wakkaFt, 0, p);
      return;
    }
    if (monReflectsProjectiles(_wakkaTarget)) {
      if (_wakkaTarget.type === "shopkeeper") markShopkeeperHostileToPlayer(_wakkaTarget, dg, p, ml);
      reflectMagicStoneToPlayer(p, _wakkaTarget, _arName, _arAtk || 5, ml);
      _ensureShopPeeled();
      return;
    }
    if (!forceMiss && absorbProjectileIntoMonster(_wakkaTarget, _dropItem(), dg, p, ml, luFn, {
      bbFn,
      sourceIsPlayer: true,
      nameFn: (it) => it.name || _arName,
      messagePrefix: "",
    })) {
      _ensureShopPeeled();
      return;
    }
    const _wakkaDmg = clampDmgFixed(_wakkaTarget, calcProjectileDmg(p, _arAtk, _wakkaTarget.def), true);
    if (!consumeBarrier(_wakkaTarget, ml)) {
      installMonsterHpHook(_wakkaTarget);
      wakeIfDormant(_wakkaTarget, ml);
      if (_wakkaTarget.type === "shopkeeper") markShopkeeperHostileToPlayer(_wakkaTarget, dg, p, ml);
      _wakkaTarget.hp -= _wakkaDmg;
      resolveParalysisHit(_wakkaTarget, ml);
      const _wakkaPoisonStacks = _isPoison ? applyPoisonArrowDamageReduction(_wakkaTarget, ml) : 0;
      ml.push(`${_arName}が${_wakkaTarget.name}にホーミング必中！${_wakkaDmg}ダメージ！${_isPoison ? (_wakkaPoisonStacks > 0 ? "攻撃力が下がった！" : "毒矢の追加効果は効かなかった！") : ""}`);
      triggerMushroomCounterSpore(_wakkaTarget, dg, p, ml);
      if (_wakkaTarget.hp <= 0) killMonster(_wakkaTarget, dg, p, ml, luFn);
    } else {
      if (_wakkaTarget.type === "shopkeeper") markShopkeeperHostileToPlayer(_wakkaTarget, dg, p, ml);
    }
    if (st.bombArrow) {
      detonateBombArrow(_wakkaTarget.x, _wakkaTarget.y, st, dg, p, ml, luFn, _arAtk);
    }
    _ensureShopPeeled();
    return;
  }
  let lx = p.x, ly = p.y, hit = false;
  let _fdx = dx, _fdy = dy, _cx = p.x, _cy = p.y, _windMsg = false;
  const _path = [{ x: p.x, y: p.y }];
  for (let d = 1; d <= _maxR; d++) {
    const _st = stepProjectile(dg, _cx, _cy, _fdx, _fdy);
    if (_st.bent && !_windMsg) { ml.push("風穴の風が飛び道具を曲げた！"); _windMsg = true; }
    _fdx = _st.dx; _fdy = _st.dy;
    const tx = _st.x, ty = _st.y;
    _cx = tx; _cy = ty;
    if (tx < 0 || tx >= MW || ty < 0 || ty >= MH) break;
    if (!_pierceMode && (dg.map[ty][tx] === T.WALL || dg.map[ty][tx] === T.BWALL)) break;
    _path.push({ x: tx, y: ty });
    if (destroyEnemyHomingProjectileAt(dg, tx, ty, ml, _arName)) {
      hit = true;
      break;
    }
    /* 風で曲がって自分に当たった */
    if (tx === p.x && ty === p.y) {
      if (consumeBarrier(p, ml)) { hit = true; break; }
      const _selfD = calcProjectileDmg(p, _arAtk, 0);
      p.hp -= _selfD;
      p.deathCause = "風に煽られた矢に当たって";
      interruptPlayerSleep(p, ml);
      resolveParalysisHit(p, ml);
      if (_isPoison && !hasRingEffect(p, "antidote_ring")) {
        const _poison = applyPlayerPoison(p);
        ml.push(statusResultMessage(_poison, `風に煽られた${_arName}が自分に当たった！${_selfD}ダメージ！毒を受けた！(${_poison.turns}ターン)${_poison.atkLoss > 0 ? "攻撃力が下がった！" : ""}`));
      } else if (_isPoison) {
        ml.push(`風に煽られた${_arName}が自分に当たった！${_selfD}ダメージ！しかし指輪が毒を消した！`);
      } else {
        ml.push(`風に煽られた${_arName}が自分に当たった！${_selfD}ダメージ！`);
      }
      hit = true; break;
    }
    /* 石像：矢は破壊して止まる（貫通矢も1体分として割る） */
    if (statueAt(dg, tx, ty)) {
      ml.push(`${_arName}が石像に命中！`);
      tryBreakStatueAt(dg, tx, ty, p, ml, luFn, p?.depth, getFixtureItemDeps());
      hit = true;
      if (!_pierceMode) break;
      continue;
    }
    const m = monsterAt(dg, tx, ty);
    if (m) {
      if (monSubmergesProjectiles(m) && !st.stone && !st.magicStone && !st.iceChunk) {
        ml.push(m.name + "が潜って" + _arName + "をかわした！");
        continue;
      }
      /* 下手投げなどの絶対ミスは、反射・障壁より先に処理する。 */
      if (forceMiss) {
        if (_pierceMode) continue;
        ml.push(`${_arName}は${m.name}に外れ、足元に落ちた！`);
        const _missFt = new Set();
        placeItemAt(dg, tx, ty, _dropItem(), ml, _missFt, 0, p);
        hit = true;
        break;
      }
      if (absorbProjectileIntoMonster(m, _dropItem(), dg, p, ml, luFn, {
        bbFn,
        sourceIsPlayer: true,
        nameFn: (it) => it.name || _arName,
        messagePrefix: "",
      })) {
        hit = true;
        break;
      }
      /* ── reflector（ミラーゴーレム等）：矢をプレイヤーへ跳ね返す（封印中は無効） ── */
      if (!_pierceMode && monReflectsProjectiles(m)) {
        if (m.type === "shopkeeper") markShopkeeperHostileToPlayer(m, dg, p, ml);
        ml.push(`${_arName}が${m.name}に弾き返された！`);
        const _rdx = Math.sign(p.x - tx), _rdy = Math.sign(p.y - ty);
        let _rx = tx, _ry = ty, _rHit = false;
        for (let _ri = 1; _ri <= 20; _ri++) {
          const _rnx = _rx + _rdx, _rny = _ry + _rdy;
          if (_rnx < 0 || _rnx >= MW || _rny < 0 || _rny >= MH) break;
          if (dg.map[_rny][_rnx] === T.WALL || dg.map[_rny][_rnx] === T.BWALL) break;
          if (_rnx === p.x && _rny === p.y) { _rHit = true; break; }
          _rx = _rnx; _ry = _rny;
        }
        const _rToX = _rHit ? p.x : _rx, _rToY = _rHit ? p.y : _ry;
        if (animFn && (_rToX !== tx || _rToY !== ty)) {
          /* 往路アニメの逆再生：同じ色・同じ距離 */
          const _retColor = outgoingBolt?.color ?? (_isPierce ? "#ff8844" : _isPoison ? "#60d060" : "#d0a050");
          const _retFromX = outgoingBolt?.toX ?? tx, _retFromY = outgoingBolt?.toY ?? ty;
          const _retToX   = outgoingBolt?.fromX ?? _rToX, _retToY = outgoingBolt?.fromY ?? _rToY;
          animFn({ type: "projectileReturn", fromX: _retFromX, fromY: _retFromY, toX: _retToX, toY: _retToY, color: _retColor });
        }
        if (_rHit) {
          if (consumeBarrier(p, ml)) { hit = true; break; }
          const _refDmg = calcProjectileDmg(p, _arAtk, 0);
          p.deathCause = `${m.name}に跳ね返された${_arName}で`;
          p.hp -= _refDmg;
          interruptPlayerSleep(p, ml);
          resolveParalysisHit(p, ml);
          if (_isPoison && !hasRingEffect(p, "antidote_ring")) {
            const _poison = applyPlayerPoison(p, { sourceName: m.name });
            ml.push(statusResultMessage(_poison, `跳ね返された${_arName}が${pl()}に命中！${_refDmg}ダメージ！毒を受けた！(${_poison.turns}ターン)${_poison.atkLoss > 0 ? "攻撃力が下がった！" : ""}`));
          } else if (_isPoison) {
            ml.push(`跳ね返された${_arName}が${pl()}に命中！${_refDmg}ダメージ！しかし指輪が毒を消した！`);
          } else {
            ml.push(`跳ね返された${_arName}が${pl()}に命中！${_refDmg}ダメージ！消滅した。`);
          }
        } else if (_rx !== tx || _ry !== ty) {
          const _rft = new Set();
          placeItemAt(dg, _rx, _ry, _dropItem(), ml, _rft, 0, p);
        }
        hit = true; break;
      }
      if (consumeBarrier(m, ml)) {
        if (m.type === "shopkeeper") markShopkeeperHostileToPlayer(m, dg, p, ml);
        hit = true; break;
      }
      installMonsterHpHook(m);
      wakeIfDormant(m, ml);
      if (m.type === "shopkeeper") markShopkeeperHostileToPlayer(m, dg, p, ml);
      const _arDmg = clampDmgFixed(m, calcProjectileDmg(p, _arAtk, m.def), true);
      m.hp -= _arDmg;
      resolveParalysisHit(m, ml);
      const _poisonStacks = _isPoison ? applyPoisonArrowDamageReduction(m, ml) : 0;
      ml.push(`${_arName}が${m.name}に命中！${_arDmg}ダメージ！${_isPoison ? (_poisonStacks > 0 ? "攻撃力が下がった！" : "毒矢の追加効果は効かなかった！") : ""}`);
      triggerMushroomCounterSpore(m, dg, p, ml);
      if (m.hp <= 0) killMonster(m, dg, p, ml, luFn);
      if (!_pierceMode) { hit = true; break; }
    }
    if (!_pierceMode) {
      const bb = dg.bigboxes?.find(b => b.x === tx && b.y === ty);
      if (bb) {
        ml.push(`${_arName}を射った。`);
        const _ar = _dropItem();
        if (bbFn) bbFn(bb, _ar, dg, ml);
        else { const ft = new Set(); placeItemAt(dg, tx, ty, _ar, ml, ft, 0, p); }
        hit = true; break;
      }
      const trap = dg.traps?.find(t => t.x === tx && t.y === ty);
      if (trap) {
        ml.push(`${_arName}を射った。`);
        const ft = new Set();
        placeItemAt(dg, tx, ty, _dropItem(), ml, ft, 0, p);
        hit = true; break;
      }
    }
    lx = tx; ly = ty;
  }
  if (animFn && _path.length > 1) {
    const _col = _isPierce ? "#ff8844" : _isPoison ? "#60d060" : "#d0a050";
    animFn({ type: "projectile", fromX: p.x, fromY: p.y, toX: lx, toY: ly, color: _col, path: _path });
  }
  if (_pierceMode || _fc === "cursed") {
    ml.push(`${_arName}を射った。矢は消滅した。`);
    _ensureShopPeeled(); /* 消滅でも店請求は1本分スタックから外す */
  } else if (!hit) {
    ml.push(`${_arName}を射った。`);
    const ft = new Set();
    placeItemAt(dg, lx, ly, _dropItem(), ml, ft, 0, p);
  } else {
    /* 命中で落ちなかった場合も店フラグ請求を1本分分離 */
    _ensureShopPeeled();
  }
}

/**
 * 店泥棒状態にする（警備員スポーン用 shopTheft・isThief・店主敵対・値札解除）。
 * 既に泥棒でも、未払い店主を敵対に揃える。
 * @returns {boolean} 新たに泥棒扱いにした（メッセージ用）
 */
export function declareShopTheft(p, dg, ml, opts = {}) {
  if (!dg || !p) return false;
  /* 友好的な行商人・冒険者への攻撃は、撃破されるまでは店泥棒にしない。
     店主と同じくいったん敵対するだけに留め、HP全快で友好へ戻せる。 */
  if (opts.angerOnly && opts.merchantId) {
    const wanderer = dg.monsters?.find((monster) => monster.id === opts.merchantId && isWanderingNpc(monster));
    if (wanderer) {
      const wasHostile = wanderer.state === "hostile";
      const wasRetaliatingAtEnemy = !!wanderer._npcRetaliationTargetId;
      clearNpcRetaliation(wanderer);
      wanderer.state = "hostile";
      wanderer.speed = 1;
      wanderer.aware = true;
      wanderer.lastPx = p.x;
      wanderer.lastPy = p.y;
      if ((!wasHostile || wasRetaliatingAtEnemy) && ml && opts.message !== null) ml.push(opts.message || `${wanderer.name}が怒った！`);
      return false;
    }
  }
  const wasThief = !!(dg.shopTheft || p.isThief);
  dg.shopTheft = true;
  p.isThief = true;
  if (opts.merchantId) {
    const wanderer = dg.monsters?.find((monster) => monster.id === opts.merchantId && isWanderingNpc(monster));
    if (wanderer) {
      clearNpcRetaliation(wanderer);
      wanderer.state = "hostile";
      /* 友好的な巡回者は平時だけ半速。敵対した瞬間から等速へ戻る。 */
      wanderer.speed = 1;
      wanderer.aware = true;
      wanderer.lastPx = p.x;
      wanderer.lastPy = p.y;
    }
  }
  /* 未払い商品の値札を外す（支払い対象は unpaidTotal 側に残る） */
  for (const it of p.inventory || []) {
    if (it.shopPrice != null || it._shopId != null) {
      delete it.shopPrice;
      delete it._shopId;
      delete it._shopCharge;
      delete it._origCharges;
      delete it._origCount;
    }
  }
  /* 未払いのある店（または forceAll）の店主を敵対化。モールで複数店あっても漏れない */
  const shops = getShops(dg);
  for (const s of shops) {
    if (!opts.forceAll && (s.unpaidTotal || 0) <= 0) continue;
    const sk = dg.monsters.find((m) => m.id === s.shopkeeperId);
    if (sk) {
      clearNpcRetaliation(sk);
      sk.state = "hostile";
      sk.aware = true;
      sk.lastPx = p.x;
      sk.lastPy = p.y;
    }
  }
  /* 警備員を次ターン以降すぐ出せるようスポーン予定を前倒し */
  if (dg.nextGuardSpawnTurn == null || dg.nextGuardSpawnTurn > (p.turns ?? 0)) {
    dg.nextGuardSpawnTurn = p.turns ?? 0;
  }
  if (!wasThief && ml && opts.message !== null) {
    ml.push(opts.message || "商品を持ったまま店を出た！泥棒扱いになった！");
  }
  return !wasThief;
}

/** プレイヤーの攻撃を受けたNPCの敵ターゲットを、プレイヤーへ切り替える。 */
export function markShopkeeperHostileToPlayer(monster, dungeon, player, messages) {
  if (!monster || monster.type !== "shopkeeper") return false;
  const wasRetaliatingAtEnemy = !!monster._npcRetaliationTargetId;
  if (monster.state === "hostile" && !wasRetaliatingAtEnemy) return false;
  if (isWanderingNpc(monster)) {
    declareShopTheft(player, dungeon, messages, {
      merchantId: monster.id,
      angerOnly: true,
      message: `${monster.name}が怒った！`,
    });
    return true;
  }
  clearNpcRetaliation(monster);
  monster.state = "hostile";
  monster.speed = 1;
  monster.aware = true;
  monster.lastPx = player.x;
  monster.lastPy = player.y;
  messages?.push(monster.isAltarPriest ? "司祭が怒った！" : "店主が怒った！");
  return true;
}

/** フロア離脱前に、所持商品と使用済み商品の未払いを確認する。 */
export function declareFloorExitTheft(p, dg, ml = null) {
  if (!p || !dg) return false;
  const hasGoods = p.inventory?.some(item => item.shopPrice > 0);
  const hasDebt = getShops(dg).some(shop => (shop.unpaidTotal || 0) > 0);
  if (!hasGoods && !hasDebt) return false;
  return declareShopTheft(p, dg, ml, { message: ml ? undefined : null });
}

/** 未払いを抱えたまま店の外にいるか確認し、泥棒状態にする（endTurn 等）。 */
export function checkShopTheft(p, dg, ml) {
  if (!dg || !p || p.isThief) return;
  const shops = getShops(dg);
  for (const s of shops) {
    if ((s.unpaidTotal || 0) <= 0 || !s.room) continue;
    const inShop = p.x >= s.room.x && p.x < s.room.x + s.room.w &&
                   p.y >= s.room.y && p.y < s.room.y + s.room.h;
    if (!inShop) {
      declareShopTheft(p, dg, ml);
      return;
    }
  }
}

/** 店主の敵対を回復で解除してよいか（泥棒中・未払い中は不可） */
export function canCalmShopkeeper(m, dg, p) {
  if (!m || m.type !== "shopkeeper" || m.state !== "hostile") return false;
  if (dg?.shopTheft || p?.isThief) return false;
  const shop = getShops(dg).find((s) => s.shopkeeperId === m.id);
  if (shop && (shop.unpaidTotal || 0) > 0) return false;
  return m.hp >= m.maxHp;
}

/** 店主・行商人・冒険者をHP全快で友好状態へ戻す共通処理。 */
export function calmShopkeeperIfFullyHealed(m, dg, p, ml) {
  if (!canCalmShopkeeper(m, dg, p)) return false;
  const returnHome = !isWanderingNpc(m) && m._npcRetaliationReturnPos
    ? { ...m._npcRetaliationReturnPos }
    : null;
  clearNpcRetaliation(m);
  m.state = "friendly";
  if (isWanderingNpc(m)) m.speed = m.baseSpeed ?? 0.5;
  else if (returnHome) m._npcReturningHome = returnHome;
  const name = m.isAltarPriest ? "司祭" : m.isWanderingMerchant ? "行商人" : m.isWanderingAdventurer ? m.name : "店主";
  if (ml) ml.push(`${name}のHPが全快した！敵対状態が解除された。`);
  return true;
}

/* 支払い後に店主を空きマスへ戻す（homePos が塞がっている場合は店内の別フロアタイルへ） */
export function moveShopkeeperHome(sk, shop, dg) {
  clearNpcRetaliation(sk);
  sk.state = "friendly";
  const hp = sk.homePos;
  const occ = (x, y) => dg.monsters.some(m => m !== sk && monsterOccupiesCell(m, x, y));
  if (!occ(hp.x, hp.y)) { sk.x = hp.x; sk.y = hp.y; return; }
  const r = shop.room;
  for (let ry = r.y; ry < r.y + r.h; ry++)
    for (let rx = r.x; rx < r.x + r.w; rx++)
      if (dg.map[ry]?.[rx] === T.FLOOR && !occ(rx, ry)) { sk.x = rx; sk.y = ry; return; }
  sk.x = hp.x; sk.y = hp.y; /* フォールバック */
}

export function getSpellPowerMultiplier(level = 1) {
  const _level = Number.isFinite(level) ? Math.max(1, level) : 1;
  return 1 + (_level - 1) * 0.3;
}

/** 炎の魔法の着弾爆風。通常詠唱と魔法書の自動発動で共通にする。 */
export function applyFireSpellBlast(dg, p, landing, ml, luFn, level = 1) {
  if (landing.hitType === "sealed" || isFireExplosionNullified(dg, p)) return;
  const multiplier = getSpellPowerMultiplier(level);
  pushExplosionAnim(landing.x, landing.y);
  if (landing.hitType !== "void") ml.push("爆発！");
  for (const item of [...(dg.items || [])]) {
    if (item.wallEmbedded || Math.max(Math.abs(item.x - landing.x), Math.abs(item.y - landing.y)) > 1) continue;
    if (item._hitokuibako && item.type === "food" && item.yabai && !isItemProtected(item)) {
      revealHitokuibakoOnItemChange(dg, item, p, ml, { x: item.x, y: item.y });
      continue;
    }
    crumbleFloorYabaiFood(item, "炎", dg, p, ml);
  }
  if (Math.max(Math.abs(p.x - landing.x), Math.abs(p.y - landing.y)) <= 1) {
    if (!consumeBarrier(p, ml)) {
      const rawDamage = multiplyCursedMagicDamage(Math.round(rng(10, 15) * multiplier), p, dg);
      const damage = reduceFireDamage(rawDamage, p, { includeRingFire: true });
      p.deathCause = "炎の魔法の爆風で";
      p.hp -= damage;
      ml.push(`爆風を受けた！${damage}ダメージ！${fireResistDamageLabel(p, { includeRingFire: true })}`);
      interruptPlayerSleep(p, ml);
      resolveParalysisHit(p, ml);
    }
  }
  for (const monster of monsterAreaTargets(dg.monsters,
    (x, y) => Math.max(Math.abs(x - landing.x), Math.abs(y - landing.y)) <= 1)) {
    if (monster.hp <= 0) continue;
    wakeIfDormant(monster, ml);
    if (monEffectiveMagicImmune(monster)) {
      ml.push(`魔法は${monster.name}に効かない！`);
      continue;
    }
    if (consumeBarrier(monster, ml)) continue;
    resolveParalysisHit(monster, ml);
    const rawDamage = Math.round(rng(8, 14) * multiplier) * oilyDamageMult(dg, monster);
    const magicDamage = multiplyMagicDamage(rawDamage, p.weapon, monster, dg);
    if (monHasFlameMantle(monster)) {
      const healed = Math.min(magicDamage, monster.maxHp - monster.hp);
      if (healed > 0) {
        monster.hp += healed;
        ml.push(`爆風を受けた${monster.name}は炎を吸収して回復した！(+${healed}HP)`);
      } else {
        ml.push(`${monster.name}は爆風の炎を吸収した！`);
      }
      continue;
    }
    const damage = scaleMonFireDmg(monster, magicDamage);
    monster.hp -= damage;
    ml.push(`爆風で${monster.name}に${damage}ダメージ！${oilyDamageLabel(dg, monster)}${monFireDmgLabel(monster)}`);
    if (monster.hp <= 0) killMonster(monster, dg, p, ml, luFn);
  }
}

export function getSpellBuffDuration(baseDuration, level = 1) {
  const _level = Number.isFinite(level) ? Math.max(1, level) : 1;
  return baseDuration + (_level - 1) * 5;
}

/** プレイヤーのステータスだけを一部コピーした、操作不能の分身を作る。 */
export function makePlayerClone(p, x, y, cloneTurns = 30) {
  const _maxHp = Math.max(1, Math.floor((Number(p?.maxHp) || Number(p?.hp) || 1) * 0.5));
  /* 分身の攻撃力・防御力は、出現した時点のプレイヤーの実効値（装備・指輪・状態補正込み）と同値にする */
  const _ringPowerBonus = (p?.rings || []).reduce((s, r) => (r.effect === "power_ring" || r.effect === "niebelung_ring") ? s + (r.plus || 0) : s, 0);
  const _atk = Math.max(1, Math.floor(((Number(p?.atk) || 0) + (p?.weapon?.atk || 0) + (p?.weapon?.plus || 0) + _ringPowerBonus)
    * ((p?.spicyAtkTurns || 0) > 0 ? 1.5 : 1)
    * ((p?.atkDebuffTurns || 0) > 0 ? 0.5 : 1)
    * playerDopingMultiplier(p || {})));
  const _def = Math.max(0, calcPlayerDefense(p || {}));
  return {
    id: uid(),
    name: "分身",
    hp: _maxHp,
    maxHp: _maxHp,
    atk: _atk,
    def: _def,
    exp: 0,
    speed: 1,
    baseSpeed: 1,
    tile: TI.PLAYER,
    kind: "humanoid",
    baseKind: "player_clone",
    subtype: "playerClone",
    monLevel: 1,
    x,
    y,
    turnAccum: 0,
    aware: true,
    dir: { x: 0, y: 1 },
    lastPx: p?.x ?? x,
    lastPy: p?.y ?? y,
    patrolTarget: null,
    cloneTurns: Math.max(1, Math.floor(Number(cloneTurns) || 30)),
    isPlayerClone: true,
  };
}

export const SPELLS=[
  {id:"fire_bolt",      name:"炎の魔法",         mpCost:10, effect:"fire_bolt",       damage:25, range:10, needsDir:true,  desc:"炎の弾を撃ち、着弾点で爆発。周囲8マスにも爆風ダメージ。MP:10"},
  {id:"ice_bolt",       name:"氷の魔法",          mpCost:10, effect:"ice_bolt",        damage:18, range:10, needsDir:true,  desc:"氷の弾を撃ち、水路や泉を凍らせる。氷塊が現れることもある。敵にはダメージと移動封じ。MP:10"},
  {id:"lightning_magic",name:"雷の魔法",          mpCost:12, effect:"lightning_magic", damage:28,           needsDir:false, desc:"視界内の全ての敵に雷ダメージを与える。MP:12"},
  {id:"sleep_bolt",     name:"眠りの魔法",        mpCost:7,  effect:"sleep_bolt",                 range:10, needsDir:true,  desc:"眠りの霧を飛ばす。MP:7"},
  {id:"teleport_magic", name:"テレポート",        mpCost:8,  effect:"teleport_magic",              needsDir:false, desc:"ランダムな場所に飛ぶ。MP:8"},
  {id:"teleport_other", name:"テレポートアザー",  mpCost:8,  effect:"teleport_other",  range:10,  needsDir:true,  desc:"方向を選び、その先の敵をランダムにテレポートさせる。MP:8"},
  {id:"poison_bolt",    name:"毒の魔法",          mpCost:8,  effect:"poison_bolt",     range:10,  needsDir:true,  desc:"方向を選び敵を毒状態にする。ターン毎にダメージ。MP:8"},
  {id:"invisible_magic",name:"透明の魔法",        mpCost:10, effect:"invisible_magic",            needsDir:false, desc:"しばらく透明になり敵に見えなくなる。MP:10"},
  {id:"wallwalk_magic", name:"壁抜けの魔法",      mpCost:12, effect:"wallwalk_magic",             needsDir:false, desc:"しばらく壁を通り抜けられる。効果切れ時に壁中にいると押し出される。MP:12"},
  {id:"heal_magic",     name:"回復の魔法",        mpCost:15, effect:"heal_magic",                 needsDir:false, desc:"HPを回復する。MP:15"},
  {id:"drain_hp",       name:"HP吸収の魔法",      mpCost:12, effect:"drain_hp",        range:10,  needsDir:true,  desc:"方向を選び敵のHPを吸い取って自分が回復する。MP:12"},
  {id:"paralyze_magic", name:"金縛りの魔法",      mpCost:10, effect:"paralyze_magic",  range:10,  needsDir:true,  desc:"方向を選び敵を金縛りにする。MP:10"},
  {id:"food_create",    name:"食料生成の魔法",    mpCost:8,  effect:"food_create",                needsDir:false, desc:"ランダムな食料をひとつ生成する。MP:8"},
  {id:"transform_magic",name:"変化の魔法",        mpCost:10, effect:"transform_magic", range:10,  needsDir:true,  desc:"対象を同じ階層の敵に変える。MP:10"},
  {id:"identify_magic", name:"識別の魔法",        mpCost:12, effect:"identify_magic",             needsDir:false, desc:"持ち物から1つ選んで識別する。MP:12"},
  {id:"bless_magic",    name:"祝福の魔法",        mpCost:18, effect:"bless_magic",                needsDir:false, desc:"アイテムを1つ選んで祝福する。MP:18"},
  {id:"curse_magic",    name:"呪いの魔法",        mpCost:15, effect:"curse_magic",                needsDir:false, desc:"アイテムを1つ選んで呪う。MP:15"},
  {id:"haste_magic",    name:"加速の魔法",        mpCost:12, effect:"haste_magic",                needsDir:false, desc:"鈍足を解除し、速度を1段階上げる。基本10ターン。重ね掛けで3倍速になる。MP:12"},
  {id:"trap_detect_magic", name:"罠探知の魔法",   mpCost:10, effect:"trap_detect_magic",          needsDir:false, desc:"フロア内の罠だけを見えるようにする。MP:10"},
  {id:"map_magic",       name:"地図の魔法",       mpCost:20, effect:"map_magic",                  needsDir:false, desc:"フロア全体の地図を明らかにする。MP:20"},
  {id:"clairvoyance_magic", name:"透視の魔法",     mpCost:18, effect:"clairvoyance_magic",          needsDir:false, desc:"壁越しでもフロアの敵の位置が見える。MP:18"},
  {id:"regen_magic",     name:"再生の魔法",       mpCost:12, effect:"regen_magic",                needsDir:false, desc:"30ターン、通常の自然回復に3を上乗せする。Lvごとに持続+5ターン。MP:12"},
  {id:"time_stop_magic", name:"時間停止の魔法",   mpCost:25, effect:"time_stop_magic",            needsDir:false, desc:"世界全体を2回のプレイヤー行動分停止させる。Lvごとに+1行動。MP:25"},
  {id:"earthquake_magic", name:"地震の魔法",       mpCost:18, effect:"earthquake_magic",            needsDir:false, desc:"フロア内の敵全体に地震の魔法ダメージを与える。MP:18"},
  {id:"item_gather_magic", name:"道具寄せの魔法",     mpCost:12, effect:"item_gather_magic",         needsDir:false, desc:"店の商品とキーアイテム以外のフロアのアイテムを自分の周りに引き寄せる。MP:12"},
  {id:"leap_magic",       name:"飛びつきの魔法",   mpCost:10, effect:"leap_magic",                 range:10, needsDir:true, desc:"方向を選び、敵や壁の手前へ瞬間移動する。MP:10"},
  {id:"purify_magic",    name:"浄化の魔法",        mpCost:12, effect:"purify_magic",                needsDir:false, desc:"捕獲・MP回復禁止以外の状態異常とドーピングの副作用を解除する。MP:12"},
  {id:"power_magic",    name:"剛力の魔法",        mpCost:10, effect:"power_magic",                needsDir:false, desc:"50ターン攻撃力が10上がる。Lvごとに持続+5ターン。MP:10"},
  {id:"guard_magic",    name:"守護の魔法",        mpCost:10, effect:"guard_magic",                needsDir:false, desc:"50ターン防御力が10上がる。Lvごとに持続+5ターン。MP:10"},
  {id:"reflect_magic",  name:"反射の魔法",        mpCost:10, effect:"reflect_magic",              needsDir:false, desc:"50ターン魔法反射状態になる。Lvごとに持続+5ターン。MP:10"},
  {id:"dig_magic",      name:"穴掘りの魔法",      mpCost:8,  effect:"dig_magic",       range:10,  needsDir:true,  desc:"方向を選び、10マスまで壁を掘る。MP:8"},
  {id:"self_destruct_magic", name:"自爆の魔法",   mpCost:7,  effect:"self_destruct_magic",        needsDir:false, desc:"自爆してHPが1になり、周囲の敵を即死させる。Lvで爆発範囲が広がる。MP:7"},
  {id:"clone_magic",    name:"分身の魔法",        mpCost:12, effect:"clone_magic",               needsDir:false, desc:"敵と戦う分身を呼び出す。Lvで持続が伸びる。MP:12"},
  {id:"gedo_book",       name:"外道の書",          mpCost:0,  fixedMpCost:true, effect:"gedo_book",             needsDir:false, specialBook:true, desc:"外道の書専用の特殊な魔法書効果。"},
  {id:"debug_summon_mon", name:"[debug]敵召喚",   mpCost:0,  fixedMpCost:true, effect:"debug_summon_mon",  needsDir:false, debug:true, desc:"任意の敵を1体選んで呼び出す。MP:0"},
  {id:"debug_get_item",   name:"[debug]アイテム取得",mpCost:0,fixedMpCost:true,effect:"debug_get_item",   needsDir:false, debug:true, desc:"任意のアイテムを1個選んで入手する。MP:0"},
  {id:"debug_get_blessed_item", name:"[debug]祝福アイテム取得",mpCost:0,fixedMpCost:true,effect:"debug_get_blessed_item", needsDir:false, debug:true, desc:"祝福された任意のアイテムを1個選んで入手する。MP:0"},
  {id:"debug_get_cursed_item",  name:"[debug]呪いアイテム取得",mpCost:0,fixedMpCost:true,effect:"debug_get_cursed_item",  needsDir:false, debug:true, desc:"呪われた任意のアイテムを1個選んで入手する。MP:0"},
  {id:"debug_create_trap",name:"[debug]罠生成",   mpCost:0,  fixedMpCost:true, effect:"debug_create_trap", needsDir:false, debug:true, desc:"任意の罠を1つ選んで足元に作る。MP:0"},
  {id:"debug_summon_bb",  name:"[debug]大箱召喚", mpCost:0,  fixedMpCost:true, effect:"debug_summon_bb",   needsDir:false, debug:true, desc:"任意の大箱を1つ選んで呼び出す。MP:0"},
  {id:"debug_summon_object", name:"[debug]オブジェクト召喚", mpCost:0, fixedMpCost:true, effect:"debug_summon_object", needsDir:false, debug:true, desc:"ガチャマシーン・泉・風穴・石像・祭壇・次元宝物庫を1つ選んで呼び出す。MP:0"},
  {id:"debug_goto_special", name:"[debug]特殊フロアへ", mpCost:0, fixedMpCost:true, effect:"debug_goto_special", needsDir:false, debug:true, desc:"ビッグルームや水浸しなど、確認したい特殊フロアへ今すぐ移る。MP:0"},
];
export const SPELLBOOKS=[
  {name:"炎の魔法書",       type:"spellbook",spell:"fire_bolt",       rarity:"C", weight:4,  sellPrice:2500,  desc:"読むと炎の弾を撃ち、着弾点で爆発させる魔法を習得する。周囲8マスにも爆風ダメージ。MP:10",tile:43},
  {name:"氷の魔法書",       type:"spellbook",spell:"ice_bolt",        rarity:"C", weight:4,  sellPrice:2500,  desc:"読むと水路や泉を凍らせる氷の魔法を習得する。氷塊が現れることもある。MP:10",tile:43},
  {name:"雷の魔法書",       type:"spellbook",spell:"lightning_magic", rarity:"C", weight:4,  sellPrice:3000,  desc:"読むと視界内の全ての敵に雷ダメージを与える魔法を習得する。MP:12",tile:43},
  {name:"眠りの魔法書",     type:"spellbook",spell:"sleep_bolt",      rarity:"C", weight:4,  sellPrice:2500,  desc:"読むと眠りの霧を飛ばす魔法を習得する。MP:7",tile:43},
  {name:"テレポートの魔法書",type:"spellbook",spell:"teleport_magic", rarity:"B", weight:2,  sellPrice:5000,  desc:"読むとランダムな場所に飛ぶ魔法を習得する。MP:8",tile:43},
  {name:"テレポートアザーの魔法書",type:"spellbook",spell:"teleport_other",rarity:"B", weight:2,  sellPrice:5000,  desc:"読むと方向を選び、その先の敵をランダムにテレポートさせる魔法を習得する。MP:8",tile:43},
  {name:"毒の魔法書",            type:"spellbook",spell:"poison_bolt",   rarity:"C", weight:4,  sellPrice:2500,  desc:"読むと方向を選び、敵を毒状態にしてターン毎にダメージを与える魔法を習得する。MP:8",tile:43},
  {name:"透明の魔法書",          type:"spellbook",spell:"invisible_magic",rarity:"A", weight:1,  sellPrice:6000,  desc:"読むとしばらく透明になり、敵から見えなくなる魔法を習得する。MP:10",tile:43},
  {name:"壁抜けの魔法書",        type:"spellbook",spell:"wallwalk_magic", rarity:"A", weight:1,  sellPrice:8000,  desc:"読むとしばらく壁を通り抜けられる魔法を習得する。効果切れ時に壁中にいると押し出される。MP:12",tile:43},
  {name:"回復の魔法書",       type:"spellbook",spell:"heal_magic",       rarity:"B", weight:2,  sellPrice:5000,  desc:"読むとHPを回復する魔法を習得する。MP:15",tile:43},
  {name:"HP吸収の魔法書",    type:"spellbook",spell:"drain_hp",         rarity:"C", weight:4,  sellPrice:3000,  desc:"読むと方向を選び、敵のHPを吸い取って自分を回復する魔法を習得する。MP:12",tile:43},
  {name:"金縛りの魔法書",    type:"spellbook",spell:"paralyze_magic",   rarity:"C", weight:4,  sellPrice:2500,  desc:"読むと方向を選び、敵を金縛りにする魔法を習得する。MP:10",tile:43},
  {name:"食料生成の魔法書",  type:"spellbook",spell:"food_create",       rarity:"C", weight:4,  sellPrice:2000,  desc:"読むとランダムな食料をひとつ生成する魔法を習得する。MP:8",tile:43},
  {name:"変化の魔法書",      type:"spellbook",spell:"transform_magic",  rarity:"C", weight:4,  sellPrice:2500,  desc:"読むと対象を同じ階層の敵に変える魔法を習得する。MP:10",tile:43},
  {name:"識別の魔法書",     type:"spellbook",spell:"identify_magic",  rarity:"C", weight:4,  sellPrice:3500,  desc:"読むと持ち物から1つ選んで識別する魔法を習得する。MP:12",tile:43},
  {name:"祝福の魔法書",     type:"spellbook",spell:"bless_magic",     rarity:"A", weight:1,  sellPrice:10000, desc:"読むとアイテムを1つ選んで祝福する魔法を習得する。MP:18",tile:43},
  {name:"呪いの魔法書",     type:"spellbook",spell:"curse_magic",     rarity:"C", weight:4,  sellPrice:2000,  desc:"読むとアイテムを1つ選んで呪う魔法を習得する。MP:15",tile:43},
  {name:"加速の魔法書",     type:"spellbook",spell:"haste_magic",     rarity:"B", weight:2,  sellPrice:3500,  desc:"読むと鈍足を解除し、速度を1段階上げる魔法を習得する。基本10ターン。重ね掛けで3倍速になる。MP:12",tile:43},
  {name:"罠探知の魔法書",   type:"spellbook",spell:"trap_detect_magic",rarity:"C", weight:4,  sellPrice:2500,  desc:"読むとフロア内の罠だけを見えるようにする魔法を習得する。MP:10",tile:43},
  {name:"地図の魔法書",     type:"spellbook",spell:"map_magic",       rarity:"B", weight:2,  sellPrice:4500,  desc:"読むとフロア全体の地図を明らかにする魔法を習得する。MP:20",tile:43},
  {name:"透視の魔法書",     type:"spellbook",spell:"clairvoyance_magic",rarity:"A", weight:1,  sellPrice:7000,  desc:"読むと壁越しでもフロアの敵の位置が見える魔法を習得する。MP:18",tile:43},
  {name:"再生の魔法書",     type:"spellbook",spell:"regen_magic",     rarity:"B", weight:2,  sellPrice:4500,  desc:"読むと30ターン、通常の自然回復に3を上乗せする魔法を習得する。Lvごとに持続+5ターン。MP:12",tile:43},
  {name:"時間停止の魔法書", type:"spellbook",spell:"time_stop_magic", rarity:"A", weight:1,  sellPrice:10000, desc:"読むと世界全体を2回のプレイヤー行動分停止させる魔法を習得する。Lvごとに+1行動。MP:25",tile:43},
  {name:"地震の魔法書",     type:"spellbook",spell:"earthquake_magic", rarity:"A", weight:1,  sellPrice:7000,  desc:"読むとフロア内の敵全体に地震の魔法ダメージを与える魔法を習得する。MP:18",tile:43},
  {name:"道具寄せの魔法書", type:"spellbook",spell:"item_gather_magic", rarity:"B", weight:2,  sellPrice:5000,  desc:"読むと店の商品とキーアイテム以外のフロアのアイテムを自分の周りに引き寄せる魔法を習得する。MP:12",tile:43},
  {name:"飛びつきの魔法書", type:"spellbook",spell:"leap_magic",       rarity:"C", weight:4,  sellPrice:3000,  desc:"読むと方向を選び、敵や壁の手前へ瞬間移動する魔法を習得する。MP:10",tile:43},
  {name:"浄化の魔法書",     type:"spellbook",spell:"purify_magic",     rarity:"B", weight:2,  sellPrice:4500,  desc:"読むと捕獲・MP回復禁止以外の状態異常とドーピングの副作用を解除する魔法を習得する。MP:12",tile:43},
  {name:"剛力の魔法書",     type:"spellbook",spell:"power_magic",     rarity:"B", weight:2,  sellPrice:3500,  desc:"読むと50ターン攻撃力が10上がる魔法を習得する。Lvごとに持続+5ターン。MP:10",tile:43},
  {name:"守護の魔法書",     type:"spellbook",spell:"guard_magic",     rarity:"B", weight:2,  sellPrice:3500,  desc:"読むと50ターン防御力が10上がる魔法を習得する。Lvごとに持続+5ターン。MP:10",tile:43},
  {name:"反射の魔法書",     type:"spellbook",spell:"reflect_magic",   rarity:"A", weight:1,  sellPrice:8000,  desc:"読むと50ターン魔法反射状態になる魔法を習得する。Lvごとに持続+5ターン。MP:10",tile:43},
  {name:"穴掘りの魔法書",   type:"spellbook",spell:"dig_magic",       rarity:"C", weight:4,  sellPrice:2000,  desc:"読むと方向を選び、10マスまで壁を掘る魔法を習得する。MP:8",tile:43},
{name:"自爆の魔法書",     type:"spellbook",spell:"self_destruct_magic", rarity:"B", weight:2, sellPrice:3000, desc:"読むと自爆してHPが1になり、周囲の敵を即死させる魔法を習得する。Lvで爆発範囲が広がる。MP:7",tile:43},
  {name:"分身の魔法書",     type:"spellbook",spell:"clone_magic",     rarity:"A", weight:1, sellPrice:7000, desc:"読むと敵と戦う分身を呼び出す魔法を習得する。Lvで持続が伸びる。MP:12",tile:43},
  {name:"外道の書",           type:"spellbook",spell:"gedo_book",       specialBook:"gedo", rarity:"S", weight:0.05, sellPrice:15000, desc:"読むとランダムな魔法を習得する。通常は4種類、祝福は8種類。",tile:43},
];

/* 魔法書は読むと習得した魔法がその場で発動し、通常詠唱と同じMPを消費する。 */
for (const _spellbook of SPELLBOOKS) {
  if (_spellbook.spell && !_spellbook.specialBook && !_spellbook.desc.includes("その場で魔法が発動")) {
    _spellbook.desc += "\n読むとその場で魔法が発動し、必要なMPを消費する。MP不足時は魔力反動。";
  }
}

/** 外道の書の習得処理。通常・祝福は同じ本の中で重複しない魔法を選び、呪いは1つだけを4回選ぶ。 */
export function applyGedoBook(player, { blessed = false, cursed = false } = {}, randomFn = Math.random) {
  if (!player) return { requested: 0, count: 0, entries: [], target: null, blessed, cursed };
  if (!Array.isArray(player.spells)) player.spells = [];
  if (!player.spellLevels) player.spellLevels = {};

  const pool = SPELLS.filter((spell) => !spell.debug && !spell.specialBook);
  const canLearn = (spell) => !player.spells.includes(spell.id)
    || (player.spellLevels[spell.id] || 1) < 6;
  const choose = (candidates) => {
    const raw = Number(randomFn?.());
    const rate = Number.isFinite(raw) ? Math.max(0, Math.min(0.999999999, raw)) : 0;
    return candidates[Math.floor(rate * candidates.length)];
  };
  const entries = [];
  const learnOne = (spell) => {
    if (!spell || !canLearn(spell)) return false;
    if (player.spells.includes(spell.id)) {
      const level = Math.min(6, (player.spellLevels[spell.id] || 1) + 1);
      player.spellLevels[spell.id] = level;
      entries.push({ id: spell.id, name: spell.name, level, leveledUp: true });
    } else {
      player.spells.push(spell.id);
      player.spellLevels[spell.id] = 1;
      entries.push({ id: spell.id, name: spell.name, level: 1, leveledUp: false });
    }
    return true;
  };

  if (cursed) {
    const target = choose(pool.filter(canLearn)) || null;
    for (let i = 0; i < 4 && target; i += 1) {
      if (!learnOne(target)) break;
    }
    return { requested: 4, count: entries.length, entries, target, blessed, cursed };
  }

  const requested = blessed ? 8 : 4;
  let remaining = [...pool];
  for (let i = 0; i < requested; i += 1) {
    const candidates = remaining.filter(canLearn);
    const target = choose(candidates);
    if (!target) break;
    remaining = remaining.filter((spell) => spell.id !== target.id);
    learnOne(target);
  }
  return { requested, count: entries.length, entries, target: null, blessed, cursed };
}

export function burnInventorySpellbooks(p, ml, dg = null) {
  const burned = p.inventory.filter(i => i.type === "spellbook" && !isItemProtected(i) && Math.random() < 0.5);
  for (const b of burned) {
    if (revealHitokuibakoOnItemChange(dg, b, p, ml)) continue;
    p.inventory = p.inventory.filter(i => i !== b);
    ml.push(`所持していた「${b.name}」が燃えてなくなった！`);
  }
}

/** 防具の耐火（個別耐火・万能耐性）— 所持品破損防止用 */
export function hasFireResist(p) {
  return hasAbility(p?.armor, "fire_resist") || hasAbility(p?.armor, "all_resist")
    || (p?.curryFireResTurns || 0) > 0 || (p?.iceCreamFireResTurns || 0) > 0;
}

/** 防具の雷耐性（万能耐性も対象）— 所持品破損防止用 */
export function hasLightningResist(p) {
  return hasAbility(p?.armor, "lightning_resist") || hasAbility(p?.armor, "all_resist");
}

/** 防具の耐水（水鉄砲・ずぶ濡れ・所持品の水被害） */
export function hasWaterProof(p) {
  return hasAbility(p?.armor, "water_proof") || (p?.mayonnaiseWaterProofTurns || 0) > 0;
}

export function playerMagicReflectChance(p) {
  if ((p?.magicReflectTurns || 0) > 0) return 1;
  return Math.min(1, (hasAbility(p?.armor, "wand_reflect") ? 0.5 : 0) + (hasAbility(p?.armor, "divine_shield") ? 0.5 : 0));
}

export function hasPlayerMagicReflect(p, random = Math.random) {
  const chance = playerMagicReflectChance(p);
  return chance >= 1 || (chance > 0 && random() < chance);
}

export function playerMagicReflectLabel(p) {
  if ((p?.magicReflectTurns || 0) > 0) return "魔法反射状態";
  return hasAbility(p?.armor, "divine_shield") ? "神盾の鎧" : "反射の鎧";
}

/** 食料サイズ1段階縮小（水鉄砲など）。最小サイズなら false */
export function shrinkFoodOneStep(item, ml = null, nameFn = null) {
  if (!item || item.type !== "food") return false;
  const szLevels = item.cooked
    ? [
        { l: "一口", v: 10 },
        { l: "小盛り", v: 20 },
        { l: "普通の", v: 35 },
        { l: "大盛り", v: 55 },
        { l: "特盛り", v: 80 },
        { l: "爆盛り", v: 120 },
      ]
    : [
        { l: "極小の", v: 10 },
        { l: "小さい", v: 20 },
        { l: "普通の", v: 35 },
        { l: "大きい", v: 55 },
        { l: "特大", v: 80 },
        { l: "超特大", v: 120 },
      ];
  const _hasSzLabel = item.sizeLabel !== undefined;
  for (let si = szLevels.length - 1; si >= 1; si--) {
    const curL = szLevels[si].l;
    const matches = _hasSzLabel ? item.sizeLabel === curL : item.name.includes(curL);
    if (!matches) continue;
    const oldName = item.name;
    const cur = szLevels[si];
    const prev = szLevels[si - 1];
    if (_hasSzLabel && item._foodBase && item._foodEfLabel) {
      const efStart = item.name.indexOf(item._foodEfLabel);
      const cookPfx = efStart > 0 ? item.name.slice(0, efStart) : "";
      item.name = cookPfx + item._foodEfLabel + (prev.l === "普通の" ? "" : prev.l) + item._foodBase;
    } else {
      item.name = item.name.replace(cur.l, prev.l === "普通の" ? "" : prev.l);
    }
    item.sizeLabel = prev.l;
    const _sizeRatio = prev.v / cur.v;
    item.value = Math.max(1, Math.round(item.value * _sizeRatio));
    if (Number.isFinite(item._foodOriginalValue)) {
      item._foodOriginalValue = Math.max(1, Math.round(item._foodOriginalValue * _sizeRatio));
    }
    if (ml) {
      const _dn = resolveItemName({ ...item, name: oldName }, nameFn);
      ml.push(`水を浴びて${_dn}が小さくなった！→${item.name}`);
    }
    return true;
  }
  /* ラベル無しの旧形式：最小サイズ扱い */
  if (ml) ml.push(`${resolveItemName(item, nameFn)}はこれ以上小さくならない。`);
  return false;
}

/** 巻物・魔法書を白紙化（既に白紙なら false） */
export function blankScrollOrSpellbook(item, ml = null, nameFn = null) {
  if (!item) return false;
  if (item.type === "scroll" && item.effect !== "blank") {
    const _dn = resolveItemName(item, nameFn);
    item.name = "白紙の巻物";
    item.effect = "blank";
    item.desc = "何も書かれていない。魔法の筆で書き込める。\n呪い：効果なし。";
    if (ml) ml.push(`水を浴びて巻物「${_dn}」の文字が消えた！`);
    return true;
  }
  if (item.type === "spellbook" && item.spell) {
    const _dn = resolveItemName(item, nameFn);
    item.name = "白紙の魔法書";
    item.spell = null;
    item.desc = "魔法が消えてしまった。魔法の筆(5回分)で好きな魔法書に変えられる。\n呪い：効果なし。";
    if (ml) ml.push(`水を浴びて魔法書「${_dn}」の文字が消えた！`);
    return true;
  }
  return false;
}

/* 道具を消費しない水濡れ効果。床と所持品の両方で使う。 */
/** 水鉄砲でこのアイテムが実際に変化するか（変化しない場合はひとくいばこも出現しない）。 */
export function wouldWaterGunChangeItem(item) {
  if (!item) return false;
  if (item.type === "food" && (item.yabai || item.iceCream)) return !isItemProtected(item);
  if (item.type === "charged_fuzzball") return true;
  if (item.bombArrow || item.specialProjectile === "crawling_bomb") return true;
  const clone = { ...item };
  return !!applyWaterGunToItem(clone, null, null);
}

export function applyWaterGunToItem(item, ml, nameFn = null) {
  if (item.type === "food") return shrinkFoodOneStep(item, ml, nameFn);
  if (item.type === "pen" && (item.charges ?? 0) > 0) {
    const name = resolveItemName(item, nameFn);
    item.charges = Math.max(0, item.charges - 1);
    ml?.push(`水を浴びて${name}のインクが1減った！(残${item.charges}回)`);
    return true;
  }
  if (item.type === "pot" && item.potEffect === "gunpowder") {
    const contents = item.contents || [];
    const preservationPot = POTS.find(template => template.potEffect === "none");
    Object.assign(item, {
      name: preservationPot.name,
      potEffect: preservationPot.potEffect,
      capacity: Math.max(item.capacity ?? 0, contents.length),
      desc: preservationPot.desc,
      tile: preservationPot.tile,
      sellPrice: preservationPot.sellPrice,
      contents,
    });
    ml?.push("水を浴びて火薬壺が保存の壺に変化した！中身は保たれている。");
    return true;
  }
  return blankScrollOrSpellbook(item, ml, nameFn);
}

/**
 * 水鉄砲など：所持品に水の影響（炎・雷と同様にランダム1点）。
 * 巻物/魔法書→白紙、食料→サイズ-1（ヤバイは消滅）、ペン→インク-1、帯電毛玉→消滅。耐水で無効。
 * @returns {boolean} 何か影響が出たか
 */
export function applyWaterGunToInventory(p, ml, nameFn = null, dg = null) {
  if (!p?.inventory?.length) return false;
  if (hasWaterProof(p)) {
    if (ml) ml.push("防具が水を弾いた！所持品は無事だ。(耐水)");
    return false;
  }
  const idx = Math.floor(Math.random() * p.inventory.length);
  const victim = p.inventory[idx];
  const _dn = resolveItemName(victim, nameFn);
  if (isItemProtected(victim)) {
    if (ml) ml.push(`水を浴びたが「${_dn}」は加護の力で守られた！`);
    return false;
  }
  /* 水で変化・消滅する品がひとくいばこなら出現する。変化しない品は化けたまま。 */
  const _wouldChange = !!(
    (victim.type === "food" && victim.yabai)
    || (victim.type === "food" && victim.iceCream)
    || victim.type === "charged_fuzzball"
    || (victim.type === "arrow" && (victim.bombArrow || victim.specialProjectile === "crawling_bomb"))
    || (victim.type === "food" && shrinkFoodOneStep({ ...victim }, null))
    || (victim.type === "pen" && (victim.charges ?? 0) > 0)
    || (victim.type === "pot" && victim.potEffect === "gunpowder")
    || blankScrollOrSpellbook({ ...victim }, null)
  );
  if (_wouldChange && revealHitokuibakoOnItemChange(dg, victim, p, ml, { nameFn })) return true;
  if (crumbleYabaiFood(victim, "水", ml, nameFn)) {
    p.inventory = p.inventory.filter(it => it !== victim);
    return true;
  }
  if (victim.type === "food" && victim.iceCream) {
    p.inventory = p.inventory.filter((it) => it !== victim);
    if (ml) ml.push(`水を浴びて${_dn}が溶けて消滅した！`);
    return true;
  }
  if (victim.type === "charged_fuzzball") {
    p.inventory = p.inventory.filter((it) => it !== victim);
    if (ml) ml.push(`水を浴びて${_dn}が消滅した！`);
    return true;
  }
  if (victim.type === "arrow" && (victim.bombArrow || victim.specialProjectile === "crawling_bomb")) {
    const n = victim.count ?? 1;
    if (n <= 1) {
      unequipPlayerItem(p, victim);
      p.inventory = p.inventory.filter((it) => it !== victim);
      if (ml) ml.push(`水を浴びて${_dn}が1つ消えた！`);
    } else {
      victim.count = n - 1;
      if (ml) ml.push(`水を浴びて${_dn}が1つ消えた！(残${victim.count})`);
    }
    return true;
  }
  const waterMessages = [];
  if (applyWaterGunToItem(victim, waterMessages, nameFn)) {
    ml?.push(...waterMessages);
    return true;
  }
  ml?.push(`水を浴びて「${_dn}」は無事だった。`);
  return false;
}

/** 油まみれ状態（ターン残り or 油タイル上） */
export function isOily(dg, char) {
  if (!char) return false;
  return (char.oilyTurns || 0) > 0 || dg.oilyTiles?.some(t => t.x === char.x && t.y === char.y);
}
export function oilyDamageMult(dg, char) {
  return isOily(dg, char) ? 2 : 1;
}
export function oilyDamageLabel(dg, char) {
  return oilyDamageMult(dg, char) > 1 ? "(油まみれ×2)" : "";
}

/** 防具の耐氷（万能耐性も対象）— 移動封じ・鈍足防止用 */
export function hasIceResist(p) {
  return hasAbility(p?.armor, "ice_resist") || hasAbility(p?.armor, "all_resist");
}

/** 炎によるアイテム損傷を防ぐ確率（単体50%、万能耐性併用100%） */
export function playerFireItemProtectionChance(p) {
  const indiv = hasAbility(p?.armor, "fire_resist")
    || (p?.rings || []).some(r => r.effect === "fire_resist")
    || (p?.iceCreamFireResTurns || 0) > 0;
  const all = hasAbility(p?.armor, "all_resist");
  return Math.min(1, (indiv ? 0.5 : 0) + (all ? 0.5 : 0));
}

/** 雷によるアイテム損傷を防ぐ確率（単体50%、万能耐性併用100%） */
export function playerLightningItemProtectionChance(p) {
  const indiv = hasAbility(p?.armor, "lightning_resist");
  const all = hasAbility(p?.armor, "all_resist");
  return Math.min(1, (indiv ? 0.5 : 0) + (all ? 0.5 : 0));
}

/** 氷による移動封じ・鈍足・凍結を防ぐ確率（単体50%、万能耐性併用100%） */
export function playerIceStatusProtectionChance(p) {
  const indiv = hasAbility(p?.armor, "ice_resist");
  const all = hasAbility(p?.armor, "all_resist");
  return Math.min(1, (indiv ? 0.5 : 0) + (all ? 0.5 : 0));
}

export function rollIceStatusProtection(p, random = Math.random) {
  const chance = playerIceStatusProtectionChance(p);
  return chance >= 1 || (chance > 0 && random() < chance);
}

function _elemResistMult(p, individualId, { includeRingFire = false } = {}) {
  const hasIndividual = hasAbility(p?.armor, individualId)
    || (includeRingFire && individualId === "fire_resist" && (p?.rings || []).some(r => r.effect === "fire_resist"));
  const hasAll = hasAbility(p?.armor, "all_resist");
  if (!hasIndividual && !hasAll) return null;
  if (hasIndividual && hasAll) return 0.5;
  return 2 / 3;
}

function _elemResistLabel(baseName, p, individualId, { includeRingFire = false } = {}) {
  const hasIndividual = hasAbility(p?.armor, individualId)
    || (includeRingFire && individualId === "fire_resist" && (p?.rings || []).some(r => r.effect === "fire_resist"));
  const hasAll = hasAbility(p?.armor, "all_resist");
  if (!hasIndividual && !hasAll) return "";
  if (hasIndividual && hasAll) return `（${baseName}半減）`;
  return `（${baseName}）`;
}

/** 炎ダメージ軽減：個別 or 万能のみ→2/3、個別+万能→半減 */
function _applySoakedFireReduction(dmg, p) {
  if ((p?.soakedTurns || 0) <= 0) return dmg;
  return Math.max(1, Math.floor(dmg * 0.5));
}

function _soakedFireLabel(p) {
  return (p?.soakedTurns || 0) > 0 ? "(ずぶ濡れ半減)" : "";
}

function _applySoakedLightningBoost(dmg, p) {
  if ((p?.soakedTurns || 0) <= 0) return dmg;
  return Math.max(1, Math.floor(dmg * 2));
}

function _soakedLightningLabel(p) {
  return (p?.soakedTurns || 0) > 0 ? "(ずぶ濡れ×2)" : "";
}

export function reduceFireDamage(dmg, p, opts = {}) {
  const mult = _elemResistMult(p, "fire_resist", opts);
  let d = mult == null ? dmg : Math.max(1, Math.floor(dmg * mult));
  if ((p?.curryFireResTurns || 0) > 0 || (p?.iceCreamFireResTurns || 0) > 0) {
    d = Math.max(1, Math.floor(d * 0.5));
  }
  return _applySoakedFireReduction(d, p);
}
export function fireResistDamageLabel(p, opts = {}) {
  const base = _elemResistLabel("耐火", p, "fire_resist", opts);
  const temporary = (p?.curryFireResTurns || 0) > 0 || (p?.iceCreamFireResTurns || 0) > 0;
  return `${base}${temporary ? "（炎半減）" : ""}${_soakedFireLabel(p)}`;
}

function _applySoakedIceBoost(dmg, p) {
  if ((p?.soakedTurns || 0) <= 0) return dmg;
  return Math.max(1, Math.floor(dmg * 2));
}
function _soakedIceLabel(p) {
  return (p?.soakedTurns || 0) > 0 ? "(ずぶ濡れ×2)" : "";
}

export function reduceIceDamage(dmg, p) {
  const mult = _elemResistMult(p, "ice_resist");
  let d = mult == null ? dmg : Math.max(1, Math.floor(dmg * mult));
  return _applySoakedIceBoost(d, p);
}
export function iceResistDamageLabel(p) {
  return _elemResistLabel("耐氷", p, "ice_resist") + _soakedIceLabel(p);
}

/** 水属性ダメージ軽減：耐水 or 万能耐性のみ→2/3、両方→半減。マヨネーズ耐水状態は追加で半減。 */
export function reduceWaterDamage(dmg, p) {
  const mult = _elemResistMult(p, "water_proof");
  let d = mult == null ? dmg : Math.max(1, Math.floor(dmg * mult));
  if ((p?.mayonnaiseWaterProofTurns || 0) > 0) d = Math.max(1, Math.floor(d * 0.5));
  return d;
}
export function waterResistDamageLabel(p) {
  const base = _elemResistLabel("耐水", p, "water_proof");
  const temporary = (p?.mayonnaiseWaterProofTurns || 0) > 0;
  return `${base}${temporary ? "（マヨネーズ耐水半減）" : ""}`;
}

/** プレイヤーが水タイルまたは泉の上にいるか */
export function isPlayerOnWater(p, dg) {
  if (!p || !dg?.map) return false;
  if (dg.map[p.y]?.[p.x] === T.WATER) return true;
  return !!(dg.springs?.some((s) => s.x === p.x && s.y === p.y));
}

/**
 * 水中で氷属性攻撃を受けたときの凍結。
 * 行動不能＋物理ダメージ2倍。耐氷で無効。
 * @returns {boolean}
 */
export function applyWaterIceFreeze(p, dg, ml, turns = null) {
  if (turns == null) turns = statusTurns("frozen", { kind: "player" });
  if (!isPlayerOnWater(p, dg)) return false;
  if (isStatusImmune(p, ml)) return false;
  if (rollIceStatusProtection(p)) {
    if (ml) ml.push("防具が氷を弾いた！凍結しなかった。(耐氷)");
    return false;
  }
  const _was = p.frozenTurns || 0;
  p.frozenTurns = Math.max(_was, turns);
  if (ml) {
    if (_was <= 0) ml.push(`水の中で凍りついた！${turns}ターン行動不能！物理ダメージ2倍！`);
    else ml.push(`さらに凍りついた！(凍結${p.frozenTurns}ターン)`);
  }
  return true;
}

/** 凍結中の物理ダメージ2倍 */
export function applyFrozenPhysicalMult(dmg, p) {
  if ((p?.frozenTurns || 0) <= 0) return dmg;
  return Math.max(1, Math.floor(dmg * 2));
}
export function frozenPhysicalLabel(p) {
  return (p?.frozenTurns || 0) > 0 ? "(凍結×2)" : "";
}

/**
 * あぶく銭の巻物。
 * 通常: +10000 → 10ターン後 -10000
 * 祝福: +20000 → 10ターン後 -20000
 * 呪い: -20000（0未満にしない）→ 10ターン後 +10000
 * 複数回読むとキューに積む。
 * @returns {number} 即時に変化した金額（増は正・減は負。減が足りない場合は実際の減額）
 */
export function applyBubbleGoldScroll(p, ml, { blessed = false, cursed = false } = {}) {
  if (!p) return 0;
  const amount = blessed ? 20000 : 10000;
  p.bubbleGoldQueue = p.bubbleGoldQueue || [];
  if (cursed && !blessed) {
    const lose = 20000;
    const refund = 10000;
    const lost = Math.min(Math.max(0, p.gold || 0), lose);
    p.gold = Math.max(0, (p.gold || 0) - lost);
    p.bubbleGoldQueue.push({ turns: 10, delta: refund }); // 後で増える
    if (ml) {
      if (lost > 0) ml.push(`${lost}G失った！【呪】`);
      else ml.push("所持金が0のため減らせなかった…【呪】");
    }
    return -lost;
  }
  p.gold = (p.gold || 0) + amount;
  p.bubbleGoldQueue.push({ turns: 10, delta: -amount }); // 後で減る
  const tag = blessed ? "【祝】" : "";
  if (ml) ml.push(`${amount}G手に入れた！${tag}`);
  return amount;
}

/** あぶく銭キューを1ターン進める。delta が負なら減（0未満にしない）、正なら増。 */
export function tickBubbleGold(p, ml) {
  if (!p?.bubbleGoldQueue?.length) return;
  const next = [];
  for (const entry of p.bubbleGoldQueue) {
    entry.turns = (entry.turns || 0) - 1;
    if (entry.turns <= 0) {
      // 後方互換: 旧 save の amount は「後で減らす額」
      const delta = entry.delta != null ? entry.delta : -(entry.amount || 0);
      if (delta < 0) {
        const want = -delta;
        const lost = Math.min(Math.max(0, p.gold || 0), want);
        p.gold = Math.max(0, (p.gold || 0) - lost);
        if (ml) {
          if (lost >= want && want > 0) ml.push(`あぶく銭が消えた…${lost}G失った！`);
          else if (lost > 0) ml.push(`あぶく銭が消えた…${lost}G失った！（手元が足りず${want - lost}G分は帳消し）`);
          else ml.push("あぶく銭が消えた…（手元の金は0のまま）");
        }
      } else if (delta > 0) {
        p.gold = (p.gold || 0) + delta;
        if (ml) ml.push(`あぶく銭が戻ってきた！${delta}G手に入れた！`);
      }
    } else {
      next.push(entry);
    }
  }
  p.bubbleGoldQueue = next;
}

/**
 * 水や泉を凍らせる。泉は中身を出してから氷塊を生成する。
 * newTargets にはこの攻撃で新たに出現し、同じ攻撃の命中対象から外す道具と敵を記録する。
 * @returns {boolean} 凍らせたか
 */
export function freezeWaterTile(dg, x, y, ml = null, nameFn = null, { avoidDirection, player, newTargets, summarize = false } = {}) {
  if (!dg?.map) return false;
  const _isWater = dg.map[y]?.[x] === T.WATER;
  const _spring = dg.springs?.find((spring) => spring.x === x && spring.y === y) || null;
  if (!_isWater && !_spring) return false;
  if (_isWater) dg.map[y][x] = T.FLOOR;
  const freezeMessages = summarize ? null : ml;
  freezeMessages?.push(_spring ? "氷が泉を凍らせて干上がらせた！" : "氷が水を凍らせた！");
  if (dg.waterItems) {
    const _frozen = dg.waterItems.filter((wi) => wi.x === x && wi.y === y);
    dg.waterItems = dg.waterItems.filter((wi) => !(wi.x === x && wi.y === y));
    for (const wi of _frozen) {
      wi.item.x = x;
      wi.item.y = y;
      if (!dg.items) dg.items = [];
      markItemIdentifiedForDungeon(wi.item, dg);
      dg.items.push(wi.item);
      freezeMessages?.push(`凍った水から${resolveItemName(wi.item, nameFn)}が現れた！`);
    }
  }
  if (_spring) {
    dg.items ||= [];
    _drySpring(_spring, dg, ml ?? [], player, { frozen: true, releasedTargets: newTargets });
  }
  const _iceCount = _spring ? rng(5, 8) : (Math.random() < 0.08 ? rng(1, 2) : 0);
  if (_iceCount > 0) {
    dg.items ||= [];
    const _dropCells = [[x, y], ...DRO.filter(([dx, dy]) => dx !== 0 || dy !== 0).map(([dx, dy]) => [x + dx, y + dy])];
    const _dropCell = _dropCells.find(([ix, iy]) =>
      ix >= 0 && ix < MW && iy >= 0 && iy < MH && iy < dg.map.length && ix < (dg.map[iy]?.length || 0) &&
      ((ix === x && iy === y) || !(avoidDirection && (ix - x) * avoidDirection.dy === (iy - y) * avoidDirection.dx)) &&
      dg.map[iy]?.[ix] !== T.WALL && dg.map[iy]?.[ix] !== T.BWALL &&
      dg.map[iy]?.[ix] !== T.WATER && dg.map[iy]?.[ix] !== T.SD && dg.map[iy]?.[ix] !== T.SU &&
      !dg.items.some((item) => item.x === ix && item.y === iy) &&
      !dg.traps?.some((trap) => trap.x === ix && trap.y === iy) &&
      !dg.springs?.some((spring) => spring.x === ix && spring.y === iy) &&
      !dg.bigboxes?.some((box) => box.x === ix && box.y === iy) &&
      !dg.gachaMachines?.some((machine) => machine.x === ix && machine.y === iy) &&
      !dg.altars?.some((altar) => altar.x === ix && altar.y === iy) &&
      !dg.dimensionalVaults?.some((vault) => vault.x === ix && vault.y === iy) &&
      !dg.pentacles?.some((pentacle) => pentacle.x === ix && pentacle.y === iy)
    );
    if (_dropCell) {
      const _iceChunk = makeIceChunk(_iceCount);
      _iceChunk.x = _dropCell[0];
      _iceChunk.y = _dropCell[1];
      maybeDisguiseGeneratedItem(_iceChunk, dg, player);
      markItemIdentifiedForDungeon(_iceChunk, dg);
      dg.items.push(_iceChunk);
      newTargets?.add(_iceChunk);
      freezeMessages?.push(`${_spring ? "凍った泉" : "凍った水"}から氷塊が${_iceCount}個現れた！`);
    }
  }
  return true;
}

export function reduceLightningDamage(dmg, p) {
  const mult = _elemResistMult(p, "lightning_resist");
  let d = mult == null ? dmg : Math.max(1, Math.floor(dmg * mult));
  return _applySoakedLightningBoost(d, p);
}
export function lightningResistDamageLabel(p) {
  return _elemResistLabel("雷耐性", p, "lightning_resist") + _soakedLightningLabel(p);
}

/* 雷・炎ダメージを受けたとき所持品1つにランダムで影響を与える */
export function applyLightningToInventory(p, dg, ml, luFn, nameFn = null, isFireContext = false, context = {}) {
  if (p.inventory.length === 0) return;
  const protChance = isFireContext ? playerFireItemProtectionChance(p) : playerLightningItemProtectionChance(p);
  if (protChance >= 1 || (protChance > 0 && Math.random() < protChance)) {
    if (context.protectedMessage) ml?.push(context.protectedMessage);
    return;
  }
  const dn = (it) => resolveItemName(it, nameFn);
  const _iceChunkStacks = isFireContext ? p.inventory.filter((item) => item.iceChunk && !isItemProtected(item) && (Number(item.count) || 0) > 0) : [];
  const victim = _iceChunkStacks.length > 0
    ? _iceChunkStacks[Math.floor(Math.random() * _iceChunkStacks.length)]
    : p.inventory[Math.floor(Math.random() * p.inventory.length)];
  if (isItemProtected(victim)) {
    ml.push(isFireContext
      ? `所持していた「${dn(victim)}」は加護の力で炎から守られた！`
      : `所持していた「${dn(victim)}」は加護の力で雷から守られた！`);
    return;
  }
  /* 炎・雷で変化・破壊される品がひとくいばこなら、変化の代わりに出現する。
     雷で無事な品（巻物・食料・武器など）は化けたまま残る。 */
  const _wouldChange = isFireContext
    ? !!(victim.iceChunk || ["pot", "potion", "bottle", "scroll", "spellbook", "charged_fuzzball", "food"].includes(victim.type))
    : victim.type === "pot" || victim.type === "potion";
  if (_wouldChange && revealHitokuibakoOnItemChange(dg, victim, p, ml, { nameFn })) return;
  const idx = p.inventory.indexOf(victim);
  const removeVictim = () => { p.inventory = p.inventory.filter((_, i) => i !== idx); };
  if (isFireContext && victim.iceChunk) {
    const _count = Math.max(1, Number(victim.count) || 1);
    const _melted = rng(1, Math.min(3, _count));
    victim.count = _count - _melted;
    if (victim.count <= 0) {
      removeVictim();
      if (p.arrow === victim) p.arrow = null;
      ml.push(`所持していた「${dn(victim)}」が炎で溶けてなくなった！(${_melted}個)`);
    } else {
      ml.push(`所持していた「${dn(victim)}」が炎で溶けた！(${_melted}個消失・残り${victim.count}個)`);
    }
    return;
  }
  if (victim.type === "pot") {
    removeVictim();
    ml.push(isFireContext ? `所持していた「${dn(victim)}」が熱で割れた！` : `所持していた「${dn(victim)}」が雷で割れた！`);
    scatterPotContents(victim, dg, p.x, p.y, p, ml, luFn, nameFn, context);
  } else if (victim.type === "potion" || (isFireContext && victim.type === "bottle")) {
    removeVictim();
    if (isFireContext && victim.type === "potion") {
      ml.push(`所持していた「${dn(victim)}」が炎で割れた！`);
      splashPotion(dg, p.x, p.y, victim.effect, victim.value || 0, p, ml, luFn,
        !!victim.blessed, !!victim.cursed, nameFn, context.killerMon || null);
    } else {
      ml.push(`所持していた「${dn(victim)}」が割れてなくなった！`);
    }
  } else if (isFireContext && (victim.type === "scroll" || victim.type === "spellbook")) {
    removeVictim();
    ml.push(`所持していた「${dn(victim)}」が燃えてなくなった！`);
  } else if (isFireContext && victim.type === "charged_fuzzball") {
    removeVictim();
    ml.push(`所持していた「${dn(victim)}」が炎で消滅した！`);
  } else if (isFireContext && victim.type === "food") {
    if (crumbleYabaiFood(victim, "炎", ml, nameFn)) {
      removeVictim();
    } else if (victim.iceCream) {
      removeVictim();
      ml.push(`所持していた「${dn(victim)}」が炎で溶けて消滅した！`);
    } else if (victim.rotten) {
      const oldName = dn(victim);
      burnFoodItem(victim, []);
      ml.push(`所持していた「${oldName}」を焼いて腐敗を取り除いた！`);
    } else if (!victim.cooked) {
      const oldName = dn(victim);
      victim.value *= 2;
      cookFoodMeta(victim);
      if (!victim.name.startsWith("焼いた")) victim.name = "焼いた" + victim.name;
      ml.push(`所持していた「${oldName}」が焼けて${victim.name}になった！`);
    } else if (!burnFoodItem(victim, ml)) {
      ml.push(`所持していた「${dn(victim)}」は炎に当たったが無事だった。`);
    }
  } else {
    ml.push(isFireContext ? `所持していた「${dn(victim)}」は炎に当たったが無事だった。` : `所持していた「${dn(victim)}」に雷が走ったが無事だった。`);
  }
}
/** 道具寄せの床配置。移動先を確保するまで元の個体・座標・中身を維持する。 */
export function gatherFloorItems(dungeon, player, items, messages, { scatter = false, nameFn = null } = {}) {
  let gathered = 0, scattered = 0, remaining = 0;
  const freeAt = (x, y, options = {}) =>
    !isFloorOccupancyBlocked(dungeon, x, y, { p: player, ...options }) &&
    !dungeon.dimensionalVaults?.some(vault => vault.x === x && vault.y === y);
  for (const item of items) {
    if (item.shopPrice || item.type === "goal" || !dungeon.items.includes(item)) continue;
    let spot = scatter ? null : DRO.map(([dx, dy]) => ({ x: player.x + dx, y: player.y + dy }))
      .find(({ x, y }) => freeAt(x, y, { ignore: item, allowPlayer: true }));
    const nearby = !!spot;
    if (!spot) {
      const free = [];
      for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
        if (freeAt(x, y)) free.push({ x, y });
      }
      if (free.length) spot = pick(free);
    }
    if (!spot) {
      remaining++;
      messages.push(`${resolveItemName(item, nameFn)}はフロアに空きがなく、元の場所に残った。`);
      continue;
    }
    // 安全な空き床への転送なので、落下による破壊・設備への投入は発生させない。
    item.x = spot.x;
    item.y = spot.y;
    uncoverWallEmbeddedItem(item, dungeon, player);
    markItemIdentifiedForDungeon(item, dungeon);
    if (item.itemMimicId) ensureItemMimicFloorItems(dungeon);
    if (nearby) gathered++;
    else {
      scattered++;
      if (!scatter) messages.push(`${resolveItemName(item, nameFn)}は周囲に置けず、フロアの空きマスへ飛んだ！`);
    }
  }
  return { gathered, scattered, remaining };
}

export function applySpellEffect(eff, kind, target, dx, dy, dg, p, ml, luFn, lv = 1, castMpCost = null) {
  if (kind === "monster") {
    installMonsterHpHook(target);
    wakeIfDormant(target, ml);
    if (monEffectiveMagicImmune(target)) { ml.push(`魔法は${target.name}に効かない！`); return; }
    if (consumeBarrier(target, ml)) return;
  }
  const _beforeMonsterHp = kind === "monster" ? target?.hp : null;
  const _lvF = getSpellPowerMultiplier(lv);
  const _enemyMagicDamage = (amount, victim = target) => multiplyMagicDamage(amount, p?.weapon, victim, dg);
  const _targetMagicDamage = (amount, victim = target) => multiplyCursedMagicDamage(amount, victim, dg);
  switch (eff) {
    case "power_magic": {
      if (kind === "self") {
        const _turns = getSpellBuffDuration(50, lv);
        const _bonus = 10;
        if ((p.magicPowerAtkBonus || 0) <= 0) {
          p.atk += _bonus;
          p.magicPowerAtkBonus = _bonus;
        }
        p.magicPowerAtkTurns = (p.magicPowerAtkTurns || 0) + _turns;
        ml.push(`剛力の魔法で攻撃力が${_bonus}上がった！(${_turns}ターン)`);
      }
      break;
    }
    case "guard_magic": {
      if (kind === "self") {
        const _turns = getSpellBuffDuration(50, lv);
        const _bonus = 10;
        if ((p.magicGuardDefBonus || 0) <= 0) {
          p.def += _bonus;
          p.magicGuardDefBonus = _bonus;
        }
        p.magicGuardDefTurns = (p.magicGuardDefTurns || 0) + _turns;
        ml.push(`守護の魔法で防御力が${_bonus}上がった！(${_turns}ターン)`);
      }
      break;
    }
    case "reflect_magic": {
      if (kind === "self") {
        const _turns = getSpellBuffDuration(50, lv);
        p.magicReflectTurns = (p.magicReflectTurns || 0) + _turns;
        ml.push(`反射の魔法で魔法反射状態になった！(${_turns}ターン)`);
      }
      break;
    }
    case "self_destruct_magic": {
      if (kind === "self") {
        const _radius = lv >= 5 ? 3 : lv >= 3 ? 2 : 1;
        ml.push(`自爆の魔法！中心から${_radius}マスを爆発に巻き込む！`);
        doExplosion(p.x, p.y, dg, p, ml, null, "自爆の魔法", null, luFn, false, false, false, false, {
          radius: _radius,
          playerHpOne: true,
          instantMonsterKill: true,
        });
      }
      break;
    }
    case "clone_magic": {
      if (kind === "self") {
        const _turns = getSpellBuffDuration(30, lv);
        const _existing = dg.monsters?.find((m) => m.isPlayerClone && m.hp > 0);
        if (_existing) {
          _existing.cloneTurns = (_existing.cloneTurns || 0) + _turns;
          ml.push(`分身の持続時間が延長された！(残り${_existing.cloneTurns}ターン)`);
          break;
        }
        const _spawnCandidates = (DRO || []).slice(1, 9).map(([ox, oy]) => ({ x: p.x + ox, y: p.y + oy }))
          .filter(({ x, y }) =>
            dg.map[y]?.[x] === T.FLOOR &&
            !(x === p.x && y === p.y) &&
            !dg.monsters?.some((m) => monsterOccupiesCell(m, x, y)) &&
            !dg.items?.some((it) => !it.wallEmbedded && it.x === x && it.y === y) &&
            !dg.traps?.some((trap) => trap.x === x && trap.y === y) &&
            !dg.springs?.some((spring) => spring.x === x && spring.y === y) &&
            !dg.bigboxes?.some((box) => box.x === x && box.y === y) &&
            !dg.pentacles?.some((pc) => pc.x === x && pc.y === y) &&
            !dg.statues?.some((statue) => statue.x === x && statue.y === y)
          );
        if (_spawnCandidates.length === 0) {
          const _refund = castMpCost == null
            ? Math.max(1, Math.round(12 * (1 - (Math.max(1, lv) - 1) * 0.15)))
            : Math.max(0, Number(castMpCost) || 0);
          p.mp = (p.mp || 0) + _refund;
          ml.push("分身を出す場所がない！MPは消費しない。");
          break;
        }
        const _spot = _spawnCandidates[0];
        dg.monsters.push(makePlayerClone(p, _spot.x, _spot.y, _turns));
        ml.push(`分身が現れた！(${_turns}ターン)`);
      }
      break;
    }
    case "haste_magic": {
      if (kind === "self") raisePlayerSpeedOneStage(p, ml);
      break;
    }
    case "trap_detect_magic": {
      if (kind === "self") {
        const _newTraps = revealAllFloorTraps(dg);
        ml.push(_newTraps > 0
          ? `罠探知の魔法で罠が${_newTraps}個見えた！`
          : "罠探知の魔法を唱えたが、未発見の罠はない。");
      }
      break;
    }
    case "purify_magic": {
      if (kind === "self") {
        const _hadDopingAftereffect = (p.dopingAftereffectTurns || 0) > 0;
        if (_hadDopingAftereffect) {
          p.dopingAftereffectTurns = 0;
          if ((p.dopingTurns || 0) <= 0) p.dopingAftereffectPending = false;
        }
        const _wasStatus = clearStatusEffectsOnHpZero(p);
        ml.push(_wasStatus || _hadDopingAftereffect
          ? "浄化の魔法で状態異常とドーピングの副作用が消えた！"
          : "浄化の魔法を唱えたが、解除する状態異常はない。");
      }
      break;
    }
    case "map_magic": {
      if (kind === "self") {
        if (!dg.explored) dg.explored = [];
        for (let _y = 0; _y < MH; _y++) {
          if (!dg.explored[_y]) dg.explored[_y] = Array(MW).fill(false);
          for (let _x = 0; _x < MW; _x++) dg.explored[_y][_x] = true;
        }
        ml.push("地図の魔法でフロア全体の地図が明らかになった！");
      }
      break;
    }
    case "clairvoyance_magic": {
      if (kind === "self") {
        dg.monsterSenseActive = true;
        ml.push("透視の魔法でフロアの敵の位置が見えるようになった！");
      }
      break;
    }
    case "regen_magic": {
      if (kind === "self") {
        const _turns = getSpellBuffDuration(30, lv);
        if ((p.magicRegenBonus || 0) <= 0) p.magicRegenBonus = 3;
        p.magicRegenTurns = (p.magicRegenTurns || 0) + _turns;
        ml.push(`再生の魔法で自然回復量が3上がった！(${_turns}ターン)`);
      }
      break;
    }
    case "time_stop_magic": {
      if (kind === "self") {
        const _turns = Math.max(1, Math.floor(Number(lv) || 1)) + 1;
        dg.timeStopTurns = (dg.timeStopTurns || 0) + _turns;
        dg._timeStopJustStarted = true;
        ml.push(`時間停止の魔法で世界が止まった！(${dg.timeStopTurns}ターン)`);
      }
      break;
    }
    case "earthquake_magic": {
      if (kind === "self") {
        ensureItemMimicFloorItems(dg);
        const _targets = (dg.monsters || []).filter((_monster) => _monster.hp > 0 && !_monster.isPlayerClone);
        if (_targets.length === 0) {
          ml.push("地震の魔法が大地を揺らしたが、敵はいない。");
          break;
        }
        for (const _monster of _targets) {
          if (monEffectiveFloat(_monster) && !_monster.sealed && !hasGravityPentacle(dg, _monster.x, _monster.y)) {
            ml.push(`${_monster.name}は浮遊していて地震が効かなかった！`);
            continue;
          }
          revealDisguisedItemMimic(dg, _monster, ml);
          if (monEffectiveMagicImmune(_monster)) {
            ml.push(`魔法は${_monster.name}に効かない！`);
            continue;
          }
          installMonsterHpHook(_monster);
          wakeIfDormant(_monster, ml);
          markShopkeeperHostileToPlayer(_monster, dg, p, ml);
          const _baseDamage = Math.round(rng(15, 25) * _lvF);
          if (monReflectsMagic(_monster)) {
            if (consumeBarrier(p, ml)) continue;
            const _reflectedDamage = multiplyCursedMagicDamage(_baseDamage, p, dg);
            p.deathCause = `${_monster.name}に地震の魔法を反射されて`;
            p.hp -= _reflectedDamage;
            ml.push(`${_monster.name}が地震の魔法を反射した！${_reflectedDamage}ダメージ！`);
            interruptPlayerSleep(p, ml);
            resolveParalysisHit(p, ml);
            continue;
          }
          if (consumeBarrier(_monster, ml)) continue;
          const _damage = _enemyMagicDamage(_baseDamage, _monster);
          _monster.hp -= _damage;
          ml.push(`地震の魔法が${_monster.name}に命中！${_damage}ダメージ！`);
          resolveParalysisHit(_monster, ml);
          if (_monster.hp <= 0) killMonster(_monster, dg, p, ml, luFn);
        }
      }
      break;
    }
    case "item_gather_magic": {
      if (kind === "self") {
        const _gatherItems = (dg.items || []).filter((_item) => !_item.shopPrice && _item.type !== "sign" && _item.type !== "goal");
        if (_gatherItems.length === 0) {
          ml.push("道具寄せの魔法を唱えたが、引き寄せるアイテムがない。");
          break;
        }
        const result = gatherFloorItems(dg, p, _gatherItems, ml);
        if (result.gathered > 0) ml.push(`${result.gathered}個のアイテムを引き寄せた！`);
      }
      break;
    }
    case "fire_bolt": {
      if (isFireExplosionNullified(dg, p)) { announceFireExplosionNullified(dg, p, ml, "炎の魔法"); break; }
      const _fbOilyMult = kind === "monster" && ((target.oilyTurns || 0) > 0 || dg.oilyTiles?.some(t => t.x === target.x && t.y === target.y)) ? 2 : 1;
      const dmg = Math.round(rng(20, 30) * _lvF) * _fbOilyMult;
      if (kind === "monster") {
        /* 火ダルマは炎の魔法で回復（封印中は特性無効） */
          if (monHasFlameMantle(target)) {
          const _fheal = Math.min(_targetMagicDamage(dmg), target.maxHp - target.hp);
          if (_fheal > 0) { target.hp += _fheal; ml.push(`炎の魔法が${target.name}に当たった！炎を吸収して回復した！(+${_fheal}HP)`); }
          else ml.push(`炎の魔法が${target.name}に当たった！しかし炎を吸収した！`);
          break;
        }
        const _fbWeakMult = monHasElementWeakness(target, "fire") ? 2 : 1;
        const _fbDmg = scaleMonFireDmg(target, _enemyMagicDamage(dmg * _fbWeakMult));
        target.hp -= _fbDmg;
        resolveParalysisHit(target, ml);
        ml.push(`炎の魔法が${target.name}に命中！${_fbDmg}ダメージ！${_fbWeakMult > 1 ? "炎弱点特効！" : ""}${_fbOilyMult > 1 ? "(油まみれ×2)" : ""}${monFireDmgLabel(target)}`);
        if (target.hp <= 0) killMonster(target, dg, p, ml, luFn);
      }
      if (kind === "item" && target.type === "pot" && target.potEffect === "gunpowder") {
        if (!revealHitokuibakoOnItemChange(dg, target, p, ml, { x: target.x, y: target.y })) {
          removeFloorItem(dg, target);
          ml.push(`炎の魔法が${target.name}に当たり誘爆した！`);
          doGunpowderExplosion(target.x, target.y, dg, p, ml, luFn, target.name);
        }
      } break;
    }
    case "ice_bolt": {
      let dmg = Math.round(rng(15, 22) * _lvF);
      const _iceFreeze = statusTurns("immobile", { kind: "monster", target });
      if (kind === "monster") {
        const _iceStatusBlocked = isStatusImmune(target, ml, target.name) || (monsterBodySize(target) > 1 && blockLargeMonsterStatus(target, "immobile", ml));
        if (!_iceStatusBlocked && monsterBodySize(target) > 1) startLargeMonsterStatusCooldown(target, "immobile");
        if (monHasElementWeakness(target, "ice")) dmg = Math.floor(dmg * 2);
        dmg = _enemyMagicDamage(dmg);
        const iceResist = monElementDamageMultiplier(target, "ice");
        dmg = Math.max(1, Math.floor(dmg * iceResist));
        target.hp -= dmg;
        resolveParalysisHit(target, ml);
        if (_iceStatusBlocked) {
          ml.push(`氷の魔法が${target.name}に命中！${dmg}ダメージ！移動封じは効かなかった！${monHasElementWeakness(target, "ice") ? "氷弱点特効！" : ""}${iceResist < 1 ? "氷半減！" : ""}`);
        } else {
          target.immobileTurns = (target.immobileTurns || 0) + _iceFreeze;
          ml.push(`氷の魔法が${target.name}に命中！${dmg}ダメージ！${_iceFreeze}ターン移動封じ！${monHasElementWeakness(target, "ice") ? "氷弱点特効！" : ""}${iceResist < 1 ? "氷半減！" : ""}`);
        }
        if (target.hp <= 0) killMonster(target, dg, p, ml, luFn);
      } break;
    }
    case "lightning_magic": {
      if (hasCursedExplosionPentacle(dg)) { ml.push("呪われた爆発の魔方陣が雷の魔法を打ち消した！"); break; }
      if (kind === "self") {
        /* 視界内の全ての敵に雷ダメージ */
        const _ltTargets = monsterAreaTargets(dg.monsters, (x, y) => dg.visible?.[y]?.[x]);
        if (_ltTargets.length === 0) { ml.push("雷が走るが、視界に敵はいない。"); break; }
        for (const _lm of _ltTargets) {
          if (_lm.hp <= 0) continue;
          if (monEffectiveMagicImmune(_lm)) { ml.push(`魔法は${_lm.name}に効かない！`); continue; }
          installMonsterHpHook(_lm);
          wakeIfDormant(_lm, ml);
          markShopkeeperHostileToPlayer(_lm, dg, p, ml);
          const _baseDamage = Math.round(rng(22, 32) * _lvF);
          if (monReflectsMagic(_lm)) {
            if (consumeBarrier(p, ml)) continue;
            const _reflectedBaseDamage = multiplyCursedMagicDamage(_baseDamage, p, dg);
            const _reflectedDamage = reduceLightningDamage(_reflectedBaseDamage, p);
            p.hp -= _reflectedDamage;
            p.deathCause = `${_lm.name}に雷の魔法を反射されて`;
            ml.push(`${_lm.name}が雷の魔法を反射した！${_reflectedDamage}ダメージ！${lightningResistDamageLabel(p)}`);
            interruptPlayerSleep(p, ml);
            resolveParalysisHit(p, ml);
            pushLightningAnim(p.x, p.y);
            continue;
          }
          if (consumeBarrier(_lm, ml)) continue;
          const _lweak = monHasElementWeakness(_lm, "thunder") ? 2 : 1;
          const _lresist = monElementDamageMultiplier(_lm, "thunder");
          const _ld = Math.max(1, Math.floor(_enemyMagicDamage(Math.round(_baseDamage * _lweak), _lm) * _lresist));
          _lm.hp -= _ld;
          resolveParalysisHit(_lm, ml);
          ml.push(`雷の魔法が${_lm.name}に命中！${_ld}ダメージ！${_lweak > 1 ? "雷弱点！" : ""}${_lresist < 1 ? "雷半減！" : ""}`);
          if (_lm.hp <= 0) killMonster(_lm, dg, p, ml, luFn);
        }
      }
      if (kind === "monster") {
        /* 後方互換（他から直接呼ばれた場合） */
        const resist = monElementDamageMultiplier(target, "thunder");
        const _lweakD = monHasElementWeakness(target, "thunder") ? 2 : 1;
        const dmg = Math.max(1, Math.floor(_enemyMagicDamage(Math.round(rng(22, 32) * _lvF * _lweakD)) * resist));
        target.hp -= dmg;
        resolveParalysisHit(target, ml);
        ml.push(`雷の魔法が${target.name}に命中！${dmg}ダメージ！${_lweakD > 1 ? "雷弱点！" : ""}${resist < 1 ? "雷半減！" : ""}`);
        if (target.hp <= 0) killMonster(target, dg, p, ml, luFn);
      }
      if (kind === "item") {
        if (target.type === "pot" && target.potEffect === "gunpowder") {
          if (!revealHitokuibakoOnItemChange(dg, target, p, ml, { x: target.x, y: target.y })) {
            removeFloorItem(dg, target);
            ml.push(`雷の魔法が${target.name}に当たり誘爆した！`);
            doGunpowderExplosion(target.x, target.y, dg, p, ml, luFn, target.name);
          }
        } else if (target.type === "potion" || target.type === "scroll" || target.type === "spellbook") {
          if (!revealHitokuibakoOnItemChange(dg, target, p, ml, { x: target.x, y: target.y })) {
            removeFloorItem(dg, target); ml.push(`${target.name}は雷の魔法で焼けた！`);
          }
        }
      } break;
    }
    case "sleep_bolt": {
      if (kind === "monster") {
        if (target.type === "shopkeeper") markShopkeeperHostileToPlayer(target, dg, p, ml);
        if (isStatusImmune(target, ml, target.name)) break;
        if (monsterBodySize(target) > 1 && blockLargeMonsterStatus(target, "sleep", ml)) break;
        if (monsterBodySize(target) > 1) startLargeMonsterStatusCooldown(target, "sleep");
        const t = statusTurns("sleep", { kind: "monster", target });
        target.sleepTurns = (target.sleepTurns || 0) + t;
        ml.push(`眠りの魔法が${target.name}に命中！${t}ターン眠りについた！`);
      }
      break;
    }
    case "transform_magic": {
      if (kind === "monster") {
        if (target.type === "shopkeeper") markShopkeeperHostileToPlayer(target, dg, p, ml);
        if (target.isBoss) { ml.push(`${target.name}には変化の魔法が効かなかった！`); break; }
        const _tfPool = resolveRuntimeSpawnPoolFloor(dg, p.depth);
        const nt = pickTransformMonsterDef(p.depth, dg.dungeonType ?? null, target.monLevel || 1, 0, { poolFloor: _tfPool }); const prevName = target.name;
        if (!applyMonsterTransformation(target, nt, dg, p)) {
          ml.push("体を広げる場所がなく、変化できなかった。");
          break;
        }
        ml.push(`${prevName}は${target.name}に変化した！`);
      } break;
    }
    case "teleport_other": {
      if (kind === "monster") {
        if (target.type === "shopkeeper") markShopkeeperHostileToPlayer(target, dg, p, ml);
        if (target.forcedMoveImmune) { ml.push(`${target.name}は強制移動を受けない！`); break; }
        if (hasCursedTeleportPentacle(dg)) { ml.push("呪われたテレポートの魔方陣に阻まれてテレポートできない！"); break; }
        const _tof = [];
        for (let _ty = 0; _ty < MH; _ty++)
          for (let _tx = 0; _tx < MW; _tx++)
            if (dg.map[_ty][_tx] === T.FLOOR && !dg.monsters.some(m => monsterOccupiesCell(m, _tx, _ty)) &&
                canPlaceMonsterBody(dg, target, _tx, _ty, p))
              _tof.push({ x: _tx, y: _ty });
        if (_tof.length === 0) { ml.push("テレポートに失敗した。"); break; }
        const _tod = pick(_tof);
        target.x = _tod.x; target.y = _tod.y;
        ml.push(`テレポートアザーの魔法が${target.name}に命中！どこかへ吹き飛んだ！`);
      } break;
    }
    case "poison_bolt": {
      if (kind === "monster") {
        if (target.type === "shopkeeper") markShopkeeperHostileToPlayer(target, dg, p, ml);
        if (isStatusImmune(target, ml, target.name)) break;
        if (monsterBodySize(target) > 1 && blockLargeMonsterStatus(target, "poison", ml)) break;
        if (monsterBodySize(target) > 1) startLargeMonsterStatusCooldown(target, "poison");
        const _pt = statusTurns("poison", { kind: "monster", target });
        target.poisonedTurns = (target.poisonedTurns || 0) + _pt;
        ml.push(`毒の魔法が${target.name}に命中！毒に侵された！(${_pt}ターン)`);
      } break;
    }
    case "invisible_magic": {
      if (kind === "self") {
        const _invT = 10 + (lv - 1) * 5;
        p.invisibleTurns = (p.invisibleTurns || 0) + _invT;
        ml.push(`体が透明になった！しばらく敵に見えなくなる。(${_invT}ターン)`);
      } break;
    }
    case "wallwalk_magic": {
      if (kind === "self") {
        const _wwT = 10 + (lv - 1) * 5;
        p.wallWalkTurns = (p.wallWalkTurns || 0) + _wwT;
        ml.push(`体が半透明になった！壁を通り抜けられる。(${_wwT}ターン)`);
      } break;
    }
    case "teleport_magic": {
      if (kind === "self") {
        if (hasCursedTeleportPentacle(dg)) { ml.push("呪われたテレポートの魔方陣に阻まれてテレポートできない！"); break; }
        const _tmf = [];
        for (let _ty = 0; _ty < MH; _ty++)
          for (let _tx = 0; _tx < MW; _tx++)
            if (dg.map[_ty][_tx] === T.FLOOR && !(p.x === _tx && p.y === _ty) &&
                isPlayerTeleportCellUnoccupied(dg, _tx, _ty))
              _tmf.push({ x: _tx, y: _ty });
        if (_tmf.length === 0) { ml.push("テレポートに失敗した。"); break; }
        const _tmd = pick(_tmf);
        const _tpFromX = p.x, _tpFromY = p.y;
        p.x = _tmd.x; p.y = _tmd.y;
        pushPlayerTeleportAnim(_tpFromX, _tpFromY, p.x, p.y);
        ml.push("ランダムな場所にテレポートした！");
      } break;
    }
    case "heal_magic": {
      if (kind === "self") {
        const _hamt = Math.round(rng(25, 35) * _lvF);
        p.hp = Math.min(p.maxHp, p.hp + _hamt);
        ml.push(`回復の魔法を唱えた！HPが${_hamt}回復した！`);
      } break;
    }
    case "drain_hp": {
      if (kind === "monster") {
        const _drainAmt = Math.min(target.hp, _enemyMagicDamage(Math.round(rng(15, 25) * _lvF)));
        target.hp -= _drainAmt;
        resolveParalysisHit(target, ml);
        const _healAmt = Math.min(_drainAmt, p.maxHp - p.hp);
        p.hp += _healAmt;
        ml.push(`HP吸収の魔法が${target.name}に命中！${_drainAmt}ダメージ吸収、${_healAmt}HP回復！`);
        if (target.hp <= 0) killMonster(target, dg, p, ml, luFn);
      } break;
    }
    case "paralyze_magic": {
      if (kind === "monster") {
        if (target.type === "shopkeeper") markShopkeeperHostileToPlayer(target, dg, p, ml);
        if (!isStatusImmune(target, ml, target.name)) {
          const _pt = applyMonsterParalyze(target, { ml: null });
          ml.push(`金縛りの魔法が${target.name}に命中！金縛りになった！${target.isBoss ? `(${_pt}ターン)` : "(永続・被弾で解除)"}`);
        }
      } break;
    }
    case "food_create": {
      if (kind === "self") {
        if (p.inventory.length >= (p.maxInventory || 30)) {
          ml.push("食料生成の魔法を唱えた！しかし荷物がいっぱいで持てない！足元に落とした。");
          const _food = { ...genFood(), id: uid() };
          placeItemAt(dg, p.x, p.y, _food, ml, new Set(), 0, p, p.x, p.y);
        } else {
          const _food = { ...genFood(), id: uid() };
          maybeDisguiseGeneratedItem(_food, dg, p);
          trackItem(_food);
          p.inventory.push(_food);
          ml.push(`食料生成の魔法を唱えた！「${_food.name}」が現れた！`);
        }
      } break;
    }
    default: ml.push("魔法弾は効果なく消えた。");
  }
  if (kind === "monster") {
    if (Number.isFinite(_beforeMonsterHp) && target.hp > _beforeMonsterHp) {
      calmShopkeeperIfFullyHealed(target, dg, p, ml);
    } else if (Number.isFinite(_beforeMonsterHp) && target.hp < _beforeMonsterHp && target.hp > 0) {
      markShopkeeperHostileToPlayer(target, dg, p, ml);
    }
  }
}
export function castSpellBolt(p, dg, spell, dx, dy, ml, luFn, lv = 1) {
  let _lx = p.x, _ly = p.y;
  const _isLeapMagic = spell.effect === "leap_magic";
  const newIceTargets = spell.effect === "ice_bolt" ? new Set() : null;
  const _landLeap = (message, hitType) => {
    const _fromX = p.x, _fromY = p.y;
    p.x = _lx; p.y = _ly;
    pushPlayerKnockbackAnim(_fromX, _fromY, p.x, p.y, dx, dy);
    if ((p.immobileTurns || 0) > 0) {
      p.immobileTurns = 0;
      ml.push("移動封じが解けた！");
    }
    ml.push(message);
    return { x: _lx, y: _ly, hitType };
  };
  if (_isLeapMagic && hasGravityPentacle(dg, p.x, p.y)) {
    ml.push("重力の魔方陣の力で飛びつきが無効になった！");
    return { x: p.x, y: p.y, hitType: "gravity" };
  }
  let _fdx = dx, _fdy = dy, _cx = p.x, _cy = p.y;
  for (let d = 1; d <= spell.range; d++) {
    /* プレイヤー魔法弾は風で曲がらない */
    const _st = stepProjectile(dg, _cx, _cy, _fdx, _fdy, { wind: false });
    _fdx = _st.dx; _fdy = _st.dy;
    const tx = _st.x, ty = _st.y;
    _cx = tx; _cy = ty;
    if (tx < 0 || tx >= MW || ty < 0 || ty >= MH) break;
    if (dg.map[ty][tx] === T.WALL || dg.map[ty][tx] === T.BWALL) {
      if (spell.effect === "dig_magic") {
        let _dug = 0, _dx = tx, _dy = ty;
        while (_dug < 10 && _dx > 0 && _dx < MW - 1 && _dy > 0 && _dy < MH - 1 &&
               (dg.map[_dy][_dx] === T.WALL || dg.map[_dy][_dx] === T.BWALL)) {
          const _wi = dg.items.find((item) => item.x === _dx && item.y === _dy && item.wallEmbedded);
          if (_wi) uncoverWallEmbeddedItem(_wi, dg);
          dg.map[_dy][_dx] = T.FLOOR;
          wallBreakDrop(dg, _dx, _dy);
          _dug++;
          _dx += _fdx;
          _dy += _fdy;
        }
        ml.push(_dug > 0 ? `穴掘りの魔法が壁を${_dug}マス掘り進んだ！` : "魔法は壁に消えた。");
        return { x: tx, y: ty, hitType: "wall" };
      }
      if (_isLeapMagic) return _landLeap("壁の前に飛びついた！", "wall");
      ml.push("魔法弾は壁に消えた。");
      return { x: _lx, y: _ly, hitType: "wall" };
    }
    if (inMagicSealRoom(tx, ty, dg)) {
      ml.push("魔法弾が魔封じの魔方陣で消えた！");
      return { x: tx, y: ty, hitType: "sealed" };
    }
    /* 氷の魔法：通過した水を凍らせて床にする */
    if (newIceTargets) freezeWaterTile(dg, tx, ty, ml, null, { avoidDirection: { dx: _fdx, dy: _fdy }, player: p, newTargets: newIceTargets });
    /* 石像：ダメージ系スペルは破壊。睡眠・金縛りなどは壊れない */
    if (statueAt(dg, tx, ty)) {
      if (_isLeapMagic) return _landLeap(`${statueAt(dg, tx, ty).name}の前に飛びついた！`, "statue");
      const _breaks = ["fire_bolt", "ice_bolt", "lightning_magic", "poison_bolt"].includes(spell.effect);
      hitStatueWithAction(dg, tx, ty, p, ml, luFn, p?.depth, {
        breaks: _breaks,
        itemDeps: getFixtureItemDeps(),
      });
      return { x: tx, y: ty, hitType: _breaks ? "statue" : "statue_safe" };
    }
    const mon = monsterAt(dg, tx, ty, null, newIceTargets);
    if (mon) {
      if (monSubmergesProjectiles(mon)) {
        ml.push(`${mon.name}が潜って魔法をかわした！`);
        _lx = tx; _ly = ty;
        continue;
      }
      if (_isLeapMagic) return _landLeap(`${mon.name}の前に飛びついた！`, "monster");
      wakeIfDormant(mon, ml);
      if (monEffectiveMagicImmune(mon)) {
        ml.push(`魔法は${mon.name}に効かない！`);
      } else if (monReflectsMagic(mon)) {
        if (mon.type === "shopkeeper") markShopkeeperHostileToPlayer(mon, dg, p, ml);
        ml.push(`${mon.name}が魔法を跳ね返した！`);
        const _rfLvF = getSpellPowerMultiplier(lv);
        switch (spell.effect) {
          case "fire_bolt": {
            if (consumeBarrier(p, ml)) break;
            let _rd = multiplyCursedMagicDamage(Math.round(rng(20, 30) * _rfLvF), p, dg);
            _rd = reduceFireDamage(_rd, p, { includeRingFire: true });
            withParalysisHit(p, ml, () => { p.hp -= _rd; });
            p.deathCause = `${mon.name}に炎の魔法を反射されて`;
            ml.push(`炎の魔法が${mon.name}に反射されて自分に命中！${_rd}ダメージ！${fireResistDamageLabel(p, { includeRingFire: true })}`);
            interruptPlayerSleep(p, ml);
            break;
          }
          case "ice_bolt": {
            if (consumeBarrier(p, ml)) break;
            let _rd = multiplyCursedMagicDamage(Math.round(rng(15, 22) * _rfLvF), p, dg);
            _rd = reduceIceDamage(_rd, p);
            withParalysisHit(p, ml, () => { p.hp -= _rd; });
            p.deathCause = `${mon.name}に氷の魔法を反射されて`;
            const _iceTurns = statusTurns("immobile", { kind: "player" });
            if (rollIceStatusProtection(p)) {
              ml.push(`氷の魔法が${mon.name}に反射されて自分に命中！${_rd}ダメージ！${iceResistDamageLabel(p)}・移動封じ無効`);
            } else if (isStatusImmune(p, ml)) {
              ml.push(`氷の魔法が${mon.name}に反射されて自分に命中！${_rd}ダメージ！`);
            } else if (isPlayerOnWater(p, dg)) {
              ml.push(`氷の魔法が${mon.name}に反射されて自分に命中！${_rd}ダメージ！`);
              applyWaterIceFreeze(p, dg, ml, _iceTurns);
            } else {
              p.immobileTurns = (p.immobileTurns || 0) + _iceTurns;
              ml.push(`氷の魔法が${mon.name}に反射されて自分に命中！${_rd}ダメージ！移動封じ${_iceTurns}ターン！`);
            }
            interruptPlayerSleep(p, ml);
            break;
          }
          case "lightning_magic": {
            if (consumeBarrier(p, ml)) break;
            const _baseDamage = multiplyCursedMagicDamage(Math.round(rng(22, 32) * _rfLvF), p, dg);
            const _rd = reduceLightningDamage(_baseDamage, p);
            withParalysisHit(p, ml, () => { p.hp -= _rd; });
            p.deathCause = `${mon.name}に雷の魔法を反射されて`;
            ml.push(`雷の魔法が${mon.name}に反射されて自分に命中！${_rd}ダメージ！${lightningResistDamageLabel(p)}`);
            interruptPlayerSleep(p, ml);
            pushLightningAnim(p.x, p.y);
            break;
          }
          case "sleep_bolt": {
            if (consumeBarrier(p, ml)) break;
            const _rt = statusTurns("sleep", { kind: "player" });
            if ((p.statusImmune || 0) > 0) { ml.push("眠りの魔法が跳ね返ってきた！しかし状態防止中のため効かなかった！"); }
            else if (hasAbility(p.armor, "sleep_proof")) { ml.push("眠りの魔法が跳ね返ってきた！しかし防具が防いだ！(耐眠)"); }
            else { p.sleepTurns = (p.sleepTurns || 0) + _rt; ml.push(`眠りの魔法が跳ね返ってきた！${_rt}ターン眠った！`); }
            break;
          }
          case "poison_bolt": {
            if (consumeBarrier(p, ml)) break;
            if (hasRingEffect(p, "antidote_ring")) { ml.push("毒の魔法が跳ね返ってきたが指輪が毒を消した！"); }
            else {
              const _poison = applyPlayerPoison(p, { sourceName: mon.name });
              ml.push(statusResultMessage(_poison, `毒の魔法が跳ね返ってきた！毒に侵された！(${_poison.turns}ターン)${_poison.atkLoss > 0 ? "攻撃力が下がった！" : ""}`));
            }
            break;
          }
          case "paralyze_magic": {
            if (consumeBarrier(p, ml)) break;
            if ((p.statusImmune || 0) > 0) { ml.push("金縛りの魔法が跳ね返ってきた！しかし状態防止中のため効かなかった！"); }
            else if (hasAbility(p.armor, "paralyze_proof")) { ml.push("金縛りの魔法が跳ね返ってきた！しかし防具が防いだ！(耐金縛り)"); }
            else {
              const _pt = statusTurns("paralyze", { kind: "player" });
              applyPlayerParalyze(p, _pt, { mode: "add" });
              p.paralyzed = true;
              ml.push(`金縛りの魔法が跳ね返ってきた！金縛りになった！(${_pt}ターン)`);
            }
            break;
          }
          case "teleport_other": {
            if (consumeBarrier(p, ml)) break;
            if (hasCursedTeleportPentacle(dg)) { ml.push("テレポートの魔法が跳ね返ってきたが、呪われたテレポートの魔方陣に阻まれた！"); break; }
            const _rtd = randomPlayerTeleportDest(dg, p.x, p.y);
            if (_rtd) {
              const _tpFromX = p.x, _tpFromY = p.y;
              p.x = _rtd.x; p.y = _rtd.y;
              pushPlayerTeleportAnim(_tpFromX, _tpFromY, p.x, p.y);
              ml.push("テレポートの魔法が跳ね返ってきた！どこかへ飛ばされた！");
            }
            break;
          }
          case "drain_hp": {
            if (consumeBarrier(p, ml)) break;
            const _rd = multiplyCursedMagicDamage(Math.round(rng(15, 25) * _rfLvF), p, dg);
            withParalysisHit(p, ml, () => { p.hp -= _rd; });
            p.deathCause = `${mon.name}にHP吸収の魔法を反射されて`;
            ml.push(`HP吸収の魔法が${mon.name}に反射されて自分に命中！${_rd}ダメージ！`);
            interruptPlayerSleep(p, ml);
            break;
          }
          case "transform_magic": {
            if (consumeBarrier(p, ml)) break;
            const _th = rng(-10, 10);
            if (_th < 0) {
              p.deathCause = `${mon.name}に変化の魔法を反射されて`;
              withParalysisHit(p, ml, () => { p.hp += _th; });
              ml.push(`変化の魔法が${mon.name}に反射された！体に異変が...HP${_th}`);
              interruptPlayerSleep(p, ml);
            } else {
              p.hp += _th;
              ml.push(`変化の魔法が${mon.name}に反射された！体に変化が...HP+${_th}`);
            }
            break;
          }
          default: ml.push("魔法が跳ね返ってきた！しかし効果はなかった。"); break;
        }
      } else {
        if (mon.type === "shopkeeper") markShopkeeperHostileToPlayer(mon, dg, p, ml);
        applySpellEffect(spell.effect, "monster", mon, _fdx, _fdy, dg, p, ml, luFn, lv);
      }
      return { x: tx, y: ty, hitType: "monster" };
    }
    if (tx === p.x && ty === p.y) continue;
    const it = itemAt(dg, tx, ty, newIceTargets);
    if (it) {
      if (_isLeapMagic) return _landLeap(`${resolveItemName(it)}の前に飛びついた！`, "item");
      applySpellEffect(spell.effect, "item", it, _fdx, _fdy, dg, p, ml, luFn, lv);
      return { x: tx, y: ty, hitType: "item" };
    }
    _lx = tx; _ly = ty;
  }
  if (_isLeapMagic) return _landLeap("虚空の先に飛びついた！", "void");
  ml.push("魔法弾は虚空に消えた。");
  return { x: _lx, y: _ly, hitType: "void" };
}

/* ===== RINGS ===== */
export const RINGS = [
  { name: "力の指輪",       type:"ring", effect:"power_ring",   plus:0, rarity:"C", weight:4, sellPrice:1000, tile:60, desc:"装備中、＋値の分だけ攻撃力が増える。合成や強化で＋値を上げられる。" },
  { name: "守りの指輪",     type:"ring", effect:"defense_ring", plus:0, rarity:"C", weight:4, sellPrice:1000, tile:60, desc:"装備中、＋値の分だけ防御力が増える。合成や強化で＋値を上げられる。" },
  { name: "命の指輪",       type:"ring", effect:"life_ring",    plus:0, rarity:"C", weight:4, sellPrice:1200, tile:60, desc:"装備中、＋値×5だけ最大HPが増える。HP満タンで装備すると現在HPも増える。合成や強化で＋値を上げられる。" },
  { name: "遠投の指輪",     type:"ring", effect:"farcast_ring",         rarity:"B", weight:2, sellPrice:1500, tile:60, desc:"装備中、常に遠投状態で物を投げられる。" },
  { name: "ワッカの指輪",   type:"ring", effect:"wakka_ring",            rarity:"A", weight:1, sellPrice:6000, tile:60, desc:"装備中、投げた物・通常飛び道具は10マス以内の最も近い敵へホーミング必中。敵がいない時は本来の軌道で飛ぶ。這いずり爆弾・魚雷・追尾弾は対象外。みかわしの魔方陣にはかわされる。" },
  { name: "浮遊の指輪",     type:"ring", effect:"float_ring",           rarity:"B", weight:2, sellPrice:1500, tile:60, desc:"装備中、罠にかからなくなる。\nただし階段を降りられなくなる。" },
  { name: "毒消しの指輪",   type:"ring", effect:"antidote_ring",        rarity:"B", weight:2, sellPrice:1000, tile:60, desc:"装備時に毒と毒による攻撃力低下を治す。装備中、毒が無効になる。" },
  { name: "買い物上手の指輪", type:"ring", effect:"bargain_ring",         rarity:"A", weight:1, sellPrice:2500, tile:60, desc:"店のアイテムが1個で3割引、2個で5割引になる。" },
  { name: "魔物呼びの指輪", type:"ring", effect:"spawn_ring",           rarity:"D", weight:8, sellPrice:1000, tile:60, desc:"装備中、敵が現れやすくなる。" },
  { name: "下手投げの指輪", type:"ring", effect:"miss_throw_ring",      rarity:"E", weight:12, sellPrice:1000, tile:60, desc:"装備中、投げたものが必ず外れるようになる。" },
  { name: "回復の指輪",     type:"ring", effect:"regen_ring",           rarity:"B", weight:2, sellPrice:1200, tile:60, desc:"装備中、毎ターンのHP自然回復量が1増える。2つ装備すれば2増える。再生付き装備とも重複する。" },
  { name: "爆発の指輪",     type:"ring", effect:"explode_ring",         rarity:"A", weight:1, sellPrice:2000, tile:60, desc:"装備時に自分が爆発する。装備中は指輪1個ずつ、毎ターン5%で爆発する。周囲の地雷や時限爆弾も誘爆する。" },
  { name: "松明の指輪",     type:"ring", effect:"torch_ring",           rarity:"B", weight:2, sellPrice:3000, tile:60, desc:"装備中、視界範囲が1マス広がる。2つ装備すれば2マス広がる。" },
  { name: "腹持ちの指輪",   type:"ring", effect:"stomach_ring",          rarity:"A", weight:1, sellPrice:5000, tile:60, desc:"装備中、空腹の進行が3/4になる。複数・胴と重ねがけ可（2つで1/2、3つで1/4）。" },
  { name: "透視の指輪",     type:"ring", effect:"clairvoyance_ring",      rarity:"A", weight:1, sellPrice:10000, tile:60, desc:"装備中、壁越しでもモンスターの位置が見え続ける。" },
  { name: "感知の指輪",     type:"ring", effect:"detect_ring",            rarity:"A", weight:1, sellPrice:10000, tile:60, desc:"装備中、フロア全体の落ちているアイテムの位置が見え続ける。" },
  { name: "吸血の指輪",     type:"ring", effect:"vampire_ring",           rarity:"B", weight:2, sellPrice:3000, tile:60, desc:"近接攻撃で指輪1個につき与ダメージの8分の1だけHPを吸収する。アンデッドには同量の反動を受ける。" },
  { name: "背水の指輪",     type:"ring", effect:"desperation_ring",       rarity:"B", weight:2, sellPrice:3500, tile:60, desc:"HPが低いほど会心率が上がる。2個で上昇量が2倍。必ず会心になるのは1個でHP20%以下、2個で47.5%以下。" },
  { name: "争いの指輪",     type:"ring", effect:"strife_ring",            rarity:"S", weight:0.05, sellPrice:20000, tile:60, desc:"装備中、プレイヤーから3マス以内の生物が、隣接する相手を無差別に攻撃する。プレイヤーと隣接していれば優先して狙う。" },
  { name: "射撃の指輪",     type:"ring", effect:"shoot_ring",             rarity:"B", weight:2, sellPrice:4000, tile:60, desc:"近接攻撃に合わせて装備中の飛び道具を追加で放つ。石・氷塊は攻撃したマスを狙う。\n2個装備で2発。" },
  { name: "水中呼吸の指輪", type:"ring", effect:"water_breath_ring",      rarity:"B", weight:2, sellPrice:3500, tile:60, desc:"水の中に入れる。" },
  { name: "鈍亀の指輪",     type:"ring", effect:"slow_ring",              rarity:"E", weight:12, sellPrice:1000, tile:60, desc:"1個で速度が半減し、防御力が2倍になる。2個で速度が1/4、防御力が4倍になる。" },
  { name: "空腹の指輪",     type:"ring", effect:"hunger_ring",            rarity:"E", weight:12, sellPrice:1000, tile:60, desc:"空腹の進行が1個で2倍、2個で4倍になる。" },
  { name: "足音の指輪",     type:"ring", effect:"footstep_ring",          rarity:"E", weight:12, sellPrice:1000, tile:60, desc:"装備中、歩くたびに足音が響き近くの敵が目を覚ます。" },
  { name: "観光客の指輪",   type:"ring", effect:"markup_ring",            rarity:"E", weight:12, sellPrice:1000, tile:60, desc:"店の購入価格が1個で1.5倍、2個で2.25倍になる。" },
  { name: "自慢の指輪",     type:"ring", effect:"vanity_ring",            rarity:"E", weight:12, sellPrice:5000, tile:60, desc:"自慢げに輝いているが、特に効果はない。見た目だけで妙に高い。" },
  { name: "黄金の指輪",     type:"ring", effect:"gold_ring",              rarity:"B", weight:2,  sellPrice:10000, tile:60, desc:"純金で作られた指輪。特殊な効果はないが非常に高く売れる。" },
  { name: "ニーベルングの指輪", type:"ring", effect:"niebelung_ring", plus:0, rarity:"S", weight:0.05, sellPrice:15000, tile:60, desc:"力・守り・命を兼ね備えた黄金の魔環。強化可能。\n装備中はフロア中の全敵に常に感知され、全員が目覚める。" },
  { name: "暗闇の指輪",     type:"ring", effect:"darkness_ring",          rarity:"E", weight:12, sellPrice:1000, tile:60, desc:"装備中、廊下での視界が1マス狭くなる。" },
  { name: "平和の指輪",     type:"ring", effect:"peace_ring",             rarity:"D", weight:8,  sellPrice:1200, tile:60, desc:"装備中、近接攻撃の与ダメージが1になり、受ける近接ダメージが半分になる。" },
  { name: "体幹の指輪",     type:"ring", effect:"core_ring",              rarity:"B", weight:2,  sellPrice:3500, tile:60, desc:"装備中、転倒しなくなる。\n敵による吹き飛ばし・引き寄せ・罠への投げつけなど、強制的な移動を防ぐ。" },
];

/* ゲーム内説明は簡潔に保ちつつ、呪いで効果が変わるアイテムに呪い欄を付ける。 */
const CURSE_DESC_BY_TYPE = {
  potion: {
    heal: "HPに同量のダメージ。",
    heal_big: "HPに同量のダメージ。",
    superheal: "HPに同量のダメージ。",
    poison: "解毒＋攻撃力回復。",
    fire: "HP45〜55回復。",
    sleep: "敵感知。",
    slow: "加速。",
    paralyze: "状態異常防止。",
    power: "攻撃力-3。",
    luck: "不運になり敵がアイテムを落とさない。",
    panacea: "毒・眠り・混乱・鈍足・暗闇・幻惑・封印。",
    milk: "満腹度-15＋毒。",
    doping: "攻撃力・防御力半減。",
    mana: "魔法封印。",
    seal: "封印解除。",
    confuse: "混乱解除＋必中。",
    darkness: "敵感知。",
    bewitch: "罠を看破。",
    levelup: "1階上へワープ。",
    water: "所持品1つを呪う。投げると敵にダメージ。",
  },
  scroll: {
    weapon_up: "＋値-1。",
    armor_up: "＋値-1。",
    sleep_scroll: "自分と視界内の敵が眠る。",
    confusion: "自分と視界内の敵が混乱。",
    debuff: "自分の攻防半減（50T）。",
    bind: "自分が金縛り。",
    identify: "識別済み1つを未識別化。",
    duplicate: "選んだアイテムが消える。",
    sell_item: "半額。",
    transform_item: "低レア度に変化。",
    forge_item: "弱い能力を付与。",
    summon: "部屋内の敵を別室へ転移。",
    expand_inv: "最大所持数-1〜3。",
    trap_scatter: "罠を全て消す。",
    pot_extract: "壺を割る。",
    self_destruct: "爆発せず200T炎・爆発無効。",
    berserker_scroll: "部屋内の敵が平和主義（20T）。",
    monster_house: "同部屋の敵を別室へ転移。",
    bubble_gold: "先に-20000G、10T後に+10000G。",
  },
  pen: {
    vulnerability: "ダメージ半減。",
    magic_seal: "魔法ダメージ2倍。",
    decoy: "敵がプレイヤーを追跡。",
    plain: "効果なし。",
  },
  wand: {
    knockback: "対象を引き寄せる。",
    lightning: "対象を回復（不死にはダメージ）。",
    slow: "対象を加速。",
    transform: "敵を上位変化。自分は最大HP変動。",
    swap: "対象の前へ飛ぶ。",
    dig: "向いた方向に壊せる壁を最大10マス作る。",
    leap: "対象をランダム転移。",
    warp: "1マスだけ転移。",
    paralyze: "状態異常防止。",
    bless_wand: "対象を呪う。敵には鈍足。",
    curse_wand: "対象を祝福。",
    confuse: "混乱解除＋必中。",
    soften: "1マス先に壁を生成。",
    ice_wand: "対象を回復＋移動封じ解除。",
    vitality_swap: "自分のHP1。",
    wish: "効果は変わらない。",
  },
};

const CURSE_DESC_DEFAULTS = {
  potion: "効果なし。",
  scroll: "効果なし。",
  wand: "効果は変わらない。",
  pen: "効果なし。",
  spellbook: "別の魔法を習得。",
  bottle: "水にすると呪われる。",
  marker: "書き込んだ巻物を呪う。",
};

const CURSE_DESCRIPTION_TYPES = new Set(["potion", "scroll", "wand", "pen", "spellbook", "bottle", "marker"]);

function curseDescriptionForItem(item) {
  if (item?.type === "spellbook" && item.specialBook === "gedo") return "同じ魔法を4回習得。";
  return CURSE_DESC_BY_TYPE[item?.type]?.[item?.effect || item?.potEffect]
    || CURSE_DESC_DEFAULTS[item?.type]
    || "効果なし。";
}

function ensureCurseDescription(item) {
  if (!item?.desc || !CURSE_DESCRIPTION_TYPES.has(item.type)) return item;
  let description = String(item.desc)
    .replace(/呪い:/g, "呪い：")
    .replace(/呪：/g, "呪い：");
  if (!description.includes("呪い：")) description += `\n呪い：${curseDescriptionForItem(item)}`;
  item.desc = description;
  return item;
}

const ITEM_DESCRIPTION_TEMPLATES = [
  ...ITEMS, ...WANDS, ...SPELLBOOKS,
  GODSPARKWAND_T, EMPTY_BOTTLE, WATER_BOTTLE, BLANK_SCROLL, MAGIC_MARKER,
];
ITEM_DESCRIPTION_TEMPLATES.forEach(ensureCurseDescription);

/** 装備中の武器が魔法系ダメージへ与える倍率。上位能力を常に優先する。 */
export function getWeaponMagicDamageMultiplier(weapon) {
  const abilities = new Set([
    ...(weapon?.abilities || []),
    ...(weapon?.ability ? [weapon.ability] : []),
  ]);
  if (abilities.has("magic_power_2")) return 2;
  if (abilities.has("magic_power")) return 1.5;
  return 1;
}

/** 呪われた魔封じの魔方陣がある部屋では、魔法系ダメージが2倍になる。 */
export function getCursedMagicSealDamageMultiplier(target, dg) {
  return target?.x != null && target?.y != null && inCursedMagicSealRoom(target.x, target.y, dg) ? 2 : 1;
}

export function multiplyCursedMagicDamage(amount, target, dg) {
  return Math.max(1, Math.round(amount * getCursedMagicSealDamageMultiplier(target, dg)));
}

export function multiplyMagicDamage(amount, weapon, target = null, dg = null) {
  return Math.max(1, Math.round(
    amount * getWeaponMagicDamageMultiplier(weapon) * getCursedMagicSealDamageMultiplier(target, dg),
  ));
}

/* 力・守り・命の指輪は、生成時に必ず＋1〜3を持つ。 */
export function applyGeneratedRingPlus(item, randomFn = Math.random) {
  if (item?.type === "ring" && ["power_ring", "defense_ring", "life_ring", "niebelung_ring"].includes(item.effect) && (item.plus || 0) < 1) {
    item.plus = rng(1, 3, randomFn);
  }
  return item;
}

/** 新規生成された武器・防具は低確率でマイナス強化値を持つ。 */
export function maybeApplyInitialNegativeEquipmentPlus(item, randomFn = Math.random) {
  if (item?.type === "weapon" || item?.type === "armor") {
    if (randomFn() < 0.02) item.plus = rng(-2, -1, randomFn);
    if ((item.plus || 0) < 0) {
      item.cursed = true;
      item.blessed = false;
    }
  }
  return item;
}

export function hasRingEffect(p, effect) {
  return p.rings?.some(r => r.effect === effect) ?? false;
}

/**
 * ダンジョン入場時の装備を決める。
 * 持ち込み装備があれば補給装備は追加せず、武器・防具は数値最大品、
 * 指輪はインベントリ上から2個を自動装備する。装備品がなければ短剣・革の鎧を追加する。
 * @returns {{ dagger: object|null, weapon: object|null, armor: object|null, rings: object[] }}
 */
export function grantDungeonStarterGear(player, { uidFn = uid, catalog = ITEMS } = {}) {
  if (!player) return { dagger: null, weapon: null, armor: null, rings: [] };
  player.inventory = player.inventory || [];
  player.rings = player.rings || [];
  const maxInv = player.maxInventory || 30;
  const result = { dagger: null, weapon: null, armor: null, rings: [] };

  const carriedEquipment = player.inventory.filter((item) =>
    !item?._hitokuibako && (item?.type === "weapon" || item?.type === "armor" || item?.type === "ring"));
  if (carriedEquipment.length > 0) {
    const score = (item, stat) => Number(item?.[stat] || 0) + Number(item?.plus || 0);
    const best = (items, stat) => items.reduce((current, item) =>
      !current || score(item, stat) > score(current, stat) ? item : current, null);
    const weapon = best(carriedEquipment.filter((item) => item?.type === "weapon"), "atk");
    const armor = best(carriedEquipment.filter((item) => item?.type === "armor"), "def");
    const rings = carriedEquipment.filter((item) => item?.type === "ring").slice(0, 2);
    player.weapon = weapon;
    player.armor = armor;
    replacePlayerRings(player, rings);
    result.weapon = weapon;
    result.armor = armor;
    result.rings = rings;
    return result;
  }

  const tryAddEquip = (name, slot) => {
    if (player.inventory.length >= maxInv) return null;
    const tmpl = catalog.find((i) => i.name === name);
    if (!tmpl) return null;
    const it = { ...tmpl, id: uidFn(), plus: 0, fullIdent: true, bcKnown: true, _hitokuRolled: true, _hitokuVerified: true };
    delete it.blessed;
    delete it.cursed;
    trackItem(it);
    player.inventory.push(it);
    player[slot] = it;
    return it;
  };

  result.dagger = tryAddEquip("短剣", "weapon");
  result.armor = tryAddEquip("革の鎧", "armor");
  result.weapon = player.weapon;
  result.rings = player.rings;
  return result;
}



/** 体幹の指輪：転倒および強制移動を防ぐ */
export function resistsForcedMove(p) {
  return hasRingEffect(p, "core_ring");
}

const TRIP_FRAGILE_BREAK_CHANCE = 0.10;

function breakTripDroppedItem(item, dg, p, ml, luFn = null, nameFn = null) {
  if (!item || !dg || !ml || !["pot", "potion", "bottle"].includes(item.type)) return false;
  /* テスト用の不完全な薬・壺や、旧セーブ由来の不正データは通常どおり床に残す。 */
  if (item.type === "potion" && !item.effect) return false;
  if (item.type === "pot" && !item.potEffect) return false;
  if (Math.random() >= TRIP_FRAGILE_BREAK_CHANCE) return false;

  /* 水没・泉・罠などで既に消費された場合は破損処理を重ねない。 */
  const floorItem = dg.items?.find((it) => it === item || (item.id != null && it.id === item.id));
  if (!floorItem) return false;
  const { x, y } = floorItem;
  if (floorItem._hitokuibako) {
    revealHitokuibakoOnItemChange(dg, floorItem, p, ml, { x, y, nameFn });
    return true;
  }
  removeFloorItem(dg, floorItem);
  if (floorItem.type === "pot") {
    scatterPotContents(floorItem, dg, x, y, p, ml, luFn, nameFn);
  } else if (floorItem.type === "potion") {
    splashPotion(dg, x, y, floorItem.effect, floorItem.value || 0, p, ml, luFn,
      !!floorItem.blessed, !!floorItem.cursed, nameFn);
  } else {
    ml.push(`${resolveItemName(floorItem, nameFn)}が割れてしまった！`);
  }
  return true;
}

/**
 * プレイヤー転倒処理（転倒の罠・敵の足払い特技で共通）
 * @param {object} opts
 * @param {Function|null} [opts.nameFn]
 * @param {string|number|null} [opts.trapId] 罠ID（落ちたアイテムの着地判定用）
 * @param {string|null} [opts.cause] deathCause 用文言
 * @param {boolean} [opts.checkFloat] true なら浮遊でも回避（敵特技用）
 * @param {Function|null} [opts.luFn] 撃破・破壊時の図鑑更新関数
 * @returns {"blocked_core"|"blocked_float"|"tripped"|null}
 */
export function applyPlayerTrip(p, dg, ml, opts = {}) {
  if (!p || !ml) return null;
  const {
    nameFn = null,
    trapId = null,
    cause = "転倒により",
    checkFloat = false,
    luFn = null,
    skipDamage = false,
    tripMsg = null,
  } = opts;

  if (hasRingEffect(p, "core_ring")) {
    ml.push("しかし体幹の指輪で踏ん張り、転ばなかった！");
    return "blocked_core";
  }
  if (checkFloat && isPlayerFloating(p, dg)) {
    ml.push("しかし浮遊していて転ばなかった！");
    return "blocked_float";
  }

  if (!skipDamage) {
    const dmg = rng(3, 8);
    p.deathCause = cause;
    p.hp -= dmg;
    ml.push(`転んでしまった！${dmg}ダメージ！`);
  } else {
    ml.push(tripMsg || "転んでしまった！");
  }

  const eq = new Set([p.weapon, p.armor, ...(p.rings || [])].filter(Boolean));
  const cand = (p.inventory || []).filter((i) => i && i.type !== "goal" && !eq.has(i));
  if (cand.length === 0) {
    ml.push("しかし落とすものはなかった。");
    return "tripped";
  }
  const n = Math.min(cand.length, rng(2, 4));
  for (let i = cand.length - 1; i > 0; i--) {
    const j = rng(0, i);
    const tmp = cand[i];
    cand[i] = cand[j];
    cand[j] = tmp;
  }
  const ft = new Set(trapId != null ? [trapId] : []);
  const names = [];
  for (const it of cand.slice(0, n)) {
    const idx = p.inventory.indexOf(it);
    if (idx === -1) continue;
    unequipPlayerItem(p, it);
    p.inventory.splice(idx, 1);
    placeItemAt(dg, p.x, p.y, it, ml, ft, 0, p, p.x, p.y);
    names.push(resolveItemName(it, nameFn));
    breakTripDroppedItem(it, dg, p, ml, luFn, nameFn);
  }
  if (names.length > 0) ml.push(`${names.join("、")}を落とした！`);
  return "tripped";
}

/** 観光客は個数分×1.5。買い物上手は1個で3割引、2個で5割引。 */
export function calcShopBuyPrice(p, shopPrice) {
  let price = Math.floor((shopPrice || 0) * 1.5 ** countEquippedRings(p, "markup_ring"));
  const bargainRings = countEquippedRings(p, "bargain_ring");
  // 半額の端数は切り上げ、通常品の「半額切り上げ」の買取を下回らないようにする。
  if (bargainRings >= 2) price = Math.ceil(price / 2);
  else if (bargainRings === 1) price = Math.floor(price * 0.7);
  return Math.max(1, price);
}

/** 店購入メッセージ用の価格注記（" 5割増！" など。無ければ空文字） */
export function shopPriceNote(p) {
  const notes = [];
  const markupRings = countEquippedRings(p, "markup_ring");
  const bargainRings = countEquippedRings(p, "bargain_ring");
  if (markupRings > 0) notes.push(markupRings >= 2 ? "2.25倍！" : "5割増！");
  if (bargainRings > 0) notes.push(bargainRings >= 2 ? "5割引！" : "3割引！");
  return notes.length ? " " + notes.join("") : "";
}

/**
 * 店商品の未払い計上額。
 * 拾い時に _shopCharge を記録（観光客・買い物上手の効果を反映）。なければ list 価格 shopPrice。
 */
export function getShopItemCharge(item) {
  if (!item) return 0;
  if (item._shopCharge != null) return item._shopCharge;
  return item.shopPrice || 0;
}

/**
 * 使用・消費後の残り価値比率（0〜1）。
 * 杖・魔法の筆の残チャージ、矢の残本数で按分する。
 * 消費がなければ 1。
 */
export function getShopRemainingRatio(item) {
  if (!item) return 1;
  /* 矢・石：1本（個）単位で按分 */
  if (item.type === "arrow" && item._origCount != null && item._origCount > 0 && item.count != null) {
    if (item.count >= item._origCount) return 1;
    return Math.max(0, Math.min(1, Math.max(0, item.count) / item._origCount));
  }
  /* 杖・ペン・マーカー：チャージで按分（価格関数に合わせる） */
  if (item._origCharges != null && item._origCharges > 0 && item.charges != null) {
    if (item.charges >= item._origCharges) return 1;
    const priceOrig = itemPrice({ ...item, charges: item._origCharges });
    const priceCur = itemPrice({ ...item, charges: Math.max(0, item.charges) });
    if (priceOrig <= 0) return item.charges / item._origCharges;
    return Math.max(0, Math.min(1, priceCur / priceOrig));
  }
  return 1;
}

/** 返却時に残るべき使用分コスト（請求額 − 返金額） */
export function getShopUsedCost(item) {
  const owed = getShopItemCharge(item);
  if (owed <= 0) return 0;
  const ratio = getShopRemainingRatio(item);
  return Math.max(0, Math.round(owed * (1 - ratio)));
}

/** 店に戻したときの返金額 */
export function getShopRefundAmount(item) {
  const owed = getShopItemCharge(item);
  if (owed <= 0) return 0;
  return Math.max(0, Math.round(owed * getShopRemainingRatio(item)));
}

/**
 * 店商品の未払いを加算し、返却精算用に _shopCharge を記録する。
 * 既に請求済み（_shopCharge あり）の場合は二重加算しない（0 を返す）。
 * @returns {number} 今回新たに加算した金額
 */
export function applyShopUnpaidCharge(item, shop, p) {
  if (!item?.shopPrice || !shop) return 0;
  /* 返却按分用の初期状態を記録（矢の本数・杖等のチャージ） */
  if (item.charges != null) item._origCharges = item._origCharges ?? item.charges;
  if (item.type === "arrow" && item.count != null) item._origCount = item._origCount ?? item.count;
  if (item._shopCharge != null) return 0; /* 既にこの請求サイクルで計上済み */
  const charged = calcShopBuyPrice(p, item.shopPrice);
  item._shopCharge = charged;
  shop.unpaidTotal += charged;
  return charged;
}

/** プレイヤーから買い取った品を店頭に出す時の値札。 */
export function shopResaleListPrice(item, depth) {
  return item.type === "gem" ? 2 * gemSellPrice(item, depth) : itemPrice(item);
}

/**
 * 所持品を店へ売却する。売却額は受け取り、商品化した品は通常の販売価格で請求する。
 * すでに所持品にあるため、拾った商品と同じく請求額もこの場で未払いへ計上する。
 */
export function sellInventoryItemsToShop(items, p, shop) {
  if (!Array.isArray(items) || !p || !shop) return 0;
  let earned = 0;
  for (const item of items) {
    if (!item || item.type === "gold" || item.shopPrice) continue;
    const sellValue = item.type === "gem"
      ? gemSellPrice(item, p.depth)
      : Math.ceil(itemPrice(item) * 0.5);
    item.shopPrice = shopResaleListPrice(item, p.depth);
    item._shopId = shop.id;
    earned += sellValue;
    applyShopUnpaidCharge(item, shop, p);
  }
  p.gold += earned;
  return earned;
}

/**
 * 1ターンあたりの空腹進行レート（基準: 合計10で満腹度-1 ≒ 通常10ターンに1）。
 * 腹持ち1つにつき ×3/4（胴+指輪1=1/2、胴+指輪2=1/4）。バターでさらに×1/2。
 * 空腹の指輪は軽減後のレートを×2（上書きしない・重ねがけ可）。
 */
export function calcHungerDrainRate(p) {
  if (!p) return 1;
  let n = 0;
  if (hasAbility(p.armor, "slow_hunger")) n++;
  for (const r of p.rings || []) {
    if (r?.effect === "stomach_ring") n++;
  }
  let rate = Math.max(0, 4 - n) / 4;
  if ((p.butterHungerTurns || 0) > 0) rate *= 0.5;
  rate *= 2 ** countEquippedRings(p, "hunger_ring");
  /* 大食い武器：空腹の進みが2倍（他の倍率と同じ掛け算で扱う） */
  if (hasAbility(p.weapon, "gluttony")) rate *= 2;
  return rate;
}

/* ===== 食料の腐敗 ===== */
/* 食料の腐敗・焦げ・ヤバイ状態と相互復元を扱う。食料以外には適用しない。 */

const _FOOD_STATE_PREFIXES = [
  "ヤバイ", "腐った", "焦げた", "焼いた",
  ...Object.values(POT_FOOD_PREFIX),
];

/** 壺味・調理・状態・特殊効果接頭語を除いた食料の素の名前 */
function _foodDisplayBaseName(item) {
  if (item._foodBase) return item._foodBase;
  let n = item.name;
  let changed = true;
  while (changed) {
    changed = false;
    for (const pfx of _FOOD_STATE_PREFIXES) {
      if (n.startsWith(pfx)) {
        n = n.slice(pfx.length);
        changed = true;
        break;
      }
    }
  }
  for (const ef of FOOD_EFFECTS) {
    if (n.startsWith(ef.l)) { n = n.slice(ef.l.length); break; }
  }
  for (const sz of [...RAW_SIZES, ...COOKED_SIZES]) {
    if (sz.l !== "普通の" && n.startsWith(sz.l)) { n = n.slice(sz.l.length); break; }
  }
  return n;
}

/** 大きさ接頭語付きの食料表示名（味付け・特殊効果ラベルは含めない） */
function _foodSizedName(item) {
  const base = _foodDisplayBaseName(item);
  const sz = item.sizeLabel;
  if (sz && sz !== "普通の") return sz + base;
  return base;
}

/** 食料の状態・効果接頭語を保ったままサイズ名を組み直す。 */
export function foodNameForSize(item, sizeLabel) {
  if (item?.type !== "food" || !item.name) return null;
  const resizeName = (name) => {
    const nameItem = { ...item, name };
    const base = _foodDisplayBaseName(nameItem);
    if (!base) return null;
    const baseIndex = name.lastIndexOf(base);
    if (baseIndex < 0) return null;
    let prefix = name.slice(0, baseIndex);
    const oldSize = item.sizeLabel;
    if (oldSize) {
      const sizeIndex = prefix.lastIndexOf(oldSize);
      if (sizeIndex >= 0) prefix = prefix.slice(0, sizeIndex) + prefix.slice(sizeIndex + oldSize.length);
    }
    const suffix = name.slice(baseIndex + base.length);
    return `${prefix}${sizeLabel && sizeLabel !== "普通の" ? sizeLabel : ""}${base}${suffix}`;
  };
  const resizedName = resizeName(item.name);
  if (item._foodOriginalName) {
    item._foodOriginalName = resizeName(item._foodOriginalName) || item._foodOriginalName;
  }
  return resizedName;
}

function _foodEffectLabel(item) {
  return item?._foodEfLabel || FOOD_EFFECTS.find((effect) => effect.e === item?.effect)?.l || "";
}

function _foodNormalName(item) {
  if (item?._foodOriginalName) return item._foodOriginalName;
  const cookedPrefix = item?.name?.startsWith("焼いた") ? "焼いた" : "";
  return `${cookedPrefix}${_foodEffectLabel(item)}${_foodSizedName(item)}`;
}

function _prepareFoodDamage(item) {
  if (!Number.isFinite(item._foodOriginalValue)) item._foodOriginalValue = Number(item.value) || 1;
  if (!item._foodOriginalName) item._foodOriginalName = _foodNormalName(item);
}

function _foodValueForDamagedState(item) {
  const originalValue = Math.max(1, Number(item._foodOriginalValue) || Number(item.value) || 1);
  if (item.effect !== "satiate_food") return originalValue;
  const baseValue = originalValue / 1.5;
  return Math.max(1, Math.round(baseValue + (originalValue - baseValue) * 0.1));
}

function _foodStateName(item, statePrefix) {
  let normalName = _foodNormalName(item);
  if (normalName.startsWith("焼いた")) normalName = normalName.slice("焼いた".length);
  return `${statePrefix}${normalName}`;
}

function restoreFoodDamage(item) {
  let originalValue = Number(item._foodOriginalValue);
  if (!Number.isFinite(originalValue)) {
    originalValue = item.burnt ? Math.ceil((Number(item.value) || 1) / 0.6) : (Number(item.value) || 1);
  }
  item.name = _foodNormalName(item);
  item.value = Math.max(1, originalValue);
  item.desc = _foodDescription(item) || "食べると満腹度が回復する。";
  delete item.rotten;
  delete item.burnt;
  delete item.yabai;
  delete item._foodOriginalName;
  delete item._foodOriginalValue;
  delete item._foodYabaiWasBurnt;
}

/** 食料本来の接頭語効果に加え、薬効・壺味も保ったまま状態だけを傷める。 */
function _stripFoodEnchantments(item) {
  delete item.blessed;
  delete item.cursed;
  delete item.bcKnown;
  delete item.fullIdent;
}

function _upgradeToYabai(item) {
  _prepareFoodDamage(item);
  item._foodYabaiWasBurnt = !!item.burnt;
  _stripFoodEnchantments(item);
  item.name = _foodStateName(item, "ヤバイ");
  item.yabai = true;
  item.rotten = true;
  item.burnt = true;
  item.desc = "ヤバイ臭いがする。絶対食べるな。";
}

export function rotFood(item) {
  if (item?.type !== "food" || item.iceCream) return false;
  if (item.yabai) return false;
  if (item.burnt) {
    restoreFoodDamage(item);
    return "restored";
  }
  if (item.rotten) {
    _upgradeToYabai(item);
    return "yabai";
  }
  _prepareFoodDamage(item);
  _stripFoodEnchantments(item);
  item.value = _foodValueForDamagedState(item);
  item.rotten = true;
  item.name = _foodStateName(item, "腐った");
  item.desc = "腐っている。食べるのは危険そうだ。";
  return true;
}

export function applyRotTrapToInventory(p, ml, prefix = "", dg = null) {
  const foods = (p.inventory || []).filter(item => item.type === "food" && !item.iceCream && !isItemProtected(item));
  if (foods.length === 0) {
    ml.push(`${prefix}腐らせるものがなかった。`);
    return;
  }
  const target = pick(foods);
  if (revealHitokuibakoOnItemChange(dg, target, p, ml)) return;
  const messages = [];
  if (crumbleYabaiFood(target, "腐敗", messages)) {
    p.inventory = p.inventory.filter(item => item !== target);
    ml.push(prefix + messages[0]);
    return;
  }
  const name = target.name;
  const result = rotFood(target);
  if (result === "yabai") ml.push(`${prefix}${name}がヤバイことになった！`);
  else if (result === "restored") ml.push(`${prefix}${name}の焦げが取れて元に戻った！`);
  else ml.push(`${prefix}${name}が腐ってしまった！`);
}

/** 炎の料理人だけがヤバイ食料を焦げた状態へ再調理できる。 */
export function recookYabaiFood(item) {
  if (item?.type !== "food" || !item.yabai) return false;
  _prepareFoodDamage(item);
  if (!item._foodYabaiWasBurnt) {
    if (!item.cooked) {
      item._foodOriginalValue *= 2;
      if (!item._foodOriginalName.startsWith("焼いた")) item._foodOriginalName = `焼いた${item._foodOriginalName}`;
      const previousSize = item.sizeLabel;
      cookFoodMeta(item);
      if (previousSize && item.sizeLabel && previousSize !== item.sizeLabel) {
        item._foodOriginalName = item._foodOriginalName.replace(previousSize, item.sizeLabel);
      }
    }
    item.value = Math.max(1, Math.floor(_foodValueForDamagedState(item) * 0.6));
  }
  item.name = _foodStateName(item, "焦げた");
  delete item.yabai;
  delete item.rotten;
  item.burnt = true;
  delete item._foodYabaiWasBurnt;
  item.desc = "焦げている。食べると満腹度と食料本来の効果が弱まる。";
  return true;
}

export function foodEffectMultiplier(item) {
  if (item?.yabai) return 0;
  return item?.rotten || item?.burnt ? 0.1 : 1;
}

/** 効果のサイズは傷む前の価値を使い、腐敗・焦げの弱体化を二重に掛けない。 */
export function foodEffectTier(item) {
  const originalValue = item?._foodOriginalValue;
  const value = Number.isFinite(originalValue) && originalValue > 0 ? originalValue : (item?.value || 35);
  return value <= 10 ? 0 : value <= 20 ? 1 : value <= 35 ? 2 : value <= 55 ? 3 : value <= 80 ? 4 : 5;
}

export function foodHungerAmount(item, blessMultiplier = 1) {
  const value = Math.max(1, Number(item?.value) || 35);
  const stateMultiplier = item?.yabai ? 0.25 : item?.rotten ? 0.5 : 1;
  return Math.max(1, Math.round(value * blessMultiplier * stateMultiplier));
}

export const DAMAGED_FOOD_REVEAL_TURNS = 5;

/** プレイヤーがフロアの罠を見通せる状態（恒久）か判定する。 */
export function isPlayerPermanentTrapVisible(dg, p = null) {
  return !!(
    dg?.trapsRevealed ||
    (p?.trapSenseTurns || 0) > 0 ||
    (p?.trapDetectTurns || 0) > 0 ||
    p?.trapsRevealed ||
    p?.rings?.some((r) => r.effect === "trap_sense_ring" || r.effect === "trap_see_ring")
  );
}

/** プレイヤーがフロアの罠を見通せる状態（恒久または一時）か判定する。 */
export function isPlayerTrapVisible(dg, p = null) {
  return isPlayerPermanentTrapVisible(dg, p) || (dg?.foodTrapRevealTurns || 0) > 0;
}

/** フロアの罠をすべて発見済みにし、同フロアでの罠見え状態を有効化する。 */
export function revealAllFloorTraps(dg) {
  if (!dg) return 0;
  let newlyRevealed = 0;
  dg.trapsRevealed = true;
  for (const trap of dg.traps || []) {
    if (!trap.revealed) newlyRevealed++;
    trap.revealed = true;
    delete trap._foodTemporaryReveal;
    trackTrap(trap);
  }
  return newlyRevealed;
}

/** 腐敗・焦げた食料の全体看破は一時表示だけにし、探索済み情報を変更しない。 */
export function applyDamagedFoodMapReveal(dg, turns = DAMAGED_FOOD_REVEAL_TURNS) {
  if (!dg) return 0;
  dg.foodMapRevealTurns = Math.max(Number(dg.foodMapRevealTurns) || 0, Math.max(1, Math.floor(turns)));
  return dg.foodMapRevealTurns;
}

/** 一時看破した罠だけを期限後に隠す。既に発見済みの罠には触れない。 */
export function applyDamagedFoodTrapReveal(dg, turns = DAMAGED_FOOD_REVEAL_TURNS) {
  if (!dg) return 0;
  dg.foodTrapRevealTurns = Math.max(Number(dg.foodTrapRevealTurns) || 0, Math.max(1, Math.floor(turns)));
  for (const trap of dg.traps || []) {
    if (trap.revealed) continue;
    trap.revealed = true;
    trap._foodTemporaryReveal = true;
  }
  return dg.foodTrapRevealTurns;
}

/** フロア時間が進んだ時だけ呼ぶ。一時看破の期限切れは恒久発見を消さない。 */
export function tickDamagedFoodReveals(dg) {
  if (!dg) return;
  if ((dg.foodMapRevealTurns || 0) > 0) {
    dg.foodMapRevealTurns--;
    if (dg.foodMapRevealTurns <= 0) delete dg.foodMapRevealTurns;
  }
  if ((dg.foodTrapRevealTurns || 0) > 0) {
    dg.foodTrapRevealTurns--;
    if (dg.foodTrapRevealTurns <= 0) {
      delete dg.foodTrapRevealTurns;
      for (const trap of dg.traps || []) {
        if (trap._foodTemporaryReveal) {
          trap.revealed = false;
          delete trap._foodTemporaryReveal;
        }
      }
    }
  }
}

/* プレイヤーが浮遊状態か判定（呪い重力は強制浮遊、通常重力は浮遊抑制） */
export function isPlayerFloating(p, dg) {
  if (dg && hasGravityPentacle(dg, p.x, p.y)) return false;
  if (dg && hasCursedGravityPentacle(dg, p.x, p.y)) return true;
  const _hasFloat = hasRingEffect(p, "float_ring") || (p.floatTurns || 0) > 0;
  return _hasFloat;
}

/** 水中呼吸の指輪装備中か */
export function hasWaterBreathRing(p) {
  return hasRingEffect(p, "water_breath_ring");
}

/** 水タイル上を歩行できるか（浮遊 or 水中呼吸） */
export function canPlayerWalkOnWater(p, dg) {
  return isPlayerFloating(p, dg) || hasWaterBreathRing(p);
}

/** ずぶ濡れ状態か */
export function isSoaked(p) {
  return (p?.soakedTurns || 0) > 0;
}

/** 水中を歩いたときずぶ濡れ。浮遊中・耐水は付与しない */
export function applySoakedFromWaterWalk(p, dg, ml) {
  if (!dg?.map || dg.map[p.y]?.[p.x] !== T.WATER) return;
  if (isPlayerFloating(p, dg)) return;
  if (hasWaterProof(p) || isStatusImmune(p, ml)) return;
  const _was = p.soakedTurns || 0;
  const _st = statusTurns("soaked", { kind: "player" });
  p.soakedTurns = _st;
  if (_was === 0) ml.push(`水の中を歩いてずぶ濡れになった！(${_st}ターン)`);
}

/**
 * ずぶ濡れ付与（水鉄砲など）。耐水で無効。
 * @param {number} [turns] 省略時は基準ターン
 * @returns {boolean} 付与したか
 */
export function applySoakedStatus(p, ml, turns = null, msg = null) {
  if (turns == null) turns = statusTurns("soaked", { kind: "player" });
  if (!p || isStatusImmune(p, ml)) return false;
  if (hasWaterProof(p)) {
    if (ml) ml.push("防具が水を弾いた！ずぶ濡れにならなかった。(耐水)");
    return false;
  }
  const _was = p.soakedTurns || 0;
  p.soakedTurns = Math.max(_was, turns);
  if (ml && _was === 0) ml.push(msg || `ずぶ濡れになった！(${turns}ターン)`);
  else if (ml && _was > 0 && p.soakedTurns > _was) ml.push(`ずぶ濡れが長引いた！(${p.soakedTurns}ターン)`);
  return true;
}

/** 水の飛沫で敵をずぶ濡れにする。 */
export function applySoakedStatusToMonster(monster, ml, turns = null) {
  if (!monster || isStatusImmune(monster, ml, monster?.name)) return false;
  if (blockLargeMonsterStatus(monster, "soaked", ml)) return false;
  startLargeMonsterStatusCooldown(monster, "soaked");
  if (turns == null) turns = statusTurns("soaked", { kind: "monster", target: monster });
  const was = monster.soakedTurns || 0;
  monster.soakedTurns = Math.max(was, turns);
  if ((monster.flameMantleTurns || 0) > 0) {
    monster.flameMantleTurns = 0;
    if (ml) ml.push(`${monster.name || "敵"}の炎まといが水で消えた！`);
  }
  if ((monster.flameMantleTurns || 0) > 0) {
    monster.flameMantleTurns = 0;
    if (ml) ml.push(`${monster.name || "敵"}の炎まといが水で消えた！`);
  }
  if (ml && was === 0) ml.push(`${monster.name || "敵"}はずぶ濡れになった！(${turns}ターン)`);
  else if (ml && was > 0 && monster.soakedTurns > was) ml.push(`${monster.name || "敵"}のずぶ濡れが長引いた！(${monster.soakedTurns}ターン)`);
  return true;
}

export function soakedFireExplosionMult(p) {
  return isSoaked(p) ? 0.5 : 1;
}

export function soakedLightningMult(p) {
  return isSoaked(p) ? 2 : 1;
}

export function soakedIceMult(p) {
  return isSoaked(p) ? 2 : 1;
}

export function soakedFireExplosionLabel(p) {
  return _soakedFireLabel(p);
}

export function soakedLightningLabel(p) {
  return _soakedLightningLabel(p);
}

export function soakedIceLabel(p) {
  return _soakedIceLabel(p);
}
