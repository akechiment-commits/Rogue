import { describe, expect, it } from "vitest";
import { topModalMaxHeight } from "../GameModals.jsx";
import { rendererUiHeight } from "../useGameRenderer.js";

/* 大箱・泉・店の上部モーダルは、パッド表示時に下端がタッチパッド
 * （高さ約171px）の上端より上に収まる上限にする。パッド無し時は
 * 枠いっぱいまで使ってリスト10件が切れないようにする。 */
describe("上部モーダルの高さ上限", () => {
  it("パッド表示時はパッドを隠さない上限になる", () => {
    expect(topModalMaxHeight(true, true)).toBe("calc(100dvh - 190px)");
  });

  it("パッド無しモバイルは枠いっぱいまで使える", () => {
    expect(topModalMaxHeight(true, false)).toBe("calc(100dvh - 16px)");
  });

  it("デスクトップは上部余白分を引く", () => {
    expect(topModalMaxHeight(false, false)).toBe("calc(100dvh - 44px)");
  });
});

describe("パッド無し横向きの固定UI高さ見積もり", () => {
  it("185pxでメイン画面が広がる", () => {
    expect(rendererUiHeight(true, true, false)).toBe(185);
  });
});
