import { findBigboxDuplicatePosition } from "./floorObjectPlacement.js";
import { applyEquipmentUpgradeScroll, applyEquipmentForgeScroll } from "./equipmentScrollEffects.js";
import { monsterOccupiesCell } from "./monsterGeometry.js";
import { setPlayerItemProperties, unequipPlayerItem } from "./equipmentEffects.js";
import { claimModalConfirmation, cancelModalConfirmation, consumeModalScroll } from "./modalConfirmation.js";
import { getRemovableForgeAbilityIds } from "./forgeAbilityRules.js";
import { useCallback, useEffect, useRef } from "react";
import { suspendFloor, resumeFloor } from "./floorAbsence.js";
import { synchronizeFloorArrival } from "./floorArrival.js";
import { MW, MH, T, rng, uid, refreshFOV, getShops, getVisitedFloors, playerFloorTeleportDest, resolveBlessedTeleportSelection } from "./utils.js";
import { itemDisplayName } from "./render.js";
import {
  makeFreshDuplicate, makeScrollTransformedItem, maybeDisguiseGeneratedItem, markHitokuibakoSafe, ITEMS, SPELLBOOKS, SPELLS, WANDS, POTS, BB_TYPES,
  WEAPON_ABILITIES, ARMOR_ABILITIES,
  itemPrice, formatSoldItemMessage, bigboxSellValue, placeItemAt, applySpellEffect, inMagicSealRoom,
  getIdentKey, isBcInstanceType, randPotCapacity, gemSellPrice,
  extractPotContents, scatterPotContents, reducePotCapacity, isPotStorableItem, getPotInputTargets, canShowPotTakeAction,
  declareFloorExitTheft, releaseConfinedMonstersFromPot, identifyHitokuibakoItem, revealHitokuibakoOnItemChange,
} from "./items.js";
import { prepareLastFloor } from "./dungeon.js";
import { getDiscoveries, trackBigbox, trackItem } from "./DiscoveryTracker.js";
import { isKeyUp, isKeyDown, isKeyLeft, isKeyRight, getDigitNumber, isDashModifierKey } from "./inputKeys.js";
import { listFloorInventoryEntries, floorEntryRole, FLOOR_INFO_ROLES, floorUseLabel, isNonSteppableFloorTrap } from "./floorInventory.js";
import { pushPlayerTeleportAnim } from "./animEvents.js";
import { isScrollTargetCandidate } from "./scrollTargetRules.js";
import { isBigboxKindIdentified, markBigboxKindIdentified, clearBigboxKindIdentified } from "./GameHelpers.js";
import { isDebugItemGetEffect } from "./debugSpellRules.js";
import { cycleFaceAdjacentEnemy } from "./faceAdjacent.js";
import { unlockAudio, triggerSE } from "./soundEvents.js";
import { QUICK_MENU_ITEMS, hasNearbyMonster, createWaitHoldState, stepContinuousWaitHold } from "./gamepadInput.js";
import { getPotItemActions } from "./potActionRules.js";
/** KeyboardEvent.DOM_KEY_LOCATION_NUMPAD */
const LOC_NUMPAD = 3;

/** window 上の単一 keydown/keyup（HMR で多重登録されても差し替え） */
const ROGUE_KD = "__rogueKeydownV2";
const ROGUE_KU = "__rogueKeyupV2";

/** テンキー由来か（NumLock OFF で key が Arrow* になっても code/location で判定） */
function isNumpadEvent(e) {
  return e.location === LOC_NUMPAD || !!(e.code && e.code.startsWith("Numpad"));
}

/**
 * テンキー1押しで OS/ブラウザが Numpad* と Arrow* の別コードで重複 keydown を飛ばす場合だけ除外する。
 * 同じ物理キーを素早く押し直した通常入力は、別の行動として通す。
 */
let _dirGateT = 0;
let _dirGateFamily = "";
let _dirGateCode = "";
let _dirGateWasNumpad = false;

function directionFamily(e) {
  const c = e.code || "";
  const k = (e.key || "").toLowerCase();
  if (c === "Numpad8" || k === "arrowup") return "up";
  if (c === "Numpad2" || k === "arrowdown") return "down";
  if (c === "Numpad4" || k === "arrowleft") return "left";
  if (c === "Numpad6" || k === "arrowright") return "right";
  if (c === "Numpad7") return "upleft";
  if (c === "Numpad9") return "upright";
  if (c === "Numpad1") return "downleft";
  if (c === "Numpad3") return "downright";
  if (c === "Numpad5") return "wait";
  return null;
}

/** @returns {boolean} true = このイベントは捨てる */
function isDuplicateDirectionEvent(e) {
  const fam = directionFamily(e);
  if (!fam) return false;
  const now = performance.now();
  const code = e.code || "";
  const isNumpad = isNumpadEvent(e);
  /* 押しっぱなしの key repeat は歩行用に通す（極端な連打だけ間引き） */
  if (e.repeat) {
    if (now - _dirGateT < 50) return true;
    _dirGateFamily = fam;
    _dirGateT = now;
    _dirGateCode = code;
    _dirGateWasNumpad = isNumpad;
    return false;
  }
  /* Numpad由来とArrow由来でコードが異なる連続イベントだけ重複として捨てる。 */
  if (fam === _dirGateFamily && now - _dirGateT < 150 && code !== _dirGateCode &&
      (isNumpad || _dirGateWasNumpad)) {
    /* 3連以上の別コード重複も同じバーストとして閉じる */
    _dirGateT = now;
    _dirGateCode = code;
    _dirGateWasNumpad ||= isNumpad;
    return true;
  }
  _dirGateFamily = fam;
  _dirGateT = now;
  _dirGateCode = code;
  _dirGateWasNumpad = isNumpad;
  return false;
}

/**
 * 押しっぱなし（e.repeat === true）による高速連続開閉（点滅）や誤爆を防止すべきキーかどうか。
 * - x: インベントリ開閉、キャンセル、閉じる
 * - c: 魔法一覧トグル開閉
 * - i: インベントリ開閉
 * - m: メッセージログ画面開閉
 * - v: クイックメニュー開閉
 * - 0 / Numpad0: 設定画面開閉
 * - escape: キャンセル・閉じる
 *
 * ※ s（足踏み・罠探索）や z（攻撃・調べる）、移動キー（Arrow / Numpad）は
 *    長押しによる連続実行が必要なため、ここには含めない。
 */
function isRepeatBlockedKey(e) {
  if (!e || !e.repeat) return false;
  const target = e.target;
  if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) {
    return false;
  }
  const k = (e.key || "").toLowerCase();
  return k === "x" || k === "c" || k === "i" || k === "m" || k === "v" || k === "0" || e.code === "Numpad0" || k === "escape";
}

/* テスト用に export */
export { isDuplicateDirectionEvent, directionFamily, isRepeatBlockedKey };

