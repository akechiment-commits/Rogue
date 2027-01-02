import { describe, it, expect, vi, afterEach } from "vitest";
import React from "react";
globalThis.React = React;
import { renderToStaticMarkup } from "react-dom/server";
import { GamepadQuickMenu } from "../GamepadQuickMenu.jsx";
import { QUICK_MENU_ITEMS } from "../gamepadInput.js";
import { playerTotalExp } from "../utils.js";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("GamepadQuickMenu", () => {
  it("現在の累計経験値と次のレベルまでの残り経験値を表示する", () => {
    const html = renderToStaticMarkup(
      React.createElement(GamepadQuickMenu, {
        open: true,
        dungeonLabel: "超上級",
        level: 3,
        exp: 5,
        nextExp: 22,
      }),
    );
    expect(playerTotalExp({ level: 3, exp: 5 })).toBe(30);
    expect(html).toContain("現在EXP:");
    expect(html).toContain("30");
    expect(html).toContain("次Lvまであと 17");
  });

  it("totalExp が明示された場合はその累計値を表示し、残り経験値は0以上にクランプされる", () => {
    const html = renderToStaticMarkup(
      React.createElement(GamepadQuickMenu, {
        open: true,
        exp: 1200,
        nextExp: 1000,
        totalExp: 2450,
      }),
    );
    expect(html).toContain("2,450");
    expect(html).toContain("次Lvまであと 0");
    expect(html).toContain("width:100%");
  });
});

async function setupKeyHandler(overrides = {}) {
  const listeners = {};
  const fakeWindow = {
    addEventListener: (type, fn) => { listeners[type] = fn; },
    removeEventListener: (type, fn) => { if (listeners[type] === fn) delete listeners[type]; },
  };
  vi.stubGlobal("window", fakeWindow);
  vi.doMock("react", () => ({
    useCallback: (fn) => fn,
    useEffect: (fn) => { fn(); },
    useRef: (initial) => ({ current: initial }),
  }));
  const { useKeyHandler } = await import("../useKeyHandler.js");
  const props = {
    sr: { current: { player: { x: 5, y: 5 }, dungeon: {} } },
    shiftRef: { current: false },
    aRef: { current: false },
    msgsRef: { current: [] },
    act: vi.fn(),
    doDash: vi.fn(),
    setShowSettings: vi.fn(),
    setGamepadQuickOpen: vi.fn(),
    setGamepadQuickSel: vi.fn(),
    runQuickAction: vi.fn(),
    setGamepadControlsOpen: vi.fn(),
    throwMode: null,
    ...overrides,
  };
  useKeyHandler(props);
  const fire = (event) => {
    const e = {
      key: "",
      code: "",
      repeat: false,
      target: null,
      preventDefault: vi.fn(),
      stopImmediatePropagation: vi.fn(),
      ...event,
    };
    listeners.keydown(e);
    return e;
  };
  return { props, fire };
}

describe("キーボード操作: vでクイックメニュー / 0で設定", () => {
  it("探索中に v でクイックメニューを開き、カーソルを0にする", async () => {
    const { props, fire } = await setupKeyHandler();
    const e = fire({ key: "v", code: "KeyV" });
    expect(e.preventDefault).toHaveBeenCalled();
    expect(props.setGamepadQuickSel).toHaveBeenCalledWith(0);
    expect(props.setGamepadQuickOpen).toHaveBeenCalledWith(true);
    expect(props.act).not.toHaveBeenCalled();
  });

  it("クイックメニュー中は矢印・テンキー8/2/4/6で移動し、決定・閉じるが効き歩行へ漏れない", async () => {
    let sel = 0;
    const setGamepadQuickSel = vi.fn((updater) => {
      sel = typeof updater === "function" ? updater(sel) : updater;
    });
    const { props, fire } = await setupKeyHandler({
      gamepadQuickOpen: true,
      gamepadQuickSel: 0,
      setGamepadQuickSel,
    });

    fire({ key: "ArrowRight", code: "ArrowRight" });
    expect(sel).toBe(1);
    fire({ key: "ArrowDown", code: "Numpad2" });
    expect(sel).toBe(3);
    fire({ key: "4", code: "Numpad4" });
    expect(sel).toBe(2);
    fire({ key: "8", code: "Numpad8" });
    expect(sel).toBe(0);
    expect(props.act).not.toHaveBeenCalled();

    fire({ key: "Enter", code: "Enter" });
    expect(props.runQuickAction).toHaveBeenCalledWith(QUICK_MENU_ITEMS[0].id);

    fire({ key: "v", code: "KeyV" });
    expect(props.setGamepadQuickOpen).toHaveBeenCalledWith(false);
    fire({ key: "x", code: "KeyX" });
    expect(props.setGamepadQuickOpen).toHaveBeenCalledTimes(2);
    fire({ key: "Escape", code: "Escape" });
    expect(props.setGamepadQuickOpen).toHaveBeenCalledTimes(3);
  });

  it("探索中に 0 (Digit0 / Numpad0) で設定画面を開き、設定中は背景へ入力が漏れない", async () => {
    const { props, fire } = await setupKeyHandler();
    fire({ key: "0", code: "Digit0" });
    fire({ key: "Insert", code: "Numpad0" });
    expect(props.setShowSettings).toHaveBeenCalledTimes(2);
    expect(props.setShowSettings).toHaveBeenNthCalledWith(1, true);
    expect(props.setShowSettings).toHaveBeenNthCalledWith(2, true);
    expect(props.act).not.toHaveBeenCalled();

    const openState = await setupKeyHandler({ showSettings: true });
    openState.fire({ key: "ArrowUp", code: "ArrowUp" });
    openState.fire({ key: "v", code: "KeyV" });
    openState.fire({ key: "i", code: "KeyI" });
    expect(openState.props.act).not.toHaveBeenCalled();
    expect(openState.props.setGamepadQuickOpen).not.toHaveBeenCalled();
  });
});
