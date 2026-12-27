import { describe, expect, it } from "vitest";
import { shouldShowTouchPad } from "../GameButtons.jsx";
import { rendererUiHeight } from "../useGameRenderer.js";

/* PLiCy等の固定枠ではPCでも短辺700px未満でモバイル判定になる。
 * その時にタッチパッドまで出すとメイン画面が狭くなるため、
 * パッド表示だけタッチ判定（pointer: coarse）と併用する。 */
describe("タッチパッド表示条件", () => {
  it("モバイル判定かつタッチの時だけ表示する", () => {
    expect(shouldShowTouchPad(true, true)).toBe(true);
  });

  it("モバイル判定でもマウス（pointer: fine）では表示しない", () => {
    expect(shouldShowTouchPad(true, false)).toBe(false);
  });

  it("デスクトップ判定ではタッチでも表示しない", () => {
    expect(shouldShowTouchPad(false, true)).toBe(false);
    expect(shouldShowTouchPad(false, false)).toBe(false);
  });
});

describe("レンダラーの固定UI高さ見積もり", () => {
  it("パッド有りは従来通りパッド分を引く", () => {
    expect(rendererUiHeight(true, false, true)).toBe(340);
    expect(rendererUiHeight(true, true, true)).toBe(350);
  });

  it("パッド無しはパッド分を引かずメイン画面が広がる", () => {
    expect(rendererUiHeight(true, false, false)).toBeLessThan(rendererUiHeight(true, false, true));
    expect(rendererUiHeight(true, true, false)).toBeLessThan(rendererUiHeight(true, true, true));
  });

  it("デスクトップはパッド有無で変わらない", () => {
    expect(rendererUiHeight(false, false, true)).toBe(235);
    expect(rendererUiHeight(false, true, false)).toBe(235);
  });
});