export function useKeyHandler({
  // refs
  sr, shiftRef, aRef, keyboardShiftRef = null, keyboardDashRef = null, arrowHeldRef, execRef, invActRef, doMarkerWriteRef, bigboxRef, gachaRef, gachaDrawRef, altarRef, priestActionsRef, merchantRef, dropModeRef, revealModeRef, shopModeRef, shopActionsRef, identifyConfirmRef, identifyCancelRef, gameOverInventoryRef,
  // state values
  gs, dead, showEnding, showScores, showSound = false, showSettings = false, showTileEditor = false,
  gamepadQuickOpen = false, gamepadQuickSel = 0, gamepadControlsOpen = false,
  gameOverSel, gameOverView, endingSel = 0, endingView,
  facingMode,
  modalState = {},
  invState = {},
  msgLogMode, msgLogScrollTop, msgsRef,
  showSign, miniTip,
  exitHubConfirm, exitHubSel,
  gameOverCanReturn, performGameOverReturnToHub, onDismissEnding,
  // state setters
  setGs, setMsgs, setGameOverSel, setGameOverView, setEndingSel, setEndingView, setShowScores, setShowSound,
  setShowSettings, setGamepadQuickOpen, setGamepadQuickSel, runQuickAction, setGamepadControlsOpen,
  setFacingMode,
  setMsgLogMode, setMsgLogScrollTop,
  setShowSign, closeMiniTip,
  setExitHubConfirm, setExitHubSel, performExitToHub,
  // callbacks
  init, act, doDash, doExamineFront, endTurn, springDrink, springDoSoak,
  bigboxPutItem, sortInventory, getLookDesc, lu, doOfferFood, doMerchantBuy, doMerchantSell,
  pastIdent = [], discoveredItems = {},
  // legacy fallback
  ...legacyArgs
}) {
  const {
    showInv = legacyArgs.showInv,
    selIdx = legacyArgs.selIdx,
    invPage = legacyArgs.invPage,
    invMenuSel = legacyArgs.invMenuSel,
    showDesc = legacyArgs.showDesc,
    throwMode = legacyArgs.throwMode,
    dropMode = legacyArgs.dropMode,
    registerMode = legacyArgs.registerMode,
    setShowInv = legacyArgs.setShowInv,
    setSelIdx = legacyArgs.setSelIdx,
    setInvPage = legacyArgs.setInvPage,
    setInvMenuSel = legacyArgs.setInvMenuSel,
    setShowDesc = legacyArgs.setShowDesc,
    setThrowMode = legacyArgs.setThrowMode,
    setDropMode = legacyArgs.setDropMode,
    setRegisterMode = legacyArgs.setRegisterMode,
  } = invState;
  const {
    modal, dispatchModal,
    springMode = legacyArgs.springMode, springMenuSel = legacyArgs.springMenuSel ?? 0, springPage = legacyArgs.springPage ?? 0,
    wishMode = legacyArgs.wishMode, putMode = legacyArgs.putMode, putMenuSel = legacyArgs.putMenuSel ?? 0, putPage = legacyArgs.putPage ?? 0,
    markerMode = legacyArgs.markerMode, markerMenuSel = legacyArgs.markerMenuSel ?? 0, markerPage = legacyArgs.markerPage ?? 0,
    spellListMode = legacyArgs.spellListMode, spellMenuSel = legacyArgs.spellMenuSel ?? 0, spellPage = legacyArgs.spellPage ?? 0,
    shopMode = legacyArgs.shopMode, shopMenuSel = legacyArgs.shopMenuSel ?? 0,
    bigboxMode = legacyArgs.bigboxMode, bigboxMenuSel = legacyArgs.bigboxMenuSel ?? 0, bigboxPage = legacyArgs.bigboxPage ?? 0,
    gachaMode = legacyArgs.gachaMode, gachaMenuSel = legacyArgs.gachaMenuSel ?? 0,
    altarMode = legacyArgs.altarMode, altarMenuSel = legacyArgs.altarMenuSel ?? 0,
    priestMode = legacyArgs.priestMode, priestMenuSel = legacyArgs.priestMenuSel ?? 0,
    merchantMode = legacyArgs.merchantMode, merchantMenuSel = legacyArgs.merchantMenuSel ?? 0,
    nicknameMode = legacyArgs.nicknameMode, identifyMode = legacyArgs.identifyMode, revealMode = legacyArgs.revealMode,
    tpSelectMode = legacyArgs.tpSelectMode, floorSelectMode = legacyArgs.floorSelectMode, lookMode = legacyArgs.lookMode,
    mapMode = legacyArgs.mapMode, debugSpellMode = legacyArgs.debugSpellMode, debugSpellMenuSel = legacyArgs.debugSpellMenuSel ?? 0,
    // setters
    setFloorSelectMode = legacyArgs.setFloorSelectMode, setTpSelectMode = legacyArgs.setTpSelectMode,
    setLookMode = legacyArgs.setLookMode, setMapMode = legacyArgs.setMapMode,
    setNicknameMode = legacyArgs.setNicknameMode, setNicknameInput = legacyArgs.setNicknameInput,
    setSpringMode = legacyArgs.setSpringMode, setSpringMenuSel = legacyArgs.setSpringMenuSel, setSpringPage = legacyArgs.setSpringPage,
    setPutMode = legacyArgs.setPutMode, setPutMenuSel = legacyArgs.setPutMenuSel, setPutPage = legacyArgs.setPutPage,
    setMarkerMode = legacyArgs.setMarkerMode, setMarkerMenuSel = legacyArgs.setMarkerMenuSel, setMarkerPage = legacyArgs.setMarkerPage,
    setSpellListMode = legacyArgs.setSpellListMode, setSpellMenuSel = legacyArgs.setSpellMenuSel, setSpellPage = legacyArgs.setSpellPage,
    setShopMode = legacyArgs.setShopMode, setShopMenuSel = legacyArgs.setShopMenuSel,
    setBigboxMode = legacyArgs.setBigboxMode, setBigboxMenuSel = legacyArgs.setBigboxMenuSel, setBigboxPage = legacyArgs.setBigboxPage,
    setGachaMode = legacyArgs.setGachaMode, setGachaMenuSel = legacyArgs.setGachaMenuSel,
    setAltarMode = legacyArgs.setAltarMode, setAltarMenuSel = legacyArgs.setAltarMenuSel,
    setPriestMenuSel = legacyArgs.setPriestMenuSel,
    setMerchantMode = legacyArgs.setMerchantMode, setMerchantMenuSel = legacyArgs.setMerchantMenuSel,
    setIdentifyMode = legacyArgs.setIdentifyMode, setRevealMode = legacyArgs.setRevealMode,
    setDebugSpellMode = legacyArgs.setDebugSpellMode, setDebugSpellMenuSel = legacyArgs.setDebugSpellMenuSel,
  } = modalState;
  /* handleKey を ref 経由で呼び、listener を1本に固定 */
  const handleKeyRef = useRef(null);
  const handleKeyUpRef = useRef(null);
  const tHeldRef = useRef(false);
  const tUsedDirRef = useRef(false);
  const tFacedEnemyRef = useRef(false);
  const waitHoldRef = useRef({ key: null, state: createWaitHoldState() });

  const runWaitHoldAction = useCallback((waitKey, actionType, e) => {
    if (!e?.repeat) {
      waitHoldRef.current = { key: waitKey, state: createWaitHoldState() };
    } else if (waitHoldRef.current.key !== waitKey) {
      waitHoldRef.current = { key: waitKey, state: { held: true, stopped: false } };
    }
    const current = sr?.current;
    const step = stepContinuousWaitHold(waitHoldRef.current.state, {
      active: true,
      blocked: false,
      player: current?.player,
      dungeon: current?.dungeon,
      repeatReady: true,
    });
    if (!step.shouldAct) return false;
    act(actionType);
    const after = sr?.current;
    if (hasNearbyMonster(after?.player, after?.dungeon)) {
      waitHoldRef.current.state.stopped = true;
    }
    return true;
  }, [act, sr]);

  const canUse = (it) =>
    ["potion", "food", "scroll", "weapon", "armor", "arrow", "ring", "pot", "pen", "gold"].includes(it.type);
  const useLabel = (it) => {
    const _p = gs?.player;
    if (it.type === "weapon") return _p?.weapon === it ? "外す" : "装備";
    if (it.type === "armor")  return _p?.armor  === it ? "外す" : "装備";
    if (it.type === "arrow")  return _p?.arrow  === it ? "外す" : "装備";
    if (it.type === "ring")   return (_p?.rings || []).includes(it) ? "外す" : "装備";
    if (it.type === "food") return "食べる";
    if (it.type === "scroll") return "読む";
    if (it.type === "pen") return "描く";
    if (it.type === "pot") return "入れる";
    return "使う";
  };
  const handleDialogModalKey = (e) => {
    const k = (e.key || "").toLowerCase();
    if (!revealMode && !nicknameMode && !identifyMode && !putMode && !markerMode &&
        !spellListMode && !debugSpellMode && !shopMode && !merchantMode && !altarMode && !priestMode &&
        !bigboxMode && !gachaMode && !wishMode && !springMode) {
      return false;
    }
      if (revealMode) {
        /* 何かキーで続きのメッセージを表示。この入力はメッセージ送り専用（同キーでの移動・行動はしない） */
        if (revealModeRef?.current) {
          if (revealMode.pendingMsgs.length) setMsgs(prev => [...prev.slice(-80), ...revealMode.pendingMsgs]);
          setRevealMode(null);
          revealModeRef.current = null;
        }
        e.preventDefault();
        return;
      }
      /* ※ ダンジョン移動（テンキー含む）は全モーダル処理の「後」で行う。
         ここでテンキーを return すると魔法欄・識別など後続モーダルが操作不能になる */
      if (nicknameMode) {
        // input要素がフォーカスを持つのでキー入力はinputが処理する。ESCのみ対応
        if (k === "escape") {
          e.preventDefault();
          if (nicknameMode.kind === "catalog" && nicknameMode.category) {
            setNicknameMode({ kind: "catalog" });
          } else if (nicknameMode.fromCatalog || nicknameMode.returnToCatalog) {
            setNicknameMode({ kind: "catalog", category: nicknameMode.catalogCategory, page: nicknameMode.catalogPage || 0 });
          } else {
            setNicknameMode(null);
          }
        }
        return;
      }
      if (identifyMode) {
        e.preventDefault();
        if (!sr.current) return;
        const _p_id = sr.current.player;
        const _isBCMode = identifyMode.mode === 'bless' || identifyMode.mode === 'curse';
        const _isForgeRemovalMode = identifyMode.mode === 'forge_remove_ability';
        const _forgeTarget = _isForgeRemovalMode ? _p_id.inventory[identifyMode.abilityTargetIndex] : null;
        const _forgeDefs = _forgeTarget?.type === "weapon" ? WEAPON_ABILITIES : ARMOR_ABILITIES;
        const _filt_id = _isForgeRemovalMode
          ? (identifyMode.abilityIds || []).map((id, i) => {
            const ability = _forgeDefs.find((entry) => entry.id === id);
            return { it: { _isForgeAbility: true, abilityId: id, name: ability?.name || id, desc: ability?.desc || "" }, i };
          })
          : _p_id.inventory
            .map((_it, _i) => ({ it: _it, i: _i }))
            .filter(({ it, i }) => isScrollTargetCandidate(identifyMode, it, i, sr.current.ident));
        const _dg_id = sr.current.dungeon;
        const _footBb_id = (identifyMode.bbFootId != null ? _dg_id?.bigboxes?.find(b => b.id != null && String(b.id) === String(identifyMode.bbFootId)) : null)
          || _dg_id?.bigboxes?.find(b => b.x === _p_id.x && b.y === _p_id.y);
        const _bbUnidentifyOk_id = identifyMode.mode !== 'unidentify' || identifyMode.wasUnknown || isBigboxKindIdentified(_footBb_id, sr.current) || !!_footBb_id?.revealed;
        const _bbIdentifyOk_id = identifyMode.mode !== 'identify' || identifyMode.showAll || identifyMode.wasUnknown || !isBigboxKindIdentified(_footBb_id, sr.current);
        const _bbOk_id = !!(_footBb_id && !_isBCMode && !_isForgeRemovalMode && identifyMode.mode !== 'forge_item' && _bbIdentifyOk_id && _bbUnidentifyOk_id);
        const _footBbName_id = _footBb_id ? (isBigboxKindIdentified(_footBb_id, sr.current) ? _footBb_id.name : (sr.current.bbFakeNames?.[_footBb_id.kind] || "謎の大箱")) : null;
        const _allList_id = [...(_bbOk_id ? [{ it: { _isBbTarget: true, _bbId: _footBb_id.id, name: `${_footBbName_id}（足元の大箱）` }, i: -1 }] : []), ..._filt_id];
        const _len_id = _allList_id.length;
        const _idPage    = identifyMode.page || 0;
        const _idTotalPg = Math.max(1, Math.ceil(_len_id / 10));
        const _idPageItems = _allList_id.slice(_idPage * 10, (_idPage + 1) * 10);
        const _idPageLen   = _idPageItems.length;
        const _isUp_id    = isKeyUp(e);
        const _isDown_id  = isKeyDown(e);
        const _isLeft_id  = isKeyLeft(e);
        const _isRight_id = isKeyRight(e);
        if (_isUp_id || _isDown_id) {
          if (_idPageLen > 0) setIdentifyMode({ ...identifyMode, sel: ((identifyMode.sel || 0) + (_isDown_id ? 1 : -1) + _idPageLen) % _idPageLen });
          return;
        }
        if (_isLeft_id || _isRight_id) {
          if (_idTotalPg > 1) setIdentifyMode({ ...identifyMode, page: ((_idPage + (_isRight_id ? 1 : -1)) + _idTotalPg) % _idTotalPg, sel: 0 });
          return;
        }
        if (k === "escape" || k === "x") {
          cancelModalConfirmation(identifyMode);
          identifyCancelRef?.current?.();
          setIdentifyMode(null);
          setMsgs((prev) => [...prev.slice(-80), "やめた。"]);
          return;
        }
        if ((k === "enter" || k === "z") && _idPageLen > 0) {
          const _curSel_id = Math.min(identifyMode.sel || 0, _idPageLen - 1);
          const { it: _selIt, i: _selIndex } = _idPageItems[_curSel_id];
          if (_isForgeRemovalMode) {
            identifyConfirmRef?.current?.(_curSel_id);
            return;
          }
          if (!claimModalConfirmation(identifyMode, _p_id)) return;
          if (identifyMode.mode === 'forge_item' && identifyMode.cursed && (_selIt.type === "weapon" || _selIt.type === "armor")) {
            const _abilityIds = getRemovableForgeAbilityIds(_selIt);
            if (_abilityIds.length > 0) {
              setIdentifyMode({ ...identifyMode, mode: 'forge_remove_ability', abilityTargetIndex: _selIndex, abilityIds: _abilityIds, sel: 0, page: 0 });
              setMsgs((prev) => [...prev.slice(-80), "装備から消す能力を選んでください。【呪】"]);
              return;
            }
          }
          /* ===== 大箱ターゲット処理 ===== */
          if (_selIt._isBbTarget) {
            const _bb = (_dg_id?.bigboxes?.find(b => _selIt._bbId != null && String(b.id) === String(_selIt._bbId)))
              || _dg_id?.bigboxes?.find(b => b.x === _p_id.x && b.y === _p_id.y);
            let _bbMsg = "";
            const _bbEffectMsgs = [];
            if (_bb) {
              const _bbT = BB_TYPES.find(t => t.kind === _bb.kind);
              const _bbDN = (isBigboxKindIdentified(_bb, sr.current) || (identifyMode.mode === "identify" && !identifyMode.cursed))
                ? _bb.name : (sr.current.bbFakeNames?.[_bb.kind] || "謎の大箱");
              /* 大箱が消える・壊れる効果では、保持中のモンスターは壊れた時と同じく放出する */
              const _releaseBbConfined = () => {
                if (_bb.confinedMonsters?.length) {
                  releaseConfinedMonstersFromPot(_bb, sr.current.dungeon, _bb.x, _bb.y, sr.current.player, _bbEffectMsgs);
                }
              };
              if (identifyMode.mode === 'identify') {
                if (identifyMode.cursed) {
                  if (isBigboxKindIdentified(_bb, sr.current)) {
                    clearBigboxKindIdentified(sr.current, _bb);
                    _bb.revealed = false;
                    _bbMsg = `識別の巻物は呪われていた！【呪】大箱「${_bbDN}」の識別が失われた...`;
                  } else {
                    _bbMsg = `識別の巻物は呪われていた！【呪】${_bbDN}には効果がなかった。`;
                  }
                } else {
                  markBigboxKindIdentified(sr.current, _bb); _bb.revealed = true; trackBigbox(_bb);
                  _bbMsg = `大箱「${_bbDN}」の正体が明らかになった！`;
                }
              } else if (identifyMode.mode === 'unidentify') {
                clearBigboxKindIdentified(sr.current, _bb);
                _bb.revealed = false;
                _bbMsg = `大箱「${_bbDN}」の識別が失われた...【呪】`;
              } else if (identifyMode.mode === 'duplicate') {
                if (identifyMode.cursed) {
                  _releaseBbConfined();
                  sr.current.dungeon.bigboxes = sr.current.dungeon.bigboxes.filter(b => b.id !== _bb.id);
                  _bbMsg = `${_bbDN}が消えてしまった！【呪】`;
                } else {
                  const _duplicateSpot = findBigboxDuplicatePosition(_dg_id, _bb, sr.current.player);
                  if (_duplicateSpot) {
                    const { x: _nx, y: _ny } = _duplicateSpot;
                    const _newBb = { id: uid(), x: _nx, y: _ny, tile: _bb.tile, kind: _bb.kind, name: _bb.name, capacity: _bbT?.cap() ?? _bb.capacity, contents: [], revealed: !!identifyMode.blessed || isBigboxKindIdentified(_bb, sr.current) };
                    if (identifyMode.blessed) { markBigboxKindIdentified(sr.current, _newBb); trackBigbox(_newBb); }
                    _dg_id.bigboxes.push(_newBb);
                    _bbMsg = identifyMode.blessed ? `祝福された${_bbDN}が隣に現れた！【祝】` : `${_bbDN}の複製が隣に現れた！`;
                  } else {
                    _bbMsg = "複製する場所がなかった。";
                  }
                }
              } else if (identifyMode.mode === 'sell_item') {
                const _earnedG = bigboxSellValue(_bb, _bbT, { blessed: identifyMode.blessed, cursed: identifyMode.cursed });
                sr.current.player.gold = (sr.current.player.gold || 0) + _earnedG;
                _releaseBbConfined();
                sr.current.dungeon.bigboxes = sr.current.dungeon.bigboxes.filter(b => b.id !== _bb.id);
                _bbMsg = identifyMode.blessed ? `${_bbDN}を${_earnedG}Gで換金した！（2倍）【祝】`
                       : identifyMode.cursed  ? `${_bbDN}を${_earnedG}Gで換金した…（半額）【呪】`
                                              : `${_bbDN}を${_earnedG}Gで換金した！`;
              } else if (identifyMode.mode === 'transform_item') {
                const _otherBbs = BB_TYPES.filter(t => t.kind !== _bb.kind);
                const _newBbT = _otherBbs[Math.floor(Math.random() * _otherBbs.length)];
                if (_newBbT) {
                  const _oldBbName = isBigboxKindIdentified(_bb, sr.current) ? _bb.name : (sr.current.bbFakeNames?.[_bb.kind] || "謎の大箱");
                  _bb.kind = _newBbT.kind; _bb.name = _newBbT.name; _bb.capacity = _newBbT.cap(); _bb.contents = []; _bb.revealed = !!identifyMode.blessed || isBigboxKindIdentified(_bb, sr.current);
                  if (identifyMode.blessed) markBigboxKindIdentified(sr.current, _bb);
                  const _newBbName = isBigboxKindIdentified(_bb, sr.current) ? _newBbT.name : (sr.current.bbFakeNames?.[_newBbT.kind] || "謎の大箱");
                  _bbMsg = `${_oldBbName}が${_newBbName}に変わった！`;
                } else { _bbMsg = "変化しなかった。"; }
              } else if (identifyMode.mode === 'forge_item') {
                _bbMsg = `${_bbDN}には効果がなかった。巻物は消えた。`;
              } else if (identifyMode.mode === 'pot_extract') {
                const _extItems = [...(_bb.contents || [])];
                _bb.contents = [];
                const _extFts = new Set();
                for (const _ci of _extItems) placeItemAt(sr.current.dungeon, sr.current.player.x, sr.current.player.y, _ci, _bbEffectMsgs, _extFts, 0, sr.current.player);
                /* 壺の吸い出しと同じく、保持中のモンスターも一緒に出す */
                _releaseBbConfined();
                if (identifyMode.cursed) {
                  sr.current.dungeon.bigboxes = sr.current.dungeon.bigboxes.filter(b => b.id !== _bb.id);
                  _bbMsg = `${_bbDN}の中身を吸い出した！大箱は壊れた！【呪】`;
                } else {
                  if (identifyMode.blessed) _bb.capacity = (_bb.capacity ?? 1) + 1;
                  _bbMsg = _extItems.length > 0
                    ? `${_bbDN}から${_extItems.map(c => itemDisplayName(c, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames)).join('、')}が出た！${identifyMode.blessed ? '（容量+1）【祝】' : ''}`
                    : `${_bbDN}は空だった。${identifyMode.blessed ? '（容量+1）【祝】' : ''}`;
                }
              } else if (identifyMode.mode === 'weapon_up' || identifyMode.mode === 'armor_up') {
                _bbMsg = `${_bbDN}には効果がなかった。巻物は消えた。`;
              }
            }
            if (identifyMode.identKey && sr.current) { const _scrWasUnk = !sr.current.ident.has(identifyMode.identKey); sr.current.ident.add(identifyMode.identKey); if (_scrWasUnk && identifyMode.scrollIdx != null) { const _sc = sr.current.player.inventory[identifyMode.scrollIdx]; if (_sc) trackItem(_sc); } }
            if (identifyMode.revMsg) setMsgs((prev) => [...prev.slice(-80), identifyMode.revMsg]);
            if (identifyMode.scrollIdx != null) { consumeModalScroll(identifyMode, sr.current.player); }
            if (identifyMode.spellCost != null) { sr.current.player.mp -= identifyMode.spellCost; }
            const _etMl_bb = [];
            endTurn(sr.current, sr.current.player, _etMl_bb);
            setIdentifyMode(null);
            setMsgs((prev) => [...prev.slice(-80), ...(identifyMode.spellMsg ? [identifyMode.spellMsg] : []), _bbMsg, ..._bbEffectMsgs, ..._etMl_bb]);
            sr.current = { ...sr.current }; setGs({ ...sr.current });
            return;
          }
          /* 確定時に巻物を識別 & reveal メッセージ表示 */
          if (identifyMode.identKey && sr.current) {
            const _scrWasUnk = !sr.current.ident.has(identifyMode.identKey);
            sr.current.ident.add(identifyMode.identKey);
            if (_scrWasUnk && identifyMode.scrollIdx != null) {
              const _sc = sr.current.player.inventory[identifyMode.scrollIdx];
              if (_sc) trackItem(_sc);
            }
          }
          if (identifyMode.revMsg) setMsgs((prev) => [...prev.slice(-80), identifyMode.revMsg]);
          let _msgResult;
          /* 対象アイテムが変化・消滅する巻物では、変化の代わりにひとくいばこが出現する。
             例外: 変換（別アイテムに変わる）と売却（お金に変わる）は出現せずそのまま変わる。
             変化しない場合（種別不一致・既に同じ祝呪・通常複製・識別）は化けたまま。
             吸い出しは extractPotContents 側で中身を出してから判定する。 */
          let _hitokuMsgs = null;
          if (_selIt._hitokuibako) {
            let _wouldChange = false;
            if (identifyMode.mode === 'transform_item') {
              _wouldChange = false;
            } else if (identifyMode.mode === 'forge_item') {
              const _clone = { ..._selIt };
              const _before = JSON.stringify(_clone);
              applyEquipmentForgeScroll(_clone, identifyMode, "");
              _wouldChange = JSON.stringify(_clone) !== _before;
            } else if (identifyMode.mode === 'weapon_up' || identifyMode.mode === 'armor_up') {
              const _clone = { ..._selIt };
              const _before = JSON.stringify(_clone);
              applyEquipmentUpgradeScroll(null, _clone, identifyMode, "");
              _wouldChange = JSON.stringify(_clone) !== _before;
            } else if (identifyMode.mode === 'bless') {
              _wouldChange = _selIt.type === 'pot';
            } else if (identifyMode.mode === 'curse') {
              _wouldChange = _selIt.type === 'pot' && (_selIt.capacity ?? 1) > 0;
            } else if (identifyMode.mode === 'duplicate') {
              _wouldChange = !!identifyMode.cursed && _selIt.type !== "goal";
            }
            if (_wouldChange) {
              _hitokuMsgs = [];
              revealHitokuibakoOnItemChange(sr.current.dungeon, _selIt, _p_id, _hitokuMsgs, {
                nameFn: (it) => itemDisplayName(it, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames),
              });
            }
          }
          if (_hitokuMsgs) {
            _msgResult = _hitokuMsgs;
          } else if (identifyMode.mode === 'sell_item') {
            /* ===== 売却の巻物 ===== */
            const _baseGold = itemPrice(_selIt);
            const _earned = identifyMode.blessed ? _baseGold * 2 : identifyMode.cursed ? Math.floor(_baseGold / 2) : _baseGold;
            unequipPlayerItem(_p_id, _selIt);
            const _rmIdx_sell = _p_id.inventory.indexOf(_selIt);
            if (_rmIdx_sell !== -1) {
              _p_id.inventory.splice(_rmIdx_sell, 1);
              if (identifyMode.scrollIdx != null && _rmIdx_sell < identifyMode.scrollIdx) identifyMode.scrollIdx--;
            }
            _p_id.gold = (_p_id.gold || 0) + _earned;
            _msgResult = formatSoldItemMessage(_selIt, _earned, identifyMode.blessed, identifyMode.cursed,
              (it) => itemDisplayName(it, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames));
          } else if (identifyMode.mode === 'transform_item') {
            /* ===== 変換の巻物 ===== */
            const _newIt = makeScrollTransformedItem(_selIt, identifyMode, Math.random, { floor: sr.current?.player?.depth });
            if (_newIt) markHitokuibakoSafe(_newIt);
            if (_newIt) {
              unequipPlayerItem(_p_id, _selIt);
              const _rmIdx_tsf = _p_id.inventory.indexOf(_selIt);
              if (_rmIdx_tsf !== -1) {
                _p_id.inventory.splice(_rmIdx_tsf, 1, _newIt);
                trackItem(_newIt);
              }
              const _selDisp = itemDisplayName(_selIt, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames);
              const _newDisp = itemDisplayName(_newIt, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames);
              _msgResult = identifyMode.blessed ? `${_selDisp}が${_newDisp}に変わった！【祝】`
                         : identifyMode.cursed  ? `${_selDisp}が${_newDisp}に変わってしまった…【呪】`
                                                : `${_selDisp}が${_newDisp}に変わった！`;
            } else { _msgResult = "変換できるアイテムがなかった。"; }
          } else if (identifyMode.mode === 'forge_item') {
            _msgResult = applyEquipmentForgeScroll(_selIt, identifyMode,
              itemDisplayName(_selIt, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames));
          } else if (identifyMode.mode === 'weapon_up' || identifyMode.mode === 'armor_up') {
            _msgResult = applyEquipmentUpgradeScroll(_p_id, _selIt, identifyMode,
              itemDisplayName(_selIt, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames));
          } else if (identifyMode.mode === 'bless') {
            const _displayName = itemDisplayName(_selIt, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames);
            if (_selIt.type === 'pot') {
              _selIt.capacity = (_selIt.capacity ?? 1) + 1;
              _msgResult = `${_displayName}を祝福した！(容量+1 → ${_selIt.capacity})【祝】`;
            } else { setPlayerItemProperties(sr.current.player, _selIt, { blessed: true, cursed: false, bcKnown: true }); _msgResult = `${_displayName}を祝福した！【祝】`; }
          } else if (identifyMode.mode === 'curse') {
            const _displayName = itemDisplayName(_selIt, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames);
            if (_selIt.type === 'pot') {
              const _capacityMsgs = [];
              const result = reducePotCapacity(_selIt, 1, sr.current.dungeon, _p_id, _capacityMsgs,
                () => _displayName);
              if (result.removedAt >= 0 && identifyMode.scrollIdx != null && result.removedAt < identifyMode.scrollIdx) identifyMode.scrollIdx--;
              _msgResult = (result.broken || result.hitokuibako) ? _capacityMsgs : `${_displayName}を呪った！(容量-1 → ${_selIt.capacity})【呪】`;
            } else { setPlayerItemProperties(sr.current.player, _selIt, { cursed: true, blessed: false, bcKnown: true }); _msgResult = `${_displayName}を呪った！【呪】`; }
          } else if (identifyMode.mode === 'duplicate') {
            const _dupCount = identifyMode.cursed ? 0 : 1;
            if (_dupCount === 0) {
              const _displayName = itemDisplayName(_selIt, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames);
              if (_selIt.type === "goal") {
                _msgResult = `${_displayName}は呪いに耐えた！【呪】`;
              } else {
                const _rmIdx = _p_id.inventory.indexOf(_selIt);
                if (_rmIdx !== -1) {
                  unequipPlayerItem(_p_id, _selIt);
                  _p_id.inventory.splice(_rmIdx, 1);
                  if (identifyMode.scrollIdx != null && _rmIdx < identifyMode.scrollIdx) {
                    identifyMode.scrollIdx--;
                  }
                }
                _msgResult = `${_displayName}が消えてしまった！【呪】`;
              }
            } else {
              /* 同種の新品アイテムを生成（チャージ・中身・強化値は複製元と無関係） */
              const _newIt = makeFreshDuplicate(_selIt); /* 複製コピーは元の擬態状態を引き継ぐ */
              delete _newIt._encyclopediaTracked;
              if (identifyMode.blessed) {
                if (_newIt.type === "pot") {
                  _newIt.capacity = (_newIt.capacity ?? 3) + 1;
                  delete _newIt.blessed;
                  delete _newIt.cursed;
                } else {
                  _newIt.blessed = true;
                  _newIt.cursed = false;
                  _newIt.bcKnown = true;
                }
              }
              trackItem(_newIt);
              _p_id.inventory.push(_newIt);
              const _dupDispName = itemDisplayName(_selIt, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames);
              _msgResult = identifyMode.blessed ? `祝福された${_dupDispName}が1つ増えた！【祝】` : `${_dupDispName}が1つ増えた！`;
            }
          } else if (identifyMode.mode === 'pot_extract') {
            /* ===== 吸い出しの巻物 ===== */
            const _p_pe = sr.current.player;
            const _dg_pe = sr.current.dungeon;
            const _ml_pe = [];
            const _peRes = _selIt.type === "pot"
              ? extractPotContents(_selIt, _dg_pe, _p_pe.x, _p_pe.y, _p_pe, _ml_pe, lu, identifyMode.blessed, identifyMode.cursed)
              : null;
            /* 壺がインベントリから削除されていたら scrollIdx を補正 */
            if (_peRes?.potRemovedAt != null && identifyMode.scrollIdx != null && _peRes.potRemovedAt < identifyMode.scrollIdx) {
              identifyMode.scrollIdx--;
            }
            _msgResult = _selIt.type === "pot" ? _ml_pe : `${itemDisplayName(_selIt, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames)}には効果がなかった。巻物は消えた。`;
          } else {
            const _isBcOnly = isBcInstanceType(_selIt);
            const _selKey = _isBcOnly ? null : getIdentKey(_selIt);
            if (identifyMode.mode === 'identify') {
              if (identifyMode.cursed) {
                const _isIdentified = _selIt._hitokuibako
                  ? !!_selIt._hitokuibako.identified
                  : (_isBcOnly ? (_selIt.fullIdent || _selIt.bcKnown) : (_selKey && sr.current.ident.has(_selKey)));
                if (_isIdentified) {
                  if (_selIt._hitokuibako) {
                    _selIt._hitokuibako.identified = false;
                    _selIt.fullIdent = false; _selIt.bcKnown = false;
                    _msgResult = `識別の巻物は呪われていた！【呪】${_selIt._hitokuibako.name || "ひとくいばこ"}の識別が失われた...`;
                  } else {
                    if (_selKey) sr.current.ident.delete(_selKey);
                    _selIt.fullIdent = false; _selIt.bcKnown = false;
                    _msgResult = `識別の巻物は呪われていた！【呪】${_selIt.name}の識別が失われた...`;
                  }
                } else {
                  _msgResult = `識別の巻物は呪われていた！【呪】効果がなかった。`;
                }
              } else if (_selIt._hitokuibako) {
                const _beforeName = itemDisplayName(_selIt, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames);
                const _res = identifyHitokuibakoItem(_selIt, _beforeName);
                _msgResult = `${_beforeName}の正体は${_res.monName}だと判明した！`;
              } else {
                const _wasAlreadyNamed = !_isBcOnly && _selKey && sr.current.ident.has(_selKey);
                if (_selKey) { sr.current.ident.add(_selKey); if (!_wasAlreadyNamed) trackItem(_selIt); }
                _selIt.fullIdent = true; _selIt.bcKnown = true;
                const _knownName = itemDisplayName(_selIt, sr.current?.fakeNames, sr.current?.ident, sr.current?.nicknames);
                _msgResult = _selIt.type === "gold_nugget"
                  ? `${_knownName}の正体が判明した！`
                  : ((_isBcOnly || _wasAlreadyNamed) ? `${_selIt.name}の祝呪が判明した！` : `${_selIt.name}と判明した！`);
              }
            } else if (_selIt._hitokuibako) {
              _selIt._hitokuibako.identified = false;
              _selIt.fullIdent = false; _selIt.bcKnown = false;
              _msgResult = `${_selIt._hitokuibako.name || "ひとくいばこ"}の識別が失われた...`;
            } else {
              if (_selKey) sr.current.ident.delete(_selKey);
              _selIt.fullIdent = false; _selIt.bcKnown = false;
              _msgResult = `${_selIt.name}の識別が失われた...`;
            }
          }
          if (identifyMode.scrollIdx != null) {
            consumeModalScroll(identifyMode, sr.current.player);
          }
          if (identifyMode.spellCost != null) {
            sr.current.player.mp -= identifyMode.spellCost;
          }
          const _etMl_k = [];
          endTurn(sr.current, sr.current.player, _etMl_k);
          const _ml_id = [...(identifyMode.spellMsg ? [identifyMode.spellMsg] : []), ...(Array.isArray(_msgResult) ? _msgResult : (_msgResult ? [_msgResult] : [])), ..._etMl_k];
          /* bless/curseの魔法：MPが続く限りモーダルを開き続ける */
          const _isBCSpell_k = (identifyMode.mode === 'bless' || identifyMode.mode === 'curse') && identifyMode.spellCost != null && identifyMode.scrollIdx == null;
          if (_isBCSpell_k && sr.current.player.mp >= identifyMode.spellCost) {
            setIdentifyMode({ mode: identifyMode.mode, sel: 0, spellCost: identifyMode.spellCost, spellMsg: identifyMode.spellMsg, bbFootId: identifyMode.bbFootId });
          } else {
            setIdentifyMode(null);
            if (_isBCSpell_k) _ml_id.push("MPが足りない。");
          }
          setMsgs((prev) => [...prev.slice(-80), ..._ml_id]);
          sr.current = { ...sr.current }; setGs({ ...sr.current });
          return;
        }
        return;
      }
      if (putMode) {
        e.preventDefault();
        if (putMode.action === "take" && putMode.selectedIdx != null) {
          const inv4 = sr.current?.player?.inventory || [];
          const pot4 = putMode.floorPot || inv4[putMode.potIdx];
          const takeItems4 = pot4?.contents || [];
          const selectedItem4 = takeItems4[putMode.selectedIdx];
          if (!selectedItem4) {
            setPutMode({ ...putMode, selectedIdx: null, actSel: 0 });
            return;
          }
          if (k === "escape" || k === "x") {
            setPutMode({ ...putMode, selectedIdx: null, actSel: 0 });
            return;
          }
          const isLeft4 = isKeyLeft(e);
          const isRight4 = isKeyRight(e);
          const acts4 = getPotItemActions(selectedItem4, {
            ident: sr.current?.ident,
            player: sr.current?.player,
          });
          if ((isLeft4 || isRight4) && acts4.length > 0) {
            setPutMode({
              ...putMode,
              actSel: ((putMode.actSel ?? 0) + (isRight4 ? 1 : -1) + acts4.length) % acts4.length,
            });
            return;
          }
          if (k === "enter" || k === "z") {
            const _actIdx4 = Math.min(putMode.actSel ?? 0, Math.max(0, acts4.length - 1));
            const _act4 = acts4[_actIdx4];
            if (_act4) invActRef.current?.execPotAction?.(putMode.selectedIdx, _act4.id);
          }
          return;
        }
        if (k === "escape" || k === "x") {
          invActRef.current?.cancelPut?.();
          return;
        }
        if (!sr.current) return;
        const inv4 = sr.current.player.inventory;
        if (putMode.action === "take") {
          const pot4 = putMode.floorPot || inv4[putMode.potIdx];
          const takeItems4 = pot4?.contents || [];
          const _ps4 = 10;
          const _tp4 = Math.max(1, Math.ceil(takeItems4.length / _ps4));
          const _curPg4 = Math.min(putPage, _tp4 - 1);
          const _pg4 = takeItems4.slice(_curPg4 * _ps4, (_curPg4 + 1) * _ps4);
          const _plen4 = _pg4.length;
          const _selCount4 = _plen4 + 1; /* 末尾が「やめる」 */
          const isUp4 = isKeyUp(e);
          const isDown4 = isKeyDown(e);
          const isLeft4 = isKeyLeft(e);
          const isRight4 = isKeyRight(e);
          if ((isUp4 || isDown4) && _selCount4 > 0) {
            setPutMenuSel((s) => (s + (isDown4 ? 1 : -1) + _selCount4) % _selCount4);
            return;
          }
          if ((isLeft4 || isRight4) && _tp4 > 1) {
            setPutPage((p) => (p + (isRight4 ? 1 : -1) + _tp4) % _tp4);
            setPutMenuSel(0);
            return;
          }
          if (k === "enter" || k === "z") {
            const _localSel = Math.min(putMenuSel, _selCount4 - 1);
            if (_localSel >= _plen4) {
              invActRef.current?.cancelPut?.();
              return;
            }
            setPutMode({ ...putMode, selectedIdx: _curPg4 * _ps4 + _localSel, actSel: 0 });
          }
          return;
        }
        const _floorPutTargets = putMode.floorItem
          ? getPotInputTargets(sr.current.player, sr.current.dungeon)
          : null;
        const pItems4 = putMode.floorItem
          ? _floorPutTargets.map((target) => ({ it: target.pot, i: target.potIdx, target }))
          : [
              ...inv4.map((it, i) => ({ it, i })).filter(({ i }) => putMode.floorPot ? true : i !== putMode.potIdx),
              ...listFloorInventoryEntries(sr.current.dungeon, sr.current.player.x, sr.current.player.y).items
                .filter(isPotStorableItem)
                .map((floorItem) => ({ it: floorItem, i: null, floorItem })),
            ];
        const _ps4 = 10;
        const _tp4 = Math.max(1, Math.ceil(pItems4.length / _ps4));
        const _pg4 = pItems4.slice(putPage * _ps4, (putPage + 1) * _ps4);
        const _plen4 = _pg4.length;
        const _selCount4 = _plen4 + 1; /* 末尾が「やめる」 */
        const isUp4 = isKeyUp(e);
        const isDown4 = isKeyDown(e);
        const isLeft4 = isKeyLeft(e);
        const isRight4 = isKeyRight(e);
        if ((isUp4 || isDown4) && _selCount4 > 0) {
          setPutMenuSel((s) => (s + (isDown4 ? 1 : -1) + _selCount4) % _selCount4);
          return;
        }
        if ((isLeft4 || isRight4) && _tp4 > 1) {
          setPutPage((p) => (p + (isRight4 ? 1 : -1) + _tp4) % _tp4);
          setPutMenuSel(0);
          return;
        }
        if (k === "enter" || k === "z") {
          const _localSel = Math.min(putMenuSel, _selCount4 - 1);
          if (_localSel >= _plen4) {
            invActRef.current?.cancelPut?.();
            return;
          }
          if (_plen4 > 0) {
            const sel4 = _pg4[_localSel];
            if (putMode.floorItem) {
              invActRef.current?.floorPutItem?.(putMode.floorItem, sel4.target);
            } else if (sel4.floorItem) {
              const _target = putMode.floorPot
                ? { pot: putMode.floorPot, floorPot: putMode.floorPot, closeAfterPut: false }
                : { pot: inv4[putMode.potIdx], potIdx: putMode.potIdx, closeAfterPut: false };
              invActRef.current?.floorPutItem?.(sel4.floorItem, _target);
            } else if (sel4.it.type === "pot")
              setMsgs((prev) => [
                ...prev.slice(-80),
                "壺の中に壺は入れられない。",
              ]);
            else invActRef.current?.put?.(sel4.i);
          }
        }
        return;
      }
      if (markerMode) {
        e.preventDefault();
        if (k === "escape" || k === "x") {
          setMarkerMode(null);
          setMsgs((prev) => [...prev.slice(-80), "やめた。"]);
          return;
        }
        if (!sr.current) return;
        const inv5 = sr.current.player.inventory;
        const isUp5    = isKeyUp(e);
        const isDown5  = isKeyDown(e);
        const isLeft5  = isKeyLeft(e);
        const isRight5 = isKeyRight(e);
        const _mps = 10;
        if (markerMode.step === "select_blank") {
          const blanks5 = inv5
            .map((it, i) => ({ it, i }))
            .filter(({ it }) => (it.type === "scroll" && it.effect === "blank") || (it.type === "spellbook" && !it.spell));
          const _blen5 = blanks5.length;
          const _bPages = Math.max(1, Math.ceil(_blen5 / _mps));
          if ((isLeft5 || isRight5) && _bPages > 1) { setMarkerPage((p) => (p + (isRight5 ? 1 : -1) + _bPages) % _bPages); setMarkerMenuSel(0); return; }
          if ((isUp5 || isDown5) && _blen5 > 0) {
            const _bPageLen = Math.min(_mps, _blen5 - markerPage * _mps);
            setMarkerMenuSel((s) => (s + (isDown5 ? 1 : -1) + _bPageLen) % _bPageLen);
            return;
          }
          if ((k === "enter" || k === "z") && _blen5 > 0) {
            const _bActualIdx = markerPage * _mps + Math.min(markerMenuSel, Math.min(_mps, _blen5 - markerPage * _mps) - 1);
            const sel5 = blanks5[_bActualIdx];
            if (!sel5) return;
            const kind5 = sel5.it.type === "spellbook" ? "spellbook" : "scroll";
            const nextStep5 = kind5 === "spellbook" ? "select_spellbook_type" : "select_type";
            setMarkerMode({ ...markerMode, step: nextStep5, blankIdx: sel5.i, blankKind: kind5 });
            setMarkerMenuSel(0);
            setMarkerPage(0);
            const msg5 = kind5 === "spellbook" ? "どの魔法書に変えますか...(インク5回消費)" : "どの魔法を書き込みますか...";
            setMsgs((prev) => [...prev.slice(-80), msg5]);
          }
        } else if (markerMode.step === "select_type") {
          const _kIdent5 = new Set([...(sr.current?.ident ?? []), ...pastIdent]);
          const _curDisc5 = getDiscoveries().items;
          const _invEff5 = new Set(inv5.filter(it => it.type === "scroll" && it.effect !== "blank").map(it => it.effect));
          const types5 = ITEMS.filter((it) => it.type === "scroll" && it.effect !== "blank" && (_kIdent5.has(`s:${it.effect}`) || discoveredItems[it.effect] || _curDisc5[it.effect] || _invEff5.has(it.effect)));
          const _tlen5 = types5.length;
          const _tPages = Math.max(1, Math.ceil(_tlen5 / _mps));
          if ((isLeft5 || isRight5) && _tPages > 1) { setMarkerPage((p) => (p + (isRight5 ? 1 : -1) + _tPages) % _tPages); setMarkerMenuSel(0); return; }
          if ((isUp5 || isDown5) && _tlen5 > 0) {
            const _tPageLen = Math.min(_mps, _tlen5 - markerPage * _mps);
            setMarkerMenuSel((s) => (s + (isDown5 ? 1 : -1) + _tPageLen) % _tPageLen);
            return;
          }
          if ((k === "enter" || k === "z") && _tlen5 > 0) {
            const _tActualIdx = markerPage * _mps + Math.min(markerMenuSel, Math.min(_mps, _tlen5 - markerPage * _mps) - 1);
            const tmpl5 = types5[_tActualIdx];
            if (tmpl5) doMarkerWriteRef.current?.(markerMode.blankIdx, tmpl5);
          }
        } else if (markerMode.step === "select_spellbook_type") {
          const _kIdent5sb = new Set([...(sr.current?.ident ?? []), ...pastIdent]);
          const sbTypes5 = SPELLBOOKS.filter((it) => it.spell && _kIdent5sb.has(`b:${it.spell}`));
          const _sbLen5 = sbTypes5.length;
          const _sbPages = Math.max(1, Math.ceil(_sbLen5 / _mps));
          if ((isLeft5 || isRight5) && _sbPages > 1) { setMarkerPage((p) => (p + (isRight5 ? 1 : -1) + _sbPages) % _sbPages); setMarkerMenuSel(0); return; }
          if ((isUp5 || isDown5) && _sbLen5 > 0) {
            const _sbPageLen = Math.min(_mps, _sbLen5 - markerPage * _mps);
            setMarkerMenuSel((s) => (s + (isDown5 ? 1 : -1) + _sbPageLen) % _sbPageLen);
            return;
          }
          if ((k === "enter" || k === "z") && _sbLen5 > 0) {
            const _sbActualIdx = markerPage * _mps + Math.min(markerMenuSel, Math.min(_mps, _sbLen5 - markerPage * _mps) - 1);
            const tmpl5 = sbTypes5[_sbActualIdx];
            if (tmpl5) doMarkerWriteRef.current?.(markerMode.blankIdx, tmpl5);
          }
        }
        return;
      }
      if (spellListMode) {
        e.preventDefault();
        if (k === "escape" || k === "x" || k === "c") { setSpellListMode(false); return; }
        const knownSpells = (sr.current?.player?.spells || []).map((id) => {
          const s = SPELLS.find((sp) => sp.id === id);
          if (!s) return null;
          const _lv = (sr.current?.player?.spellLevels?.[id] || 1);
          return { ...s, mpCost: s.fixedMpCost ? s.mpCost : Math.max(1, Math.round(s.mpCost * (1 - (_lv - 1) * 0.15))), spellLevel: _lv };
        }).filter(Boolean);
        const slen = knownSpells.length;
        const _sps = 10;
        const _totalPages = Math.max(1, Math.ceil(slen / _sps));
        const _spPage = typeof spellPage === "number" ? spellPage : 0;
        const _curPage = Math.max(0, Math.min(_spPage, _totalPages - 1));
        const _pageSpells = knownSpells.slice(_curPage * _sps, (_curPage + 1) * _sps);
        const _plen = _pageSpells.length;
        const isUpS = isKeyUp(e);
        const isDownS = isKeyDown(e);
        const isLeftS = isKeyLeft(e);
        const isRightS = isKeyRight(e);
        if ((isUpS || isDownS) && _plen > 0) {
          const _curSel = typeof spellMenuSel === "number" ? spellMenuSel : 0;
          setSpellMenuSel((s) => {
            const base = typeof s === "number" ? s : _curSel;
            return (base + (isDownS ? 1 : -1) + _plen) % _plen;
          });
          return;
        }
        if ((isLeftS || isRightS) && _totalPages > 1) {
          setSpellPage((p) => {
            const base = typeof p === "number" ? p : _curPage;
            return (base + (isRightS ? 1 : -1) + _totalPages) % _totalPages;
          });
          setSpellMenuSel(0);
          return;
        }
        if ((k === "enter" || k === "z") && _plen > 0) {
          const _safeSel = typeof spellMenuSel === "number" ? Math.min(spellMenuSel, _plen - 1) : 0;
          const spell = _pageSpells[Math.max(0, _safeSel)];
          if (!spell) return;
          if ((sr.current?.player?.mp || 0) < spell.mpCost) {
            setMsgs((prev) => [...prev.slice(-80), `MPが足りない！(必要:${spell.mpCost} 現在:${sr.current?.player?.mp || 0})`]);
            setSpellListMode(false); return;
          }
          setSpellListMode(false);
          if (!spell.needsDir) {
            // 非指向魔法：即時発動
            if (!sr.current) return;
            const { player: p2, dungeon: dg2 } = sr.current;
            const ml2 = [];
            if (inMagicSealRoom(p2.x, p2.y, dg2) || (p2.sealedTurns || 0) > 0) {
              ml2.push(`魔法が封印されている！MPは消費しない。`);
              endTurn(sr.current, p2, ml2); setMsgs((prev) => [...prev.slice(-80), ...ml2]); sr.current = { ...sr.current }; setGs({ ...sr.current });
            } else if (spell.effect === "identify_magic") {
              const _idt = p2.inventory.filter((_ii, _idx) => isScrollTargetCandidate({ mode: "identify" }, _ii, _idx, sr.current.ident));
              const _spellFootBb = dg2?.bigboxes?.find(b => b.x === p2?.x && b.y === p2?.y && !isBigboxKindIdentified(b, sr.current));
              if (_idt.length === 0 && !_spellFootBb) {
                p2.mp -= spell.mpCost;
                ml2.push(`${spell.name}を唱えた！[MP -${spell.mpCost}]`);
                ml2.push("未識別のアイテムがない。");
                endTurn(sr.current, p2, ml2); setMsgs((prev) => [...prev.slice(-80), ...ml2]); sr.current = { ...sr.current }; setGs({ ...sr.current });
              } else {
                setMsgs((prev) => [...prev.slice(-80), "識別するアイテムを選んでください。"]);
                setIdentifyMode({ mode: 'identify', sel: 0, spellCost: spell.mpCost, spellMsg: `${spell.name}を唱えた！[MP -${spell.mpCost}]`, bbFootId: _spellFootBb?.id });
                setShowInv(false); setSelIdx(null); setShowDesc(null);
                sr.current = { ...sr.current }; setGs({ ...sr.current });
              }
            } else if (spell.effect === "bless_magic" || spell.effect === "curse_magic") {
              const _bcMode = spell.effect === "bless_magic" ? 'bless' : 'curse';
              const _bcPrompt = _bcMode === 'bless' ? "祝福するアイテムを選んでください。" : "呪うアイテムを選んでください。";
              const _spellFootBb = dg2?.bigboxes?.find(b => b.x === p2?.x && b.y === p2?.y);
              setMsgs((prev) => [...prev.slice(-80), _bcPrompt]);
              setIdentifyMode({ mode: _bcMode, sel: 0, spellCost: spell.mpCost, spellMsg: `${spell.name}を唱えた！[MP -${spell.mpCost}]`, bbFootId: _spellFootBb?.id });
              setShowInv(false); setSelIdx(null); setShowDesc(null);
              sr.current = { ...sr.current }; setGs({ ...sr.current });
            } else if (spell.effect.startsWith("debug_")) {
              setDebugSpellMode({ effect: spell.effect });
              setDebugSpellMenuSel(0);
            } else {
            p2.mp -= spell.mpCost;
            ml2.push(`${spell.name}を唱えた！[MP -${spell.mpCost}]`);
            applySpellEffect(spell.effect, "self", null, 0, 0, dg2, p2, ml2, lu, spell.spellLevel || 1, spell.mpCost);
            endTurn(sr.current, p2, ml2);
            setMsgs((prev) => [...prev.slice(-80), ...ml2]);
            sr.current = { ...sr.current }; setGs({ ...sr.current });
            }
          } else {
            setThrowMode({ idx: spell.id, mode: "cast_spell" });
            setMsgs((prev) => [...prev.slice(-80), `${spell.name}：方向を選んでください (矢印キー)`]);
          }
        }
        return;
      }
      if (debugSpellMode) {
        e.preventDefault();
        const _dsEff = debugSpellMode.effect;
        const _dsPage = debugSpellMode.page ?? 0;
        const _dsCat = debugSpellMode.category ?? null;
        const _dsIsItemGet = isDebugItemGetEffect(_dsEff);

        /* X/Escape: カテゴリ選択中なら戻る、そうでなければ閉じる */
        if (k === "escape" || k === "x") {
          if (_dsIsItemGet && _dsCat) {
            setDebugSpellMode({ ...debugSpellMode, category: null, page: 0 });
            setDebugSpellMenuSel(0);
          } else {
            setDebugSpellMode(null);
          }
          return;
        }

        /* 表示中の候補数を単一の情報源として使う。候補追加時にキー操作側の
           件数表が古くなり、末尾候補へ届かなくなるのを防ぐ。 */
        const _dsModal = document.querySelector('[data-debug-spell-modal]');
        const _dsTotalPages = Math.max(1, Number(_dsModal?.dataset.debugTotalPages) || 1);
        const _dsSafePage = Math.min(_dsPage, _dsTotalPages - 1);
        const _dsLen = _dsModal?.querySelectorAll('[data-debug-entry]').length || 0;

        /* 上下: カーソル移動 */
        const _dsUp = isKeyUp(e);
        const _dsDown = isKeyDown(e);
        if ((_dsUp || _dsDown) && _dsLen > 0) {
          setDebugSpellMenuSel((s) => ((s ?? 0) + (_dsDown ? 1 : -1) + _dsLen) % _dsLen);
          return;
        }

        /* 左右: ページ切り替え */
        const _dsLeft = isKeyLeft(e);
        const _dsRight = isKeyRight(e);
        if ((_dsLeft || _dsRight) && _dsTotalPages > 1) {
          const _np = ((_dsSafePage + (_dsRight ? 1 : -1)) + _dsTotalPages) % _dsTotalPages;
          setDebugSpellMode({ ...debugSpellMode, page: _np });
          setDebugSpellMenuSel(0);
          return;
        }

        /* Z/Enter: 選択確定 */
        if ((k === "enter" || k === "z") && _dsLen > 0) {
          if (_dsModal) {
            const items = _dsModal.querySelectorAll('[data-debug-entry]');
            const sel = Math.min(debugSpellMenuSel ?? 0, items.length - 1);
            if (items[sel]) items[sel].click();
          }
          return;
        }
        return;
      }
      if (shopMode) {
        e.preventDefault();
        const actions = shopActionsRef?.current;
        if (k === "escape" || k === "x") {
          if (actions) actions.cancel();
          else setShopMode(null);
          return;
        }
        if (isKeyUp(e) || isKeyDown(e)) {
          const count = actions?.count || 2;
          setShopMenuSel(value => (value + (isKeyDown(e) ? 1 : -1) + count) % count);
          return;
        }
        const digit = shopMode === "pay" ? getDigitNumber(e) : null;
        if (k === "enter" || k === "z" || digit === 1 || digit === 2) {
          actions?.confirm(digit === 1 ? 0 : digit === 2 ? 1 : shopMenuSel);
        }
        return;
      }
      if (priestMode) {
        e.preventDefault();
        const actions = priestActionsRef?.current;
        if (k === "escape" || k === "x") { actions?.cancel(); return; }
        if (isKeyUp(e) || isKeyDown(e)) {
          const count = actions?.count || 1;
          setPriestMenuSel((value) => (value + (isKeyDown(e) ? 1 : -1) + count) % count);
          return;
        }
        const digit = getDigitNumber(e);
        if (k === "enter" || k === "z" || digit !== null) {
          actions?.confirm(digit !== null ? digit - 1 : priestMenuSel);
        }
        return;
      }
      if (merchantMode) {
        e.preventDefault();
        const up = isKeyUp(e), down = isKeyDown(e);
        if (k === "escape" || k === "x") {
          setMerchantMode(null);
          if (merchantRef) merchantRef.current = null;
          return;
        }
        const merchant = merchantRef?.current;
        const shop = sr.current?.dungeon?.merchantShops?.find((entry) => entry.id === merchant?.merchantShopId);
        const stockLen = shop?.stock?.length || 0;
        const sellLen = (sr.current?.player?.inventory || []).filter((item) =>
          item.type !== "gold" && item.type !== "goal" && sr.current.player.weapon !== item && sr.current.player.armor !== item && sr.current.player.arrow !== item && !(sr.current.player.rings || []).includes(item)
        ).length;
        const itemCount = merchantMode === "buy" ? stockLen : sellLen;
        const pageCount = Math.max(1, Math.ceil(itemCount / 10));
        if (merchantMode !== "menu" && (isKeyLeft(e) || isKeyRight(e))) {
          e.preventDefault();
          setMerchantMenuSel((value) => {
            const currentPage = value >= itemCount ? pageCount - 1 : Math.floor(value / 10);
            const nextPage = (currentPage + (isKeyRight(e) ? 1 : -1) + pageCount) % pageCount;
            return Math.min(nextPage * 10, itemCount);
          });
          return;
        }
        const len = merchantMode === "menu" ? 3 : itemCount + 1;
        if ((up || down) && len > 0) {
          setMerchantMenuSel((value) => (value + (down ? 1 : -1) + len) % len);
          return;
        }
        const digit = getDigitNumber(e);
        if (k === "enter" || k === "z" || digit !== null) {
          let selected = merchantMenuSel;
          if (digit !== null) {
            if (merchantMode === "menu") {
              if (digit > 3) return;
              selected = digit - 1;
            } else {
              const currentPage = merchantMenuSel >= itemCount ? pageCount - 1 : Math.floor(merchantMenuSel / 10);
              const pageStart = currentPage * 10;
              const pageItemCount = Math.min(10, Math.max(0, itemCount - pageStart));
              const localIdx = digit - 1;
              if (localIdx < pageItemCount) selected = pageStart + localIdx;
              else if (currentPage === pageCount - 1 && localIdx === pageItemCount) selected = itemCount;
              else return;
            }
          }
          if (merchantMode === "menu") {
            if (selected === 0) { setMerchantMode("buy"); setMerchantMenuSel(0); }
            else if (selected === 1) { setMerchantMode("sell"); setMerchantMenuSel(0); }
            else { setMerchantMode(null); if (merchantRef) merchantRef.current = null; }
          } else if (merchantMode === "buy") {
            if (selected < stockLen) doMerchantBuy?.(selected);
            else { setMerchantMode("menu"); setMerchantMenuSel(0); }
          } else if (merchantMode === "sell") {
            if (selected < sellLen) {
              const sellable = (sr.current?.player?.inventory || []).map((item, index) => ({ item, index })).filter(({ item }) =>
                item.type !== "gold" && item.type !== "goal" && sr.current.player.weapon !== item && sr.current.player.armor !== item && sr.current.player.arrow !== item && !(sr.current.player.rings || []).includes(item)
              );
              if (sellable[selected]) doMerchantSell?.(sellable[selected].index);
            } else { setMerchantMode("menu"); setMerchantMenuSel(0); }
          }
          return;
        }
        return;
      }
      if (altarMode) {
        e.preventDefault();
        const up = isKeyUp(e), down = isKeyDown(e);
        if (k === "escape" || k === "x") { setAltarMode(null); if (altarRef) altarRef.current = null; return; }
        const foods = (sr.current?.player?.inventory || []).map((item, index) => ({ item, index })).filter(({ item }) => item.type === "food");
        const len = foods.length + 1;
        if (up || down) { setAltarMenuSel((value) => (value + (down ? 1 : -1) + len) % len); return; }
        const digit = getDigitNumber(e);
        if (k === "enter" || k === "z" || digit !== null) {
          const selected = digit !== null ? digit - 1 : altarMenuSel;
          if (selected < foods.length) doOfferFood?.(foods[selected].item);
          else { setAltarMode(null); if (altarRef) altarRef.current = null; }
        }
        return;
      }
      if (bigboxMode) {
        e.preventDefault();
        const isUpBB = isKeyUp(e);
        const isDownBB = isKeyDown(e);
        if (bigboxMode === "menu") {
          const mlen2 = 4;
          if (isUpBB || isDownBB) {
            setBigboxMenuSel((p) => (p + (isDownBB ? 1 : -1) + mlen2) % mlen2);
            return;
          }
          const _bbNickKey2 = bigboxRef.current ? "bk:" + bigboxRef.current.kind : null;
          if (k === "enter" || k === "z") {
            if (bigboxMenuSel === 0) {
              setBigboxMode("put");
              setBigboxMenuSel(0);
              setBigboxPage(0);
            } else if (bigboxMenuSel === 1) {
              setBigboxMode(null);
              bigboxRef.current = null;
              setMsgs((prev) => [...prev.slice(-80), "やめた。"]);
            } else if (bigboxMenuSel === 2) {
              setBigboxMode("desc");
              setBigboxMenuSel(0);
            } else if (bigboxMenuSel === 3 && _bbNickKey2) {
              setBigboxMode(null);
              setNicknameMode({ identKey: _bbNickKey2 });
              setNicknameInput(gs?.nicknames?.[_bbNickKey2] || "");
            }
            return;
          }
          if (k === "x" || k === "escape") {
            setBigboxMode(null);
            bigboxRef.current = null;
            setMsgs((prev) => [...prev.slice(-80), "やめた。"]);
            return;
          }
          const digit = getDigitNumber(e);
          if (digit === 1) {
            setBigboxMode("put");
            setBigboxMenuSel(0);
            setBigboxPage(0);
          } else if (digit === 2) {
            setBigboxMode(null);
            bigboxRef.current = null;
            setMsgs((prev) => [...prev.slice(-80), "やめた。"]);
          } else if (digit === 3) {
            setBigboxMode("desc");
            setBigboxMenuSel(0);
          } else if (digit === 4 && _bbNickKey2) {
            setBigboxMode(null);
            setNicknameMode({ identKey: _bbNickKey2 });
            setNicknameInput(gs?.nicknames?.[_bbNickKey2] || "");
          }
          return;
        }
        if (bigboxMode === "desc") {
          if (k === "x" || k === "escape" || k === "enter" || k === "z") {
            setBigboxMode("menu");
            setBigboxMenuSel(0);
          }
          return;
        }
        if (bigboxMode === "put") {
          const inv2 = sr.current?.player?.inventory || [];
          const il2 = inv2.length;
          const _ps = 10;
          const _tp = Math.max(1, Math.ceil(il2 / _ps));
          const _pi = inv2.slice(bigboxPage * _ps, (bigboxPage + 1) * _ps);
          const _pil = _pi.length;
          const isLeftBB = isKeyLeft(e);
          const isRightBB = isKeyRight(e);
          if ((isUpBB || isDownBB) && _pil > 0) {
            setBigboxMenuSel((p) => (p + (isDownBB ? 1 : -1) + _pil) % _pil);
            return;
          }
          if ((isLeftBB || isRightBB) && _tp > 1) {
            setBigboxPage((p) => (p + (isRightBB ? 1 : -1) + _tp) % _tp);
            setBigboxMenuSel(0);
            return;
          }
          if (k === "enter" || k === "z") {
            if (_pil > 0) bigboxPutItem(bigboxPage * _ps + bigboxMenuSel);
            return;
          }
          if (k === "x" || k === "escape") {
            setBigboxMode(null);
            bigboxRef.current = null;
            setMsgs((prev) => [...prev.slice(-80), "やめた。"]);
            return;
          }
          return;
        }
        return;
      }
      if (gachaMode) {
        e.preventDefault();
        const isUpGacha = isKeyUp(e);
        const isDownGacha = isKeyDown(e);
        if (isUpGacha || isDownGacha) {
          setGachaMenuSel((p) => (p + (isDownGacha ? 1 : -1) + 2) % 2);
          return;
        }
        const digit = getDigitNumber(e);
        if (k === "enter" || k === "z" || digit === 1 || digit === 2) {
          const selected = digit === 1 ? 0 : digit === 2 ? 1 : gachaMenuSel;
          if (selected === 0) gachaDrawRef.current?.();
          else { setGachaMode(null); gachaRef.current = null; setMsgs((prev) => [...prev.slice(-80), "やめた。"]); }
          return;
        }
        if (k === "x" || k === "escape") {
          setGachaMode(null); gachaRef.current = null;
          setMsgs((prev) => [...prev.slice(-80), "やめた。"]);
        }
        return;
      }
      if (wishMode) {
        /* WishModal が capture で処理。ここではゲーム操作を止めるだけ */
        return;
      }
      if (springMode) {
        e.preventDefault();
        const isUp = isKeyUp(e);
        const isDown = isKeyDown(e);
        if (k === "escape" || k === "x") {
          if (springMode === "soak") {
            setSpringMode("menu");
            setSpringMenuSel(0);
            setSpringPage(0);
          } else {
            setSpringMode(null);
            setMsgs((prev) => [...prev.slice(-80), "やめた。"]);
          }
          return;
        }
        if (springMode === "menu") {
          const mlen = 3;
          if (isUp || isDown) {
            setSpringMenuSel((p) => (p + (isDown ? 1 : -1) + mlen) % mlen);
            return;
          }
          if (k === "enter" || k === "z") {
            if (springMenuSel === 0) springDrink();
            else if (springMenuSel === 1) {
              setSpringMode("soak");
              setSpringMenuSel(0);
            } else {
              setSpringMode(null);
              setMsgs((prev) => [...prev.slice(-80), "やめた。"]);
            }
            return;
          }
          const digit = getDigitNumber(e);
          if (digit === 1) springDrink();
          else if (digit === 2) {
            setSpringMode("soak");
            setSpringMenuSel(0);
          } else if (digit === 3) {
            setSpringMode(null);
            setMsgs((prev) => [...prev.slice(-80), "やめた。"]);
          }
          return;
        }
        if (springMode === "soak") {
          const inv = sr.current?.player?.inventory || [];
          const ilen = inv.length;
          const _spTotalPg = Math.max(1, Math.ceil(ilen / 10));
          const _spCurPg = Math.max(0, Math.min(springPage, _spTotalPg - 1));
          const _spPageItemCount = Math.max(0, Math.min(10, ilen - _spCurPg * 10));
          const _spSelectionCount = _spPageItemCount + 1;
          const isLeft = isKeyLeft(e);
          const isRight = isKeyRight(e);
          if (isUp || isDown) {
            setSpringMenuSel((s) => ((s % _spSelectionCount) + (isDown ? 1 : -1) + _spSelectionCount) % _spSelectionCount);
            return;
          }
          if (isLeft) { setSpringPage((pg) => (pg - 1 + _spTotalPg) % _spTotalPg); setSpringMenuSel(0); return; }
          if (isRight) { setSpringPage((pg) => (pg + 1) % _spTotalPg); setSpringMenuSel(0); return; }
          if (k === "enter" || k === "z") {
            if (springMenuSel >= _spPageItemCount) {
              setSpringMode("menu");
              setSpringMenuSel(0);
              setSpringPage(0);
              return;
            }
            const _spAbsIdx = _spCurPg * 10 + springMenuSel;
            if (inv[_spAbsIdx]) { springDoSoak(_spAbsIdx); setSpringPage(0); setSpringMenuSel(0); }
            return;
          }
          return;
        }
        return;
      }
    return true;
  };
  const handleKey = useCallback(
    (e) => {
      const k = (e.key || "").toLowerCase();
      if (showSound) {
        if (!e.repeat && (k === "escape" || k === "x")) setShowSound?.(false);
        return;
      }
      if (showSettings || showTileEditor) return;
      if (k === "shift") {
        if (keyboardShiftRef) keyboardShiftRef.current = true;
        shiftRef.current = true;
      }
      if (isDashModifierKey(e)) {
        if (keyboardDashRef) keyboardDashRef.current = true;
        aRef.current = true;
      }
      /* テンキー多重 keydown をここで落とす（見渡す・メニュー・歩行すべて） */
      if (isDuplicateDirectionEvent(e)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
      /* メニュー開閉・トグルキー（x, c, i, m, escape）の押しっぱなしによる高速連続開閉（点滅）を防止。
         ※ s（足踏み・罠探索）や z（攻撃・調べる）、移動キーなどの長押し連続実行は維持する。 */
      if (isRepeatBlockedKey(e)) {
        e.preventDefault();
        return;
      }
      if (gamepadControlsOpen) {
        e.preventDefault();
        if (k === "escape" || k === "x") {
          setGamepadControlsOpen?.(false);
          return;
        }
        if (isKeyUp(e) || isKeyDown(e) || isKeyLeft(e) || isKeyRight(e)) {
          const guide = typeof document !== "undefined" ? document.querySelector("[data-gamepad-controls-guide]") : null;
          guide?.scrollBy({
            top: isKeyDown(e) ? 120 : isKeyUp(e) ? -120 : 0,
            left: isKeyRight(e) ? 120 : isKeyLeft(e) ? -120 : 0,
          });
        }
        return;
      }
      if (gamepadQuickOpen) {
        e.preventDefault();
        if (!e.repeat && (k === "escape" || k === "x" || k === "v")) {
          setGamepadQuickOpen?.(false);
          return;
        }
        if (!e.repeat && (k === "enter" || k === "z" || k === " ")) {
          const item = QUICK_MENU_ITEMS[gamepadQuickSel];
          if (item) runQuickAction?.(item.id);
          return;
        }
        const n = QUICK_MENU_ITEMS.length;
        const cols = 2;
        const dx = isKeyRight(e) ? 1 : isKeyLeft(e) ? -1 : 0;
        const dy = isKeyDown(e) ? 1 : isKeyUp(e) ? -1 : 0;
        if (dx !== 0 || dy !== 0) {
          setGamepadQuickSel?.((s) => {
            let col = s % cols;
            let row = Math.floor(s / cols);
            const rows = Math.ceil(n / cols);
            col = (col + dx + cols) % cols;
            row = (row + dy + rows) % rows;
            let next = row * cols + col;
            if (next >= n) next = n - 1;
            return next;
          });
        }
        return;
      }
      if (showScores && !showEnding) {
        e.preventDefault();
        if (k === "escape" || k === "x" || k === "enter" || k === " " || k === "z") {
          setShowScores(false);
          return;
        }
        const _scEl = document.querySelector("[data-scores-modal]");
        if (_scEl && (isKeyUp(e) || isKeyDown(e) || isKeyLeft(e) || isKeyRight(e))) {
          const up = isKeyUp(e) || isKeyLeft(e);
          _scEl.scrollTop = Math.max(0, _scEl.scrollTop + (up ? -96 : 96));
        }
        return;
      }
      if (showEnding) {
        e.preventDefault();
        if (showScores) {
          if (k === "escape" || k === "enter" || k === " " || k === "z") setShowScores(false);
          return;
        }
        if (endingView === "inventory" && (isKeyUp(e) || isKeyDown(e) || isKeyLeft(e) || isKeyRight(e))) {
          const _scrollDir = isKeyUp(e) || isKeyLeft(e) ? -1 : 1;
          const _inventoryEl = gameOverInventoryRef?.current;
          if (_inventoryEl) _inventoryEl.scrollTop = Math.max(0, _inventoryEl.scrollTop + _scrollDir * 96);
          return;
        }
        if (endingView === "log") {
          const _mlTotal = msgsRef.current?.length || 0;
          const _mlMax = Math.max(0, _mlTotal - 20);
          if (isKeyUp(e)) { setMsgLogScrollTop((s) => Math.max(0, s - 1)); return; }
          if (isKeyDown(e)) { setMsgLogScrollTop((s) => Math.min(_mlMax, s + 1)); return; }
          if (k === "m" || k === "x" || k === "escape" || k === "enter" || k === " " || k === "z") {
            setEndingView(null);
            return;
          }
          return;
        }
        if (endingView) {
          setEndingView(null);
          return;
        }
        if (isKeyUp(e) || isKeyLeft(e)) {
          setEndingSel((p) => (p - 1 + 5) % 5);
        } else if (isKeyDown(e) || isKeyRight(e)) {
          setEndingSel((p) => (p + 1) % 5);
        } else if (k === "enter" || k === " " || k === "z") {
          if (endingSel === 0) setShowScores(true);
          else if (endingSel === 1) setEndingView("map");
          else if (endingSel === 2) setEndingView("inventory");
          else if (endingSel === 3) { setEndingView("log"); setMsgLogScrollTop(Math.max(0, (msgsRef.current?.length || 0) - 20)); }
          else onDismissEnding?.();
        }
        return;
      }
      if (miniTip) {
        if (k === "escape" || k === "x" || k === "enter" || k === " " || k === "z") {
          e.preventDefault(); closeMiniTip?.();
        }
        return;
      }
      if (showSign) {
        if (k === "escape" || k === "x" || k === "enter" || k === " " || k === "z") {
          e.preventDefault(); setShowSign(null);
        }
        return;
      }
      if (exitHubConfirm) {
        if (isKeyUp(e) || isKeyLeft(e)) {
          e.preventDefault(); setExitHubSel(0);
        } else if (isKeyDown(e) || isKeyRight(e)) {
          e.preventDefault(); setExitHubSel(1);
        } else if (k === "enter" || k === " " || k === "z") {
          e.preventDefault();
          if (exitHubSel === 0) performExitToHub();
          else setExitHubConfirm(false);
        } else if (k === "escape" || k === "x") {
          e.preventDefault(); setExitHubConfirm(false);
        }
        return;
      }
      if (dead) {
        if (gameOverView === "inventory" && (isKeyUp(e) || isKeyDown(e) || isKeyLeft(e) || isKeyRight(e))) {
          e.preventDefault();
          const _scrollDir = isKeyUp(e) || isKeyLeft(e) ? -1 : 1;
          const _inventoryEl = gameOverInventoryRef?.current;
          if (_inventoryEl) _inventoryEl.scrollTop = Math.max(0, _inventoryEl.scrollTop + _scrollDir * 96);
          return;
        }
        if (gameOverView === "log") {
          e.preventDefault();
          const _mlTotal = msgsRef.current?.length || 0;
          const _mlMax = Math.max(0, _mlTotal - 20);
          if (isKeyUp(e)) { setMsgLogScrollTop((s) => Math.max(0, s - 1)); return; }
          if (isKeyDown(e)) { setMsgLogScrollTop((s) => Math.min(_mlMax, s + 1)); return; }
          if (k === "m" || k === "x" || k === "escape" || k === "enter" || k === " " || k === "z") {
            setGameOverView(null);
            return;
          }
          return;
        }
        if (gameOverView) {
          e.preventDefault();
          setGameOverView(null);
          return;
        }
        if (!showScores) {
          const _goCount = gameOverCanReturn ? 6 : 5;
          if (isKeyUp(e) || isKeyLeft(e)) {
            e.preventDefault();
            setGameOverSel((p) => (p - 1 + _goCount) % _goCount);
          } else if (isKeyDown(e) || isKeyRight(e)) {
            e.preventDefault();
            setGameOverSel((p) => (p + 1) % _goCount);
          } else if (k === "enter" || k === " " || k === "z") {
            e.preventDefault();
            if (gameOverSel === 0) init();
            else if (gameOverSel === 1) setShowScores(true);
            else if (gameOverSel === 2) { setShowScores(false); setGameOverView("map"); }
            else if (gameOverSel === 3) { setShowScores(false); setGameOverView("inventory"); }
            else if (gameOverSel === 4) { setShowScores(false); setGameOverView("log"); setMsgLogScrollTop(Math.max(0, (msgsRef.current?.length || 0) - 20)); }
            else if (gameOverSel === 5) performGameOverReturnToHub?.();
          }
        } else {
          if (k === "escape" || k === "enter" || k === " " || k === "z") {
            e.preventDefault(); setShowScores(false);
          }
        }
        return;
      }
      if (floorSelectMode) {
        e.preventDefault();
        const { player: _fsp } = sr.current || {};
        if (!_fsp) return;
        const _visited = getVisitedFloors(sr.current, _fsp.depth);
        const _vIdx = Math.max(0, _visited.indexOf(floorSelectMode.sel));
        const isUp   = isKeyUp(e);
        const isDown = isKeyDown(e);
        if (isUp) {
          if (_vIdx > 0) setFloorSelectMode({ sel: _visited[_vIdx - 1] });
          return;
        }
        if (isDown) {
          if (_vIdx < _visited.length - 1) setFloorSelectMode({ sel: _visited[_vIdx + 1] });
          return;
        }
        if (k === "z" || k === "enter") {
          const _f = floorSelectMode.sel;
          if (!_visited.includes(_f)) {
            setMsgs((prev) => [...prev.slice(-80), "まだ訪れていない階層には飛べない！"]);
            return;
          }
          const _ml = [];
          if (!sr.current.floors) sr.current.floors = {};
          const _floorChanged = _f !== _fsp.depth;
          const _saved = _floorChanged ? sr.current.floors[_f] : sr.current.dungeon;
          if (!_saved) {
            setMsgs((prev) => [...prev.slice(-80), "その階層のデータがない！"]);
            return;
          }
          const _d = _saved;
          const _maxDTp = sr.current.maxDepth;
          if (_maxDTp !== null && _f >= _maxDTp && !_d.isLastFloor && !_d.isTreasureRoom) {
            prepareLastFloor(_d, sr.current.dungeonType || "beginner");
          }
          const _tpDstK = playerFloorTeleportDest(_d);
          if (!_tpDstK) {
            setMsgs(prev => [...prev, "テレポート先がなかった！【呪】"]);
            return;
          }
          if (_floorChanged) {
            declareFloorExitTheft(_fsp, sr.current.dungeon, _ml);
            suspendFloor(sr.current.dungeon, _fsp);
            sr.current.floors[_fsp.depth] = sr.current.dungeon;
          }
          delete sr.current.floors[_f];
          _fsp.depth = _f;
          _fsp.x = _tpDstK.x; _fsp.y = _tpDstK.y;
          if (_floorChanged) resumeFloor(_d, _fsp);
          refreshFOV(_d, _fsp);
          synchronizeFloorArrival(sr.current, _d, { floorChanged: _floorChanged, spawnDelay: rng(10, 50) });
          sr.current.dungeon = _d;
          _ml.push(`${_f}階へテレポートした！【呪】`);
          endTurn(sr.current, _fsp, _ml);
          setFloorSelectMode(null);
          setMsgs((prev) => [...prev.slice(-80), ..._ml]);
          sr.current = { ...sr.current };
          setGs({ ...sr.current });
          return;
        }
        if (k === "x" || k === "escape") { setFloorSelectMode(null); return; }
        return;
      }
      if (tpSelectMode) {
        e.preventDefault();
        const { player: p, dungeon: dg } = sr.current || {};
        if (!p || !dg) return;
        const { cx, cy } = tpSelectMode;
        const isUp    = isKeyUp(e);
        const isDown  = isKeyDown(e);
        const isLeft  = isKeyLeft(e);
        const isRight = isKeyRight(e);
        const isUL = e.code === "Numpad7", isUR = e.code === "Numpad9";
        const isDL = e.code === "Numpad1", isDR = e.code === "Numpad3";
        let ncx = cx, ncy = cy;
        if (isUp)    ncy = Math.max(0, cy - 1);
        else if (isDown)  ncy = Math.min(MH - 1, cy + 1);
        else if (isLeft)  ncx = Math.max(0, cx - 1);
        else if (isRight) ncx = Math.min(MW - 1, cx + 1);
        else if (isUL) { ncx = Math.max(0, cx - 1); ncy = Math.max(0, cy - 1); }
        else if (isUR) { ncx = Math.min(MW - 1, cx + 1); ncy = Math.max(0, cy - 1); }
        else if (isDL) { ncx = Math.max(0, cx - 1); ncy = Math.min(MH - 1, cy + 1); }
        else if (isDR) { ncx = Math.min(MW - 1, cx + 1); ncy = Math.min(MH - 1, cy + 1); }
        if (ncx !== cx || ncy !== cy) { setTpSelectMode({ cx: ncx, cy: ncy }); return; }
        const doTpConfirm = (tx, ty) => {
          const ml = [];
          const _tpFromX = p.x, _tpFromY = p.y;
          if (resolveBlessedTeleportSelection(dg, p, ml, tx, ty)) {
            pushPlayerTeleportAnim(_tpFromX, _tpFromY, p.x, p.y);
          }
          endTurn(sr.current, p, ml);
          setTpSelectMode(null);
          setMsgs((prev) => [...prev.slice(-80), ...ml]);
          sr.current = { ...sr.current };
          setGs({ ...sr.current });
        };
        if (k === "z" || k === "enter") { doTpConfirm(cx, cy); return; }
        if (k === "x" || k === "escape") {
          doTpConfirm();
          return;
        }
        return;
      }
      if (msgLogMode) {
        e.preventDefault();
        const _mlTotal = msgsRef.current.length;
        const _mlMax = Math.max(0, _mlTotal - 20);
        const isUpML = isKeyUp(e);
        const isDownML = isKeyDown(e);
        if (isUpML) { setMsgLogScrollTop((s) => Math.max(0, s - 1)); return; }
        if (isDownML) { setMsgLogScrollTop((s) => Math.min(_mlMax, s + 1)); return; }
        if (k === "m" || k === "x" || k === "escape") { setMsgLogMode(false); return; }
        return;
      }
      if (mapMode) {
        e.preventDefault();
        if (k === " " || k === "x" || k === "escape") setMapMode(null);
        return;
      }
      if (lookMode) {
        e.preventDefault();
        const { player: p2, dungeon: dg2 } = sr.current || {};
        if (!p2 || !dg2) return;
        const { cx, cy } = lookMode;
        const isUp    = isKeyUp(e);
        const isDown  = isKeyDown(e);
        const isLeft  = isKeyLeft(e);
        const isRight = isKeyRight(e);
        const isUL = e.code === "Numpad7", isUR = e.code === "Numpad9";
        const isDL = e.code === "Numpad1", isDR = e.code === "Numpad3";
        let ncx = cx, ncy = cy;
        if (isUp)         ncy = Math.max(0, cy - 1);
        else if (isDown)  ncy = Math.min(MH - 1, cy + 1);
        else if (isLeft)  ncx = Math.max(0, cx - 1);
        else if (isRight) ncx = Math.min(MW - 1, cx + 1);
        else if (isUL) { ncx = Math.max(0, cx - 1); ncy = Math.max(0, cy - 1); }
        else if (isUR) { ncx = Math.min(MW - 1, cx + 1); ncy = Math.max(0, cy - 1); }
        else if (isDL) { ncx = Math.max(0, cx - 1); ncy = Math.min(MH - 1, cy + 1); }
        else if (isDR) { ncx = Math.min(MW - 1, cx + 1); ncy = Math.min(MH - 1, cy + 1); }
        if (ncx !== cx || ncy !== cy) {
          const _ldx = ncx - cx, _ldy = ncy - cy;
          if (aRef.current) {
            /* ルック・ダッシュ：通常ダッシュと同じ停止条件でカーソルを移動 */
            const _ldk = (x, y) => y * MW + x;
            const _lRoomSet = new Set();
            for (const r of (dg2.rooms || []))
              for (let ry = r.y; ry < r.y + r.h; ry++)
                for (let rx = r.x; rx < r.x + r.w; rx++)
                  _lRoomSet.add(_ldk(rx, ry));
            const _lItemMap = new Map();
            for (const i of (dg2.items || []))
              if (!_lItemMap.has(_ldk(i.x, i.y))) _lItemMap.set(_ldk(i.x, i.y), i);
            const _lGetPerps = (x, y) =>
              (_ldx !== 0 ? [[0,-1],[0,1]] : [[-1,0],[1,0]])
                .filter(([sdx, sdy]) => {
                  const sx = x + sdx, sy = y + sdy;
                  return sx >= 0 && sx < MW && sy >= 0 && sy < MH &&
                    dg2.map[sy][sx] !== T.WALL && dg2.map[sy][sx] !== T.BWALL;
                }).length;
            const _lStartInWall = dg2.map[cy]?.[cx] === T.WALL || dg2.map[cy]?.[cx] === T.BWALL;
            const _lStartInRoom = _lRoomSet.has(_ldk(cx, cy));
            let _lcx = cx, _lcy = cy, _lPrevPerps = _lGetPerps(cx, cy);
            for (let _ls = 0; _ls < 50; _ls++) {
              const nx = _lcx + _ldx, ny = _lcy + _ldy;
              if (nx < 0 || nx >= MW || ny < 0 || ny >= MH) break;
              const _nTile = dg2.map[ny]?.[nx];
              if (_nTile === T.WALL || _nTile === T.BWALL) break;
              _lcx = nx; _lcy = ny;
              /* 壁内スタート：最初の床タイルで停止 */
              if (_lStartInWall) break;
              /* 通常停止条件 */
              if (_lItemMap.has(_ldk(_lcx, _lcy))) break;
              if (dg2.traps?.find(t => t.x === _lcx && t.y === _lcy)) break;
              if (dg2.map[_lcy][_lcx] === T.SD || dg2.map[_lcy][_lcx] === T.SU) break;
              if (dg2.springs?.find(s => s.x === _lcx && s.y === _lcy)) break;
              if (dg2.bigboxes?.find(b => b.x === _lcx && b.y === _lcy)) break;
              const _lCurInRoom = _lRoomSet.has(_ldk(_lcx, _lcy));
              const _lCurPerps = _lGetPerps(_lcx, _lcy);
              const _lfnx = _lcx + _ldx, _lfny = _lcy + _ldy;
              const _lNextBlocked = _lfnx < 0 || _lfnx >= MW || _lfny < 0 || _lfny >= MH ||
                dg2.map[_lfny]?.[_lfnx] === T.WALL || dg2.map[_lfny]?.[_lfnx] === T.BWALL;
              if (_lStartInRoom) {
                if (!_lCurInRoom || _lNextBlocked) break;
              } else {
                if ((_lCurPerps > _lPrevPerps && _lCurPerps > 0) || _lNextBlocked) break;
              }
              _lPrevPerps = _lCurPerps;
            }
            if (_lcx !== cx || _lcy !== cy) {
              setLookMode({ cx: _lcx, cy: _lcy });
              const _ldesc = getLookDesc(_lcx, _lcy, dg2);
              if (_ldesc) setMsgs(prev => [...prev.slice(-80), `[見渡す] ${_ldesc}`]);
            }
            return;
          }
          setLookMode({ cx: ncx, cy: ncy });
          const _lookDesc = getLookDesc(ncx, ncy, dg2);
          if (_lookDesc) setMsgs(prev => [...prev.slice(-80), `[見渡す] ${_lookDesc}`]);
          return;
        }
        if (k === "x" || k === "escape") {
          setLookMode(null);
          setMsgs(prev => [...prev.slice(-80), "見渡しを終了した。"]);
          return;
        }
        return;
      }
      if (showInv) {
        const inv = sr.current?.player?.inventory || [];
        const _p2 = sr.current?.player;
        const _dg2 = sr.current?.dungeon;
        const _fl2 = _dg2 && _p2 ? listFloorInventoryEntries(_dg2, _p2.x, _p2.y, {
          allBcKnown: !!sr.current?.allBcKnown,
          bbFakeNames: sr.current?.bbFakeNames,
          ident: sr.current?.ident,
          identifiedBigboxes: sr.current?.identifiedBigboxes,
          allowEmbeddedItems: (_p2.wallWalkTurns || 0) > 0 && [T.WALL, T.BWALL].includes(_dg2.map?.[_p2.y]?.[_p2.x]),
        }) : { items: [], traps: [], all: [] };
        const _flItems2 = _fl2.items;
        const _flTraps2 = _fl2.traps;
        const _flAll2 = _fl2.all;
        const _hasFl2 = _flAll2.length > 0;
        const _invTotalPg2 = Math.ceil(inv.length / 10) || 1;
        /* 登録モードでは足元ページを出さず、所持品だけを選ばせる */
        const totalPages = _invTotalPg2 + (!registerMode && _hasFl2 ? 1 : 0);
        const _isFloorPg2 = !registerMode && _hasFl2 && invPage === _invTotalPg2;
        const pageItems = _isFloorPg2 ? [] : inv.slice(invPage * 10, (invPage + 1) * 10);
        const _flPageItems2 = _isFloorPg2 ? _flAll2 : [];
        const len = _isFloorPg2 ? _flPageItems2.length : pageItems.length;
        const absIdx = selIdx !== null ? invPage * 10 + selIdx : null;
        const getActs = (it, ai) => {
          const a = [];
          if (canUse(it))
            a.push({
              label: useLabel(it),
              fn: () => invActRef.current?.use?.(ai),
            });
          if (canShowPotTakeAction(it, gs?.ident, gs?.allBcKnown))
            a.push({
              label: "出す",
              fn: () => invActRef.current?.openTakePot?.({ potIdx: ai }),
            });
          if (it.type === "spellbook")
            a.push({ label: "読む", fn: () => invActRef.current?.readSpellbook?.(ai) });
          if (it.type === "arrow")
            a.push({ label: "射る", fn: () => invActRef.current?.shoot?.(ai) });
          if (it.type === "wand")
            a.push({ label: "振る", fn: () => invActRef.current?.wave?.(ai) });
          if (it.type === "wand")
            a.push({
              label: "壊す",
              fn: () => invActRef.current?.breakWand?.(ai),
            });
          if (it.type === "marker")
            a.push({ label: "書く", fn: () => invActRef.current?.useMarker?.(ai) });
          if (it.type === "pot")
            a.push({
              label: "割る",
              fn: () => invActRef.current?.breakPot?.(ai),
            });
          if (!it.noDrop)
            a.push({ label: "置く", fn: () => invActRef.current?.drop?.(ai) });
          const _isCursedEquipped = it.cursed && (
            gs?.player?.weapon === it || gs?.player?.armor === it || (gs?.player?.rings || []).includes(it)
          );
          if (_flItems2.length > 0 && !_isCursedEquipped && !it.noDrop)
            a.push({ label: "交換", fn: () => invActRef.current?.swap?.(ai) });
          if (!_isCursedEquipped && !it.noThrow)
            a.push({
              label: it.type === "arrow" ? "投げる(束)" : "投げる",
              fn: () => invActRef.current?.throw?.(ai),
            });
          a.push({
            label: "説明",
            fn: () => setShowDesc((p) => (p === ai ? null : ai)),
          });
          const _nik = getIdentKey(it);
          if (_nik && gs?.ident && !gs.ident.has(_nik) && !it._hitokuibako?.identified) {
            a.push({
              label: "名付ける",
              fn: () => {
                setNicknameMode({ identKey: _nik });
                setNicknameInput(gs?.nicknames?.[_nik] || '');
                setShowInv(false); setSelIdx(null); setShowDesc(null);
              },
            });
          }
          return a;
        };
        const getFloorActs2 = (entry) => {
          const _role2 = floorEntryRole(entry, _flItems2, _flTraps2);
          const _j2 = _flAll2.indexOf(entry);
          const _descAct = { label: "説明", fn: () => setShowDesc((p) => (p === 10000 + _j2 ? null : 10000 + _j2)) };
          if (_role2 === "trap") {
            if (isNonSteppableFloorTrap(entry)) return [_descAct];
            return [
              { label: "踏む", fn: () => invActRef.current?.floorTrap?.(entry) },
              _descAct,
            ];
          }
          if (_role2 === "stair") {
            return [
              { label: floorUseLabel(entry, gs?.player), fn: () => invActRef.current?.floorStair?.(entry) },
              _descAct,
            ];
          }
          if (_role2 === "bigbox") {
            return [
              { label: floorUseLabel(entry, gs?.player), fn: () => invActRef.current?.floorBigbox?.(entry) },
              _descAct,
            ];
          }
          if (_role2 === "spring") {
            return [
              { label: floorUseLabel(entry, gs?.player), fn: () => invActRef.current?.floorSpring?.(entry) },
              _descAct,
            ];
          }
          if (_role2 === "gacha") {
            return [
              { label: floorUseLabel(entry, gs?.player), fn: () => invActRef.current?.floorGacha?.(entry) },
              _descAct,
            ];
          }
          if (_role2 === "altar") {
            return [
              { label: floorUseLabel(entry, gs?.player), fn: () => invActRef.current?.floorAltar?.(entry) },
              _descAct,
            ];
          }
          if (FLOOR_INFO_ROLES.has(_role2)) {
            return [_descAct];
          }
          const _isEquipType2 = ["weapon","armor","arrow","ring"].includes(entry.type);
          const acts2 = [];
          acts2.push({ label: "拾う", fn: () => invActRef.current?.floorPickup?.(entry) });
          if (entry.type !== "pot" && entry.type !== "goal" && entry.shopPrice == null && entry._shopId == null && getPotInputTargets(_p2, _dg2).length > 0) {
            acts2.push({ label: "壺に入れる", fn: () => invActRef.current?.floorItemOpenPutMode?.(entry) });
          }
          const _addFloorAct2 = (label, actionFn, skipCap = false, keepInv = false) => {
            acts2.push({ label, fn: () => invActRef.current?.floorItemAction?.(entry, actionFn, skipCap, keepInv) });
          };
          if (entry.type === "pot") {
            acts2.push({ label: "入れる", fn: () => invActRef.current?.floorOpenPutMode?.(entry) });
            if (canShowPotTakeAction(entry, gs?.ident, gs?.allBcKnown)) {
              acts2.push({ label: "出す", fn: () => invActRef.current?.floorOpenTakeMode?.(entry) });
            }
          } else if (entry.type === "marker") {
            acts2.push({ label: "書く", fn: () => invActRef.current?.floorPen?.(entry) });
          } else if (canUse(entry)) {
            _addFloorAct2(useLabel(entry), (idx) => invActRef.current?.use?.(idx), !_isEquipType2, _isEquipType2 || entry.type === "scroll");
          }
          if (entry.type === "spellbook") _addFloorAct2("読む", (idx) => invActRef.current?.readSpellbook?.(idx), true, false);
          if (entry.type === "arrow") _addFloorAct2("射る", (idx) => invActRef.current?.shoot?.(idx), true, true);
          if (entry.type === "wand") acts2.push({ label: "振る", fn: () => invActRef.current?.floorWaveWand?.(entry) });
          if (entry.type === "wand") _addFloorAct2("壊す", (idx) => invActRef.current?.breakWand?.(idx), true, false);
          if (entry.type === "pot") _addFloorAct2("割る", (idx) => invActRef.current?.breakPot?.(idx), true, false);
          _addFloorAct2(entry.type === "arrow" ? "投げる(束)" : "投げる", (idx) => invActRef.current?.throw?.(idx), true, true);
          acts2.push(_descAct);
          return acts2;
        };
        if (invMenuSel !== null) {
          if (k === "escape" || k === "x") {
            e.preventDefault();
            setInvMenuSel(null);
            return;
          }
          const isLeft = isKeyLeft(e);
          const isRight = isKeyRight(e);
          if ((isLeft || isRight) && selIdx !== null) {
            e.preventDefault();
            if (_isFloorPg2 && _flPageItems2[selIdx]) {
              const acts = getFloorActs2(_flPageItems2[selIdx]);
              setInvMenuSel((p) => (p + (isRight ? 1 : -1) + acts.length) % acts.length);
            } else if (!_isFloorPg2 && pageItems[selIdx]) {
              const acts = getActs(pageItems[selIdx], absIdx);
              setInvMenuSel((p) => (p + (isRight ? 1 : -1) + acts.length) % acts.length);
            }
            return;
          }
          if ((k === "enter" || k === "z") && selIdx !== null) {
            e.preventDefault();
            if (_isFloorPg2 && _flPageItems2[selIdx]) {
              const acts = getFloorActs2(_flPageItems2[selIdx]);
              if (invMenuSel >= 0 && invMenuSel < acts.length) {
                acts[invMenuSel].fn();
                setInvMenuSel(null);
              }
            } else if (!_isFloorPg2 && pageItems[selIdx]) {
              const acts = getActs(pageItems[selIdx], absIdx);
              if (invMenuSel >= 0 && invMenuSel < acts.length) {
                acts[invMenuSel].fn();
                setInvMenuSel(null);
              }
            }
            return;
          }
          return;
        }
        const isUp = isKeyUp(e);
        const isDown = isKeyDown(e);
        const isLeft = isKeyLeft(e);
        const isRight = isKeyRight(e);
        if (k === "escape" || k === "x" || k === "i") {
          e.preventDefault();
          setShowInv(false);
          setRegisterMode?.(false);
          dropModeRef.current = false;
          setDropMode(false);
          setInvPage(0);
          setSelIdx(null);
          setShowDesc(null);
          return;
        }
        if ((isUp || isDown) && len > 0) {
          e.preventDefault();
          setSelIdx((prev) => {
            if (prev === null) return isDown ? 0 : len - 1;
            return (prev + (isDown ? 1 : -1) + len) % len;
          });
          setShowDesc(null);
          return;
        }
        if (isLeft || isRight) {
          e.preventDefault();
          const newPage =
            (invPage + (isRight ? 1 : -1) + totalPages) % totalPages;
          setInvPage(newPage);
          setSelIdx(0);
          setInvMenuSel(null);
          setShowDesc(null);
          return;
        }
        if ((k === "enter" || k === "z") && selIdx !== null) {
          e.preventDefault();
          if (registerMode && pageItems[selIdx]) {
            invActRef.current?.register?.(invPage * 10 + selIdx);
          } else if (_isFloorPg2 && _flPageItems2[selIdx]) {
            setInvMenuSel(0);
          } else if (!_isFloorPg2 && pageItems[selIdx]) {
            if (dropModeRef.current) {
              invActRef.current?.drop?.(invPage * 10 + selIdx);
            } else {
              setInvMenuSel(0);
            }
          }
          return;
        }
        if (k === "s" && !_isFloorPg2 && !registerMode) {
          e.preventDefault();
          sortInventory();
          return;
        }
        if (k === "d" && !_isFloorPg2 && !registerMode) {
          e.preventDefault();
          const newMode = !dropModeRef.current;
          dropModeRef.current = newMode;
          setDropMode(newMode);
          return;
        }
        return;
      }
      if (facingMode) {
        const npm2 = {
          Numpad8: [0, -1],
          Numpad2: [0, 1],
          Numpad4: [-1, 0],
          Numpad6: [1, 0],
          Numpad7: [-1, -1],
          Numpad9: [1, -1],
          Numpad1: [-1, 1],
          Numpad3: [1, 1],
        };
        const _npmFaceCard = { Numpad8: "up", Numpad2: "down", Numpad4: "left", Numpad6: "right" };
        const _isArrowF = k === "arrowup" || k === "arrowdown" || k === "arrowleft" || k === "arrowright";
        const _isNpmCardF = e.code in _npmFaceCard;
        if (shiftRef?.current && (_isArrowF || _isNpmCardF)) {
          e.preventDefault();
          const _dmap = { arrowup: "up", arrowdown: "down", arrowleft: "left", arrowright: "right" };
          const _dir = _isArrowF ? _dmap[k] : _npmFaceCard[e.code];
          if (arrowHeldRef) arrowHeldRef.current[_dir] = true;
          const _h = arrowHeldRef?.current || {};
          const _sdx = (_h.right ? 1 : 0) - (_h.left ? 1 : 0);
          const _sdy = (_h.down ? 1 : 0) - (_h.up ? 1 : 0);
          if (_sdx !== 0 && _sdy !== 0) {
            if (sr.current) { sr.current.player.facing = { dx: _sdx, dy: _sdy }; setGs({ ...sr.current }); }
            if (tHeldRef.current) {
              tUsedDirRef.current = true;
            } else {
              setFacingMode(false);
            }
          }
          return;
        }
        const fdir =
          npm2[e.code] ||
          (k === "arrowup"
            ? [0, -1]
            : k === "arrowdown"
              ? [0, 1]
              : k === "arrowleft"
                ? [-1, 0]
                : k === "arrowright"
                  ? [1, 0]
                  : null);
        if (fdir) {
          e.preventDefault();
          if (sr.current) {
            sr.current.player.facing = { dx: fdir[0], dy: fdir[1] };
            setGs({ ...sr.current });
          }
          if (tHeldRef.current) {
            tUsedDirRef.current = true;
          } else {
            setFacingMode(false);
          }
          return;
        }
        if (k === "t" || k === "escape") {
          e.preventDefault();
          if (k === "t") {
            if (e.repeat) return;
            const _p = sr.current?.player;
            const _dg = sr.current?.dungeon;
            if (_p && _dg && cycleFaceAdjacentEnemy(_p, _dg)) {
              tFacedEnemyRef.current = true;
              setGs({ ...sr.current });
              return;
            }
          }
          setFacingMode(false);
          return;
        }
        return;
      }
      if (handleDialogModalKey(e) !== false) return;
      if (throwMode !== null) {
        if (k === "escape" || k === "x") {
          e.preventDefault();
          setThrowMode(null);
          setMsgs((prev) => [...prev.slice(-80), "やめた。"]);
          return;
        }
        const numpadThrow = {
          Numpad1: [-1, 1],
          Numpad2: [0, 1],
          Numpad3: [1, 1],
          Numpad4: [-1, 0],
          Numpad6: [1, 0],
          Numpad7: [-1, -1],
          Numpad8: [0, -1],
          Numpad9: [1, -1],
        };
        const _npmThrowCard = { Numpad8: "up", Numpad2: "down", Numpad4: "left", Numpad6: "right" };
        if (e.code in numpadThrow) {
          e.preventDefault();
          /* 投擲方向もテンキーは1回だけ（下の Arrow 分岐と二重にしない） */
          if (shiftRef?.current && e.code in _npmThrowCard) {
            if (arrowHeldRef) arrowHeldRef.current[_npmThrowCard[e.code]] = true;
            const _h = arrowHeldRef?.current || {};
            const _sdx = (_h.right ? 1 : 0) - (_h.left ? 1 : 0);
            const _sdy = (_h.down ? 1 : 0) - (_h.up ? 1 : 0);
            if (_sdx !== 0 && _sdy !== 0) execRef.current?.(_sdx, _sdy);
            return;
          }
          execRef.current?.(numpadThrow[e.code][0], numpadThrow[e.code][1]);
          return;
        }
        const km = {
          arrowup: [0, -1],
          arrowdown: [0, 1],
          arrowleft: [-1, 0],
          arrowright: [1, 0],
        };
        if (km[k]) {
          e.preventDefault();
          if (isNumpadEvent(e)) return;
          if (bigboxMode || gachaMode || springMode || putMode || markerMode || spellListMode || debugSpellMode || msgLogMode) {
            return;
          }
          /* Shift+矢印：2方向同時押しで斜め方向選択 */
          if (shiftRef?.current) {
            const _dmap = { arrowup: "up", arrowdown: "down", arrowleft: "left", arrowright: "right" };
            if (arrowHeldRef) arrowHeldRef.current[_dmap[k]] = true;
            const _h = arrowHeldRef?.current || {};
            const _sdx = (_h.right ? 1 : 0) - (_h.left ? 1 : 0);
            const _sdy = (_h.down ? 1 : 0) - (_h.up ? 1 : 0);
            if (_sdx !== 0 && _sdy !== 0) {
              execRef.current?.(_sdx, _sdy);
            }
            return;
          }
          execRef.current?.(km[k][0], km[k][1]);
        }
        return;
      }
      if (k === "i" || k === "x" || k === "escape") {
        e.preventDefault();
        act("inventory");
        return;
      }
      if (showInv) return;
      /* ===== ダンジョン移動（テンキー・矢印をここで一度だけ処理） ===== */
      if (bigboxMode || gachaMode || springMode || putMode || markerMode || spellListMode || debugSpellMode || msgLogMode || (shopModeRef?.current ?? shopMode) || throwMode !== null) {
        /* 投擲方向は throwMode ブロック側。ここでは移動しない */
      } else {
        const npm = {
          Numpad1: [-1, 1], Numpad2: [0, 1], Numpad3: [1, 1],
          Numpad4: [-1, 0], Numpad5: [0, 0], Numpad6: [1, 0],
          Numpad7: [-1, -1], Numpad8: [0, -1], Numpad9: [1, -1],
        };
        const km = {
          arrowup: [0, -1], arrowdown: [0, 1], arrowleft: [-1, 0], arrowright: [1, 0],
        };
        const _npmCardinal = { Numpad8: "up", Numpad2: "down", Numpad4: "left", Numpad6: "right" };
        let dx = null, dy = null;

        if (isNumpadEvent(e)) {
          const npmCode = (e.code && e.code.startsWith("Numpad"))
            ? e.code
            : ({ ArrowUp: "Numpad8", ArrowDown: "Numpad2", ArrowLeft: "Numpad4", ArrowRight: "Numpad6" }[e.key]);
          if (npmCode && npm[npmCode] !== undefined) {
            e.preventDefault();
            /* Shift+テンキー縦横：2方向同時押しでのみ斜め */
            if (aRef?.current) {
              [dx, dy] = npm[npmCode];
            } else if (shiftRef?.current && npmCode in _npmCardinal) {
              if (arrowHeldRef) arrowHeldRef.current[_npmCardinal[npmCode]] = true;
              const _h = arrowHeldRef?.current || {};
              const _sdx = (_h.right ? 1 : 0) - (_h.left ? 1 : 0);
              const _sdy = (_h.down ? 1 : 0) - (_h.up ? 1 : 0);
              if (_sdx !== 0 && _sdy !== 0) { dx = _sdx; dy = _sdy; }
              else { return; }
            } else {
              [dx, dy] = npm[npmCode];
            }
          }
        } else if (km[k]) {
          e.preventDefault();
          if (aRef?.current) {
            [dx, dy] = km[k];
          } else if (shiftRef?.current) {
            const _dmap = { arrowup: "up", arrowdown: "down", arrowleft: "left", arrowright: "right" };
            if (arrowHeldRef) arrowHeldRef.current[_dmap[k]] = true;
            const _h = arrowHeldRef?.current || {};
            const _sdx = (_h.right ? 1 : 0) - (_h.left ? 1 : 0);
            const _sdy = (_h.down ? 1 : 0) - (_h.up ? 1 : 0);
            if (_sdx !== 0 && _sdy !== 0) { dx = _sdx; dy = _sdy; }
            else { return; }
          } else {
            [dx, dy] = km[k];
          }
        }

        if (dx !== null && dy !== null) {
          if (dx === 0 && dy === 0) runWaitHoldAction("Numpad5", "wait", e);
          else if (aRef.current) doDash(dx, dy);
          else act("move", dx, dy);
          return;
        }
      }
      if (k === "w" && !showInv && !bigboxMode && !gachaMode && !springMode && !throwMode && !putMode) {
        e.preventDefault();
        const { player: _lp, dungeon: _ld } = sr.current || {};
        if (_lp && _ld) {
          setLookMode({ cx: _lp.x, cy: _lp.y });
          const _initDesc = getLookDesc(_lp.x, _lp.y, _ld);
          setMsgs(prev => [...prev.slice(-80), `[見渡す] 矢印キーで移動、xでキャンセル / ${_initDesc}`]);
        }
        return;
      }
      if (k === "m" && !showInv && !bigboxMode && !gachaMode && !springMode && !throwMode && !putMode && !spellListMode && !debugSpellMode) {
        e.preventDefault();
        const _mlTotal = msgsRef.current.length;
        setMsgLogScrollTop(Math.max(0, _mlTotal - 20));
        setMsgLogMode(true);
        return;
      }
      if (k === "v" && !showInv && !bigboxMode && !gachaMode && !springMode && !throwMode && !putMode && !spellListMode && !debugSpellMode && !markerMode && !lookMode && !mapMode && !msgLogMode && !facingMode) {
        e.preventDefault();
        setGamepadQuickSel?.(0);
        setGamepadQuickOpen?.(true);
        return;
      }
      if ((k === "0" || e.code === "Numpad0") && !showInv && !bigboxMode && !gachaMode && !springMode && !throwMode && !putMode && !spellListMode && !debugSpellMode && !markerMode && !lookMode && !mapMode && !msgLogMode && !facingMode) {
        e.preventDefault();
        setShowSettings?.(true);
        return;
      }
      if (k === ".") {
        e.preventDefault();
        runWaitHoldAction(".", "wait", e);
      } else if (k === " ") {
        e.preventDefault();
        setMapMode(true);
      } else if (k === "s") {
        e.preventDefault();
        runWaitHoldAction("s", "search_traps", e);
      } else if (k === "q") act("shoot_arrow");
      else if (k === ">") act("stairs_down");
      else if (k === "<") act("stairs_up");
      else if (k === "f") act("interact");
      else if (
        k === "z" &&
        !showInv &&
        !bigboxMode &&
        !gachaMode &&
        !springMode &&
        !throwMode &&
        !putMode
      ) {
        e.preventDefault();
        doExamineFront();
      } else if (
        k === "c" &&
        !showInv &&
        !springMode &&
        !throwMode &&
        !putMode &&
        !markerMode
      ) {
        e.preventDefault();
        setSpellListMode((f) => !f);
        setSpellMenuSel(0);
      } else if (
        k === "t" &&
        !showInv &&
        !springMode &&
        !throwMode &&
        !putMode
      ) {
        e.preventDefault();
        if (e.repeat) return;
        tHeldRef.current = true;
        tUsedDirRef.current = false;
        const _p = sr.current?.player;
        const _dg = sr.current?.dungeon;
        if (_p && _dg && cycleFaceAdjacentEnemy(_p, _dg)) {
          tFacedEnemyRef.current = true;
          setGs({ ...sr.current });
        } else {
          tFacedEnemyRef.current = false;
        }
        setFacingMode(true);
      }
    },
    [
      act,
      doDash,
      showInv,
      selIdx,
      invPage,
      invMenuSel,
      throwMode,
      springMode,
      springMenuSel,
      springPage,
      wishMode,
      springDrink,
      springDoSoak,
      putMode,
      putMenuSel,
      facingMode,
      setFacingMode,
      shopMode,
      shopMenuSel,
      bigboxMode,
      bigboxMenuSel,
      bigboxPutItem,
      bigboxPage,
      gachaMode,
      gachaMenuSel,
      setGachaMode,
      setGachaMenuSel,
      gachaRef,
      gachaDrawRef,
      altarRef,
      merchantRef,
      altarMode,
      altarMenuSel,
      merchantMode,
      merchantMenuSel,
      setAltarMode,
      setAltarMenuSel,
      setMerchantMode,
      setMerchantMenuSel,
      doOfferFood,
      doMerchantBuy,
      doMerchantSell,
      sortInventory,
      putPage,
      markerMode,
      markerMenuSel,
      markerPage,
      spellListMode,
      spellMenuSel,
      spellPage,
      debugSpellMode,
      debugSpellMenuSel,
      msgLogMode,
      msgLogScrollTop,
      dead,
      showEnding,
      gameOverSel,
      gameOverView,
      endingSel,
      endingView,
      showScores,
      showSound,
      setShowSound,
      showSettings,
      setShowSettings,
      showTileEditor,
      gamepadQuickOpen,
      gamepadQuickSel,
      setGamepadQuickOpen,
      setGamepadQuickSel,
      runQuickAction,
      gamepadControlsOpen,
      setGamepadControlsOpen,
      nicknameMode,
      identifyMode,
      revealMode,
      tpSelectMode,
      floorSelectMode,
      lookMode,
      mapMode,
      setMapMode,
      getLookDesc,
      showSign,
      miniTip,
      closeMiniTip,
      exitHubConfirm,
      exitHubSel,
      setExitHubConfirm,
      setExitHubSel,
      performExitToHub,
      gameOverCanReturn,
      performGameOverReturnToHub,
      onDismissEnding,
      setEndingSel,
      setEndingView,
      runWaitHoldAction,
    ],
  );
  handleKeyRef.current = handleKey;

  const handleKeyUp = useCallback((e) => {
    const k = e.key ? e.key.toLowerCase() : "";
    if (k === "." || k === "s" || e.code === "Numpad5") {
      const releasedKey = e.code === "Numpad5" ? "Numpad5" : k;
      if (!waitHoldRef.current.key || waitHoldRef.current.key === releasedKey) {
        waitHoldRef.current = { key: null, state: createWaitHoldState() };
      }
    }
    if (k === "t") {
      tHeldRef.current = false;
      if (tUsedDirRef.current || tFacedEnemyRef.current) {
        setFacingMode(false);
      }
      tUsedDirRef.current = false;
      tFacedEnemyRef.current = false;
    }
  }, [setFacingMode]);
  handleKeyUpRef.current = handleKeyUp;

  /* グローバルに keydown / keyup は常に1本。HMR 後も古い listener を必ず外す */
  useEffect(() => {
    const onKeyDown = (e) => {
      unlockAudio();
      handleKeyRef.current?.(e);
    };
    const onKeyUp = (e) => handleKeyUpRef.current?.(e);
    const onBlur = () => {
      waitHoldRef.current = { key: null, state: createWaitHoldState() };
    };
    if (typeof window !== "undefined") {
      if (window[ROGUE_KD]) {
        window.removeEventListener("keydown", window[ROGUE_KD], true);
      }
      if (window[ROGUE_KU]) {
        window.removeEventListener("keyup", window[ROGUE_KU], true);
      }
      window[ROGUE_KD] = onKeyDown;
      window[ROGUE_KU] = onKeyUp;
      window.addEventListener("keydown", onKeyDown, true);
      window.addEventListener("keyup", onKeyUp, true);
      window.addEventListener("blur", onBlur);
    }
    return () => {
      if (typeof window !== "undefined") {
        window.removeEventListener("blur", onBlur);
        if (window[ROGUE_KD] === onKeyDown) {
          window.removeEventListener("keydown", onKeyDown, true);
          delete window[ROGUE_KD];
        }
        if (window[ROGUE_KU] === onKeyUp) {
          window.removeEventListener("keyup", onKeyUp, true);
          delete window[ROGUE_KU];
        }
      }
    };
  }, []);
}
