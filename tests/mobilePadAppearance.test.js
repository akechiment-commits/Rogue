import { describe, expect, it, vi } from "vitest";
import { DPad, B, getMobilePadAppearance } from "../GameButtons.jsx";

/* モバイルパッドの見た目が実際の動きに合っているか。
 * 店の会話中に「袋」表示のまま実際はキャンセル、という食い違いの再発防止。 */
describe("モバイルパッド表示（状態ごとのラベル・色）", () => {
  const modal = { isAnyModalActive: true };

  it("探索中は 袋／足／前", () => {
    const a = getMobilePadAppearance({});
    expect(a.close).toEqual({ label: "袋", sub: "道具", color: "#ff0" });
    expect(a.confirm).toEqual({ label: "足", sub: "足元", color: "#0ff" });
    expect(a.front).toEqual({ label: "前", sub: "調べる", color: "#4af" });
  });

  it("店の会話中は 閉／決 が明るく表示される", () => {
    const a = getMobilePadAppearance({ ...modal, shopMode: "sell" });
    expect(a.close).toEqual({ label: "閉", sub: "閉じる", color: "#f88" });
    expect(a.confirm).toEqual({ label: "決", sub: "決定", color: "#fc0" });
    expect(a.front.color).toBe("#334455");
  });

  it("袋を開いた時は 閉／決／置", () => {
    const a = getMobilePadAppearance({ ...modal, showInv: true, invMenuSel: null });
    expect(a.close.label).toBe("閉");
    expect(a.confirm.label).toBe("決");
    expect(a.front).toEqual({ label: "置", sub: "置く", color: "#fa8" });
    const sub = getMobilePadAppearance({ ...modal, showInv: true, invMenuSel: 0 });
    expect(sub.close).toEqual({ label: "戻", sub: "戻る", color: "#f88" });
  });

  it("マップ・ログ・記録・設定・音・タイル編集・願いは「袋」位置が閉じる表示になる", () => {
    for (const key of ["mapMode", "msgLogMode", "showScores", "showSettings", "showSound", "showTileEditor", "wishMode"]) {
      const a = getMobilePadAppearance({ ...modal, [key]: true });
      expect(a.close.label, key).toBe("閉");
      expect(a.close.color, key).toBe("#f88");
    }
  });

  it("ガチャ・祭壇・神官・行商人は「前」位置の戻るも明るく、決定は「決」", () => {
    for (const key of ["gachaMode", "altarMode", "priestMode", "merchantMode"]) {
      const a = getMobilePadAppearance({ ...modal, [key]: "menu" });
      expect(a.close.label, key).toBe("閉");
      expect(a.confirm, key).toEqual({ label: "決", sub: "決定", color: "#fc0" });
      expect(a.front, key).toEqual({ label: "戻", sub: "閉じる", color: "#f88" });
    }
  });

  it("名前付け中は 戻／決 が明るく表示される", () => {
    const a = getMobilePadAppearance({ ...modal, nicknameMode: { identKey: "p:0" } });
    expect(a.close).toEqual({ label: "戻", sub: "キャンセル", color: "#f88" });
    expect(a.confirm).toEqual({ label: "決", sub: "決定", color: "#fc0" });
    expect(a.front.color).toBe("#334455");
  });

  it("何もできないモーダルでは探索ラベルのまま暗く表示される", () => {
    const a = getMobilePadAppearance({ ...modal });
    expect(a.close).toEqual({ label: "袋", sub: "道具", color: "#334455" });
    expect(a.confirm.color).toBe("#334455");
    expect(a.front.color).toBe("#334455");
  });

  it("マップ表示中は方向ボタンが暗くなる（押しても何も起きないため）", () => {
    vi.stubGlobal("React", {
      createElement: (type, props, ...children) => ({
        type,
        props: { ...(props || {}), children: children.length <= 1 ? children[0] : children },
      }),
    });
    const noop = () => {};
    const tree = DPad({
      onClick: noop, throwMode: null, dashMode: false, facingMode: false,
      setFacingMode: noop, setThrowMode: noop, setDashMode: noop, setMsgs: noop,
      arrowsDimmed: true,
    });
    const buttons = [];
    const walk = (el) => {
      if (!el || typeof el !== "object") return;
      if (el.type === B) buttons.push(el);
      const c = el.props?.children;
      if (Array.isArray(c)) c.forEach(walk);
      else if (c) walk(c);
    };
    walk(tree);
    const up = buttons.find((b) => b.props.label === "↑");
    expect(up.props.style.opacity).toBe(0.35);
    vi.unstubAllGlobals();
  });
});
