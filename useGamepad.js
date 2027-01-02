import { useEffect, useRef, useState, useCallback } from "react";
import {
  BTN,
  A_TAP_MS,
  A_DOUBLE_TAP_MS,
  MOVE_REPEAT_MS,
  MOVE_REPEAT_DELAY_MS,
  GAMEPLAY_MOVE_REPEAT_MS,
  GAMEPLAY_MOVE_REPEAT_DELAY_MS,
  QUICK_MENU_ITEMS,
  pickFirstGamepad,
  snapshotButtons,
  edgeDown,
  edgeUp,
  buttonPressed,
  hasNearbyMonster,
  createWaitHoldState,
  stepContinuousWaitHold,
  readMoveDir,
  readLookDir,
} from "./gamepadInput.js";
import { cycleFaceAdjacentEnemy } from "./faceAdjacent.js";
import { findRegisteredUse, registeredUseAction } from "./registeredItem.js";

const QUICK_MENU_COLS = 2;
const WAIT_REPEAT_MS = 130;

function setGamepadModifier(aggregateRef, keyboardRef, gamepadRef, pressed) {
  if (gamepadRef) gamepadRef.current = pressed;
  if (aggregateRef) aggregateRef.current = !!keyboardRef?.current || pressed;
}

function fireKey(key, code, type = "keydown") {
  if (typeof window === "undefined") return;
  const ev = new KeyboardEvent(type, {
    key,
    code,
    bubbles: true,
    cancelable: true,
  });
  window.dispatchEvent(ev);
}

function dirToArrow(dx, dy) {
  if (dx === -1 && dy === -1) return { key: "7", code: "Numpad7" };
  if (dx === 0 && dy === -1) return { key: "ArrowUp", code: "ArrowUp" };
  if (dx === 1 && dy === -1) return { key: "9", code: "Numpad9" };
  if (dx === -1 && dy === 0) return { key: "ArrowLeft", code: "ArrowLeft" };
  if (dx === 1 && dy === 0) return { key: "ArrowRight", code: "ArrowRight" };
  if (dx === -1 && dy === 1) return { key: "1", code: "Numpad1" };
  if (dx === 0 && dy === 1) return { key: "ArrowDown", code: "ArrowDown" };
  if (dx === 1 && dy === 1) return { key: "3", code: "Numpad3" };
  return null;
}

/**
 * モーダル表示中用の4方向正規化。
 * スティック等の斜め入力を上下左右（Arrow*）に丸め、メニューでの斜め誤爆を防ぐ。
 */
function modalDirToArrow(dx, dy) {
  if (dy < 0 && dx === 0) return { key: "ArrowUp", code: "ArrowUp" };
  if (dy > 0 && dx === 0) return { key: "ArrowDown", code: "ArrowDown" };
  if (dx < 0 && dy === 0) return { key: "ArrowLeft", code: "ArrowLeft" };
  if (dx > 0 && dy === 0) return { key: "ArrowRight", code: "ArrowRight" };
  if (Math.abs(dy) >= Math.abs(dx)) {
    return dy < 0
      ? { key: "ArrowUp", code: "ArrowUp" }
      : { key: "ArrowDown", code: "ArrowDown" };
  }
  return dx < 0
    ? { key: "ArrowLeft", code: "ArrowLeft" }
    : { key: "ArrowRight", code: "ArrowRight" };
}

/**
 * モードに応じた方向キー選択。
 * 見渡す(look)・投擲/射撃(throw)・場所選択(tpSelect)は斜め含む8方向を許可。
 * 一般メニュー・モーダルリストは上下左右の4方向に正規化。
 */
function getGamepadArrow({ isLook = false, isThrow = false, isTpSelect = false } = {}, dx, dy) {
  const isDirectional = isLook || isThrow || isTpSelect;
  return isDirectional ? dirToArrow(dx, dy) : modalDirToArrow(dx, dy);
}

function dpadPressed(gp) {
  return (
    buttonPressed(gp, BTN.UP) ||
    buttonPressed(gp, BTN.DOWN) ||
    buttonPressed(gp, BTN.LEFT) ||
    buttonPressed(gp, BTN.RIGHT)
  );
}

/** D-pad only (ignore stick) — avoids double-fire when pads mirror hat onto axes. */
function readDpadDir(gp) {
  if (!gp) return null;
  let dx = 0;
  let dy = 0;
  if (buttonPressed(gp, BTN.UP)) dy -= 1;
  if (buttonPressed(gp, BTN.DOWN)) dy += 1;
  if (buttonPressed(gp, BTN.LEFT)) dx -= 1;
  if (buttonPressed(gp, BTN.RIGHT)) dx += 1;
  if (dx === 0 && dy === 0) return null;
  return { dx: Math.sign(dx), dy: Math.sign(dy) };
}

/**
 * Gamepad → existing keyboard / act / doDash bridge.
 */
