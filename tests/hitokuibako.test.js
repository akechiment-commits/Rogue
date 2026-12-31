import { afterEach, describe, expect, it, vi } from "vitest";
import { MONS, pickMonsterDef } from "../monsters.js";
import {
  BLANK_SCROLL,
  ITEMS,
  POTS,
  addArrowsInv,
  addStonesInv,
  canDisguiseAsHitokuibako,
  identifyHitokuibakoItem,
  makeArrow,
  makePot,
  makeStone,
  maybeDisguiseAsHitokuibako,
  maybeDisguiseGeneratedItem,
  placeItemAt,
  revealHitokuibakoItem,
  scatterPotContents,
  throwItemAlongLine,
} from "../items.js";
import { itemDisplayName } from "../render.js";
import { isScrollTargetCandidate } from "../scrollTargetRules.js";
import { makeEmptyDg, makePlayer } from "./helpers.js";
import { takeDueActions } from "../actionClock.js";
import { T } from "../utils.js";
import { grantWish } from "../wish.js";

afterEach(() => vi.restoreAllMocks());

describe("ひとくいばこ（トルネコ3準拠）", () => {
  it("MONS に定義され、通常モンスター抽選には直接出現しない", () => {
    const def = MONS.find((m) => m.baseKind === "hitokuibako");
    expect(def).toBeDefined();
    expect(def.hp).toBe(20);
    expect(def.atk).toBe(40);
    expect(def.def).toBe(10);
    expect(def.exp).toBe(150);
    expect(def.disguiseOnly).toBe(true);
    expect(def.levels.map((l) => l.name)).toEqual(["ミミック", "パンドラボックス"]);

    for (let i = 0; i < 40; i++) {
      const picked = pickMonsterDef(12, "advanced");
      expect(picked.baseKind).not.toBe("hitokuibako");
    }
  });

  it("上級11F以降・伝説6F以降の通常アイテムに4%で擬態でき、初心者・中級や白紙・金貨には化けない", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const fresh = (id) => ({ ...ITEMS.find((i) => i.effect === "heal"), id });
    expect(maybeDisguiseAsHitokuibako(fresh("p-b"), 10, "beginner", 0.04)).toBe(false);
    expect(maybeDisguiseAsHitokuibako(fresh("p-i"), 10, "intermediate", 0.04)).toBe(false);
    expect(maybeDisguiseAsHitokuibako(fresh("p-a9"), 9, "advanced", 0.04)).toBe(false);
    expect(maybeDisguiseAsHitokuibako(fresh("p-l4"), 4, "legend", 0.04)).toBe(false);
    const potion = fresh("p-1");
    expect(maybeDisguiseAsHitokuibako(potion, 10, "advanced", 0.04)).toBe(true);
    expect(maybeDisguiseAsHitokuibako(potion, 10, "advanced", 0.04)).toBe(false);
    expect(potion._hitokuibako).toEqual({
      baseKind: "hitokuibako",
      monLevel: 1,
      name: "ひとくいばこ",
      identified: false,
    });

    const legendLow = { ...ITEMS.find((i) => i.effect === "heal"), id: "p-leg" };
    expect(maybeDisguiseAsHitokuibako(legendLow, 5, "legend", 0.04)).toBe(true);
    expect(legendLow._hitokuibako).toMatchObject({ monLevel: 1, name: "ひとくいばこ" });

    const lv2 = { ...ITEMS.find((i) => i.effect === "heal"), id: "p-2" };
    expect(maybeDisguiseAsHitokuibako(lv2, 24, "advanced", 0.04)).toBe(true);
    expect(lv2._hitokuibako).toMatchObject({ monLevel: 2, name: "ミミック" });

    const lv3 = { ...ITEMS.find((i) => i.effect === "heal"), id: "p-3" };
    expect(maybeDisguiseAsHitokuibako(lv3, 44, "legend", 0.04)).toBe(true);
    expect(lv3._hitokuibako).toMatchObject({ monLevel: 3, name: "パンドラボックス" });

    const blank = { ...BLANK_SCROLL, id: "s-blank" };
    expect(canDisguiseAsHitokuibako(blank)).toBe(false);
    expect(canDisguiseAsHitokuibako({ type: "gold", value: 100 })).toBe(false);
    expect(canDisguiseAsHitokuibako({ type: "goal", name: "黄金の聖杯" })).toBe(false);
  });

  it("矢や石を拾っても通常のまとめスタックと合体しない", () => {
    const inv = [makeArrow(5), makeStone(4)];
    const mimicArrow = makeArrow(3);
    mimicArrow._hitokuibako = { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: false };
    const mimicStone = makeStone(2);
    mimicStone._hitokuibako = { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: false };

    expect(addArrowsInv(inv, mimicArrow.count, false, false, 30, false, false, null, mimicArrow)).toBe(true);
    expect(addStonesInv(inv, mimicStone.count, false, 30, mimicStone)).toBe(true);

    expect(inv[0].count).toBe(5);
    expect(inv[0]._hitokuibako).toBeUndefined();
    expect(inv[1].count).toBe(4);
    expect(inv[1]._hitokuibako).toBeUndefined();
    expect(inv).toHaveLength(4);
    expect(inv[2].count).toBe(3);
    expect(inv[2]._hitokuibako).toBeDefined();
    expect(inv[3].count).toBe(2);
    expect(inv[3]._hitokuibako).toBeDefined();

    // 追加の通常矢を拾ってもひとくいばこスタックには合流しない
    const normalArrow = makeArrow(2);
    expect(addArrowsInv(inv, normalArrow.count, false, false, 30, false, false, null, normalArrow)).toBe(true);
    expect(inv[0].count).toBe(7);
    expect(inv[2].count).toBe(3);
  });

  it("鑑定された時は敵として出現せず、ひとくいばこであることだけ表示でわかる", () => {
    const item = { ...ITEMS.find((i) => i.effect === "heal"), id: "p-id" };
    item._hitokuibako = { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: false };
    const fakeNames = { "p:heal": "青い薬" };
    const ident = new Set(["p:heal"]);

    expect(isScrollTargetCandidate({ mode: "identify" }, item, 0, ident)).toBe(true);
    expect(itemDisplayName(item, fakeNames, ident, {})).toBe("回復薬");

    const res = identifyHitokuibakoItem(item, "回復薬");
    expect(res.monName).toBe("ひとくいばこ");
    expect(item._hitokuibako.identified).toBe(true);
    expect(itemDisplayName(item, fakeNames, ident, {})).toBe("ひとくいばこ");
    expect(isScrollTargetCandidate({ mode: "identify" }, item, 0, ident)).toBe(false);
  });

  it("正体を現すと手持ち・店請求を消してモンスターとして出現する", () => {
    const p = makePlayer({ x: 5, y: 5 });
    const item = {
      ...ITEMS.find((i) => i.effect === "heal"),
      id: "shop-mimic",
      shopPrice: 200,
      _shopId: "s1",
      _shopCharge: 200,
    };
    item._hitokuibako = { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: false };
    p.inventory.push(item);

    const sk = { id: "sk-1", type: "shopkeeper", state: "blocking", x: 3, y: 3 };
    const dg = makeEmptyDg({
      monsters: [sk],
      shop: { id: "s1", shopkeeperId: "sk-1", unpaidTotal: 200 },
    });
    const ml = [];

    const mon = revealHitokuibakoItem(dg, item, p, ml, { beforeName: "青い薬" });
    expect(mon).toBeDefined();
    expect(mon.name).toBe("ひとくいばこ");
    expect(mon.atk).toBe(40);
    expect(dg.monsters).toContain(mon);
    expect(p.inventory).not.toContain(item);
    expect(dg.shop.unpaidTotal).toBe(0);
    expect(sk.state).toBe("friendly");
    expect(ml).toContain("青い薬はひとくいばこだった！");
  });

  it("投擲で敵に命中すると本来の効果を出さず正体を現し、外れて床に落ちた時はアイテムのまま", () => {
    const p = makePlayer({ x: 2, y: 5 });
    const targetMon = { id: "m-1", name: "スライム", hp: 30, maxHp: 30, def: 2, x: 5, y: 5 };
    const dg = makeEmptyDg({ monsters: [targetMon] });
    const thrown = { ...ITEMS.find((i) => i.effect === "poison"), id: "throw-mimic" };
    thrown._hitokuibako = { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: false };

    const ml = [];
    const hitRes = throwItemAlongLine(p, dg, thrown, 1, 0, 10, ml, p, () => {}, { hitChance: 1 });
    expect(hitRes.consumed).toBe(true);
    expect(targetMon.hp).toBe(30);
    expect(targetMon.poisonTurns || 0).toBe(0);
    expect(dg.monsters.some((m) => m.baseKind === "hitokuibako")).toBe(true);

    const missedItem = { ...ITEMS.find((i) => i.type === "scroll" && i.effect !== "blank"), id: "miss-mimic" };
    missedItem._hitokuibako = { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: false };
    const dg2 = makeEmptyDg();
    const missRes = throwItemAlongLine(p, dg2, missedItem, 1, 0, 4, [], p, () => {}, { hitChance: 1 });
    expect(missRes.consumed).toBe(false);
    expect(dg2.monsters).toHaveLength(0);
    expect(dg2.items).toContain(missedItem);
  });

  it("保存の壺に入った状態で壺が割れると中から飛び出す", () => {
    const p = makePlayer({ x: 5, y: 5 });
    const dg = makeEmptyDg();
    const pot = { ...POTS.find((x) => x.potEffect === "preservation"), id: "pot-1", capacity: 3, contents: [], confinedMonsters: [] };
    const inside = { ...ITEMS.find((i) => i.effect === "heal"), id: "in-pot" };
    inside._hitokuibako = { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: false };
    pot.contents = [inside];

    const ml = [];
    scatterPotContents(pot, dg, 6, 5, p, ml, () => {});
    expect(dg.monsters.some((m) => m.baseKind === "hitokuibako")).toBe(true);
    expect(dg.items).not.toContain(inside);
  });

  it("出現ターンは行動せず、次ターンから動ける", () => {
    const p = makePlayer({ x: 5, y: 5, actionTime: 24 });
    const dg = makeEmptyDg();
    const item = { ...ITEMS.find((i) => i.effect === "heal"), id: "spawn-turn" };
    item._hitokuibako = { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: false };
    p.inventory.push(item);
    const mon = revealHitokuibakoItem(dg, item, p, [], { beforeName: "青い薬" });
    expect(mon.actionTime).toBe(36);
    expect(takeDueActions(mon, 36, 1)).toBe(0);
    expect(takeDueActions(mon, 48, 1)).toBe(1);
  });

  it("出現場所が埋まっていると正体が判明してアイテム欄に残る", () => {
    const p = makePlayer({ x: 10, y: 10, actionTime: 0 });
    const dg = makeEmptyDg();
    for (let y = 6; y <= 14; y++) for (let x = 6; x <= 14; x++) dg.map[y][x] = T.WALL;
    dg.map[10][10] = T.FLOOR;
    const item = { ...ITEMS.find((i) => i.effect === "heal"), id: "no-cell", shopPrice: 200, _shopId: "s1", _shopCharge: 200 };
    item._hitokuibako = { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: false };
    p.inventory.push(item);
    const ml = [];
    const mon = revealHitokuibakoItem(dg, item, p, ml, { beforeName: "青い薬" });
    expect(mon).toBeNull();
    expect(p.inventory).toContain(item);
    expect(item._hitokuibako.identified).toBe(true);
    expect(dg.monsters).toHaveLength(0);
    expect(ml.join("")).toContain("出現場所がなかった");
  });

  it("後から生まれたアイテムにも擬態が付き、再抽選はしない", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const p = makePlayer({ x: 5, y: 5, depth: 11 });
    const dg = makeEmptyDg({ dungeonType: "advanced", depth: 10 });
    const drop = { ...ITEMS.find((i) => i.effect === "heal"), id: "enemy-drop" };
    placeItemAt(dg, 6, 5, drop, [], new Set(), 0, p);
    expect(drop._hitokuibako).toBeDefined();
    expect(dg.items).toContain(drop);

    const healTmpl = ITEMS.find((i) => i.effect === "heal");
    expect(grantWish({ kind: "item", template: healTmpl }, { player: p, dungeon: dg, ml: [] }).ok).toBe(true);
    const wished = p.inventory[p.inventory.length - 1];
    expect(wished._hitokuibako).toBeUndefined();
    expect(wished._hitokuRolled).toBe(true);
    expect(maybeDisguiseGeneratedItem(wished, dg, p)).toBe(false);

    const safe = { ...ITEMS.find((i) => i.effect === "heal"), id: "rolled-safe", _hitokuRolled: true };
    expect(maybeDisguiseGeneratedItem(safe, dg, p)).toBe(false);
    expect(safe._hitokuibako).toBeUndefined();
  });
});
