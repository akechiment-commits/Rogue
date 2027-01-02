import { isStatusImmune, statusResultMessage } from "./statusDuration.js";
import { cycleFaceAdjacentSomething, listAdjacentSomethingDirs } from "./faceAdjacent.js";
/* Static tile assets live under the deployment base: import.meta.env.BASE_URL is "/" normally and "/Rogue/" for the GitHub Pages build. Hardcoding "/tiles/..." breaks every image when the site is served from a subpath. */
const TILES_URL = `${import.meta.env.BASE_URL}tiles/`;
import { monHasFlameMantle, monHasElementWeakness, monEffectiveWallWalker, monEffectiveWaterWalker, monEffectiveFloat } from "./monTraits.js";
import { monsterOccupiesCell, monsterBodyCells, canPlaceMonsterBody } from "./monsterGeometry.js";
import { releaseInvalidCapture } from "./captureRules.js";
import { adjustPlayerBaseMaxHp, setPlayerItemProperties, unequipPlayerItem } from "./equipmentEffects.js";
import { reducePotCapacity, addFoodHunger, applyItemProtect, rollArrowBundleCount } from "./items.js";
import { useState, useEffect, useCallback, useRef, useReducer } from "react";
import { readPreference, writePreference, readDesktopViewportWidth } from "./browserPreferences.js";
import { dungeonScoreLabel } from "./adventureScores.js";
import { isCarryInRun } from "./rankingClient.js";
import { MW, MH, T, TI, rng, pick, uid, refreshFOV, removeFloorItem, clearDimensionalVaultItemCounter, monsterAt, itemAt, getShops, hasAbility, hasGravityPentacle, clampDmgFixed, randomTeleportDest, randomPlayerTeleportDest, pickPitfallLandingCell, isPlayerTeleportCellUnoccupied, consumeBarrier, installPlayerHpReverseHook, installPlayerHpMessageHook, flushPlayerGutsMessage, calcAtkDefDmg, calcPlayerDefense, countEquippedRings, isEvasionDisabledByStatus, checkMonsterEvasion, withEnemyDamageContext, ensureItemMimicFloorItems, setItemMimicDisguiseCatalog, playerDopingMultiplier, pickSpawnPoolFloor, syncSpawnFloorMeta, advanceNextExp, playerTotalExp } from "./utils.js";
import {
  findRoom,
  monsterAI,
  makeMonster,
  makeMonsterFromBase,
  FLOCK_STALKER_BOSS,
  FLOCK_STALKER_SPAWN_LINES,
  FLOCK_STALKER_PURSUIT_LINES,
  makeGuard,
  wakeIfDormant,
  revealItemMimicAt,
  MONS,
  _resolveMonsterWandBolt,
  resolveMonsterWandEffect,
  resolveFlockFireBolt,
  monsterCanInteractAtRange,
  triggerMushroomCounterSpore,
} from "./monsters.js";
import {
  weakenOrClearParalysis, ITEMS, WATER_BOTTLE, SPELLBOOKS, WANDS, POTS, RINGS, TRAPS, ARROW_T, MAGIC_MARKER, pickTrap, createTrapInstance,
  CAT_CLAW_T, EXCALIBUR_T, TRIELEM_SWORD_T, TRIELEM_ARMOR_T, MITHRIL_ARMOR_T, STOMACH_ARMOR_T, ALLBANE_SWORD_T, IRONMASS_T, SNIPER_T, GODBANE_SWORD_T, MAGIC_BANE_T, FLAMBERGE_T, ICESWORD_T, CHIDORI_T, ULTIMA_SWORD_T, DIVINE_SHIELD_T, GODSPARKWAND_T, GOBLIN_BAT_T, ONI_CLUB_T,
  genFood, setFavoriteFoodBase, makeArrow, makePoisonArrow, makePiercingArrow, makeStone, makeMagicStone, makeBombArrow, makeWanderingAdventurerGift, addArrowsInv, addStonesInv, addIceChunksInv, advanceSpecialProjectiles, detonateCrawlingBomb, detonateTorpedo,
  soakItemIntoSpring, consumeSpringCapacity, crumbleYabaiFood,
  wallBreakDrop, makePot, makeChangeBoxItem, breakBigboxContents, convertGreedBoxItem, placeItemAt, pickLootFromPool, applyGeneratedRingPlus, rollGeneratedWandCharges, penInitialCharges,
  setPitfallBag, clearPitfallBag,
  checkShopTheft, declareShopTheft, declareFloorExitTheft, chargeShopItem, calmShopkeeperIfFullyHealed, markShopkeeperHostileToPlayer, applyLightningToInventory,
  WEAPON_ABILITIES, ARMOR_ABILITIES, weaponCriticalRate, weaponCriticalDamageMultiplier, inMagicSealRoom, inCursedMagicSealRoom,
  monsterDrop, killMonster, checkPyrobolosBossReward, getIdentKey, generateFakeNames, ensureFakeNames, generateBbFakeNames,
  hasCursedExplosionPentacle, hasCursedTeleportPentacle, isFireExplosionNullified, announceFireExplosionNullified, hasRingEffect, hasPlayerMagicReflect, playerMagicReflectLabel, calcHungerDrainRate, calcShopBuyPrice, shopPriceNote, applyShopUnpaidCharge, getShopItemCharge, isPlayerFloating, canPlayerWalkOnWater, hasWaterBreathRing, applySoakedFromWaterWalk, doExplosion, doTimeBombExplosion, foodNameForSize, applyWeaponStatusInflictions, grantDungeonStarterGear, markItemIdentifiedForDungeon, setDungeonAllBcKnown,
  hasLightningResist, reduceLightningDamage, lightningResistDamageLabel, multiplyCursedMagicDamage, ELEM_RESIST_ABILITIES,
  applyPotionEffect, applyThrownItemToMonster, absorbProjectileIntoMonster, applyFoodEffectsOnHit, tickDamagedFoodReveals, thrownItemAttack, getBlessMultiplier, doGunpowderExplosion, calcProjectileDmg,
  identifyHitokuibakoItem, revealHitokuibakoItem, revealHitokuibakoOnItemChange, revealHitokuibakoSynthesisMaterials, maybeDisguiseGeneratedItem, uncoverWallEmbeddedItem, markHitokuibakoSafe, markCarryInItemKnown, isUnverifiedHitokuItem, isItemProtected, scatterHitokuibakoInRoom,
  itemPrice, gemSellPrice, shopResaleListPrice, setPortalFloorsGetter, setTrapIdentGetter, removeTrap, removeTraps, runMineExplosion, detonateNitroBox,
  releaseConfinedMonstersFromPot, resolveImprisonPotExit, potOccupancyCount, canAcceptPotItem, isPotStorableItem, getPotInputTargets, canShowPotTakeAction, isPreservationPot,
  tickBubbleGold, getFixtureItemDeps, makeGachaPrize,
  applyMeleeKnockbackAura, applyWeaponKnockback, drownMonsterIfNeeded, isMonsterCurrentlyFloating,
} from "./items.js";
import { applyWandEffect, triggerWandBreakEffect, monsterFireLightning } from "./wands.js";
import { fireTrapPlayer } from "./traps.js";
import { finishTrapActivationTurn } from "./trapActivationTurn.js";
import { statueAt, hitStatueWithAction, ensureAltarPriests } from "./fixtures.js";
import { altarPriestServicePrice, altarPriestServiceTargets } from "./priestServiceRules.js";
import { genDungeon, genDebugDungeon, genDebugDungeonFloor2, genDebugFloorByDepth, triggerMonsterHouse, prepareLastFloor, getLastFloorGoalPosition, buildGoalBarrier, shatterGoalBarrier, genTreasureRoom, genTutorialFloor, GOAL_ITEMS, purgeFlockBosses, purgeDuplicateGoalItems } from "./dungeon.js";
import { lootPoolForDungeon, trapPoolForDungeon } from "./dungeonContent.js";
import { trackItem, trackTrap, trackBigbox, stageBigbox, commitPendingBigboxes, resetDiscoveries, restoreDiscoveries, getDiscoveries } from "./DiscoveryTracker.js";
import { saveGameState, clearGameSave } from "./GameSave.js";
import { TILE_NAMES, customTileImages, clearCustomTileImages, _itemPickupSuffix, processPitfallBag, itemDisplayName } from "./render.js";
import { generateTileImages } from "./tileSprites.js";
import { MONSTER_SHEET_MAP, PLAYER_SHEET_MAP, DAWNLIKE_FALLBACKS } from "./tilesetMap.js";
import { isDashModifierKey } from "./inputKeys.js";
import { PEN_ITEM_ASSET_NAMES, POTION_ITEM_ASSET_NAMES } from "./gameAssetManifest.js";
import { initialDungeonSpells, initialDungeonSpellLevels } from "./startingSpells.js";
import { saveImage, loadImage, deleteImage } from "./imageStorage.js";
import SoundModal from "./SoundModal.jsx";
import { updateDungeonBgm, createMessageSoundObserver, queueAnimationSounds, triggerSE, unlockAudio, stopBgm } from "./soundEvents.js";
import { useInterfaceSounds } from "./useInterfaceSounds.js";
import { isWanderingNpc, nextWanderingAdventurerDialogue } from "./wanderingAdventurer.js";

/* 風穴の方向別画像はスタイル3（mon1）だけで使う。 */
const VENT_TILE_IDS = new Set([194, 195, 196, 197, 198, 199, 200, 201]);
const SHARED_TILE_OVERRIDE_IDS = new Set([37, 59, 207, 208, TI.STONE_PROJECTILE, TI.ICE_CHUNK, 234, 235, 236, 237]);
/* Lv2/Lv3に専用タイル番号（239/240・242/243・245/246）を持つ種は色違い画像を持たない。 */
const DEDICATED_LEVEL_TILE_IDS = new Set([238, 241, 244]);
/* 画像を差し替えた際に、ブラウザが以前の小さなPNGを使い続けないよう世代をURLへ付ける。 */
const SHARED_FIXTURE_ASSET_VERSION = "20261227-v23";
/* DawnLike等に番号が無い新規罠。public/tiles の絵を後から載せる。 */
const PUBLIC_TRAP_TILE_IDS = [210, 211, 212, 213, 216];
const PUBLIC_SPECIAL_PROJECTILE_TILE_IDS = [218, 219, 220];
const HYPNOSIS_ACTION_DELAY_MS = 600;

function markWanderingNpcHostile(monster, dungeon, player, messages) {
  return markShopkeeperHostileToPlayer(monster, dungeon, player, messages);
}

setItemMimicDisguiseCatalog([
  ...ITEMS,
  ...WANDS,
  ...POTS,
  ...SPELLBOOKS,
  ...RINGS,
  ...(WATER_BOTTLE ? [WATER_BOTTLE] : []),
]);
import { useGameRenderer } from './useGameRenderer.js';
import { usePortrait } from './usePortrait.js';
import { shootEquippedProjectile, useItemActions } from './useItemActions.js';
import { useKeyHandler } from './useKeyHandler.js';
import { useGamepad, getGamepadArrow } from './useGamepad.js';
import { GamepadQuickMenu, GamepadControlsGuide, GamepadLtHint } from './GamepadQuickMenu.jsx';
import { drainAnims, pushAnim, pushPlayerTeleportAnim, drainItemArcs, signalHungerWarn, drainHungerWarn, signalPinchAlert, drainPinchAlert } from './animEvents.js';
import { pickClearPortrait, pickDeathPortrait } from "./portraits.js";
import { hasNearbyMonster, createWaitHoldState, stepContinuousWaitHold } from "./gamepadInput.js";
import { TileEditorModal, GameOverModal, GameOverMapView, GameOverInventoryModal, ScoresModal, NicknameModal, IdentifyModal, ShopModal, SpringModal, WishModal, BigboxModal, GachaModal, AltarModal, PriestModal, MerchantModal, TpSelectModal, PotPutModal, MarkerModal, SpellListModal, MsgLogModal, InventoryModal, SidebarPanel, FloorSelectModal, DebugSpellModal, EndingModal, SignModal, MiniTipModal, SettingsModal, ExitHubConfirmModal } from "./GameModals.jsx";
import { MobileBtn, B, AB, DPad, getMobilePadAppearance, shouldShowTouchPad } from "./GameButtons.jsx";
import { bbDisplayName, isBigboxKindIdentified, markBigboxKindIdentified, FLOOR_TITLES, MODAL_INIT, modalReducer } from "./GameHelpers.js";
import { rollWishChance, grantWish } from "./wish.js";
import { describeLookCell, pentacleExamineMessage, terrainExamineMessage } from "./lookDescription.js";
import { applyMessageUpdate } from "./messageLog.js";
import { canUseInventoryItem, getInventoryUseLabel, sortInventoryItems } from "./inventoryRules.js";
import { toggleRegistration } from "./registeredItem.js";
import { getPotItemActions, stagePotItemToInventory, restorePotReturnItem } from "./potActionRules.js";
import { isScrollTargetCandidate } from "./scrollTargetRules.js";
import { formatInventoryItem, formatRefillMessage, isEquipmentPlusKnown, formatEquipmentPlusChange, formatItemChargeChange } from "./inventoryLabel.js";
import { advanceEarlyStatusTimers, advancePlayerUpkeep, applyArmorAura, advancePentacleWear, advanceForcedTurn, hasForcedTurn, advancePlayerSpeedPhase, interruptPlayerSleep } from "./turnUpkeep.js";
import { beginPlayerTurnClock, finishPlayerTurnClock, syncActorsToClock, takeDueActions } from "./actionClock.js";
import { suspendFloor, resumeFloor } from "./floorAbsence.js";
import { generateSessionFloor } from "./floorGeneration.js";
import { synchronizeFloorArrival } from "./floorArrival.js";
import { placeFallenEntities } from "./pitfallPlacement.js";
import { statusTurns, applyPlayerPoison, applyPlayerConfusion, applyYabaiPoison, clearStatusEffectsOnHpZero, isAttackSealed, resolveParalysisHit } from "./statusDuration.js";
import { isAlcoholDirectionRandomized } from "./intoxication.js";
import { blockLargeMonsterStatus, startLargeMonsterStatusCooldown } from "./largeMonsterStatus.js";
import { withLargeMonsterDamageTurn } from "./largeMonsterDamage.js";
import { advancePlayerTerrainEffects } from "./playerTerrainEffects.js";
import { resolvePlayerPentacleEffects } from "./playerPentacleEffects.js";
import { collectChargerMoves, collectMonsterAttackEvents, collectMonsterMoves, createMonsterTurnAnimation, snapshotMonsterPositions } from "./monsterTurnAnimation.js";
import { advanceMonsterUpkeep } from "./monsterUpkeep.js";
import { resolveTurnHazards } from "./turnHazards.js";
import { transitMonstersThroughPortals } from "./monsterPortalTransit.js";
import { runMonsterAttackPhase } from "./monsterAttackPhase.js";
import { applyVisibilityOverrides } from "./visibilityOverrides.js";
import {
  resolveStoneAndHealingPentacleEffect,
  resolveTeleportAndTrapPentacleEffect,
} from "./pentacleTurnEffects.js";
import { pl, setActivePlayerName } from "./playerLabel.js";
import { makeStarterFoodItem } from "./favoriteFood.js";
import { buildRunResultExtras } from "./runScore.js";
import { recordAdventureScore } from "./adventureScores.js";
import { createRunTimer } from "./runTimer.js";
import { SPRING_CONFUSION_TURNS, makeSpringWishMode, springGoldRange } from "./springRules.js";
import { listFloorInventoryEntries, floorEntryRole, FLOOR_INFO_ROLES, isNonSteppableFloorTrap } from "./floorInventory.js";
import { isRevivalSuppressedAt, REVIVAL_SUPPRESS_MSG } from "./revivalRules.js";
import { ensureStairsPresent, isFloorOccupancyBlocked, pickFreeFloorObjectCell } from "./floorObjectPlacement.js";
import { getPlayerStairBlockMessage } from "./stairRules.js";
import { planConvenientDash } from "./convenientDash.js";
import { isMpRecoveryBlocked, mpRecoveryBlockTurns, MP_REVIVAL_SEAL_TURNS } from "./mpRules.js";
import { getFirstEncounterMessageTipKeys, getFirstEncounterPickupTipKeys, getFirstEncounterStateTipKeys, getFirstEncounterTip } from "./firstEncounterTips.js";
import { makeRelicGuardian, restoreRelicGuardianBossTraits } from "./relicGuardian.js";
import { isMonsterSpawnCellAllowed, keepMonsterSpawnSightCells } from "./monsterSpawnRules.js";
import { FloorMapOverlay } from "./FloorMapOverlay.jsx";
import { GACHA_COST, drawFromGachaBox, getGachaBoxRemaining, rollGachaRarity } from "./gachaRules.js";
import { activateDimensionalVaults, advanceDimensionalVaults, pickAltarRewardTemplate } from "./specialFixtures.js";

/* 階段到着マスに重なる敵の移動先を探す。体の全マスが収まり、階段にもプレイヤーの到着マスにも被らない近くのマス。見つからなければ null。 */
function findStairArrivalRelocateCell(d, monster, stTarget) {
  const _stairCells = [d.stairUp, d.stairDown].filter(Boolean);
  const _bodyOk = (x, y, strict) => {
    for (const c of monsterBodyCells({ ...monster, x, y })) {
      if (c.x < 0 || c.x >= MW || c.y < 0 || c.y >= MH) return false;
      const tile = d.map?.[c.y]?.[c.x];
      if (tile === T.WALL || tile === T.BWALL) return false;
      if (statueAt(d, c.x, c.y)) return false;
      if (_stairCells.some(s => s.x === c.x && s.y === c.y)) return false;
      if (strict && tile !== T.FLOOR) return false;
      if (!strict && tile === T.WATER && !monster.float) return false;
    }
    return true;
  };
  const _try = (x, y, strict) =>
    _bodyOk(x, y, strict) && canPlaceMonsterBody(d, monster, x, y, { x: stTarget.x, y: stTarget.y });
  for (const strict of [true, false]) {
    for (let r = 1; r <= 8; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const x = stTarget.x + dx, y = stTarget.y + dy;
          if (_try(x, y, strict)) return { x, y };
        }
      }
    }
    for (let y = 1; y < MH - 1; y++) {
      for (let x = 1; x < MW - 1; x++) {
        if (_try(x, y, strict)) return { x, y };
      }
    }
  }
  return null;
}

export default function RoguelikeGame({ dungeonConfig, onReturnToHub, onGameOverRecorded, pastIdent = [], discoveredItems = {}, resumeState = null, playerName = "", favoriteFood = "", seenMiniTips = [], onMiniTipSeen = null } = {}) {
  const [gs, setGs] = useState(null);
  const [msgs, _setMsgs] = useState([{ text: "冒険が始まった！", turn: 0 }]);
  const runTimerRef = useRef(null);
  const saveStoppedRef = useRef(false);
  const saveFailedRef = useRef(false);
  const stopSavingRun = useCallback(() => {
    if (saveStoppedRef.current) return;
    saveStoppedRef.current = true;
    void clearGameSave();
  }, []);
  /* 持ち込み（開始金貨・開始所持品）はこの冒険への入場時に消費済み。
     ゲームオーバー後の再挑戦で再支給しないための消費フラグ。 */
  const carryInConsumedRef = useRef(false);
  const newMiniTipMessagesRef = useRef([]);
  const messageSoundObserverRef = useRef(null);
  const skipNextMessageSoundObservationRef = useRef(false);
  if (!messageSoundObserverRef.current) messageSoundObserverRef.current = createMessageSoundObserver(msgs);
  /* フロアターン付きメッセージ追加ラッパー */
  const setMsgs = useCallback((updater) => {
    const t = sr.current?.floorTurns ?? 0;
    _setMsgs((previous) => {
      const next = applyMessageUpdate(previous, updater, t);
      const previousRows = new Set(previous);
      for (const row of next) {
        if (!previousRows.has(row)) newMiniTipMessagesRef.current.push(row);
      }
      return next;
    });
  }, []);
  /* アイテム登録モード（クイックメニュー「アイテム登録」から所持品リストを開く） */
  const [registerMode, setRegisterModeState] = useState(false);
  const registerModeRef = useRef(false);
  const setRegisterMode = (v) => {
    const next = typeof v === "function" ? v(registerModeRef.current) : v;
    registerModeRef.current = !!next;
    setRegisterModeState(!!next);
  };
  const [showInv, setShowInvState] = useState(false);
  const showInvRef = useRef(false);
  const setShowInv = (v) => {
    const next = typeof v === "function" ? v(showInvRef.current) : v;
    showInvRef.current = !!next;
    setShowInvState(!!next);
    if (!next) setRegisterMode(false);
  };
  const [dropMode, setDropMode] = useState(false);
  const dropModeRef = useRef(false);
  const [selIdx, setSelIdx] = useState(null);
  const [invPage, setInvPage] = useState(0);
  const [invMenuSel, setInvMenuSel] = useState(null);
  const [showDesc, setShowDesc] = useState(null);
  const [throwMode, _setThrowMode] = useState(null);
  const throwModeRef = useRef(null);
  const floorThrowReturnRef = useRef(null);
  const potReturnRef = useRef(null);
  throwModeRef.current = throwMode;
  const setThrowMode = (v) => {
    const next = typeof v === "function" ? v(throwModeRef.current) : v;
    throwModeRef.current = next;
    _setThrowMode(next);
    if (next === null && floorThrowReturnRef.current) {
      const restore = floorThrowReturnRef.current;
      floorThrowReturnRef.current = null;
      restore();
    }
  };
  /* ── modal state (mutually exclusive) via useReducer ── */
  const [modal, _dispatchModal] = useReducer(modalReducer, MODAL_INIT);
  const modalTypeRef = useRef(null);
  modalTypeRef.current = modal.type;
  const dispatchModal = (action) => {
    if (action?.type === "SET_MODAL") modalTypeRef.current = action.modal;
    else if (action?.type === "CLOSE_MODAL") modalTypeRef.current = null;
    _dispatchModal(action);
  };
  /* 魔法リストはゲームパッドから開閉するため、汎用モーダルの reducer と独立させる。 */
  const [spellListOpen, setSpellListOpen] = useState(false);
  const spellListModeRef = useRef(false);

  // convenience accessors
  const springMode    = modal.type === 'spring'      ? modal.data : null;
  const springMenuSel = modal.springMenuSel;
  const springPage    = modal.springPage;
  const wishMode      = modal.type === 'wish'        ? modal.data : null;
  const wishModeRef = useRef(null);
  wishModeRef.current = wishMode;
  const bigboxMode    = modal.type === 'bigbox'       ? modal.data : null;
  const bigboxMenuSel = modal.bigboxMenuSel;
  const bigboxPage    = modal.bigboxPage;
  const bigboxRef = useRef(null);
  const bigboxModeRef = useRef(null);
  bigboxModeRef.current = bigboxMode;
  const gachaMode      = modal.type === 'gacha'       ? modal.data : null;
  const gachaMenuSel   = modal.gachaMenuSel;
  const gachaRef = useRef(null);
  const gachaDrawRef = useRef(null);
  const gachaModeRef = useRef(null);
  gachaModeRef.current = gachaMode;
  const altarMode      = modal.type === 'altar'       ? modal.data : null;
  const altarMenuSel   = modal.altarMenuSel ?? 0;
  const altarRef = useRef(null);
  const priestMode     = modal.type === 'priest'      ? modal.data : null;
  const priestMenuSel  = modal.priestMenuSel ?? 0;
  const priestRef = useRef(null);
  const priestActionsRef = useRef(null);
  const merchantMode   = modal.type === 'merchant'    ? modal.data : null;
  const merchantMenuSel = modal.merchantMenuSel ?? 0;
  const merchantRef = useRef(null);
  const identifyConfirmRef = useRef(null);
  const identifyCancelRef = useRef(null);
  const spellConfirmRef = useRef(null);
  const shopActionsRef = useRef(null);
  const nicknameModeRef = useRef(null);
  const nicknameActionsRef = useRef(null);
  const [facingMode, setFacingMode] = useState(false);
  const springTargetRef = useRef(null);
  const shopMode      = modal.type === 'shop'         ? modal.data : null;
  const shopMenuSel   = modal.shopMenuSel;
  const putMode       = modal.type === 'put'          ? modal.data : null;
  const putMenuSel    = modal.putMenuSel;
  const putPage       = modal.putPage;
  const markerMode    = modal.type === 'marker'       ? modal.data : null;
  const markerMenuSel = modal.markerMenuSel;
  const markerPage    = modal.markerPage ?? 0;
  const spellListMode = spellListOpen ? true : null;
  const spellMenuSel  = modal.spellMenuSel;
  const spellPage     = modal.spellPage;
  /* null | {potIdx:number} */ const [dashMode, setDashMode] = useState(false);
  const tpSelectMode     = modal.type === 'tpSelect'     ? modal.data : null;
  const tpSelectModeRef = useRef(null);
  tpSelectModeRef.current = tpSelectMode;
  const lookMode         = modal.type === 'look'         ? modal.data : null;
  const mapMode          = modal.type === 'map';
  const floorSelectMode  = modal.type === 'floorSelect'  ? modal.data : null;
  const floorSelectModeRef = useRef(null);
  floorSelectModeRef.current = floorSelectMode;
  const identifyMode     = modal.type === 'identify'     ? modal.data : null;
  const identifyModeRef = useRef(null);
  identifyModeRef.current = identifyMode;
  const nicknameMode     = modal.type === 'nickname'     ? modal.data : null;
  nicknameModeRef.current = nicknameMode;
  const revealMode       = modal.type === 'reveal'       ? modal.data : null;
  const nicknameInput    = modal.nicknameInput;

  // setter functions (support both direct values and updater functions)
  const setSpringMode    = (v) => v ? dispatchModal({ type: 'SET_MODAL', modal: 'spring', data: v }) : dispatchModal({ type: 'CLOSE_MODAL' });
  const setSpringMenuSel = (v) => dispatchModal({ type: 'UPDATE', payload: { springMenuSel: typeof v === 'function' ? v(modal.springMenuSel) : v } });
  const setSpringPage    = (v) => dispatchModal({ type: 'UPDATE', payload: { springPage: typeof v === 'function' ? v(modal.springPage) : v } });
  const setWishMode = (v) => {
    wishModeRef.current = v;
    return v ? dispatchModal({ type: 'SET_MODAL', modal: 'wish', data: v }) : dispatchModal({ type: 'CLOSE_MODAL' });
  };
  const setBigboxMode    = (v) => v ? dispatchModal({ type: 'SET_MODAL', modal: 'bigbox', data: v }) : dispatchModal({ type: 'CLOSE_MODAL' });
  const setBigboxMenuSel = (v) => dispatchModal({ type: 'UPDATE', payload: { bigboxMenuSel: typeof v === 'function' ? v(modal.bigboxMenuSel) : v } });
  const setBigboxPage    = (v) => dispatchModal({ type: 'UPDATE', payload: { bigboxPage: typeof v === 'function' ? v(modal.bigboxPage) : v } });
  const setGachaMode     = (v) => v ? dispatchModal({ type: 'SET_MODAL', modal: 'gacha', data: v }) : dispatchModal({ type: 'CLOSE_MODAL' });
  const setGachaMenuSel  = (v) => dispatchModal({ type: 'UPDATE', payload: { gachaMenuSel: typeof v === 'function' ? v(modal.gachaMenuSel) : v } });
  const setAltarMode     = (v) => v ? dispatchModal({ type: 'SET_MODAL', modal: 'altar', data: v }) : dispatchModal({ type: 'CLOSE_MODAL' });
  const setAltarMenuSel  = (v) => dispatchModal({ type: 'UPDATE', payload: { altarMenuSel: typeof v === 'function' ? v(modal.altarMenuSel ?? 0) : v } });
  const setPriestMode    = (v) => v ? dispatchModal({ type: 'SET_MODAL', modal: 'priest', data: v }) : dispatchModal({ type: 'CLOSE_MODAL' });
  const setPriestMenuSel = (v) => dispatchModal({ type: 'UPDATE', payload: { priestMenuSel: typeof v === 'function' ? v(modal.priestMenuSel ?? 0) : v } });
  const setMerchantMode  = (v) => v ? dispatchModal({ type: 'SET_MODAL', modal: 'merchant', data: v }) : dispatchModal({ type: 'CLOSE_MODAL' });
  const setMerchantMenuSel = (v) => dispatchModal({ type: 'UPDATE', payload: { merchantMenuSel: typeof v === 'function' ? v(modal.merchantMenuSel ?? 0) : v } });
  const shopModeRef = useRef(null); /* React再レンダリング前でも同期参照できるよう維持 */
  shopModeRef.current = shopMode;
  const setShopMode = (v) => {
    shopModeRef.current = v || null; /* ref を即時更新（stale closure 防止） */
    v ? dispatchModal({ type: 'SET_MODAL', modal: 'shop', data: v }) : dispatchModal({ type: 'CLOSE_MODAL' });
  };
  const setShopMenuSel   = (v) => dispatchModal({ type: 'UPDATE', payload: { shopMenuSel: typeof v === 'function' ? v(modal.shopMenuSel) : v } });
  const openShopTrade = (shop, player, dungeon) => {
    if (!shop) return null;
    const inShop = !!shop.room && player.x >= shop.room.x && player.x < shop.room.x + shop.room.w &&
      player.y >= shop.room.y && player.y < shop.room.y + shop.room.h;
    const hasFloorSellItems = !!shop.room && (dungeon.items || []).some(item =>
      !item.shopPrice && item.x >= shop.room.x && item.x < shop.room.x + shop.room.w &&
      item.y >= shop.room.y && item.y < shop.room.y + shop.room.h,
    );
    const inventory = player.inventory || [];
    const hasInventorySellItems = inShop && inventory.some(item => item.type !== "gold" && !item.shopPrice);
    const hasInventoryUnpaidItems = inventory.some(item => item.shopPrice && (!item._shopId || item._shopId === shop.id));
    const hasIdentifyTargets = inventory.some((item, index) =>
      isScrollTargetCandidate({ mode: "identify" }, item, index, gs.ident),
    );
    const mode = hasFloorSellItems || hasInventorySellItems
      ? "sell"
      : hasInventoryUnpaidItems || (shop.unpaidTotal || 0) > 0 ? "buy"
      : hasIdentifyTargets ? "browse" : null;
    setShopMode(mode);
    if (!mode) return null;
    setShopMenuSel(0);
    return mode;
  };
  const setPutMode       = (v) => v ? dispatchModal({ type: 'SET_MODAL', modal: 'put', data: v }) : dispatchModal({ type: 'CLOSE_MODAL' });
  const setPutMenuSel    = (v) => dispatchModal({ type: 'UPDATE', payload: { putMenuSel: typeof v === 'function' ? v(modal.putMenuSel) : v } });
  const setPutPage       = (v) => dispatchModal({ type: 'UPDATE', payload: { putPage: typeof v === 'function' ? v(modal.putPage) : v } });
  const setMarkerMode    = (v) => v ? dispatchModal({ type: 'SET_MODAL', modal: 'marker', data: v }) : dispatchModal({ type: 'CLOSE_MODAL' });
  const setMarkerMenuSel = (v) => dispatchModal({ type: 'UPDATE', payload: { markerMenuSel: typeof v === 'function' ? v(modal.markerMenuSel) : v } });
  const setMarkerPage    = (v) => dispatchModal({ type: 'UPDATE', payload: { markerPage: typeof v === 'function' ? v(modal.markerPage ?? 0) : v } });
  const setSpellListMode = (v) => {
    const next = !!(typeof v === 'function' ? v(spellListModeRef.current) : v);
    spellListModeRef.current = !!next;
    setSpellListOpen(next);
    if (next) dispatchModal({ type: 'CLOSE_MODAL' });
  };
  const setSpellMenuSel  = (v) => dispatchModal({ type: 'UPDATE', payload: { spellMenuSel: typeof v === 'function' ? v(modal.spellMenuSel ?? 0) : v } });
  const setSpellPage     = (v) => dispatchModal({ type: 'UPDATE', payload: { spellPage: typeof v === 'function' ? v(modal.spellPage ?? 0) : v } });
  const setTpSelectMode  = (v) => v ? dispatchModal({ type: 'SET_MODAL', modal: 'tpSelect', data: v }) : dispatchModal({ type: 'CLOSE_MODAL' });
  const setLookMode      = (v) => v ? dispatchModal({ type: 'SET_MODAL', modal: 'look', data: v }) : dispatchModal({ type: 'CLOSE_MODAL' });
  const setMapMode       = (v) => v ? dispatchModal({ type: 'SET_MODAL', modal: 'map', data: true }) : dispatchModal({ type: 'CLOSE_MODAL' });
  const setFloorSelectMode = (v) => v ? dispatchModal({ type: 'SET_MODAL', modal: 'floorSelect', data: v }) : dispatchModal({ type: 'CLOSE_MODAL' });
  const setIdentifyMode = (v) => {
    if (!v || modalTypeRef.current !== "identify") identifyCancelRef.current = null;
    return v ? dispatchModal({ type: 'SET_MODAL', modal: 'identify', data: v }) : dispatchModal({ type: 'CLOSE_MODAL' });
  };
  const setNicknameMode  = (v) => v ? dispatchModal({ type: 'SET_MODAL', modal: 'nickname', data: v }) : dispatchModal({ type: 'CLOSE_MODAL' });
  const debugSpellMode   = modal.type === 'debugSpell'   ? modal.data : null;
  const setDebugSpellMode = (v) => v ? dispatchModal({ type: 'SET_MODAL', modal: 'debugSpell', data: v }) : dispatchModal({ type: 'CLOSE_MODAL' });
  const debugSpellMenuSel = modal.debugSpellMenuSel ?? 0;
  const setDebugSpellMenuSel = (v) => dispatchModal({ type: 'UPDATE', payload: { debugSpellMenuSel: typeof v === 'function' ? v(modal.debugSpellMenuSel ?? 0) : v } });
  const debugSpellModeRef = useRef(null);
  debugSpellModeRef.current = debugSpellMode;
  const setRevealMode    = (v) => v ? dispatchModal({ type: 'SET_MODAL', modal: 'reveal', data: v }) : dispatchModal({ type: 'CLOSE_MODAL' });
  const setNicknameInput = (v) => dispatchModal({ type: 'UPDATE', payload: { nicknameInput: typeof v === 'function' ? v(modal.nicknameInput) : v } });
  /* mobile dash toggle */ const [dead, setDead] = useState(false);
  const [msgLogMode, setMsgLogMode] = useState(false);
  const msgLogModeRef = useRef(false);
  msgLogModeRef.current = msgLogMode;
  const [msgLogScrollTop, setMsgLogScrollTop] = useState(0);
  const msgsRef = useRef(msgs);
  msgsRef.current = msgs;
  const [gameOverResult, setGameOverResult] = useState(null);
  const [showScores, setShowScores] = useState(false);
  const [gamepadRbHeld, setGamepadRbHeld] = useState(false);
  const [gameOverSel, setGameOverSel] = useState(0);
  const [gameOverView, setGameOverView] = useState(null);
  const [gameOverPortrait, setGameOverPortrait] = useState(null);
  const gameOverInventoryRef = useRef(null);
  const [showEnding, setShowEnding] = useState(false);
  const [endingResult, setEndingResult] = useState(null);
  const [endingPortrait, setEndingPortrait] = useState(null);
  const [endingSel, setEndingSel] = useState(0);
  const [endingView, setEndingView] = useState(null);
  const [showSign, setShowSign] = useState(null);
  const [miniTip, setMiniTip] = useState(null);
  const [mobile, setMobile] = useState(false);
  const [coarsePointer, setCoarsePointer] = useState(false);
  const showPad = shouldShowTouchPad(mobile, coarsePointer);
  /* 罠探る長押し連続実行の停止判定（足踏み waitHold と同じ規則） */
  const trapHoldRef = useRef(createWaitHoldState());
  const [ctLoaded, setCtLoaded] = useState(0);
  const [showTileEditor, setShowTileEditor] = useState(false);
  const showTileEditorRef = useRef(false);
  showTileEditorRef.current = showTileEditor;
  const [showSettings, setShowSettings] = useState(false);
  const [showSound, setShowSound] = useState(false);
  const showSoundRef = useRef(false);
  showSoundRef.current = showSound;
  const showSettingsRef = useRef(false);
  showSettingsRef.current = showSettings;
  const showScoresRef = useRef(false);
  showScoresRef.current = showScores;
  const [exitHubConfirm, setExitHubConfirm] = useState(false);
  const [exitHubSel, setExitHubSel] = useState(0);
  const exitHubConfirmRef = useRef(false);
  exitHubConfirmRef.current = exitHubConfirm;
  const [currentTileset, setCurrentTileset] = useState(() => readPreference('roguelike_tileset', 'default') || 'default');
  const [desktopVW, setDesktopVW] = useState(readDesktopViewportWidth);
  const [landscape, setLandscape] = useState(false);
  const [portraitSrc, setPortraitSrc] = useState(null);

  /* フロア変更・ゲームオーバー・クリア・モンスターハウス状態に応じたBGM自動更新 */
  useEffect(() => {
    if (gs) {
      updateDungeonBgm(gs, { gameOver: dead, gameClear: showEnding });
    }
  }, [gs, dead, showEnding]);
  useEffect(() => () => stopBgm(), []);
  const loadCustomTile = (idx, file) => {
    const r = new FileReader();
    r.onload = (e) => {
      const d = e.target.result;
      const img = new Image();
      img.onload = () => {
        customTileImages[idx] = img;
        setCtLoaded((c) => c + 1);
      };
      img.src = d;
      const name = TILE_NAMES[idx];
      if (name) {
        fetch("/api/save-tile", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, data: d }),
        }).catch(() => {});
      }
      saveImage(`roguelike_tile_${idx}`, d).catch(() => {});
    };
    r.readAsDataURL(file);
  };
  const clearCustomTile = (idx) => {
    delete customTileImages[idx];
    setCtLoaded((c) => c + 1);
    const name = TILE_NAMES[idx];
    if (name) {
      fetch("/api/delete-tile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      }).catch(() => {});
    }
    deleteImage(`roguelike_tile_${idx}`).catch(() => {});
  };

  /* ===== タイルセット一括読み込み ===== */
  const loadTileset = useCallback(async (name) => {
    /* ベースとして生成タイルをリセット */
    clearCustomTileImages();
    const gen = generateTileImages();
    for (const [idx, canvas] of Object.entries(gen)) {
      customTileImages[parseInt(idx)] = canvas;
    }

    const loadPublicNamedTiles = (ids) => Promise.all(ids.map((id) => new Promise((res) => {
      const tileName = TILE_NAMES[id];
      if (!tileName) { res(); return; }
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width; canvas.height = img.height;
        canvas.getContext('2d').drawImage(img, 0, 0);
        customTileImages[id] = canvas;
        res();
      };
      img.onerror = () => res();
      img.src = `${TILES_URL}${tileName}.png?v=${SHARED_FIXTURE_ASSET_VERSION}`;
    })));

    if (name === 'default') {
      /* デフォルトの手続き描画でも、共通タイル画像を使う。 */
      await Promise.all([...SHARED_TILE_OVERRIDE_IDS].map((id) => new Promise((res) => {
        const tileName = TILE_NAMES[id];
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          canvas.width = img.width; canvas.height = img.height;
          canvas.getContext('2d').drawImage(img, 0, 0);
          customTileImages[id] = canvas;
          res();
        };
        img.onerror = () => res();
        img.src = `${TILES_URL}${tileName}.png?v=${SHARED_FIXTURE_ASSET_VERSION}`;
      })));
      await loadPublicNamedTiles([...PUBLIC_TRAP_TILE_IDS, ...PUBLIC_SPECIAL_PROJECTILE_TILE_IDS]);
      setCurrentTileset('default');
      writePreference('roguelike_tileset', 'default');
      setCtLoaded(c => c + 1);
      return;
    }

    /* 事前切り出し済みスプライトを個別ファイルとして読み込む（全タイルID対応） */
    const uniqueIds = [...new Set([
      ...Object.keys(TILE_NAMES).map(Number),
      ...Object.keys(MONSTER_SHEET_MAP).map(Number),
      ...Object.keys(PLAYER_SHEET_MAP).map(Number),
    ])];
    const loadedIds = new Set();

    const _loadTile = (id) => new Promise((res) => {
      /* mon1のtile 42はpenSpriteMapで別途上書きするのでスキップ */
      if (name === 'mon1' && id === 42) { res(); return; }
      /* 店主・警備員・祭壇・宝物庫・石／氷系飛び道具は共通画像を優先する。 */
      const commonPath = TILE_NAMES[id] ? `${TILES_URL}${TILE_NAMES[id]}.png?v=${SHARED_FIXTURE_ASSET_VERSION}` : null;
      /* 風穴（mon1）とガチャマシーンはプリセット側に画像がないため共通画像だけを読む。
         DawnLikeの風穴は従来どおりキャンバス矢印表示なので読み込まない。 */
      if (name === 'dawnlike' && VENT_TILE_IDS.has(id)) { res(); return; }
      const paths = SHARED_TILE_OVERRIDE_IDS.has(id) && commonPath
        ? [commonPath, `${TILES_URL}sprites/${name}/tile_${id}.png?v=${SHARED_FIXTURE_ASSET_VERSION}`]
        : (((name === 'mon1' && VENT_TILE_IDS.has(id)) || id === 118) && commonPath)
          ? [commonPath]
          : [`${TILES_URL}sprites/${name}/tile_${id}.png?v=${SHARED_FIXTURE_ASSET_VERSION}`];
      if (name === 'dawnlike' && commonPath && id !== 118) {
        paths.push(commonPath);
      }
      const tryPath = (pathIndex) => {
        if (pathIndex >= paths.length) { res(); return; }
        const img = new Image();
        const canvas = document.createElement('canvas');
        img.onload = () => {
          canvas.width = img.width; canvas.height = img.height;
          canvas.getContext('2d').drawImage(img, 0, 0);
          customTileImages[id] = canvas;
          loadedIds.add(id);
          res();
        };
        img.onerror = () => tryPath(pathIndex + 1);
        img.src = paths[pathIndex];
      };
      tryPath(0);
    });

    try {
      await Promise.all(uniqueIds.map(_loadTile));
      if (name === 'mon1') {
        const monTiles = [...new Set(MONS.map(m => m.tile).filter(Boolean))];
        const lvLoaders = [];
        for (const tid of monTiles) {
          if (DEDICATED_LEVEL_TILE_IDS.has(tid)) continue;
          for (const lv of [2, 3]) {
            lvLoaders.push(new Promise((res) => {
              const key = `${tid}_lv${lv}`;
              const img = new Image();
              img.onload = () => {
                const canvas = document.createElement('canvas');
                canvas.width = img.width; canvas.height = img.height;
                canvas.getContext('2d').drawImage(img, 0, 0);
                customTileImages[key] = canvas;
                res();
              };
              img.onerror = () => res();
              img.src = `${TILES_URL}sprites/mon1/tile_${tid}_lv${lv}.png?v=${SHARED_FIXTURE_ASSET_VERSION}`;
            }));
          }
        }
        await Promise.all(lvLoaders);
      }
      if (name === 'dawnlike') {
        for (const [rawId, fallbackId] of Object.entries(DAWNLIKE_FALLBACKS)) {
          const id = Number(rawId);
          if (!loadedIds.has(id) && customTileImages[fallbackId]) {
            customTileImages[id] = customTileImages[fallbackId];
          }
        }
      }
      if (!customTileImages[234] && customTileImages[147]) customTileImages[234] = customTileImages[147];
      if (!customTileImages[235] && customTileImages[147]) customTileImages[235] = customTileImages[147];
      if (!customTileImages[236] && customTileImages[165]) customTileImages[236] = customTileImages[165];
      /* スタイル3(mon1)は専用のtile_210〜216を優先し、
       * DawnLike／デフォルトだけpublic/tilesの16pxマップアイコンを使う。 */
      if (name !== 'mon1') await loadPublicNamedTiles([...PUBLIC_TRAP_TILE_IDS, ...PUBLIC_SPECIAL_PROJECTILE_TILE_IDS]);
      setCurrentTileset(name);
      writePreference('roguelike_tileset', name);
      setCtLoaded(c => c + 1);
    } catch (e) {
      console.error('Tileset load failed:', e);
      setCtLoaded(c => c + 1);
    }
  }, []);

  /* mon1タイルセット使用時、全9種のペンスプライトを customTileImages[2001..2009] にロード */
  useEffect(() => {
    if (currentTileset !== 'mon1') return;
    PEN_ITEM_ASSET_NAMES.forEach((name, i) => {
      const img = new Image();
      const idx = 2001 + i;
      img.onload = () => { customTileImages[idx] = img; setCtLoaded(c => c + 1); };
      img.src = `${TILES_URL}items/${name}.png?v=${SHARED_FIXTURE_ASSET_VERSION}`;
    });
    /* 薬スプライト25種を customTileImages[3001..3025] にロード */
    POTION_ITEM_ASSET_NAMES.forEach((name, i) => {
      const img = new Image();
      const idx = 3001 + i;
      img.onload = () => { customTileImages[idx] = img; setCtLoaded(c => c + 1); };
      img.src = `${TILES_URL}items/${name}.png?v=${SHARED_FIXTURE_ASSET_VERSION}`;
    });
  }, [currentTileset]);

  const portraitControlsRef = useRef(null);
  const loadPortrait = (file) => {
    const r = new FileReader();
    r.onload = (e) => {
      const d = e.target.result;
      setPortraitSrc(d);
      portraitControlsRef.current?.pauseDynamic();
      fetch("/api/save-portrait", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ data: d }),
      }).catch(() => {});
      saveImage("roguelike_portrait", d).catch(() => {});
    };
    r.readAsDataURL(file);
  };
  const clearPortrait = () => {
    fetch("/api/delete-portrait", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    }).catch(() => {});
    deleteImage("roguelike_portrait").catch(() => {});
    portraitControlsRef.current?.resumeDynamic();
  };
  const ref = useRef(null),
    sr = useRef(null),
    msgRef = useRef(null),
    execRef = useRef(null),
    invActRef = useRef(null),
    doMarkerWriteRef = useRef(null);
  const canvasRef = useRef(null);
  const miniTipRef = useRef(null);
  const miniTipQueueRef = useRef([]);
  const seenMiniTipsRef = useRef(new Set(seenMiniTips));
  useEffect(() => {
    for (const key of seenMiniTips) seenMiniTipsRef.current.add(key);
  }, [seenMiniTips]);
  const showFirstEncounterTip = useCallback((key) => {
    const dungeonType = sr.current?.dungeonType || dungeonConfig?.dungeonType;
    const tip = getFirstEncounterTip(key, dungeonType, seenMiniTipsRef.current);
    if (!tip) return false;
    seenMiniTipsRef.current.add(key);
    onMiniTipSeen?.(key);
    if (miniTipRef.current) miniTipQueueRef.current.push(tip);
    else {
      miniTipRef.current = tip;
      setMiniTip(tip);
    }
    return true;
  }, [dungeonConfig?.dungeonType, onMiniTipSeen]);
  const closeMiniTip = useCallback(() => {
    const next = miniTipQueueRef.current.shift() || null;
    miniTipRef.current = next;
    setMiniTip(next);
  }, []);
  const maybeTipForItem = useCallback((item) => {
    for (const key of getFirstEncounterPickupTipKeys(item, sr.current?.ident, sr.current?.allBcKnown)) {
      showFirstEncounterTip(key);
    }
  }, [showFirstEncounterTip]);
  const triggerMonsterHouseWithTip = useCallback((dg, p, ml) => {
    const pendingRoom = dg?.monsterHouseRoom;
    const hadDormantMonsters = dg?.monsters?.some((monster) => monster.dormantHouse);
    triggerMonsterHouse(dg, p, ml);
    if (pendingRoom && hadDormantMonsters && !dg.monsterHouseRoom) showFirstEncounterTip("monster_house");
  }, [showFirstEncounterTip]);
  useEffect(() => {
    const newMessages = newMiniTipMessagesRef.current.splice(0);
    for (const key of getFirstEncounterMessageTipKeys(newMessages)) showFirstEncounterTip(key);
  }, [msgs, showFirstEncounterTip]);
  useEffect(() => {
    if (!gs?.player || !gs?.dungeon) return;
    const { player: p, dungeon: dg } = gs;
    const keys = getFirstEncounterStateTipKeys(gs, {
      isDeepWater: dg.map?.[p.y]?.[p.x] === T.WATER,
    });
    /* 1ターンに新しい状況解説は1件まで。残りは次の状態更新時に判定する。 */
    for (const key of keys) {
      if (showFirstEncounterTip(key)) break;
    }
  }, [gs, showFirstEncounterTip]);
  useEffect(() => {
    const mq = window.matchMedia("(pointer: coarse)");
    const c = () => {
      setMobile(Math.min(window.innerWidth, window.innerHeight) < 700);
      setLandscape(window.innerWidth > window.innerHeight);
      setCoarsePointer(mq.matches);
    };
    c();
    window.addEventListener("resize", c);
    if (mq.addEventListener) mq.addEventListener("change", c);
    else if (mq.addListener) mq.addListener(c);
    return () => {
      window.removeEventListener("resize", c);
      if (mq.removeEventListener) mq.removeEventListener("change", c);
      else if (mq.removeListener) mq.removeListener(c);
    };
  }, []);
  /* Generate procedural pixel art as default tiles, then override with saved tileset or custom PNGs */
  useEffect(() => {
    const _savedTileset = readPreference('roguelike_tileset', 'default') || 'default';
    if (_savedTileset !== 'default') {
      /* 保存されたプリセットタイルセットを復元 */
      loadTileset(_savedTileset);
      return;
    }
    clearCustomTileImages();
    /* Phase 1: Fill with generated pixel art */
    const generated = generateTileImages();
    for (const [idx, canvas] of Object.entries(generated)) {
      customTileImages[idx] = canvas;
    }
    setCtLoaded((c) => c + 1);
    /* Phase 2: Try loading custom PNGs (overrides generated art) */
    Object.entries(TILE_NAMES).forEach(([idx, name]) => {
      const iidx = parseInt(idx);
      /* スタイル1は風穴をキャンバス矢印で表示する */
      if (VENT_TILE_IDS.has(iidx)) return;
      const img = new Image();
      img.onload = () => {
        customTileImages[iidx] = img;
        setCtLoaded((c) => c + 1);
      };
      img.onerror = () => {
        loadImage(`roguelike_tile_${idx}`).then((saved) => {
          if (saved) {
            const i2 = new Image();
            i2.onload = () => {
              customTileImages[iidx] = i2;
              setCtLoaded((c) => c + 1);
            };
            i2.src = saved;
          }
        });
      };
      img.src = SHARED_TILE_OVERRIDE_IDS.has(iidx)
        ? `${TILES_URL}${name}.png?v=${SHARED_FIXTURE_ASSET_VERSION}`
        : `${TILES_URL}${name}.png?v=${SHARED_FIXTURE_ASSET_VERSION}`;
    });
  }, []);
  const init = useCallback(() => {
    saveStoppedRef.current = false;
    saveFailedRef.current = false;
    setDead(false);
    setGameOverResult(null);
    setGameOverView(null);
    setGameOverPortrait(null);
    setShowEnding(false);
    setEndingResult(null);
    setEndingPortrait(null);
    setEndingSel(0);
    setEndingView(null);
    setMsgs(["冒険が始まった！"]);
    setShowInv(false);
    setSelIdx(null);
    setShowDesc(null);
    setThrowMode(null);
    setSpringMode(null);
    setAltarMode(null);
    setPriestMode(null);
    priestRef.current = null;
    setMerchantMode(null);
    setBigboxMode(null);
    bigboxRef.current = null;
    setBigboxMenuSel(0);
    setBigboxPage(0);
    setPutMode(null);
    setDashMode(false);
    resetDiscoveries();
    /* 持ち込みは最初の開始時だけ有効。再挑戦では再支給しない。 */
    const _carryIn = !carryInConsumedRef.current;
    carryInConsumedRef.current = true;
    /* 新しい冒険ではタイマーを0から計り直す（再挑戦時に前周回の凍結を引き継がない）。 */
    runTimerRef.current?.reset?.();
    /* ダンジョン生成前に好きな食べ物を食料抽選へ反映 */
    setFavoriteFoodBase(favoriteFood);
    const startDepth = dungeonConfig?.startDepth || 1;
    const _initDt = dungeonConfig?.dungeonType || "beginner";
    const _initMobile = Math.min(window.innerWidth, window.innerHeight) < 700;
    const d = _initDt === "debug"
      ? genDebugDungeon()
      : _initDt === "tutorial"
      ? genTutorialFloor(startDepth, { mobile: _initMobile })
      : genDungeon(startDepth - 1, _initDt);
    /* 最下層の場合は下り階段を消して目標アイテムを配置 */
    const _initMaxD = dungeonConfig?.maxFloors ?? null;
    if (_initMaxD !== null && startDepth >= _initMaxD && _initDt !== "debug") {
      prepareLastFloor(d, _initDt);
    }
    if (_initDt !== "tutorial") d.nextSpawnTurn = 30;
    const p = {
      x: d.stairUp.x,
      y: d.stairUp.y,
      hp: dungeonConfig?.dungeonType === "debug" ? 200 : 30,
      maxHp: dungeonConfig?.dungeonType === "debug" ? 200 : 30,
      mp: dungeonConfig?.dungeonType === "debug" ? 200 : 20,
      maxMp: dungeonConfig?.dungeonType === "debug" ? 200 : 20,
      mpSealTurns: 0,
      atk: 5,
      def: 0,
      level: 1,
      exp: 0,
      nextExp: 10,
      hunger: 100,
      maxHunger: 100,
      gold: _carryIn ? (dungeonConfig?.startGold || 0) : 0,
      depth: startDepth,
      weapon: null,
      armor: null,
      arrow: null,
      inventory: [],
      spells: initialDungeonSpells(_initDt),
      spellLevels: initialDungeonSpellLevels(),
      turns: 0,
      sleepTurns: 0,
      sleepInterruptedTurns: 0,
      paralyzeTurns: 0,
      frozenTurns: 0,
      petrifiedTurns: 0,
      hypnosisPending: 0,
      slowTurns: 0,
      slowSkip: false,
      hasteTurns: 0,
      hasteUsed: false,
      actionTime: 0,
      confusedTurns: 0,
      drunkTurns: 0,
      drunkenTurns: 0,
      poisoned: false,
      poisonedTurns: 0,
      poisonAtkLoss: 0,
      sealedTurns: 0,
      attackSealTurns: 0,
      magicPowerAtkTurns: 0,
      magicPowerAtkBonus: 0,
      magicGuardDefTurns: 0,
      magicGuardDefBonus: 0,
      magicReflectTurns: 0,
      magicRegenTurns: 0,
      magicRegenBonus: 0,
      fireExplosionNullTurns: 0,
      iceCreamFireResTurns: 0,
      invisibleTurns: 0,
      potConfinedTurns: 0,
      wallWalkTurns: 0,
      _wallSuffocationDamage: false,
      reverseTurns: 0,
      rings: [],
      maxInventory: dungeonConfig?.dungeonType === "debug" ? 100 : 30,
      facing: { dx: 0, dy: 1 },
      isThief: false,
      deathCause: "不明の原因により",
      playerName: playerName || "",
    };
    setActivePlayerName(p.playerName);
    installPlayerHpReverseHook(p);
    if (_carryIn && dungeonConfig?.startInventory?.length) {
      const _cloneCarryItem = (item) => {
        if (!item || typeof item !== "object") return item;
        const cloned = { ...item };
        if (cloned._hitokuibako) cloned._hitokuibako = { ...cloned._hitokuibako };
        if (Array.isArray(cloned.contents)) cloned.contents = cloned.contents.map(_cloneCarryItem);
        return cloned;
      };
      for (const it of dungeonConfig.startInventory) {
        if (p.inventory.length < (p.maxInventory || 100)) {
          const copy = { ..._cloneCarryItem(it), id: uid() };
          /* 持ち込んだ宝石は「1階で手に入れた扱い」（売値の距離起点を1階にする） */
          if (copy.type === "gem") copy.originDepth = 1;
          if (it.type === "pot") {
            copy.contents = (copy.contents || []).map((c) => (c?.type === "gem" ? { ...c, originDepth: 1 } : c));
            copy.confinedMonsters = [...(it.confinedMonsters || [])];
          }
          p.inventory.push(copy);
        }
      }
    }
    /* 空き枠がある場合のみ先頭に初期食料を入れる（30個持参時は持参品を優先） */
    if (p.inventory.length < (p.maxInventory || 30)) {
      p.inventory.unshift(makeStarterFoodItem(favoriteFood));
    }
    /* 持ち込み装備を優先して自動装備。装備品がなければ短剣・革の鎧を補給する。 */
    grantDungeonStarterGear(p);
    p.inventory.forEach(markCarryInItemKnown);
    [p.weapon, p.armor, p.arrow, ...(p.rings || [])].forEach(markCarryInItemKnown);
    /* 持ち込み品・補給装備も、この冒険で手に入った個体として記録する。 */
    p.inventory.forEach(trackItem);
    refreshFOV(d, p);
    applyVisibilityOverrides(d, p, { findRoom, inMagicSealRoom });
    const _dt = dungeonConfig?.dungeonType || "beginner";
    const _allIdentKeys = (_dt === "debug" || _dt === "beginner")
      ? new Set([
          ...[...ITEMS, ...WANDS, WATER_BOTTLE].map(getIdentKey).filter(Boolean),
          ...POTS.map(pot => `o:${pot.potEffect}`),
          ...SPELLBOOKS.filter(sb => sb.spell).map(sb => `b:${sb.spell}`),
          ...RINGS.map(r => `r:${r.effect}`),
        ])
      : new Set();
    const _allBcKnown = _dt === "debug" || _dt === "beginner";
    setDungeonAllBcKnown(d, _allBcKnown);
    const _initialIdentifiedBigboxes = new Set(
      (d.bigboxes || []).filter(bb => bb.revealed === true).map(bb => bb.kind).filter(Boolean),
    );
    if (_allBcKnown) {
      p.inventory.forEach(it => { it.fullIdent = true; it.bcKnown = true; });
    } else {
      d.bigboxes?.forEach(bb => { bb.revealed = false; });
    }
    const _identifiedBigboxes = _initialIdentifiedBigboxes;
    const _penEffects = [...new Set(ITEMS.filter(i => i.type === 'pen').map(i => i.effect))];
    const _penSpriteMap = Object.fromEntries(_penEffects.map(e => [e, Math.floor(Math.random() * 9) + 1]));
    const _potEffects = [...new Set(ITEMS.filter(i => i.type === 'potion').map(i => i.effect))];
    const _potSpriteMap = Object.fromEntries(_potEffects.map(e => [e, Math.floor(Math.random() * 25) + 1]));
    const s = { player: p, dungeon: d, floors: {}, ident: _allIdentKeys, identifiedBigboxes: _identifiedBigboxes, fakeNames: generateFakeNames([...ITEMS, ...WANDS], POTS, SPELLBOOKS, RINGS), bbFakeNames: generateBbFakeNames(), nicknames: {}, isDebugRun: _dt === "debug", dungeonType: _dt, maxDepth: dungeonConfig?.maxFloors ?? null, maxReachedFloor: p.depth || startDepth || 1, allBcKnown: _allBcKnown, relicGuardianSpawnCount: 0, floorTurns: 0, penSpriteMap: _penSpriteMap, potionSpriteMap: _potSpriteMap };
    syncSpawnFloorMeta(s, d);
    sr.current = s;
    setGs(s);
    if (_dt === "tutorial" && startDepth === 1) {
      const _tutSign = d.items.find(it => it.type === "sign");
      if (_tutSign) setTimeout(() => setShowSign(_tutSign), 50);
    }
    ref.current?.focus();
  }, []);
  /* 再開データがある場合はinitの代わりにresumeStateを復元 */
  const initOrResume = useCallback(() => {
    if (resumeState) {
      /* 中断セーブは既に持ち込みを消費した冒険。再開後の再挑戦で再支給しない。 */
      carryInConsumedRef.current = true;
      setDead(false);
      setGameOverResult(null);
      setGameOverView(null);
      setGameOverPortrait(null);
      setShowEnding(false);
      setEndingResult(null);
      setEndingPortrait(null);
      setEndingSel(0);
      setEndingView(null);
      setShowInv(false);
      setSelIdx(null);
      setShowDesc(null);
      setThrowMode(null);
      setSpringMode(null);
      setAltarMode(null);
      setPriestMode(null);
      priestRef.current = null;
      setMerchantMode(null);
      setBigboxMode(null);
      bigboxRef.current = null;
      setBigboxMenuSel(0);
      setBigboxPage(0);
      setPutMode(null);
      setDashMode(false);
      /* DiscoveryTracker に前回の発見データを復元 */
      restoreDiscoveries(resumeState.discoveries);
      const _resumePlayer = resumeState.player;
    const _markResumeHitokuRolled = (it) => { if (!it) return; it._hitokuRolled = true; (it.contents || []).forEach(_markResumeHitokuRolled); };
      (_resumePlayer.inventory || []).forEach(_markResumeHitokuRolled);
      [_resumePlayer.weapon, _resumePlayer.armor, _resumePlayer.arrow, ...(_resumePlayer.rings || [])].forEach(_markResumeHitokuRolled);
      delete _resumePlayer.priestServiceCount;
      if (resumeState.dungeonType === "debug") {
        const _debugItemSpells = ["debug_get_blessed_item", "debug_get_cursed_item", "debug_goto_special"];
        _resumePlayer.spells = [...new Set([...(Array.isArray(_resumePlayer.spells) ? _resumePlayer.spells : []), ..._debugItemSpells])];
      }
      if (playerName) _resumePlayer.playerName = playerName;
      setActivePlayerName(_resumePlayer.playerName || playerName || "");
      setFavoriteFoodBase(favoriteFood);
      const _resumeAllBcKnown = resumeState.allBcKnown ??
        (resumeState.dungeonType === "debug" || resumeState.dungeonType === "beginner");
      const _resumeDungeon = resumeState.dungeon;
      const _resumeFloors = resumeState.floors || {};
      restoreRelicGuardianBossTraits(_resumeDungeon);
      Object.values(_resumeFloors).forEach(restoreRelicGuardianBossTraits);
      ensureAltarPriests(_resumeDungeon, Math.random, _resumePlayer);
      Object.values(_resumeFloors).forEach((floor) => ensureAltarPriests(floor, Math.random));
      setDungeonAllBcKnown(_resumeDungeon, _resumeAllBcKnown);
      Object.values(_resumeFloors).forEach(floor => setDungeonAllBcKnown(floor, _resumeAllBcKnown));
      const _resumeIdentifiedBigboxes = new Set(resumeState.identifiedBigboxes || []);
      if (!resumeState.identifiedBigboxes) {
        for (const _bb of [...(_resumeDungeon.bigboxes || []), ...Object.values(_resumeFloors).flatMap(f => f.bigboxes || [])]) {
          if (_bb.revealed === true && _bb.kind) _resumeIdentifiedBigboxes.add(_bb.kind);
        }
      }
      const _savedGuardianCounts = [
        ...(_resumeDungeon.monsters || []),
        ...Object.values(_resumeFloors).flatMap((floor) => floor.monsters || []),
      ].filter((monster) => monster?.relicGuardian).map((monster) => monster.guardianSpawnCount ?? monster.guardianStage ?? 0);
      const _resumeGuardianSpawnCount = resumeState.relicGuardianSpawnCount ?? Math.max(0, ..._savedGuardianCounts);
      const rs = {
        player: _resumePlayer,
        dungeon: _resumeDungeon,
        floors: _resumeFloors,
        ident: resumeState.ident,
        identifiedBigboxes: _resumeIdentifiedBigboxes,
        fakeNames: ensureFakeNames(resumeState.fakeNames),
        bbFakeNames: resumeState.bbFakeNames,
        nicknames: resumeState.nicknames || {},
        isDebugRun: resumeState.isDebugRun,
        dungeonType: resumeState.dungeonType,
        maxDepth: resumeState.maxDepth,
        maxReachedFloor: resumeState.maxReachedFloor ?? null,
        allBcKnown: _resumeAllBcKnown,
        relicGuardianSpawnCount: _resumeGuardianSpawnCount,
        _flockStalkerActive: !!resumeState._flockStalkerActive,
        _flockStalkerSnapshot: resumeState._flockStalkerSnapshot || null,
        _abyssTomeAcquired: !!resumeState._abyssTomeAcquired,
        _portalDrawCount: resumeState._portalDrawCount || 0,
        floorTurns: resumeState.floorTurns || 0,
        runActiveMs: resumeState.runActiveMs || 0,
        penSpriteMap: resumeState.penSpriteMap || Object.fromEntries([...new Set(ITEMS.filter(i => i.type === 'pen').map(i => i.effect))].map(e => [e, Math.floor(Math.random() * 9) + 1])),
        potionSpriteMap: resumeState.potionSpriteMap || Object.fromEntries([...new Set(ITEMS.filter(i => i.type === 'potion').map(i => i.effect))].map(e => [e, Math.floor(Math.random() * 25) + 1])),
      };
      /* 旧セーブには個体の計上印がないため、再開時の所持品を一度だけ補完する。 */
      rs.player.inventory?.forEach(trackItem);
      refreshFOV(rs.dungeon, rs.player);
      applyVisibilityOverrides(rs.dungeon, rs.player, { findRoom, inMagicSealRoom });
      syncSpawnFloorMeta(rs, rs.dungeon);
      sr.current = rs;
      setGs(rs);
      const restoredMessages = applyMessageUpdate([], resumeState.msgs || [{ text: "冒険を再開した。", turn: 0 }], rs.floorTurns);
      messageSoundObserverRef.current(restoredMessages, { reset: true, state: rs });
      skipNextMessageSoundObservationRef.current = true;
      setMsgs(restoredMessages);
      ref.current?.focus();
    } else {
      init();
    }
  }, []);
  useEffect(initOrResume, [initOrResume]);

  /* ── 探索実時間タイマー（タブ非表示中は停止・中断セーブで継続） ── */
  useEffect(() => {
    const initial = resumeState ? (resumeState.runActiveMs || 0) : 0;
    const timer = createRunTimer(initial);
    runTimerRef.current = timer;
    const detach = timer.attach();
    return () => {
      detach();
      if (runTimerRef.current === timer) runTimerRef.current = null;
    };
  }, []);

  /* ── 自動セーブ: ゲーム状態が変わるたびに中断セーブを更新 ── */
  useEffect(() => {
    if (!gs || dead || showEnding || saveStoppedRef.current) return;
    // 対象・方向を選ぶ間だけ所持品へ移した道具は、中断セーブに書き込まない。
    if ((modalTypeRef.current === "identify" && identifyCancelRef.current) || floorThrowReturnRef.current) return;
    if (potReturnRef.current && sr.current.player.inventory.includes(potReturnRef.current.item)) return;
    if (sr.current && runTimerRef.current) {
      sr.current.runActiveMs = runTimerRef.current.getElapsedMs();
    }
    let active = true;
    saveGameState(sr.current, msgsRef.current, dungeonConfig, getDiscoveries()).then(saved => {
      if (!active || saveStoppedRef.current) return;
      if (!saved && !saveFailedRef.current) {
        setMsgs(prev => [...prev.slice(-80), "自動セーブできません。次の行動後に再試行します。"]);
      }
      saveFailedRef.current = !saved;
    });
    return () => { active = false; };
  }, [gs, dead, showEnding, setMsgs]);
  useEffect(() => {
    if (msgRef.current) msgRef.current.scrollTop = msgRef.current.scrollHeight;
  }, [msgs]);

  const portraitControls = usePortrait({ gs, msgs, setPortraitSrc, bigboxMode, putMode });
  portraitControlsRef.current = portraitControls;
  /* ポータルの魔方陣の別フロア参照ゲッターを登録 */
  useEffect(() => {
    setPortalFloorsGetter(() => sr.current?.floors);
    setTrapIdentGetter(() => sr.current?.ident || null);
    return () => {
      setPortalFloorsGetter(() => null);
      setTrapIdentGetter(() => null);
    };
  }, []);

  /* Canvas render */
  const { renderFrame, renderFrameRef, overlaysRef, moveOffsetsRef, flyingItemsRef, gsOverrideRef } = useGameRenderer(canvasRef, gs, mobile, landscape, ctLoaded, tpSelectMode, lookMode, facingMode, desktopVW, gamepadRbHeld, showPad);
  /* gamepad RB: keep diagonal arrows painted */
  useEffect(() => {
    if (!gamepadRbHeld) return;
    let id = 0;
    const tick = () => {
      renderFrameRef.current?.();
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [gamepadRbHeld]);
  const animBusyRef = useRef(false);
  const monMovesRef = useRef([]); /* populated by endTurn for monster move animations */
  const pendingActRef = useRef(null); /* アニメーション中に入力されたアクションをバッファ */
  const actRef = useRef(null);       /* 最新の act 関数への参照（playAnim内から呼ぶため） */
  const revealModeRef = useRef(null); /* revealMode の ref（キーハンドラ内で同期クリアするため） */
  const showSignRef = useRef(null);   /* showSign の ref（act ブロック用） */

  const playAnim = useCallback(async (data) => {
    if (!data || !canvasRef.current) return;
    queueAnimationSounds(data);
    animBusyRef.current = true;
    try {
    const _easeOut = (t) => t * t * (3 - 2 * t); /* smoothstep */
    const _phase = (dur, fn) => new Promise(res => {
      let done = false;
      const finish = () => { if (!done) { done = true; res(); } };
      /* Safety: if rAF stalls (mobile throttle, tab switch), resolve via setTimeout */
      const safety = setTimeout(() => { try { fn(1, 1); } catch(_) {} finish(); }, dur + 100);
      const s = performance.now();
      const tick = (now) => {
        if (done) return;
        try {
          const raw = Math.max(0, Math.min(1, (now - s) / dur));
          fn(_easeOut(raw), raw);
          if (raw < 1) requestAnimationFrame(tick);
          else { clearTimeout(safety); finish(); }
        } catch (e) {
          console.error("Animation phase error:", e);
          clearTimeout(safety); finish();
        }
      };
      requestAnimationFrame(tick);
    });
    /* Phase 1: Player move slide (60ms) */
    if (data.playerMove) {
      await _phase(60, (t) => {
        moveOffsetsRef.current.set("player", { ...data.playerMove, progress: t });
        renderFrame();
      });
      moveOffsetsRef.current.delete("player");
    }
    /* Phase 1b: Player teleport — 消失、短い間、移動先で出現 */
    if (data.playerTeleport) {
      const _tp = data.playerTeleport;
      await _phase(120, (t) => {
        moveOffsetsRef.current.set("player", { ..._tp, progress: 0, alpha: 1 - t });
        renderFrame();
      });
      await _phase(90, () => {
        moveOffsetsRef.current.set("player", { ..._tp, progress: 0, alpha: 0 });
        renderFrame();
      });
      await _phase(140, (t) => {
        moveOffsetsRef.current.set("player", {
          fromX: _tp.toX, fromY: _tp.toY, toX: _tp.toX, toY: _tp.toY,
          progress: 1, alpha: t,
        });
        renderFrame();
      });
      moveOffsetsRef.current.delete("player");
    }
    /* プレイヤーが罠を発動したときは、ログ・立ち絵を確認できる間を作る */
    if (data.trapWait) {
      const _trapWaitDur = data.trapWait.effect === "summon_trap" ? 520 : 300;
      await _phase(_trapWaitDur, () => {
        renderFrame();
      });
    }
    /* Phase 2: Attack slash + damage popup */
    if (data.attacks?.length || data.damages?.length) {
      const dur = data.damages?.length ? 400 : 120;
      await _phase(dur, (t, raw) => {
        const ovs = [];
        if (data.attacks) for (const a of data.attacks) ovs.push({ ...a, progress: Math.min(1, raw * (dur / 120)), t: Math.min(1, t * (dur / 120)) });
        if (data.damages) for (const d of data.damages) ovs.push({ ...d, progress: raw, t });
        overlaysRef.current = ovs;
        renderFrame();
      });
    }
    /* Phase 2b: Projectile flight (200ms) */
    if (data.projectiles?.length) {
      /* 跳ね返り自分当たり：プレイヤーを旧位置に固定してから発射 */
      if (data.playerKnockback) moveOffsetsRef.current.set("player", { ...data.playerKnockback, progress: 0 });
      await _phase(200, (t, raw) => {
        overlaysRef.current = data.projectiles.map(p => ({ ...p, progress: raw, t }));
        renderFrame();
      });
      overlaysRef.current = [];
    }
    /* Phase 2b.5: Projectile bounce return (200ms) */
    if (data.projectileReturns?.length) {
      /* 跳ね返り：プレイヤーをまだ旧位置に固定（発射がなかった場合の補填もここで） */
      if (data.playerKnockback) moveOffsetsRef.current.set("player", { ...data.playerKnockback, progress: 0 });
      await _phase(200, (t, raw) => {
        overlaysRef.current = data.projectileReturns.map(p => ({ ...p, type: "projectile", progress: raw, t }));
        renderFrame();
      });
      overlaysRef.current = [];
    }
    /* Phase 2b.6: Player knockback slide — プレイヤーが吹き飛ぶ (180ms) */
    if (data.playerKnockback) {
      await _phase(180, (t) => {
        moveOffsetsRef.current.set("player", { ...data.playerKnockback, progress: t });
        renderFrame();
      });
      moveOffsetsRef.current.delete("player");
    }
    /* Phase 2c: Explosions (350ms) */
    if (data.explosions?.length) {
      await _phase(350, (t, raw) => {
        overlaysRef.current = data.explosions.map(e => ({ ...e, progress: raw, t }));
        renderFrame();
      });
      overlaysRef.current = [];
    }
    /* Phase 2d: Item fly — throw (seq=0 straight) then scatter/bounce (seq=1+ parabolic) */
    if (data.itemArcs?.length) {
      /* flyingItemsRef は act()/useEffect で既に設定済み（アイテム参照ベース）。未設定なら補填 */
      if (flyingItemsRef.current.size === 0) {
        const _refs = data.itemArcs.flat().filter(a => a.itemRef).map(a => a.itemRef);
        flyingItemsRef.current = new Set(_refs);
      }
      for (const arcBatch of data.itemArcs) {
        /* straight(投擲)は220ms、parabolic(散乱)は320msで少しゆっくり */
        const _batchDur = arcBatch.some(a => a.straight) ? 220 : 320;
        await _phase(_batchDur, (t, raw) => {
          overlaysRef.current = arcBatch.map(a => ({ ...a, progress: raw, t }));
          renderFrame();
        });
        /* バッチ完了 → 着地アイテム参照を解放して表示 */
        for (const a of arcBatch) if (a.itemRef) flyingItemsRef.current.delete(a.itemRef);
        overlaysRef.current = [];
        renderFrame();
      }
      flyingItemsRef.current = new Set();
    }
    /* Phase 2e: Splash effects — potion/pot break (500ms, after item fly) */
    if (data.splashes?.length) {
      await _phase(500, (t, raw) => {
        overlaysRef.current = data.splashes.map(s => ({ ...s, progress: raw, t }));
        renderFrame();
      });
      overlaysRef.current = [];
    }
    /* Phase 3: Monster moves — 突進は軌道が見えるよう少し長めに表示 */
    if (data.monMoves?.length) {
      const _monMoveDur = data.monMoves.some(mm => mm.charger) ? 180 : 50;
      await _phase(_monMoveDur, (t) => {
        for (const mm of data.monMoves) moveOffsetsRef.current.set("mon_" + mm.id, { ...mm, progress: t });
        renderFrame();
      });
      for (const mm of data.monMoves) moveOffsetsRef.current.delete("mon_" + mm.id);
    }
    /* Phase 4: Monster attack effects — flash then per-hit lunge+damage sequentially */
    if (data.monAttacks?.length || data.monDamages?.length || data.monLunges?.length) {
      /* Flash (70ms) */
      if (data.monAttacks?.length) {
        await _phase(70, (t, raw) => {
          overlaysRef.current = data.monAttacks.map(a => ({ ...a, progress: raw, t }));
          renderFrame();
        });
        overlaysRef.current = [];
      }
      /* Sequential per-hit: lunge sprite toward player + damage popup (300ms each) */
      if (data.monDamages?.length) {
        const _lunges = data.monLunges || [];
        for (let _hi = 0; _hi < data.monDamages.length; _hi++) {
          const _dmgEv = data.monDamages[_hi];
          const _lg = _lunges[_hi];
          await _phase(160, (_t, raw) => {
            if (_lg) {
              /* sin-curve offset: 0 → 40% toward player → 0 */
              const _lp = Math.sin(raw * Math.PI) * 0.4;
              const _lx = _lg.fromX + (_lg.toX - _lg.fromX) * _lp;
              const _ly = _lg.fromY + (_lg.toY - _lg.fromY) * _lp;
              moveOffsetsRef.current.set("mon_" + _lg.id, {
                fromX: _lx, fromY: _ly, toX: _lx, toY: _ly,
                progress: 1, tile: _lg.tile, hp: _lg.hp, maxHp: _lg.maxHp,
              });
            }
            overlaysRef.current = [{ ..._dmgEv, progress: raw, t: _t }];
            renderFrame();
          });
          if (_lg) moveOffsetsRef.current.delete("mon_" + _lg.id);
        }
        overlaysRef.current = [];
      }
    }
    /* Phase 4b: Monster projectiles (arrows, bolts, stones) */
    if (data.monProjectiles?.length) {
      await _phase(200, (t, raw) => {
        overlaysRef.current = data.monProjectiles.map(p => ({ ...p, type: "projectile", progress: raw, t }));
        renderFrame();
      });
      overlaysRef.current = [];
    }
    /* Phase 4b.5: Monster projectile bounce return (反射鎧等) (200ms) */
    if (data.monProjectileReturns?.length) {
      await _phase(200, (t, raw) => {
        overlaysRef.current = data.monProjectileReturns.map(p => ({ ...p, type: "projectile", progress: raw, t }));
        renderFrame();
      });
      overlaysRef.current = [];
    }
    moveOffsetsRef.current.clear();
    overlaysRef.current = [];
    /* Use renderFrameRef to always draw the latest game state after async animation */
    renderFrameRef.current();
    } finally {
      animBusyRef.current = false;
      /* アニメーション中にバッファされたアクションがあれば実行 */
      if (pendingActRef.current) {
        const _pa = pendingActRef.current;
        pendingActRef.current = null;
        actRef.current?.(_pa.type, _pa.dx, _pa.dy);
      }
    }
  }, [renderFrame, renderFrameRef]);
  /* Drain animation events produced by useItemActions (outside of act()) */
  useEffect(() => {
    if (!gs || animBusyRef.current) return;
    const evts = drainAnims();
    const _arcs = drainItemArcs();
    if (evts.length === 0 && _arcs.length === 0) return;
    const d = { attacks: [], damages: [], projectiles: [], explosions: [] };
    for (const e of evts) {
      if (e.type === "projectile") d.projectiles.push(e);
      else if (e.type === "projectileReturn") (d.projectileReturns = d.projectileReturns || []).push(e);
      else if (e.type === "monProjectile") (d.monProjectiles = d.monProjectiles || []).push(e);
      else if (e.type === "monProjectileReturn") (d.monProjectileReturns = d.monProjectileReturns || []).push(e);
      else if (e.type === "splash") (d.splashes = d.splashes || []).push(e);
      else if (e.type === "explosion" || e.type === "lightning" || e.type === "heal" || e.type === "flameMantle" || e.type === "refresh" || e.type === "caswack" || e.type === "deathTrap") d.explosions.push(e);
      else if (e.type === "damage") d.damages.push(e);
      else if (e.type === "flash") (d.flashes = d.flashes || []).push(e);
      else if (e.type === "playerKnockback") d.playerKnockback = e;
      else if (e.type === "playerTeleport") d.playerTeleport = e;
    }
    if (_arcs.length) {
      d.itemArcs = _arcs;
      /* アイテム参照ベースで設定 → 同座標の既存アイテムは隠さない */
      flyingItemsRef.current = new Set(_arcs.flat().filter(a => a.itemRef).map(a => a.itemRef));
      renderFrame();
    }
    if (d.playerKnockback || d.playerTeleport || d.projectiles.length || d.projectileReturns?.length || d.explosions.length || d.splashes?.length || d.damages.length || d.monProjectiles?.length || d.monProjectileReturns?.length || _arcs.length) playAnim(d);
  }, [gs, playAnim, renderFrame]);
  const lu = useCallback((p, ml) => {
    while (p.exp >= p.nextExp) {
      p.level++;
      p.exp -= p.nextExp;
      p.nextExp = advanceNextExp(p.nextExp, p.level);
      adjustPlayerBaseMaxHp(p, 5);
      p.hp = Math.min(p.hp + 10, p.maxHp);
      p.atk += (p.level % 2 === 0) ? 2 : 1;
      if (p.level % 3 === 0) { p.def++; p.maxMp++; }
      ml.push(`レベルアップ！Lv.${p.level}！`);
    }
  }, []);
  const autoPickup = useCallback((p, dg, ml) => {
    let go = true;
    while (go) {
      go = false;
      if (hasWaterBreathRing(p) && dg.map[p.y]?.[p.x] === T.WATER) {
        const _wiIdx = dg.waterItems?.findIndex((w) => w.x === p.x && w.y === p.y) ?? -1;
        if (_wiIdx >= 0) {
          const _wi = dg.waterItems[_wiIdx];
          trackItem(_wi.item);
          const _sunk = { ..._wi.item };
          delete _sunk.x;
          delete _sunk.y;
          if (p.inventory.length < (p.maxInventory || 30)) {
            if (sr.current.allBcKnown) { _sunk.fullIdent = true; _sunk.bcKnown = true; }
            clearDimensionalVaultItemCounter(_sunk);
            p.inventory.push(_sunk);
            maybeTipForItem(_sunk);
            ml.push(`${itemDisplayName(_sunk, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames)}を水底から拾った。`);
            dg.waterItems.splice(_wiIdx, 1);
            go = true;
            continue;
          } else {
            ml.push(`${itemDisplayName(_sunk, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames)}が水底にある。持ち物がいっぱいだ！`);
          }
        }
      }
      if (revealItemMimicAt(dg, p.x, p.y, p, ml, lu)) break;
      const it = dg.items.find((i) => i.x === p.x && i.y === p.y);
      if (!it) break;
      if (it.type === "sign") { break; }
      if (it.type !== "gold") trackItem(it);
      if (it.type === "gold") {
        p.gold += it.value;
        showFirstEncounterTip("item_gold");
        ml.push(`${it.value}枚の金貨を拾った！`);
        removeFloorItem(dg, it);
        go = true;
      } else if (it.type === "arrow" && (it.stone || it.magicStone || it.iceChunk) && !it.shopPrice) {
        const _added = it.iceChunk
          ? addIceChunksInv(p.inventory, it.count, p.maxInventory || 30, it)
          : addStonesInv(p.inventory, it.count, !!it.magicStone, p.maxInventory || 30, it);
        if (_added) {
          clearDimensionalVaultItemCounter(it);
          showFirstEncounterTip("item_arrow");
          const _stoneLabel = it._hitokuibako?.identified
            ? itemDisplayName(it, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames)
            : `${it.name}(${it.count}個)`;
          ml.push(`${_stoneLabel}を拾った。`);
          removeFloorItem(dg, it);
          go = true;
        } else {
          const _stoneLabel = it._hitokuibako?.identified
            ? itemDisplayName(it, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames)
            : `${it.name}(${it.count}個)`;
          ml.push(`${_stoneLabel}がある。持ち物がいっぱいだ！`);
          break;
        }
      } else if (it.type === "arrow" && !it.shopPrice) {
        const _arrowUnit = it.specialProjectile ? "個" : "本";
        if (addArrowsInv(p.inventory, it.count, !!it.poison, !!it.pierce, p.maxInventory || 30, !!it.bombArrow, !!it.strong, it.specialProjectile || null, it)) {
          clearDimensionalVaultItemCounter(it);
          showFirstEncounterTip("item_arrow");
          const _arrowLabel = it._hitokuibako?.identified
            ? itemDisplayName(it, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames)
            : `${it.name || "矢"}(${it.count}${_arrowUnit})`;
          ml.push(`${_arrowLabel}を拾った。`);
          removeFloorItem(dg, it);
          go = true;
        } else {
          const _arrowLabel = it._hitokuibako?.identified
            ? itemDisplayName(it, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames)
            : `${it.name || "矢"}(${it.count}${_arrowUnit})`;
          ml.push(`${_arrowLabel}がある。持ち物がいっぱいだ！`);
          break;
        }
      } else if (it.type === "goal") {
        clearDimensionalVaultItemCounter(it);
        uncoverWallEmbeddedItem(it, dg, p);
        p.inventory.push(it);
        showFirstEncounterTip("goal_item");
        purgeFlockBosses(sr.current);
        purgeDuplicateGoalItems(sr.current, it);
        shatterGoalBarrier(sr.current, ml);
        ml.push(`★${it.name}を手に入れた！地上に持ち帰ろう！★`);
        removeFloorItem(dg, it);
        go = true;
      } else if (it.shopPrice) {
        ml.push(`${itemDisplayName(it, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames)}${_itemPickupSuffix(it, sr.current?.ident)}がある（商品：${it.shopPrice}G）fキーで拾う`);
        break;
      } else if (p.inventory.length < (p.maxInventory || 30)) {
        if (sr.current.allBcKnown) { it.fullIdent = true; it.bcKnown = true; }
        clearDimensionalVaultItemCounter(it);
        uncoverWallEmbeddedItem(it, dg, p);
        p.inventory.push(it);
        maybeTipForItem(it);
        {
          const _w = it.type === "weapon",
            _a = it.type === "armor";
          let _lbl = itemDisplayName(it, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames);
          if (_w || _a) {
            if (isEquipmentPlusKnown(it)) {
              if (it.plus) _lbl += (it.plus > 0 ? "+" : "") + it.plus;
              _lbl += _w
                ? " (攻+" + (it.atk + (it.plus || 0)) + ")"
                : " (防+" + (it.def + (it.plus || 0)) + ")";
            }
            const _AB = _w ? WEAPON_ABILITIES : ARMOR_ABILITIES;
            const _ids = [
              ...new Set([
                ...(it.abilities || []),
                ...(it.ability ? [it.ability] : []),
              ]),
            ];
            const _ns = _ids
              .map((id) => _AB.find((a) => a.id === id)?.name)
              .filter(Boolean);
            if (_ns.length) _lbl += " [" + _ns.join("・") + "]";
          }
          ml.push(_lbl + _itemPickupSuffix(it, sr.current?.ident) + "を拾った。");
        }
        removeFloorItem(dg, it);
        go = true;
      } else {
        {
          const _w = it.type === "weapon", _a = it.type === "armor";
          let _fl = itemDisplayName(it, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames);
          if (_w || _a) {
            if (isEquipmentPlusKnown(it)) {
              if (it.plus) _fl += (it.plus > 0 ? "+" : "") + it.plus;
              _fl += _w ? ` (攻+${it.atk + (it.plus || 0)})` : ` (防+${it.def + (it.plus || 0)})`;
            }
          }
          ml.push(`${_fl}${_itemPickupSuffix(it, sr.current?.ident)}がある。持ち物がいっぱいだ！`);
        }
        break;
      }
    }
  }, [lu, maybeTipForItem, showFirstEncounterTip]);
  const getLookDesc = useCallback((x, y, dungeon) => {
    ensureItemMimicFloorItems(dungeon);
    return describeLookCell({
      x,
      y,
      dungeon,
      session: sr.current,
      itemDisplayName: (item) => itemDisplayName(item, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames),
      bigboxDisplayName: (bigbox, revealed) => bbDisplayName(bigbox, sr.current, revealed),
    });
  }, []);
  const checkTrap = useCallback((p, dg, ml, onActivated = null) => {
    if ((dg?.timeStopTurns || 0) > 0) return null;
    const trap = dg.traps.find((t) => t.x === p.x && t.y === p.y);
    if (!trap) return null;
    /* 発見済みの罠は乗るだけ（重力の魔方陣下は例外で作動） */
    if (trap.revealed && !hasGravityPentacle(dg, p.x, p.y)) {
      trackTrap(trap);
      ml.push(`${trap.name}がある。`);
      return null;
    }
    if (isPlayerFloating(p, dg)) {
      if (trap.revealed) ml.push(`浮遊しているので${trap.name}を回避した！`);
      return null;
    }
    showFirstEncounterTip("trap");
    const _nameFn = (it) => itemDisplayName(it, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames);
    trackTrap(trap);
    onActivated?.(trap);
    return fireTrapPlayer(trap, p, dg, ml, _nameFn, lu, { ident: sr.current?.ident, bbFn: bigboxAddItem });
  }, [lu, showFirstEncounterTip]);
  const moveMons = useCallback((dg, pl, ml, phaseMode, extraOpts = {}) => {
    const opts = {
      bbFn: bigboxAddItem,
      luFn: lu,
      itemNameFn: (it) => itemDisplayName(it, sr.current.fakeNames, sr.current.ident, sr.current.nicknames),
      applyWandFn: applyWandEffect,
      ...extraOpts,
      fireTrapFn: (trap, p, dg2, ml2) => {
        const _tr = fireTrapPlayer(trap, p, dg2, ml2, null, lu, { ident: sr.current?.ident, bbFn: bigboxAddItem });
        if (_tr === "pitfall") {
          const nd = chgFloor(p, 1, true);
          if (nd) { sr.current.dungeon = nd; ml2.push(`地下${p.depth}階に落ちた！`); spawnFlockStalker(sr.current, p, nd, ml2, 1); }
        } else if (_tr === "deferred_explosion" && dg2._pendingMineExplosion) {
          /* 敵の特技は攻撃フェーズ中にも罠を起動する。
             通常の発火フェーズを待つと次のプレイヤー行動まで持ち越されるため即時解決する。 */
          const pendingMine = dg2._pendingMineExplosion;
          delete dg2._pendingMineExplosion;
          ml2.push(`${pendingMine.name}が発動！`);
          runMineExplosion(dg2, pendingMine, p, ml2, lu);
        }
        return _tr;
      },
      monsterWandFn: (m, dx, dy) => {
        const _we = resolveMonsterWandEffect(m);
        const _isFlockSpellCaster = m.baseKind === "boss_flock" || m.baseKind === "boss_flock_revenge" || m.baseKind === "boss_flock_stalker";
        const _wandBlessed = !_isFlockSpellCaster && (m.monLevel || 1) >= 3;
        const _wandBlMult = _wandBlessed ? 2 : 1;
        const _wbItemNameFn = (it) => itemDisplayName(it, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames);
        const _wbBbNameFn = (bb) => bbDisplayName(bb, sr.current);
        const _applyMonsterWandEffect = (effect, kind, target, effectDx, effectDy, mlx,
          killerMon = m, sourceIsPlayer = false, breaker = killerMon || m) =>
          applyWandEffect(effect, kind, target, effectDx, effectDy, dg, pl, mlx, lu, bigboxAddItem,
            _wandBlMult, _wbItemNameFn, 5 * _wandBlMult, killerMon, _wbBbNameFn, sourceIsPlayer, breaker, opts.fireTrapFn,
            Math.max(1, Number(m.flockMagicPowerMultiplier) || 1));
        if (_we === "lightning_magic" && (m.baseKind === "boss_flock_revenge" || m.baseKind === "boss_flock_stalker")) {
          const room = findRoom(dg.rooms, m.x, m.y);
          if (!room || findRoom(dg.rooms, pl.x, pl.y) !== room) return;
          ml.push(`${m.name}が同じ部屋に雷の魔法を放った！`);
          if (hasPlayerMagicReflect(pl)) {
            ml.push(`${playerMagicReflectLabel(pl)}が${m.name}の雷の魔法を跳ね返した！`);
            _applyMonsterWandEffect("lightning", "monster", m, 0, 0, ml, null, false, pl);
          } else {
            _applyMonsterWandEffect("lightning", "player", pl, 0, 0, ml);
            if (pl.hp <= 0) pl.deathCause = `${m.name}の雷の魔法により`;
          }
        } else if (_we === "sleep_bolt" && (m.baseKind === "boss_flock_revenge" || m.baseKind === "boss_flock_stalker")) {
          _resolveMonsterWandBolt(m, dg, pl, ml, {
            dx, dy, range: 10, boltColor: "sleep_wand", reflectColor: "#bc86ff", wandLabel: "眠りの魔法",
            onPlayerHit: (mlx) => _applyMonsterWandEffect("sleep", "player", pl, dx, dy, mlx),
            onMonsterHit: (target, mlx) => _applyMonsterWandEffect("sleep", "monster", target, dx, dy, mlx),
            onWallReflect: (mlx) => _applyMonsterWandEffect("sleep", "monster", m, -dx, -dy, mlx),
            onMagicReflect: (_reflector, mlx) => _applyMonsterWandEffect("sleep", "monster", m, -dx, -dy, mlx),
            onPlayerReflect: (mlx) => _applyMonsterWandEffect("sleep", "monster", m, -dx, -dy, mlx),
          });
        } else if (_we === "drain_hp" && (m.baseKind === "boss_flock_revenge" || m.baseKind === "boss_flock_stalker")) {
          const drain = (target, recipient, killerMon = m) => {
            if (!target || target.hp <= 0 || consumeBarrier(target, ml)) return;
            const power = Math.max(1, Number(m.flockMagicPowerMultiplier) || 1);
            const damage = Math.max(1, multiplyCursedMagicDamage(Math.round(rng(18, 28) * power), target, dg));
            target.hp -= damage;
            if (target === pl) {
              target.deathCause = `${m.name}のHP吸収の魔法により`;
              interruptPlayerSleep(pl, ml);
            } else {
              wakeIfDormant(target, ml);
              resolveParalysisHit(target, ml);
            }
            const healed = Math.min(damage, Math.max(0, (recipient.maxHp || recipient.hp) - recipient.hp));
            recipient.hp += healed;
            ml.push(`HP吸収の魔法が${target.name || "プレイヤー"}に命中！${damage}ダメージ、${healed}HP吸収！`);
            if (target.hp <= 0 && target !== pl) killMonster(target, dg, pl, ml, lu, false, killerMon);
          };
          _resolveMonsterWandBolt(m, dg, pl, ml, {
            dx, dy, range: 10, boltColor: "#d452ff", reflectColor: "#d452ff", wandLabel: "HP吸収の魔法",
            ignoreStatusProtection: true,
            onPlayerHit: () => drain(pl, m),
            onMonsterHit: (target) => drain(target, m),
            onWallReflect: () => drain(m, m),
            onMagicReflect: (reflector) => drain(m, reflector, reflector),
            onPlayerReflect: () => drain(m, pl, null),
          });
        } else if (_we === "reflect_magic" && (m.baseKind === "boss_flock_revenge" || m.baseKind === "boss_flock_stalker")) {
          m.flockReflectTurns = Math.max(m.flockReflectTurns || 0, 10);
          ml.push(`${m.name}は反射の魔法で魔法反射状態になった！(10ターン)`);
        } else if (_we === "guard_magic" && (m.baseKind === "boss_flock_revenge" || m.baseKind === "boss_flock_stalker")) {
          if (!(m.flockGuardDefBonus > 0)) {
            const bonus = 16;
            m.def = (m.def || 0) + bonus;
            if (m._debuffOrigDef !== undefined) m._debuffOrigDef += bonus;
            m.flockGuardDefBonus = bonus;
          }
          m.flockGuardTurns = Math.max(m.flockGuardTurns || 0, 10);
          ml.push(`${m.name}は守護の魔法で防御力が上がった！(+${m.flockGuardDefBonus}、10ターン)`);
        } else if (_we === "flame_mantle" && (m.baseKind === "boss_flock_revenge" || m.baseKind === "boss_flock_stalker")) {
          m.flameMantleTurns = Math.max(m.flameMantleTurns || 0, 10);
          ml.push(`${m.name}は炎上の魔法で炎をまとった！(10ターン)`);
        } else if (_we === "clone_magic" && m.baseKind === "boss_flock_revenge") {
          const dirs = [[0, -1], [1, 0], [0, 1], [-1, 0], [-1, -1], [1, -1], [1, 1], [-1, 1]];
          const spot = dirs.map(([ox, oy]) => ({ x: m.x + ox, y: m.y + oy })).find(({ x, y }) =>
            dg.map?.[y]?.[x] === T.FLOOR && !(x === pl.x && y === pl.y) &&
            !dg.monsters.some(other => monsterOccupiesCell(other, x, y)) &&
            !dg.items?.some(item => item.x === x && item.y === y) &&
            !dg.traps?.some(trap => trap.x === x && trap.y === y) &&
            !dg.springs?.some(spring => spring.x === x && spring.y === y) &&
            !dg.bigboxes?.some(box => box.x === x && box.y === y) &&
            !dg.pentacles?.some(pc => pc.x === x && pc.y === y) &&
            !dg.gachaMachines?.some(machine => machine.x === x && machine.y === y) &&
            !dg.altars?.some(altar => altar.x === x && altar.y === y) &&
            !dg.dimensionalVaults?.some(vault => vault.x === x && vault.y === y) &&
            !dg.statues?.some(statue => statue.x === x && statue.y === y),
          );
          if (!spot) {
            m.mp = Math.min(m.maxMp || 180, (m.mp || 0) + 20);
            ml.push("分身を出す場所がなかった！魔力は消費しなかった。");
            return;
          }
          const cloneHp = Math.max(1, Math.ceil((m.maxHp || m.hp) / 2));
          const clone = {
            ...m, id: uid(), name: "フロックの分身", x: spot.x, y: spot.y,
            hp: cloneHp, maxHp: cloneHp, isBoss: true, bossTier: m.bossTier ?? 5,
            _flockRevengeClone: true, _flockCloneSummoned: true, _flockHpDialogueSnapshot: cloneHp,
            _flockRevengeParentId: m.id,
            turnAttacks: 0, turnAccum: 0,
          };
          delete clone._flockPendingSpell;
          delete clone._flockPendingCorneredSpell;
          delete clone._flockEarlySpellPending;
          delete clone._rangedAttackThisTurn;
          delete clone.wandEffect;
          dg.monsters.push(clone);
          m._flockCloneSummoned = true;
          ml.push(`逆襲のフロックは分身の魔法で2人に増えた！分身のHPは${cloneHp}！`);
        } else if (_we === "self_destruct_magic" && (m.baseKind === "boss_flock_revenge" || m.baseKind === "boss_flock_stalker")) {
          doExplosion(m.x, m.y, dg, pl, ml, _wbItemNameFn, "自爆の魔法", null, lu, false, false, false, false, {
            radius: 1, killerMon: m, excludeMonsterId: m.id,
            damageMultiplier: Math.max(1, Number(m.flockMagicPowerMultiplier) || 1),
          });
          m.hp = 1;
          ml.push(`${m.name}は自爆の魔法を誤って唱え、HPが1になった！`);
        } else if (_we === "lightning") {
          ml.push(_wandBlessed ? `${m.name}が祝福された雷の杖を振った！` : `${m.name}が雷の杖を振った！`);
          monsterFireLightning(m.x, m.y, dg, pl, dx, dy, ml, lu, bigboxAddItem, m.name,
            _wbItemNameFn, m, _wandBlessed, opts.fireTrapFn);
        } else if (_we === "fire_bolt") {
          resolveFlockFireBolt(m, dg, pl, ml, dx, dy, {
            luFn: lu, itemNameFn: _wbItemNameFn, bbNameFn: _wbBbNameFn,
          });
        } else if (_we === "fire_wand" || _we === "ice_wand") {
          const _wandLabel = _we === "fire_wand" ? "炎" : "氷";
          const _wandColor = _we === "fire_wand" ? "#ff6622" : "#80ddff";
          _resolveMonsterWandBolt(m, dg, pl, ml, {
            dx, dy, boltColor: _we, reflectColor: _wandColor,
            wandLabel: _isFlockSpellCaster ? `${_wandLabel}の魔法` : _wandLabel,
            fireMsg: _isFlockSpellCaster
              ? null
              : `${m.name}が${_wandBlessed ? "祝福された" : ""}${_wandLabel}の杖を振った！`,
            ignoreStatusProtection: true,
            itemNameFn: _wbItemNameFn, bbNameFn: _wbBbNameFn,
            onPlayerHit: (mlx) => _applyMonsterWandEffect(_we, "player", pl, dx, dy, mlx),
            onMonsterHit: (mon, mlx) => _applyMonsterWandEffect(_we, "monster", mon, dx, dy, mlx),
            onWallReflect: (mlx) => _applyMonsterWandEffect(_we, "monster", m, -dx, -dy, mlx),
            onMagicReflect: (refl, mlx) => _applyMonsterWandEffect(_we, "monster", m, -dx, -dy, mlx, refl, false, refl),
            onPlayerReflect: (mlx) => _applyMonsterWandEffect(_we, "monster", m, -dx, -dy, mlx, null, false, pl),
            onBigbox: (bb, mlx) => _applyMonsterWandEffect(_we, "bigbox", bb, dx, dy, mlx),
            onItem: (it, mlx) => _applyMonsterWandEffect(_we, "item", it, dx, dy, mlx),
            onTrap: (trap, mlx) => _applyMonsterWandEffect(_we, "trap", trap, dx, dy, mlx),
          });
        } else if (_we === "slow_wand") {
          _resolveMonsterWandBolt(m, dg, pl, ml, {
            dx, dy, boltColor: "slow_wand", reflectColor: "#80ff80", wandLabel: "鈍足",
            fireMsg: `${m.name}が${_wandBlessed ? "祝福された" : ""}鈍足の杖を振った！`,
            proofAbility: "slow_proof",
            itemNameFn: _wbItemNameFn, bbNameFn: _wbBbNameFn,
            onPlayerHit: (mlx) => _applyMonsterWandEffect("slow", "player", pl, dx, dy, mlx),
            onMonsterHit: (mon, mlx) => _applyMonsterWandEffect("slow", "monster", mon, dx, dy, mlx),
            onWallReflect: (mlx) => _applyMonsterWandEffect("slow", "monster", m, -dx, -dy, mlx),
            onMagicReflect: (refl, mlx) => _applyMonsterWandEffect("slow", "monster", m, -dx, -dy, mlx),
            onPlayerReflect: (mlx) => _applyMonsterWandEffect("slow", "monster", m, -dx, -dy, mlx),
          });
        } else if (_we === "poison_bolt") {
          const _applyPoisonBolt = (target, kind, mlx, sourceMonster = m) => {
            if (kind === "player") {
              if (hasRingEffect(pl, "antidote_ring")) {
                mlx.push("毒の魔法が命中したが、毒消しの指輪が毒を消した！");
                return;
              }
              const poison = applyPlayerPoison(pl);
              if (poison.blocked) mlx.push("毒の魔法が命中したが、状態防止中のため毒にならなかった！");
              else mlx.push(poison.newlyApplied
                ? `毒の魔法に侵された！(${poison.turns}ターン) 攻撃力が${poison.atkLoss}下がった！`
                : `毒の魔法で毒が強まった！(残り${poison.remaining}ターン)`);
              return;
            }
            if (isStatusImmune(target, mlx, target.name)) return;
            if (blockLargeMonsterStatus(target, "poison", mlx)) return;
            startLargeMonsterStatusCooldown(target, "poison");
            const turns = statusTurns("poison", { kind: "monster", target });
            target.poisonedTurns = (target.poisonedTurns || 0) + turns;
            mlx.push(`毒の魔法が${target.name}に命中！毒に侵された！(${turns}ターン)`);
            if (sourceMonster) {
              target.sporePoisonKillerId = sourceMonster.id;
              target.sporePoisonKillerName = sourceMonster.name;
            } else {
              delete target.sporePoisonKillerId;
              delete target.sporePoisonKillerName;
            }
          };
          _resolveMonsterWandBolt(m, dg, pl, ml, {
            dx, dy, range: 10, boltColor: "poison_wand", reflectColor: "#70d050", wandLabel: "毒の魔法",
            fireMsg: _isFlockSpellCaster ? null : `${m.name}が毒の魔法を唱えた！`,
            itemNameFn: _wbItemNameFn, bbNameFn: _wbBbNameFn,
            onPlayerHit: (mlx) => _applyPoisonBolt(pl, "player", mlx),
            onMonsterHit: (mon, mlx) => _applyPoisonBolt(mon, "monster", mlx),
            onWallReflect: (mlx) => _applyPoisonBolt(m, "monster", mlx),
            onMagicReflect: (reflector, mlx) => _applyPoisonBolt(m, "monster", mlx, reflector),
            onPlayerReflect: (mlx) => _applyPoisonBolt(m, "monster", mlx, null),
          });
        } else if (_we === "curse_wand") {
          _resolveMonsterWandBolt(m, dg, pl, ml, {
            dx, dy, boltColor: "curse_wand", reflectColor: "#9020b0",
            wandLabel: _isFlockSpellCaster ? "呪いの魔法" : "呪い",
            fireMsg: _isFlockSpellCaster
              ? null
              : `${m.name}が${_wandBlessed ? "祝福された" : ""}呪いの杖を振った！`,
            ignoreStatusProtection: true,
            itemNameFn: _wbItemNameFn, bbNameFn: _wbBbNameFn,
            onPlayerHit: (mlx) => _applyMonsterWandEffect("curse_wand", "player", pl, dx, dy, mlx),
            onMonsterHit: (mon, mlx) => {
              if (isStatusImmune(mon, mlx, mon.name)) return;
              if (blockLargeMonsterStatus(mon, "slow", mlx)) return;
              startLargeMonsterStatusCooldown(mon, "slow");
              if (mon.isBoss && mon._preSlowSpeed === undefined) mon._preSlowSpeed = mon.speed;
              mon.speed = Math.max(0.25, (mon.speed || 1) * 0.5);
              const _slowT = mon.isBoss ? statusTurns("bossSlow", { kind: "monster", target: mon }) : 0;
              if (mon.isBoss) mon.bossSlowTurns = (mon.bossSlowTurns || 0) + _slowT;
              mlx.push(`呪いの魔法弾が${mon.name}に命中！鈍足になった！${mon.isBoss ? `(${_slowT}ターン)` : "(永続)"}`);
            },
            onWallReflect: (mlx) => {
              if (isStatusImmune(m, mlx, m.name)) return;
              if (blockLargeMonsterStatus(m, "slow", mlx)) return;
              startLargeMonsterStatusCooldown(m, "slow");
              if (m.isBoss && m._preSlowSpeed === undefined) m._preSlowSpeed = m.speed;
              m.speed = Math.max(0.25, (m.speed || 1) * 0.5);
              const _slowT = m.isBoss ? statusTurns("bossSlow", { kind: "monster", target: m }) : 0;
              if (m.isBoss) m.bossSlowTurns = (m.bossSlowTurns || 0) + _slowT;
              mlx.push(`呪いの魔法弾が壁に跳ね返り${m.name}に命中！鈍足になった！${m.isBoss ? `(${_slowT}ターン)` : "(永続)"}`);
            },
            onMagicReflect: (refl, mlx) => {
              if (isStatusImmune(m, mlx, m.name)) return;
              if (blockLargeMonsterStatus(m, "slow", mlx)) return;
              startLargeMonsterStatusCooldown(m, "slow");
              if (m.isBoss && m._preSlowSpeed === undefined) m._preSlowSpeed = m.speed;
              m.speed = Math.max(0.25, (m.speed || 1) * 0.5);
              const _slowT = m.isBoss ? statusTurns("bossSlow", { kind: "monster", target: m }) : 0;
              if (m.isBoss) m.bossSlowTurns = (m.bossSlowTurns || 0) + _slowT;
              mlx.push(`呪いが${m.name}に反射！鈍足になった！${m.isBoss ? `(${_slowT}ターン)` : "(永続)"}`);
            },
            onPlayerReflect: (mlx) => {
              if (isStatusImmune(m, mlx, m.name)) return;
              if (blockLargeMonsterStatus(m, "slow", mlx)) return;
              startLargeMonsterStatusCooldown(m, "slow");
              if (m.isBoss && m._preSlowSpeed === undefined) m._preSlowSpeed = m.speed;
              m.speed = Math.max(0.25, (m.speed || 1) * 0.5);
              const _slowT = m.isBoss ? statusTurns("bossSlow", { kind: "monster", target: m }) : 0;
              if (m.isBoss) m.bossSlowTurns = (m.bossSlowTurns || 0) + _slowT;
              mlx.push(`呪いが${m.name}に反射！鈍足になった！${m.isBoss ? `(${_slowT}ターン)` : "(永続)"}`);
            },
            onBigbox: (bb, mlx) => {
              const _hbbDN = _wbBbNameFn(bb);
              const _newCap = Math.max(0, (bb.capacity ?? 1) - 1);
              if ((bb.contents?.length || 0) > _newCap) {
                breakBigboxContents(bb, dg, mlx, _wbItemNameFn, null, null, { player: pl, luFn: lu });
                mlx.push(`呪いの魔法弾が${_hbbDN}に命中！容量オーバーで壊れた！中身が飛び出した！`);
              } else {
                bb.capacity = _newCap;
                mlx.push(`呪いの魔法弾が${_hbbDN}に命中！(容量-1 → ${bb.capacity})`);
              }
            },
            onItem: (it, mlx) => {
              const _hitDN = _wbItemNameFn(it);
              if (it.type === "gold" || it.type === "arrow" || it.type === "goal" || it.type === "gold_nugget") { mlx.push(`呪いの魔法弾が${_hitDN}に命中したが効果がなかった。`); return; }
              if (it.type === "pot") {
                const _cr = reducePotCapacity(it, 1, dg, pl, mlx, _wbItemNameFn);
                if (!_cr.broken && !_cr.hitokuibako) mlx.push(`呪いの魔法弾が${_hitDN}に命中！(容量-1 → ${it.capacity})`);
                return;
              }
              if (it.blessed) { it.blessed = false; mlx.push(`呪いの魔法弾が${_hitDN}に命中！祝福が解けた！`); }
              else if (!it.cursed) { it.cursed = true; mlx.push(`呪いの魔法弾が${_hitDN}に命中！呪われた！【呪】`); }
              else mlx.push(`呪いの魔法弾が${_hitDN}に命中！（既に呪われている）`);
            },
            onTrap: (trap, mlx) => {
              trap.revealed = true;
              trackTrap(trap);
              mlx.push(`呪いの魔法弾が${trap.name}に命中！罠が露わになった！`);
            },
          });
        } else if (_we === "blowback_wand") {
          _resolveMonsterWandBolt(m, dg, pl, ml, {
            dx, dy, boltColor: "blowback_wand", reflectColor: "#20e0c0", wandLabel: "吹き飛ばし",
            fireMsg: `${m.name}が${_wandBlessed ? "祝福された" : ""}吹き飛ばしの杖を振った！`,
            ignoreStatusProtection: true,
            itemNameFn: _wbItemNameFn, bbNameFn: _wbBbNameFn,
            onPlayerHit: (mlx) => {
              if (hasGravityPentacle(dg, pl.x, pl.y)) { mlx.push("重力の魔方陣の力で吹き飛ばしが無効になった！"); return; }
              applyWandEffect("knockback", "player", pl, dx, dy, dg, pl, mlx, lu, bigboxAddItem, _wandBlMult, _wbItemNameFn, 5 * _wandBlMult, m, null, false, m, opts.fireTrapFn);
              interruptPlayerSleep(pl, mlx);
            },
            onMonsterHit: (mon, mlx) => {
              applyWandEffect("knockback", "monster", mon, dx, dy, dg, pl, mlx, lu, bigboxAddItem, _wandBlMult, _wbItemNameFn, 5 * _wandBlMult, m, null, false);
            },
            onWallReflect: (mlx) => {
              mlx.push(`吹き飛ばしの魔法弾が壁に跳ね返り${m.name}に命中！`);
              applyWandEffect("knockback", "monster", m, -dx, -dy, dg, pl, mlx, lu, bigboxAddItem, _wandBlMult, _wbItemNameFn, 5 * _wandBlMult, null, null, false);
            },
            onMagicReflect: (refl, mlx) => {
              applyWandEffect("knockback", "monster", m, -dx, -dy, dg, pl, mlx, lu, bigboxAddItem, _wandBlMult, _wbItemNameFn, 5 * _wandBlMult, refl, null, false, refl);
            },
            onPlayerReflect: (mlx) => {
              applyWandEffect("knockback", "monster", m, -dx, -dy, dg, pl, mlx, lu, bigboxAddItem, _wandBlMult, _wbItemNameFn, 5 * _wandBlMult, null, null, false);
            },
            onItem: (it, mlx) => {
              _applyMonsterWandEffect("knockback", "item", it, dx, dy, mlx);
            },
            onBigbox: (bb, mlx) => {
              _applyMonsterWandEffect("knockback", "bigbox", bb, dx, dy, mlx);
            },
            onTrap: (trap, mlx) => {
              trap.revealed = true;
              trackTrap(trap);
              applyWandEffect("knockback", "trap", trap, dx, dy, dg, pl, mlx, lu, bigboxAddItem, _wandBlMult, _wbItemNameFn, 5 * _wandBlMult, null, null, false, m, opts.fireTrapFn);
            },
          });
        } else if (_we === "confuse_wand") {
          _resolveMonsterWandBolt(m, dg, pl, ml, {
            dx, dy, boltColor: "confuse_wand", reflectColor: "#dd44ff", wandLabel: "混乱",
            fireMsg: `${m.name}が${_wandBlessed ? "祝福された" : ""}混乱の杖を振った！`,
            proofAbility: "confuse_proof",
            itemNameFn: _wbItemNameFn, bbNameFn: _wbBbNameFn,
            onPlayerHit: (mlx) => {
              const _prev = pl.confusedTurns || 0;
              if (applyPlayerConfusion(pl, statusTurns("confuse", { kind: "player", blessed: _wandBlessed }), mlx)) {
                mlx.push(_prev > 0 ? `混乱の魔法弾を受けた！混乱が延長された！(混乱${pl.confusedTurns}ターン)` : `混乱の魔法弾を受けた！頭がくらくらする！(混乱${pl.confusedTurns}ターン)`);
              }
            },
            onMonsterHit: (mon, mlx) => {
              if (isStatusImmune(mon, mlx, mon.name)) return;
              if (blockLargeMonsterStatus(mon, "confuse", mlx)) return;
              startLargeMonsterStatusCooldown(mon, "confuse");
              const _prev = mon.confusedTurns || 0;
              mon.confusedTurns = _prev + statusTurns("confuse", { kind: "monster", blessed: _wandBlessed, target: mon });
              mlx.push(_prev > 0 ? `混乱の魔法弾が${mon.name}に命中！混乱が延長された！(混乱${mon.confusedTurns}ターン)` : `混乱の魔法弾が${mon.name}に命中！混乱した！(混乱${mon.confusedTurns}ターン)`);
            },
            onWallReflect: (mlx) => {
              if (isStatusImmune(m, mlx, m.name)) return;
              if (blockLargeMonsterStatus(m, "confuse", mlx)) return;
              startLargeMonsterStatusCooldown(m, "confuse");
              m.confusedTurns = (m.confusedTurns || 0) + statusTurns("confuse", { kind: "monster", blessed: _wandBlessed, target: m });
              mlx.push(`混乱の魔法弾が壁に跳ね返り${m.name}に命中！混乱した！(混乱${m.confusedTurns}ターン)`);
            },
            onMagicReflect: (refl, mlx) => {
              if (isStatusImmune(m, mlx, m.name)) return;
              if (blockLargeMonsterStatus(m, "confuse", mlx)) return;
              startLargeMonsterStatusCooldown(m, "confuse");
              m.confusedTurns = (m.confusedTurns || 0) + statusTurns("confuse", { kind: "monster", blessed: _wandBlessed, target: m });
              mlx.push(`混乱が${m.name}に反射した！(混乱${m.confusedTurns}ターン)`);
            },
            onPlayerReflect: (mlx) => {
              if (isStatusImmune(m, mlx, m.name)) return;
              if (blockLargeMonsterStatus(m, "confuse", mlx)) return;
              startLargeMonsterStatusCooldown(m, "confuse");
              const _prev = m.confusedTurns || 0;
              m.confusedTurns = _prev + statusTurns("confuse", { kind: "monster", blessed: _wandBlessed, target: m });
              mlx.push(_prev > 0 ? `混乱が${m.name}に反射した！混乱が延長された！(混乱${m.confusedTurns}ターン)` : `混乱が${m.name}に反射した！(混乱${m.confusedTurns}ターン)`);
            },
          });
        } else if (_we === "sleep_wand") {
          _resolveMonsterWandBolt(m, dg, pl, ml, {
            dx, dy, boltColor: "sleep_wand", reflectColor: "#44ff88", wandLabel: "眠り",
            fireMsg: `${m.name}が${_wandBlessed ? "祝福された" : ""}眠りの杖を振った！`,
            proofAbility: "sleep_proof",
            itemNameFn: _wbItemNameFn, bbNameFn: _wbBbNameFn,
            onPlayerHit: (mlx) => {
              const _prev = pl.sleepTurns || 0;
              pl.sleepTurns = _prev + statusTurns("sleep", { kind: "player", blessed: _wandBlessed });
              mlx.push(_prev > 0 ? `眠りの魔法弾を受けた！眠りが延長された！(眠り${pl.sleepTurns}ターン)` : `眠りの魔法弾を受けた！眠ってしまった！(眠り${pl.sleepTurns}ターン)`);
            },
            onMonsterHit: (mon, mlx) => {
              if (isStatusImmune(mon, mlx, mon.name)) return;
              if (blockLargeMonsterStatus(mon, "sleep", mlx)) return;
              startLargeMonsterStatusCooldown(mon, "sleep");
              const _prev = mon.sleepTurns || 0;
              mon.sleepTurns = _prev + statusTurns("sleep", { kind: "monster", blessed: _wandBlessed, target: mon });
              mlx.push(_prev > 0 ? `眠りの魔法弾が${mon.name}に命中！眠りが延長された！(眠り${mon.sleepTurns}ターン)` : `眠りの魔法弾が${mon.name}に命中！眠ってしまった！(眠り${mon.sleepTurns}ターン)`);
            },
            onWallReflect: (mlx) => {
              if (isStatusImmune(m, mlx, m.name)) return;
              if (blockLargeMonsterStatus(m, "sleep", mlx)) return;
              startLargeMonsterStatusCooldown(m, "sleep");
              m.sleepTurns = (m.sleepTurns || 0) + statusTurns("sleep", { kind: "monster", blessed: _wandBlessed, target: m });
              mlx.push(`眠りの魔法弾が壁に跳ね返り${m.name}に命中！眠ってしまった！(眠り${m.sleepTurns}ターン)`);
            },
            onMagicReflect: (refl, mlx) => {
              if (isStatusImmune(m, mlx, m.name)) return;
              if (blockLargeMonsterStatus(m, "sleep", mlx)) return;
              startLargeMonsterStatusCooldown(m, "sleep");
              m.sleepTurns = (m.sleepTurns || 0) + statusTurns("sleep", { kind: "monster", blessed: _wandBlessed, target: m });
              mlx.push(`眠りが${m.name}に反射した！(眠り${m.sleepTurns}ターン)`);
            },
            onPlayerReflect: (mlx) => {
              if (isStatusImmune(m, mlx, m.name)) return;
              if (blockLargeMonsterStatus(m, "sleep", mlx)) return;
              startLargeMonsterStatusCooldown(m, "sleep");
              const _prev = m.sleepTurns || 0;
              m.sleepTurns = _prev + statusTurns("sleep", { kind: "monster", blessed: _wandBlessed, target: m });
              mlx.push(_prev > 0 ? `眠りが${m.name}に反射した！眠りが延長された！(眠り${m.sleepTurns}ターン)` : `眠りが${m.name}に反射した！(眠り${m.sleepTurns}ターン)`);
            },
          });
        } else if (_we === "darkness_wand") {
          _resolveMonsterWandBolt(m, dg, pl, ml, {
            dx, dy, boltColor: "darkness_wand", reflectColor: "#334466", wandLabel: "暗闇",
            fireMsg: `${m.name}が${_wandBlessed ? "祝福された" : ""}暗闇の杖を振った！`,
            proofAbility: "darkness_proof",
            itemNameFn: _wbItemNameFn, bbNameFn: _wbBbNameFn,
            onPlayerHit: (mlx) => _applyMonsterWandEffect("darkness", "player", pl, dx, dy, mlx),
            onMonsterHit: (mon, mlx) => _applyMonsterWandEffect("darkness", "monster", mon, dx, dy, mlx),
            onWallReflect: (mlx) => _applyMonsterWandEffect("darkness", "monster", m, -dx, -dy, mlx),
            onMagicReflect: (refl, mlx) => _applyMonsterWandEffect("darkness", "monster", m, -dx, -dy, mlx),
            onPlayerReflect: (mlx) => _applyMonsterWandEffect("darkness", "monster", m, -dx, -dy, mlx),
            onBigbox: (bb, mlx) => _applyMonsterWandEffect("darkness", "bigbox", bb, dx, dy, mlx),
            onItem: (it, mlx) => _applyMonsterWandEffect("darkness", "item", it, dx, dy, mlx),
            onTrap: (trap, mlx) => _applyMonsterWandEffect("darkness", "trap", trap, dx, dy, mlx),
          });
        } else if (_we === "teleport_wand") {
          const _tpRand = (exX, exY, targetMon = null) =>
            randomTeleportDest(dg, exX, exY, (x, y) =>
              (targetMon ? canPlaceMonsterBody(dg, targetMon, x, y, pl) : isPlayerTeleportCellUnoccupied(dg, x, y)) &&
              !(x === pl.x && y === pl.y));
          const _tpFloorObject = (target) =>
            pickFreeFloorObjectCell(dg, target, pl, target.x, target.y, (x, y) => x !== target.x || y !== target.y);
          const _teleportBlocked = (messages) => {
            if (!hasCursedTeleportPentacle(dg)) return false;
            messages.push("呪われたテレポートの魔方陣がテレポートを阻んだ！");
            return true;
          };
          _resolveMonsterWandBolt(m, dg, pl, ml, {
            dx, dy, boltColor: "teleport_wand", reflectColor: "#ff9900", wandLabel: "テレポート",
            fireMsg: `${m.name}が${_wandBlessed ? "祝福された" : ""}テレポートの杖を振った！`,
            ignoreStatusProtection: true,
            itemNameFn: _wbItemNameFn, bbNameFn: _wbBbNameFn,
            onPlayerHit: (mlx) => {
              if (_wandBlessed) {
                _applyMonsterWandEffect("warp", "player", pl, dx, dy, mlx);
                return;
              }
              if (_teleportBlocked(mlx)) return;
              const _rp = _tpRand(pl.x, pl.y);
              if (_rp) {
                const _tpFromX = pl.x, _tpFromY = pl.y;
                pl.x = _rp.x; pl.y = _rp.y;
                pl.immobileTurns = 0;
                pl.potConfinedTurns = 0;
                pushPlayerTeleportAnim(_tpFromX, _tpFromY, pl.x, pl.y);
                mlx.push("テレポートの魔法弾を受けた！どこかへテレポートした！");
              }
              else mlx.push("テレポートに失敗した。");
            },
            onMonsterHit: (mon, mlx) => {
              if (mon.forcedMoveImmune) { mlx.push(`${mon.name}は強制移動を受けない！`); return; }
              if (_wandBlessed) {
                _applyMonsterWandEffect("warp", "monster", mon, dx, dy, mlx);
                return;
              }
              if (_teleportBlocked(mlx)) return;
              const _rp = _tpRand(mon.x, mon.y, mon);
              if (_rp) { mon.x = _rp.x; mon.y = _rp.y; mlx.push(`テレポートの魔法弾が${mon.name}に命中！どこかへテレポートした！`); }
              else mlx.push("テレポートに失敗した。");
            },
            onWallReflect: (mlx) => {
              if (m.forcedMoveImmune) { mlx.push(`${m.name}は強制移動を受けない！`); return; }
              if (_wandBlessed) {
                _applyMonsterWandEffect("warp", "monster", m, -dx, -dy, mlx);
                return;
              }
              if (_teleportBlocked(mlx)) return;
              const _rp = _tpRand(m.x, m.y, m);
              if (_rp) { m.x = _rp.x; m.y = _rp.y; mlx.push(`テレポートの魔法弾が壁に跳ね返り${m.name}に命中！どこかへテレポートした！`); }
              else mlx.push(`テレポートの魔法弾が壁に跳ね返り${m.name}に命中したが失敗した！`);
            },
            onMagicReflect: (refl, mlx) => {
              if (m.forcedMoveImmune) { mlx.push(`${m.name}は強制移動を受けない！`); return; }
              if (_wandBlessed) {
                _applyMonsterWandEffect("warp", "monster", m, -dx, -dy, mlx);
                return;
              }
              if (_teleportBlocked(mlx)) return;
              const _rp = _tpRand(m.x, m.y, m);
              if (_rp) { m.x = _rp.x; m.y = _rp.y; mlx.push(`テレポートが${m.name}に反射した！どこかへテレポートした！`); }
            },
            onPlayerReflect: (mlx) => {
              if (m.forcedMoveImmune) { mlx.push(`${m.name}は強制移動を受けない！`); return; }
              if (_wandBlessed) {
                _applyMonsterWandEffect("warp", "monster", m, -dx, -dy, mlx);
                return;
              }
              if (_teleportBlocked(mlx)) return;
              const _rp = _tpRand(m.x, m.y, m);
              if (_rp) { m.x = _rp.x; m.y = _rp.y; mlx.push(`テレポートが${m.name}に反射した！どこかへテレポートした！`); }
            },
            onBigbox: (bb, mlx) => {
              if (_teleportBlocked(mlx)) return;
              /* 大箱はフロア全体の空き床から抽選する。 */
              const _bbPts = [];
              for (let _fy = 1; _fy < MH - 1; _fy++) for (let _fx = 1; _fx < MW - 1; _fx++) {
                if (!isFloorOccupancyBlocked(dg, _fx, _fy, { p: pl }))
                  _bbPts.push({ x: _fx, y: _fy });
              }
              const _rp = _bbPts.length > 0 ? pick(_bbPts) : null;
              if (_rp) { bb.x = _rp.x; bb.y = _rp.y; mlx.push(`テレポートの魔法弾が${_wbBbNameFn(bb)}に命中！どこかへテレポートした！`); }
              else mlx.push("テレポートに失敗した。");
            },
            onItem: (it, mlx) => {
              if (_teleportBlocked(mlx)) return;
              const _rp = _tpFloorObject(it);
              if (_rp) {
                const _oldX = it.x, _oldY = it.y;
                it.x = _rp.x; it.y = _rp.y;
                const _mimic = dg.monsters?.find(mn =>
                  mn.disguisedAsItem && (it.itemMimicId ? mn.id === it.itemMimicId : (mn.x === _oldX && mn.y === _oldY)));
                if (_mimic) { _mimic.x = _rp.x; _mimic.y = _rp.y; }
                mlx.push(`テレポートの魔法弾が${_wbItemNameFn(it)}に命中！どこかへテレポートした！`);
              }
              else mlx.push("テレポートに失敗した。");
            },
            onTrap: (trap, mlx) => {
              if (trap.effect === "spin" && trap.permanent) {
                mlx.push(`${trap.name}は地面に固定されていて動かせない！`);
                return;
              }
              if (_teleportBlocked(mlx)) return;
              const _rp = _tpFloorObject(trap);
              if (_rp) { trap.x = _rp.x; trap.y = _rp.y; trap.revealed = false; mlx.push(`テレポートの魔法弾が${trap.name}に命中！罠がどこかへテレポートした！`); }
              else mlx.push("テレポートに失敗した。");
            },
          });
        }
      },
      monsterDropFn: (m, dg2, ml2) => monsterDrop(m, dg2, ml2, pl),
    };
    /* 近い敵から処理することで通路でのチェーン移動を自然に解決する */
    dg.monsters.sort((a, b) =>
      (Math.abs(a.x - pl.x) + Math.abs(a.y - pl.y)) -
      (Math.abs(b.x - pl.x) + Math.abs(b.y - pl.y))
    );
    const _phase = phaseMode || "both"; // "moveOnly" | "attackOnly" | "both"
    dg.monsters.forEach((m) => {
      if (sr.current?.dungeon !== dg || m.hp <= 0) return;
      const _summonedAtActionTime = Number.isFinite(m._summonedAtActionTime)
        ? m._summonedAtActionTime
        : m._gwenSummonedAtActionTime;
      if (Number.isFinite(_summonedAtActionTime)) {
        if ((pl.actionTime || 0) <= _summonedAtActionTime) return;
        delete m._summonedAtActionTime;
        delete m._gwenSummonedAtActionTime;
      }
      if (_phase === "attackOnly") {
        /* 移動した敵は攻撃フェーズをスキップ（speed<=1のみ。倍速敵は移動後も攻撃できる） */
        if (m._movedThisTurn) { delete m._movedThisTurn; return; }
        /* 攻撃フェーズ：「総アクション数 - 移動フェーズで使ったアクション数」分だけ攻撃できる
           例：speed=2で1歩移動した場合 → 残り1アクション分だけ攻撃可能 */
        const _totalActions = m._phaseActionCount ?? 1;
        const _movesMade = m._movesMadeThisPhase ?? 0;
        const _atkBudget = Math.max(0, _totalActions - _movesMade);
        delete m._phaseActionCount;
        delete m._movesMadeThisPhase;
        m.turnAttacks = 0;
        for (let _ai = 0; _ai < _atkBudget; _ai++) {
          if (sr.current?.dungeon !== dg || m.hp <= 0) break;
          monsterAI(m, dg, pl, ml, { ...opts, attackOnly: true });
        }
        return;
      }
      /* moveOnly / both: ターン蓄積・turnAttacksリセットは移動フェーズで */
      /* 等速の魔方陣：部屋内では速度を固定する（通常=1回, 祝福=2回, 呪い=0.5回）（魔法無効モンスターには無効） */
      /* 封印中は魔法無効特性も落ちるので等速魔方陣の影響を受ける。倍速・鈍足は等速1に */
      const _eqPcM = !(m.magicImmune && !m.sealed) && !inMagicSealRoom(m.x, m.y, dg) && dg.pentacles?.find(pc => {
        if (pc.kind !== "equal_speed") return false;
        const _pcRoom = findRoom(dg.rooms, pc.x, pc.y);
        return _pcRoom && findRoom(dg.rooms, m.x, m.y) === _pcRoom;
      });
      const _monsterTurnRate = _eqPcM
        ? (_eqPcM.cursed ? 0.5 : (_eqPcM.blessed ? 2 : 1))
        : Math.min(3, (m.sealed ? 1 : m.speed) * ((m.foodHasteTurns || 0) > 0 ? (m.foodHasteMultiplier || 2) : 1));
      m.turnAttacks = 0;
      const _due = takeDueActions(m, pl.actionTime || 0, _monsterTurnRate);
      let _actionCount = 0;
      let _moveCount = 0; /* 移動・移動フェーズの特技で使ったアクション数 */
      for (let _ai = 0; _ai < _due; _ai++) {
        if (sr.current?.dungeon !== dg) break;
        _actionCount++;
        if (m.hp <= 0) break;
        if (_phase === "moveOnly") {
          const _bx = m.x, _by = m.y;
          const _wasSleeping = (m.sleepTurns || 0) > 0 || (m.subtype === "sleepingLion" && m.dormant);
          let spentAction = false;
          monsterAI(m, dg, pl, ml, {
            ...opts, moveOnly: true, consumeMoveAction: () => { spentAction = true; },
          });
          if (spentAction || m.x !== _bx || m.y !== _by) _moveCount++;
          /* 等速の敵だけはプレイヤーと同時に目覚める扱いにして、
             目覚めたターンの先行行動を防ぐ。倍速敵は起床後に続けて行動できる。 */
          if (_wasSleeping && _monsterTurnRate === 1) {
            m._movedThisTurn = true;
            break;
          }
        } else {
          monsterAI(m, dg, pl, ml, opts);
        }
      }
      if (_phase === "moveOnly") {
        m._phaseActionCount = _actionCount;
        m._movesMadeThisPhase = _moveCount;
      }
    });
  }, []);
  /* ポータルの魔方陣のプレイヤー転送ヘルパー（移動・ダッシュ・ターン終了で共用） */
  const playerPortalWarp = useCallback((p, st, ml) => {
    const dg = st.dungeon;
    const _tpFromX = p.x, _tpFromY = p.y;
    /* 乗り直しガード：同じポータルに居続けるだけでは再発動しない（敵と同じ扱い） */
    const _fpHere = dg.pentacles?.find(pc => pc.kind === "fixed_portal" && pc.x === p.x && pc.y === p.y);
    const _phHere = _fpHere ? null : dg.pentacles?.find(pc => pc.kind === "portal" && pc.x === p.x && pc.y === p.y);
    const _herePc = _fpHere || _phHere;
    if (!_herePc) { delete p._portalRideKey; return false; }
    const _rideKey = `${p.depth}:${_herePc.x}:${_herePc.y}:${_herePc.kind}`;
    if (p._portalRideKey === _rideKey) return false;
    p._portalRideKey = _rideKey;
    /* 固定転送（ペアのみ・ペンポータルと非接続） */
    const _fp = dg.pentacles?.find(pc => pc.kind === "fixed_portal" && pc.x === p.x && pc.y === p.y);
    if (_fp) {
      const _pair = (dg.pentacles || []).find(pc =>
        pc.kind === "fixed_portal" && pc.pairId === _fp.pairId &&
        !(pc.x === _fp.x && pc.y === _fp.y));
      if (!_pair) { ml.push(`${_fp.name}が反応したが、繋がる先がない…`); return false; }
      if (dg.monsters.some(m => monsterOccupiesCell(m, _pair.x, _pair.y))) {
        ml.push("対の転送陣が塞がっていて出られなかった！");
        return false;
      }
      p.x = _pair.x; p.y = _pair.y;
      p._portalRideKey = `${p.depth}:${_pair.x}:${_pair.y}:fixed_portal`;
      pushPlayerTeleportAnim(_tpFromX, _tpFromY, p.x, p.y);
      ml.push(`${_fp.name}から対の陣へ抜けた！`);
      if ((p.immobileTurns || 0) > 0) { p.immobileTurns = 0; ml.push("テレポートして移動封じが解けた！"); }
      if ((p.potConfinedTurns || 0) > 0) {
        p.potConfinedTurns = 0;
        delete p.potConfinedPotId;
        ml.push("テレポートして壺から出た！");
      }
      return true;
    }
    const _ph = dg.pentacles?.find(pc => pc.kind === "portal" && pc.x === p.x && pc.y === p.y);
    if (!_ph) return false;
    if (_ph.cursed) {
      const _rd = randomPlayerTeleportDest(dg, p.x, p.y);
      if (!_rd) {
        ml.push(`${_ph.name}が反応したがテレポート先がない…【呪】`);
        return false;
      }
      p.x = _rd.x; p.y = _rd.y;
      delete p._portalRideKey;
      pushPlayerTeleportAnim(_tpFromX, _tpFromY, p.x, p.y);
      ml.push(`${_ph.name}に飲まれてランダムにテレポートした！【呪】`);
      if ((p.immobileTurns || 0) > 0) { p.immobileTurns = 0; ml.push("テレポートして移動封じが解けた！"); }
      if ((p.potConfinedTurns || 0) > 0) {
        p.potConfinedTurns = 0;
        delete p.potConfinedPotId;
        ml.push("テレポートして壺から出た！");
      }
      return true;
    }
    /* 描画順サイクル：同フロア + 別フロア（祝福経由・キーアイテム未所持時のみ） */
    const _hasGoal = p.inventory?.some(i => i.type === "goal");
    const _cycle = [{ portal: _ph, dg, depth: p.depth }];
    for (const _pc of dg.pentacles) {
      if (_pc !== _ph && _pc.kind === "portal" && !_pc.cursed && !_pc.fixed) {
        _cycle.push({ portal: _pc, dg, depth: p.depth });
      }
    }
    if (!_hasGoal && sr.current.floors) {
      for (const [_dStr, _fdg] of Object.entries(sr.current.floors)) {
        if (!_fdg.pentacles) continue;
        const _fd = parseInt(_dStr);
        for (const _pc of _fdg.pentacles) {
          if (_pc.kind !== "portal" || _pc.cursed || _pc.fixed) continue;
          if (!(_ph.blessed && _pc.blessed)) continue;
          _cycle.push({ portal: _pc, dg: _fdg, depth: _fd });
        }
      }
    }
    if (_cycle.length < 2) {
      if (_hasGoal && _ph.blessed) ml.push("キーアイテムの力がポータルの力を打ち消した！");
      return false;
    }
    _cycle.sort((a, b) => (a.portal.drawOrder || 0) - (b.portal.drawOrder || 0));
    const _idx = _cycle.findIndex(e => e.portal === _ph);
    let _dest = null;
    for (let _off = 1; _off < _cycle.length; _off++) {
      const _cand = _cycle[(_idx + _off) % _cycle.length];
      if (_cand.dg.monsters.some(m => monsterOccupiesCell(m, _cand.portal.x, _cand.portal.y))) continue;
      _dest = _cand; break;
    }
    if (!_dest) { ml.push("どのポータルも塞がっていて出られなかった！"); return false; }
    if (_dest.depth === p.depth) {
      p.x = _dest.portal.x; p.y = _dest.portal.y;
      ml.push(`ポータルから${_dest.portal.name}へ抜けた！`);
    } else {
      const _srcDepthP = p.depth;
      declareFloorExitTheft(p, sr.current.dungeon, ml);
      sr.current.dungeon.monsters = sr.current.dungeon.monsters.filter((monster) => !monster.isPlayerClone);
      const _oldStalkerP = sr.current.dungeon?.monsters?.find(m => m.baseKind === "boss_flock_stalker");
      if (_oldStalkerP && !_oldStalkerP._hasStolenBook && !_oldStalkerP.stolenGoalItem) {
        sr.current._flockStalkerSnapshot = {
          hp: _oldStalkerP.hp,
          mp: _oldStalkerP.mp,
          _hasStolenBook: _oldStalkerP._hasStolenBook,
          stolenGoalItem: _oldStalkerP.stolenGoalItem,
        };
        sr.current.dungeon.monsters = sr.current.dungeon.monsters.filter(m => m !== _oldStalkerP);
      }
      _dest.dg.monsters = _dest.dg.monsters.filter((monster) => !monster.isPlayerClone);
      suspendFloor(sr.current.dungeon, p);
      sr.current.floors[p.depth] = sr.current.dungeon;
      delete sr.current.floors[_dest.depth];
      sr.current.dungeon = _dest.dg;
      st.dungeon = _dest.dg;
      p.depth = _dest.depth;
      p.x = _dest.portal.x; p.y = _dest.portal.y;
      spawnFlockStalker(st, p, _dest.dg, ml, _dest.depth > _srcDepthP ? 1 : -1);
      synchronizeFloorArrival(st, _dest.dg);
      sr.current.floorTurns = st.floorTurns;
      sr.current.maxReachedFloor = st.maxReachedFloor;
      resumeFloor(_dest.dg, p);
      refreshFOV(_dest.dg, p);
      ml.push(`ポータルから地下${_dest.depth}階の${_dest.portal.name}へ抜けた！`);
    }
    p._portalRideKey = `${p.depth}:${_dest.portal.x}:${_dest.portal.y}:portal`;
    pushPlayerTeleportAnim(_tpFromX, _tpFromY, p.x, p.y);
    if ((p.immobileTurns || 0) > 0) { p.immobileTurns = 0; ml.push("テレポートして移動封じが解けた！"); }
    if ((p.potConfinedTurns || 0) > 0) {
      p.potConfinedTurns = 0;
      delete p.potConfinedPotId;
      ml.push("テレポートして壺から出た！");
    }
    return true;
  }, []);
  const chgFloor = useCallback((pl, dir, pitfall = false, { stairs = false } = {}) => {
    const _pitfallFromX = pl.x, _pitfallFromY = pl.y;
    const nd = pl.depth + dir;
    if (nd < 1) return null;
    const _maxD = sr.current.maxDepth;
    /* 最下層から落とし穴 → 隠し宝部屋 */
    const _isLastFloorPitfall = pitfall && _maxD !== null && pl.depth >= _maxD && dir > 0;
    if (!sr.current.floors) sr.current.floors = {};
    /* 店の商品を持ったまま階層を離脱した場合は即座に泥棒状態にする */
    declareFloorExitTheft(pl, sr.current.dungeon);
    sr.current.dungeon.monsters = sr.current.dungeon.monsters.filter((monster) => !monster.isPlayerClone);
    const _oldStalker = sr.current.dungeon?.monsters?.find(m => m.baseKind === "boss_flock_stalker");
    if (_oldStalker && !_oldStalker._hasStolenBook && !_oldStalker.stolenGoalItem) {
      sr.current._flockStalkerSnapshot = {
        hp: _oldStalker.hp,
        mp: _oldStalker.mp,
        _hasStolenBook: _oldStalker._hasStolenBook,
        stolenGoalItem: _oldStalker.stolenGoalItem,
      };
      sr.current.dungeon.monsters = sr.current.dungeon.monsters.filter(m => m !== _oldStalker);
    }
    suspendFloor(sr.current.dungeon, pl, { stairs });
    sr.current.floors[pl.depth] = sr.current.dungeon;
    const _saved = sr.current.floors[nd];
    let d;
    if (_isLastFloorPitfall) {
      /* 隠し宝部屋を生成 */
      d = _saved || generateSessionFloor(sr.current, nd, { pitfall });
      if (_saved) delete sr.current.floors[nd];
    } else if (_saved) {
      d = _saved;
      delete sr.current.floors[nd];
    } else {
      d = generateSessionFloor(sr.current, nd, { pitfall });
    }
    if (sr.current?._abyssTomeAcquired || pl.inventory?.some(i => i.name === "深淵の禁書" || i.type === "goal")) {
      d.monsters = (d.monsters || []).filter(m => m.baseKind !== "boss_flock" && m.baseKind !== "boss_flock_revenge");
    }
    setDungeonAllBcKnown(d, !!sr.current.allBcKnown);
    if (!sr.current.allBcKnown) {
      d.bigboxes?.forEach(bb => {
        if (bb.revealed === true) markBigboxKindIdentified(sr.current, bb);
      });
    }
    /* 最下層：isLastFloor 未設定なら必ずキーアイテムを配置
       （落とし穴プリキャッシュや呪いテレポで _saved が先行生成された場合も救済） */
    if (!_isLastFloorPitfall && _maxD !== null && nd >= _maxD && !d.isLastFloor && !d.isTreasureRoom && sr.current.dungeonType !== "tutorial") {
      prepareLastFloor(d, sr.current.dungeonType || "beginner");
    }
    pl.depth = nd;
    /* 最深層に到着時、goalアイテムが所持品にもフロアにもなければ再配置 */
    if (_maxD !== null && nd >= _maxD && d.isLastFloor && sr.current.dungeonType !== "tutorial") {
      const _hasGoalInv = pl.inventory?.some(i => i.type === "goal");
      const _hasGoalFloor = d.items.some(i => i.type === "goal");
      if (!_hasGoalInv && !_hasGoalFloor) {
        const _dt = sr.current.dungeonType || "beginner";
        const _gtmpl = GOAL_ITEMS[_dt] || GOAL_ITEMS.beginner;
        const _goalPos = getLastFloorGoalPosition(d);
        if (d.map[_goalPos.y]?.[_goalPos.x] === T.BWALL) d.map[_goalPos.y][_goalPos.x] = T.FLOOR;
        const _goalItem = { ..._gtmpl, id: uid(), x: _goalPos.x, y: _goalPos.y };
        markItemIdentifiedForDungeon(_goalItem, d);
        d.items.push(_goalItem);
        const _hasLiveBoss = (d.monsters || []).some(m => m.isBoss && !m.relicGuardian && (m.hp ?? 0) > 0);
        if (!d.isBossFloor || _hasLiveBoss) {
          buildGoalBarrier(d, _goalPos, { avoidPos: d.stairUp });
        }
      }
    }
    if (!sr.current.allBcKnown) {
      d.bigboxes?.forEach(bb => { if (bb.revealed === undefined) bb.revealed = false; });
    }
    /* 階段欠落の安全網（最深層・宝部屋は下りなし） */
    ensureStairsPresent(d, {
      isLastFloor: !!(d.isLastFloor || d.isTreasureRoom || (_maxD !== null && nd >= _maxD && sr.current.dungeonType !== "tutorial")),
      p: pl,
    });
    /* チュートリアルは教材として明示した道具だけ識別済みにする。 */
    if (sr.current.dungeonType === "tutorial") {
      d.items.forEach(it => {
        if (!it.preIdent) return;
        const _k = getIdentKey(it);
        if (_k) sr.current.ident.add(_k);
      });
    }
    if (pitfall) {
      const _pfTarget = pickPitfallLandingCell(d);
      if (_pfTarget) {
        for (const _m of (d.monsters || [])) {
          if (_m.disguisedAsItem || (_m.hp ?? 1) <= 0) continue;
          if (!monsterOccupiesCell(_m, _pfTarget.x, _pfTarget.y)) continue;
          const _dest = findStairArrivalRelocateCell(d, _m, _pfTarget);
          if (_dest) { _m.x = _dest.x; _m.y = _dest.y; }
        }
        pl.x = _pfTarget.x;
        pl.y = _pfTarget.y;
      }
    } else {
      const _stTarget = dir > 0 ? d.stairUp : (d.stairDown || d.stairUp);
      /* 到着マスに敵がいるとプレイヤーと重なるので、その敵だけを近くの安全なマスへ移す */
      if (_stTarget) {
        for (const _m of (d.monsters || [])) {
          if (_m.disguisedAsItem || (_m.hp ?? 1) <= 0) continue;
          if (!monsterOccupiesCell(_m, _stTarget.x, _stTarget.y)) continue;
          const _dest = findStairArrivalRelocateCell(d, _m, _stTarget);
          if (_dest) { _m.x = _dest.x; _m.y = _dest.y; }
        }
      }
      pl.x = _stTarget.x;
      pl.y = _stTarget.y;
    }
    d.monsters = d.monsters.filter((monster) => !monster.isPlayerClone);
    const _firstVisit = !_saved || !!d._preGenerated;
    delete d._preGenerated;
    if (_saved && !_firstVisit) resumeFloor(d, pl);
    refreshFOV(d, pl);
    /* 落とし穴・ランダム階層移動は同座標でも、落下してから出現する待機を必ず入れる */
    if (pitfall) pushPlayerTeleportAnim(_pitfallFromX, _pitfallFromY, pl.x, pl.y, true);
    synchronizeFloorArrival(sr.current, d);
    d._firstVisit = _firstVisit;
    return d;
  }, []);
  const withPitfallBag = useCallback((fn) => {
    const _pfBag = [];
    const sourceDepth = sr.current.player.depth;
    setPitfallBag(_pfBag);
    try { fn(); } finally { clearPitfallBag(); }
    if (!sr.current.floors) sr.current.floors = {};
    processPitfallBag(_pfBag, sr.current.floors, sourceDepth, sr.current);
  }, []);
  /* プレイヤーが深淵の禁書を取得した時に10F/25Fの既存フロックを消滅させる */

  const spawnFlockStalker = useCallback((st, p, dg, ml, dir) => {
    if (!st || !p || !dg || st.dungeonType !== "legend") return false;
    const hasAbyssTome = p.inventory?.some(i => i.name === "深淵の禁書" || i.type === "goal");
    if (!hasAbyssTome) return false;
    if (p.flockStalkerKilled || st.flockStalkerKilled) return false;

    const isReturning = dir === -1 || (st._flockStalkerActive && dir != null);
    if (!isReturning && !st._flockStalkerActive) return false;
    if (p.depth > 10 && !st._flockStalkerActive) return false;

    if (dg.monsters?.some(m => m.baseKind === "boss_flock_stalker")) return false;

    let candidates = [];
    for (let y = 0; y < MH; y++) {
      for (let x = 0; x < MW; x++) {
        if (dg.map[y]?.[x] !== T.FLOOR) continue;
        if (x === p.x && y === p.y) continue;
        if (dg.monsters?.some(m => monsterOccupiesCell(m, x, y))) continue;
        if (statueAt(dg, x, y)) continue;
        if (dg.pentacles?.some(pc => pc.kind === "sanctuary" && pc.x === x && pc.y === y)) continue;
        if (dg.hiddenRooms?.some(hr => x >= hr.x && x < hr.x + hr.w && y >= hr.y && y < hr.y + hr.h)) continue;
        if (Math.max(Math.abs(x - p.x), Math.abs(y - p.y)) >= 4) {
          candidates.push([x, y]);
        }
      }
    }
    if (candidates.length === 0) {
      for (let y = 0; y < MH; y++) {
        for (let x = 0; x < MW; x++) {
          if (dg.map[y]?.[x] !== T.FLOOR) continue;
          if (x === p.x && y === p.y) continue;
          if (dg.monsters?.some(m => monsterOccupiesCell(m, x, y))) continue;
          if (statueAt(dg, x, y)) continue;
          if (dg.pentacles?.some(pc => pc.kind === "sanctuary" && pc.x === x && pc.y === y)) continue;
          if (dg.hiddenRooms?.some(hr => x >= hr.x && x < hr.x + hr.w && y >= hr.y && y < hr.y + hr.h)) continue;
          candidates.push([x, y]);
        }
      }
    }
    if (candidates.length === 0) return false;
    const [x, y] = pick(candidates);

    const isFirstEncounter = !st._flockStalkerActive;
    st._flockStalkerActive = true;

    const stalker = makeMonsterFromBase(FLOCK_STALKER_BOSS, 1, x, y, {
      aware: true,
      dormant: false,
      lastPx: p.x,
      lastPy: p.y,
    });
    if (st._flockStalkerSnapshot) {
      stalker.hp = Math.min(stalker.maxHp, st._flockStalkerSnapshot.hp);
      stalker.mp = Math.min(stalker.maxMp, st._flockStalkerSnapshot.mp);
      stalker._flockHpDialogueSnapshot = stalker.hp;
      if (st._flockStalkerSnapshot._hasStolenBook) stalker._hasStolenBook = true;
      if (st._flockStalkerSnapshot.stolenGoalItem) stalker.stolenGoalItem = st._flockStalkerSnapshot.stolenGoalItem;
    }

    dg.monsters.push(stalker);
    if (isFirstEncounter) {
      ml.push("背後から凄まじい魔力を感じる……！ 執念のフロックが追いかけてきた！");
      ml.push(`執念のフロック「${pick(FLOCK_STALKER_SPAWN_LINES)}」`);
    } else {
      ml.push("執念のフロックが追いかけてきた！");
      ml.push(`執念のフロック「${pick(FLOCK_STALKER_PURSUIT_LINES)}」`);
    }
    return true;
  }, []);

  const spawnRelicGuardian = useCallback((st, p, dg, ml) => {
    if (!st || !p || !dg || st.dungeonType === "tutorial" || !p.inventory?.some((item) => item.type === "goal")) return false;
    const candidates = [];
    for (let y = 0; y < MH; y++) {
      for (let x = 0; x < MW; x++) {
        if (dg.map[y]?.[x] !== T.FLOOR) continue;
        if (x === p.x && y === p.y) continue;
        if (dg.monsters?.some((monster) => monsterOccupiesCell(monster, x, y))) continue;
        if (statueAt(dg, x, y)) continue;
        if (dg.pentacles?.some((pc) => pc.kind === "sanctuary" && pc.x === x && pc.y === y)) continue;
        if (dg.hiddenRooms?.some((hr) => x >= hr.x && x < hr.x + hr.w && y >= hr.y && y < hr.y + hr.h)) continue;
        candidates.push([x, y]);
      }
    }
    if (candidates.length === 0) return false;
    const [x, y] = pick(candidates);
    const spawnCount = Math.max(0, Number(st.relicGuardianSpawnCount) || 0) + 1;
    st.relicGuardianSpawnCount = spawnCount;
    dg.monsters.push(makeRelicGuardian({ x, y, spawnCount, lastPx: p.x, lastPy: p.y }));
    ml.push(`キーアイテムを察知した遺物の番人が現れた！（${spawnCount}回目）`);
    return true;
  }, []);
  const endTurn = useCallback(
    (st, p, ml, extraOpts = {}) => withLargeMonsterDamageTurn(p, () => {
      installPlayerHpMessageHook(ml, p);
      placeFallenEntities(st.dungeon, [], { player: p, actionTime: p.actionTime || 0 });
      /* 落とし穴バッグをセット — moveMons内のmonsterDropなどで発動した落とし穴を収集 */
      const _etPfBag = [];
      let _etSourceDepth = p.depth;
      setPitfallBag(_etPfBag);
      const _etStartHp = p.hp;
      const _clock = beginPlayerTurnClock(p, { idleBeat: !!extraOpts.idleBeat });
      const _timeStopActive = (st.dungeon.timeStopTurns || 0) > 0;
      const _timeStopJustStarted = !!st.dungeon._timeStopJustStarted;
      const _worldTick = _clock.worldTicks > 0 && !_timeStopActive;
      if (_worldTick) {
        st.floorTurns = (st.floorTurns || 0) + 1;
        st.dungeon.floorTurns = st.floorTurns;
        tickDamagedFoodReveals(st.dungeon);
        const _activatedVaults = activateDimensionalVaults(st.dungeon, p, ml);
        if (_activatedVaults.size > 0) showFirstEncounterTip("dimensional_vault");
        advanceDimensionalVaults(st.dungeon, ml, {
          skipVaultIds: _activatedVaults,
          itemName: (item) => itemDisplayName(item, st.fakeNames, st.ident, st.nicknames),
          onExpireHitokuibako: (item) => !!revealHitokuibakoOnItemChange(st.dungeon, item, p, ml, { x: item.x, y: item.y }),
        });
        advancePlayerUpkeep(p, ml, {
          hasAbility,
          hasRingEffect,
          calcHungerDrainRate,
          onHungerDamageStarted: signalHungerWarn,
        });
        /* 闘気防具：毎ターン隣接する敵全員に2ダメージ */
        applyArmorAura(p, st.dungeon, ml, {
          hasAbility,
          killMonster: (monster) => killMonster(monster, st.dungeon, p, ml, lu),
        });
        advanceEarlyStatusTimers(p, ml);
        const _terrainTrap = advancePlayerTerrainEffects(p, st.dungeon, ml, {
          fireTrapFn: (trap, player, dungeon, messages) => {
            trackTrap(trap);
            showFirstEncounterTip("trap");
            return fireTrapPlayer(trap, player, dungeon, messages,
              (item) => itemDisplayName(item, st.fakeNames, st.ident, st.nicknames), lu, { ident: st.ident, bbFn: bigboxAddItem });
          },
        });
        if (_terrainTrap === "pitfall" && p.hp > 0) {
          /* プレイヤー自身がターン途中で落ちたら、落下物バッグの基準階を付け替える
             （付け替えないと、この後に新しい階で落ちた敵が元の階基準で同じ階へ再配置される） */
          if (_etPfBag.length > 0) {
            processPitfallBag(_etPfBag, st.floors, _etSourceDepth, st);
            _etPfBag.length = 0;
          }
          const nextDungeon = chgFloor(p, 1, true);
          _etSourceDepth = p.depth;
          if (nextDungeon) {
            st.dungeon = nextDungeon;
            ml.push(`地下${p.depth}階に落ちた！`);
            spawnFlockStalker(st, p, nextDungeon, ml, 1);
          }
        }
        resolvePlayerPentacleEffects(p, st.dungeon, ml, {
          inMagicSealRoom,
          inCursedMagicSealRoom,
          hasCursedExplosionPentacle,
          hasLightningResist,
          reduceLightningDamage,
          lightningResistDamageLabel,
          applyLightningToInventory,
          lu,
          getItemName: (item) => itemDisplayName(item, st.fakeNames, st.ident, st.nicknames),
        });
        /* ===== 魔方陣の消耗：上に乗っていると30ターンで消滅（固定転送は対象外） ===== */
        advancePentacleWear(p, st.dungeon, ml);
        checkShopTheft(p, st.dungeon, ml);
        advancePlayerSpeedPhase(p, st.dungeon, ml, {
          findRoom,
          inMagicSealRoom,
          tickBubbleGold,
        });
      }
      /* モンスターハウストリガー：毎ターン冒頭で確認（ダッシュ・通常移動どちらでも確実に発動） */
      if (!_timeStopActive) triggerMonsterHouseWithTip(st.dungeon, p, ml);
      /* 倍速付与でその拍の敵行動を全キャンセル。初回訪問も敵は動かない。 */
      const _freeze = finishPlayerTurnClock(p, st.dungeon.monsters);
      let _skipMonAct = _timeStopActive || _freeze || !!st.dungeon._firstVisit;
      if (st.dungeon._firstVisit) st.dungeon._firstVisit = false;
      if (_skipMonAct) syncActorsToClock(st.dungeon.monsters, p.actionTime || 0);
      /* ===== 4フェーズターン制 ===== */
      /* Phase 2: モンスター移動フェーズ（攻撃なし） */
      const _monAnimation = createMonsterTurnAnimation();
      const _monSnap = snapshotMonsterPositions(st.dungeon.monsters);
      if (!_skipMonAct) withEnemyDamageContext(p, () => moveMons(st.dungeon, p, ml, "moveOnly"));
      /* Capture monster position changes for animation + mark movers */
      collectMonsterMoves(_monAnimation, st.dungeon.monsters, _monSnap);
      if (!_timeStopActive) transitMonstersThroughPortals(st, p, ml, _monSnap, { randomTeleportDest });
      /* 特殊飛び道具：敵の移動後に進め、移動経路との交差も命中扱いにする */
      if (!_skipMonAct || _worldTick) {
        withEnemyDamageContext(p, () => advanceSpecialProjectiles(st.dungeon, p, ml, lu, _monSnap, bigboxAddItem));
      }
      /* テレポート等でポータルの上に着地していたらワープ（移動・ダッシュで既に転送済みならスキップ。居続けるだけでは乗り直しガードで発動しない） */
      if (_worldTick) {
        if (!st._portalWarpedThisTurn && p.hp > 0) {
          playerPortalWarp(p, st, ml);
        }
        delete st._portalWarpedThisTurn;
      }
      /* Phase 3: 罠・爆発の発火フェーズ（敵移動後、攻撃前） */
      const { spinFired: _spinFired, spinPitfall: _spinPitfall } = _timeStopActive
        ? { spinFired: false, spinPitfall: false }
        : resolveTurnHazards(st, p, ml, {
            doExplosion,
            runMineExplosion,
            doTimeBombExplosion,
            fireTrapPlayer: (trap, player, dungeon, messages, nameFn, luFn, ctx = {}) =>
              fireTrapPlayer(trap, player, dungeon, messages, nameFn, luFn, { ...ctx, bbFn: bigboxAddItem }),
            getItemName: (item) => itemDisplayName(item, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames),
            lu,
            ident: sr.current?.ident,
            tickTimedEffects: _worldTick,
            worldTicks: _clock.worldTicks,
          });
      if (_spinPitfall && p.hp > 0) {
        const _spNd = chgFloor(p, 1, true);
        if (_spNd) { st.dungeon = _spNd; spawnFlockStalker(st, p, _spNd, ml, 1); }
      }
      /* Phase 4: モンスター攻撃フェーズ（移動なし） */
      const _arrivedMidTurn = !!st.dungeon._firstVisit;
      if (_arrivedMidTurn) {
        st.dungeon._firstVisit = false;
        syncActorsToClock(st.dungeon.monsters, p.actionTime || 0);
      }
      const _attackPhase = runMonsterAttackPhase(st.dungeon, p, ml, {
        skipMonsterActions: _skipMonAct || _arrivedMidTurn,
        spinFired: _spinFired,
        moveMons,
      });
      /* 突進は攻撃フェーズ中に座標が変わるため、ここで移動イベントを回収する。 */
      collectChargerMoves(_monAnimation, st.dungeon.monsters);
      if (_attackPhase.hitEvents.length > 0) {
        collectMonsterAttackEvents(_monAnimation, _attackPhase.hitEvents, _attackPhase.lunges, _attackPhase.hadActualHit, p);
      }
      monMovesRef.current = _monAnimation;
      if (_worldTick) {
        advanceMonsterUpkeep(st.dungeon, p, ml, {
          hasCursedExplosionPentacle,
          inMagicSealRoom,
          inCursedMagicSealRoom,
          onMonsterDefeated: (monster, { killerMon = null } = {}) => {
            killMonster(monster, st.dungeon, p, ml, lu, false, killerMon);
          },
          onFloatExpired: (monster) => {
            drownMonsterIfNeeded(monster, st.dungeon, p, ml, lu);
          },
        });
        /* ===== 新ペン魔方陣の毎ターン効果 ===== */
        if (st.dungeon.pentacles?.length > 0 && p.hp > 0) {
          const _dg2 = st.dungeon;
          /* 罠生成の魔方陣が作る罠も、そのダンジョン・階層で許可されたものだけにする */
          const _pickTrapForPentacle = () => createTrapInstance(pickTrap(trapPoolForDungeon(_dg2.dungeonType ?? null, p?.depth ?? ((_dg2.depth ?? 0) + 1))));
          for (const _pc of [..._dg2.pentacles]) {
            if (!_dg2.pentacles.includes(_pc)) continue;
            resolveTeleportAndTrapPentacleEffect(_pc, _dg2, p, ml, {
              findRoom, inMagicSealRoom, random: Math.random, randomTeleportDest,
              pick, rng, T, pickTrap: _pickTrapForPentacle, uid, removeTrap,
            });
            if (!_dg2.pentacles.includes(_pc)) continue;
            resolveStoneAndHealingPentacleEffect(_pc, _dg2, p, ml, {
              findRoom,
              inMagicSealRoom,
              inCursedMagicSealRoom,
              random: Math.random,
              pick,
              rng,
              T,
              hasAbility,
              makeMagicStone,
              placeItemAt,
              absorbProjectileItem: (monster, item, pc, messages) => absorbProjectileIntoMonster(monster, item, _dg2, p, messages, lu, {
                bbFn: bigboxAddItem,
                sourceIsPlayer: false,
                messagePrefix: `${pc.name}の`,
              }),
              onMonsterDefeated: (monster, { killerMon = null, noBone = false, noExp = false } = {}) => {
                /* ラクガキ魔の魔方陣による撃破は、所有者のキル扱いにする。 */
                const killerAlive = !!killerMon &&
                  _dg2.monsters.includes(killerMon) &&
                  (killerMon.hp ?? 0) > 0;
                /* 描き手自身が同じ魔方陣で倒れた後も対象の撃破処理は完了させる。 */
                const suppressExperience = noExp || (!!killerMon && !killerAlive);
                killMonster(monster, _dg2, p, ml, lu, suppressExperience, killerAlive ? killerMon : null, false, noBone);
              },
            });
          }
        }
      }
      /* そのターン中の転送・強制移動で後から内部区画へ入った場合も、
       * 入口アイコンを踏んだかどうかに関係なく即時に発動させる。 */
      const _lateActivatedVaults = _timeStopActive
        ? new Set()
        : activateDimensionalVaults(st.dungeon, p, ml);
      if (_lateActivatedVaults.size > 0) showFirstEncounterTip("dimensional_vault");
      refreshFOV(st.dungeon, p);
      applyVisibilityOverrides(st.dungeon, p, { findRoom, inMagicSealRoom });
      if (_worldTick) {
        const _dg = st.dungeon;
        /* キーアイテム所持中は、同じフロアでも100ターンごとに番人が再出現する。 */
        if (st.floorTurns > 0 && st.floorTurns % 100 === 0 && p.hp > 0) {
          spawnRelicGuardian(st, p, _dg, ml);
        }
        /* 通常モンスター発生: 30T固定、魔物呼び1個→15T、2個→5T */
        if (
          _dg.nextSpawnTurn !== undefined &&
          p.turns >= _dg.nextSpawnTurn &&
          p.hp > 0 &&
          !_dg.noNaturalSpawn
        ) {
          const _rawCands = [];
          for (let _sy = 0; _sy < MH; _sy++) {
            for (let _sx = 0; _sx < MW; _sx++) {
              if (_dg.map[_sy][_sx] !== T.FLOOR) continue;
              if (_sx === p.x && _sy === p.y) continue;
              if (monsterAt(_dg, _sx, _sy)) continue;
              if (!isMonsterSpawnCellAllowed(_dg, _sx, _sy)) continue;
              _rawCands.push([_sx, _sy]);
            }
          }
          const _cands = keepMonsterSpawnSightCells(_dg, _rawCands, p);
          if (_cands.length > 0) {
            const [_cx, _cy] = pick(_cands);
            const _poolFloor = pickSpawnPoolFloor({
              dungeonType: _dg.dungeonType ?? st.dungeonType ?? null,
              currentFloor: p.depth,
              maxReachedFloor: st.maxReachedFloor ?? _dg.maxReachedFloor ?? p.depth,
              maxFloors: st.maxDepth ?? _dg.maxFloors ?? p.depth,
            });
            _dg.monsters.push(makeMonster(p.depth - 1, _cx, _cy, {
              dungeonType: _dg.dungeonType ?? null,
              excludeWaterOnly: true,
              poolFloor: _poolFloor,
              existingMonsters: _dg.monsters,
            }));
          }
          const _spawnRingCount = (p.rings || []).filter(r => r && r.effect === "spawn_ring").length;
          const _spawnInterval = _spawnRingCount >= 2 ? 5 : _spawnRingCount === 1 ? 15 : 30;
          _dg.nextSpawnTurn = p.turns + _spawnInterval;
        }
        /* 長居ペナルティ: 同フロア1000ターン以上滞在で30Tごとに別枠スポーン */
        if (st.floorTurns >= 1000 && (st.floorTurns - 1000) % 30 === 0 && p.hp > 0 && _dg.dungeonType !== "tutorial" && !_dg.noNaturalSpawn) {
          const _penaltySpecs = [];
          const _ghostBase = MONS.find(m => m.baseKind === "rockspirit");
          if (_ghostBase) _penaltySpecs.push({ base: _ghostBase, level: 3 });
          for (const _penaltyBase of MONS.filter(m => m.penaltyOnly)) {
            _penaltySpecs.push({ base: _penaltyBase, level: 1 });
          }
          const _penaltySpec = _penaltySpecs.length > 0 ? pick(_penaltySpecs) : null;
          if (_penaltySpec) {
            const _ghostRaw = [];
            for (let _gy = 0; _gy < MH; _gy++) {
              for (let _gx = 0; _gx < MW; _gx++) {
                if (_dg.map[_gy][_gx] !== T.FLOOR) continue;
                if (_gx === p.x && _gy === p.y) continue;
                if (monsterAt(_dg, _gx, _gy)) continue;
                if (!isMonsterSpawnCellAllowed(_dg, _gx, _gy)) continue;
                _ghostRaw.push([_gx, _gy]);
              }
            }
            const _ghostCands = keepMonsterSpawnSightCells(_dg, _ghostRaw, p);
            if (_ghostCands.length > 0) {
              const [_gx, _gy] = pick(_ghostCands);
              const _penaltyMonster = makeMonsterFromBase(_penaltySpec.base, _penaltySpec.level, _gx, _gy, {
                aware: true, lastPx: p.x, lastPy: p.y,
              });
              _penaltyMonster.dir = { x: 0, y: 1 };
              _dg.monsters.push(_penaltyMonster);
              setMsgs(prev => [...prev, `長居しすぎたせいか、${_penaltyMonster.name}が現れた！`]);
            }
          }
        }
        /* 警備員発生: shopTheft時、10Tごとに別途発生 */
        if (
          _dg.shopTheft &&
          p.hp > 0 &&
          p.turns >= (_dg.nextGuardSpawnTurn ?? p.turns)
        ) {
          const _graw = [];
          for (let _sy = 0; _sy < MH; _sy++) {
            for (let _sx = 0; _sx < MW; _sx++) {
              if (_dg.map[_sy][_sx] !== T.FLOOR) continue;
              if (_sx === p.x && _sy === p.y) continue;
              if (monsterAt(_dg, _sx, _sy)) continue;
              if (!isMonsterSpawnCellAllowed(_dg, _sx, _sy)) continue;
              _graw.push([_sx, _sy]);
            }
          }
          const _gcands = keepMonsterSpawnSightCells(_dg, _graw, p);
          if (_gcands.length > 0) {
            const [_cx, _cy] = pick(_gcands);
            _dg.monsters.push(makeGuard(_cx, _cy, p.x, p.y));
            ml.push("手配犯として警備員が現れた！");
          }
          _dg.nextGuardSpawnTurn = p.turns + 10;
        }
      }
      if (_timeStopActive) {
        if (_timeStopJustStarted) {
          delete st.dungeon._timeStopJustStarted;
        } else {
          st.dungeon.timeStopTurns = Math.max(0, (st.dungeon.timeStopTurns || 0) - 1);
          if (st.dungeon.timeStopTurns <= 0) ml.push("時間停止が終わった。");
        }
        syncActorsToClock(st.dungeon.monsters, p.actionTime || 0);
      }
      if (p.hp <= 0) {
        /* HP0になった時点で状態異常をすべて解除する。蘇生の有無に関係なく、
           眠り・鈍足などが自動ターンを連鎖させないようにする。 */
        clearStatusEffectsOnHpZero(p);
        /* 呪われた復活の魔方陣：同部屋の蘇りをすべて封じる */
        const _reviveBlocked = isRevivalSuppressedAt(st.dungeon, p.x, p.y);
        /* 復活の魔方陣チェック：魔方陣上/同部屋（祝福）にいればHP全回復。発動では消費しない。 */
        const _revPcP = _reviveBlocked ? null : st.dungeon.pentacles?.find(pc => {
          if (pc.kind !== "revival" || pc.cursed) return false;
          if (pc.x === p.x && pc.y === p.y) return true;
          if (pc.blessed) {
            const _pr = findRoom(st.dungeon.rooms, pc.x, pc.y);
            return _pr && findRoom(st.dungeon.rooms, p.x, p.y) === _pr;
          }
          return false;
        });
        if (_revPcP) {
          p.hp = p.maxHp;
          ml.push("復活の魔方陣の力でHP全回復！");
        } else if (!_reviveBlocked && (p.mp || 0) > 0) {
          /* MPが残っていれば残MP分のHPで復活 */
          const revHp = p.mp;
          p.hp = revHp;
          p.mp = 0;
          p.mpSealTurns = MP_REVIVAL_SEAL_TURNS;
          ml.push(`HPがゼロになった！残りMP${revHp}でHP${revHp}として復活！MPは${MP_REVIVAL_SEAL_TURNS}ターン回復しない。`);
        } else {
          if (_reviveBlocked) ml.push(REVIVAL_SUPPRESS_MSG);
          ml.push("あなたは死んだ...ゲームオーバー。");
          stopSavingRun();
          runTimerRef.current?.freeze();
          const _runExtras = buildRunResultExtras(p, runTimerRef.current, {
            cleared: false,
            dungeonType: sr.current?.dungeonType || dungeonConfig?.dungeonType || "beginner",
            maxReachedFloor: sr.current?.maxReachedFloor ?? p.depth,
          });
          try {
            recordAdventureScore({
              dungeonType: sr.current?.dungeonType || dungeonConfig?.dungeonType || "beginner",
              result: "death",
              cause: p.deathCause || "不明",
              gold: p.gold,
              level: p.level,
              depth: p.depth,
              turns: p.turns,
              score: _runExtras.score,
              itemsValue: _runExtras.itemsValue,
              clearBonus: _runExtras.clearBonus,
              depthBonus: _runExtras.depthBonus,
              maxReachedFloor: _runExtras.maxReachedFloor,
              elapsedMs: _runExtras.elapsedMs,
            });
          } catch (_e) {}
          /* 死亡時点の所持品は、最後に確認できる情報として完全識別する。 */
          const identifyOnDeath = (item) => {
            if (!item) return;
            if (item._hitokuibako) {
              identifyHitokuibakoItem(item);
              if (Array.isArray(item.contents)) item.contents.forEach(identifyOnDeath);
              return;
            }
            const _identKey = getIdentKey(item);
            if (_identKey) sr.current.ident.add(_identKey);
            item.fullIdent = true;
            item.bcKnown = true;
            if (Array.isArray(item.contents)) item.contents.forEach(identifyOnDeath);
          };
          p.inventory.forEach(identifyOnDeath);
          const _deathCause = p.deathCause || "不明";
          setGameOverPortrait(pickDeathPortrait(_deathCause, undefined, p));
          setGameOverView(null);
          setGameOverSel(0);
          setShowInv(false);
          setDead(true);
          commitPendingBigboxes();
          const _gameOverPayload = {
            earnedGold: p.gold,
            depth: p.depth,
            discoveries: getDiscoveries(),
            survived: false,
            cleared: false,
            identifiedEffects: [...(sr.current?.ident || [])],
            dungeonType: sr.current?.dungeonType || dungeonConfig?.dungeonType || "beginner",
            cause: _deathCause,
            runRecorded: true,
            ..._runExtras,
          };
          onGameOverRecorded?.(_gameOverPayload);
          setGameOverResult(_gameOverPayload);
        }
      }
      /* 骨のカウントダウン：0になったらスケルトン復活（真上に誰かいたら先延ばし） */
      if (_worldTick && st.dungeon.traps && p.hp > 0) {
        const _reviveBones = st.dungeon.traps.filter(t => t.effect === "bone" && t.reviveIn !== undefined);
        for (const _bone of _reviveBones) {
          if (_bone.reviveIn > 0) { _bone.reviveIn--; continue; }
          /* 呪われた復活の魔方陣：骨からの復活を封じる */
          if (isRevivalSuppressedAt(st.dungeon, _bone.x, _bone.y)) {
            st.dungeon.traps = st.dungeon.traps.filter(t => t !== _bone);
            ml.push(REVIVAL_SUPPRESS_MSG);
            ml.push("骨は散らばって消えた。");
            continue;
          }
          /* reviveIn === 0：タイルが空くまで待機して復活 */
          const _occupied = monsterAt(st.dungeon, _bone.x, _bone.y) || (p.x === _bone.x && p.y === _bone.y);
          if (_occupied) continue; /* どかれるまで毎ターン再試行 */
          st.dungeon.traps = st.dungeon.traps.filter(t => t !== _bone);
          const _md = _bone.monData;
          const _revived = {
            ..._md, id: uid(), x: _bone.x, y: _bone.y, maxHp: _md.maxHp,
            baseSpeed: _md.speed ?? 1, turnAccum: 0, aware: true,
            dir: { x: 0, y: 0 }, lastPx: p.x, lastPy: p.y, patrolTarget: null,
          };
          st.dungeon.monsters.push(_revived);
          ml.push(`骨からスケルトンが復活した！`);
        }
      }
      /* 落下エンティティを次の階に配置 */
      clearPitfallBag();
      if (!st.floors) st.floors = {};
      processPitfallBag(_etPfBag, st.floors, _etSourceDepth, st);
      /* 階段が杖などで消えた場合の復元（最深層・宝部屋は下りを要求しない） */
      const _maxDEt = st.maxDepth;
      ensureStairsPresent(st.dungeon, {
        isLastFloor: !!(
          st.dungeon.isLastFloor ||
          st.dungeon.isTreasureRoom ||
          (_maxDEt != null && p.depth >= _maxDEt && st.dungeonType !== "tutorial")
        ),
        p,
        ml,
      });
      /* ピンチアラート：このターンの全ダメージ（薬・罠・敵含む）で再度受けたら死ぬ場合に警告 */
      if (p.hp > 0) {
        flushPlayerGutsMessage(ml, p);
        const _etDmg = Math.max(0, _etStartHp - p.hp);
        if (_etDmg > 0 && p.hp <= _etDmg) {
          ml.push({ text: "【ピンチ】このまま同じダメージを受けるとHPが0になる！", color: "#ff3333" });
          signalPinchAlert();
        }
      }
      checkPyrobolosBossReward(st.dungeon, ml, p);
      for (const floor of Object.values(st.floors || {})) checkPyrobolosBossReward(floor, ml, p);
      finishTrapActivationTurn(st);
    }),
    [moveMons, lu, chgFloor, spawnRelicGuardian, triggerMonsterHouseWithTip, showFirstEncounterTip, stopSavingRun],
  );

  /* auto-advance turns while player is sleeping, paralyzed, or slow-skipping */
  useEffect(() => {
    if (!gs?.player) return;
    /* HP0後に残った状態異常があっても、死亡処理中に自動ターンを再実行しない。 */
    if (gs.player.hp <= 0) return;
    if (shopMode) return;
    if (miniTip || showSound) return;
    if (!hasForcedTurn(gs.player)) return;
    setShowInv(false);
    setThrowMode(null);
    /* Wait for any running animation to finish before advancing */
    const tryAdvance = () => {
      if (!sr.current || showSoundRef.current) return;
      if (animBusyRef.current) {
        /* Animation still running — poll until it finishes */
        setTimeout(tryAdvance, 50);
        return;
      }
      const st = sr.current;
      const { player: p, dungeon: dg } = st;
      if (p.hp <= 0 || !hasForcedTurn(p)) return;
      const ml = installPlayerHpMessageHook([], p);
      const _forcedTurn = advanceForcedTurn(p, ml);
      endTurn(st, p, ml, { idleBeat: true });
      if (_forcedTurn.exitPotAfterTurn && p.hp > 0) {
        p.potConfinedTurns = 0;
        ml.push("壺から出た！動けるようになった。");
        resolveImprisonPotExit(p, dg, ml, lu);
      }
      /* Collect monster move animations from endTurn */
      const _ad = { playerKnockback: null, playerTeleport: null, monMoves: [], monAttacks: [], monDamages: [], monLunges: [] };
      const _monAnimData = monMovesRef.current;
      if (_monAnimData) {
        _ad.monMoves = _monAnimData.moves || [];
        _ad.monAttacks = _monAnimData.attacks || [];
        _ad.monDamages = _monAnimData.damages || [];
        _ad.monLunges = _monAnimData.lunges || [];
        monMovesRef.current = null;
      }
      const _drainedEvts = drainAnims();
      for (const _de of _drainedEvts) {
        if (_de.type === "splash" || _de.type === "petroBreath") (_ad.splashes = _ad.splashes || []).push(_de);
        else if (_de.type === "explosion" || _de.type === "lightning" || _de.type === "heal" || _de.type === "flameMantle" || _de.type === "refresh" || _de.type === "caswack" || _de.type === "deathTrap") (_ad.explosions = _ad.explosions || []).push(_de);
        else if (_de.type === "monProjectile") (_ad.monProjectiles = _ad.monProjectiles || []).push(_de);
        else if (_de.type === "monProjectileReturn") (_ad.monProjectileReturns = _ad.monProjectileReturns || []).push(_de);
        else if (_de.type === "damage") (_ad.damages = _ad.damages || []).push(_de);
        else if (_de.type === "playerKnockback") _ad.playerKnockback = _de;
        else if (_de.type === "playerTeleport") _ad.playerTeleport = _de;
      }
      const _itemArcBatches2 = drainItemArcs();
      if (_itemArcBatches2.length) {
        _ad.itemArcs = _itemArcBatches2;
        flyingItemsRef.current = new Set(_itemArcBatches2.flat().filter(a => a.itemRef).map(a => a.itemRef));
      }
      setMsgs((prev) => [...prev.slice(-80), ...ml]);
      sr.current = { ...st };
      setGs({ ...st });
      const _hasAnim = _ad.playerKnockback || _ad.playerTeleport || _ad.monMoves.length || _ad.monAttacks.length || _ad.monDamages.length || _ad.explosions?.length || _ad.splashes?.length || _ad.monProjectiles?.length || _ad.monProjectileReturns?.length || _ad.itemArcs?.length;
      if (_hasAnim) playAnim(_ad);
    };
    const _advDelay = (gs.player.potConfinedTurns || 0) > 0 ? 120 : 400;
    const timer = setTimeout(tryAdvance, _advDelay);
    return () => clearTimeout(timer);
  }, [gs, shopMode, miniTip, showSound, endTurn, playAnim, lu]);

  const performExitToHub = useCallback(() => {
    if (!onReturnToHub || !sr.current) return;
    const p = sr.current.player;
    stopSavingRun();
    runTimerRef.current?.freeze();
    const _hasGoal = p.inventory.some((it) => it.type === "goal");
    const _runExtras = buildRunResultExtras(p, runTimerRef.current, {
      cleared: _hasGoal,
      dungeonType: sr.current?.dungeonType || dungeonConfig?.dungeonType || "beginner",
      maxReachedFloor: sr.current?.maxReachedFloor ?? p.depth,
    });
    commitPendingBigboxes();
    const payload = {
      earnedGold: p.gold,
      depth: p.depth,
      discoveries: getDiscoveries(),
      survived: true,
      returnItems: [...p.inventory],
      cleared: _hasGoal,
      identifiedEffects: [...(sr.current?.ident || [])],
      dungeonType: sr.current?.dungeonType || dungeonConfig?.dungeonType || "beginner",
      cause: _hasGoal ? "クリア" : "生還",
      ..._runExtras,
    };
    setExitHubConfirm(false);
    try {
      recordAdventureScore({
        dungeonType: payload.dungeonType,
        result: _hasGoal ? "clear" : "escape",
        cause: payload.cause,
        gold: p.gold,
        level: p.level,
        depth: p.depth,
        turns: p.turns,
        score: _runExtras.score,
        itemsValue: _runExtras.itemsValue,
        clearBonus: _runExtras.clearBonus,
        depthBonus: _runExtras.depthBonus,
        maxReachedFloor: _runExtras.maxReachedFloor,
        elapsedMs: _runExtras.elapsedMs,
      });
    } catch (_e) {}
    if (_hasGoal) {
      setEndingSel(0);
      setEndingView(null);
      setShowScores(false);
      setEndingPortrait(pickClearPortrait(undefined, p));
      setEndingResult(payload);
      setShowEnding(true);
    } else {
      onReturnToHub(payload);
    }
  }, [onReturnToHub, dungeonConfig, stopSavingRun]);

  const requestExitToHub = useCallback((ml) => {
    setExitHubSel(0);
    setExitHubConfirm(true);
    ml.push("ダンジョンから脱出しますか？");
  }, []);

  const performGameOverReturnToHub = useCallback(() => {
    if (!onReturnToHub || !gameOverResult) return;
    onReturnToHub(gameOverResult);
  }, [onReturnToHub, gameOverResult]);

  const performEndingDismiss = useCallback(() => {
    setShowEnding(false);
    setEndingView(null);
    setShowScores(false);
    if (onReturnToHub && endingResult) onReturnToHub(endingResult);
  }, [onReturnToHub, endingResult]);

  /* アイテム効果による強制帰還も、通常の帰還と同じくタイム・図鑑・スコアを確定する。 */
  const returnToHubFromItem = useCallback((result) => {
    if (!onReturnToHub || !result) return;
    stopSavingRun();
    runTimerRef.current?.freeze();
    const p = sr.current?.player;
    const extras = p ? buildRunResultExtras(p, runTimerRef.current, {
      cleared: !!result.cleared,
      dungeonType: result.dungeonType || sr.current?.dungeonType || dungeonConfig?.dungeonType || "beginner",
      maxReachedFloor: sr.current?.maxReachedFloor ?? p.depth,
    }) : {};
    /* 通常帰還（performExitToHub）と同様に、大箱の図鑑確定とスコア記録も行う */
    commitPendingBigboxes();
    const merged = { ...result, ...extras, discoveries: getDiscoveries() };
    if (p) {
      try {
        recordAdventureScore({
          dungeonType: merged.dungeonType || sr.current?.dungeonType || dungeonConfig?.dungeonType || "beginner",
          result: merged.cleared ? "clear" : "escape",
          cause: merged.cleared ? "クリア" : "生還",
          gold: p.gold,
          level: p.level,
          depth: p.depth,
          turns: p.turns,
          score: extras.score,
          itemsValue: extras.itemsValue,
          clearBonus: extras.clearBonus,
          depthBonus: extras.depthBonus,
          maxReachedFloor: extras.maxReachedFloor,
          elapsedMs: extras.elapsedMs,
        });
      } catch (_e) {}
    }
    onReturnToHub(merged);
  }, [onReturnToHub, dungeonConfig, stopSavingRun]);

  const lastMoveAtRef = useRef(0);
  const act = useCallback(
    (type, dx = 0, dy = 0) => {
      if (dead || !sr.current || showSoundRef.current) return;
      if (animBusyRef.current) {
        /* 移動以外・interact以外のアクション（wait・罠探し等）はアニメ終了後に実行するためバッファ。
           interactは階段降下後のアニメ中にバッファすると昇り階段を踏んで逆行する問題があるため除外。 */
        if (type !== "move" && type !== "interact") pendingActRef.current = { type, dx, dy };
        return;
      }
      /* 移動の最終ガード：ハンドラが何重に呼ばれても1入力=1マス */
      if (type === "move") {
        const now = performance.now();
        if (now - lastMoveAtRef.current < 80) return;
        lastMoveAtRef.current = now;
      }
      if (revealModeRef.current) return;
      if (bigboxModeRef.current || gachaModeRef.current) return;
      if (nicknameModeRef.current) return;
      if (showSignRef.current) return;
      if (miniTipRef.current) return;
      if (tpSelectModeRef.current) return;
      if (identifyModeRef.current) return;
      if (floorSelectModeRef.current) return;
      if (msgLogModeRef.current) return;
      if (showSettingsRef.current || showTileEditorRef.current) return;
      if (showScoresRef.current) return;
      if (exitHubConfirmRef.current) return;
      if (mapMode) return;
      if (lookMode) return;
      if (springMode || wishMode || gachaModeRef.current || altarMode || priestMode || merchantMode) return;
      if (putMode) return;
      if (markerMode) return;
      if (spellListMode) return;
      if (debugSpellModeRef.current) return;
      if (shopModeRef.current) return;
      if (throwMode !== null && type !== "inventory") return;
      /* 足元ページから階段使用するときは inventory を閉じつつ stairs_* を通す */
      if (showInv && type !== "inventory" && type !== "stairs_down" && type !== "stairs_up") return;
      const st = sr.current,
        { player: p, dungeon: dg } = st;
      let acted = false;
      const ml = installPlayerHpMessageHook([], p);
      /* Animation data collected during this turn */
      const _ad = { playerMove: null, playerKnockback: null, playerTeleport: null, trapWait: null, attacks: [], damages: [], monMoves: [], monAttacks: [], monDamages: [], monLunges: [] };
      const _oldPx = p.x, _oldPy = p.y;
      const doStair = (dir) => {
        /* チュートリアルは最深部の証をB1Fまで持ち帰って完了。 */
        if (sr.current.dungeonType === "tutorial" && p.depth === 1 && dir < 0) {
          const _hasTutorialProof = p.inventory.some(it => it.type === "goal" && it.name === GOAL_ITEMS.tutorial.name);
          if (!_hasTutorialProof) {
            ml.push("地下3階の「訓練の証」を持ち帰ろう。");
            return;
          }
          stopSavingRun();
          runTimerRef.current?.freeze();
          const _tutorialExtras = buildRunResultExtras(p, runTimerRef.current, {
            cleared: true,
            dungeonType: "tutorial",
            maxReachedFloor: sr.current?.maxReachedFloor ?? 3,
          });
          setEndingSel(0);
          setEndingView(null);
          setShowScores(false);
          setEndingPortrait(pickClearPortrait(undefined, p));
          try {
            recordAdventureScore({
              dungeonType: "tutorial",
              result: "clear",
              cause: "クリア",
              gold: p.gold,
              level: p.level,
              depth: p.depth,
              turns: p.turns,
              score: _tutorialExtras.score,
              itemsValue: _tutorialExtras.itemsValue,
              clearBonus: _tutorialExtras.clearBonus,
              depthBonus: _tutorialExtras.depthBonus,
              maxReachedFloor: _tutorialExtras.maxReachedFloor,
              elapsedMs: _tutorialExtras.elapsedMs,
            });
          } catch (_e) {}
          setEndingResult({ earnedGold: p.gold, discoveries: getDiscoveries(), survived: true, returnItems: [...p.inventory], cleared: true, isTutorial: true, dungeonType: "tutorial", cause: "クリア", identifiedEffects: [...(sr.current?.ident || [])], ..._tutorialExtras, depth: 3 });
          setShowEnding(true);
          return;
        }
        const nd = chgFloor(p, dir, false, { stairs: true });
        if (nd) {
          st.dungeon = nd;
          ml.push(`地下${p.depth}階に${dir > 0 ? "降りた" : "昇った"}。`);
          if (nd._firstVisit && FLOOR_TITLES[nd.floorType]) ml.push(FLOOR_TITLES[nd.floorType]);
          /* ── キーアイテム所持中に上昇 → 遺物の番人が出現 ── */
          if (dir === -1) spawnRelicGuardian(st, p, nd, ml);
          spawnFlockStalker(st, p, nd, ml, dir);
          acted = true;
        }
      };
      /* 催眠中はキー入力を受け付けず、自動実行される強制行動を待つ。 */
      if ((p.hypnosisPending || 0) > 0) return;
      if (p.sleepTurns > 0 || (p.sleepInterruptedTurns || 0) > 0 || p.paralyzeTurns > 0 || (p.frozenTurns || 0) > 0 || (p.petrifiedTurns || 0) > 0 || p.slowSkip || (p.potConfinedTurns || 0) > 0 || (p.vomitStunTurns || 0) > 0) return;
      if (type === "inventory") {
        setRegisterMode(false);
        setSpellListMode(false);
        setShowInv((v) => {
          if (v) { dropModeRef.current = false; setDropMode(false); }
          return !v;
        });
        setSelIdx(0);
        setInvPage(0);
        setShowDesc(null);
        setThrowMode(null);
        setTimeout(() => ref.current?.focus(), 0);
        return;
      }
      if (p.sleepTurns > 0) {
        p.sleepTurns--;
        ml.push(p.sleepTurns > 0
          ? `眠っている...あと${p.sleepTurns}ターン`
          : "目が覚めた！");
        endTurn(st, p, ml);
        setMsgs((prev) => [...prev.slice(-80), ...ml]);
        sr.current = { ...st };
        setGs({ ...st });
        return;
      }
      if (p.paralyzeTurns > 0) {
        p.paralyzeTurns--;
        ml.push(p.paralyzeTurns > 0
          ? `金縛りにあっている...あと${p.paralyzeTurns}ターン`
          : "金縛りが解けた！");
        endTurn(st, p, ml);
        setMsgs((prev) => [...prev.slice(-80), ...ml]);
        sr.current = { ...st };
        setGs({ ...st });
        return;
      }
      if ((p.frozenTurns || 0) > 0) {
        p.frozenTurns--;
        ml.push(p.frozenTurns > 0
          ? `凍りついている...あと${p.frozenTurns}ターン`
          : "氷が解けた！動けるようになった！");
        endTurn(st, p, ml);
        setMsgs((prev) => [...prev.slice(-80), ...ml]);
        sr.current = { ...st };
        setGs({ ...st });
        return;
      }
      if (type === "move" && (dx || dy)) {
        /* ===== 捕獲状態：からめ鬼を倒すまで移動不可（攻撃は可） ===== */
        releaseInvalidCapture(p, dg, ml);
        /* ===== 混乱状態：移動方向をランダム化（捕獲判定は最終方向で行う） ===== */
        if ((p.confusedTurns || 0) > 0 || isAlcoholDirectionRandomized(p)) {
          const _cdirs = [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]];
          const _crd = pick(_cdirs);
          dx = _crd[0]; dy = _crd[1];
          ml.push((p.confusedTurns || 0) > 0
            ? "混乱して違う方向に動いた！"
            : (p.drunkenTurns || 0) > 0 ? "酩酊して違う方向に動いた！" : "酔って違う方向に動いた！");
        }
        if (p.capturedBy) {
          const _capMon = dg.monsters.find((m) => m.id === p.capturedBy);
          const _capTarget = monsterAt(dg, p.x + dx, p.y + dy);
          if (!_capTarget) {
            /* 敵がいない方向への移動は不可（隣接する敵への攻撃は可） */
            ml.push(`${_capMon.name}に${_capMon.subtype === "giantEel" ? "拘束されている" : "捕まっている"}！倒さなければ逃げられない！`);
            endTurn(st, p, ml);
            setMsgs((prev) => [...prev.slice(-80), ...ml]);
            sr.current = { ...st };
            setGs({ ...st });
            return;
          }
        }
        const nx = p.x + dx,
          ny = p.y + dy;
        p.facing = { dx, dy };
        /* アイテムモドキを拾おうとした移動は、そこへ踏み込まずに正体を現す。 */
        const _steppedItemMimic = nx >= 0 && nx < MW && ny >= 0 && ny < MH &&
          revealItemMimicAt(dg, nx, ny, p, ml, lu);
        if (_steppedItemMimic) acted = true;
        if (!_steppedItemMimic && nx >= 0 && nx < MW && ny >= 0 && ny < MH) {
          const wab = p.weapon?.ability;
          const wabHas = (id) =>
            id === wab || p.weapon?.abilities?.includes(id) || false;
          const mon = monsterAt(dg, nx, ny);
          const _attackCells = [{ x: nx, y: ny, range: 1 }];
          if (wabHas("frontal_sweep")) {
            const _dirs8 = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];
            const _dirIndex = _dirs8.findIndex(([x, y]) => x === dx && y === dy);
            if (_dirIndex >= 0) {
              for (const _sideDir of [_dirs8[(_dirIndex + 7) % 8], _dirs8[(_dirIndex + 1) % 8]]) {
                _attackCells.push({ x: p.x + _sideDir[0], y: p.y + _sideDir[1], range: 1 });
              }
            }
          }
          let _attackSlots = [];
          let _blockedAttackMon = null;
          const _addAttackSlot = (x, y, range) => {
            if (x < 0 || x >= MW || y < 0 || y >= MH) return;
            const target = monsterAt(dg, x, y);
            if (!target) return;
            if (target.bodySize > 1 && !monsterCanInteractAtRange(
              target, dg, p.x, p.y, range, (p.wallWalkTurns || 0) > 0,
            )) {
              _blockedAttackMon ||= target;
              return;
            }
            _attackSlots.push({ monster: target, x, y, range });
          };
          for (const _cell of _attackCells) _addAttackSlot(_cell.x, _cell.y, _cell.range);
          if (wabHas("reach") && dg.map[ny]?.[nx] !== T.WALL && dg.map[ny]?.[nx] !== T.BWALL) {
            const _reachX = p.x + dx * 2, _reachY = p.y + dy * 2;
            const _reachMon = monsterAt(dg, _reachX, _reachY);
            /* 正面に別の敵がいる時は突き抜けない。同じ大型敵の体へ届く場合は別の一撃として数える。 */
            if (_reachMon && (!mon || _reachMon === mon)) _addAttackSlot(_reachX, _reachY, 2);
          }
          /* 移動封じ中も実際の武器範囲で攻撃する。友好的な相手との入れ替えは移動なので行わない。 */
          if ((p.immobileTurns || 0) > 0) {
            _attackSlots = _attackSlots.filter(({ monster }) => !monster.isPlayerClone &&
              !(monster.type === "shopkeeper" &&
                (monster.state !== "hostile" || monster._npcRetaliationTargetId)));
            if (!_attackSlots.length) {
              const _imRem = p.immobileTurns - 1;
              endTurn(st, p, ml);
              ml.push(_imRem > 0 ? `移動が封じられている...あと${_imRem}ターン` : "移動封じが解けた！");
              setMsgs((prev) => [...prev.slice(-80), ...ml]);
              sr.current = { ...st };
              setGs({ ...st });
              return;
            }
          }
          if (!_attackSlots.length && _blockedAttackMon) {
            ml.push(`${_blockedAttackMon.name}は壁の向こうにいるため攻撃できない！`);
            /* 壁に阻まれた入力では時間を進めない。 */
          } else if (_attackSlots.length) {
            const _meleeKnockbackTargets = new Set();
            const _applyMeleeKnockbackAura = (attackMon) => {
              applyMeleeKnockbackAura(attackMon, dg, p, dx, dy, ml, lu, killMonster);
            };
            const _inMeleeRange = (target) => {
              const cells = [..._attackCells];
              const front = monsterAt(dg, nx, ny);
              if (wabHas("reach") && dg.map[ny]?.[nx] !== T.WALL && dg.map[ny]?.[nx] !== T.BWALL &&
                  (!front || front === target)) cells.push({ x: p.x + dx * 2, y: p.y + dy * 2, range: 2 });
              return cells.some(cell => monsterOccupiesCell(target, cell.x, cell.y) &&
                (!(target.bodySize > 1) || monsterCanInteractAtRange(
                  target, dg, p.x, p.y, cell.range, (p.wallWalkTurns || 0) > 0)));
            };
            for (const _attackSlot of _attackSlots) {
              const attackMon = _attackSlot.monster;
              const _hitX = _attackSlot.x, _hitY = _attackSlot.y;
              if (!dg.monsters.includes(attackMon) || !monsterOccupiesCell(attackMon, _hitX, _hitY) ||
                  !_inMeleeRange(attackMon)) continue;
              let _meleePerformed = false;
            const _canSwapEntityTo = (entity, tx, ty) => {
              const _tile = dg.map?.[ty]?.[tx];
              if (!_tile) return false;
              if (_tile === T.WALL || _tile === T.BWALL) return monEffectiveWallWalker(entity);
              if (_tile === T.WATER) return !!(entity.waterOnly || monEffectiveWaterWalker(entity) || monEffectiveFloat(entity));
              return true;
            };
            if (attackMon.isPlayerClone) {
              /* 分身へ歩き込むと、行商人と同じく互いの位置を入れ替える。 */
              if (mon === attackMon && Math.max(Math.abs(attackMon.x - p.x), Math.abs(attackMon.y - p.y)) === 1) {
                if (!_canSwapEntityTo(attackMon, _oldPx, _oldPy)) {
                  ml.push("その地形では分身と場所を入れ替えられない。");
                } else {
                  attackMon.x = _oldPx;
                  attackMon.y = _oldPy;
                  p.x = nx;
                  p.y = ny;
                  _ad.playerMove = { fromX: _oldPx, fromY: _oldPy, toX: nx, toY: ny };
                  ml.push("分身と場所を入れ替えた。");
                }
              } else {
                ml.push("分身には攻撃できない。");
              }
              acted = true;
            } else if (
              attackMon.type === "shopkeeper" &&
              (attackMon.state !== "hostile" || attackMon._npcRetaliationTargetId)
            ) {
              if (isWanderingNpc(attackMon)) {
                /* 敵を追っている間もプレイヤーに敵対していなければ、体当たりで場所を入れ替える。 */
                if (_hitX === nx && _hitY === ny && Math.max(Math.abs(attackMon.x - p.x), Math.abs(attackMon.y - p.y)) === 1) {
                  if (!_canSwapEntityTo(attackMon, _oldPx, _oldPy)) {
                    ml.push(`その地形では${attackMon.name}と場所を入れ替えられない。`);
                  } else {
                    attackMon.x = p.x;
                    attackMon.y = p.y;
                    p.x = nx;
                    p.y = ny;
                    _ad.playerMove = { fromX: _oldPx, fromY: _oldPy, toX: nx, toY: ny };
                    ml.push(`${attackMon.name}と場所を入れ替えた。`);
                  }
                } else {
                  ml.push(`${attackMon.name}には体当たりできない。前を調べて話しかけよう。`);
                }
                acted = true;
              } else if (mon === attackMon && _hitX === nx && _hitY === ny && Math.max(Math.abs(attackMon.x - p.x), Math.abs(attackMon.y - p.y)) === 1) {
                const _bumpShop = attackMon.isAltarPriest
                  ? null
                  : getShops(dg).find((shop) => shop.shopkeeperId === attackMon.id);
                if (_bumpShop && _bumpShop.unpaidTotal > 0) {
                  openShopTrade(_bumpShop, p, dg);
                } else if (!_canSwapEntityTo(attackMon, _oldPx, _oldPy)) {
                  ml.push(`その地形では${attackMon.name || (attackMon.isAltarPriest ? "司祭" : "店主")}と場所を入れ替えられない。`);
                  if (_bumpShop) openShopTrade(_bumpShop, p, dg);
                } else {
                  attackMon.x = _oldPx;
                  attackMon.y = _oldPy;
                  p.x = nx;
                  p.y = ny;
                  _ad.playerMove = { fromX: _oldPx, fromY: _oldPy, toX: nx, toY: ny };
                  ml.push(`${attackMon.name || (attackMon.isAltarPriest ? "司祭" : "店主")}と場所を入れ替えた。`);
                  if (_bumpShop) openShopTrade(_bumpShop, p, dg);
                  acted = true;
                }
              } else if (_attackSlot.range === 1 && (_hitX !== nx || _hitY !== ny)) {
                ml.push(`${attackMon.name || (attackMon.isAltarPriest ? "司祭" : "店主")}には体当たりできない。前を調べて話しかけよう。`);
                acted = true;
              }
            } else if (isAttackSealed(p)) {
              ml.push(`攻撃が封印されている！(残り${p.attackSealTurns}ターン)`);
              acted = true;
            } else if ((p.pacifistTurns || 0) > 0) {
              ml.push(`平和主義状態のため攻撃できない！(残り${p.pacifistTurns}ターン)`);
              acted = true;
            } else {
              _meleePerformed = true;
              /* 近接命中率95%（必中状態なら100%） */
              const _meleeSureHit = (p.sureHitTurns || 0) > 0;
              if (checkMonsterEvasion(attackMon, { sureHit: _meleeSureHit, baseMissRate: 0.05 })) {
                ml.push(attackMon.baseKind === "boss_mireu" ? `${attackMon.name}は攻撃をかわした！` : `${attackMon.name}への攻撃は外れた！`);
                _ad.attacks.push({ type: "attack", x: _hitX, y: _hitY, dx, dy });
                _ad.damages.push({ type: "miss", x: _hitX, y: _hitY });
                acted = true;
              } else {
              const _ringPowerBonus = (p.rings || []).reduce((s, r) => (r.effect === "power_ring" || r.effect === "niebelung_ring") ? s + (r.plus || 0) : s, 0);
              let ap = Math.max(1, Math.floor((p.atk + (p.weapon?.atk || 0) + (p.weapon?.plus || 0) + _ringPowerBonus) * ((p.spicyAtkTurns || 0) > 0 ? 1.5 : 1) * ((p.atkDebuffTurns || 0) > 0 ? 0.5 : 1) * playerDopingMultiplier(p)));
              if ((p.garlicDmgTurns || 0) > 0) ap += 5;
              const _getBaneMult = (a) => {
                if (!a?.startsWith("bane_")) return 0;
                const _isSuper = a.endsWith("_2");
                const _kind = _isSuper ? a.slice(5, -2) : a.slice(5);
                const _hit = _kind === "float" ? isMonsterCurrentlyFloating(attackMon, dg) : attackMon.kind === _kind;
                return _hit ? (_isSuper ? 2.0 : 1.5) : 0;
              };
              const _baneMult = Math.max(_getBaneMult(wab), ...((p.weapon?.abilities || []).map(a => _getBaneMult(a))));
              const _isBane = _baneMult > 1;
              if (_isBane) ap = Math.floor(ap * _baneMult);
              let d = calcAtkDefDmg(ap, attackMon.def || 0, { defWeight: 1 });
              if (p.weapon?.blessed) d += 3;
              let crit = false;
              const _criticalRate = weaponCriticalRate(p.weapon, (p.sesameCritTurns || 0) > 0);
              const _criticalDamageMultiplier = weaponCriticalDamageMultiplier(p.weapon);
              if (_criticalRate > 0 && Math.random() < _criticalRate) {
                d *= _criticalDamageMultiplier;
                crit = true;
              }
              const desperationRings = countEquippedRings(p, "desperation_ring");
              if (!crit && desperationRings > 0) {
                const hpPercent = 100 * p.hp / p.maxHp;
                const _despChance = Math.max(0, Math.min(1, (75 - hpPercent) * desperationRings / 55));
                if (Math.random() < _despChance) { d *= _criticalDamageMultiplier; crit = true; }
              }
              /* 炎属性武器：fire弱点×(1.5/2)、油まみれ×(1.5/2)、火ダルマ×0.5 */
              const _hasFireElem2 = wab === "fire_elem_2" || p.weapon?.abilities?.some(a => a === "fire_elem_2");
              const _hasFireElem  = _hasFireElem2 || wab === "fire_elem" || p.weapon?.abilities?.some(a => a === "fire_elem");
              const _fireElemMult = _hasFireElem2 ? 2.0 : 1.5;
              if (_hasFireElem) {
                if (attackMon.fireImmune) {
                  /* 炎属性分は無効。物理攻撃の基礎ダメージは通る。 */
                } else if (monHasFlameMantle(attackMon)) {
                  d = Math.max(1, Math.floor(d * 0.5));
                } else if (attackMon.elemResist === "fire") {
                  d = Math.max(1, Math.floor(d * 0.5));
                } else if (monHasElementWeakness(attackMon, "fire")) {
                  d = Math.floor(d * _fireElemMult);
                } else {
                  const _feOily = (attackMon.oilyTurns||0)>0 || dg.oilyTiles?.some(t=>t.x===attackMon.x&&t.y===attackMon.y);
                  if (_feOily) d = Math.floor(d * _fireElemMult);
                }
              }
              /* 氷属性武器：ice弱点×(1.5/2) */
              const _hasIceElem2 = wab === "ice_elem_2" || p.weapon?.abilities?.some(a => a === "ice_elem_2");
              const _hasIceElem  = _hasIceElem2 || wab === "ice_elem" || p.weapon?.abilities?.some(a => a === "ice_elem");
              const _iceElemMult = _hasIceElem2 ? 2.0 : 1.5;
              if (_hasIceElem && monHasElementWeakness(attackMon, "ice")) {
                d = Math.floor(d * _iceElemMult);
              }
              /* 雷属性武器：thunder弱点×(1.5/2) */
              const _hasThunderElem2 = wab === "thunder_elem_2" || p.weapon?.abilities?.some(a => a === "thunder_elem_2");
              const _hasThunderElem  = _hasThunderElem2 || wab === "thunder_elem" || p.weapon?.abilities?.some(a => a === "thunder_elem");
              const _thunderElemMult = _hasThunderElem2 ? 2.0 : 1.5;
              if (_hasThunderElem && monHasElementWeakness(attackMon, "thunder")) {
                d = Math.floor(d * _thunderElemMult);
              }
              /* 脆弱の魔方陣チェック：祝福4倍/通常2倍/呪い半減（魔法無効モンスターには無効） */
              const _vulnRoom = findRoom(dg.rooms, attackMon.x, attackMon.y);
              const _vulnPc = !(attackMon.magicImmune && !attackMon.sealed) && _vulnRoom && dg.pentacles?.find((pc) => pc.kind === "vulnerability" && pc.x >= _vulnRoom.x && pc.x < _vulnRoom.x + _vulnRoom.w && pc.y >= _vulnRoom.y && pc.y < _vulnRoom.y + _vulnRoom.h);
              if (_vulnPc) d = _vulnPc.cursed ? Math.max(1, Math.floor(d / 2)) : d * (_vulnPc.blessed ? 4 : 2);
              /* 壁の中の壁歩きモンスターへの攻撃：ダメージ半減 */
              const _atkInWall = attackMon.wallWalker && !attackMon.sealed && dg.map[attackMon.y]?.[attackMon.x] === T.WALL;
              if (_atkInWall) d = Math.max(1, Math.floor(d / 2));
              /* 妖刀村正：与ダメージ1.5倍 */
              if (wabHas("muramasa")) d = Math.max(1, Math.floor(d * 1.5));
              /* 水晶スライム系：固定ダメージ以外は1ダメージ（近接は非固定扱い） */
              d = clampDmgFixed(attackMon, d, true);
              /* 平和の指輪：近接与ダメージを1に */
              if (hasRingEffect(p, "peace_ring")) d = 1;
              wakeIfDormant(attackMon, ml);
              /* ── ガーディアンチェック：隣接する guardian が肩代わり ── */
              const _guardMon = dg.monsters.find(gm =>
                gm !== attackMon && gm.subtype === "guardian" && !gm.sealed && gm.hp > 0 &&
                !gm.dormant && !gm.dormantHouse && !(gm.sleepTurns > 0) && !gm.paralyzed &&
                !(gm.paralyzeTurns > 0) && !(gm.petrifiedTurns > 0) && !(gm.frozenTurns > 0) &&
                !(gm.knockdownTurns > 0) &&
                Math.abs(gm.x - attackMon.x) <= 1 && Math.abs(gm.y - attackMon.y) <= 1
              );
              if (_guardMon) {
                ml.push(`ガーディアンが${attackMon.name}をかばった！`);
                _guardMon.hp -= d;
                weakenOrClearParalysis(_guardMon, ml);
                ml.push(`ガーディアンに${d}ダメージ！`);
                _ad.attacks.push({ type: "attack", x: _hitX, y: _hitY, dx, dy });
                _ad.damages.push({ type: "damage", x: _guardMon.x, y: _guardMon.y, value: d, color: "#ff4444" });
                if (_guardMon.hp <= 0) {
                  _ad.damages.push({ type: "flash", x: _guardMon.x, y: _guardMon.y, color: "#ff2200", duration: 150 });
                  killMonster(_guardMon, dg, p, ml, lu);
                }
                acted = true;
              } else {
              /* タトゥーバード: 50%ひらりと回避 */
              const _tbDodge = !isEvasionDisabledByStatus(attackMon) && !attackMon.sealed && attackMon.subtype === "tattoobird" && Math.random() < 0.50;
              if (_tbDodge) {
                ml.push(`${attackMon.name}はひらりとかわした！`);
                _ad.attacks.push({ type: "attack", x: _hitX, y: _hitY, dx, dy });
                acted = true;
              } else {
              /* フェザーガード: 50%ダメージ半減 */
              if (attackMon.subtype === "tattoobird" && !attackMon.sealed && Math.random() < 0.50) {
                d = Math.max(1, Math.floor(d / 2));
                ml.push(`フェザーガード！${attackMon.name}はダメージを半減した！`);
              }
              attackMon.hp -= d;
              weakenOrClearParalysis(attackMon, ml);
              if (attackMon.type === "shopkeeper") markWanderingNpcHostile(attackMon, dg, p, ml);
              const atkSfx =
                (crit ? "会心！" : "") +
                (_isBane ? (_baneMult >= 2 ? "上位特効！" : "特効！") : "") +
                (wabHas("muramasa") ? "（妖刀1.5倍）" : "") +
                (_hasFireElem && (monHasFlameMantle(attackMon) || attackMon.elemResist === "fire") ? "（炎半減）" : "") +
                (_hasFireElem && attackMon.fireImmune ? "炎無効！" : "") +
                (_hasFireElem && !attackMon.fireImmune && monHasElementWeakness(attackMon, "fire") ? (_hasFireElem2 ? "炎弱点×2！" : "炎弱点×1.5！") : "") +
                (_hasFireElem && !attackMon.fireImmune && !monHasFlameMantle(attackMon) && attackMon.elemResist !== "fire" && !monHasElementWeakness(attackMon, "fire") && ((attackMon.oilyTurns||0)>0 || dg.oilyTiles?.some(t=>t.x===attackMon.x&&t.y===attackMon.y)) ? `油まみれ炎×${_hasFireElem2 ? "2" : "1.5"}！` : "") +
                (_hasIceElem && monHasElementWeakness(attackMon, "ice") ? (_hasIceElem2 ? "氷弱点×2！" : "氷弱点特効！") : "") +
                (_hasThunderElem && monHasElementWeakness(attackMon, "thunder") ? "雷×2！" : "") +
                (_atkInWall ? "（壁越し・半減）" : "");
              ml.push(`${attackMon.name}に${d}ダメージ！${atkSfx}`);
              triggerMushroomCounterSpore(attackMon, dg, p, ml);
              const applyVampireDrain = (units, recoilPrefix, deathCause) => {
                if (!(units > 0)) return;
                const amount = Math.max(1, Math.floor(d / 8)) * units;
                if (attackMon.kind === "undead") {
                  p.deathCause = deathCause;
                  p.hp -= amount;
                  ml.push(`${recoilPrefix}がアンデッドに反発！${amount}ダメージ！`);
                } else {
                  p.hp = Math.min(p.maxHp, p.hp + amount);
                  ml.push(`吸血でHP+${amount}！`);
                }
              };
              applyVampireDrain(countEquippedRings(p, "vampire_ring"), "吸血の指輪", "吸血の指輪がアンデッドに反発したことにより");
              /* 吸血武器：指輪と同じく与ダメの1/8を吸収（アンデッドは同量反動・指輪と併用時は加算） */
              if (wabHas("lifesteal")) {
                applyVampireDrain(1, "吸血の力", "吸血の力がアンデッドに反発したことにより");
              }
              _ad.attacks.push({ type: "attack", x: _hitX, y: _hitY, dx, dy });
              _ad.damages.push({ type: "damage", x: _hitX, y: _hitY, value: d, color: crit ? "#ffff00" : "#ff4444" });
              if (attackMon.hp <= 0) _ad.damages.push({ type: "flash", x: _hitX, y: _hitY, color: "#ff2200", duration: 150 });
              if (attackMon.hp > 0) _meleeKnockbackTargets.add(attackMon);
              /* 武器の状態異常付与（各10%、影縫い25%） */
              if (attackMon.hp > 0 && p.weapon) {
                applyWeaponStatusInflictions(attackMon, {
                  hasAbility: wabHas,
                  dungeon: dg,
                  player: p,
                  messages: ml,
                  luFn: lu,
                });
              }
              if (attackMon.hp <= 0 && dg.monsters.includes(attackMon)) { killMonster(attackMon, dg, p, ml, lu); }
              _applyMeleeKnockbackAura(attackMon);
              /* 連撃：2回目の攻撃（威力60%、クリ・状態異常なし） */
              if (wabHas("double_strike") && attackMon.hp > 0 && dg.monsters.includes(attackMon) && _inMeleeRange(attackMon)) {
                const _d2 = Math.max(1, Math.floor(d * 0.6));
                attackMon.hp -= _d2;
                weakenOrClearParalysis(attackMon, ml);
                ml.push(`連撃！${attackMon.name}にさらに${_d2}ダメージ！`);
                _ad.damages.push({ type: "damage", x: attackMon.x, y: attackMon.y, value: _d2, color: "#ff8800" });
                if (attackMon.hp <= 0 && dg.monsters.includes(attackMon)) {
                  _ad.damages.push({ type: "flash", x: attackMon.x, y: attackMon.y, color: "#ff2200", duration: 150 });
                  killMonster(attackMon, dg, p, ml, lu);
                }
                _applyMeleeKnockbackAura(attackMon);
              }
              /* 反動：攻撃するたびに自分も2〜4ダメージ */
              if (wabHas("recoil")) {
                const _rcd = rng(2, 4);
                p.deathCause = "武器の反動ダメージにより";
                p.hp -= _rcd;
                ml.push(`武器の反動で${_rcd}ダメージを受けた！`);
              }
              acted = true;
              } /* end !_tbDodge */
              } /* end guardian else */
              } /* end else (hit) */
            } /* end melee hit branches */
            if (_meleePerformed) {
            const shots = (p.rings || []).filter(ring => ring.effect === "shoot_ring").length;
            for (let shot = 0; shot < shots && p.arrow?.count > 0 && p.hp > 0; shot++) {
              ml.push("【射撃の指輪】追加射撃！");
              shootEquippedProjectile(p, dg, dx, dy, ml, {
                lu, bigboxAddItem, withPitfallBag,
                nameFn: item => itemDisplayName(item, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames),
                stoneAim: { dx: Math.sign(_hitX - _oldPx), dy: Math.sign(_hitY - _oldPy), range: _attackSlot.range },
                onMonsterDamage: (target, damage, color) => {
                  _ad.damages.push({ type: "damage", x: target.x, y: target.y, value: damage, color });
                  if (target.hp <= 0) _ad.damages.push({ type: "flash", x: target.x, y: target.y, color: "#ff2200", duration: 150 });
                },
              });
            }
            }
            }
            /* 武器の吹き飛ばし能力は全攻撃セル・連撃の後に、1体につき1回だけ適用する。 */
            for (const attackMon of _meleeKnockbackTargets) {
              if (wabHas("knockback")) {
                applyWeaponKnockback(attackMon, dg, p, dx, dy, ml, lu, killMonster);
              }
            }
          } else if (dg.map[ny][nx] === T.WATER && !canPlayerWalkOnWater(p, dg)) {
            ml.push("水に阻まれた。");
          } else if (dg.statues?.some(s => s.x === nx && s.y === ny)) {
            /* 移動で突っ込んでも壊さない。表示のみ・ターン消費なし */
            ml.push("石像がある。");
          } else if (dg.map[ny][nx] !== T.WALL && dg.map[ny][nx] !== T.BWALL || ((p.wallWalkTurns || 0) > 0 && nx > 0 && nx < MW - 1 && ny > 0 && ny < MH - 1)) {
            /* 呪われた聖域の魔方陣：プレイヤーは通行できない */
            const _cursedSanc = dg.pentacles?.find(pc => pc.kind === "sanctuary" && pc.cursed && pc.x === nx && pc.y === ny);
            if (_cursedSanc) {
              ml.push("呪われた魔方陣が行く手を阻んでいる！");
            } else {
            const _allShopsM = getShops(dg);
            const _inShopRoomM = (x, y) => _allShopsM.some(s => s.room && x >= s.room.x && x < s.room.x + s.room.w && y >= s.room.y && y < s.room.y + s.room.h);
            const _wasInShopOf = _allShopsM.filter(s => s.unpaidTotal > 0 && s.room &&
              p.x >= s.room.x && p.x < s.room.x + s.room.w &&
              p.y >= s.room.y && p.y < s.room.y + s.room.h);
            const _wasInAnyShop = _inShopRoomM(p.x, p.y);
            p.x = nx;
            p.y = ny;
            _ad.playerMove = { fromX: _oldPx, fromY: _oldPy, toX: nx, toY: ny };
            for (const _esh of _wasInShopOf) {
              if (!(p.x >= _esh.room.x && p.x < _esh.room.x + _esh.room.w &&
                  p.y >= _esh.room.y && p.y < _esh.room.y + _esh.room.h)) {
                declareShopTheft(p, dg, ml, { message: "店から盗んで逃げた！" });
                break;
              }
            }
            const _isNowInShop = _inShopRoomM(p.x, p.y);
            if (!_wasInAnyShop && _isNowInShop) {
              ml.push("お店に入った。");
              showFirstEncounterTip("shop");
            }
            else if (_wasInAnyShop && !_isNowInShop) ml.push("お店をあとにした。");
            acted = true;
            /* 移動で回転板を踏んだ時は敵移動後に発動（理不尽攻撃防止） */
            const _timeStopped = (dg.timeStopTurns || 0) > 0;
            const _spinHere = !_timeStopped && !isPlayerFloating(p, dg) && dg.traps.find(t => t.x === p.x && t.y === p.y && t.effect === "spin");
            if (_spinHere) {
              trackTrap(_spinHere);
              _spinHere.revealed = true;
              st._pendingSpin = _spinHere;
              _ad.trapWait = { effect: _spinHere.effect };
            } else if (!_timeStopped) {
            const tr = checkTrap(p, dg, ml, (trap) => {
              _ad.trapWait = { effect: trap.effect };
            });
            if (tr === "pitfall") {
              const nd = chgFloor(p, 1, true);
              if (nd) {
                st.dungeon = nd;
                ml.push(`地下${p.depth}階に落ちた！`);
                spawnFlockStalker(st, p, nd, ml, 1);
              }
            } else if (tr === "deferred_explosion") {
              /* 地雷：モンスター移動後に爆発（dg._pendingMineExplosion → endTurn） */
            }
            }
            /* ポータルの魔方陣：移動でその上に乗ると即発動 */
            if (!(st.dungeon.timeStopTurns > 0) && playerPortalWarp(p, st, ml)) st._portalWarpedThisTurn = true;
            const _curDg = st.dungeon;
            const _floorChangedMove = _curDg !== dg;
            applySoakedFromWaterWalk(p, _curDg, ml);
            autoPickup(p, _curDg, ml);
            /* 看板：踏んだらポップアップ表示（ダッシュ中断・メッセージログには出さない） */
            const _signStep = _curDg.items.find(it => it.type === "sign" && it.x === p.x && it.y === p.y);
            if (_signStep) { setShowSign(_signStep); }
            if (_curDg.map[p.y][p.x] === T.SD) ml.push("下り階段がある。");
            if (_curDg.map[p.y][p.x] === T.SU) ml.push("上り階段がある。");
            {
              const _fsStep = _curDg.traps?.find(t => t.x === p.x && t.y === p.y && t.disguise && !t.revealed);
              if (_fsStep) ml.push(_fsStep.disguise === "stair_up" ? "上り階段がある。" : "下り階段がある。");
            }
            const _ventStep = _curDg.vents?.find(v => v.x === p.x && v.y === p.y);
            if (_ventStep) ml.push("風穴がある。風が流れている…");
            const _statueStep = _curDg.statues?.find(s => s.x === p.x && s.y === p.y);
            if (_statueStep) ml.push("石像がある。");
            const _bbStep = _curDg.bigboxes?.find(b => b.x === p.x && b.y === p.y);
            if (_bbStep) { trackBigbox(_bbStep); showFirstEncounterTip("bigbox"); ml.push(`${bbDisplayName(_bbStep, sr.current, isBigboxKindIdentified(_bbStep, sr.current))}がある。`); }
            const _gachaStep = _curDg.gachaMachines?.find(g => g.x === p.x && g.y === p.y);
            if (_gachaStep) ml.push("ガチャマシーンがある。");
            const _sprStep = _curDg.springs?.find((s) => s.x === p.x && s.y === p.y);
            if (_sprStep) { showFirstEncounterTip("spring"); ml.push("泉がある。"); }
            const _pentStep = _curDg.pentacles?.find((pc) => pc.x === p.x && pc.y === p.y);
            if (_pentStep) ml.push(`${_pentStep.name}の上にいる。`);
            const _altarStep = _curDg.altars?.find((a) => a.x === p.x && a.y === p.y);
            if (_altarStep) ml.push("祭壇がある。");
            /* 隠し部屋／宝物庫の発見メッセージ */
            const _hrFound = _curDg.hiddenRooms?.find(hr =>
              !hr.discovered &&
              p.x >= hr.x && p.x < hr.x + hr.w &&
              p.y >= hr.y && p.y < hr.y + hr.h
            );
            if (_hrFound) {
              _hrFound.discovered = true;
              ml.push(_hrFound.isTreasureVault ? "★ 宝物庫を発見した！" : "★ 隠し部屋を発見した！");
            }
            /* 騒音防具：新しい部屋に入った時、同部屋の敵が全員目を覚ます */
            if (hasAbility(p.armor, "noisy")) {
              const _noisyOldRoom = _floorChangedMove ? null : findRoom(_curDg.rooms, _oldPx, _oldPy);
              const _noisyNewRoom = findRoom(_curDg.rooms, p.x, p.y);
              if (_noisyNewRoom && _noisyNewRoom !== _noisyOldRoom) {
                let _noisyWoke = 0;
                for (const _nm of _curDg.monsters) {
                  const _nmRoom = findRoom(_curDg.rooms, _nm.x, _nm.y);
                  if (_nmRoom === _noisyNewRoom && !_nm.aware) {
                    _nm.aware = true;
                    _noisyWoke++;
                  }
                }
                if (_noisyWoke > 0) ml.push(`騒がしい音が響いた！（${_noisyWoke}体が目を覚ました）`);
              }
            }
            /* 足音の指輪：移動するたび、同部屋 or チェビシェフ距離4以内の敵を起こす */
            if (hasRingEffect(p, "footstep_ring") && (_floorChangedMove || p.x !== _oldPx || p.y !== _oldPy)) {
              const _fsRoom = findRoom(_curDg.rooms, p.x, p.y);
              let _fsWoke = 0;
              for (const _fm of _curDg.monsters) {
                if (_fm.aware && !_fm.dormant && !_fm.dormantHouse) continue;
                const _fmRoom = findRoom(_curDg.rooms, _fm.x, _fm.y);
                const _near = Math.max(Math.abs(_fm.x - p.x), Math.abs(_fm.y - p.y)) <= 4;
                if ((_fsRoom && _fmRoom === _fsRoom) || _near) {
                  wakeIfDormant(_fm, ml);
                  _fm.aware = true;
                  _fsWoke++;
                }
              }
              if (_fsWoke > 0) ml.push(`足音が響いた！（${_fsWoke}体が目を覚ました）`);
            }
            /* ニーベルングの指輪：フロア中の全モンスターが目覚め、常にプレイヤーを発見状態になる */
            if (hasRingEffect(p, "niebelung_ring")) {
              for (const _nm of _curDg.monsters) {
                if (_nm.dormant || _nm.dormantHouse) wakeIfDormant(_nm, ml);
                _nm.aware = true;
                _nm.lastPx = p.x;
                _nm.lastPy = p.y;
              }
            }
            }
          }
        }
      } else if (type === "wait") acted = true;
      else if (type === "search_traps") {
        const found = [];
        for (let sdx = -1; sdx <= 1; sdx++) {
          for (let sdy = -1; sdy <= 1; sdy++) {
            if (sdx === 0 && sdy === 0) continue;
            const st2 = dg.traps.find(
              (t) => t.x === p.x + sdx && t.y === p.y + sdy && !t.revealed,
            );
            if (st2) {
              st2.revealed = true;
              trackTrap(st2);
              found.push(st2.name);
            }
          }
        }
        if (found.length > 0) {
          ml.push(`罠を発見！：${found.join("、")}`);
          showFirstEncounterTip("trap");
        }
        else ml.push("周囲に罠はない。");
        acted = true;
      } else if (type === "shoot_arrow") {
        if (p.arrow && p.arrow.count > 0) {
          setThrowMode({ idx: -1, mode: "shoot_equipped" });
          setMsgs((prev) => [
            ...prev.slice(-80),
            "矢を射る方向を選んでください...",
          ]);
          sr.current = { ...st };
          setGs({ ...st });
          return;
        } else ml.push("矢を装備していない。");
      } else if (type === "stairs_down") {
        if (dg.map[p.y][p.x] === T.SD) {
          const _stairBlock = getPlayerStairBlockMessage(p);
          if (_stairBlock) {
            ml.push(_stairBlock);
          } else if (isPlayerFloating(p, dg)) {
            ml.push("浮遊しているので階段を降りられない！");
          } else {
            doStair(1);
          }
        } else ml.push("ここに下り階段はない。");
      } else if (type === "stairs_up") {
        if (dg.map[p.y][p.x] === T.SU) {
          const _stairBlock = getPlayerStairBlockMessage(p);
          if (_stairBlock) {
            ml.push(_stairBlock);
          } else if (p.depth === 1 && sr.current.dungeonType !== "tutorial") {
            if (onReturnToHub) {
              requestExitToHub(ml);
              sr.current = { ...st }; setGs({ ...st });
              return;
            }
          } else {
            doStair(-1);
          }
        } else ml.push("ここに上り階段はない。");
      } else if (type === "interact") {
        /* 足元の階段チェック */
        if (dg.map[p.y][p.x] === T.SD) {
          const _stairBlock = getPlayerStairBlockMessage(p);
          if (_stairBlock) {
            ml.push(_stairBlock);
          } else if (isPlayerFloating(p, dg)) {
            ml.push("浮遊しているので階段を降りられない！");
          } else {
            doStair(1);
          }
        } else if (dg.map[p.y][p.x] === T.SU) {
          const _stairBlock = getPlayerStairBlockMessage(p);
          if (_stairBlock) {
            ml.push(_stairBlock);
          } else if (p.depth === 1 && sr.current.dungeonType !== "tutorial") {
            if (onReturnToHub) {
              requestExitToHub(ml);
              sr.current = { ...st }; setGs({ ...st });
              return;
            }
          } else {
            doStair(-1);
          }
        } else {
          /* 足元の床ギミックチェック（前方は除く） */
          const gacha2 = dg.gachaMachines?.find((g) => g.x === p.x && g.y === p.y);
          if (gacha2) {
            gachaRef.current = gacha2;
            showFirstEncounterTip("gacha_machine");
            setGachaMode("menu"); setGachaMenuSel(0);
            setMsgs((prev) => [...prev.slice(-80), "ガチャマシーンがある。どうする？"]);
            sr.current = { ...st }; setGs({ ...st }); return;
          }
          const altar2 = dg.altars?.find((a) => a.x === p.x && a.y === p.y);
          if (altar2) {
            altarRef.current = altar2;
            showFirstEncounterTip("altar");
            setAltarMode("menu"); setAltarMenuSel(0);
            setMsgs((prev) => [...prev.slice(-80), "祭壇がある。何を捧げる？"]);
            sr.current = { ...st }; setGs({ ...st }); return;
          }
          const bb2 = dg.bigboxes?.find((b) => b.x === p.x && b.y === p.y);
          if (bb2) {
            trackBigbox(bb2);
            bigboxRef.current = bb2;
            setBigboxMode("menu"); setBigboxMenuSel(0);
            setMsgs((prev) => [...prev.slice(-80), `${bbDisplayName(bb2, sr.current, isBigboxKindIdentified(bb2, sr.current))}がある。どうする？`]);
            sr.current = { ...st }; setGs({ ...st }); return;
          }
          const spr = dg.springs?.find((s) => s.x === p.x && s.y === p.y);
          if (spr) {
            springTargetRef.current = spr;
            setSpringMode("menu"); setSpringMenuSel(0);
            setMsgs((prev) => [...prev.slice(-80), "泉がある。どうする？"]);
            sr.current = { ...st }; setGs({ ...st }); return;
          }
          /* 足元のアイテムを拾う */
          const _grIt = dg.items.find((i) => i.x === p.x && i.y === p.y);
          if (revealItemMimicAt(dg, p.x, p.y, p, ml, lu)) {
            acted = true;
          } else if (_grIt) {
            if (_grIt.type === "sign") {
              setShowSign(_grIt);
            } else if (_grIt.type === "gold") {
              p.gold += _grIt.value;
              showFirstEncounterTip("item_gold");
              ml.push(`${_grIt.value}枚の金貨を拾った！`);
              removeFloorItem(dg, _grIt);
            } else if (_grIt.type === "arrow" && (_grIt.stone || _grIt.magicStone || _grIt.iceChunk) && !_grIt.shopPrice) {
              const _added = _grIt.iceChunk
                ? addIceChunksInv(p.inventory, _grIt.count, p.maxInventory || 30, _grIt)
                : addStonesInv(p.inventory, _grIt.count, !!_grIt.magicStone, p.maxInventory || 30, _grIt);
              if (_added) {
                clearDimensionalVaultItemCounter(_grIt);
                trackItem(_grIt);
                showFirstEncounterTip("item_arrow");
                const _grStoneLabel = _grIt._hitokuibako?.identified
                  ? itemDisplayName(_grIt, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames)
                  : `${_grIt.name}(${_grIt.count}個)`;
                ml.push(`${_grStoneLabel}を拾った。`);
                removeFloorItem(dg, _grIt);
              } else ml.push("持ち物がいっぱいだ！");
            } else if (_grIt.type === "arrow" && !_grIt.shopPrice) {
              const _grArrowUnit = _grIt.specialProjectile ? "個" : "本";
              if (addArrowsInv(p.inventory, _grIt.count, !!_grIt.poison, !!_grIt.pierce, p.maxInventory || 30, !!_grIt.bombArrow, !!_grIt.strong, _grIt.specialProjectile || null, _grIt)) {
                clearDimensionalVaultItemCounter(_grIt);
                trackItem(_grIt);
                showFirstEncounterTip("item_arrow");
                const _grArrowLabel = _grIt._hitokuibako?.identified
                  ? itemDisplayName(_grIt, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames)
                  : `${_grIt.name || "矢"}(${_grIt.count}${_grArrowUnit})`;
                ml.push(`${_grArrowLabel}を拾った。`);
                removeFloorItem(dg, _grIt);
              } else ml.push("持ち物がいっぱいだ！");
            } else if (p.inventory.length >= (p.maxInventory || 30)) ml.push("持ち物がいっぱいだ！");
            else {
              if (sr.current.allBcKnown) { _grIt.fullIdent = true; _grIt.bcKnown = true; }
              clearDimensionalVaultItemCounter(_grIt);
              trackItem(_grIt);
              uncoverWallEmbeddedItem(_grIt, dg, p);
              p.inventory.push(_grIt);
              if (_grIt.type === "goal") {
                showFirstEncounterTip("goal_item");
                purgeFlockBosses(sr.current);
                purgeDuplicateGoalItems(sr.current, _grIt);
                shatterGoalBarrier(sr.current, ml);
              }
              else if (!_grIt.shopPrice) maybeTipForItem(_grIt);
              if (_grIt.shopPrice) {
                const _allS2 = getShops(dg);
                const _pickShop = _allS2.find(s => s.id === _grIt._shopId) || _allS2[0];
                if (_pickShop) {
                  const _actualPrice = applyShopUnpaidCharge(_grIt, _pickShop, p);
                  const _sk2 = dg.monsters.find((m) => m.id === _pickShop.shopkeeperId && m.state === "friendly");
                  if (_sk2) _sk2.state = "blocking";
                  if (_actualPrice > 0) {
                    ml.push(`${itemDisplayName(_grIt, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames)}を取った！(${_actualPrice}G${shopPriceNote(p)}) 店主が入り口をふさいだ。`);
                  } else {
                    ml.push(`${itemDisplayName(_grIt, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames)}を取った！`);
                  }
                } else {
                  ml.push(`${itemDisplayName(_grIt, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames)}を取った！(${_grIt.shopPrice}G) 店主が入り口をふさいだ。`);
                }
              } else {
                const _w2 = _grIt.type === "weapon", _a2 = _grIt.type === "armor";
                let _lbl2 = itemDisplayName(_grIt, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames);
                if (_w2 || _a2) {
                  if (isEquipmentPlusKnown(_grIt)) {
                    if (_grIt.plus) _lbl2 += (_grIt.plus > 0 ? "+" : "") + _grIt.plus;
                    _lbl2 += _w2 ? " (攻+" + (_grIt.atk + (_grIt.plus || 0)) + ")" : " (防+" + (_grIt.def + (_grIt.plus || 0)) + ")";
                  }
                  const _AB2 = _w2 ? WEAPON_ABILITIES : ARMOR_ABILITIES;
                  const _ids2 = [...new Set([...(_grIt.abilities || []), ...(_grIt.ability ? [_grIt.ability] : [])])];
                  const _ns2 = _ids2.map((id) => _AB2.find((a) => a.id === id)?.name).filter(Boolean);
                  if (_ns2.length) _lbl2 += " [" + _ns2.join("・") + "]";
                }
                ml.push(_lbl2 + _itemPickupSuffix(_grIt, sr.current?.ident) + "を拾った。");
              }
              removeFloorItem(dg, _grIt);
            }
            acted = true;
          } else {
            /* 足元の罠を起動 */
            const _trapHere = dg.traps.find((t) => t.x === p.x && t.y === p.y);
            if (_trapHere?.effect === "bone") {
              /* 骨は踏んでも発動しない。無言でターンだけ消費せず、存在を言う */
              ml.push(`${_trapHere.name || "骨"}の上にいる。`);
            } else if (_trapHere && (dg.timeStopTurns || 0) > 0) {
              if (_trapHere.revealed) {
                ml.push("時間停止中のため罠は作動しない。");
              } else {
                const _pentHere = pentacleExamineMessage(dg, p.x, p.y, { feet: true });
                const _terrainHere = terrainExamineMessage(dg, p.x, p.y, { feet: true });
                if (_pentHere) ml.push(_pentHere);
                if (_terrainHere) ml.push(_terrainHere);
                if (!_pentHere && !_terrainHere) ml.push("ここには何もない。");
              }
            } else if (_trapHere && isPlayerFloating(p, dg)) {
              if (_trapHere.revealed) {
                ml.push("浮遊しているので罠を作動させられない！");
              } else {
                const _pentHere = pentacleExamineMessage(dg, p.x, p.y, { feet: true });
                const _terrainHere = terrainExamineMessage(dg, p.x, p.y, { feet: true });
                if (_pentHere) ml.push(_pentHere);
                if (_terrainHere) ml.push(_terrainHere);
                if (!_pentHere && !_terrainHere) ml.push("ここには何もない。");
              }
            } else if (_trapHere) {
              const _tnFn = (it) => itemDisplayName(it, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames);
              showFirstEncounterTip("trap");
              const _tr2 = fireTrapPlayer(_trapHere, p, dg, ml, _tnFn, lu, { ident: sr.current?.ident, bbFn: bigboxAddItem });
              if (_tr2 === "pitfall") {
                const nd2 = chgFloor(p, 1, true);
                if (nd2) { st.dungeon = nd2; ml.push(`地下${p.depth}階に落ちた！`); spawnFlockStalker(st, p, nd2, ml, 1); }
              }
              acted = true;
            } else {
              const _pentHere = pentacleExamineMessage(dg, p.x, p.y, { feet: true });
              const _terrainHere = terrainExamineMessage(dg, p.x, p.y, { feet: true });
              if (_pentHere) ml.push(_pentHere);
              if (_terrainHere) ml.push(_terrainHere);
              if (!_pentHere && !_terrainHere) ml.push("ここには何もない。");
            }
          }
        }
      }
      if (acted) {
        /* モンスターハウストリガー */
        if (!(st.dungeon.timeStopTurns > 0)) triggerMonsterHouseWithTip(st.dungeon, p, ml);
        endTurn(st, p, ml);
      }
      if (ml.length) setMsgs((prev) => [...prev.slice(-80), ...ml]);
      /* Collect monster animation data from endTurn */
      const _monAnimData = monMovesRef.current;
      if (_monAnimData) {
        _ad.monMoves = _monAnimData.moves || [];
        _ad.monAttacks = _monAnimData.attacks || [];
        _ad.monDamages = _monAnimData.damages || [];
        _ad.monLunges = _monAnimData.lunges || [];
        monMovesRef.current = null;
      }
      /* Drain global animation events (projectiles, explosions from deeply nested logic) */
      const _drainedEvts = drainAnims();
      for (const _de of _drainedEvts) {
        if (_de.type === "projectile") (_ad.projectiles = _ad.projectiles || []).push(_de);
        else if (_de.type === "projectileReturn") (_ad.projectileReturns = _ad.projectileReturns || []).push(_de);
        else if (_de.type === "monProjectile") (_ad.monProjectiles = _ad.monProjectiles || []).push(_de);
        else if (_de.type === "monProjectileReturn") (_ad.monProjectileReturns = _ad.monProjectileReturns || []).push(_de);
        else if (_de.type === "splash" || _de.type === "petroBreath") (_ad.splashes = _ad.splashes || []).push(_de);
        else if (_de.type === "explosion") (_ad.explosions = _ad.explosions || []).push(_de);
        else if (_de.type === "damage") _ad.damages.push(_de);
        else if (_de.type === "flash") (_ad.flashes = _ad.flashes || []).push(_de);
        else if (_de.type === "playerKnockback") _ad.playerKnockback = _de;
        else if (_de.type === "playerTeleport") _ad.playerTeleport = _de;
      }
      const _itemArcBatches = drainItemArcs();
      if (_itemArcBatches.length) {
        _ad.itemArcs = _itemArcBatches;
        /* setGs前にアイテム参照ベースで設定 → 同座標の既存アイテムは隠さない */
        flyingItemsRef.current = new Set(_itemArcBatches.flat().filter(a => a.itemRef).map(a => a.itemRef));
      }
      sr.current = { ...st };
      setGs({ ...st });
      if (drainHungerWarn() || drainPinchAlert()) {
        triggerSE("alert");
        setRevealMode({ pendingMsgs: [] });
      }
      updateDungeonBgm(st);
      /* Play animations if any were queued */
      const _hasAnim = _ad.playerMove || _ad.playerKnockback || _ad.playerTeleport || _ad.trapWait || _ad.attacks.length || _ad.damages.length || _ad.monMoves.length || _ad.monAttacks.length || _ad.monDamages.length || (_ad.projectiles && _ad.projectiles.length) || (_ad.projectileReturns && _ad.projectileReturns.length) || (_ad.explosions && _ad.explosions.length) || (_ad.splashes && _ad.splashes.length) || (_ad.monProjectiles && _ad.monProjectiles.length) || (_ad.monProjectileReturns && _ad.monProjectileReturns.length) || (_ad.itemArcs && _ad.itemArcs.length);
      if (_hasAnim) {
        /* playAnim の非同期開始前に同期でロックし、同一キー連打で複数 act が通るのを防ぐ */
        animBusyRef.current = true;
        playAnim(_ad);
      }
    },
    [
      dead,
      showInv,
      throwMode,
      springMode,
      altarMode,
      priestMode,
      merchantMode,
      putMode,
      markerMode,
      moveMons,
      chgFloor,
      autoPickup,
      checkTrap,
      lu,
      endTurn,
      stopSavingRun,
      lookMode,
      mapMode,
      spellListMode,
      playAnim,
      maybeTipForItem,
      showFirstEncounterTip,
      triggerMonsterHouseWithTip,
    ],
  );
  actRef.current = act; /* 常に最新の act を参照（playAnim のバッファ実行用） */
  revealModeRef.current = revealMode; /* 常に最新の revealMode を同期（キーハンドラで同期クリアするため） */
  showSignRef.current = showSign;
  /* 目の前を調べる（zキー・モバイル調べるボタン共通） */
  const doExamineFront = useCallback(() => {
    if (!sr.current || showSoundRef.current) return;
    if (lookMode || mapMode) return;
    if (bigboxModeRef.current || gachaModeRef.current) return;
    if (nicknameModeRef.current) return;
    const { player: p, dungeon: dg } = sr.current;
    const fd = p.facing || { dx: 0, dy: 1 };
    const nx = p.x + fd.dx, ny = p.y + fd.dy;
    const mon = monsterAt(dg, nx, ny);
    if (mon) {
      if (mon.type === "shopkeeper" && (mon.state !== "hostile" || mon._npcRetaliationTargetId)) {
        if (mon.isWanderingMerchant) {
          merchantRef.current = mon;
          setMerchantMode("menu");
          setMerchantMenuSel(0);
          showFirstEncounterTip("wandering_merchant");
          setMsgs((prev) => [...prev.slice(-80), "行商人：「何かお探しかい？」"]);
          return;
        }
        if (mon.isWanderingAdventurer) {
          const dialogue = nextWanderingAdventurerDialogue(mon);
          const talkMessages = [`${mon.name}：「${dialogue}」`];
          if (!mon.adventurerGiftChecked) {
            mon.adventurerGiftChecked = true;
            if (Math.random() < 0.20) {
              const gift = makeWanderingAdventurerGift(
                dg.dungeonType || sr.current?.dungeonType || p.dungeonType || null,
                Number.isFinite(p.depth) ? p.depth : 1,
              );
              if (gift) {
                maybeDisguiseGeneratedItem(gift, dg, p);
                if (sr.current?.allBcKnown && !gift._hitokuibako) { gift.fullIdent = true; gift.bcKnown = true; }
                const giftName = itemDisplayName(gift, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames);
                if (p.inventory.length < (p.maxInventory || 30)) {
                  trackItem(gift);
                  p.inventory.push(gift);
                  talkMessages.push(`${mon.name}が${giftName}を1個くれた！`);
                } else {
                  const giftMessages = [];
                  placeItemAt(dg, mon.x, mon.y, gift, giftMessages, new Set(), 0, p);
                  talkMessages.push(`${mon.name}は${giftName}をくれたが、持ち物がいっぱいなので目の前に置いた。`);
                  talkMessages.push(...giftMessages);
                }
                sr.current = { ...sr.current };
                setGs({ ...sr.current });
              }
            }
          }
          setMsgs((prev) => [...prev.slice(-80), ...talkMessages]);
          return;
        }
        if (mon.isAltarPriest) {
          priestRef.current = mon;
          setPriestMode("menu");
          setPriestMenuSel(0);
          setMsgs((prev) => [...prev.slice(-80), "司祭：「加護を授けよう」"]);
          return;
        }
        const dg6 = sr.current.dungeon;
        const _talkShop = getShops(dg6).find(s => s.shopkeeperId === mon.id);
        if (_talkShop) {
          openShopTrade(_talkShop, p, dg6);
          setMsgs((prev) => [...prev.slice(-80), "店主：「いらっしゃいませ！」"]);
        }
      } else act("move", fd.dx, fd.dy);
    } else {
      const _frontTile = dg.map[ny]?.[nx];
      const _frontWeapon = sr.current.player.weapon;
      const _frontInside = nx > 0 && nx < MW - 1 && ny > 0 && ny < MH - 1;
      const _attacksWall = _frontInside && (_frontTile === T.BWALL ||
        (_frontTile === T.WALL && hasAbility(_frontWeapon, "pickaxe")));
      if (_attacksWall && isAttackSealed(p)) {
        act("wait");
        setMsgs((prev) => [...prev.slice(-80), `攻撃が封印されている！(残り${p.attackSealTurns}ターン)`]);
      } else if (ny > 0 && ny < MH - 1 && nx > 0 && nx < MW - 1 && dg.map[ny]?.[nx] === T.BWALL) {
        /* BWALLチェックを最優先（大箱・泉の上に壁がある場合は壁破壊のみ） */
        dg.map[ny][nx] = T.FLOOR;
        wallBreakDrop(dg, nx, ny);
        act("wait");
        setMsgs((prev) => [...prev.slice(-80), "壁を叩き壊した！"]);
      } else if (ny > 0 && ny < MH - 1 && nx > 0 && nx < MW - 1 && dg.map[ny]?.[nx] === T.WALL) {
        const _pweapon = sr.current.player.weapon;
        if (hasAbility(_pweapon, "pickaxe")) {
          /* つるはし：壁を掘る */
          dg.map[ny][nx] = T.FLOOR;
          _pweapon.durability = (_pweapon.durability ?? 1) - 1;
          wallBreakDrop(dg, nx, ny);
          if (_pweapon.durability <= 0) {
            const _pkName = _pweapon.name;
            sr.current.player.weapon = null;
            const _pkIdx = sr.current.player.inventory.findIndex(i => i === _pweapon);
            if (_pkIdx !== -1) sr.current.player.inventory.splice(_pkIdx, 1);
            act("wait");
            setMsgs((prev) => [...prev.slice(-80), `壁を掘った！${_pkName}が壊れてしまった！`]);
          } else {
            act("wait");
            setMsgs((prev) => [...prev.slice(-80), `壁を掘った！(耐久: ${_pweapon.durability})`]);
          }
        } else {
          setMsgs((prev) => [...prev.slice(-80), "壁を叩いた。ゴツン！"]);
        }
      } else {
        const spr = dg.springs?.find((s) => s.x === nx && s.y === ny);
        const bb6 = dg.bigboxes?.find((b) => b.x === nx && b.y === ny);
        const gacha6 = dg.gachaMachines?.find((g) => g.x === nx && g.y === ny);
        const altar6 = dg.altars?.find((a) => a.x === nx && a.y === ny);
        const vault6 = dg.dimensionalVaults?.find((v) => v.x === nx && v.y === ny);
        const _statueFront = dg.statues?.find((s) => s.x === nx && s.y === ny);
        if (spr) {
          springTargetRef.current = spr;
          showFirstEncounterTip("spring");
          setSpringMode("menu"); setSpringMenuSel(0);
          setMsgs((prev) => [...prev.slice(-80), "泉がある。どうする？"]);
        } else if (bb6) {
          trackBigbox(bb6);
          bigboxRef.current = bb6;
          showFirstEncounterTip("bigbox");
          setBigboxMode("menu"); setBigboxMenuSel(0);
          setMsgs((prev) => [...prev.slice(-80), `${bbDisplayName(bb6, sr.current, isBigboxKindIdentified(bb6, sr.current))}がある。どうする？`]);
        } else if (gacha6) {
          gachaRef.current = gacha6;
          showFirstEncounterTip("gacha_machine");
          setGachaMode("menu"); setGachaMenuSel(0);
          setMsgs((prev) => [...prev.slice(-80), "ガチャマシーンがある。どうする？"]);
        } else if (altar6) {
          altarRef.current = altar6;
          showFirstEncounterTip("altar");
          setAltarMode("menu"); setAltarMenuSel(0);
          setMsgs((prev) => [...prev.slice(-80), "祭壇がある。何を捧げる？"]);
        } else if (vault6) {
          act("move", fd.dx, fd.dy);
        } else if (_statueFront) {
          setMsgs((prev) => [...prev.slice(-80), "石像がある。"]);
        } else if (pentacleExamineMessage(dg, nx, ny)) {
          setMsgs((prev) => [...prev.slice(-80), pentacleExamineMessage(dg, nx, ny)]);
        } else if (terrainExamineMessage(dg, nx, ny)) {
          setMsgs((prev) => [...prev.slice(-80), terrainExamineMessage(dg, nx, ny)]);
        } else {
          const trap6 = dg.traps?.find((t) => t.x === nx && t.y === ny && t.revealed);
          const items6 = (dg.items || []).filter((i) => i.x === nx && i.y === ny);
          const tile6 = dg.map[ny]?.[nx];
          const _nfn6 = (it) => itemDisplayName(it, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames);
          if (trap6) {
            trackTrap(trap6);
            setMsgs((prev) => [...prev.slice(-80), `${trap6.name}がある。`]);
          } else if (tile6 === T.SD) {
            setMsgs((prev) => [...prev.slice(-80), "下り階段がある。"]);
          } else if (tile6 === T.SU) {
            setMsgs((prev) => [...prev.slice(-80), "上り階段がある。"]);
          } else if (items6.length > 0) {
            setMsgs((prev) => [...prev.slice(-80), `${items6.map(_nfn6).join("、")}がある。`]);
          } else {
            const _pt6 = dg.map[p.y]?.[p.x];
            if (_pt6 === T.SD) {
              setMsgs((prev) => [...prev.slice(-80), "足元に下り階段がある。Fキーで階段を使用。"]);
            } else if (_pt6 === T.SU) {
              setMsgs((prev) => [...prev.slice(-80), "足元に上り階段がある。Fキーで階段を使用。"]);
            } else {
              setMsgs((prev) => [...prev.slice(-80), "何もない。"]);
            }
          }
        }
      }
    }
  }, [act, lookMode, mapMode, showFirstEncounterTip]);
  const doDash = useCallback(
    async (dx, dy, opts = {}) => {
      const convenient = !!opts.convenient;
      if (dead || !sr.current) return;
      if (animBusyRef.current) return;
      if (springMode || wishMode || gachaModeRef.current || altarMode || priestMode || merchantMode || putMode || markerMode || spellListMode || debugSpellModeRef.current || throwMode || showInv || lookMode || mapMode || tpSelectModeRef.current || identifyModeRef.current) return;
      /* act()と同じモーダルガード（店・大箱・ニックネーム・看板・メッセージ待ち・階層選択・ログ中のダッシュ防止） */
      if (shopModeRef.current || bigboxModeRef.current || gachaModeRef.current || altarMode || priestMode || merchantMode || nicknameModeRef.current || showSignRef.current || miniTipRef.current || revealModeRef.current || floorSelectModeRef.current || msgLogModeRef.current || showSettingsRef.current || showSoundRef.current || showTileEditorRef.current || showScoresRef.current || exitHubConfirmRef.current) return;
      const st = sr.current,
        { player: p, dungeon: dg } = st;
      const isDashBlocked = () => p.hp <= 0 || hasForcedTurn(p) || p.hypnosisPending > 0 ||
        p.immobileTurns > 0 || p.slowTurns > 0 || p.confusedTurns > 0 || p.drunkenTurns > 0;
      if (isDashBlocked()) return;
      const ml = installPlayerHpMessageHook([], p);
      releaseInvalidCapture(p, dg, ml);
      if (p.capturedBy) return;
      if (isAlcoholDirectionRandomized(p)) {
        const _cdirs = [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]];
        [dx, dy] = pick(_cdirs);
        ml.push("酔ってダッシュの方向が乱れた！");
      }
      let steps = 0;
      let dashMimicRevealed = false;
      let dashTrapWaitEffect = null;
      const waitForDashTrap = async () => {
        if (!dashTrapWaitEffect) return;
        /* ダッシュは専用の playAnim 経路を通らないため、発動後に直接待つ */
        setMsgs((prev) => [...prev.slice(-80), ...ml]);
        ml.length = 0;
        sr.current = { ...st };
        setGs({ ...st });
        const _trapWaitDur = dashTrapWaitEffect === "summon_trap" ? 520 : 300;
        await new Promise(r => setTimeout(r, _trapWaitDur));
        dashTrapWaitEffect = null;
      };
      /* ダッシュ用座標マップ構築 */
      const _dk = (x, y) => y * MW + x;
      const _dRoomSet = new Set();
      for (const r of (dg.rooms || [])) { for (let ry = r.y; ry < r.y + r.h; ry++) for (let rx = r.x; rx < r.x + r.w; rx++) _dRoomSet.add(_dk(rx, ry)); }
      const startInRoom = _dRoomSet.has(_dk(p.x, p.y));
      const getP = (x, y, moveDx = dx) =>
        (moveDx !== 0
          ? [
              [0, -1],
              [0, 1],
            ]
          : [
              [-1, 0],
              [1, 0],
            ]
        ).filter(([sdx, sdy]) => {
          const sx = x + sdx,
            sy = y + sdy;
          return (
            sx >= 0 &&
            sx < MW &&
            sy >= 0 &&
            sy < MH &&
            dg.map[sy][sx] !== T.WALL && dg.map[sy][sx] !== T.BWALL
          );
        }).length;
      const convenientRoute = convenient
        ? planConvenientDash(dg, p, dx, dy, { canWalkOnWater: () => canPlayerWalkOnWater(p, dg) })
        : null;
      let routeIndex = 0;
      let stepDx = dx;
      let stepDy = dy;
      let prevPerps = getP(p.x, p.y, dx);

      const _dItemMap = new Map(); for (const i of dg.items) { if (!_dItemMap.has(_dk(i.x, i.y))) _dItemMap.set(_dk(i.x, i.y), i); }
      const _dTrapMap = new Map(); for (const t of dg.traps) _dTrapMap.set(_dk(t.x, t.y), t);
      const _dSprMap = new Map(); if (dg.springs) for (const s of dg.springs) _dSprMap.set(_dk(s.x, s.y), s);
      const _dBbMap = new Map(); if (dg.bigboxes) for (const b of dg.bigboxes) _dBbMap.set(_dk(b.x, b.y), b);
      const _dPentMap = new Map(); if (dg.pentacles) for (const pc of dg.pentacles) _dPentMap.set(_dk(pc.x, pc.y), pc);
      while (steps < 50) {
        if (showSoundRef.current) break;
        if (convenientRoute) {
          if (routeIndex >= convenientRoute.length) break;
          [stepDx, stepDy] = convenientRoute[routeIndex];
        }
        const nx = p.x + stepDx,
          ny = p.y + stepDy;
        if (
          nx < 0 ||
          nx >= MW ||
          ny < 0 ||
          ny >= MH ||
          dg.map[ny][nx] === T.WALL || dg.map[ny][nx] === T.BWALL
        )
          break;
        if (monsterAt(dg, nx, ny)) break;
        if (dg.statues?.some(s => s.x === nx && s.y === ny)) break;
        if (dg.map[ny][nx] === T.WATER && !canPlayerWalkOnWater(p, dg)) { showFirstEncounterTip("deep_water"); break; }
        { const _dpc = _dPentMap.get(_dk(nx, ny)); if (_dpc?.kind === "sanctuary" && _dpc.cursed) break; }
        /* ダッシュでも、アイテムモドキへ踏み込む前に正体を現させて停止する。 */
        if (revealItemMimicAt(dg, nx, ny, p, ml, lu)) {
          dashMimicRevealed = true;
          endTurn(st, p, ml);
          break;
        }
        /* 廊下ダッシュ中に部屋の入口手前で停止（ただし最初の1歩は入れる） */
        if (steps > 0 && !startInRoom && !_dRoomSet.has(_dk(p.x, p.y)) && _dRoomSet.has(_dk(nx, ny))) break;
        const _allShopsD = getShops(dg);
        const _inShopRoomD = (x, y) => _allShopsD.some(s => s.room && x >= s.room.x && x < s.room.x + s.room.w && y >= s.room.y && y < s.room.y + s.room.h);
        const _wasInShopDOf = _allShopsD.filter(s => s.unpaidTotal > 0 && s.room &&
          p.x >= s.room.x && p.x < s.room.x + s.room.w &&
          p.y >= s.room.y && p.y < s.room.y + s.room.h);
        const _wasInAnyShopD = _inShopRoomD(p.x, p.y);
        p.x = nx;
        p.y = ny;
        p.facing = { dx: stepDx, dy: stepDy };
        for (const _eshD of _wasInShopDOf) {
          if (!(p.x >= _eshD.room.x && p.x < _eshD.room.x + _eshD.room.w &&
              p.y >= _eshD.room.y && p.y < _eshD.room.y + _eshD.room.h)) {
            declareShopTheft(p, dg, ml, { message: "店から盗んで逃げた！" });
            break;
          }
        }
        const _isNowInShopD = _inShopRoomD(p.x, p.y);
        if (!_wasInAnyShopD && _isNowInShopD) {
          ml.push("お店に入った。");
          showFirstEncounterTip("shop");
        }
        else if (_wasInAnyShopD && !_isNowInShopD) ml.push("お店をあとにした。");
        applySoakedFromWaterWalk(p, dg, ml);
        steps++;
        /* この歩で未発動の宝物庫が発動したかを、通常のターン処理の前後で確認する。 */
        const _dashInactiveVaults = new Set((dg.dimensionalVaults || []).filter((vault) => !vault.active));
        const tr = checkTrap(p, dg, ml, (trap) => {
          dashTrapWaitEffect = trap.effect;
        });
        if (tr === "pitfall") {
          const nd = chgFloor(p, 1, true);
          if (nd) {
            st.dungeon = nd;
            ml.push(`地下${p.depth}階に落ちた！`);
            spawnFlockStalker(st, p, nd, ml, 1);
          }
          endTurn(st, p, ml);
          await waitForDashTrap();
          break;
        }
        if (tr === "deferred_explosion") {
          endTurn(st, p, ml);
          await waitForDashTrap();
          break;
        }
        if (tr) {
          endTurn(st, p, ml);
          await waitForDashTrap();
          break;
        }
        const _dashRevTrap = (() => { const _t = _dTrapMap.get(_dk(p.x, p.y)); return _t?.revealed ? _t : undefined; })();
        if (!(dg.timeStopTurns > 0) && _dashRevTrap) {
          /* 既知の罠（または直前の checkTrap で発見・作動した罠）でダッシュ停止。
           * 重力下の既知罠作動も checkTrap 内で済む。ここで fireTrapPlayer すると二重発動になる。 */
          endTurn(st, p, ml);
          break;
        }
        {
          const _dashSign = _dItemMap.get(_dk(p.x, p.y));
          if (_dashSign?.type === "sign") {
            endTurn(st, p, ml);
            setShowSign(_dashSign);
            break;
          }
        }
        if (hasWaterBreathRing(p) && dg.map[p.y]?.[p.x] === T.WATER) {
          const _dashSunk = dg.waterItems?.find((w) => w.x === p.x && w.y === p.y);
          if (_dashSunk) {
            trackItem(_dashSunk.item);
            ml.push(`${itemDisplayName(_dashSunk.item, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames)}が水底にある。`);
            endTurn(st, p, ml);
            break;
          }
        }
        {
          const _dashIt = _dItemMap.get(_dk(p.x, p.y));
          if (_dashIt) {
            if (convenient && _dashIt.type !== "sign") {
              autoPickup(p, dg, ml);
              const _still = dg.items.find((i) => i.x === p.x && i.y === p.y);
              if (!_still) {
                _dItemMap.delete(_dk(p.x, p.y));
                const _hpBeforeC = p.hp;
                endTurn(st, p, ml);
                if (p.hp < _hpBeforeC) break;
                /* 便利ダッシュは道具を拾った地点を目的地として止まる。 */
                break;
              }
            }
            if (_dashIt.type !== "sign" && _dashIt.type !== "gold") trackItem(_dashIt);
            const _w = _dashIt.type === "weapon", _a = _dashIt.type === "armor";
            let _lbl = itemDisplayName(_dashIt, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames);
            if (_w || _a) {
              if (isEquipmentPlusKnown(_dashIt)) {
                if (_dashIt.plus) _lbl += (_dashIt.plus > 0 ? "+" : "") + _dashIt.plus;
                _lbl += _w
                  ? " (攻+" + (_dashIt.atk + (_dashIt.plus || 0)) + ")"
                  : " (防+" + (_dashIt.def + (_dashIt.plus || 0)) + ")";
              }
              const _AB2 = _w ? WEAPON_ABILITIES : ARMOR_ABILITIES;
              const _ids2 = [...new Set([...(_dashIt.abilities || []), ...(_dashIt.ability ? [_dashIt.ability] : [])])];
              const _ns2 = _ids2.map((id) => _AB2.find((a) => a.id === id)?.name).filter(Boolean);
              if (_ns2.length) _lbl += " [" + _ns2.join("・") + "]";
            } else if (_dashIt.type === "arrow") {
              _lbl += `(${_dashIt.count}${_dashIt.stone || _dashIt.magicStone || _dashIt.iceChunk || _dashIt.specialProjectile ? "個" : "本"})`;
            } else if (_dashIt.type === "gold") {
              _lbl += `(${_dashIt.value}枚)`;
            }
            ml.push(_lbl + _itemPickupSuffix(_dashIt, sr.current?.ident) + "がある。");
            endTurn(st, p, ml);
            break;
          }
        }
        if (dg.map[p.y][p.x] === T.SD) {
          ml.push("下り階段がある。");
          endTurn(st, p, ml);
          break;
        }
        if (dg.map[p.y][p.x] === T.SU) {
          ml.push("上り階段がある。");
          endTurn(st, p, ml);
          break;
        }
        const _dashSpr = _dSprMap.get(_dk(p.x, p.y));
        if (_dashSpr) {
          ml.push("泉がある。");
          endTurn(st, p, ml);
          break;
        }
        const _dashBb = _dBbMap.get(_dk(p.x, p.y));
        if (_dashBb) {
          trackBigbox(_dashBb);
          ml.push(`${bbDisplayName(_dashBb, sr.current, isBigboxKindIdentified(_dashBb, sr.current))}がある。`);
          endTurn(st, p, ml);
          break;
        }
        const _dashAltar = dg.altars?.find((altar) => altar.x === p.x && altar.y === p.y);
        if (_dashAltar) {
          ml.push("祭壇がある。");
          endTurn(st, p, ml);
          break;
        }
        const _dashGacha = dg.gachaMachines?.find((machine) => machine.x === p.x && machine.y === p.y);
        if (_dashGacha) {
          ml.push("ガチャマシーンがある。");
          endTurn(st, p, ml);
          break;
        }
        const _dashVault = dg.dimensionalVaults?.find((vault) => vault.x === p.x && vault.y === p.y);
        if (_dashVault) {
          ml.push(`${_dashVault.name || "次元宝物庫"}の入口に入った。`);
          endTurn(st, p, ml);
          break;
        }
        const _dashPc = _dPentMap.get(_dk(p.x, p.y));
        if (_dashPc) {
          if (_dashPc.kind === "portal" || _dashPc.kind === "fixed_portal") {
            if (!(dg.timeStopTurns > 0) && playerPortalWarp(p, st, ml)) st._portalWarpedThisTurn = true;
          } else {
            ml.push(`${_dashPc.name || "魔法陣"}の上に乗った。`);
          }
          endTurn(st, p, ml);
          break;
        }
        const curInRoom = _dRoomSet.has(_dk(p.x, p.y));
        const curPerps = getP(p.x, p.y);
        const fnx = p.x + stepDx,
          fny = p.y + stepDy;
        const blocked =
          fnx < 0 ||
          fnx >= MW ||
          fny < 0 ||
          fny >= MH ||
          dg.map[fny][fnx] === T.WALL || dg.map[fny][fnx] === T.BWALL ||
          !!monsterAt(dg, fnx, fny);
        const _hpBefore = p.hp;
        const _sealBefore    = p.sealedTurns      || 0;
        const _darkBefore    = p.darknessTurns    || 0;
        const _oilyBefore    = p.oilyTurns        || 0;
        const _bewBefore     = p.bewitchedTurns   || 0;
        const _poisBefore    = !!p.poisoned;
        const _invLenBefore  = p.inventory.length;
        const _goldBefore    = p.gold;
        if (!(st.dungeon.timeStopTurns > 0)) triggerMonsterHouseWithTip(st.dungeon, p, ml);
        endTurn(st, p, ml);
        /* 各ステップの状態をキャンバスに一瞬描画（ダッシュ高速移動演出） */
        gsOverrideRef.current = { ...st };
        animBusyRef.current = true;
        renderFrameRef.current();
        await new Promise(r => setTimeout(r, 20));
        gsOverrideRef.current = null;
        animBusyRef.current = false;
        await waitForDashTrap();
        const _dashActivatedVault = [..._dashInactiveVaults].some((vault) => vault.active);
        if (isDashBlocked() || p.capturedBy || p.hp < _hpBefore ||
            (p.sealedTurns||0) > _sealBefore ||
            (p.darknessTurns||0) > _darkBefore  || (p.oilyTurns||0) > _oilyBefore ||
            (p.bewitchedTurns||0) > _bewBefore  || (!!p.poisoned && !_poisBefore) ||
            p.inventory.length < _invLenBefore  || p.gold < _goldBefore ||
            _dashActivatedVault) break;
        /* endTurn後にモンスターが移動している可能性があるため再チェック */
        const blockedAfter = blocked || !!monsterAt(dg, fnx, fny);
        routeIndex++;
        if (!convenientRoute) {
          if (startInRoom) {
            if (!curInRoom || blockedAfter) break;
          } else {
            if (curInRoom || (curPerps > prevPerps && curPerps > 0) || blockedAfter) break;
          }
        }
        prevPerps = getP(p.x, p.y, stepDx);
      }
      if (steps > 0) {
        p._portraitDash = true;
        setDashMode(false);
        if (ml.length) setMsgs((prev) => [...prev.slice(-80), ...ml]);
        sr.current = { ...st };
        setGs({ ...st });
      } else if (dashMimicRevealed) {
        setDashMode(false);
        if (ml.length) setMsgs((prev) => [...prev.slice(-80), ...ml]);
        sr.current = { ...st };
        setGs({ ...st });
      } else {
        setMsgs((prev) => [...prev.slice(-80), ...ml, "進めない。"]);
        setDashMode(false);
      }
    },
    [
      dead,
      springMode,
      putMode,
      markerMode,
      throwMode,
      showInv,
      checkTrap,
      chgFloor,
      endTurn,
      mapMode,
      spellListMode,
      showFirstEncounterTip,
      triggerMonsterHouseWithTip,
    ],
  );
  const resolveActiveSpring = useCallback((dg, p) => {
    const sprTarget = springTargetRef.current;
    return (sprTarget && dg.springs?.includes(sprTarget) ? sprTarget : null) ||
      dg.springs?.find((s) => s.x === p.x && s.y === p.y) ||
      null;
  }, []);
  const consumeActiveSpring = useCallback((dg, p, ml) => {
    const spr = resolveActiveSpring(dg, p);
    if (!spr) return false;
    const dried = consumeSpringCapacity(spr, dg, ml, p);
    if (dried && springTargetRef.current === spr) springTargetRef.current = null;
    return dried;
  }, [resolveActiveSpring]);
  const breakBigbox = useCallback((bb, dg, ml, context = {}) => {
    if (bb.kind === "nitro") {
      detonateNitroBox(bb, dg, sr.current.player, ml, lu, (item) => itemDisplayName(item, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames), null, context.killerMon || null, context);
      return;
    }
    if (bb.kind === "monster") {
      breakBigboxContents(bb, dg, ml, (item) => itemDisplayName(item, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames), null, null, { ...context, player: sr.current.player, luFn: lu });
      return;
    }
    ml.push(`${bbDisplayName(bb, sr.current)}が壊れた！中身がばらまかれた！`);
    breakBigboxContents(bb, dg, ml, (item) => itemDisplayName(item, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames), null, null, { ...context, player: sr.current.player, luFn: lu });
  }, [lu]);
  const trySynthesize = useCallback(
    (bb, ml) => {
      // 合成結果はひとくいばこの擬態抽選をしない（材料の正体が引き継がれる場合を除く）
      const _rollSynthNew = (it) => markHitokuibakoSafe(it);
      const _dn = (item) => itemDisplayName(
        item,
        sr.current?.fakeNames,
        sr.current?.ident,
        sr.current?.nicknames,
      );
      /* 合成されそうになった時点で、材料のひとくいばこは全て正体を表す。
         合成は成立せず、他の材料は消費されない。 */
      if (revealHitokuibakoSynthesisMaterials(
        sr.current?.dungeon, bb, sr.current?.player, ml, { nameFn: _dn },
      )) return;
      /* 力・守り・命の指輪（異種混合OK） → 先に入れた指輪に後の+値を加算して後を消す */
      const _PLUS_RING_EFFECTS = ["power_ring", "defense_ring", "life_ring", "niebelung_ring"];
      const _plusRings = bb.contents.filter(i => i.type === "ring" && _PLUS_RING_EFFECTS.includes(i.effect));
      if (_plusRings.length >= 2) {
        const [ra, rb] = _plusRings;
        ra.plus = (ra.plus || 0) + (rb.plus || 0);
        ml.push(`合成完了！${_dn(ra)}の＋値が増えた！${isEquipmentPlusKnown(ra) ? `(+${ra.plus})` : ""}`);
        bb.contents = bb.contents.filter(i => i !== rb);
        bb.capacity = bb.contents.length;
        return;
      }
      const mks = bb.contents.filter((i) => i.type === "marker");
      if (mks.length >= 2) {
        const [mb, mm] = mks;
        const add = mm.charges || 0;
        mb.charges = (mb.charges || 0) + add;
        ml.push(
          `合成完了！${_dn(mb)}の容量が${add}増えた！(${mb.charges}回)`,
        );
        bb.contents = bb.contents.filter((i) => i !== mm);
        bb.capacity = bb.contents.length;
        return;
      }
      const pns = bb.contents.filter((i) => i.type === "pen");
      if (pns.length >= 2) {
        const [pb, pm] = pns;
        if (pb.effect === pm.effect) {
          const add = pm.charges || 0;
          pb.charges = (pb.charges || 0) + add;
          ml.push(`合成完了！${_dn(pb)}の回数が${add}増えた！(${pb.charges}回)`);
          bb.contents = bb.contents.filter((i) => i !== pm);
          bb.capacity = bb.contents.length;
        } else {
          const add = Math.max(1, Math.floor((pm.charges || 0) / 2));
          pb.charges = (pb.charges || 0) + add;
          ml.push(`${_dn(pm)}の回数の半分が${_dn(pb)}に加算された！(+${add}回 → ${pb.charges}回)`);
          bb.contents = bb.contents.filter((i) => i !== pm);
          bb.capacity = bb.contents.length;
        }
        return;
      }
      const wds = bb.contents.filter((i) => i.type === "wand");
      if (wds.length >= 2) {
        const [wb, wm] = wds;
        if (wb.effect === "wish" || wm.effect === "wish" || wb.noChargeBoost || wm.noChargeBoost) {
          ml.push("願いの杖は合成で回数を増やせない…");
          return;
        }
        /* ゴッドスパーク合成トラッキング: 炎・雷・氷の3属性を蓄積 */
        const _gsEffects = new Set(["fire_wand", "lightning", "ice_wand"]);
        if (_gsEffects.has(wb.effect) || _gsEffects.has(wm.effect)) {
          /* どちらかが三属性杖の場合、mergedWandEffectsを引き継いで追記 */
          const _merged = new Set(wb.mergedWandEffects || [wb.effect]);
          if (_gsEffects.has(wm.effect)) _merged.add(wm.effect);
          if (_gsEffects.has(wb.effect)) _merged.add(wb.effect);
          const _combinedCharges = (wb.charges || 0) + Math.max(1, Math.floor((wm.charges || 0) / 2));
          /* 三属性全部揃ったらゴッドスパークの杖に変化 */
          if (_merged.has("fire_wand") && _merged.has("lightning") && _merged.has("ice_wand")) {
            const _gsWand = { ...GODSPARKWAND_T, id: uid(), charges: _combinedCharges };
            bb.contents = bb.contents.filter(i => i !== wb && i !== wm);
            bb.contents.push(_rollSynthNew(_gsWand));
            bb.capacity = bb.contents.length;
            ml.push(`合成完了！炎・雷・氷の三属性が融合してゴッドスパークの杖に変化した！`);
            return;
          }
          /* まだ揃っていない：チャージを合算してmergedWandEffectsを更新 */
          wb.charges = _combinedCharges;
          wb.mergedWandEffects = [..._merged];
          bb.contents = bb.contents.filter(i => i !== wm);
          bb.capacity = bb.contents.length;
          ml.push(`合成完了！${_dn(wb)}の回数が増えた！(${wb.charges}回)`);
          return;
        }
        if (wb.name === wm.name) {
          wb.charges = (wb.charges || 0) + (wm.charges || 0);
          ml.push(
            `合成完了！${_dn(wb)}の回数が${wm.charges}増えた！(${wb.charges}回)`,
          );
        } else {
          const _ad = Math.max(1, Math.floor((wm.charges || 0) / 2));
          wb.charges = (wb.charges || 0) + _ad;
          ml.push(
            `合成完了！${_dn(wb)}の回数が${_ad}増えた！(${wb.charges}回)`,
          );
        }
        bb.contents = bb.contents.filter((i) => i !== wm);
        bb.capacity = bb.contents.length;
        return;
      }
      /* 杖 + 武器/防具 → 状態異常アビリティ付与 */
      const _WAND_SYNTH = {
        slow:      { weapon: "inflict_slow",     armor: "slow_proof" },
        paralyze:  { weapon: "inflict_paralyze", armor: "paralyze_proof" },
        sleep:     { weapon: "inflict_sleep",    armor: "sleep_proof" },
        darkness:  { weapon: "inflict_darkness", armor: "darkness_proof" },
        confuse:   { weapon: "inflict_confuse",  armor: "confuse_proof" },
        bewitch:   { weapon: "inflict_bewitch",  armor: "bewitch_proof" },
        seal:      { weapon: "inflict_seal",     armor: "seal_proof" },
        fire_wand: { weapon: "fire_elem",        armor: "fire_resist" },
        ice_wand:  { weapon: "ice_elem",         armor: "ice_resist" },
        lightning: { weapon: "thunder_elem",     armor: "lightning_resist" },
      };
      const _swWand = bb.contents.find(i => i.type === "wand" && _WAND_SYNTH[i.effect]);
      const _swEquip = _swWand && bb.contents.find(i => i !== _swWand && (i.type === "weapon" || i.type === "armor"));
      if (_swWand && _swEquip) {
        const _swEntry = _WAND_SYNTH[_swWand.effect];
        const _swAbId = _swEquip.type === "weapon" ? _swEntry.weapon : _swEntry.armor;
        const _toAbs = (it) => [...new Set([...(it.abilities || []), ...(it.ability ? [it.ability] : [])].filter(Boolean))];
        const _curAbs = _toAbs(_swEquip);
        if (_curAbs.includes(_swAbId)) {
          ml.push(`${_dn(_swEquip)}には既にその能力がある。合成できなかった。`);
        } else {
          const _newAbs = [..._curAbs, _swAbId];
          const merged = { ..._swEquip, id: uid(), ability: _newAbs[0], abilities: _newAbs };
          bb.contents = bb.contents.filter(i => i !== _swWand && i !== _swEquip);
          bb.contents.push(_rollSynthNew(merged));
          bb.capacity = bb.contents.length;
          const _AB = _swEquip.type === "weapon" ? WEAPON_ABILITIES : ARMOR_ABILITIES;
          const _abName = _AB.find(a => a.id === _swAbId)?.name || _swAbId;
          ml.push(`合成完了！${_dn(_swEquip)}に${_dn(_swWand)}の力が宿った！[${_abName}]`);
        }
        return;
      }
      /* 壺同士の合成 */
      const pts = bb.contents.filter((i) => i.type === "pot");
      if (pts.length >= 2) {
        const [pa, pb] = pts;
        if (pa.potEffect === pb.potEffect) {
          /* 同種の壺：容量を加算 */
          const add = pb.capacity || 0;
          pa.capacity = (pa.capacity || 0) + add;
          ml.push(`合成完了！${_dn(pa)}の容量が${add}増えた！(容量${pa.capacity})`);
        } else {
          /* 別種の壺：容量を1増加 */
          pa.capacity = (pa.capacity || 0) + 1;
          ml.push(`合成完了！${_dn(pa)}の容量が1増えた！(容量${pa.capacity})`);
        }
        bb.contents = bb.contents.filter((i) => i !== pb);
        bb.capacity = bb.contents.length;
        return;
      }
      const ws = bb.contents.filter((i) => i.type === "weapon");
      const as = bb.contents.filter((i) => i.type === "armor");
      const pair = ws.length >= 2 ? ws : as.length >= 2 ? as : null;
      if (!pair) return;
      const [base, mat] = pair;
      const _toAA = (it) => [
        ...new Set(
          [...(it.abilities || []), ...(it.ability ? [it.ability] : [])].filter(
            Boolean,
          ),
        ),
      ];
      const _mabsRaw = [...new Set([..._toAA(base), ..._toAA(mat)])];
      /* 上位と通常の同系アビリティが同時にある場合、通常を除去して上位だけ残す */
      const _superBanePairs = [
        ["bane_undead", "bane_undead_2"], ["bane_dragon", "bane_dragon_2"], ["bane_float", "bane_float_2"],
        ["fire_elem", "fire_elem_2"], ["ice_elem", "ice_elem_2"], ["thunder_elem", "thunder_elem_2"],
        ["magic_power", "magic_power_2"],
      ];
      const _mabs = _mabsRaw.filter(a => !_superBanePairs.some(([n, s]) => a === n && _mabsRaw.includes(s)));
      const merged = {
        ...base,
        id: uid(),
        plus: (base.plus || 0) + (mat.plus || 0),
        ability: _mabs[0] || undefined,
        abilities: _mabs.length ? _mabs : undefined,
      };
      delete merged._encyclopediaTracked;
      if (_mabs.includes("oil_proof")) {
        const _oilUses = (it) => hasAbility(it, "oil_proof") ? Math.max(0, Math.floor(it.oilProofUses ?? 3)) : 0;
        merged.oilProofUses = Math.max(_oilUses(base), _oilUses(mat), 1);
      } else {
        delete merged.oilProofUses;
      }
      /* 短剣の合成カウント: 短剣同士なら加算、短剣+他なら消失 */
      if (base.name === "短剣" && mat.name === "短剣") {
        merged.daggerMerge = (base.daggerMerge || 1) + (mat.daggerMerge || 1);
      } else {
        delete merged.daggerMerge;
      }
      /* 鎖帷子マージカウント */
      if (base.name === "鎖帷子" && mat.name === "鎖帷子") {
        merged.chainmailMerge = (base.chainmailMerge || 1) + (mat.chainmailMerge || 1);
      } else {
        delete merged.chainmailMerge;
      }
      /* 革の鎧マージカウント（4枚で腹持ちの胴） */
      if (base.name === "革の鎧" && mat.name === "革の鎧") {
        merged.leatherMerge = (base.leatherMerge || 1) + (mat.leatherMerge || 1);
      } else {
        delete merged.leatherMerge;
      }
      /* ゴブリンバットマージカウント */
      if (base.name === "ゴブリンバット" && mat.name === "ゴブリンバット") {
        merged.goblinBatMerge = (base.goblinBatMerge || 1) + (mat.goblinBatMerge || 1);
      } else {
        delete merged.goblinBatMerge;
      }
      /* 同種キラー武器マージカウント（bane_*が唯一の通常特効アビリティの場合のみ加算） */
      const _getSoloBane = (it) => {
        const abs = [...new Set([...(it.abilities || []), ...(it.ability ? [it.ability] : [])].filter(Boolean))];
        const banes = abs.filter(a => a.startsWith("bane_") && !a.endsWith("_2"));
        return banes.length === 1 ? banes[0] : null;
      };
      const _soloBaneBase = _getSoloBane(base), _soloBaneMat = _getSoloBane(mat);
      const _KILLER_NAMES = { "bane_undead": "ゾンビキラー", "bane_dragon": "ドラゴンキラー", "bane_float": "バードキラー" };
      for (const _bk of ["bane_undead", "bane_dragon", "bane_float"]) {
        const _kp = `killerMerge_${_bk}`;
        if (_soloBaneBase === _bk && _soloBaneMat === _bk &&
            base.name === _KILLER_NAMES[_bk] && mat.name === _KILLER_NAMES[_bk]) {
          merged[_kp] = (base[_kp] || 1) + (mat[_kp] || 1);
        } else {
          delete merged[_kp];
        }
      }
      /* 万能キラーマージカウント */
      if (base.name === "万能キラー" && mat.name === "万能キラー") {
        merged.allbaneMerge = (base.allbaneMerge || 1) + (mat.allbaneMerge || 1);
      } else {
        delete merged.allbaneMerge;
      }
      /* 同種属性剣マージカウント */
      const _getSoloElem = (it) => {
        const abs = [...new Set([...(it.abilities || []), ...(it.ability ? [it.ability] : [])].filter(Boolean))];
        const elems = abs.filter(a => ["fire_elem","ice_elem","thunder_elem"].includes(a));
        return elems.length === 1 ? elems[0] : null;
      };
      const _soloElemBase = _getSoloElem(base), _soloElemMat = _getSoloElem(mat);
      const _ELEM_SWORD_NAMES = { "fire_elem": "炎の剣", "ice_elem": "氷の剣", "thunder_elem": "雷の剣" };
      for (const _ek of ["fire_elem", "ice_elem", "thunder_elem"]) {
        const _ep = `elemMerge_${_ek}`;
        if (_soloElemBase === _ek && _soloElemMat === _ek &&
            base.name === _ELEM_SWORD_NAMES[_ek] && mat.name === _ELEM_SWORD_NAMES[_ek]) {
          merged[_ep] = (base[_ep] || 1) + (mat[_ep] || 1);
        } else {
          delete merged[_ep];
        }
      }
      /* 三元の刃マージカウント */
      if (base.name === "三元の刃" && mat.name === "三元の刃") {
        merged.trielemMerge = (base.trielemMerge || 1) + (mat.trielemMerge || 1);
      } else {
        delete merged.trielemMerge;
      }
      /* アサメマージカウント */
      if (base.name === "アサメ" && mat.name === "アサメ") {
        merged.asameMerge = (base.asameMerge || 1) + (mat.asameMerge || 1);
      } else {
        delete merged.asameMerge;
      }
      /* pickaxe能力を持つ場合、耐久値を加算（両方穴掘りなら合計、片方のみなら引き継ぎ） */
      if (_mabs.includes("pickaxe")) {
        const _baseDura = base.durability ?? (hasAbility(base, "pickaxe") ? 30 : 0);
        const _matDura  = mat.durability  ?? (hasAbility(mat,  "pickaxe") ? 30 : 0);
        merged.durability = (_baseDura + _matDura) || (merged.durability ?? 30);
      } else {
        delete merged.durability;
      }
      bb.contents = bb.contents.filter((i) => i !== base && i !== mat);
      /* 短剣カウントが4以上なら猫の爪に変化 */
      if (merged.daggerMerge >= 4) {
        const _catAbilities = [...new Set([...(_mabs || []), CAT_CLAW_T.ability])];
        const _catClaw = { ...CAT_CLAW_T, id: uid(), plus: merged.plus, ability: _catAbilities[0], abilities: _catAbilities };
        bb.contents.push(_rollSynthNew(_catClaw));
        bb.capacity = bb.contents.length;
        ml.push(`合成完了！短剣が融合して猫の爪に変化した！`);
      /* 鎖帷子4枚→ミスリルの胴着に変化 */
      } else if (merged.chainmailMerge >= 4) {
        const _miAbs = [...new Set([...(_mabs || []), MITHRIL_ARMOR_T.ability].filter(Boolean))];
        const _mithril = {
          ...MITHRIL_ARMOR_T,
          id: uid(),
          plus: merged.plus,
          ability: _miAbs[0],
          abilities: _miAbs.length ? _miAbs : undefined,
        };
        bb.contents.push(_rollSynthNew(_mithril));
        bb.capacity = bb.contents.length;
        ml.push(`合成完了！鎖帷子4枚が融合してミスリルの胴着に変化した！`);
      /* 革の鎧4枚→腹持ちの胴に変化 */
      } else if (merged.leatherMerge >= 4) {
        const _stAbs = [...new Set([...(_mabs || []), STOMACH_ARMOR_T.ability].filter(Boolean))];
        const _stomach = {
          ...STOMACH_ARMOR_T,
          id: uid(),
          plus: merged.plus,
          ability: _stAbs[0],
          abilities: _stAbs.length ? _stAbs : undefined,
        };
        bb.contents.push(_rollSynthNew(_stomach));
        bb.capacity = bb.contents.length;
        ml.push(`合成完了！革の鎧4枚が融合して腹持ちの胴に変化した！`);
      /* ゴブリンバット4本→鬼棍棒に変化 */
      } else if (merged.goblinBatMerge >= 4) {
        const _oniAbs = [...new Set([...(_mabs || []), ONI_CLUB_T.ability].filter(Boolean))];
        const _oniClub = {
          ...ONI_CLUB_T,
          id: uid(),
          plus: merged.plus,
          ability: _oniAbs[0],
          abilities: _oniAbs.length ? _oniAbs : undefined,
        };
        bb.contents.push(_rollSynthNew(_oniClub));
        bb.capacity = bb.contents.length;
        ml.push(`合成完了！ゴブリンバット4本が融合して鬼棍棒に変化した！`);
      /* 同種キラー3本合成 */
      } else if (merged.type === "weapon" && (merged.killerMerge_bane_undead >= 3 || merged.killerMerge_bane_dragon >= 3 || merged.killerMerge_bane_float >= 3)) {
        const _killerT = merged.killerMerge_bane_undead >= 3 ? { T: EXCALIBUR_T, msg: "ゾンビキラー3本が融合してエクスカリバーに変化した！", bane: "bane_undead" }
                       : merged.killerMerge_bane_dragon >= 3 ? { T: IRONMASS_T,  msg: "ドラゴンキラー3本が融合して鉄塊に変化した！",         bane: "bane_dragon" }
                       :                                        { T: SNIPER_T,    msg: "バードキラー3本が融合してスナイパーに変化した！",       bane: "bane_float" };
        const _kAbs = [...new Set([..._mabs.filter(a => a !== _killerT.bane), _killerT.T.ability])];
        const _kResult = { ..._killerT.T, id: uid(), plus: merged.plus, ability: _kAbs[0], abilities: _kAbs };
        bb.contents.push(_rollSynthNew(_kResult));
        bb.capacity = bb.contents.length;
        ml.push(`合成完了！${_killerT.msg}`);
      /* 万能キラー3本 または 上位キラーに上位特効3種揃い→全能キラーに変化 */
      } else if (merged.allbaneMerge >= 3 ||
                 (merged.type === "weapon" &&
                  (base.name === "エクスカリバー" || base.name === "鉄塊" || base.name === "スナイパー") &&
                  _mabs.includes("bane_dragon_2") && _mabs.includes("bane_undead_2") && _mabs.includes("bane_float_2"))) {
        const _gbAbs = [...new Set([..._mabs.filter(a => !a.startsWith("bane_")), ...GODBANE_SWORD_T.abilities])];
        const _godBane = { ...GODBANE_SWORD_T, id: uid(), plus: merged.plus, ability: _gbAbs[0], abilities: _gbAbs };
        bb.contents.push(_rollSynthNew(_godBane));
        bb.capacity = bb.contents.length;
        ml.push(merged.allbaneMerge >= 3
          ? "合成完了！万能キラー3本が融合して全能キラーに変化した！"
          : "合成完了！三種の上位特効が融合して全能キラーに変化した！");
      /* 同種属性剣3本合成 */
      } else if (merged.type === "weapon" && (merged.elemMerge_fire_elem >= 3 || merged.elemMerge_ice_elem >= 3 || merged.elemMerge_thunder_elem >= 3)) {
        const _elemT = merged.elemMerge_fire_elem >= 3 ? { T: FLAMBERGE_T, msg: "炎の剣3本が融合してフランベルジュに変化した！",   elem: "fire_elem" }
                     : merged.elemMerge_ice_elem >= 3   ? { T: ICESWORD_T,  msg: "氷の剣3本が融合してアイスソードに変化した！",     elem: "ice_elem" }
                     :                                     { T: CHIDORI_T,   msg: "雷の剣3本が融合して千鳥に変化した！",             elem: "thunder_elem" };
        const _eAbs = [...new Set([..._mabs.filter(a => a !== _elemT.elem), _elemT.T.ability])];
        const _eResult = { ..._elemT.T, id: uid(), plus: merged.plus, ability: _eAbs[0], abilities: _eAbs };
        bb.contents.push(_rollSynthNew(_eResult));
        bb.capacity = bb.contents.length;
        ml.push(`合成完了！${_elemT.msg}`);
      /* 三元の刃3本 または 上位属性剣に上位属性3種揃い→アルテマソードに変化 */
      } else if (merged.trielemMerge >= 3 ||
                 (merged.type === "weapon" &&
                  (base.name === "フランベルジュ" || base.name === "アイスソード" || base.name === "千鳥") &&
                  _mabs.includes("fire_elem_2") && _mabs.includes("ice_elem_2") && _mabs.includes("thunder_elem_2"))) {
        const _utAbs = [...new Set([..._mabs.filter(a => !["fire_elem","ice_elem","thunder_elem"].includes(a)), ...ULTIMA_SWORD_T.abilities])];
        const _ultima = { ...ULTIMA_SWORD_T, id: uid(), plus: merged.plus, ability: _utAbs[0], abilities: _utAbs };
        bb.contents.push(_rollSynthNew(_ultima));
        bb.capacity = bb.contents.length;
        ml.push(merged.trielemMerge >= 3
          ? "合成完了！三元の刃3本が融合してアルテマソードに変化した！"
          : "合成完了！三種の上位属性が融合してアルテマソードに変化した！");
      /* アサメ3本→マジックベーン */
      } else if (merged.asameMerge >= 3) {
        const _magicAbs = [...new Set([..._mabs.filter(a => a !== "magic_power" && a !== "magic_power_2"), MAGIC_BANE_T.ability])];
        const _magicBane = { ...MAGIC_BANE_T, id: uid(), plus: merged.plus, ability: _magicAbs[0], abilities: _magicAbs };
        bb.contents.push(_rollSynthNew(_magicBane));
        bb.capacity = bb.contents.length;
        ml.push("合成完了！アサメ3本が融合してマジックベーンに変化した！");
      /* 三元素武器：炎・氷・雷属性をすべて持つなら三元の刃に変化（ベースが属性剣のみ） */
      } else if (merged.type === "weapon" &&
                 (base.name === "炎の剣" || base.name === "氷の剣" || base.name === "雷の剣") &&
                 _mabs.includes("fire_elem") && _mabs.includes("ice_elem") && _mabs.includes("thunder_elem")) {
        const _tsAbs = [...new Set([..._mabs, ...TRIELEM_SWORD_T.abilities])];
        const _triSword = { ...TRIELEM_SWORD_T, id: uid(), plus: merged.plus, ability: _tsAbs[0], abilities: _tsAbs };
        bb.contents.push(_rollSynthNew(_triSword));
        bb.capacity = bb.contents.length;
        ml.push(`合成完了！三元素の力が融合して三元の刃に変化した！`);
      /* 三耐性防具：炎・氷・雷耐性をすべて持つなら元素王の鎧に変化（ベースが耐性鎧のみ） */
      } else if (merged.type === "armor" &&
                 (base.name === "ドラゴンメイル" || base.name === "氷竜のウロコ" || base.name === "ゴムゴムの胴") &&
                 _mabs.includes("fire_resist") && _mabs.includes("ice_resist") && _mabs.includes("lightning_resist")) {
        const _taAbs = [...new Set([..._mabs.filter(a => !ELEM_RESIST_ABILITIES.includes(a)), ...TRIELEM_ARMOR_T.abilities])];
        const _triArmor = { ...TRIELEM_ARMOR_T, id: uid(), plus: merged.plus, ability: _taAbs[0], abilities: _taAbs };
        bb.contents.push(_rollSynthNew(_triArmor));
        bb.capacity = bb.contents.length;
        ml.push(`合成完了！三属性の耐性が融合して元素王の鎧に変化した！`);
      /* 三種キラー：竜・不死・浮遊特効をすべて持つなら万能キラーに変化（ベースがキラー武器のみ） */
      } else if (merged.type === "weapon" &&
                 (base.name === "ゾンビキラー" || base.name === "ドラゴンキラー" || base.name === "バードキラー") &&
                 _mabs.includes("bane_dragon") && (_mabs.includes("bane_undead") || _mabs.includes("bane_undead_2")) && _mabs.includes("bane_float")) {
        const _abAbs = [...new Set([..._mabs, ...ALLBANE_SWORD_T.abilities])];
        const _allBane = { ...ALLBANE_SWORD_T, id: uid(), plus: merged.plus, ability: _abAbs[0], abilities: _abAbs };
        bb.contents.push(_rollSynthNew(_allBane));
        bb.capacity = bb.contents.length;
        ml.push(`合成完了！三種の特効剣が融合して万能キラーに変化した！`);
      /* 四守護：刃反射・みかわし・魔法反射・護盗をすべて持つなら神盾の鎧に変化（ベースが守護鎧のみ） */
      } else if (merged.type === "armor" &&
                 (base.name === "刃の鎧" || base.name === "みかわしの服" || base.name === "反射の鎧" || base.name === "護盗の鎧") &&
                 _mabs.includes("thorn") && _mabs.includes("dodge") && _mabs.includes("wand_reflect") && _mabs.includes("anti_steal")) {
        const _replacedGuard = new Set(["thorn", "dodge", "wand_reflect", "anti_steal"]);
        const _dsAbs = [...new Set([...DIVINE_SHIELD_T.abilities, ..._mabs.filter(a => !_replacedGuard.has(a))])];
        const _divShield = { ...DIVINE_SHIELD_T, id: uid(), plus: merged.plus, ability: _dsAbs[0], abilities: _dsAbs };
        bb.contents.push(_rollSynthNew(_divShield));
        bb.capacity = bb.contents.length;
        ml.push(`合成完了！四守護の力が融合して神盾の鎧に変化した！`);
      } else {
        bb.contents.push(_rollSynthNew(merged));
        bb.capacity = bb.contents.length;
        ml.push(`合成完了！${_dn(base)}と${_dn(mat)}が融合した！`);
      }
    },
    [uid],
  );
  const bigboxAddItem = useCallback(
    (bb, item, dg, ml, context = {}) => {
      const internalMonsterSynthesis = bb.internalMonsterSynthesis === true;
      if (item.type === "goal" && !internalMonsterSynthesis) return;
      const killerMon = context.killerMon || null;
      const sourceIsPlayer = context.sourceIsPlayer ?? !killerMon;
      const effectContext = { ...context, killerMon, sourceIsPlayer };
      const initialDepth = sr.current.player.depth;
      const floorChanged = () => sr.current.player.depth !== initialDepth;
      if (!internalMonsterSynthesis) trackBigbox(bb);
      const wasFull = bb.contents.length >= bb.capacity;
      bb.contents.push(item);
      const _idn = itemDisplayName(item, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames);
      if (internalMonsterSynthesis) {
        ml.push(`${bb.name}が${_idn}を飲み込んだ！`);
      } else {
        const _bbIsRev = isBigboxKindIdentified(bb, sr.current);
        const _bbDN = bbDisplayName(bb, sr.current);
        ml.push(_bbIsRev
          ? `${_idn}を${_bbDN}に入れた。(${bb.contents.length}/${bb.capacity})`
          : `${_idn}を${_bbDN}に入れた。`,
        );
      }
      /* 大箱の効果でアイテムが変化・消滅する場合は、変化の代わりに出現する。
         変化しない場合（対象外・既に同じ状態・最大サイズ等）は化けたまま箱に残る。
         例外: 合成は材料時点で出現（trySynthesize）、変化・換金は出現せずそのまま変わる。
         鑑定は判明のみ、加護は本物化する。 */
      if (item._hitokuibako && !internalMonsterSynthesis) {
        let _wouldChange = false;
        if (bb.kind === "reverse") {
          /* 祝呪の反転だけでは出現しない */
          _wouldChange = false;
        } else if (bb.kind === "change") {
          /* 変化の場合は出現せず、そのまま別アイテムに変わる */
          _wouldChange = false;
        } else if (bb.kind === "enhance") {
          _wouldChange = item.type === "weapon" || item.type === "armor" || item.type === "pot"
            || (item.type === "ring" && ["power_ring", "defense_ring", "life_ring", "niebelung_ring"].includes(item.effect));
        } else if (bb.kind === "satiety") {
          if (item.type === "food") {
            const _maxLabel = item.cooked ? "爆盛り" : "超特大";
            _wouldChange = item.sizeLabel !== undefined
              ? item.sizeLabel !== _maxLabel
              : !item.name.includes(_maxLabel);
          }
        } else if (bb.kind === "refill") {
          _wouldChange = (item.type === "wand" && item.effect !== "wish" && !item.noChargeBoost)
            || item.type === "marker" || item.type === "pen";
        } else if (bb.kind === "split") {
          /* 元のplus・個数が半減する場合だけ変化。無変化の複製では出現しない */
          _wouldChange = item.type !== "gold" && item.type !== "goal"
            && ((item.plus || 0) !== 0 || (item.count || 1) > 1);
        } else if (bb.kind === "bless") {
          _wouldChange = item.type === "pot";
        } else if (bb.kind === "curse") {
          /* 壺の容量-1のみ変化とみなす（食料含む通常呪いでは出現しない） */
          _wouldChange = item.type === "pot" && (item.capacity ?? 1) > 0;
        } else if (bb.kind === "trash") {
          /* ゴミ箱はアイテムのまま消滅し出現しない */
          _wouldChange = false;
        }
        if (_wouldChange) {
          revealHitokuibakoOnItemChange(dg, item, sr.current.player, ml, {
            x: bb.x, y: bb.y, container: bb,
            nameFn: (it) => itemDisplayName(it, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames),
          });
          return;
        }
      }
      if (bb.kind === "nitro") {
        detonateNitroBox(bb, dg, sr.current.player, ml, lu, (item) => itemDisplayName(item, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames), null, killerMon, effectContext);
        return;
      } else if (bb.kind === "greed") {
        const _conv = convertGreedBoxItem(bb, item, uid, dg, sr.current.player, ml,
          (it) => itemDisplayName(it, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames));
        if (!_conv?.converted) {
          ml.push(`${_idn}には効果がなかった。`);
        } else {
          ml.push(`${_idn}が${_conv.gold.value}Gの金貨になった！`);
        }
      } else if (bb.kind === "reverse") {
        if (item.type === "goal" || item.type === "gold" || item.type === "gold_nugget" || item.type === "arrow" || item.type === "pot") {
          ml.push(`${_idn}には効果がなかった。`);
        } else if (item.blessed || item.cursed) {
          const _wasBlessed = !!item.blessed;
          item.blessed = !_wasBlessed;
          item.cursed = _wasBlessed;
          item.bcKnown = true;
          ml.push(`${_idn}の祝福と呪いが反転した！${item.blessed ? "【祝】" : "【呪】"}`);
        } else {
          ml.push(`${_idn}には祝福も呪いもなかった。`);
        }
      } else if (bb.kind === "synthesis") {
        trySynthesize(bb, ml);
      } else if (bb.kind === "change" && item.type === "goal") {
        ml.push(`${_idn}は変化しなかった！`);
      } else if (bb.kind === "change") {
        const nit = makeChangeBoxItem("change", {
          dungeonType: dg?.dungeonType ?? sr.current?.dungeonType ?? null,
          floor: sr.current?.player?.depth,
        });
        /* 変化した先は本物。再抽選しない */
        markHitokuibakoSafe(nit);
        const idx = bb.contents.indexOf(item);
        if (idx >= 0) bb.contents[idx] = nit;
        ml.push(`${_idn}が${itemDisplayName(nit, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames)}に変化した！`);
      } else if (bb.kind === "enhance") {
        if (item.type === "weapon" || item.type === "armor" || (item.type === "ring" && ["power_ring", "defense_ring", "life_ring", "niebelung_ring"].includes(item.effect))) {
          const before = item.plus || 0;
          item.plus = before + 1;
          ml.push(`${_idn}が強化された！${formatEquipmentPlusChange(item, before, item.plus)}`);
        } else if (item.type === "pot") {
          item.capacity = (item.capacity ?? 1) + 1;
          ml.push(`${_idn}の容量が1増えた！(${item.capacity})`);
        } else {
          ml.push(`${_idn}には効果がなかった。`);
        }
      } else if (bb.kind === "satiety") {
        if (item.type === "food") {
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
          let upgraded = false;
          const _hasSzLabel = item.sizeLabel !== undefined;
          for (let si = 0; si < szLevels.length - 1; si++) {
            const curL = szLevels[si].l;
            const matches = _hasSzLabel ? item.sizeLabel === curL : item.name.includes(curL);
            if (matches) {
              const oldName = item.name;
              const cur = szLevels[si];
              const next = szLevels[si + 1];
              const resizedName = foodNameForSize(item, next.l);
              item.name = resizedName ?? item.name.replace(cur.l, next.l === "普通の" ? "" : next.l);
              item.sizeLabel = next.l;
              const _sizeRatio = next.v / cur.v;
              item.value = Math.round(item.value * _sizeRatio);
              if (Number.isFinite(item._foodOriginalValue)) item._foodOriginalValue = Math.round(item._foodOriginalValue * _sizeRatio);
              ml.push(`${_idn}が大きくなった！→${itemDisplayName(item, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames)}`);
              upgraded = true;
              break;
            }
          }
          if (!upgraded) ml.push(`${_idn}はすでに最大サイズだ。`);
        } else {
          ml.push(`${_idn}には効果がなかった。`);
        }
      } else if (bb.kind === "refill") {
        if (item.type === "wand") {
          if (item.effect === "wish" || item.noChargeBoost) {
            ml.push(`${_idn}の回数は増やせない…`);
          } else {
            const add = (item.effect === "curse_wand" || item.effect === "bless_wand") ? 1 : rng(1, 3);
            item.charges = (item.charges || 0) + add;
            const _isIdentified = !!item.fullIdent;
            ml.push(formatRefillMessage(_idn, "wand", add, item.charges, _isIdentified));
          }
        } else if (item.type === "marker") {
          const add = rng(1, 2);
          item.charges = (item.charges || 0) + add;
          ml.push(`${_idn}のインクが${add}回分補充された！(${item.charges}回)`);
        } else if (item.type === "pen") {
          item.charges = (item.charges || 0) + 1;
          const _isIdentified = !!item.fullIdent;
          ml.push(formatRefillMessage(_idn, "pen", 1, item.charges, _isIdentified));
        } else {
          ml.push(`${_idn}には効果がなかった。`);
        }
      } else if (bb.kind === "identify" && item._hitokuibako) {
        if (item._hitokuibako.identified) {
          ml.push(`${_idn}は既に正体が判明している。`);
        } else {
          const _res = identifyHitokuibakoItem(item, _idn);
          ml.push(`${_idn}は${_res.monName}だと判明した！`);
        }
      } else if (bb.kind === "identify") {
        const _ik = getIdentKey(item);
        if (_ik && !sr.current.ident.has(_ik)) {
          sr.current.ident.add(_ik);
          item.bcKnown = true;
          item.fullIdent = true;
          const _realName = itemDisplayName(item, sr.current.fakeNames, sr.current.ident, sr.current.nicknames);
          ml.push(`${_idn}は${_realName}だと判明した！`);
          trackItem(item);
        } else if (item.type === "weapon" || item.type === "armor") {
          item.bcKnown = true;
          item.fullIdent = true;
          ml.push(`${_idn}の詳細が判明した！`);
          trackItem(item);
        } else {
          const _wasFullIdent = !!item.fullIdent;
          const _wasBcKnown = !!item.bcKnown;
          item.bcKnown = true;
          item.fullIdent = true;
          if (!_wasFullIdent || !_wasBcKnown) {
            ml.push(`${_idn}の詳細が判明した！`);
            trackItem(item);
          } else {
            ml.push(`${_idn}は既に完全に識別済みだった。`);
          }
        }
      } else if (bb.kind === "split") {
        if (item.type === "gold" || item.type === "goal") {
          ml.push(`${_idn}は分裂しなかった。`);
        } else {
          const _clone = { ...item, id: uid() };
          delete _clone._encyclopediaTracked;
          /* 分裂コピーは元の擬態状態を引き継ぐ。元がひとくいばこならコピーもひとくいばこ、
             元が本物ならコピーは必ず本物で、新規抽選で化けることはない。 */
          if (_clone._hitokuibako) {
            _clone._hitokuibako = { ..._clone._hitokuibako };
            delete _clone._hitokuVerified;
          } else {
            _clone._hitokuVerified = true;
          }
          _clone._hitokuRolled = true;
          if (_clone.abilities) _clone.abilities = [..._clone.abilities];
          if (_clone.potionEffects) _clone.potionEffects = [..._clone.potionEffects];
          if (_clone.potFlavors) _clone.potFlavors = [..._clone.potFlavors];
          if (_clone.contents) _clone.contents = [..._clone.contents];
          /* 中身や閉じ込めた敵入りの壺：クローンは空にする */
          if (item.type === "pot") {
            _clone.contents = [];
            _clone.confinedMonsters = [];
          }
          /* +値は半減 */
          if ((_clone.plus || 0) !== 0) _clone.plus = Math.floor(_clone.plus / 2);
          if ((item.plus || 0) !== 0) item.plus = Math.floor(item.plus / 2);
          /* 矢・石は数量半減 */
          if (item.count > 1) {
            const half = Math.floor(item.count / 2);
            item.count = item.count - half;
            _clone.count = half;
          }
          bb.contents.push(_clone);
          const _cName = itemDisplayName(_clone, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames);
          ml.push(`${_idn}が分裂した！${_cName}が現れた！`);
        }
      } else if (bb.kind === "bless") {
        if (item.type === "goal" || item.type === "gold_nugget") {
          ml.push(`${_idn}には効果がなかった。`);
        } else if (item.type === "pot") {
          item.capacity = (item.capacity ?? 1) + 1;
          ml.push(`${_idn}の容量が1増えた！(${item.capacity})`);
        } else {
          item.blessed = true;
          item.cursed = false;
          item.bcKnown = true;
          ml.push(`${_idn}が祝福された！【祝】`);
        }
      } else if (bb.kind === "curse") {
        if (item.type === "goal" || item.type === "gold" || item.type === "gold_nugget") {
          ml.push(`${_idn}には効果がなかった。`);
        } else if (item.type === "pot") {
          const _newCap = Math.max(0, (item.capacity ?? 1) - 1);
          if (potOccupancyCount(item) > _newCap) {
            const _cIdx = bb.contents.indexOf(item);
            if (_cIdx >= 0) bb.contents.splice(_cIdx, 1);
            ml.push(`${_idn}が容量不足で割れた！`);
            if (item.confinedMonsters?.length) {
              releaseConfinedMonstersFromPot(item, dg, bb.x, bb.y, sr.current.player, ml);
            }
            if (item.potEffect !== "imprison") {
              const _contents = [...(item.contents || [])];
              item.contents = [];
              const _ft = new Set();
              for (const _c of _contents) placeItemAt(dg, bb.x, bb.y, _c, ml, _ft, 0, sr.current.player);
            }
          } else {
            item.capacity = _newCap;
            ml.push(`${_idn}の容量が1減った！(${_newCap})`);
          }
        } else {
          item.cursed = true;
          item.blessed = false;
          item.bcKnown = true;
          ml.push(`${_idn}が呪われた！【呪】`);
        }
      } else if (bb.kind === "protect") {
        const _wasHitoku = !!item._hitokuibako;
        if (!applyItemProtect(item, ml,
          (it) => itemDisplayName(it, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames))) {
          ml.push(item.protected ? `${_idn}はすでに加護を受けている。` : `${_idn}には効果がなかった。`);
        } else if (!_wasHitoku) {
          ml.push(`${_idn}は加護を受けた！【加護】`);
        }
      } else if (bb.kind === "scatter") {
        /* アイテムをbox内から即削除（消滅） */
        const _scIdx = bb.contents.indexOf(item);
        if (_scIdx >= 0) bb.contents.splice(_scIdx, 1);
        let _bbExploded = false;
        const p = sr.current.player;
        const _scRoom = findRoom(dg.rooms, bb.x, bb.y);
        const _scMons = _scRoom
          ? dg.monsters.filter(m => !m.disguisedAsItem && monsterBodyCells(m).some(c => c.x >= _scRoom.x && c.x < _scRoom.x + _scRoom.w && c.y >= _scRoom.y && c.y < _scRoom.y + _scRoom.h))
          : [];
        const _scPInRoom = _scRoom && p.x >= _scRoom.x && p.x < _scRoom.x + _scRoom.w && p.y >= _scRoom.y && p.y < _scRoom.y + _scRoom.h;
        const _scDnFn = (gi) => itemDisplayName(gi, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames);
        if (item._hitokuibako) {
          scatterHitokuibakoInRoom(bb, item, dg, p, ml, lu, {
            killerMon,
            nameFn: _scDnFn,
            floorChanged,
          });
        } else if (_scMons.length === 0 && !_scPInRoom) {
          ml.push("しかし部屋には誰もいなかった。");
        } else {
          ml.push(`${_idn}が部屋中に拡散した！`);
          if (item.type === "potion") {
            for (const m of [..._scMons]) {
              if (floorChanged()) break;
              if (!dg.monsters.includes(m) || m.hp <= 0) continue;
              if (!consumeBarrier(m, ml)) applyPotionEffect(item.effect, item.value || 0, "monster", m, dg, p, ml, lu, item.blessed || false, item.cursed || false, killerMon);
            }
            if (_scPInRoom && !floorChanged() && !consumeBarrier(p, ml)) applyPotionEffect(item.effect, item.value || 0, "player", p, dg, p, ml, lu, item.blessed || false, item.cursed || false, killerMon);
          } else if (item.type === "wand") {
            for (const m of [..._scMons]) {
              if (floorChanged()) break;
              const _sdx = Math.sign(m.x - bb.x), _sdy = Math.sign(m.y - bb.y);
              if (!dg.monsters.includes(m) || m.hp <= 0) continue;
              ml.push(`${_idn}が${m.name}に命中！`);
              withPitfallBag(() => triggerWandBreakEffect({
                type: "wand", effect: item.effect, charges: item.charges ?? 0,
                blessed: !!item.blessed, cursed: !!item.cursed, name: item.name,
              }, m.x, m.y, dg, p, ml, lu, {
                ...effectContext,
                singleTargetKind: "monster", singleTarget: m,
                effectDx: _sdx || 1, effectDy: _sdy,
                identSet: sr.current?.ident,
                identState: sr.current,
                trackItemFn: trackItem,
                trackBigboxFn: trackBigbox,
                nameFn: _scDnFn,
                bigboxNameFn: (bx) => bbDisplayName(bx, sr.current),
              }));
            }
            if (_scPInRoom && !floorChanged()) {
              const _sdx = Math.sign(p.x - bb.x), _sdy = Math.sign(p.y - bb.y);
              ml.push(`${_idn}が${pl()}に命中！`);
              withPitfallBag(() => triggerWandBreakEffect({
                type: "wand", effect: item.effect, charges: item.charges ?? 0,
                blessed: !!item.blessed, cursed: !!item.cursed, name: item.name,
              }, p.x, p.y, dg, p, ml, lu, {
                ...effectContext,
                singleTargetKind: "player", singleTarget: p,
                effectDx: -(_sdx || 1), effectDy: -_sdy,
                identSet: sr.current?.ident,
                identState: sr.current,
                trackItemFn: trackItem,
                trackBigboxFn: trackBigbox,
                nameFn: _scDnFn,
                bigboxNameFn: (bx) => bbDisplayName(bx, sr.current),
              }));
            }
          } else if (item.type === "pot") {
            /* 壺：種類に応じた破壊効果（中身は散乱しない） */
            const _oilMap = { olive: "オリーブオイル", sesame: "ごま油", butter: "バター", mayonnaise: "マヨネーズ" };
            const _potOccupancy = potOccupancyCount(item);
            if (item.potEffect !== "imprison" && item.confinedMonsters?.length) {
              releaseConfinedMonstersFromPot(item, dg, bb.x, bb.y, p, ml);
            }
            if (item.potEffect === "gunpowder") {
              ml.push(`${_idn}が飛び散って各生き物のもとで爆発した！`);
              if (!isFireExplosionNullified(dg, p)) {
                for (const _gnMon of [..._scMons]) {
                  if (floorChanged()) break;
                  doGunpowderExplosion(_gnMon.x, _gnMon.y, dg, p, ml, lu, "火薬壺", killerMon, effectContext);
                }
                if (_scPInRoom && !floorChanged()) doGunpowderExplosion(p.x, p.y, dg, p, ml, lu, "火薬壺", killerMon, effectContext);
              } else {
                announceFireExplosionNullified(dg, p, ml, "爆発");
              }
              _bbExploded = true;
            } else if (_oilMap[item.potEffect] && _potOccupancy < (item.capacity ?? 3)) {
              ml.push(`${_idn}が割れて${_oilMap[item.potEffect]}が飛び散った！`);
              dg.oilyTiles = dg.oilyTiles || [];
              const _addOilArea = (cx, cy) => {
                for (let _oy = -1; _oy <= 1; _oy++) for (let _ox = -1; _ox <= 1; _ox++) {
                  const _otx = cx + _ox, _oty = cy + _oy;
                  if (_otx >= 0 && _otx < MW && _oty >= 0 && _oty < MH && dg.map[_oty][_otx] !== T.WALL && dg.map[_oty][_otx] !== T.BWALL) {
                    if (!dg.oilyTiles.some(t => t.x === _otx && t.y === _oty)) dg.oilyTiles.push({ x: _otx, y: _oty });
                    const _aoTrap = dg.traps?.find(t => t.x === _otx && t.y === _oty && !t.permanent);
                    if (_aoTrap) removeTrap(dg, _aoTrap, ml, { message: `油で${_aoTrap.name}が消えた！`, p });
                  }
                }
              };
              for (const m of [..._scMons]) {
                if (!consumeBarrier(m, ml) && !isStatusImmune(m, ml, m.name)) {
                  const _oilT = statusTurns("oily", { kind: "monster", target: m });
                  m.oilyTurns = (m.oilyTurns || 0) + _oilT;
                  ml.push(`${m.name}は油まみれになった！(${_oilT}ターン)`);
                }
                _addOilArea(m.x, m.y);
              }
              if (_scPInRoom && !floorChanged()) {
                if (!consumeBarrier(p, ml) && !isStatusImmune(p, ml)) {
                  const _oilT = statusTurns("oily", { kind: "player" });
                  p.oilyTurns = (p.oilyTurns || 0) + _oilT;
                  ml.push(`油を浴びた！炎ダメージが2倍になる！(${_oilT}ターン)`);
                }
                _addOilArea(p.x, p.y);
              }
              /* 油をbox周囲にも飛散 */
              _addOilArea(bb.x, bb.y);
              /* 油がかかったマスの魔方陣を消滅 */
              if (dg.pentacles?.length > 0) {
                const _oiledPcs = dg.pentacles.filter(pc => dg.oilyTiles.some(t => t.x === pc.x && t.y === pc.y));
                if (_oiledPcs.length > 0) {
                  dg.pentacles = dg.pentacles.filter(pc => !_oiledPcs.includes(pc));
                  for (const _opc of _oiledPcs) ml.push(`油が${_opc.name}を消した！`);
                }
              }
            } else if (item.potEffect === "imprison") {
              ml.push(`${_idn}が割れた！`);
              releaseConfinedMonstersFromPot(item, dg, bb.x, bb.y, p, ml);
            } else {
              const _potDmg = (def = 0) => calcProjectileDmg(p, 5, def);
              const _healPotAmt = item.potEffect === "heal_pot" ? Math.max(0, (item.capacity ?? 3) - _potOccupancy) * 100 : 0;
              for (const m of [..._scMons]) {
                if (floorChanged()) break;
                if (!dg.monsters.includes(m) || m.hp <= 0) continue;
                if (consumeBarrier(m, ml)) continue;
                const _itd = clampDmgFixed(m, _potDmg(m.def), true);
                m.hp -= _itd;
                ml.push(`${_idn}が${m.name}に命中！${_itd}ダメージ！`);
                if (_healPotAmt > 0 && m.hp > 0) {
                  if (m.kind === "undead") {
                    m.hp -= _healPotAmt;
                    ml.push(`回復の光が${m.name}に${_healPotAmt}ダメージを与えた！`);
                  } else {
                    const _hpPrev = m.hp;
                    m.hp = Math.min(m.maxHp, m.hp + _healPotAmt);
                    ml.push(`${m.name}のHPが${m.hp - _hpPrev}回復した！`);
                    calmShopkeeperIfFullyHealed(m, dg, p, ml);
                  }
                }
                if (m.hp <= 0) { killMonster(m, dg, p, ml, lu, false, killerMon); }
              }
              if (_scPInRoom && !floorChanged() && !consumeBarrier(p, ml)) {
                p.deathCause = `${itemDisplayName(item, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames)}が当たって`;
                const _scPotPlayerDmg = _potDmg(0);
                p.hp -= _scPotPlayerDmg;
                ml.push(`${_idn}が${pl()}に命中！${_scPotPlayerDmg}ダメージ！`);
                if (_healPotAmt > 0 && p.hp > 0) {
                  const _prevHp = p.hp;
                  p.hp = Math.min(p.maxHp, p.hp + _healPotAmt);
                  if (p.hp > _prevHp) ml.push(`${pl()}のHPが${p.hp - _prevHp}回復した！`);
                }
              }
              ml.push(`${_idn}は割れた！`);
            }
          } else {
            /* 武器・防具・矢・その他：物理ダメージ＋矢の特殊効果 */
            if (item.type === "arrow" && item.specialProjectile === "crawling_bomb") {
              /* 拡散の大箱：這いずり爆弾は対象マスに接触した扱いで即時爆発 */
              ml.push(`${_idn}が部屋中に拡散してそれぞれ爆発した！`);
              for (const _cbMon of [..._scMons]) {
                if (floorChanged()) break;
                if (!dg.monsters.includes(_cbMon) || _cbMon.hp <= 0) continue;
                detonateCrawlingBomb(
                  { name: _idn, kind: "crawling_bomb", x: _cbMon.x, y: _cbMon.y, bundleCount: 1 },
                  dg, p, ml, lu,
                  `${_idn}が${_cbMon.name}に触れて爆発した！`,
                  effectContext,
                );
              }
              if (_scPInRoom && !floorChanged()) {
                detonateCrawlingBomb(
                  { name: _idn, kind: "crawling_bomb", x: p.x, y: p.y, bundleCount: 1 },
                  dg, p, ml, lu,
                  `${_idn}が${pl()}に触れて爆発した！`,
                  effectContext,
                );
              }
              _bbExploded = true;
            } else if (item.type === "arrow" && item.specialProjectile === "torpedo") {
              /* 拡散の大箱：魚雷は対象マスに着弾した扱いで即時爆発 */
              ml.push(`${_idn}が部屋中に拡散してそれぞれ着弾した！`);
              for (const _torMon of [..._scMons]) {
                if (floorChanged()) break;
                if (!dg.monsters.includes(_torMon) || _torMon.hp <= 0) continue;
                detonateTorpedo(
                  { name: _idn, kind: "torpedo", x: _torMon.x, y: _torMon.y, atk: item.atk || 1 },
                  dg, p, ml, lu, _torMon, effectContext,
                );
              }
              if (_scPInRoom && !floorChanged()) {
                detonateTorpedo(
                  { name: _idn, kind: "torpedo", x: p.x, y: p.y, atk: item.atk || 1 },
                  dg, p, ml, lu, null, effectContext,
                );
              }
              _bbExploded = true;
            } else if (item.type === "arrow" && item.bombArrow) {
              /* 爆弾矢（インベントリから入れた）：各生き物の場所でそれぞれ爆発＋箱も破壊 */
              ml.push(`${_idn}が部屋中に拡散してそれぞれ爆発した！`);
              const _baNF = (gi) => itemDisplayName(gi, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames);
              const _baSwallowedMons = new Set();
              for (const _baMon of [..._scMons]) {
                if (floorChanged()) break;
                if (!dg.monsters.includes(_baMon) || _baMon.hp <= 0) continue;
                const _baHit = applyThrownItemToMonster(item, _baMon, dg, p, ml, lu, {
                  killerMon,
                  bbFn: bigboxAddItem,
                  sourceIsPlayer: true,
                  allowAbsorption: false,
                  nameFn: _baNF,
                  hitMessage: (target, dmg) => `${_idn}が${target.name}に命中！${dmg}ダメージ！`,
                });
                if (_baHit.swallowed) _baSwallowedMons.add(_baMon);
              }
              if (!isFireExplosionNullified(dg, p)) {
                for (const _baMon of [..._scMons]) {
                  if (floorChanged()) break;
                  if (_baSwallowedMons.has(_baMon)) continue;
                  doExplosion(_baMon.x, _baMon.y, dg, p, ml, _baNF, `${itemDisplayName(item, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames)}の爆発`, null, lu, false, false, false, false, { ...effectContext, projectileAtk: item.atk || 6 });
                }
                if (_scPInRoom && !floorChanged()) {
                  doExplosion(p.x, p.y, dg, p, ml, _baNF, `${itemDisplayName(item, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames)}の爆発`, null, lu, false, false, false, false, { ...effectContext, projectileAtk: item.atk || 6 });
                }
              } else {
                announceFireExplosionNullified(dg, p, ml, `${itemDisplayName(item, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames)}の爆発`);
              }
              _bbExploded = true;
            } else {
              for (const m of [..._scMons]) {
                if (floorChanged()) break;
                if (!dg.monsters.includes(m) || m.hp <= 0) continue;
                applyThrownItemToMonster(item, m, dg, p, ml, lu, {
                  killerMon,
                  bbFn: bigboxAddItem,
                  sourceIsPlayer: true,
                  allowAbsorption: false,
                  nameFn: _scDnFn,
                  hitMessage: (target, dmg) => `${_idn}が${target.name}に命中！${dmg}ダメージ！`,
                });
              }
              if (_scPInRoom && !floorChanged() && !consumeBarrier(p, ml)) {
                p.deathCause = `${itemDisplayName(item, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames)}が当たって`;
                const _scPDmg = calcProjectileDmg(p, thrownItemAttack(item), 0);
                p.hp -= _scPDmg;
                let _pmsg = `${_idn}が${pl()}に命中！${_scPDmg}ダメージ！`;
                if (item.type === "arrow" && item.poison && !hasRingEffect(p, "antidote_ring")) {
                  const _poison = applyPlayerPoison(p);
                  _pmsg += `毒を受けた！(${_poison.turns}ターン)${_poison.atkLoss > 0 ? "攻撃力が下がった！" : ""}`;
                }
                ml.push(_pmsg);
                if (item.type === "food" && item.yabai) {
                  if (hasAbility(p.armor, "yabai_proof")) {
                    ml.push("しかし防具がヤバイ食料の効果を防いだ！(耐ヤバイ食料)");
                  } else {
                    const _syScDmg = rng(15, 25);
                    p.hp -= _syScDmg;
                    p.deathCause = "ヤバイ食料が当たって";
                    ml.push(`ヤバイ食料がぶつかって食べさせられた！さらに${_syScDmg}ダメージ！`);
                    if (hasRingEffect(p, "antidote_ring")) {
                      ml.push("毒消しの指輪が毒を防いだ！");
                    } else {
                      const _poison = applyYabaiPoison(p, "player");
                      ml.push(statusResultMessage(_poison, `食中毒になった！毒状態(${_poison.turns}ターン)になった！${_poison.atkLoss > 0 ? `攻撃力が${_poison.atkLoss}下がった！` : ""}`));
                    }
                    if (!isStatusImmune(p, ml)) {
                      const _yAilments = [];
                      if ((p.yogurtImmuneTurns || 0) > 0) {
                        ml.push("乳酸菌が混乱を防いだ！");
                      } else if (hasAbility(p.armor, "confuse_proof")) {
                        ml.push("防具が混乱を防いだ！");
                      } else {
                        const _yConfuseT = statusTurns("confuse", { kind: "player" });
                        if (applyPlayerConfusion(p, _yConfuseT, ml)) _yAilments.push(`混乱(${_yConfuseT}ターン)`);
                      }
                      if (hasAbility(p.armor, "bewitch_proof")) {
                        ml.push("防具が幻惑を防いだ！");
                      } else {
                        const _yBewitchT = statusTurns("bewitch", { kind: "player" });
                        p.bewitchedTurns = (p.bewitchedTurns || 0) + _yBewitchT;
                        _yAilments.push(`幻惑(${_yBewitchT}ターン)`);
                      }
                      if (hasAbility(p.armor, "slow_proof")) {
                        ml.push("防具が鈍足を防いだ！");
                      } else {
                        const _ySlowT = statusTurns("slow", { kind: "player" });
                        p.slowTurns = (p.slowTurns || 0) + _ySlowT;
                        _yAilments.push(`鈍足(${_ySlowT}ターン)`);
                      }
                      if (_yAilments.length) ml.push(`${_yAilments.join("・")}状態になった！`);
                    }
                  }
                } else if (item.type === "food" && item.rotten && !item.yabai) {
                  if (hasRingEffect(p, "antidote_ring")) {
                    ml.push("毒消しの指輪が毒を防いだ！");
                  } else {
                    const _poison = applyPlayerPoison(p);
                    ml.push(statusResultMessage(_poison, `腐った食料がぶつかった！毒状態(${_poison.turns}ターン)になった！${_poison.atkLoss > 0 ? "攻撃力が下がった！" : ""}`));
                  }
                }
                applyFoodEffectsOnHit(item, "player", p, dg, p, ml, lu);
              }
            }
          }
        }
        /* 爆発系は箱ごと破壊、それ以外は容量を1減らす */
        if (_bbExploded && dg.bigboxes.includes(bb) && !floorChanged()) {
          breakBigboxContents(bb, dg, ml, (item) => itemDisplayName(item, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames), null, null, { ...effectContext, player: p, luFn: lu });
          if (bb.contents?.length > 0) ml.push(`${bbDisplayName(bb, sr.current)}が壊れ中身が飛び出した！`);
          else ml.push(`${bbDisplayName(bb, sr.current)}が爆発で壊れた！`);
        } else if (!_bbExploded) {
          bb.capacity = Math.max(0, (bb.capacity ?? 1) - 1);
        }
      } else if (bb.kind === "trash") {
        /* 入れたアイテムを即削除（消滅）し容量を1減らす */
        const _trIdx = bb.contents.indexOf(item);
        if (_trIdx >= 0) bb.contents.splice(_trIdx, 1);
        bb.capacity = Math.max(0, (bb.capacity ?? 1) - 1);
        ml.push(`${_idn}は消えてしまった。`);
      }
      if ((wasFull || bb.contents.length > bb.capacity) && dg.bigboxes.includes(bb) && !floorChanged()) breakBigbox(bb, dg, ml, effectContext);
    },
    [trySynthesize, breakBigbox, lu],
  );
  /** 願い成功時：泉を必ず干上がらせる */
  const drySpringAlways = useCallback((spr, dg, p, ml) => {
    if (springTargetRef.current === spr) springTargetRef.current = null;
    if (!dg?.springs?.includes(spr)) return;
    dg.springs = dg.springs.filter((s) => s !== spr);
    if (spr.contents?.length > 0) {
      ml.push("泉が干上がり、中のアイテムが現れた！");
      const ft = new Set();
      for (const item of spr.contents) placeItemAt(dg, spr.x, spr.y, item, ml, ft);
    }
    if (spr.confinedMonsters?.length) {
      releaseConfinedMonstersFromPot(spr, dg, spr.x, spr.y, p, ml);
    }
    ml.push("泉は干上がってしまった...");
  }, []);

  const isWishSpringAvailable = (mode, dg) =>
    mode.springDungeon === dg && !!dg?.springs?.includes(mode.spring);

  const confirmWish = useCallback((wish) => {
    const mode = wishModeRef.current;
    if (!sr.current || !mode) return;
    const { player: p, dungeon: dg } = sr.current;
    if (mode.source === "spring" && !isWishSpringAvailable(mode, dg)) {
      setWishMode(null);
      setMsgs(prev => [...prev.slice(-80), "願いが出た泉はもう使える場所にない。"]);
      return;
    }
    const wand = mode.source === "wand" ? mode.wand : null;
    if (mode.source === "wand" && (!wand || !(wand.charges > 0) ||
        (mode.wandOnFloor ? !dg.items.includes(wand) || wand.x !== p.x || wand.y !== p.y : !p.inventory.includes(wand)))) {
      setWishMode(null);
      setMsgs(prev => [...prev.slice(-80), "願いの杖はもう使える場所にない。"]);
      return;
    }
    const ml = ["願いが叶った！"];
    const res = grantWish(wish, {
      player: p,
      dungeon: dg,
      ml,
      ident: sr.current.ident,
      identifiedBigboxes: sr.current.identifiedBigboxes,
      luFn: lu,
    });
    if (!res.ok) {
      setMsgs((prev) => [...prev.slice(-80), res.message || "願いが叶わなかった…"]);
      return;
    }
    setWishMode(null);
    if (mode.source === "spring") {
      drySpringAlways(mode.spring, dg, p, ml);
    } else if (wand) {
      wand.charges--;
      if (wand.charges === 0) {
        if (mode.wandOnFloor) {
          chargeShopItem(wand, dg, ml, p);
          removeFloorItem(dg, wand);
        } else {
          const index = p.inventory.indexOf(wand);
          if (index !== -1) p.inventory.splice(index, 1);
        }
        ml.push("願いの杖は力を使い果たして消えた…");
      }
    }
    // pot: already consumed when opening wish
    endTurn(sr.current, p, ml);
    setMsgs((prev) => [...prev.slice(-80), ...ml]);
    setSpringMode(null);
    setThrowMode(null);
    setPutMode(null);
    setShowInv(false);
    sr.current = { ...sr.current };
    setGs({ ...sr.current });
  }, [endTurn, drySpringAlways, lu]);

  const cancelWish = useCallback(() => {
    const mode = wishModeRef.current;
    setWishMode(null);
    if (!sr.current) return;
    if (mode?.endTurnOnCancel) {
      const { player: p, dungeon: dg } = sr.current;
      const ml = ["願いをやめた。"];
      if (mode.source === "spring" && mode.consumeCapacityOnCancel && isWishSpringAvailable(mode, dg)) {
        const dried = consumeSpringCapacity(mode.spring, dg, ml, p);
        if (dried && springTargetRef.current === mode.spring) springTargetRef.current = null;
      }
      endTurn(sr.current, p, ml);
      setMsgs((prev) => [...prev.slice(-80), ...ml]);
      sr.current = { ...sr.current };
      setGs({ ...sr.current });
    } else {
      setMsgs((prev) => [...prev.slice(-80), "願いをやめた。"]);
    }
  }, [endTurn]);

  const springDrink = useCallback(() => {
    if (!sr.current) return;
    const { player: p, dungeon: dg } = sr.current;
    if ((Number(p.hunger) || 0) > Number(p.maxHunger ?? 100)) {
      setMsgs((prev) => [...prev.slice(-80), "満腹度が限界を超えていて、飲めない！"]);
      return;
    }
    /* 超低確率で願い */
    const spring = resolveActiveSpring(dg, p);
    if (spring && rollWishChance("drink")) {
      const ml = ["泉の底から声が聞こえる…", "「何を願う？」"];
      setMsgs((prev) => [...prev.slice(-80), ...ml]);
      setSpringMode(null);
      setWishMode(makeSpringWishMode(spring, dg));
      sr.current = { ...sr.current };
      setGs({ ...sr.current });
      return;
    }
    const ml = ["泉の水を飲んだ。"];
    installPlayerHpMessageHook(ml, p);
    const r = Math.random();
    if (r < 0.15) {
      // HP回復
      const h = rng(5, 15);
      const ah = Math.min(h, p.maxHp - p.hp);
      p.hp += ah;
      ml.push(`体に活力が戻った。HP+${ah}`);
    } else if (r < 0.22) {
      // 攻撃力+1
      p.atk += 1;
      ml.push("力が湧いてきた！攻撃力+1");
    } else if (r < 0.28) {
      // 防御力+1
      p.def += 1;
      ml.push("体が強くなった気がする。防御力+1");
    } else if (r < 0.34) {
      // 最大HP+3
      p.hp += adjustPlayerBaseMaxHp(p, 3);
      ml.push("生命力が満ちてきた。最大HP+3");
    } else if (r < 0.39) {
      // 満腹度回復
      addFoodHunger(p, 20);
      ml.push("喉が潤った。");
    } else if (r < 0.45) {
      // MP回復
      if (isMpRecoveryBlocked(p)) {
        ml.push(`魔力が戻ってきたが、MP回復禁止中のため効果がない！(残り${mpRecoveryBlockTurns(p)}ターン)`);
      } else if ((p.maxMp || 0) > 0) {
        const _mr = Math.min(10, (p.maxMp || 0) - (p.mp || 0));
        p.mp = (p.mp || 0) + _mr;
        ml.push(`魔力が戻ってきた！MP+${_mr}`);
      } else {
        ml.push("清らかな水を飲んだ。");
      }
    } else if (r < 0.52) {
      // 水の瓶が飛び出す
      const _wb = { ...WATER_BOTTLE, id: uid() };
      const _ft = new Set();
      placeItemAt(dg, p.x, p.y, _wb, ml, _ft, 0, p, p.x, p.y, false, true);
      ml.push("泉の水が勢いよく飛び出した！水の瓶が転がっている。");
    } else if (r < 0.58) {
      // 金貨が飛び出す
      const _goldRange = springGoldRange(p.depth - 1);
      const _gv = rng(_goldRange.min, _goldRange.max);
      const _gc = { name: `${_gv}枚の金貨`, type: "gold", value: _gv, tile: 22, id: uid() };
      const _ft2 = new Set();
      placeItemAt(dg, p.x, p.y, _gc, ml, _ft2, 0, p, p.x, p.y, false, true);
      ml.push(`泉の底から金貨が${_gv}枚流れ出てきた！`);
    } else if (r < 0.63) {
      // 所持品がランダムで祝福される（壺は容量+1）
      const _blessable = p.inventory.filter(i => i.type !== "gold" && i.type !== "gold_nugget" && i.type !== "arrow" && i.type !== "goal" && (i.type === "pot" || !i.blessed));
      if (_blessable.length > 0) {
        const _bi = _blessable[Math.floor(Math.random() * _blessable.length)];
        if (_bi._hitokuibako && _bi.type === "pot" && revealHitokuibakoOnItemChange(dg, _bi, p, ml, { nameFn: dnameRef })) {
          /* 壺の容量変更の代わりに出現 */
        } else if (_bi.type === "pot") {
          _bi.capacity += 1;
          ml.push(`${dnameRef(_bi)}が光り輝いた！容量が1増えた！(${_bi.capacity})`);
        } else {
          setPlayerItemProperties(p, _bi, { blessed: true, cursed: false, bcKnown: true });
          ml.push(`${dnameRef(_bi)}が光り輝いた！祝福された！`);
        }
      } else {
        ml.push("清らかな水だった。");
      }
    } else if (r < 0.68) {
      // ランダムな未識別アイテムが識別される
      const _unident = p.inventory.filter(i => {
        if (i._hitokuibako) return !i._hitokuibako.identified;
        if (isUnverifiedHitokuItem(i)) return true;
        if (i.type === "gold_nugget") return !i.fullIdent && !i.bcKnown;
        const _k = getIdentKey(i);
        return _k && !sr.current.ident.has(_k);
      });
      if (_unident.length > 0) {
        const _ui = _unident[Math.floor(Math.random() * _unident.length)];
        if (_ui._hitokuibako) {
          const _before = dnameRef(_ui);
          const _res = identifyHitokuibakoItem(_ui, _before);
          ml.push(`水に映った${_before}の正体は${_res.monName}だと分かった！`);
        } else {
          const _k = getIdentKey(_ui);
          if (_k) sr.current.ident.add(_k);
          _ui.fullIdent = true;
          _ui.bcKnown = true;
          ml.push(`水に映った${dnameRef(_ui)}の正体が分かった！`);
        }
      } else {
        ml.push("澄んだ水に自分の姿が映った。");
      }
    } else if (r < 0.76) {
      // 混乱になる
      if (!isStatusImmune(p, ml)) {
        const _springConfuseT = SPRING_CONFUSION_TURNS;
        if (applyPlayerConfusion(p, _springConfuseT, ml)) ml.push(`頭がくらくらする...混乱した！(${_springConfuseT}ターン)`);
      }
    } else if (r < 0.84) {
      // ダメージ
      const d = rng(3, 8);
      p.deathCause = "苦い泉水により";
      p.hp -= d;
      ml.push(`苦い...！${d}ダメージ！`);
    } else if (r < 0.90) {
      // 毒状態になる
      if (hasRingEffect(p, "antidote_ring")) {
        ml.push("なんか変な味がした...しかし毒消しの指輪が泉の毒を無効化した！");
      } else {
        const _poison = applyPlayerPoison(p);
        ml.push(statusResultMessage(_poison, `なんか変な味がした...毒だ！(${_poison.turns}ターン)${_poison.atkLoss > 0 ? "攻撃力が下がった！" : ""}`));
      }
    } else if (r < 0.95) {
      // 所持品がランダムで呪われる（壺は容量-1）
      const _cursable = p.inventory.filter(i => i.type !== "gold" && i.type !== "gold_nugget" && i.type !== "arrow" && i.type !== "goal" && (i.type === "pot" || !i.cursed));
      if (_cursable.length > 0) {
        const _ci = _cursable[Math.floor(Math.random() * _cursable.length)];
        if (_ci.type === "pot") {
          const result = reducePotCapacity(_ci, 1, dg, p, ml, dnameRef);
          if (!result.broken && !result.hitokuibako) ml.push(`${dnameRef(_ci)}が黒く染まった！容量が1減った！(${_ci.capacity})`);
        } else {
          setPlayerItemProperties(p, _ci, { cursed: true, blessed: false, bcKnown: true });
          ml.push(`${dnameRef(_ci)}が黒く染まった！呪われてしまった！`);
        }
      } else {
        ml.push("ひどい味だった。");
      }
    } else {
      // わてりが出現（水のない場所で干上がり状態）
      const _wDef = MONS.find(m => m.baseKind === "wateri");
      if (_wDef) {
        const { levels: _wLvs, ..._wBase } = _wDef;
        const _wm = { ..._wBase, id: uid(), x: p.x, y: p.y, maxHp: _wBase.hp, baseSpeed: _wBase.speed ?? 1, turnAccum: 0, aware: true, dir: { x: 0, y: 0 }, lastPx: p.x, lastPy: p.y, patrolTarget: null };
        const _ft3 = new Set();
        const DIRS8 = [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[-1,1],[1,-1],[1,1]];
        let _placed = false;
        for (const [dy, dx] of DIRS8) {
          const nx = p.x + dx, ny = p.y + dy;
          if ((dg.map[ny]?.[nx] === T.FLOOR) && !dg.monsters.some(m => monsterOccupiesCell(m, nx, ny))) {
            _wm.x = nx; _wm.y = ny;
            dg.monsters.push(_wm);
            _placed = true;
            break;
          }
        }
        if (_placed) ml.push("泉からわてりが飛び出してきた！水がないので動けないようだ...");
        else ml.push("何かが泉の中でうごめいた。");
      }
    }
    consumeActiveSpring(dg, p, ml);
    endTurn(sr.current, p, ml);
    setMsgs((prev) => [...prev.slice(-80), ...ml]);
    setSpringMode(null);
    sr.current = { ...sr.current };
    setGs({ ...sr.current });
  }, [endTurn, consumeActiveSpring, resolveActiveSpring]);
  const springDoSoak = useCallback(
    (idx) => {
      if (!sr.current) return;
      const { player: p, dungeon: dg } = sr.current;
      const it = p.inventory[idx];
      if (!it) return;
      const ml = installPlayerHpMessageHook([], p);
      const _isEquipped = p.weapon === it || p.armor === it || p.arrow === it || (p.rings || []).includes(it);
      const _targetSpring = dg.springs?.find(s => s === springTargetRef.current) ||
        dg.springs?.find(s => s.x === p.x && s.y === p.y);
      let _springOverflowDried = false;
      const _isSpringGear = ["weapon", "armor", "ring"].includes(it.type) || (it.cursed && _isEquipped);
      if ((_isSpringGear || it.type === "gold" || it.type === "gold_nugget") && !_targetSpring) {
        setMsgs((prev) => [...prev.slice(-80), `${dnameRef(it)}を浸す泉が見つからない。`]);
        return;
      }
      if (_isSpringGear) {
        const _springWasPresent = dg.springs?.includes(_targetSpring);
        const _oldItemName = dnameRef(it);
        if (_isEquipped) unequipPlayerItem(p, it);
        p.inventory.splice(idx, 1);
        ml.push(_isEquipped
          ? `${_oldItemName}は装備から外れ、泉に滑り落ちた！`
          : `${_oldItemName}は泉に滑り落ちた！`);
        soakItemIntoSpring(_targetSpring, it, ml, dg, dnameRef, p);
        _springOverflowDried = !!_springWasPresent && !dg.springs?.includes(_targetSpring);
        if (_springOverflowDried && springTargetRef.current === _targetSpring) springTargetRef.current = null;
      } else if (it.type === "gold" || it.type === "gold_nugget") {
        p.inventory.splice(idx, 1);
        const _res = soakItemIntoSpring(_targetSpring, it, ml, dg, dnameRef, p, { allowWish: true });
        if (_res?.wish) {
          setMsgs((prev) => [...prev.slice(-80), ...ml]);
          setSpringMode(null);
          setWishMode(makeSpringWishMode(_targetSpring, dg));
          sr.current = { ...sr.current };
          setGs({ ...sr.current });
          return;
        }
        if (_res?.dried && springTargetRef.current === _targetSpring) springTargetRef.current = null;
        endTurn(sr.current, p, ml);
        setMsgs((prev) => [...prev.slice(-80), ...ml]);
        setSpringMode(null);
        sr.current = { ...sr.current };
        setGs({ ...sr.current });
        return;
      } else if (it._hitokuibako && (
        (_targetSpring && it.type === "food" && it.yabai && !isItemProtected(it))
        || (it.iceCream && !isItemProtected(it))
        || it.type === "bottle"
        || (it.type === "scroll" && it.effect !== "blank" && !isItemProtected(it))
        || (it.type === "spellbook" && !!it.spell && !isItemProtected(it))
        || (it.type === "pot" && it.potEffect === "gunpowder" && !isItemProtected(it))
      )) {
        revealHitokuibakoOnItemChange(dg, it, p, ml, { nameFn: dnameRef });
        const _driedHitoku = consumeActiveSpring(dg, p, ml);
        endTurn(sr.current, p, ml);
        setMsgs((prev) => [...prev.slice(-80), ...ml]);
        if (_driedHitoku) {
          setSpringMode(null);
        } else {
          setSpringMode("soak");
          setSpringMenuSel(0);
          setSpringPage(0);
        }
        sr.current = { ...sr.current };
        setGs({ ...sr.current });
        return;
      } else if (_targetSpring && crumbleYabaiFood(it, "泉の水", ml, dnameRef)) {
        p.inventory.splice(idx, 1);
      } else if (it.iceCream) {
        if (isItemProtected(it)) {
          ml.push(`${dnameRef(it)}は加護の力で守られた！`);
        } else {
          p.inventory.splice(idx, 1);
          ml.push(`${dnameRef(it)}が泉に浸かって溶けて消滅した！`);
        }
      } else if (it.type === "bottle") {
        p.inventory.splice(idx, 1);
        const wb = { ...WATER_BOTTLE, id: uid() };
        if (it.blessed) { wb.blessed = true; wb.bcKnown = true; }
        else if (it.cursed) { wb.cursed = true; wb.bcKnown = true; }
        const _sfx = it.blessed ? "【祝】" : it.cursed ? "【呪】" : "";
        maybeDisguiseGeneratedItem(wb, dg, p);
        trackItem(wb);
        p.inventory.push(wb);
        ml.push(`${dnameRef(it)}に水を汲んだ。${dnameRef(wb)}を手に入れた！${_sfx}`);
      } else if (it.type === "scroll") {
        const _curseNote = it.cursed ? "呪いは解けなかった！" : "";
        if (it.effect !== "blank" && isItemProtected(it)) {
          ml.push(`${dnameRef(it)}は加護の力で守られた！${_curseNote}`);
        } else if (it.effect !== "blank") {
          const _scrDN = dnameRef(it);
          it.name = "白紙の巻物";
          it.effect = "blank";
          it.desc = "何も書かれていない。魔法の筆で書き込める。";
          ml.push(`巻物「${_scrDN}」を泉に浸した...文字が消えた！${_curseNote}`);
        } else {
          ml.push(`白紙の巻物を泉に浸した...何も起こらなかった。${_curseNote}`);
        }
      } else if (it.type === "spellbook") {
        const _curseNote = it.cursed ? "呪いは解けなかった！" : "";
        if (it.spell && isItemProtected(it)) {
          ml.push(`${dnameRef(it)}は加護の力で守られた！${_curseNote}`);
        } else if (it.spell) {
          const _sbDN = dnameRef(it);
          it.name = "白紙の魔法書";
          it.spell = null;
          it.desc = "魔法が消えてしまった。魔法の筆(5回分)で好きな魔法書に変えられる。";
          ml.push(`魔法書「${_sbDN}」を泉に浸した...文字が消えた！${_curseNote}`);
        } else {
          ml.push(`白紙の魔法書を泉に浸した...何も起こらなかった。${_curseNote}`);
        }
      } else if (it.type === "pot" && it.potEffect === "gunpowder") {
        if (isItemProtected(it)) {
          ml.push(`${dnameRef(it)}は加護の力で守られた！${it.cursed ? "呪いは解けなかった！" : ""}`);
        } else {
        const _savedContents = it.contents || [];
        const _preserveTpl = POTS.find(pp => pp.potEffect === "none");
        const _origCap = it.capacity;
        Object.assign(it, { name: _preserveTpl.name, potEffect: _preserveTpl.potEffect,
          capacity: Math.max(_origCap, _savedContents.length),
          desc: _preserveTpl.desc, tile: _preserveTpl.tile });
        it.contents = _savedContents;
        ml.push(`火薬壺を泉に浸した...保存の壺に変化した！中身は保たれている。${it.cursed ? "呪いは解けなかった！" : ""}`);
        }
      } else {
        ml.push(it.cursed
          ? `${dnameRef(it)}を泉に浸したが、呪いは解けなかった。`
          : `${dnameRef(it)}を泉に浸した。何も起こらなかった。`);
      }
      /* 超低確率で願い（浸したあと、まだ泉が残っている場合のみ） */
      if (_targetSpring && !_springOverflowDried && rollWishChance("soak")) {
        ml.push("泉が静かに光り、願いを叶えてくれそうだ…");
        ml.push("「何を願う？」");
        setMsgs((prev) => [...prev.slice(-80), ...ml]);
        setSpringMode(null);
        setWishMode(makeSpringWishMode(_targetSpring, dg, !_isSpringGear));
        sr.current = { ...sr.current };
        setGs({ ...sr.current });
        return;
      }
      const _dried = _isSpringGear
        ? _springOverflowDried
        : consumeActiveSpring(dg, p, ml);
      endTurn(sr.current, p, ml);
      setMsgs((prev) => [...prev.slice(-80), ...ml]);
      if (_dried) {
        setSpringMode(null);
      } else {
        setSpringMode("soak");
        setSpringMenuSel(0);
        setSpringPage(0);
      }
      sr.current = { ...sr.current };
      setGs({ ...sr.current });
    },
    [endTurn, consumeActiveSpring],
  );
  const bigboxPutItem = useCallback(
    (itemIdx) => {
      if (!sr.current || !bigboxRef.current) return;
      const { player: p, dungeon: dg } = sr.current;
      const it = p.inventory[itemIdx];
      if (!it) return;
      const bb = bigboxRef.current;
      /* 今のダンジョンに属さない大箱（前周回の残り等）には絶対に入れない。アイテム移動前に確認する。 */
      if (!dg.bigboxes?.includes(bb)) {
        setBigboxMode(null);
        bigboxRef.current = null;
        return;
      }
      const ml = installPlayerHpMessageHook([], p);
      if (it.type === "goal") {
        ml.push("大事なものは大箱に入れられない！");
        setMsgs((prev) => [...prev.slice(-80), ...ml]);
        return;
      }
      if (bb.contents.length >= bb.capacity) {
        ml.push(`${bbDisplayName(bb, sr.current)}はもういっぱいだ。`);
        setMsgs((prev) => [...prev.slice(-80), ...ml]);
        return;
      }
      const _bbIsEquipped = p.weapon === it || p.armor === it || p.arrow === it || (p.rings || []).includes(it);
      if (_bbIsEquipped && it.cursed && bb.kind !== "trash") {
        ml.push("呪われているので外せない！");
        setMsgs((prev) => [...prev.slice(-80), ...ml]);
        return;
      }
      /* 大箱に入れる前に装備スロットを解除（指輪は命の指輪maxHp処理含む） */
      unequipPlayerItem(p, it);
      p.inventory.splice(itemIdx, 1);
      bigboxAddItem(bb, it, dg, ml);
      endTurn(sr.current, p, ml);
      setMsgs((prev) => [...prev.slice(-80), ...ml]);
      if (p.hp > 0 && dg.bigboxes?.includes(bb) && bb.contents.length < bb.capacity) {
        setBigboxMode("put");
        setBigboxMenuSel(0);
        setBigboxPage(0);
      } else {
        setBigboxMode(null);
        bigboxRef.current = null;
      }
      sr.current = { ...sr.current };
      setGs({ ...sr.current });
      setTimeout(() => ref.current?.focus(), 0);
    },
    [bigboxAddItem, endTurn],
  );
  const sortInventory = useCallback(() => {
    if (!sr.current) return;
    const p = sr.current.player;
    sortInventoryItems(p.inventory);
    setInvPage(0);
    setSelIdx(null);
    setInvMenuSel(null);
    setShowDesc(null);
    sr.current = { ...sr.current };
    setGs({ ...sr.current });
  }, []);
  /* クイックメニュー「アイテム登録」: 所持品リストを登録モードで開く */
  const openRegisterMode = useCallback(() => {
    if (!sr.current) return;
    dropModeRef.current = false;
    setDropMode(false);
    setRegisterMode(true);
    setSelIdx(0);
    setInvPage(0);
    setInvMenuSel(null);
    setShowDesc(null);
    setShowInv(true);
    setMsgs((prev) => [...prev.slice(-80), "Startで使うアイテムを選んでください（登録中のものを再選択で解除）"]);
    setTimeout(() => ref.current?.focus(), 0);
  }, []);
  /* 登録モードで選んだアイテムを登録（再選択で解除）して閉じる。登録不可は閉じない。 */
  const doRegisterItem = useCallback((idx) => {
    if (!sr.current) return;
    const p = sr.current.player;
    const it = p.inventory[idx];
    if (!it) return;
    const name = itemDisplayName(it, sr.current.fakeNames, sr.current.ident, sr.current.nicknames);
    const result = toggleRegistration(p, it, name, { allBcKnown: !!sr.current.allBcKnown });
    setMsgs((prev) => [...prev.slice(-80), result.message]);
    if (result.action !== "rejected") {
      setShowInv(false);
      setSelIdx(null);
      setShowDesc(null);
      setInvMenuSel(null);
      setInvPage(0);
    }
    sr.current = { ...sr.current };
    setGs({ ...sr.current });
  }, []);
  const shiftRef = useRef(false);
  const keyboardShiftRef = useRef(false);
  const gamepadShiftRef = useRef(false);
  const aRef = useRef(false);
  const keyboardDashRef = useRef(false);
  const gamepadDashRef = useRef(false);
  const arrowHeldRef = useRef({});
  const floorPenDropRef = useRef(null);
  const floorWandRef = useRef(null);
  const floorCancelMetaRef = useRef(new WeakMap());
  const floorPotRef = useRef(null);
  const floorArrowRef = useRef(null);
  /* 宣言位置が後ろにある祭壇・行商人操作を、キー処理へ安全に橋渡しする。 */
  const doOfferFoodRef = useRef(null);
  const doPriestServiceRef = useRef(null);
  const doMerchantBuyRef = useRef(null);
  const doMerchantSellRef = useRef(null);
  const doOfferFoodProxy = useCallback((...args) => doOfferFoodRef.current?.(...args), []);
  const doPriestServiceProxy = useCallback((...args) => doPriestServiceRef.current?.(...args), []);
  const doMerchantBuyProxy = useCallback((...args) => doMerchantBuyRef.current?.(...args), []);
  const doMerchantSellProxy = useCallback((...args) => doMerchantSellRef.current?.(...args), []);
  useEffect(() => {
    const clearHeldKeys = () => {
      keyboardShiftRef.current = false;
      keyboardDashRef.current = false;
      shiftRef.current = gamepadShiftRef.current;
      aRef.current = gamepadDashRef.current;
      arrowHeldRef.current = {};
    };
    const onUp = (e) => {
      if (e.key === "Shift") {
        keyboardShiftRef.current = false;
        shiftRef.current = gamepadShiftRef.current;
        arrowHeldRef.current = {};
      }
      if (isDashModifierKey(e)) {
        keyboardDashRef.current = false;
        aRef.current = gamepadDashRef.current;
      }
      const _arDir = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" };
      if (_arDir[e.key]) arrowHeldRef.current[_arDir[e.key]] = false;
      const _npmDir = { Numpad8: "up", Numpad2: "down", Numpad4: "left", Numpad6: "right" };
      if (_npmDir[e.code]) arrowHeldRef.current[_npmDir[e.code]] = false;
    };
    window.addEventListener("keyup", onUp);
    window.addEventListener("blur", clearHeldKeys);
    return () => {
      window.removeEventListener("keyup", onUp);
      window.removeEventListener("blur", clearHeldKeys);
    };
  }, []);
  /* 足元矢/杖の射撃・振りキャンセル時にアイテムを足元に戻す
     成功時は execDirection 内で既に ref が null 化されているので no-op */
  useEffect(() => {
    if (throwMode !== null) return;
    for (const ref of [floorArrowRef, floorWandRef]) {
      const it = ref.current;
      if (!it) continue;
      ref.current = null;
      const meta = floorCancelMetaRef.current.get(it);
      floorCancelMetaRef.current.delete(it);
      const s = sr.current; if (!s) continue;
      const idx = s.player.inventory.indexOf(it);
      if (idx === -1) continue;
      s.player.inventory.splice(idx, 1);
      if (meta) {
        if (meta.wasWallEmbedded) it.wallEmbedded = true;
        if (meta.vaultTurnsLeft != null) it.vaultTurnsLeft = meta.vaultTurnsLeft;
        if (meta.dimensionalVaultId != null) it.dimensionalVaultId = meta.dimensionalVaultId;
        s.dungeon.items.push(it);
        meta.cancelShopCharge?.();
        sr.current = { ...s }; setGs({ ...s });
      } else {
        const _ml = []; const _ft = new Set();
        placeItemAt(s.dungeon, s.player.x, s.player.y, it, _ml, _ft, 0, s.player);
        if (_ml.length) setMsgs((prev) => [...prev.slice(-80), ..._ml]);
      }
    }
  }, [throwMode]);
  /* 足元ペンのマーカーモードキャンセル時にペンを足元に戻す
     成功時は doMarkerWrite 内で既に floorPenDropRef.current = null されているので no-op */
  useEffect(() => {
    if (markerMode !== null) return;
    const it = floorPenDropRef.current;
    if (!it) return;
    floorPenDropRef.current = null;
    const meta = floorCancelMetaRef.current.get(it);
    floorCancelMetaRef.current.delete(it);
    const s = sr.current; if (!s) return;
    const idx = s.player.inventory.indexOf(it);
    if (idx === -1) return;
    s.player.inventory.splice(idx, 1);
    if (meta) {
      if (meta.wasWallEmbedded) it.wallEmbedded = true;
      if (meta.vaultTurnsLeft != null) it.vaultTurnsLeft = meta.vaultTurnsLeft;
      if (meta.dimensionalVaultId != null) it.dimensionalVaultId = meta.dimensionalVaultId;
      s.dungeon.items.push(it);
      meta.cancelShopCharge?.();
      sr.current = { ...s }; setGs({ ...s });
    } else {
      const _ml = []; const _ft = new Set();
      placeItemAt(s.dungeon, s.player.x, s.player.y, it, _ml, _ft, 0, s.player);
      if (_ml.length) setMsgs((prev) => [...prev.slice(-80), ..._ml]);
    }
  }, [markerMode]);
  const modalState = {
    modal,
    dispatchModal,
    springMode, springMenuSel, springPage,
    wishMode,
    putMode, putMenuSel, putPage,
    markerMode, markerMenuSel, markerPage,
    spellListMode, spellMenuSel, spellPage,
    shopMode, shopMenuSel,
    bigboxMode, bigboxMenuSel, bigboxPage,
    gachaMode, gachaMenuSel,
    altarMode, altarMenuSel,
    priestMode, priestMenuSel,
    merchantMode, merchantMenuSel,
    nicknameMode,
    identifyMode,
    revealMode,
    tpSelectMode,
    floorSelectMode,
    lookMode,
    mapMode,
    debugSpellMode,
    debugSpellMenuSel,
    setFloorSelectMode, setTpSelectMode,
    setLookMode, setMapMode,
    setNicknameMode, setNicknameInput,
    setSpringMode, setSpringMenuSel, setSpringPage,
    setPutMode, setPutMenuSel, setPutPage,
    setMarkerMode, setMarkerMenuSel, setMarkerPage,
    setSpellListMode, setSpellMenuSel, setSpellPage,
    setShopMode, setShopMenuSel,
    setBigboxMode, setBigboxMenuSel, setBigboxPage,
    setGachaMode, setGachaMenuSel,
    setAltarMode, setAltarMenuSel,
    setPriestMenuSel,
    setMerchantMode, setMerchantMenuSel,
    setIdentifyMode, setRevealMode,
    setDebugSpellMode, setDebugSpellMenuSel,
  };
  const invState = {
    showInv, selIdx, invPage, invMenuSel, showDesc, throwMode, dropMode, registerMode,
    setShowInv, setSelIdx, setInvPage, setInvMenuSel, setShowDesc, setThrowMode, setDropMode, setRegisterMode,
  };
  const { quickOpen: gamepadQuickOpen, quickSel: gamepadQuickSel, setQuickOpen: setGamepadQuickOpen,
    setQuickSel: setGamepadQuickSel, runQuickAction, ltHeld: gamepadLtHeld, controllerGuideOpen: gamepadControlsOpen,
    setControllerGuideOpen: setGamepadControlsOpen } = useGamepad({
    enabled: true,
    aRef,
    shiftRef,
    keyboardDashRef,
    gamepadDashRef,
    keyboardShiftRef,
    gamepadShiftRef,
    arrowHeldRef,
    sr,
    invActRef,
    act,
    doDash,
    dead,
    showInvRef,
    setShowInv,
    setSelIdx,
    sortInventory,
    dropModeRef,
    setDropMode,
    setInvMenuSel,
    lookMode,
    mapMode,
    msgLogMode,
    spellListModeRef,
    exitHubConfirm,
    showSettings,
    showSound,
    showScores,
    throwMode,
    debugSpellMode,
    facingMode,
    modalType: modal.type,
    showSign,
    miniTip,
    showTileEditor,
    showEnding,
    spellMenuSel,
    spellPage,
    spellConfirmRef,
    setLookMode,
    setMapMode,
    setNicknameMode,
    setNicknameInput,
    setMsgLogMode,
    setMsgLogScrollTop,
    msgsRef,
    setSpellListMode,
    setSpellMenuSel,
    setSpellPage,
    setShowSettings,
    setShowSound,
    setShowScores,
    setShowTileEditor,
    setExitHubConfirm,
    setFacingMode,
    setGs,
    setRbHeldUi: setGamepadRbHeld,
    getLookDesc,
    setMsgs,
    onOpenRegisterMode: openRegisterMode,
    registerModeRef,
  });
  useKeyHandler({
    // refs
    sr, shiftRef, aRef, keyboardShiftRef, keyboardDashRef, arrowHeldRef, execRef, invActRef, doMarkerWriteRef, bigboxRef, gachaRef, gachaDrawRef, altarRef, priestActionsRef, merchantRef, dropModeRef, revealModeRef, shopModeRef, shopActionsRef, identifyConfirmRef, identifyCancelRef, gameOverInventoryRef,
    // state values
    gs, dead, showEnding, showScores, showSound, showSettings, showTileEditor,
    gamepadQuickOpen, gamepadQuickSel, gamepadControlsOpen,
    gameOverSel, gameOverView, endingSel, endingView,
    facingMode,
    modalState,
    invState,
    msgLogMode, msgLogScrollTop, msgsRef,
    showSign, miniTip,
    exitHubConfirm, exitHubSel,
    gameOverCanReturn: !!(onReturnToHub && gameOverResult),
    performGameOverReturnToHub,
    onDismissEnding: performEndingDismiss,
    // state setters
    setGs, setMsgs, setGameOverSel, setGameOverView, setEndingSel, setEndingView, setShowScores, setShowSound,
    setShowSettings, setGamepadQuickOpen, setGamepadQuickSel, runQuickAction, setGamepadControlsOpen,
    setFacingMode,
    setMsgLogMode, setMsgLogScrollTop,
    setShowSign, closeMiniTip,
    setExitHubConfirm, setExitHubSel, performExitToHub,
    // callbacks
    init, act, doDash, doExamineFront, endTurn, springDrink, springDoSoak,
    bigboxPutItem, sortInventory, getLookDesc, lu,
    doOfferFood: doOfferFoodProxy, doMerchantBuy: doMerchantBuyProxy, doMerchantSell: doMerchantSellProxy,
    pastIdent, discoveredItems,
  });
  const useLabel = (item) => getInventoryUseLabel(item, gs?.player);
  const canUse = canUseInventoryItem;
  /* callbacks内で sr.current を参照するバージョン */
  const dnameRef = (it) => itemDisplayName(it, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames);
  const {
    doUseItem, doHypnotizedAction, doDropItem, doSwapItem, doThrow, doShoot, doWaveWand, doBreakWand,
    doUseMarker, doReadSpellbook, doMarkerWrite, doPutItem, doOpenTakePot, doTakeFromPot, doBreakPot,
    execDirection,
  } = useItemActions({
    sr, setGs, setMsgs, setShowInv, setSelIdx, setShowDesc,
    setThrowMode, throwMode, setMarkerMode, markerMode, setMarkerMenuSel,
    setPutMode, putMode, setPutMenuSel, setPutPage,
    setIdentifyMode, setRevealMode, setWishMode,
    lu, endTurn, chgFloor, spawnFlockStalker, withPitfallBag,
    dnameRef, bigboxAddItem,
    onReturnToHub: returnToHubFromItem, dropModeRef, setFloorSelectMode, setTpSelectMode,
    floorPenDropRef, floorWandRef, floorPotRef, floorArrowRef,
    pastIdent, discoveredItems,
  });
  const doOfferFood = useCallback((foodRef) => {
    const s = sr.current;
    const altarRefItem = altarRef.current;
    const altar = s?.dungeon?.altars?.find((entry) =>
      entry === altarRefItem ||
      (altarRefItem?.id != null && entry.id === altarRefItem.id) ||
      (altarRefItem && entry.x === altarRefItem.x && entry.y === altarRefItem.y)
    );
    if (!s || !altar) {
      setMsgs((prev) => [...prev.slice(-80), "祭壇を見失った。"]);
      return;
    }
    const p = s.player;
    /* モーダル描画時の配列番号は、直前のターンや整頓でずれることがある。
       個体ID（または参照）を優先して現在の所持品から解決する。 */
    const food = foodRef && typeof foodRef === "object"
      ? p.inventory.find((item) => item === foodRef || (foodRef.id != null && item.id === foodRef.id))
      : typeof foodRef === "string"
        ? p.inventory.find((item) => item.id === foodRef)
        : p.inventory[foodRef];
    if (!food || food.type !== "food") {
      setMsgs((prev) => [...prev.slice(-80), "祭壇に捧げられるのは食料だけだ。"]);
      return;
    }
    if (food._hitokuibako) {
      const ml = [];
      revealHitokuibakoOnItemChange(s.dungeon, food, p, ml, {
        x: altar.x, y: altar.y,
        nameFn: (it) => itemDisplayName(it, s.fakeNames, s.ident, s.nicknames),
      });
      endTurn(s, p, ml);
      altarRef.current = altar;
      setAltarMode(null);
      setAltarMenuSel(0);
      setMsgs((prev) => [...prev.slice(-80), ...ml]);
      sr.current = { ...s };
      setGs({ ...sr.current });
      return;
    }
    const inventoryIndex = p.inventory.indexOf(food);
    p.inventory.splice(inventoryIndex, 1);
    altar.offerCount = (altar.offerCount || 0) + 1;
    const rewardPool = [
      ...ITEMS.filter((item) => item.type !== "gold" && item.type !== "goal" && item.type !== "food"),
      ...WANDS,
      ...POTS,
      ...RINGS,
      ...SPELLBOOKS,
      { ...ARROW_T },
      { ...MAGIC_MARKER },
    ];
    const altarRewardPool = lootPoolForDungeon(rewardPool, s.dungeonType, Number.isFinite(p.depth) ? p.depth : 1);
    const template = pickAltarRewardTemplate(altarRewardPool, altar.offerCount);
    const reward = template ? { ...template, id: uid() } : null;
    if (reward?.type === "pot") {
      reward.contents = [];
      reward.confinedMonsters = [];
    }
    if (reward?.type === "arrow") reward.count = rollArrowBundleCount(reward.name, "loot") ?? rng(3, 12);
    if (reward?.type === "wand") reward.charges = rollGeneratedWandCharges(reward);
    if (reward?.type === "pen") reward.charges = penInitialCharges(reward);
    applyGeneratedRingPlus(reward);
    if (reward) markHitokuibakoSafe(reward); /* 祭壇の返礼は必ず本物 */
    const ml = [`${itemDisplayName(food, s.fakeNames, s.ident, s.nicknames)}を祭壇に捧げた。（${altar.offerCount}回目）`];
    if (reward) {
      if (p.inventory.length < (p.maxInventory || 30)) {
        trackItem(reward);
        p.inventory.push(reward);
        ml.push(`${itemDisplayName(reward, s.fakeNames, s.ident, s.nicknames)}が返ってきた！`);
      } else {
        placeItemAt(s.dungeon, altar.x, altar.y, reward, ml, new Set(), 0, p);
        ml.push("持ち物がいっぱいなので返礼品が足元に落ちた！");
      }
    }
    endTurn(s, p, ml);
    altarRef.current = altar;
    setAltarMode(null);
    setAltarMenuSel(0);
    setMsgs((prev) => [...prev.slice(-80), ...ml]);
    sr.current = { ...s };
    setGs({ ...sr.current });
  }, [endTurn]);
  const doPriestService = useCallback((service, itemRef) => {
    const s = sr.current;
    const priestRefItem = priestRef.current;
    const priest = s?.dungeon?.monsters?.find((monster) => monster === priestRefItem ||
      (priestRefItem?.id != null && monster.id === priestRefItem.id));
    if (!s || !priest || !priest.isAltarPriest || priest.hp <= 0 ||
        (priest.state === "hostile" && !priest._npcRetaliationTargetId)) return;
    const p = s.player;
    const isStatusCure = service === "cure_status";
    const item = isStatusCure ? null : itemRef && typeof itemRef === "object"
      ? p.inventory.find((entry) => entry === itemRef || (itemRef.id != null && entry.id === itemRef.id))
      : p.inventory.find((entry) => entry.id === itemRef);
    if (isStatusCure) {
      if (altarPriestServiceTargets(p.inventory, service, p).length === 0) return;
    } else if (!item || altarPriestServiceTargets([item], service, p).length === 0) return;
    const requestCount = Math.max(0, Math.floor(Number(priest.priestServiceCount) || 0));
    const cureCount = Math.max(0, Math.floor(Number(priest.priestCureServiceCount) || 0));
    const price = altarPriestServicePrice(item, service, isStatusCure ? cureCount : requestCount);
    if (!price) return;
    if ((p.gold || 0) < price) {
      setMsgs((prev) => [...prev.slice(-80), `お金が足りない！(必要:${price}G)`]);
      return;
    }
    p.gold -= price;
    let result;
    if (!isStatusCure && service !== "remove_curse" && item?._hitokuibako) {
      const _hitokuMsgs = [];
      revealHitokuibakoOnItemChange(s.dungeon, item, p, _hitokuMsgs, {
        nameFn: (it) => itemDisplayName(it, s.fakeNames, s.ident, s.nicknames),
      });
      if (isStatusCure) priest.priestCureServiceCount = cureCount + 1;
      else priest.priestServiceCount = requestCount + 1;
      setMsgs((prev) => [...prev.slice(-80), `司祭に${price}Gを渡した。`, ..._hitokuMsgs]);
      setPriestMode(null);
      setPriestMenuSel(0);
      priestRef.current = null;
      sr.current = { ...s };
      setGs({ ...sr.current });
      return;
    }
    if (isStatusCure) {
      const hadDopingAftereffect = (p.dopingAftereffectTurns || 0) > 0;
      if (hadDopingAftereffect) {
        p.dopingAftereffectTurns = 0;
        if ((p.dopingTurns || 0) <= 0) p.dopingAftereffectPending = false;
      }
      const hadStatus = clearStatusEffectsOnHpZero(p);
      result = `${hadStatus ? "全ての状態異常が治った！" : "状態異常はなかった。"}${hadDopingAftereffect ? " ドーピングの副作用も消えた！" : ""}`;
    } else if (service === "remove_curse") {
      const name = itemDisplayName(item, s.fakeNames, s.ident, s.nicknames);
      setPlayerItemProperties(p, item, { cursed: false, bcKnown: true });
      result = `${name}の呪いが解けた！`;
    } else if (service === "refill_wand" || service === "refill_pen") {
      const name = itemDisplayName(item, s.fakeNames, s.ident, s.nicknames);
      const before = Math.max(0, item.charges || 0);
      item.charges = before + 1;
      result = `${name}の回数が1回分補充された！${formatItemChargeChange(item, before, item.charges, s)}`;
    } else {
      const name = itemDisplayName(item, s.fakeNames, s.ident, s.nicknames);
      const before = item.plus || 0;
      setPlayerItemProperties(p, item, { plus: before + 1 });
      result = `${name}が強化された！${formatEquipmentPlusChange(item, before, item.plus)}`;
    }
    if (isStatusCure) priest.priestCureServiceCount = cureCount + 1;
    else priest.priestServiceCount = requestCount + 1;
    setMsgs((prev) => [...prev.slice(-80), `司祭に${price}Gを渡した。${result}`]);
    setPriestMenuSel(0);
    sr.current = { ...s };
    setGs({ ...sr.current });
  }, []);
  const doMerchantBuy = useCallback((stockIndex) => {
    const s = sr.current;
    const merchant = merchantRef.current;
    const shop = s?.dungeon?.merchantShops?.find((entry) => entry.id === merchant?.merchantShopId);
    const item = shop?.stock?.[stockIndex];
    if (!s || !merchant || (merchant.state === "hostile" && !merchant._npcRetaliationTargetId) || !shop || !item) return;
    const p = s.player;
    if (p.inventory.length >= (p.maxInventory || 30)) {
      setMsgs((prev) => [...prev.slice(-80), "持ち物がいっぱいだ！"]);
      return;
    }
    const price = calcShopBuyPrice(p, shopResaleListPrice(item, p.depth));
    if (p.gold < price) {
      setMsgs((prev) => [...prev.slice(-80), "お金が足りない！"]);
      return;
    }
    p.gold -= price;
    const bought = { ...item, id: uid() };
    if (s.allBcKnown) { bought.fullIdent = true; bought.bcKnown = true; }
    /* 図鑑は個体単位で数える：売った個体の買い戻しで再カウントしないよう、追跡済み印は消さない */
    if (bought.contents) bought.contents = bought.contents.map((content) => ({ ...content }));
    shop.stock.splice(stockIndex, 1);
    trackItem(bought);
    p.inventory.push(bought);
    setMsgs((prev) => [...prev.slice(-80), `${itemDisplayName(bought, s.fakeNames, s.ident, s.nicknames)}を${price}Gで購入した。`]);
    setMerchantMenuSel(0);
    sr.current = { ...s };
    setGs({ ...sr.current });
  }, []);
  const doMerchantSell = useCallback((inventoryIndex) => {
    const s = sr.current;
    const merchant = merchantRef.current;
    const shop = s?.dungeon?.merchantShops?.find((entry) => entry.id === merchant?.merchantShopId);
    const item = s?.player?.inventory?.[inventoryIndex];
    if (!s || !merchant || (merchant.state === "hostile" && !merchant._npcRetaliationTargetId) || !shop || !item || item.type === "gold" || item.type === "goal") return;
    const p = s.player;
    const equipped = p.weapon === item || p.armor === item || p.arrow === item || (p.rings || []).includes(item);
    if (equipped) {
      setMsgs((prev) => [...prev.slice(-80), "装備中の道具は売れない。"]);
      return;
    }
    const price = item.type === "gem" ? gemSellPrice(item, p.depth) : Math.max(1, Math.ceil(itemPrice(item) * 0.5));
    p.inventory.splice(inventoryIndex, 1);
    shop.stock.push({ ...item, id: uid() });
    p.gold += price;
    setMsgs((prev) => [...prev.slice(-80), `${itemDisplayName(item, s.fakeNames, s.ident, s.nicknames)}を${price}Gで売った。`]);
    setMerchantMenuSel(0);
    sr.current = { ...s };
    setGs({ ...sr.current });
  }, []);
  doOfferFoodRef.current = doOfferFood;
  doPriestServiceRef.current = doPriestService;
  doMerchantBuyRef.current = doMerchantBuy;
  doMerchantSellRef.current = doMerchantSell;
  /* 催眠術を受けたら、短い待機の後に状態異常による自動ターン処理とは別に1行動を実行する。 */
  useEffect(() => {
    const p = gs?.player;
    if (!p || (p.hypnosisPending || 0) <= 0 || dead || showEnding || shopMode || miniTip || showSound) return;
    if (hasForcedTurn(p)) return;
    let timer = null;
    const run = () => {
      if (!sr.current || showSoundRef.current) return;
      if (animBusyRef.current) {
        timer = setTimeout(run, 50);
        return;
      }
      const currentPlayer = sr.current.player;
      if ((currentPlayer.hypnosisPending || 0) <= 0 || hasForcedTurn(currentPlayer)) return;
      doHypnotizedAction();
    };
    timer = setTimeout(run, HYPNOSIS_ACTION_DELAY_MS);
    return () => { if (timer !== null) clearTimeout(timer); };
  }, [gs, dead, showEnding, shopMode, miniTip, showSound, doHypnotizedAction]);
  doMarkerWriteRef.current = doMarkerWrite;
  /* ===== 足元ページ用コールバック ===== */
  const _doFloorPickup = (item) => {
    const s = sr.current; if (!s) return;
    const _p = s.player, _dg = s.dungeon, ml = [];
    if (_p.hp <= 0 || hasForcedTurn(_p)) return;
    if (revealItemMimicAt(_dg, _p.x, _p.y, _p, ml, lu)) {
      endTurn(s, _p, ml);
      setMsgs(prev => [...prev.slice(-80), ...ml]);
      sr.current = { ...s }; setGs({ ...s });
      setShowInv(false); setSelIdx(null); setInvPage(0); setInvMenuSel(null);
      return;
    }
    if (_p.inventory.length >= (_p.maxInventory || 30)) { setMsgs(prev => [...prev.slice(-80), "持ちきれない！"]); return; }
    _dg.items = _dg.items.filter(i => i !== item);
    clearDimensionalVaultItemCounter(item);
    trackItem(item);
    uncoverWallEmbeddedItem(item, _dg, _p);
    if (item.type === "gold" && !item.name?.includes("枚")) {
      item.name = `${item.value}枚の金貨`;
    }
    _p.inventory.push(item);
    if (item.type === "goal") {
      showFirstEncounterTip("goal_item");
      purgeFlockBosses(s);
      purgeDuplicateGoalItems(s, item);
      shatterGoalBarrier(s, ml);
    }
    else if (!item.shopPrice) maybeTipForItem(item);
    if (item.shopPrice) {
      const _allS = getShops(_dg);
      const _ps = _allS.find(sh => sh.id === item._shopId) || _allS[0];
      if (_ps) {
        const _ap = applyShopUnpaidCharge(item, _ps, _p);
        const _sk = _dg.monsters.find(m => m.id === _ps.shopkeeperId && m.state === "friendly");
        if (_sk) _sk.state = "blocking";
        if (_ap > 0) ml.push(`${dnameRef(item)}を取った！(${_ap}G${shopPriceNote(_p)}) 店主が入り口をふさいだ。`);
        else ml.push(`${dnameRef(item)}を取った！`);
      }
    } else {
      ml.push(`${dnameRef(item)}を拾った！`);
    }
    endTurn(s, _p, ml);
    setMsgs(prev => [...prev.slice(-80), ...ml]);
    sr.current = { ...sr.current }; setGs({ ...sr.current });
    setShowInv(false); setSelIdx(null); setInvPage(0); setInvMenuSel(null);
  };
  const _doFloorTrap = (trap) => {
    const s = sr.current; if (!s) return;
    const _p = s.player, _dg = s.dungeon, ml = [];
    if ((_dg.timeStopTurns || 0) > 0) { setMsgs(prev => [...prev.slice(-80), "時間停止中のため罠は作動しない！"]); return; }
    if (isPlayerFloating(_p, _dg)) { setMsgs(prev => [...prev.slice(-80), "浮遊しているので罠を作動させられない！"]); return; }
    const _tnFn = (it) => itemDisplayName(it, s.fakeNames, s.ident, s.nicknames);
    showFirstEncounterTip("trap");
    trackTrap(trap);
    const _tr2 = fireTrapPlayer(trap, _p, _dg, ml, _tnFn, lu, { ident: sr.current?.ident, bbFn: bigboxAddItem });
    if (_tr2 === "pitfall") {
      const nd2 = chgFloor(_p, 1, true);
      if (nd2) {
        s.dungeon = nd2;
        ml.push(`地下${_p.depth}階に落ちた！`);
        spawnFlockStalker(s, _p, nd2, ml, 1);
      }
    }

    endTurn(s, _p, ml);
    setMsgs(prev => [...prev.slice(-80), ...ml]);
    sr.current = { ...sr.current }; setGs({ ...sr.current });
    setShowInv(false); setSelIdx(null); setInvPage(0); setInvMenuSel(null);
  };
  /** 足元ページから階段を使う（F/interact と同じ） */
  const _doFloorStair = (stair) => {
    setShowInv(false); setSelIdx(null); setInvPage(0); setInvMenuSel(null); setShowDesc(null);
    if (stair?.stairDir === "up") act("stairs_up");
    else act("stairs_down");
  };
  /** 足元ページから大箱を調べる */
  const _doFloorBigbox = (bbEntry) => {
    const s = sr.current; if (!s) return;
    const _dg = s.dungeon;
    const bb = _dg.bigboxes?.find((b) =>
      (bbEntry.id != null && b.id === bbEntry.id) || (b.x === bbEntry.x && b.y === bbEntry.y)
    ) || bbEntry;
    trackBigbox(bb);
    bigboxRef.current = bb;
    setShowInv(false); setSelIdx(null); setInvPage(0); setInvMenuSel(null); setShowDesc(null);
    setBigboxMode("menu"); setBigboxMenuSel(0);
    setMsgs((prev) => [...prev.slice(-80), `${bbDisplayName(bb, s, isBigboxKindIdentified(bb, s))}がある。どうする？`]);
    sr.current = { ...s }; setGs({ ...sr.current });
  };
  const doGachaDraw = useCallback(() => {
    const s = sr.current;
    const machine = gachaRef.current;
    if (!s || !machine || !s.dungeon?.gachaMachines?.includes(machine)) return;
    const p2 = s.player, dg2 = s.dungeon;
    const remaining = getGachaBoxRemaining(machine);
    if (remaining <= 0) {
      setMsgs((prev) => [...prev.slice(-80), "ガチャマシーンは空っぽだ！"]);
      return;
    }
    if ((p2.gold || 0) < GACHA_COST) {
      setMsgs((prev) => [...prev.slice(-80), `お金が足りない！（必要: ${GACHA_COST}G）`]);
      return;
    }
    const ml = installPlayerHpMessageHook([], p2);
    p2.gold -= GACHA_COST;
    const prizeRarity = drawFromGachaBox(machine);
    const prize = makeGachaPrize(prizeRarity, p2.depth);
    placeItemAt(dg2, machine.x, machine.y, prize, ml, new Set(), 0, p2);
    const resultLabel = prize.rarity === "A" ? "大当たり！" : prize.rarity === "B" ? "当たり！" : "";
    ml.push(resultLabel
      ? `ガチャマシーンから${resultLabel}${itemDisplayName(prize, s.fakeNames, s.ident, s.nicknames)}が出てきた！`
      : `ガチャマシーンから${itemDisplayName(prize, s.fakeNames, s.ident, s.nicknames)}が出てきた。`);
    endTurn(s, p2, ml);
    setGachaMode(null);
    gachaRef.current = null;
    setMsgs((prev) => [...prev.slice(-80), ...ml]);
    sr.current = { ...s };
    setGs({ ...sr.current });
  }, [endTurn]);
  gachaDrawRef.current = doGachaDraw;
  /** 足元ページからガチャマシーンを調べる */
  const _doFloorGacha = (gachaEntry) => {
    const s = sr.current; if (!s) return;
    const _dg = s.dungeon;
    const machine = _dg.gachaMachines?.find((g) =>
      (gachaEntry.id != null && g.id === gachaEntry.id) || (g.x === gachaEntry.x && g.y === gachaEntry.y)
    ) || gachaEntry;
    gachaRef.current = machine;
    showFirstEncounterTip("gacha_machine");
    setShowInv(false); setSelIdx(null); setInvPage(0); setInvMenuSel(null); setShowDesc(null);
    setGachaMode("menu"); setGachaMenuSel(0);
    setMsgs((prev) => [...prev.slice(-80), "ガチャマシーンがある。どうする？"]);
    sr.current = { ...s }; setGs({ ...sr.current });
  };
  /** 足元ページから祭壇を調べる */
  const _doFloorAltar = (altarEntry) => {
    const s = sr.current; if (!s) return;
    const altar = s.dungeon.altars?.find((a) =>
      (altarEntry.id != null && a.id === altarEntry.id) || (a.x === altarEntry.x && a.y === altarEntry.y)
    ) || altarEntry;
    altarRef.current = altar;
    showFirstEncounterTip("altar");
    setShowInv(false); setSelIdx(null); setInvPage(0); setInvMenuSel(null); setShowDesc(null);
    setAltarMode("menu"); setAltarMenuSel(0);
    setMsgs((prev) => [...prev.slice(-80), "祭壇がある。何を捧げる？"]);
    sr.current = { ...s }; setGs({ ...sr.current });
  };
  /** 足元ページから泉を使う */
  const _doFloorSpring = (sprEntry) => {
    const s = sr.current; if (!s) return;
    const _dg = s.dungeon;
    const spr = _dg.springs?.find((sp) =>
      (sprEntry.id != null && sp.id === sprEntry.id) || (sp.x === sprEntry.x && sp.y === sprEntry.y)
    ) || sprEntry;
    springTargetRef.current = spr;
    setShowInv(false); setSelIdx(null); setInvPage(0); setInvMenuSel(null); setShowDesc(null);
    setSpringMode("menu"); setSpringMenuSel(0);
    setMsgs((prev) => [...prev.slice(-80), "泉がある。どうする？"]);
    sr.current = { ...s }; setGs({ ...sr.current });
  };
  const _chargeShopFloorItem = (item, _p, _dg, s) => {
    if (!item.shopPrice) return;
    const _allS = getShops(_dg);
    const _ps = _allS.find(sh => sh.id === item._shopId) || _allS[0];
    if (_ps) {
      const previousCharges = item._origCharges;
      const previousCount = item._origCount;
      const _ap = applyShopUnpaidCharge(item, _ps, _p);
      const _sk = _dg.monsters.find(m => m.id === _ps.shopkeeperId && m.state === "friendly");
      if (_sk) _sk.state = "blocking";
      /* 既請求済みなら二重メッセージ・二重加算しない（apply が 0） */
      if (_ap > 0) {
        setMsgs(prev => [...prev.slice(-80), `${itemDisplayName(item, s.fakeNames, s.ident, s.nicknames)}を取った！(${_ap}G${shopPriceNote(_p)}) 店主が入り口をふさいだ。`]);
        return () => {
          if (item._shopCharge !== _ap) return;
          delete item._shopCharge;
          if (previousCharges == null) delete item._origCharges;
          else item._origCharges = previousCharges;
          if (previousCount == null) delete item._origCount;
          else item._origCount = previousCount;
          _ps.unpaidTotal = Math.max(0, _ps.unpaidTotal - _ap);
          if (_sk?.state === "blocking" && _ps.unpaidTotal === 0) _sk.state = "friendly";
          setMsgs(prev => [...prev.slice(-80), `${itemDisplayName(item, s.fakeNames, s.ident, s.nicknames)}の請求を取り消した。`]);
        };
      }
    }
    /* shopPrice/_shopId/_shopCharge は拾った場合と同様に維持（未払い表示・店への返却・使用分請求に必要） */
  };
  const _doFloorItemAction = (item, actionFn, skipCapCheck = false, keepInInventory = false) => {
    const s = sr.current; if (!s) return;
    const _p = s.player, _dg = s.dungeon;
    if (_p.hp <= 0 || hasForcedTurn(_p)) return;
    /* 満杯チェック（action前に記録） */
    const _wasInvFull = _p.inventory.length >= (_p.maxInventory || 30);
    if (!skipCapCheck && _wasInvFull) { setMsgs(prev => [...prev.slice(-80), "持ちきれない！"]); return; }
    /* 店のアイテムを床から直接使う場合は代金を請求 */
    const cancelShopCharge = _chargeShopFloorItem(item, _p, _dg, s);
    const wasWallEmbedded = !!item.wallEmbedded;
    const { vaultTurnsLeft, dimensionalVaultId } = item;
    uncoverWallEmbeddedItem(item, _dg, _p);
    _dg.items = _dg.items.filter(i => i !== item);
    clearDimensionalVaultItemCounter(item);
    const _idx = _p.inventory.length;
    trackItem(item);
    _p.inventory.push(item);
    /* 足元の薬を使う場合は空き瓶を足元に置くフラグを立てる */
    if (item.type === 'potion') floorPotRef.current = true;
    /* 足元の矢/石を射る・投げる場合のみフロア戻しrefにセット（装備時は戻さない） */
    if (item.type === 'arrow' && (actionFn === doShoot || actionFn === doThrow)) floorArrowRef.current = item;
    actionFn(_idx);
    const restoreFloorItem = () => {
      const index = _p.inventory.indexOf(item);
      if (index === -1) return;
      _p.inventory.splice(index, 1);
      if (wasWallEmbedded) item.wallEmbedded = true;
      if (vaultTurnsLeft != null) item.vaultTurnsLeft = vaultTurnsLeft;
      if (dimensionalVaultId != null) item.dimensionalVaultId = dimensionalVaultId;
      _dg.items.push(item);
      cancelShopCharge?.();
      sr.current = { ...sr.current }; setGs({ ...sr.current });
    };
    /* 足元薬の空き瓶を床に配置 */
    if (item.type === 'potion') {
      const _bottle = floorPotRef.current;
      floorPotRef.current = null;
      if (_bottle && typeof _bottle === 'object') placeItemAt(_dg, _p.x, _p.y, _bottle, [], new Set(), 0, _p);
    }
    if (item.type === "arrow" && !throwModeRef.current && floorArrowRef.current === item && _p.arrow !== item) {
      floorArrowRef.current = null;
      if (_p.inventory.includes(item)) restoreFloorItem();
    }
    /* keepInInventory=falseの場合、残ったアイテムを床に戻す */
    if (!keepInInventory) {
      const _si = _p.inventory.indexOf(item);
      if (_si !== -1) {
        _p.inventory.splice(_si, 1);
        const _ml2 = [], _ft2 = new Set();
        placeItemAt(_dg, _p.x, _p.y, item, _ml2, _ft2, 0, _p);
        if (_ml2.length) setMsgs(prev => [...prev.slice(-80), ..._ml2]);
      }
    } else if (_p.inventory.includes(item)) {
      if (throwModeRef.current?.idx === _idx && throwModeRef.current.mode === "throw" && item.type !== "arrow") {
        floorThrowReturnRef.current = restoreFloorItem;
      } else if (item.type === "scroll" && modalTypeRef.current === "identify") {
        identifyCancelRef.current = restoreFloorItem;
      } else if (item.type === "scroll") {
        // 暗闇や封印で読めなかった巻物は足元に残す。
        restoreFloorItem();
      }
    }
  };
  const _doFloorWaveWand = (item) => {
    const s = sr.current; if (!s) return;
    const _p = s.player, _dg = s.dungeon;
    if (_p.hp <= 0 || hasForcedTurn(_p)) return;
    if (item.effect === "wish" || item.charges <= 0) {
      if (item.charges > 0) trackItem(item);
      doWaveWand(null, item);
      return;
    }
    const cancelShopCharge = _chargeShopFloorItem(item, _p, _dg, s);
    floorCancelMetaRef.current.set(item, {
      wasWallEmbedded: !!item.wallEmbedded,
      vaultTurnsLeft: item.vaultTurnsLeft,
      dimensionalVaultId: item.dimensionalVaultId,
      cancelShopCharge,
    });
    _dg.items = _dg.items.filter(i => i !== item);
    clearDimensionalVaultItemCounter(item);
    const _idx = _p.inventory.length;
    uncoverWallEmbeddedItem(item, _dg, _p);
    trackItem(item);
    _p.inventory.push(item);
    floorWandRef.current = item;
    doWaveWand(_idx);
  };
  const _doFloorPen = (item) => {
    const s = sr.current; if (!s) return;
    const _p = s.player, _dg = s.dungeon;
    if (_p.hp <= 0 || hasForcedTurn(_p)) return;
    if (item.charges <= 0) { setMsgs(prev => [...prev.slice(-80), "マーカーのインクが切れている..."]); return; }
    const blanks = _p.inventory.filter(b => (b.type === "scroll" && b.effect === "blank") || (b.type === "spellbook" && !b.spell));
    if (blanks.length === 0) { setMsgs(prev => [...prev.slice(-80), "白紙の巻物も白紙の魔法書もない。"]); return; }
    const cancelShopCharge = _chargeShopFloorItem(item, _p, _dg, s);
    floorCancelMetaRef.current.set(item, {
      wasWallEmbedded: !!item.wallEmbedded,
      vaultTurnsLeft: item.vaultTurnsLeft,
      dimensionalVaultId: item.dimensionalVaultId,
      cancelShopCharge,
    });
    _dg.items = _dg.items.filter(i => i !== item);
    clearDimensionalVaultItemCounter(item);
    const _idx = _p.inventory.length;
    uncoverWallEmbeddedItem(item, _dg, _p);
    trackItem(item);
    _p.inventory.push(item);
    floorPenDropRef.current = item;
    doUseMarker(_idx);
  };
  const _doFloorOpenTakeMode = (pot) => doOpenTakePot({ floorPot: pot });
  const _doFloorOpenPutMode = (pot) => {
    if (!sr.current || sr.current.player.hp <= 0 || hasForcedTurn(sr.current.player)) return;
    if (pot?._hitokuibako) {
      const { player: _p, dungeon: _dg } = sr.current;
      const _ml = installPlayerHpMessageHook([], _p);
      revealHitokuibakoItem(_dg, pot, _p, _ml, { beforeName: dnameRef(pot) });
      setShowInv(false);
      setSelIdx(null);
      setShowDesc(null);
      endTurn(sr.current, _p, _ml);
      setMsgs(prev => [...prev.slice(-80), ..._ml]);
      sr.current = { ...sr.current }; setGs({ ...sr.current });
      return;
    }
    if (potOccupancyCount(pot) >= pot.capacity) {
      setMsgs(prev => [...prev.slice(-80), `${itemDisplayName(pot, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames)}はいっぱいだ。`]);
      return;
    }
    setPutMode({ floorPot: pot });
    setPutMenuSel(0);
    setPutPage(0);
    setShowInv(false);
    setSelIdx(null);
    setShowDesc(null);
    setMsgs(prev => [...prev.slice(-80), "入れるアイテムを選んでください。"]);
  };
  const _doFloorItemOpenPutMode = (item) => {
    if (!sr.current || sr.current.player.hp <= 0 || hasForcedTurn(sr.current.player)) return;
    const s = sr.current;
    if (!s) return;
    const { player: _p, dungeon: _dg } = s;
    if (!item || !_dg.items?.includes(item) || item.x !== _p.x || item.y !== _p.y || item.noPickup ||
        floorEntryRole(item, _dg.items, _dg.traps) !== "item" || typeof item.type !== "string") {
      setMsgs(prev => [...prev.slice(-80), "アイテム以外は壺に入れられない。"]);
      return;
    }
    if (item.type === "pot") {
      setMsgs(prev => [...prev.slice(-80), "壺の中に壺は入れられない。"]);
      return;
    }
    if (item.type === "goal") {
      setMsgs(prev => [...prev.slice(-80), "大事なものは壺に入れられない！"]);
      return;
    }
    if (item.shopPrice != null || item._shopId != null) {
      setMsgs(prev => [...prev.slice(-80), "店の商品は壺に入れられない！先に代金を払ってください。"]);
      return;
    }
    if (!isPotStorableItem(item)) {
      setMsgs(prev => [...prev.slice(-80), "このアイテムは壺に入れられない。"]);
      return;
    }
    if (getPotInputTargets(_p, _dg).length === 0) {
      setMsgs(prev => [...prev.slice(-80), "入れられる壺がない。"]);
      return;
    }
    setPutMode({ floorItem: item });
    setPutMenuSel(0);
    setPutPage(0);
    setShowInv(false);
    setSelIdx(null);
    setShowDesc(null);
    setMsgs(prev => [...prev.slice(-80), `${itemDisplayName(item, s.fakeNames, s.ident, s.nicknames)}を入れる壺を選んでください。`]);
  };
  const _doPutFloorItem = (item, target) => {
    const s = sr.current;
    if (!s) return;
    const { player: _p, dungeon: _dg } = s;
    if (_p.hp <= 0 || hasForcedTurn(_p)) return;
    if (!item || !_dg.items?.includes(item) || item.x !== _p.x || item.y !== _p.y || item.noPickup ||
        floorEntryRole(item, _dg.items, _dg.traps) !== "item" || typeof item.type !== "string") {
      setPutMode(null);
      setMsgs(prev => [...prev.slice(-80), "そのアイテムはもう足元にない。"]);
      return;
    }
    if (item.type === "pot") {
      setPutMode(null);
      setMsgs(prev => [...prev.slice(-80), "壺の中に壺は入れられない。"]);
      return;
    }
    if (item.type === "goal") {
      setPutMode(null);
      setMsgs(prev => [...prev.slice(-80), "大事なものは壺に入れられない！"]);
      return;
    }
    if (item.shopPrice != null || item._shopId != null) {
      setPutMode(null);
      setMsgs(prev => [...prev.slice(-80), "店の商品は壺に入れられない！先に代金を払ってください。"]);
      return;
    }
    if (!isPotStorableItem(item)) {
      setPutMode(null);
      setMsgs(prev => [...prev.slice(-80), "このアイテムは壺に入れられない。"]);
      return;
    }
    const pot = target?.floorPot || _p.inventory[target?.potIdx];
    const _targetStillPresent = target?.floorPot
      ? _dg.items?.includes(target.floorPot) && target.floorPot.x === _p.x && target.floorPot.y === _p.y
      : Number.isInteger(target?.potIdx) && _p.inventory[target.potIdx] === target?.pot;
    if (!_targetStillPresent || !canAcceptPotItem(pot)) {
      setPutMode(null);
      setMsgs(prev => [...prev.slice(-80), "その壺にはアイテムを入れられない。"]);
      return;
    }
    if (item.itemMimicId) {
      const ml = [];
      if (revealItemMimicAt(_dg, _p.x, _p.y, _p, ml, lu)) {
        setPutMode(null);
        endTurn(s, _p, ml);
        setMsgs(prev => [...prev.slice(-80), ...ml]);
        sr.current = { ...s }; setGs({ ...s });
        setShowInv(false); setSelIdx(null); setInvPage(0); setInvMenuSel(null);
        return;
      }
    }
    _dg.items = _dg.items.filter(entry => entry !== item);
    clearDimensionalVaultItemCounter(item);
    uncoverWallEmbeddedItem(item, _dg, _p);
    if (item.type !== "gold") trackItem(item);
    const itemIdx = _p.inventory.length;
    _p.inventory.push(item);
    const _closeAfterPut = target.closeAfterPut !== false;
    const _putOptions = target.floorPot
      ? { floorPot: target.floorPot, closeAfterPut: _closeAfterPut }
      : { potIdx: target.potIdx, closeAfterPut: _closeAfterPut };
    doPutItem(itemIdx, _putOptions);
  };
  /* 保存の壺から直接アイテムを操作する際の一時退避・復元管理 */
  const flushPotReturn = useCallback(() => {
    const entry = potReturnRef.current;
    if (!entry || !sr.current) return false;
    potReturnRef.current = null;
    const { player: curP, dungeon: curDg } = sr.current;
    const returnMsgs = [];
    const res = restorePotReturnItem({
      player: curP,
      dungeon: curDg,
      entry,
      dnameFn: dnameRef,
      msgs: returnMsgs,
      placeItemFn: (droppedItem) => {
        const ft = new Set();
        placeItemAt(curDg, curP.x, curP.y, droppedItem, returnMsgs, ft, 0, curP);
      },
    });
    if (res.returned) {
      if (returnMsgs.length) setMsgs((prev) => [...prev.slice(-80), ...returnMsgs]);
      sr.current = { ...sr.current };
      setGs({ ...sr.current });
    }
    return res.returned;
  }, []);
  useEffect(() => {
    if (throwMode !== null) return;
    if (["identify", "marker", "wish", "floorSelect", "tpSelect"].includes(modal.type)) return;
    flushPotReturn();
  }, [throwMode, modal.type, flushPotReturn]);
  const execPotItemAction = (contentIdx, actionId) => {
    if (!sr.current) return;
    const pm = putMode;
    if (!pm || pm.action !== "take") return;
    const s = sr.current;
    const curP = s.player;
    const pot = pm.floorPot || curP.inventory[pm.potIdx];
    const item = pot?.contents?.[contentIdx];
    if (!pot || !item || !isPreservationPot(pot)) return;
    if (actionId === "take") {
      doTakeFromPot(contentIdx);
      return;
    }
    if (actionId === "desc") {
      setPutMode({ ...pm, selectedIdx: null, actSel: 0, descIdx: pm.descIdx === contentIdx ? null : contentIdx });
      return;
    }
    if (actionId === "nickname") {
      const nik = getIdentKey(item);
      if (!nik) return;
      setPutMode(null);
      setNicknameMode({ identKey: nik });
      setNicknameInput(sr.current?.nicknames?.[nik] || "");
      return;
    }
    if (curP.hp <= 0 || hasForcedTurn(curP)) return;
    if (pot.shopPrice != null || pot._shopId != null) {
      setMsgs((prev) => [...prev.slice(-80), "まだ代金を払っていない壺からは使えない！"]);
      return;
    }
    const staged = stagePotItemToInventory(curP, pot, contentIdx);
    if (!staged) return;
    setPutMode(null);
    setPutMenuSel(0);
    setPutPage(0);
    trackItem(staged.item);
    potReturnRef.current = staged;
    const tmpIdx = staged.tmpIdx;
    if (actionId === "use") {
      doUseItem(tmpIdx);
      if (modalTypeRef.current === "identify") {
        identifyCancelRef.current = () => {
          flushPotReturn();
          identifyCancelRef.current = null;
        };
      }
    } else if (actionId === "readSpellbook") {
      doReadSpellbook(tmpIdx);
    } else if (actionId === "shoot") {
      doShoot(tmpIdx);
    } else if (actionId === "wave") {
      doWaveWand(tmpIdx);
    } else if (actionId === "breakWand") {
      doBreakWand(tmpIdx);
    } else if (actionId === "marker") {
      doUseMarker(tmpIdx);
    } else if (actionId === "drop") {
      doDropItem(tmpIdx);
    } else if (actionId === "throw") {
      doThrow(tmpIdx);
    }
    const hasPendingModal =
      throwModeRef.current !== null ||
      ["identify", "marker", "wish", "floorSelect", "tpSelect"].includes(modalTypeRef.current);
    if (!hasPendingModal) {
      flushPotReturn();
    } else {
      sr.current = { ...sr.current };
      setGs({ ...sr.current });
    }
  };
  /* 壺入れをやめる：所持品から開いた場合は壺にカーソルを戻して所持品を再表示 */
  const cancelPutMode = () => {
    const pm = putMode;
    const potIdx = pm && !pm.floorPot && typeof pm.potIdx === "number" ? pm.potIdx : null;
    setPutMode(null);
    setPutPage(0);
    setPutMenuSel(0);
    setMsgs((prev) => [...prev.slice(-80), "やめた。"]);
    if (potIdx != null && potIdx >= 0) {
      setShowInv(true);
      setInvPage(Math.floor(potIdx / 10));
      setSelIdx(potIdx % 10);
      setInvMenuSel(null);
      setShowDesc(null);
    }
  };
  invActRef.current = { use: doUseItem, register: doRegisterItem, drop: doDropItem, swap: doSwapItem, throw: doThrow, shoot: doShoot, wave: doWaveWand, breakWand: doBreakWand, breakPot: doBreakPot, put: doPutItem, openTakePot: doOpenTakePot, takeFromPot: doTakeFromPot, execPotAction: execPotItemAction, useMarker: doUseMarker, readSpellbook: doReadSpellbook, floorPickup: _doFloorPickup, floorTrap: _doFloorTrap, floorStair: _doFloorStair, floorBigbox: _doFloorBigbox, floorSpring: _doFloorSpring, floorGacha: _doFloorGacha, floorAltar: _doFloorAltar, floorItemAction: _doFloorItemAction, floorOpenPutMode: _doFloorOpenPutMode, floorOpenTakeMode: _doFloorOpenTakeMode, floorItemOpenPutMode: _doFloorItemOpenPutMode, floorPutItem: _doPutFloorItem, floorPen: _doFloorPen, floorWaveWand: _doFloorWaveWand, cancelPut: cancelPutMode };
  /* fixtures.js 等（render 循環回避）から未識別名でメッセージを出す用 */
  globalThis.__rogueItemNameFn = (it) =>
    itemDisplayName(it, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames);
  execRef.current = execDirection;
  const isModalActive = !!(
    modal.type || spellListMode || gamepadQuickOpen || gamepadControlsOpen || showInv || msgLogMode || showScores || showSettings ||
    showSound || showSign || miniTip || showTileEditor || exitHubConfirm || dead || showEnding
  );
  const isAnyModalActive = isModalActive || !!throwMode;
  /* パッドの見た目は実際の動きに合わせる（店・マップ等でラベルが探索中のままにならないよう） */
  const padAppearance = getMobilePadAppearance({
    debugSpellMode, gamepadQuickOpen, miniTip, showSign, spellListMode, shopMode, putMode,
    bigboxMode, gachaMode, altarMode, priestMode, merchantMode, showInv, invMenuSel,
    springMode, identifyMode, mapMode, wishMode, msgLogMode, showScores, showSettings, nicknameMode,
    showSound, showTileEditor, dropMode, isAnyModalActive,
  });
  const dispatchModalKeyDown = (key, code) => {
    window.dispatchEvent(new KeyboardEvent("keydown", {
      key,
      code,
      bubbles: true,
      cancelable: true,
    }));
  };
  useInterfaceSounds(isModalActive);
  // 道具使用のアニメーション収集後に、ログ・実際の変化・アニメーションをまとめて鳴らす。
  useEffect(() => {
    if (skipNextMessageSoundObservationRef.current) {
      skipNextMessageSoundObservationRef.current = false;
      return;
    }
    messageSoundObserverRef.current(msgs, { state: gs });
  }, [msgs, gs]);
  if (!gs) return null;
  const { player: p } = gs;
  const _tutorialHasProof = gs.dungeonType === "tutorial"
    && p.inventory.some(it => it.type === "goal" && it.name === GOAL_ITEMS.tutorial.name);
  const _tutorialObjective = gs.dungeonType === "tutorial"
    ? (_tutorialHasProof
      ? "B1Fの上り階段から地上へ戻ろう"
      : gs.dungeon?.tutorialObjective)
    : null;
  const hpP = (p.hp / p.maxHp) * 100,
    hunP = (p.hunger / p.maxHunger) * 100,
    expP = (p.exp / p.nextExp) * 100;
  const hpC = hpP > 50 ? "#0c0" : hpP > 25 ? "#cc0" : "#f22";
  const tmI =
    throwMode &&
    (throwMode.mode === "shoot_equipped"
      ? p.arrow
      : throwMode.floorWand ?? p.inventory[throwMode.idx]);
  const tmL = throwMode
    ? {
        shoot_equipped: "矢を射る方向",
        shoot: "矢を射る方向",
        wand_wave: "杖を振る方向",
        throw: throwMode.bundle === false ? "射つ方向" : "投げる方向",
      }[throwMode.mode] || "方向選択"
    : "";
  /* 表示名ヘルパー (gsを参照) */
  const dname = (it) => itemDisplayName(it, gs?.fakeNames, gs?.ident, gs?.nicknames);
  const _playerClone = gs.dungeon?.monsters?.find((monster) => monster.isPlayerClone && monster.hp > 0);

  const iLabel = (item) => formatInventoryItem(item, {
    player: gs?.player,
    identified: gs?.ident,
    displayName: dname,
    getIdentKey,
    weaponAbilities: WEAPON_ABILITIES,
    armorAbilities: ARMOR_ABILITIES,
    potOccupancyCount,
    getShopItemCharge,
  });
  const iBtn = (l, c, fn) => (
    <button
      onClick={fn}
      style={{
        flex: 1,
        minWidth: 50,
        padding: "6px 8px",
        background: c[0],
        color: c[1],
        border: `1px solid ${c[2]}`,
        borderRadius: 5,
        fontSize: 14,
        cursor: "pointer",
        fontWeight: "bold",
        touchAction: "manipulation",
      }}
    >
      {l}
    </button>
  );

  return (
    <div
      ref={ref}
      tabIndex={0}
      onClick={() => { unlockAudio(); ref.current?.focus(); }}
      style={{
        width: "100%",
        maxWidth: mobile ? "100%" : 1200,
        margin: "0 auto",
        background: "#0c0c14",
        color: "#ccc",
        fontFamily: "'Courier New','MS Gothic',monospace",
        fontSize: mobile ? "13px" : "14px",
        padding: mobile ? "4px" : "8px",
        paddingRight: mobile ? (landscape ? 208 : 4) : 308,
        outline: "none",
        userSelect: "none",
        position: "relative",
        border: mobile ? "none" : "2px solid #2a2a3a",
        borderRadius: mobile ? 0 : 6,
        boxShadow: "0 0 30px rgba(0,60,0,0.12)",
        display: "flex",
        flexDirection: "column",
        minHeight: "100dvh",
        boxSizing: "border-box",
        overflow: "hidden",
      }}
    >
      {" "}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "1px 8px",
          padding: "3px 2px 4px",
          borderBottom: "1px solid #252530",
          fontSize: mobile ? "12px" : "14px",
          marginBottom: 2,
        }}
      >
        {" "}
        <span>Lv.{p.level}</span>{" "}
        <span>
          B<span style={{ color: "#0ff" }}>{p.depth}</span>F
        </span>{" "}
        <span>
          HP:
          <span style={{ color: hpC }}>
            {p.hp}/{p.maxHp}
          </span>
        </span>{" "}
        <span>
          MP:
          <span style={{ color: isMpRecoveryBlocked(p) ? "#888" : "#60c0ff" }}>
            {p.mp || 0}/{p.maxMp || 0}
          </span>
          {isMpRecoveryBlocked(p) && (
            <span style={{ color: "#f84", fontSize: "0.8em" }}> 回復禁止:{mpRecoveryBlockTurns(p)}</span>
          )}
        </span>{" "}
        <span>
          攻:
          {(p.poisonAtkLoss || 0) > 0 ? (
            <span style={{ color: "#fa0" }}>
              {Math.floor((p.atk + (p.weapon?.atk || 0) + (p.weapon?.plus || 0) + (p.rings||[]).reduce((s,r)=>(r.effect==="power_ring"||r.effect==="niebelung_ring")?s+(r.plus||0):s,0)) * playerDopingMultiplier(p))}/
              <span style={{ color: "#aaa", fontSize: "0.9em" }}>{Math.floor((p.atk + (p.poisonAtkLoss || 0) + (p.weapon?.atk || 0) + (p.weapon?.plus || 0) + (p.rings||[]).reduce((s,r)=>(r.effect==="power_ring"||r.effect==="niebelung_ring")?s+(r.plus||0):s,0)) * playerDopingMultiplier(p))}</span>
            </span>
          ) : (
            <span style={{ color: "#fa0" }}>{Math.floor((p.atk + (p.weapon?.atk || 0) + (p.weapon?.plus || 0) + (p.rings||[]).reduce((s,r)=>(r.effect==="power_ring"||r.effect==="niebelung_ring")?s+(r.plus||0):s,0)) * playerDopingMultiplier(p))}</span>
          )}
        </span>{" "}
        <span>
          防:
          <span style={{ color: "#08f" }}>{calcPlayerDefense(p)}</span>
        </span>{" "}
        <span>
          食:
          <span style={{ color: hunP > 40 ? "#0a0" : "#f80" }}>
            {Math.floor(p.hunger)}/{p.maxHunger}
          </span>
        </span>{" "}
        <span style={{ color: "#ffd700" }}>${p.gold}</span>{" "}
        <span style={{ color: (p.inventory?.length || 0) >= (p.maxInventory || 30) ? "#ff7070" : "#d6c08a" }}>
          🎒{p.inventory?.length || 0}/{p.maxInventory || 30}
        </span>{" "}
        {p.weapon && (
          <span style={{ color: "#ff9966", fontSize: "0.85em" }}>
            ⚔{p.weapon.name}{isEquipmentPlusKnown(p.weapon) && (p.weapon.plus || 0) !== 0 ? `${p.weapon.plus > 0 ? "+" : ""}${p.weapon.plus}` : ""}
          </span>
        )}{" "}
        {p.armor && (
          <span style={{ color: "#66ccff", fontSize: "0.85em" }}>
            🛡{p.armor.name}{isEquipmentPlusKnown(p.armor) && (p.armor.plus || 0) !== 0 ? `${p.armor.plus > 0 ? "+" : ""}${p.armor.plus}` : ""}
          </span>
        )}{" "}
        {p.arrow && (
          <span style={{ color: "#dda050" }}>
            {p.arrow.rightStone ? "右" : p.arrow.iceChunk ? "氷塊" : p.arrow.stone ? "石" : p.arrow.magicStone ? "魔法の石" : p.arrow.bombArrow ? "爆弾矢" : p.arrow.specialProjectile ? p.arrow.name : p.arrow.poison ? "毒矢" : p.arrow.pierce ? "貫きの矢" : "矢"}:{p.arrow.count}
          </span>
        )}{" "}
        {(p.rings || []).map((r, i) => (
          <span key={i} style={{ color: "#c0a0ff", fontSize: "0.85em" }}>
            💍{["power_ring","defense_ring","life_ring","niebelung_ring"].includes(r.effect) && gs?.ident?.has(`r:${r.effect}`) ? `${r.name}+${r.plus || 0}` : dname(r)}
          </span>
        ))}{" "}
        {p.poisoned && (
          <span style={{ color: "#80ff40" }}>☠毒{p.poisonedTurns > 0 ? p.poisonedTurns : ""}</span>
        )}{" "}
        {p.sleepTurns > 0 && (
          <span style={{ color: "#af0" }}>💤{p.sleepTurns}</span>
        )}{" "}
        {(p.slowTurns || 0) > 0 && (
          <span style={{ color: "#80c0ff" }}>🐢{p.slowTurns}</span>
        )}{" "}
        {(p.floatTurns || 0) > 0 && (
          <span style={{ color: "#80e0ff" }} title="浮遊：残りターン">🪶{p.floatTurns}</span>
        )}{" "}
        {(p.hasteTurns || 0) > 0 && (
          <span style={{ color: "#ff4040" }}>⚡{(p.hasteSpeed || 2) >= 3 ? "3x" : ""}{p.hasteTurns}</span>
        )}{" "}
        {(p.confusedTurns || 0) > 0 && (
          <span style={{ color: "#ff9020" }}>🌀{p.confusedTurns}</span>
        )}{" "}
        {(p.drunkTurns || 0) > 0 && (
          <span style={{ color: "#d89b55" }} title="酔い：残りターン">🍶{p.drunkTurns}</span>
        )}{" "}
        {(p.drunkenTurns || 0) > 0 && (
          <span style={{ color: "#e07080" }} title="酩酊：残りターン">🥴{p.drunkenTurns}</span>
        )}{" "}
        {(p.darknessTurns || 0) > 0 && (
          <span style={{ color: "#4040a0" }}>🌑{p.darknessTurns}</span>
        )}{" "}
        {(p.caswackTurns || 0) > 0 && (
          <span style={{ color: "#d040e0" }} title="カスワック：重複被弾で即死！">💀{p.caswackTurns}</span>
        )}{" "}
        {(p.statusImmune || 0) > 0 && (
          <span style={{ color: "#40c080" }}>🛡{p.statusImmune}</span>
        )}{" "}
        {(p.sureHitTurns || 0) > 0 && (
          <span style={{ color: "#ffe000" }}>🎯{p.sureHitTurns}</span>
        )}{" "}
        {(p.monsterSenseTurns || 0) > 0 && (
          <span style={{ color: "#ff6060" }}>👁‍🗨{p.monsterSenseTurns}</span>
        )}{" "}
        {(p.luckTurns || 0) > 0 && (
          <span style={{ color: "#70d070" }} title="幸運：敵の追加ドロップ判定">🍀{p.luckTurns}</span>
        )}{" "}
        {(p.unluckTurns || 0) > 0 && (
          <span style={{ color: "#d06060" }} title="不運：敵がアイテムを落とさない">☠{p.unluckTurns}</span>
        )}{" "}
        {(p.dopingTurns || 0) > 0 && (
          <span style={{ color: "#ff80c0" }} title="ドーピング：攻撃力・防御力2倍、残りターン">🧪×2・{p.dopingTurns}</span>
        )}{" "}
        {(p.dopingAftereffectTurns || 0) > 0 && (
          <span style={{ color: "#a080c0" }} title="ドーピング副作用：攻撃力・防御力半減、残りターン">🧪÷2・{p.dopingAftereffectTurns}</span>
        )}{" "}
        {(p.bewitchedTurns || 0) > 0 && (
          <span style={{ color: "#c040c0" }}>👁{p.bewitchedTurns}</span>
        )}{" "}
        {(p.sealedTurns || 0) > 0 && (
          <span style={{ color: "#8040e0" }}>🔒{p.sealedTurns}</span>
        )}{" "}
        {(p.attackSealTurns || 0) > 0 && (
          <span style={{ color: "#c05050" }} title="攻撃封印">⚔🔒{p.attackSealTurns}</span>
        )}{" "}
        {(p.bubbleGoldQueue?.length > 0) && (
          <span style={{ color: "#e0c040" }} title="あぶく銭">
            💰↓{Math.min(...p.bubbleGoldQueue.map((e) => e.turns || 0))}
          </span>
        )}{" "}
        {(p.fireExplosionNullTurns || 0) > 0 && (
          <span style={{ color: "#6080a0" }}>🧯{p.fireExplosionNullTurns}</span>
        )}{" "}
        {(p.magicPowerAtkTurns || 0) > 0 && (
          <span style={{ color: "#ffb040" }} title="剛力の魔法：攻撃力+10">⚔＋10・{p.magicPowerAtkTurns}</span>
        )}{" "}
        {(p.magicGuardDefTurns || 0) > 0 && (
          <span style={{ color: "#80c0ff" }} title="守護の魔法：防御力+10">🛡＋10・{p.magicGuardDefTurns}</span>
        )}{" "}
        {(p.magicReflectTurns || 0) > 0 && (
          <span style={{ color: "#e080ff" }} title="魔法反射">↩{p.magicReflectTurns}</span>
        )}{" "}
        {(gs?.dungeon?.timeStopTurns || 0) > 0 && (
          <span style={{ color: "#d0d0ff" }} title="時間停止：世界全体が停止中">⏸{gs.dungeon.timeStopTurns}</span>
        )}{" "}
        {_playerClone && (
          <span style={{ color: "#80d8ff" }} title={`分身：残り${_playerClone.cloneTurns || 0}ターン`}>👤{_playerClone.cloneTurns || 0}</span>
        )}{" "}
        {(p.defSoftenedTurns || 0) > 0 && (
          <span style={{ color: "#c8a060" }}>🛡↓{p.defSoftenedTurns}</span>
        )}{" "}
        {(p.spicyAtkTurns || 0) > 0 && (
          <span style={{ color: "#ff6010" }}>🌶{p.spicyAtkTurns}</span>
        )}{" "}
        {(p.pacifistTurns || 0) > 0 && (
          <span style={{ color: "#40c0a0" }}>☮{p.pacifistTurns}</span>
        )}{" "}
        {(p.honeyRegenTurns || 0) > 0 && (
          <span style={{ color: "#f0c040" }}>🍯{p.honeyRegenTurns}</span>
        )}{" "}
        {(p.curryFireResTurns || 0) > 0 && (
          <span style={{ color: "#e07020" }}>🍛{p.curryFireResTurns}</span>
        )}{" "}
        {(p.iceCreamFireResTurns || 0) > 0 && (
          <span style={{ color: "#b0e8ff" }}>🍦{p.iceCreamFireResTurns}</span>
        )}{" "}
        {(p.misoDefTurns || 0) > 0 && (
          <span style={{ color: "#a06030" }}>🫘{p.misoDefTurns}</span>
        )}{" "}
        {(p.oliveEvasionTurns || 0) > 0 && (
          <span style={{ color: "#80b040" }}>🫒{p.oliveEvasionTurns}</span>
        )}{" "}
        {(p.sesameCritTurns || 0) > 0 && (
          <span style={{ color: "#c0a060" }}>⚡{p.sesameCritTurns}</span>
        )}{" "}
        {(p.butterHungerTurns || 0) > 0 && (
          <span style={{ color: "#f0d060" }}>🧈{p.butterHungerTurns}</span>
        )}{" "}
        {(p.yogurtImmuneTurns || 0) > 0 && (
          <span style={{ color: "#e0e0ff" }}>🥛{p.yogurtImmuneTurns}</span>
        )}{" "}
        {(p.soyExpTurns || 0) > 0 && (
          <span style={{ color: "#604020" }}>📖{p.soyExpTurns}</span>
        )}{" "}
        {(p.garlicDmgTurns || 0) > 0 && (
          <span style={{ color: "#d0c080" }}>🧄{p.garlicDmgTurns}</span>
        )}{" "}
        {(p.lemonThrowTurns || 0) > 0 && (
          <span style={{ color: "#e0e020" }}>🍋{p.lemonThrowTurns}</span>
        )}{" "}
        {(p.atkDebuffTurns || 0) > 0 && (
          <span style={{ color: "#ff6060" }}>⚔↓{p.atkDebuffTurns}</span>
        )}{" "}
        {(p.defDebuffTurns || 0) > 0 && (
          <span style={{ color: "#6080ff" }}>🛡↓↓{p.defDebuffTurns}</span>
        )}{" "}
        {(p.paralyzeTurns || 0) > 0 && (
          <span style={{ color: "#c0c0ff" }}>🔗{p.paralyzeTurns}</span>
        )}{" "}
        {(p.immobileTurns || 0) > 0 && (
          <span style={{ color: "#a08060" }}>🦶{p.immobileTurns}</span>
        )}{" "}
        {(p.soakedTurns || 0) > 0 && (
          <span style={{ color: "#48a8e8" }}>💧{p.soakedTurns}</span>
        )}
        {(p.frozenTurns || 0) > 0 && (
          <span style={{ color: "#80ddff" }}>🧊{p.frozenTurns}</span>
        )}
        {(p.petrifiedTurns || 0) > 0 && (
          <span style={{ color: "#a0a0a0" }}>🗿{p.petrifiedTurns}</span>
        )}
        {(p.oilyTurns || 0) > 0 && (
          <span style={{ color: "#e0a020" }}>🛢{p.oilyTurns}</span>
        )}{" "}
        {(p.invisibleTurns || 0) > 0 && (
          <span style={{ color: "#80e0ff" }}>👻{p.invisibleTurns}</span>
        )}{" "}
        {(p.potConfinedTurns || 0) > 0 && (
          <span style={{ color: "#c8a0e8" }}>🏺{p.potConfinedTurns}</span>
        )}{" "}
        {(p.wallWalkTurns || 0) > 0 && (
          <span style={{ color: "#a0ffa0" }}>🧱{p.wallWalkTurns}</span>
        )}{" "}
        {(p.reverseTurns || 0) > 0 && (
          <span style={{ color: "#e060e0" }}>☯{p.reverseTurns}</span>
        )}{" "}
      </div>{" "}
      <div
        style={{ display: "flex", gap: 4, padding: "0 2px", marginBottom: 2 }}
      >
        {" "}
        <div
          style={{
            flex: 3,
            height: 3,
            background: "#1a1a24",
            borderRadius: 2,
            overflow: "hidden",
          }}
        >
          <div
            style={{
              height: "100%",
              width: `${hpP}%`,
              background: hpC,
              transition: "width 0.15s",
            }}
          />
        </div>{" "}
        <div
          style={{
            flex: 1,
            height: 3,
            background: "#1a1a24",
            borderRadius: 2,
            overflow: "hidden",
          }}
        >
          <div
            style={{
              height: "100%",
              width: `${expP}%`,
              background: "#cc0",
              transition: "width 0.15s",
            }}
          />
        </div>{" "}
      </div>
      {_tutorialObjective && (
        <div style={{
          margin: "2px 2px 4px",
          padding: mobile ? "5px 8px" : "6px 10px",
          border: "1px solid #3f8f5f",
          borderRadius: 5,
          background: "linear-gradient(90deg, rgba(12,48,28,0.96), rgba(8,26,18,0.96))",
          color: "#b8ffd0",
          fontSize: mobile ? 11 : 13,
          fontWeight: "bold",
          textAlign: "center",
        }}>
          目的：{_tutorialObjective}
        </div>
      )}
      <canvas
        ref={canvasRef}
        style={{
          imageRendering: "pixelated",
          display: "block",
          margin: "0 auto",
          borderTop: "1px solid #252530",
          borderBottom: "1px solid #252530",
          maxWidth: "100%",
        }}
      />{" "}
      {mapMode && <FloorMapOverlay dg={gs?.dungeon} p={gs?.player} mobile={mobile} onClose={() => setMapMode(null)} />}
      <div
        ref={msgRef}
        style={{
          marginTop: "auto",
          height: mobile ? 70 : 70,
          overflowY: "auto",
          borderTop: "1px solid #252530",
          padding: "2px",
          fontSize: mobile ? "11px" : "13px",
          color: "#8f8",
          lineHeight: "1.3em",
          cursor: revealMode ? "pointer" : "default",
          WebkitOverflowScrolling: "touch",
        }}
        onClick={revealMode ? () => {
          if (revealMode.pendingMsgs.length) setMsgs(prev => [...prev.slice(-80), ...revealMode.pendingMsgs]);
          setRevealMode(null);
        } : undefined}
      >
        {msgs.slice(-50).map((m, i, a) => {
          const _latestTurn = typeof a[a.length - 1] === "object" ? a[a.length - 1].turn : undefined;
          const _text = typeof m === "object" ? m.text : m;
          const _color = typeof m === "object" ? m.color : undefined;
          const _turn = typeof m === "object" ? m.turn : undefined;
          const _isCurTurn = _turn !== undefined && _turn === _latestTurn;
          return (
            <div key={i} style={{ opacity: _isCurTurn ? 1 : 0.6, color: _color ?? (_isCurTurn ? "#ffffff" : "#c0c0c0"), fontWeight: _color ? "bold" : undefined }}>
              {_turn > 0 && <span style={{ color: _isCurTurn ? "#80c0e8" : "#5a7a90", marginRight: 3, fontSize: "0.85em" }}>[{_turn}]</span>}
              {_text}
            </div>
          );
        })}
        {revealMode && (
          <div style={{ color: "#fa8", animation: "blink 1s step-end infinite" }}>
            ▼ {mobile ? "タップで続ける" : "何かキーを押す..."}
          </div>
        )}
      </div>{" "}
      {showPad && (
        <div
          style={{
            borderTop: `1px solid ${throwMode ? "#5a3a3a" : "#252530"}`,
            padding: "4px 2px 6px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 6,
          }}
        >
          {" "}
          <DPad
            onClick={(dx, dy) => {
              if (mapMode) return;
              if (revealMode) {
                if (revealMode.pendingMsgs.length) setMsgs(prev => [...prev.slice(-80), ...revealMode.pendingMsgs]);
                setRevealMode(null);
                return;
              }
              if (facingMode) {
                if (sr.current) {
                  sr.current.player.facing = { dx, dy };
                  setGs({ ...sr.current });
                }
                setFacingMode(false);
                return;
              }
              if (isModalActive) {
                const arrow = getGamepadArrow({
                  isLook: !!lookMode,
                  isThrow: !!throwMode,
                  isTpSelect: modal.type === "tpSelect" || !!tpSelectMode,
                }, dx, dy);
                if (arrow) dispatchModalKeyDown(arrow.key, arrow.code);
                return;
              }
              if (throwMode) execDirection(dx, dy);
              else if (dashMode) {
                doDash(dx, dy);
              } else act("move", dx, dy);
            }}
            throwMode={throwMode}
            dashMode={dashMode}
            facingMode={facingMode}
            setFacingMode={setFacingMode}
            setThrowMode={setThrowMode}
            setDashMode={setDashMode}
            setMsgs={setMsgs}
            arrowsDimmed={!!mapMode}
            faceCycle={!!(facingMode && gs?.player && gs?.dungeon && listAdjacentSomethingDirs(gs.player, gs.dungeon).length > 0)}
            onFaceCycle={() => {
              const s = sr.current;
              if (s?.player && s?.dungeon && cycleFaceAdjacentSomething(s.player, s.dungeon)) {
                setGs({ ...s });
                return true;
              }
              return false;
            }}
          />{" "}
          {!throwMode ? (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 2,
                flex: 1,
                maxWidth: 200,
              }}
            >
              {" "}
              <div style={{ display: "flex", gap: 3 }}>
                <AB
                  small
                  label="矢"
                  sub="射る"
                  onClick={() => {
                    if (isAnyModalActive) return;
                    act("shoot_arrow");
                  }}
                  color={isAnyModalActive ? "#334455" : (p.arrow ? "#fc0" : "#555")}
                />
                <AB
                  small
                  label={padAppearance.close.label}
                  sub={padAppearance.close.sub}
                  onClick={() => {
                    if (debugSpellMode) { dispatchModalKeyDown("x", "KeyX"); return; }
                    if (gamepadQuickOpen) { setGamepadQuickOpen(false); return; }
                    if (miniTip) { closeMiniTip(); return; }
                    if (showSign) { setShowSign(null); return; }
                    if (spellListMode) { setSpellListMode(false); return; }
                    if (nicknameMode) { nicknameActionsRef.current?.cancel(); return; }
                    if (shopMode) { shopActionsRef.current?.cancel(); return; }
                    if (putMode) {
                      if (putMode.action === "take" && putMode.selectedIdx != null) {
                        setPutMode({ ...putMode, selectedIdx: null, actSel: 0 });
                        return;
                      }
                      cancelPutMode();
                      return;
                    }
                    if (bigboxMode === "put") { setBigboxMode("menu"); setBigboxMenuSel(0); return; }
                    if (bigboxMode === "desc") { setBigboxMode("menu"); setBigboxMenuSel(0); return; }
                    if (bigboxMode === "menu") { setBigboxMode(null); bigboxRef.current = null; return; }
                    if (gachaMode) { setGachaMode(null); gachaRef.current = null; return; }
                    if (altarMode) { setAltarMode(null); altarRef.current = null; return; }
                    if (priestMode) { priestActionsRef.current?.cancel(); return; }
                    if (merchantMode) { setMerchantMode(null); merchantRef.current = null; return; }
                    if (showInv && invMenuSel !== null) { setInvMenuSel(null); return; }
                    if (springMode === "soak") { setSpringMode("menu"); setSpringMenuSel(0); setSpringPage(0); return; }
                    if (springMode) { setSpringMode(null); setSpringMenuSel(0); return; }
                    if (identifyMode) { identifyCancelRef.current?.(); setIdentifyMode(null); setMsgs(prev => [...prev.slice(-80), "やめた。"]); return; }
                    if (mapMode) { setMapMode(null); return; }
                    if (wishMode) { cancelWish(); return; }
                    if (msgLogMode) { setMsgLogMode(false); return; }
                    if (showScores) { setShowScores(false); return; }
                    if (showSettings) { setShowSettings(false); return; }
                    if (showSound) { setShowSound(false); return; }
                    if (showTileEditor) { setShowTileEditor(false); return; }
                    if (showInv) { act("inventory"); return; }
                    if (isAnyModalActive) return;
                    act("inventory");
                  }}
                  color={padAppearance.close.color}
                />
                <AB
                  small
                  label="見"
                  sub="見渡す"
                  onClick={() => {
                    if (lookMode) {
                      setLookMode(null);
                      setMsgs(prev => [...prev.slice(-80), "見渡しを終了した。"]);
                      return;
                    }
                    if (isAnyModalActive) return;
                    const { player: _lp, dungeon: _ld } = sr.current || {};
                    if (_lp && _ld) {
                      setLookMode({ cx: _lp.x, cy: _lp.y });
                      const _initDesc = getLookDesc(_lp.x, _lp.y, _ld);
                      setMsgs(prev => [...prev.slice(-80), `[見渡す] Dパッドで移動、もう一度タップでキャンセル / ${_initDesc}`]);
                    }
                  }}
                  color={lookMode ? "#00e5ff" : (isAnyModalActive ? "#334455" : "#08f")}
                />
              </div> {" "}
              <div style={{ display: "flex", gap: 3 }}>
                <AB
                  label={padAppearance.confirm.label}
                  sub={padAppearance.confirm.sub}
                  onClick={() => {
                    if (debugSpellMode) { dispatchModalKeyDown("z", "KeyZ"); return; }
                    if (nicknameMode) { nicknameActionsRef.current?.confirm(); return; }
                    if (mapMode) return;
                    if (altarMode) {
                      const _foods = (sr.current?.player?.inventory || []).map((it, i) => ({ it, i })).filter(({ it }) => it.type === "food");
                      if (altarMenuSel < _foods.length) doOfferFood(_foods[altarMenuSel].it);
                      else { setAltarMode(null); altarRef.current = null; }
                      return;
                    }
                    if (priestMode) { priestActionsRef.current?.confirm(priestMenuSel); return; }
                    if (merchantMode) {
                      const _merchant = merchantRef.current;
                      const _mshop = sr.current?.dungeon?.merchantShops?.find((entry) => entry.id === _merchant?.merchantShopId);
                      if (merchantMode === "menu") {
                        if (merchantMenuSel === 0) { setMerchantMode("buy"); setMerchantMenuSel(0); }
                        else if (merchantMenuSel === 1) { setMerchantMode("sell"); setMerchantMenuSel(0); }
                        else { setMerchantMode(null); merchantRef.current = null; }
                      } else if (merchantMode === "buy") {
                        if (merchantMenuSel < (_mshop?.stock?.length || 0)) doMerchantBuy(merchantMenuSel);
                        else { setMerchantMode("menu"); setMerchantMenuSel(0); }
                      } else {
                        const _sellable = (sr.current?.player?.inventory || []).map((it, i) => ({ it, i })).filter(({ it }) => it.type !== "gold" && it.type !== "goal" && sr.current.player.weapon !== it && sr.current.player.armor !== it && sr.current.player.arrow !== it && !(sr.current.player.rings || []).includes(it));
                        if (merchantMenuSel < _sellable.length) doMerchantSell(_sellable[merchantMenuSel].i);
                        else { setMerchantMode("menu"); setMerchantMenuSel(0); }
                      }
                      return;
                    }
                    if (spellListMode) { if (spellConfirmRef.current) spellConfirmRef.current(spellMenuSel); return; }
                    if (bigboxMode === "menu") {
                      const _bbk = bigboxRef.current ? "bk:" + bigboxRef.current.kind : null;
                      const _bb = bigboxRef.current;
                      if (bigboxMenuSel === 0 && !(_bb?.contents?.length >= _bb?.capacity)) { setBigboxMode("put"); setBigboxMenuSel(0); setBigboxPage(0); }
                      else if (bigboxMenuSel === 1) { setBigboxMode(null); bigboxRef.current = null; setMsgs(prev => [...prev.slice(-80), "やめた。"]); }
                      else if (bigboxMenuSel === 2) { setBigboxMode("desc"); setBigboxMenuSel(0); }
                      else if (bigboxMenuSel === 3 && _bbk) { setBigboxMode(null); setNicknameMode({ identKey: _bbk }); setNicknameInput(gs?.nicknames?.[_bbk] || ""); }
                      return;
                    }
                    if (bigboxMode === "desc") { setBigboxMode("menu"); setBigboxMenuSel(0); return; }
                    if (gachaMode) {
                      if (gachaMenuSel === 0) doGachaDraw();
                      else { setGachaMode(null); gachaRef.current = null; setMsgs(prev => [...prev.slice(-80), "やめた。"]); }
                      return;
                    }
                    if (shopMode) { shopActionsRef.current?.confirm(shopMenuSel); return; }
                    if (putMode) {
                      const _putInv = sr.current?.player?.inventory || [];
                      if (putMode.action === "take") {
                        const _takePot = putMode.floorPot || _putInv[putMode.potIdx];
                        const _takeItems = _takePot?.contents || [];
                        if (putMode.selectedIdx != null) {
                          const _selTakeItem = _takeItems[putMode.selectedIdx];
                          const _takeActs = getPotItemActions(_selTakeItem, {
                            canUseFn: canUse,
                            useLabelFn: useLabel,
                            ident: sr.current?.ident,
                            player: sr.current?.player,
                          });
                          const _act = _takeActs[Math.min(putMode.actSel ?? 0, Math.max(0, _takeActs.length - 1))];
                          if (_act) execPotItemAction(putMode.selectedIdx, _act.id);
                          return;
                        }
                        const _takeTp = Math.max(1, Math.ceil(_takeItems.length / 10));
                        const _takePg = Math.min(putPage, _takeTp - 1);
                        const _pgTakeItems = _takeItems.slice(_takePg * 10, (_takePg + 1) * 10);
                        const _takeLocal = Math.min(putMenuSel, _pgTakeItems.length);
                        if (_takeLocal >= _pgTakeItems.length) { cancelPutMode(); return; }
                        setPutMode({ ...putMode, selectedIdx: _takePg * 10 + _takeLocal, actSel: 0 });
                        return;
                      }
                      const _floorPutTargets = putMode.floorItem
                        ? getPotInputTargets(sr.current?.player, sr.current?.dungeon)
                        : null;
                      const _putItems = putMode.floorItem
                        ? _floorPutTargets.map((target) => ({ it: target.pot, i: target.potIdx, target }))
                        : [
                            ..._putInv.map((it, i) => ({ it, i })).filter(({ i }) => putMode.floorPot ? true : i !== putMode.potIdx),
                            ...listFloorInventoryEntries(sr.current.dungeon, sr.current.player.x, sr.current.player.y).items
                              .filter(isPotStorableItem)
                              .map((floorItem) => ({ it: floorItem, i: null, floorItem })),
                          ];
                      const _pgItems = _putItems.slice(putPage * 10, (putPage + 1) * 10);
                      const _putLocal = Math.min(putMenuSel, _pgItems.length); /* length = やめる */
                      if (_putLocal >= _pgItems.length) { cancelPutMode(); return; }
                      const _putSel = _pgItems[_putLocal];
                      if (putMode.floorItem && _putSel) _doPutFloorItem(putMode.floorItem, _putSel.target);
                      else if (_putSel?.floorItem) {
                        const _target = putMode.floorPot
                          ? { pot: putMode.floorPot, floorPot: putMode.floorPot, closeAfterPut: false }
                          : { pot: _putInv[putMode.potIdx], potIdx: putMode.potIdx, closeAfterPut: false };
                        _doPutFloorItem(_putSel.floorItem, _target);
                      }
                      else if (_putSel && _putSel.it.type !== "pot") doPutItem(_putSel.i);
                      return;
                    }
                    if (springMode === "menu") {
                      if (springMenuSel === 0) { springDrink(); }
                      else if (springMenuSel === 1) { setSpringMode("soak"); setSpringMenuSel(0); }
                      else { setSpringMode(null); setSpringMenuSel(0); }
                      return;
                    }
                    if (springMode === "soak") {
                      const _spInv2 = sr.current?.player?.inventory || [];
                      const _spTotalPg2 = Math.max(1, Math.ceil(_spInv2.length / 10));
                      const _spCurPg2 = Math.max(0, Math.min(springPage, _spTotalPg2 - 1));
                      const _spPageItemCount2 = Math.max(0, Math.min(10, _spInv2.length - _spCurPg2 * 10));
                      if (springMenuSel >= _spPageItemCount2) {
                        setSpringMode("menu");
                        setSpringMenuSel(0);
                        setSpringPage(0);
                        return;
                      }
                      const _spAbsIdx = _spCurPg2 * 10 + springMenuSel;
                      if (_spInv2[_spAbsIdx]) { springDoSoak(_spAbsIdx); setSpringPage(0); setSpringMenuSel(0); }
                      return;
                    }
                    if (identifyMode) {
                      if (identifyConfirmRef.current) identifyConfirmRef.current();
                      return;
                    }
                    if (showInv) {
                      if (selIdx !== null) {
                        /* 足元ページの場合 */
                        const _dg3 = sr.current?.dungeon;
                        const _p3 = sr.current?.player;
                        const _fl3 = _dg3 && _p3 ? listFloorInventoryEntries(_dg3, _p3.x, _p3.y, {
                          allBcKnown: !!sr.current?.allBcKnown,
                          bbFakeNames: sr.current?.bbFakeNames,
                          ident: sr.current?.ident,
                          identifiedBigboxes: sr.current?.identifiedBigboxes,
                          allowEmbeddedItems: (_p3.wallWalkTurns || 0) > 0 && [T.WALL, T.BWALL].includes(_dg3.map?.[_p3.y]?.[_p3.x]),
                        }) : { items: [], traps: [], all: [] };
                        const _flItems3 = _fl3.items;
                        const _flTraps3 = _fl3.traps;
                        const _flAll3 = _fl3.all;
                        const _invOnlyPg3 = Math.ceil((_p3?.inventory?.length || 0) / 10) || 1;
                        const _isFlPg3 = !registerModeRef.current && _flAll3.length > 0 && invPage === _invOnlyPg3;
                        if (_isFlPg3 && selIdx < _flAll3.length) {
                          const _fle3 = _flAll3[selIdx];
                          const _fRole3 = floorEntryRole(_fle3, _flItems3, _flTraps3);
                          if (invMenuSel !== null) {
                            const _fns3 = [];
                            if (_fRole3 === "trap") {
                              if (!isNonSteppableFloorTrap(_fle3)) {
                                _fns3.push(() => invActRef.current?.floorTrap?.(_fle3));
                              }
                              _fns3.push(() => setShowDesc(d => d === 10000 + selIdx ? null : 10000 + selIdx));
                            } else if (_fRole3 === "stair") {
                              _fns3.push(() => invActRef.current?.floorStair?.(_fle3));
                              _fns3.push(() => setShowDesc(d => d === 10000 + selIdx ? null : 10000 + selIdx));
                            } else if (_fRole3 === "bigbox") {
                              _fns3.push(() => invActRef.current?.floorBigbox?.(_fle3));
                              _fns3.push(() => setShowDesc(d => d === 10000 + selIdx ? null : 10000 + selIdx));
                            } else if (_fRole3 === "spring") {
                              _fns3.push(() => invActRef.current?.floorSpring?.(_fle3));
                              _fns3.push(() => setShowDesc(d => d === 10000 + selIdx ? null : 10000 + selIdx));
                            } else if (_fRole3 === "gacha") {
                              _fns3.push(() => invActRef.current?.floorGacha?.(_fle3));
                              _fns3.push(() => setShowDesc(d => d === 10000 + selIdx ? null : 10000 + selIdx));
                            } else if (_fRole3 === "altar") {
                              _fns3.push(() => invActRef.current?.floorAltar?.(_fle3));
                              _fns3.push(() => setShowDesc(d => d === 10000 + selIdx ? null : 10000 + selIdx));
                            } else if (FLOOR_INFO_ROLES.has(_fRole3)) {
                              _fns3.push(() => setShowDesc(d => d === 10000 + selIdx ? null : 10000 + selIdx));
                            } else {
                              _fns3.push(() => invActRef.current?.floorPickup?.(_fle3));
                              const _isEq3 = ["weapon","armor","arrow","ring"].includes(_fle3.type);
                              const _kInv3 = _isEq3 || _fle3.type === "scroll";
                              if (_fle3.type !== "pot" && _fle3.type !== "goal" && _fle3.shopPrice == null && _fle3._shopId == null && getPotInputTargets(_p3, _dg3).length > 0) {
                                _fns3.push(() => invActRef.current?.floorItemOpenPutMode?.(_fle3));
                              }
                              if (_fle3.type === "pot") {
                                _fns3.push(() => invActRef.current?.floorOpenPutMode?.(_fle3));
                                if (canShowPotTakeAction(_fle3, sr.current?.ident, sr.current?.allBcKnown)) {
                                  _fns3.push(() => invActRef.current?.floorOpenTakeMode?.(_fle3));
                                }
                              }
                              else if (_fle3.type === "marker") _fns3.push(() => invActRef.current?.floorPen?.(_fle3));
                              else if (canUse(_fle3)) _fns3.push(() => invActRef.current?.floorItemAction?.(_fle3, (i3) => invActRef.current?.use?.(i3), !_isEq3, _kInv3));
                              if (_fle3.type === "spellbook") _fns3.push(() => invActRef.current?.floorItemAction?.(_fle3, (i3) => invActRef.current?.readSpellbook?.(i3), true, false));
                              if (_fle3.type === "arrow") _fns3.push(() => invActRef.current?.floorItemAction?.(_fle3, (i3) => invActRef.current?.shoot?.(i3), true, true));
                              if (_fle3.type === "wand") _fns3.push(() => invActRef.current?.floorWaveWand?.(_fle3));
                              if (_fle3.type === "wand") _fns3.push(() => invActRef.current?.floorItemAction?.(_fle3, (i3) => invActRef.current?.breakWand?.(i3), true, false));
                              if (_fle3.type === "pot") _fns3.push(() => invActRef.current?.floorItemAction?.(_fle3, (i3) => invActRef.current?.breakPot?.(i3), true, false));
                              _fns3.push(() => invActRef.current?.floorItemAction?.(_fle3, (i3) => invActRef.current?.throw?.(i3), true, true));
                              _fns3.push(() => setShowDesc(d => d === 10000 + selIdx ? null : 10000 + selIdx));
                            }
                            if (invMenuSel >= 0 && invMenuSel < _fns3.length) { _fns3[invMenuSel](); setInvMenuSel(null); }
                          } else { setInvMenuSel(0); }
                          return;
                        }
                        const _absIdx = invPage * 10 + selIdx;
                        const _invList = sr.current?.player?.inventory || [];
                        const _it = _invList[_absIdx];
                        if (registerModeRef.current && _it) {
                          invActRef.current?.register?.(_absIdx);
                          return;
                        }
                        if (invMenuSel !== null && _it) {
                          /* サブメニュー選択中: 選択中のアクションを実行 */
                          const _CUT = ["potion","food","scroll","weapon","armor","arrow","ring","pot","pen","gold"];
                          const _fns = [];
                          if (_CUT.includes(_it.type)) _fns.push(() => invActRef.current?.use?.(_absIdx));
                          if (canShowPotTakeAction(_it, sr.current?.ident, sr.current?.allBcKnown)) _fns.push(() => invActRef.current?.openTakePot?.({ potIdx: _absIdx }));
                          if (_it.type === "spellbook") _fns.push(() => invActRef.current?.readSpellbook?.(_absIdx));
                          if (_it.type === "arrow") _fns.push(() => invActRef.current?.shoot?.(_absIdx));
                          if (_it.type === "wand") { _fns.push(() => invActRef.current?.wave?.(_absIdx)); _fns.push(() => invActRef.current?.breakWand?.(_absIdx)); }
                          if (_it.type === "marker") _fns.push(() => invActRef.current?.useMarker?.(_absIdx));
                          if (_it.type === "pot") _fns.push(() => invActRef.current?.breakPot?.(_absIdx));
                          if (!_it.noDrop) _fns.push(() => invActRef.current?.drop?.(_absIdx));
                          const _isCursedEquipped = _it.cursed && (
                            sr.current?.player?.weapon === _it || sr.current?.player?.armor === _it || (sr.current?.player?.rings || []).includes(_it)
                          );
                          if (_flItems3.length > 0 && !_isCursedEquipped && !_it.noDrop) {
                            _fns.push(() => invActRef.current?.swap?.(_absIdx));
                          }
                          if (!_isCursedEquipped && !_it.noThrow) _fns.push(() => invActRef.current?.throw?.(_absIdx));
                          _fns.push(() => setShowDesc((p) => (p === _absIdx ? null : _absIdx)));
                          const _nik = getIdentKey(_it);
                          if (_nik && gs?.ident && !gs.ident.has(_nik)) _fns.push(() => { setNicknameMode({ identKey: _nik }); setNicknameInput(gs?.nicknames?.[_nik] || ''); setShowInv(false); setSelIdx(null); setShowDesc(null); setInvMenuSel(null); });
                          if (invMenuSel >= 0 && invMenuSel < _fns.length) { _fns[invMenuSel](); setInvMenuSel(null); }
                        } else if (dropModeRef.current) {
                          doDropItem(_absIdx);
                        } else {
                          setInvMenuSel(0);
                        }
                      }
                    } else {
                      if (isAnyModalActive) return;
                      act("interact");
                    }
                  }}
                  color={padAppearance.confirm.color}
                />
                <AB
                  label={padAppearance.front.label}
                  sub={padAppearance.front.sub}
                  onClick={() => {
                    if (bigboxMode === "put") { bigboxPutItem(bigboxPage * 10 + bigboxMenuSel); return; }
                    if (gachaMode) { setGachaMode(null); gachaRef.current = null; return; }
                    if (altarMode) { setAltarMode(null); altarRef.current = null; return; }
                    if (priestMode) { priestActionsRef.current?.cancel(); return; }
                    if (merchantMode) { setMerchantMode(null); merchantRef.current = null; return; }
                    if (showInv) { if (registerModeRef.current) return; const _nd = !dropModeRef.current; dropModeRef.current = _nd; setDropMode(_nd); return; }
                    if (isAnyModalActive) return;
                    doExamineFront();
                  }}
                  color={padAppearance.front.color}
                />
                <AB
                  label={showInv ? "整" : mapMode ? "閉" : "地図"}
                  sub={showInv ? "整理" : mapMode ? "閉じる" : "マップ"}
                  onClick={() => {
                    if (mapMode) { setMapMode(null); return; }
                    if (showInv) { if (!registerModeRef.current) sortInventory(); return; }
                    if (isAnyModalActive) return;
                    setMapMode(true);
                  }}
                  color={showInv ? "#8f8" : mapMode ? "#9ed0ff" : (isAnyModalActive ? "#334455" : "#6688aa")}
                />
                <AB
                  label="罠"
                  sub="探る"
                  repeat
                  onClick={() => {
                    if (isAnyModalActive) return;
                    const _cur = sr.current;
                    const _step = stepContinuousWaitHold(trapHoldRef.current, {
                      active: true, blocked: false,
                      player: _cur?.player, dungeon: _cur?.dungeon, repeatReady: true,
                    });
                    if (!_step.shouldAct) return;
                    act("search_traps");
                    const _after = sr.current;
                    if (hasNearbyMonster(_after?.player, _after?.dungeon)) {
                      trapHoldRef.current.stopped = true;
                    }
                  }}
                  onRelease={() => stepContinuousWaitHold(trapHoldRef.current, { active: false })}
                  color={isAnyModalActive ? "#334455" : "#fa0"}
                />
              </div>{" "}
              <div style={{ display: "flex", gap: 3 }}>
                <AB
                  label="走"
                  sub={dashMode ? "ON" : "ダッシュ"}
                  onClick={() => {
                    if (isAnyModalActive) return;
                    setDashMode((v) => !v);
                  }}
                  color={isAnyModalActive ? "#334455" : (dashMode ? "#f44" : "#a8f")}
                />
                <AB
                  label="魔"
                  sub="魔法"
                  onClick={() => {
                    if (spellListMode) { setSpellListMode(false); return; }
                    if (isAnyModalActive) return;
                    setSpellListMode(true);
                    setSpellMenuSel(0);
                  }}
                  color={spellListMode ? "#4af" : (isAnyModalActive ? "#334455" : "#60a0e0")}
                />
                <AB
                  label="☰"
                  sub="メニュー"
                  onClick={() => {
                    if (gamepadQuickOpen) { setGamepadQuickOpen(false); return; }
                    if (isAnyModalActive) return;
                    setGamepadQuickOpen(true);
                  }}
                  color={gamepadQuickOpen ? "#f0b040" : (isAnyModalActive ? "#334455" : "#f0b040")}
                />
              </div>{" "}
            </div>
          ) : (
            <div
              style={{
                flex: 1,
                textAlign: "center",
                color: "#f88",
                fontSize: 14,
                lineHeight: "1.5em",
              }}
            >
              {" "}
              <div style={{ fontWeight: "bold", marginBottom: 2 }}>
                {tmL}
              </div>{" "}
              <div style={{ color: "#a66", fontSize: 14 }}>
                {tmI ? dname(tmI) : "?"}
                {tmI?.type === "arrow"
                  ? ` (${tmI.count}${tmI.stone || tmI.magicStone || tmI.iceChunk || tmI.specialProjectile ? "個" : "本"})`
                  : tmI?.type === "wand" && tmI.fullIdent
                    ? ` [${tmI.charges}回]`
                    : ""}
              </div>{" "}
              <button
                onClick={() => {
                  setThrowMode(null);
                  setMsgs((prev) => [...prev.slice(-80), "やめた。"]);
                }}
                style={{
                  marginTop: 6,
                  padding: "5px 16px",
                  background: "#222",
                  color: "#888",
                  border: "1px solid #444",
                  borderRadius: 5,
                  fontSize: 13,
                  cursor: "pointer",
                  touchAction: "manipulation",
                }}
              >
                キャンセル
              </button>{" "}
            </div>
          )}{" "}
        </div>
      )}{" "}
      {!showPad && !throwMode && !springMode && !putMode && !markerMode && !spellListMode && (
        <div
          style={{
            fontSize: 13,
            color: "#7a9acc",
            textAlign: "center",
            marginTop: 2,
          }}
        >
          矢印/テンキー:移動　A+矢印/テンキー:ダッシュ　Shift+矢印2方向:斜め移動　.:待機　Space:マップ　x:所持品(↑↓で選択/Z:使用/X:閉じる)　w:見渡す　c:魔法
          {"<>"}:階段　q:矢を射る　z:アクション　f:足元(拾う/罠/階段/大箱/泉/ガチャ)　t:向き変更
        </div>
      )}{" "}
      {!showPad && throwMode && (
        <div
          style={{
            fontSize: 14,
            color: "#f88",
            textAlign: "center",
            marginTop: 2,
            padding: "4px 0",
            background: "#1a1010",
            border: "1px solid #3a2020",
            borderRadius: 4,
          }}
        >
          <span style={{ fontWeight: "bold" }}>{tmL}</span>
          <span style={{ color: "#a66", marginLeft: 8 }}>
            [{tmI ? dname(tmI) : "?"}
            {tmI?.type === "wand" && tmI.fullIdent ? ` ${tmI.charges}回` : ""}]
          </span>
          <span style={{ color: "#666", marginLeft: 8 }}>
            方向キー — Esc/x:キャンセル
          </span>
        </div>
      )}{" "}
      <TpSelectModal mode={tpSelectMode} setMode={setTpSelectMode} gs={gs} sr={sr} setGs={setGs} setMsgs={setMsgs} endTurn={endTurn} mobile={mobile} />{" "}
      <FloorSelectModal mode={floorSelectMode} setMode={setFloorSelectMode} sr={sr} setGs={setGs} setMsgs={setMsgs} endTurn={endTurn} genDungeon={genDungeon} refreshFOV={refreshFOV} rng={rng} />{" "}
      <PotPutModal mode={putMode} setMode={setPutMode} p={p} gs={gs} putPage={putPage} putMenuSel={putMenuSel} setPutPage={setPutPage} setPutMenuSel={setPutMenuSel} doPutItem={doPutItem} doPutFloorItem={_doPutFloorItem} doTakeFromPot={doTakeFromPot} execPotAction={execPotItemAction} canUse={canUse} useLabel={useLabel} onCancel={cancelPutMode} iLabel={iLabel} dname={dname} mobile={mobile} />{" "}
      <MarkerModal mode={markerMode} setMode={setMarkerMode} sr={sr} menuSel={markerMenuSel} setMenuSel={setMarkerMenuSel} page={markerPage} setPage={setMarkerPage} doMarkerWrite={doMarkerWrite} setMsgs={setMsgs} mobile={mobile} pastIdent={pastIdent} discoveredItems={discoveredItems} />{" "}
      <SpellListModal mode={spellListMode} setMode={setSpellListMode} gs={gs} sr={sr} setGs={setGs} setMsgs={setMsgs} menuSel={spellMenuSel} setMenuSel={setSpellMenuSel} page={spellPage} setPage={setSpellPage} setIdentifyMode={setIdentifyMode} setShowInv={setShowInv} setSelIdx={setSelIdx} setShowDesc={setShowDesc} setThrowMode={setThrowMode} setDebugSpellMode={setDebugSpellMode} endTurn={endTurn} lu={lu} mobile={mobile} spellConfirmRef={spellConfirmRef} />{" "}
      <DebugSpellModal mode={debugSpellMode} setMode={setDebugSpellMode} gs={gs} sr={sr} setGs={setGs} setMsgs={setMsgs} menuSel={debugSpellMenuSel} setMenuSel={setDebugSpellMenuSel} endTurn={endTurn} mobile={mobile} onCancel={() => dispatchModalKeyDown("x", "KeyX")} />
      <SignModal sign={showSign} onClose={() => setShowSign(null)} mobile={mobile} />
      <MiniTipModal tip={miniTip} onClose={closeMiniTip} mobile={mobile} />
      <MsgLogModal show={msgLogMode || (dead && gameOverView === "log") || (showEnding && endingView === "log")} msgs={msgs} scrollTop={msgLogScrollTop} setScrollTop={setMsgLogScrollTop} onClose={() => { if (dead && gameOverView === "log") setGameOverView(null); else if (showEnding && endingView === "log") setEndingView(null); else setMsgLogMode(false); }} mobile={mobile} showPad={showPad} />
      <ShopModal mode={shopMode} setMode={setShopMode} gs={gs} sr={sr} setGs={setGs} setMsgs={setMsgs} menuSel={shopMenuSel} setMenuSel={setShopMenuSel} mobile={mobile} shopActionsRef={shopActionsRef} showPad={showPad} />
      <BigboxModal mode={bigboxMode} setMode={setBigboxMode} gs={gs} setMsgs={setMsgs} bigboxRef={bigboxRef} page={bigboxPage} setPage={setBigboxPage} menuSel={bigboxMenuSel} setMenuSel={setBigboxMenuSel} bigboxPutItem={bigboxPutItem} iLabel={iLabel} mobile={mobile} setNicknameMode={setNicknameMode} setNicknameInput={setNicknameInput} showPad={showPad} />
      <GachaModal mode={gachaMode} setMode={setGachaMode} gs={gs} gachaRef={gachaRef} menuSel={gachaMenuSel} setMenuSel={setGachaMenuSel} onDraw={doGachaDraw} mobile={mobile} />
      <AltarModal mode={altarMode} setMode={setAltarMode} p={p} menuSel={altarMenuSel} setMenuSel={setAltarMenuSel} onOffer={doOfferFood} mobile={mobile} dname={dnameRef} />
      <PriestModal mode={priestMode} setMode={setPriestMode} gs={gs} priestRef={priestRef} actionsRef={priestActionsRef} menuSel={priestMenuSel} setMenuSel={setPriestMenuSel} onService={doPriestServiceProxy} mobile={mobile} dname={dnameRef} />
      <MerchantModal mode={merchantMode} setMode={setMerchantMode} gs={gs} merchantRef={merchantRef} menuSel={merchantMenuSel} setMenuSel={setMerchantMenuSel} onBuy={doMerchantBuy} onSell={doMerchantSell} mobile={mobile} dname={dnameRef} />
      <IdentifyModal mode={identifyMode} setMode={setIdentifyMode} gs={gs} sr={sr} setGs={setGs} setMsgs={setMsgs} endTurn={endTurn} iLabel={iLabel} mobile={mobile} identifyConfirmRef={identifyConfirmRef} identifyCancelRef={identifyCancelRef} lu={lu} />
      <NicknameModal mode={nicknameMode} setMode={setNicknameMode} input={nicknameInput} setInput={setNicknameInput} gs={gs} sr={sr} setGs={setGs} mobile={mobile} nicknameActionsRef={nicknameActionsRef} />
      <SpringModal mode={springMode} setMode={setSpringMode} gs={gs} menuSel={springMenuSel} setMenuSel={setSpringMenuSel} page={springPage} setPage={setSpringPage} springDrink={springDrink} springDoSoak={springDoSoak} iLabel={iLabel} mobile={mobile} showPad={showPad} />{" "}
      <WishModal mode={wishMode} setMode={setWishMode} onConfirm={confirmWish} onCancel={cancelWish} mobile={mobile} gs={gs} />{" "}
      <InventoryModal show={showInv} p={p} gs={gs} mobile={mobile} registerMode={registerMode} doRegisterItem={doRegisterItem} dropMode={dropMode} dropModeRef={dropModeRef} invPage={invPage} selIdx={selIdx} showDesc={showDesc} invMenuSel={invMenuSel} setShowInv={setShowInv} setDropMode={setDropMode} setSelIdx={setSelIdx} setShowDesc={setShowDesc} setInvPage={setInvPage} setInvMenuSel={setInvMenuSel} setNicknameMode={setNicknameMode} setNicknameInput={setNicknameInput} sortInventory={sortInventory} canUse={canUse} useLabel={useLabel} iLabel={iLabel} doUseItem={doUseItem} doReadSpellbook={doReadSpellbook} doShoot={doShoot} doWaveWand={doWaveWand} doBreakWand={doBreakWand} doUseMarker={doUseMarker} doOpenTakePot={doOpenTakePot} doBreakPot={doBreakPot} doDropItem={doDropItem} doSwapItem={doSwapItem} doThrow={doThrow} containerRef={ref} doFloorPickup={_doFloorPickup} doFloorTrap={_doFloorTrap} doFloorStair={_doFloorStair} doFloorBigbox={_doFloorBigbox} doFloorSpring={_doFloorSpring} doFloorGacha={_doFloorGacha} doFloorAltar={_doFloorAltar} doFloorItemAction={_doFloorItemAction} doFloorOpenPutMode={_doFloorOpenPutMode} doFloorItemOpenPutMode={_doFloorItemOpenPutMode} doFloorPen={_doFloorPen} doFloorWaveWand={_doFloorWaveWand} />{" "}
      <GameOverModal
        dead={dead && !gameOverView}
        p={p}
        gameOverSel={gameOverSel}
        setShowScores={setShowScores}
        init={init}
        mobile={mobile}
        portraitSrc={gameOverPortrait}
        onViewMap={() => { setShowScores(false); setGameOverView("map"); }}
        onViewInventory={() => { setShowScores(false); setGameOverView("inventory"); gameOverInventoryRef.current = null; }}
        onViewMsgLog={() => { setShowScores(false); setGameOverView("log"); setMsgLogScrollTop(Math.max(0, msgs.length - 20)); }}
        onReturnToHub={onReturnToHub && gameOverResult ? () => onReturnToHub(gameOverResult) : undefined}
      />
      <GameOverMapView show={dead && gameOverView === "map"} onReopen={() => setGameOverView(null)} mobile={mobile} />
      <GameOverInventoryModal show={dead && gameOverView === "inventory"} p={p} mobile={mobile} iLabel={iLabel} inventoryRef={gameOverInventoryRef} onReopen={() => setGameOverView(null)} />
      <EndingModal
        show={showEnding && !endingView}
        p={p}
        endingResult={endingResult}
        clearPortrait={endingPortrait}
        endingSel={endingSel}
        setShowScores={setShowScores}
        mobile={mobile}
        onViewMap={() => { setShowScores(false); setEndingView("map"); }}
        onViewInventory={() => { setShowScores(false); setEndingView("inventory"); gameOverInventoryRef.current = null; }}
        onViewMsgLog={() => { setShowScores(false); setEndingView("log"); setMsgLogScrollTop(Math.max(0, msgs.length - 20)); }}
        onDismiss={performEndingDismiss}
      />
      <GameOverMapView show={showEnding && endingView === "map"} onReopen={() => setEndingView(null)} mobile={mobile} resultLabel="クリア時" returnLabel="クリア画面" />
      <GameOverInventoryModal show={showEnding && endingView === "inventory"} p={p} mobile={mobile} iLabel={iLabel} inventoryRef={gameOverInventoryRef} onReopen={() => setEndingView(null)} resultLabel="クリア時" returnLabel="クリア画面" />
      <ScoresModal show={showScores} setShow={setShowScores} mobile={mobile} dungeonType={gameOverResult?.dungeonType || endingResult?.dungeonType || sr.current?.dungeonType || dungeonConfig?.dungeonType || "beginner"} />
      <SidebarPanel mobile={mobile} landscape={landscape} portraitSrc={portraitSrc} showPortrait={currentTileset === "mon1"} loadPortrait={loadPortrait} clearPortrait={clearPortrait} setShowScores={setShowScores} setShowSettings={setShowSettings} setShowSound={setShowSound} isAnyModalActive={isAnyModalActive} />
      <TileEditorModal show={showTileEditor} setShow={setShowTileEditor} loadCustomTile={loadCustomTile} clearCustomTile={clearCustomTile} setCtLoaded={setCtLoaded} loadTileset={loadTileset} currentTileset={currentTileset} />
      <SettingsModal show={showSettings} setShow={setShowSettings} loadPortrait={loadPortrait} clearPortrait={clearPortrait} portraitSrc={portraitSrc} loadTileset={loadTileset} currentTileset={currentTileset} desktopVW={desktopVW} setDesktopVW={(v) => { setDesktopVW(v); writePreference('roguelike_desktop_vw', v); }} mobile={mobile} setShowSound={setShowSound} />
      <SoundModal isOpen={showSound} onClose={() => setShowSound(false)} gameState={gs} scene={{ gameOver: dead, gameClear: showEnding }} />
      <ExitHubConfirmModal show={exitHubConfirm} sel={exitHubSel} setSel={setExitHubSel}
        onConfirm={performExitToHub}
        onCancel={() => setExitHubConfirm(false)}
        mobile={mobile} />
      <GamepadQuickMenu
        open={gamepadQuickOpen}
        sel={gamepadQuickSel}
        onSelect={runQuickAction}
        onClose={() => setGamepadQuickOpen(false)}
        dungeonLabel={dungeonScoreLabel(sr.current?.dungeonType || dungeonConfig?.dungeonType || "beginner")}
        noCarry={!isCarryInRun(dungeonConfig)}
        level={p.level}
        exp={p.exp}
        nextExp={p.nextExp}
        totalExp={playerTotalExp(p)}
      />
      <GamepadControlsGuide open={gamepadControlsOpen} onClose={() => setGamepadControlsOpen(false)} />
      <GamepadLtHint show={gamepadLtHeld} />
    </div>
  );
}
