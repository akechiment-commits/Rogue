import { describe, it, expect } from "vitest";
import {
  isRegisterableItem,
  itemKindKey,
  itemBcState,
  makeRegisteredItem,
  normalizeRegisteredItem,
  matchesRegistration,
  toggleRegistration,
  findRegisteredUse,
  registeredUseAction,
  registeredDisplayName,
} from "../registeredItem.js";
import { QUICK_MENU_ITEMS } from "../gamepadInput.js";

const heal = (over = {}) => ({ name: "回復薬", type: "potion", effect: "heal", value: 50, ...over });
const knownHeal = (over = {}) => heal({ bcKnown: true, ...over });

describe("登録アイテム: 登録可否と種類キー", () => {
  it("薬・食料・巻物・矢・杖・魔法書・ペン・マーカーだけ登録できる", () => {
    for (const type of ["potion", "food", "scroll", "arrow", "wand", "spellbook", "pen", "marker"]) {
      expect(isRegisterableItem({ type, name: "x" })).toBe(true);
    }
    // 装備・壺・金貨・空き瓶などは登録不可
    for (const type of ["weapon", "armor", "ring", "pot", "gold", "bottle", "goal", "gem"]) {
      expect(isRegisterableItem({ type, name: "x" })).toBe(false);
      expect(itemKindKey({ type, name: "x" })).toBeNull();
    }
  });

  it("未識別でも見た目名ではなく実種類キーで保持する", () => {
    const a = heal();
    const b = { name: "毒薬", type: "potion", effect: "poison" };
    expect(itemKindKey(a)).toBe("potion:heal");
    expect(itemKindKey(a)).not.toBe(itemKindKey(b));
    const reg = makeRegisteredItem(a, "赤い薬");
    expect(reg.kindKey).toBe("potion:heal");
    expect(reg.displayName).toBe("赤い薬");
    // 未識別の間は見た目名、識別後は真名
    expect(registeredDisplayName(reg, new Set())).toBe("赤い薬");
    expect(registeredDisplayName(reg, new Set(["p:heal"]))).toBe("回復薬");
  });

  it("食料は名前で種類を分ける（効果だけでは混ざらない）", () => {
    const a = { name: "おにぎり", type: "food", effect: "none" };
    const b = { name: "パン", type: "food", effect: "none" };
    expect(itemKindKey(a)).not.toBe(itemKindKey(b));
  });
});

describe("登録アイテム: 祝呪判明状態", () => {
  it("薬は bcKnown / fullIdent が付くまで不明、付いたら祝福・通常・呪い", () => {
    expect(itemBcState(heal({ blessed: true }))).toBe("unknown");
    expect(itemBcState(knownHeal({ blessed: true }))).toBe("blessed");
    expect(itemBcState(knownHeal())).toBe("normal");
    expect(itemBcState(knownHeal({ cursed: true }))).toBe("cursed");
    expect(itemBcState(heal({ blessed: true }), { allBcKnown: true })).toBe("blessed");
  });

  it("矢・マーカー・白紙の巻物は常に判明扱い", () => {
    expect(itemBcState({ name: "矢", type: "arrow" })).toBe("normal");
    expect(itemBcState({ name: "矢", type: "arrow", blessed: true })).toBe("blessed");
    expect(itemBcState({ name: "魔法の筆", type: "marker", cursed: true })).toBe("cursed");
    expect(itemBcState({ name: "白紙の巻物", type: "scroll", effect: "blank" })).toBe("normal");
  });

  it("食料は判明するまで不明", () => {
    expect(itemBcState({ name: "おにぎり", type: "food", blessed: true })).toBe("unknown");
    expect(itemBcState({ name: "おにぎり", type: "food", blessed: true, bcKnown: true })).toBe("blessed");
  });
});