export function useGamepad({
  enabled = true,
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
  modalType,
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
  setRbHeldUi,
  getLookDesc,
  setMsgs,
  onOpenRegisterMode,
  registerModeRef,
}) {
  /* 呼び出し側所有の参照は、未指定の呼び出しでも落ちないよう補う
     （モード系の値は下で内部参照へ写すが、参照そのものは Game.jsx 側も読み書きする） */
  if (!aRef) aRef = { current: null };
  if (!shiftRef) shiftRef = { current: false };
  if (!keyboardDashRef) keyboardDashRef = { current: false };
  if (!gamepadDashRef) gamepadDashRef = { current: false };
  if (!keyboardShiftRef) keyboardShiftRef = { current: false };
  if (!gamepadShiftRef) gamepadShiftRef = { current: false };
  if (!arrowHeldRef) arrowHeldRef = { current: false };
  if (!invActRef) invActRef = { current: null };
  if (!showInvRef) showInvRef = { current: false };
  if (!dropModeRef) dropModeRef = { current: false };
  if (!spellListModeRef) spellListModeRef = { current: false };
  if (!spellConfirmRef) spellConfirmRef = { current: null };
  if (!msgsRef) msgsRef = { current: [] };
  const [quickOpen, setQuickOpen] = useState(false);
  const [quickSel, setQuickSel] = useState(0);
  const [controllerGuideOpen, setControllerGuideOpen] = useState(false);
  const [ltHeld, setLtHeld] = useState(false);
  const ltHeldUiRef = useRef(false);
  const [rbHeld, setRbHeld] = useState(false);
  const rbHeldUiRef = useRef(false);
  const quickOpenRef = useRef(false);
  quickOpenRef.current = quickOpen;
  const controllerGuideRef = useRef(false);
  controllerGuideRef.current = controllerGuideOpen;
  const quickSelRef = useRef(0);
  quickSelRef.current = quickSel;
  const facingModeRef = useRef(!!facingMode);
  facingModeRef.current = !!facingMode;
  const showSettingsRef = useRef(!!showSettings);
  showSettingsRef.current = !!showSettings;
  const showSoundRef = useRef(!!showSound);
  showSoundRef.current = !!showSound;
  const showScoresRef = useRef(!!showScores);
  showScoresRef.current = !!showScores;
  const lookModeRef = useRef(lookMode);
  lookModeRef.current = lookMode;
  const mapModeRef = useRef(mapMode);
  mapModeRef.current = mapMode;
  const msgLogModeRef = useRef(!!msgLogMode);
  msgLogModeRef.current = !!msgLogMode;
  const exitHubConfirmRef = useRef(!!exitHubConfirm);
  exitHubConfirmRef.current = !!exitHubConfirm;
  const throwModeRef = useRef(throwMode);
  throwModeRef.current = throwMode;
  const debugSpellModeRef = useRef(debugSpellMode);
  debugSpellModeRef.current = debugSpellMode;
  const modalTypeRef = useRef(modalType);
  modalTypeRef.current = modalType;
  const showSignRef = useRef(showSign);
  showSignRef.current = showSign;
  const miniTipRefPad = useRef(miniTip);
  miniTipRefPad.current = miniTip;
  const showTileEditorRefPad = useRef(!!showTileEditor);
  showTileEditorRefPad.current = !!showTileEditor;
  const showEndingRef = useRef(!!showEnding);
  showEndingRef.current = !!showEnding;
  const deadRef = useRef(!!dead);
  deadRef.current = !!dead;
  const spellMenuSelRef = useRef(Number(spellMenuSel) || 0);
  spellMenuSelRef.current = Number(spellMenuSel) || 0;
  const spellPageRef = useRef(Number(spellPage) || 0);
  spellPageRef.current = Number(spellPage) || 0;

  const prevBtnRef = useRef({});
  const aDownAtRef = useRef(0);
  const aUsedDashRef = useRef(false);
  const lastInventoryTapAtRef = useRef(0);
  const aDoubleTapPendingRef = useRef(false);
  const waitHoldRef = useRef(createWaitHoldState());
  const waitRepeatAtRef = useRef(0);
  const moveHeldRef = useRef(null);
  const rbWasHeldRef = useRef(false);
  const moveRepeatAtRef = useRef(0);
  const moveFirstAtRef = useRef(0);
  const lookStickActiveRef = useRef(false);
  const xHeldRef = useRef(false);
  const xUsedDirRef = useRef(false);

  const anyModalUi = useCallback(() => {
    /* modalType: spring/wish/bigbox/gacha/altar/merchant/shop/put/marker/
       spellList/tpSelect/look/map/floorSelect/identify/nickname/reveal/debugSpell など全部 */
    return !!(
      quickOpenRef.current ||
      controllerGuideRef.current ||
      showInvRef.current ||
      lookModeRef.current ||
      mapModeRef.current ||
      msgLogModeRef.current ||
      spellListModeRef.current ||
      exitHubConfirmRef.current ||
      showSettingsRef.current ||
      showSoundRef.current ||
      showScoresRef.current ||
      throwModeRef.current ||
      debugSpellModeRef.current ||
      (modalTypeRef.current && modalTypeRef.current !== "spellList") ||
      showSignRef.current ||
      miniTipRefPad.current ||
      showTileEditorRefPad.current ||
      showEndingRef.current
    );
  }, []);

  const openMsgLog = useCallback(() => {
    const total = msgsRef?.current?.length || 0;
    setMsgLogScrollTop?.(Math.max(0, total - 20));
    setMsgLogMode?.(true);
  }, [msgsRef, setMsgLogMode, setMsgLogScrollTop]);

  const openLook = useCallback(() => {
    const { player: lp, dungeon: ld } = sr?.current || {};
    if (!lp || !ld) return;
    setLookMode?.({ cx: lp.x, cy: lp.y });
    const desc = getLookDesc?.(lp.x, lp.y, ld);
    setMsgs?.((prev) => [
      ...prev.slice(-80),
      `[見渡す] 矢印キーで移動、xでキャンセル / ${desc || ""}`,
    ]);
  }, [sr, setLookMode, getLookDesc, setMsgs]);

  const runQuickAction = useCallback(
    (id) => {
      setQuickOpen(false);
      switch (id) {
        case "item":
          act?.("inventory");
          break;
        case "register":
          onOpenRegisterMode?.();
          break;
        case "map":
          setMapMode?.(true);
          break;
        case "arrow":
          act?.("shoot_arrow");
          break;
        case "history":
        case "log":
          openMsgLog();
          break;
        case "look":
          openLook();
          break;
        case "underfoot":
          act?.("interact");
          break;
        case "naming":
          setNicknameInput?.("");
          setNicknameMode?.({ kind: "catalog" });
          break;
        case "magic":
          setSpellListMode?.((f) => !f);
          setSpellMenuSel?.(0);
          break;
        case "settings":
          setShowSettings?.(true);
          break;
        case "scores":
          setShowScores?.(true);
          break;
        case "tiles":
        case "tile":
          setShowTileEditor?.(true);
          break;
        case "traps":
          act?.("search_traps");
          break;
        case "controls":
          setControllerGuideOpen(true);
          break;
        case "interrupt":
          setExitHubConfirm?.(true);
          break;
        default:
          break;
      }
    },
    [
      act,
      onOpenRegisterMode,
      setMapMode,
      setNicknameMode,
      setNicknameInput,
      openMsgLog,
      openLook,
      setSpellListMode,
      setSpellMenuSel,
      setShowSettings,
      setShowScores,
      setShowTileEditor,
      setControllerGuideOpen,
      setExitHubConfirm,
    ],
  );

  /* Start: 登録アイテムを使う。対象が無くても登録は消さず、名前で知らせる（ターン消費なし）。 */
  const tryRegisteredItem = useCallback(() => {
    const st = sr?.current;
    const p = st?.player;
    if (!p) return;
    delete p.registeredIdx; /* 旧形式は廃止 */
    const found = findRegisteredUse(p.inventory || [], p.registeredItem, {
      allBcKnown: !!st.allBcKnown,
      identSet: st.ident || null,
    });
    if (found.status === "ok") {
      invActRef?.current?.[registeredUseAction(found.item)]?.(found.idx);
      return;
    }
    const message = found.status === "missing" ? found.message : "登録アイテムがありません";
    setMsgs?.((prev) => [...prev.slice(-80), message]);
  }, [sr, invActRef, setMsgs]);

  const applyMove = useCallback(
    (dx, dy, { convenient, dash } = {}) => {
      if (dead) return;
      if (quickOpenRef.current) return;
      if (showScoresRef.current || showSettingsRef.current || showSoundRef.current || showInvRef.current) return;
      if (mapModeRef.current || lookModeRef.current || msgLogModeRef.current) return;
      if (spellListModeRef.current || exitHubConfirmRef.current || throwModeRef.current || debugSpellModeRef.current) return;
      /* 振り向き中・X押し中は絶対に移動しない */
      if (xHeldRef.current || facingModeRef.current) return;
      if (convenient) {
        doDash?.(dx, dy, { convenient: true });
        return;
      }
      if (dash || aRef?.current) {
        if (dash) setGamepadModifier(aRef, keyboardDashRef, gamepadDashRef, true);
        aUsedDashRef.current = true;
        doDash?.(dx, dy);
        return;
      }
      act?.("move", dx, dy);
    },
    [dead, doDash, act, aRef, keyboardDashRef, gamepadDashRef],
  );

  const cancelModal = useCallback(() => {
    if (quickOpenRef.current) {
      setQuickOpen(false);
      return true;
    }
    if (showSettingsRef.current) {
      setShowSettings?.(false);
      return true;
    }
    if (showScoresRef.current) {
      setShowScores?.(false);
      return true;
    }
    if (spellListModeRef.current) {
      spellListModeRef.current = false;
      setSpellListMode?.(false);
      return true;
    }
    if (facingModeRef.current) {
      setFacingMode?.(false);
      facingModeRef.current = false;
      return true;
    }
    /* 既存キーハンドラに任せる（インベントリ・マップ・ログ等） */
    fireKey("Escape", "Escape");
    return true;
  }, [setShowSettings, setShowScores, setSpellListMode, setFacingMode]);

  const cbRef = useRef({});
  cbRef.current = {
    act,
    doDash,
    setShowInv,
    setSelIdx,
    sortInventory,
    setDropMode,
    setInvMenuSel,
    setSpellListMode,
    setSpellMenuSel,
    setSpellPage,
    setShowScores,
    setShowSound,
    setFacingMode,
    setGs,
    setRbHeldUi,
    openLook,
    openMsgLog,
    runQuickAction,
    tryRegisteredItem,
    applyMove,
    cancelModal,
  };

  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;
    let raf = 0;
    let alive = true;

    const tick = (now) => {
      if (!alive) return;
      raf = requestAnimationFrame(tick);
      const gp = pickFirstGamepad(navigator.getGamepads?.() || []);
      if (!gp) {
        setGamepadModifier(shiftRef, keyboardShiftRef, gamepadShiftRef, false);
        setGamepadModifier(aRef, keyboardDashRef, gamepadDashRef, false);
        lastInventoryTapAtRef.current = 0;
        aDoubleTapPendingRef.current = false;
        stepContinuousWaitHold(waitHoldRef.current, { active: false });
        const xWasHeld = xHeldRef.current;
        /* 切断時の後片付けで向きモードを解除するのは、ゲームパッドのX長押しで入ったモードだけ。
           タッチ／キーボードで入ったモードまで解除すると、パッド未接続の環境ではこの分岐が
           毎フレーム通るため、モードが1フレームで消える（モバイルで「向」が一瞬光って終わる不具合）。 */
        xHeldRef.current = false;
        if (xWasHeld && facingModeRef.current) {
          facingModeRef.current = false;
          cbRef.current.setFacingMode?.(false);
        }
        if (rbHeldUiRef.current) {
          rbHeldUiRef.current = false;
          setRbHeld(false);
          cbRef.current.setRbHeldUi?.(false);
        }
        return;
      }

      const next = snapshotButtons(gp);
      const prev = prevBtnRef.current;
      if (lastInventoryTapAtRef.current > 0 &&
          (!showInvRef.current || now - lastInventoryTapAtRef.current > A_DOUBLE_TAP_MS)) {
        lastInventoryTapAtRef.current = 0;
      }

      if (showSoundRef.current) {
        setGamepadModifier(aRef, keyboardDashRef, gamepadDashRef, false);
        setGamepadModifier(shiftRef, keyboardShiftRef, gamepadShiftRef, false);
        stepContinuousWaitHold(waitHoldRef.current, { active: false });
        setQuickOpen(false);
        for (const [button, key] of [[BTN.UP, "ArrowUp"], [BTN.DOWN, "ArrowDown"], [BTN.LEFT, "ArrowLeft"], [BTN.RIGHT, "ArrowRight"]]) {
          if (edgeDown(prev, next, button)) fireKey(key, key);
        }
        const stick = !dpadPressed(gp) && readMoveDir(gp);
        const moveKey = stick ? `sound:${stick.dx},${stick.dy}` : null;
        if (moveKey && moveHeldRef.current !== moveKey) {
          const arrow = modalDirToArrow(stick.dx, stick.dy);
          fireKey(arrow.key, arrow.code);
        }
        moveHeldRef.current = moveKey;
        if (edgeDown(prev, next, BTN.B)) fireKey("Enter", "Enter");
        if (edgeDown(prev, next, BTN.A) || edgeDown(prev, next, BTN.Y) || edgeDown(prev, next, BTN.START)) cbRef.current.setShowSound?.(false);
        prevBtnRef.current = next;
        return;
      }

      const _rbNow = buttonPressed(gp, BTN.RB);
      setGamepadModifier(shiftRef, keyboardShiftRef, gamepadShiftRef, _rbNow);
      if (_rbNow !== rbHeldUiRef.current) {
        rbHeldUiRef.current = _rbNow;
        setRbHeld(_rbNow);
        cbRef.current.setRbHeldUi?.(_rbNow);
      }

      const lt = buttonPressed(gp, BTN.LT);
      if (lt !== ltHeldUiRef.current) {
        ltHeldUiRef.current = lt;
        setLtHeld(lt);
      }
      const rt = buttonPressed(gp, BTN.RT);
      const aHeld = buttonPressed(gp, BTN.A);
      const bHeld = buttonPressed(gp, BTN.B);
      const xHeld = buttonPressed(gp, BTN.X) && !lt;
      xHeldRef.current = xHeld;
      const waitChord = aHeld && bHeld && !lt;
      if (!waitChord) {
        stepContinuousWaitHold(waitHoldRef.current, { active: false });
      } else if (anyModalUi()) {
        stepContinuousWaitHold(waitHoldRef.current, { active: true, blocked: true });
      }

      /* —— Yクイックメニュー（十字のみ。スティック併用で2マス飛ぶのを防ぐ） —— */
      if (quickOpenRef.current) {
        const n = QUICK_MENU_ITEMS.length;
        const cols = QUICK_MENU_COLS;
        const moveSel = (dx, dy) => {
          setQuickSel((s) => {
            let col = s % cols;
            let row = Math.floor(s / cols);
            const rows = Math.ceil(n / cols);
            col = (col + dx + cols) % cols;
            row = (row + dy + rows) % rows;
            let next = row * cols + col;
            if (next >= n) next = n - 1;
            return next;
          });
        };
        const up = edgeDown(prev, next, BTN.UP);
        const down = edgeDown(prev, next, BTN.DOWN);
        const left = edgeDown(prev, next, BTN.LEFT);
        const right = edgeDown(prev, next, BTN.RIGHT);
        if (up) { moveSel(0, -1); moveHeldRef.current = "menu-dpad"; }
        else if (down) { moveSel(0, 1); moveHeldRef.current = "menu-dpad"; }
        else if (left) { moveSel(-1, 0); moveHeldRef.current = "menu-dpad"; }
        else if (right) { moveSel(1, 0); moveHeldRef.current = "menu-dpad"; }
        else if (!dpadPressed(gp)) {
          const stick = readMoveDir(gp);
          if (stick && (stick.dy !== 0 || stick.dx !== 0)) {
            const key = `menu-stick:${stick.dx},${stick.dy}`;
            if (moveHeldRef.current !== key) {
              moveHeldRef.current = key;
              moveSel(stick.dx, stick.dy);
            }
          } else {
            moveHeldRef.current = null;
          }
        }
        if (edgeDown(prev, next, BTN.B)) {
          const item = QUICK_MENU_ITEMS[quickSelRef.current];
          if (item) cbRef.current.runQuickAction(item.id);
        }
        if (edgeDown(prev, next, BTN.A) || edgeDown(prev, next, BTN.Y)) {
          setQuickOpen(false);
        }
        prevBtnRef.current = next;
        return;
      }

      /* 操作ガイド表示中は背景操作を止め、方向入力で内容をスクロールする。 */
      if (controllerGuideRef.current) {
        const closeByButton = [BTN.A, BTN.B, BTN.X, BTN.Y, BTN.START].find((button) => edgeDown(prev, next, button));
        if (closeByButton !== undefined) {
          if (closeByButton === BTN.A) { aDownAtRef.current = now; aUsedDashRef.current = true; }
          if (closeByButton === BTN.X) xUsedDirRef.current = true;
          if (waitChord) stepContinuousWaitHold(waitHoldRef.current, { active: true, blocked: true });
          setControllerGuideOpen(false);
        } else {
          const direction = readMoveDir(gp);
          const directionKey = direction ? `controls:${direction.dx},${direction.dy}` : null;
          if (!directionKey) {
            moveHeldRef.current = null;
          } else if (moveHeldRef.current !== directionKey) {
            moveHeldRef.current = directionKey;
            moveFirstAtRef.current = now;
            moveRepeatAtRef.current = now;
            const guide = typeof document !== "undefined" ? document.querySelector("[data-gamepad-controls-guide]") : null;
            guide?.scrollBy({ left: direction.dx * 120, top: direction.dy * 120 });
          } else if (now - moveFirstAtRef.current >= MOVE_REPEAT_DELAY_MS && now - moveRepeatAtRef.current >= MOVE_REPEAT_MS) {
            moveRepeatAtRef.current = now;
            const guide = typeof document !== "undefined" ? document.querySelector("[data-gamepad-controls-guide]") : null;
            guide?.scrollBy({ left: direction.dx * 120, top: direction.dy * 120 });
          }
        }
        prevBtnRef.current = next;
        return;
      }

      /* —— 冒険記録：背景操作を完全遮断。十字はスクロール、A/Bで閉じる —— */
      if (showScoresRef.current) {
        const up = edgeDown(prev, next, BTN.UP) || edgeDown(prev, next, BTN.LEFT);
        const down = edgeDown(prev, next, BTN.DOWN) || edgeDown(prev, next, BTN.RIGHT);
        if (up || down) {
          const el = typeof document !== "undefined" ? document.querySelector("[data-scores-modal]") : null;
          if (el) el.scrollTop = Math.max(0, el.scrollTop + (up ? -96 : 96));
        } else if (!dpadPressed(gp)) {
          const stick = readMoveDir(gp);
          if (stick) {
            const key = `scores:${stick.dx},${stick.dy}`;
            if (moveHeldRef.current !== key) {
              moveHeldRef.current = key;
              const el = typeof document !== "undefined" ? document.querySelector("[data-scores-modal]") : null;
              if (el) {
                const delta = stick.dy !== 0 ? stick.dy : stick.dx;
                el.scrollTop = Math.max(0, el.scrollTop + (delta < 0 ? -96 : 96));
              }
            }
          } else {
            moveHeldRef.current = null;
          }
        }
        if (
          edgeDown(prev, next, BTN.A) ||
          edgeDown(prev, next, BTN.B) ||
          edgeDown(prev, next, BTN.X) ||
          edgeDown(prev, next, BTN.Y) ||
          edgeDown(prev, next, BTN.START)
        ) {
          cbRef.current.setShowScores?.(false);
        }
        /* RB矢印UIは冒険記録中も更新不要だが状態は落とさない */
        prevBtnRef.current = next;
        return;
      }

      /* 魔法欄のゲームパッド操作は、合成キーボードイベントを介さず直接処理する。 */
      if (spellListModeRef.current) {
        if (edgeDown(prev, next, BTN.A) && !lt) {
          aDownAtRef.current = now;
          aUsedDashRef.current = true;
          aDoubleTapPendingRef.current = false;
          lastInventoryTapAtRef.current = 0;
          setGamepadModifier(aRef, keyboardDashRef, gamepadDashRef, false);
          if (showInvRef.current) cbRef.current.setShowInv?.(false);
          showInvRef.current = false;
          moveHeldRef.current = null;
          cbRef.current.setSpellListMode?.(false);
          prevBtnRef.current = next;
          return;
        }
        if (edgeDown(prev, next, BTN.B) && !lt) {
          spellConfirmRef?.current?.(spellMenuSelRef.current);
          moveHeldRef.current = null;
          prevBtnRef.current = next;
          return;
        }

        const spellDir = dpadPressed(gp) ? readDpadDir(gp) : readMoveDir(gp);
        const spellArrow = spellDir ? modalDirToArrow(spellDir.dx, spellDir.dy) : null;
        if (!spellArrow) {
          moveHeldRef.current = null;
        } else {
          const key = `spell:${spellArrow.code}`;
          const isNew = moveHeldRef.current !== key;
          const shouldRepeat = !isNew && now - moveFirstAtRef.current >= MOVE_REPEAT_DELAY_MS && now - moveRepeatAtRef.current >= MOVE_REPEAT_MS;
          if (isNew || shouldRepeat) {
            moveHeldRef.current = key;
            if (isNew) moveFirstAtRef.current = now;
            moveRepeatAtRef.current = now;
            const totalSpells = sr?.current?.player?.spells?.length || 0;
            const totalPages = Math.max(1, Math.ceil(totalSpells / 10));
            const page = Math.min(Math.max(0, spellPageRef.current), totalPages - 1);
            const pageLength = Math.min(10, Math.max(0, totalSpells - page * 10));
            if (spellArrow.code === "ArrowUp" || spellArrow.code === "ArrowDown") {
              if (pageLength > 0) {
                const delta = spellArrow.code === "ArrowDown" ? 1 : -1;
                const selection = (spellMenuSelRef.current + delta + pageLength) % pageLength;
                spellMenuSelRef.current = selection;
                cbRef.current.setSpellMenuSel?.(selection);
              }
            } else if (totalPages > 1) {
              const delta = spellArrow.code === "ArrowRight" ? 1 : -1;
              const pageNext = (page + delta + totalPages) % totalPages;
              spellPageRef.current = pageNext;
              spellMenuSelRef.current = 0;
              cbRef.current.setSpellPage?.(pageNext);
              cbRef.current.setSpellMenuSel?.(0);
            }
          }
        }
        prevBtnRef.current = next;
        return;
      }

      /* インベントリ中はXで整頓、Yで「置く」モードを切り替える（登録モード中は無効）。 */
      if (showInvRef.current && !registerModeRef?.current) {
        if (edgeDown(prev, next, BTN.X)) {
          cbRef.current.sortInventory?.();
          prevBtnRef.current = next;
          return;
        }
        if (edgeDown(prev, next, BTN.Y)) {
          const nextDropMode = !dropModeRef?.current;
          if (dropModeRef) dropModeRef.current = nextDropMode;
          cbRef.current.setDropMode?.(nextDropMode);
          cbRef.current.setInvMenuSel?.(null);
          prevBtnRef.current = next;
          return;
        }
      }

      /* LTコード：通常プレイ中だけ有効。モーダル・死亡・クリア後は背景へ操作を通さない。 */
      if (lt && !anyModalUi() && !deadRef.current && !facingModeRef.current) {
        if (edgeDown(prev, next, BTN.A)) cbRef.current.act?.("interact");
        else if (edgeDown(prev, next, BTN.B)) cbRef.current.act?.("search_traps");
        else if (edgeDown(prev, next, BTN.X)) cbRef.current.openLook();
        else if (edgeDown(prev, next, BTN.Y)) cbRef.current.openMsgLog();
      }

      /* インベントリを開いた直後のA二度押しは、2回目を離してから切り替える。 */
      if (
        edgeDown(prev, next, BTN.A) && !lt && !deadRef.current && showInvRef.current &&
        lastInventoryTapAtRef.current > 0 && now - lastInventoryTapAtRef.current <= A_DOUBLE_TAP_MS
      ) {
        lastInventoryTapAtRef.current = 0;
        aDownAtRef.current = now;
        aUsedDashRef.current = true;
        aDoubleTapPendingRef.current = true;
        prevBtnRef.current = next;
        return;
      }

      /* A: メニュー中=キャンセル / タップ=インベントリ / 長押し=ダッシュ修飾 */
      if (edgeDown(prev, next, BTN.A) && !lt) {
        aDownAtRef.current = now;
        aUsedDashRef.current = false;
        if (anyModalUi() || facingModeRef.current) {
          cbRef.current.cancelModal();
          aUsedDashRef.current = true;
        }
      }
      if (aHeld && !lt && !aUsedDashRef.current && !anyModalUi() && !facingModeRef.current) {
        if (now - aDownAtRef.current >= A_TAP_MS) {
          setGamepadModifier(aRef, keyboardDashRef, gamepadDashRef, true);
        }
      }
      if (edgeUp(prev, next, BTN.A) && !lt) {
        const dur = now - aDownAtRef.current;
        setGamepadModifier(aRef, keyboardDashRef, gamepadDashRef, false);
        if (aDoubleTapPendingRef.current) {
          aDoubleTapPendingRef.current = false;
          if (dur > 0 && dur < A_TAP_MS && showInvRef.current && !deadRef.current) {
            cbRef.current.setShowInv?.(false);
            showInvRef.current = false;
            cbRef.current.setSelIdx?.(null);
            moveHeldRef.current = null;
            cbRef.current.setSpellListMode?.(true);
          } else if (showInvRef.current) {
            cbRef.current.setShowInv?.(false);
            showInvRef.current = false;
            cbRef.current.setSelIdx?.(null);
          }
        } else if (
          !aUsedDashRef.current &&
          dur > 0 &&
          dur < A_TAP_MS &&
          !anyModalUi() &&
          !facingModeRef.current &&
          !deadRef.current
        ) {
          cbRef.current.act?.("inventory");
          lastInventoryTapAtRef.current = now;
          showInvRef.current = true;
        }
        aDownAtRef.current = 0;
      }

      /* B: 攻撃/決定 */
      if (edgeDown(prev, next, BTN.B) && !lt && !waitChord) {
        fireKey("z", "KeyZ");
      }

      /* A+B長押し：一般的な足踏み。敵が近づいたら離すまで停止する。 */
      if (waitChord) {
        const current = sr?.current;
        const step = stepContinuousWaitHold(waitHoldRef.current, {
          active: true,
          blocked: anyModalUi() || facingModeRef.current || deadRef.current,
          player: current?.player,
          dungeon: current?.dungeon,
          repeatReady: now - waitRepeatAtRef.current >= WAIT_REPEAT_MS,
        });
        if (step.shouldAct) {
          waitRepeatAtRef.current = now;
          aUsedDashRef.current = true;
          cbRef.current.act?.("wait");
          const after = sr?.current;
          if (hasNearbyMonster(after?.player, after?.dungeon)) {
            waitHoldRef.current.stopped = true;
          }
        }
      }

      if (edgeDown(prev, next, BTN.X) && !lt && !deadRef.current && !anyModalUi()) {
        xUsedDirRef.current = false;
        facingModeRef.current = true;
        cbRef.current.setFacingMode?.(true);
      }
      if (edgeUp(prev, next, BTN.X) && !lt) {
        /* このフレーム先頭で xHeldRef は既に false に更新済みなので、
           単押し判定は「方向を使っていない」だけで見る */
        if (!xUsedDirRef.current && !anyModalUi() && !deadRef.current) {
          const _p = sr?.current?.player;
          const _dg = sr?.current?.dungeon;
          if (_p && _dg && cycleFaceAdjacentEnemy(_p, _dg)) {
            cbRef.current.setGs?.({ ...sr.current });
          }
        }
        facingModeRef.current = false;
        cbRef.current.setFacingMode?.(false);
      }

      /* Y: クイックメニュー */
      if (edgeDown(prev, next, BTN.Y) && !lt && !deadRef.current && !anyModalUi()) {
        setQuickSel(0);
        setQuickOpen(true);
        moveHeldRef.current = null;
      }

      /* Select: マップ */
      if (edgeDown(prev, next, BTN.SELECT) && !deadRef.current) {
        /* マップ開閉のみ許可。他オブジェクトUI中は誤発火させない */
        const mt = modalTypeRef.current;
        if (!anyModalUi() || mt === "map" || mapModeRef.current) {
          fireKey(" ", "Space");
        }
      }

      /* Start: 登録アイテム */
      if (edgeDown(prev, next, BTN.START) && !deadRef.current && !anyModalUi()) {
        cbRef.current.tryRegisteredItem();
      }

      /* 右スティック: 見渡す */
      const lookDir = readLookDir(gp);
      if (lookDir && !deadRef.current && !xHeld && (!anyModalUi() || lookModeRef.current)) {
        if (!lookStickActiveRef.current && !lookModeRef.current) {
          cbRef.current.openLook();
          lookStickActiveRef.current = true;
        } else if (lookModeRef.current) {
          const key = `look:${lookDir.dx},${lookDir.dy}`;
          if (moveHeldRef.current !== key) {
            moveHeldRef.current = key;
            const arrow = dirToArrow(lookDir.dx, lookDir.dy);
            if (arrow) fireKey(arrow.key, arrow.code);
          }
        }
      } else if (!lookDir) {
        lookStickActiveRef.current = false;
      }

      /*
       * 方向入力:
       * - モーダル中 → 矢印キーを合成（インベントリ・デバッグ魔法等）
       * - 振り向き中 / X押し中 → 向きだけ（絶対に移動しない）
       * - RB押し中 → 斜め固定（縦横単独では動かない。2方向 or スティック斜めのみ）
       * - 通常 → 移動 / ダッシュ
       */
      const rbHeld = buttonPressed(gp, BTN.RB);
      const dpad = readDpadDir(gp);
      const stick = dpadPressed(gp) ? null : readMoveDir(gp);

      /* RB斜め固定用: 十字の押下状態を arrowHeld に反映（キーボード Shift と同型） */
      if (arrowHeldRef) {
        if (rbHeld) {
          arrowHeldRef.current = {
            up: buttonPressed(gp, BTN.UP) || (!!stick && stick.dy < 0),
            down: buttonPressed(gp, BTN.DOWN) || (!!stick && stick.dy > 0),
            left: buttonPressed(gp, BTN.LEFT) || (!!stick && stick.dx < 0),
            right: buttonPressed(gp, BTN.RIGHT) || (!!stick && stick.dx > 0),
          };
        } else if (rbWasHeldRef.current) {
          /* RBを離したらパッドが書いた方向を消す（後のキーボード入力に残留させない） */
          arrowHeldRef.current = {};
        }
      }
      rbWasHeldRef.current = rbHeld;

      let move = dpad || stick;
      if (rbHeld && !anyModalUi() && !(xHeld || facingModeRef.current)) {
        const h = arrowHeldRef?.current || {};
        const dx = (h.right ? 1 : 0) - (h.left ? 1 : 0);
        const dy = (h.down ? 1 : 0) - (h.up ? 1 : 0);
        if (dx !== 0 && dy !== 0) move = { dx, dy };
        else if (stick && stick.dx !== 0 && stick.dy !== 0) move = stick;
        else move = null; /* 斜め固定: 縦横だけでは動かない */
      }

      if (move) {
        const key = `${move.dx},${move.dy}${rbHeld ? ":rb" : ""}`;
        const isNew = moveHeldRef.current !== key;
        const inModal = anyModalUi() || deadRef.current;
        const inFace = (xHeld || facingModeRef.current) && !inModal;

        if (isNew) {
          moveHeldRef.current = key;
          moveFirstAtRef.current = now;
          moveRepeatAtRef.current = now;

          if (inFace) {
            xUsedDirRef.current = true;
            if (sr?.current?.player) {
              sr.current.player.facing = { dx: move.dx, dy: move.dy };
              cbRef.current.setGs?.({ ...sr.current });
            }
            if (!xHeld) {
              facingModeRef.current = false;
              cbRef.current.setFacingMode?.(false);
            } else {
              facingModeRef.current = true;
              cbRef.current.setFacingMode?.(true);
            }
          } else if (inModal) {
            const arrow = getGamepadArrow({
              isLook: !!lookModeRef.current,
              isThrow: !!throwModeRef.current,
              isTpSelect: modalTypeRef.current === "tpSelect",
            }, move.dx, move.dy);
            if (arrow) fireKey(arrow.key, arrow.code);
          } else if (buttonPressed(gp, BTN.LB)) {
            if (sr?.current?.player) {
              sr.current.player.facing = { dx: move.dx, dy: move.dy };
            }
            fireKey("q", "KeyQ");
          } else {
            cbRef.current.applyMove(move.dx, move.dy, {
              convenient: rt,
              dash: aHeld && now - aDownAtRef.current >= 40,
            });
          }
        } else if (
          !inFace &&
          !inModal &&
          !rt &&
          !buttonPressed(gp, BTN.LB) &&
          now - moveFirstAtRef.current >= GAMEPLAY_MOVE_REPEAT_DELAY_MS &&
          now - moveRepeatAtRef.current >= GAMEPLAY_MOVE_REPEAT_MS
        ) {
          moveRepeatAtRef.current = now;
          cbRef.current.applyMove(move.dx, move.dy, {
            convenient: rt,
            dash: aHeld,
          });
        } else if (inModal && !inFace) {
          if (
            now - moveFirstAtRef.current >= MOVE_REPEAT_DELAY_MS &&
            now - moveRepeatAtRef.current >= MOVE_REPEAT_MS
          ) {
            moveRepeatAtRef.current = now;
            const arrow = getGamepadArrow({
              isLook: !!lookModeRef.current,
              isThrow: !!throwModeRef.current,
              isTpSelect: modalTypeRef.current === "tpSelect",
            }, move.dx, move.dy);
            if (arrow) fireKey(arrow.key, arrow.code);
          }
        }
      } else if (!move) {
        moveHeldRef.current = null;
      }

      if (edgeDown(prev, next, BTN.LB) && !move && !anyModalUi() && !deadRef.current && !xHeld && !facingModeRef.current) {
        fireKey("q", "KeyQ");
      }

      prevBtnRef.current = next;
    };

    raf = requestAnimationFrame(tick);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      setGamepadModifier(aRef, keyboardDashRef, gamepadDashRef, false);
      setGamepadModifier(shiftRef, keyboardShiftRef, gamepadShiftRef, false);
      if (arrowHeldRef) arrowHeldRef.current = {};
      stepContinuousWaitHold(waitHoldRef.current, { active: false });
    };
  }, [
    enabled,
    aRef,
    shiftRef,
    keyboardDashRef,
    gamepadDashRef,
    keyboardShiftRef,
    gamepadShiftRef,
    arrowHeldRef,
    invActRef,
    showInvRef,
    dropModeRef,
    spellListModeRef,
    spellConfirmRef,
    msgsRef,
    sr,
  ]);

  return { quickOpen, quickSel, setQuickOpen, setQuickSel, runQuickAction, quickItems: QUICK_MENU_ITEMS, ltHeld, rbHeld, controllerGuideOpen, setControllerGuideOpen };
}

export { dirToArrow, modalDirToArrow, getGamepadArrow };
