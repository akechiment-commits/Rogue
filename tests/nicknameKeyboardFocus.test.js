import { describe, expect, it, vi } from "vitest";
import {
  armNicknameInputRefocusOnPointerUp,
  refocusNicknameInput,
} from "../nicknameKeyboardFocus.js";

/* パッド決定（pointerdown）で名前入力へ進むと autoFocus だけでは
 * ソフトウェアキーボードが開かない問題への対策の単体テスト。
 * 実機でキーボードが開くか自体は単体テストでは確認できないため、
 * ここでは「pointerup で blur→focus が一度だけ走る」配線を固定する。 */
function fakeEventTarget() {
  const listeners = new Map();
  return {
    addEventListener: vi.fn((type, fn) => {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    }),
    removeEventListener: vi.fn((type, fn) => {
      listeners.get(type)?.delete(fn);
    }),
    dispatch(type) {
      for (const fn of [...(listeners.get(type) || [])]) fn({ type });
    },
    count(type) {
      return listeners.get(type)?.size || 0;
    },
  };
}

function fakeInput({ focused = true } = {}) {
  const input = {
    ownerDocument: { activeElement: null },
    blur: vi.fn(() => { input.ownerDocument.activeElement = null; }),
    focus: vi.fn(() => { input.ownerDocument.activeElement = input; }),
  };
  if (focused) input.ownerDocument.activeElement = input;
  return input;
}

describe("名前入力のキーボード再フォーカス", () => {
  it("フォーカス済み入力欄は blur してから focus し直す", () => {
    const input = fakeInput();
    expect(refocusNicknameInput(input)).toBe(true);
    expect(input.blur).toHaveBeenCalledTimes(1);
    expect(input.focus).toHaveBeenCalledTimes(1);
    expect(input.blur.mock.invocationCallOrder[0])
      .toBeLessThan(input.focus.mock.invocationCallOrder[0]);
  });

  it("未フォーカスなら blur せず focus する", () => {
    const input = fakeInput({ focused: false });
    expect(refocusNicknameInput(input)).toBe(true);
    expect(input.blur).not.toHaveBeenCalled();
    expect(input.focus).toHaveBeenCalledTimes(1);
  });

  it("入力欄が無ければ何もしない", () => {
    expect(refocusNicknameInput(null)).toBe(false);
  });

  it("pointerup で一度だけ再フォーカスし、リスナーを外す", () => {
    const target = fakeEventTarget();
    const input = fakeInput();
    armNicknameInputRefocusOnPointerUp({ eventTarget: target, getInput: () => input });
    expect(input.focus).not.toHaveBeenCalled();
    target.dispatch("pointerup");
    expect(input.blur).toHaveBeenCalledTimes(1);
    expect(input.focus).toHaveBeenCalledTimes(1);
    expect(target.count("pointerup")).toBe(0);
    expect(target.count("pointercancel")).toBe(0);
    target.dispatch("pointerup");
    expect(input.focus).toHaveBeenCalledTimes(1);
  });

  it("pointercancel では再フォーカスしない", () => {
    const target = fakeEventTarget();
    const input = fakeInput();
    armNicknameInputRefocusOnPointerUp({ eventTarget: target, getInput: () => input });
    target.dispatch("pointercancel");
    expect(input.focus).not.toHaveBeenCalled();
    target.dispatch("pointerup");
    expect(input.focus).not.toHaveBeenCalled();
  });

  it("時間切れで解除され、後の pointerup では再フォーカスしない", () => {
    vi.useFakeTimers();
    try {
      const target = fakeEventTarget();
      const input = fakeInput();
      armNicknameInputRefocusOnPointerUp({ eventTarget: target, getInput: () => input, timeoutMs: 5000 });
      vi.advanceTimersByTime(5000);
      target.dispatch("pointerup");
      expect(input.focus).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});