describe("登録アイテム: 登録・解除", () => {
  it("登録して同じ種類＋同じ祝呪状態を再選択すると解除する", () => {
    const p = { inventory: [knownHeal({ blessed: true })] };
    const r1 = toggleRegistration(p, p.inventory[0], "回復薬");
    expect(r1.action).toBe("registered");
    expect(p.registeredItem.bc).toBe("blessed");
    expect(matchesRegistration(p.registeredItem, p.inventory[0])).toBe(true);
    const r2 = toggleRegistration(p, knownHeal({ blessed: true }), "回復薬");
    expect(r2.action).toBe("unregistered");
    expect(r2.message).toContain("解除");
    expect(p.registeredItem).toBeUndefined();
  });

  it("祝呪状態だけ違うものを選ぶと登録し直す（解除にはならない）", () => {
    const p = {};
    toggleRegistration(p, knownHeal({ blessed: true }), "回復薬");
    const r = toggleRegistration(p, knownHeal(), "回復薬");
    expect(r.action).toBe("registered");
    expect(p.registeredItem.bc).toBe("normal");
  });

  it("登録不可種別は登録できない", () => {
    const p = {};
    const r = toggleRegistration(p, { name: "短剣", type: "weapon" }, "短剣");
    expect(r.action).toBe("rejected");
    expect(p.registeredItem).toBeUndefined();
  });

  it("旧 registeredIdx は登録時に消える", () => {
    const p = { registeredIdx: 2 };
    toggleRegistration(p, knownHeal(), "回復薬");
    expect(p.registeredIdx).toBeUndefined();
  });
});

describe("登録アイテム: Start使用の対象選択", () => {
  it("登録→連続使用: 使って減っても次の同種を上から順に使う", () => {
    const inv = [knownHeal(), knownHeal(), knownHeal()];
    const p = { inventory: inv };
    toggleRegistration(p, inv[0], "回復薬");
    // 1回目: 先頭を使う想定で消費
    let found = findRegisteredUse(p.inventory, p.registeredItem);
    expect(found.status).toBe("ok");
    expect(found.idx).toBe(0);
    p.inventory.splice(found.idx, 1);
    // 2回目: 残りの先頭
    found = findRegisteredUse(p.inventory, p.registeredItem);
    expect(found.status).toBe("ok");
    expect(found.idx).toBe(0);
    p.inventory.splice(found.idx, 1);
    found = findRegisteredUse(p.inventory, p.registeredItem);
    expect(found.status).toBe("ok");
    p.inventory.splice(found.idx, 1);
    // 無くなっても登録は消えず、名前で知らせる
    found = findRegisteredUse(p.inventory, p.registeredItem);
    expect(found.status).toBe("missing");
    expect(found.reason).toBe("no-kind");
    expect(found.message).toContain("回復薬");
    expect(p.registeredItem).toBeTruthy();
    // 新しく拾えばまた使える（再拾得後使用）
    p.inventory.push(knownHeal());
    found = findRegisteredUse(p.inventory, p.registeredItem);
    expect(found.status).toBe("ok");
    expect(found.idx).toBe(0);
  });

  it("祝福登録で祝福判明分が無ければ警告して通常・不明・呪いを使わない", () => {
    const p = {};
    toggleRegistration(p, knownHeal({ blessed: true }), "回復薬");
    const inv = [knownHeal(), heal({ blessed: true }), knownHeal({ cursed: true })];
    const found = findRegisteredUse(inv, p.registeredItem);
    expect(found.status).toBe("missing");
    expect(found.reason).toBe("bc-mismatch");
    expect(found.message).toContain("祝福");
    // 祝福判明分を拾えばそれだけを使う（上にある通常分は飛ばす）
    inv.push(knownHeal({ blessed: true }));
    const found2 = findRegisteredUse(inv, p.registeredItem);
    expect(found2.status).toBe("ok");
    expect(found2.idx).toBe(3);
  });

  it("通常判明・呪い判明もその状態だけを使う", () => {
    const p = {};
    toggleRegistration(p, knownHeal(), "回復薬");
    const inv = [knownHeal({ blessed: true }), heal(), knownHeal()];
    expect(findRegisteredUse(inv, p.registeredItem).idx).toBe(2);

    const p2 = {};
    toggleRegistration(p2, knownHeal({ cursed: true }), "回復薬");
    expect(findRegisteredUse(inv, p2.registeredItem).status).toBe("missing");
    inv.push(knownHeal({ cursed: true }));
    expect(findRegisteredUse(inv, p2.registeredItem).idx).toBe(3);
  });

  it("不明登録は祝呪不明の個体を上から使う（判明分は使わない）", () => {
    const p = {};
    const r = toggleRegistration(p, heal({ blessed: true }), "赤い薬");
    expect(r.registration.bc).toBe("unknown");
    const inv = [knownHeal({ blessed: true }), heal(), heal({ cursed: true })];
    const found = findRegisteredUse(inv, p.registeredItem);
    expect(found.status).toBe("ok");
    expect(found.idx).toBe(1);
    // 登録後に判明しても登録キーは変わらない: 全部判明したら不明分なしで警告
    const inv2 = [knownHeal(), knownHeal({ blessed: true })];
    const found2 = findRegisteredUse(inv2, p.registeredItem);
    expect(found2.status).toBe("missing");
    expect(found2.reason).toBe("bc-mismatch");
  });

  it("未識別の同見た目・別種類は使わない", () => {
    const p = {};
    toggleRegistration(p, heal(), "赤い薬"); // 実は回復薬、見た目は赤い薬
    const inv = [
      { name: "毒薬", type: "potion", effect: "poison" }, // 同じ見た目でも別種類
      heal(),
    ];
    const found = findRegisteredUse(inv, p.registeredItem, { identSet: new Set() });
    expect(found.status).toBe("ok");
    expect(found.idx).toBe(1);
    // 別種類しか無ければ「持っていない」（見た目名で知らせる）
    const found2 = findRegisteredUse([inv[0]], p.registeredItem, { identSet: new Set() });
    expect(found2.status).toBe("missing");
    expect(found2.message).toContain("赤い薬");
    expect(found2.message).not.toContain("回復薬");
  });

  it("杖は残り回数0と判明している個体を飛ばし、全て0判明なら警告", () => {
    const wand = (over = {}) => ({ name: "雷の杖", type: "wand", effect: "lightning", charges: 3, bcKnown: true, ...over });
    const p = {};
    toggleRegistration(p, wand(), "雷の杖");
    const inv = [
      wand({ charges: 0, fullIdent: true }),
      wand({ charges: 2, fullIdent: true }),
    ];
    const found = findRegisteredUse(inv, p.registeredItem);
    expect(found.status).toBe("ok");
    expect(found.idx).toBe(1);
    // 回数未判明の0回は飛ばさない（判明しているものだけ飛ばす）
    const inv2 = [wand({ charges: 0 }), wand({ charges: 2, fullIdent: true })];
    expect(findRegisteredUse(inv2, p.registeredItem).idx).toBe(0);
    // 全て0判明なら警告して使わない
    const inv3 = [wand({ charges: 0, fullIdent: true }), wand({ charges: 0, fullIdent: true })];
    const found3 = findRegisteredUse(inv3, p.registeredItem);
    expect(found3.status).toBe("missing");
    expect(found3.reason).toBe("wand-empty");
  });

  it("登録が無ければ none", () => {
    expect(findRegisteredUse([knownHeal()], null).status).toBe("none");
    expect(findRegisteredUse([knownHeal()], { bogus: true }).status).toBe("none");
  });

  it("使用処理の振り分け: 杖・魔法書・マーカー・矢・その他", () => {
    expect(registeredUseAction({ type: "wand" })).toBe("wave");
    expect(registeredUseAction({ type: "spellbook" })).toBe("readSpellbook");
    expect(registeredUseAction({ type: "marker" })).toBe("useMarker");
    expect(registeredUseAction({ type: "arrow" })).toBe("shoot");
    for (const type of ["potion", "food", "scroll", "pen"]) {
      expect(registeredUseAction({ type })).toBe("use");
    }
  });
});

describe("登録アイテム: セーブ用正規化とクイックメニュー", () => {
  it("正しい登録データはそのまま、不正なものは null", () => {
    const reg = makeRegisteredItem(knownHeal({ blessed: true }), "回復薬");
    expect(normalizeRegisteredItem(JSON.parse(JSON.stringify(reg)))).toEqual(reg);
    expect(normalizeRegisteredItem(null)).toBeNull();
    expect(normalizeRegisteredItem({ type: "weapon", kindKey: "weapon:x", bc: "normal", displayName: "短剣" })).toBeNull();
    expect(normalizeRegisteredItem({ type: "potion", kindKey: "scroll:heal", bc: "normal", displayName: "x" })).toBeNull();
    expect(normalizeRegisteredItem({ type: "potion", kindKey: "potion:heal", bc: "???", displayName: "x" })).toBeNull();
  });

  it("クイックメニューにアイテム登録がある", () => {
    const ids = QUICK_MENU_ITEMS.map((x) => x.id);
    expect(ids).toContain("register");
    expect(QUICK_MENU_ITEMS.find((x) => x.id === "register").label).toBe("アイテム登録");
  });
});
